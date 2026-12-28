// src/fw/place.mjs's placer on a synthetic map (no firmware): a data word in a's image copy whose vote has no majority.
//   placeUnits: a vote with no majority (a tie, or none with more than half) placed by the delta both neighbours give
//     (how 'near'), whether or not it is one of the voted addresses (E146's REC_IMAGE queue word), by one neighbour's
//     ('near1') only where it lands on a most-voted address (E145's WB_MOV task id word), never by the
//     walks' pairing of the word's bytes as an instruction (E122's 0x60360bfc at 4e08ef9, docs/model-survey.md finding
//     155), and unplaced with no neighbours' delta; a vote with a majority, and a word with no vote and a walk pairing,
//     place as before (the vote; the walks).
//     An uncached variable with no vote moves with the votes on both sides of it in its own view where both codes name
//     it, else it is kept.
//   node emu/test/test_place.mjs
import { placer } from '../src/fw/place.mjs';

const BASE_A = 0x60000000, BASE_B = 0x61000000, SIZE = 0x8000;
const h = (v) => (v === null || v === undefined ? String(v) : '0x' + (v >>> 0).toString(16));

// a's and b's image copies (no 0xff fill, so the whole block is used), the map with its data votes ([a address,
// [[b address, votes]...]]), the walks' pairing (a offset -> b offset) and the addresses each code names (inA, inB)
function place(votes, walks = [], { inA = [], inB = [] } = {}) {
  const a = Buffer.alloc(SIZE, 0x11), b = Buffer.alloc(SIZE, 0x22);
  inA.forEach((v, i) => a.writeUInt32LE(v >>> 0, 0x101 + 8 * i));
  inB.forEach((v, i) => b.writeUInt32LE(v >>> 0, 0x201 + 8 * i));
  const code = new Int32Array(SIZE).fill(-1);
  for (const [oa, ob] of walks) code[oa] = ob;
  const map = { code, data: new Map(votes.map(([v, m]) => [v >>> 0, new Map(m)])), calls: new Map(), ext: new Map() };
  return placer({ a, b, baseA: BASE_A, baseB: BASE_B, map, entries: [], dramSize: 512 << 20 }).mapPlace;
}

export function placeUnits() {
  const bad = [];
  let checks = 0;
  const want = (what, got, to, how) => {
    checks++;
    if ((got?.to ?? null) !== to || (how !== undefined && got?.how !== how)) bad.push(`${what}: ${h(got?.to)} (${got?.how}), want ${h(to)}${how ? ` (${how})` : ''}`);
  };
  // E122's shape (finding 155): the word at +0x4000 voted 4 and 4 for b's +0x400c and +0x4000, its neighbours at
  // -4 and +4 voted 4 of 4 with b's +0x4000's delta, and the walks pairing its bytes with b's +0x0e06 as an instruction
  const V = BASE_A + 0x4000, D = BASE_B + 0x4000, E = BASE_B + 0x400c;
  const neighbours = [[V - 4, [[D - 4, 4]]], [V + 4, [[D + 4, 4]]]];
  const walks = [[0x4000, 0x0e06]];
  want('a tie the neighbours place', place([[V, [[E, 4], [D, 4]]], ...neighbours], walks)(V), D, 'near');
  want('the same tie, the other order of the votes', place([[V, [[D, 4], [E, 4]]], ...neighbours], walks)(V), D, 'near');
  // E146's shape: the tied votes are both b's other words (+0x3ffe and +0x4012), the neighbours give +0x4000
  want('a tie for neither of which the neighbours place', place([[V, [[D - 2, 4], [D + 0x12, 4]]], ...neighbours], walks)(V), D, 'near');
  // no strict majority without a tie (8 of 16)
  want('no strict majority', place([[V, [[E, 8], [D, 4], [D + 0x20, 4]]], ...neighbours], walks)(V), D, 'near');
  // one neighbour within 4 KB: its delta where it lands on a most-voted address, else unplaced (E145's WB_MOV id word)
  want('a tie with one neighbour on a voted address', place([[V, [[E, 4], [D, 4]]], neighbours[0]], walks)(V), D, 'near1');
  want('a tie with one neighbour on no voted address', place([[V, [[E, 4], [D + 4, 4]]], neighbours[0]], walks)(V), null);
  // no neighbours: unplaced, not the walks' +0x0e06
  want('a tie with no neighbours', place([[V, [[E, 4], [D, 4]]]], walks)(V), null);
  // neighbours that disagree, both more than 4 KB away and within 64 KB: unplaced; the control, two that agree
  want('a tie with far neighbours that disagree', place([[V, [[E, 4], [D, 4]]], [V - 0x2000, [[D - 0x2000, 4]]], [V + 0x2000, [[D + 0x2008, 4]]]], walks)(V), null);
  want('a tie with far neighbours that agree', place([[V, [[E, 4], [D, 4]]], [V - 0x2000, [[D - 0x2000, 4]]], [V + 0x2000, [[D + 0x2000, 4]]]], walks)(V), D, 'near');
  // a majority is the vote's, whatever the neighbours and the walks
  want('a majority', place([[V, [[E, 8], [D, 4]]], ...neighbours], walks)(V), E, 'vote');
  // no vote: the walks' pairing (code in the copy)
  want('no vote, a walk pairing', place([...neighbours], walks)(V), BASE_B + 0x0e06, 'code');
  // an uncached variable (0xa...) with no vote of its own: both neighbours' delta in its own view, where a's code names it
  // and b's the answer (E143's mode dial index 0xa32daba8 on E147), else kept
  const X = 0xa1001000, Y = X - 0xe9c, C = 0x40000000, beside = [[X - 4, [[Y - 4, 4]]], [X + 4, [[Y + 4, 4]]]], named = { inA: [X], inB: [Y] };
  want('an uncached word between two uncached votes', place(beside, [], named)(X), Y, 'near');
  want('the same where b names no such address', place(beside, [], { inA: [X] })(X), X, 'kept');
  want('the same where a does not name the word', place(beside, [], { inB: [Y] })(X), X, 'kept');
  want('an uncached word with one neighbour', place([beside[0]], [], named)(X), X, 'kept');
  want('an uncached word whose neighbours disagree', place([beside[0], [X + 4, [[Y + 8, 4]]]], [], named)(X), X, 'kept');
  // the cached view's votes at the same offsets are no neighbours of it, nor is a vote that changes the view
  want('an uncached word between two cached votes', place(beside.map(([v, m]) => [v - C, m.map(([t, n]) => [t - C, n])]), [], named)(X), X, 'kept');
  want('votes that change the view', place(beside.map(([v, m]) => [v, m.map(([t, n]) => [t - C, n])]), [], { inA: [X], inB: [Y - C] })(X), X, 'kept');
  // the cached view as before: one neighbour within 4 KB is enough
  want('a cached word with one neighbour', place([[X - C - 4, [[Y - C - 4, 4]]]])(X - C), Y - C, 'near1');
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = placeUnits();
  console.log(`place.mjs units: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  process.exit(u.bad.length ? 1 : 0);
}
