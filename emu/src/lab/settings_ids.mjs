// The settings-store ids the play STORE token reads (refs/settings.mjs's Settings: the descriptor and custom-object
// tables, scalar, and which ids have a key selector), for the lab side: src/ may not import refs/settings.mjs
// (test_pure.mjs). Both tables' lengths are the body's own, read from its image.
import { A, IMAGE_BASE } from '../fw/model.mjs';
import { ValueError } from './errors.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

const DESCRIPTORS = A(0x60615DE4), DESCRIPTOR = 20, CUSTOM = A(0x605C4680), OBJECT = 60;
// How many custom objects a body has: the start fills the getter's lookup (E143 0x503c681f) from them in one loop,
// `mov CUSTOM,a3` (0x503c67d9, D) .. `add 60,a3; cmp N,d1; bcs` (0x503c6814, D), and N is the count: 262 on E143, E146
// and E148, 393 on E147 and 272 to 460 on the others (X, one such loop in each of the 19 images)
const LOOP_SPAN = 0x60;
export function customCount(image, custom = CUSTOM) {
  const load = [0xfc, 0xdf, custom & 0xff, custom >>> 8 & 0xff, custom >>> 16 & 0xff, custom >>> 24], found = [];
  for (let o = image.indexOf(0xfc); o >= 0; o = image.indexOf(0xfc, o + 1)) {
    if (!load.every((b, k) => image[o + k] === b)) continue;
    for (let p = o + load.length; p < o + LOOP_SPAN; p++) {
      if ([0x23, OBJECT, 0xfa, 0xc9].every((b, k) => image[p + k] === b) && image[p + 6] === 0xc4) found.push(image[p + 4] | image[p + 5] << 8);
    }
  }
  if (found.length !== 1) throw new ValueError(`the settings' custom objects at ${h8(custom)}: ${found.length} loops over them in the image, want one`);
  return found[0];
}

export class SettingsIds {
  constructor(image, { base = IMAGE_BASE, descriptors = DESCRIPTORS, custom = CUSTOM } = {}) {
    const inImage = (a) => a >= base && a - base < image.length;
    const u16 = (a) => image[a - base] | image[a - base + 1] << 8, u32 = (a) => (u16(a) | u16(a + 2) << 16) >>> 0;
    this.descriptors = new Map();          // id -> first record {type, bytes, elem} in table order (0x503da999)
    this.records = 0;
    // to the DB's end, the first record whose pointers are not in the image (src/fw/setnames.mjs descriptorLists)
    for (let a = descriptors; inImage(a + DESCRIPTOR - 1); a += DESCRIPTOR, this.records++) {
      const allowed = u32(a + 4), values = u32(a + 8), sid = u16(a);
      if (!inImage(allowed) || (values && !inImage(values))) break;
      if (!this.descriptors.has(sid)) this.descriptors.set(sid, { bytes: u16(a + 12), elem: u16(a + 14), type: image[a - base + 17] });
    }
    this.getters = new Map();               // id -> custom object +20, its key selector or 0 (the last record of the id)
    for (let i = 0, n = customCount(image, custom); i < n; i++) this.getters.set(u16(custom + OBJECT * i), u32(custom + OBJECT * i + 20));
  }
  // Settings.scalar: a descriptor, not type 6, element size 1 or 2.
  scalar(sid) {
    const d = this.descriptors.get(sid);
    return d !== undefined && d.type !== 6 && (d.elem === 1 || d.elem === 2);
  }
  // The STORE token's ids: every scalar id without a key selector, whichever function that is (E122 has a third one)
  store_ids() {
    return [...this.descriptors.keys()].filter((i) => this.scalar(i) && !this.getters.get(i)).sort((a, b) => a - b);
  }
}
