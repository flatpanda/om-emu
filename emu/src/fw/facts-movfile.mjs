// A rule about the movie file as the firmware reads it (src/lab/movfile.mjs, S-MOVFILE), read from the image at a
// recording's end through ruleOf (src/fw/rules.mjs), so no table of bin/port.mjs holds it. Addresses are E143's.
//   movieVendor(image)   what the movie parser asks of udta's TAGS (D), {maker, prms}.
//       maker   the type of the atom with the vendor data: 'OMDS' or 'OLYM'. The parser takes OLYM on every body
//               (`cmp 'OLYM',Dn`, 0x5052b9a5) and on E143 to E148 OMDS too, compared right behind it (0x5052b9ad). The
//               movie editor of E143 knows no other than OMDS (its string 0x51967cbc, 0x518da66e): without it, it
//               writes the new sizes over the head of the file (X, docs/hle-gaps/4.8.md 4.8.59)
//       prms    the size of its first atom, prms: the parser moves to byte 86 of the vendor atom's start (0x5052ba31)
//               and reads so many bytes (0x5052ba3c), 36 of the 86 lying before prms. The editor copies the sum of this
//               and what is around it: 561 bytes on E143 (0x518dc491) and E146 for 517, 563 on E147 for 519
import { bytesAt, findBytes } from './facts-scan.mjs';
const text = (s) => [...s].map((c) => c.charCodeAt(0));
const cmpImm = (img, o, s) => img[o] === 0xfc && (img[o + 1] & 0xfc) === 0xc8 && bytesAt(img, o + 2, text(s).reverse());
// add 86,d0; call d16; mov (D,sp),a0; mov (D,sp),a1; mov N,d0; call d16
const READ = [0x28, 0x56, 0xcd, null, null, null, null, 0x5c, null, 0x5d, null, 0x2c, null, null, 0xcd], WITHIN = 0xa0, BEFORE = 50;
export function movieVendor(img) {
  const rule = 'movieVendor', found = [];
  for (const o of findBytes(img, [0xfc, null, ...text('MYLO')])) {
    if (!cmpImm(img, o, 'OLYM')) continue;
    for (let p = o; p < o + WITHIN; p++) if (bytesAt(img, p, READ)) found.push({ maker: cmpImm(img, o + 8, 'OMDS') ? 'OMDS' : 'OLYM', prms: BEFORE + (img[p + 12] | img[p + 13] << 8) });
  }
  if (found.length !== 1) throw new Error(`${rule}: ${found.length} comparisons with OLYM before the read of prms, want one`);
  return found[0];
}
