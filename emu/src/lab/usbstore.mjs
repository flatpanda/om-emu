// USB Storage (the computer sees the card as a drive), at the event level: docs/hle-gaps/4.10.md 4.10.9 and 4.10.10.
// The session option --usb storage. The camera's own code runs the whole visit: the cable's code, the application's PC
// mode, DevLink's start (the LUN handed over, the USB driver's start), the computer's eject, the unplug and what the
// application does after it. The lab stands in for the computer and the USB controller:
//
//   H-USBMODE   the USB mode setting (82) written as Storage (0) at the first cable step, as the menu's choice would
//               leave it: the application then connects without asking (D: 4.10.5's reader of 82; X)
//   S-USBMSC    the computer: CONNECT_MS after the firmware starts the driver for link type 0 (storage) the driver's
//               "connected" event 0x040d00b2 is posted with the firmware's own poster; an eject posts 0x040d00b0, the
//               event the firmware's START STOP UNIT handler posts for LoEj without Start (D), with that handler's
//               media id. No transfer runs: the computer's file changes go straight to the card's sectors
//               (cardfs.mjs), only between the hand-over and the eject or the unplug
//   A-USBMOD9   (control camapp 1) module 9 at 0 from the first cable step on, the value the components leave under
//               control camapp 3 (4.10.2); S-TAKEOVER's 2 makes the application's filter drop the cable's code
//   H-OXFMAIN   (control camapp 1) HIGHLEVEL_MAIN's task started at the first cable step: DevLink's requests are
//               events of its loop
//   S-USBMEDIA  (control camapp 1, where the firmware's media manager does not run) the manager's three requests to the
//               file module, as it sends them under control camapp 3 (X on E143, E146 and E147): 0x13 {0, drive} after
//               the hand-over, 0x35 {5, drive} at the eject (the volume unmounted), 0x31 {0, drive} after the driver's
//               end, with or without an eject (the volume mounted again, its tables read from the card). Without the
//               last one the volume keeps the tables it read before the visit, and the next picture writes them back
//               over the computer's
//   S-USBSWITCH (a body without the sub-CPU's port scan) the cable as UI_IN's switch 0x0400 in S-KEYBITS' image: 0 in
//   S-LEVERCHECK (a body without the native power-off) the power-off sequence's question whether a wake key is at its
//               active level, asked of tables UI_IN's init (not run) fills: answered with the power switch's code 12
//               while the lever is on, 0 while it is off, as the ports' levels would (D)
import { where, FirmwareError } from './hle.mjs';
import { usbStorageSites } from '../fw/facts-system.mjs';
import { openCardFs, cardDevice, CardFsError } from './cardfs.mjs';
import { SdCard } from './sdcard.mjs';
import { ValueError } from './errors.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { pack } from '../util/bytes.mjs';

export const USB_MODE_SETTING = 82, USB_MODE_STORAGE = 0, USB_CODE = 0x0400;
export const LINK_STORAGE = 0, DRIVE = 0, EV_CONNECTED = 0x040d00b2, EV_EJECT = 0x040d00b0;
const CONNECT_MS = 100, POWER_CODE = 12;
// S-USBMEDIA's requests: the code, the block's first halfword (the second is the drive) and the wait before it
const MEDIA_REQUESTS = {
  lend: { code: 0x13, op: 0, ms: 100, label: 'usb lend' },
  unmount: { code: 0x35, op: 5, ms: 100, label: 'usb unmount' },
  mount: { ms: 750, label: 'usb mount' },                        // 0x31: the storage's own numbering mount
};
export const FILE_OPS = ['put', 'mkdir', 'rm', 'rmtree'];
// a visit that does not go as the lab knows it (S-USBMEDIA, S-LEVERCHECK): a failure of the session. A request the
// computer cannot make now, or that the card's file system refuses, is a ValueError: the input is refused, the session
// goes on (src/lab/player.mjs _apply)
export class UsbStorageError extends FirmwareError {}

