// TAKE's request protocol on the E118 family (E118, E120, E122): the parts facts-rec.mjs takeProtocol reads on the other
// bodies before the OM-1, in the family's own forms (docs/model-survey.md finding 216). The states, their commands and
// events are the same; the code about them is not. The addresses in the comments are E122's, D unless tagged; X: each
// form below read once on each of the three images.
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import { bytesAt, callAt, imageBase, le32, oneAt } from './facts-scan.mjs';
import { TAKE_COMMANDS, TAKE_COMPLETE_E143, TAKE_FREE_E143 } from './facts-const.mjs';
import { afResult, takeShot } from './facts-rec.mjs';

const D = (o) => h8(0x50000000 + o), any = (n) => Array(n).fill(null);
function allAt(img, pat, from = 0, to = img.length) {
  const at = [], k = pat.findIndex((x) => x !== null);
  for (let o = img.indexOf(pat[k], from + k); o >= 0 && o - k + pat.length <= to; o = img.indexOf(pat[k], o + 1)) if (bytesAt(img, o - k, pat)) at.push(o - k);
  return at;
}
const need = (rule, found, what) => {
  if (found.length !== 1) throw new Error(`${rule}: ${found.length} ${what}${found.length ? ` (${found.slice(0, 6).map(D).join(', ')})` : ''}, want one`);
  return found[0];
};
const cstr = (img, o) => { let s = ''; for (let k = o; k >= 0 && k < img.length && img[k] && s.length < 32; k++) s += String.fromCharCode(img[k]); return s; };

// TAKE_MAIN's state table from its loop (0x50213826: `..; mov TABLE,a3`): {states: name -> {entry, commands, tokens}},
// the rows of 20 bytes {number, name, entry, commands, tokens}, a list's rows of 8 {code, function}, 0xffff its end
const MAIN_FORM = [0xcf, 0xf0, 0xf8, 0xfe, null, 0x3c, 0x20, null, 0x43, null, 0x3c, 0x20, null, 0x43, null, 0xfc, 0xdf];
const STATE_BYTES = 20, STATES_MAX = 64, ROWS_MAX = 64;
function takeStates(img, base, rule) {
  const main = need(rule, allAt(img, MAIN_FORM), 'loops of TAKE_MAIN'), table = u32(img, main + MAIN_FORM.length) - base, states = new Map();
  const rows = (a) => {
    const out = new Map();
    for (let k = 0, p = a - base; k < ROWS_MAX && p >= 0 && p + 8 <= img.length; k++, p += 8) { const c = img[p] | img[p + 1] << 8; if (c === 0xffff) return out; out.set(c, u32(img, p + 4) - base); }
    return null;
  };
  for (let n = 0; n < STATES_MAX && u32(img, table + STATE_BYTES * n) === n; n++) {
    const r = table + STATE_BYTES * n;
    states.set(cstr(img, u32(img, r + 4) - base), { entry: u32(img, r + 8) - base, commands: rows(u32(img, r + 12)), tokens: rows(u32(img, r + 16)) });
  }
  return states;
}
const stateOf = (states, name, rule) => { const s = states.get(name); if (!s) throw new Error(`${rule}: no state ${name} in TAKE_MAIN's table`); return s; };

// takeRequestsOld: {api_post, take_send, control_post, func29, kind_at, queue_at, event} as takeRequests gives them
// - api_post: OlyQeWr's return in the API's direct post (0x502cdcf8: facts-rec.mjs API_POST_FORM; 0x502cdd23)
// - kind_at, queue_at: the take API's default branch, which the controls it does not list reach: a packet {0, the API's
//   queue, kind, ..}, `clr d0; mov d0,(aP); movhu (Q),d0; ..; mov d0,(QUEUE,aP)` (0x502ed569) and after the kinds'
//   chain `cmp 20480,dR; beq; cmp 24576,dR; beq` (0x502ed59f) `mov d0,(KIND,aP)` (0x502ed661). E120 has the branch
//   twice (0x502b6f60, 0x502bbdce)
// - control_post: control 0x40's command 5 of the direct post, `mov 5,d0; mov d0,(M + 8,sp)` in a message whose other
//   words are 0, to the queue TAKE's command 19 goes to, before the kinds' chain (0x502ed4f0; the queue 0x60041162; E120
//   0x502bbd5b; a function of another module posts the same command itself, 0x50184ecb)
// - event: the take-ready event, by RdyFcsRdy2's token 13 (0x50239779): `mov (W),d0; mov EVENT,d1; mov 0,a0; call`
//   (0x502397aa), W the word RdyStart's builder keeps the packet's queue in, `mov (QUEUE,a2),dN; mov dN,(W)` (0x50238fa1)
// - the commands S-TAKERDY takes are in the states' lists (TAKE_COMMANDS)
// - take_send, func29: null: API 0x200ca (0x502eafa2) sets a byte here and posts nothing (0x5021937d); E118 and E120
//   have no such API
const API_POST_FORM = [0x93, 0x90, 0x10, 0xf1, 0x7c, 0x43, 0x10, 0x70, 0x95, 0x08, 0x42, null, 0xf1, 0x7d, 0x47, 0x0c, 0x71, 0x9d,
  0x42, 0x1c, 0x51, 0x71, 0x3c, 0x20, 0x18, 0x04, 0xa4, 0xc8, 0x08, 0x85, 0xff, 0xa4, 0xc8, 0x03, 0x75, 0x73, 0xdd];
