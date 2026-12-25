// The settings store's group descriptors and the Super Control Panel's variants (docs/om1-settings-spec.md section 11):
//   scpGroupUnits  (E143's main block, no session) the settings reference's group decode (refs/settings.mjs members,
//                  group, group_get, group_set): 131 member rows, one for each type-6 id and no other; no record holds a
//                  word past its members; MODE_QUALITY_SLOT2 (1096) reads 13 for (0, 0) and 11 for (1, 0), as the
//                  firmware's getter did (docs/hle-gaps/4.8.md 4.8.24, X); group 3398's members are MODE_MY (41),
//                  MODE_CAMERA (26), MODE_SCENE_NAVIGATION (109) and MODE_GUIDE_EXPOSE_ONOFF (666), its blank-store value
//                  0 (P), its value 22 the record (0, 7, 2, 0) and 28 (0, 69, 1, 0), a tuple in no record its last
//                  record's value (68); the key-selected group 475 and the scalar 330 are refused; the mode redirect
//                  table 0x615c70f0 sends the eleven panel / cursor-type ids to 0x51287d18, and the per-mode ids' allowed
//                  lists are the variant codes. Controls: a member row moved in a copy of the image changes the member
//                  list the reference reads, and a record's word changed changes the record a tuple matches
//   scpVariantSession  (E143, two play sessions) the firmware's own picker at OK, recorded at the picker (the flag that
//                  picks the redirect's family), the redirect's result and the picker's return. First session: the native
//                  group getter equals the reference for the 127 groups without a key selector, given the members' raw
//                  properties read natively; at P OK reads MODE_SUPER_CONTROL_PANEL_PASM (330) and opens
//                  ID_ST_MENU_DTL_SCP (0x0403, panel 467); with group 3398 written to iAuto (value 22) it reads _I_AUTO
//                  (333, 6) and returns ID_ST_ANIMATION (0x0406), which goes on to ID_ST_LV_GUIDE_TOP_CAMERA_CTRL (0x040b,
//                  the live guide, panel 119, a frame of its own); the next two presses (3398 back to P, then 28: ART)
//                  read the family the picker's flag names, which is MODE_LV_STATE (452: 1 the SCP's ids, 0 the
//                  FUNC_CURSOL ids; X, docs/hle-gaps/4.7.md 4.7.47), 1 at both since H-LVSTATE writes through the
//                  setting write (330, 331), and open 0x0403 and ID_ST_ART_SELECT_MODE_CHANGE (0x0410, panel 82).
//                  Second session: at the dial's Movie
//                  (MODE_MOVIE 1, group 3398 64) it reads _MOVIE (1202): 2 opens 0x0403, SET:1202=5 ID_ST_MENU_LV_CNTL
//                  (0x0402, Live Control, panel 186, a frame neither the movie screen's nor the panel's), 3
//                  ID_ST_MENU_RC_SCP (0x0404), and 0 leaves the shooting screen with no picker call (the control); back at
//                  P MODE_LV_STATE is still 1 and OK reads 330 (0x0403); the |o| button (lvkey) sets it to 0 and the
//                  redirect reads the FUNC_CURSOL family: 454 (0x0403), and for iAuto 457, whose 2 opens 0x0403, not the
//                  live guide. Until 2026-12-14 the dial and the group's write put MODE_LV_STATE back to the store
//                  reset's 0 (4.7.47), which these presses took as a rule of the caller data. S1 closes each to the
//                  shooting screen (0x0108)
//   node emu/test/test_scpvariant.mjs [units|session]
import { fileURLToPath } from 'node:url';

const MODE_MY = 41, MODE_CAMERA = 26, MODE_SCENE_NAVIGATION = 109, MODE_GUIDE_EXPOSE_ONOFF = 666, MODE_MOVIE = 44;
const SHOOTING_MODE = 3398, QUALITY_SLOT2 = 1096, BRACKET_AE = 475;
const SCP = { PASM: 330, ART: 331, SCN: 332, I_AUTO: 333, MOVIE: 1202 }, CURSOR_TYPE = 280;
const FUNC_CURSOL = { PASM: 454, ART: 455, SCN: 456, I_AUTO: 457 }, FUNC_CURSOL_TYPE = 336, MODE_LV_STATE = 452;
// the redirect table 0x615c70f0 (11 rows {u16 id, u32 run-time function}) and the redirect 0x51287d18 (run-time 0x612a8d38)
const REDIRECT_TABLE = 0x615C70F0, REDIRECT_ROWS = 11, REDIRECT_FN_RT = 0x612A8D38;
const ALLOWED = { 280: [2, 3, 0, 6, 7, 5], 330: [2, 3], 331: [2, 3, 0, 7, 5], 332: [2, 3, 0, 7, 5], 333: [2, 3, 0, 6, 5], 1202: [2, 3, 0, 5],
  454: [2, 3], 455: [2, 3, 7], 456: [2, 3, 7], 457: [2, 3] };
