// The USB plug under control camapp 3 toward the PC select screen (E143; docs/hle-gaps/4.10.md 4.10.2, 4.10.4):
//   usbSelectSession(host)  (firmware, E143) a control camapp 3 session started with the cable out (the Player's
//               usb_start 'out': PC13 high before UI_IN's module init, so the start decodes nothing); usb plug drops
//               PC13, UI_IN decodes 0x02020400, CA_MAIN looks up OLY_USB_CONNECTED (0x01060000, 0x51049f69) and the
//               shooting state's handler 0x51065a27 runs. Control (host false): the USB driver's state query
//               0x5102b555 is S-MODACK's, nothing is written, the handler ends without command 38 and the GUI stays
//               at 0x0108. With S-USBHOST (host true): the state query reads 1, the handler issues command 38
//               PC_START_PC_USB_SELECT (CA's parameter trace, case 38 at 0x5105d4e4), the GUI goes to 0x0105
//               ID_ST_WARNING ("One Moment"), the PC application's sub-app SubAppStatePc starts and runs startPc
//               (0x51061b50: setUsbControlType, connect): mode 2, MTP, which is what the select setting 82 at its
//               default gives with the shipping info DPS (property 4517) at the image's template 0; 2 s on the GUI is
//               still at 0x0105 (4.10.5)
//   usbDpsSession(leverOff)  (firmware, E143) the same start with S-USBHOST and A-SHIPDPS (4517 = 1): the plug keeps
//               mode 0, startPc does not run and the GUI goes to 0x0a01 SS_USB/USB_MENU, its rows in the OSD planes
//               and its texts drawn; then the unplug. leverOff true: the lever's off keeps the session, and the
//               unplug's OLY_USB_DISCONNECTED makes the application's own power-off, followed to its last write.
//               leverOff false: UP moves the cursor bar and wraps from Storage to Exit, OK takes mode 6 (wait for the
//               disconnect), and the unplug calls the same shutDown, declined with the lever on (4.3.md 4.3.124)
//   usbModeUnits()  (firmware-free) the choice's rule (play.mjs usbModeChoice) on a composed image: one place gives the
//               read and the mode word, both call lengths; none, two, another property, another compare or another
//               word at the end are refused; --usb host is refused under control camapp 1 and 2
//   usbScreenSession(host)  (firmware, the body of OM_EMU_MODEL: E143, E146 or E147) the play option --usb host as a
//               player has it (docs/hle-gaps/4.10.md 4.10.6): the plug composes the select screen, five rows on E143
//               and six (Webcam) on E146 and E147, with no frame error; DOWN moves the cursor; OK on the third row
//               gives its mode and the status names it and where the connection stops; the lever's off and the unplug
//               power the camera off. Control (host false, --usb cable): the plug keeps the shooting screen, no
//               S-USBHOST, no usb in the status
//               evf true: the same plug with the eye at the finder: the firmware moves its output to the TFT, the lab's
//               shown display follows (play.mjs follow_output) and the TFT's picture is the select screen; the eye
//               input there changes no output. Control: the mutant output-unfollowed stays on the EVF
//   usbPlayOffSession()  (firmware, E143, E146 or E147) --usb host with --play-native off on a card without a picture:
//               the plug's play request has its response block made by a call inside S-TRAACK's hook, and the
//               transaction then runs natively from the hook with its own registers (camapp.mjs tra). Control: the
//               registers left as that call ends stop the plug at the call's end
//   node emu/test/test_usbselect.mjs [control|host|dps|exit|units|screen|evf|playoff]
//   (E146 and E147: OM_EMU_MODEL=E146 node emu/test/test_usbselect.mjs screen playoff)
const h8 = (v) => '0x' + (v >>> 0).toString(16);
// CA_MAIN's event name lookup (d0 the code), OLY_USB_CONNECTED; the shooting state's handler for it; the case of
// command 38 in CA's parameter trace 0x5105d291; SubAppStatePc's startPc (D; docs/hle-gaps/4.10.md 4.10.2, 4.10.4)
const CA_LOOKUP = 0x51049F69, USB_CONNECTED = 0x01060000, USB_HANDLER = 0x51065A27, PARAM_38 = 0x5105D4E4, START_PC = 0x51061B50;
const GUI_SHOOTING = 0x0108, GUI_WARNING = 0x0105, GUI_USB_MENU = 0x0A01;
// the USB mode setting, the shipping info DPS and the PC application's mode word (docs/hle-gaps/4.10.md 4.10.5)
const USB_MODE = 82, DPS = 4517, PC_MODE = 0x62B2E0F0;

