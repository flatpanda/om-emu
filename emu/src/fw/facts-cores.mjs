// The rules of facts.mjs for the other cores: where CPU 0's reset head starts them, and CPU 1's own start.
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import { FLASH_VIEW, cached } from './facts-const.mjs';
import { bytesAt, callAt, imageBase } from './facts-scan.mjs';

// The other cores' reset entries (docs/om1-cores-spec.md 3.1 step 4; src/lab/cpu1.mjs H-CPU1RELEASE, cpu2.mjs
// H-CPU2RELEASE, cpu3.mjs H-CPU3RELEASE): CPU 0's reset head writes each core's run-time entry to its start-address
// register, CPU n's at CORE_START + 4 (n - 1) (the registers' meaning is I), by `mov imm32,Am` (the entry), `mov
// imm32,An` (the register), `mov Am,(An)` (fc dc+m imm32, fc dc+n abs32, f0 10+4m+n). X: on the 19 bodies of
// src/fw/models.mjs every such store lies at block offsets 0x278..0x38c and there are the kernel's CPUs less one of
// them. The block is searched whole, and a store outside CORE_HEAD throws, as do an entry outside the image, two entries for
// one register, registers not CPUs 1..k in a row and, where cpus (kernelCpus) is given, a count other than cpus - 1.
// Returns [{cpu, at, last, word, entry, offset}] by cpu (at: the first mov's address in the flash notation, last: that of
// the last store where the same one is repeated; entry: the run-time address in the cached view; offset: its block
// offset), or undefined where there is none and cpus is not given.
export const CORE_START = 0x98d00140, CORE_START_MAX = 3, CORE_HEAD = [0xb6, 0x500];
export function coreStarts(img, cpus = null) {
  const { base } = imageBase(img), found = new Map();
  for (let o = img.indexOf(0xfc); o >= 0 && o + 14 <= img.length; o = img.indexOf(0xfc, o + 1)) {
    const m = img[o + 1] - 0xdc, n = img[o + 7] - 0xdc;
    if (m < 0 || m > 3 || n < 0 || n > 3 || m === n || img[o + 6] !== 0xfc || img[o + 12] !== 0xf0 || img[o + 13] !== (0x10 | m << 2 | n)) continue;
    const word = u32(img, o + 8), k = (word - CORE_START) >>> 0;
    if (k & 3 || k >= 4 * CORE_START_MAX) continue;
    const at = FLASH_VIEW + o, entry = cached(u32(img, o + 2)), cpu = (k >> 2) + 1, had = found.get(cpu);
    if (o < CORE_HEAD[0] || o + 14 > CORE_HEAD[1]) throw new Error(`coreStarts: a store to CPU ${cpu}'s start register at ${h8(at)}, outside the reset head`);
    if (entry < base || entry >= base + img.length) throw new Error(`coreStarts: CPU ${cpu}'s start register takes ${h8(entry)} at ${h8(at)}, outside the image`);
    if (had && had.entry !== entry) throw new Error(`coreStarts: CPU ${cpu}'s start register ${h8(word)} takes ${h8(had.entry)} at ${h8(had.at)} and ${h8(entry)} at ${h8(at)}`);
    if (had) had.last = at; else found.set(cpu, { cpu, at, last: at, word, entry, offset: entry - base });
  }
  if (cpus !== null && found.size !== cpus - 1) throw new Error(`coreStarts: ${found.size} start registers written, the kernel's ${cpus} CPUs want ${cpus - 1}`);
  if (!found.size) return undefined;
  const rows = [...found.values()].sort((a, b) => a.cpu - b.cpu);
  if (rows.some((r, i) => r.cpu !== i + 1)) throw new Error(`coreStarts: start registers for CPUs ${rows.map((r) => r.cpu).join(', ')}, not 1..${rows.length} in a row`);
  return rows;
}
// The head's release word around those stores (E143's H-CPU2RELEASE flag 0xa3258360, cores spec 3.1 step 4): the word
// of the `mov Dm,(abs32)` (fc 81+4m abs32) right before the first start store, which the head stores again within
// CORE_RELEASE_SPAN bytes after the last. The values stored (0, then 1 on E143) are not read here. waits: the CPUs
// whose entry spins on the word (cores spec 3.2) within its first CORE_RELEASE_SPAN bytes, `mov (abs32),d0; cmp 0,d0;
// beq` or `bne` back to the load (fc a4 abs32, a0 00, c8 or c9 f8), each {cpu, until}: 'nonzero' where it loops while
// the word is 0 (beq), 'zero' where it loops while it is not (bne). X, by body: all of them until it is not 0 on E143,
// E146, E147, E144, E148, E139, E142, E140, E145, E133, E130, E129 and E132; CPU 2 alone on E134, until it is not 0,
// and on E118, E120 and E122, until it is 0 (the 1 that releases E143's cores would hold it there); none on E137.
// Returns {word, stores, waits}, or null where the stores are not of that shape, as on E125.
export const CORE_RELEASE_SPAN = 0x200;
export function coreRelease(img, starts) {
  if (!starts?.length) return null;
  const first = Math.min(...starts.map((r) => r.at)) - FLASH_VIEW, last = Math.max(...starts.map((r) => r.last)) - FLASH_VIEW;
  const store = (o) => img[o] === 0xfc && (img[o + 1] & 0xf3) === 0x81;
  if (!store(first - 6)) return null;
  const word = u32(img, first - 4), stores = [FLASH_VIEW + first - 6];
  for (let o = last + 14; o + 6 <= Math.min(img.length, last + 14 + CORE_RELEASE_SPAN); o++) if (store(o) && u32(img, o + 2) === word) stores.push(FLASH_VIEW + o);
  if (stores.length < 2) return null;
  const spin = (o) => img[o] === 0xfc && img[o + 1] === 0xa4 && u32(img, o + 2) === word &&
    img[o + 6] === 0xa0 && img[o + 7] === 0 && (img[o + 8] === 0xc8 || img[o + 8] === 0xc9) && img[o + 9] === 0xf8;
  const waits = [];
  for (const r of starts) {
    const ways = new Set();
    for (let o = r.offset; o + 10 <= Math.min(img.length, r.offset + CORE_RELEASE_SPAN); o++) if (spin(o)) ways.add(img[o + 8] === 0xc8 ? 'nonzero' : 'zero');
    if (ways.size > 1) throw new Error(`coreRelease: CPU ${r.cpu}'s entry waits on ${h8(word)} both ways`);
    if (ways.size) waits.push({ cpu: r.cpu, until: [...ways][0] });
  }
  return { word, stores, waits };
}

