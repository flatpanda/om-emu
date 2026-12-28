// The display switch in playback, while recording and at the clock prompt (docs/hle-gaps/4.9.md 4.9.10;
// src/lab/play.mjs live_switch, native_switch, connect and tp_mask_check, src/fw/facts.mjs guiTouch).
//   eyeplayUnits    guiTouch on small images (both forms of the set, one call wanted, the getter's form); the fact on
//                   every body; the masks its table gives on the user's firmware are the session's part
//   eyeplaySession  one body with an EVF (OM_EMU_MODEL), a card with two pictures taken in the session:
//     playback      PLAY, the eye to the EVF, LEFT, RIGHT, the eye back, INFO, LV, LV, PLAY: the same playback screen on
//                   the other display, as a session started on the EVF shows it, and, back on the TFT, the frame it had
//                   there. The pictures are a window and a chart, the live view after them is grey, and each frame's
//                   luma is the card file's (refs/jpeg.mjs): the picture is on the display after each switch. Controls
//                   (E143, E148): the live view attached over the native module's picture, S-PLAYVIEW's picture not
//                   drawn again. On ten bodies (FIXES_OUTPUT) PLAY on the TFT fixes the output, and the application
//                   itself ends playback at the eye, by its message 0x9052 before its own output change: the shooting
//                   screen on the EVF, and PLAY again there, with no output fixed. They end
//                   playback at the eye there too, so LV is not tried on INFO's screen. Controls:
//                   sequence-reader-2 on
//                   E143, play-rpc-refused and play-unfinished on the other bodies, app-return-unheld on the ten, no-return-rest on those whose eye driver runs (RESTS, 4.7.72)
//     the menu      (NATIVE) MENU in playback after the eye's switch: the live view waits there too
//     enlarged      PLAY in the viewfinder, three times and RIGHT, LV to the monitor: the enlarged view is there with
//                   its part of the file, and LV again gives the picture the viewfinder had, but for the GUI's own
//                   drawing over it (E143's native module too, X; ENDS_PLAYBACK: the shooting screen).
//                   In it the GUI asks for the part within the connect (docs/model-survey.md finding 212). Control:
//                   play-rpc-refused on the bodies without the native play module
//     touch off     MODE_TOUCH_PANEL_ONOFF 0: no gestures on the TFT after the eye and LV, those of the screen again at 1.
//                   Control: touch-off-unread
//     recording     REC (E143 and E146: at the dial's Movie), the eye twice, LV twice, REC, PLAY: the recording runs on,
//                   and the GUI's recording screen and its gesture mask are those of REC with no switch. Control: a mask
//                   that is not the screen's stops the switch
//     a release     on the bodies with the components' own release (NATIVE): the eye at the finder in a series and in a
//                   bulb exposure, S2 held: the components refuse the output change, the display stays, the series
//                   goes on (more files) and the exposure too (none yet), and at the end the application makes the
//                   change itself. Control: refused-unread
//   eyeplayStart    the ten of FIXES_OUTPUT started on the EVF (docs/hle-gaps/4.9.md 4.9.13), with a scene: the eye is
//                   at the finder from the start, so PLAY stays there; MENU goes to the monitor, and PLAY in the menu
//                   to playback in the viewfinder, or on four bodies (MENU_PLAY_ENDS) to the shooting screen there.
//                   With the eye's state cleared by hand PLAY goes to the monitor. The picture is on the display each
//                   time. Control: output-early (the change of display followed inside the DISPLAY task's open, the
//                   picture left where it was drawn) stops E137 and leaves E118's and E120's screen without the picture
//   node emu/test/test_eyeplay.mjs [--units|--session|--start]      (OM_EMU_MODEL=E144 ... for another body's session)
const J = JSON.stringify;
export const EYEPLAY_BODIES = ['E143', 'E146', 'E147', 'E148', 'E144', 'E139', 'E134', 'E137', 'E125', 'E140', 'E130', 'E122', 'E120', 'E118'];
const NATIVE = ['E143', 'E146', 'E147'];
// the bodies whose application ends playback at the eye sensor's event (docs/hle-gaps/4.9.md 4.9.10), those but
// E118 only at the monitor's normal position (docs/model-survey.md finding 180); RESTS: the seven of them whose eye
// sensor's driver runs, where the event comes before the lab's connect (docs/hle-gaps/4.7.md 4.7.72)
const RESTS = ['E139', 'E144', 'E125', 'E130', 'E134', 'E137', 'E140'], ENDS_PLAYBACK = ['E118', 'E120', 'E122', ...RESTS];
// the bodies whose application fixes the TFT when PLAY or MENU is pressed there, and ends that screen at the eye (X;
// docs/hle-gaps/4.9.md 4.9.13)
export const FIXES_OUTPUT = ENDS_PLAYBACK, TO_SHOOTING = '0x9052';
// the bodies whose application closes the touch driver at MENU while the touch panel is off (X, the trace of the
// close): E134's endTouchPanel 0x50cdaf8c reaches 0x5017c0be, which clears the opened flag 0x6231c904 and writes 0 to
// the mask 0x6231c908 (0x5017c0da, 0x5017c0f0). With the panel on, and on E139 and E144 with it off, MENU does not
// reach the close. Why E134 alone does is ?
const MENU_CLOSES_TOUCH = ['E134'];
// the bodies whose application leaves the menu for the shooting screen at PLAY while the eye is at the finder (X; so
// too with S-OUTDISP's old answer, the mutant menu-keeps-evf); on the TFT they go to playback as the others
const MENU_PLAY_ENDS = ['E125', 'E134', 'E139', 'E144'];
// what output-early does to PLAY in the menu on a body: the stop's message, or null: the screen without the picture
const EARLY = { E137: /^\w+: .*H-RESEND on evf: .*the asynchronous branch ran/s, E118: null, E120: null };

