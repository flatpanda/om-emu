// The rules of facts.mjs for the C3D driver: its start, its queue and the resource loader its pictures come through.
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import { bytesAt, callsWhere, findString, imageBase, isRet, loadAt, loadsOf, runsTo, s32 } from './facts-scan.mjs';
import { taskStarts } from './facts-system.mjs';
import { resLoader } from './facts-ui.mjs';

// Whether offset o can be the entry of a function a rule gives: in the block, right after a return (each one here is,
// on E137, E144 and E148; D), and in none of the byte spans [from, to) the rule matched. Returns the reason why not, or
// null.
const notEntry = (img, o, ...spans) => (!(o >= 0 && o < img.length) ? 'outside the block' : spans.some(([from, to]) => o >= from && o < to) ? 'inside the calls it is read from' : !isRet(img, o - 3) ? 'not after a return' : null);

// The resource loader itself (src/lab/c3dnative.mjs S-C3DSHEET; E137 0x50145a44, E144 0x50157432, E148 0x50157d16, D):
// the function that holds resLoader's read of the resource block's index, entered at the one call target within
// LOADER_SPAN_BEFORE bytes before that read that opens as every body's loader does, `clr d0; mov d0,(abs32)` three
// times. More than one call of it is fine. Disassembly notation; throws where no call goes to such an opening, where
// calls go to more than one, and where the one is not after a return or returns before that read.
const LOADER_SPAN_BEFORE = 0x400;
export function resLoaderEntry(img, resLoad) {
  const { at } = resLoader(img, resLoad);
  const to = [...new Set(callsWhere(img, (t) => t <= at && t > at - LOADER_SPAN_BEFORE && bytesAt(img, t, [0x00, 0xfc, 0x81]) && bytesAt(img, t + 7, [0xfc, 0x81]) && bytesAt(img, t + 13, [0xfc, 0x81])).map((c) => c.to))];
  if (!to.length) throw new Error(`resLoaderEntry: no call goes to a loader's opening before the index read at ${h8(0x50000000 + at)}`);
  if (to.length !== 1) throw new Error(`resLoaderEntry: calls go to ${to.length} openings of a loader before the index read at ${h8(0x50000000 + at)}, want 1: ${to.sort((a, b) => a - b).map((t) => h8(0x50000000 + t)).join(', ')}`);
  const why = notEntry(img, to[0]) ?? (runsTo(img, to[0], at) ? null : 'its instructions do not run to that read');
  if (why) throw new Error(`resLoaderEntry: the loader's opening at ${h8(0x50000000 + to[0])} before the index read at ${h8(0x50000000 + at)}: ${why}`);
  return 0x50000000 + to[0];
}
// The two flash reads of that loader (entry: resLoaderEntry) that no block of an update holds: its first, the factory's
// sound area, and the one of a table whose tag it looks at (`mov 1017,d1`, the tag's place at the end of the 1024
// bytes, right after the read is stored) and which it replaces by a copy of its own where the tag is missing. A read is
// `mov ADDR,a0; mov d0,a1; mov LEN,d0; mov OP,d1; call` (E137 0x50145a64: 0x47a80000, 1024 bytes; E148 0x50157d33:
// 0x46620000 and 0x50157dc5: 0x40600000, 1024 bytes each; D). Only reads its instructions run to are its own. Returns
// [{at, n}, {at, n}]; throws where the form is not there, or where a read is not in the flash or too short for the tag.
const LOADER_READS_SPAN = 0x200, FLASH = [0x40000000, 0x48000000], TAG_AT = 1017;
export function resLoaderOutside(img, entry) {
  const o0 = entry - 0x50000000, reads = [];
  for (let o = o0; o < o0 + LOADER_READS_SPAN; o++) {
    if (!bytesAt(img, o, [0xfc, 0xdc, null, null, null, null, 0xf1, 0xe1, 0x2c]) || !runsTo(img, o0, o)) continue;
    const op = o + 11, call = op + (img[op] === 0x85 ? 2 : img[op] === 0x2d ? 3 : NaN);
    if (img[call] !== 0xcd && img[call] !== 0xdd) continue;
    const next = call + (img[call] === 0xcd ? 5 : 7);
    reads.push({ at: u32(img, o + 2), n: img[o + 9] | img[o + 10] << 8, tagged: bytesAt(img, next, [0xfc, 0x80, null, null, null, null, 0x2d, 0xf9, 0x03]) });
  }
  const tagged = reads.filter((r) => r.tagged);
  if (tagged.length !== 1 || reads[0] === tagged[0]) throw new Error(`resLoaderOutside: of the ${reads.length} reads from ${h8(entry)}, ${tagged.length} look for a tag, want one, not the first`);
  const two = [reads[0], tagged[0]].map(({ at, n }) => ({ at, n })), odd = two.filter(({ at, n }, i) => at < FLASH[0] || at + n > FLASH[1] || n <= (i ? TAG_AT : 0));
  if (odd.length || two[0].at === two[1].at) throw new Error(`resLoaderOutside: the reads from ${h8(entry)}, ${two.map(({ at, n }) => `${n} bytes at ${h8(at)}`).join(' and ')}, are not two places of the flash, the second with its tag at ${TAG_AT}`);
  return two;
}

