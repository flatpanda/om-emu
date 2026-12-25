// The stops of stock sessions that the walks meet and nobody has mended yet (host/walk.mjs, bin/walk.mjs, held both
// ways by test/test_walk.mjs): a walk that meets a stop with no row here fails, and a row whose script no longer ends in
// its stop fails by its name. Whoever mends one takes its row out in the same change; a stop found and left open gets a
// row, with who owns it. Two places that end in one message have a row each: a finding there counts as known by either.
//   model   the body
//   kind    as sortRecord names it: stop, refusal, blocked, osd, frame or frozen
//   script  bin/session.mjs's tokens that show it on a blank camera (--nvram off --settle 400); word*n is n times word:
//           node emu/bin/walk.mjs MODEL --walk known replays them
//   owner   the task of the round of 2026-12-24, or the document's section, that owns it
//   text    a part of the message's signature that names the stop (its addresses are the body's). An event storm's names no
//           place: such a row holds for a finding whose tokens end in its script alone (host/walk.mjs knownRow)
const row = (model, kind, script, owner, text) => ({ model, kind, owner, text,
  script: script.split(' ').flatMap((x) => { const [t, n = 1] = x.split('*'); return Array(Number(n)).fill(t); }) });
export const STOPS = [
  // the TG-7
  row('E145', 'stop', 'play down', 'nobody yet: DOWN in playback with no picture', 'S-PLAYSEQ: getSelectPicNumber before the response block exists'),
];