// The select screen as composed on the TFT (900 x 600; X, E143, E146 and E147): its rows of 64 lines from line y0, and
// the third row's mode and name (src/lab/play.mjs USB_PC_MODES)
const SCREEN = { E143: { rows: 5, y0: 141, mode: 10, choice: 'RAW/Control' }, E146: { rows: 6, y0: 109, mode: 13, choice: 'Webcam' }, E147: { rows: 6, y0: 109, mode: 13, choice: 'Webcam' } };

export async function usbModeUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { usbModeChoice, usbHostRefusal } = await import('../src/lab/play.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const WORD = 0x62B2E0F0, le = (v) => [0, 8, 16, 24].map((s) => v >>> s & 0xFF);
  // the choice at offset at of an image: the getter at offset 0x10, call d32 or d16; o: what to change
  const choice = (at, o = {}) => {
    const b = [], id = o.id ?? DPS, word = o.end ?? WORD;
    const read = (v) => {
      b.push(0x2C, id & 0xFF, id >>> 8);
      const d = 0x10 - (at + b.length);
      b.push(...(o.short ? [0xCD, ...le(d).slice(0, 2), 0, 0x18] : [0xDD, ...le(d), 0, 0x18]), 0xA0, v, 0xC9, 5);
    };
    b.push(0xFC, 0xA4, ...le(WORD), 0xA0, 0, 0xC9, 0x3B);
    read(1); b.push(0x00, 0xCA, 0x24);
    read(0); b.push(0x80, 2, 0xCA, 0x12);
    read(o.last ?? 2); b.push(0x80, 1, 0xFC, 0x81, ...le(word));
    return b;
  };
  const image = (...places) => { const im = new Uint8Array(0x800); for (const [at, o] of places) im.set(choice(at, o), at); return im; };
  const refused = (im) => { try { usbModeChoice(im); return null; } catch (e) { return e.message; } };
  for (const short of [false, true]) {
    const r = usbModeChoice(image([0x100, { short }]));
    ok(r.site === 0x5000010A && r.word === WORD, `one place, the call of ${short ? 5 : 7} bytes: ${h8(r.site)}, ${h8(r.word)}`);
  }
  for (const [what, im, n] of [['none', image(), 0], ['two', image([0x100], [0x300]), 2], ['another property', image([0x100, { id: DPS + 1 }]), 0],
    ['another compare', image([0x100, { last: 3 }]), 0], ['another word at the end', image([0x100, { end: WORD + 4 }]), 0]]) {
    const e = refused(im);
    ok(e?.includes(`${n} places`), `${what}: refused: ${e}`);
  }
  if (MODEL === 'E143') ok(usbHostRefusal() === null && /camapp 3/.test(usbHostRefusal(false) ?? ''), `--usb host: taken on E143 with control camapp 3, refused without: ${usbHostRefusal()}, ${usbHostRefusal(false)}`);
  return { checks, bad };
}

export async function usbPlayOffSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  for (const control of [false, true]) {
    const tag = `${MODEL} --usb host --play-native off${control ? ', the control' : ''}`;
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', out: '<out>', no_wait_on_error: true, camapp: 3, play_native: 'off', usb: 'host' }, env);
    pl.open_session();
    const { lab, camapp } = pl.session, { sim } = lab, made = camapp.response_block, answer = camapp.play_answer, set = sim.set_registers;
    let calls = 0, error = null;
    camapp.response_block = function () { const n = lab.call; lab.call = function (...a) { calls++; return n.apply(this, a); }; try { return made.call(this); } finally { delete lab.call; } };
    // the control: the first registers set after an answer that called the firmware are not
    if (control) camapp.play_answer = function (p) {
      const n = calls;
      answer.call(this, p);
      if (calls > n) sim.set_registers = () => { delete sim.set_registers; };
    };
    ok(camapp.play_native === null && !camapp.play_list.length, `${tag}: no play module, no picture: ${camapp.play_list.length}`);
    try { const r = pl.run_input({ type: 'usb', action: 'plug' }); error = r.error ?? null; } catch (e) { error = e.message; }
    if (control) ok(calls > 0 && /stopped at 0xa2100307/.test(String(error)), `${tag}: stopped at the call's end: ${calls}, ${String(error).slice(0, 200)}`);
    else ok(calls > 0 && error === null && lab.state_names.get(lab.state()) === 'SS_USB/USB_MENU', `${tag}: the plug brings up USB_MENU, the response block made: ${calls}, ${h8(lab.state())} ${String(error).slice(0, 200)}`);
    ok(sim.set_registers === set, `${tag}: the registers' setter as it was`);
    try { pl.close_session(); } catch { /* the control's session stopped */ }
  }
  return { checks, bad };
}

