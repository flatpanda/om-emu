// The HDMI port (src/dev/hdmi.mjs, src/lab/edid.mjs, the play option --hdmi on and its input hdmi; docs/hle-gaps/4.9.md
// 4.9):
//   hdmiUnits    without firmware: no port without the machine's option; the sink's EDID blocks sum to 0; the plug
//                raises the sink's lines (0x08 bits 3, 4), the pin's level and its status bit, IRQ 109 follows status &
//                enable, and a write clears the status bit only with the pin low; the lane word keeps the lanes it names; an E-DDC
//                read (command 130) fills the DDC buffer from the sink's EDID at 256 x segment + offset, sets 0x94 bits
//                7 and 5 at once, and IRQ 239 follows 0x90 & 0x98, the summary's bit 4 0x94 & 0x9c; the buffer reads by
//                bytes and words; refused: a plug without an EDID, a second plug, another doorbell store or a read of
//                it, another DDC command, a read past the EDID, a write to 0x08 or 0x90, an unknown word, a halfword,
//                another lane word, a write to the pin's level word; the open's registers: command 128 to the SCDC's
//                TMDS configuration counted and not acknowledged (0x94 bits 7, 6) at the first CPU read of 0x94 after
//                it (A-HDMIDDCW; not at a debugger read, a DDC command meanwhile refused), another DDC write refused, UPDCTRL
//                bit 7 sets 0x96 bit 7, the PHY words beside the lane word are storage and the page's other words
//                refused; the Dynamic Range and Mastering infoframe's 31 registers are storage and the words on either side of
//                them refused; 0x38, 0x22c, 0x230 and 0x2a0..0x2a8 storage, the recorder sink's words refused; each
//                sink's EDID (src/lab/edid.mjs SINKS): its sums, its timing's rate, the HDMI vendor block but for dvi; a
//                block the sink refuses and a read with the cable out: 0x94 bits 7 and 6, the buffer as it was
//                (A-HDMINACK); one line dropped and raised with the cable in: its bit of 0x08, its bits of 0x92, the pin
//                with detect; the unplug drops the lines and the pin and sets 0x92 bits 0 and 2, an unplug without the
//                cable is refused
//   hdmiSession  (firmware; the model of OM_EMU_MODEL, E143 by default) a control camapp 1 play session with --hdmi on lists H-GIOSLOTS,
//                S-HDMISINK and A-HDMI-1, has the pin's IRQ 109 attached at level 5 by the display init and IRQ 239
//                not yet; hdmi plug: the CPU takes IRQ 109 and then IRQ 239 for each of the two E-DDC reads, IRQ 239 is
//                attached at level 5 (the HDMI init ran), the driver's EDID state reads 0xf0, UI_IN forwards the
//                connect report 0x02020501 and the camera application sends DISPLAY cmd 18; on E143 the parse's fields
//                as decoded (manufacturer, product, serial, date, version, the name, the extension count, the CTA-861
//                header bits and the VIC list); on E143, E146 and E147 the output switch (S-OUTDEV): TRA 588 for the
//                HDMI output, DISPLAY cmd 45, the HDMI device alone open in format 13 with its timing, IRQ 239 a third
//                time for the SCDC write's bits 7, 6 (taken inside its poll, the DISPLAY task at PSW 0xf00 under
//                H-TASKPSW; E143 pins it at the poll's end) and a fourth for the open's update, one SCDC write, S-PROP's property 16, VSC channel 0 latched for 1080p and
//                its composite (the window, no plane drawn), S-HDMIAUD listed where AUD_MAIN does not run (E146 and
//                E147 with CPU 2 stood in; A-HDMICAL on them only after a start with the cable in, not the default
//                since 2026-12-05); a
//                second plug and fw_0501 are refused; the unplug: IRQ 239 alone, the disconnect report, no errlog, no
//                output change (HDMI stays open), a second unplug refused; a negative control with the base block's
//                checksum off by one: six reads of block 0, the errlog 0x37009108 and 0x37008206, EDID state 0xff, the
//                connect report still sent and (E143, E146, E147) CapIod opening nothing
//   hdmiCamapp3Session  (firmware, E143) control camapp 3 with --hdmi on: the plug's two TRA 588 (the HDMI output,
//                then HDMI and the TFT) answered by the component, S-PROP following CapIod's 16 and 17, the first DISPLAY
//                cmd 45 setting channel 0's line time at its end, the HDMI device and the TFT open, setOutputType's
//                HDMI 1920 x 1080 layout twice, the errlog the palette set's three warnings alone; channel 0 refused
//                without A15 (CTRL3 0x41) and, with it, the GUI's three OSD planes at 1920 x 1080 and its pixels; the
//                unplug back to the TFT (TRA 588, property 1, cmd 45, no errlog) and the TFT's GUI; control: with
//                S-PROP held at the panel's value setOutputType takes its other branch and channel 0 has no plane.
//                The plug's step ends with both output changes done (play.mjs hdmi_rest), as a session's first input
//                and in each eighth of the TFT's frame; control: the mutant no-chain-rest ends it between them, the
//                HDMI device alone open and the TFT's frame refused at some of these times.
//                Under the default K-DISPTASK (since 2026-12-03; OM_EMU_DISPLAY=lab before): the SCDC write's poll ends on
//                the DISPLAY task at PSW 0xf00 with 0x94's bits 7, 6, IRQ 239 taken after its read (A-HDMIDDCW); control:
//                the write's bits set at its command, the handler takes them and the poll spins
//   hdmiMenuSession  (firmware, E143, E146 or E147; docs/hle-gaps/4.9.md 4.9.9) the default control with --hdmi on and
//                the cable in: MENU, DOWN, MENU, PLAY, INFO, PLAY, S1, S2, PLAY, INFO five times (the detail view with its
//                highlight unit), PLAY, each step's channel 0 composed (A15 set here) with no error: the menu over the
//                whole 1080p picture, the shooting screen as before it, playback under A20, the shot under A19, the
//                picture taken as IMG1; the Dynamic Range and Mastering infoframe written once, by the menu, with its
//                header, its checksum and its packet bits; no errlog outside the shot but the palette set's warning;
//                the unplug back to the TFT. Controls: channel 0 without A20 and A-HILIGHT-1 refuses playback's
//                HILIGHT1 and without A19 the shot's colours; with the infoframe's words refused, as the model had them,
//                the menu ends the session at 0xea0
//   hdmiLiveSession  (firmware, E143, E146 or E147; the same) S-SCENE's live view on and the cable in: channel 0 shows
//                the scene's middle 4:3 part, luma by luma, under the GUI, the TFT its own; a moving scene, S1, the
//                menu and playback over it and the way back, a shot's picture, the unplug (no attach, no permit, the
//                TFT's IMG1) and a second plug; the eye at the finder and away with the cable in, in playback too, and
//                the unplug at the finder; a shot, the plug, PLAY and INFO, the picture over the whole output.
//                Controls: with no request (hdmi-no-view) channel 0 has the GUI alone; with a late one
//                (hdmi-late-request; E146, E147) the picture has the live view's place and INFO stops
//   hdmiSinkSession  (firmware, E143, E146 or E147; docs/hle-gaps/4.9.md 4.9.12) the default control, one session, the
//                sinks 720p60, 1080p50, dvi, 480p60 and 1080i60 one after the other: the opened word's format (4, 14,
//                13, 0, 10), the channel's timing, TSYSCTRL (0 for dvi, with no packet on), the AVI infoframe's VIC,
//                channel 0 composed at the format's size with the GUI on it, 1080i refused with FIELD_MODE; 0x39 written
//                for 480p alone; the colorimetry change and the open of a 3840 wide format's infoframes run as functions
//                with the output open; then the live view on 480p (the whole 4:3 scene) and 720p, and no request once
//                the cable is out; the 1080i60 sink and the live view in either order, the second refused by name.
//                Controls: with 0x38 refused the 480p open ends the session, with the AVI words
//                refused the colorimetry change does
//   hdmiLossSession  (firmware, E143, E146 or E147; docs/hle-gaps/4.9.md 4.9.14) the default control: the sink noddc, whose
//                DDC acknowledges nothing: on E143 and E146 a command each 1000 ticks for as long as the lab looks, with no
//                errlog, no report and no "DDC RETRY", the cable out or in; on E147 six in one go, 0x37009108, 0x37008206
//                and the report; an extension alone refused; after a failed EDID the open gives up after 50 waits with
//                0x37008201 and writes no format register; the wait's out word of a second plug's first read is 3; the
//                lines one at a time with the output open: receiver sense out for 500 ms does nothing, detect for 100 ms
//                is reported on E143 alone, for 300 ms on the three, and sense for good posts 0x04020201 on the check's
//                22nd pass. Control (E146, E147): with the other bit of 0x92 for the rise the short drop leaves a
//                second check. The pin's interrupt is a level (4.9.15): turned on by the close with the cable in it runs the
//                check again, so E146 and E147 try a refused EDID once more; control: with a rise alone they do not
//   hdmiForceSession  (firmware, E143, E146 or E147; docs/hle-gaps/4.9.md 4.9.15) an EDID whose sum is wrong: E146 and E147 show the
//                warning "No Connection", where MENU has the application call shutDown(1, 6): the power-off runs to its
//                last write and the session ends as off, without an error, with the reason FORCE and the key in the
//                step's record, the status and the refusal of the next input; with --sleep on it is not taken for the
//                sleep, also from an idle slice. E143 shows no warning and stays on. Control: without the watch on
//                shutDown the step ends in an error
//   node emu/test/test_hdmi.mjs [--session] [--camapp3] [--menu] [--live] [--sinks] [--loss] [--force]   (OM_EMU_MODEL=E146 node emu/test/test_hdmi.mjs --session: another body)
import { createMachine, HDMI_WINDOW, HDMI_DOORBELL } from '../src/machine.mjs';
import { BUS } from '../src/core/mem.mjs';
import { BOARD } from '../src/fw/board.mjs';
import { PLUG, UNPLUG, LINES, HPD, RX_SENSE, EDID, W_EDID_LEN, W_DDC_READS, W_SCDC_WRITES, W_DDC_REFUSE, W_DDC_REFUSED } from '../src/dev/hdmi.mjs';
import { sinkEdid, sinkByName, SINKS, SINK_NAME, SINK_VICS } from '../src/lab/edid.mjs';
import { A_HILIGHT_ON_BIT, EXPECTED_ERRLOG, OPENED_WORD } from '../src/lab/display.mjs';

const throwsAs = (fn, cls) => { try { fn(); return false; } catch (e) { if (e === cls || e instanceof cls) return true; throw e; } };
const le32 = (v) => new Uint8Array([v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]);

// the Dynamic Range and Mastering infoframe's registers: 0xea0 type, 0xea1 version, 0xea2 length, 0xea3 checksum,
// 0xea4..0xebe the bytes after them (D: 0x501d1f40)
const DRM = 0xea0, DRM_LAST = 0xebe;

