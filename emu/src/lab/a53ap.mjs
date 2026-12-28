// S-A53AP: isc_olnet, the A53's Wi-Fi daemon, with an access point that comes up (--wifi native; docs/hle-gaps/4.10.md
// 4.10.18, docs/a53-spec.md 9.2). Nobody joins it but the lab's own station, S-WIFIPEER (src/lab/wifipeer.mjs).
// src/lab/a53isc.mjs has the frame of its requests (port 20) and answers (port 19); this is what the commands say. The
// camera's module would transmit; here nothing does: no socket is opened, no network of the computer is touched.
// The answers are those of isc_olnet's own code (D, armhf, E143's binary; E146 and E147 have one program, whose handlers
// of these commands are the same instructions apart from START, one call more, and GET_MAC, two log lines fewer) where
// the module's driver loads and gives wlan0:
//   CONFIG 1       ol_wifi_config 0x131a8: copies the 352 bytes and answers 0 always (0x131c4)
//   OPEN 2         0x13498: insmod mn-sdmmc.ko and bcmdhd.ko (0x13378), then wlan0's hardware address, up to 15 more
//                  tries 200 ms apart (0x134e4..0x13524): 0 once it reads. Without a module the insmod's own status or,
//                  with no wlan0, the errno of SIOCGIFHWADDR (0x1a410): 19, which GET_MAC gave in the oracle (X)
//   GET_MAC 0x65   0x15cf4: the same read, 6 bytes in the answer
//   START 3        0x137b8, as an access point (mode 2): hostapd and dnsmasq started, the pid file seen (0x19580), 0;
//                  with channel 0, which the camera asks for (X), it has `wl_test ch_sel` choose one first
//                  (0x13a38..0x13a78); which one is not modelled, and nothing of the camera is told
//   STOP 5, CLOSE 4   0x140a8, 0x1354c: hostapd and dnsmasq ended, the driver unloaded, 0
//   STA_ENUM 0x67  0x15f14: 0, the number of stations: 1 while S-WIFIPEER has joined
//   HEARTBEAT 0x131   0x17a08: the status of `wl ver`, 0 with a driver (WIFI_MNGR_REBOOT asks every 10 s and restarts
//                  the camera on another answer, MN 0x517f1722, 0x517f173a)
// Its time is the lab's: each answer goes out at once. Every other command, a start as a station and a command out of
// this order stop the session by name.
// The configuration's fields: the daemon's own print 0x13240 "mode %ld secmode %ld encmode %ld ssid %s pass %s channel
// %d" (+0, +4, +8, +0x24, +0x48, +0xcc), its use of +0xc as wlan0's address I.
import { FirmwareError } from './errors.mjs';
import { OLNET_CMD } from './a53isc.mjs';

export const OLNET_CONFIG = 352, MODE_AP = 2, NO_DEVICE = 19;
const SSID = 0x24, PASS = 0x48, CHANNEL = 0xcc;
// wlan0's address: the module's own is not in the firmware; this is the one its driver's parameter file gives
// (/lib/firmware/bcm943455wlsagb_Type1MW_Common_MP_olympus.txt "macaddr=", D), the same on every camera: an assumption
const MAC = [0x00, 0x90, 0x4c, 0xc5, 0x12, 0x38];

const u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
const text = (b, o, n) => { let s = ''; for (let i = o; i < o + n && b[i] !== 0; i++) s += String.fromCharCode(b[i]); return s; };

export class AccessPoint {
  // note(what): a line of the session's log
  constructor(note = () => {}) {
    this.note = note;
    this.config = null;            // the last CONFIG: { mode, addr (its address, mask, ...), ssid, pass, channel }
    this.open = false; this.up = false;
    this.stations = 0;             // S-WIFIPEER's
    this.on_stop = null;           // called at STOP
    this.beats = 0;
    this.mutant = null;            // 'no-wlan': no module, so OPEN finds no wlan0
  }
  refuse(what) { throw new FirmwareError(`S-A53AP: ${what} (docs/hle-gaps/4.10.md 4.10.18)`); }
  // isc_olnet's command: { result, data } (a53isc.mjs olnetReq)
  command(cmd, d) {
    const name = Object.keys(OLNET_CMD).find((k) => OLNET_CMD[k] === cmd) ?? `0x${cmd.toString(16)}`, r = this.answer(cmd, name, d);
    if (cmd !== OLNET_CMD.HEARTBEAT) this.note(`${name} = ${r.result}`);
    return r;
  }
  answer(cmd, name, d) {
    const need = (ok, what) => { if (!ok) this.refuse(`the wireless manager sent isc_olnet ${name} ${what}`); };
    switch (cmd) {
      case OLNET_CMD.CONFIG:
        need(d.length === OLNET_CONFIG, `with ${d.length} bytes, not ${OLNET_CONFIG}`);
        this.config = { mode: u32(d, 0), addr: [...d.subarray(0xc, 0x24)], ssid: text(d, SSID, PASS - SSID), pass: text(d, PASS, CHANNEL - PASS), channel: d[CHANNEL] | d[CHANNEL + 1] << 8 };
        return { result: 0 };
      case OLNET_CMD.OPEN:
        need(this.config && !this.open, 'before a configuration or twice');
        if (this.mutant === 'no-wlan') return { result: NO_DEVICE };
        this.open = true;
        return { result: 0 };
      case OLNET_CMD.GET_MAC:
        need(this.open, 'with no wlan0');
        return { result: 0, data: Uint8Array.from(MAC) };
      case OLNET_CMD.START: {
        need(this.open && !this.up, 'before OPEN or twice');
        const { mode, ssid, channel } = this.config;
        need(mode === MODE_AP, `in mode ${mode}: only an access point (${MODE_AP}) is answered, a station would need a network to join`);
        this.up = true;
        this.note(`the access point "${ssid}", channel ${channel || 'of its own choice'}: nothing is sent, and no phone can join it`);
        return { result: 0 };
      }
      case OLNET_CMD.STOP: need(this.up, 'with no access point up'); this.up = false; this.stations = 0; this.on_stop?.(); return { result: 0 };
      case OLNET_CMD.CLOSE: need(!this.up, 'with the access point up'); this.open = false; return { result: 0 };
      case OLNET_CMD.STA_ENUM: return { result: 0, data: Uint8Array.of(this.stations, 0, 0, 0) };
      case OLNET_CMD.HEARTBEAT: this.beats += 1; return { result: this.open ? 0 : 1 };
      default: return this.refuse(`the wireless manager sent isc_olnet ${name}, which is not answered`);
    }
  }
}