export async function eyeplayUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const thrown = (f) => { try { f(); return null; } catch (e) { return e.message; } };
  const { guiTouch } = await import('../src/fw/facts.mjs');
  const { FACTS } = await import('../src/fw/ports.mjs');
  const B = 0x50000000, SET = B + 0x100, GET = B + 0x400, WORD = 0x61112220, TABLE = 0x61333440;
  const le = (v) => [v & 0xff, v >>> 8 & 0xff, v >>> 16 & 0xff, v >>> 24 & 0xff];
  const call = (at, to) => [0xdd, ...le(to - B - at), 0xff, 0x00, 0x00];
  const image = (...parts) => { const b = new Uint8Array(0x600).fill(0xcb); for (const [at, bytes] of parts) b.set(bytes, at); return b; };
  // the set's opening: its test of the setting 425
  const opening = [0x100, [0x3c, 0x20, 0x08, 0x00, 0x42, 0x08, 0x2c, 0xa9, 0x01, 0xdd, ...le(0x3f7), 0xb0, 0x14, 0x58, 0x08, 0xa0, 0x01, 0xc8, 0x05, 0xdf]];
  const getter = [0x400, [0xf8, 0x60, 0x0c, 0xfc, 0xdc, ...le(TABLE), 0x54, 0xf3, 0x80, 0xde, 0x00, 0x00]];
  const early = [0x120, [0xfc, 0xa0, ...le(WORD), 0xb0, 0x00, 0xc9, 0x05, 0xdf, 0xf0, 0x20, ...call(0x12d, GET)]];
  const skip = [0x120, [0xfc, 0xa0, ...le(WORD), 0xb0, 0x00, 0xc8, 0x25, ...call(0x12a, GET)]];
  const want = J({ screen: WORD, table: TABLE, setting: 425 });
  ok(J(guiTouch(image(getter, opening, early), SET, GET)) === want, 'the set that returns with no screen object');
  ok(J(guiTouch(image(getter, opening, skip), SET, GET)) === want, 'and the one that skips to its end (E118)');
  ok(/0 calls of/.test(thrown(() => guiTouch(image(getter, opening), SET, GET)) ?? ''), 'a set with no call of the getter is refused');
  ok(/2 calls of/.test(thrown(() => guiTouch(image(getter, opening, early, [0x140, [...early[1].slice(0, 13), ...call(0x14d, GET)]]), SET, GET)) ?? ''), 'and one with two');
  ok(/not the getter/.test(thrown(() => guiTouch(image(early), SET, GET)) ?? ''), 'and a getter of another form');
  ok(/0 tests of a setting/.test(thrown(() => guiTouch(image(getter, early), SET, GET)) ?? ''), 'a set that tests no setting first is refused');
  for (const m of EYEPLAY_BODIES.filter((x) => FACTS[x])) ok(Number.isInteger(FACTS[m].gui_touch?.screen) && Number.isInteger(FACTS[m].gui_touch?.table) && [425, 426].includes(FACTS[m].gui_touch.setting), `${m}: the fact gui_touch: ${J(FACTS[m].gui_touch)}`);
  return { checks, bad };
}

