// S-NVRAM, the camera's non-volatile state kept between sessions (src/lab/menu.mjs, src/lab/nvramdoc.mjs,
// host/nvram.mjs):
//   nvramUnits     (pure) bin/play.mjs's choice (host/nvram.mjs nvramChoice: on by default in the model's own file,
//                  --nvram over OM_EMU_NVRAM, off, a file; refused where it cannot apply); the document's saves and
//                  its model check; the Player's record (recordNvram: the start, each session's clock, a document
//                  only where another writer changed it) and its replay in memory (replayNvram); the B store's
//                  check (src/lab/menu.mjs backupImageValid); the file, whose failed save is reported and not thrown
//   nvramSessions  in the lab: on a fresh file the first session starts on the shooting screen where a session without
//                  it shows the date prompt (at the start's frame); the blank store's saves of E and M reach the file;
//                  a setting changed in the session and saved as the menu closes (the native menu-close save, posted
//                  to the flash task) is back in the next session, whose registry bootstrap restores M and E; the
//                  Player records what each session started from
//   nvramPowerSession  in the lab, on the process's model (bin/test.mjs: E143 here, E146 and E147 in children): the
//                  power lever's native power-off saves the B store into the SCPU words the file keeps; the next start
//                  on that file restores M, E and B ('BlR.') and reaches the same screen, on E143 with a setting kept;
//                  controls: a broken B image starts with 'BlD.', and the mutant nvram-b-unread stops at the check;
//                  on E147 also the lever's off during a recording under control camapp 1, with its control
//   nvramBodySession  in the lab, on the process's model (bin/test.mjs: the later bodies in children): on a fresh file
//                  the bootstrap builds every store; a setting changed (32, on every body's list) is back in the next
//                  session on the same file, whose bootstrap restores M and E ('MlR.', 'ElR.'): saved as the menu
//                  closes where the build has E143's menu-close save, at the power lever's off on the others (B too);
//                  the lever's off with nothing changed saves nothing and closes, and on the bodies that save as
//                  the menu closes it saves a setting changed since (control: E134 without H-LOGGERINIT); the lever's
//                  off while a movie is recorded ends the recording and saves too (camapp.mjs A-RELSEQ-1). Control, on
//                  E134, E139 and E144: the mutant no-leverstop leaves the recording open, the application saves
//                  nothing (X), and the step's record, the session's stderr and the player's status say that the change
//                  is lost;
//                  controls: the file as it was before that save (nothing written since) restores M and E without the
//                  setting, and a document that names no model is refused
//   nvramShotSession  in the lab, on the process's model (bin/test.mjs: E143, E146 and E147 in children): a setting
//                  changed after a picture is saved as the menu closes, in a camera's first session, which restores
//                  nothing, and in the next one; a picture is on the card each time
//   nvramHost     bin/play.mjs (HOME a fresh directory): by default the state is kept in ~/.om-emu/nvram-E143.json
//                  and the startup line names it; a setting changed and the menu visited, the second session restores
//                  M and E and the first one's settings (the STORE digest); --replay of the first session's session.json, and of its session.jsonl,
//                  repeats it frame for frame from the recorded state without touching the file, and without the
//                  record it does not (negative control); --nvram off and OM_EMU_NVRAM=off give a blank camera and
//                  leave the file; OM_EMU_NVRAM=FILE keeps it there; E146 keeps its own file, refuses E143's, and
//                  E143's stays as it was; so does E144; a second player on a file in use gets a blank camera, or is
//                  refused when it names the file; a file that cannot be written while the player runs does not stop it;
//                  bin/session.mjs twice into one --out directory leaves the second run's log alone
//   node emu/test/test_nvram.mjs [units|lab|power|shot|body|host]    (power: OM_EMU_MODEL=E146, E147 or E118 for those
//                  bodies; shot: E146 or E147; body: OM_EMU_MODEL=any other body)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { partNamed } from './testrun.mjs';
import { testCards } from '../checks/lib/cardenv.mjs';

const J = path.resolve(new URL('..', import.meta.url).pathname);
const REPO = path.dirname(J);
const SID = 571, VALUE = 3200;                  // the front upper button's function (default 84) -> off