export function fromBase64(t) {
  if (typeof t !== 'string') throw new ValueError('usb put: data is not base64 text');
  let s;
  try { s = atob(t); } catch { throw new ValueError('usb put: data is not base64 text'); }
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
// the cable's switch in UI_IN's groups: [group, byte, bit, polarity], or null
export function cableSwitch(groups) {
  for (let g = 0; g < groups.length; g++) for (const [byte, bit, code, , pol] of groups[g].entries) if (code === USB_CODE) return [g, byte, bit, pol];
  return null;
}

export class UsbStorage {
  // s: the PlaySession. Everything is read and checked here, before the first cable step changes anything
  constructor(s) {
    this.s = s; this.lab = s.lab;
    this.sites = usbStorageSites(this.lab.image);
    this.link = null;             // the link type the firmware started the driver with, null with none
    this.connected = this.ejected = false;
    this.due = null;              // lab ns of the "connected" event, S-USBMSC
    this.media_due = [];          // [lab ns, MEDIA_REQUESTS' name], S-USBMEDIA
    this.lever_asked = 0;         // S-LEVERCHECK's answers
    this.log = [];                // [lab ns, what, value]
    this.ops = 0;                 // the computer's file operations
  }
  note(what, value = null) { this.log.push([this.lab.lab_time(), what, value]); }
  // the card is the computer's: the driver runs for Storage, the computer is connected and has not ejected
  lent() { return this.link === LINK_STORAGE && this.connected && !this.ejected; }
  stand_ins() {
    const own = !this.s.camapp.components;
    return ['H-USBMODE', 'S-USBMSC', ...(own ? ['A-USBMOD9', 'H-OXFMAIN'] : []), ...(this.manager() ? [] : ['S-USBMEDIA']), ...(this.scan ? [] : ['S-USBSWITCH']), ...(this.lever_asked ? ['S-LEVERCHECK'] : [])];
  }
  // whether the firmware's own media manager runs (control camapp 3), as media.mjs manager()
  manager() { return !!this.s.camapp.native_tra; }
  media_later(name) { if (!this.manager()) this.media_due.push([this.lab.lab_time() + MEDIA_REQUESTS[name].ms * 1e6, name]); }
  // S-USBMEDIA: one request, and the drive's state after it
  media_request(name) {
    const st = this.s.storage, { code, op, label } = MEDIA_REQUESTS[name];
    if (name === 'mount') st.renumber('S-USBMEDIA', DRIVE);
    else {
      const { status } = st.ask(code, this.lab.alloc(pack('<HHI', op, DRIVE, 0), 4), 8, label, 'S-USBMEDIA');
      if (status !== 0) throw new UsbStorageError(`S-USBMEDIA: ${label}: the file module's status 0x${status.toString(16)}`);
    }
    st.refresh(DRIVE);
    if (name === 'mount' && !st.mounted) throw new UsbStorageError(`S-USBMEDIA: the drive status after the visit is ${h8(st.drive_status)}, not mounted`);
    this.note(label, st.drive_status);
  }
  status() { return { link: this.link, lent: this.lent(), ejected: this.ejected, ops: this.ops }; }

  // the first cable step: the stand-ins, and the setting
  install(setProperty) {
    const { lab, s, sites } = this;
    lab.observe(sites.start, (l, r) => {
      this.link = r.d0 & 0xff; this.connected = this.ejected = false;
      this.due = this.link === LINK_STORAGE ? l.lab_time() + CONNECT_MS * 1e6 : null;
      if (this.link === LINK_STORAGE) this.media_later('lend');
      this.note('driver start', this.link);
    }, 'S-USBMSC (driver start)');
    lab.observe(sites.end, () => { if (this.link === LINK_STORAGE) this.media_later('mount'); this.link = null; this.connected = false; this.due = null; this.note('driver end'); }, 'S-USBMSC (driver end)');
    if (!s.power_runs()) {
      lab.hook(sites.wake_keys, (h, r) => {
        const on = !s.lever_off(), first = lab.sim.u32(r.a0);
        if (on && (first & 0xffff) !== POWER_CODE) throw new UsbStorageError(`S-LEVERCHECK: the wake keys' list asked from ${where(r.mdr)} starts with ${h8(first)}, not the power switch's code ${POWER_CODE}`);
        this.lever_asked += 1;
        this.note('wake key asked', on ? first : 0);
        h.finish(r, { d0: on ? first : 0 });
      }, 'S-LEVERCHECK');
    }
    setProperty(USB_MODE_SETTING, USB_MODE_STORAGE);
  }
  post(code) { this.lab.call(this.sites.post, { d0: code, d1: this.sites.media, a0: 0 }, null, null, 200000); }
  // what waits for its time: compared around an idle slice (play.mjs idle_slice)
  pending() { return `${this.due}/${this.media_due.length}`; }
  // S-USBMEDIA's requests and S-USBMSC's "connected", once due (called between idle slices, on the lab task)
  tick() {
    while (this.media_due.length && this.lab.lab_time() >= this.media_due[0][0]) this.media_request(this.media_due.shift()[1]);
    if (this.due === null || this.lab.lab_time() < this.due) return;
    this.due = null; this.connected = true;
    this.note('connected');
    this.post(EV_CONNECTED);
  }
  // refuses what the computer cannot do now (a ValueError), before a step begins: the card not lent, no card
  want(op, path = null) {
    const what = `usb ${op}${path === null ? '' : ` ${path}`}`;
    if (!this.lent()) throw new ValueError(`${what}: ${this.why()}`);
    if (op !== 'eject' && !this.s.storage.card?.present) throw new ValueError(`${what}: no card in the slot`);
  }
  eject() {
    this.want('eject');
    this.ejected = true;
    this.note('eject');
    this.post(EV_EJECT);
    this.media_later('unmount');
  }
  why() {
    if (this.ejected) return 'the computer has ejected the card already';
    return this.link === null ? 'the camera is not in USB Storage (no cable, or its application has not started it)' : `the link is type ${this.link}, not yet connected as Storage`;
  }
  change(card, op, path, bytes) {
    const w = openCardFs(cardDevice(card));
    return op === 'put' ? w.put(path, bytes) : w[op](path);
  }
  // one change the computer makes to the card's files: {op, path, bytes}. Tried on a copy first (as play.mjs card_put): a
  // name refused, a file that is not there or a full card is a ValueError and leaves the card as it was
  files({ op, path, bytes = null }) {
    if (!FILE_OPS.includes(op)) throw new ValueError(`usb: file operation ${op} (${FILE_OPS.join(', ')})`);
    this.want(op, path);
    const card = this.s.storage.card;
    try { this.change(new SdCard({ sectors: card.sectors, data: new Map(card.data) }), op, path, bytes); } catch (e) {
      if (!(e instanceof CardFsError)) throw e;
      throw new ValueError(`usb ${op} ${path}: ${e.message}`);
    }
    const r = this.change(card, op, path, bytes);
    this.ops += 1;
    this.note(op, path);
    return r;
  }
}

