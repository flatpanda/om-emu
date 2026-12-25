// The stops of stock sessions that the walks meet and nobody has mended yet (host/walk.mjs, bin/walk.mjs, held both
// ways by test/test_walk.mjs): a walk that meets a stop with no row here fails, and a row whose script no longer ends in
// its stop fails by its name. Whoever mends one takes its row out in the same change; a stop found and left open gets a
// row, with who owns it. Two places that end in one message have a row each: a finding there counts as known by either.
//   model   the body
//   kind    as sortRecord names it: stop, refusal, blocked, osd, frame or frozen
//   script  bin/session.mjs's tokens that show it on a blank camera (--nvram off --settle 400); word*n is n times word:
//           node emu/bin/walk.mjs MODEL --walk known replays them
//   owner   the task of the round of 2026-12-24, or the document's section, that owns it
//   text    a part of the message's signature that names the stop (its addresses are the body's)
const row = (model, kind, script, owner, text) => ({ model, kind, owner, text,
  script: script.split(' ').flatMap((x) => { const [t, n = 1] = x.split('*'); return Array(Number(n)).fill(t); }) });
const each = (rows, ...rest) => rows.map(([model, kind, script, text]) => row(model, kind, script, rest[0], text ?? rest[1]));
const FLUSH = 'K-CFLUSH: 0x5004e68a called from', ILLEGAL = 'stopped at an illegal instruction (fault=7)', STORM = 'event storm: more than 810 GESetEvent calls';
export const STOPS = [
  // a button's functions
  ...each([['E143', 'stop', 'SET:571=1072 front1', 'camera driver request 5: completion 0x502cd4d0(0, request): call-site marker finder-style'],
    ['E146', 'stop', 'SET:572=1072 front2', 'camera driver request 5: completion 0x502e529e(0, request): call-site marker finder-style'],
    ['E147', 'stop', 'SET:49=1108 ael', 'camera driver request 5: completion 0x502f6b64(0, request): call-site marker finder-style']], 'menustops: the Lens Info button'),
  row('E143', 'stop', 'SET:571=241 front1', 'faceexec: Face & Eye Detection on', 'TAKE_FUNC asks queue 0x3001 (queue 0x3001) command 1 synchronously from 0x506d95e0'),
  ...each([['E146', 'blocked', 'SET:572=1682 front2 wait:5000'], ['E147', 'blocked', 'SET:49=1712 ael wait:5000']],
    'mdetmk2: Subject Detection on', 'HIGHLEVEL_MAIN (task 58) has waited for the data queue 0x103'),
  ...each([['E146', 'frame', 'SET:572=2138 front2'], ['E147', 'frame', 'SET:49=2166 ael']],
    'compose1: Live GND\'s picture', 'PLANC_UNOBSERVED pc 0xa2100400 ch 2 off 0x0624 value 0x00001100'),
  // the menu
  ...each([['E143', 'stop', 'menu right*3 down*4 ok down*3 ok down ok'], ['E146', 'stop', 'menu right*3 down*4 ok down*3 ok down ok'],
    ['E147', 'stop', 'menu right*3 down*4 ok down*3 ok down ok'], ['E148', 'stop', 'menu right*3 down*4 ok down*3 ok down ok']], 'menustops: Reset Wi-Fi Settings', FLUSH),
  row('E148', 'stop', 'menu right*5 down*4 ok ok', 'menustops: Pixel Mapping', FLUSH),
  ...each([['E143', 'stop', 'menu right*5 down*4 ok ok'], ['E146', 'stop', 'menu right*5 down*4 ok ok'], ['E147', 'stop', 'menu right*5 down*4 ok ok']],
    'menupages: Pixel Mapping', 'synchronous request to its own or a native queue 46'),
  ...each([['E143', 'stop', 'menu right*5 down*6 ok', 'S-RESNAND: a read of 88576 bytes at 0x4e22b800'],
    ['E147', 'stop', 'menu right*5 down*6 ok', 'S-RESNAND: a read of 76288 bytes at 0x4e1e8a00']], 'menupages: the Certification page'),
  row('E148', 'frozen', 'menu right*5 down*3 ok down ok wait:3000 menu s1', 'menupages: Level Adjust', 'MENU and S1 leave SS_MENU/ID_ST_MENU'),
  row('E148', 'stop', 'menu right*4 ok down ok wait:1000 down ok down ok wait:1000', 'menustops: the second popup', 'the GUI awaits event 0x00009ac6 for more than 2000 ms'),
  row('E148', 'stop', 'menu right*2 down*2 ok ok', 'nobody yet: EVF Adjust', ILLEGAL),
  row('E148', 'stop', 'menu right*29 ok ok up ok', 'nobody yet: Sound Recording Settings, the first row\'s choice above', ILLEGAL),
  row('E143', 'stop', 'menu right*22 ok ok menu down ok ok down ok menu down ok ok down ok menu down ok ok down ok down ok down ok menu down ok ok down ok down ok down ok menu menu down ok ok down ok',
    'padcrash: the AF menu page walked through', 'stopped at 0x00008940 (disasm 0xeffe7920) fault=3'),
  ...each(['E142', 'E140', 'E130', 'E133'].map((m) => [m, 'stop', 'wait:1500 menu left down down right down ok']), 'storms: Recording Volume', STORM),
  // the Super Control Panel: AF Mode turned back from S-AF, to its last choice
  ...each(['E143', 'E146', 'E147'].map((m) => [m, 'stop', 'ok down main_dial:-1 wait:1000']), 'nobody yet: AF Mode\'s last choice',
    'S-FSNAND: NAND access 0x10200 of 131072 bytes at flash 0x418a0000'),
  // the monitor turned over
  ...each(['E125', 'E137', 'E140', 'E142', 'E144', 'E139', 'E134'].map((m) => [m, 'stop', 'rotate']), 'monitor: Monitor rotate', STORM),
  ...each(['E118', 'E122', 'E148'].map((m) => [m, 'stop', 'rotate']), 'monitor: Monitor rotate', ILLEGAL),
  ...each([['E118', 'stop', 'wait:1000 ok menu rotate'], ['E122', 'stop', 'menu rotate']], 'monitor: Monitor rotate in the menu', STORM),
  ...each(['E144', 'E139'].map((m) => [m, 'stop', 'menu rotate']), 'monitor: Monitor rotate in the menu', ILLEGAL),
  // the TG-7
  row('E145', 'stop', 's2', 'storms: the first S2', 'S-RELSEQ START_SHOOTING_PICTURE: more than 400000 stub calls'),
  row('E145', 'stop', 'play down', 'nobody yet: DOWN in playback with no picture', 'S-PLAYSEQ: getSelectPicNumber before the response block exists'),
];