export async function nvramUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { nvramChoice, nvramDefault } = await import('../host/nvram.mjs');
  const D = await import('../src/lab/nvramdoc.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const C = (o) => nvramChoice({ arg: null, env: null, model: 'E143', ...o });
  const dflt = nvramDefault('E143');
  ok(/\/\.om-emu\/nvram-E143\.json$/.test(dflt) && nvramDefault('E146') !== dflt, `the default files: ${dflt}, ${nvramDefault('E146')}`);
  let c = C({});
  ok(c.file === dflt && !c.explicit && !c.custom && c.line.includes(dflt), `the default: ${JSON.stringify(c)}`);
  c = C({ arg: 'off', env: '/x.json' });
  ok(c.file === null && c.line.includes('--nvram off'), `--nvram off over OM_EMU_NVRAM: ${JSON.stringify(c)}`);
  c = C({ env: 'off' });
  ok(c.file === null && c.line.includes('OM_EMU_NVRAM off'), `OM_EMU_NVRAM=off: ${JSON.stringify(c)}`);
  c = C({ env: 'rel/n.json' });
  ok(c.file === path.resolve('rel/n.json') && c.explicit && c.custom && c.source === 'OM_EMU_NVRAM', `OM_EMU_NVRAM=FILE: ${JSON.stringify(c)}`);
  c = C({ arg: 'on', env: '/x.json' });
  ok(c.file === dflt && c.explicit && !c.custom, `--nvram on over OM_EMU_NVRAM: ${JSON.stringify(c)}`);
  c = C({ unsupported: 'no sites' });
  ok(c.file === null && /not kept on E143: no sites/.test(c.line), `an unsupported body, by default: ${JSON.stringify(c)}`);
  ok(/^--nvram on: no sites/.test(C({ arg: 'on', unsupported: 'no sites' }).refuse ?? ''), 'an unsupported body, asked for: refused');
  ok(C({ scpuNative: true }).file === null && /OM_EMU_SCPU=native/.test(C({ env: '/x', scpuNative: true }).refuse ?? ''), 'OM_EMU_SCPU=native: off by default, refused when asked for');
  ok(/--replay/.test(C({ arg: 'off', replay: true }).refuse ?? '') && C({ env: '/x', replay: true }).envIgnored && C({ replay: true }).file === null, '--replay: --nvram refused, OM_EMU_NVRAM ignored');
  ok(/on, off or a file/.test(C({ arg: '' }).refuse ?? ''), '--nvram with an empty value refused');
  // the B store's check (menu.mjs backupImageValid): the format u16 first, the 28 u16 summing to 0
  const { backupImageValid } = await import('../src/lab/menu.mjs');
  const img = [0xFFF4000A, 1, 0, 0x10000, ...Array(10).fill(0)];
  ok(backupImageValid(img, 0x000A), 'a B image the power-off saves passes the check');
  ok(!backupImageValid(Array(14).fill(0), 0x000A), 'zero words (no B save yet) fail it: their first u16 is not the format');
  ok(!backupImageValid([img[0], 2, ...img.slice(2)], 0x000A), 'a changed word fails it (the sum)');
  ok(!backupImageValid(img, 0x000B) && !backupImageValid(img.slice(1), 0x000A), 'another format, or 13 words, fail it');
  // the document: saves stamp the model; another model's is refused; a store that is not base64 is refused
  const M = Uint8Array.from({ length: 30 }, (_, i) => i);
  let j = D.nvramSave(null, 'M', M);
  ok(j.model === MODEL && j.version === 1 && D.nvramDecode(j, 'x').M.join() === M.join(), `a new document: ${JSON.stringify(j)}`);
  const throwsLike = (f, re) => { try { f(); return false; } catch (e) { return re.test(e.message); } };
  ok(throwsLike(() => D.nvramDecode({ ...j, model: 'E999' }, 'x'), /the state of a E999/), 'a document of another model refused');
  ok(throwsLike(() => D.nvramDecode({ M: 'abc' }, 'x'), /store M is not base64/), 'a store that is not base64 refused');
  ok(D.nvramDecode({ M: j.M }, 'x').M.length === 30, 'a document without a model (older files, on E143, E146 and E147) is taken');
  // the record: a fake host whose document another writer changes between two sessions
  let hostDoc = null, t = 1000;
  const host = { file: 'f', doc: () => hostDoc, load: () => D.nvramDecode(hostDoc, 'f'), save: (n, d) => { hostDoc = D.nvramSave(hostDoc, n, d); },
    saveScpu: (w) => { hostDoc = D.nvramSaveScpu(hostDoc, w); }, saveScpuMemory: (m) => { hostDoc = D.nvramSaveScpuMemory(hostDoc, m); }, now: () => t++ };
  const seen = [];
  const { nvram: rn, record } = D.recordNvram(host, (r) => seen.push(r.sessions.length));
  const run = (nv) => {
    const out = [];
    out.push(JSON.stringify(nv.load()), nv.now());
    nv.save('E', Uint8Array.of(out.length, 2)); nv.saveScpu({ 0: 168 }); nv.saveScpuMemory({ clock_offset: -5, clock_status: 0, words: { 1: 2 } });
    return out;
  };
  const a1 = run(rn);
  hostDoc = D.nvramSave(hostDoc, 'M', M);           // another writer
  const a2 = run(rn), a3 = run(rn);
  ok(record.start === null && record.sessions.length === 3 && record.sessions.map((s) => s.clock).join() === '1000,1001,1002' &&
    !('doc' in record.sessions[0]) && record.sessions[1].doc?.M === j.M && !('doc' in record.sessions[2]) && seen.join() === '1,2,3',
  `the record: ${JSON.stringify(record).slice(0, 300)}, onRecord ${seen}`);
  const rp = D.replayNvram(JSON.parse(JSON.stringify(D.nvramRecord(record, 'r'))), 'the log');
  const b = [run(rp), run(rp), run(rp)];
  ok(JSON.stringify(b) === JSON.stringify([a1, a2, a3]), `the replay's loads and clocks: ${JSON.stringify(b).slice(0, 200)}`);
  ok(throwsLike(() => rp.load(), /records 3 session start/), 'a replay opening a session the log does not record refused');
  ok(throwsLike(() => D.nvramRecord({ start: null, sessions: [{}] }, 'r'), /session 1: no integer clock/), 'a record without a clock refused');
  // the start factor (A-BCUT): in the record where it is not 0, and refused where the replay's is another
  const { startFactorAsked } = await import('../src/lab/player.mjs'), at = (v) => startFactorAsked({ start_factor: v });
  ok(JSON.stringify([0, '0', 1, '1', '01', '', 'x'].map(at)) === '[null,null,"1","1","1","","x"]', `the factor asked for: ${JSON.stringify([0, '0', 1, '1', '01', '', 'x'].map(at))}`);
  const one = D.recordNvram(host, null, (d) => d, '1').record, no = (rec, f) => D.replayStartFactorRefusal('r', rec, f);
  ok(one.start_factor === '1' && !('start_factor' in record) && /ran with OM_EMU_START_FACTOR=1: refused with no OM_EMU_START_FACTOR/.test(no(one, null) ?? '') && /ran with no OM_EMU_START_FACTOR: refused with OM_EMU_START_FACTOR=1/.test(no(record, '1') ?? '')
    && no(one, '1') === null && no(record, null) === null && no(null, '1') === null, `another start factor is refused by name: ${no(one, null)}; ${no(record, '1')}`);
  ok(throwsLike(() => D.nvramRecord({ start: null, start_factor: 1, sessions: [] }, 'r'), /start_factor is not a text/), 'a record whose start factor is no text refused');
  await fileUnits(ok);
  return { checks, bad };
}

