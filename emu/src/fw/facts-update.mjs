// The camera's own firmware update from a file on the card (docs/hle-gaps/4.7.md 4.7.75), for src/lab/fwupdate.mjs: the
// task FIRMUP_SRV, the two tasks that alternate its pictures, and the places in the server's code the lab watches or
// answers. No table of bin/port.mjs holds them. E143, E146 and E147 have this form; the other bodies' servers are built
// otherwise and are refused by name (docs/hle-gaps/4.7.md 4.7.75 lists where each leaves it). The addresses in the
// comments are E143's, D.
import { u32 } from '../util/bytes.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { PLAY_START, PLAY_START_NAME, bytesAt, callAt, callsTo, findBytes, findString, imageBase, isRet, le32, loadsOf } from './facts-scan.mjs';

const NOTATION = 0x50000000, any = (n) => Array(n).fill(null), CALL = [0xdd, ...any(6)];
const D = (o) => h8(NOTATION + o);
// the server's code from its entry: the file check, the writers and the lamp are one source file (0x51034f59..0x51036950)
const SERVER_SPAN = 0x1c00, SERVER_BEFORE = 0x700;

// A task's start in a boot stage by the name the stage logs after it: `[call INIT;] movhu (W),d0; exth d0; call start;
// mov NAME,a0; call log`. Returns {init: the call before it (an offset), word: W, the task's id word}, or null where no start is logged so; throws for two, or for one without a call before it.
function startNamed(img, base, name, rule) {
  const at = findString(img, name, { nul: true, after: true }).flatMap((o) => loadsOf(img, base + o)).filter((p) => img[p + 1] === 0xdc && bytesAt(img, p - PLAY_START_NAME, PLAY_START)).map((p) => p - PLAY_START_NAME);
  if (!at.length) return null;
  const inits = at.length === 1 ? [5, 7].map((n) => callAt(img, at[0] - n)).filter((c, k) => c && c.len === [5, 7][k]) : [];
  if (inits.length !== 1) throw new Error(`${rule}: ${at.length} starts logged as ${name} (${at.map(D).join(', ')}) with ${inits.length} init calls before, want one of each`);
  return { init: inits[0].to, word: u32(img, at[0] + 2) };
}

// The search's callback for one entry of the folder, as an offset: `mov CALLBACK,d0; mov a0,(20,sp); mov d0,(56,sp)` right
// behind its frame's other fields, in the server's code
function searchOf(img, base, server, rule) {
  const at = [];
  for (let o = server.init - SERVER_BEFORE; o < server.init + SERVER_SPAN; o++) if (bytesAt(img, o, [0xfc, 0xcc, null, null, null, null, 0x43, 0x14, 0x42, 0x38])) at.push(u32(img, o + 2) - base);
  const s = [...new Set(at)];
  if (s.length !== 1) throw new Error(`${rule}: ${s.length} callbacks of the search (${s.map(D).join(', ')}), want one`);
  return s[0];
}
// firmwareUpdate's `found` alone, which is all a session needs before the camera looks at an update file: a fifth of the
// whole rule's time. undefined where the image has no FIRMUP_SRV start
export function updateSearch(img) {
  const rule = 'updateSearch', { base } = imageBase(img), server = startNamed(img, base, 'FIRMUP_SRV', rule);
  return server === null ? undefined : NOTATION + searchOf(img, base, server, rule);
}

