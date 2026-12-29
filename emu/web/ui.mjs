// Shared browser UI for web/play.html (node HTTP host) and web/index.html (browser Web Worker host):
// controls, keyboard/pointer/touch input, status/frame/audio loops, S-SCENE, Card/HDMI/tilt panel,
// tabs, and ?selftest=1. Browser-only (no Node built-ins).
import { frameSource, pictureSource } from '../src/lab/sources.mjs';
import { cardPicture, drawFile } from './addphotos.mjs';
import { ZipWriter } from './zip.mjs';

export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// base64 of little-endian 16-bit signed PCM words (for HTTP /api/audio responses)
export function pcm16(b64) {
  const s = atob(b64), out = new Int16Array(s.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] = (s.charCodeAt(2 * i) | s.charCodeAt(2 * i + 1) << 8) << 16 >> 16;
  return out;
}

// What the frame and a taken picture are, in words (src/lab/sources.mjs), by the status's device and stand-ins in use:
// the line under the status bar and the Card panel's note
export function showSources(s, get = $) {
  const used = s.stand_ins || [];
  get('s-source').textContent = s.device ? 'What this picture is: ' + frameSource(s.device === 'evf' ? 'evf' : 'tft', used.includes('S-SCENE'), used.includes('S-SATMAP')) : '';
  get('card-source').textContent = pictureSource(used, s.jpeg);
}

// Whether the power lever is off, from the status: no session runs, or one goes on with it off (power_lever: the USB cable
// in; src/lab/player.mjs power). A press of the page's lever flips it: powerPress is the control input's value
export const leverOff = (s) => s.phase === 'off' || s.power_lever === 'off';
export const powerPress = (s) => (leverOff(s) || s.phase === 'error' ? 1 : 0);

// The Card panel's USB and second-slot rows from GET /api/ports (src/lab/player.mjs ports; null: not read yet, {error}:
// not readable): each row's text, and which of its controls can be used; live: the session takes inputs. A body
// without the port or the slot gives the lab's reason. card2.size: Put in makes a new card, of the size chosen. usbHow:
// how to start with a host behind the cable (--usb host), said while there is none; with one the row says where the
// firmware is (src/lab/play.mjs usb_host_doc)
export function portRows(d, live, usbHow = '') {
  const none = { plug: false, unplug: false, remove: false, insert: false, size: false };
  if (!d || d.error) { const text = d ? `not read: ${d.error}` : ''; return { usb: { ...none, text }, card2: { ...none, text } }; }
  const on = live && d.session, { usb, card2: c } = d;
  const had = !c.refused && c.kind !== null;
  return {
    usb: usb.refused ? { ...none, text: usb.refused } : { ...none, plug: on && usb.cable === 'out', unplug: on && usb.cable === 'in',
      text: usb.cable === null ? 'no session'
        : usb.host === 'on' ? [`cable ${usb.cable}`, 'a USB host behind it (S-USBHOST, A-SHIPDPS)', usb.cable === 'out' ? 'Plug in brings up the camera\'s USB screen' : '', usb.choice ? `${usb.choice} chosen` : '', usb.end].filter(Boolean).join(' · ')
        : usb.power ? `cable ${usb.cable} · a charger behind it (S-USBCHARGER)${usb.cable === 'out' ? '' : `: ${{ charges: 'it charges the battery', off: 'it gives no power now' }[usb.power] ?? 'it powers the camera'}`}`
        : usb.computer ? `cable ${usb.cable} · the computer behind it ${usb.computer} (--usb storage, S-USBMSC)`
        : `cable ${usb.cable} (S-USBCABLE: the level at the sub-CPU's pin; no host answers behind it${usbHow ? `, so the screen stays: ${usbHow}` : ''})` },
    card2: c.refused ? { ...none, text: c.refused } : { ...none, remove: on && c.present, insert: on && !c.present, size: on && !had,
      text: [had ? (c.present ? 'in the slot' : 'out of the slot') + (c.locked ? ', write-protected' : '') : 'the slot is empty; Put in puts a new blank card in', had ? `a ${+(c.sectors / 2097152).toFixed(2)} GiB ${c.kind} card` : '', had && c.file ? `kept in ${c.file}` : ''].filter(Boolean).join(' · ') },
  };
}
// The battery's row, from the same document: hidden on a body whose power manager the lab does not run; its level can be
// moved where the session was started with one
export function batteryRow(d, live) {
  const b = d && !d.error ? d.battery : null;
  if (!b || b.refused) return { hidden: true, use: false, percent: null, text: '' };
  const on = live && !!d.session && b.percent !== null;
  return { hidden: false, use: on, percent: b.percent,
    text: !live || !d.session ? '' : b.percent === null ? `${{ empty: 'empty (S-BATTERY)', silent: 'gives a voltage and does not answer (S-BATTERY)' }[b.state] ?? 'full, checked at the start only'}: choose a level in the start options to change it here` : b.rate ? `it loses ${b.rate} % a minute of the camera's time` : '' };
}
// A display on the HDMI port that takes interlaced lines, and the scene's live view, do not go together in the lab: the
// session would stop (docs/hle-gaps/4.9.md 4.9.12). Why inp is not sent then, or null. s: the status. It can be behind
// what was sent; the session itself refuses the second of the two then (play.mjs two_fields_refused)
export function interlacedStop(inp, s) {
  if (inp?.type === 'hdmi' && inp.action === 'plug' && inp.sink === '1080i60' && s.scene?.liveview) return 'turn the scene\'s live view off first: with it on, this display would stop the session';
  if (inp?.type === 'scene' && inp.change?.liveview === true && s.hdmi?.cable === 'in' && s.hdmi.sink === '1080i60') return 'unplug the interlaced display first: with it, the live view would stop the session';
  return null;
}
// The same panel's lock switches and Advanced part, from the same document (null or {error}: nothing to use) and the first
// slot (GET /api/card's slot): locks, one a slot: {hidden, on, use, title}, a card's switch, which moves while the card is
// out of the slot; settings and position: {use, text, why (the lab's reason, for the title)}. busy: an input of this
// panel is under way
export function advancedRows(d, live, slot1, busy = false) {
  const ready = !!d && !d.error && !!d.session && live && !busy, none = { use: false, text: '', why: '' }, gone = (why) => ({ use: false, text: 'not on this camera in OM-Emu', why });
  const lock = (refused, c, had) => ({ hidden: refused !== null, on: !!c?.locked, use: ready && had && !c.present,
    title: !had ? 'The slot has had no card' : c.present ? 'The switch on the side of the card: take the card out to move it' : 'The switch on the side of the card: with it set the camera reads the card and writes nothing' });
  if (!d || d.error) return { locks: [0, 1].map(() => ({ hidden: true, on: false, use: false, title: '' })), settings: none, position: { ...none, on: false } };
  const p = d.position, on = p.state === 'fix' || p.state === 'search';
  return { locks: [lock(d.lock[0], slot1, !!slot1), lock(d.lock[1], d.card2, !d.card2.refused && d.card2.kind !== null)],
    settings: d.settings !== null ? gone(d.settings) : { ...none, use: ready },
    position: p.refused ? { ...gone(p.refused), on: false } : { use: ready, on: ready && on, why: '',
      text: p.state === 'fix' ? `new pictures carry ${p.lat}, ${p.lon}` : p.state === 'search' ? 'waiting for a place' : p.state === 'off' ? 'off: pictures carry no place' : '' } };
}
// What a settings file's load did, from POST /api/settings-text's answer
export function settingsLoaded(r, name) {
  const n = r.sections.reduce((t, x) => t + x.settings, 0), left = r.not_taken.length;
  return [`Loaded ${name}: ${n} settings in ${r.sections.length} part${r.sections.length === 1 ? '' : 's'}. The camera keeps them once you switch it off with its power lever.`,
    r.other_camera ? 'The file is from another camera model or firmware version, so some settings may not fit.' : '',
    left ? `The camera did not take ${left}${left >= 50 ? ' or more' : ''}: ${r.not_taken.slice(0, 3).join(' | ')}${left > 3 ? ' …' : ''}` : ''].filter(Boolean).join('\n');
}
// The Card panel: open it, wait for the initial read (refs/volume.mjs), exercise Read the card and Take out / Put in
// (leaving the card back in the slot), and restore the panel and tab state.
export async function cardPanelSteps(step, env) {
  const { $: getEl, document: doc, until, getCard, getCardReading } = env;
  const wasOpen = getEl('cardpanel').open;
  const prevTab = doc.querySelector('#tabs button.sel')?.dataset.tab || null;
  try {
    getEl('cardpanel').open = true;
    const loaded = await until(() => { const c = getCard(); return c && (c.volume || c.error) && getCardReading() === null; }, 30000);
    const c0 = getCard();
    step('Card panel: the card read (refs/volume.mjs)', loaded && getEl('cardpanel').open && !!(c0 && c0.volume && c0.volume.type) && !c0.error,
      { open: getEl('cardpanel').open, state: getEl('card-state').textContent, card: c0 && { slot: c0.slot, volume: c0.volume, error: c0.error, files: (c0.files || []).length } });
    const removeBtn = getEl('card-remove'), insertBtn = getEl('card-insert'), readBtn = getEl('card-read');
    const wired = !!(removeBtn && insertBtn && readBtn && typeof removeBtn.onclick === 'function' && typeof insertBtn.onclick === 'function' && typeof readBtn.onclick === 'function');
    const prevCard = getCard();
    if (readBtn) readBtn.click();
    const refreshed = await until(() => { const c = getCard(); return c !== prevCard && getCardReading() === null && !!(c && (c.volume || c.error)); }, 30000);
    const c1 = getCard();
    step('Card panel: controls wired and Read the card refreshes', wired && refreshed && !!(c1 && c1.volume && c1.volume.type) && !c1.error && getEl('card-files').innerHTML.length > 0,
      { wired, refreshed, state: getEl('card-state').textContent, remove_disabled: removeBtn?.disabled, insert_disabled: insertBtn?.disabled });
    if (removeBtn && !removeBtn.disabled && c1 && c1.slot && c1.slot.present) {
      const cardBeforeOut = c1;
      removeBtn.click();
      const afterOut = await until(() => { const c = getCard(); return c !== cardBeforeOut && getCardReading() === null && !!(c && c.slot); }, 60000);
      const cOut = getCard();
      const removed = afterOut && cOut.slot.present === false && removeBtn.disabled && !insertBtn.disabled && getEl('card-state').textContent.startsWith('out of the slot');
      const refused = afterOut && cOut.slot.present === true && getEl('eventlog').textContent.includes('refused:');
      if (removed) {
        const cardBeforeIn = cOut;
        insertBtn.click();
        const afterIn = await until(() => { const c = getCard(); return c !== cardBeforeIn && getCardReading() === null && !!(c && c.slot && c.slot.present) && !removeBtn.disabled; }, 60000);
        const cIn = getCard();
        const reinserted = afterIn && cIn.slot.present === true && !!(cIn.volume && cIn.volume.type) && !cIn.error && getEl('card-state').textContent.startsWith('in the slot');
        step('Card panel: Take out and Put in (S-MEDIA)', reinserted,
          { removed, reinserted, state: getEl('card-state').textContent, present: cIn.slot.present, mounted: cIn.slot.mounted });
      } else {
        step('Card panel: Take out and Put in (S-MEDIA)', refused,
          { removed, refused, state: getEl('card-state').textContent, present: cOut?.slot?.present });
      }
    } else {
      step('Card panel: Take out and Put in (S-MEDIA)', false,
        { remove_disabled: removeBtn?.disabled, insert_disabled: insertBtn?.disabled, slot: c1?.slot || null });
    }
  } finally {
    const cFin = getCard();
    if (cFin && cFin.slot && cFin.slot.present === false && getEl('card-insert') && !getEl('card-insert').disabled) {
      const cardBeforeFix = cFin;
      getEl('card-insert').click();
      await until(() => { const c = getCard(); return c !== cardBeforeFix && getCardReading() === null && !!(c && c.slot && c.slot.present); }, 60000);
    }
    getEl('cardpanel').open = wasOpen;
    if (prevTab && doc.querySelector('#tabs button.sel')?.dataset.tab !== prevTab) {
      const btn = doc.querySelector(`#tabs button[data-tab="${prevTab}"]`);
      if (btn) btn.click();
    }
  }
  const activeTab = doc.querySelector('#tabs button.sel')?.dataset.tab || null;
  const cEnd = getCard();
  step('Card panel: state restored', getEl('cardpanel').open === wasOpen && activeTab === prevTab && !!(cEnd && cEnd.slot && cEnd.slot.present),
    { open: getEl('cardpanel').open, wasOpen, activeTab, prevTab, present: cEnd?.slot?.present ?? null });
}

// When the page asks for the HDMI output's picture again (createPlayerUI's hdmiPoll), h being its last request: at (when
// its answer came) and took, both ms, and the frame shown and the lab time of the status when it was sent. Composing it
// costs the lab's thread some 40 ms of CPU time, so: HDMI_POLL ms after the last answer once a new frame is shown,
// and later where an answer takes long (twice the time it took, so the pictures never have the lab busy more than a third
// of the time); every HDMI_SLOW ms while only lab time passes, since the output can change by itself (the highlight
// warning blinks there and not on the frame shown); never where neither moved (time paused), as nothing ran. The wait
// from now in ms, or null for never
export const HDMI_POLL = 300, HDMI_SLOW = 1000;
export function hdmiDue(h, now, frame, lab_ns) {
  if (h.at === null) return 0;
  const moved = frame !== h.frame;
  if (!moved && lab_ns === h.lab_ns) return null;
  return Math.max(0, h.at + Math.max(moved ? HDMI_POLL : HDMI_SLOW, 2 * h.took) - now);
}
// Whether the page has an HDMI picture to ask for, from the status's hdmi: the cable in and the output open
export const hdmiShown = (port, live) => !!(live && port && port.cable === 'in' && port.open);

// What a saved session holds (Save session; src/lab/sessionfile.mjs makes the file), the line under the buttons
export const SAVE_NOTE = 'Save session writes a file for a report: every input to the camera with its time, the start options, the lens and the camera model and firmware version; '
  + 'the camera\'s kept settings as they were when the session began, with anything entered in its menus, a settings file loaded since (without its serial number), and this computer\'s date and time then; '
  + 'a patch\'s file name and digests, not the patch. It holds no pictures and no other card files (of pictures you added, their names on the card, sizes and digests; of a picture of yours used as the scene, only its size and digests), no firmware, and no paths or account names of this computer. Nothing is sent: the file goes to your downloads.';