// the file (host/nvram.mjs fileNvram): a save it does not take is reported once and never thrown, since the saves run
// inside the firmware's flash write; the camera goes on with the document, which the next save, or flush(), writes
async function fileUnits(ok) {
  const { fileNvram } = await import('../host/nvram.mjs');
  const tmp = path.join(J, `out/test-nvram-units-${process.pid}`), dir = path.join(tmp, 'd'), file = path.join(dir, 'n.json');
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  const thrown = (f) => { try { f(); return null; } catch (e) { return e.message; } };
  const onDisk = () => JSON.parse(fs.readFileSync(file, 'utf8')), b = (...x) => Uint8Array.of(...x);
  try {
    const notes = [], nv = fileNvram(file, { note: (t) => notes.push(t) });
    nv.save('M', b(1)); nv.save('E', b(2));
    ok(nv.load().M[0] === 1 && notes.length === 0 && nv.flush() === null, `a file that takes its saves: ${notes}`);
    // the place of the file taken by a directory with something in it: no rename puts a file there, for root either
    const aside = path.join(tmp, 'aside.json'), block = () => { fs.renameSync(file, aside); fs.mkdirSync(path.join(file, 'x'), { recursive: true }); }, unblock = () => { fs.rmSync(file, { recursive: true }); fs.renameSync(aside, file); };
    block();
    const e = thrown(() => { nv.save('M', b(3)); nv.saveScpu({ 0: 168 }); nv.saveScpuMemory({ clock_offset: 7, clock_status: 0, words: {} }); });
    ok(e === null && notes.length === 1 && notes[0].includes(`the settings were not kept in ${file}: `), `a file that takes none: thrown ${e}, notes ${JSON.stringify(notes)}`);
    ok(nv.load().M[0] === 3 && nv.load().E[0] === 2 && /not kept/.test(nv.flush() ?? ''), 'the camera goes on with its own document');
    unblock();
    ok(onDisk().M === D64(1) && nv.flush() === null && onDisk().M === D64(3) && onDisk().E === D64(2) && onDisk().scpu[0] === 168 && onDisk().clock_offset === 7, `the next write has every save since: ${JSON.stringify(onDisk())}`);
    // a file that no longer parses is left as it is
    fs.writeFileSync(file, '{"M":');
    ok(thrown(() => nv.save('M', b(4))) === null && notes.length === 2 && fs.readFileSync(file, 'utf8') === '{"M":', `a file that does not parse is not written over: ${notes.at(-1)}`);
    fs.rmSync(file);
    ok(nv.flush() === null && onDisk().M === D64(4) && onDisk().E === D64(2), 'and written once it is gone');
    // the control: a new start on a file that does not parse is still refused
    fs.writeFileSync(file, '{"M":');
    ok(thrown(() => fileNvram(file).load()) !== null, 'control: a start on it throws');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
const D64 = (...x) => Buffer.from(x).toString('base64');

const labBase = async () => {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  return { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })), wallClock: () => performance.now() / 1000 };
};

export async function nvramSessions() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const out = path.join(J, 'out/test-nvram');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const file = path.join(out, 'nvram.json');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { fileNvram } = await import('../host/nvram.mjs');
  const base = await labBase();
  // the session idles idle_ms after its start (the comparison with a session without S-NVRAM takes the start's frame:
  // with the native lens, E143's default, the application leaves the date prompt for the shooting screen when the lens
  // module's state event comes, about 120 ms later, docs/hle-gaps/4.4.md 4.4.2)
  let last = null;
  const open = (nvram, idle_ms = 1500) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true }, { ...base, ...(nvram ? { nvram } : {}) });
    pl.open_session();
    last = pl;
    const s = pl.session;
    s.idle_slice(s.lab.lab_time() + idle_ms * 1e6);
    return s;
  };
  const frame = (s) => Buffer.from(s.frame('boundary', true)[2]).toString('base64');
  const press = (s, k) => { s.key(k, 'down'); s.camapp.pump(); s.idle_slice(s.lab.lab_time() + 150e6); s.key(k, 'up'); s.camapp.pump(); s.idle_slice(s.lab.lab_time() + 1200e6); };
  // the date prompt is the GUI's panel 324 (src/lab/play.mjs display_input), witnessed with the start's frame
  const prompted = (s) => s.lab.panels.some(([, p]) => p === 324);
  const s0 = open(null, 0), plain = frame(s0), plainPrompt = prompted(s0);
  ok(last.nvram_record === null, 'without S-NVRAM the Player records nothing');
  const nvram = fileNvram(file);
  let s = open(nvram, 0);
  ok(plainPrompt && !prompted(s) && frame(s) !== plain, `S-NVRAM: the first session starts without the date prompt a session without it shows (panel 324: without S-NVRAM ${plainPrompt}, with it ${prompted(s)})`);
  s.idle_slice(s.lab.lab_time() + 1500e6);
  ok(JSON.stringify(s.lab.store_log.nvram.loaded) === '[]', `a fresh file restores nothing: ${JSON.stringify(s.lab.store_log.nvram.loaded)}`);
  const rec = last.nvram_record;
  ok(rec?.start === null && rec.sessions.length === 1 && Number.isSafeInteger(rec.sessions[0].clock) && !('doc' in rec.sessions[0]),
    `the Player's record of a fresh file: ${JSON.stringify(rec)}`);
  const saved = nvram.load();
  ok(saved?.M?.length === 0x40000 && saved?.E?.length === 0x30000 && saved?.scpu?.[0] === 0xa8,
    `the blank store's saves reach the file (M ${saved?.M?.length}, E ${saved?.E?.length}, SCPU word 0 ${saved?.scpu?.[0]})`);
  s.set(SID, VALUE);
  press(s, 'menu'); press(s, 'menu');
  const saves = s.lab.store_log.nvram.saves;
  ok(saves.some((x) => x.store === 'M' && x.posted), `the menu close saves M through the flash task: ${JSON.stringify(saves)}`);
  s = open(nvram);
  ok(JSON.stringify(s.lab.store_log.nvram.loaded) === '["M","E"]', `the next session restores M and E: ${JSON.stringify(s.lab.store_log.nvram.loaded)}`);
  ok(s.get(SID) === VALUE, `setting ${SID} kept: ${s.get(SID)}, want ${VALUE}`);
  ok(s.lab.state() === 0x108, `the restored camera reaches its screen: GUI 0x${s.lab.state().toString(16)}`);
  ok(fileNvram(file).doc()?.model === 'E143', 'the file names its model');
  return { checks, bad };
}