const KIND_CHAIN = [0xfa, null, 0x00, 0x50, 0xc8, null, 0xfa, null, 0x00, 0x60, 0xc8, null], KIND_BACK = 0x50, KIND_SPAN = 0x100;
const COMMAND_19 = [0x80, 0x13, 0x42, null], COMMAND_BACK = 0x40, COMMAND_5_SPAN = 0x20, CONTROL_BACK = 0x100, CONTROL_POST = 5, EVENT_SPAN = 0x60, READY_TOKEN = 13;
export function takeRequestsOld(img, qewr) {
  const rule = 'takeRequestsOld', { base } = imageBase(img), states = takeStates(img, base, rule);
  if (qewr === null) throw new Error(`${rule}: OlyQeWr is not placed`);
  const post = need(rule, allAt(img, API_POST_FORM), 'direct posts of the API'), send = callAt(img, post + API_POST_FORM.length - 1);
  if (send?.to !== qewr - 0x50000000) throw new Error(`${rule}: the API's direct post at ${D(post)} does not call OlyQeWr`);
  for (const [name, want] of Object.entries(TAKE_COMMANDS)) {
    const got = stateOf(states, name, rule).commands;
    if (!got || !want.every((c) => got.has(c))) throw new Error(`${rule}: TAKE_MAIN's ${name} takes the commands ${got ? [...got.keys()].join(', ') : '(no ended list)'}, not ${want.join(', ')}`);
  }
  // the default branch's packet, everywhere the chain is
  const chains = allAt(img, KIND_CHAIN), at = new Set();
  for (const c of chains) {
    const keeps = [2, 3].flatMap((r) => allAt(img, [0x00, 0x60 | r, 0xfc, 0xac, ...any(4)], c - KIND_BACK, c).map((o) => [o, r]));
    if (keeps.length !== 1) throw new Error(`${rule}: ${keeps.length} packets before the kinds' chain at ${D(c)}, want one`);
    const [[k, r]] = keeps, set = (o, to) => { for (let p = o; p < to; p++) if (bytesAt(img, p, [0xf8, 0x10 | r, null])) return img[p + 2]; return null; };
    const queue = set(k + 8, c), kind = set(c + KIND_CHAIN.length, c + KIND_SPAN);
    at.add(`${queue} ${kind}`);
    if (queue === null || kind === null) throw new Error(`${rule}: the packet of the kinds' chain at ${D(c)} has no store of its ${queue === null ? 'queue' : 'kind'}`);
  }
  if (at.size !== 1) throw new Error(`${rule}: ${at.size} places of the queue and the kind in the take API's packets (${[...at].join('; ')}), want one`);
  const [queue_at, kind_at] = [...at][0].split(' ').map(Number);
  // the queue of command 19, and a direct post of command 5 to it
  const queues = (o, back) => allAt(img, [0xfc, 0xac, ...any(4)], o - back, o).map((p) => u32(img, p + 2)), posts = [];
  const q19 = new Set();
  for (let o = 0; (o = img.indexOf(0xdd, o)) >= 0; o++) {
    if (callAt(img, o)?.to !== post) continue;
    if (allAt(img, COMMAND_19, o - COMMAND_BACK, o).length) for (const q of queues(o, COMMAND_BACK)) q19.add(q);
    posts.push(o);
  }
  if (q19.size !== 1) throw new Error(`${rule}: ${q19.size} queues take command 19 through the direct post, want one (TAKE_MAIN's)`);
  const [main] = q19, five = [];
  for (const o of allAt(img, [0xfc, 0xac, ...le32(main)]).filter((o) => chains.some((c) => o < c && o >= c - CONTROL_BACK))) {
    for (const p of allAt(img, [0x80, CONTROL_POST, 0x42, null], o - COMMAND_5_SPAN, o + COMMAND_5_SPAN)) {
      const n = img[p + 3], w = [n - 8, n - 4, n + 4];
      if (n >= 8 && w.every((k) => allAt(img, [0x42, k], p + 4, p + 4 + COMMAND_5_SPAN).length)) five.push(p);
    }
  }
  if (new Set(five).size !== 1) throw new Error(`${rule}: ${new Set(five).size} messages of command ${CONTROL_POST} to TAKE_MAIN's queue ${h8(main)} before the kinds' chain, want one (control 0x40's)`);
  // the take-ready event
  const ready = stateOf(states, 'RdyFcsRdy2', rule).tokens?.get(READY_TOKEN);
  if (ready === undefined) throw new Error(`${rule}: RdyFcsRdy2 takes no token ${READY_TOKEN}`);
  const ev = oneAt(img, [0xfc, 0xa4, ...any(4), 0xfc, 0xcd, ...any(4), 0x90, 0x00, 0xdd], rule, `posts of an event in RdyFcsRdy2's token ${READY_TOKEN}`, ready, ready + EVENT_SPAN);
  if (ev === null) throw new Error(`${rule}: RdyFcsRdy2's token ${READY_TOKEN} at ${D(ready)} posts no event`);
  const word = u32(img, ev + 2), kept = [[0x06, 0x81], [0x02, 0x81], [0x06, 0x85]].flatMap(([ld, st]) => allAt(img, [0xf8, ld, null, 0xfc, st, ...le32(word)]));
  const keep = need(rule, kept, `keeps of the packet's queue in ${h8(word)}, the word of the take-ready's post ${D(ev)}`);
  if (img[keep + 2] !== queue_at) throw new Error(`${rule}: TAKE_MAIN keeps the packet's +${img[keep + 2]} at ${D(keep)}, the take API puts the queue at +${queue_at}`);
  return { api_post: 0x50000000 + post + API_POST_FORM.length - 1 + send.len, take_send: null, control_post: CONTROL_POST, func29: null, kind_at, queue_at, event: u32(img, ev + 8) };
}