// The name of a saved file: kind-MODEL-YYYYMMDD-HHMMSS.ext, in local time
export function saveName(kind, model, ext, d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${kind}-${model}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${ext}`;
}
// The line after a save: the file, how to play it back, and what the replay will not show
export function savedText(doc, name) {
  const n = doc.inputs.filter((e) => e.input.type !== 'internal').length;
  return `Saved ${name}: ${n} input${n === 1 ? '' : 's'}. To play it back: ${doc.replay.replace('FILE', name)}`
    + (doc.phase === 'error' ? '. The session stopped with an error: the input it stopped at is not in the log, so describe it in the report' : '')
    + (doc.card && !doc.card.blank ? '. The card was not blank when the session began and its files are not in the file' : '')
    + (doc.pictures ? '. The scene was your own picture, which is not in the file: a replay shows a grey card with a cross in its place unless --scene-photo gives it the picture\'s file' : '')
    + (doc.inputs_dropped ? `. The first ${doc.inputs_dropped} inputs are no longer kept, so it cannot be played back` : '');
}

// The Shutter control's options, [label, seconds]
export const SHUTTERS = [8000, 4000, 2000, 1000, 500, 250, 125, 60, 30, 15, 8, 4, 2].map((d) => [`1/${d}`, 1 / d]).concat([['1"', 1], ['2"', 2]]);
// A shutter time as the Shutter control and its output write it: 1/250, 2".
// Below a second with no 1/n near, tenths: 0.8", not 1/1
export const shutterText = (t) => (t >= 1 ? `${t}"` : t >= 0.29 && Math.abs(1 / t - Math.round(1 / t)) > 0.02 ? `${t.toFixed(1)}"` : `1/${Math.round(1 / t)}`);

// The shutter time and the ISO as the camera's screen shows them (I: the OM-5 II's shooting screen against its plan, P,
// S and SCN, test/test_lenspage.mjs CAMERA_TV and CAMERA_SV): the plan's value at the nearest third stop by its nominal
// name (1/258.8 1/250, 1/16 1/15, 1.52 s 1.6"; ISO 1131 1250: half way, the faster), as cameraFnumber's aperture.
// Compared as the firmware's APEX x 256: Tv 0 is 1", Sv 1280 ISO 100.
// (the names of 100 and up, one a third of a stop: the same ten in each decade up to 10000, then twice the name a stop
// below)
const DECADE = [100, 125, 160, 200, 250, 320, 400, 500, 640, 800];
const HUNDREDS = [...DECADE, ...DECADE.map((n) => 10 * n), 10000];
while (HUNDREDS.length < 31) HUNDREDS.push(2 * HUNDREDS.at(-3));
const SHORT = ['1"', ...[1.3, 1.6, 2, 2.5, 3, 4, 5, 6, 8, 10, 13, 15, 20, 25, 30, 40, 50, 60, 80, ...HUNDREDS.slice(0, 26)].map((d) => `1/${d}`)];
const LONG = [1, 1.3, 1.6, 2, 2.5, 3.2, 4, 5, 6, 8, 10, 13, 15, 20, 25, 30, 40, 50, 60].map((s) => `${s}"`);
const ISO_NAMES = [50, 64, 80, ...HUNDREDS], ISO_50 = 12;
const thirds = (apex) => Math.round(Math.round(256 * apex) * 3 / 256);
export function cameraShutter(t) {
  const k = thirds(-Math.log2(t));
  return (k >= 0 ? SHORT[k] : LONG[-k]) ?? shutterText(+t.toPrecision(2));
}
export const cameraIso = (iso) => ISO_NAMES[thirds(Math.log2(iso / 3.125)) - ISO_50] ?? Math.round(iso);
// The exposure in use as the read-out writes it: in auto as the camera's screen shows it, else the values set
export const shutterInUse = (e) => (e.mode === 'auto' ? cameraShutter(e.shutter_s) : e.shutter_s >= 1 ? `${e.shutter_s.toFixed(1)}"` : shutterText(e.shutter_s));
export const isoInUse = (e) => `ISO ${e.mode === 'auto' ? cameraIso(e.iso) : e.iso}`;
// The ISO control, as the Shutter control below: in auto off on its 'auto' entry (the camera's ISO is mostly no option
// of the list, which showed blank)
export const isoSync = (e) => (e.mode === 'auto' ? { value: '', disabled: true, text: `auto ${isoInUse(e)}` } : { value: String(e.iso), disabled: false, text: isoInUse(e) });

// The Shutter control against the scene the server reports (its exposure's mode, and shutter_s, the time in use: see
// src/lab/scene.mjs exposureOf). Manual: the time in use is the set one, so the select takes the option nearest it in
// stops (the exact one when the list has it) and the output shows the time itself. Auto: the time in use is the auto
// exposure's (a continuous value, or the camera's plan) and no option of the list, so the select is off on its 'auto'
// entry (value '') and the output shows the computed time as the camera's screen does (cameraShutter).
export function shutterSync(exposure, options) {
  const t = exposure.shutter_s;
  if (exposure.mode === 'auto') return { value: '', disabled: true, text: `auto ${cameraShutter(t)}` };
  let best = options[0];
  for (const v of options) if (Math.abs(Math.log(v / t)) < Math.abs(Math.log(best / t))) best = v;
  return { value: String(best), disabled: false, text: shutterText(t) };
}

// The session line: what the session was started with, and whether the lab runs it (the stand-ins in use)
export function formatSessionText(d, s = {}, sessionHow = '') {
  const used = new Set(s.stand_ins || []);
  const model = d.lens_name ? `, the ${d.lens_name}` : '';           // the lens asked for (src/lab/lenses.mjs), or none
  const lens = used.has('S-LENSMCU') ? `the lens natively (S-LENSMCU answers as the ${d.lens_name || '12-40mm F2.8 PRO'}; docs/hle-gaps/4.4.md 4.4.2)`
    : d.lens === 'stand-in' ? `the lens stood in (S-LENS${model}), as asked`
    : d.lens === 'option' ? `the lens stood in (S-LENS${model}; lens=native in the page's query, or OM_EMU_LENS=native, runs the body's own lens driver)`
    : `the lens stood in (S-LENS${model}: this body has no native lens in the lab, src/fw/models.mjs lens_native, or no session runs)`;
  const nv = !d.nvram ? 'the settings not kept (S-SETSAVE: every start is a blank camera at the date prompt)'
    : `the settings and the clock kept in ${d.nvram} (S-NVRAM${used.has('S-NVRAM') ? '' : ', not in use yet'}: a camera whose clock was set starts without the date prompt)`;
  const card = (d.card ? `the card kept in ${d.card}` : 'the card kept in memory while this player runs') + (d.card_size != null ? ` (a new card of ${d.card_size} GiB)` : '');
  const extra = [];
  if (d.usb === 'host') extra.push('a USB host behind the cable');
  if (d.usb === 'storage') extra.push('a computer behind the USB cable that takes the card as a drive');
  if (d.usb === 'charger') extra.push('a charger behind the USB cable (S-USBCHARGER)');
  if (d.battery) { const [p, rate] = String(d.battery).split(':'); extra.push(/^\d/.test(p) ? `the battery at ${p} % at the start${rate ? `, ${rate} % less a minute` : ''} (S-BATTERY)` : `the battery ${p} (S-BATTERY)`); }
  if (d.lv_frames === 'on') extra.push('the live view frame by frame (--lv-frames on)');
  if (d.wifi === 'native') extra.push('the camera\'s own wireless code (--wifi native)');
  if (d.loader === 'native') extra.push('the program loaded from flash (--loader native)');
  if (['auto', 'net'].includes(d.dml)) extra.push(`the subject network (--dml ${d.dml})`);
  if (d.c3d === 'model') extra.push('Color Creator\'s wheel by the camera\'s own code (--c3d model)');
  if (d.sleep === 'on') extra.push('the camera sleeps by itself (--sleep on)');
  if (d.cpu2 && d.cpu2 !== 'auto') extra.push(`cpu2 ${d.cpu2}`);
  if (d.time && d.time !== 'machine') extra.push(`time ${d.time}`);
  if (d.camapp && String(d.camapp) !== 'auto') extra.push(`camapp ${d.camapp}`);
  if (d.play_native && d.play_native !== 'auto') extra.push(`play_native ${d.play_native}`);
  return `Session: ${d.hdmi === 'on' ? 'the HDMI port' : 'no HDMI port'} · ${d.rotate === 'on' ? 'PER_ROTATE' : 'no PER_ROTATE'}${extra.length ? ' · ' + extra.join(' · ') : ''} · ${lens} · ${nv} · ${card}. ${sessionHow}`;
}

// True when a control can be held down (latched) while another input such as a dial runs.
// The Firmware keys tab's buttons: the fw controls UI_IN decodes. A ported body's /api/controls also lists the raw keys
// its UI_IN tables lack (E118: 0x1229, 0x200d, 0x1518, 0x2006) with uiin null and status not-wired; they get no button.
export const fwKeyControls = (controls) => controls.filter((c) => c.kind.startsWith('fw') && c.uiin);

export const isHoldableControl = (c) => !!c && c.status !== 'not-wired' && ['key', 'shutter', 'fwkey', 'inject'].includes(c.kind);

// Button Hold / Latch state machine: lets a mouse/trackpad user latch a button (e.g. E-M5 II Fn2) down via Shift+click,
// right-click, or the "Hold button" toggle, rotate Main/Sub dials freely, and release by clicking the button again,
// clicking "Release held", or pressing Escape.
export function createHoldLatch({ getControl, onDown, onUp, onNote, onUpdate }) {
  const latched = new Set();
  let armed = false;
  const notify = () => { if (onUpdate) onUpdate(); };
  return {
    isArmed: () => armed,
    isLatched: (id) => latched.has(id),
    latchedIds: () => [...latched],
    toggleButton() {
      if (latched.size > 0) { this.releaseAll(); return; }
      armed = !armed;
      notify();
    },
    pointerDown(id, { shiftKey = false, button = 0 } = {}) {
      if (latched.has(id)) {
        latched.delete(id);
        onUp(id);
        notify();
        return 'handled';
      }
      if (button === 2 || shiftKey || armed) {
        const wasArmed = armed;
        armed = false;
        const c = getControl(id);
        if (!c) { notify(); return 'handled'; }
        if (c.status === 'not-wired') {
          notify();
          if (onNote) onNote(c.name + ': not wired — ' + c.reason);
          return 'handled';
        }
        if (!isHoldableControl(c)) {
          notify();
          if (wasArmed && button === 0 && !shiftKey) return 'momentary';
          if (onNote) onNote((c.label || c.name) + ': switches toggle on press and cannot be held');
          return 'handled';
        }
        latched.add(id);
        onDown(id);
        notify();
        return 'handled';
      }
      if (button !== 0) return 'handled';
      return 'momentary';
    },
    unlatch(id, sendUp = false) {
      if (!latched.delete(id)) return false;
      if (sendUp) onUp(id);
      notify();
      return true;
    },
    releaseAll() {
      const had = armed || latched.size > 0;
      armed = false;
      const ids = [...latched];
      latched.clear();
      for (const id of ids) onUp(id);
      if (had) notify();
      return had;
    },
    resetLocal() {
      if (!armed && !latched.size) return;
      armed = false;
      latched.clear();
      notify();
    },
  };
}

// ---- Who gets a key: the page's focused control or the camera ----------------------------------------------------------
// The camera's shortcuts are the page's own keys (Enter OK, Space the shutter, the arrows the pad), so a focused control
// keeps the keys it uses itself and no others, as pure functions that test/test_webkeys.mjs checks without a browser.
// What a focused element is to the keyboard (null: none that takes keys). An input type not named here counts as text.
const INPUT_KINDS = { range: 'range', checkbox: 'check', radio: 'check', file: 'press', button: 'press', submit: 'press', reset: 'press', image: 'press', color: 'press' };
export function focusKind(el) {
  const tag = el?.tagName;
  if (tag === 'INPUT') return INPUT_KINDS[el.type] ?? 'text';
  if (tag === 'TEXTAREA' || el?.isContentEditable) return 'text';
  if (tag === 'SELECT') return 'select';
  if (tag === 'BUTTON' || tag === 'SUMMARY') return 'press';
  return tag === 'A' && el.href ? 'link' : null;
}
// The owner of the key k (createPlayerUI's keyName): 'page' or 'camera'. A text field keeps every key; a slider and a menu
// the keys that move their value. The keys that press a control (and a menu's letters, which pick an entry) are its own
// only when the keyboard brought the focus there (byKey, createFocusOrigin): a mouse leaves the focus on the button it
// clicked or the menu it picked from, and Space is then still the shutter. A menu that is open has every key.
const VALUE_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown']);
const PRESS_KEYS = { press: ['Enter', 'Space'], select: ['Enter', 'Space'], check: ['Space'], link: ['Enter'] };
export function keyOwner({ kind = null, byKey = false, open = false }, k) {
  const plain = k.startsWith('Shift+') ? k.slice(6) : k;
  if (kind === 'text' || (kind === 'select' && open)) return 'page';
  if ((kind === 'range' || kind === 'select') && VALUE_KEYS.has(plain)) return 'page';
  if (byKey && (PRESS_KEYS[kind]?.includes(k) || (kind === 'select' && plain.length === 1))) return 'page';
  return 'camera';
}
// Whether the keyboard (or a screen reader, which moves the focus with no pointer) brought the focus where it is. Not
// :focus-visible: Chrome turns that on for a button the mouse clicked at the next key pressed, whatever the key (X), so
// M and then Space would press the button. leave() is the window losing the focus: coming back gives it to the same
// element, with the origin it had.
export function createFocusOrigin() {
  let pointer = false, el = null, keyed = false, away = false;
  return {
    pointerdown() { pointer = true; keyed = false; },
    keydown() { pointer = false; },
    focusin(target) { if (!away || target !== el || pointer) keyed = !pointer; el = target; away = false; },
    leave() { away = true; },
    byKey: () => keyed,
  };
}
// A mouse wheel as a dial: turn(event, id) gives the detents of dial id for a wheel event, -1, 0 or 1. The events' ways
// add up, WHEEL_PX a detent, since a trackpad sends one swipe as dozens of small ones; a wheel's notch, 100 or more in
// one event, is one detent. The way is the vertical one, or with Shift, where that is 0, the horizontal one: macOS turns
// Shift + wheel into a sideways scroll (X: NSEvent of a line scroll, 0 and 3 without Shift, 3 and 0 with it). A swipe
// sideways turns nothing. Another dial starts from 0
export const WHEEL_PX = 40;
export function createWheel() {
  let way = 0, dial = null;
  return (e, id) => {
    if (id !== dial) { way = 0; dial = id; }
    way += e.deltaY || (e.shiftKey ? e.deltaX : 0);
    if (Math.abs(way) < WHEEL_PX) return 0;
    const detents = Math.sign(way);
    way = 0;
    return detents;
  };
}
// A finger drawn over a dial: start(x, y), then move(x, y) gives the detents since the last one, + to the right or up, one
// each DRAG_PX (CSS pixels) along the longer way of the two from where the last detent was. dragged(): it turned the dial,
// so the click a browser may send at its end is not a press of the dial's button
export const DRAG_PX = 14;
export function createDialDrag() {
  let at = null, turned = false;
  return {
    start(x, y) { at = [x, y]; turned = false; },
    move(x, y) {
      if (at === null) return 0;
      const dx = x - at[0], dy = at[1] - y, way = Math.abs(dx) >= Math.abs(dy) ? dx : dy, detents = Math.trunc(way / DRAG_PX);
      if (detents === 0) return 0;
      at = [x, y]; turned = true;
      return detents;
    },
    end() { at = null; },
    dragged: () => turned,
  };
}

// What a browser says when the page's or the Worker's memory ran out, as a line for the user, or null for another error
// (V8's words for a WebAssembly.Memory, an ArrayBuffer and a full heap: X; the others are guesses at WebKit's and Firefox's: ?)
const NO_MEMORY = /could not allocate memory|allocation failed|out of memory|allocation size overflow|failed to allocate/i;
export const memoryText = (message) => (NO_MEMORY.test(String(message)) ? 'This browser has no memory left for the camera. Close other tabs and apps, then reload the page.' : null);

// The run a page's tab remembers (sessionStorage), so that the page loaded again after its browser stopped it can say
// so: start() once the camera runs, hidden(on) as the page is hidden or shown, end() as the page is left in order;
// last(): what an ended page left, a line for the user, or null
const RUN_KEY = 'om-emu run';
export function runMark(store) {
  const put = (v) => { try { if (v === null) store.removeItem(RUN_KEY); else store.setItem(RUN_KEY, v); } catch (_) { /* no storage: no line */ } };
  let on = false;
  return {
    last() {
      let v = null;
      try { v = store.getItem(RUN_KEY); } catch (_) { /* the same */ }
      put(null);
      return v === 'hidden' ? 'The browser closed this page while it was in the background. The camera starts again from what was kept in this browser.'
        : v === 'shown' ? 'The browser stopped this page while the camera ran, most likely for its memory. Close other tabs and apps before you start again.' : null;
    },
    start(hidden) { on = true; put(hidden ? 'hidden' : 'shown'); },
    hidden(h) { if (on) put(h ? 'hidden' : 'shown'); },
    end() { on = false; put(null); },
  };
}
// A camera button's accessible name: the control's name, after the word on the button where the name lacks it (voice
// control asks for what it reads: "Hinge"). A glyph (●, ▲, ½) is no word.
export const buttonLabel = (name, text) => (/[a-z]{2}/i.test(text) && !name.toLowerCase().includes(text.toLowerCase()) ? `${text}: ${name}` : name);

// A picture of the user's own as the scene (src/lab/scenephoto.mjs): its longest side as the page sends it (the module's
// PHOTO_MAX), the picture as a scene input names it once the lab has it, and an input as the page's event log shows it
export const PHOTO_SIDE = 1600;
export const photoRef = ({ sha256, w, h, file_sha256 }) => ({ sha256, w, h, ...(file_sha256 ? { file_sha256 } : {}) });
export const withoutPixels = (inp) => (inp?.change?.photo?.rgb === undefined ? inp : { ...inp, change: { ...inp.change, photo: { ...inp.change.photo, rgb: '(the picture)' } } });
// The size a w x h picture is sent at, and RGBA bytes as the base64 of their RGB
export function photoSize(w, h) {
  const k = Math.min(1, PHOTO_SIDE / Math.max(w, h));
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
}
export function rgbBase64(rgba) {
  const rgb = new Uint8Array(rgba.length / 4 * 3);
  for (let i = 0, o = 0; i < rgba.length; i += 4) { rgb[o++] = rgba[i]; rgb[o++] = rgba[i + 1]; rgb[o++] = rgba[i + 2]; }
  let s = '';
  for (let i = 0; i < rgb.length; i += 0x6000) s += btoa(String.fromCharCode(...rgb.subarray(i, i + 0x6000)));     // (whole triples: no padding inside)
  return s;
}

// The scene inputs that rebuild a session's scene in a new session after a lens change (it restarts the play server,
// and a new session has no scene). start_mm: the new lens's shortest focal length, where a lens change leaves the zoom.
// The preset first (it resets the layers), then the scene's values with the focal length at start_mm and the aperture
// as asked for, which the camera keeps and asks again there (src/lab/scene.mjs mountFollow: held to the new lens's
// widest at that focal length), then each layer's depth and speed. Without a scene, the focal length and the page's
// default aperture asked there (the new session's scene, live view off, starts there: not the default asked at the
// scene's own 25 mm, "f/4.5 at 25 mm" on the 12-60 at 12 mm). Without start_mm (no lens asked for, a free thin lens)
// the focal length is kept, held to the page's own slider ([] without a scene). A picture of the user's own goes by its
// digest (the new server does not have it: the panel asks for the file again), and fills the frame at the focal length.
// The subjects added to the scene and the marks in a picture are added again, in their order.
const FREE_FOCAL = [8, 150];                            // (#sc-focal's range in the pages)
export function sceneCarry(sc, start_mm) {
  if (!sc) return start_mm === undefined ? [] : [{ focal_mm: start_mm, aperture: AP_DEFAULT }];
  const aperture = sc.lens.mount?.set_aperture ?? sc.lens.aperture;
  const e = sc.exposure, focal_mm = start_mm ?? Math.min(FREE_FOCAL[1], Math.max(FREE_FOCAL[0], sc.lens.focal_mm));
  return [
    { ...(sc.photo ? { photo: photoRef(sc.photo) } : { preset: sc.preset }), ev: sc.ev, ...(sc.hot_pixels ? { hot_pixels: true } : {}), ...(sc.light ? { light: sc.light } : {}), focal_mm, aperture, focus_m: sc.lens.focus_m, mode: e.mode, shutter_s: e.shutter_s,
      iso: e.iso, comp_ev: e.comp_ev, ...(e.noise ? { noise: e.noise } : {}), ...(sc.meter ? { meter: sc.meter } : {}), af_point: [...sc.af_point], liveview: !!sc.liveview },
    ...sc.layers.flatMap((l, index) => (l.subject ? [{ subject: { kind: l.subject, depth_m: l.depth_m, speed: l.speed, x_m: l.x_m, y_m: l.y_m } }]
      : [{ layer: { index, depth_m: l.depth_m, speed: l.speed } }, ...(l.marks ?? []).map((m) => ({ subject: { kind: m.kind, box: [...m.box] } }))])),
    ...(sc.photo ? [{ photo_mm: focal_mm }] : []),
  ];
}

// ---- The scene panel's lens part, as pure functions of the lens asked for (src/lab/scene.mjs mountLens: the
// status's lens_mount before a scene, the scene's after; a built-in lens is one; null without one: the focal
// length and the aperture controls are then the scene's own, free) and of the scene, so that
// test/test_lenspage.mjs checks what the panel shows without a browser: the line under the focal length, the focal
// length slider and the aperture menu.
export const STOPS = [1.2, 1.4, 1.8, 2, 2.8, 4, 5.6, 8, 11, 16, 22];
export const AP_DEFAULT = 2.8;                          // the page's aperture at the start, the scene's (scene.mjs defaultScene)
const fnum = (n) => String(Number(n.toFixed(1)));       // an f-number with one decimal at most, as the camera shows it
// the zoom step nearest a focal length (the first of two as near: src/lab/lenses.mjs stepOf)
export function nearestStep(m, focal_mm) {
  let z = 0;
  m.zoom.forEach((fl, i) => { if (Math.abs(fl - focal_mm) < Math.abs(m.zoom[z] - focal_mm)) z = i; });
  return z;
}
// the focal length slider with a lens on the mount: the lens's range, the focal length held to it and its text (null
// without a mount: the slider keeps its own range)
// The focal length the lens m takes for one asked: held to its range; a built-in lens's nearest zoom step
export const focalOf = (m, mm) => (m?.builtin ? m.zoom[nearestStep(m, mm)] : m ? Math.min(m.zoom.at(-1), Math.max(m.zoom[0], mm)) : mm);
// The focal length shown before a scene: where the scene will start (src/lab/scene.mjs startScene), a built-in lens at its
// wide end, a lens on the mount at the page's own focal length held to its range
export const focalBeforeScene = (m, mm) => (m?.builtin ? m.zoom[0] : focalOf(m, mm));
export function focalSlider(m, focal_mm) {
  if (!m) return null;
  const min = m.zoom[0], max = m.zoom.at(-1), value = focalOf(m, focal_mm);
  return { min, max, value, text: `${value} mm` };
}
// The zoom control above the camera (#lens-zoom, a second view of the scene's focal length, #sc-focal): its range, the
// focal length, and at each end the end's focal length with the lens's widest f-number there. A prime has one focal
// length: the control is off, with that one end. Without a lens asked for (no mount) the scene's focal length is free
// and no aperture is known: the page's own range, its ends' apertures '–', the text the scene's focal length even where
// the range leaves it out. lever: a power zoom's W and T, held to zoom
// (S-ZOOMDRV): 'lens', the lens's own, or 'keys', a built-in lens's, the camera's two zoom keys. step: the sliders', whole
// mm but on a built-in lens, whose zoom steps have fractions
export function zoomControl(m, focal_mm) {
  const end = (mm, n) => ({ focal: `${mm} mm`, aperture: n === null ? '–' : `f/${fnum(n)}` });
  if (!m) {
    const [min, max] = FREE_FOCAL;
    return { min, max, value: Math.min(max, Math.max(min, focal_mm)), text: `${focal_mm} mm`, disabled: false, lever: '', step: '1', tag: 'no lens', ends: [end(min, null), end(max, null)],
      title: 'The scene\'s focal length, free: no lens is asked for. The camera has the 12-40mm F2.8 PRO on its mount and sees its zoom step nearest this focal length' };
  }
  const fs = focalSlider(m, focal_mm), prime = m.zoom.length === 1;
  return { ...fs, disabled: prime, lever: m.builtin ? 'keys' : m.power ? 'lens' : '', step: m.builtin ? 'any' : '1', tag: prime ? 'prime' : '', ends: prime ? [end(fs.min, m.wide[0])] : [end(fs.min, m.wide[0]), end(fs.max, m.wide.at(-1))],
    title: m.builtin ? `${m.name}, the camera's own lens: hold W or T, its zoom keys. The camera sees each of its ${m.zoom.length} zoom steps`
      : prime ? `${m.name}: one focal length` : `${m.name}: its zoom ring${m.power ? ', and its zoom lever: hold W or T' : ''}. The camera sees the zoom step nearest this focal length` };
}
// The line under the focal length: the lens's name, its range and widest ends; at focal_mm the zoom step the firmware
// sees and the step's widest and narrowest f-numbers; where the widest f-numbers come from (between the focal lengths
// a source gives them at, estimated, and the step marked so)
export function lensText(m, focal_mm) {
  const z = nearestStep(m, focal_mm), prime = m.zoom.length === 1, est = m.est ?? m.zoom.map(() => false);
  const ends = prime ? `f/${fnum(m.wide[0])}` : m.wide[0] === m.wide.at(-1) ? `f/${fnum(m.wide[0])} at every focal length` : `f/${fnum(m.wide[0])} at ${m.zoom[0]} mm to f/${fnum(m.wide.at(-1))} at ${m.zoom.at(-1)} mm`;
  const range = prime ? `${m.zoom[0]} mm` : `${m.zoom[0]}-${m.zoom.at(-1)} mm`;
  const step = prime ? '' : `zoom step ${m.zoom[z]} mm: `;
  const known = m.zoom.filter((_, i) => !est[i]);
  const source = !est.some(Boolean) ? `widest f-numbers: ${m.source}` : `widest f-numbers measured at ${known.join(', ')} mm (${m.source}), estimated between`;
  return `${m.name} · ${range}, widest ${ends}\n${step}f/${fnum(m.wide[z])} wide open${est[z] ? ' (estimated)' : ''}, f/${fnum(m.narrow)} narrowest\n${source}`;
}
// the aperture menu: the stops no wider than the widest at the step (a value is chosen where the focal length is), that
// widest itself when it is no stop ("wide open"), and the aperture set when it is neither (the menu would
// show it blank)
export function apMenu(widest, cur, estimated = false) {
  const list = STOPS.filter((n) => n >= widest - 1e-9).map((n) => [`f/${n}`, n]);
  if (!list.some(([, n]) => Math.abs(n - widest) < 1e-9)) list.unshift([`f/${fnum(widest)} (wide open${estimated ? ', estimated' : ''})`, widest]);
  if (!list.some(([, n]) => Math.abs(n - cur) < 1e-9)) list.push([`f/${fnum(cur)}`, cur]);
  return list.sort((a, b) => a[1] - b[1]);
}
// The f-number as the camera's screen shows it (I: the OM-5 II's shooting screen against its plan, P, S and A with the
// Lumix 12-60, ten cases, test/test_lenspage.mjs CAMERA_SCREEN): the plan's aperture at the nearest third stop by its
// nominal name (f/3.74 F3.5, f/4.76 F5.0, f/5.72 F5.6; half way, the narrower: 13.5 thirds F5.0,
// and 17.496 F8.0, an OM-1's screen: half a third is 43 of the APEX x 256 units, not 42.7), never wider than the
// lens's widest at the step, whose own value it shows then (f/5.19 where the widest is 5.1: F5.1, not F5.0; f/5.30 at
// the widest 5.3: F5.3). Compared as the firmware's APEX x 256 (src/lab/lenses.mjs apexOf).
const NOMINAL = [1, 1.1, 1.2, 1.4, 1.6, 1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22, 25, 29, 32];
export function cameraFnumber(N, widest = null) {
  const av = Math.round(512 * Math.log2(N)), k = Math.floor((av + 43) * 3 / 256);
  if (widest !== null && k * 256 / 3 < Math.round(512 * Math.log2(widest))) return widest;
  return NOMINAL[k] ?? Number((2 ** (k / 6)).toPrecision(2));
}
// the aperture in use as the camera's screen shows it in auto (the camera's plan), the exposure's own elsewhere
export const apInUse = (sc) => `f/${fnum(sc.exposure.mode === 'auto' ? cameraFnumber(sc.exposure.aperture, sc.lens.max_aperture) : sc.exposure.aperture)}`;
// the aperture asked for as the page shows it, with the focal length it was asked at where the lens's widest varies
// with the focal length ("f/4.7 at 28 mm"): the value the camera keeps, which the zoom does not move
export const apLabel = (m, n, at) => `f/${fnum(n)}` + (m && at != null && new Set(m.wide).size > 1 ? ` at ${Math.round(at)} mm` : '');
// The aperture part of the panel from the scene the server reports (src/lab/scene.mjs sceneReport). Without a lens
// asked for, the scene's own aperture on the page's stops, in either mode. With one, in auto, the
// scene's exposure is the camera's (its plan, S-EXPOSE, whatever the camera's mode: P, A, S, M, iAUTO...), so the
// control mirrors it as the Shutter control does: off on its 'auto' entry, the output the f-number in use, the one the
// camera's screen shows (the scene's own aperture, not used then, would differ from it: f/5 on the panel, F5.6 on the
// camera after a lens change). In manual, the value asked for (the mount's, else the scene's), the menu at the step and
// the label "f/4.7 at 28 mm"; the aperture in use, which follows the focal length, is the read-out's.
export const AP_AUTO = [['auto', '']], AP_FREE = STOPS.map((n) => [`f/${n}`, n]);
export function sceneAperture(sc) {
  const m = sc.lens.mount ?? null;
  if (!m) return { value: sc.lens.aperture, disabled: false, list: AP_FREE, text: `f/${sc.lens.aperture}` };
  if (sc.exposure.mode === 'auto') return { value: '', disabled: true, list: AP_AUTO, text: `auto ${apInUse(sc)}` };
  const value = m.set_aperture ?? sc.lens.aperture;
  return { value, disabled: false, list: apMenu(sc.lens.max_aperture, value, !!m.est?.[m.zoom.indexOf(m.step_mm)]), text: apLabel(m, value, m.set_focal_mm) };
}
// The aperture part before a scene, by the page's exposure mode. Auto: off on its 'auto' entry (the camera's f-number
// comes with the scene's report). Manual: until the menu is used (picked) the scene's default as the scene will take
// it, held to the widest at focal_mm and asked there (no higher for having been shown at a longer focal length); once
// used, the value and where it was asked kept whatever the focal length
export function apBeforeScene(m, focal_mm, value, picked, at, mode = 'manual') {
  if (mode === 'auto') return { value: '', disabled: true, at, list: AP_AUTO, text: 'auto' };
  const z = nearestStep(m, focal_mm), widest = m.wide[z];
  const cur = picked ? value : Math.min(m.narrow, Math.max(AP_DEFAULT, widest)), where = picked ? at : focal_mm;
  return { value: cur, disabled: false, at: where, list: apMenu(widest, cur, !!m.est?.[z]), text: apLabel(m, cur, where) };
}

// The pixel of the camera's monitor, [w, h] pixels (the model document's panel; E143's without one), under a pointer event
// on the canvas's box r, whatever size the page draws it at; outside the box, the nearest one at the edge (a drag goes on
// there). The lab refuses a touch off the panel (src/lab/play.mjs touch)
export function panelPixel(r, { clientX, clientY }, [w, h] = [900, 600]) {
  const at = (v, size, n) => Math.max(0, Math.min(n - 1, Math.round(v / size * n)));
  return { x: at(clientX - r.left, r.width, w), y: at(clientY - r.top, r.height, h) };
}

export function createPlayerUI(host) {
  let CONTROLS = [], BYID = {}, KEYMAP = {}, STATUS = {}, stopped = false, frameSeq = 0, statusSeq = 0;
  const cv = $('cv'), g = host.canvasOpts ? cv.getContext('2d', host.canvasOpts) : cv.getContext('2d');

  async function api(path, body) {
    const r = await host.api(path, body);
    if (!r.ok && r.status !== 204) throw new Error(path + ' ' + r.status);
    return r;
  }

  // Every input is its own request, so two in flight together can reach the server in either order: each carries this
  // page's id and its place in the page's order (cseq), and the page's own timestamp (t_client, ms), which the server's
  // touch timing (H-TOUCHGAP) uses inside one contact and between taps.
  const CLIENT = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  let cseq = 0;
  // Before there is a session (host.startsLater: the browser player's page before its start) no input is taken: none is
  // sent, which would use up a place in the page's order (cseq), and the page says so. The scene set then is kept for the
  // start (sceneOut)
  const NO_SESSION = 'no session yet', noSession = () => !!host.startsLater && STATUS.phase === undefined;
  const stopsIt = (inp) => { const why = interlacedStop(inp, STATUS); if (why === null) return null; note(`not sent: ${why}`); if (inp.type === 'scene') { $('sc-lv').value = '0'; $('sc-lv').parentElement.querySelector('output').textContent = 'off'; } return why; };
  function send(inp) {
    if (stopped) return;
    if (noSession()) { note(`${inp.type}: ${NO_SESSION}`); return; }
    if (stopsIt(inp) !== null) return;
    const body = Object.assign({}, inp, { client: CLIENT, cseq: ++cseq, t_client: performance.now() });
    api('/api/input', body).catch((e) => { if (!stopped) note(`not taken: ${JSON.stringify(withoutPixels(inp))}: ${e.message}`); });
    logEvent('→ ' + JSON.stringify(withoutPixels(inp)));
  }
  // send, then the input's result (?sync=1): {record, error, ...}, or null when no answer came (the session stopped)
  async function sendWait(inp) {
    if (stopped) return null;
    if (noSession()) return { error: NO_SESSION };
    const why = stopsIt(inp);
    if (why !== null) return { record: null, error: why };
    const body = Object.assign({}, inp, { client: CLIENT, cseq: ++cseq, t_client: performance.now() });
    logEvent('→ ' + JSON.stringify(withoutPixels(inp)));
    try { return (await (await api('/api/input?sync=1', body)).json()).result; } catch (e) { return null; }
  }

  // ---- keyboard -------------------------------------------------------------------------------------------------------
  const CODE = { BracketLeft: '[', BracketRight: ']', Comma: ',', Period: '.', Backslash: '\\' };
  const SHIFTABLE = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'T', 'Home', 'End', 'PageUp', 'PageDown']);
  function keyName(e) {
    let k = e.code;
    if (k.startsWith('Key')) k = k.slice(3);
    else if (k.startsWith('Digit')) k = k.slice(5);
    else if (CODE[k]) k = CODE[k];
    if (e.shiftKey && SHIFTABLE.has(k)) k = 'Shift+' + k;
    return k;
  }
  const DIALKEYS = { '[': ['main', -1], ']': ['main', 1], ',': ['sub', -1], '.': ['sub', 1] };
  const held = new Set();
  const sentDown = new Set();
  function control(id, action) {
    const c = BYID[id];
    if (!c) return;
    if (c.status === 'not-wired') { note(c.name + ': not wired — ' + c.reason); return; }
    if (c.kind === 'power') {
      if (action !== 'down') return;
      const value = powerPress(STATUS);
      if (value === 0) latch.releaseAll();      // (their ups go first: an off that keeps the session, by the USB cable, has the keys released)
      send({ type: 'control', op: 'power', value });
      return;
    }
    if (c.kind === 'modedial') return;
    if (action === 'down') { sentDown.add(id); send({ type: 'key', id, action }); return; }
    if (sentDown.delete(id)) send({ type: 'key', id, action: 'up' });   // a switch's release is ignored by the server
  }
  function updateHoldUI() {
    const ids = latch.latchedIds();
    document.querySelectorAll('[data-ctl], [data-fw]').forEach((b) => {
      const id = b.dataset.ctl || b.dataset.fw;
      const on = latch.isLatched(id);
      if (!on && b.classList.contains('latched')) b.classList.remove('down');      // (resetLocal sends no up)
      b.classList.toggle('latched', on);
      if (on) b.classList.add('down');
    });
    const btn = $('holdmode'), st = $('holdstatus');
    if (!btn) return;
    btn.classList.toggle('armed', latch.isArmed() && ids.length === 0);
    btn.classList.toggle('active', ids.length > 0);
    if (ids.length > 0) {
      const names = ids.map((id) => BYID[id]?.label || BYID[id]?.name || id).join(', ');
      btn.textContent = `Release held (${names})`;
      if (st) st.textContent = `holding ${names} — turn Main/Sub dial, then click to release`;
    } else if (latch.isArmed()) {
      btn.textContent = 'Cancel hold';
      if (st) st.textContent = 'click a button (e.g. Fn2) to hold it down';
    } else {
      btn.textContent = 'Hold button';
      if (st) st.textContent = '';
    }
  }
  const latch = createHoldLatch({
    getControl: (id) => BYID[id],
    onDown: (id) => { press(id, true); control(id, 'down'); },
    onUp: (id) => { press(id, false); control(id, 'up'); },
    onNote: (msg) => note(msg),
    onUpdate: updateHoldUI,
  });
  // The focus: where it came from (createFocusOrigin), whether a menu is open (a browser without :open: never), and giving
  // it up, which a press on the monitor or on a camera button does (their pointerdown is prevented, and with it the
  // browser's own move of the focus off a slider)
  const focusOrigin = createFocusOrigin();
  addEventListener('pointerdown', () => focusOrigin.pointerdown(), true);
  addEventListener('keydown', () => focusOrigin.keydown(), true);
  addEventListener('focusin', (e) => focusOrigin.focusin(e.target));
  const menuOpen = (el) => { try { return el.matches(':open'); } catch (_) { return false; } };
  const dropFocus = () => { const el = document.activeElement; if (el && el !== document.body) el.blur(); };
  addEventListener('keydown', (e) => {
    const kind = focusKind(e.target), k = keyName(e), at = { kind, byKey: focusOrigin.byKey(), open: kind === 'select' && menuOpen(e.target) };
    if (kind === 'text' || at.open) return;
    if (e.code === 'Escape' && (latch.isArmed() || latch.latchedIds().length > 0)) { e.preventDefault(); latch.releaseAll(); return; }
    if (e.ctrlKey || e.metaKey) return;
    if (keyOwner(at, k) === 'page') { if (e.repeat && k === 'Enter') e.preventDefault(); return; }   // (Enter held down clicks a button again and again)
    if (k === 'Escape' && kind) { dropFocus(); return; }       // the keyboard's way back to the camera's keys
    if (DIALKEYS[k]) { e.preventDefault(); if (!e.repeat) send({ type: 'dial', id: DIALKEYS[k][0], detents: DIALKEYS[k][1] }); return; }
    if (k === 'PageUp' || k === 'PageDown') { e.preventDefault(); if (!e.repeat) modeStep(k === 'PageUp' ? 1 : -1); return; }
    const id = KEYMAP[k];
    if (!id) return;
    e.preventDefault();
    if (e.repeat || held.has(k)) return;
    if (latch.isLatched(id)) { latch.unlatch(id, true); return; }
    held.add(k);
    press(id, true);
    control(id, 'down');
  });
  addEventListener('keyup', (e) => {
    const k = keyName(e);
    const plain = k.startsWith('Shift+') ? k.slice(6) : k;
    for (const kk of [k, plain, 'Shift+' + plain]) {
      if (held.has(kk)) {
        held.delete(kk);
        const id = KEYMAP[kk];
        if (id) { e.preventDefault(); latch.unlatch(id, false); press(id, false); control(id, 'up'); }
      }
    }
  });
  addEventListener('blur', () => { focusOrigin.leave(); letGoAll(); });
  function letGoAll() {
    for (const k of held) { const id = KEYMAP[k]; if (id && !latch.isLatched(id)) { press(id, false); control(id, 'up'); } }
    held.clear();
    for (const f of heldPointers.values()) f({});
    heldPointers.clear();
  }
  function press(id, on) {
    const active = on || latch.isLatched(id);
    document.querySelectorAll(`[data-ctl="${id}"], [data-fw="${id}"]`).forEach((b) => b.classList.toggle('down', active));
  }
  function modeStep(d) { send({ type: 'switch', id: 'mode_dial', step: d }); }   // relative: the server adds it to the position it has
  function modePick(k) { if (k !== STATUS.mode_dial) send({ type: 'switch', id: 'mode_dial', value: k }); }   // absolute

  // The mode dial from the status: its positions (mode_dial_positions: each one's code, the firmware's name of it and the
  // label shown, "position k" for a code the build does not name) round the ring in entry order, the current one lit
  // and named in the middle. Which way round they lie on the body, and whether its dial turns past its ends, the
  // firmware does not tell: the steps wrap, as the server's do.
  let modeKey = null;
  function showModeDial(s) {
    const ps = s.mode_dial_positions || [], k = s.mode_dial ?? 0, dial = $('mode');
    const key = ps.map((p) => p.label).join('|');
    if (key !== modeKey) {
      modeKey = key;
      dial.querySelectorAll('.pos').forEach((b) => b.remove());
      ps.forEach((p, i) => {
        const a = 2 * Math.PI * i / ps.length, b = document.createElement('button');
        b.className = 'pos'; b.dataset.pos = String(i);
        b.style.left = `${50 + 37 * Math.sin(a)}%`; b.style.top = `${50 - 37 * Math.cos(a)}%`;
        b.textContent = p.name === null ? String(i) : p.label;
        b.title = `Mode dial position ${i}: ${p.label}` + (p.name === null ? (p.code === null ? ' (not in the dial table)' : ` (code ${p.code}, which this firmware does not name)`) : ` (the firmware's MODEDIAL_${p.name}, code ${p.code})`);
        b.setAttribute('aria-label', `mode dial: ${p.label}`);
        b.addEventListener('click', () => modePick(i));
        dial.appendChild(b);
      });
    }
    const p = ps[k], label = p ? p.label : ps.length ? `position ${k}` : '–';           // (no session: no positions)
    $('modeval').textContent = label;
    $('modeval').classList.toggle('long', label.length > 3);
    dial.querySelectorAll('.pos').forEach((b) => { const on = +b.dataset.pos === k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  }

  // the mouse wheel over el turns the dial which(event) names (createWheel)
  function wheelDial(el, which) {
    const turn = createWheel();
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const id = which(e), detents = turn(e, id);
      if (detents) send({ type: 'dial', id, detents });
    }, { passive: false });
  }

  // a finger or a pen drawn over the dial el turns it (createDialDrag); a mouse has its wheel
  function dragDial(el, id) {
    const drag = createDialDrag();
    let pointer = null;
    el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' || pointer !== null) return; pointer = e.pointerId; drag.start(e.clientX, e.clientY); });
    addEventListener('pointermove', (e) => { if (e.pointerId !== pointer) return; const detents = drag.move(e.clientX, e.clientY); if (detents) send({ type: 'dial', id, detents }); });
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (e.pointerId === pointer) { pointer = null; drag.end(); } });
    el.addEventListener('click', (e) => { if (e.detail !== 0 && e.pointerType !== 'mouse' && drag.dragged()) e.stopPropagation(); }, true);
  }

  // ---- buttons ----------------------------------------------------------------------------------------------------------
  function wireButtons() {
    if (BYID.exp?.label && $('lbl-isoexp')) $('lbl-isoexp').textContent = `${BYID.iso?.label || 'ISO'} / ${BYID.exp.label}`;
    document.querySelectorAll('[data-ctl]').forEach((b) => {
      const c = BYID[b.dataset.ctl];
      if (!c) return;
      b.hidden = !!c.zoom || (!!c.bodyswitch && c.status === 'not-wired');   // (a built-in lens's zoom keys: the zoom control's W and T; a strobe the body lacks)
      if (c.label) b.textContent = c.label;
      b.classList.add(c.status === 'wired' ? 'wired' : c.status === 'decoded' ? 'decoded' : 'none');
      const holdHint = isHoldableControl(c) ? ' — Shift+click or right-click to hold down' : '';
      b.title = `${c.name} [${c.key || 'click'}] — ${c.status}${c.reason ? ': ' + c.reason : ''}${c.note ? ' (' + c.note + ')' : ''}${holdHint}`;
      b.setAttribute('aria-label', c.kind === 'power' ? c.name : buttonLabel(c.name, b.textContent.trim()));   // (power: ON and OFF are its aria-pressed)
      if (c.key && c.key.length <= 9 && !b.querySelector('kbd')) { const k = document.createElement('kbd'); k.textContent = c.key.replace('Arrow', '').replace('Shift+', '⇧'); b.appendChild(k); }
      holdButton(b, c.id);
    });
    if ($('holdmode')) $('holdmode').onclick = () => latch.toggleButton();
    document.querySelectorAll('[data-dial]').forEach((d) => {
      d.querySelectorAll('button').forEach((b) => {
        b.setAttribute('aria-label', `${d.dataset.dial} dial ${+b.dataset.d > 0 ? 'next' : 'previous'}`);
        b.addEventListener('click', () => send({ type: 'dial', id: d.dataset.dial, detents: +b.dataset.d }));
      });
      wheelDial(d, () => d.dataset.dial);
      dragDial(d, d.dataset.dial);
    });
    document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => modeStep(+b.dataset.mode)));
  }

  function capture(el, e) { try { el.setPointerCapture(e.pointerId); } catch (_) { /* a synthetic pointer (selftest) */ } }
  // A pressed page button is released by its pointer's up or cancel wherever the pointer is then (window, capture phase):
  // pointer capture sends it to the button, and the window listener also catches a pointer released off the button
  // when capture is not available, so no 'down' is left without its 'up'. Shift+click, right-click or "Hold button"
  // latches holdable keys down across pointerup so dials can be turned while the key stays held.
  const heldPointers = new Map();     // pointerId -> release
  // A click no pointer made (detail 0: Enter or Space on the focused button, a screen reader, voice control,
  // element.click()) has no pointerdown: it is a press of PULSE ms, one at a time.
  const PULSE = 150;
  function clickPulse(b, down, up) {
    let on = false;
    b.addEventListener('click', (e) => {
      if (e.detail !== 0 || on || down(e) === false) return;
      on = true;
      setTimeout(() => { on = false; up(); }, PULSE);
    });
  }
  function holdButton(b, id) {
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    clickPulse(b, (e) => {
      if (latch.pointerDown(id, { shiftKey: e.shiftKey }) === 'handled') return false;
      press(id, true); control(id, 'down');
    }, () => { if (!latch.isLatched(id)) { press(id, false); control(id, 'up'); } });
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); dropFocus();
      const mode = latch.pointerDown(id, { shiftKey: !!e.shiftKey, button: e.button ?? 0 });
      if (mode === 'handled') return;
      capture(b, e);
      if (heldPointers.has(e.pointerId)) return;
      b.classList.add('down'); control(id, 'down');
      heldPointers.set(e.pointerId, () => { if (!latch.isLatched(id)) { b.classList.remove('down'); control(id, 'up'); } });
    });
  }
  function releasePointer(e) { const f = heldPointers.get(e.pointerId); if (f) { heldPointers.delete(e.pointerId); f(e); } }
  addEventListener('pointerup', releasePointer, true);
  addEventListener('pointercancel', releasePointer, true);

  // ---- touch on the monitor --------------------------------------------------------------------------------------------
  // One contact at a time, as the panel's model has it: the pointer that started it (touchId) until its up or cancel; a
  // second finger meanwhile is not sent
  let touchId = null, lastMove = 0;
  const pos = (e) => panelPixel(cv.getBoundingClientRect(), e, host.getModel?.()?.panel ?? undefined);
  cv.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.ctrlKey) return;             // a finger or the left button; Ctrl+click is macOS's right click
    if (touchId !== null) { e.preventDefault(); return; }
    dropFocus();
    if (STATUS.device !== 'tft') { note('touch: the touch panel is the rear monitor; the page sends touches while the TFT is shown'); return; }
    e.preventDefault(); capture(cv, e); touchId = e.pointerId; send({ type: 'touch', action: 'down', ...pos(e) });
  });
  cv.addEventListener('pointermove', (e) => {
    if (e.pointerId !== touchId) return; const t = performance.now(); if (t - lastMove < 30) return; lastMove = t;
    send({ type: 'touch', action: 'move', ...pos(e) });
  });
  const tup = (e) => { if (e.pointerId !== touchId) return; touchId = null; send({ type: 'touch', action: 'up', ...pos(e) }); };
  cv.addEventListener('pointerup', tup); cv.addEventListener('pointercancel', tup);
  wheelDial($('screen'), (e) => (e.shiftKey ? 'sub' : 'main'));

  // ---- frames and status (long polls) ---------------------------------------------------------------------------------
  async function frames() {
    while (!stopped) {
      try {
        const r = await api('/api/frame?after=' + frameSeq);
        if (r.status === 204) continue;
        frameSeq = +r.headers.get('X-Frame-Seq');
        const dev = r.headers.get('X-Device');
        $('screen').classList.toggle('evf', dev === 'evf');
        await host.drawFrame(r, { cv, g, seq: frameSeq, dev });
        $('poster').style.display = 'none';
        hdmiPoll();
      } catch (e) { await gone(); }
    }
  }
  async function statusLoop() {
    while (!stopped) {
      try {
        const r = await api('/api/status?after=' + statusSeq);
        const s = await r.json(); statusSeq = s.seq || statusSeq; STATUS = s; showStatus(s);
      } catch (e) { await gone(); }
    }
  }

  // ---- sound (GET /api/audio long poll; src/lab/audio.mjs) -----------------------------------------------------------
  // The lab's sound (S-SHUTTERSND's clicks at a release; PCM the firmware makes, once the lab runs its sound) played with
  // WebAudio, each event at its lab time from the first event of a run, SND_LEAD ahead of the context's clock. A page may
  // start sound only after a gesture: the context starts at the first key or pointer press on the page; Sound mutes it.
  // The poll runs only while the context plays (from the newest event then, after=-1): a page with no sound holds no
  // third long poll (two tabs' status, frame and audio polls would take a browser's six connections to the server).
  const SND = { ctx: null, muted: false, seq: -1, lab0: null, t0: 0, ends: new Map(), polling: false }, SND_LEAD = 0.15;
  const sndOn = () => !stopped && !SND.muted && SND.ctx !== null && SND.ctx.state === 'running';
  function sndResume() {
    if (SND.muted) return;
    if (!SND.ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      try { SND.ctx = new C(); } catch (e) { return; }
    }
    if (SND.ctx.state === 'suspended') SND.ctx.resume().then(sound, () => {}); else sound();
  }
  addEventListener('pointerdown', sndResume, true);
  addEventListener('keydown', sndResume, true);
  $('sound').onclick = () => {
    SND.muted = !SND.muted;
    $('sound').textContent = SND.muted ? 'Sound off' : 'Sound on';
    if (SND.muted) SND.ctx?.suspend().catch(() => {}); else sndResume();
  };
  // one event: its 16-bit samples (interleaved by channel) at its lab time; a run starts again where an event would be
  // late or more than 2 s ahead, and a block that starts where its source's previous one ended in lab time (a stream)
  // plays right after that one
  function sndPlay(e, pcm) {
    const c = SND.ctx;
    if (!sndOn()) return;
    const buf = c.createBuffer(e.channels, e.frames, e.rate);
    for (let ch = 0; ch < e.channels; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < e.frames; i++) d[i] = pcm[i * e.channels + ch] / 32768; }
    const now = c.currentTime;
    let at = SND.lab0 === null ? -1 : SND.t0 + (e.t_lab_ns - SND.lab0) / 1e9;
    if (at < now + 0.01 || at > now + 2) { SND.lab0 = e.t_lab_ns; SND.t0 = at = now + SND_LEAD; }
    const prev = SND.ends.get(e.source), lab_end = e.t_lab_ns + Math.round(e.frames / e.rate * 1e9);
    if (prev && Math.abs(e.t_lab_ns - prev[0]) < 1e6 && prev[1] > now) at = prev[1];
    SND.ends.set(e.source, [lab_end, at + e.frames / e.rate]);
    const s = c.createBufferSource();
    s.buffer = buf; s.connect(c.destination); s.start(at);
  }
  async function sound() {
    if (SND.polling || !sndOn()) return;
    SND.polling = true;
    SND.seq = -1;
    while (sndOn()) {
      try {
        const r = await api('/api/audio?after=' + SND.seq), d = await r.json();
        for (const [e, pcm] of host.audioEvents(r, d)) sndPlay(e, pcm);
        SND.seq = d.seq;
      } catch (e) { await new Promise((r) => setTimeout(r, 1000)); }
    }
    SND.polling = false;
  }

  let failures = 0;
  async function gone() {
    failures += 1;
    if (failures > 3 && !(host.isSwitching && host.isSwitching())) {
      stopped = true;
      showStatus({ phase: 'stopped' });
      $('ovl').textContent = host.goneText;
      $('screen').classList.add('show-ovl');
      return;
    }
    await new Promise((r) => setTimeout(r, 500));
  }

  let lastLogged = 0, lastInputError = null;
  function showStatus(s) {
    failures = 0;
    host.onStatus(s);
    const ph = $('phase'); ph.textContent = s.phase; ph.className = 'phase ' + s.phase;
    $('status').classList.toggle('busy', s.phase === 'busy' || s.phase === 'waiting-gui' || s.phase === 'starting');
    $('s-gui').textContent = s.gui ? `${s.gui} ${s.gui_name}` : '–';
    $('s-screen').textContent = s.screen || '–';
    $('s-panel').textContent = s.panel ?? '–';
    $('s-dev').textContent = s.device || '–';
    $('s-layout').textContent = s.layout ? `byte ${s.layout.layout}, connect ${s.layout.connect}` : '–';
    $('s-a15').textContent = $('s-a15').title = s.a15 && s.a15.text ? s.a15.text + (s.a15_frames ? ` (${s.a15_frames} frames)` : '') : '';
    // a patch overlay (--patch, src/fw/patch.mjs): the firmware is not the stock release, so the line stays on screen
    $('s-patch').textContent = $('s-patch').title = s.patch ? patchText(s.patch) : '';
    $('s-lab').textContent = s.lab_ns != null ? (s.lab_ns / 1e9).toFixed(2) + ' s' : '–';
    $('s-pace').textContent = s.pace != null ? s.pace + (s.idle === 'off' ? ' (paused)' : '') : (s.idle === 'off' ? 'paused' : '–');
    $('s-lat').textContent = s.last && s.last.latency_ms != null ? s.last.latency_ms + ' ms' : '–';
    const rec = s.last && s.last.record;
    if (rec) {
      const ui = (rec.uiin || []).map((u) => `${u.code} ${u.ev || ''}`).join(', ');
      $('s-last').textContent = `${rec.token}${ui ? ' · UI_IN ' + ui : ''}${rec.messages && rec.messages.length ? ' · GUI ' + rec.messages.join(' ') : ''}` +
        (rec.switch && rec.switch.reopens ? ` · screen re-opened, lost ${rec.switch.reopens}` : '');
    }
    if (s.input_error && s.input_error !== lastInputError) note('refused: ' + s.input_error);
    lastInputError = s.input_error;
    for (const e of s.log_tail || []) {
      if (e.idx > lastLogged && e.record) { lastLogged = e.idx; logRecord(e.record); }
    }
    showModeDial(s);
    if (s.bits) $('monstate').textContent = `monitor bit ${s.bits.monitor}, rotate ${s.bits.rotate}, lever ${s.bits.lever}` +
      (s.tp_mask != null ? ` · touch gestures the GUI enabled: ${(s.tp_gestures || []).join(' ') || 'none'} (0x${s.tp_mask.toString(16)})` +
        ((s.tp_mask & 16) ? '' : ' — set when the shooting screen was built on the EVF; it is rebuilt on the next switch back or MENU twice') : '');
    $('powerbtn').textContent = leverOff(s) ? 'OFF' : 'ON';
    $('powerbtn').setAttribute('aria-pressed', String(!leverOff(s)));
    $('pause').textContent = s.idle === 'off' ? 'Resume time' : 'Pause time';
    $('eyecup').textContent = s.device === 'evf' ? 'EVF (shown)' : 'EVF';
    // the eye, not the display: the menu may be the monitor's with the eye at the finder, and a click then takes it away
    document.querySelectorAll('[data-ctl="eye"]').forEach((b) => b.classList.toggle('on', s.asked === 'evf'));
    document.querySelectorAll('[data-ctl="strobe"]').forEach((b) => { b.classList.toggle('on', s.bits?.strobe === 1); b.setAttribute('aria-pressed', String(s.bits?.strobe === 1)); });
    const ov = $('ovl'), mod = host.getModel ? host.getModel() : null;
    if (s.phase === 'starting' || s.phase === 'off' || s.phase === 'stopped' || s.phase === 'error') { latch.resetLocal(); sentDown.clear(); }
    if (s.phase === 'starting') { ov.textContent = 'starting the lab… (3-5 s)'; $('screen').classList.add('show-ovl'); }
    else if (s.phase === 'off') { ov.textContent = `${s.slept ? `the camera switched itself off (H-SLEEP)\nafter ${s.slept.after_s} s without a key, its Sleep setting\npress a key or the power button to wake it` : s.own_off ? `${s.own_off.text} (H-POWER)\npress O or the power button to start a new session` : 'power off (H-POWER)\npress O or the power button to start a new session'}${s.settings_not_saved ? `\n${s.settings_not_saved}` : ''}`; $('screen').classList.add('show-ovl'); }
    else if (s.phase === 'stopped') { $('screen').classList.add('show-ovl'); }
    else if (s.phase === 'error') { ov.textContent = `lab error on ${mod ? mod.label : 'this model'}: its session stopped (see below)\nRestart starts a new session; the model menu above switches to another body`; $('screen').classList.add('show-ovl'); }
    else $('screen').classList.remove('show-ovl');
    const eb = $('errbox');
    if (s.error && s.phase === 'error') eb.innerHTML = `<div class="err">${esc([memoryText(s.error.message), s.error.message].filter(Boolean).join('\n\n'))}\n\n${esc(s.error.stderr_tail || '')}</div>`;
    else if (s.frame_error) eb.innerHTML = `<div class="note">frame not updated: ${esc(s.frame_error)}</div>`;
    else if (s.update) eb.innerHTML = `<div class="note">firmware update: ${esc(s.update.text)}</div>`;
    else eb.innerHTML = '';
    if (s.dropped && Object.keys(s.dropped).length) $('s-last').title = 'dropped: ' + JSON.stringify(s.dropped);
    showScene(s.scene, s.lens_mount ?? picked);
    soundSync(s);
    flashSync(s);
    showSubject(s);
    showPorts(s);
    showStandIns(s);
  }
  // the status's patch: the overlay's summary (src/fw/patch.mjs patchLine's wording)
  function patchText(p) {
    const blocks = p.blocks.map((b) => `${b.block} block sha256 ${b.sha256.slice(0, 16)} (stock ${b.stock_sha256.slice(0, 16)})`).join(', ');
    const not = (p.not_applied ?? []).map((x) => `${x.field} (${x.why})`).join(', ');
    return `patched firmware, not stock: ${p.applied} patch${p.applied === 1 ? '' : 'es'} (${p.bytes} bytes changed) from ${p.files.join(', ')}; ${blocks}${not ? `; not applied: ${not}` : ''}`;
  }
  function note(t) { $('s-last').textContent = t; logEvent('! ' + t); }

  // ---- S-SCENE controls ------------------------------------------------------------------------------------------------
  const ISOS = [64, 100, 200, 400, 800, 1600, 3200, 6400, 12800, 25600];
  const focusOf = (v) => +(0.25 * Math.pow(4000, v / 100)).toPrecision(3);          // the slider: 0.25 m .. 1 km, logarithmic
  const sliderOf = (m) => Math.round(100 * Math.log(m / 0.25) / Math.log(4000));
  const opt = (el, items) => { el.innerHTML = items.map(([l, v]) => `<option value="${v}">${l}</option>`).join(''); };
  opt($('sc-ap'), AP_FREE); $('sc-ap').value = String(AP_DEFAULT);
  opt($('sc-sh'), SHUTTERS); $('sc-sh').value = String(1 / 125);
  opt($('sc-iso'), ISOS.map((n) => [String(n), n])); $('sc-iso').value = '200';
  for (const id of ['sc-sh', 'sc-iso']) $(id).insertAdjacentHTML('afterbegin', '<option value="" disabled>auto</option>');   // shown while the mode is auto
  let sceneTimer = null, scenePending = {};
  // The scene set on the page before its first session runs (host.startsLater), in order: sendEarlyScene sends it then.
  // null: changes go out at once. One control moved again takes the place of its last change. A zoom lever's press is not
  // kept, it moves nothing without a session
  let early = host.startsLater ? [] : null;
  function sceneOut({ zoom_drive, ...rest }) {
    if (early === null) { send({ type: 'scene', change: zoom_drive === undefined ? rest : { ...rest, zoom_drive } }); return; }
    const keys = (c) => Object.keys(c).join();
    if (!keys(rest)) return;
    if (early.length && keys(early.at(-1)) === keys(rest)) early.pop();
    early.push(rest);
  }
  const sceneWait = (change) => (early === null ? sendWait({ type: 'scene', change }) : { error: NO_SESSION });
  function sceneSend(change, now) {
    Object.assign(scenePending, change);
    clearTimeout(sceneTimer);
    sceneTimer = setTimeout(() => { const c = scenePending; scenePending = {}; sceneTimer = null; sceneOut(c); }, now ? 0 : 150);
  }
  let picked = null;                   // (previewLens)
  let MOUNT = null, mountKey = null;   // (the lens on the mount: focalShow below)
  // before a scene: where the aperture was asked (apAt) and whether the menu was used (apPicked; apBeforeScene)
  let apAt = null, apPicked = false;
  function sceneWire(id, field, conv, show) {
    const el = $(id), out = el.parentElement.querySelector('output');
    const upd = (now) => { const v = conv(el.value); if (out) out.textContent = show ? show(v) : v; if (field) sceneSend({ [field]: v }, now); };
    el.addEventListener('input', () => upd(false));
    el.addEventListener('change', () => upd(true));
    if (out) out.textContent = show ? show(conv(el.value)) : conv(el.value);
  }
  sceneWire('sc-lv', 'liveview', (v) => v === '1', (v) => (v ? 'on' : 'off'));
  sceneWire('sc-preset', null, (v) => v, () => '');
  // The user's own picture: PHOTO is the last one the lab reported, by which the menu's entry asks for it again
  let PHOTO = null;
  // Its pixels over a load of the page (a lens change, the start options): the new session does not have them
  // (src/lab/scenephoto.mjs) and sessionStorage does not take their size, so carryPhoto leaves them in this browser's
  // Cache under PHOTO_CARRY. Every load takes them out and deletes them; restoreScene gives them to the session
  const PHOTO_CARRY = 'om-emu-photo-carry';
  let photoSent = null;                                 // the last picture this page gave the lab, as it was sent
  const photoCarried = (async () => {
    try {
      const r = await (await caches.open(PHOTO_CARRY)).match('/photo'), photo = r ? await r.json() : null;
      await caches.delete(PHOTO_CARRY);
      return photo;
    } catch (_) { return null; }                        // (no Cache: the grey card, and sceneSync's note)
  })();
  const samePhoto = (doc, photo) => !!photo?.file_sha256 && doc?.file_sha256 === photo.file_sha256 && doc.w === photo.w && doc.h === photo.h;
  async function carryPhoto() {
    await photoCarried;
    if (!samePhoto(STATUS.scene?.photo, photoSent)) return;
    try { await (await caches.open(PHOTO_CARRY)).put('/photo', new Response(JSON.stringify(photoSent))); } catch (_) { /* as above */ }
  }
  const photoNote = (t) => { $('sc-photonote').textContent = t; };
  $('sc-preset').addEventListener('change', () => {
    const v = $('sc-preset').value;
    delete scenePending.preset; delete scenePending.photo;
    if (v !== 'photo' || PHOTO) sceneSend(v === 'photo' ? { photo: photoRef(PHOTO) } : { preset: v }, true);
  });
  // A file the browser decodes (its Exif orientation applied), on white where it is transparent, scaled to PHOTO_SIDE; the
  // live view is turned on with it. The file's own digest lets a --replay be given the file (crypto.subtle: https and
  // localhost)
  async function scenePicture(file) {
    photoNote(`${file.name}: reading it…`);
    let bmp;
    try { bmp = await createImageBitmap(file); } catch (e) { photoNote(`${file.name}: not a picture this browser decodes`); return; }
    const [w, h] = photoSize(bmp.width, bmp.height), c = document.createElement('canvas'), from = `${bmp.width} x ${bmp.height}`;
    c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
    x.imageSmoothingQuality = 'high';
    x.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const photo = { w, h, rgb: rgbBase64(x.getImageData(0, 0, w, h).data) };
    if (globalThis.crypto?.subtle) photo.file_sha256 = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))].map((b) => b.toString(16).padStart(2, '0')).join('');
    const r = await sceneWait({ photo, liveview: true });
    if (r && !r.error) { photoSent = photo; markSync(STATUS.scene); }      // (its status came before the answer)
    photoNote(!r ? `${file.name}: no session took it` : r.error ? `${file.name}: ${r.error}` : `${file.name}: ${from}${from === `${w} x ${h}` ? '' : `, scaled to ${w} x ${h}`}`);
  }
  $('sc-photo').onclick = () => $('sc-photofile').click();
  $('sc-photofile').addEventListener('change', () => { const f = $('sc-photofile').files[0]; $('sc-photofile').value = ''; if (f) scenePicture(f); });
  // a picture dropped on this panel is the scene's; any other file goes on to the page (index.html: the firmware's)
  const dragsImage = (e) => [...(e.dataTransfer?.items ?? [])].some((i) => i.kind === 'file' && i.type.startsWith('image/'));
  $('scene').addEventListener('dragover', (e) => {
    if (!dragsImage(e)) return;
    e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'copy';
    document.body.classList.remove('dropping');
  });
  $('scene').addEventListener('drop', (e) => {
    const f = [...(e.dataTransfer?.files ?? [])].find((q) => q.type.startsWith('image/'));
    if (!f) return;
    e.preventDefault(); e.stopPropagation();
    document.body.classList.remove('dropping');
    scenePicture(f);
  });
  sceneWire('sc-ev', 'ev', Number, (v) => `EV ${v}`);
  // The focal length has two controls, the scene panel's and the zoom control above the camera: a move of either shows on
  // both at once. While one is dragged, and until the server reports the focal length asked for (or FOCAL_WAIT ms went
  // by: a request it did not take), the status does not move them: a status sent before the change would pull them back
  const FOCALS = ['sc-focal', 'lens-zoom'], FOCAL_WAIT = 2000;
  let focalDrag = false, focalWant = null;
  function focalBusy(sc) {
    if (focalDrag) return true;
    if (focalWant && (sc?.lens.focal_mm === focalWant.mm || performance.now() - focalWant.t > FOCAL_WAIT)) focalWant = null;
    return focalWant !== null;
  }
  for (const id of FOCALS) {
    sceneWire(id, 'focal_mm', (v) => focalOf(MOUNT, Number(v)), (v) => `${v} mm`);         // (the mounted lens's range and step: focalShow)
    const moved = () => { const mm = focalOf(MOUNT, Number($(id).value)); focalWant = { mm, t: performance.now() }; focalShow(MOUNT, mm); };
    $(id).addEventListener('input', moved); $(id).addEventListener('change', moved);
    $(id).addEventListener('pointerdown', () => { focalDrag = true; });
  }
  // let go, the zoom control gives the focus back: the page leaves the keys to a focused control, so the camera's
  // keyboard shortcuts would stop after every zoom (moved from the keyboard, it keeps the focus)
  const focalDrop = () => { if (focalDrag) { focalDrag = false; $('lens-zoom').blur(); } };
  addEventListener('pointerup', focalDrop); addEventListener('pointercancel', focalDrop); addEventListener('blur', focalDrop);
  // A power zoom's lever: held, the server's S-ZOOMDRV moves the focal length and the status moves the sliders. It is let
  // go as a camera button is (releasePointer; the window's blur). What a slider still had to send goes with it, not after
  // it: a focal length set by hand stops the motor. On a built-in lens they are the camera's zoom keys (BODY_CONTROLS zoom)
  const zoomKey = (dir) => (MOUNT?.builtin ? Object.values(BYID).find((c) => c.zoom === dir)?.id : undefined);
  const lever = (dir, on) => { const id = zoomKey(dir); if (id) control(id, on ? 'down' : 'up'); else sceneSend({ zoom_drive: on ? dir : 0 }, true); };
  document.querySelectorAll('[data-zoom]').forEach((b) => {
    const dir = Number(b.dataset.zoom);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    clickPulse(b, () => { focalWant = null; b.classList.add('down'); lever(dir, true); }, () => { b.classList.remove('down'); lever(dir, false); });
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); dropFocus();
      if ((e.button ?? 0) !== 0 || heldPointers.has(e.pointerId)) return;
      capture(b, e);
      focalWant = null;
      b.classList.add('down'); lever(dir, true);
      heldPointers.set(e.pointerId, () => { b.classList.remove('down'); lever(dir, false); });
    });
  });
  sceneWire('sc-ap', 'aperture', Number, (v) => apLabel(MOUNT, v, apAt = Number($('sc-focal').value)));
  $('sc-ap').addEventListener('change', () => { apPicked = true; });
  sceneWire('sc-focus', 'focus_m', (v) => focusOf(Number(v)), (v) => `${v} m`);
  sceneWire('sc-mode', 'mode', (v) => v, () => '');
  sceneWire('sc-sh', 'shutter_s', Number, shutterText);
  sceneWire('sc-iso', 'iso', Number, (v) => `ISO ${v}`);
  sceneWire('sc-meter', 'meter', (v) => v, () => '');
  sceneWire('sc-noise', 'noise', (v) => v, () => '');
  sceneWire('sc-hot', 'hot_pixels', (v) => v, () => '');
  sceneWire('sc-comp', 'comp_ev', Number, (v) => `${v > 0 ? '+' : ''}${v} EV`);
  for (const ax of ['x', 'y']) {
    const el = $(`sc-af${ax}`), out = el.parentElement.querySelector('output');
    const upd = (now) => { out.textContent = el.value; sceneSend({ af_point: [Number($('sc-afx').value), Number($('sc-afy').value)] }, now); };
    el.addEventListener('input', () => upd(false)); el.addEventListener('change', () => upd(true));
    out.textContent = el.value;
  }
  // A subject to add (src/lab/scenesubjects.mjs): its distance (the slider's lowest step: as far as shows it well), place
  // and speed; and in the user's own picture, a box drawn on a small copy of it. The copy is made of the pixels this page
  // sent (photoSent): without them there is none
  const subDepth = (v) => (Number(v) < 0 ? null : focusOf(Number(v)));
  for (const [id, show] of [['sc-subm', (v) => (subDepth(v) === null ? 'to fit' : `${subDepth(v)} m`)], ['sc-subx', String], ['sc-suby', String], ['sc-subs', (v) => `${v} m/s`]]) sceneWire(id, null, (v) => v, show);
  const subjectSend = async (subject) => {
    const r = await sceneWait({ subject });
    $('sc-subnote').textContent = r ? r.error ?? '' : 'no session took it';
  };
  $('sc-subadd').onclick = () => {
    const depth_m = subDepth($('sc-subm').value);
    subjectSend({ kind: $('sc-sub').value, ...(depth_m === null ? {} : { depth_m }), at: [Number($('sc-subx').value), Number($('sc-suby').value)], speed: Number($('sc-subs').value) });
  };
  $('sc-subnone').onclick = () => subjectSend(null);
  let markPhoto = null, markCopy = null, markId = null, markFrom = null, markTo = null, marks = [];
  function markDraw() {
    const c = $('sc-mark'), x = c.getContext('2d'), box = ([u0, v0, u1, v1], colour) => { x.strokeStyle = colour; x.strokeRect(u0 * c.width, v0 * c.height, (u1 - u0) * c.width, (v1 - v0) * c.height); };
    x.drawImage(markCopy, 0, 0, c.width, c.height);
    x.lineWidth = 2;
    for (const m of marks) box(m.box, '#fff');
    if (markFrom) box([...markFrom, ...markTo], '#fc0');
  }
  function markSync(sc) {
    const mine = samePhoto(sc?.photo, photoSent);
    $('sc-markbox').hidden = !mine;
    $('sc-subnone').disabled = !sc?.layers.some((l) => l.subject || l.marks?.length);
    if (!mine) return;
    const now = sc.layers[0].marks ?? [];
    if (markPhoto === photoSent && JSON.stringify(now) === JSON.stringify(marks)) return;
    marks = now;
    if (markPhoto !== photoSent) {
      markPhoto = photoSent;
      const { w, h, rgb } = photoSent, bin = atob(rgb), px = new ImageData(w, h);
      for (let i = 0, o = 0; i < bin.length; o++) px.data[o] = o % 4 === 3 ? 255 : bin.charCodeAt(i++);
      px.data[4 * w * h - 1] = 255;                                                // (the last pixel's opacity, after the last byte)
      markCopy = document.createElement('canvas');
      markCopy.width = w; markCopy.height = h;
      markCopy.getContext('2d').putImageData(px, 0, 0);
      const k = 360 / Math.max(w, h), c = $('sc-mark');
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    }
    markDraw();
  }
  const markAt = (e) => { const r = $('sc-mark').getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height].map((v) => +Math.min(1, Math.max(0, v)).toFixed(3)); };
  $('sc-mark').addEventListener('pointerdown', (e) => { e.preventDefault(); if (markFrom && e.pointerId !== markId) return; markId = e.pointerId; markFrom = markTo = markAt(e); capture($('sc-mark'), e); });      // (one pointer draws: markId)
  $('sc-mark').addEventListener('pointermove', (e) => { if (markFrom && e.pointerId === markId) { markTo = markAt(e); markDraw(); } });
  $('sc-mark').addEventListener('pointercancel', (e) => { if (e.pointerId !== markId) return; markFrom = null; markDraw(); });
  $('sc-mark').addEventListener('pointerup', (e) => {
    if (!markFrom || e.pointerId !== markId) return;
    const a = markFrom, b = markAt(e), box = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
    markFrom = null;
    markDraw();
    if (box[2] - box[0] > 0.01 && box[3] - box[1] > 0.01) subjectSend({ kind: $('sc-sub').value, box });       // (a click draws none)
  });
  // the sound input (S-SOUNDIN): a tone and its level on each channel; the slider's lowest step is a silent channel. A
  // level alone, with the tone off, sends nothing
  const soundDb = (v) => (Number(v) < -60 ? null : Number(v)), soundText = (db) => (db === null ? 'off' : `${db} dB`);
  const soundSend = () => send({ type: 'sound', source: $('sn-tone').value === '' ? null : { tone: Number($('sn-tone').value), level: [soundDb($('sn-left').value), soundDb($('sn-right').value)] } });
  $('sn-tone').addEventListener('change', soundSend);
  for (const id of ['sn-left', 'sn-right']) {
    const el = $(id), out = el.parentElement.querySelector('output'), show = () => { out.textContent = soundText(soundDb(el.value)); };
    el.addEventListener('input', show);
    el.addEventListener('change', () => { show(); if ($('sn-tone').value !== '') soundSend(); });
    show();
  }
  // the controls follow the source the server reports when that changes (another page, a new session: silent), and are off
  // in a session that has no use for them (no audio hardware, and no movie that takes them). A tone the menu does not have shows as none chosen
  let soundKey = 'null';
  function soundSync(s) {
    for (const id of ['sn-tone', 'sn-left', 'sn-right']) $(id).disabled = !s.audio && !s.movie_sound;
    const src = (s.audio?.sound_in ?? s.movie_sound)?.source ?? null, key = JSON.stringify(src);
    if (key === soundKey) return;
    soundKey = key;
    $('sn-tone').value = src ? String(src.tone[0]) : '';
    if (src) [['sn-left', 0], ['sn-right', 1]].forEach(([id, ch]) => { $(id).value = String(src.level[ch] ?? -61); $(id).parentElement.querySelector('output').textContent = soundText(src.level[ch]); });
  }
  // the flash on the hot shoe (S-SHOEFLASH): the mode of its switch, or none; off in a session whose camera polls no shoe.
  // The menu follows the flash the server reports when that changes, as the sound's controls do
  $('fl-mode').addEventListener('change', () => send({ type: 'flash', flash: $('fl-mode').value === '' ? null : { mode: $('fl-mode').value } }));
  let flashKey = '';
  function flashSync(s) {
    $('fl-mode').disabled = !(s.stand_ins ?? []).includes('S-HOTSHOE');
    const mode = s.flash?.mode ?? '';
    if (mode === flashKey) return;
    flashKey = mode;
    $('fl-mode').value = mode;
  }
  // The slider a pointer holds, until its change event, which comes with the pointer's up: a status does not move it
  // (Safari gives a clicked slider no focus)
  let dragged = null;
  const letGo = () => setTimeout(() => { dragged = null; });
  addEventListener('pointerdown', (e) => { dragged = e.target; }, true);
  addEventListener('pointerup', letGo, true); addEventListener('pointercancel', letGo, true); addEventListener('blur', letGo);
  // (the names say whether the sliders are these layers'; their values follow the scene as sceneSync's do)
  let sceneLayersKey = '';
  function sceneLayers(layers) {
    const key = layers.map((l) => l.name).join();
    if (key === sceneLayersKey) {
      for (const el of $('sc-layers').querySelectorAll('input')) if (el !== document.activeElement && el !== dragged) {
        const v = layers[el.dataset.li][el.dataset.lf];
        el.value = String(el.dataset.lf === 'depth_m' ? sliderOf(v) : v);
        el.parentElement.querySelector('output').textContent = v;
      }
      return;
    }
    sceneLayersKey = key;
    $('sc-layers').innerHTML = layers.map((l, i) => `<label><span>${esc(l.name)} m</span><input type="range" min="0" max="100" step="1" value="${sliderOf(l.depth_m)}" data-li="${i}" data-lf="depth_m"><output>${l.depth_m}</output></label>` +
      `<label><span>${esc(l.name)} m/s</span><input type="range" min="-10" max="10" step="0.1" value="${l.speed}" data-li="${i}" data-lf="speed"><output>${l.speed}</output></label>`).join('');
    $('sc-layers').querySelectorAll('input').forEach((el) => {
      const out = el.parentElement.querySelector('output');
      const upd = () => {
        const v = el.dataset.lf === 'depth_m' ? focusOf(Number(el.value)) : Number(el.value);
        out.textContent = v;
        send({ type: 'scene', change: { layer: { index: Number(el.dataset.li), [el.dataset.lf]: v } } });
      };
      el.addEventListener('change', upd);
      el.addEventListener('input', () => { out.textContent = el.dataset.lf === 'depth_m' ? focusOf(Number(el.value)) : el.value; });
    });
  }
  // the controls follow the scene the server reports (S1 moves the focus), except the one being used and while a change
  // is on its way
  function sceneSync(sc) {
    if ((sceneTimer !== null && Object.keys(scenePending).length) || early?.length) return;      // (early: they show what the start will send)
    const put = (id, v, text, disabled) => {
      const el = $(id); if (document.activeElement === el) return;
      el.value = String(v); if (disabled !== undefined) el.disabled = disabled;
      const o = el.parentElement.querySelector('output'); if (o) o.textContent = text;
    };
    const noLive = interlacedStop({ type: 'scene', change: { liveview: true } }, STATUS) !== null;
    if (noLive && !sc?.liveview && $('sc-lv').value === '1') $('sc-lv').blur();      // (refused by the session: not on, also while the menu has the focus)
    put('sc-lv', sc?.liveview ? '1' : '0', sc?.liveview ? 'on' : 'off', noLive);   // a new session (restart) has no scene
    if (!sc) return;
    if (sc.photo && sc.photo.sha256 !== PHOTO?.sha256) {
      PHOTO = sc.photo;
      $('sc-preset').querySelector('option[value="photo"]').disabled = false;
    }
    if (sc.photo?.missing) photoNote('this session does not have your picture (a new player started): choose the file again; a grey card with a cross stands in its place');
    put('sc-preset', sc.preset, '');
    put('sc-ev', sc.ev, `EV ${sc.ev}`);
    // the aperture as asked for and where (the camera keeps it; the aperture in use, the camera's display, is below)
    const ap = sceneAperture(sc);
    apOptions(ap.list);
    put('sc-ap', ap.value, ap.text, ap.disabled);
    $('sc-apnote').hidden = !ap.disabled;
    put('sc-focus', sliderOf(sc.lens.focus_m), `${sc.lens.focus_m} m`);
    put('sc-afx', sc.af_point[0], sc.af_point[0]);
    put('sc-afy', sc.af_point[1], sc.af_point[1]);
    put('sc-mode', sc.exposure.mode, '');
    const sh = shutterSync(sc.exposure, SHUTTERS.map(([, v]) => v));
    put('sc-sh', sh.value, sh.text, sh.disabled);
    const iso = isoSync(sc.exposure);
    put('sc-iso', iso.value, iso.text, iso.disabled);
    put('sc-meter', sc.meter ?? 'ev', '');
    put('sc-noise', sc.exposure.noise ?? 'on', '');
    put('sc-hot', sc.hot_pixels ? 'on' : 'off', '');
    put('sc-comp', sc.exposure.comp_ev, `${sc.exposure.comp_ev > 0 ? '+' : ''}${sc.exposure.comp_ev} EV`);
  }
  // The focal length on its two controls (zoomControl), and the lens's line under the scene panel's (lensText), shown from
  // the start so that nothing moves when a scene starts. A new lens gives both controls its range, and the zoom control
  // its ends: the value the browser holds to the range is shown with it, never the text of a value the new range left
  // out (the slider showed "25 mm" at the 150-600's 150 mm)
  function focalShow(m, focal_mm) {
    const z = zoomControl(m, focal_mm), key = JSON.stringify([m?.key ?? null, m?.zoom ?? null]);
    if (key !== mountKey) {
      mountKey = key;
      for (const id of FOCALS) { $(id).step = z.step; $(id).min = String(z.min); $(id).max = String(z.max); }
      $('lens-zoom').disabled = z.disabled;
      $('lens-tag').textContent = z.tag;
      $('zoom-w').hidden = $('zoom-t').hidden = !z.lever;
      $('lensbar').title = z.title;
      ['lens-wide', 'lens-tele'].forEach((id, i) => { $(id).innerHTML = z.ends[i] ? `${esc(z.ends[i].focal)}<b>${esc(z.ends[i].aperture)}</b>` : ''; });
    }
    for (const id of FOCALS) { $(id).value = String(z.value); $(id).parentElement.querySelector('output').textContent = z.text; }
    $('sc-lens').hidden = !m;
    if (m) $('sc-lens').textContent = lensText(m, z.value);
  }
  focalShow(null, Number($('sc-focal').value));
  let apKey = JSON.stringify(AP_FREE);
  function apOptions(list) {
    const key = JSON.stringify(list);
    if (key === apKey) return;
    apKey = key;
    opt($('sc-ap'), list);
  }
  // (sc-apnote, shown while the aperture control is off: how to choose the aperture on the camera)
  function showScene(sc, mount = null) {
    MOUNT = sc?.lens.mount ?? mount;
    if (!sc && !MOUNT) $('sc-apnote').hidden = true;
    if (!focalBusy(sc)) focalShow(MOUNT, sc ? sc.lens.focal_mm : focalBeforeScene(MOUNT, Number($('sc-focal').value)));
    if (!sc && MOUNT && document.activeElement !== $('sc-ap')) {      // before a scene: the menu as the lens allows it
      const ap = apBeforeScene(MOUNT, Number($('sc-focal').value), Number($('sc-ap').value), apPicked, apAt, $('sc-mode').value);
      apAt = ap.at;
      apOptions(ap.list);
      $('sc-ap').value = String(ap.value); $('sc-ap').disabled = ap.disabled; $('sc-apnote').hidden = !ap.disabled;
      $('sc-ap').parentElement.querySelector('output').textContent = ap.text;
    }
    markSync(sc);
    if (!sc) { sceneSync(null); $('sc-read').textContent = 'live view off: turn it on above (a scene input; it stays in the session log, --replay repeats it)'; return; }
    sceneSync(sc);
    sceneLayers(sc.layers);
    const e = sc.exposure;
    const caps = (sc.captures || []).map((c) => `#${c.n} ${shutterText(c.shutter_s)} f/${fnum(c.aperture)} ISO ${c.iso} (${c.ev_offset >= 0 ? '+' : ''}${c.ev_offset} EV) focus ${c.focus_m} m AF ${c.af}`).join('\n');
    $('sc-read').textContent = `live view ${sc.liveview ? 'on' : 'off'} · exposure in use ${shutterInUse(e)} ${apInUse(sc)} ${isoInUse(e)}` +
      ` (${e.ev_offset >= 0 ? '+' : ''}${e.ev_offset} EV against mid-grey${e.clipped ? ', ' + e.clipped + 'exposed' : ''}) · focus ${sc.lens.focus_m} m · AF ${sc.af} (S1)\n` +
      sc.layers.map((l) => `${l.name.padEnd(10)} ${String(l.depth_m).padStart(6)} m  ${String(l.speed).padStart(5)} m/s  circle of confusion ${(l.coc_mm * 1000).toFixed(0)} µm`).join('\n') +
      (caps ? `\ncaptures (S2):\n${caps}` : '') +
      ((sc.clips || []).length ? '\nclips (REC):\n' + sc.clips.map((c) => `#${c.n} ${c.end_ns === null ? 'recording since ' + (c.start_ns / 1e9).toFixed(2) + ' s lab time' : c.seconds + ' s'}`).join('\n') : '');
  }

  // ---- subject detection's frames (MDET's table, or S-SUBJECT's), read from the status --------------------------------
  const SUBJECT_KINDS = { 1: 'motorsports', 2: 'airplanes', 3: 'trains', 4: 'birds', 5: 'animals', 6: 'humans' };    // src/lab/subject.mjs KINDS
  // a setting id's name where the host has the firmware's names (the browser player: host.settingName, web/setnames.mjs)
  const nm1682 = () => { const n = host.settingName ? host.settingName(1682) : null; return n ? ` (${n})` : ''; };
  function showSubject(s) {
    const sub = s.camapp && s.camapp.subject;
    const src = sub && sub.source === 'mdet' ? "MDET's table" : 'S-SUBJECT';
    $('sc-subject').textContent = !sub ? 'subject frames: none in this session'
      : `subject frames (${src}): ${sub.frames}${sub.frames ? ` on the ${sub.device}, setting 1682${nm1682()} = ${sub.kind} (${SUBJECT_KINDS[sub.kind] || '?'})` : ' now'}`;
    if (s.scene?.photo && !s.scene.layers.some((l) => l.subject || l.marks?.length)) $('sc-subject').textContent += ` · no subject is marked in your picture${host.findsSubjects?.() ? ': the camera looks for them itself' : ''}`;
  }

  // ---- the card, the HDMI port and the session's options (GET /api/session, /api/card, /api/card/file, /api/card/image) --
  const UNPLUG_WHY = 'the cable comes out: the transmitter flags the change (A-HDMI-1) and the firmware reports the disconnect to UI_IN natively and goes back to the monitor (under control camapp 1 the HDMI output stays open)';
  const CARD_THUMBS = 24;             // thumbnails drawn per read of the card, the newest files first
  let PORTS = null, portsLive = false, portBusy = false;
  let SESSION = null, CARD = null, cardImages = null, cardReading = null, cardAgain = false;
  // a card's capacity from its sectors (the slot's), as 'N GiB' (sectors of 512 bytes)
  const cardGiB = (sectors) => `${+(sectors / 2097152).toFixed(2)} GiB`;
  const fmtBytes = (n) => (n == null ? '' : n >= 2 ** 20 ? (n / 2 ** 20).toFixed(1) + ' MiB' : n >= 1024 ? (n / 1024).toFixed(1) + ' KiB' : n + ' B');
  const isJpeg = (p) => /\.jpe?g$/i.test(p);
  const LIVE = new Set(['running', 'busy', 'waiting-gui']);
  async function loadSession() {
    try { SESSION = await (await api('/api/session')).json(); } catch (e) { SESSION = null; $('sess-line').textContent = 'the session options could not be read: ' + e.message; return; }
    showPorts(STATUS);
  }
  // The session line: what the session was started with, and whether the lab runs it (the stand-ins in use)
  function sessionText(d, s) {
    return formatSessionText(d, s, host.sessionHow);
  }
  function showPorts(s) {
    if (!SESSION) return;
    $('sess-line').textContent = sessionText(SESSION, s);
    // HDMI (the status's hdmi: the port as the lab sees it, only in a session started with it)
    const port = s.hdmi, plug = $('hdmi-plug'), un = $('hdmi-unplug');
    const mod = host.getModel ? host.getModel() : null;
    let text;
    if (SESSION.hdmi !== 'on') text = `no HDMI port in this session: ${host.hdmiHow}`;
    else if (!port) text = LIVE.has(s.phase) ? `no HDMI port on ${mod && mod.model ? mod.model : 'this body'} in the lab (src/fw/models.mjs hdmi)` : `no session (${s.phase})`;
    else text = `cable ${port.cable} · DDC reads ${port.ddc_reads} · the driver's EDID state ${port.edid_state}` + (port.open && port.cable === 'in' ? ` · the HDMI output open (format ${port.open.format}, ${port.open.vtotal} lines of ${port.open.line_ns} ns; S-OUTDEV)` : '') + (port.cable === 'in' ? ` · Unplug: ${UNPLUG_WHY}` : '');
    if (HDMI.why !== null) text += ` · no picture: ${HDMI.why}`;
    const cable = port && LIVE.has(s.phase) ? port.cable : null;
    const sink = $('hdmi-sink');                       // (the one plugged in while it is; else the choice for Plug in)
    const stops = cable === 'out' ? interlacedStop({ type: 'hdmi', action: 'plug', sink: sink.value }, s) : null;
    if (stops !== null) text = `${stops} · ${text}`;
    offer([['hdmi-plug', cable !== null && cable !== 'in' && stops === null], ['hdmi-unplug', cable === 'in']]);
    sink.disabled = cable !== 'out';
    if (cable === 'in' && [...sink.options].some((o) => o.value === (port.sink ?? '1080p60'))) sink.value = port.sink ?? '1080p60';
    plug.title = port ? 'S-HDMISINK: the display chosen, with the lab\'s EDID on the port; the firmware takes the hot-plug interrupt and reads the EDID over the DDC itself' : text;
    un.title = port ? UNPLUG_WHY : text;
    $('hdmi-state').textContent = text;
    showHdmi(s);
    // the tilt's range: with PER_ROTATE (rotate on) any attitude, else within 45 degrees (A-ACC-2)
    const rot = SESSION.rotate === 'on';
    $('tilt-roll').min = rot ? -180 : -45; $('tilt-roll').max = rot ? 180 : 45;
    $('tilt-pitch').min = rot ? -90 : -45; $('tilt-pitch').max = rot ? 90 : 45;
    showTilt(s);
    showPortRows(s);
    showCardButtons(s);
    // a new picture on the card (S-RECFILE): read it again while the panel is open
    const n = s.camapp ? s.camapp.card_images : null;
    if ($('cardpanel').open && n != null && n !== cardImages) { cardImages = n; cardRefresh(); }
  }
  // ---- the HDMI output's picture (GET /api/hdmi-frame), an element of its own under the HDMI row while the cable is in
  // and the output open. It is asked for one request at a time, only while it or the row is on the screen (seen; Chrome
  // tells once they are, IntersectionObserver) in a page that is shown, when hdmiDue says: after a frame, a status,
  // a scroll or a timer. A refusal takes the picture away and gives its reason in the row; the next poll asks again.
  const HDMI = { on: false, busy: false, run: 0, timer: null, seen: new Set(), sha: null, why: null, last: { at: null } };
  const hdmiWatch = new IntersectionObserver((es) => { for (const e of es) { if (e.isIntersecting) HDMI.seen.add(e.target); else HDMI.seen.delete(e.target); } hdmiPoll(); });
  hdmiWatch.observe($('hdmi-state').parentElement); hdmiWatch.observe($('hdmi-view'));
  document.addEventListener('visibilitychange', () => hdmiPoll());
  function showHdmi(s) {
    const on = hdmiShown(s.hdmi, LIVE.has(s.phase));
    if (on !== HDMI.on) {                         // the plug, the unplug, a session's end: what is in flight is not for it
      HDMI.on = on; HDMI.run += 1; HDMI.last = { at: null };
      const why = HDMI.why;
      HDMI.why = null;
      hdmiClear();
      if (why !== null) { showPorts(s); return; }  // (the row without the reason)
    }
    hdmiPoll();
  }
  // no picture: the element goes, and the focus with it to the panel's own line if the keyboard had it on a button there
  // (left to the browser it goes to the body, where the next Space is the shutter)
  function hdmiClear() {
    const view = $('hdmi-view'), cv = $('hdmi-canvas');
    HDMI.sha = null;
    if (view.contains(document.activeElement) && focusOrigin.byKey()) $('cardpanel').querySelector('summary').focus();
    view.hidden = true;
    cv.width = cv.height = 1;
    $('hdmi-caption').textContent = $('hdmi-saved').textContent = '';
    delete view.dataset.sha; delete view.dataset.labNs;
  }
  function hdmiPoll() {
    clearTimeout(HDMI.timer); HDMI.timer = null;
    if (!HDMI.on || HDMI.busy || stopped || document.hidden || !HDMI.seen.size) return;
    const wait = hdmiDue(HDMI.last, performance.now(), frameSeq, STATUS.lab_ns);
    if (wait === null) return;
    if (wait > 0) HDMI.timer = setTimeout(hdmiPoll, wait); else hdmiFrame();
  }
  async function hdmiFrame() {
    const run = HDMI.run, t0 = performance.now(), asked = { frame: frameSeq, lab_ns: STATUS.lab_ns };
    let why = null;
    HDMI.busy = true;
    try {
      const r = await host.cardApi('/api/hdmi-frame' + (HDMI.sha ? `?after=${HDMI.sha}` : ''));
      if (run === HDMI.run) {
        if (r.status === 200) {
          await host.drawCardImage(r, $('hdmi-canvas'));
          if (run === HDMI.run) HDMI.sha = r.headers.get('X-Frame-Sha');
        } else if (r.status !== 204) why = (await r.json()).error || `status ${r.status}`;
      }
      if (run === HDMI.run && why === null) {
        const view = $('hdmi-view'), cv = $('hdmi-canvas'), lab = r.headers.get('X-Lab-Ns');
        view.hidden = false;
        view.dataset.sha = HDMI.sha; view.dataset.labNs = lab;
        const used = STATUS.stand_ins || [];
        $('hdmi-caption').textContent = `${cv.width} x ${cv.height} at ${(lab / 1e9).toFixed(2)} s · ` + frameSource('hdmi', used.includes('S-SCENE'), used.includes('S-SATMAP'));
      }
    } catch (e) { why = e.message; }
    HDMI.busy = false;
    if (run === HDMI.run) {
      const now = performance.now(), had = HDMI.why;
      HDMI.last = { ...asked, at: now, took: now - t0 };
      HDMI.why = why;
      if (why !== null) hdmiClear();
      if (why !== had) { showPorts(STATUS); return; }
    }
    if (run !== HDMI.run) hdmiClear();             // (an answer drawn over the element emptied meanwhile)
    hdmiPoll();
  }
  $('hdmi-save').onclick = () => {
    const name = saveName('hdmi', host.getModel()?.model ?? 'camera', 'png'), cv = $('hdmi-canvas'), size = `${cv.width} x ${cv.height}`;
    cv.toBlob((b) => { if (b) download(b, name); $('hdmi-saved').textContent = b ? `Saved ${name}: ${size}` : 'the picture was not saved'; }, 'image/png');
  };
  $('hdmi-full').onclick = () => { $('hdmi-full').setAttribute('aria-pressed', String($('hdmi-view').classList.toggle('full'))); };
  // One row's buttons, [id, whether it can be pressed now]. Chrome moves the focus off a button that is disabled, to the
  // body, where the next Space is the shutter: with the focus from the keyboard, it goes to the row's other button, or
  // where that is off too (an input under way, no session) the button stays focusable, its presses ignored (onPress)
  function offer(row) {
    for (const [id, on] of row) if (on) { $(id).disabled = false; $(id).removeAttribute('aria-disabled'); }
    for (const [id, on] of row) {
      if (on) continue;
      const b = $(id), keep = b === document.activeElement && focusOrigin.byKey(), other = keep && row.find(([, x]) => x);
      if (keep && !other) { b.setAttribute('aria-disabled', 'true'); continue; }
      if (other) $(other[0]).focus();
      b.disabled = true;
      b.removeAttribute('aria-disabled');
    }
  }
  const onPress = (id, fn) => { $(id).onclick = () => { if ($(id).getAttribute('aria-disabled') !== 'true') fn(); }; };
  // the USB and second-slot rows; read when the panel opens, after their inputs, and again when a session starts to run
  // with the panel open (a restart starts with the cable out)
  function showPortRows(s) {
    // (with a USB host the status has the row's USB document, newer than the last read's: a key moves it on)
    const live = LIVE.has(s.phase), rows = portRows(PORTS && !PORTS.error && s.usb ? { ...PORTS, usb: s.usb } : PORTS, live, host.usbHow);
    if (live && !portsLive && $('cardpanel').open) portsRefresh();
    portsLive = live;
    offer([['usb-plug', rows.usb.plug && !portBusy], ['usb-unplug', rows.usb.unplug && !portBusy]]);
    offer([['card2-remove', rows.card2.remove && !portBusy], ['card2-insert', rows.card2.insert && !portBusy]]);
    $('card2-size').disabled = !rows.card2.size || portBusy;
    $('usb-state').textContent = rows.usb.text; $('card2-state').textContent = rows.card2.text;
    const b = batteryRow(PORTS, live), level = $('battery-level');
    $('battery-row').hidden = b.hidden; level.disabled = !b.use; $('battery-state').textContent = b.text;
    if (b.percent !== null && level !== dragged && !portBusy) { level.value = String(b.percent); $('battery-percent').textContent = `${b.percent} %`; }
    if (!b.hidden && b.percent === null) { level.value = '100'; $('battery-percent').textContent = ''; }
    // (a battery that runs down, and a charger, change by themselves: read again now and then while the panel is open)
    if (live && $('cardpanel').open && !portBusy && (PORTS?.battery?.rate || PORTS?.usb?.power) && performance.now() - portsAt > 5000) portsRefresh();
    showAdvanced();
  }
  // the lock switches and the Advanced part (advancedRows); their notes last until the next one's
  const SETTINGS_MAX = 2 << 20;        // (a camera's is 0.6 MB at most; docs/hle-gaps/4.7.md 4.7.67)
  let settingsNote = null, posNote = null;
  function showAdvanced() {
    if (!LIVE.has(STATUS.phase) && !portBusy) settingsNote = posNote = null;
    const { locks, settings, position } = advancedRows(PORTS, LIVE.has(STATUS.phase), CARD?.slot, portBusy);
    ['card', 'card2'].forEach((id, i) => { const l = locks[i], box = $(`${id}-lockbox`), el = $(`${id}-lock`); box.hidden = l.hidden; box.title = l.title; if (!portBusy) el.checked = l.on; el.disabled = !l.use; });
    for (const id of ['settings-save', 'settings-load']) $(id).disabled = !settings.use;
    $('settings-state').textContent = settingsNote ?? settings.text; $('settings-state').title = settings.why;
    for (const id of ['pos-lat', 'pos-lon', 'pos-set']) $(id).disabled = !position.use;
    $('pos-off').disabled = !position.on;
    $('pos-state').textContent = posNote ?? position.text; $('pos-state').title = position.why;
  }
  async function settingsFile(doing, fn) {
    portBusy = true; settingsNote = doing; showPortRows(STATUS);
    try { settingsNote = await fn(); } catch (e) { settingsNote = `not done: ${e.message}`; }
    portBusy = false;
    await portsRefresh();
  }
  let portsAt = 0;
  async function portsRefresh() {
    portsAt = performance.now();
    try {
      const r = await host.cardApi('/api/ports'), d = await r.json();
      PORTS = r.status === 200 ? d : { error: d.error || `status ${r.status}` };
    } catch (e) { PORTS = { error: e.message }; }
    showPortRows(STATUS);
  }
  async function portInput(inp) {
    portBusy = true; showPortRows(STATUS);
    const res = await sendWait(inp);
    portBusy = false;
    if (res && res.error) note('refused: ' + res.error);
    await portsRefresh();
  }
  function showCardButtons(s) {
    const slot = CARD && CARD.slot, live = LIVE.has(s.phase);
    offer([['card-remove', !!(slot && slot.session && slot.present && live)], ['card-insert', !!(slot && slot.session && !slot.present && live)]]);
    offer([['card-add', live && !cardBusy], ['card-zip', live && !cardBusy], ['card-save', live && !cardBusy]]);
    showAdvanced();
  }
  // GET /api/card: the card's document, then the list and the thumbnails; one read at a time (a call meanwhile reads
  // again after it)
  function cardRefresh() {
    if (cardReading) { cardAgain = true; return cardReading; }
    cardReading = (async () => {
      $('card-state').textContent = 'reading the card…';
      try {
        const r = await host.cardApi('/api/card'), d = await r.json();
        CARD = r.status === 200 ? d : { error: d.error || `status ${r.status}` };
      } catch (e) { CARD = { error: e.message }; }
      showCard();
    })().finally(() => { cardReading = null; if (cardAgain) { cardAgain = false; cardRefresh(); } });
    return cardReading;
  }
  function showCard() {
    const c = CARD, slot = c.slot, files = c.files || [];
    const where = !slot ? '' : (slot.present ? 'in the slot' : 'out of the slot') + (slot.locked ? ', write-protected' : '') +
      (!slot.session ? ' (no session: the kept card)' : slot.present ? (slot.mounted ? ', mounted by the firmware' : ', not mounted') : '');
    const vol = c.volume ? `${c.volume.type} "${c.volume.label}" · ${files.filter((f) => !f.dir).length} files` +
      (c.volume.free_bytes != null ? ` · ${fmtBytes(c.volume.free_bytes)} free (${c.volume.type === 'exFAT' ? 'the allocation bitmap' : 'FSInfo'})` : '') + (c.truncated ? ' · the list is cut' : '') : `not read: ${c.error}`;
    const size = slot && slot.sectors ? `a ${cardGiB(slot.sectors)} ${slot.kind} card` : '';
    $('card-state').textContent = [where, size, vol, slot && slot.file ? `kept in ${slot.file}` : ''].filter(Boolean).join(' · ');
    showCardButtons(STATUS);
    const rows = files.map((f, i) => `<tr><td>${!f.dir && isJpeg(f.path) ? `<canvas class="thumb" data-thumb="${i}" width="1" height="1"></canvas>` : ''}</td>` +
      `<td class="mono">${esc(f.path)}${f.dir ? '/' : ''}</td><td>${f.dir ? '' : fmtBytes(f.size)}</td><td class="mono">${esc(f.mtime || '')}</td>` +
      `<td>${f.dir ? '' : (isJpeg(f.path) ? `<button class="tb" data-view="${i}">View</button> ` : '') + `<button class="tb" data-get="${i}">Download</button>`}</td></tr>`).join('');
    $('card-files').innerHTML = !c.files ? '' : rows ? `<table><tr><th></th><th>File</th><th>Size</th><th>Date</th><th></th></tr>${rows}</table>` : '<p class="note">no files on the card</p>';
    $('card-files').querySelectorAll('[data-view]').forEach((b) => { b.onclick = () => cardView(files[+b.dataset.view].path); });
    $('card-files').querySelectorAll('[data-get]').forEach((b) => { b.onclick = () => cardDownload(files[+b.dataset.get].path); });
    cardThumbs(c);
  }
  // The thumbnails, one request at a time, the newest files first (the DCF numbers grow), while this read is shown
  async function cardThumbs(c) {
    const cells = [...$('card-files').querySelectorAll('[data-thumb]')].slice(-CARD_THUMBS).reverse();
    for (const thumb of cells) {
      if (CARD !== c) return;
      const f = c.files[+thumb.dataset.thumb];
      try {
        const r = await host.cardApi(`/api/card/image?path=${encodeURIComponent(f.path)}&max=96`);
        if (r.status === 200) await host.drawCardImage(r, thumb); else thumb.title = (await r.json()).error;
      } catch (e) { thumb.title = e.message; }
    }
  }
  async function cardView(path) {
    $('card-view').hidden = false;
    $('card-caption').textContent = `${path}: decoding…`;
    try {
      const r = await host.cardApi(`/api/card/image?path=${encodeURIComponent(path)}&max=1600`);
      if (r.status !== 200) { $('card-caption').textContent = `${path}: ${(await r.json()).error}`; return; }
      await host.drawCardImage(r, $('card-canvas'));
      $('card-caption').textContent = `${path}: ${r.headers.get('X-Image-Size')}, decoded by refs/jpeg.mjs (drawn at ${$('card-canvas').width} x ${$('card-canvas').height})`;
    } catch (e) { $('card-caption').textContent = `${path}: ${e.message}`; }
  }
  async function cardDownload(path) {
    try {
      const r = await host.cardApi(`/api/card/file?path=${encodeURIComponent(path)}`);
      if (r.status !== 200) { note(`card ${path}: ${(await r.json()).error}`); return; }
      download(await r.blob(), path.split('/').pop());
    } catch (e) { note(`card ${path}: ${e.message}`); }
  }
  // a blob to the browser's downloads
  function download(blob, name) {
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  // ---- the session and the screen as files (GET /api/session-log: made between the lab's steps, the session goes on)
  $('save-note').textContent = SAVE_NOTE;
  onPress('save-session', async () => {
    const say = (t) => { $('save-state').textContent = t; };
    offer([['save-session', false]]);
    say('saving the session…');
    try {
      const r = await host.api('/api/session-log'), blob = await r.blob(), d = JSON.parse(await blob.text());
      if (r.status !== 200) { say(`the session was not saved: ${d.error}`); return; }
      const name = saveName('session', d.model, 'json');
      download(blob, name);
      say(savedText(d, name));
    } catch (e) { say(`the session was not saved: ${e.message}`); } finally { offer([['save-session', true]]); }
  });
  $('save-screen').onclick = () => {
    if (!frameSeq) { $('save-state').textContent = 'no screen to save yet'; return; }
    const name = saveName('screen', host.getModel()?.model ?? 'camera', 'png');
    cv.toBlob((b) => { if (b) download(b, name); $('save-state').textContent = b ? `Saved ${name}: ${cv.width} x ${cv.height}` : 'the screen was not saved'; }, 'image/png');
  };
  // the card input (S-MEDIA), then the card read again; the lab's refusal (another body, a busy media layer) is noted
  async function cardInput(action) {
    offer([['card-remove', false], ['card-insert', false]]);
    const res = await sendWait({ type: 'card', action });
    if (res && res.error) note('refused: ' + res.error);
    await cardRefresh();
  }
  // The user's pictures on the running camera's card (web/addphotos.mjs, then POST /api/card/file: the lab takes the card
  // out, writes them under the next DCF names and puts it in again). A picture that is not one the camera shows is
  // converted first, and each file's line says what became of it. Parts of ADD_BYTES at most, each one card change
  const ADD_BYTES = 48 << 20, READ_MAX = 256 << 20;
  const NO_VIEW = 'In this session PLAY gives a picture\'s number and count, not the picture: this body\'s playback is not in the lab yet.';
  let cardBusy = false;               // pictures on their way to the card, or the card on its way to a file
  async function addPictures(files) {
    if (cardBusy || !files.length) return;
    const lines = [], show = (now) => { $('card-added').textContent = [...lines, now].filter(Boolean).join('\n'); };
    if (!LIVE.has(STATUS.phase)) { show('pictures can be added once the camera runs'); return; }
    cardBusy = true; showCardButtons(STATUS);
    let part = [], size = 0;
    const put = async () => {
      if (!part.length) return;
      const now = part; part = []; size = 0;
      show(`putting ${now.length} picture(s) on the card…`);
      let d;
      try {
        const r = await host.api('/api/card/file', { files: now.map(({ base64, date }) => ({ base64, ...(date ? { date } : {}) })) });
        d = await r.json();
      } catch (e) { d = { error: e.message }; }
      now.forEach((p, i) => lines.push(d.files ? `${p.name}: added as ${d.files[i].path}${p.converted ? `, converted to a JPEG of ${p.width} x ${p.height} (${p.converted})` : ''}` : `${p.name}: not added: ${d.error}`));
      if (d.files && !d.playback && !lines.includes(NO_VIEW)) lines.push(NO_VIEW);
      if (d.files && !d.inserted) lines.push('The card is out of the slot: Put in shows them to the camera.');
    };
    try {
      for (const file of files) {
        show(`reading ${file.name}…`);
        await sleep(20);                                  // the line drawn before the page is busy
        try {
          if (file.size > READ_MAX) throw new Error(`${file.name}: ${fmtBytes(file.size)}, more than a picture`);
          const p = await cardPicture(file.name, new Uint8Array(await file.arrayBuffer()), { modified: file.lastModified, draw: drawFile(file) });
          if (size + p.bytes.length > ADD_BYTES || part.length === 100) await put();
          part.push({ ...p, bytes: null, name: file.name, base64: await base64Of(p.bytes) }); size += p.bytes.length;
        } catch (e) { lines.push(`not added: ${e.message}`); }
      }
      await put();
    } finally { cardBusy = false; showCardButtons(STATUS); }
    show('');
    await cardRefresh();
  }
  const base64Of = (bytes) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => reject(r.error);
    r.readAsDataURL(new Blob([bytes]));
  });
  // the card to a file: work(say) returns the line to show at its end
  async function cardToFile(work) {
    if (cardBusy) return;
    const say = (t) => { $('card-added').textContent = t; };
    cardBusy = true; showCardButtons(STATUS);
    try { say(await work(say)); } catch (e) { say(`not saved: ${e.message}`); } finally { cardBusy = false; showCardButtons(STATUS); }
  }
  const modelCode = () => host.getModel()?.model ?? 'camera';
  // every file of the card in one zip, each read as Download reads it (a file past what that reads is named, not left out
  // without a word)
  onPress('card-zip', () => cardToFile(async (say) => {
    await cardRefresh();
    if (!CARD.files) return `not saved: the card is not read: ${CARD.error}`;
    const files = CARD.files.filter((f) => !f.dir), zip = new ZipWriter(), left = [];
    if (!files.length) return 'no files on the card';
    for (const [i, f] of files.entries()) {
      say(`reading ${f.path} (${i + 1} of ${files.length})…`);
      const r = await host.cardApi(`/api/card/file?path=${encodeURIComponent(f.path)}`);
      if (r.status !== 200) { left.push((await r.json()).error); continue; }
      zip.add(f.path, new Uint8Array(await (await r.blob()).arrayBuffer()), f.mtime);
    }
    if (CARD.truncated) left.push(`the card has more files than the ${CARD.files.length} the panel lists`);
    if (!zip.files) return `not saved: ${left.join('; ')}`;
    const name = saveName('card', modelCode(), 'zip'), n = zip.files, blob = new Blob(zip.end(), { type: 'application/zip' });
    download(blob, name);
    return [`Saved ${name}: ${n} file(s), ${fmtBytes(blob.size)}`, ...left.map((x) => `left out: ${x}`)].join('\n');
  }));
  // the whole card as a file the players and bin/card.mjs take (GET /api/card/save), asked for again while the camera
  // writes to it
  onPress('card-save', () => cardToFile(async (say) => {
    let r, c;
    for (let t0 = Date.now(); ;) {
      say('saving the card…');
      r = await host.cardApi('/api/card/save'); c = await r.json();
      if (r.status === 200) break;
      if (!c.busy || !LIVE.has(STATUS.phase) || Date.now() - t0 > 30000) return `not saved: ${c.error}`;
      say(`${c.error}: waiting…`);
      await sleep(500);
    }
    const parts = [];
    for (let at = 0; at < c.size; at += c.part) {
      say(`saving the card: ${fmtBytes(at)} of ${fmtBytes(c.size)}…`);
      r = await host.cardApi(`/api/card/save?id=${c.id}&at=${at}`);
      if (r.status !== 200) return `not saved: ${(await r.json()).error}`;
      parts.push(await r.blob());
    }
    const name = saveName('card', modelCode(), 'omsd'), blob = new Blob(parts);
    if (blob.size !== c.size) return `not saved: ${blob.size} of the card's ${c.size} bytes came`;
    download(blob, name);
    return `Saved ${name} (${fmtBytes(blob.size)}): the whole card. The browser player starts with it (Card file), and so does bin/play.mjs --card FILE.`;
  }));
  onPress('card-add', () => $('card-addfile').click());
  $('card-addfile').onchange = (e) => { const files = [...e.target.files]; e.target.value = ''; addPictures(files); };
  // files dropped anywhere on the page: never a navigation. A drop a part of the page has taken (preventDefault), and
  // index.html's before the start (the firmware: host.ownDrop), is theirs; so is one on a file input that takes files
  // (the start options' Patch file): the browser puts it there, unless the page prevents that
  const dropped = (e) => !e.defaultPrevented && !host.ownDrop?.() && !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  const onInput = (e) => { if (!e.target.closest?.('input[type=file]:not(:disabled)')) return false; document.body.classList.remove('dropping'); return true; };
  addEventListener('dragover', (e) => {
    if (!dropped(e) || onInput(e)) return;
    e.preventDefault();
    const on = LIVE.has(STATUS.phase) && !cardBusy;
    e.dataTransfer.dropEffect = on ? 'copy' : 'none';
    document.body.classList.toggle('dropping', on);
  });
  addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('dropping'); });
  addEventListener('drop', (e) => {
    if (!dropped(e) || onInput(e)) return;
    e.preventDefault();
    document.body.classList.remove('dropping');
    $('cardpanel').open = true;
    addPictures([...e.dataTransfer.files]);
  });
  $('hdmi-sink').addEventListener('change', () => showPorts(STATUS));
  onPress('hdmi-plug', () => send({ type: 'hdmi', action: 'plug', ...($('hdmi-sink').value !== '1080p60' ? { sink: $('hdmi-sink').value } : {}) }));
  onPress('hdmi-unplug', () => send({ type: 'hdmi', action: 'unplug' }));       // the transmitter's side A-HDMI-1
  onPress('usb-plug', () => portInput({ type: 'usb', action: 'plug' }));
  onPress('usb-unplug', () => portInput({ type: 'usb', action: 'unplug' }));
  $('battery-level').addEventListener('input', () => { $('battery-percent').textContent = `${$('battery-level').value} %`; });
  $('battery-level').addEventListener('change', () => portInput({ type: 'battery', percent: Number($('battery-level').value) }));
  onPress('card2-remove', () => portInput({ type: 'card', action: 'remove', slot: 2 }));
  onPress('card2-insert', () => portInput({ type: 'card', action: 'insert', slot: 2, ...(portRows(PORTS, true).card2.size ? { size: Number($('card2-size').value) } : {}) }));
  onPress('card-remove', () => cardInput('remove'));
  onPress('card-insert', () => cardInput('insert'));
  $('card-read').onclick = () => cardRefresh();
  $('card-lock').onchange = async (e) => {
    portBusy = true; showPortRows(STATUS);
    await cardInput(e.target.checked ? 'lock' : 'unlock');
    portBusy = false; showPortRows(STATUS);
  };
  $('card2-lock').onchange = (e) => portInput({ type: 'card', action: e.target.checked ? 'lock' : 'unlock', slot: 2 });
  // the camera's settings as a file (GET and POST /api/settings-text, H-SETTEXT): bytes, one a character both ways
  $('settings-save').onclick = () => settingsFile('saving the settings…', async () => {
    const r = await host.api('/api/settings-text'), d = await r.json();
    if (r.status !== 200) return `not saved: ${d.error}`;
    const name = saveName('settings', modelCode(), 'txt');
    download(new Blob([Uint8Array.from(d.text, (c) => c.charCodeAt(0))]), name);
    return `Saved ${name}: ${d.sections.reduce((t, x) => t + x.settings, 0)} settings, the custom modes' too.`;
  });
  $('settings-load').onclick = () => $('settings-file').click();
  $('settings-file').onchange = (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    settingsFile(`loading ${f.name}: this takes a while…`, async () => {
      if (f.size > SETTINGS_MAX) return `not loaded: ${f.name} is no settings file of a camera (${fmtBytes(f.size)})`;
      let text = '';
      for (const b of new Uint8Array(await f.arrayBuffer())) text += String.fromCharCode(b);
      const r = await host.api('/api/settings-text', { text }), d = await r.json();
      return r.status === 200 ? settingsLoaded(d, f.name) : `not loaded, and nothing was changed: ${d.error}`;
    });
  };
  // the position the phone app would give (S-PHONEPOS)
  $('pos-set').onclick = () => {
    const [lat, lon] = ['pos-lat', 'pos-lon'].map((id) => ($(id).value.trim() === '' || !$(id).checkValidity() ? NaN : Number($(id).value)));
    if (Number.isNaN(lat) || Number.isNaN(lon)) { posNote = 'a latitude from -90 to 90 and a longitude from -180 to 180, in degrees'; showAdvanced(); return; }
    posNote = null;
    portInput({ type: 'position', lat, lon });
  };
  $('pos-off').onclick = () => { posNote = null; portInput({ type: 'position', state: 'off' }); };
  // The tilt sliders show the camera's tilt, which the status gives while it is not level (a new session starts level),
  // but not under the pointer, nor before the answer to a tilt sent: a status from before it would pull them back
  const TILTS = ['tilt-roll', 'tilt-pitch'];
  let tilt = [0, 0], tiltsSent = 0;
  function showTilt(s) {
    if (tiltsSent || TILTS.some((id) => $(id) === dragged)) return;
    tilt = s.tilt ?? [0, 0];
    TILTS.forEach((id, i) => { $(id).value = String(tilt[i]); $(id + '-v').textContent = tilt[i] + '°'; });
  }
  TILTS.forEach((id, i) => {
    $(id).addEventListener('input', () => { $(id + '-v').textContent = $(id).value + '°'; });
    $(id).addEventListener('change', async () => {
      tilt = tilt.with(i, Number($(id).value));
      tiltsSent += 1;
      const res = await sendWait({ type: 'tilt', roll: tilt[0], pitch: tilt[1] });
      tiltsSent -= 1;
      if (!res || res.error) showTilt(STATUS);             // not taken: back to the camera's
    });
  });
  $('cardpanel').addEventListener('toggle', () => { if ($('cardpanel').open) { loadSession(); cardRefresh(); portsRefresh(); } });

  function logEvent(t) { const el = $('eventlog'); el.textContent = (t + '\n' + el.textContent).slice(0, 40000); }
  function logRecord(r) {
    const ui = (r.uiin || []).map((u) => `${u.code} ${u.ev || ''}`).join(', ');
    logEvent(`#${r.n} ${r.token}: ${r.state_before} -> ${r.state && r.state.gui} ${r.state && r.state.gui_name}` +
             `${ui ? ' | UI_IN ' + ui : ''}${r.indices && r.indices.length ? ' | sendEvent ' + r.indices.join(',') : ''}` +
             ` | ${r.engine_commands} engine cmds` +
             `${r.writes && r.writes.length ? ' | writes ' + JSON.stringify(r.writes) : ''}`);
    if (r.gestures || r.touch_posted || r.cafwd) {
      const el = $('touchlog');
      const gs = (r.gestures || []).map((x) => `${x.name}(${x.x},${x.y})`).join(' ');
      const tp = (r.touch_posted || []).map((x) => `${x.status}->${x.name}`).join(' ');
      const ca = (r.cafwd || []).map((x) => `the GUI's answer ${x.param} from ${x.caller}`).join(' ');
      el.textContent = (`#${r.n} ${r.token}: driver ${gs || '-'} | HFW ${(r.tp_status || []).join(',') || '-'} | GUI ${tp || '-'} | ${ca || ''}\n` + el.textContent).slice(0, 40000);
    }
  }

  // ---- tabs ----------------------------------------------------------------------------------------------------------
  $('tabs').addEventListener('click', (e) => {
    const t = e.target.dataset.tab; if (!t) return;
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('sel', b.dataset.tab === t));
    document.querySelectorAll('.tab').forEach((d) => d.classList.toggle('sel', d.id === 'tab-' + t));
  });
  function fill(controls, screens) {
    const rows = controls.filter((c) => !c.kind.startsWith('fw')).map((c) => {
      const evs = (c.ev || []).filter(Boolean).join(' / ');
      const ui = c.uiin ? `${c.uiin.group}.${c.uiin.byte}.${c.uiin.bit} <code>${c.uiin.code}</code> ${evs}`
        : c.inject ? `code entry <code>0x5014c12e(0x${c.inject[0].toString(16)}, ${c.inject[1]} / ${c.inject[2]})</code> ${evs}`
        : c.dial ? `counter writer <code>0x5014bae6(0x${c.dial[0].toString(16).padStart(8, '0')}, ±1)</code> ${evs}` : '–';
      const gui = c.gui.map((i, k) => i == null ? '' : `${['on', 'long', 'off'][k]} ${i} <code>${esc(c.gui_names[k])}</code>`).filter(Boolean).join('<br>');
      return `<tr><td><b>${esc(c.key)}</b></td><td>${esc(c.name)}</td><td class="st-${c.status}">${c.status}</td><td>${ui}</td><td>${gui || '–'}</td><td>${esc(c.reason || c.note || '')}</td></tr>`;
    }).join('');
    $('tab-keys').innerHTML = `<p class="note">Keys go through the firmware's own key decoder UI_IN (task 84) natively, and the firmware's camera application turns the decoded EV into the GUI's input itself. Dials: [ ] (main), , . (sub), mouse wheel; each detent goes through the firmware's counter writer and UI_IN's dial step. To hold a button while turning a dial (e.g. Fn2 + dial on the E-M5 II): hold its keyboard key, or Shift+click / right-click the button (or click "Hold button") to latch it down, turn the Main or Sub dial, then click it again or press Esc to release. A slider or a menu of the page that has the focus keeps the keys that move it (the arrows, Home, End, PageUp, PageDown) and leaves the rest to the camera; a press on the monitor or on a camera button gives those back too, and so does Esc. Tab goes through the page's buttons: on one reached that way Enter and Space press it (after a mouse click they stay OK and the shutter). Multi-selector: Shift + arrows, Shift + Home / PageUp / End / PageDown for the diagonals, Shift + Enter to press (the press and the directions go through UI_IN's joystick decoder; the camera application's own query names the direction). Mode dial: PageUp / PageDown (or the arrows under it) turn it one position, wrapping (whether the body's dial stops at its ends is not known); a click on a position turns it there. Each position's name is the firmware's (UI_IN's dial table and the build's names of its codes: S, M, B, C1..C4, Movie, P, A in entry order on the OM-1). The dial starts at P, the mode the camera starts in; turned, the camera application changes its mode (its settings and the shooting screen's mode: P, A, S, M, B, P with C1..C4, the movie screen).</p>
      <table><tr><th>Key</th><th>Control</th><th>Status</th><th>UI_IN (group.byte.bit, code, EV)</th><th>GUI (sendEvent index, message)</th><th>Note</th></tr>${rows}</table>`;
    const fw = fwKeyControls(controls);
    $('tab-fw').innerHTML = `<p class="note">Every other entry of UI_IN groups 0-4. Pressing one pushes its bit natively (group 4 through the firmware's own group-4 producer 0x5014d537); the decoded code shows in the status line. The CEC keys have a GUI message by name; the monitor joint 0x2403 and headphone jack 0x1711 switches go to one by explicit rows (the OM-1's sendEvent indices 208 and 209); LLPSW 0x121c and HDMI 0x0501 go through the switch table's pick (0x50424f9a, native; the OM-1's 66 / 67 and 121). Another body's indices can differ. The others (grey) are decoded only: no EV name, or no GUI message for it. The headphone jack 0x1711 and the microphone jack 0x1712 start empty; a press puts a plug in, the next takes it out. A key of the battery grip is not wired: the camera here has none.</p><div class="fw">` +
      fw.map((c) => `<button class="b ${c.status === 'wired' ? 'wired' : c.status === 'decoded' ? 'decoded' : 'none'}" data-fw="${c.id}" title="${esc((c.ev || []).join(' / '))}${c.status === 'not-wired' ? esc(' - not wired: ' + c.reason) : ''}">${c.uiin.group}.${c.uiin.byte}.${c.uiin.bit} ${c.uiin.code}<br><small>${esc(c.name.startsWith('raw key') ? (c.ev || []).filter(Boolean)[0] || '' : c.name)}</small></button>`).join('') + '</div>';
    document.querySelectorAll('[data-fw]').forEach((b) => {
      b.style.height = 'auto'; b.style.padding = '4px 10px'; b.style.borderRadius = '8px';
      holdButton(b, b.dataset.fw);
    });
    $('tab-screens').innerHTML = `<table><tr><th>Screen</th><th>GUI state / panel</th><th>How</th><th>Status</th></tr>
      <tr><td>Date prompt, shooting / standby info</td><td>0x0108 / 324, 10</td><td>start (the camera application takes the GUI to its screen), S1 or INFO</td><td>native; values from the native store; the shooting information from the application's state (S-RELSEQ, S-CARD, S-LENS stand in for the modules)</td></tr>
      <tr><td>Setup Menu, all tabs and pages, help, popups, sub-screens</td><td>0x0b02 / 329 …</td><td>MENU, keys, dials</td><td>native; the live view stops behind it (S-THROUGH); closing it skips the settings' flash save where no state is kept (S-SETSAVE); with S-NVRAM, the player's default, the firmware saves them, on some bodies only at the power lever's off</td></tr>
      <tr><td>Playback, no picture</td><td>0x0505 / 324</td><td>PLAY before any S2</td><td>native "No Picture"</td></tr>
      <tr><td>Super Control Panel and its cells' screens</td><td>0x0403 / 467 …</td><td>OK on the shooting screen, then arrows / dials / OK</td><td>native</td></tr>
      <tr><td>Focus confirmation, recording screen, rec view</td><td>0x0108</td><td>S1, REC (mode dial at Movie), S2</td><td>native (S-DISPFRAME runs CPU 3's DISP_FRAME; S-RECVIEW holds the capture's frame)</td></tr>
      <tr><td>Every screen above on the EVF</td><td>layout byte 2 (0 in menus)</td><td>LV (V), eye sensor (N), or --device evf</td><td>the GUI is told (H-CONNECT 131) and the application re-enters the screen (S-OUTDISP); the EVF's bottom bar and repaint are still wrong (docs/om1-shutter-spec.md section 7 item 56)</td></tr>
      <tr><td>Playback of the pictures taken</td><td>0x0508 / 0x050b</td><td>S2, then PLAY; left / right, INFO; PLAY or S1 back</td><td>native GUI; S-CARD keeps the images, S-PLAYSEQ finishes the play module's requests, S-PLAYCOMP answers for the play component, S-PLAYVIEW shows the image's file from the card, decoded by the lab</td></tr></table>`;
    $('tab-standins').innerHTML = '<table><tr><th>Label</th><th>In use</th><th>What and why</th></tr>' +
      Object.entries(screens.stand_ins).map(([k, v]) => `<tr><td><b>${k}</b></td><td class="inuse" data-si="${k}"></td><td>${esc(v)}</td></tr>`).join('') + '</table>';
    showStandIns(STATUS);
  }
  function showStandIns(s) {
    const used = new Set(s.stand_ins || []);
    document.querySelectorAll('[data-si]').forEach((td) => { td.textContent = used.has(td.dataset.si) ? 'yes' : ''; });
  }
  $('restart').onclick = () => { latch.resetLocal(); sentDown.clear(); send({ type: 'control', op: 'restart' }); };
  $('pause').onclick = () => send({ type: 'control', op: STATUS.idle === 'off' ? 'resume' : 'pause' });
  $('quit').onclick = () => { api('/api/quit', {}).catch(() => {}); };

  // ---- self-test (?selftest=1 under play.mjs --debug-api, result to /api/pagetest): drives this page's own handlers with synthetic events ----------
  async function until(pred, ms) { const t0 = performance.now(); while (performance.now() - t0 < ms) { if (pred()) return true; await sleep(50); } return false; }
  function key(code, type, shiftKey) { window.dispatchEvent(new KeyboardEvent(type, { code, key: code.replace('Key', '').toLowerCase(), shiftKey: !!shiftKey, bubbles: true })); }
  async function tap(code) { key(code, 'keydown'); await sleep(150); key(code, 'keyup'); }
  // What a pointer at a control's centre reaches (elementFromPoint, the control scrolled into view): the control itself
  // or its content, or whatever covers it. A click at the centre goes to that, so a covered control does not get it;
  // both are true when it reached the control.
  function hitsAtCentre(el) {
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { hit, own: !!hit && (hit === el || el.contains(hit)) };
  }
  function clickAtCentre(el) { const { hit, own } = hitsAtCentre(el); if (hit) hit.click(); return own; }
  // the mode dial shows the status's position by its name, lit on the ring
  const modeShown = () => {
    const p = (STATUS.mode_dial_positions || [])[STATUS.mode_dial], on = document.querySelector('#mode .pos.on');
    return !!p && $('modeval').textContent === p.label && !!on && +on.dataset.pos === STATUS.mode_dial;
  };
  // The mode dial with the mouse: the next and previous arrows and the position half way round, each clicked at its
  // centre; then every visible control of the camera is the one a click at its centre reaches. Returns the position
  // the dial is left at.
  async function modeDialSteps(step, nd) {
    const at = (k) => until(() => STATUS.mode_dial === k && STATUS.phase === 'running', 20000);
    const m1 = STATUS.mode_dial;
    step('mode dial: the name shown', modeShown(), { mode: m1, shown: $('modeval').textContent });
    const next = clickAtCentre(document.querySelector('[data-mode="+1"]'));
    step('mode dial: ▶ at its centre, the next position', next && await at((m1 + 1) % nd) && modeShown(), { hit: next, mode: STATUS.mode_dial, shown: $('modeval').textContent });
    const prev = clickAtCentre(document.querySelector('[data-mode="-1"]'));
    step('mode dial: ◀ at its centre, the previous position', prev && await at(m1) && modeShown(), { hit: prev, mode: STATUS.mode_dial, shown: $('modeval').textContent });
    const k = (m1 + (nd >> 1)) % nd, pick = clickAtCentre(document.querySelector(`#mode .pos[data-pos="${k}"]`));
    step(`mode dial: position ${k} picked on the ring`, pick && await at(k) && modeShown(), { hit: pick, mode: STATUS.mode_dial, shown: $('modeval').textContent });
    const covered = [...document.querySelectorAll('#cam button')].filter((b) => b.checkVisibility() && !hitsAtCentre(b).own).map((b) => b.outerHTML.slice(0, 80));
    step('every camera control is what its centre hits', covered.length === 0, { covered });
    return k;
  }
  async function selftest() {
    const R = { steps: [] };
    const step = (name, ok, extra) => R.steps.push({ name, ok, ...(extra || {}) });
    step('first frame and running', await until(() => frameSeq >= 1 && STATUS.phase === 'running', 60000), { gui: STATUS.gui });
    await sleep(500);
    R.canvas_shooting = cv.toDataURL('image/png');
    await tap('KeyM');
    step('M key: Setup Menu (UI_IN, the camera application)', await until(() => STATUS.gui === '0x0b02', 20000), { gui: STATUS.gui });
    await sleep(800);
    const row0 = STATUS.menu && STATUS.menu.row;
    await tap('ArrowDown');
    step('ArrowDown: cursor moves', await until(() => STATUS.menu && STATUS.menu.row !== row0 && STATUS.phase === 'running', 20000), { row0, row: STATUS.menu && STATUS.menu.row });
    await sleep(800);
    R.canvas_menu = cv.toDataURL('image/png');
    await tap('KeyM');
    step('M key again: shooting screen', await until(() => STATUS.gui === '0x0108', 20000), { gui: STATUS.gui });
    await sleep(800);
    const r = cv.getBoundingClientRect();
    // the touch-mode icon (35, 465 of the 900 x 600 composite): a touch the camera application takes on the shooting
    // screen, as test/test_web.mjs PAGE_B6_INPUTS's
    const at = { clientX: r.left + 35 / 900 * r.width, clientY: r.top + 465 / 600 * r.height, pointerId: 7, bubbles: true, isPrimary: true };
    cv.dispatchEvent(new PointerEvent('pointerdown', at));
    await sleep(300);
    cv.dispatchEvent(new PointerEvent('pointerup', at));
    step('mouse on the monitor: GUI touch', await until(() => $('touchlog').textContent.includes('answer'), 20000), { log: $('touchlog').textContent.slice(0, 300) });
    await sleep(1000);
    R.canvas_touch = cv.toDataURL('image/png');
    const m0 = STATUS.mode_dial || 0, nd = (STATUS.mode_dial_positions || []).length;
    for (let i = 0; i < 2; i++) { key('PageUp', 'keydown'); key('PageUp', 'keyup'); }   // faster than one input runs
    step('PageUp twice quickly: mode dial two positions', nd > 0 && await until(() => STATUS.mode_dial === (m0 + 2) % nd && STATUS.phase === 'running', 20000), { m0, mode: STATUS.mode_dial });
    const md = await modeDialSteps(step, nd);
    // a firmware key pressed on its button and released off it (synthetic pointers cannot be captured): the up still goes
    // (0x2005 is a key of the battery grip, not wired on E143 and E146: there 0x200d)
    const fwid = ['fw_2005', 'fw_200d'].find((id) => BYID[id]?.uiin && BYID[id].status !== 'not-wired');
    const fwb = document.querySelector(`[data-fw="${fwid}"]`);
    const pressed = () => (STATUS.pressed || []).includes(fwid);
    const rep0 = (STATUS.dropped || {})['key repeat'] || 0;
    for (const pid of [11, 12]) {
      fwb.dispatchEvent(new PointerEvent('pointerdown', { pointerId: pid, bubbles: true, isPrimary: true }));
      const down = await until(() => pressed() && STATUS.phase === 'running', 20000);
      document.body.dispatchEvent(new PointerEvent('pointerup', { pointerId: pid, bubbles: true, isPrimary: true }));
      step(`firmware key ${fwid} pressed, released off the button (#${pid - 10})`, down && await until(() => !pressed() && STATUS.phase === 'running', 20000) &&
           ((STATUS.dropped || {})['key repeat'] || 0) === rep0, { pressed: STATUS.pressed, dropped: STATUS.dropped });
    }
    key('PageDown', 'keydown', true); await sleep(150); key('PageDown', 'keyup', true);
    step('Shift+PageDown: multi-selector down-right (UI_IN 0x02021234)', await until(() => $('eventlog').textContent.includes('0x02021234'), 20000) && STATUS.mode_dial === md, { mode: STATUS.mode_dial });
    // the Card, HDMI and session options panel: the session's options, the card the firmware formatted at the start read
    // with refs/volume.mjs, and the HDMI control's state (no port without --hdmi on)
    const sess = await (await api('/api/session')).json();
    step('session options (GET /api/session)', typeof sess.lens === 'string' && (sess.hdmi === 'on' || sess.hdmi === 'off'), { session: sess });
    await cardPanelSteps(step, { $, document, until, getCard: () => CARD, getCardReading: () => cardReading });
    step('HDMI control', sess.hdmi === 'on' ? !!STATUS.hdmi : $('hdmi-plug').disabled && $('hdmi-state').textContent.startsWith('no HDMI port'),
      { hdmi: STATUS.hdmi || null, text: $('hdmi-state').textContent });
    R.buttons = { wired: document.querySelectorAll('[data-ctl].b.wired').length, decoded: document.querySelectorAll('[data-ctl].b.decoded').length, none: document.querySelectorAll('[data-ctl].b.none').length };
    R.keymap = KEYMAP;
    R.events = $('eventlog').textContent.slice(0, 3000);
    R.status = STATUS;
    await host.postPagetest(R);
  }

  async function start() {
    $('sc-hotbox').hidden = !host.getModel?.()?.own_power;       // (src/fw/modeldoc.mjs)
    CONTROLS = await (await api('/api/controls')).json();
    const screens = await (await api('/api/screens')).json();
    for (const c of CONTROLS) {
      BYID[c.id] = c;
      for (const k of [c.key, c.alt_key]) if (k && !k.includes(' ') && c.kind !== 'dial' && c.kind !== 'modedial') KEYMAP[k] = c.id;
    }
    wireButtons(); fill(CONTROLS, screens); loadSession();
    statusLoop(); frames();
    if (new URLSearchParams(location.search).get('selftest') === '1') selftest();
  }

  // a lens change: the scene to carry into the next session ({scene}, null without one), and once that session runs
  // its inputs (sceneCarry) with the zoom at the new lens's shortest focal length (its status's lens_mount); keep: the
  // lens is the same, and so is the zoom (a change of the start options)
  const carryScene = () => ({ scene: STATUS.scene ?? null });
  async function restoreScene(carry) {
    if (!await until(() => STATUS.phase === 'running' && frameSeq >= 1, 60000)) return false;
    if (carry.keep && !carry.scene) return false;                  // (the start options changed, the lens did not)
    const changes = sceneCarry(carry.scene, STATUS.lens_mount?.zoom[0]);
    if (carry.keep) for (const c of changes) for (const k of ['focal_mm', 'photo_mm']) if (k in c) c[k] = carry.scene.lens.focal_mm;
    const photo = await photoCarried;
    for (const change of changes) {
      if (!samePhoto(change.photo, photo)) { send({ type: 'scene', change }); continue; }
      photoSent = photo;
      await sendWait({ type: 'scene', change: { ...change, photo } });      // (taken before the next change, which needs it)
    }
    return changes.length > 0;
  }

  // the lens on the controls without a session (web/index.html's Lens start option): m, a lens of src/lab/lenses.mjs, or
  // null for none asked for. A session's status names its own once it runs; one that starts, or whose start failed, names
  // none, and the lens picked stays
  function previewLens(m) { picked = m; focalWant = null; focalDrag = false; showScene(null, m); }
  // the scene set before the session (sceneOut): sent once it runs, however long its start takes, the focal length as the
  // mounted lens takes it
  async function sendEarlyScene() {
    while (!await until(() => stopped || (STATUS.phase === 'running' && frameSeq >= 1), 60000));
    if (stopped) return;
    const changes = early ?? [];
    early = null;
    for (const c of changes) send({ type: 'scene', change: 'focal_mm' in c ? { ...c, focal_mm: focalOf(MOUNT, c.focal_mm) } : c });
  }

  return { letGoAll, previewLens, sendEarlyScene, cv, g, api, note, download, loadSession, start, stop: () => { stopped = true; }, getStatus: () => STATUS, carryScene, carryPhoto, restoreScene };
}