// The differences of a frame's luma from a file's, on a grid over the middle of the display with the file's shape,
// where a picture fitted to the display is (the GUI's drawing over it is less than half of it). mag: enlarged so many
// times, with the file's column x in the display's middle. off: their median, not enlarged; alike: how many are none
const GRID = Array.from({ length: 24 }, (_, i) => (i + 1) / 25), SAME = 2, PICTURE = 1;       // (PICTURE: the file PLAY shows, the last one)
function diffs([w, h, words], file, mag, x) {
  const pw = Math.min(w, h * file.w / file.h), d = [];
  for (const v of GRID) for (const u of GRID) {
    const fx = Math.floor(x + (u - 0.5) * file.w / mag), fy = Math.floor(file.h * (0.5 + (v - 0.5) / mag));
    d.push(Math.abs((words[Math.floor(v * h) * w + Math.floor(w / 2 + (u - 0.5) * pw)] & 0xFF) - (file.luma[fy * file.w + fx] ?? 999)));
  }
  return d;
}
const off = (frame, file) => { const d = diffs(frame, file, 1, file.w / 2).sort((a, b) => a - b); return d[d.length >> 1]; };
const alike = (frame, file, mag, x) => diffs(frame, file, mag, x).filter((d) => d <= SAME).length;
// the file a frame shows, by its number from 0, or null
const shown = (frame, files) => { const k = files.findIndex((f) => off(frame, f) <= SAME); return k < 0 ? null : k; };
// the column of the file in the middle of a frame that shows a part of it mag times enlarged, or null: from the file's
// middle to PERIOD on, where the chart repeats (X, 152 of 1600; RIGHT once moves the part by 32)
const PERIOD = 140;
function middle(frame, file, mag) {
  let best = [0, null];
  for (let x = file.w / 2 - 8; x <= file.w / 2 + PERIOD; x += 2) { const n = alike(frame, file, mag, x); if (n > best[0]) best = [n, x]; }
  return best[0] > GRID.length ** 2 / 2 ? best[1] : null;
}

async function open(more = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { openVolume } = await import('../refs/volume.mjs'), { decodeJpeg } = await import('../refs/jpeg.mjs');
  const card = new SdCard();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...more },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
  pl.open_session();
  const s = pl.session, lab = s.lab;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const press = (id) => { pl.run_input({ type: 'key', id, action: 'down' }); idle(100); pl.run_input({ type: 'key', id, action: 'up' }); idle(700); };
  const eye = (value) => { const r = pl.run_input({ type: 'switch', id: 'eye', value }); idle(700); return r.switch; };
  const lv = () => { const r = pl.run_input({ type: 'key', id: 'lv', action: 'down' }); idle(700); return r.switch; };
  const files = [];                                // photos()'s, their luma as the independent reader has it
  // (words: the frame itself, left out of what a failure prints)
  const look = () => { const f = s.frame('boundary'), sha = createHash('sha256').update(Uint32Array.from(f[2])).digest('hex').slice(0, 16); return Object.defineProperty({ pic: shown(f, files), device: s.device, size: [f[0], f[1]], state: lab.state(), panel: lab.panels.at(-1)?.[1], sha }, 'words', { value: f[2] }); };
  // a screen's frames over 2 s: the detail screen's alternate (E143's two, with no switch)
  const phases = () => { const all = new Set(); for (let i = 0; i < 20; i++) { idle(100); all.add(look().sha); } return [...all].sort().join(' '); };
  // past the clock prompt, and two pictures on the card; then the scene is another than theirs, so that a live view
  // left on the display is not taken for a picture
  const photos = () => {
    const scene = (preset) => pl.run_input({ type: 'scene', change: { liveview: true, preset } });
    scene('window'); idle(1000); press('s1'); press('s2');
    scene('chart'); idle(300); press('s2');
    scene('grey'); idle(700);
    const v = openVolume((lba, n) => card.read(lba, n));
    for (const { path } of s.storage.files) {
      const e = v.find(path.slice(3).replaceAll('\\', '/')), d = decodeJpeg(v.data(e).subarray(0, e.size));
      files.push({ w: d.width, h: d.height, luma: d.components[0].samples });
    }
  };
  return { pl, s, lab, idle, press, eye, lv, look, phases, photos, files };
}
const close = (o) => { try { o.pl.close_session(); } catch { /* closed */ } };
const message = (f) => { try { f(); return null; } catch (e) { return `${e.constructor.name}: ${e.message}`.slice(0, 400); } };