// takeCompleteOld: {event, queue_at} as takeComplete gives them
// - the post (0x5022c766): `mov 0,a0; mov (W),d0; mov EVENT,d1; call` of the number E143 has, at the start of a function
//   StlEnd2's entry (0x5022c3c1) registers, `mov F,a0`
// - the keep: Standby's builder leaves unless the packet's command (+52) is 11, on E122 also 18, and then `mov
//   (QUEUE,a1),d0; mov d0,(W)` (0x5022f261..0x5022f270)
const DONE_SPAN = 0x10, DONE_ENTRY_SPAN = 0x100;
export function takeCompleteOld(img) {
  const rule = 'takeCompleteOld', { base } = imageBase(img), entry = stateOf(takeStates(img, base, rule), 'StlEnd2', rule).entry;
  const post = need(rule, allAt(img, [0x90, 0x00, 0xfc, 0xa4, ...any(4), 0xfc, 0xcd, ...le32(TAKE_COMPLETE_E143.event), 0xdd]), 'posts of the take-complete event');
  const regs = allAt(img, [0xfc, 0xdc, ...any(4)], entry, entry + DONE_ENTRY_SPAN).map((o) => u32(img, o + 2) - base);
  if (!regs.some((f) => f <= post && post < f + DONE_SPAN)) throw new Error(`${rule}: the take-complete post ${D(post)} is not at the start of a function StlEnd2's entry ${D(entry)} registers (${regs.map(D).join(', ')})`);
  const word = u32(img, post + 4), END = [0xdf, null, null, 0xf8, 0x01, null, 0xfc, 0x81, ...le32(word)];
  const keep = need(rule, [[0xa0, 0x0b, 0xc8, 0x05, ...END], [0xa0, 0x0b, 0xc8, 0x09, 0xa0, 0x12, 0xc8, 0x05, ...END]].flatMap((f) => allAt(img, f).map((o) => o + f.length - END.length)),
    `keeps of the take-picture packet's queue in ${h8(word)}, the word of the take-complete post ${D(post)}`);
  return { event: TAKE_COMPLETE_E143.event, queue_at: img[keep + 5] };
}

