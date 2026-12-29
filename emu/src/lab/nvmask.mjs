// What a session's record of the kept state leaves out (docs/hle-gaps/4.7.md 4.7.76): a record goes into session.json and
// session.nvram.json, which users attach to a report, and store E keeps the camera's networks in clear text. So the
// record's copies of E, the image and its banks, have these values masked; the camera and the user's own file keep them:
//   text and addresses   each byte that is not 0 becomes the digit 0, so that a value keeps its length: a masked
//                        passphrase is not the template, which the firmware would replace by a new one (0x517f03d1), and
//                        a name of the camera's network made from it (0x50a6c26f) gives nothing away
//   the phone's offset   0
// The image's check (+2, all halfwords sum to 0) is corrected by the change, so a bad image stays bad. A replay from such
// a record differs from its session where the camera uses the values, on the Wi-Fi and Bluetooth pages. Not masked: the
// joined networks' security and flags, and what a screenshot of the connection page shows. E of E118 to E133, E137 and
// E140 has neither passphrase nor passwords under these kinds, E134, E142 and E145 one of the two (D, every layout; where
// those bodies keep theirs is ?): only the kinds a body's layout has are masked, so a record of those may still hold them.
import { base64Bytes, bytesBase64 } from '../util/bytes.mjs';
import { layoutE } from '../fw/facts-nvram.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { AREA_BLOCK, areaPack, areaUnpack } from './nvramdoc.mjs';

// D, the kinds' users: 0x5c8d the camera's passphrase, 0x5c9d the Bluetooth passcode (0x517f02b6); eight joined
// networks (0x517ed33b): 0x46a9 names, 0x46b1 MACs, 0x46d9 passwords, 0x46f4 addresses; 0x4689 and 0x4691 the PC
// link's names; 0x4711 the module's MAC (I); 0xce41 to 0xce91 the remote's bond and keys (0x518f5265..0x518f530a)
const TEXT = (k) => [0x5C8D, 0x5C9D, 0x46A9, 0x46B1, 0x46D9, 0x46F4, 0x4689, 0x4691, 0x4711].includes(k) || (k >= 0xCE41 && k <= 0xCE91);
const OFFSET = [0x8CF4, 0x8D01];                     // the phone's time offset and its sign
const layoutOf = (rom, boot) => ruleOf(rom, `layoutE ${boot}`, () => layoutE(rom, boot));

// the places in E's image to mask: [[offset, bytes, the value a byte that is not 0 becomes]]
const places = (l) => [...l.kinds].filter(([k]) => TEXT(k) || OFFSET.includes(k)).map(([k, [o, n]]) => [o, n, TEXT(k) ? 0x30 : 0]);
// at(o): the image's byte at o or null where it is not kept; put(o, v)
function mask(l, at, put) {
  if ((at(0) | at(1) << 8) !== l.format) return false;             // no image, or one of another layout, which no start takes
  let sum = 0;
  for (const [from, n, to] of places(l)) {
    for (let o = from; o < from + n; o++) {
      const v = at(o);
      if (v === null || v === 0 || v === to) continue;
      put(o, to);
      sum += (to - v) * (o & 1 ? 256 : 1);
    }
  }
  if (sum === 0) return false;
  const check = (at(2) | at(3) << 8) - sum & 0xffff;
  put(2, check & 0xff); put(3, check >> 8);
  return true;
}

// a document (nvramdoc.mjs, or null) as the record keeps it. rom, boot: the build and its registry bootstrap; banks:
// store E's bank addresses in flash
export function maskDocument(doc, rom, boot, banks) {
  if (!doc || (!doc.E && !doc.areas)) return doc;
  const l = layoutOf(rom, boot), out = { ...doc }, image = doc.E ? base64Bytes(doc.E) : null;
  if (image && mask(l, (o) => image[o] ?? null, (o, v) => { image[o] = v; })) out.E = bytesBase64(image);
  for (const bank of doc.areas ? banks : []) {
    const blocks = new Map(), key = (o) => (bank + Math.floor(o / AREA_BLOCK) * AREA_BLOCK).toString(16).padStart(8, '0');
    const block = (o) => { const k = key(o); if (!blocks.has(k)) blocks.set(k, doc.areas[k] ? areaUnpack(doc.areas[k]) : null); return blocks.get(k); };
    if (mask(l, (o) => block(o)?.[o % AREA_BLOCK] ?? null, (o, v) => { block(o)[o % AREA_BLOCK] = v; })) {
      out.areas = { ...out.areas, ...Object.fromEntries([...blocks].filter(([, b]) => b).map(([k, b]) => [k, areaPack(b)])) };
    }
  }
  return out;
}
