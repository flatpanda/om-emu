// The start options the node page changes without the terminal (GET and POST /api/start, src/lab/playapi.mjs; the form
// in web/play.html): what each one is on the command line or in the environment, its value now, and what a restart with
// others runs. A request never reaches the command line as it came: a switch is true or false and stands for the two
// values of its row, the card's size is a number, and a patch is its file's text, kept in a file this module names.
//
// START_OPTIONS, one row an option, in the page's order. A switch, the option of bin/play.mjs it sets:
//   {key, label, help, opt, on, off (the two values of opt), now(c) (whether it is on), refused(c) (why this session
//   cannot change it, or null), model(m) (whether a MODELS entry's body takes `on`; absent: every body does), only (true:
//   shown on the bodies of model alone)}
// c is host/playcli.mjs's session: {a (the options), base (parsePlayArgs of the user's own command line), nv, cd (keptStart's
// choices), patched (its patch is a file of this module)}. Another switch is a row like hdmi's.
// Node-only (host/).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { MODEL, MODEL_INFO } from '../src/fw/model.mjs';
import { ownSteps } from '../src/fw/modeldoc.mjs';
import { STORAGE } from '../src/lab/storage.mjs';
import { nvramUnsupported } from '../src/lab/menu.mjs';
import { SdCard, cardGiB, cardSectors } from '../src/lab/sdcard.mjs';
import { rotateOn, usbHostRefusal } from '../src/lab/play.mjs';
import { accOf } from '../src/lab/acc.mjs';
import { sleepRefusal } from '../src/lab/sleep.mjs';
import { camappOf } from '../src/lab/camapp.mjs';

const SIZE_ENV = 'OM_EMU_CARD_SIZE', PATCH_OPT = '--patch';
const noCard = (c) => (!STORAGE ? `${MODEL}'s card file system does not run in the lab (src/fw/models.mjs card_fs)`
  : c.a.card_put.length ? 'the session was started with --card-put, whose files go on the kept card' : null);
// the bodies --usb host and --sleep on run on, by their MODELS entry (another body's own refusal needs its firmware):
// the ones with control camapp 3 (src/lab/camapp.mjs CAMAPP_DEFAULT), which are those with a native power-off
const nativeApp = (m) => !!m.power_native;
export const START_OPTIONS = [
  { key: 'hdmi', label: 'HDMI port', help: 'The camera\'s HDMI port; Plug in, below, then puts a display on it (S-HDMISINK)', opt: '--hdmi', on: 'on', off: 'off',
    now: (c) => c.a.hdmi === 'on', model: (m) => !!m.hdmi, refused: () => (MODEL_INFO.hdmi ? null : `${MODEL} has no HDMI port in the lab (src/fw/models.mjs hdmi)`) },
  { key: 'usb', label: 'USB host', help: 'Plug in, below, then plugs in a USB host, and the camera shows its USB select screen (S-USBHOST, A-SHIPDPS); off: a cable alone', opt: '--usb', on: 'host', off: 'cable',
    now: (c) => c.a.usb === 'host', model: nativeApp, refused: (c) => usbHostRefusal(camappOf(c.a.camapp) === 3) },
  { key: 'rotate', label: 'Orientation', help: 'The camera\'s orientation from its accelerometer, with the tilt all the way round (H-ROTINIT)', opt: '--rotate', on: 'auto', off: 'off',
    now: (c) => rotateOn(c.a.rotate), refused: () => (accOf()?.rotate ? null : `${MODEL}'s orientation task does not run in the lab (src/fw/models.mjs acc_native)`) },
  { key: 'sleep', label: 'Sleep', help: 'The camera switches itself off after its sleep time without a key (H-SLEEP, S-STANDBY). Off: it stays awake (H-AWAKE)', opt: '--sleep', on: 'on', off: 'off',
    now: (c) => c.a.sleep === 'on', model: (m) => nativeApp(m) || !!m.sleeps, refused: (c) => sleepRefusal(camappOf(c.a.camapp) === 3) },
  { key: 'camapp', label: 'Camera\'s own shooting steps', help: 'Each shot goes through the camera\'s own shooting steps, as on the OM-1. In exchange playback shows No Picture, and HDR1, HDR2, focus bracketing, Live Time, Live Composite, Pro Capture and High Res Shot stop the session (--camapp 3)', opt: '--camapp', on: '3', off: 'auto',
    now: (c) => camappOf(c.a.camapp) === 3, model: ownSteps, only: true, refused: () => (ownSteps(MODEL_INFO) ? null : `no choice on ${MODEL}`) },
  { key: 'nvram', label: 'Keep the settings', help: 'The camera\'s settings and clock kept between sessions (S-NVRAM). Off: a blank camera, which asks for the date; the kept file stays as it is', opt: '--nvram', on: 'on', off: 'off',
    now: (c) => c.nv.file !== null, refused: () => nvramUnsupported() },
  { key: 'card', label: 'Keep the card', help: 'The card in the first slot kept between sessions. Off: a blank card, in memory; the kept file stays as it is', opt: '--card', on: 'on', off: 'off',
    now: (c) => c.cd.file !== null, refused: noCard },
];
const SIZES = [64, 128];                     // the sizes the page offers beside the default; a request may name any the card takes
const sizeNow = () => (process.env[SIZE_ENV] ? cardGiB(process.env[SIZE_ENV]) : null);
const patchRefused = (c) => (c.base.main !== null ? 'the session was started with --main' : c.base.patch.length ? 'the session was started with --patch' : null);

