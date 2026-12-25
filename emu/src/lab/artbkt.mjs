// The ART bracket (setting 404, the modes' own 405..; docs/hle-gaps/4.3.md 4.3.80): the application asks REC for the
// files of one shot with one request of Mode 4106 (X, E143), and REC_IMAGE makes a frame for each mode of the list TAKE
// put in the shot's record: its bracket entry counts them (E143 0x5053b24b..0x5053b279, D): entry 0 always, then the
// entries from 1 on while their first byte, the picture mode, is not 0
export const ART_MODE = 4106;
const FIELD = 44, MOST = 32;
// The list's place in the record by that code's form: cmp 4106,d0; bne; add LIST,a2; movbu (44,a2),d0, and behind it
// udf00 44,d0; movbu (d0,a2),d0; cmp 0,d0; lne (one place on E143, E146 and E147, D). Returns {at, list, size} or {skip}
const HEAD = [0xfa, 0xc8, 0x0a, 0x10, 0xc9, null, 0xfc, 0xd2, null, null, 0, 0, 0xf8, 0x42, FIELD];
const NEXT = [0xf9, 0x00, FIELD, 0xf4, 0x02, 0xa0, 0x00, 0xd9], SPAN = 32;
export function artList(img) {
  const is = (p, pat) => pat.every((v, k) => v === null || img[p + k] === v), found = [];
  for (let p = img.indexOf(HEAD[0]); p >= 0; p = img.indexOf(HEAD[0], p + 1)) {
    if (!is(p, HEAD)) continue;
    let q = p + HEAD.length;
    while (q < p + HEAD.length + SPAN && !is(q, NEXT)) q++;
    if (q < p + HEAD.length + SPAN) found.push({ at: 0x50000000 + p, list: img[p + 8] | img[p + 9] << 8, size: FIELD });
  }
  return found.length === 1 ? found[0] : { skip: `${found.length} places of REC's count of the ART bracket's modes, want one` };
}
// the picture modes of the list at a (read(address, n) the memory's bytes), none where entry 0 is empty
export function artModes(read, a, { size }) {
  const out = [];
  for (let k = 0, m; k < MOST && (m = read(a + size * k, 1)[0]); k++) out.push(m);
  return out;
}