// whether frame b is a with the OSD's greys brighter and nothing else: what differs is under 2% of the frame, grey, and
// each grey of a became one brighter grey (X: 1.0% on E143 and E146, 0x3b, 0x76 and 0xb1 as 0x43, 0x86 and 0xc8)
function brighter(a, b) {
  const to = new Map();
  let n = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    n += 1;
    if (!to.has(a[i])) to.set(a[i], b[i]);
    if (to.get(a[i]) !== b[i] || a[i] >>> 8 !== 0x8080 || b[i] >>> 8 !== 0x8080 || b[i] <= a[i]) return false;
  }
  return a.length === b.length && n < 0.02 * a.length;
}
async function playback(ok, MODEL, panels) {
  // the picture's playback on a session started on the EVF. With E143's, E146's and E147's own playback the application
  // dims the EVF's OSD where it opens the screen there (white 177, level 89) and not at the switch (200, level 101; X):
  // there the frames are compared but for that (brighter)
  const e = await open({ device: 'evf' });
  let there = null;
  const start = message(() => { e.photos(); e.press('play'); there = Object.assign(e.look(), { colours: new Set(e.s.frame('boundary')[2]).size }); });
  close(e);
  const o = await open(), at = [], blink = [], ends = ENDS_PLAYBACK.includes(MODEL), fixes = FIXES_OUTPUT.includes(MODEL);
  let states = [], followed = 0;
  const err = message(() => {
    const step = (name, f) => { f(); at.push([name, o.look()]); };
    o.photos();
    step('shooting', () => {});
    step('play', () => o.press('play'));
    const before = new Set(o.lab.events), n = o.s.outputs_followed;
    step('evf', () => o.eye(1));
    states = o.lab.events.filter((e) => e[0] === 'state' && !before.has(e)).map(([, m]) => m);
    followed = o.s.outputs_followed - n;
    if (fixes) step('evf play', () => o.press('play'));
    step('evf left', () => o.press('left'));
    step('evf right', () => o.press('right'));
    step('tft', () => o.eye(0));
    step('info', () => o.press('info'));
    if (!ends) {
      blink.push(o.phases());
      step('info lv', o.lv);
      step('info lv lv', o.lv);
      blink.push(o.phases());
    }
    step('out', () => o.press('play'));
  });
  const s = Object.fromEntries(at), same = (a, b) => a && b && a.state === b.state && a.panel === b.panel, asThere = (a, b) => (NATIVE.includes(MODEL) ? brighter(a.words, b.words) : a.sha === b.sha);
  const dev = (l, d) => l?.device === d && J(l.size) === J(panels[d]);
  const evf = fixes ? s['evf play'] : s.evf, all = err ?? J(at);
  ok(err === null && dev(s.play, 'tft') && !same(s.play, s.shooting) && s.play.pic === PICTURE && s.shooting.pic === null, `${MODEL}: PLAY on the TFT leaves the shooting screen: ${all}`);
  if (fixes) ok(dev(s.evf, 'evf') && s.evf.state === 0x0108 && s.evf.panel === 10 && states[0] === TO_SHOOTING && followed === 1, `${MODEL}: the application ends playback at the eye, the shooting screen on the EVF: ${states} ${followed} ${all}`);
  ok(dev(there, 'evf') && same(there, s.play) && there.colours > 2 && there.pic === PICTURE, `${MODEL}: playback on a start on the EVF, with its picture: ${start ?? J(there)}`);
  ok(dev(evf, 'evf') && same(evf, s.play) && evf.pic === PICTURE && there && asThere(there, evf), `${MODEL}: the same playback screen on the EVF, with its picture, its frame that of a start there (${there?.sha}): ${all}`);
  ok(dev(s['evf left'], 'evf') && same(s['evf left'], s.play) && s['evf left'].pic === 0 && s['evf right']?.sha === evf?.sha, `${MODEL}: LEFT shows the other picture there and RIGHT the first again: ${all}`);
  ok(dev(s.tft, 'tft') && same(s.tft, s.play) && s.tft.sha === s.play?.sha, `${MODEL}: back on the TFT, playback with the frame it had: ${all}`);
  ok(s.info !== undefined && s.info.sha !== s.tft?.sha && blink[0] === blink[1] && (ends || (dev(s['info lv'], 'evf') && same(s['info lv'], s.info) && dev(s['info lv lv'], 'tft') && same(s['info lv lv'], s.info))),
    `${MODEL}: INFO's screen, over LV to the EVF and back, its frames the same: ${J(blink)} ${all}`);
  ok(s.out !== undefined && dev(s.out, 'tft') && same(s.out, s.shooting) && s.out.pic === null, `${MODEL}: PLAY ends on the shooting screen: ${all}`);
  close(o);
}
// The controls of the picture's check: the switch without what keeps the picture on the display
const PICTURE_CONTROLS = { E143: ["the live view attached over the native module's picture", (s) => { s.img1_taken = () => false; }],
  E148: ["S-PLAYVIEW's picture not drawn again", (s) => { s.playview_again = s.playview_kept = () => {}; }] };