// The power lever's off (H-POWER, S-SHUTDOWN) and the next start on the same file, on the model this process runs (E143
// in bin/test.mjs's process, E146, E147 and E118 each in a child with OM_EMU_MODEL): the native power-off saves the B
// store into the SCPU window's backed-up words, which the file keeps; the next session restores them with M and E, and
// the registry bootstrap prints 'BlR.' as the lab expects (menu.mjs B_WORDS); on E143 and E118 a setting changed before
// the off is back. Controls: the same file with B's check word broken starts with 'BlD.' (the lab follows the
// firmware's check, not the file's mere words), and the mutant nvram-b-unread (the lab's expectation before B was
// counted) stops at the bootstrap's check
export async function nvramPowerSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, ON_LAB_MODEL, fact } = await import('../src/fw/model.mjs');
  const { B_WORDS, B_FORMAT, backupImageValid } = await import('../src/lab/menu.mjs');
  const out = path.join(J, `out/test-nvram-power-${MODEL}`);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const file = path.join(out, 'nvram.json');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { fileNvram } = await import('../host/nvram.mjs');
  const base = await labBase();
  // a setting changed before the off is back: the front upper button's function, a value of the body's own list (E118's
  // has no 3200; 437 is its Multi Function)
  const value = ON_LAB_MODEL ? VALUE : { E118: 437 }[MODEL] ?? null;
  const open = (f, mutant = null) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: path.join(out, 'o'), no_wait_on_error: true, x_mutant: mutant }, { ...base, nvram: fileNvram(f) });
    pl.open_session();
    pl.session.idle_slice(pl.session.lab.lab_time() + 1500e6);
    return pl;
  };
  const prints = (pl) => JSON.stringify(pl.session.lab.store_log.phases.find((p) => p.label.startsWith('registry bootstrap')).prints);
  const loaded = (pl) => JSON.stringify(pl.session.lab.store_log.nvram.loaded);
  let pl = open(file);
  const gui = pl.session.lab.state();
  ok(loaded(pl) === '[]' && prints(pl) === '["FlD.","BlD.","ElD.","MlD."]', `a fresh file: loaded ${loaded(pl)}, prints ${prints(pl)}`);
  if (value !== null) pl.session.set(SID, value);
  const rec = pl.power('off');
  const poweredOff = fact('scpu.backup', true) ? rec?.power_off?.frames?.[0]?.cmd === '0x85' : /^0x0104\b/.test(rec?.state_after ?? '');
  ok(poweredOff && pl.session === null, `the power lever's off runs the native power-off: ${JSON.stringify(rec?.power_off?.frames ?? rec?.state_after)}`);
  const kept = JSON.parse(fs.readFileSync(file, 'utf8'));
  const words = B_WORDS.map((o) => kept.scpu?.[o]);
  ok(words.every((w) => Number.isInteger(w)) && backupImageValid(words, B_FORMAT), `the file keeps the B image the power-off saved: ${JSON.stringify(kept.scpu)}`);
  pl = open(file);
  ok(loaded(pl) === '["M","E","B"]' && prints(pl) === '["FlD.","BlR.","ElR.","MlR."]', `the next start restores M, E and B: loaded ${loaded(pl)}, prints ${prints(pl)}`);
  ok(pl.session.lab.state() === gui, `the restored camera reaches the first start's screen: GUI 0x${pl.session.lab.state().toString(16)}, want 0x${gui.toString(16)}`);
  if (value !== null) ok(pl.session.get(SID) === value, `setting ${SID} kept across the power-off: ${pl.session.get(SID)}, want ${value}`);
  pl.close_session();
  // control 1: B's check word broken (the sum no longer 0): the bootstrap builds B from its template, and so does the lab
  const broken = path.join(out, 'broken.json');
  const b0 = B_WORDS[0];
  fs.writeFileSync(broken, JSON.stringify({ ...kept, scpu: { ...kept.scpu, [b0]: (kept.scpu[b0] ^ 0x10000) >>> 0 } }));
  pl = open(broken);
  ok(loaded(pl) === '["M","E"]' && prints(pl) === '["FlD.","BlD.","ElR.","MlR."]', `a broken B image: loaded ${loaded(pl)}, prints ${prints(pl)}`);
  pl.close_session();
  // control 2: the expectation without B (nvram-b-unread) is refused at the bootstrap's check
  fs.writeFileSync(file, JSON.stringify(kept));
  let err = null;
  try { open(file, 'nvram-b-unread'); } catch (e) { err = e; }
  ok(/registry bootstrap: prints \["FlD\.", "BlR\.", "ElR\.", "MlR\."\]/.test(err?.message ?? ''), `the mutant nvram-b-unread stops at the bootstrap's check: ${err?.message?.slice(0, 200) ?? 'no error'}`);
  // under control camapp 1, whose movie is S-RELSEQ's, the native power-off follows the application's own shutDown, which
  // it makes only once the recording has ended (A-RELSEQ-1); without that the step ends in H-POWER's error
  if (MODEL === 'E147') for (const mutant of [null, 'no-leverstop']) {
    const x = await recordingOff(path.join(out, `rec-${mutant}`), mutant, { camapp: '1' });
    ok(x.rolling && (mutant ? !x.off.ok && /the application called shutDown 0 /.test(x.off.error) && !x.listed : x.off.ok && x.listed && x.now === x.value), `${mutant ?? 'control camapp 1'}: the lever's off while a movie is recorded: ${x.said}`);
  }
  return { checks, bad };
}