// CPU 1's own start up to its idle command loop, for a lab that runs core 1 without core 2 (src/lab/cpu1.mjs Cpu1Alone;
// docs/hle-gaps/4.6.md 4.6.37), read from its entry (coreStarts) by the forms below (D, E137 1.7 / E144 1.2 / E148 1.1):
//   cache_control  the entry's `mov d3,(1032,a2)` (0x50006315 / 0x500070b0 / 0x500075b0)
//   init           where its `mov imm32,a0; jmp (a0)` goes (0x500063ee / 0x50007189 / 0x50007689)
//   uart           the UART's character function (0x50000416 / 0x50000409 / 0x50000409): init's first call prints a mark
//                  with the string function, which calls it with each character, `movbu (a2),d0; call`
//   clear, cleared init's `mov FROM,d0; mov TO,d1; call`: the fill and its range, right after a mark for the log
//   boot           the task after init, BOOT_CPU1: `movm [a2],(sp); add -4,sp; mov MARK,a0; call` of that log
//   tasks          the id words of BOOT_CPU1's three starts, `movhu (WORD),d0; exth d0; call act_tsk`: the first two
//                  log "CPUCONN1" and "CPUSW1", the third no name of its own
//   link           CPU 0's two starts of the same form, which log "CPUCONN0" and "CPUSW0": their id words
//   call_tasks     the CPUCALL tasks' entries by CPU: one function of one form per CPU, each told by the name of the
//                  queue it makes, "T_DTQ0_0" for CPU 0's and so on
//   contest        the tasks of one endless form, `add -4,sp; call; bra` to the call, one right after the other: two in
//                  the block, CPU 1's before CPU 2's (that order D on E143, from what its BOOT_CPU1 and BOOT_CPU2
//                  start; I elsewhere, and Cpu1Alone checks it against CPU 1's own task table)
//   ready, idle    the two words the function BOOT_CPU1 calls with 0 right before its starts sets to 0x77777777: for
//                  0 the one CPU 2 waits for, for 1 the command loop's (CORE_READY, the whole function)
//   loop           after the block's one call of that function with 1: the command loop
//   pass, halts    in the loop, `mov (abs32),d0; cmp 0,d0; beq` over `mov 8,d0; movhu d0,(0x8040)` and five nops: once a
//                  pass; halts: the first nop there and in the loop's own sleep before its head
// Addresses in the flash notation, words as the code has them. Throws, naming the part, where a form is not there or
// is there more often than said here, a call used goes out of the image, or a word or range cannot be one. A form is
// looked for where the part is (a range after the one before it), and in the whole image for the CPUCALL and contest
// tasks, CPU 0's two starts and the command loop.
// CORE_READY: cmp 0,d0; beq arm 0; cmp 1,d0; beq arm 1; bra end; each arm `mov 0x77777777,d0; mov d0,(abs32)`, arm 0
// then bra end; end: retf. The two words are at +0x12 and +0x20
const CORE_READY = [0xa0, 0x00, 0xc8, 0x08, 0xa0, 0x01, 0xc8, 0x12, 0xca, 0x1c,
  0xfc, 0xcc, 0x77, 0x77, 0x77, 0x77, 0xfc, 0x81, null, null, null, null, 0xca, 0x0e,
  0xfc, 0xcc, 0x77, 0x77, 0x77, 0x77, 0xfc, 0x81, null, null, null, null, 0xde, 0x00, 0x00];