// the picker 0x5120faba, the redirect's result (d2 at 0x51287dd2) and the picker's return (d2 = set << 8 | state at 0x5120fd31)
const SCP_FLAG = 0x603769B4, PICKER = 0x5120FABA, REDIRECT_RESULT = 0x51287DD2, PICKER_RETURN = 0x5120FD31, PROP_GET = 0x503EE3BF;
const GUI = { SHOOTING: '0x0108', LV_CNTL: '0x0402', DTL: '0x0403', RC: '0x0404', ANIMATION: '0x0406', LV_GUIDE: '0x040b', ART_SELECT: '0x0410' };

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export async function scpGroupUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  try {
    const { loadImage } = await import('../checks/lib/env.mjs');
    const S = await import('../refs/settings.mjs');
    const rom = loadImage(), s = new S.Settings(rom);
    const groups = [...s.descriptors.keys()].filter((id) => s.descriptor(id).type === S.GROUP_TYPE).sort((a, b) => a - b);
    const rows = Array.from({ length: S.N_GROUP_ROWS }, (_, i) => s.u16(S.GROUP_ROWS + S.GROUP_ROW * i)).sort((a, b) => a - b);
    ok(rows.length === 131 && same(rows, groups), `one member row for each type-6 id and no other: ${rows.length} rows, ${groups.length} groups, rows not groups ${rows.filter((r) => !groups.includes(r))}, groups without a row ${groups.filter((g) => !rows.includes(g))}`);
    let past = 0, decoded = 0;
    for (const g of groups) {
      let x;
      try { x = s.group(g); } catch (e) { if (!(e instanceof S.SettingsError)) throw e; continue; }
      decoded++;
      past += x.records.filter((r) => r.slice(x.members.length).some((w) => w)).length;
    }
    ok(decoded === 127 && past === 0, `the groups decode (all but the four key-selected) and no record holds a word past its members: ${decoded} decoded, ${past} records with such a word`);
    ok(same(s.members(QUALITY_SLOT2), [1096, 1097]) && s.group_get(QUALITY_SLOT2, [0, 0])[0] === 13 && s.group_get(QUALITY_SLOT2, [1, 0])[0] === 11,
      `1096 (members ${s.members(QUALITY_SLOT2)}): (0, 0) reads ${s.group_get(QUALITY_SLOT2, [0, 0])[0]}, (1, 0) ${s.group_get(QUALITY_SLOT2, [1, 0])[0]}; the firmware's getter read 13 and 11 (4.8.24)`);
    const g = s.group(SHOOTING_MODE);
    ok(same(g.members, [MODE_MY, MODE_CAMERA, MODE_SCENE_NAVIGATION, MODE_GUIDE_EXPOSE_ONOFF]) && g.records.length === 74,
      `group ${SHOOTING_MODE}: members ${g.members}, ${g.records.length} records; want 41, 26, 109, 666 and 74`);
    ok(same(s.group_default(SHOOTING_MODE), [0, 0]) && same(s.group_set(SHOOTING_MODE, 22), [0, 7, 2, 0]) && same(s.group_set(SHOOTING_MODE, 28), [0, 69, 1, 0]) && same(s.group_set(SHOOTING_MODE, 0), [0, 3, 0, 0]),
      `group ${SHOOTING_MODE}: default ${s.group_default(SHOOTING_MODE)}, value 22 -> ${s.group_set(SHOOTING_MODE, 22)}, 28 -> ${s.group_set(SHOOTING_MODE, 28)}, 0 -> ${s.group_set(SHOOTING_MODE, 0)}`);
    ok(same(s.group_get(SHOOTING_MODE, [9, 9, 9, 9]), [68, 73]) && same(s.group_get(SHOOTING_MODE, [0, 7, 2, 1]), [84, 23]),
      `group ${SHOOTING_MODE}: a tuple in no record reads ${s.group_get(SHOOTING_MODE, [9, 9, 9, 9])} (the last record's value 68, record 73), iAuto with the guide ${s.group_get(SHOOTING_MODE, [0, 7, 2, 1])}`);
    const refused = (f) => { try { f(); return false; } catch (e) { if (e instanceof S.SettingsError) return true; throw e; } };
    ok(refused(() => s.group(BRACKET_AE)) && refused(() => s.group(SCP.PASM)) && refused(() => s.allowed(SHOOTING_MODE)),
      'the key-selected group 475 and the scalar 330 are refused by group(), the group 3398 by allowed()');
    const redirect = Array.from({ length: REDIRECT_ROWS }, (_, i) => [s.u16(REDIRECT_TABLE + 8 * i), s.u32(REDIRECT_TABLE + 8 * i + 4)]);
    const wantIds = [CURSOR_TYPE, SCP.SCN, SCP.ART, SCP.I_AUTO, SCP.PASM, FUNC_CURSOL_TYPE, FUNC_CURSOL.SCN, FUNC_CURSOL.ART, FUNC_CURSOL.I_AUTO, FUNC_CURSOL.PASM, SCP.MOVIE];
    ok(same(redirect.map(([id]) => id), wantIds) && redirect.every(([, fn]) => fn === REDIRECT_FN_RT),
      `the redirect table 0x615c70f0: ${JSON.stringify(redirect.map(([id, fn]) => [id, fn.toString(16)]))}`);
    const lists = Object.fromEntries(Object.keys(ALLOWED).map((id) => [id, s.allowed(Number(id))]));
    ok(same(lists, ALLOWED), `the variant ids' allowed lists: ${JSON.stringify(lists)}`);
    ok(s.descriptor(MODE_SCENE_NAVIGATION) === null && s.descriptor(MODE_MOVIE) === null, 'MODE_SCENE_NAVIGATION (109) and MODE_MOVIE (44) have no descriptor (SET refuses them)');
    // controls: the reference reads the image it is given. 3398's member row with its first two members swapped
    const row = Array.from({ length: S.N_GROUP_ROWS }, (_, i) => S.GROUP_ROWS + S.GROUP_ROW * i).find((a) => s.u16(a) === SHOOTING_MODE);
    const c1 = Uint8Array.from(rom), o = row - S.RT;
    [c1[o + 2], c1[o + 3], c1[o + 4], c1[o + 5]] = [c1[o + 4], c1[o + 5], c1[o + 2], c1[o + 3]];
    ok(same(new S.Settings(c1).members(SHOOTING_MODE), [MODE_CAMERA, MODE_MY, MODE_SCENE_NAVIGATION, MODE_GUIDE_EXPOSE_ONOFF]), 'control: a swapped member row is read swapped');
    // ... and record 22's MODE_CAMERA word (7) changed to 8: iAuto's tuple then matches no record but the fallback
    const c2 = Uint8Array.from(rom), d = s.descriptor(SHOOTING_MODE), w = d.data + d.elem * 22 + 4 - S.RT;
    c2[w] = 8;
    ok(same(new S.Settings(c2).group_get(SHOOTING_MODE, [0, 7, 2, 0]), [68, 73]), 'control: a changed record word moves the tuple to the fallback record');
  } catch (e) { bad.push(`units: ${e.message.slice(0, 600)}`); checks++; }
  return { checks, bad };
}