// A body besides the E143 family, on the model this process runs (OM_EMU_MODEL): the lab part of nvramSessions, the
// setting's save where the body makes it
const BODY_SID = 32;                            // keys 0, 60, 180, 300 on each (X), its default 60
// A setting changed, a recording started and the lever's off in it, then the next session on the same file: {rolling:
// whether S-RELSEQ was recording, off: the lever's step, status and lines: what the player and stderr said, listed:
// A-RELSEQ-1 in use, was, value, now: the setting before, as set, and in the next session (null where it did not start)}
async function recordingOff(dir, mutant = null, more = {}) {
  const lines = [], { openSession } = await import('../host/session.mjs');
  const rs = await openSession({ settle: 1500, nvram: path.join(dir, 'rec.json'), out: path.join(dir, 'rec'), say: (l) => lines.push(l), ...more });
  try {
    const { session: s } = rs.player, was = s.get(BODY_SID), value = s.lab.descriptor(BODY_SID).keys.find((k) => k !== was);
    if (mutant) s.opts.mutant = mutant;
    const steps = [`SET:${BODY_SID}=${value}`, 's1', 'rec', 'wait:2500'].map((t) => rs.step(t)), rolling = steps.every((x) => x.ok) && s.camapp.recording !== null;
    const off = rs.step('power:off'), status = rs.player.status_doc.settings_not_saved, listed = s.camapp.lever_stops === 1 && rs.player.stand_ins_in_use().includes('A-RELSEQ-1');
    const back = off.ok && rs.step('restart').ok, now = back ? rs.step(`GET:${BODY_SID}`).setting?.value : null, after = rs.player.status_doc.settings_not_saved;
    return { rolling, off, status, after, lines, listed, was, value, now, said: `recording ${rolling}, ${JSON.stringify(off.power_save)} ${off.error ?? ''}, A-RELSEQ-1 ${listed}, ${BODY_SID} ${was}, ${value}, then ${now}, status ${status}` };
  } finally { rs.close(); }
}
export async function nvramBodySession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, A, isUnmapped } = await import('../src/fw/model.mjs');
  const { nvramDecode } = await import('../src/lab/nvramdoc.mjs');
  const out = path.join(J, `out/test-nvram-body-${MODEL}`);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const file = path.join(out, 'nvram.json'), before = path.join(out, 'before.json');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { fileNvram } = await import('../host/nvram.mjs');
  const base = await labBase();
  const open = (f, mutant = null) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: path.join(out, 'o'), no_wait_on_error: true, x_mutant: mutant }, { ...base, nvram: fileNvram(f) });
    pl.open_session();
    pl.session.idle_slice(pl.session.lab.lab_time() + 1500e6);
    return pl;
  };
  const prints = (s) => s.lab.store_log.phases.find((p) => p.label.startsWith('registry bootstrap')).prints;
  const press = (s, k) => { s.key(k, 'down'); s.camapp.pump(); s.idle_slice(s.lab.lab_time() + 150e6); s.key(k, 'up'); s.camapp.pump(); s.idle_slice(s.lab.lab_time() + 1200e6); };
  // the menu-close save, by its call's return, which the port places only where the build has the call
  const atClose = !isUnmapped(A(0x503F01A4));
  let pl = open(file), s = pl.session;
  const gui = s.lab.state(), was = s.get(BODY_SID), value = s.lab.descriptor(BODY_SID).keys.find((k) => k !== was);
  ok(s.lab.store_log.nvram.loaded.length === 0 && prints(s).join() === 'FlD.,BlD.,ElD.,MlD.', `a fresh file: loaded ${s.lab.store_log.nvram.loaded}, prints ${prints(s)}`);
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  ok(doc.model === MODEL && !!doc.M && !!doc.E, `the blank store's saves reach the file, which names ${doc.model}`);
  fs.copyFileSync(file, before);
  s.set(BODY_SID, value);
  const n0 = s.lab.store_log.nvram.saves.length;
  press(s, 'menu');
  const menu = s.lab.state();
  press(s, 'menu');
  const closed = s.lab.store_log.nvram.saves.slice(n0);
  ok(menu !== gui && s.lab.state() === gui, `the menu opens and closes: GUI 0x${gui.toString(16)}, 0x${menu.toString(16)}, 0x${s.lab.state().toString(16)}`);
  ok(closed.some((x) => x.store === 'M' && x.posted) === atClose, `the menu's close ${atClose ? 'saves M' : 'saves nothing'}: ${JSON.stringify(closed)}`);
  if (!atClose) {
    const rec = pl.power('off');
    ok(rec?.power_save?.saved === true && pl.session === null, `the power lever's off saves M before the session closes: ${JSON.stringify(rec?.power_save)}`);
  } else pl.close_session();
  pl = open(file); s = pl.session;
  const p2 = prints(s), l2 = s.lab.store_log.nvram.loaded;
  ok(p2.includes('MlR.') && p2.includes('ElR.') && l2.includes('M') && l2.includes('E') && (atClose || p2.includes('BlR.')), `the next session restores M and E${atClose ? '' : ' and B'}: loaded ${l2}, prints ${p2}`);
  ok(s.get(BODY_SID) === value, `setting ${BODY_SID} kept: ${s.get(BODY_SID)}, want ${value} (${was} before)`);
  ok(s.lab.state() === gui, `the restored camera reaches the first start's screen: GUI 0x${s.lab.state().toString(16)}, want 0x${gui.toString(16)}`);
  // the lever's off with nothing changed: the application's save writes nothing, and the session closes at its call
  const clean = pl.power('off')?.power_save;
  ok(!!clean && clean.saved === false && clean.called !== null && pl.session === null, `the lever's off with nothing changed: ${JSON.stringify(clean)}`);
  // a setting changed without the menu, on the bodies that save at its close too: the application saves it at the
  // lever's off. E134's waits for its logger first (H-LOGGERINIT); without the logger's flag (the mutant) it waits for
  // good, nothing is saved, and the file keeps the value it had
  if (atClose) {
    if (MODEL === 'E134') {
      pl = open(file, 'no-loggerinit');
      pl.session.set(BODY_SID, was);
      const stuck = pl.power('off')?.power_save;
      ok(!!stuck && stuck.called === null && stuck.saved === false && /did not save its settings/.test(stuck.not_saved), `the mutant no-loggerinit saves nothing at the lever's off: ${JSON.stringify(stuck)}`);
      pl = open(file);
      ok(pl.session.get(BODY_SID) === value, `after it setting ${BODY_SID} is as the menu's close saved it: ${pl.session.get(BODY_SID)}, want ${value}`);
    } else pl = open(file);
    pl.session.set(BODY_SID, was);
    const off = pl.power('off')?.power_save;
    ok(!!off && off.called !== null && off.saved === true && pl.session === null, `the lever's off saves a setting changed since the menu's close: ${JSON.stringify(off)}`);
    pl = open(file);
    ok(pl.session.get(BODY_SID) === was, `setting ${BODY_SID} changed before the lever's off kept: ${pl.session.get(BODY_SID)}, want ${was}`);
    pl.close_session();
  }
  // the lever's off while a movie is recorded: the recording ends and the setting is saved (A-RELSEQ-1); without that
  // no save, said so (host/session.mjs), and the next session has the old value
  const rec = await recordingOff(out);
  ok(rec.rolling && rec.off.ok && rec.listed && rec.off.power_save.saved === true && rec.status === undefined && rec.now === value, `the lever's off while a movie is recorded saves the setting: ${rec.said}`);
  if (['E134', 'E139', 'E144'].includes(MODEL)) {
    const x = await recordingOff(path.join(out, 'open'), 'no-leverstop'), said = x.off.power_save?.not_saved ?? '';
    ok(x.rolling && x.off.ok && !x.listed && x.off.power_save.saved === false && /a movie was being recorded/.test(said) && x.status === said && x.lines.includes(`power:off: ${said}`), `the mutant no-leverstop says that nothing was saved: ${x.said}, stderr ${x.lines.slice(-1)}`);
    ok(x.now === was && x.after === undefined, `after it the next session has the setting as it was: ${x.said}; ${x.after}`);
  }
  // control 1: the file as it was before the save
  pl = open(before); s = pl.session;
  ok(prints(s).includes('MlR.') && s.get(BODY_SID) === was, `without the save the setting is not kept: prints ${prints(s)}, ${BODY_SID} = ${s.get(BODY_SID)}, want ${was}`);
  pl.close_session();
  // control 2: a document without a model (only E143, E146 and E147 wrote one)
  const { model: _, ...unnamed } = JSON.parse(fs.readFileSync(file, 'utf8'));
  let err = null;
  try { nvramDecode(unnamed, 'x'); } catch (e) { err = e; }
  ok(/names no model/.test(err?.message ?? ''), `a document without a model refused: ${err?.message ?? 'taken'}`);
  return { checks, bad };
}

