// The mode dial's names and start position on E118 and E120 (src/fw/facts.mjs modeDial's second form, src/lab/play.mjs
// MODE_DIAL; docs/model-survey.md finding 174), in play on the process's model:
//   dialnamesSession  the session starts at the position the build names P, and each position k has its label and
//                     leaves k in UI_IN's dial index. A turn draws the mode guide, whose text is the mode's own
//                     (English), so each name is checked against what the firmware says the position is; control: the
//                     names moved one position on fit none of the nine texts. After the guide the GUI is on the ART, SCN
//                     and Photo Story screens at the positions of those names and on the shooting screen at the others
//                     (X; E120's follows a turn since the strobe's charge task runs, H-STBCHARGE)
//   node emu/test/test_dialnames.mjs              (OM_EMU_MODEL=E118 or E120)
const LABELS = { E118: ['M', 'S', 'A', 'P', 'iAUTO', 'ART', 'SCN', 'Photo Story', 'Movie'], E120: ['iAUTO', 'ART', 'SCN', 'Photo Story', 'Movie', 'M', 'S', 'A', 'P'] };
const GUIDE = { M: /^Set the Aperture and\s+Shutter Speed Manually/, S: /^Set the Shutter Speed\s+Manually/, A: /^Set the Aperture\s+Manually/, P: /^Sets the Aperture and\s+Shutter Speed Automatically/,
  iAUTO: /^Auto selects the ideal mode/, ART: /^Apply creative effects/, SCN: /^Automatic settings applied to\s+the Scene mode/, 'Photo Story': /^Combines two or more template\s+images into one image/, Movie: /Start Movie Rec/ };
const GUIDE_STATE = 0x0109, SCREENS = { ART: 0x040F, SCN: 0x0411, 'Photo Story': 0x1205 };

export async function dialnamesSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const labels = LABELS[MODEL];
  if (!labels) return { checks: 1, bad: [`${MODEL}: not one of ${Object.keys(LABELS)}`] };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab;
  s.idle_slice(lab.lab_time() + 2500e6);
  const st = s.status(), got = st.mode_dial_positions.map((p) => p.label);
  ok(got.join() === labels.join(), `${MODEL}: the positions ${got}, want ${labels}`);
  ok(got[st.mode_dial] === 'P', `${MODEL}: the start at position ${st.mode_dial} (${got[st.mode_dial]}), want P`);
  const guides = [], screens = [];
  for (let k = 0; k < labels.length; k++) {
    const n = lab.draw_log.length, rec = pl.run_input({ type: 'switch', id: 'mode_dial', value: k });
    s.camapp.pump(); s.idle_slice(lab.lab_time() + 1000e6);
    ok(rec.mode_dial_index === k, `${MODEL}: position ${k}: UI_IN's dial index ${rec.mode_dial_index}`);
    guides.push(lab.draw_log.slice(n).filter((e) => e.op === 'text' && e.text).map((e) => e.text));
    for (let i = 0; i < 10 && lab.state() === GUIDE_STATE; i++) { s.camapp.pump(); s.idle_slice(lab.lab_time() + 1000e6); }
    screens.push(lab.state());
  }
  const want = labels.map((l) => SCREENS[l] ?? 0x0108);
  ok(screens.join() === want.join(), `${MODEL}: the GUI's states by position ${screens.map((v) => v.toString(16))}, want ${want.map((v) => v.toString(16))}`);
  const fits = (shift) => labels.filter((_, k) => guides[k].some((t) => GUIDE[labels[(k + shift) % labels.length]].test(t))).length;
  ok(fits(0) === labels.length, `${MODEL}: ${fits(0)} of ${labels.length} mode guides are their position's: ${JSON.stringify(guides)}`);
  ok(fits(1) === 0, `${MODEL} control: ${fits(1)} guides fit the names moved one position on`);
  pl.close_session();
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await dialnamesSession();
  console.log(`the mode dial's names: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