const CPU_CALL_HEAD = [0xcf, 0xa0, 0xf8, 0xfe, 0xf8, 0x00, 0x85, 0x21, 0x90, 0x00];
const CORE_HALT = [0x80, 0x08, 0x03, 0x40, 0x80, 0xcb, 0xcb, 0xcb, 0xcb, 0xcb];
export function cpu1Boot(img, starts, cpus) {
  const { base } = imageBase(img), at = (o) => FLASH_VIEW + o;
  const all = (pat, from, to) => {
    const out = [];
    for (let o = from; o < to; o++) if (bytesAt(img, o, pat)) out.push(o);
    return out;
  };
  const one = (what, list) => {
    if (list.length !== 1) throw new Error(`cpu1Boot: ${what}: ${list.length} places${list.length ? ` (${list.slice(0, 4).map((o) => h8(at(o))).join(', ')})` : ''}, want 1`);
    return list[0];
  };
  const text = (a) => {
    let s = '';
    for (let o = cached(a) - base; o >= 0 && o < img.length && img[o] && s.length < 16; o++) s += String.fromCharCode(img[o]);
    return s;
  };
  // a call into the image; the one call that ends at o (null for none, or for two readings of the bytes before it)
  const callIn = (o) => { const c = callAt(img, o); return c && c.to >= 0 && c.to < img.length ? c : null; };
  const callBefore = (o) => {
    const found = [5, 7].map((n) => [callIn(o - n), n]).filter(([c, n]) => c?.len === n);
    return found.length === 1 ? found[0][0] : null;
  };
  const abs = [null, null, null, null];
  const entry = starts?.find((r) => r.cpu === 1)?.offset;
  if (entry === undefined) throw new Error('cpu1Boot: no CPU 1 entry');
  const cache = one("the entry's cache-control store", all([0xfa, 0x1e, 0x08, 0x04], entry, entry + 0x40));
  const init = cached(u32(img, one("the entry's jump", all([0xfc, 0xdc, ...abs, 0xf0, 0xf4], entry, entry + 0x100)) + 2)) - base;
  if (init < 0 || init >= img.length) throw new Error(`cpu1Boot: the entry's jump goes out of the image (${h8(init + base)})`);
  const fill = one("init's fill", all([0xfc, 0xcc, ...abs, 0xfc, 0xcd, ...abs], init, init + 0x80).filter((o) => callIn(o + 12)));
  const cleared = [u32(img, fill + 2), u32(img, fill + 8)];
  if (cleared.some((a) => a & 3) || cleared[0] < base + img.length || cleared[1] <= cleared[0]) throw new Error(`cpu1Boot: init's fill ${h8(cleared[0])}..${h8(cleared[1])}: not a range of words after the image`);
  const log = callBefore(fill)?.to;
  if (log === undefined) throw new Error(`cpu1Boot: no call right before init's fill ${h8(at(fill))}`);
  const puts = bytesAt(img, init + 3, [0xfc, 0xdc]) ? callIn(init + 9)?.to : undefined;
  if (puts === undefined) throw new Error(`cpu1Boot: init ${h8(at(init))} does not open with its mark on the UART`);
  const chars = all([0xf0, 0x42], puts, puts + 0x20).map((o) => callIn(o + 2)?.to).filter((x) => x !== undefined);
  if (chars.length !== 1) throw new Error(`cpu1Boot: the UART's string function ${h8(at(puts))} has ${chars.length} calls with a character, want 1`);
  const uart = chars[0];
  const boot = one('BOOT_CPU1', all([0xcf, 0x20, 0xf8, 0xfe, 0xfc, 0xfc, 0xdc, ...abs], init, init + 0x200).filter((o) => callIn(o + 11)?.to === log));
  // a start: the id word's load, maybe the name's (mov NAME,a2), exth d0, the call, maybe the name's (mov NAME,a0)
  const start = (o) => {
    let p = o + 6, name = null;
    if (bytesAt(img, p, [0xfc, 0xde])) { name = text(u32(img, p + 2)); p += 6; }
    const c = img[p] === 0x18 ? callIn(p + 1) : null;
    if (!c) return null;
    if (name === null && bytesAt(img, p + 1 + c.len, [0xfc, 0xdc])) name = text(u32(img, p + 3 + c.len));
    return { at: o, word: u32(img, o + 2), to: c.to, name };
  };
  const own = all([0xfc, 0xac], boot, boot + 0x120).map(start).filter(Boolean);
  if (own.length !== 3 || own.some((s) => s.to !== own[0].to) || own[0].name !== 'CPUCONN1' || own[1].name !== 'CPUSW1') {
    throw new Error(`cpu1Boot: BOOT_CPU1's starts ${own.map((s) => `${h8(at(s.at))} ${s.name}`).join(', ') || 'none'}, want CPUCONN1, CPUSW1 and one more`);
  }
  const named = [];
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) {
    if (img[o + 1] !== 0xac) continue;
    const s = start(o);
    if (s?.to === own[0].to && s.name) named.push(s);
  }
  const link = ['CPUCONN0', 'CPUSW0'].map((n) => u32(img, one(`the start of ${n}`, named.filter((s) => s.name === n).map((s) => s.at)) + 2));
  const ids = [...own.map((s) => s.word), ...link];
  if (new Set(ids).size !== ids.length || ids.some((a) => a & 1 || a < base || a + 2 > base + img.length)) throw new Error(`cpu1Boot: the id words ${ids.map(h8).join(', ')}: not five of the image's`);
  const calls = [];
  for (let o = img.indexOf(0xcf); o >= 0; o = img.indexOf(0xcf, o + 1)) {
    if (!bytesAt(img, o, CPU_CALL_HEAD)) continue;
    const q = o + CPU_CALL_HEAD.length + (callIn(o + CPU_CALL_HEAD.length)?.len ?? 0);
    calls.push({ at: o, queue: bytesAt(img, q, [0xfc, 0xdc]) ? text(u32(img, q + 2)) : null });
  }
  if (calls.length !== cpus) throw new Error(`cpu1Boot: ${calls.length} CPUCALL tasks (${calls.map((c) => h8(at(c.at))).join(', ')}), the kernel has ${cpus} CPUs`);
  const callTasks = calls.map((_, n) => one(`CPU ${n}'s CPUCALL task (T_DTQ${n}_0)`, calls.filter((c) => c.queue === `T_DTQ${n}_0`).map((c) => c.at)));
  const contest = [];
  for (let o = img.indexOf(0xf8); o >= 0; o = img.indexOf(0xf8, o + 1)) if (bytesAt(img, o, [0xf8, 0xfe, 0xfc, 0xcd, null, null, null, null, 0xca, 0xfb]) && callIn(o + 3)) contest.push(o);
  if (contest.length !== 2 || contest[1] !== contest[0] + 10 || callIn(contest[0] + 3).to !== callIn(contest[1] + 3).to) {
    throw new Error(`cpu1Boot: the contest tasks: ${contest.slice(0, 4).map((o) => h8(at(o))).join(', ') || 'none'}, want two of one call, one right after the other`);
  }
  const mark = callBefore(own[0].at);
  if (!mark || img[own[0].at - mark.len - 1] !== 0x00) throw new Error(`cpu1Boot: no call with 0 right before BOOT_CPU1's first start ${h8(at(own[0].at))}`);
  if (!bytesAt(img, mark.to, CORE_READY)) throw new Error(`cpu1Boot: ${h8(at(mark.to))} is not the function that sets one word for 0 and one for 1`);
  const words = [u32(img, mark.to + 0x12), u32(img, mark.to + 0x20)];
  if (words[0] === words[1] || words.some((a) => a & 3)) throw new Error(`cpu1Boot: the ready words ${words.map(h8).join(', ')}: not two words`);
  const heads = [];
  for (let o = 2; o + 5 <= img.length; o++) {              // callAt checks the longer form's end
    if (img[o] !== 0xcd && img[o] !== 0xdd) continue;
    const c = callAt(img, o);
    if (c?.to === mark.to && img[o - 2] === 0x80 && img[o - 1] === 0x01) heads.push(o + c.len);
  }
  const loop = one('the command loop', heads);
  const pass = one("the command loop's pass", all([0xfc, 0xa4, ...abs, 0xa0, 0x00, 0xc8, 0x0f, ...CORE_HALT], loop, loop + 0x300));
  const halts = all(CORE_HALT, loop - 0x60, pass + 0x20);
  if (halts.length !== 2 || halts[0] !== loop - 0x3d || halts[1] !== pass + 0x0a) throw new Error(`cpu1Boot: ${halts.length} sleeps in the command loop (${halts.map((o) => h8(at(o))).join(', ')}), want one before its head and one in its pass`);
  return { cache_control: at(cache), init: at(init), clear: at(callIn(fill + 12).to), cleared, uart: at(uart),
    boot: at(boot), tasks: own.map((s) => s.word), link, call_tasks: callTasks.map(at), contest: contest.map(at), ready: words[0], idle: words[1], loop: at(loop), pass: at(pass), halts: halts.map((o) => at(o + 5)) };
}