export async function scpVariantSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { createHash } = await import('node:crypto');
  const { loadImage, loadBlock, loadNand, createHash: envHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { A } = await import('../src/fw/model.mjs');
  const S = await import('../refs/settings.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash: envHash, wallClock: () => performance.now() / 1000 };
  const ref = new S.Settings(env.rom);
  // two sessions: the caller data's tft_display, which picks the redirect's family, changes with the live guide's visit
  // and with the dial's turn from Movie to P (section 11, X), so the still modes and Movie each start fresh
  for (const part of ['still', 'movie']) {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true }, env);
    pl.open_session();
    const s = pl.session, lab = s.lab;
    try {
      const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
      const key = (k) => { s.key(k, 'down'); s.camapp.pump(); idle(100); s.key(k, 'up'); s.camapp.pump(); idle(500); };
      const shot = () => createHash('sha256').update(Uint32Array.from(s.frame()[2])).digest('hex');
      const dial = (name) => { s.switch_input('mode_dial', s.status().mode_dial_positions.findIndex((x) => x.name === name)); s.camapp.pump(); idle(2000); };
      if (part === 'still') {
        // the native group getter against the reference, the members' raw properties read natively (0x503ee3bf)
        let equal = 0;
        const differ = [];
        for (const g of [...ref.descriptors.keys()].filter((id) => ref.descriptor(id).type === S.GROUP_TYPE)) {
          let x;
          try { x = ref.group(g); } catch (e) { if (!(e instanceof S.SettingsError)) throw e; continue; }
          const raw = x.members.map((m) => lab.call(A(PROP_GET), { d0: m }, null, null, 20000).d0 >>> 0);
          const [want] = ref.group_get(g, raw), got = lab.get(g) >>> 0;
          if (want === got) equal++; else differ.push([g, raw, want, got]);
        }
        ok(equal === 127 && differ.length === 0, `the native group getter equals the reference for the 127 groups: ${equal} equal, differing ${JSON.stringify(differ.slice(0, 5))}`);
      }
      const log = [];
      lab.observe(A(PICKER), (l) => log.push(l.sim.u32(A(SCP_FLAG)) === 1 ? 'picker' : 'picker, FUNC_CURSOL ids'), 'obs-test-scp-picker');
      lab.observe(A(REDIRECT_RESULT), (l, r) => log.push(r.d2 & 0xFFFF), 'obs-test-scp-redirect');
      lab.observe(A(PICKER_RETURN), (l, r) => log.push(`0x${(r.d2 & 0xFFFF).toString(16).padStart(4, '0')}`), 'obs-test-scp-return');
      idle(1000);
      key('s1');
      // OK: the picker's record (the redirect's family, the id it names, the state returned), the GUI's state, panel and
      // frame after it; S1 back to the shooting screen
      const press = (label, frame = true) => {
        log.length = 0;
        key('ok'); idle(1000);
        const st = s.status(), got = { log: [...log], gui: st.gui, panel: st.panel, frame: frame ? shot() : null };
        key('s1'); idle(1000);
        ok(s.status().gui === GUI.SHOOTING, `${part} ${label}: S1 closes to the shooting screen: ${s.status().gui}`);
        return got;
      };
      const brief = (x) => JSON.stringify({ ...x, frame: x.frame ? x.frame.slice(0, 12) : null });
      const setMode = (value, members) => {
        const r = s.set_group(SHOOTING_MODE, ref.group_set(SHOOTING_MODE, value)).set;
        idle(500);
        const read = [MODE_MY, MODE_CAMERA, MODE_SCENE_NAVIGATION, MODE_GUIDE_EXPOSE_ONOFF].map((id) => lab.get(id));
        ok(r.read_back === value && same(read, members), `group ${SHOOTING_MODE} = ${value}: reads ${r.read_back}, members ${read}; want ${members}`);
      };
      if (part === 'still') {
        const shooting = shot();
        const p = press('P');
        ok(same(p.log, ['picker', SCP.PASM, GUI.DTL]) && p.gui === GUI.DTL && p.panel === 467, `P: ${brief(p)}; want 330 and 0x0403 panel 467`);
        setMode(22, [0, 7, 2, 0]);
        const ia = press('iAuto');
        ok(same(ia.log, ['picker', SCP.I_AUTO, GUI.ANIMATION]) && ia.gui === GUI.LV_GUIDE && ia.panel === 119 && ia.frame !== shooting && ia.frame !== p.frame,
          `iAuto: ${brief(ia)}; want 333, 0x0406 and then 0x040b panel 119, a frame of its own`);
        // the family the picker's flag names is MODE_LV_STATE's (4.7.47): 1 here, the group's writes keep it
        setMode(0, [0, 3, 0, 0]);
        const after = press('P after the live guide', false);
        const famP = after.log[0] === 'picker' ? SCP.PASM : FUNC_CURSOL.PASM;
        ok(after.log.length === 3 && after.log[1] === famP && after.log[2] === GUI.DTL && after.gui === GUI.DTL, `P after the live guide: ${brief(after)}; want ${famP} and 0x0403`);
        setMode(28, [0, 69, 1, 0]);
        // the ART selection shows the plane C3D draws into (IMG2, A-IMGARGB-1, docs/hle-gaps/4.2.md 4.2.14), empty here
        const art = press('ART');
        const famA = art.log[0] === 'picker' ? SCP.ART : FUNC_CURSOL.ART;
        ok(art.log.length === 3 && art.log[1] === famA && art.log[2] === GUI.ART_SELECT && art.gui === GUI.ART_SELECT && art.panel === 82 && art.frame !== shooting, `ART: ${brief(art)}; want ${famA} and 0x0410 panel 82`);
        ok(after.log[0] === 'picker' && art.log[0] === 'picker' && lab.get(MODE_LV_STATE) === 1, `after the live guide MODE_LV_STATE ${lab.get(MODE_LV_STATE)} and the SCP's family: ${after.log[0]}, ${art.log[0]}`);
      } else {
        dial('MOVIE');
        ok(lab.get(MODE_MOVIE) === 1 && lab.get(SHOOTING_MODE) === 64, `Movie: MODE_MOVIE ${lab.get(MODE_MOVIE)}, group ${SHOOTING_MODE} ${lab.get(SHOOTING_MODE)}; want 1 and 64`);
        const movieShooting = shot();
        const mv = press('Movie');
        ok(same(mv.log, ['picker', SCP.MOVIE, GUI.DTL]) && mv.gui === GUI.DTL && mv.panel === 467, `Movie: ${brief(mv)}; want 1202 and 0x0403 panel 467`);
        s.set(SCP.MOVIE, 5); idle(500);
        const lv = press('Movie, 1202 = 5');
        ok(same(lv.log, ['picker', SCP.MOVIE, GUI.LV_CNTL]) && lv.gui === GUI.LV_CNTL && lv.panel === 186 && lv.frame !== movieShooting && lv.frame !== mv.frame,
          `Movie, 1202 = 5: ${brief(lv)}; want 0x0402 panel 186, a frame of its own`);
        s.set(SCP.MOVIE, 3); idle(500);
        const rc = press('Movie, 1202 = 3', false);
        ok(same(rc.log, ['picker', SCP.MOVIE, GUI.RC]) && rc.gui === GUI.RC, `Movie, 1202 = 3: ${brief(rc)}; want 0x0404`);
        s.set(SCP.MOVIE, 0); idle(500);
        const off = press('Movie, 1202 = 0', false);
        ok(off.log.length === 0 && off.gui === GUI.SHOOTING, `Movie, 1202 = 0: ${brief(off)}; want no picker call and the shooting screen`);
        // back at P MODE_LV_STATE is still 1 and OK reads the SCP's 330; |o| sets it to 0: the FUNC_CURSOL family,
        // iAuto's 457 (2) the DTL panel
        dial('P');
        const p1 = press('P after Movie', false);
        ok(lab.get(MODE_LV_STATE) === 1 && same(p1.log, ['picker', SCP.PASM, GUI.DTL]) && p1.gui === GUI.DTL, `P after Movie: MODE_LV_STATE ${lab.get(MODE_LV_STATE)}, ${brief(p1)}; want 1, 330 and 0x0403`);
        key('lvkey'); idle(1000);
        ok(lab.get(MODE_LV_STATE) === 0, `|o| at P: MODE_LV_STATE ${lab.get(MODE_LV_STATE)}; want 0`);
        const p = press('P, MODE_LV_STATE 0', false);
        ok(same(p.log, ['picker, FUNC_CURSOL ids', FUNC_CURSOL.PASM, GUI.DTL]) && p.gui === GUI.DTL, `P, MODE_LV_STATE 0: ${brief(p)}; want the FUNC_CURSOL ids, 454 and 0x0403`);
        setMode(22, [0, 7, 2, 0]);
        const ia = press('iAuto after Movie', false);
        ok(same(ia.log, ['picker, FUNC_CURSOL ids', FUNC_CURSOL.I_AUTO, GUI.DTL]) && ia.gui === GUI.DTL, `iAuto after Movie: ${brief(ia)}; want the FUNC_CURSOL ids, 457 and 0x0403`);
      }
    } catch (e) { bad.push(`${part} session: ${e.message.slice(0, 800)}`); checks++; }
    pl.close_session();
  }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const which = process.argv[2] ?? 'all';
  const parts = { units: scpGroupUnits, session: scpVariantSession };
  const run = which === 'all' ? Object.keys(parts) : [which];
  let failed = 0;
  for (const k of run) {
    if (!parts[k]) { console.error(`test_scpvariant.mjs: ${k}: not units or session`); process.exit(2); }
    const r = await parts[k]();
    console.log(`the Super Control Panel's variants ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