export async function usbScreenSession(host, evf = false, mutant = undefined) {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const want = SCREEN[MODEL], tag = `${MODEL} --usb ${host ? 'host' : 'cable'}${evf ? ' from the EVF' : ''}`;
  if (!want) return { checks, bad: [`${MODEL} takes no USB host`] };
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', out: '<out>', no_wait_on_error: true, usb: host ? 'host' : 'cable', ...(mutant && { x_mutant: mutant }) }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, gui = () => lab.state_names.get(lab.state());
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const status = () => { pl.publish_status(); return pl.status_doc; };
  const press = (id) => { for (const action of ['down', 'up']) { const r = pl.run_input({ type: 'key', id, action }); if (r.error) bad.push(`${tag}: ${id} ${action}: ${r.error}`); } idle(600); };
  // the composed picture's rows: a row's colour at its left end and how many pixels of its middle differ from it (its
  // text), the cursor the one row whose colour no other has
  const screen = () => {
    const [w, h, px] = s.frame();
    const rows = Array.from({ length: want.rows }, (_, k) => {
      const y0 = want.y0 + 64 * k, bg = px[(y0 + 30) * w + 20];
      let text = 0;
      for (let y = y0 + 8; y < y0 + 56; y++) for (let x = 300; x < 600; x++) if (px[y * w + x] !== bg) text++;
      return { bg: h8(bg), text };
    });
    const odd = rows.map((r, k) => k).filter((k) => rows.filter((r) => r.bg === rows[k].bg).length === 1);
    return { size: `${w}x${h}`, rows, cursor: odd.length === 1 ? odd[0] : null };
  };
  idle(500);
  const gui0 = gui();
  ok(!s.usb_cable_in() && (host ? status().usb?.cable === 'out' : !('usb' in status())), `${tag}: the start with the cable out: ${JSON.stringify(status().usb)}`);
  const eye = () => { const r = pl.run_input({ type: 'switch', id: 'eye' }); idle(300); return r.error ?? r.switch_unmade ?? null; };
  if (evf) ok(eye() === null && s.device === 'evf', `${tag}: the eye at the finder: ${s.device}`);
  const plug = pl.run_input({ type: 'usb', action: 'plug' });
  idle(300);
  if (evf) {
    const { OPENED_WORD, DEVICE } = await import('../src/lab/display.mjs'), opened = () => lab.sim.u32(OPENED_WORD) >>> 0;
    ok(opened() === DEVICE.tft.mask && !plug.error && lab.state() === GUI_USB_MENU, `${tag}: the firmware shows the select screen on the TFT: opened ${opened()}, ${h8(lab.state())} ${plug.error ?? ''}`);
    if (mutant) { ok(s.device === 'evf', `${tag}, ${mutant}: the lab stays on the ${s.device}`); pl.close_session(); return { checks, bad }; }
    const at = screen();
    ok(s.device === 'tft' && at.size === '900x600' && at.cursor === 0 && at.rows.every((r) => r.text > 300), `${tag}: the ${s.device}'s picture is the select screen: ${JSON.stringify(at)}`);
    for (const k of [1, 2]) { const said = eye(); ok(pl.session === s && s.device === 'tft' && opened() === DEVICE.tft.mask && (k === 1) === (said === null), `${tag}: the eye input ${k} there: ${s.device}, ${said}`); }
    press('down');
    ok(screen().cursor === 1, `${tag}: DOWN moves the cursor: ${screen().cursor}`);
    pl.close_session();
    return { checks, bad };
  }
  const used = pl.stand_ins_in_use().filter((x) => ['S-USBHOST', 'A-SHIPDPS', 'S-USBCABLE'].includes(x)), shown = screen();
  if (!host) {
    ok(!plug.error && gui() === gui0 && lab.state() === GUI_SHOOTING, `${tag}: the plug keeps the shooting screen: ${gui()} ${plug.error ?? ''}`);
    ok(used.join() === 'S-USBCABLE' && !('usb' in status()), `${tag}: S-USBCABLE alone, no usb in the status: ${used}`);
    ok(!(shown.cursor === 0 && shown.rows.every((r) => r.text > 300)), `${tag}: no select screen in the picture: ${JSON.stringify(shown)}`);
    pl.close_session();
    return { checks, bad };
  }
  ok(!plug.error && lab.state() === GUI_USB_MENU && gui() === 'SS_USB/USB_MENU', `${tag}: the plug brings up USB_MENU: ${h8(lab.state())} ${plug.error ?? ''}`);
  ok(used.length === 3, `${tag}: the three stand-ins listed: ${used}`);
  ok(shown.size === '900x600' && shown.cursor === 0 && shown.rows.every((r) => r.text > 300) && !pl.frame_error, `${tag}: the composed frame: ${want.rows} rows with text, the cursor on the first: ${JSON.stringify(shown)} ${pl.frame_error ?? ''}`);
  ok(status().usb.choice === null && /select screen.*lever off/.test(status().usb.end), `${tag}: the status: ${JSON.stringify(status().usb)}`);
  press('down');
  ok(screen().cursor === 1, `${tag}: DOWN moves the cursor to the second row: ${screen().cursor}`);
  press('down');
  press('ok');
  const u = status().usb;
  ok(lab.sim.u32(s.usb_host.mode_word) === want.mode && lab.state() === GUI_WARNING && u.choice === want.choice && /connection stops here/.test(u.end),
    `${tag}: OK on the third row: mode ${want.mode}, "One Moment", named in the status: ${lab.sim.u32(s.usb_host.mode_word)}, ${h8(lab.state())}, ${JSON.stringify(u)}`);
  const lever = pl.power('off');
  const rec = pl.run_input({ type: 'usb', action: 'unplug' });
  ok(lever?.kept_on && !rec.error && rec.power_off?.frames?.some((f) => f.cmd === '0x85') && pl.session === null, `${tag}: the lever's off, then the unplug: the application's power-off, the session closed: ${JSON.stringify(rec.power_off?.frames)} ${rec.error ?? ''}`);
  return { checks, bad };
}

