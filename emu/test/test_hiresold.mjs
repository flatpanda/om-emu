#!/usr/bin/env node
// High Res Shot on a tripod on the bodies before the OM-1 under control camapp 1 (docs/model-survey.md finding 218;
// src/lab/camapp.mjs release_highres, src/lab/rec.mjs hires_shot, src/fw/facts-hires.mjs).
//   hiresOldUnits    (no firmware) the composition in these bodies' pitches; the slave ASIC's transfers from MM's pool;
//                    the refusals of release_highres, release_series and release_start, with OM_EMU_MODEL one of these
//                    bodies (on the OM bodies High Res Shot is refused before them)
//   hiresOldRules    (every body's block) hiresRecord, hiresPool and windowHalves, with controls on changed copies; on
//                    E143, E146 and E147 the pool is the board's hires_pool
//   hiresOldSession  (E139, E144 and their siblings) one press, eight frames, one .JPG of the body's own High Res
//                    size, its picture the scene's; an ordinary picture after it and PLAY; on E139 stripes of a pixel
//                    and a half of the sensor are in the 10368 x 7776 file and not with the mutant hires-noshift; the
//                    bus window's two moved places; the handheld form refused by name
//   hiresOldCases    (the same bodies) what is on beside it: a white-balance, G-M or ISO bracket, and on E148, whose
//                    High Res Shot is no drive, a self timer and a sequential drive, each refused by name with no file,
//                    no scene kept and a High Res Shot after them; on E134 the file on the second card, whose data go
//                    from MM's pool to the slave ASIC (S-SASICFILE)
//   node emu/test/test_hiresold.mjs [units|rules|session|cases]
import { openRelease, checker } from './test_relseq.mjs';
import { setGroup } from './test_seqframes.mjs';
import { notRun } from './testrun.mjs';

const J = JSON.stringify, hex = (v) => `0x${(v >>> 0).toString(16)}`;
// the drive with High Res Shot in effect (E148: MODE_PIXSHIFT_SR_MENU), and the file's size at the quality it sets (X)
const DRIVE = 36, MENU = { E148: 771 };
export const HIRES_OLD = { E144: [8160, 6120], E139: [10368, 7776], E148: [8160, 6120], E134: [8160, 6120], E137: [8160, 6120], E125: [8160, 6120] };
// facts-hires.mjs by the body (X, D): the kind's place, the quality's, the size's and the compression's; the pool
const RECORDS = { E144: [29456, 28688, 28704, 28708], E148: [29464, 28696, 28712, 28716], E139: [26816, 26048, 26064, 26068], E134: [26816, 26048, 26064, 26068],
  E137: [25676, 24908, 24924, 24928], E125: [24932, 24164, 24180, 24184] };
const POOLS = { E144: [0xc4000000, 0xdc740000], E148: [0xc4000000, 0xdc740000], E139: [0xbfa3b000, 0xf841e400], E134: [0xbfa3b000, 0xf841e400], E125: [0xbfa3b000, 0xf841e400], E137: [0xc4000000, 0xdbe07940] };
const tried = (f) => { try { return f(); } catch (e) { return `throws: ${e.message}`; } };