// takeFreeOld: {command, handle_at, flag_at, event} as takeFree gives them, and block, the other fields of REC_MAIN's
// parameter block that the lab reads, [E143's offset, the family's] (camapp.mjs blockAt)
// - REC_MAIN's receive traces each field by its name, `mov OFF,a0; add a3,a0; mov a0,(N,sp); movhu (a0),d1; clr d0; mov
//   NAME,a0` (usDst 0x5050be37..0x5050be40: +50, kept at 96 on the stack) or `mov OFF,d3; add a3,d3; mov d3,a0; ..`
//   (usDstViewJpeg on E118 and E120); of usMultiNum, the number of shots (E143's +124, E118's +74), the address was kept
//   before, `mov (N,sp),a0; clr d0; movhu (a0),d1; mov NAME,a0` (0x504f1b4d; the keep 0x504f19d1)
// - it copies 9 handles from the block's +4 to the packet's +32, `mov (P,sp),a0; mov a3,a1; inc4 a1; add 32,a0; ..; cmp
//   9; llt` (0x5050bff0), the Mode follows them, and usDst to the packet's +76 and +FREE, `mov (N,sp),a0; movhu (a0),d0;
//   mov (P,sp),a0; movhu d0,(FREE,a0)`
// - command 16's case takes HandleTarget (packet +HT) from the packet's first handle (0x5050c21d; E118 0x504f1ead),
//   after the Modes 4112 and 4113, which end it
// - REC_IMAGE's publish: where the packet's +FREE and +76 are not 0 (0x50510db6), `add HT,a3; mov (a3),a0; ..; mov
//   (a3),d1; mov EVENT,d0; mov 0,a0; call` the module event post (0x50510de3)
const FREE_GATE = [0xfa, 0x63, null, null, 0xa0, 0x00, 0xc8, null, 0xf8, 0x63, null, 0xa0, 0x00, 0xc8, null], FREE_SPAN = 0x40;
const HANDLES = 9, FREE_COPY = [0x5c, null, 0x9d, 0x51, 0x20, null, 0x00, null, 0xdb, 0x14, 0x54, 0xf3, null, null, 0xf3, null, null, null, null, HANDLES, 0xd0];
const FREE_ARM = [0x5c, null, 0xf0, 0x60, 0xfa, 0xc8, 0x10, 0x10, 0xc8, null, 0xf0, 0x60, 0xfa, 0xc8, 0x11, 0x10, 0xc9, null, 0xcc, null, null];
const BLOCK_NAMES = { usDst: 86, usSrc: 84, usDstViewJpeg: 90, usWholeHw: 94, usAreaHc: 98, usAreaHw: 102, usMultiNum: 124 }, MODE_E143 = 72, DST2_E143 = 88;
const TRACE_SPAN = 0x400, COPY_SPAN = 0x240;
export function takeFreeOld(img, post) {
  const rule = 'takeFreeOld', { base } = imageBase(img);
  if (post === null) throw new Error(`${rule}: the module event post is not placed`);
  const copy = need(rule, allAt(img, FREE_COPY), 'copies of nine handles into REC_MAIN\'s packet');
  const packet = img[copy + 1], handle_at = 4, slots = {}, block = {};
  for (const [name, e143] of Object.entries(BLOCK_NAMES)) {
    const text = [...name].map((c) => c.charCodeAt(0)), got = [];
    for (let o = copy - TRACE_SPAN; o < copy; o++) {
      if (img[o] !== 0xfc || img[o + 1] !== 0xdc) continue;
      const s = u32(img, o + 2) - base, end = s + text.length;
      if (s < 0 || end >= img.length || !bytesAt(img, s, text) || ![0x20, 0x00].includes(img[end])) continue;
      if (bytesAt(img, o - 9, [0x90, null, 0xf1, 0x7c, 0x43, null, 0xf0, 0x64, 0x00])) got.push([img[o - 8], img[o - 4]]);
      else if (bytesAt(img, o - 9, [0x8f, null, 0xf1, 0x5f, 0xf1, 0xec, 0xf0, 0x64, 0x00])) got.push([img[o - 8], null]);
      else if (bytesAt(img, o - 5, [0x5c, null, 0x00, 0xf0, 0x64])) {
        const keeps = allAt(img, [0x90, null, 0xf1, 0x7c, 0x43, img[o - 4]], copy - TRACE_SPAN, o);
        if (keeps.length) got.push([img[keeps.at(-1) + 1], img[o - 4]]);
      }
    }
    if (got.length !== 1) throw new Error(`${rule}: ${got.length} traces of ${name} with its load before REC_MAIN's copy ${D(copy)}, want one`);
    [[block[e143], slots[name]]] = got;
  }
  const flag_at = block[86];
  block[MODE_E143] = handle_at + 4 * HANDLES;
  block[DST2_E143] = flag_at + 2;
  if (block[90] !== flag_at + 4 || block[84] <= block[MODE_E143]) throw new Error(`${rule}: the traced offsets ${JSON.stringify(block)} are not in the block's order`);
  const gate = need(rule, allAt(img, FREE_GATE), 'gates of REC_IMAGE\'s take-free publish'), free = img[gate + 2] | img[gate + 3] << 8, dst = img[gate + 10];
  for (const [at, st] of [[free, [0xfa, 0x70, free & 0xff, free >> 8]], [dst, [0xf8, 0x70, dst]]]) {
    if (slots.usDst === null || !allAt(img, [0x5c, slots.usDst, 0xf0, 0x60, 0x5c, packet, ...st], copy, copy + COPY_SPAN).length) throw new Error(`${rule}: REC_MAIN's receive after ${D(copy)} does not store usDst at the packet's +${at}, which the publish at ${D(gate)} asks`);
  }
  const after = gate + FREE_GATE.length, sites = allAt(img, [0x77, 0xfc, 0xcc, ...le32(TAKE_FREE_E143.event), 0x90, 0x00], after, after + FREE_SPAN).filter((o) => callAt(img, o + 9)?.to === post - 0x50000000);
  const site = need(rule, sites, `publishes of ${h8(TAKE_FREE_E143.event)} after the gate ${D(gate)}`), hts = [];
  for (let o = after; o < site; o++) {
    if (bytesAt(img, o, [0x23, null, 0xf0, 0x03])) hts.push(img[o + 1]);
    if (bytesAt(img, o, [0xfa, 0xd3, null, 0x00, 0xf0, 0x03])) hts.push(img[o + 2]);
  }
  if (hts.length !== 1) throw new Error(`${rule}: ${hts.length} loads of HandleTarget before the publish ${D(site)}, want one`);
  const [ht] = hts, first = img[copy + 5], arm = need(rule, allAt(img, FREE_ARM), 'cases of command 16 that the Modes 4112 and 4113 end') + FREE_ARM.length;
  const arms = [[0x58, packet, 0x28, first, 0x42, null, 0xf1, 0xe0, 0x70, 0x59, packet, 0xfa, 0xc1, ht, 0x00, 0x46, null, 0xf1, 0xe4, 0x60],
    [0x5a, packet, 0x5f, packet, 0x2a, first, 0xf1, 0xe8, 0x70, ...(ht > 127 ? [0xfa, 0xd3, ht, 0x00] : [0x23, ht]), 0x63]];
  if (!arms.some((f) => bytesAt(img, arm, f))) throw new Error(`${rule}: command 16's case at ${D(arm)} does not take HandleTarget +${ht} from the packet's first handle +${first}`);
  return { command: TAKE_FREE_E143.command, handle_at, flag_at, event: TAKE_FREE_E143.event, block: Object.entries(block).map(([k, v]) => [Number(k), v]) };
}

// The five parts together, or {skip: the first reason}, as takeProtocol gives them: af_result and take_shot by the
// common rules, which read the family's forms too. post: the place of the module event post
export function takeProtocolOld(img, at, qewr, post) {
  try {
    return { take_requests: takeRequestsOld(img, qewr), take_complete: takeCompleteOld(img), af_result: afResult(img, at), take_free: takeFreeOld(img, post), take_shot: takeShot(img) };
  } catch (e) {
    if (!/^(takeRequestsOld|takeCompleteOld|afResult|takeFreeOld|takeShot): /.test(e.message)) throw e;
    return { skip: e.message };
  }
}