// GET /api/start: {options: [{key, kind: 'switch'|'size'|'patch', label, help, value, refused (or null)}, ...]}: a
// switch's value true or false; the size's a number of GiB or null (the kept card's, or 8 for a new one), with its
// choices; the patch's the name this module gave its file, or null
export function startOptions(c) {
  const now = sizeNow();
  return [...START_OPTIONS.filter((o) => !o.only || o.model(MODEL_INFO)).map((o) => ({ key: o.key, kind: 'switch', label: o.label, help: o.help, value: o.now(c), refused: o.refused(c) })),
    { key: 'card_size', kind: 'size', label: 'Card size', help: 'The capacity of a new card (S-SDCARD). A kept card of another size is refused, not replaced', value: now,
      choices: [null, ...new Set([...SIZES, ...(now === null ? [] : [now])])], refused: noCard(c) },
    { key: 'patch', kind: 'patch', label: 'Patch', help: 'A JSON patch file (emu/README.md "Patch overlays"), checked against the stock firmware before the restart', value: c.patched, refused: patchRefused(c) }];
}

// A request's body against the session: {bad: what is wrong with it}, {reason: what this session cannot change}, or {over
// (the options over the user's command line after it), text (the patch's text, when it brings one), changed (the keys)}.
// over: {'--opt': value, 'NAME': value of the environment}, startArgv's and startEnv's.
export function startChange(body, c, over) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return { bad: 'not an object' };
  const to = { ...over }, changed = [], options = new Map(startOptions(c).map((o) => [o.key, o]));
  let text = null;
  for (const [key, v] of Object.entries(body)) {
    const o = options.get(key), row = START_OPTIONS.find((x) => x.key === key);
    if (!o) return { bad: `no start option ${JSON.stringify(key)} (${[...options.keys()].join(', ')})` };
    if (o.kind === 'switch' && typeof v !== 'boolean') return { bad: `${key}: true or false` };
    if (o.kind === 'size' && v !== null) {
      if (!Number.isInteger(v) || v < 1) return { bad: `${key}: a whole number of GiB, or null` };
      try { new SdCard({ sectors: cardSectors(v) }); } catch (e) { if (!(e instanceof RangeError)) throw e; return { bad: `${key} ${v}: no SDHC or SDXC card has that size` }; }
    }
    if (o.kind === 'patch' && v !== null && (typeof v !== 'string' || !v)) return { bad: `${key}: the patch file's text, or null` };
    if (v === o.value) continue;
    if (o.refused !== null) return { reason: `${o.label}: ${o.refused}` };
    changed.push(key);
    if (row) {
      // what is kept, on again: as the user's own command line or environment has it, which may name a file, unless
      // that says off
      const kept = key === 'nvram' || key === 'card', own = kept ? c.base[key] ?? process.env[`OM_EMU_${key.toUpperCase()}`] ?? null : null;
      if (kept && v && own !== row.off) delete to[row.opt]; else to[row.opt] = v ? row.on : row.off;
    } else if (o.kind === 'size') to[SIZE_ENV] = v === null ? '' : String(v);
    else if (v === null) delete to[PATCH_OPT];
    else text = v;
  }
  return { over: to, text, changed };
}
// The patch's text in a file of the session's directory, under a name from its digest: its path
export function patchFile(dir, text) {
  const file = path.join(dir, `patch-${crypto.createHash('sha256').update(text).digest('hex').slice(0, 8)}.json`);
  fs.writeFileSync(file, text);
  return file;
}
// What the options over the user's command line leave of them on another body (a switch of model): those it takes
export const overFor = (over, model) => Object.fromEntries(Object.entries(over).filter(([k, v]) => {
  const row = START_OPTIONS.find((o) => o.opt === k);
  return !row?.model || v !== row.on || row.model(model);
}));
// The command line and the environment of a start with them: the user's own first (the last of an option wins), then
// each of them once, however many restarts there were. A true is a flag, which the user's own may have already
export const startArgv = (argv, over) => [...argv, ...Object.entries(over).filter(([k]) => k.startsWith('--')).flatMap(([k, v]) => (v !== true ? [k, String(v)] : argv.includes(k) ? [] : [k]))];
export const startEnv = (over) => Object.fromEntries(Object.entries(over).filter(([k]) => !k.startsWith('--')));