function deviceTests(ok) {
  const { irq, hpd } = BOARD.hdmi;
  {
    const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 });
    ok(m.devices.hdmi === undefined, 'no HDMI port without the machine\'s hdmi option');
  }
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0, hdmi: true });
  const { hdmi, intc } = m.devices, edid = sinkEdid();
  const rd = (o, w = 4) => hdmi.read(o, w, false), wr = (o, v) => hdmi.write(o, v, 4, false);
  // a register byte through the lane word, as the driver's writer does
  const set = (r, b) => { hdmi.laneWrite((((15 & ~(1 << (r & 3))) << 16) | 1) >>> 0, 4, false); wr(r & ~3, (b << (8 * (r & 3))) >>> 0); };
  const bell = (v) => hdmi.doorbell(HDMI_DOORBELL, v, 4, false);
  const sum = (b) => b.reduce((s, x) => s + x, 0) & 255;
  ok(edid.length === 256 && sum(edid.subarray(0, 128)) === 0 && sum(edid.subarray(128)) === 0 && edid[126] === 1, 'the sink\'s two EDID blocks sum to 0 and the base block names one extension');
  ok(sum(sinkEdid({ checksum: false }).subarray(0, 128)) !== 0, 'checksum: false breaks the base block\'s sum');
  for (const [name, s] of Object.entries(SINKS)) {
    const e = sinkEdid(s), d = e.subarray(54, 72), x = e.subarray(128), field = d[17] & 0x80 ? 2 : 1;
    const across = (d[2] | (d[4] >> 4) << 8) + (d[3] | (d[4] & 15) << 8), down = (d[5] | (d[7] >> 4) << 8) + (d[6] | (d[7] & 15) << 8) + (field - 1) / 2;
    const hz = (d[0] | d[1] << 8) * 1e4 / (across * down), oui = [...x].some((b, i) => b === 0x65 && x[i + 1] === 3 && x[i + 2] === 0x0c && x[i + 3] === 0);
    ok(sum(e.subarray(0, 128)) === 0 && sum(x) === 0 && Math.abs(hz - (name === '1080p50' ? 50 : 60)) < 0.07 && x[4] === (0x40 | s.vics.length) && x[5] === (0x80 | s.vics[0]) && oui === s.hdmi,
      `the sink ${name}: sums 0, ${hz.toFixed(2)} Hz, VICs ${s.vics}, the HDMI vendor block ${s.hdmi ? 'in' : 'out'}`);
  }
  for (const f of [() => sinkByName('4k'), () => sinkByName('toString'), () => sinkEdid({ vics: [97] })]) {
    let e = null;
    try { f(); } catch (x) { e = x; }
    ok(e?.name === 'ValueError', `an unknown sink or preferred VIC is refused: ${e?.message ?? 'taken'}`);
  }
  ok(rd(0x08) === 0 && hdmi.hpdRead('level', 4, false) === 0 && intc.line[irq] === 0 && intc.line[hpd.irq] === 0, 'with the cable out the sink\'s lines, the pin and both IRQs are low');
  ok(throwsAs(() => bell((PLUG << 24) >>> 0), BUS), 'a plug without the sink\'s EDID in the window is a bus error');
  m.dbgWrite(HDMI_WINDOW + EDID, edid);
  m.dbgWrite(HDMI_WINDOW + W_EDID_LEN, le32(edid.length));
  bell((PLUG << 24) >>> 0);
  ok(rd(0x08) === 0x18 && hdmi.hpdRead('level', 4, false) === hpd.level_bit && hdmi.hpdRead('status', 4, false) === hpd.bit, `the plug raises the sink's lines (0x${rd(0x08).toString(16)}), the pin and its status bit`);
  ok(intc.line[hpd.irq] === 0, 'IRQ 109 stays low while the pin\'s bit is not enabled');
  hdmi.hpdWrite('enable', hpd.bit, 4, false);
  ok(intc.line[hpd.irq] === 1 && hdmi.hpdRead('enable', 4, false) === hpd.bit, 'IRQ 109 is high while status & enable');
  hdmi.hpdWrite('status', hpd.bit, 4, false);
  ok(intc.line[hpd.irq] === 1 && hdmi.hpdRead('status', 4, false) === hpd.bit && hdmi.hpdRead('level', 4, false) === hpd.level_bit, 'a write to the status bit of a high pin leaves it, and the IRQ high (type 0 is a level)');
  hdmi.hpdWrite('enable', 0, 4, false);
  ok(intc.line[hpd.irq] === 0, 'the IRQ drops with the enable');
  ok(throwsAs(() => hdmi.hpdWrite('level', 0, 4, false), BUS) && throwsAs(() => hdmi.hpdRead('status', 2, false), BUS), 'a write to the level word and a halfword read are bus errors');
  ok(throwsAs(() => bell((PLUG << 24) >>> 0), BUS) && throwsAs(() => hdmi.doorbell(HDMI_DOORBELL, 4 << 24, 4, false), BUS), 'a second plug and another doorbell store are bus errors');
  set(0x99, 0x57);
  ok(hdmi.reg[0x98] === 0 && hdmi.reg[0x99] === 0x57, 'the lane word keeps the lanes it names: only 0x99 is written');
  set(0x9c, 0xe0); set(0xa80, 0); set(0xa81, 128); set(0xa82, 127);
  set(0xa83, 130);
  ok([...hdmi.reg.subarray(0xc00, 0xc80)].every((b, i) => b === edid[128 + i]) && hdmi.reg[0x94] === 0xa0, 'command 130 copies 128 bytes at 256 x segment + offset into the buffer and sets 0x94 bits 7 and 5');
  ok(m.dbgRead(HDMI_WINDOW + W_DDC_READS, 4)[0] === 1, 'the window counts the read');
  ok((rd(0x90) & 0xff) === 0x10 && intc.line[irq] === 0, 'the summary\'s bit 4 is up; IRQ 239 is low with 0x98 clear');
  set(0x98, 0x57);
  ok(intc.line[irq] === 1, 'IRQ 239 is high while 0x90 & 0x98');
  set(0x94, 0xa0);
  ok(hdmi.reg[0x94] === 0 && (rd(0x90) & 0xff) === 0 && intc.line[irq] === 0, 'a write of 1s clears 0x94 and the IRQ drops');
  ok(rd(0xc00, 1) === edid[128] && rd(0xc04) === (edid[132] | edid[133] << 8 | edid[134] << 16 | edid[135] << 24) >>> 0, 'the buffer reads by bytes and words');
  // block 0 refused (A-HDMINACK): done and failure, the buffer block 1's still, counted apart
  m.dbgWrite(HDMI_WINDOW + W_DDC_REFUSE, le32(1));
  set(0xa81, 0); set(0xa83, 130);
  ok(hdmi.reg[0x94] === 0xc0 && intc.line[irq] === 1 && [...hdmi.reg.subarray(0xc00, 0xc80)].every((b, i) => b === edid[128 + i]) && m.dbgRead(HDMI_WINDOW + W_DDC_REFUSED, 4)[0] === 1 && m.dbgRead(HDMI_WINDOW + W_DDC_READS, 4)[0] === 1,
    `a block the sink refuses: 0x94 bits 7 and 6 (0x${hdmi.reg[0x94].toString(16)}), IRQ 239, the buffer as it was`);
  set(0x94, 0xff); set(0xa81, 128); set(0xa83, 130);
  ok(hdmi.reg[0x94] === 0xa0 && hdmi.ddcRefused() === 1, 'the block beside it is sent');
  set(0x94, 0xff);
  set(0xa80, 1); set(0xa81, 0);
  ok(throwsAs(() => set(0xa83, 130), BUS), 'a read past the sink\'s EDID is a bus error');
  ok(throwsAs(() => set(0xa83, 128), BUS), 'another DDC command is a bus error');
  ok(throwsAs(() => set(0x08, 1), BUS) && throwsAs(() => set(0x90, 1), BUS), 'a write to 0x08 or 0x90 is a bus error');
  ok(throwsAs(() => rd(0x100), BUS) && throwsAs(() => rd(0x08, 2), BUS) && throwsAs(() => rd(0x09, 1), BUS), 'an unknown word, a halfword and a byte outside the buffer are bus errors');
  ok(throwsAs(() => hdmi.laneWrite(2, 4, false), BUS) && throwsAs(() => hdmi.laneWrite((1 << 20) | 1, 4, false), BUS), 'another lane word is a bus error');
  ok(throwsAs(() => hdmi.doorbell(HDMI_DOORBELL, 0, 4, true), BUS), 'a debugger store to the doorbell is a bus error');
  // the HDMI open's registers: the SCDC write, UPDCTRL's update, the PHY words beside the lane word
  set(0x94, 0xff); set(0xc00, 0); set(0xa80, 0xa8); set(0xa81, 0x20); set(0xa82, 0);
  set(0xa83, 128);
  // A-HDMIDDCW: the write completes at the first CPU read of 0x94's word, which returns its done bits; a debugger read
  // does not complete it, and another DDC command while it is in flight is refused
  ok(hdmi.reg[0x94] === 0 && (rd(0x90) & 0x10) === 0 && intc.line[irq] === 0 && m.dbgRead(HDMI_WINDOW + W_SCDC_WRITES, 4)[0] === 1,
    `command 128 to the SCDC's TMDS configuration is in flight after the command: 0x94 0x${hdmi.reg[0x94].toString(16)}, IRQ 239 low, counted`);
  ok(hdmi.read(0x94, 4, true) === 0 && hdmi.reg[0x94] === 0, 'a debugger read of 0x94 does not complete the write');
  ok(throwsAs(() => set(0xa83, 130), BUS), 'a DDC command while the write is in flight is a bus error');
  ok((rd(0x94) & 0xff) === 0xc0 && (rd(0x90) & 0x10) && intc.line[irq] === 1,
    `the first read of 0x94 returns the write not acknowledged: bits 7 and 6 (0x${hdmi.reg[0x94].toString(16)}), with the summary's bit 4 and IRQ 239`);
  set(0x94, 0xff);
  ok(hdmi.reg[0x94] === 0 && intc.line[irq] === 0, 'the poll\'s write of 0xff clears them and IRQ 239 drops');
  set(0xa81, 0x21);
  ok(throwsAs(() => set(0xa83, 128), BUS), 'another DDC write is a bus error');
  set(0x9e, 0x80);
  set(0x11, 0x17);
  ok(hdmi.reg[0x96] === 0, 'UPDCTRL without bit 7 requests nothing');
  set(0x11, 0x97);
  ok(hdmi.reg[0x96] === 0x80 && (rd(0x90) & 0x40), 'UPDCTRL with bit 7: the update is done at once, 0x96 bit 7 and the summary\'s bit 6');
  const lanes = BOARD.hdmi.lanes, phy = (o) => m.devices.hdmi.phyRead(o, 4, false);
  m.devices.hdmi.phyWrite(0x40, 0x405, 4, false);
  ok(phy(0x40) === 0x405 && phy(0x04) === 0, `the PHY words beside the lane word are storage (0x${lanes.toString(16)} + 0x40)`);
  ok(throwsAs(() => m.devices.hdmi.phyRead(0x08, 4, false), BUS) && throwsAs(() => m.devices.hdmi.phyWrite(0x40, 1, 2, false), BUS), 'another word of the lane page, and a halfword, are bus errors');
  // the Dynamic Range and Mastering infoframe's registers (0x501d1f40), the last byte lane of the block left alone
  for (let r = DRM; r <= DRM_LAST; r++) set(r, (r * 7) & 0xff);
  ok([...Array(DRM_LAST - DRM + 1).keys()].every((i) => ((rd((DRM + i) & ~3) >>> (8 * ((DRM + i) & 3))) & 0xff) === (((DRM + i) * 7) & 0xff)) && hdmi.reg[DRM_LAST + 1] === 0,
    'the infoframe\'s registers 0xea0..0xebe hold what the writer stores');
  ok([DRM - 4, 0xec4].every((o) => throwsAs(() => set(o, 1), BUS) && throwsAs(() => rd(o), BUS)),
    'the words on either side, 0xe9c and 0xec4, are bus errors');
  // the words of the 480p open, the colorimetry change and the 4K formats' vendor packet; the recorder sink's stay out
  const kept = [0x39, 0x22c, 0x231, 0x2a0, 0x2ab];
  kept.forEach((r, i) => set(r, 0x51 + i));
  ok(kept.every((r, i) => ((rd(r & ~3) >>> (8 * (r & 3))) & 0xff) === 0x51 + i), 'TMDSCPT_05, AVIINF_0C..11 and VSINF_00..0B are storage');
  ok([0x34, 0x3c, 0x214, 0x234, 0x240, 0x25c, 0x29c, 0x2ac, 0x2bc].every((o) => throwsAs(() => set(o, 1), BUS) && throwsAs(() => rd(o), BUS)),
    'the words beside them and the recorder sink\'s (VSIPAGE, SPDINF, VSINF_0C on) are bus errors');
  // one line at a time, the cable in (A-HDMI-1): its pair's low bit where it falls, its high bit where it rises; the pin
  // and its status bit go with detect
  set(0x9a, 0x0f); set(0x92, 0xff); hdmi.hpdWrite('status', hpd.bit, 4, false);
  const lines = (l) => {
    bell(((LINES << 24) | l) >>> 0);
    const r = [rd(0x08), hdmi.reg[0x92], hdmi.hpdRead('level', 4, false) ? 1 : 0, hdmi.hpdRead('status', 4, false) ? 1 : 0, intc.line[irq]];
    set(0x92, 0xff);
    return r;
  };
  const moved = [lines(HPD), lines(HPD | RX_SENSE), lines(RX_SENSE), lines(HPD | RX_SENSE)];
  ok(JSON.stringify(moved) === JSON.stringify([[8, 4, 1, 1, 1], [0x18, 8, 1, 1, 1], [0x10, 1, 0, 1, 1], [0x18, 2, 1, 1, 1]]), `sense out and in, detect out and in: ${JSON.stringify(moved)}`);
  ok([LINES << 24 | 0x18, LINES << 24 | 0x04, LINES << 24 | 0x100].every((v) => throwsAs(() => bell(v >>> 0), BUS)), 'LINES that change nothing or name another bit are bus errors');
  // the unplug: the sink's lines and the pin fall, 0x92 bits 0 and 2 (A-HDMI-1)
  bell((UNPLUG << 24) >>> 0);
  hdmi.hpdWrite('status', hpd.bit, 4, false);
  ok(hdmi.hpdRead('status', 4, false) === 0, 'a write clears the status bit once the pin is low');
  ok(rd(0x08) === 0 && hdmi.hpdRead('level', 4, false) === 0 && hdmi.reg[0x92] === 0x05 && (rd(0x90) & 0x04), `the unplug drops the sink's lines and the pin and sets 0x92 bits 0 and 2 (0x${hdmi.reg[0x92].toString(16)})`);
  ok(throwsAs(() => bell((UNPLUG << 24) >>> 0), BUS) && throwsAs(() => bell(((LINES << 24) | HPD) >>> 0), BUS), 'an unplug and LINES without the cable are bus errors');
  set(0xa80, 0); set(0xa81, 128); set(0xa83, 130);
  ok(hdmi.reg[0x94] === 0xc0 && hdmi.ddcRefused() === 2, 'with the cable out no one acknowledges an E-DDC read');
}

export function hdmiUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  try { deviceTests(ok); } catch (e) { bad.push(`threw: ${e.stack}`); }
  return { checks, bad };
}

// E143's parse of the sink's EDID (D: the base block's parse 0x501d35dc, the CTA-861 parse 0x501d36e4; the state
// byte's getter 0x501d30f6)
const E143_PARSE = { mfg: 0x62a3c7f8, product: 0x62a3c7fa, serial: 0x62a3c7f4, date: 0x62a3c7fc, name: 0x62a3c800,
  ext: 0x62a3c8ed, cea: 0x62a3c810, vics: 0x62a3c818 };