// A setting changed after a picture, and the menu's close: the save refuses while the replace-info page counts 27
// replaced areas or more (E143 0x5003e85a), a count the firmware reads at address 0 without the boot's set-up of the
// page (menu.mjs nvram_load), where a picture leaves other bytes
export async function nvramShotSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { openSession } = await import('../host/session.mjs');
  const out = path.join(J, `out/test-nvram-shot-${MODEL}`);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const rs = await openSession({ nvram: path.join(out, 'nvram.json'), out, say: () => {} });
  try {
    const run = (...tokens) => tokens.map((t) => { const r = rs.step(t); ok(r.ok, `${t}: ${r.error}`); return r; }).at(-1);
    const get = () => run(`GET:${BODY_SID}`).setting?.value;
    const nv = () => rs.player.session.lab.store_log.nvram;
    const pictures = () => run('card-ls').card.filter((f) => !f.dir && /^DCIM.*\.JPG$/i.test(f.path)).length;
    run('wait:1500');
    ok(nv().loaded.length === 0, `the first session restores nothing: ${nv().loaded}`);
    for (const [k, value] of [[1, 300], [2, 180]]) {
      ok(get() !== value, `session ${k}: setting ${BODY_SID} is not ${value} yet`);
      run('s2', 'wait:1500');
      ok(pictures() === k, `session ${k}: ${pictures()} pictures on the card, want ${k}`);
      const n0 = nv().saves.length;
      run(`SET:${BODY_SID}=${value}`, 'menu', 'wait:800', 'menu', 'wait:800');
      const saves = nv().saves.slice(n0);
      ok(saves.some((x) => x.store === 'M' && x.posted), `session ${k}: the menu's close after a picture saves M: ${JSON.stringify(saves)}`);
      run('restart', 'wait:1500');
      ok(nv().loaded.includes('M') && get() === value, `after session ${k}: setting ${BODY_SID} is ${get()}, want ${value}; loaded ${nv().loaded}`);
    }
  } finally { rs.close(); }
  return { checks, bad };
}

