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
//   row('E145', 'stop', 'play down', 'who owns it', 'S-PLAYSEQ: a part of the message')
export const row = (model, kind, script, owner, text) => ({ model, kind, owner, text,
  script: script.split(' ').flatMap((x) => { const [t, n = 1] = x.split('*'); return Array(Number(n)).fill(t); }) });
// Device Connection's setup under control camapp 1: its Bluetooth start goes on to Wi-Fi's, which is not modelled
const setup = (model, script) => row(model, 'stop', script, '4.10.12', "is not the pairing's start: the lab has no wireless module");
export const STOPS = [
  setup('E148', 'menu right*3 down*3 ok*4'),
  ...['E145', 'E144', 'E142', 'E140', 'E137'].map((m) => setup(m, `${m === 'E145' ? 'menu*2' : 'menu'} down*3 right down${m === 'E144' ? '*5' : ''} ok*${m === 'E144' ? 4 : 3}`)),
  setup('E139', 'menu down*3 right up ok*4'),
];