export async function hdmiSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  // a session that throws is one failed check, not the end of bin/test.mjs's run (as test_camapp.mjs's sessions)
  try { await sessionBody(ok, bad); } catch (e) { ok(false, `${(await import('../src/fw/model.mjs')).MODEL}: session: ${e.message.slice(0, 600)}`); }
  return { checks, bad };
}
async function sessionBody(ok, bad) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { HANDLER_TABLE } = await import('../src/lab/irq.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  // control camapp 1 (E143's default is camapp 3 since 2026-12-03): S-OUTDEV is camapp 1's; hdmiCamapp3Session is camapp 3's
  const open = () => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1', hdmi: 'on' }, env);
    pl.open_session();
    return pl;
  };
  const { irq, hpd } = BOARD.hdmi;
  let pl = open(), s = pl.session, lab = s.lab;
  const cableAtStart = s.usb_cable_in();
  const intc = lab.nk.intc, attached = (n) => [intc.level(n), lab.sim.u32(HANDLER_TABLE + 4 * n)];
  const used = pl.stand_ins_in_use();
  ok(['H-GIOSLOTS', 'S-HDMISINK', 'A-HDMI-1'].every((x) => used.includes(x)), `${MODEL}: the stand-ins name the port: ${used.filter((x) => /HDMI|GIO/.test(x))}`);
  ok(attached(hpd.irq)[0] === 1 << 5 && attached(hpd.irq)[1] !== 0, `${MODEL}: the display init attached the pin's IRQ ${hpd.irq} at level 5: ${attached(hpd.irq)}`);
  ok(attached(irq)[0] === 0, `${MODEL}: IRQ ${irq} is not attached before the plug`);
  ok(s.hdmi_status().edid_state === '0x0' && s.hdmi_status().cable === 'out', `${MODEL}: before the plug ${JSON.stringify(s.hdmi_status())}`);
  const taken0 = intc.sync().length;
  // E143: the SCDC write's poll's end and IRQ 239's handler (as hdmiCamapp3Session)
  const scdc = [];
  let handled = 0;
  if (MODEL === 'E143') {
    lab.observe(SCDC_POLL_END, (l, r) => { scdc.push({ psw: r.psw >>> 0, d0: r.d0 & 0xff, handlers: handled }); }, 'test: the SCDC poll\'s end');
    lab.observe(IRQ239_HANDLER, () => { handled++; }, 'test: IRQ 239\'s handler');
  }
  const rec = pl.run_input({ type: 'hdmi', action: 'plug' });
  const taken = intc.sync().slice(taken0).map((x) => x[0] ?? x).filter((n) => n === irq || n === hpd.irq);
  // S-OUTDEV opens the device at the step's end: the settle is one slice here, in slices under camapp 3 (hdmi_settle)
  ok(rec.wait?.slices === 1, `${MODEL}: under control camapp 1 the plug's settle is one slice: ${rec.wait?.slices}`);
  ok(rec.kind === 'hdmi' && rec.hdmi?.edid_state === '0xf0' && rec.hdmi?.ddc_reads === 2 && rec.hdmi?.cable === 'in', `${MODEL}: the plug ends with the EDID read and parsed: ${JSON.stringify(rec.hdmi)}`);
  // E143, E146, E147 (S-OUTDEV): IRQ 239 a third time for the SCDC write's bits 7, 6 (A-HDMIDDCW), taken inside its
  // poll since the DISPLAY task runs it at a task's PSW (H-TASKPSW; with PSW 0 it waited and merged with the next), a
  // fourth for the HDMI open's update (UPDCTRL, "Update Done"); AUD_EXEC's reply answered by S-HDMIAUD where AUD_MAIN
  // does not run (no audio hardware: E146 and E147 with CPU 2 stood in, their default; with --cpu2 native their
  // --audio auto runs it, docs/hle-gaps/4.1.md 4.1.35, 4.1.37), else by AUD_MAIN; on E146 and E147 the calibration
  // word taken as set (A-HDMICAL) where the start had the USB cable in: the boot reads the word only while the switch
  // 0x0400 reads 0, a cable in (docs/hle-gaps/4.9.md 4.9.1); with no cable, the bodies' default since
  // docs/hle-gaps/4.7.md 4.7.23, it is not read and the plug opens HDMI as on E143
  const opens = ['E143', 'E146', 'E147'].includes(MODEL), aud = !s.audio_hw, calib = MODEL !== 'E143' && cableAtStart;
  ok(JSON.stringify(taken) === JSON.stringify([hpd.irq, irq, irq, ...(opens ? [irq, irq] : [])]), `${MODEL}: the CPU takes IRQ ${hpd.irq}, then IRQ ${irq} for each E-DDC read${opens ? ', for the SCDC write and for the open\'s update' : ''}: ${JSON.stringify(taken)}`);
  if (MODEL === 'E143') {
    ok(scdc.length === 1 && scdc[0].psw === 0xf00 && scdc[0].d0 === 0xc0 && scdc[0].handlers === 3 && handled === 4,
      `E143: the SCDC write's poll ends at PSW 0xf00 with 0x94's bits 7 and 6, IRQ 239's handler taken the third time before its end, the fourth after: ${JSON.stringify({ scdc, handled })}`);
  }
  ok(attached(irq)[0] === 1 << 5 && attached(irq)[1] !== 0, `${MODEL}: the HDMI init attached IRQ ${irq} at level 5: ${attached(irq)}`);
  ok(JSON.stringify(rec.uiin_codes) === '["0x02020501"]', `${MODEL}: UI_IN forwards the connect report: ${JSON.stringify(rec.uiin_codes)}`);
  ok((rec.dispq ?? []).some((d) => d.cmd === 18), `${MODEL}: the camera application sends DISPLAY cmd 18: ${JSON.stringify(rec.dispq ?? [])}`);
  // the logs the lab expects (display.mjs EXPECTED_ERRLOG: E143's movie time query with the card native) aside
  const own = Object.keys(rec.errlog ?? {}).filter((c) => !EXPECTED_ERRLOG.has(parseInt(c, 16)));
  ok(own.length === 0, `${MODEL}: no errlog: ${JSON.stringify(rec.errlog)}`);
  if (MODEL === 'E143') {
    const rd = (a, n) => [...lab.sim.read(a, n)], P = E143_PARSE, edid = sinkEdid();
    ok(JSON.stringify(rd(P.mfg, 2)) === JSON.stringify([edid[8], edid[9]]) && JSON.stringify(rd(P.product, 2)) === JSON.stringify([edid[10], edid[11]]),
      `E143: manufacturer and product as the EDID's bytes 8..11: ${rd(P.mfg, 4)}`);
    ok(JSON.stringify(rd(P.serial, 4)) === JSON.stringify([...edid.subarray(12, 16)]) && JSON.stringify(rd(P.date, 4)) === JSON.stringify([...edid.subarray(16, 20)]),
      `E143: the serial, week, year, version and revision: ${rd(P.serial, 8)}`);
    ok(String.fromCharCode(...rd(P.name, 13)) === `${SINK_NAME}\n`.padEnd(13, ' '), `E143: the 13 bytes of the third descriptor's text: ${JSON.stringify(String.fromCharCode(...rd(P.name, 13)))}`);
    ok(rd(P.ext, 1)[0] === 1, `E143: one extension: ${rd(P.ext, 1)}`);
    ok(JSON.stringify(rd(P.cea, 8)) === JSON.stringify([2, 3, 20, 0, 1, 1, 1, 1]), `E143: the CTA-861 tag, revision, timing offset, underscan, basic audio, YCbCr 4:4:4 and 4:2:2, native timings: ${rd(P.cea, 8)}`);
    ok(JSON.stringify(rd(P.vics, 6)) === JSON.stringify([SINK_VICS.length, 0x80 | SINK_VICS[0], ...SINK_VICS.slice(1)]), `E143: the VIC count and list: ${rd(P.vics, 6)}`);
  }
  if (opens) {
    // the output switch (S-OUTDEV): TRA 588 for the HDMI output, CapIod's open natively (DISPLAY cmd 45), the HDMI
    // device alone open in format 13 (VIC 16, 1080p at 59.94 Hz), the SCDC write, S-PROP following CapIod's 16
    const outdev = (rec.camapp ?? []).filter(([k]) => k === 'outdev').map(([, x]) => x);
    ok(outdev.some((x) => /^TRA 588: event 224 \{8, 0, 0\}/.test(x)) && outdev.some((x) => /property 4513 = 16/.test(x)), `${MODEL}: S-OUTDEV took TRA 588 for the HDMI output: ${JSON.stringify(outdev)}`);
    ok((rec.dispq ?? []).some((d) => d.cmd === 45) && lab.sim.u32(OPENED_WORD) === 0x0d000004, `${MODEL}: DISPLAY cmd 45 opened the HDMI device alone: ${JSON.stringify(rec.dispq)}, opened 0x${lab.sim.u32(OPENED_WORD).toString(16)}`);
    // (S-OUTDEV runs at the step's end, after the step's record took the port's status)
    const st = s.hdmi_status();
    ok(JSON.stringify(st.open) === JSON.stringify({ period_us: 16683, vtotal: 1125, line_ns: 14829, format: 13 }) && st.scdc_writes === 1, `${MODEL}: the open's format and timing, one SCDC write: ${JSON.stringify(st)}`);
    ok(lab.props.get(lab.prop_device) === 16, `${MODEL}: S-PROP's output-device property follows CapIod's write: ${lab.props.get(lab.prop_device)}`);
    const useds = pl.stand_ins_in_use();
    ok(['S-OUTDEV', ...(aud ? ['S-HDMIAUD'] : [])].every((x) => useds.includes(x)) && useds.includes('A-HDMICAL') === calib,
      `${MODEL}: the stand-ins list S-OUTDEV${aud ? ', S-HDMIAUD' : ''}, ${calib ? 'and' : 'not'} A-HDMICAL (the cable ${cableAtStart ? 'in' : 'out'} at the start): ${useds.filter((x) => /OUTDEV|HDMI/.test(x))}`);
    s.idle_slice(lab.lab_time() + 100e6);
    const b = lab.vsc.bank(0, true), x = (n) => b.get(n) >>> 0;
    ok(x('SYNC1') === 0x1000001 && x('SYNC2') === 1125 && x('SYNC3') === 5 && x('SYNC6') === ((44 << 16) | 2200) && x('VIDEOAREA1') === ((192 << 16) | 1920) && x('VIDEOAREA2') === ((41 << 16) | 1080) && x('DMAEN') === 0,
      `${MODEL}: VSC channel 0 latched for 1080p: ${JSON.stringify(Object.fromEntries(['SYNC1', 'SYNC2', 'SYNC3', 'SYNC6', 'VIDEOAREA1', 'VIDEOAREA2', 'DMAEN'].map((n) => [n, '0x' + x(n).toString(16)])))}`);
    const c = lab.compose('hdmi', true, true), hd = c.header;
    ok(c.status === 'NONE' && hd.width === 1920 && hd.height === 1080 && hd.ox === 192 && hd.oy === 41 && hd.drawn === 0 && c.errors.length === 1 && c.errors[0].name === 'UNWRITTEN' && c.errors[0].offset === 0x4e0,
      `${MODEL}: channel 0 composes its 1920 x 1080 window at (192, 41), no plane drawn (OSDCP2 unwritten): ${c.status} ${JSON.stringify(hd)} ${JSON.stringify(c.errors)}`);
  }
  for (const [inp, want] of [[{ type: 'hdmi', action: 'plug' }, /in already/], [{ type: 'switch', id: 'fw_0501', value: 1 }, /firmware's own/]]) {
    let e = null;
    try { pl.run_input(inp); } catch (x) { e = x; }
    ok(e?.name === 'ValueError' && want.test(e.message), `${MODEL}: ${JSON.stringify(inp)} is refused: ${e?.message ?? 'accepted'}`);
  }
  // the unplug (A-HDMI-1): IRQ 239 (the pin's interrupt is off since the plug), both pairs' callbacks, the hot-plug
  // handler finds detect low and sends the disconnect report; the HDMI device stays open (D/X: nothing switches back)
  const t1 = intc.sync().length, e1 = lab.kernel.errors.length;
  const un = pl.run_input({ type: 'hdmi', action: 'unplug' });
  const taken1 = intc.sync().slice(t1).map((x) => x[0] ?? x).filter((n) => n === irq || n === hpd.irq);
  ok(un.kind === 'hdmi' && un.hdmi?.cable === 'out' && JSON.stringify(un.uiin_codes) === '["0x02020501"]', `${MODEL}: the unplug ends with the disconnect report: ${JSON.stringify(un.hdmi)} ${JSON.stringify(un.uiin_codes)}`);
  ok(JSON.stringify(taken1) === JSON.stringify([irq]), `${MODEL}: the unplug's interrupt is IRQ ${irq} alone: ${JSON.stringify(taken1)}`);
  const own1 = lab.kernel.errors.slice(e1).filter(([c]) => !EXPECTED_ERRLOG.has(c)).map(([c]) => '0x' + c.toString(16));
  ok(own1.length === 0 && !(un.camapp ?? []).some(([k]) => k === 'outdev'), `${MODEL}: no errlog and no output change after the unplug: ${JSON.stringify(own1)}`);
  if (opens) ok(lab.sim.u32(OPENED_WORD) === 0x0d000004, `${MODEL}: the HDMI device stays open: 0x${lab.sim.u32(OPENED_WORD).toString(16)}`);
  {
    let e = null;
    try { pl.run_input({ type: 'hdmi', action: 'unplug' }); } catch (x) { e = x; }
    ok(e?.name === 'ValueError' && /out already/.test(e.message), `${MODEL}: a second unplug is refused: ${e?.message ?? 'accepted'}`);
  }
  pl.close_session();
  // the negative control: the base block's checksum off by one, the plug made the input's way by hand
  pl = open(); s = pl.session; lab = s.lab;
  const edid = sinkEdid({ checksum: false }), e0 = lab.kernel.errors.length, c0 = lab.uiin_codes.length;
  lab.sim.write(HDMI_WINDOW + EDID, edid);
  lab.sim.write(HDMI_WINDOW + W_EDID_LEN, le32(edid.length));
  lab.cpu_store(HDMI_DOORBELL, (PLUG << 24) >>> 0);
  s.idle_slice(lab.lab_time() + 100e6);
  const errs = lab.kernel.errors.slice(e0).filter(([c]) => !EXPECTED_ERRLOG.has(c)).map(([c]) => '0x' + c.toString(16));
  ok(s.hdmi_status().ddc_reads === 6 && s.hdmi_status().edid_state === '0xff', `${MODEL}: a bad checksum: six reads of block 0, EDID state 0xff: ${JSON.stringify(s.hdmi_status())}`);
  ok(JSON.stringify(errs) === JSON.stringify(['0x37009108', '0x37008206']), `${MODEL}: the errlog of the read and of the hot-plug handler: ${JSON.stringify(errs)}`);
  ok(lab.uiin_codes.slice(c0).some(([, c]) => c === 0x02020501), `${MODEL}: the connect report is still sent: ${JSON.stringify(lab.uiin_codes.slice(c0))}`);
  // the application still asks for the HDMI output (S-OUTDEV), and CapIod opens nothing (X)
  if (opens) ok(s.camapp.outdev_done.length === 1 && lab.sim.u32(OPENED_WORD) === 1, `${MODEL}: after a failed EDID read CapIod opens nothing: ${JSON.stringify(s.camapp.outdev_done)}, opened 0x${lab.sim.u32(OPENED_WORD).toString(16)}`);
  pl.close_session();
  // A-HDMICAL with the cable in at the start (usb_idle in), E146 and E147: the boot's read of the calibration word
  // (the switch 0x0400 at 0) is answered, so the stand-in is listed from the start; with no cable it is not (above)
  if (MODEL !== 'E143') {
    const p2 = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1', hdmi: 'on' }, { ...env, usb_idle: 'in' });
    p2.open_session();
    const u2 = p2.stand_ins_in_use();
    ok(p2.session.usb_cable_in() && u2.includes('A-HDMICAL') && p2.session.camapp.calib_answered > 0,
      `${MODEL}: with the cable in at the start A-HDMICAL answers the boot's read (${p2.session.camapp.calib_answered}): ${u2.filter((x) => /HDMI/.test(x))}`);
    p2.close_session();
  }
}

// Control camapp 3 (E143; docs/hle-gaps/4.9.md 4.9.3): setOutputType's branch for the device state 12, "HDMI&ANOTHER
// HDMI_SIZE_HDMI_1920X1080" (D: the print's string 0x6132a9b0 at run time, loaded at this site), and the palette
// set's warning for a palette already set (0x501dc789..0x501dc7a0: errlog 0x3700140c (3, 4171, device code, palette))
const SET_OUTPUT_HDMI = 0x510C4F1D, PALETTE_AGAIN = 0x3700140C, HDMI_CODE = 0x0D000004;
const nonBackground = (raw, bg) => {
  const px = new Uint32Array(raw.buffer, raw.byteOffset, raw.length >> 2);
  let n = 0;
  for (const p of px) if ((p & 0xFFFFFF) !== bg) n++;
  return [n, px.length];
};
export async function hdmiCamapp3Session() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  // a session that throws is one failed check, not the end of bin/test.mjs's run (as test_camapp.mjs's sessions)
  try { await camapp3Body(ok, bad); } catch (e) { ok(false, `session: ${e.message.slice(0, 600)}`); }
  return { checks, bad };
}
const SCDC_POLL_END = 0x501D51F7, SCDC_POLL_LOOP = 0x501D51D7, IRQ239_HANDLER = 0x501D508A;
async function camapp3Body(ok, bad) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  if (MODEL !== 'E143') { bad.push(`control camapp 3's HDMI output is E143's here, not ${MODEL}'s`); return; }
  // the default display mode (K-DISPTASK on E143): the HDMI open runs on the DISPLAY task with IRQ 239 acceptable and
  // its SCDC write's poll ends at its first read (A-HDMIDDCW; docs/hle-gaps/4.1.md 4.1.22)
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1', hdmi: 'on' }, env);
  pl.camapp_components = true; pl.camapp_native_tra = true;
  pl.open_session();
  const s = pl.session, lab = s.lab, ca = s.camapp;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const own = (e0) => lab.kernel.errors.slice(e0).filter(([c]) => !EXPECTED_ERRLOG.has(c));
  let layouts = 0;
  lab.observe(SET_OUTPUT_HDMI, () => { layouts++; }, 'test: setOutputType\'s HDMI layout');
  // the SCDC write's poll ends (0x501d51f7, D) on the DISPLAY task at PSW 0xf00 with the bits its read returned, and
  // IRQ 239's handler (0x501d508a) is taken after that read (A-HDMIDDCW)
  const scdc = [], irq239 = [];
  lab.observe(SCDC_POLL_END, (l, r) => { scdc.push({ psw: r.psw >>> 0, d0: r.d0 & 0xff, task: lab.display_task?.running() ?? null, handlers: irq239.length }); }, 'test: the SCDC poll\'s end');
  lab.observe(IRQ239_HANDLER, (l, r) => { irq239.push(r.psw >>> 0); }, 'test: IRQ 239\'s handler');
  ca.tra_native.splice(0);
  const e0 = lab.kernel.errors.length;
  // the plug; then 2 s, past the display's 1 s guard between two device changes (0x62a3541c, set by the open at
  // 0x501c3d17, cleared by its 1000 ms timer's handler 0x501c5075, X), which a DISPLAY run in the lab waits out in
  // vain (errlog 0x37003119, 0x501c3cc1)
  // (the step ends with the second of its two output changes done, play.mjs hdmi_rest)
  const rec = pl.run_input({ type: 'hdmi', action: 'plug' });
  ok(rec.output_rest?.both === true && lab.sim.u32(OPENED_WORD) === (HDMI_CODE | 1) >>> 0 && pl.stand_ins_in_use().includes('H-CHAINREST'),
    `the plug's step ends with the HDMI device and the TFT open: 0x${lab.sim.u32(OPENED_WORD).toString(16)} ${JSON.stringify(rec.output_rest)}`);
  idle(2000);
  ok(scdc.length === 1 && scdc[0].psw === 0xf00 && scdc[0].d0 === 0xc0 && scdc[0].task === true && scdc[0].handlers === 3 && irq239.length === 4 && irq239.every((p) => p === 0xd00),
    `the SCDC write's poll ends on the DISPLAY task at PSW 0xf00 with 0x94's bits 7 and 6, IRQ 239's handler taken (at IM 5) after its read and before its end, the third after the two E-DDC reads, the fourth the update's: ${JSON.stringify({ scdc, irq239 })}`);
  const dt = lab.display_task;
  ok(dt !== null && dt.taken.some((x) => x.cmd === 45) && dt.hdmi_opens.length === 1 && dt.hdmi_opens[0].cmd === 45 && pl.stand_ins_in_use().includes('A-HDMIDDCW'),
    `the DISPLAY task (K-DISPTASK) ran DISPLAY cmd 45 and set channel 0's line time once; A-HDMIDDCW in use: ${JSON.stringify(dt?.hdmi_opens ?? null)}`);
  const tra = ca.tra_native.splice(0).filter(([id]) => id === 588);
  ok(tra.length === 2 && tra.every(([, , res]) => res === 0) && !ca.outdev_done.length && !pl.stand_ins_in_use().includes('S-OUTDEV'),
    `the plug's two TRA 588 (the HDMI output, then HDMI and the TFT) answered 0 by the component, no S-OUTDEV: ${JSON.stringify(tra)}`);
  const follow = (rec.camapp ?? []).filter(([k, x]) => k === 'outdev' && /^S-PROP: property \d+ = /.test(x)).map(([, x]) => +x.match(/= (\d+)/)[1]);
  ok(JSON.stringify(follow) === '[16,17]' && lab.props.get(lab.prop_device) === 17, `S-PROP follows CapIod's writes 16, 17: ${JSON.stringify(follow)}, now ${lab.props.get(lab.prop_device)}`);
  const opens = (rec.dispq ?? []).filter((d) => d.cmd === 45);
  ok(opens.length === 2 && JSON.stringify(opens[0].hdmi_line) === JSON.stringify({ period_us: 16683, vtotal: 1125, line_ns: 14829, format: 13 }) && !opens[1].hdmi_line,
    `two DISPLAY cmd 45, the first opening the HDMI device and setting channel 0's line time at its end: ${JSON.stringify(opens.map((d) => d.hdmi_line ?? null))}`);
  ok(lab.sim.u32(OPENED_WORD) === (HDMI_CODE | 1) >>> 0, `the HDMI device and the TFT open: 0x${lab.sim.u32(OPENED_WORD).toString(16)}`);
  ok(layouts === 2, `setOutputType lays the GUI out for HDMI 1920 x 1080 at each change (${SET_OUTPUT_HDMI.toString(16)}): ${layouts}`);
  // the second open re-sends the HDMI device's palettes while they are still marked set (X; whether the camera logs
  // them too is open: docs/hle-gaps/4.9.md 4.9.3)
  const errs = own(e0).map(([c, , a]) => [c, ...a.slice(0, 4)]);
  ok(JSON.stringify(errs) === JSON.stringify([0, 1, 2].map((i) => [PALETTE_AGAIN, 3, 4171, HDMI_CODE, i])),
    `the errlog: the palette set's warning for the HDMI device's palettes 0..2 alone: ${JSON.stringify(errs.map((x) => x.map((v) => '0x' + (v >>> 0).toString(16))))}`);
  // channel 0: latched CTRL3 0x41, which A13 refuses; with A15 (the session's --a15 on) the GUI's three planes
  const b = lab.vsc.bank(0, true), bg = b.get('BG') >>> 0;
  const c0 = lab.compose('hdmi', true, true);
  ok(c0.status === 'FEATURE_UNOBSERVED' && c0.errors.length === 1 && c0.errors[0].offset === 8 && c0.errors[0].value === 0x41,
    `without A15 channel 0's CTRL3 0x41 is refused: ${c0.status} ${JSON.stringify(c0.errors)}`);
  lab.vsc.set_assume(0, lab.vsc.assumed(0) | 1);
  const c = lab.compose('hdmi', true, true), hd = c.header;
  const planes = ['OSD1', 'OSD2', 'OSD3'].map((p) => c.planes[p]);
  const [n, total] = c.raw.length ? nonBackground(c.raw, bg) : [0, 0];
  ok(c.status === 'NONE' && hd.width === 1920 && hd.height === 1080 && hd.ox === 192 && hd.oy === 41 && (hd.assumed & 1) && hd.drawn > 0
    && c.errors.every((e) => e.name === 'PAL_UNWRITTEN'),
    `channel 0 composes its 1920 x 1080 window at (192, 41) under A15 with planes drawn: ${c.status} ${JSON.stringify(hd)} ${JSON.stringify(c.errors)}`);
  ok(planes.every((p) => p?.result === 'drawn' && p.w === 1920 && p.h === 1080), `the GUI's three OSD planes at 1920 x 1080: ${JSON.stringify(c.planes)}`);
  ok(n > total / 100 && n < total / 2, `the GUI's pixels on channel 0 (background 0x${bg.toString(16)}): ${n} of ${total}`);
  // the unplug: the application's own change back to the TFT (TRA 588, CapIod's property 1, DISPLAY cmd 45)
  const e1 = lab.kernel.errors.length;
  const un = pl.run_input({ type: 'hdmi', action: 'unplug' });
  idle(1000);
  const tra1 = ca.tra_native.splice(0).filter(([id]) => id === 588);
  const follow1 = (un.camapp ?? []).filter(([k, x]) => k === 'outdev' && /^S-PROP: property \d+ = /.test(x)).map(([, x]) => +x.match(/= (\d+)/)[1]);
  ok(tra1.length === 1 && tra1[0][2] === 0 && JSON.stringify(follow1) === '[1]' && lab.sim.u32(OPENED_WORD) === 1 && (un.dispq ?? []).filter((d) => d.cmd === 45).length === 1,
    `the unplug returns to the TFT: TRA 588 ${JSON.stringify(tra1)}, property ${JSON.stringify(follow1)}, opened 0x${lab.sim.u32(OPENED_WORD).toString(16)}, ${JSON.stringify((un.dispq ?? []).map((d) => d.cmd))}`);
  ok(own(e1).length === 0, `no errlog at the unplug: ${JSON.stringify(own(e1).map(([x]) => '0x' + x.toString(16)))}`);
  let tft = null;
  try { tft = s.frame('next', true); } catch (e) { bad.push(`the TFT's frame after the unplug: ${e.message}`); }
  if (tft) {
    const [m, all] = nonBackground(tft[2], lab.vsc.bank(2, true).get('BG') >>> 0);
    ok(tft[0] === 900 && tft[1] === 600 && m > all / 100, `the TFT shows the GUI again: ${tft[0]} x ${tft[1]}, ${m} of ${all} pixels not background`);
  }
  pl.close_session();
  // the control: S-PROP held at the panel's value through the plug (its follow refused): getDisplayDeviceState reads
  // 1, setOutputType takes the branch 0x510c5531 and lays nothing out on channel 0
  const cl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1', hdmi: 'on' }, env);
  cl.camapp_components = true; cl.camapp_native_tra = true;
  cl.open_session();
  {
    const s2 = cl.session, lab2 = s2.lab;
    Object.defineProperty(s2.camapp, 'prop_follow', { get: () => false, set: () => {} });
    let hdmi2 = 0, other2 = 0;
    lab2.observe(SET_OUTPUT_HDMI, () => { hdmi2++; }, 'test: setOutputType\'s HDMI layout');
    lab2.observe(0x510C5531, () => { other2++; }, 'test: setOutputType\'s other branch');
    cl.run_input({ type: 'hdmi', action: 'plug' });
    const c2 = lab2.compose('hdmi', true, true);
    ok(hdmi2 === 0 && other2 === 1 && c2.status === 'NONE' && c2.header.drawn === 0,
      `control, S-PROP not following: no HDMI layout (${hdmi2}, other branch ${other2}), channel 0 without planes: ${c2.status} ${JSON.stringify(c2.header)}`);
  }
  cl.close_session();
  // the control for A-HDMIDDCW: the DDC write's done bits set at its command, as the model had them until 2026-12-03:
  // IRQ 239's handler takes them before the poll's first read and the poll spins (stopped here at its 1000th pass)
  const cw = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1', hdmi: 'on' }, env);
  cw.camapp_components = true; cw.camapp_native_tra = true;
  cw.open_session();
  {
    const lab3 = cw.session.lab, dev = lab3.sim.m.devices.hdmi, write0 = dev.ddcWrite.bind(dev);
    dev.ddcWrite = () => { write0(); dev.reg[0x94] |= dev.ddcPending; dev.ddcPending = 0; };
    let passes = 0, err = null;
    lab3.observe(SCDC_POLL_LOOP, () => { if (++passes >= 1000) throw new Error(`test: the SCDC poll's ${passes}th pass`); }, 'test: the SCDC poll\'s loop');
    try { cw.run_input({ type: 'hdmi', action: 'plug' }); } catch (e) { err = e.message; }
    ok(err !== null && /SCDC poll's 1000th pass/.test(err) && dev.reg[0x94] === 0,
      `control, the write's bits at its command: the handler clears them (0x94 0x${dev.reg[0x94].toString(16)}) and the poll spins: ${err?.slice(0, 200)}`);
  }
  cw.close_session();
  // the plug's end (the default control): a session's first input, then once more in each eighth of the TFT's frame. Its
  // step ends with both devices open and the TFT's frame composed. The control, the mutant no-chain-rest: it ends
  // between the two output changes, the HDMI device alone open, and the TFT's frame is refused there (its channel
  // closed: ch 2, CTRL 0x0004) once a frame has latched that. The TFT closes about half a frame before the end on E143
  // (X: refused at four of the eight), more than one before it on E146 and E147, so one plug alone shows it by luck
  const PHASES = 8, IDLE = (pl, to) => { const { session: s, session: { lab } } = pl; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  for (const x_mutant of [undefined, 'no-chain-rest']) {
    const cf = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, hdmi: 'on', ...(x_mutant ? { x_mutant } : {}) }, env);
    cf.open_session();
    const { session: s, session: { lab } } = cf, tft = lab.sim.m.devices.vsc.ch[2], seen = [];
    for (let k = -1; k < PHASES; k++) {
      if (k >= 0) {
        cf.run_input({ type: 'hdmi', action: 'unplug' });
        IDLE(cf, lab.lab_time() + 1200e6);
        const frame = tft.curLen * tft.curLineNs;
        IDLE(cf, Math.round(tft.frameStart + frame * (1 + k / PHASES)));
      }
      const r = cf.run_input({ type: 'hdmi', action: 'plug' }), opened = lab.sim.u32(OPENED_WORD) >>> 0;
      let err = null;
      try { s.frame('boundary', true); } catch (e) { err = e.message; }
      seen.push({ opened: opened.toString(16), both: r.output_rest?.both ?? null, frame: err === null ? 'composed' : /FEATURE_UNOBSERVED pc \S+ ch 2 off 0x0004/.test(err) ? 'closed' : err.slice(0, 160) });
      IDLE(cf, lab.lab_time() + 2000e6);                                    // past the display's guard between two device changes
    }
    const one = (HDMI_CODE >>> 0).toString(16), two = ((HDMI_CODE | 1) >>> 0).toString(16), n = (f) => seen.filter((x) => x.frame === f).length;
    ok(x_mutant ? seen.every((x) => x.opened === one && x.both === null) && n('closed') > 0 && n('closed') + n('composed') === seen.length
      : seen.every((x) => x.opened === two && x.both === true && x.frame === 'composed'),
    `the plug at ${seen.length} times${x_mutant ? `, the mutant ${x_mutant} (control)` : ''}: ${JSON.stringify(seen)}`);
    cf.close_session();
  }
}