async function pictureControl(ok, MODEL) {
  const [what, broken] = PICTURE_CONTROLS[MODEL], o = await open();
  let l = null;
  const err = message(() => { o.photos(); o.press('play'); broken(o.s); o.eye(1); l = o.look(); });
  ok(err === null && l.device === 'evf' && l.pic === null, `${MODEL}, (control) ${what}: no picture on the EVF: ${err ?? J(l)}`);
  close(o);
}
// MENU in playback after the eye's switch, on the bodies with the native play module: the live view put off by the
// picture is not attached in the menu, whose through image is stopped (as with no switch), playback has its picture
// again, and the shooting screen the live view
async function menuAfter(ok, MODEL) {
  const o = await open(), at = [];
  const err = message(() => {
    o.photos(); o.press('play'); o.eye(1);
    const attach = o.s.scene_attach.bind(o.s);
    let n = 0;
    o.s.scene_attach = () => { n += 1; return attach(); };
    const step = (name, k) => { o.press(k); at.push([name, { ...o.look(), attached: n, lv: o.s.lv?.device, waits: o.s.lv_waits, covered: o.s.scene_covered() }]); };
    step('menu', 'menu'); step('play', 'play'); step('menu again', 'menu'); step('out', 'menu');
  });
  const s = Object.fromEntries(at), all = err ?? J(at), menu = (l) => l?.attached === 0 && l.waits && l.pic === null;
  ok(err === null && menu(s.menu) && menu(s['menu again']) && s.play.attached === 0 && s.play.pic === PICTURE && s.play.device === 'evf', `${MODEL}: MENU after the switch in playback: no live view there, and PLAY shows the picture: ${all}`);
  ok(s.out?.state === 0x0108 && s.out.attached > 0 && s.out.lv === 'evf' && !s.out.waits && s.out.covered === null, `${MODEL}: and the shooting screen after the menu has the live view: ${all}`);
  close(o);
}
const OVERLAY = 0.03;                           // (X: 0 to 2.05% of the frame)
async function enlarged(ok, MODEL, panels, mutant = null) {
  const o = await open(mutant ? { x_mutant: mutant } : {}), at = [], native = NATIVE.includes(MODEL);
  const frames = {}, err = message(() => {
    const ca = o.s.camapp, step = (name, f) => { f(); at.push([name, { ...o.look(), zoom: native ? null : J(ca.play_zoom) }]); frames[name] = Uint32Array.from(o.s.frame('boundary')[2]); };
    const plus = () => { o.pl.run_input({ type: 'dial', id: 'main', detents: 1 }); o.idle(700); };
    o.photos(); o.lv();
    step('play', () => o.press('play'));
    step('three', () => { plus(); plus(); });
    step('right', () => o.press('right'));
    step('tft', o.lv);
    step('evf', o.lv);
  });
  close(o);
  if (mutant) { ok(/RPC request\(s\) during the/.test(err ?? ''), `${MODEL}, the mutant ${mutant}: the switch in the enlarged view stops: ${err}`); return; }
  const differ = (a, b) => (frames[a] && frames[b] ? frames[a].reduce((n, v, k) => n + (v !== frames[b][k]), 0) / frames[a].length : 1);
  const s = Object.fromEntries(at), dev = (l, d) => l?.device === d && J(l.size) === J(panels[d]), same = (a, b) => a && b && a.state === b.state && a.zoom === b.zoom;
  // the part of the file each display shows, by the column in its middle
  const column = (name) => (frames[name] && o.files[PICTURE] ? middle([...s[name].size, frames[name]], o.files[PICTURE], 3) : null), cols = { three: column('three'), right: column('right'), tft: column('tft') };
  const all = err ?? J([cols, at]);
  ok(err === null && dev(s.right, 'evf') && s.three.state !== s.play.state && cols.three !== null && cols.right > cols.three + 8 && (native || s.right.zoom === J({ mag: 3, pos: [1, 0] })), `${MODEL}: three times and RIGHT in the viewfinder: ${all}`);
  ok(dev(s.tft, 'tft') && same(s.tft, s.right) && cols.tft !== null && Math.abs(cols.tft - cols.right) <= 4, `${MODEL}: the same enlarged view on the monitor, with its part of the picture: ${all}`);
  ok(dev(s.evf, 'evf') && (ENDS_PLAYBACK.includes(MODEL) ? s.evf.state === 0x0108 : same(s.evf, s.right) && differ('right', 'evf') < OVERLAY && s.evf.sha !== s.three.sha), `${MODEL}: and in the viewfinder again, ${differ('right', 'evf')} of its pixels others: ${all}`);
}
// E146 and E147 do not reach the reader at this switch (X), so the control has nothing to change there
const PLAY_CONTROLS = (m) => (m === 'E143' ? [['sequence-reader-2', /module 9 read from/]] : NATIVE.includes(m) ? []
  : [...(ENDS_PLAYBACK.includes(m) ? [['app-return-unheld', /re-entry landed on GUI state 0x0108 panel 10, not the screen the switch left \(0x0608 panel 33\)/]] : []),
    ...(RESTS.includes(m) ? [['no-return-rest', /re-entry landed on GUI state 0x0104 panel 0, not the screen the switch left \(0x0608 panel 33\)/]] : []),
    ...(['E139', 'E144', 'E118', 'E120', 'E122'].includes(m) ? [] : [['play-rpc-refused', /RPC/], ['play-unfinished', /re-entry landed on GUI state 0x0106 /]])]);

