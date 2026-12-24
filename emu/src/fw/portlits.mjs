// The E143 addresses the source names, as the port takes them: which files bin/port.mjs translates, which of their
// literals it sees, and which 32-bit values stand for a place of E143's build at all. One rule for the port (it writes
// src/fw/ports.mjs), for A() (src/fw/model.mjs refuses an address the port has not seen) and for the gate
// (test/test_portgate.mjs: a literal the committed table has not seen).
import { MODELS } from './models.mjs';

// an address literal: 0x and eight hex digits (a shorter one, or one with separators, the port does not see)
export const LIT = /\b0x([0-9a-fA-F]{8})\b/g;
// The files whose literals are translated (rel: a path below emu/, with /): src/, but
// src/util holds no firmware addresses (its constants, sha256's among them, only look like some),
// nor do the board and the CPU (their constants are the address map's own: the regions, the reset and vector bases),
// and src/fw is the models' own values, the unpacker, the map.
export const isPortedFile = (rel) => rel.endsWith('.mjs') && rel.startsWith('src/') && rel !== 'src/machine.mjs' &&
  !['src/util/', 'src/core/', 'src/fw/'].some((d) => rel.startsWith(d));

// Whether a value lies where E143's build has places another build may have elsewhere, by E143's own ranges: the image in
// the disassembly notation (0x50000000 + the block's offset); the flash library below it (src/fw/place.mjs inExt), whose
// run-time flash 0x5000xxxx the same notation gives as 0x3ffexxxx, here the flash from 0x50000000 up to the notation's
// 0x40000000 (132 KiB); and the DRAM's two views, 512 MiB from 0x60000000 (the image's run-time copy lies in it) and from
// 0xa0000000 (src/fw/board.mjs dram_size). Any other value is no address of a build: a register, a core's local RAM
// (0x97000000), a constant; A() leaves it as it is.
const { image_base: BASE, rom_len: ROM } = MODELS.E143, NOTATION = 0x50000000, DRAM = 0x20000000;
const FLASH = NOTATION - (BASE - NOTATION);
export const inBuild = (v) => (v >= FLASH && v < 0x40000000) || (v >= NOTATION && v < NOTATION + ROM) ||
  (v >= 0x60000000 && v < 0x60000000 + DRAM) || (v >= 0xa0000000 && v < 0xa0000000 + DRAM);

// A module's code with its comments, its strings' and templates' text and its regular expressions blanked, line by
// line as it was (a template's ${...} is code): the gate reads literals and A() calls in it, since an address in prose
// reaches no A().
export function codeOnly(text) {
  let out = '', last = '\n';                               // last: the last code character that is not a blank
  const nest = [];                                        // the brace depth of each ${...} the scan is in
  const blank = (to) => { for (; i < to && i < text.length; i++) out += text[i] === '\n' ? '\n' : ' '; };
  const template = () => {                                // from after a ` or the } of a ${...}, to the next ${ or `
    let j = i;
    while (j < text.length && text[j] !== '`' && !(text[j] === '$' && text[j + 1] === '{')) j += text[j] === '\\' ? 2 : 1;
    if (text[j] === '$') { blank(j + 2); nest.push(0); last = '('; } else { blank(j + 1); last = '`'; }
  };
  let i = 0;
  while (i < text.length) {
    const c = text[i], n = text[i + 1];
    if (c === '/' && n === '/') { let j = text.indexOf('\n', i); if (j < 0) j = text.length; blank(j); }
    else if (c === '/' && n === '*') { const j = text.indexOf('*/', i + 2); blank(j < 0 ? text.length : j + 2); }
    else if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== c && text[j] !== '\n') j += text[j] === '\\' ? 2 : 1;
      blank(j + 1); last = c;
    } else if (c === '`') { blank(i + 1); template(); }
    else if (c === '/' && (/[\n(,=:[!&|?{};+\-*%~^<>]/.test(last) || /\b(?:return|typeof|case|in|of)\s*$/.test(out.slice(-12)))) {
      let j = i + 1, inClass = false;
      while (j < text.length && text[j] !== '\n' && (inClass || text[j] !== '/')) {
        if (text[j] === '\\') j++; else if (text[j] === '[') inClass = true; else if (text[j] === ']') inClass = false;
        j++;
      }
      blank(j + 1); last = '/';
    } else if (c === '}' && nest.at(-1) === 0) { nest.pop(); blank(i + 1); template(); }
    else {
      if (nest.length && c === '{') nest[nest.length - 1]++;
      if (nest.length && c === '}') nest[nest.length - 1]--;
      out += c; i++;
      if (!/\s/.test(c)) last = c;
    }
  }
  return out;
}