// The keys with the cable in, on each body with the port (docs/hle-gaps/4.9.md 4.9.9)
const A20_BIT = 8, A19_BIT = 4, A_HILIGHT_OFF_BIT = 64, HILIGHT1_OFF = 0x5D0, FACE_COLOUR_OFFS = [0xD00, 0xD1C];
export async function hdmiMenuSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  try { await menuBody(ok, bad); } catch (e) { ok(false, `${(await import('../src/fw/model.mjs')).MODEL}: session: ${e.message.slice(0, 600)}`); }
  return { checks, bad };
}
const DETAIL = 'SS_PLAY_SINGLE/ID_ST_DISP_DETAIL', NO_PICTURE = 'SS_PLAY_SINGLE/ID_ST_NO_PICTURE';
async function menuBody(ok, bad) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const open = () => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: 'auto', hdmi: 'on' }, env);
    pl.open_session();
    return pl;
  };
  const idle = (pl, ms) => { const { session: s } = pl, { lab } = s, to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const key = (pl, id) => { pl.run_input({ type: 'key', id, action: 'down' }); idle(pl, 150); pl.run_input({ type: 'key', id, action: 'up' }); idle(pl, 400); };
  // the plug, then 2 s: past the display's guard between two device changes (hdmiCamapp3Session)
  const plug = (pl) => { const r = pl.run_input({ type: 'hdmi', action: 'plug' }); idle(pl, 2000); return r; };
  const pl = open(), s = pl.session, lab = s.lab, dev = lab.sim.m.devices.hdmi;
  // the infoframe's writes, by the step that made them (the checksum is stored last)
  const packets = [], write0 = dev.write.bind(dev);
  let step = 'plug';
  dev.write = (off, v, w, dbg) => { write0(off, v, w, dbg); if (off === DRM && !((dev.lanes >>> 16) & 8)) packets.push(step); };
  const { output_rest } = plug(pl);
  ok(output_rest?.both === true, `${MODEL}: the plug's step ends with the HDMI device and the TFT open: ${JSON.stringify(output_rest)}`);
  lab.vsc.set_assume(0, lab.vsc.assumed(0) | 1);                       // A15, as hdmiCamapp3Session
  const bg = lab.vsc.bank(0, true).get('BG') >>> 0;
  const shown = (c) => c.status === 'NONE' && c.header.width === 1920 && c.header.height === 1080 && c.errors.every((e) => e.name === 'PAL_UNWRITTEN');
  const at = (off) => (c) => c.errors.some((e) => e.name === 'FEATURE_UNOBSERVED' && e.offset === off);
  const without = (bit) => {
    const bits = lab.vsc.assumed(0);
    lab.vsc.set_assume(0, bits & ~bit);
    const c = lab.compose('hdmi', true, true);
    lab.vsc.set_assume(0, bits);
    return c;
  };
  const gui = () => lab.state_names.get(lab.state());
  const pics = {};
  const take = (name) => {
    const c = lab.compose('hdmi', true, true), [n, total] = c.raw.length ? nonBackground(c.raw, bg) : [0, 1];
    ok(shown(c) && c.header.drawn > 0, `${MODEL}: channel 0 composed after ${name}: ${c.status} ${JSON.stringify(c.header)} ${JSON.stringify(c.errors.slice(0, 3))}`);
    pics[name] = { n, total, raw: c.raw, drawn: c.header.drawn, assumed: c.header.assumed };
    return pics[name];
  };
  take('the plug');
  const errs = [];
  const run = (id, name) => {
    const e0 = lab.kernel.errors.length;
    step = name;
    key(pl, id);
    // the shot logs what it logs with no cable in (X, E143: the same codes), so its log is not looked at here
    if (id !== 's2') errs.push(...lab.kernel.errors.slice(e0).filter(([c]) => !EXPECTED_ERRLOG.has(c)).map(([c]) => c >>> 0));
    return take(name);
  };
  const same = (a, b) => Buffer.compare(Buffer.from(a.raw.buffer, a.raw.byteOffset, a.raw.length), Buffer.from(b.raw.buffer, b.raw.byteOffset, b.raw.length)) === 0;
  const menu = run('menu', 'MENU'), down = run('down', 'DOWN'), back = run('menu', 'MENU back');
  ok(menu.n === menu.total && down.n === down.total && !same(menu, down), `${MODEL}: the menu fills the 1080p picture and DOWN changes it: ${menu.n}, ${down.n} of ${menu.total}`);
  ok(back.n === pics['the plug'].n && back.drawn === pics['the plug'].drawn, `${MODEL}: the shooting screen after the menu as before it: ${back.n} pixels, ${pics['the plug'].n} before`);
  const r = dev.reg.subarray(DRM, DRM_LAST + 1), sum = r.reduce((a, x) => a + x, 0) & 0xff;
  ok(packets.length === 1 && /^MENU/.test(packets[0]) && r[0] === 0x87 && r[1] === 1 && r[2] === 26 && sum === 0 && r.subarray(4).every((x) => x === 0) && (dev.reg[0x203] & 1) && (dev.reg[0x205] & 1),
    `${MODEL}: the menu sends the Dynamic Range and Mastering infoframe once: type 0x87, version 1, length 26, a checksum, transfer function 0, its packet on: ${JSON.stringify(packets)} ${[...r].map((x) => x.toString(16))}`);
  const play = run('play', 'PLAY'), noA20 = without(A20_BIT | A_HILIGHT_OFF_BIT);
  ok(play.n === play.total && (play.assumed & A20_BIT), `${MODEL}: playback on channel 0 under A20: ${play.n} pixels, assumed ${play.assumed}`);
  // (A-HILIGHT-1 takes the unit written off too, so the control drops both)
  ok(noA20.status === 'FEATURE_UNOBSERVED' && at(HILIGHT1_OFF)(noA20),
    `${MODEL}: control, channel 0 without A20 and A-HILIGHT-1: playback's HILIGHT1 refused: ${noA20.status} ${JSON.stringify(noA20.errors.slice(0, 2))}`);
  const before = gui(), info = run('info', 'INFO');
  ok(before === NO_PICTURE && gui() === NO_PICTURE && same(info, play), `${MODEL}: with no picture on the card INFO changes nothing: ${before}, ${gui()}, the same picture ${same(info, play)}`);
  const live = run('play', 'PLAY back');
  ok(live.n === back.n, `${MODEL}: the shooting screen after playback: ${live.n} pixels, ${back.n} before`);
  run('s1', 'S1');
  run('s2', 'S2');
  idle(pl, 1500);
  const noA19 = without(A19_BIT);
  ok(noA19.status === 'FEATURE_UNOBSERVED' && FACE_COLOUR_OFFS.every((o) => at(o)(noA19)), `${MODEL}: control, channel 0 without A19: the shot's face-plane colours refused: ${noA19.status} ${JSON.stringify(noA19.errors.slice(0, 2))}`);
  const pic = run('play', 'PLAY of the shot');
  ok(pic.drawn & 1, `${MODEL}: playback shows the picture taken as channel 0's IMG1: drawn ${pic.drawn}`);
  // INFO over the picture, to its detail view, whose highlight unit is drawn on channel 0 as on the panels (A-HILIGHT-1,
  // A-HILIGHT-2; test_hilight.mjs), and round again; the other views have the unit off
  const infos = Array.from({ length: 5 }, (_, k) => { const p = run('info', `INFO ${k + 1} on the picture`); return { gui: gui(), on: Boolean(p.assumed & A_HILIGHT_ON_BIT), other: !same(p, pic) }; });
  ok(infos.some((x) => x.gui === DETAIL) && infos.some((x) => x.gui !== DETAIL) && infos.every((x) => x.on === (x.gui === DETAIL)) && infos.every((x) => x.gui !== DETAIL || x.other),
    `${MODEL}: INFO's detail view has its highlight unit on channel 0, the other views not: ${JSON.stringify(infos)}`);
  run('play', 'PLAY back again');
  ok(errs.every((c) => c === PALETTE_AGAIN), `${MODEL}: the keys log the palette set's warning alone: ${JSON.stringify([...new Set(errs)].map((c) => '0x' + c.toString(16)))}`);
  pl.run_input({ type: 'hdmi', action: 'unplug' });
  idle(pl, 1000);
  const f = s.frame('next', true), [m, all] = nonBackground(f[2], lab.vsc.bank(2, true).get('BG') >>> 0);
  ok(lab.sim.u32(OPENED_WORD) === 1 && f[0] === 900 && f[1] === 600 && m > all / 100, `${MODEL}: the unplug returns to the TFT and its GUI: opened 0x${lab.sim.u32(OPENED_WORD).toString(16)}, ${f[0]} x ${f[1]}, ${m} of ${all} pixels`);
  pl.close_session();
  // the control: the infoframe's words refused, as the model had them until 2026-12-23
  const cl = open(), dev2 = cl.session.lab.sim.m.devices.hdmi, write2 = dev2.write.bind(dev2);
  dev2.write = (off, v, w, dbg) => (off >= DRM && off <= DRM_LAST ? dev2.txUnknown('write', off, w, v, dbg) : write2(off, v, w, dbg));
  plug(cl);
  let err = null;
  try { key(cl, 'menu'); key(cl, 'menu'); } catch (e) { err = e.message; }
  ok(err !== null && /om1\.hdmi UNKNOWN write 0x99c07ea0 size 4 value 0x00000087/.test(err), `${MODEL}: control, without the infoframe's words the menu ends the session: ${err?.slice(0, 200)}`);
  try { cl.close_session(); } catch { /* the session stopped at the refusal */ }
}