// REC at P is High Res Shot on E143 and E146 (their MODE_CUSTOM_SW_2's default): there the dial goes to Movie first
const AT_MOVIE = ['E143', 'E146'];
async function recording(ok, MODEL, panels) {
  const movie = AT_MOVIE.includes(MODEL);
  const ready = (o) => {
    o.idle(1000); o.press('s1');
    if (!movie) return;
    o.pl.run_input({ type: 'switch', id: 'mode_dial', value: o.s.status().mode_dial_positions.findIndex((p) => p.name === 'MOVIE') });
    o.idle(2500);
  };
  // a recording runs: S-RELSEQ's recording time, or S-MOVFRAMES counting (control camapp 3)
  const rolling = (o) => { const ca = o.s.camapp; return ca.status().recording_s !== null || (ca.movframes != null && ca.movframes.stopped === null); };
  // the gesture mask word and the screen's own, read as the switch's check reads them
  const { TP_MASK_WORD } = await import('../src/lab/play.mjs');
  const o = await open(), at = [], rests = [];
  const here = () => ({ ...o.look(), sha: undefined, mask: o.lab.sim.u32(TP_MASK_WORD) >>> 0, own: o.s.screen_mask(), rolling: rolling(o) });
  const err = message(() => {
    const step = (name, f) => { const r = f(); if (r?.tra_rest) rests.push(r.tra_rest); at.push([name, { ...here(), ...(r?.tp_mask_race && { race: r.tp_mask_race.writes.map(([v]) => parseInt(v, 16)) }) }]); };
    ready(o);
    step('shooting', () => {});
    step('rec', () => o.press('rec'));
    step('evf', () => o.eye(1));
    step('tft', () => o.eye(0));
    step('lv', o.lv);
    step('lv lv', o.lv);
    step('stop', () => o.press('rec'));
    step('play', () => o.press('play'));
  });
  const s = Object.fromEntries(at), all = err ?? J(at), dev = (l, d) => l?.device === d && J(l.size) === J(panels[d]);
  const on = (l) => l !== undefined && l.own?.screen === s.rec?.own?.screen && l.state === s.rec.state && l.panel === s.rec.panel && l.rolling;
  ok(err === null && s.shooting.own.screen === (movie ? 3 : 1) && s.shooting.mask === s.shooting.own.mask && s.rec.mask === s.rec.own.mask, `${MODEL}: with no switch the mask is the screen's, live view and REC: ${all}`);
  ok(!s.shooting?.rolling && s.rec?.rolling, `${MODEL}: REC starts a recording: ${all}`);
  ok(dev(s.evf, 'evf') && on(s.evf) && dev(s.lv, 'evf') && on(s.lv), `${MODEL}: the recording runs on, its screen on the EVF, by the eye and by LV: ${all}`);
  ok(['tft', 'lv lv'].every((k) => dev(s[k], 'tft') && on(s[k]) && (s[k].mask === s.rec.mask || (s[k].mask === 0x1f1 && s[k].race?.includes(s.rec.mask)))),
    `${MODEL}: and on the TFT again, with the mask REC set, or the touch module's start after it (A-TPMASK-1's race: E118): ${all}`);
  ok(s.stop !== undefined && J(s.stop) === J(s.shooting), `${MODEL}: REC ends the recording, on the screen before it: ${all}`);
  ok(s.play !== undefined && s.play.state !== 0x0108, `${MODEL}: and PLAY is taken: ${all}`);
  close(o);
  const c = await open();
  const m = message(() => {
    ready(c); c.press('rec'); c.eye(1);
    const check = c.s.tp_mask_check.bind(c.s);
    c.s.tp_mask_check = (w, p) => { c.lab.sim.write(TP_MASK_WORD, Uint8Array.of(0x40, 0, 0, 0)); return check(w, p); };
    c.eye(0);
  });
  // with the jack empty the output change waits for the application's TRA 672 (play.mjs tra_rest): without that wait
  if (MODEL === 'E143') {
    ok(at.length > 0 && rests.length > 0 && rests.every((r) => r.slices > 0), `${MODEL}: the switch during the recording waits for the application's transaction: ${J(rests)}`);
    const n = await open({ x_mutant: 'no-chain-rest' }), why = message(() => { ready(n); n.press('rec'); n.eye(1); });
    ok(/made no output change/.test(why ?? ''), `${MODEL}, the mutant no-chain-rest: no output change in the step: ${why}`);
    close(n);
  }
  ok(/rebuilt with gesture mask 0x40, not the 0x[0-9a-f]+ of the GUI's screen/.test(m ?? ''), `${MODEL}: another mask stops the switch: ${m}`);
  close(c);
}

// The touch panel off (MODE_TOUCH_PANEL_ONOFF 0): the GUI sets no gestures any more, so the mask stays through the menu
// (0 where MENU closes the touch driver, MENU_CLOSES_TOUCH) and is 0 after a switch to the EVF and back; and on again.
// Control: touch-off-unread, the check without the setting, stops at the first switch back
async function touchOff(ok, MODEL) {
  const { TP_MASK_WORD } = await import('../src/lab/play.mjs');
  const { FACTS } = await import('../src/fw/ports.mjs'), { GUI_TOUCH_E143 } = await import('../src/fw/facts-const.mjs');
  const id = (FACTS[MODEL]?.gui_touch ?? GUI_TOUCH_E143).setting;
  for (const mutant of [undefined, 'touch-off-unread']) {
    const o = await open({ debug_api: true, ...(mutant && { x_mutant: mutant }) }), at = [], mask = () => o.lab.sim.u32(TP_MASK_WORD) >>> 0;
    const err = message(() => {
      o.idle(1000); o.press('s1'); at.push(mask());
      o.pl.run_input({ type: 'token', token: `SET:${id}=0` });
      o.press('menu'); o.press('menu'); at.push(mask());
      o.eye(1); o.eye(0); at.push(mask());
      o.lv(); o.lv(); at.push(mask());
      o.pl.run_input({ type: 'token', token: `SET:${id}=1` });
      o.eye(1); o.eye(0); at.push(mask());
    });
    if (mutant) ok(/rebuilt with gesture mask 0x0, not the 0x/.test(err ?? ''), `${MODEL}, the mutant ${mutant} stops: ${err}`);
    else ok(err === null && at[0] !== 0 && J(at.slice(1)) === J([MENU_CLOSES_TOUCH.includes(MODEL) ? 0 : at[0], 0, 0, at[0]]), `${MODEL}: the touch panel off, two switches each way, and on: masks ${J(at)} ${err ?? ''}`);
    close(o);
  }
}

// The eye at the finder while S2 is held in a series and in a bulb exposure (docs/hle-gaps/4.7.md 4.7.70)
const SERIES_DRIVE = 11;
async function releases(ok, MODEL, panels) {
  const { driveIds } = await import('../src/lab/drive.mjs');
  // a drive mode as its menu row sets it: the setting's group, at the row whose first setting is the drive's value
  const drive = (o, v) => {
    const u32 = (a) => o.lab.sim.u32(a) >>> 0, id = driveIds(o.lab.image).drive, d = o.lab.descriptor(id).address, row = u32(d + 12) >>> 16, n = (u32(d + 12) & 0xffff) / row, S = o.s.constructor, hooks = S.SET_HOOKS;
    const k = Array.from({ length: n }, (_, j) => u32(u32(d + 8) + 4 * j)).indexOf(v);
    if (k < 0) throw new Error(`setting ${id} has no value ${v}`);
    S.SET_HOOKS = 1000000;
    try { o.s.set_group(id, Array.from({ length: row / 4 }, (_, j) => u32(u32(d + 4) + row * k + 4 * j))); } finally { S.SET_HOOKS = hooks; }
    o.s.camapp.pump(); o.idle(500);
  };
  const run = (o, what, at) => message(() => {
    const step = (name) => at.push([name, { device: o.s.device, asked: o.s.asked, size: o.s.frame('boundary').slice(0, 2), files: o.s.storage.files.length }]);
    const hold = (id, action, ms) => { o.pl.run_input({ type: 'key', id, action }); o.idle(ms); };
    o.idle(1000); o.press('s1');
    if (what === 'bulb') { o.pl.run_input({ type: 'switch', id: 'mode_dial', value: o.s.status().mode_dial_positions.findIndex((p) => p.name === 'B') }); o.idle(1500); } else drive(o, SERIES_DRIVE);
    hold('s1', 'down', 500); hold('s2', 'down', 500);
    at.push(['before', { files: o.s.storage.files.length }]);       // (no frame: it would take lab time)
    o.eye(1); step('held');
    hold('s2', 'up', 0); hold('s1', 'up', 4000); step('done');
    o.eye(0); step('away'); o.eye(1); step('again');
  });
  for (const what of ['series', 'bulb']) {
    const o = await open(), at = [], err = run(o, what, at), s = Object.fromEntries(at), on = (l, d, asked = d) => l?.device === d && l.asked === asked && J(l.size) === J(panels[d]);
    ok(err === null && on(s.held, 'tft', 'evf') && on(s.done, 'evf') && (what === 'series' ? s.held.files > s.before.files && s.done.files >= s.held.files : s.held.files === 0 && s.done.files === 1) && on(s.away, 'tft') && on(s.again, 'evf'), `${MODEL}: the eye at the finder in a ${what}: it goes on, and the display changes at its end: ${err ?? J(at)}`);
    close(o);
  }
  const c = await open({ x_mutant: 'refused-unread' }), m = run(c, 'bulb', []);
  ok(/ChangeOutline vt\+20 returned/.test(m ?? ''), `${MODEL}, the mutant refused-unread: the switch in the exposure stops: ${m}`);
  close(c);
}

export async function eyeplaySession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  if (!EYEPLAY_BODIES.includes(MODEL)) return { checks: 1, bad: [`${MODEL}: not a body of this test (${EYEPLAY_BODIES.join(', ')})`] };
  await playback(ok, MODEL, MODEL_INFO.panels);
  for (const [mutant, stop] of PLAY_CONTROLS(MODEL)) {
    const o = await open({ x_mutant: mutant });
// with the output fixed the first eye input is the application's alone; the lab switches from the second PLAY on
    const m = message(() => { o.photos(); o.press('play'); o.eye(1); if (FIXES_OUTPUT.includes(MODEL)) { o.press('play'); o.eye(0); o.eye(1); } });
    ok(stop.test(m ?? ''), `${MODEL}, the mutant ${mutant}: the switch in playback stops: ${m}`);
    close(o);
  }
  if (PICTURE_CONTROLS[MODEL]) await pictureControl(ok, MODEL);
  if (NATIVE.includes(MODEL)) await menuAfter(ok, MODEL);
  await enlarged(ok, MODEL, MODEL_INFO.panels);
  if (!NATIVE.includes(MODEL)) await enlarged(ok, MODEL, MODEL_INFO.panels, 'play-rpc-refused');
  await touchOff(ok, MODEL);
  await recording(ok, MODEL, MODEL_INFO.panels);
  if (NATIVE.includes(MODEL)) await releases(ok, MODEL, MODEL_INFO.panels);
  return { checks, bad };
}

