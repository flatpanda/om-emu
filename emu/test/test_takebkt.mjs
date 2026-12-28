// The brackets that REC_IMAGE makes from one shot, under control camapp 3 on the 13 bodies before the OM-1 whose
// take requests S-TAKEPIC keeps (src/lab/camapp.mjs, src/lab/rec.mjs image_queue; docs/model-survey.md finding 215):
//   takeBktSession  (firmware: the body of OM_EMU_MODEL) the application's own release with the white-balance brackets A-B
//               and G-M, 3F 4Step, and with the ISO bracket, 3F 0.3EV: it asks TAKE for one picture (command 11, one
//               reply, one take-complete, one shot freed) and REC for one still, whose three files have the maker
//               note's WhiteBalanceBracket (0 0, -4 0, 4 0; 0 0, 0 -4, 0 4) or the Exif ISO of their frame, as under
//               control camapp 1 (test_recimage_old.mjs); twice, then off, a single picture, and PLAY. Control: without
//               REC_IMAGE's task the ISO bracket stops by name
//   node emu/test/test_takebkt.mjs               (exit 1 on a failure; OM_EMU_MODEL=E144 or another of the 13)
if (import.meta.url === `file://${process.argv[1]}`) process.env.OM_EMU_MODEL ??= 'E144';
process.env.OM_EMU_CARD ??= 'off';
import { tags } from './test_recimage_old.mjs';