// The live view on the HDMI output (src/lab/hdmilv.mjs; docs/hle-gaps/4.9.md 4.9.9)
export async function hdmiLiveSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  try { await liveBody(ok); } catch (e) { ok(false, `${(await import('../src/fw/model.mjs')).MODEL}: session: ${e.message.slice(0, 600)}`); }
  return { checks, bad };
}
async function liveBody(ok) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { IMG_STATE, PERMIT_WORD } = await import('../src/lab/display.mjs');
  const { VIEW } = await import('../src/lab/hdmilv.mjs'), { areaFns } = await import('../src/lab/lvarea.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const open = (mutant) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: 'auto', hdmi: 'on', x_mutant: mutant }, env);
    pl.open_session();
    return pl;
  };
  const idle = (pl, ms) => { const { session: s } = pl, { lab } = s, to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const key = (pl, id) => { pl.run_input({ type: 'key', id, action: 'down' }); idle(pl, 150); pl.run_input({ type: 'key', id, action: 'up' }); idle(pl, 400); };
  const plug = (pl) => { pl.run_input({ type: 'hdmi', action: 'plug' }); idle(pl, 2000); for (const c of [0, 2]) pl.session.lab.vsc.set_assume(c, pl.session.lab.vsc.assumed(c) | 1); };
  const img0 = (lab, c) => lab.sim.u32(IMG_STATE + 3112 * c);
  // channel 0's composite and how much of VIEW holds the scene's frame as the bank has it, luma by luma (the GUI's
  // planes cover the rest)
  const [vw, vh] = VIEW.size, [vx, vy] = VIEW.at;
  const look = (pl) => {
    const { session: s } = pl, { lab } = s;
    s.scene_frame();
    const c = lab.compose('hdmi', true, true), { img } = lab;
    let same = 0;
    if (c.raw.length && img) {
      const rows = lab.bus_rows(img.base, img.stride, 2 * img.width, img.height), x0 = (img.width - vw) >> 1;
      for (let y = 0; y < vh; y++) for (let x = 0; x < vw; x++) same += c.raw[4 * ((y + vy) * 1920 + x + vx)] === rows[y][2 * (x + x0)] ? 1 : 0;
    }
    return { status: c.status, errors: c.errors.slice(0, 3), drawn: c.header.drawn, same: same / (vw * vh), raw: c.raw };
  };
  const good = (c) => c.status === 'NONE' && c.errors.every((e) => e.name === 'PAL_UNWRITTEN');
  const text = (c) => `${c.status} ${JSON.stringify(c.errors)}, drawn ${c.drawn}, ${(100 * c.same).toFixed(1)} % the scene's`;
  const live = (c) => good(c) && !!(c.drawn & 1) && c.same > 0.8;

  const pl = open(), s = pl.session, lab = s.lab;
  pl.run_input({ type: 'scene', change: { preset: 'chart', liveview: true } });
  ok(img0(lab, 0) === 0 && s.hdmi_view.sends === 0 && !(lab.sim.u32(PERMIT_WORD) & 4), `${MODEL}: with no cable the live view is the panel's alone`);
  plug(pl);
  const first = look(pl);
  ok(live(first) && s.hdmi_view.sends === 1, `${MODEL}: the plug with the live view on: channel 0 shows the scene under the GUI, one request: ${text(first)}, ${s.hdmi_view.sends}`);
  const tft = lab.compose('tft', true, true);
  ok(tft.status === 'NONE' && (tft.header.drawn & 1) && img0(lab, 2) === s.lv.start, `${MODEL}: the TFT keeps its own: ${JSON.stringify(tft.errors)} ${tft.status} drawn ${tft.header.drawn} img[0] 0x${img0(lab, 2).toString(16)}`);
  pl.run_input({ type: 'scene', change: { preset: 'moving' } });
  idle(pl, 300);
  const a = look(pl);
  idle(pl, 500);
  const b = look(pl);
  ok(live(a) && live(b) && a.raw.some((x, i) => x !== b.raw[i]) && s.hdmi_view.sends === 1, `${MODEL}: a moving scene moves on channel 0 with no further request: ${text(a)}; ${text(b)}`);
  key(pl, 's1');
  const s1 = look(pl);
  ok(live(s1), `${MODEL}: S1: ${text(s1)}`);
  key(pl, 'menu');
  const menu = look(pl);
  // (E143 takes IMG1 off channel 0; E146 and E147 keep it, with S-THROUGH's black in the bank, X)
  ok(good(menu) && s.lv.key === 'through off' && !!(menu.drawn & 1) === (MODEL !== 'E143'), `${MODEL}: the menu in the scene's place: ${s.lv.key}, ${text(menu)}`);
  key(pl, 'menu');
  // the panel's own live view does not come back here on E147 (0 in its img[0], the same with no cable), nor then channel 0's
  const back = look(pl), panel = img0(lab, 2) === s.lv.start;
  ok(good(back) && (panel ? live(back) : MODEL === 'E147' && !(back.drawn & 1)), `${MODEL}: after the menu as the panel (${panel}): ${text(back)}`);
  key(pl, 'play');
  const play = look(pl);
  ok(good(play) && !(play.drawn & 1), `${MODEL}: playback in its place, no picture on the card: ${text(play)}`);
  key(pl, 'play');
  const again = look(pl);
  ok(live(again), `${MODEL}: after playback: ${text(again)}`);
  // a shot, whose picture playback decodes into the rows of the live view's bank, left of the scene (display.mjs decoded_fit)
  key(pl, 's2');
  idle(pl, 1500);
  key(pl, 'play');
  const pic = look(pl);
  ok(good(pic) && (pic.drawn & 1), `${MODEL}: the picture taken as channel 0's IMG1: ${text(pic)}`);
  key(pl, 'play');
  const last = look(pl);
  ok(live(last), `${MODEL}: after the picture: ${text(last)}`);
  pl.run_input({ type: 'hdmi', action: 'unplug' });
  idle(pl, 1000);
  const t2 = lab.compose('tft', true, true);
  ok(lab.sim.u32(OPENED_WORD) === 1 && img0(lab, 0) === 0 && !lab.img_attach.has(0) && !(lab.sim.u32(PERMIT_WORD) & 4) && t2.status === 'NONE' && (t2.header.drawn & 1),
    `${MODEL}: the unplug leaves no attach on channel 0 and the TFT its own: opened ${lab.sim.u32(OPENED_WORD)}, img[0] ${img0(lab, 0)}, permit ${lab.sim.u32(PERMIT_WORD)}, ${t2.status} drawn ${t2.header.drawn}`);
  plug(pl);
  const second = look(pl);
  ok(live(second), `${MODEL}: a second plug: ${text(second)}`);
  // the eye at the finder and away with the cable in: the panel changes under the HDMI output, which stays; then the
  // same from playback, and the unplug at the finder. A plug on the EVF leaves the same state (0x8006)
  const eye = (value) => { pl.run_input({ type: 'switch', id: 'eye', value }); idle(pl, 500); }, HDMI = lab.sim.u32(OPENED_WORD) & 0xFF000004;
  const on = (dev, mask, prop, connect) => {
    const c = lab.compose(dev, true, true), at = [lab.sim.u32(OPENED_WORD) >>> 0, lab.props.get(lab.prop_device), lab.b2_snapshot().connect];
    return [s.device === dev && c.status === 'NONE' && at.join() === [(HDMI | mask) >>> 0, prop, connect].join(), `${s.device} ${at.map((v) => v.toString(16))}, ${c.status}`];
  };
  for (const [name, value, ...want] of [['at the finder', 1, 'evf', 2, 24, 0x8006], ['away', 0, 'tft', 1, 17, 0x8003]]) {
    eye(value);
    const [there, what] = on(...want), c = look(pl);
    ok(there && live(c), `${MODEL}: the eye ${name} with the cable in: ${what}; ${text(c)}`);
  }
  key(pl, 'play'); eye(1);
  const [there, what] = on('evf', 2, 24, 0x8006), inPlay = look(pl);
  ok(there && good(inPlay) && (inPlay.drawn & 1), `${MODEL}: the eye at the finder in playback with the cable in: ${what}; ${text(inPlay)}`);
  key(pl, 'play');
  pl.run_input({ type: 'hdmi', action: 'unplug' }); idle(pl, 1000);
  const out = lab.compose('evf', true, true);
  ok(lab.sim.u32(OPENED_WORD) === 2 && s.device === 'evf' && out.status === 'NONE' && (out.header.drawn & 1), `${MODEL}: the unplug at the finder: opened ${lab.sim.u32(OPENED_WORD)}, ${s.device}, ${out.status} drawn ${out.header.drawn}`);
  pl.close_session();

  // a shot before the plug: at PLAY the live view's request still waits for the application's histogram to end. It is
  // dropped then: playback's picture has the whole output on channel 0, and INFO's detail view measures it. Control
  // (E146 and E147; E143's application ends its through image at PLAY by ctrlAutoThrough): the request sent all the
  // same gives the picture the live view's place, and the detail view's histogram ends the session
  for (const mutant of [undefined, ...(MODEL === 'E143' ? [] : ['hdmi-late-request'])]) {
    const ps = open(mutant), sp = ps.session;
    ps.run_input({ type: 'scene', change: { preset: 'chart', liveview: true } });
    key(ps, 's2'); idle(ps, 2000);
    plug(ps);
    const { waits } = sp.hdmi_view;
    key(ps, 'play'); idle(ps, 500);
    const p = sp.lab.sim.m.devices.vsc.img1(0), at = p && [p.x0, p.y0, p.w, p.h];
    let err = null;
    try { err = ps.run_input({ type: 'key', id: 'info', action: 'down' }).error ?? null; if (!err) { idle(ps, 150); ps.run_input({ type: 'key', id: 'info', action: 'up' }); idle(ps, 500); } } catch (e) { err = e.message; }
    const view = sp.lab.state_names.get(sp.lab.state());
    ok(waits && view === DETAIL && (mutant ? JSON.stringify(at) === JSON.stringify([...VIEW.at, ...VIEW.size]) && /HIST_UNMODELLED/.test(err ?? '') : JSON.stringify(at) === '[0,0,1920,1080]' && err === null),
      `${MODEL}: a shot, the plug, PLAY and INFO${mutant ? `, the mutant ${mutant} (control)` : ''}: a request waited (${waits}), the picture at ${JSON.stringify(at)}, INFO to ${view}, ${err?.slice(0, 200) ?? 'ok'}`);
    if (!err) {
      key(ps, 'play'); idle(ps, 500);
      const c = look(ps);
      ok(live(c), `${MODEL}: and the live view is back after it: ${text(c)}`);
    }
    try { ps.close_session(); } catch { /* the session stopped */ }
  }

  // the aspect ratios whose view is larger than the scene's part (16:9 1920 x 1080, 3:2 1620 x 1080), and back: each
  // written before a shot, after which the application's histogram asks for the new area (play.mjs hist_message)
  const as = open(), sa = as.session, ASPECT = areaFns(sa.lab.image).aspect;
  as.run_input({ type: 'scene', change: { preset: 'chart', liveview: true } });
  plug(as);
  for (const [name, code, size] of [['16:9', 3, [1920, 1080]], ['3:2', 2, [1620, 1080]], ['1:1', 4, [1080, 1080]], ['4:3', 1, [1440, 1080]]]) {
    sa.set(ASPECT, code);
    idle(as, 300);
    key(as, 's2');
    idle(as, 2500);
    const c = look(as), { size: g, at } = sa.hdmi_view.sent;
    ok(good(c) && (c.drawn & 1) && JSON.stringify([g, at]) === JSON.stringify([size, [(1920 - size[0]) / 2, 0]]), `${MODEL}: Image Aspect ${name} on channel 0: ${g} at ${at}, ${c.status} ${JSON.stringify(c.errors)}, drawn ${c.drawn}`);
  }
  as.close_session();

  const cl = open('hdmi-no-view');
  cl.run_input({ type: 'scene', change: { preset: 'chart', liveview: true } });
  plug(cl);
  const none = look(cl);
  ok(good(none) && none.drawn > 0 && !(none.drawn & 1) && none.same < 0.5, `${MODEL}: control, without the attach channel 0 has the GUI alone: ${text(none)}`);
  cl.close_session();
}