export async function eyeplayStart() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { A, MODEL } = await import('../src/fw/model.mjs');
  if (!FIXES_OUTPUT.includes(MODEL)) return { checks, bad };
  const EYE = A(0xA32C1F44), SHOOTING = 0x0108, SINGLE = 0x0608, MENU = 0x1102;
  const run = async (more = {}) => {
    const o = await open({ device: 'evf', ...more }), at = {}, eye = o.lab.sim.read(EYE, 1)[0], answers = o.s.camapp.outdisp_answers;
    const err = message(() => {
      // the screen, the display, and whether the last picture is on it
      const step = (name) => { const l = o.look(); at[name] = [l.state, l.device, l.pic === PICTURE]; };
      const key = (k, name) => { o.press(k); step(name); };
      o.photos(); step('start');
      key('play', 'play'); key('play', 'out');
      key('menu', 'menu'); key('play', 'menu play');
      if (o.lab.state() !== SHOOTING) o.press('play');
      o.lab.sim.write(EYE, Uint8Array.of(0));
      key('play', 'tft play'); key('play', 'tft out');
    });
    close(o);
    return { at, err, eye, answers };
  };
  const r = await run(), ends = MENU_PLAY_ENDS.includes(MODEL), is = (name, ...want) => J(r.at[name]?.slice(0, want.length)) === J(want);
  ok(r.err === null && r.eye === 2 && r.answers === 0, `${MODEL}: the EVF start: the eye's state ${r.eye}, S-OUTDISP answered ${r.answers}: ${r.err}`);
  ok(is('start', SHOOTING, 'evf') && is('play', SINGLE, 'evf', true) && is('out', SHOOTING, 'evf'), `${MODEL}: PLAY with the eye at the finder: ${J(r.at)}`);
  ok(is('menu', MENU, 'tft') && (ends ? is('menu play', SHOOTING, 'evf') : is('menu play', SINGLE, 'evf', true)), `${MODEL}: MENU, then PLAY in it: ${J(r.at)}`);
  ok(is('tft play', SINGLE, 'tft', true) && is('tft out', SHOOTING, 'evf'), `${MODEL}: PLAY with the eye's state cleared: ${J(r.at)}`);
  if (MODEL in EARLY) {
    const c = await run({ x_mutant: 'output-early' }), stop = EARLY[MODEL];
    ok(stop ? stop.test(c.err ?? '') : c.err === null && J(c.at['menu play']) === J([SINGLE, 'evf', false]), `${MODEL}: (control) output-early: ${c.err ?? J(c.at)}`);
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !argv.some((a) => ['--units', '--session', '--start'].includes(a));
  let n = 0;
  if (all || argv.includes('--units')) {
    const u = await eyeplayUnits();
    console.log(`the GUI's screen gestures: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    n += u.bad.length;
  }
  if (all || argv.includes('--session')) {
    const s = await eyeplaySession();
    console.log(`the display switch in playback and while recording: ${s.checks - s.bad.length}/${s.checks}`);
    s.bad.forEach((x) => console.log('  ', x));
    n += s.bad.length;
  }
  if (all || argv.includes('--start')) {
    const s = await eyeplayStart();
    console.log(`playback and the menu on an EVF start: ${s.checks - s.bad.length}/${s.checks}`);
    s.bad.forEach((x) => console.log('  ', x));
    n += s.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