// bin/play.mjs over HTTP (checks/lib/playhttp.mjs), HOME a fresh directory so that the default file is the test's own
export async function nvramHost() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const out = path.join(J, 'out/test-nvram-host');
  fs.rmSync(out, { recursive: true, force: true });
  const home = path.join(out, 'home');
  fs.mkdirSync(home, { recursive: true });
  process.env.OM_CHECK_OUT = out;
  const { Play } = await import('../checks/lib/playhttp.mjs');
  const env = { ...testCards(), HOME: home };
  delete env.OM_EMU_NVRAM;
  const file = path.join(home, '.om-emu/nvram-E143.json');
  const bytes = (f) => (fs.existsSync(f) ? fs.readFileSync(f).toString('base64') : null);
  // nvramFromEnv: the harness adds no --nvram off, so the default (or env's OM_EMU_NVRAM) decides
  const open = (tag, args, e = env) => Play.open(tag, ['--idle', 'off', '--a15', 'on', ...args], { env: e, nvramFromEnv: true });
  const store = async (pl) => (await pl.token_('STORE')).record.info.sha;
  const lineOf = (pl) => pl.lines.find((l) => /^play: (settings|--replay)/.test(l)) ?? '(none)';
  const used = (st) => st.stand_ins.filter((x) => x === 'S-NVRAM' || x === 'S-SETSAVE').join();
  // a setting changed (SET, the lab test's SID), then the menu opened and closed: the native menu-close save. The
  // visit alone changes no setting under control camapp 3, E143's default: the store's rules the menu entry re-runs
  // (property 1446's dependants 51, 53, 1259, 1261) were already applied by the start's changeMode; camapp 1 skipped
  // that call, so its visit moved them (docs/hle-gaps/4.3.md 4.3.33)
  const visit = async (pl) => {
    await pl.token_(`SET:${SID}=${VALUE}`);
    await pl.key('menu'); await pl.token_('WAIT:1000'); await pl.key('menu'); await pl.token_('WAIT:1500');
  };
  const sameInputs = (x, y) => JSON.stringify(x.map((e) => [e.input, e.frame, e.record?.info ?? null])) === JSON.stringify(y.map((e) => [e.input, e.frame, e.record?.info ?? null]));
  const sessionJson = (pl) => JSON.parse(fs.readFileSync(path.join(pl.out, 'session.json'), 'utf8'));

  // 1. the default: kept in ~/.om-emu/nvram-E143.json
  let pl = await open('first', []), d0, d1;
  try {
    ok(lineOf(pl) === `play: settings and clock kept in ${file} (S-NVRAM; --nvram off for a blank camera)`, `the default's line: ${lineOf(pl)}`);
    const st = await pl.status();
    ok(used(st) === 'S-NVRAM' && JSON.stringify(st.nvram?.loaded) === '[]' && st.gui === '0x0108', `the first session: ${used(st)} ${JSON.stringify(st.nvram)} ${st.gui}`);
    const sess = await pl.get('/api/session');
    ok(sess.nvram === file, `GET /api/session's nvram: ${sess.nvram}`);
    d0 = await store(pl);
    await visit(pl);
    d1 = await store(pl);
    const saves = (await pl.status()).nvram?.saves;
    ok(d0 !== d1 && saves >= 3, `the setting changed and the menu visit saves it (STORE ${d0} -> ${d1}, ${saves} saves)`);
  } finally { ok(await pl.close() === 0, 'the first session exits 0'); }
  const first = pl.out, firstLog = JSON.parse(fs.readFileSync(path.join(first, 'session.json'), 'utf8'));
  ok(fs.existsSync(file) && JSON.parse(fs.readFileSync(file, 'utf8')).model === 'E143', 'the default file written, naming E143');
  ok(firstLog.nvram?.start === null && firstLog.nvram.sessions.length === 1 && fs.existsSync(path.join(first, 'session.nvram.json')),
    `session.json records the start and session.nvram.json is beside it: ${JSON.stringify(firstLog.nvram)?.slice(0, 200)}`);
  const kept = bytes(file);

  // 2. the next session: M and E restored, the settings as the first left them
  pl = await open('second', []);
  try {
    const st = await pl.status();
    ok(JSON.stringify(st.nvram?.loaded) === '["M","E"]' && st.gui === '0x0108', `the second session restores M and E: ${JSON.stringify(st.nvram)} ${st.gui}`);
    ok(await store(pl) === d1, 'the second session starts with the first one\'s settings (STORE digest)');
    // another player meanwhile: a blank camera that keeps nothing, the file asked for by name refused, by the scripted
    // session too
    const before = bytes(file), other = await open('second-other', []);
    try {
      ok(/settings not kept: .* is in use by another player \(process \d+, /.test(lineOf(other)) && used(await other.status()) === 'S-SETSAVE', `a second player on the same file: ${lineOf(other)}`);
      await visit(other);
    } finally { await other.close(); }
    ok(bytes(file) === before, 'the second player saves nothing over the first one\'s settings');
    for (const [tool, args] of [['play.mjs', ['--no-browser', '--card', 'off', '--out', path.join(out, 'refused')]], ['session.mjs', ['--model', 'E143']]]) {
      const r = spawnSync(process.execPath, [path.join(J, 'bin', tool), ...args, '--nvram', file, ...(tool === 'session.mjs' ? ['wait:1'] : [])], { cwd: REPO, env, encoding: 'utf8', timeout: 120000 });
      ok(r.status !== 0 && /S-NVRAM .* is in use by another player/.test(r.stderr) && !/play: http/.test(r.stdout), `${tool} --nvram on a held file: rc ${r.status} ${r.stderr.slice(-300)}`);
    }
  } finally { await pl.close(); }
  ok(!fs.existsSync(`${file}.lock`), 'a clean stop lets go of the file');
  const afterSecond = bytes(file);

  // 3. --replay of the first session: its record, in memory; the file untouched. From session.json, from session.jsonl
  // (its session.nvram.json beside it), and without the record (a blank camera: it diverges)
  for (const [tag, log] of [['replay-json', path.join(first, 'session.json')], ['replay-jsonl', path.join(first, 'session.jsonl')]]) {
    pl = await open(tag, ['--replay', log]);
    try {
      ok(lineOf(pl).startsWith('play: --replay: each session starts from the kept state its log records'), `${tag}'s line: ${lineOf(pl)}`);
      const st = await pl.wait_phase((x) => x.phase === 'running', 300);
      ok(used(st) === 'S-NVRAM' && sameInputs(await pl.log(), firstLog.inputs), `${tag}: the inputs' frames and STORE digests are the first session's`);
    } finally { await pl.close(); }
    ok(JSON.stringify(sessionJson(pl).nvram) === JSON.stringify(firstLog.nvram), `${tag}: its session.json records the same start`);
  }
  const stripped = path.join(out, 'stripped.json');
  fs.writeFileSync(stripped, JSON.stringify({ ...firstLog, nvram: undefined }));
  pl = await open('replay-blank', ['--replay', stripped]);
  try {
    ok(lineOf(pl).startsWith('play: --replay: the log kept no state'), `the stripped log's line: ${lineOf(pl)}`);
    const st = await pl.wait_phase((x) => x.phase === 'running', 300);
    ok(used(st) === 'S-SETSAVE' && !sameInputs(await pl.log(), firstLog.inputs), 'negative control: without the record the replay is a blank camera and does not repeat the session');
  } finally { await pl.close(); }
  ok(bytes(file) === afterSecond, 'the replays leave the kept file as it was');

  // 4. the opt-out: --nvram off, OM_EMU_NVRAM=off: a blank camera, the file untouched; OM_EMU_NVRAM=FILE
  for (const [tag, args, e, want] of [['off-flag', ['--nvram', 'off'], env, '--nvram off'], ['off-env', [], { ...env, OM_EMU_NVRAM: 'off' }, 'OM_EMU_NVRAM off']]) {
    pl = await open(tag, args, e);
    try {
      ok(lineOf(pl).startsWith(`play: settings not kept (${want})`), `${tag}'s line: ${lineOf(pl)}`);
      const st = await pl.status();
      ok(used(st) === 'S-SETSAVE' && st.nvram === undefined, `${tag}: ${used(st)}`);
      ok(await store(pl) !== d1, `${tag}: a fresh camera, not the kept settings`);
    } finally { await pl.close(); }
  }
  const other = path.join(out, 'other.json');
  pl = await open('env-file', [], { ...env, OM_EMU_NVRAM: other });
  try {
    ok(lineOf(pl).startsWith(`play: settings and clock kept in ${other} `) && used(await pl.status()) === 'S-NVRAM', `OM_EMU_NVRAM=FILE's line: ${lineOf(pl)}`);
    const sw = await pl.req('POST', '/api/model', { model: 'E146' });
    ok(sw[0] === 409 && /cannot switch/.test(Buffer.from(sw[2]).toString()), `a model switch with a named file refused: ${sw[0]}`);
  } finally { await pl.close(); }
  ok(fs.existsSync(other), 'OM_EMU_NVRAM=FILE written');
  ok(bytes(file) === afterSecond, 'the opt-outs and another file leave the default file as it was');

  // 5. per model: E146 and E144 keep their own files; E143's refused on both
  const f146 = path.join(home, '.om-emu/nvram-E146.json');
  pl = await open('e146', ['--model', 'E146']);
  try {
    ok(lineOf(pl).includes(f146) && used(await pl.status()) === 'S-NVRAM', `E146's line: ${lineOf(pl)}`);
    await visit(pl);
  } finally { await pl.close(); }
  ok(fs.existsSync(f146) && JSON.parse(fs.readFileSync(f146, 'utf8')).model === 'E146' && bytes(file) === afterSecond, 'E146 writes its own file, E143\'s stays as it was');
  const node = (args) => spawnSync(process.execPath, [path.join(J, 'bin/play.mjs'), '--no-browser', '--card', 'off', '--idle', 'off', '--out', path.join(out, 'refused'), ...args],
    { cwd: REPO, env, encoding: 'utf8', timeout: 120000 });
  let r = node(['--model', 'E146', '--nvram', file]);
  ok(r.status === 1 && r.stderr.includes('the state of a E143, not of this E146') && !/play: http/.test(r.stdout), `E143's file on E146 refused: rc ${r.status} ${r.stderr.slice(0, 300)}`);
  r = node(['--model', 'E144', '--nvram', file]);
  ok(r.status === 1 && r.stderr.includes('the state of a E143, not of this E144'), `E143's file on E144 refused: rc ${r.status} ${r.stderr.slice(0, 300)}`);
  const f144 = path.join(home, '.om-emu/nvram-E144.json');
  pl = await open('e144', ['--model', 'E144']);
  try {
    ok(lineOf(pl).includes(f144) && used(await pl.status()) === 'S-NVRAM', `E144's line: ${lineOf(pl)}`);
  } finally { await pl.close(); }
  ok(fs.existsSync(f144) && JSON.parse(fs.readFileSync(f144, 'utf8')).model === 'E144' && bytes(file) === afterSecond, 'E144 writes its own file, E143\'s stays as it was');

  // 6. a settings file that cannot be written while the player runs: said once, the camera runs on, and the end's try
  // keeps what it set
  // (a directory with something in it in the file's place, as fileUnits: root too cannot write there)
  const hard = path.join(out, 'hard/n.json'), aside = `${hard}.aside`;
  const block = () => { if (fs.existsSync(hard)) fs.renameSync(hard, aside); fs.mkdirSync(path.join(hard, 'x'), { recursive: true }); };
  const unblock = () => { fs.rmSync(hard, { recursive: true, force: true }); if (fs.existsSync(aside)) fs.renameSync(aside, hard); };
  pl = await open('unwritable', ['--nvram', hard]);
  try {
    block();
    await visit(pl);
    const st = await pl.status(), said = pl.lines.filter((l) => l.startsWith(`play: the settings were not kept in ${hard}: `));
    ok(st.phase === 'running' && said.length === 1, `a save that fails: ${st.phase}, ${JSON.stringify(said)}`);
  } finally { unblock(); ok(await pl.close() === 0, 'the session with a failed save exits 0'); }
  pl = await open('unwritable-next', ['--nvram', hard]);
  try { ok(await store(pl) === d1, 'the settings of the failed save are kept at the end'); } finally { await pl.close(); }

  // and one that still cannot be written at the end: that they are lost is said too, last (it said "at the end")
  const kept2 = bytes(hard);
  pl = await open('unwritable-end', ['--nvram', hard]);
  try {
    block();
    await pl.token_(`SET:${SID}=84`);
    await pl.key('menu'); await pl.token_('WAIT:1000'); await pl.key('menu'); await pl.token_('WAIT:1500');
  } finally { await pl.close(); unblock(); }
  const lost = pl.lines.filter((l) => /^play: the settings were not kept in .*: what they were changed to since the last save is lost$/.test(l));
  ok(lost.length === 1 && kept2 !== null && bytes(hard) === kept2, `a write that fails at the end too: ${JSON.stringify(pl.lines.slice(-3))}`);

  // 7. an --out directory used again: the second run's log alone, and nothing of what the first one started from
  const again = path.join(out, 'again'), names = () => fs.readdirSync(again).sort().join();
  const session = (...args) => spawnSync(process.execPath, [path.join(J, 'bin/session.mjs'), '--model', 'E143', '--out', again, ...args], { cwd: REPO, env, encoding: 'utf8', timeout: 300000 });
  const logged = () => fs.readFileSync(path.join(again, 'session-1.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l).input);
  const r1 = session('--nvram', file, 'GET:571'), n1 = names(), l1 = logged(), r2 = session('GET:571', 'SET:571=3348'), l2 = logged();
  ok(r1.status === 0 && n1 === 'session-1.json,session-1.jsonl,session-1.nvram.json' && l1.length > 0, `the first run in ${again}: rc ${r1.status} ${n1}`);
  ok(r2.status === 0 && names() === 'session-1.json,session-1.jsonl' && JSON.stringify(l2) === JSON.stringify(JSON.parse(fs.readFileSync(path.join(again, 'session-1.json'), 'utf8')).inputs.map((e) => e.input)),
    `the second: rc ${r2.status} ${names()} ${JSON.stringify(l2)}`);
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv[2] ?? 'all';
  partNamed(which, ['all', 'units', 'lab', 'power', 'shot', 'body', 'host']);
  let failed = 0;
  for (const [name, f] of [['units', nvramUnits], ['lab', nvramSessions], ['power', nvramPowerSession], ['shot', nvramShotSession], ['body', nvramBodySession], ['host', nvramHost]]) {
    if (which !== name && (which !== 'all' || name === 'body')) continue;
    const r = await f();
    console.log(`S-NVRAM ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
