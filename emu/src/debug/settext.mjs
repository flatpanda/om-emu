// H-SETTEXT: the camera's settings as the text a PC or a phone keeps of them, saved and restored in a play session
// (docs/hle-gaps/4.7.md 4.7.67; D unless tagged, addresses E143's). The firmware writes and reads the text itself, in
// memory, for a host: the USB vendor commands of its OLPTP module or the Wi-Fi server's CGIs. No code that puts it on a
// card was found. The harness stands where that host does, between ticks:
//   save   the words the host's start command writes (0x51897019: the kind and the mode, here 2, "current"), then the
//          camera control's backup 0x503f8cef natively: it loads the setting names from the NAND (0x503f8c56), asks the
//          request, takes the camera's model, version and serial and writes the text into the host's buffer, read here.
//          One start command names one kind, so each section asked for is a backup of its own and the texts are joined,
//          which the reader takes (0x519c8732: a section's end line clears the kind)
//   load   the text into the buffer with a zero after it (the request gives the whole buffer's size, and a head line an
//          older text left right behind it would be read on), the word of the restore's order at 1, then 0x503f8f15
//          natively. It keeps at most 50 lines of what it did not take (0x519c8703). A text it would not read to its
//          end (src/fw/settext.mjs textRefusal) is refused: the camera would answer that all went well. One whose head
//          lines name another model or version is loaded, as by the camera, and the answer says so (other_camera): the
//          camera's own head is that of a backup of C1's settings just before (no lab time, X)
// The request's words, and at a load the buffer, are put back. The host's protocol (its parts, its waits, the reports
// 0x503f9123 makes) is not run. The rule settingsText (src/fw/facts-ui.mjs) gives the addresses.
// The names are in the NAND, so a session without it (src/lab/resnand.mjs) is refused.
// Worker-safe.
import { BadRequest, list } from './protocol.mjs';
import { callSpec, runCall } from './call.mjs';
import { u32 } from '../util/bytes.mjs';
import { hex8 } from '../util/hex.mjs';
import { settingsText } from '../fw/facts-ui.mjs';
import { BOARD, boardKnows } from '../fw/board.mjs';
import { TEXT_KINDS, textLines, textSections, textRefusal, otherCamera } from '../fw/settext.mjs';

const MODE_CURRENT = 2, ORDER_RESTORE = 1;
const TEXT_LIMIT = 4000000000;   // a call's instructions: a restore needs more than a session call's 200,000,000 (4.7.67)
const latin1 = (b) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return s; };
const toHex = (b) => { let s = ''; for (const x of b) s += x.toString(16).padStart(2, '0'); return s; };

// lab, dbg: the session's lab and its attached Debugger; hasNames: whether the session has the NAND the names are in
export function settingsTextOp(lab, dbg, q, { hasNames, model }) {
  const save = q.save !== undefined && q.save !== null, load = q.load !== undefined && q.load !== null;
  if (save === load) throw new BadRequest('settext: "save" (a list of sections) or "load" (a text)');
  let f;
  try { f = settingsText(lab.image); } catch (e) { throw new BadRequest(`settext: ${model}'s settings text is not read in its image: ${e.message}`); }
  // the part of the buffer that is memory of the lab's: all of it where it starts in the DRAM, else the board's range
  const room = Math.min(f.buffer[1], boardKnows('text_buffer') ? BOARD.text_buffer[1] - f.buffer[0] : Infinity);
  if (!hasNames) throw new BadRequest('settext: the setting names are in the camera\'s NAND, which this session does not have (src/lab/resnand.mjs)');
  const run = (fn, mem) => {
    const r = runCall(lab, dbg, callSpec({ fn, regs: { a0: 'scratch' }, scratch: 4, read: [['scratch', 4]], mem, restore: true, limit: TEXT_LIMIT }), { cap: TEXT_LIMIT });
    return { d0: Number(r.regs.d0) >>> 0, length: u32(Uint8Array.from(r.reads[0].hex.match(/../g), (x) => parseInt(x, 16)), 0), steps: r.steps };
  };
  const backup = (n) => {
    const r = run(f.backup, [[f.kind, `=${TEXT_KINDS[n]}`], [f.mode, `=${MODE_CURRENT}`]]);
    if (r.d0 !== 0) throw new Error(`settext: the camera's backup ${hex8(f.backup)} of ${n} answers ${r.d0}: no text`);
    if (!(r.length > 0 && r.length <= room)) throw new Error(`settext: the camera's backup ${hex8(f.backup)} of ${n} gives a text of ${r.length} bytes`);
    return { text: latin1(dbg.read(f.buffer[0], r.length)), steps: r.steps };
  };
  if (save) {
    const has = Object.keys(TEXT_KINDS).filter((k) => f.kinds.includes(TEXT_KINDS[k])), asked = list(q.save, 'save'), names = asked.length === 1 && asked[0] === 'all' ? has : asked;
    if (!names.length) throw new BadRequest('settext: "save" names no section');
    for (const n of names) if (!has.includes(n)) throw new BadRequest(`settext: ${JSON.stringify(n)} is no section of ${model}'s settings text (${has.join(', ')}, or all by itself)`);
    let text = '', steps = 0;
    for (const n of names) {
      const r = backup(n);
      text += r.text;
      steps += r.steps;
    }
    return { text, sections: textSections(text), steps };
  }
  const why = textRefusal(q.load, f.sections, f.titles);
  if (why !== null) throw new BadRequest(`settext: ${why}`);
  if (q.load.length + 1 > room) throw new BadRequest(`settext: a text of ${q.load.length} bytes is over the camera's buffer (${room}${room < f.buffer[1] ? ` of its ${f.buffer[1]} bytes in the lab` : ''})`);
  const other_camera = otherCamera(q.load, backup('c1').text);
  const bytes = Uint8Array.from(q.load + '\0', (c) => c.charCodeAt(0));
  const r = run(f.restore, [[f.buffer[0], toHex(bytes)], [f.order, `=${ORDER_RESTORE}`]]);
  if (r.d0 !== 0 && r.d0 !== 2) throw new Error(`settext: the camera's restore ${hex8(f.restore)} answers ${r.d0}: it failed`);
  const not_taken = r.length ? textLines(latin1(dbg.read(f.errors[0], Math.min(r.length, f.errors[1])))) : [];
  return { result: r.d0 === 0 ? 'done' : 'done, with lines not taken', not_taken, other_camera, sections: textSections(q.load), steps: r.steps };
}