export async function hiresOldUnits() {
  const u = checker(), { ok } = u;
  const { compose, OLD_SHAPE, frameBytes } = await import('../src/lab/hirescomp.mjs'), { packRow, unpackRow } = await import('../src/dev/imgraw.mjs');
  // eight frames of a slope along x and y: the composed frame has it, its pixel two to one of the sensor's
  const SHIFTS = [[0, 0], [10, 0], [0, 10], [10, 10], [5, 5], [-5, 5], [5, -5], [-5, -5]], { frame: G, composed: C } = OLD_SHAPE;
  const sb = G.stride / 10 * 16, db = C.stride / 10 * 16, step = frameBytes(G), row = new Uint16Array(G.stride), out = new Uint16Array(C.stride), b = new Uint8Array(sb);
  let far = 0, rows = 0, reads = true;
  compose({ sources: SHIFTS.map((_, k) => k * step), to: 0x1000 }, SHIFTS, (a, n) => {
    const k = Math.floor(a / step), y = (a % step) / sb, [sx, sy] = SHIFTS[k].map((v) => v / 10);
    if (!Number.isInteger(y) || y >= G.height || n !== sb) reads = false;
    for (let x = 0; x < G.width; x++) row[x] = 300 + (x + sx) / 4 + (y + sy) / 4;
    packRow(row, b);
    return b;
  }, (a, d) => {
    const Y = (a - 0x1000) / db;
    rows += 1;
    if (d.length !== db || !Number.isInteger(Y)) reads = false;
    if (Y % 401) return;
    unpackRow(d, out);
    for (let X = 16; X < C.width - 16; X += 7) far = Math.max(far, Math.abs(out[X] - (300 + (X + 16) / 8 + (Y + 16) / 8)));
  }, OLD_SHAPE);
  ok(reads && rows === C.height && far <= 1.5, `a slope over the eight frames is the composed one's, ${rows} rows: at most ${far} off`);
  ok(step === 32798208 && frameBytes(C) === 129658880, `the frames' and the composed one's bytes are REC's own words: ${step}, ${frameBytes(C)}`);
  const { ON_LAB_MODEL } = await import('../src/fw/model.mjs');
  const { CamApp } = await import('../src/lab/camapp.mjs');
  const at = (hand, more = {}, why = null) => tried(() => Object.assign(Object.create(CamApp.prototype), { aebkt: null, focus_set: () => false, s: { opts: {}, lab: { get: () => hand }, storage: { rec: { hires_no: () => why } } }, ...more }).release_highres({ handheld: 9, others: [] }, 'the drive'));
  ok(ON_LAB_MODEL || /handheld form \(setting 9 at 1/.test(at(1)) && /in an AE bracket$/.test(at(0, { aebkt: {} })) && /in Focus BKT$/.test(at(0, { focus_set: () => true })) && /not modelled: no rule$/.test(at(0, {}, 'no rule')), `refused by name: ${J([at(1), at(0, { aebkt: {} }), at(0, { focus_set: () => true }), at(0, {}, 'no rule')])}`);
  const own = at(0);
  ok(ON_LAB_MODEL ? /is not modelled$/.test(own) : own.left === 8 && own.whole && own.ms === 0, `a tripod's: ${J(own)}`);
  // what may be on beside it, by a release's own start: the setting 8 alone (E148) or the drive 36 has it in effect
  const { DRIVE_NORMAL, DRIVE_SELF, CONTINUE_LOW } = await import('../src/lab/drive.mjs');
  const rec = (more) => ({ take: 0, drive: DRIVE_NORMAL, seconds: 0, cont: 0, silent: 0, highres: 0, procap: 0, ...more }), begun = [];
  const drive_ids = { drive: 7, highres: 8, handheld: 9, records: new Map([[0, rec()], [4, rec({ drive: DRIVE_SELF, seconds: 2 })], [11, rec({ take: 1, cont: CONTINUE_LOW })], [36, rec({ take: 1, highres: 1 })], [38, rec({ take: 1, highres: 1, drive: DRIVE_SELF, seconds: 2 })]]),
    speed: { low: [41, 41], high: [41, 41] }, limit: { low: [null, null], high: [null, null] },
    others: [['MODE_BRACKET_WB', 5, null], ['MODE_BRACKET_WB_G', 6, null], ['MODE_BRACKET_ISO', 10, null]] };
  const start = (v) => {
    begun.length = 0;
    const get = (id) => ({ 41: 50, ...v })[id] ?? 0, c = { aebkt: null, series: null, drive_ids, log: [], touch_held: false, native_shot_started: false, native_cbs_step: new Set(), release: 0, s: { opts: {}, lab: { get }, storage: { rec: { hires_no: () => null } } } };
    for (const n of ['expose_release', 'post', 'timer_start', 'series_start', 'release_expose', 'tick']) c[n] = () => { begun.push(n); };
    Object.assign(c, { aebkt_sync() {}, release_refused() {}, focus_set: () => 0, release_bulb: () => null });
    return tried(() => Object.setPrototypeOf(c, CamApp.prototype).release_start()) ?? begun.join(' ');
  };
  if (!ON_LAB_MODEL) {
    ok([start({ 8: 1 }), start({ 7: 36 })].every((x) => /expose_release .*series_start/.test(x)), `it starts: ${start({ 8: 1 })}`);
    for (const v of [{ 7: 4, 8: 1 }, { 7: 38 }]) ok(/High Res Shot .* after the self timer \(the drive's setting 7 at \d+\) is not modelled$/.test(start(v)) && !begun.length, `with the self timer refused before anything starts: ${start(v)}, ${begun}`);
    ok(/High Res Shot .* \(setting 8 at 1\) in a sequential drive \(setting 7 at 11\) is not modelled$/.test(start({ 7: 11, 8: 1 })) && !begun.length, `in a sequential drive: ${start({ 7: 11, 8: 1 })}`);
    for (const [n, id] of drive_ids.others) for (const v of [{ 8: 1 }, { 7: 36 }]) { const e = start({ ...v, [id]: 1 }); ok(new RegExp(`High Res Shot .* with ${n} \\(setting ${id}\\) at 1$`).test(e) && !begun.length, `with ${n}: ${e}`); }
    ok(/timer_start$/.test(start({ 7: 4 })) && /series_start tick$/.test(start({ 7: 11 })) && /release_expose tick$/.test(start({ 5: 1 })), `control: without it the timer, the series and the bracket's shot start: ${J([start({ 7: 4 }), start({ 7: 11 }), start({ 5: 1 })])}`);
  }
  // S-SASICFILE's transfers of a buffer in MM's pool, which the simulator's memory has not
  const { SlaveFile } = await import('../src/lab/sasicfile.mjs'), POOL = 0xcf48cd00, NEAR = 0x20000000, SLAVE = 0x1000, N = 0x800;
  const pool = new Uint8Array(N).map((_, i) => i * 7), near = new Uint8Array(N).map((_, i) => i * 5), args = [POOL, SLAVE, N, 0, 0], page = 0x100;
  const memory = (a) => { if (a !== NEAR) throw new Error(`E14 at ${hex(a)}`); return near; };
  const sim = { u32: (a) => args[(a - page) / 4], read: (a) => memory(a).slice(), write: (a, b) => memory(a).set(b),
    m: { devices: { bus: { backs: (a) => a === POOL, span: () => true, read: (a, b) => b.set(pool), write: (a, b) => pool.set(b) } } } };
  const side = Object.assign(new SlaveFile({ lab: { sim } }, { card_info: 0 }), { _inside: () => true });
  const send = (at, out) => { args[0] = at; return tried(() => side._transfer({ finish: () => 'done' }, { a0: page, mdr: 0 }, out)); };
  const sent = [send(POOL, true), J([...side._read(SLAVE, N)]) === J([...pool]), send(NEAR, true), J([...side._read(SLAVE, N)]) === J([...near]), send(POOL, false), J([...pool]) === J([...near])];
  ok(J(sent) === J(['done', true, 'done', true, 'done', true]), `the slave ASIC's transfers from and to the pool, and from the DRAM: ${J(sent)}`);
  return u;
}

export async function hiresOldRules() {
  const u = checker(), { ok } = u, fs = await import('node:fs'), path = await import('node:path');
  const { hiresRecord, hiresPool, windowHalves } = await import('../src/fw/facts-hires.mjs'), { MODELS, romPath } = await import('../src/fw/models.mjs'), { boardOf } = await import('../src/fw/board.mjs');
  for (const m of Object.keys(MODELS)) {
    const file = path.join(new URL('../../', import.meta.url).pathname, romPath(MODELS[m]));
    if (!fs.existsSync(file)) { notRun(`High Res Shot's rules on ${m}`, 'its main block is not unpacked'); continue; }
    const img = new Uint8Array(fs.readFileSync(file)), R = tried(() => hiresRecord(img)), P = tried(() => hiresPool(img)), want = RECORDS[m], board = tried(() => boardOf(m).hires_pool ?? null);
    if (want) ok(J([R.kind?.at, R.quality?.at, R.size?.at, R.compression?.at]) === J(want) && R.kind.tripod === 20 && R.count === 236 && R.shots === 56 && R.entry === (m === 'E134' ? 288 : 284) && J(P) === J(POOLS[m]) && windowHalves(img), `${m}: ${J(R)}, the pool ${J(P)}`);
    else if (board) ok(J(P) === J(board) && !windowHalves(img), `${m}: the pool ${[...P].map(hex)}, the board's ${board.map(hex)}`);
    else ok(/^throws/.test(P), `${m}: no such pool: ${J(P)}`);
    if (m !== 'E144') continue;
    const copy = img.slice(), at = img.findIndex((v, p) => v === 0xfa && img[p + 1] === 0x45 && img[p + 4] === 0xa5 && img[p + 5] === 20 && img[p + 6] === 0xc9);
    copy[at + 5] ^= 1;
    ok(at > 0 && /0 tests/.test(tried(() => hiresRecord(copy))), `control: without the test of the kind: ${J(tried(() => hiresRecord(copy)))}`);
    const twice = img.slice();
    twice.set(img.subarray(at, at + 32), 0x100);
    ok(/2 tests/.test(tried(() => hiresRecord(twice))), `control: two of them: ${J(tried(() => hiresRecord(twice)))}`);
  }
  return u;
}

export async function hiresOldSession() {
  const u = checker(), { ok } = u, { MODEL } = await import('../src/fw/model.mjs'), size = HIRES_OLD[MODEL];
  if (!size) { ok(false, `${MODEL}: not one of ${Object.keys(HIRES_OLD)}`); return u; }
  const { decodeJpeg } = await import('../refs/jpeg.mjs'), { openVolume } = await import('../refs/volume.mjs'), { stripes, resolved, against } = await import('./test_highres.mjs');
  const x = await openRelease(undefined, { camapp: '1' }), { s, cam } = x, { lab } = s, bus = lab.sim.m.devices.bus, { ids, put, mode, scene } = await hands(x);
  const picture = (file) => { const v = openVolume((lba, n) => s.storage.card.read(lba, n)); return decodeJpeg(v.data(v.find(file.path.slice(3).replaceAll('\\', '/')))); };
  try {
    scene({ preset: 'chart' });
    mode(true);
    if (ids.handheld !== null) {
      put(ids.handheld, 1);
      const e = tried(() => x.shoot(500));
      ok(/S-RELSEQ: High Res Shot .* is not modelled in its handheld form/.test(e) && x.files().length === 0, `the handheld form: ${String(e).slice(0, 200)}, ${x.files().length} files`);
      for (const k of ['s2', 's1']) x.edge(k, 'up', 300);
      put(ids.handheld, 0);
    }
    const rec = s.storage.rec, wins = [], own = bus.winregWrite.bind(bus);
    bus.winregWrite = (o, v, ...rest) => { if (o === 0x58) wins.push(v >>> 0); return own(o, v, ...rest); };
    x.shoot(2500);
    const im = cam.images.at(-1), last = rec.images.at(-1);
    ok(x.files().length === 1 && cam.images.length === 1 && im.file?.pixels?.join() === size.join() && im.size.join() === size.join(), `one press, one file, ${im?.file?.path}, ${im?.file?.pixels}`);
    ok(last.high?.frames === 8 && last.encoded === 1 && last.reply.status === 0 && last.reply.size === im.file.size && last.high.drawn === 2, `the composition once, its eight frames of two drawings: ${J(last.high)}, ${J(last.reply)}`);
    ok(cam.views.size === 1 && cam.release === im.release + 7, `the first frame's view kept alone, eight releases: ${[...cam.views.keys()]}, ${cam.release}`);
    ok(x.posts.map(([, n]) => n).join(' ').startsWith('START_SHOOTING_PICTURE START_EXPOSE START_THROUGH_IMAGE_PROCESS END_EXPOSE END_SHOOTING_PICTURE'), `the callbacks: ${x.posts.map(([, n]) => n)}`);
    // REC writes the file's header through the window, moved from its rest at 0x76 and put back
    const rest = lab.sim.u32(0x98100058) >>> 0;
    ok(wins.length >= 2 && wins.some((v) => v >>> 8 !== 0x76) && wins.at(-1) >>> 8 === 0x76 && rest === wins.at(-1) && bus.third.rest === null, `the bus window moved and at rest again: ${wins.map(hex)}, ${hex(rest)}`);
    const pic = picture(im.file), near = against(pic, s.picture_frame(cam.views.get(im.release)));
    ok(pic.width === size[0] && pic.height === size[1] && near.far < 6 && near.spread > 60, `the file is ${pic.width} x ${pic.height}, its picture the scene's: ${J(near)}`);
    const used = x.pl.stand_ins_in_use();
    ok(['S-HIRESCOMP', 'A-HIRESCOMP-1', 'A-HIRESCOMP-3', 'S-RAWSCENE', 'H-SHOTALLOC', 'S-JPEGENC'].every((n) => used.includes(n)), `the stand-ins in use: ${used.filter((n) => /HIRES|RAWSC|SHOTALL|JPEGENC/.test(n))}`);
    if (size[0] === 10368) for (const mutant of [undefined, 'hires-noshift']) {
      const [a, b] = s.lv_frame();
      if (!mutant) scene(stripes(Math.max(5184, 3888 * a / b), s.scene.lens.focal_mm));
      s.opts.mutant = mutant;
      x.shoot(2500);
      s.opts.mutant = undefined;
      const r = resolved(picture(cam.images.at(-1).file).components[0]);
      ok(r.every(([fine, false_]) => (mutant ? false_ > 1.5 * fine && false_ > 10 : fine > 5 * false_ && fine > 10)), `stripes of a pixel and a half are ${mutant ? 'not ' : ''}in the file${mutant ? `, the mutant ${mutant}` : ''}: ${J(r)}`);
    }
    mode(false);
    const n = x.files().length;
    x.shoot(1500);
    ok(x.files().length === n + 1 && cam.images.at(-1).file.pixels === undefined, `an ordinary picture after it: ${x.files()}`);
    x.press('play', 2500);
    ok(/^SS_PLAY_SINGLE/.test(x.state()), `PLAY: ${x.state()}`);
  } catch (e) { ok(false, `${MODEL}: ${String(e.stack).slice(0, 900)}`); }
  x.close();
  return u;
}

// a session's hands: a setting put as the menus do, the drive of High Res Shot on or off, a scene's change
async function hands(x) {
  const { MODEL } = await import('../src/fw/model.mjs'), { driveIds } = await import('../src/lab/drive.mjs'), { s, cam } = x, ids = driveIds(s.lab.image);
  const put = (id, v) => { const S = s.constructor, b = S.SET_HOOKS; S.SET_HOOKS = 1e6; try { s.set(id, v); } finally { S.SET_HOOKS = b; } cam.pump(); x.idle(300); };
  const group = (id, v) => { setGroup(s, id, v); cam.pump(); x.idle(300); };
  const mode = (on) => group(MENU[MODEL] ?? ids.drive, MENU[MODEL] ? (on ? 1 : 0) : on ? DRIVE : 0);
  const scene = (change) => { x.pl.run_input({ type: 'scene', change: { liveview: true, ...change } }); x.idle(400); };
  return { ids, put, group, mode, scene };
}

export async function hiresOldCases() {
  const u = checker(), { ok } = u, { MODEL } = await import('../src/fw/model.mjs'), size = HIRES_OLD[MODEL];
  if (!size) { ok(false, `${MODEL}: not one of ${Object.keys(HIRES_OLD)}`); return u; }
  const { REC_BRACKETS } = await import('../src/lab/drive.mjs'), x = await openRelease(undefined, { camapp: '1' }), { s, cam } = x;
  try {
    const { ids, put, group, mode, scene } = await hands(x);
    scene({ preset: 'chart' });
    mode(true);
    if (ids.handheld !== null) put(ids.handheld, 0);
    const refused = (want, what) => {
      const was = J([cam.release, cam.views.size, cam.images.length]), e = tried(() => x.shoot(500));
      for (const k of ['s2', 's1']) x.edge(k, 'up', 300);
      ok(want.test(e) && J([cam.release, cam.views.size, cam.images.length]) === was && x.files().length === 0, `${what}: ${String(e).slice(0, 200)}, ${was} then ${J([cam.release, cam.views.size, cam.images.length])}, ${x.files()}`);
    };
    for (const [name, id] of ids.others.filter(([n]) => REC_BRACKETS.includes(n))) {
      group(id, 1);
      if (s.get(id) !== 1) ok(false, `${name} (setting ${id}) is ${s.get(id)}`);
      refused(new RegExp(`S-RELSEQ: High Res Shot .* is not modelled with ${name} \\(setting ${id}\\) at 1$`), name);
      group(id, 0);
    }
    if (MENU[MODEL]) {
      for (const [v, want] of [[4, /High Res Shot .* after the self timer .* is not modelled$/], [5, /High Res Shot .* after the self timer .* is not modelled$/], [34, /High Res Shot .* after the self timer .* is not modelled$/], [11, /High Res Shot .* in a sequential drive .* is not modelled$/]]) {
        group(ids.drive, v);
        ok(s.get(ids.highres) === 1, `it stays in effect at the drive ${v}: ${s.get(ids.highres)}`);
        refused(want, `the drive ${v}`);
      }
      group(ids.drive, 0);
    }
    x.shoot(2500);
    ok(x.files().length === 1 && cam.images.at(-1)?.file?.pixels?.join() === size.join(), `a High Res Shot after them: ${x.files()}, ${cam.images.at(-1)?.file?.pixels}`);
  } catch (e) { ok(false, `${MODEL}: ${String(e.stack).slice(0, 900)}`); }
  x.close();
  if (MODEL === 'E134') await secondCard(u, size);
  return u;
}
// the file on the second card: a card that a session formatted in the first slot, a blank one in its place
async function secondCard({ ok }, size) {
  const { SdCard } = await import('../src/lab/sdcard.mjs'), { STORAGE } = await import('../src/lab/storage.mjs'), { decodeJpeg } = await import('../refs/jpeg.mjs'), { openVolume } = await import('../refs/volume.mjs'), { against } = await import('./test_highres.mjs');
  const holder = (card) => ({ open: () => card, save() {} }), card = new SdCard();
  let x = await openRelease(undefined, { camapp: '1' }, { card: holder(card) });
  x.close();
  Object.assign(card, { state: 'idle', selected: false, bus4: false });
  x = await openRelease(undefined, { camapp: '1' }, { card: holder(new SdCard()), card2: holder(card) });
  try {
    const { ids, put, mode, scene } = await hands(x), { cam } = x;
    scene({ preset: 'chart' });
    mode(true);
    put(ids.handheld, 0);
    put(STORAGE.slots.record.slot, 1);
    x.shoot(2500);
    const f = cam.images.at(-1)?.file, v = openVolume((lba, n) => card.read(lba, n));
    ok(/^D:/.test(f?.path ?? '') && x.files().length === 0, `on the second card alone: ${f?.path}, ${x.files()}`);
    const pic = decodeJpeg(v.data(v.find(f.path.slice(3).replaceAll('\\', '/')))), near = against(pic, x.s.picture_frame(cam.views.get(cam.images.at(-1).release)));
    ok(pic.width === size[0] && pic.height === size[1] && near.far < 6 && near.spread > 60, `${pic.width} x ${pic.height}, the scene's: ${J(near)}`);
  } catch (e) { ok(false, `E134, the second card: ${String(e.stack).slice(0, 900)}`); }
  x.close();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const parts = { units: hiresOldUnits, rules: hiresOldRules, session: hiresOldSession, cases: hiresOldCases }, asked = process.argv.slice(2);
  let bad = 0;
  for (const k of asked.length ? asked : Object.keys(parts)) {
    if (!parts[k]) { console.error(`test_hiresold.mjs: ${k}: not units, rules, session or cases`); process.exit(2); }
    const r = await parts[k]();
    console.log(`High Res Shot before the OM-1, ${k === 'session' ? process.env.OM_EMU_MODEL : k === 'cases' ? `${process.env.OM_EMU_MODEL}, what is on beside it` : k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((b) => console.log('  ', b));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
