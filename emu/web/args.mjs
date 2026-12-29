// The browser player's page query as bin/play.mjs's command line (web/worker.mjs boot): the options that move the
// lab; --no-browser, no --out. Pure, so the node tests read it as the Worker does.
import { PLAYER_PARSER } from '../scenarios/session_replay.mjs';
import { ValueError } from '../src/lab/errors.mjs';

const CHOICES = {
  usb: ['cable', 'host', 'charger'],
  sleep: ['off', 'on'],
  cpu2: ['auto', 'stand-in', 'native'],
  irq: ['any'],
  time: ['lab', 'machine'],
  camapp: ['auto', '1', '2', '3'],
  play_native: ['auto', 'on', 'off'],
  lens: ['native', 'stand-in'],
  jpeg: ['full', 'blocks'],
  lv_frames: ['auto', 'off', 'on'],
  wifi: ['stand-in', 'native'],
  loader: ['stand-in', 'native'],
  dml: ['auto', 'net', 'scene'],         // (absent: the Worker's choice, auto where it has the networks' learning data)
};
// the query's 0 or 1, true or absent from the page (web/index.html); any other text comes as it is and is refused
const FLAGS = ['no_bgdraw', 'debug_api'], KEPT = ['nvram', 'card'];
const DEFAULTS = { usb: 'cable', sleep: 'off', cpu2: 'auto', irq: 'any', time: 'machine', camapp: 'auto', play_native: 'auto', jpeg: 'full', lv_frames: 'auto', wifi: 'stand-in', loader: 'stand-in' };   // camapp auto: 3 on E143, E146 and E147, 1 elsewhere

// q: the page's options (web/index.html ARGS, strings as the query gives them)
export function playerArgs(q = {}) {
  const src = q ?? {};
  const a = { ...PLAYER_PARSER, ...DEFAULTS, no_browser: true, out: '<out>', no_wait_on_error: false };
  for (const k of ['lang', 'device', 'a15', 'start', 'tab', 'idle', 'touch', 'us_clock', 'compose', 'hdmi', 'audio', 'rotate']) if (typeof src[k] === 'string') a[k] = src[k];
  for (const [k, choices] of Object.entries(CHOICES)) {
    if (src[k] === undefined) continue;
    if (typeof src[k] !== 'string' || !choices.includes(src[k])) {
      throw new ValueError(`${k}: invalid value ${JSON.stringify(src[k])} (expected ${choices.join(', ')})`);
    }
    if (k !== 'lens') a[k] = src[k];           // (the lens and what is kept are the session's env: web/worker.mjs boot)
  }
  for (const k of [...FLAGS, ...KEPT]) {
    if (src[k] === undefined) continue;
    if (typeof src[k] !== 'boolean') throw new ValueError(`${k}: invalid value ${JSON.stringify(src[k])} (expected 0, 1)`);
    if (FLAGS.includes(k)) a[k] = src[k];
  }
  if (src.x_trim_keep !== undefined) a.x_trim_keep = src.x_trim_keep;
  // the creative dial's start position: decimal digits are the integer, as play.mjs's --creative-dial K reads them;
  // any other text ('' from ?creative_dial=, 'x') stays text, which the session refuses as no position (src/lab/
  // play.mjs PlaySession), where Number() made '' position 0
  if (typeof src.creative_dial === 'string') a.creative_dial = /^[0-9]+$/.test(src.creative_dial) ? Number(src.creative_dial) : src.creative_dial;
  return a;
}