// The sinks to choose from (src/lab/edid.mjs SINKS; docs/hle-gaps/4.9.md 4.9.12): the format's index, what the channel
// runs at (hdmi_line), the picture's window (format table 0x60355614) and the VIC of the AVI infoframe
const SINK_WANT = {
  '720p60': { format: 4, period_us: 16683, vtotal: 750, line_ns: 22244, size: [1280, 720], at: [260, 25], vic: 4 },
  '1080p50': { format: 14, period_us: 20000, vtotal: 1125, line_ns: 17777, size: [1920, 1080], at: [192, 41], vic: 31 },
  dvi: { format: 13, period_us: 16683, vtotal: 1125, line_ns: 14829, size: [1920, 1080], at: [192, 41], vic: 16 },
  '480p60': { format: 0, period_us: 16683, vtotal: 525, line_ns: 31777, size: [720, 480], at: [122, 36], vic: 2 },
  '1080i60': { format: 10, period_us: 16683, vtotal: 562, line_ns: 29685, size: null, vic: 5 },
};
// the driver's colorimetry change (0..9: the AVI infoframe's C and EC) and its infoframe writer at the open (code, VIC,
// audio, colour row), each body's (the same code by its bytes, D)
const AVI_COLORIMETRY = { E143: 0x501D6110, E146: 0x501DC1AB, E147: 0x501E3B0D };
const INFOFRAMES = { E143: 0x501D2261, E146: 0x501D774E, E147: 0x501DF9BA };
export async function hdmiSinkSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  try { await sinkBody(ok); } catch (e) { ok(false, `${(await import('../src/fw/model.mjs')).MODEL}: session: ${e.message.slice(0, 600)}`); }
  return { checks, bad };
}
async function sinkBody(ok) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const open = () => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: 'auto', hdmi: 'on' }, env);
    pl.open_session();
    return pl;
  };
  const idle = (pl, ms) => { const { session: s } = pl, { lab } = s, to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const plug = (pl, sink) => { pl.run_input({ type: 'hdmi', action: 'plug', sink }); idle(pl, 2000); pl.session.lab.vsc.set_assume(0, pl.session.lab.vsc.assumed(0) | 1); };
  const unplug = (pl) => { pl.run_input({ type: 'hdmi', action: 'unplug' }); idle(pl, 1200); };
  const J = JSON.stringify, hex = (v) => `0x${(v >>> 0).toString(16)}`;

  const pl = open(), s = pl.session, lab = s.lab, dev = lab.sim.m.devices.hdmi, reg = dev.reg;
  for (const [inp, want] of [[{ action: 'plug', sink: '4k' }, /sink "4k" \(1080p60, 720p60/], [{ action: 'unplug', sink: 'dvi' }, /takes no sink/]]) {
    let e = null;
    try { pl.run_input({ type: 'hdmi', ...inp }); } catch (x) { e = x; }
    ok(e?.name === 'ValueError' && want.test(e.message), `${MODEL}: ${J(inp)} is refused: ${e?.message ?? 'accepted'}`);
  }
  // the writes of the word 0x38, by the sink of the open that made them
  const kind0 = [], write0 = dev.write.bind(dev);
  let sink = null;
  dev.write = (off, v, w, dbg) => { write0(off, v, w, dbg); if (off === 0x38) kind0.push([sink, reg[0x32], reg[0x39]]); };
  for (sink of Object.keys(SINK_WANT)) {
    const want = SINK_WANT[sink], e0 = lab.kernel.errors.length;
    plug(pl, sink);
    const word = lab.sim.u32(OPENED_WORD), st = s.hdmi_status(), code = ((want.format << 24) | 4) >>> 0;
    ok(word === (code | 1) >>> 0 && st.sink === sink && st.edid_state === '0xf0', `${MODEL} ${sink}: the HDMI device ${hex(code)} and the TFT open: ${hex(word)}, ${J(st)}`);
    ok(J(st.open) === J({ period_us: want.period_us, vtotal: want.vtotal, line_ns: want.line_ns, format: want.format }), `${MODEL} ${sink}: channel 0's timing: ${J(st.open)}`);
    const errs = lab.kernel.errors.slice(e0).filter(([c]) => !EXPECTED_ERRLOG.has(c)).map(([c]) => c >>> 0);
    ok(errs.every((c) => c === PALETTE_AGAIN), `${MODEL} ${sink}: the errlog, the palette set's warning alone: ${errs.map(hex)}`);
    const dvi = !SINKS[sink].hdmi, packets = reg[0x202] | reg[0x203];
    ok(reg[0x05] === (dvi ? 0 : 0x80) && (packets === 0) === dvi && reg[0x227] === want.vic, `${MODEL} ${sink}: TSYSCTRL ${hex(reg[0x05])}, packets ${hex(packets)}, the AVI infoframe's VIC ${reg[0x227]}`);
    const c = lab.compose('hdmi', true, true), hd = c.header;
    if (want.size === null) ok(c.status === 'FIELD_MODE' && hd.drawn === 0, `${MODEL} ${sink}: the compositor refuses two fields: ${c.status} ${J(c.errors)}`);
    else {
      const [n, total] = c.raw.length ? nonBackground(c.raw, lab.vsc.bank(0, true).get('BG') >>> 0) : [0, 1];
      ok(c.status === 'NONE' && J([hd.width, hd.height, hd.ox, hd.oy]) === J([...want.size, ...want.at]) && c.errors.every((e) => e.name === 'PAL_UNWRITTEN') && n > total / 100
        && ['OSD1', 'OSD2', 'OSD3'].every((p) => c.planes[p]?.result === 'drawn'), `${MODEL} ${sink}: channel 0 composed at the format's size with the GUI: ${c.status} ${J(hd)} ${J(c.errors.slice(0, 3))}, ${n} of ${total} pixels`);
    }
    if (sink === '480p60') {
      // AVIINF_05 bits 7:6 (C) and _06 bits 6:4 (EC): 5 is C 3 with EC 2, 2 is BT.709, C 2 with EC 0; the packet's update
      const was = [reg[0x224], reg[0x225], reg[0x226]], change = (k) => lab.call(AVI_COLORIMETRY[MODEL], { d0: k }, null, null, 50000);
      let words = 0;
      const read0 = dev.read.bind(dev);
      dev.read = (off, w, dbg) => { if (off === 0x22c || off === 0x230) words++; return read0(off, w, dbg); };
      change(5);
      const five = [reg[0x224], reg[0x225], reg[0x226]];
      change(2);
      const two = [reg[0x224], reg[0x225], reg[0x226]];
      ok(J(five) === J([was[0], (was[1] & 63) | 0xc0, (was[2] & 0x8f) | 0x20]) && J(two) === J([was[0], (was[1] & 63) | 0x80, was[2] & 0x8f]) && words > 0 && reg.subarray(0x228, 0x232).every((x) => x === 0),
        `${MODEL}: the colorimetry change writes C and EC and the rest back: ${was.map(hex)}, 5: ${five.map(hex)}, 2: ${two.map(hex)}, ${words} accesses of 0x22c and 0x230`);
      dev.read = (off, w, dbg) => (off === 0x22c || off === 0x230 ? dev.txUnknown('read', off, w, 0, dbg) : read0(off, w, dbg));
      let err = null;
      try { change(2); } catch (e) { err = e.message; }
      dev.read = read0;
      ok(err !== null && /om1\.hdmi UNKNOWN read 0x99c0722c/.test(err), `${MODEL}: control, with the words refused the change stops: ${err?.slice(0, 160)}`);
      // the infoframes of format 29, 3840 x 2160 at 30 Hz (HDMI_VIC 1; colour row 4, as the open passes): the HDMI
      // vendor packet, and VIC 0 in the AVI infoframe
      lab.call(INFOFRAMES[MODEL], { d0: 0x1d000004, d1: 95, a0: 0, a1: 4 }, null, null, 50000);
      ok(J([...reg.subarray(0x2a0, 0x2ac)]) === J([0x81, 1, 6, 0, 3, 0x0c, 0, 0x20, 1, 0, 0, 0]) && reg[0x227] === 0,
        `${MODEL}: a 3840 wide format's HDMI vendor packet: ${[...reg.subarray(0x2a0, 0x2ac)].map(hex)}, the AVI VIC ${reg[0x227]}`);
    }
    unplug(pl);
    ok(lab.sim.u32(OPENED_WORD) === 1, `${MODEL} ${sink}: the unplug leaves the TFT: ${hex(lab.sim.u32(OPENED_WORD))}`);
  }
  ok(J(kind0) === J([['480p60', 0x20, 8]]), `${MODEL}: TMDSCPT_05 written once, by the 480p open, after TMDS6_L: ${J(kind0)}`);
  pl.close_session();

  // the live view: a 480p output shows the whole 4:3 scene on its 720 x 480, whose pixels are not square; 720p after it
  const lv = open(), ls = lv.session, view = ls.hdmi_view;
  lv.run_input({ type: 'scene', change: { preset: 'chart', liveview: true } });
  for (const [name, size, at] of [['480p60', [720, 480], [0, 0]], ['720p60', [960, 720], [160, 0]]]) {
    plug(lv, name);
    const c = ls.lab.compose('hdmi', true, true), sends = view.sends;
    ok(c.status === 'NONE' && (c.header.drawn & 1) && J([view.sent.size, view.sent.at, view.sent.src]) === J([size, at, [1440, 1080]]),
      `${MODEL} ${name}: the live view on channel 0: ${c.status} drawn ${c.header.drawn} ${J(c.errors.slice(0, 3))} ${J(view.sent)}`);
    // with the cable out nothing is sent, though the device is open still; with it in the same attach sends
    if (name === '720p60') {
      const attach = () => { view.start = null; view.attach(); return view.sends; };
      ls.hdmi_plugged = false;
      const out = attach();
      ls.hdmi_plugged = true;
      ok(out === sends && attach() === sends + 1, `${MODEL}: a request with the cable in alone: ${sends}, ${out}, ${view.sends}`);
    }
    const before = view.sends;
    unplug(lv);
    ok(view.sends === before && view.start === null && ls.lab.sim.u32(OPENED_WORD) === 1, `${MODEL} ${name}: the unplug sends nothing: ${before}, ${view.sends}`);
  }
  lv.close_session();

  // the interlaced sink and the live view, whose histogram the unit refuses: the second of the two is refused by name and
  // the session goes on; with the first taken back, the other is taken (play.mjs two_fields_refused)
  const tf = open(), t1 = tf.session, refusedBy = (inp) => { try { tf.run_input(inp); return null; } catch (e) { return `${e.name}: ${e.message}`; } }, live = (on) => ({ type: 'scene', change: { liveview: on } }), i60 = { type: 'hdmi', action: 'plug', sink: '1080i60' };
  tf.run_input(i60);
  const one = refusedBy(live(true));
  idle(tf, 1500);
  const still = refusedBy({ type: 'scene', change: { ev: 9 } });
  unplug(tf);
  const back = refusedBy(live(true));
  idle(tf, 500);
  const two = refusedBy(i60);
  idle(tf, 1500);
  const plain = refusedBy({ type: 'hdmi', action: 'plug', sink: '1080p60' });
  ok([one, two].every((x) => /^ValueError: .*1080i60 and the scene's live view do not go together/.test(x ?? '')) && [still, back, plain].every((x) => x === null) && t1.scene.liveview && t1.hdmi_plugged,
    `${MODEL}: the interlaced sink and the live view, in either order: ${J([one, two])}; another change, the live view after the unplug, another sink: ${J([still, back, plain])}`);
  idle(tf, 500);
  tf.close_session();

  // the control: the word 0x38 refused, as the model had it until 2026-12-25
  const cl = open(), dev2 = cl.session.lab.sim.m.devices.hdmi, write2 = dev2.write.bind(dev2);
  const refused = [];
  dev2.write = (off, v, w, dbg) => {
    if (off !== 0x38) return write2(off, v, w, dbg);
    refused.push(v);
    return dev2.txUnknown('write', off, w, v, dbg);
  };
  let err = null;
  try { plug(cl, '480p60'); } catch (e) { err = e.message; }
  ok(/stopped at .* fault=2/.test(err ?? '') && J(refused) === '[2048]', `${MODEL}: control, without the word 0x38 the 480p open ends the session: ${refused.map(hex)}, ${err?.slice(0, 200)}`);
  try { cl.close_session(); } catch { /* the session stopped at the refusal */ }
}

// The driver's places the loss session looks at, each body's (D: the same functions by their code; docs/hle-gaps/4.9.md
// 4.9.14): after the EDID read's wait, whose out word is at sp + 28; its "DDC RETRY" branch; the head of the connect
// check's pass; the check's post of 0x04020201; the open's wait for the EDID, 20 ms at a time; the detect samples of
// E146's and E147's check and their clear of 0x92 bit 1
const LOSS_AT = {
  E143: { waited: 0x501D31A3, retry: 0x501D31C2, pass: 0x501D6569, post: 0x501D664E, openWait: 0x501D5C40 },
  E146: { waited: 0x501D86F4, retry: 0x501D8711, pass: 0x501DC612, post: 0x501DC78D, openWait: 0x501DBCF8, sample: 0x501DC6E4, clear: 0x501D8A16 },
  E147: { waited: 0x501E0837, retry: 0x501E0854, pass: 0x501E3F74, post: 0x501E40EF, openWait: 0x501E3655, sample: 0x501E4046, clear: 0x501E0B59 },
};
const EDID_GAVE_UP = 0x37009108, CHECK_FAILED = 0x37008206, OPEN_NO_EDID = 0x37008201, SINK_LOST = 0x04020201, HDMI_REPORT = 0x02020501;
const VIDEOFMT = 0x70;             // the format's first word (VIDEOFMT_L), written once the open has an EDID
export async function hdmiLossSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  try { await lossBody(ok); } catch (e) { ok(false, `${(await import('../src/fw/model.mjs')).MODEL}: session: ${e.message.slice(0, 600)}`); }
  return { checks, bad };
}
async function lossBody(ok) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const at = LOSS_AT[MODEL], retries = MODEL === 'E147', waitsOutDrops = MODEL !== 'E143';
  const J = JSON.stringify, hex = (v) => `0x${(v >>> 0).toString(16)}`;
  // a session with what the driver did since the last mark: counts and times in ms by the names of LOSS_AT, and
  // `command`, `format`, `post`'s argument
  const open = () => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: 'auto', hdmi: 'on' }, env);
    pl.open_session();
    const s = pl.session, { lab } = s, dev = lab.sim.m.devices.hdmi, x = { pl, s, lab, dev };
    const now = () => (lab.lab_time() - x.t0) / 1e6;
    const mark = () => {
      Object.assign(x, { pinOn: [], t0: lab.lab_time(), e0: lab.kernel.errors.length, u0: lab.uiin_codes.length, outs: [], command: [], format: 0, posted: [] });
      for (const k of Object.keys(at)) x[k] = [];
    };
    mark();
    for (const [k, a] of Object.entries(at)) {
      lab.observe(a, (l, r) => {
        x[k].push(now());
        if (k === 'waited') x.outs.push(lab.sim.u32(r.sp + 28));
        if (k === 'post') x.posted.push(r.d0 >>> 0);
      }, `test: the HDMI driver's ${k}`);
    }
    const read0 = dev.ddcRead.bind(dev), write0 = dev.write.bind(dev);
    dev.ddcRead = () => { read0(); x.command.push(now()); };
    dev.write = (off, v, w, dbg) => { write0(off, v, w, dbg); if (off === VIDEOFMT) x.format++; };
    const hpd0 = dev.hpdWrite.bind(dev);
    dev.hpdWrite = (word, v, w, dbg) => { hpd0(word, v, w, dbg); if (word === 'enable' && v & dev.cfg.hpd.bit) x.pinOn.push(now()); };
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const errs = () => lab.kernel.errors.slice(x.e0).filter(([c]) => !EXPECTED_ERRLOG.has(c)).map(([c]) => c >>> 0);
    const reports = () => lab.uiin_codes.slice(x.u0).filter(([, c]) => c === HDMI_REPORT).length;
    // the plug as the input makes it, but for its step's end (hdmi_rest, up to 2 s): the checks look at times of their
    // own, ms behind the settle; edit: the sink's window changed before the cable goes in
    s.hdmi_rest = () => ({ ns: 0, slices: 0 });
    const plug = (sink, ms, edit = null) => {
      const bell0 = dev.doorbell;
      if (edit) dev.doorbell = (...a) => { edit(); return bell0.apply(dev, a); };
      try { pl.run_input({ type: 'hdmi', action: 'plug', ...(sink ? { sink } : {}) }); } finally { dev.doorbell = bell0; }
      idle(ms);
    };
    const lines = (l) => lab.cpu_store(HDMI_DOORBELL, ((LINES << 24) | l) >>> 0);
    return Object.assign(x, { mark, idle, errs, reports, plug, lines, opened: () => lab.sim.u32(OPENED_WORD) });
  };
  const apart = (t) => t.slice(1).map((v, i) => v - t[i]);
  const inOneGo = (t) => t.length === 6 && t[5] - t[0] < 1;
  const ticks = (d) => d >= 1000 && d < 1020;                        // 1000 ticks, to the next tick or frame

  // a sink that acknowledges no E-DDC read
  let x = open();
  x.plug('noddc', 3400);
  let st = x.s.hdmi_status();
  ok(x.pl.stand_ins_in_use().includes('A-HDMINACK') && st.sink === 'noddc' && st.ddc_reads === 0 && st.ddc_refused === x.command.length, `${MODEL} noddc: A-HDMINACK in use, every read refused: ${J(st)}, ${x.command.length}`);
  if (retries) {
    ok(x.command.length === 12 && inOneGo(x.command.slice(0, 6)) && x.outs.every((v) => v === 2) && x.retry.length === 12,
      `${MODEL} noddc: six commands in one go, each wait ended by pattern 2 and "DDC RETRY": ${J(x.command)}, out ${x.outs}, ${x.retry.length}`);
    ok(x.pinOn.length === 1 && inOneGo(x.command.slice(6)) && x.command[6] - x.pinOn[0] < 10, `${MODEL} noddc: six more when the close turns the pin's interrupt on, and no third time: ${J(x.pinOn)}`);
    ok(J(x.errs().slice(0, 2)) === J([EDID_GAVE_UP, CHECK_FAILED]) && x.reports() === 1, `${MODEL} noddc: the read's errlog, the check's and the connect report: ${x.errs().map(hex)}, ${x.reports()}`);
  } else {
    ok(x.command.length === 4 && apart(x.command).every(ticks) && x.outs.length === 3 && x.outs.every((v) => v === x.outs[0] && ![1, 2, 3].includes(v)) && x.retry.length === 0,
      `${MODEL} noddc: a command each 1000 ticks, the out word never written, no "DDC RETRY": ${J(x.command)}, out ${x.outs.map(hex)}, ${x.retry.length}`);
    ok(x.errs().length === 0 && x.reports() === 0 && x.pass.length === 1 && st.edid_state === '0x0' && x.opened() === 1 && x.format === 0,
      `${MODEL} noddc: no errlog, no report, the check in its first pass still: ${x.errs().map(hex)}, ${x.reports()}, ${x.pass.length}, ${J(st)}, ${hex(x.opened())}`);
    // the check's task does not look at the cable: with it out the commands go on, and the unplug is not reported
    x.mark();
    x.pl.run_input({ type: 'hdmi', action: 'unplug' });
    x.idle(2100);
    ok(x.command.length === 2 && x.reports() === 0 && x.pass.length === 0, `${MODEL} noddc: with the cable out the same: ${J(x.command)}, ${x.reports()} reports, ${x.pass.length} passes`);
  }
  x.pl.close_session();

  // the extension alone refused: E143 and E146 take the base block, still in the buffer, for it
  x = open();
  x.plug(null, 1100, () => { x.dev.win[W_DDC_REFUSE >> 2] = 2; });
  st = x.s.hdmi_status();
  if (retries) ok(J(x.outs.slice(0, 7)) === J([1, 2, 2, 2, 2, 2, 2]) && x.command.length === x.outs.length && (x.pinOn.length ? x.command.length === 14 && x.command[7] > x.pinOn[0] : x.command.length === 7) && st.edid_state !== '0xf0' && J(x.errs().slice(0, 2)) === J([EDID_GAVE_UP, CHECK_FAILED]), `${MODEL}: block 1 refused: six tries of it: out ${x.outs}, ${J(st)}, ${x.errs().map(hex)}`);
  else ok(x.command.length === 2 && J(x.outs) === '[1,1]' && ticks(x.waited[1] - x.waited[0]) && st.edid_state === '0xf0' && x.reports() === 1 && x.errs().length === 0, `${MODEL}: block 1 refused: after 1000 ticks the base block in the buffer passes for it: ${J(x.waited)}, out ${x.outs}, ${J(st)}, ${x.errs().map(hex)}`);
  x.pl.close_session();

  // the open after a failed EDID (a base block whose sum is wrong)
  x = open();
  x.plug(null, 2400, () => { x.dev.winBytes.set(sinkEdid({ checksum: false }), EDID); });
  const at50 = x.openWait;
  ok(J(x.errs().slice(0, 3)) === J([EDID_GAVE_UP, CHECK_FAILED, OPEN_NO_EDID]) && x.command.length === (waitsOutDrops ? 12 : 6) && x.pinOn.length === (waitsOutDrops ? 1 : 0) && x.reports() === 1, `${MODEL}: a bad checksum: the read's, the check's and the open's errlog: ${x.errs().map(hex)}, ${x.command.length} reads, ${x.reports()}`);
  ok(at50.length === 50 && at50[49] - at50[0] >= 49 * 20 && at50[49] - at50[0] < 49 * 22 && x.format === 0 && x.lab.sim.u32(HDMI_WINDOW + W_SCDC_WRITES) === 0,
    `${MODEL}: the open waits 50 times 20 ms for an EDID and writes no format: ${at50.length}, ${at50[49] - at50[0]} ms, ${x.format}`);
  x.pl.close_session();
  // the control: the pin's status bit set by a rise alone, as the model had it; the second try does not come
  if (waitsOutDrops) {
    x = open();
    const setPin0 = x.dev.setPin.bind(x.dev), hold0 = x.dev.hold.bind(x.dev);
    x.dev.hold = () => {};
    x.dev.setPin = (high) => { const rise = high && !x.dev.pin; setPin0(high); if (rise) hold0(); };
    x.plug(null, 2400, () => { x.dev.winBytes.set(sinkEdid({ checksum: false }), EDID); });
    ok(x.command.length === 6 && x.pinOn.length === 1, `${MODEL}: control, with a rise alone the close's enable brings no second try: ${x.command.length} reads, ${J(x.pinOn)}`);
    x.pl.close_session();
  }

  // the lines one at a time, with the output open
  const HDMI_AND_TFT = (HDMI_CODE | 1) >>> 0;
  x = open();
  x.plug(null, 2000);
  ok(J(x.outs) === '[1,1]' && x.opened() === HDMI_AND_TFT && x.format > 0 && x.openWait.length === 0, `${MODEL}: the first plug's two waits: out ${x.outs}, ${hex(x.opened())}`);
  x.mark();
  x.lines(HPD);
  x.idle(500);
  x.lines(HPD | RX_SENSE);
  x.idle(500);
  ok(x.pass.length === 7 && x.posted.length === 0 && x.reports() === 0 && x.errs().length === 0 && x.opened() === HDMI_AND_TFT, `${MODEL}: sense out for 500 ms: five passes 100 ms apart, one with both lines up and the rise's own check, nothing posted: ${J(x.pass)}`);
  x.mark();
  x.lines(RX_SENSE);
  x.idle(100);
  x.lines(HPD | RX_SENSE);
  x.idle(1500);
  if (waitsOutDrops) {
    ok(x.sample.length === 5 && x.clear.length === 1 && x.pass.length === 1 && x.reports() === 0 && x.opened() === HDMI_AND_TFT, `${MODEL}: detect out for 100 ms: five samples 25 ms apart, no report: ${J(x.sample)}, ${x.pass.length} passes, ${x.reports()}`);
    // the control: the rise in the pair's other bit, which the driver does not clear
    const set0 = x.dev.setLines.bind(x.dev);
    x.dev.setLines = (l) => { const rise = l & ~x.dev.lines & HPD; set0(l); if (rise) { x.dev.reg[0x92] = (x.dev.reg[0x92] & ~2) | 1; x.dev.update(); } };
    x.mark();
    x.lines(RX_SENSE);
    x.idle(100);
    x.lines(HPD | RX_SENSE);
    x.idle(500);
    x.dev.setLines = set0;
    ok(x.clear.length === 1 && x.pass.length === 2 && x.reports() === 0, `${MODEL}: control, the rise in 0x92 bit 0: a second check after the clear of bit 1: ${J(x.pass)}`);
  } else {
    ok(x.pass[0] < 1 && x.reports() === 2 && x.lab.sim.u32(OPENED_WORD) !== HDMI_AND_TFT, `${MODEL}: detect out for 100 ms: the disconnect report at once, the TFT, then a new connect report: ${J(x.pass)}, ${x.reports()}, ${hex(x.opened())}`);
  }
  x.idle(2500);
  ok(x.opened() === HDMI_AND_TFT, `${MODEL}: the output open again: ${hex(x.opened())}`);
  x.mark();
  x.lines(RX_SENSE);
  x.idle(300);
  x.lines(HPD | RX_SENSE);
  x.idle(3500);
  if (waitsOutDrops) ok(x.sample.length === 6, `${MODEL}: detect out for 300 ms: six samples: ${J(x.sample)}`);
  ok(x.reports() === 2 && x.outs[0] === 3 && x.opened() === HDMI_AND_TFT, `${MODEL}: detect out for 300 ms: a disconnect and a connect report and the output again: ${x.reports()}, out ${x.outs}, ${hex(x.opened())}`);
  x.pl.run_input({ type: 'hdmi', action: 'unplug' });
  x.idle(1500);
  x.mark();
  x.plug(null, 2000);
  ok(J(x.outs) === '[3,1,1]' && x.command.length === 3 && x.retry.length === 0, `${MODEL}: the next plug's first wait finds the pattern 2 of the open's SCDC write too, out 3, and the block is read again: ${x.outs}`);
  x.mark();
  x.lines(HPD);
  x.idle(2400);
  ok(x.pass.filter((t) => t <= x.post[0]).length === 22 && J(x.posted) === J([SINK_LOST]) && x.post[0] > 2200 && x.post[0] < 2240 && x.reports() === 0, `${MODEL}: sense out for good: ${hex(x.posted[0] ?? 0)} after ${x.post[0]} ms, on pass ${x.pass.length}, no disconnect report (${x.reports()})`);
  x.idle(600);
  ok(x.pinOn.length > 0 && x.pinOn.every((on) => x.pass.some((t) => t >= on && t < on + 10)), `${MODEL}: each close after it turns the pin's interrupt on, and the check runs at once: ${J(x.pinOn)}, ${J(x.pass.slice(22))}`);
  x.pl.close_session();
}

