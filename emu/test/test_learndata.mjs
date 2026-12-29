// The learning data of MDET's kinds, loaded natively onto the bus (docs/hle-gaps/4.3.md 4.3.99; src/lab/mdet.mjs,
// S-RESNAND's learning and serve in src/lab/resnand.mjs):
//   learnUnits     without firmware: the bus backs the range of learning_data_load's destination and nothing beside
//                  it (a range that meets another is refused); S-RESNAND holds a record the host gives past its
//                  extract, looked up as res_read does, and serves the one access that asks for it, whole, onto the
//                  bus; controls: a host without it, bytes of another digest, another access, a destination in the DRAM
//   learnSession   (E143, E146, E147; needs the body's .BIN or its unpacked large-data block) a default session, MDET
//                  on core 3: at each kind of the subject-detection setting the bytes at 0x9511ca00 have the sha256 of
//                  the kind's item (MODELS res_nand.learning_sha256), each change replaces the last kind's, a kind
//                  already loaded is not read again, S-LEARNDATA is not in use and MDET_DL logs no error (its codes are
//                  0x31100...). The control, the same session on a host without the items: S-LEARNDATA answers and the
//                  range stays zero. On E143 the same on the lab CPU (--cpu3 stand-in; not with OM_NAND_CTL=native, where
//                  the lab CPU's access has no answer for the items and S-LEARNDATA stays)
//   OM_EMU_MODEL=E146 node emu/test/test_learndata.mjs [--pure]
import { createHash } from 'node:crypto';
import { createMachine } from '../src/machine.mjs';
import { busRanges } from '../src/dev/bus.mjs';
import { ResNand, ResNandError } from '../src/lab/resnand.mjs';
import { NandError } from '../src/fw/nand.mjs';
import { MODEL, MODEL_INFO } from '../src/fw/model.mjs';
import { FACTS } from '../src/fw/ports.mjs';
import { STORAGE_E143 } from '../src/fw/facts-const.mjs';
import { hex8 as h8 } from '../src/util/hex.mjs';

const sha = (b) => createHash('sha256').update(b).digest('hex');
const throwsAs = (fn, cls, re) => { try { fn(); return false; } catch (e) { if (!(e instanceof cls)) throw e; return re.test(e.message); } };
const tester = () => { const bad = []; let checks = 0; return { bad, get checks() { return checks; }, ok: (c, what) => { checks++; if (!c) bad.push(what); } }; };

// the bus range the items go to: MODELS E143 mdet.learning, the same on E146 and E147 (FACTS, D)
const DEST = 0x9511CA00, SIZE = 0x8F3000;