// The C3D driver's start (src/lab/c3dnative.mjs H-C3DBOOT; docs/hle-gaps/4.12.md 4.12.2). The boot calls the driver's
// five module inits, `call d32,[],4` one after the other, right after a log mark (the same call with its argument
// loaded before it), and then starts "C3D", "C3D_EXE_BRIDGE", "C3D_EXE" and "C3D_UPDATE" in this order, each start
// right after the one before it (taskStarts; E137 0x6019d9c4..0x6019da52 in the run-time copy, D). C3D_EXE's own init
// creates the OpenVG library's task: `mov "DMP_RD_MGR",a0; mov 2,d0; clr d1; mov ENTRY,a1` (E137 0x60c25bad, D). taSt:
// OlyTaSt's place (disassembly notation). Returns {inits, tasks: [{name, site, word}], manager} (disassembly notation
// and the id words), undefined on a block that starts none of the four; throws where only part of the form is there:
// another count of inits, no log mark before them, the manager's creation not there once, an init or the manager's
// entry that cannot be one (notEntry), one place given twice, or an id word outside the run-time copy, at an odd
// address or twice.
const C3D_STARTS = ['C3D', 'C3D_EXE_BRIDGE', 'C3D_EXE', 'C3D_UPDATE'];
const C3D_INITS = 5;
export function c3dStart(img, taSt) {
  const rule = 'c3dStart', starts = taskStarts(img, taSt), first = starts.findIndex((x) => x.name === C3D_STARTS[0]);
  if (first < 0) {
    const others = starts.filter((x) => C3D_STARTS.includes(x.name));
    if (!others.length) return undefined;
    throw new Error(`${rule}: ${others.map((x) => x.name).join(', ')} started from ${h8(others[0].site)}, and no ${C3D_STARTS[0]} before`);
  }
  const tasks = starts.slice(first, first + C3D_STARTS.length);
  if (starts.filter((x) => x.name === C3D_STARTS[0]).length !== 1 || tasks.some((x, i) => x.name !== C3D_STARTS[i] || x.word === null || (i > 0 && x.site !== tasks[i - 1].next)) || tasks.length !== C3D_STARTS.length) {
    throw new Error(`${rule}: the starts from ${h8(tasks[0].site)} are ${tasks.map((x) => x.name).join(', ')}, want ${C3D_STARTS.join(', ')} once, one after the other`);
  }
  // the inits, backwards from the first start to the log mark: every one of them, or none is given
  const inits = [], plain = (p) => p >= 0 && img[p] === 0xdd && img[p + 5] === 0 && img[p + 6] === 4;
  let p = tasks[0].site - 0x50000000 - 7;
  for (; plain(p) && loadAt(img, p - 6) === null; p -= 7) inits.unshift(p + s32(img, p + 1));
  if (inits.length !== C3D_INITS || !plain(p)) throw new Error(`${rule}: ${inits.length} module inits right before the start at ${h8(tasks[0].site)}${plain(p) ? '' : ', with no log mark before them'}, want ${C3D_INITS} after a log mark`);
  const { base } = imageBase(img), entries = [];
  for (const str of findString(img, 'DMP_RD_MGR', { nul: true, after: true })) {
    for (const p of loadsOf(img, base + str)) if (bytesAt(img, p, [0xfc, 0xdc]) && bytesAt(img, p + 6, [0x80, 0x02, 0x04, 0xfc, 0xdd, null, null, null, null])) entries.push({ at: p, to: u32(img, p + 11) - base });
  }
  if (entries.length !== 1) throw new Error(`${rule}: ${entries.length} creations of DMP_RD_MGR, want 1`);
  // what is given: each function's entry, each id word
  const span = [p - 6, tasks.at(-1).next - 0x50000000], [{ at, to: manager }] = entries, made = [at, at + 15];   // from the log mark's argument to the last start's end; the creation
  for (const [what, o] of [...inits.map((o, k) => [`module init ${k + 1}`, o]), ["DMP_RD_MGR's entry", manager]]) {
    const why = notEntry(img, o, span, made);
    if (why) throw new Error(`${rule}: ${what}, ${h8(0x50000000 + o)}, before the start at ${h8(tasks[0].site)}: ${why}`);
  }
  const places = [...inits, manager, taSt - 0x50000000];
  if (new Set(places).size !== places.length) throw new Error(`${rule}: the module inits, DMP_RD_MGR's entry and OlyTaSt are not ${places.length} places: ${places.map((o) => h8(0x50000000 + o)).join(', ')}`);
  const words = tasks.map((x) => x.word - base);
  if (words.some((o, i) => o < 0 || tasks[i].word & 1 || o + 2 > img.length || (o + 2 > span[0] && o < span[1])) || new Set(words).size !== words.length) throw new Error(`${rule}: the id words of the starts from ${h8(tasks[0].site)} are not ${words.length} even places of the run-time copy outside those calls: ${tasks.map((x) => h8(x.word)).join(', ')}`);
  return { inits: inits.map((o) => 0x50000000 + o), tasks: tasks.map(({ name, site, word }) => ({ name, site, word })), manager: 0x50000000 + manager };
}