// MENU on the warning a failed connection leaves (docs/hle-gaps/4.9.md 4.9.15)
export async function hdmiForceSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  try { await forceBody(ok); } catch (e) { ok(false, `${(await import('../src/fw/model.mjs')).MODEL}: session: ${e.message.slice(0, 600)}`); }
  return { checks, bad };
}
async function forceBody(ok) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { POWER_OFF } = await import('../src/lab/power.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const J = JSON.stringify, FORCE = 6, warns = MODEL !== 'E143';
  // a session with the refused EDID, up to the warning (or as long on E143)
  const open = (opts = {}) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: 'auto', hdmi: 'on', ...opts }, env);
    pl.open_session();
    const s = pl.session, { lab } = s, dev = lab.sim.m.devices.hdmi, bell0 = dev.doorbell;
    dev.doorbell = (...a) => { dev.winBytes.set(sinkEdid({ checksum: false }), EDID); return bell0.apply(dev, a); };
    pl._apply({ type: 'hdmi', action: 'plug' });
    for (const to = lab.lab_time() + 5e9; lab.lab_time() < to && lab.state_names.get(lab.state()) !== 'SS_COMMON/ID_ST_WARNING';) s.idle_slice(Math.min(to, lab.lab_time() + 50e6));
    return pl;
  };
  const gui = (pl) => pl.session.lab.state_names.get(pl.session.lab.state());
  const MENU = { type: 'key', id: 'menu' };
  let pl = open();
  ok(pl.phase !== 'error' && (gui(pl) === 'SS_COMMON/ID_ST_WARNING') === warns, `${MODEL}: ${warns ? 'the warning' : 'no warning'} after a refused EDID: ${gui(pl)}, ${pl.phase}`);
  let off = null;
  const close0 = pl.power_close.bind(pl);
  pl.power_close = (rec, run) => { const r = close0(rec, run); off = rec.power_off; return r; };
  pl._apply(MENU);
  if (!warns) {
    ok(pl.phase === 'running' && pl.error === null && pl.own_off === null && pl.session.own_off === null, `${MODEL}: MENU does not switch the camera off: ${pl.phase} ${pl.error?.message.slice(0, 300) ?? ''}`);
    pl.close_session();
    return;
  }
  const own = pl.log.at(-1).record?.own_off;
  ok(pl.phase === 'off' && pl.error === null && pl.session === null, `${MODEL}: MENU on it ends the session as off: ${pl.phase} ${pl.error?.message.slice(0, 400) ?? ''}`);
  ok(own?.mode === 1 && own.reason === 'FORCE' && own.after?.what === 'key menu' && own.after.gui === 'SS_COMMON/ID_ST_WARNING', `${MODEL}: shutDown(1, 6), its reason and the key are in the record: ${J(own)}`);
  ok(pl.status_doc.own_off?.reason === 'FORCE' && /switched itself off.*reason FORCE.*key menu/.test(pl.status_doc.own_off.text) && pl.slept === null, `${MODEL}: ... and in the status: ${J(pl.status_doc.own_off)}`);
  ok(off?.request_word === 127 && J(off.follow).includes(`"reason":${FORCE}`), `${MODEL}: the power-off ran to its last write: ${J(off).slice(0, 400)}`);

  // --sleep on: the same reason number as the empty battery's sleep, not taken for it; found by an idle slice
  pl = open({ sleep: 'on' });
  pl.run_input(MENU);
  const due = pl.session.sleep_due?.() ?? null, slice = pl.sleep_idle(), last = pl.log.at(-1);
  ok(due === null && slice && pl.phase === 'off' && pl.error === null && pl.slept === null && pl.own_off?.reason === 'FORCE' && last.input.type === 'internal' && last.input.what === 'power off',
    `${MODEL}: with --sleep on it is not the sleep: ${J(due)}, ${pl.phase}, ${J([pl.slept, pl.own_off])}, ${J(last?.input)}`);

  // the control: no watch on shutDown: the power-off runs on to a NAND write the lab does not model (X)
  pl = open();
  pl.session.lab.hooks.delete(runtime(POWER_OFF.shutdown.entry));
  let err = null;
  try { pl._apply(MENU); for (let i = 0; i < 40 && pl.session; i++) pl.session.idle_slice(pl.session.lab.lab_time() + 50e6); } catch (e) { err = e.message; }
  ok(pl.phase !== 'off' && /S-FSNAND: NAND access 0x10100 /.test(err ?? ''), `${MODEL}: control, unwatched the power-off ends in an error: ${pl.phase} ${err?.slice(0, 200)}`);
  try { pl.close_session(); } catch { /* the session stopped */ }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  (await import('./testrun.mjs')).partNamed(process.argv.slice(2), ['--session', '--camapp3', '--menu', '--live', '--sinks', '--loss', '--force']);
  const u = hdmiUnits();
  console.log(`HDMI port units: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  let n = u.bad.length;
  if (process.argv.includes('--session')) {
    const r = await hdmiSession();
    console.log(`HDMI plug in play: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  if (process.argv.includes('--camapp3')) {
    const r = await hdmiCamapp3Session();
    console.log(`HDMI under control camapp 3: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  if (process.argv.includes('--menu')) {
    const r = await hdmiMenuSession();
    console.log(`the keys with the HDMI cable in: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  if (process.argv.includes('--live')) {
    const r = await hdmiLiveSession();
    console.log(`the live view on the HDMI output: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  if (process.argv.includes('--sinks')) {
    const r = await hdmiSinkSession();
    console.log(`the HDMI sinks: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  if (process.argv.includes('--loss')) {
    const r = await hdmiLossSession();
    console.log(`the HDMI sink's failure and loss: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  if (process.argv.includes('--force')) {
    const r = await hdmiForceSession();
    console.log(`the power-off from the No Connection warning: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
