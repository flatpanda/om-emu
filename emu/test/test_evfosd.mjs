// The EVF's OSD under the application after the eye sensor's switch (docs/om1-shutter-spec.md section 7 items 56 and
// 59, H-GUIBYAPP), on the process's model: E143, E146 or E147 (OM_EMU_MODEL), under the body's default control
// (camapp 3, the monitor's normal position):
//   evfOsdSession  a start on the TFT, 2 s, then the eye sensor to the EVF; from the first boundary after the switch,
//                  FRAMES frames each latched and composed on the EVF's channel: OSD1's DMA enable bit (DMAEN bit 2)
//                  set in every frame and the latched DMAEN the same in all of them, no enabled OSD plane's address 0;
//                  from frame SETTLE on, at least two address sets seen (the GUI's double buffer flips within the
//                  window, so both sides were latched: without a flip the check would hold vacuously) and the OSD
//                  planes alone (the lab's view mask) drawn with the shooting information, at least MIN_PIXELS pixels
//                  off the background, the same image in every frame (both sides of the double buffer carry it;
//                  E143 and E146 draw it on OSD1, E147 on OSD2, X). That image is the one a session started on the
//                  EVF shows after 2 s, reached by frame SETTLE (E143 and E146 from the first frame, E147 from the
//                  fourth, a box at the top left drawn last, X): the information is repainted at the switch, not
//                  only the items the application updates later. Control (the check's own, no session): a frame
//                  sequence whose OSD1 address alternates with 0 and whose enable flips with it (item 56's symptom
//                  before H-GUIBYAPP) fails the per-frame check, and the same sequence with both addresses set
//                  passes it
//   node emu/test/test_evfosd.mjs              (OM_EMU_MODEL=E146 or E147 for those bodies)
const BODIES = new Set(['E143', 'E146', 'E147']);
const FRAMES = 40, SETTLE = 6, MIN_PIXELS = 10000, OSD1_EN = 0x04, VIEW_OSD = 0x38, VIEW_ALL = 0x3F;
// DMAEN's bit of each OSD plane (src/dev/vsccompose.mjs: 0x20 >>> plane, OSD1 the fourth of six)
const OSD_EN = [0x04, 0x02, 0x01];

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

// The per-frame check over [{ en, osd: [OSD1, OSD2, OSD3 addresses], pixels, hash }]: the enables and addresses in
// every frame, the double buffer's flip and the image from frame settle on; null where it holds, else what fails
export function osdSteady(frames, settle = 0) {
  if (frames.length < settle + 2) return `${frames.length} frame(s)`;
  const hex = (x) => `0x${x.toString(16)}`;
  const off = frames.findIndex((f) => !(f.en & OSD1_EN) || OSD_EN.some((bit, q) => (f.en & bit) && !f.osd[q]));
  if (off >= 0) return `frame ${off}: DMAEN ${hex(frames[off].en)}, OSD addresses ${frames[off].osd.map(hex)}`;
  const late = frames.slice(settle), ens = new Set(frames.map((f) => f.en)), sets = new Set(late.map((f) => f.osd.join()));
  if (ens.size !== 1) return `DMAEN changes: ${[...ens].map(hex)}`;
  if (sets.size < 2) return 'one set of OSD addresses: the double buffer did not flip in the window';
  const thin = late.findIndex((f) => f.pixels < MIN_PIXELS);
  if (thin >= 0) return `frame ${settle + thin}: the OSD planes have ${late[thin].pixels} drawn pixels`;
  const hashes = new Set(late.map((f) => f.hash));
  if (hashes.size !== 1) return `the OSD image changes across ${hashes.size} versions`;
  return null;
}

async function open(device) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, device }, env);
  pl.open_session();
  return { pl, createHash };
}

// the EVF channel's latched bank and the composite of its OSD planes alone (the lab's view mask)
async function frameRecord(pl, createHash) {
  const { DEVICE } = await import('../src/lab/display.mjs');
  const s = pl.session, lab = s.lab, c = DEVICE.evf.channel;
  const b = lab.vsc.bank(c, true);
  lab.vsc.set_view(c, VIEW_OSD);
  const o = lab.compose('evf', false, false);
  lab.vsc.set_view(c, VIEW_ALL);
  const w = o.status === 'NONE' ? o.words : [];
  let pixels = 0;
  for (const x of w) if (x !== w[0]) pixels++;
  return { en: b.get('DMAEN') ?? 0, osd: ['OSD1DMASADR', 'OSD2DMASADR', 'OSD3DMASADR'].map((n) => b.get(n) ?? 0), pixels,
    hash: o.status === 'NONE' ? createHash('sha1').update(Buffer.from(Uint32Array.from(w).buffer)).digest('hex') : o.status };
}
const nextFrame = (s) => { s.to_boundary(); s.idle_slice(s.lab.lab_time() + 1e6); };

export async function evfOsdSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!BODIES.has(MODEL)) { ok(false, `${MODEL}: not a body of this test (${[...BODIES].join(', ')})`); return t; }
  const show = (x) => JSON.stringify(x);
  // control: item 56's symptom, OSD1's address alternating with 0 and its enable with it, fails the check
  const good = { en: 7, pixels: MIN_PIXELS, hash: 'h' };
  const side = (i) => (i & 1 ? [0xb7a4980, 0xb767a80, 0xb7e1880] : [0xb786200, 0xb749300, 0xb7c3100]);
  const flicker = Array.from({ length: 8 }, (_, i) => ({ ...good, en: i & 1 ? 3 : 7, osd: i & 1 ? [0, ...side(i).slice(1)] : side(i) }));
  ok(osdSteady(flicker) !== null, `${MODEL}: control: an OSD1 that alternates with 0 passes the check`);
  ok(osdSteady(flicker.map((f, i) => ({ ...f, en: 7, osd: side(i) }))) === null, `${MODEL}: control: a steady double buffer fails the check`);

  // the switch from a TFT start
  const { pl, createHash } = await open('tft');
  const s = pl.session;
  pl.run_input({ type: 'token', token: 'WAIT:2000' });
  let rec = null, err = null;
  try { rec = pl.run_input({ type: 'key', id: 'eye', action: 'down' }); } catch (e) { err = e.message.split('\n')[0]; }
  ok(!err && s.monitor_normal && rec?.switch?.changed && s.device === 'evf', `${MODEL}: the eye sensor's switch to the EVF: ${err ?? show(rec?.switch)}`);
  const frames = [];
  if (!err) for (let i = 0; i < FRAMES; i++) { nextFrame(s); frames.push(await frameRecord(pl, createHash)); }
  const why = osdSteady(frames, SETTLE);
  ok(why === null, `${MODEL}: the OSD planes on the EVF over ${frames.length} frames after the switch: ${why}`);
  pl.close_session();

  // the same screen as an EVF start's after 2 s
  const e = await open('evf');
  e.pl.run_input({ type: 'token', token: 'WAIT:2000' });
  nextFrame(e.pl.session);
  const ref = await frameRecord(e.pl, createHash);
  e.pl.close_session();
  const done = frames.findIndex((f) => f.hash === ref.hash);
  ok(done >= 0 && done <= SETTLE && ref.pixels >= MIN_PIXELS,
    `${MODEL}: the OSD image after the switch is the EVF start's from frame ${done} (at most ${SETTLE}; ${ref.hash.slice(0, 12)}, ${ref.pixels} pixels)`);
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await evfOsdSession();
  console.log(`the EVF's OSD after the switch: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
