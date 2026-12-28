// The stops of stock sessions that the walks meet and nobody has mended yet (host/walk.mjs, bin/walk.mjs, held both
// ways by test/test_walk.mjs): a walk that meets a stop with no row here fails, and a row whose script no longer ends in
// its stop fails by its name. Whoever mends one takes its row out in the same change; a stop found and left open gets a
// row, with who owns it. Two places that end in one message have a row each: a finding there counts as known by either.
//   model   the body
//   kind    as sortRecord names it: stop, refusal, blocked, osd, frame or frozen
//   script  bin/session.mjs's tokens that show it on a blank camera (--nvram off --settle 400); word*n is n times word:
//           node emu/bin/walk.mjs MODEL --walk known replays them
//   owner   the task of a round, or the document's section, that owns it
//   text    a part of the message's signature that names the stop (its addresses are the body's). An event storm's names no
//           place: such a row holds for a finding whose tokens end in its script alone (host/walk.mjs knownRow)
//   row('E145', 'stop', 'play down', 'who owns it', 'S-PLAYSEQ: a part of the message')
export const row = (model, kind, script, owner, text) => ({ model, kind, owner, text,
  script: script.split(' ').flatMap((x) => { const [t, n = 1] = x.split('*'); return Array(Number(n)).fill(t); }) });
export const STOPS = [
  // Level Adjust's Adjust waits for the accelerometer's samples, which the lab does not have on these bodies (E118 with
  // the native lens: one DOWN more to reach it than with S-LENS, where Pixel Mapping is grey, X)
  ...[['E118', 4], ['E120', 2], ['E122', 2]].map(([m, n]) => row(m, 'frozen', `menu down*3 right down*10 ok down*${n} ok down ok wait:1000 menu s1`,
    'model-survey.md finding 212', 'MENU and S1 leave SS_MENU/ID_ST_MENU')),
  // the display changed (LV or the eye) on the ART or SCN selection or in Live Guide: the GUI takes no connect message
  // in these states, and what the application does there on the camera is not read
  ...[['E118', 'lv switch:mode_dial=5 wait:300 lv'], ['E120', 'lv switch:mode_dial=1 wait:300 lv'], ['E122', 'switch:mode_dial+1 ok lv'],
    ['E125', 'lv switch:mode_dial=3 wait:300 lv'], ...['E137', 'E144', 'E148'].map((m) => [m, 'lv switch:mode_dial=2 wait:300 lv'])]
    .map(([m, script]) => row(m, 'stop', script, 'model-survey.md finding 212', 'ConnectChangePlay did not run')),
  // LV within 300 ms of a turn of E137's mode dial: the GUI's ConnectChangePlay runs and sets no connect state in the step
  row('E137', 'stop', 'switch:mode_dial=0 lv', 'model-survey.md finding 212', 'on evf: SetConnectState []'),
  // E120's screen of the |o| button (panel 27) after two turns of the mode dial and OK: the switch ends on panel 10
  row('E120', 'stop', 'lvkey switch:mode_dial+1*2 ok lv', 'model-survey.md finding 212', 'the re-entry landed on GUI state 0x0108 panel 10'),
  // High Res Shot in its handheld form, as the button of a shortcut or the function of one chooses it here: S-RELSEQ takes
  // the tripod's alone (E134's arrows choose that one)
  ...[['E144', 'shortcut main_dial:-1 s2'], ['E148', 'exp s2']]
    .map(([m, script]) => row(m, 'stop', script, 'model-survey.md finding 218', 'is not modelled in its handheld form')),
  // E137: MENU after a touch on the shortcut button's screen on the finder jumps to an address that is no code
  row('E137', 'stop', 'touch:585,40 right lv info shortcut touch:135,40 s1 down ok menu', 'model-survey.md finding 212', 'stopped at 0x00008940'),
];