export async function usbSelectSession(host) {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { USB_STATE_WORD } = await import('../src/lab/play.mjs');
  if (MODEL !== 'E143') return { checks, bad: [`the USB select path is E143's here, not ${MODEL}'s`] };
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1' }, env);
  pl.camapp_components = true; pl.camapp_native_tra = true;
  pl.usb_start = 'out'; pl.usb_host = host;
  pl.open_session();
  const s = pl.session, lab = s.lab, tag = host ? 'S-USBHOST' : 'control';
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const hits = new Map([[USB_HANDLER, 0], [PARAM_38, 0], [START_PC, 0]]);
  for (const a of hits.keys()) lab.observe(a, () => hits.set(a, hits.get(a) + 1), `test: ${h8(a)}`);
  let connected = 0;
  lab.observe(CA_LOOKUP, (l, r) => { if ((r.d0 >>> 0) === USB_CONNECTED) connected++; }, 'test: CA_MAIN lookup');
  ok(lab.scpu_dev.scan.PC13 === 1 && lab.state() === GUI_SHOOTING, `${tag}: the session starts with the cable out (PC13 high) on the shooting screen: PC13 ${lab.scpu_dev.scan.PC13}, GUI ${h8(lab.state())}`);
  const r = pl.run_input({ type: 'usb', action: 'plug' });
  console.log(tag, 'plug', JSON.stringify(r.usb), r.error ?? '', [...hits].map(([a, n]) => `${h8(a)}:${n}`).join(' '));
  ok(!r.error && r.usb?.uiin_codes.includes('0x2020400') && lab.scpu_dev.scan.PC13 === 0, `${tag}: the plug drops PC13 and UI_IN decodes 0x02020400: ${JSON.stringify(r.usb)} ${r.error ?? ''}`);
  ok(connected >= 1 && hits.get(USB_HANDLER) >= 1, `${tag}: CA_MAIN takes OLY_USB_CONNECTED and its handler ${h8(USB_HANDLER)} runs: ${connected}, ${hits.get(USB_HANDLER)}`);
  const state = lab.sim.read(USB_STATE_WORD, 2), used = pl.stand_ins_in_use();
  if (!host) {
    ok(hits.get(PARAM_38) === 0 && lab.state() === GUI_SHOOTING, `control: no command 38, the GUI stays at 0x0108: ${hits.get(PARAM_38)}, ${h8(lab.state())}`);
    ok(!used.includes('S-USBHOST') && used.includes('S-USBCABLE'), `control: S-USBCABLE listed, S-USBHOST not: ${used.filter((x) => x.startsWith('S-USB'))}`);
    return { checks, bad };
  }
  ok((state[0] | state[1] << 8) === 1 && s.usb_host?.answers.length >= 1, `S-USBHOST: the driver's state ${h8(USB_STATE_WORD)} reads 1 after its answers: ${state[0] | state[1] << 8}, ${s.usb_host?.answers.length}`);
  ok(hits.get(PARAM_38) >= 1 && lab.state() === GUI_WARNING, `S-USBHOST: command 38 PC_START_PC_USB_SELECT is issued and the GUI goes to 0x0105 ("One Moment"): ${hits.get(PARAM_38)}, ${h8(lab.state())}`);
  ok(hits.get(START_PC) === 1, `S-USBHOST: the PC application's SubAppStatePc runs startPc once: ${hits.get(START_PC)}`);
  ok(used.includes('S-USBHOST') && used.includes('S-USBCABLE'), `S-USBHOST and S-USBCABLE listed: ${used.filter((x) => x.startsWith('S-USB'))}`);
  // the control of usbDpsSession: 4517 at the template's 0 makes Select mode 2, MTP, connected without a question
  ok(lab.get(DPS) === 0 && lab.sim.u32(PC_MODE) === 2, `S-USBHOST: the shipping info DPS reads 0 and the PC mode is 2: ${lab.get(DPS)}, ${lab.sim.u32(PC_MODE)}`);
  idle(2000);
  ok(lab.state() === GUI_WARNING, `S-USBHOST: 2 s on the GUI is still at 0x0105: ${h8(lab.state())}`);
  return { checks, bad };
}

