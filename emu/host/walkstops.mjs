// The stops of stock sessions that the walks meet and nobody has mended yet (host/walk.mjs, bin/walk.mjs, held both
// ways by test/test_walk.mjs): a walk that meets a stop with no row here fails, and a row whose script no longer ends in
// its stop fails by its name. Whoever mends one takes its row out in the same change; a stop found and left open gets a
// row, with who owns it.
//   model   the body
//   kind    as sortRecord names it: stop, refusal, blocked, osd or frame
//   text    a part of the message's signature that names the stop (its addresses are the body's)
//   owner   the task, or the document's section, that owns it
//   script  bin/session.mjs's tokens that show it on a blank camera (--nvram off --settle 400), the shortest found:
//           node emu/bin/walk.mjs MODEL --walk known prints and replays them
const row = (model, kind, script, owner, text) => ({ model, kind, script: script.split(' '), owner, text });
const LENS_INFO = 'menustops: the Lens Info button', FACE = 'faceexec: Face & Eye Detection on', SUBJECT = 'mdetmk2: Subject Detection on', GND = 'compose1: Live GND\'s picture';
export const STOPS = [
  row('E143', 'stop', 'SET:571=1072 front1', LENS_INFO, 'S-TAKEREQ camera driver request 5: completion 0x502cd4d0(0, request): call-site marker finder-style'),
  row('E146', 'stop', 'SET:572=1072 front2', LENS_INFO, 'S-TAKEREQ camera driver request 5: completion 0x502e529e(0, request): call-site marker finder-style'),
  row('E147', 'stop', 'SET:49=1108 ael', LENS_INFO, 'S-TAKEREQ camera driver request 5: completion 0x502f6b64(0, request): call-site marker finder-style'),
  row('E143', 'stop', 'SET:571=241 front1', FACE, 'TAKE_FUNC asks queue 0x3001 (queue 0x3001) command 1 synchronously from 0x506d95e0'),
  row('E146', 'blocked', 'SET:572=1682 front2 wait:5000', SUBJECT, 'HIGHLEVEL_MAIN (task 58) has waited for the data queue 0x103'),
  row('E147', 'blocked', 'SET:49=1712 ael wait:5000', SUBJECT, 'HIGHLEVEL_MAIN (task 58) has waited for the data queue 0x103'),
  row('E146', 'frame', 'SET:572=2138 front2', GND, 'PLANC_UNOBSERVED pc 0xa2100400 ch 2 off 0x0624 value 0x00001100'),
  row('E147', 'frame', 'SET:49=2166 ael', GND, 'PLANC_UNOBSERVED pc 0xa2100400 ch 2 off 0x0624 value 0x00001100'),
  row('E145', 'stop', 's2', 'storms: the TG-7\'s first S2', 'S-RELSEQ START_SHOOTING_PICTURE: more than 400000 stub calls'),
  row('E145', 'stop', 'play down', 'nobody yet: PLAY and DOWN at the TG-7\'s first start', 'S-PLAYSEQ: getSelectPicNumber before the response block exists'),
];
