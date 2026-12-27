// The camera's settings text (docs/hle-gaps/4.7.md 4.7.67; D, E143's addresses): its sections, and what its reader
// takes for a line. A section is a head line (1,model,version,serial,KIND,MODE), a line for each setting (2,NAME,VALUE)
// and an end line (3); the current settings also hold the error log (4,...), and E147's and E148's custom modes their
// titles (5,...).
// src/debug/settext.mjs has the firmware write and read it. No model here, so host/session.mjs may import it before the
// model is chosen.
//
// The sections by the kind the host's command names: the camera's settings now, a custom mode's (its Recall bank and,
// but on E147, the dial's), E147's fifth and its five movie ones (the kinds its writer has: settingsText's kinds)
export const TEXT_KINDS = { current: 0x100, c1: 1, c2: 2, c3: 4, c4: 8, c5: 0x200, m1: 0x400, m2: 0x800, m3: 0x1000, m4: 0x2000, m5: 0x4000 };
const LINE_MAX = 256;            // it looks for a line's CR in this many bytes (0x519c8eb5)
// the lines, without their CR LF
export const textLines = (text) => text.split('\r\n').slice(0, -1);
// A text's sections, by its head lines: the names and how many setting lines each has
export function textSections(text) {
  const out = [];
  for (const l of textLines(text)) {
    if (l.startsWith('1,')) out.push({ name: l.split(',')[4] ?? null, settings: 0 });
    else if (l.startsWith('2,') && out.length) out.at(-1).settings += 1;
  }
  return out;
}
// The cameras a text's head lines name, each once: `MODEL VERSION`
export const textCameras = (text) => [...new Set(textLines(text).filter((l) => l.startsWith('1,')).map((l) => l.split(',').slice(1, 3).join(' ')))];
// The text with the serial numbers of its head lines as zeros: what the pages' load gives the camera and its session log
// keeps (src/lab/player.mjs settings_file), as a text saved from a real camera names that camera
export const withoutSerial = (text) => text.replace(/^(1,[^,\r\n]*,[^,\r\n]*,)([^,\r\n]*)/gm, (_, head, serial) => head + '0'.repeat(serial.length));
// What to say of a text whose head lines name another model or version than own, a text of the camera's own; null where
// they are the same. The camera's reader does not compare them (4.7.67), so the text is loaded all the same
export function otherCamera(text, own) {
  const [here] = textCameras(own), other = textCameras(text).filter((c) => c !== here);
  return other.length ? `the text is of ${other.join(' and ')}, this camera is ${here}: loaded all the same, as the camera does not compare them` : null;
}
// Why the camera's reader would not read a text to its end, or null. It looks for CR LF alone, and at a line that
// is none of these it stops, with what follows lost and the answer that all went well (D, 0x519c8632..0x519c876b; X on
// E143 for a blank line): a head of six fields with a section and a mode it knows, a setting line in a section, the end
// line, an error-log line (and where the reader takes one, a custom mode's title). names, titles: settingsText's
// sections and titles
const MODES = ['diff', 'current', 'factory'];   // (0x6035751c)
export function textRefusal(text, names, titles = false) {
  if (typeof text !== 'string' || !text) return 'an empty text';
  if (/[^\x00-\xff]/.test(text)) return 'a character past 0xff: the text is bytes, one a character';
  if (!text.endsWith('\r\n') || /(?:^|[^\r])\n|\r(?!\n)/.test(text)) return 'its lines do not all end in CR LF, which is all the camera\'s reader takes for a line\'s end';
  const long = textLines(text).findIndex((l) => l.length + 2 > LINE_MAX);
  if (long >= 0) return `line ${long + 1} is over ${LINE_MAX} bytes, where the camera's reader stops looking for a line's end`;
  let open = false;
  for (const [i, l] of textLines(text).entries()) {
    const at = `the camera would stop reading at line ${i + 1} (${JSON.stringify(l.slice(0, 60))}) and lose the rest`;
    if (l.startsWith('1,')) {
      const f = l.split(',');
      if (f.length !== 6 || !MODES.includes(f[5])) return `${at}: a section's head is 1,MODEL,VERSION,SERIAL,SECTION,current`;
      if (!names.includes(f[4])) return `${at}: this camera has no section ${JSON.stringify(f[4])} (${names.join(', ')})`;
      open = true;
    } else if (l.startsWith('2,')) {
      if (!open) return `${at}: a setting before a section's head`;
    } else if (l === '3') open = false;
    else if (!l.startsWith('4,') && !(titles && l.startsWith('5,'))) return `${at}: none of the text's lines (1, 2, 3, 4${titles ? ', 5' : ''}) starts so`;
  }
  return null;
}