export const TAKEBKT_BODIES = ['E144', 'E148', 'E139', 'E134', 'E137', 'E142', 'E140', 'E125', 'E145', 'E133', 'E130', 'E129', 'E132'];
const J = JSON.stringify, STANDBY = 101, MODE_RECVIEW = 19, SHOOTING_PHASE = 0x50AB57E9;   // (STANDBY: 1 without a sequence controller)
// the keys that leave the start's date and time setting (test_takeseries.mjs)
const START_PROMPT = { E145: ['menu'], E129: ['menu'], E132: ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'] };
// the bodies whose application leaves the brackets' own settings alone as the bracket menu's switch goes on (X); on the
// others it puts the menu's rows in them then
const BY_SETTERS = ['E142', 'E140', 'E145', 'E133', 'E130', 'E129', 'E132'];
// the Exif ISO of the ISO bracket's frames (test_recimage_old.mjs: E145's, E129's and E132's have their least Sv)
const ISOS = { E145: [100, 100, 125], E129: [100, 80, 125], E132: [100, 80, 125] };

export async function takeBktSession() {
  const bad = [];
  let checks = 0, x = null;
  const ok = (c, what) => { checks++; if (!c) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!TAKEBKT_BODIES.includes(MODEL)) return { checks: 1, bad: [`${MODEL}: not one of ${TAKEBKT_BODIES.join(', ')}`] };
  const { openRelease } = await import('./test_relseq.mjs'), { driveIds } = await import('../src/lab/drive.mjs');
  const { PORTS, FACTS } = await import('../src/fw/ports.mjs'), { openVolume } = await import('../refs/volume.mjs');
  const rest = FACTS[MODEL].shooting_end ? 1 : STANDBY;
  try {
    x = await openRelease(undefined, { camapp: '3' });
    const { cam, s } = x, { lab } = s, P = s.constructor, budget = P.SET_HOOKS, ids = driveIds(lab.image), { menu } = ids.bracket;
    const phase = () => lab.call(PORTS[MODEL][SHOOTING_PHASE], null, null, null, 200000).d0 >>> 0;
    const wide = (f) => { P.SET_HOOKS = 1e6; try { f(); } finally { P.SET_HOOKS = budget; } };   // (a group's setter reads many properties)
    for (const k of START_PROMPT[MODEL] ?? []) x.press(k, 700);
    x.pl.run_input({ type: 'scene', change: { liveview: true } });
    s.set(MODE_RECVIEW, 0);
    x.idle(300);
    const edge = (id, action, ms) => { x.pl.run_input({ type: 'key', id, action }); x.idle(ms); };
    const press = () => {
      const n = cam.images.length, count = () => [cam.takepic_replies, cam.takecmpl_events, cam.takefree_events], had = count();
      edge('s1', 'down', 400); edge('s2', 'down', 300); edge('s2', 'up', 60); edge('s1', 'up', 1500);
      const files = cam.images.slice(n).map((im) => {
        const v = openVolume((lba, c) => s.storage.card.read(lba, c));
        return { number: im.number, ...tags(v.data(v.find(im.file.path.split('\\').slice(1).join('/')))) };
      });
      return { files, asked: count().map((v, k) => v - had[k]), left: cam.takepic_shots.size, phase: phase() };
    };
    const shot = (what, want) => {
      const r = press();
      ok(J(r.files.map(({ iso, wb }) => [iso, wb])) === J(want) && r.files.every((f, k) => f.number === r.files[0].number + k), `${MODEL}: ${what}: ${J(r.files)}, want ${J(want)}`);
      ok(J(r.asked) === '[1,1,1]' && r.left === 0 && r.phase === rest, `${MODEL}: ${what}: ${r.asked} replies, take-completes and shots freed, ${r.left} left, phase ${r.phase}`);
    };
    const isos = ISOS[MODEL] ?? [200, 160, 250], [base] = isos;
    const turn = (name, v) => {
      const [, id, row] = ids.others.find(([n]) => n === name);
      wide(() => {
        if (menu === null) s.set_group(id, v);
        else if (BY_SETTERS.includes(MODEL)) { s.set(menu, 1); s.set_group(id, v); }
        else { s.set_group(row, v); s.set(menu, 1); }
      });
      x.idle(400);
      return () => { wide(() => { const none = v.length === 2 ? [1, 0] : [0, 1, 0]; if (menu !== null) { if (!BY_SETTERS.includes(MODEL)) s.set_group(row, none); s.set(menu, 0); } s.set_group(id, none); }); x.idle(400); };
    };
    shot('no bracket', [[base, '0 0']]);
    for (const [what, name, v, want] of [
      ['WB A-B 3F 4Step', 'MODE_BRACKET_WB', [1, 3, 4], ['0 0', '-4 0', '4 0'].map((wb) => [base, wb])],
      ['WB G-M 3F 4Step', 'MODE_BRACKET_WB_G', [1, 3, 4], ['0 0', '0 -4', '0 4'].map((wb) => [base, wb])],
      ['ISO 3F 0.3EV', 'MODE_BRACKET_ISO', [3, 85], isos.map((iso) => [iso, '0 0'])]]) {
      const off = turn(name, v);
      shot(what, want);
      shot(`${what}, again`, want);
      off();
    }
    shot('the brackets off', [[base, '0 0']]);
    x.press('play', 1500);
    ok(/^SS_PLAY_/.test(x.state()), `${MODEL}: PLAY after them: ${x.state()}`);
    x.press('play', 1500);
    const used = x.pl.stand_ins_in_use();
    ok(!used.includes('S-RELSEQ') && !used.includes('S-RECIMAGE'), `${MODEL}: neither S-RELSEQ nor S-RECIMAGE: ${used.filter((n) => /REL|REC/.test(n))}`);
    // the control: no REC_IMAGE to make the frames
    s.storage.rec.whole = false; s.storage.rec.image = null;
    turn('MODE_BRACKET_ISO', [3, 85]);
    let stop = null;
    try { press(); } catch (e) { stop = e.message; }
    ok(/S-TAKEPIC: .*: MODE_BRACKET_ISO \(setting \d+\) at 1 is not modelled under control camapp 3/.test(stop ?? ''), `${MODEL}: (control) the ISO bracket without the task: ${stop ?? 'not refused'}`);
  } catch (e) { ok(false, `${MODEL}: the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`); } finally { x?.close(); }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await takeBktSession();
  console.log(`the brackets of one shot under camapp 3, ${process.env.OM_EMU_MODEL}: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((b) => console.log('  ', b));
  process.exit(r.bad.length ? 1 : 0);
}