export async function usbDpsSession(leverOff) {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { displayed_windows } = await import('../src/lab/windows.mjs');
  const { POWER_OFF } = await import('../src/lab/power.mjs');
  if (MODEL !== 'E143') return { checks, bad: [`the USB select path is E143's here, not ${MODEL}'s`] };
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1' }, env);
  pl.camapp_components = true; pl.camapp_native_tra = true;
  pl.usb_start = 'out'; pl.usb_host = true; pl.usb_dps = true;
  pl.open_session();
  const s = pl.session, lab = s.lab, mode = () => lab.sim.u32(PC_MODE);
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  let startPc = 0;
  lab.observe(START_PC, () => { startPc++; }, 'test: startPc');
  ok(lab.get(USB_MODE) === 255 && lab.get(DPS) === 1 && lab.state() === GUI_SHOOTING, `the start: setting 82 Select (255), DPS 1, the shooting screen: ${lab.get(USB_MODE)}, ${lab.get(DPS)}, ${h8(lab.state())}`);
  ok(pl.stand_ins_in_use().includes('A-SHIPDPS'), 'A-SHIPDPS listed');
  const plug = pl.run_input({ type: 'usb', action: 'plug' });
  ok(!plug.error && lab.state() === GUI_USB_MENU && lab.state_names.get(lab.state()) === 'SS_USB/USB_MENU', `the plug takes the GUI to 0x0a01 SS_USB/USB_MENU: ${h8(lab.state())} ${plug.error ?? ''}`);
  ok(mode() === 0 && startPc === 0, `the PC mode is 0 (select) and startPc has not run: ${mode()}, ${startPc}`);
  // the screen's rows (X 2026-12-22: five rows of 64 lines from line 141: Storage, MTP, RAW/Control, USB PD, Exit), as
  // the GUI drew them: a row's pixels over the three displayed OSD planes, the cursor's differing from the rest
  const rowsOf = () => {
    s.to_boundary();
    const win = displayed_windows(lab, 'tft', 900);
    // the row's bytes at its left end, clear of the text, and whether the row holds more than that one background
    return [0, 1, 2, 3, 4].map((k) => {
      const at = (x, y) => [0, 1, 2].map((l) => win.get(l)[y * 900 + x]).join();
      const y0 = 141 + 64 * k, bg = at(20, y0 + 30);
      let text = 0;
      for (let y = y0 + 8; y < y0 + 56; y++) for (let x = 300; x < 600; x++) if (at(x, y) !== bg) text++;
      return { bg, text };
    });
  };
  const cursorOf = (rows) => { const odd = rows.map((r, k) => [r.bg, k]).filter(([b]) => rows.filter((r) => r.bg === b).length === 1); return odd.length === 1 ? odd[0][1] : null; };
  const first = rowsOf();
  ok(first.every((r) => r.text > 300) && cursorOf(first) === 0, `five rows with text, the cursor on the first: ${JSON.stringify(first)}`);
  if (leverOff) {
    const lever = pl.power('off');
    ok(pl.session === s && lever?.kept_on && lab.state() === GUI_USB_MENU, `the lever's off with the cable in keeps the session on the select screen: ${lever?.kept_on} ${h8(lab.state())}`);
    const rec = pl.run_input({ type: 'usb', action: 'unplug' });
    ok(!rec.error && rec.power_off?.frames?.some((f) => f.cmd === '0x85') && pl.session === null, `the unplug: the application's power-off to its last write, the session closed: ${JSON.stringify(rec.power_off?.frames)} ${rec.error ?? ''}`);
    return { checks, bad };
  }
  const press = (id) => { for (const action of ['down', 'up']) pl.run_input({ type: 'key', id, action }); idle(600); };
  press('up');
  ok(cursorOf(rowsOf()) === 4, `UP wraps the cursor to the last row: ${cursorOf(rowsOf())}`);
  press('ok');
  ok(mode() === 6 && startPc === 0 && lab.state() === GUI_WARNING, `OK on Exit: mode 6, no startPc, 0x0105: ${mode()}, ${startPc}, ${h8(lab.state())}`);
  let shutdowns = 0;
  lab.observe(POWER_OFF.shutdown.entry, () => { shutdowns += 1; }, 'test: shutDown');
  let err = null;
  try { const r = pl.run_input({ type: 'usb', action: 'unplug' }); err = r.error ? { message: String(r.error) } : null; } catch (e) { err = e; }
  // the application's own power-off, which the firmware declines with the lever on (docs/hle-gaps/4.3.md 4.3.124)
  ok(!err && shutdowns === 1 && pl.session === s && !s.power_off_due(), `the unplug with the lever on: the application's shutDown, declined, the session kept: ${shutdowns} calls, ${h8(lab.state())}, ${err?.message.split('\n')[0] ?? 'no error'}`);
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const asked = process.argv.slice(2), one = (name) => !asked.length || asked.includes(name);
  const { partNamed } = await import('./testrun.mjs');
  partNamed(asked, ['control', 'host', 'dps', 'exit', 'units', 'screen', 'evf', 'playoff']);
  let checks = 0, bad = [];
  if (one('units')) { const r = await usbModeUnits(); checks += r.checks; bad = bad.concat(r.bad); }
  for (const host of [false, true]) {
    if (!one('screen')) continue;
    const r = await usbScreenSession(host);
    checks += r.checks; bad = bad.concat(r.bad);
  }
  for (const mutant of [undefined, 'output-unfollowed']) {
    if (!one('screen') && !one('evf')) continue;
    const r = await usbScreenSession(true, true, mutant);
    checks += r.checks; bad = bad.concat(r.bad);
  }
  if (one('playoff')) { const r = await usbPlayOffSession(); checks += r.checks; bad = bad.concat(r.bad); }
  for (const host of [false, true]) {
    if (!one(host ? 'host' : 'control')) continue;
    const r = await usbSelectSession(host);
    checks += r.checks; bad = bad.concat(r.bad);
  }
  for (const leverOff of [true, false]) {
    if (!one(leverOff ? 'dps' : 'exit')) continue;
    const r = await usbDpsSession(leverOff);
    checks += r.checks; bad = bad.concat(r.bad);
  }
  for (const b of bad) console.log('FAIL', b);
  console.log(`${checks - bad.length}/${checks} ok`);
  process.exit(bad.length ? 1 : 0);
}