export function learnUnits() {
  const t = tester(), { ok } = t;
  for (const m of ['E146', 'E147']) ok(FACTS[m].mdet.learning.dest === DEST && FACTS[m].mdet.learning.size === SIZE, `${m}: the learning data goes to ${h8(FACTS[m].mdet.learning.dest)}`);
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }), { bus } = m.devices;
  ok(bus.span(DEST, SIZE) && !bus.span(DEST - 0x1000, 0x1000) && !bus.span(0x95A10000, 1) && !bus.dram(DEST), 'the bus backs the learning data\'s pages, not the ones beside them');
  const ranges = (learning) => busRanges(0x20000000, { learning });
  ok(ranges([DEST, DEST + SIZE]).some(([lo, hi, n]) => n === 'learning data' && lo === 0x9511C000 && hi === 0x95A10000) &&
    throwsAs(() => ranges([0x95F00000, 0x96000000]), Error, /clear of the other ranges/), 'the range in whole pages; one that meets the live-view banks is refused');
  // S-RESNAND on a small record: a table as the loader leaves it, the host's extract without the record
  const REC = 0x496C0800, N = 0x2000, bytes = Uint8Array.from({ length: N }, (_, i) => (i * 7 + (i >> 8)) & 0xff), words = new Map(), info = MODEL_INFO.res_nand;
  const MAP = 0xA0001000, TABLE = 0xA0002000, SUBS = 0xA0003000;
  words.set(info.size + 0x68, MAP); words.set(SUBS + 4 * 11, TABLE); words.set(TABLE + 16, REC); words.set(TABLE + 20, N);
  const sim = { m, u32: (a) => words.get(a) ?? 0, read: (a, n) => (a === info.size + 0x66 ? Uint8Array.of(0xFC, 0xD0) : a === MAP + 14 ? Uint8Array.of(11) : new Uint8Array(n).fill(0xFF)) };
  const make = (large, digest = sha(bytes)) => {
    const r = new ResNand({ lab: { sim }, env: { createHash } }, { ...info, learning_sha256: ['', digest] }, { areas: [], read: () => { throw new NandError('not kept'); }, ...(large && { large }) });
    r.tables = {}; r.subAt = [0, SUBS];
    return r;
  };
  const asked = [], r = make((a, n) => { asked.push([a, n]); return bytes.slice(); }), READ = STORAGE_E143.nand.read, FROM = 0x60000000;
  ok(r.learning(0x800F, 1, N) === true && JSON.stringify(asked) === JSON.stringify([[REC, N]]), `S-RESNAND: item 1 of type 0x800f looked up through the map and its sub-table, read from the host: ${JSON.stringify(asked)}`);
  ok(!r.serve(READ, N, DEST, REC + 0x800, FROM) && !r.serve(READ, N - 16, DEST, REC, FROM) && !r.serve(0x10100, N, DEST, REC, FROM), 'S-RESNAND: another address, length or operation is not the held record\'s');
  ok(throwsAs(() => r.serve(READ, N, 0xA0100000, REC, FROM), ResNandError, /no bus range below the DRAM/) && throwsAs(() => r.serve(READ, N, 0x94A12A00, REC, FROM), ResNandError, /no bus range/),
    'S-RESNAND: a destination in the DRAM, or one nothing backs, is refused');
  const got = new Uint8Array(N + 16);
  ok(r.serve(READ, N, DEST, REC, FROM) && (bus.read(DEST, got), sha(got.subarray(0, N)) === sha(bytes)) && got.subarray(N).every((v) => v === 0) && !r.serve(READ, N, DEST, REC, FROM), 'S-RESNAND: the read puts the record on the bus, once');
  ok(make(null).learning(0x800F, 1, N) === false && make(() => null).learning(0x800F, 1, N) === false && make(() => bytes).learning(0x800A, 1, N) === false, 'S-RESNAND: a host without the record, and a type the map gives no sub-index, have none');
  ok(throwsAs(() => make(() => bytes, sha(bytes.subarray(1))).learning(0x800F, 1, N), ResNandError, /is not the body's/) && throwsAs(() => make(() => bytes).learning(0x800F, 1, N + 16), ResNandError, /want/), 'S-RESNAND: bytes of another digest and a record of another size are refused');
  return t;
}

export async function learnSession() {
  const t = tester(), { ok } = t;
  const want = MODEL_INFO.res_nand?.learning_sha256;
  if (!want) { ok(false, `${MODEL} has no learning data (E143, E146 and E147 do)`); return t; }
  const { loadImage, loadBlock, loadNand } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  const SETTING = settingNames(MODEL).id('MODE_SUBJECT_DETECT');
  // fn({s, m, at}): at() the sha256 of the bus range; set(kind) the setting, then lab time for the requests and offers
  const run = async (what, { nand = loadNand(), ...opts }, fn) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, card: 'off', nvram: 'off', ...opts },
      { rom: loadImage(), resBlock: loadBlock(), nand, createHash, wallClock: () => performance.now() / 1000 });
    try {
      pl.open_session();
      const s = pl.session, lab = s.lab, bus = lab.sim.m.devices.bus, idle = (ms) => s.idle_slice(lab.lab_time() + ms * 1e6), b = new Uint8Array(SIZE);
      s.scene_input({ liveview: true });
      idle(100);
      s.key('s1', 'down'); s.camapp.pump(); idle(100); s.key('s1', 'up'); s.camapp.pump();   // the date prompt goes
      idle(300);
      const set = (kind) => { s.step(`SET:${SETTING}=${kind}`); for (let i = 0; i < 5; i++) idle(80); };
      const at = () => { bus.read(DEST, b); return sha(b); }, errs = () => [...lab.kernel.errors, ...(s.cpu3?.errlogs ?? [])].map(([c]) => h8(c >>> 0));
      await fn({ pl, s, m: s.camapp.mdet, set, at, zero: () => (at(), b.every((v) => v === 0)), errs });
    } catch (e) { ok(false, `${what}: ${e.stack.slice(0, 900)}`); }
    try { pl.close_session(); } catch { /* closed */ }
  };
  const loads = (what, native) => ({ pl, m, set, at, zero, errs }) => {
    ok(zero(), `${what}: nothing at ${h8(DEST)} before MDET starts`);
    const e0 = errs().length;
    want.forEach((w, item) => {
      set(item + 1);
      const h = at();
      ok(h === w && m.loads.at(-1) === item && m.loads.length === item + 1, `${what}: kind ${item + 1}: the bus holds item ${item} (${h.slice(0, 8)}, want ${w.slice(0, 8)}; loads ${m.loads})`);
    });
    const n = m.loads.length;
    set(want.length);
    ok(m.loads.length === n, `${what}: the same kind again is not read again: ${m.loads}`);
    set(1);
    const used = pl.stand_ins_in_use();
    ok(at() === want[0] && m.unloaded === 0 && m.native === native && !used.includes('S-LEARNDATA') && used.includes('S-RESNAND') && !errs().slice(e0).some((c) => /^0x31100/.test(c)),
      `${what}: kind 1's item back; S-LEARNDATA not in use (${m.unloaded}), S-RESNAND is; MDET logs no error (${[...new Set(errs().slice(e0))]})`);
  };
  await run(MODEL, {}, loads(MODEL, true));
  await run('control, a host without the items', { nand: { ...loadNand(), large: undefined } }, ({ pl, m, set, zero }) => {
    set(1); set(2);
    ok(m.loads.join() === '0,1' && m.unloaded === 2 && zero() && pl.stand_ins_in_use().includes('S-LEARNDATA'), `control, a host without the items: S-LEARNDATA answers (${m.unloaded} of ${m.loads.length}) and nothing is copied`);
  });
  if (MODEL === 'E143' && process.env.OM_NAND_CTL !== 'native') await run('--cpu3 stand-in', { cpu3: 'stand-in' }, loads('--cpu3 stand-in', false));
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = learnUnits(), s = process.argv.includes('--pure') ? null : await learnSession(), bad = [...u.bad, ...(s?.bad ?? [])];
  console.log(`the learning data: units ${u.checks - u.bad.length}/${u.checks}${s ? `, ${MODEL} ${s.checks - s.bad.length}/${s.checks}` : ''}`);
  bad.forEach((x) => console.log('  ', x));
  process.exit(bad.length ? 1 : 0);
}