// C3D_EXE's queue, which the application's API does not name (src/lab/c3dnative.mjs own_send): the id by its name in
// the object-name tables, records {char name[24], u16 id}. A task and a queue share the name, and each core's queues
// are a run of their own by id from 1, after the task tables. So: the one record "C3D_EXE" after C3D's own queue record
// (queue: its id), 0x1000 for CPU 1 (E137 0xf at 0x61442f96, C3D's 0x9e at 0x61442182; E144 0xf, E148 0xf; D). Throws
// where C3D's record is not there once, not one C3D_EXE after it, or that one not in a run of named records by id from
// 1, all after C3D's.
export function c3dExeQueue(img, queue) {
  const REC = 26, id = (o) => img[o + 24] | img[o + 25] << 8, records = (name) => {
    const want = [...name.padEnd(24, '\0')].map((c) => c.charCodeAt(0)), out = [];
    for (let o = img.indexOf(want[0]); o >= 0 && o + REC <= img.length; o = img.indexOf(want[0], o + 1)) if (bytesAt(img, o, want)) out.push(o);
    return out;
  };
  const own = records('C3D').filter((o) => id(o) === queue), after = own.length === 1 ? records('C3D_EXE').filter((o) => o >= own[0] + REC) : [];
  if (own.length !== 1 || after.length !== 1) throw new Error(`c3dExeQueue: ${own.length} records of C3D's queue ${queue}, want 1, and ${after.length || 'no'} C3D_EXE after it, want 1`);
  const [at] = after, n = id(at), first = at - REC * (n - 1);
  // a record's name: letters, digits and underscores, then zeros to its end
  const named = (o) => { let k = 0; while (k < 24 && /\w/.test(String.fromCharCode(img[o + k]))) k++; const len = k; while (k < 24 && img[o + k] === 0) k++; return len > 0 && k === 24; };
  if (n === 0 || n > 0xfff || first < own[0] + REC || Array.from({ length: n }, (_, i) => first + REC * i).some((o, i) => id(o) !== i + 1 || !named(o))) throw new Error(`c3dExeQueue: the record at ${h8(0x50000000 + at)} (id ${n}) is not in a run by id from 1 after C3D's`);
  return 0x1000 | n;
}
