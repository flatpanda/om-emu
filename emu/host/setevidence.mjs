// What of a camera's settings text (src/fw/settext.mjs has its lines) may be sent (docs/owner-evidence.md; docs/hle-gaps/
// 4.3.md 4.3.120): the text itself names its owner. Its head line has the camera's serial number, and the owner's name and
// copyright are 63 settings each, a letter to a line (MODE_PHOTOGRAPHER_NAME1.., values MODE_ASCII_*, X on a blank
// store); the letters of a file name of one's own are alike. So this is an allow-list: a setting line of the section
// Current, whose name is one of the camera's own firmware's (known) and has no NAME in it, and whose value is a number
// or the name of a value that is no letter. Everything else is left out and counted.
// Node only for the names (host/setnames.mjs), which need the user's own firmware of that model.
import { MODELS } from '../src/fw/models.mjs';
import { textLines, textSections } from '../src/fw/settext.mjs';
import { settingNames } from './setnames.mjs';

const NUMBER = /^-?\d{1,6}$/, VALUE = /^MODE_[A-Z0-9_]{1,60}$/, LETTER = /^MODE_ASCII/, OWN_TEXT = /NAME|COPYRIGHT|ARTIST|COMMENT|SSID|PASS|SERIAL|LATITUDE|LONGITUDE/;
const plain = (s) => s.toUpperCase().replace(/[\s-]/g, '').replace('MARK', '');
// the body of a head line's model, or null
export const bodyOf = (model) => Object.keys(MODELS).find((k) => plain(MODELS[k].name) === plain(model)) ?? null;

// {model, version, lines, left}: what may be sent of the text, and how many of its lines that leaves out. known: the
// setting names the camera has, else read from the firmware of the model its head names
export function settingsEvidence(text, known = null) {
  const head = /^1,([^,\r\n]{1,20}),(\d{1,6}),[^,\r\n]*,Current,current\r\n/.exec(text);
  if (!head) throw new Error('it is not a settings text of the camera: its first line is not the head of the section Current');
  if (!textSections(text)[0].settings) throw new Error('its section Current has no setting');
  const body = bodyOf(head[1]);
  if (!known && !body) throw new Error('its model is none that the lab knows, so there is no list of its settings\' names');
  const names = known ?? new Set(settingNames(body).names.filter(Boolean)), all = textLines(text), lines = [];
  for (const l of all.slice(1)) {
    if (l === '3') break;                                                          // (the section's end: custom modes follow)
    const f = l.split(',');
    if (f.length === 3 && f[0] === '2' && names.has(f[1]) && !OWN_TEXT.test(f[1]) && (NUMBER.test(f[2]) || (VALUE.test(f[2]) && !LETTER.test(f[2])))) lines.push(l);
  }
  return { model: body ? MODELS[body].name : null, version: head[2], lines, left: all.length - lines.length };
}