// {server, effect, exec: {init, word} of FIRMUP_SRV (0x501ea5c3), EFFECT (0x501e9fe8) and EFFECT_EXE (0x501e9fc6);
//  effect.queue: the id word of EFFECT's queue (0x600432d6), which its init loads first;
//  found: the search's callback for one entry of the folder (0x5103505f);
//  asked: the server's code after a request came in (0x510351e0); empty: the size test behind it (0x51035216),
//  request: the message's place on the server's stack there (24), whose word +4 the test reads;
//  flush: the return of the block check's whole-cache flush (0x510363a6), given flush_fn;
//  verdict: the returns of the block validator (0x5103565f, its calls in the server);
//  ok, ng: the two ends (0x51034c7b, 0x51034d6b); wait: the final wait (0x51034e51), loop: its loop's head
//  (0x51034e79), poll: the lever's look (0x51036950), cut: the return of its supply cut (0x51034f2a);
//  writes: the returns of the server's flash writes, {part: 0x5103649b, boot: 0x51036445, date: 0x510354e9};
//  save: the return of the settings' save before the request (0x50d0516e);
//  is, lens, strobe, scpu: the writers behind other processors (0x51036510, 0x510364dd, 0x510364c2, 0x5103655b);
//  scpu_try: one attempt at the sub-CPU (0x51036bd6), its argument the image's record}
// flush, access, save: the kernel's whole-cache flush, the flash access and the settings' save (disassembly notation).
// undefined where the image has no FIRMUP_SRV start; throws where a part is missing or there are two.
export function firmwareUpdate(img, { flush: flush_fn, access, save: save_fn }) {
  const rule = 'firmwareUpdate', { base } = imageBase(img);
  const server = startNamed(img, base, 'FIRMUP_SRV', rule);
  if (server === null) return undefined;
  const effect = startNamed(img, base, 'EFFECT', rule), exec = startNamed(img, base, 'EFFECT_EXE', rule);
  if (!effect || !exec) throw new Error(`${rule}: FIRMUP_SRV without ${effect ? 'EFFECT_EXE' : 'EFFECT'}`);
  if (!bytesAt(img, effect.init, [0xfc, 0xac])) throw new Error(`${rule}: EFFECT's init ${D(effect.init)} does not start with its queue's id word`);
  const lo = server.init - SERVER_BEFORE, hi = server.init + SERVER_SPAN;
  const hits = (pat, from = lo, to = hi) => { const out = []; for (let o = from; o < to; o++) if (bytesAt(img, o, pat)) out.push(o); return out; };
  const one = (list, what) => { const s = [...new Set(list)]; if (s.length !== 1) throw new Error(`${rule}: ${s.length} ${what} (${s.map(D).join(', ')}), want one`); return s[0]; };
  // a function's entry: the last call target before a place of it, within span bytes, that lies right behind a return
  const entryBefore = (at, span, what) => one([...new Set(findCalls(img, lo, hi).filter((c) => c.to <= at && c.to > at - span && isRet(img, c.to - 3)).map((c) => c.to))].sort((a, b) => b - a).slice(0, 1), what);
  const received = one(hits([0xa0, 0xfe, 0xc8, 0x05, 0x2e, 0x03, 0x33]), 'receives of the server') + 7;
  const empty = one(hits([0x58, null, 0xa0, 0x00, 0xc9, null, 0xfc, 0xdc], received, received + 0x60), 'size tests');
  // the final wait: `call poll; mov d0,d2; extbu d2; cmp 0,d2; beq` back to `mov d3,d0`
  const back = one(hits([0x8c, 0xcd, null, null, null, null, 0x82, 0x16, 0xaa, 0x00, 0xc8, 0xf6]), 'final waits');
  const poll = callAt(img, back + 1).to, wait = entryBefore(back, 0x60, 'entries of the final wait');
  const cut = one(hits([0x00, 0x04, 0x3c, 0x50, ...CALL, 0xfc, 0xdc], back, back + 0x100), 'supply cuts of the final wait') + 11;
  const waits = callsTo(img, wait).filter((o) => o >= lo && o < hi);
  const ng = entryBefore(one(waits.filter((o) => bytesAt(img, o - 2, [0x80, 0x04])), 'waits of the NG end'), 0x100, 'NG ends');
  const ok = entryBefore(one(waits.filter((o) => bytesAt(img, o - 2, [0x58, 0x04]) && o < ng), 'waits of the OK end'), 0x100, 'OK ends');
  const flush = one(callsTo(img, flush_fn - NOTATION).filter((o) => o >= lo && o < hi).map((o) => o + callAt(img, o).len), 'cache flushes of the block check');
  // the validator: the function the server's body calls for eight request types and more
  const byTarget = new Map();
  for (const c of findCalls(img, received, received + 0x480)) if (c.to > received && c.to < hi) byTarget.set(c.to, [...byTarget.get(c.to) ?? [], c.at + c.len]);
  const check = one([...byTarget].filter(([, at]) => at.length >= 6).map(([to]) => to), 'validators');
  const program = [0xfc, 0xcd, ...le32(0x10101)], store = [0xfc, 0xcd, ...le32(0x10100)];
  const flash = (pat, from, to) => hits(pat, from, to).flatMap((o) => findCalls(img, o, o + 16).filter((c) => c.to === access - NOTATION).slice(0, 1).map((c) => c.at + c.len));
  const programs = flash(program);
  if (programs.length !== 2) throw new Error(`${rule}: ${programs.length} block writes (${programs.map(D).join(', ')}), want the boot part's and the others'`);
  const date = one(flash(store), "writes of the date's file");
  // the four writers: the IS controller's request {command 128}, the lens's stop then its request, the strobe's 0x1000
  const fn = (pat, back_by, what) => entryBefore(one(hits(pat, check), what), back_by, what);
  const is = fn([0x2d, 0x80, 0x00, ...CALL], 0x60, "the IS controller's writers");
  const strobe = fn([0x2d, 0x00, 0x10, ...CALL], 0x20, "the strobe's writers");
  const lens = fn([0x85, 0x01, ...CALL, 0x81, 0x1d, 0xa5, 0x00], 0x30, "the lens's writers");
  // the sub-CPU's: the attempt reads the date at 0x0803fff8; the writer is the one the server's code calls
  const dates = findBytes(img, [0xfc, 0xcd, ...le32(0x0803fff8)]).filter((o) => o > check && o < hi + 0x800);
  if (!dates.length) throw new Error(`${rule}: no read of the sub-CPU's date`);
  const near = findCalls(img, check, dates[0]);
  const scpu_try = one(near.filter((c) => c.to <= dates[0] && dates[0] - c.to < 0xc0 && c.at < c.to).map((c) => c.to), "attempts at the sub-CPU");
  const start = one(near.filter((c) => c.to < scpu_try && scpu_try - c.to < 0x280 && c.at < c.to && c.to > hits([0x2d, 0x80, 0x00, ...CALL], check)[0]).filter((c) => findCalls(img, c.to, scpu_try).some((x) => x.to === scpu_try)).map((c) => c.to), "sub-CPU updates");
  const scpu = one(near.filter((c) => c.at < start && c.to < start && start - c.to < 0x800 && findCalls(img, c.to, c.to + 0x28).some((x) => x.to === start)).map((c) => c.to), "sub-CPU writers");
  const found = searchOf(img, base, server, rule);
  const save = one(callsTo(img, save_fn - NOTATION).filter((o) => bytesAt(img, o, [...CALL, 0xa0, 0x00, 0xc8, 0x05, 0xcc])).map((o) => o + 7), "settings' saves before an update");
  const n = (o) => NOTATION + o, task = (t) => ({ init: n(t.init), word: t.word });
  return { server: task(server), effect: { ...task(effect), queue: u32(img, effect.init + 2) }, exec: task(exec), found: n(found), asked: n(received), empty: n(empty), request: img[empty + 1] - 4, flush: n(flush), save: n(save), verdict: byTarget.get(check).map(n), ok: n(ok), ng: n(ng), wait: n(wait),
    loop: n(back), poll: n(poll), cut: n(cut), writes: { part: n(programs[1]), boot: n(programs[0]), date: n(date) }, is: n(is), lens: n(lens), strobe: n(strobe), scpu: n(scpu), scpu_try: n(scpu_try) };
}
// the calls in img[from, to), at any byte (a false one is possible: its users ask for a target they know)
function findCalls(img, from, to) {
  const out = [];
  for (let o = from; o < to; o++) { const c = callAt(img, o); if (c) out.push({ at: o, ...c }); }
  return out;
}
