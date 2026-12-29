// The picture in the rec view (S-RECVIEW on S-TAKEPIC's native route: E143, E146, E147 at play's defaults;
// docs/hle-gaps/4.1.md 4.1.53). The application shows it on a plane of its own, IMG2, whose image it asks REC_VIEW for.
//   recviewUnits   (firmware-free)
//                  the reduction of a frame, the image's place in the request's element and its refusals (no element,
//                  outside the view, another shape), and the request as REC_MAIN reads it (camapp.mjs recview_request)
//   recviewSession a play session with a moving scene on the TFT and on the EVF, on the composites the page gets: with
//                  MODE_RECVIEW 5 (0.5 s) and 20 (2 s), on E143's TFT 3 and 10 too, IMG2 is on for the set time, the
//                  frame stands still in it and is the picture taken: the same as PLAY's own view of the file, whose
//                  pixels the play module decodes, and not as the other picture's; then the live view moves on with
//                  IMG2 off. With 0 IMG2 stays off and nothing is drawn. In the other aspect ratios (E143's TFT) the
//                  image is in the request's place and black beside it; at the selfie position it is PLAY's view
//                  mirrored. Control: the mutant recview-unfilled leaves the application's fill, a black view, as before
//   recviewDetail  (DETAIL_BODIES, control camapp 3; the E118 family's three: the form is refused by name) after playback's INFO at Detail the request has the form 1: a small
//                  picture on IMG2 with its highlights and shadows marked (docs/hle-gaps/4.3.md 4.3.124). An overexposed
//                  chart: IMG2 alone, by the latched mode word cleared for one composite, is PLAY's own picture there,
//                  and with the modes it is that with the pixels at the two levels in the two colours, by hand; after
//                  it IMG2 is off and the live view composes. Control: the mutant recview-detail, the form refused
//   node emu/test/test_recview.mjs [--units | --session | --detail]      (OM_EMU_MODEL=E146 or E147 for those bodies)
import { showScene } from './testscene.mjs';

const IMG1 = 0x20, IMG2 = 0x10, MOVING = 10;
// where each view has a 4:3 picture on the display (x, y, w, h): the rec view's as the application's request says (X on
// the three bodies; E147's EVF has 1024 x 768 pixels), PLAY's the whole panel's height
const REC = { tft: [50, 0, 800, 600], evf: [80, 4, 1440, 1080], evf_1024: [0, 0, 1024, 768] };
const PLAY = { tft: [50, 0, 800, 600], evf: [0, 0, 1600, 1200], evf_1024: [0, 0, 1024, 768] };
// the comparison: the mean Y, Cb and Cr of CELLS cells of the picture, without the rows the GUI writes on. X: a picture's
// two views are 0.08 to 0.13 apart, two pictures' 1.97 to 6.1 by the moving scene's time at each release (E143)
const CELLS = [40, 30], ROWS = [4, 25], SAME = 0.5, OTHER = 1, BLACK = 16;

export async function recviewUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { PlaySession } = await import('../src/lab/play.mjs');
  const { CamApp, RECVIEW_REQUEST: R, TAKEFREE_E143 } = await import('../src/lab/camapp.mjs');
  const { MM_SIZE, MM_ADDRESS } = await import('../src/lab/display.mjs');
  const refused = (f, re, what) => { let e = null; try { f(); } catch (x) { e = x; } ok(e !== null && re.test(e.message), `${what}: ${e?.message ?? 'not refused'}`); };
  const frame = (w, h, f) => [w, h, Array.from({ length: h }, (_, y) => Uint8Array.from({ length: 2 * w }, (_, i) => f(i, y)))];
  const reduce = PlaySession.prototype.reduce_frame;

  const p = frame(8, 4, (i, y) => (i % 2 ? (i % 4 === 1 ? 100 : 200) : 10 * (i / 2) + 40 * y));
  ok(reduce(p, [8, 4]) === p[2], 'a frame of the same size is itself');
  const half = reduce(p, [4, 2]);
  ok(half.length === 2 && half.every((r, y) => r.length === 8 && [0, 1, 2, 3].every((x) => r[2 * x] === 20 * x + 5 + 80 * y + 20)),
    `half the size is the mean of each 2 x 2: ${half.map((r) => [...r]).join(' / ')}`);
  ok(half.every((r) => [1, 5].every((i) => r[i] === 100 && r[i + 2] === 200)), 'Cb and Cr keep their places');

  // an element of 64 x 40 at 0x1000 for the handle 0xe01, none for another
  const mem = new Uint8Array(0x4000).fill(7), W = 64, H = 40;
  const lab = { scratch: new Uint8Array(8), alloc: () => 0, lab_time: () => 0,
    call: (at, r) => {
      if (at === MM_SIZE) { if (r.d0 === 0xe01) new Uint16Array(lab.scratch.buffer).set([W, H]); return { d0: r.d0 === 0xe01 ? 0 : 5 }; }
      if (at === MM_ADDRESS) return { d0: 0x1000 };
      throw new Error(`called ${at}`);
    },
    sim: { read: (a, n) => lab.scratch.slice(0, n), m: { devices: { bus: { span: (a, n) => a + n <= mem.length, write: (a, b) => mem.set(b, a) } } } } };
  const s = Object.assign(Object.create(PlaySession.prototype), { lab, lv: { geometry: {} } }), rq = { handle: 0xe01, view: [30, 20], centre: [15, 10], size: [16, 12] };
  const pic = frame(32, 24, (i) => (i % 2 ? 128 : 50)), r = s.recview_image(rq, pic);
  const px = (x, y) => mem[0x1000 + 2 * (W * y + x)];
  ok(r.address === 0x1000 && r.at.join() === '6,4', `16 x 12 centred at 15, 10: at 6, 4 (x even): ${r.at}`);
  ok(px(6, 4) === 50 && px(21, 15) === 50 && px(5, 4) === 7 && px(22, 4) === 7 && px(6, 3) === 7 && px(6, 16) === 7, 'the picture in its place alone');
  const ramp = frame(32, 24, (i) => (i % 2 ? (i % 4 === 1 ? 90 : 160) + (i >> 5) : 3 * (i >> 1)));
  s.recview_image(rq, ramp);
  const row = (y) => [...mem.slice(0x1000 + 2 * (W * y + 6), 0x1000 + 2 * (W * y + 22))], plain = row(5);
  s.recview_image({ ...rq, mirrored: true }, ramp);
  const turned = row(5), lum = (r) => r.filter((_, i) => !(i % 2)), cb = (r) => r.filter((_, i) => i % 4 === 1), cr = (r) => r.filter((_, i) => i % 4 === 3);
  ok([lum, cb, cr].every((f) => f(turned).join() === f(plain).reverse().join() && f(plain)[0] !== f(plain).at(-1)), `mirrored: Y, Cb and Cr from right to left: ${plain} -> ${turned}`);
  refused(() => s.recview_image({ ...rq, handle: 0xe09 }, pic), /handle 0x0e09: MM gives no element/, 'a handle MM does not know');
  refused(() => s.recview_image({ ...rq, centre: [25, 10] }, pic), /does not fit the view 30 x 20/, 'a picture past the view');
  refused(() => s.recview_image({ ...rq, view: [80, 20] }, pic), /does not fit the view 80 x 20 in 64 x 40/, 'a view past the element');
  refused(() => s.recview_image({ ...rq, size: [16, 16] }, pic), /has not the picture's shape, 32 x 24/, 'another shape');
  // a panel whose pixels are not square (E129, E132, E145): the size counts them, 24 x 12 at 2/3 for 4:3
  s.lv.geometry = { pixel: 2 / 3 };
  ok(s.recview_image({ ...rq, size: [24, 12] }, pic).at.join() === '2,4', '24 x 12 of pixels 2/3 as wide as high: the picture\'s shape');
  refused(() => s.recview_image({ ...rq, size: [16, 16] }, pic), /has not the picture's shape, 32 x 24/, 'another shape there too');
  s.lv.geometry = {};
  refused(() => s.recview_image({ ...rq, size: [24, 12] }, pic), /has not the picture's shape, 32 x 24/, 'the same size on square pixels');

  {
    const q = 71, block = new Uint8Array(R.bytes), v = new DataView(block.buffer);
    const put = (at, ...w) => w.forEach((x, k) => v.setUint16(at + 2 * k, x, true));
    put(R.shot_at, 3); put(R.mode_at, R.mode); put(R.handle_at, 0xe01); put(R.view_at, 900, 600, 450, 300, 800, 600);
    const ca = Object.assign(Object.create(CamApp.prototype), { takepic_on: true, log: [], takepic_releases: new Map([[3, 9]]),
      queue_name: () => 'REC', s: { opts: {}, lab: { sim: { read: (a, n) => block.slice(0, n) } } } });
    const ask = (cmd = R.command, queue = q) => ca.recview_request(queue, [6, 1, cmd, 0x1000], { [TAKEFREE_E143.queue]: q });
    ok(JSON.stringify(ask()) === JSON.stringify({ release: 9, handle: 0xe01, view: [900, 600], centre: [450, 300], size: [800, 600], mirrored: false }), `the request's fields: ${JSON.stringify(ask())}`);
    ok(ask(16) === null && ask(R.command, q + 1) === null, 'another command or queue is none');
    put(R.form_at, 0x4000); ok(ask()?.mirrored === true, 'the format bit 0x4000: mirrored');
    put(R.form_at, 1); const small = ask(); put(R.form_at, 0x4001);
    ok(small?.mirrored === false && ask()?.mirrored === true, 'the form 1, and mirrored');
    ca.s.opts.mutant = 'recview-detail'; put(R.form_at, 1); refused(ask, /format bits 0x1 /, 'control: the form 1 with the mutant recview-detail'); ca.s.opts.mutant = null;
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), form = (v) => { put(R.form_at, v); return ask(); };
    ok(same(form(0x8000), form(0)) && same(form(0xc000), form(0x4000)) && same(form(0x8001), form(1)) && form(0xc000).mirrored, 'the second slot\'s bit 0x8000 changes nothing in the request');
    ca.s.opts.mutant = 'recview-second'; put(R.form_at, 0x8000); refused(ask, /format bits 0x8000 /, 'control: the bit 0x8000 with the mutant recview-second'); ca.s.opts.mutant = null;
    for (const v of [3, 0x1000, 0x8003]) { put(R.form_at, v); refused(ask, new RegExp(`the display form and format bits 0x${v.toString(16)} `), `the form and format bits 0x${v.toString(16)}`); }
    // for a remote host (docs/hle-gaps/4.10.md 4.10.13, 4.10.16): the JPEG's buffer, beside the element with Rec View on or alone
    put(R.form_at, 0x2000); put(R.jpeg_at, 0x7f01);
    const both = { release: 9, shot: 3, jpeg: 0x7f01, handle: 0xe01, view: [900, 600], centre: [450, 300], size: [800, 600], mirrored: false };
    ok(JSON.stringify(ask()) === JSON.stringify(both), `the format bit 0x2000 with an element: ${JSON.stringify(ask())}`);
    put(R.form_at, 0x6000); ok(JSON.stringify(ask()) === JSON.stringify({ ...both, mirrored: true }), `and the element mirrored: ${JSON.stringify(ask())}`);
    ok(same(form(0xa000), both) && same(form(0xe000), { ...both, mirrored: true }), 'the same with the second slot\'s bit');
    for (const v of [0x3000, 0x2001]) { put(R.form_at, v); refused(ask, /only 0x2000, with 0x4000 for an element/, `0x${v.toString(16)} with an element`); }
    put(R.form_at, 0x2000); put(R.first_at, 0xa01); refused(ask, /only 0x2000/, 'a JPEG, an element and another handle first'); put(R.first_at, 0);
    put(R.handle_at, 0);
    ok(JSON.stringify(ask()) === JSON.stringify({ release: 9, shot: 3, jpeg: 0x7f01 }), `the format bit 0x2000 without an element: ${JSON.stringify(ask())}`);
    for (const v of [0, 0xffff]) { put(R.jpeg_at, v); refused(ask, /only 0x2000, .*and a buffer of the memory manager's/, `the JPEG's buffer ${v}`); }
    put(R.jpeg_at, 0x7f01);
    ok(same(form(0xa000), form(0x2000)), 'and without an element');
    for (const v of [0x6000, 0x3000, 0x2001]) { put(R.form_at, v); refused(ask, /only 0x2000/, `0x${v.toString(16)}`); }
    put(R.form_at, 0x2000); put(R.shot_at, 4); refused(ask, /no picture of the lab's for the shot/, 'a JPEG of a shot without a picture'); put(R.shot_at, 3);
    put(R.jpeg_at, 0); put(R.handle_at, 0xe01);
    put(R.form_at, 0);
    put(R.first_at, 0xa01); refused(ask, /the handle 0xa01 at \+88/, 'another handle first'); put(R.first_at, 0);
    put(R.shot_at, 4); ok(ask() === null && /no picture of the lab's/.test(ca.log.at(-1)[1]), 'a shot without a picture: logged, not drawn');
    // Multiple Exposure's frame: the shot at +12, with one shot in the list
    put(R.shot_at, 0, 0, 3); put(R.mode_at, R.frame_mode); put(R.count_at, 1);
    ok(ask()?.release === 9, `Mode 0x2002 of one shot: the shot at +12: ${JSON.stringify(ask())}`);
    put(R.count_at, 2);
    ok(ask() === null && /not the rec view's image/.test(ca.log.at(-1)[1]), 'Mode 0x2002 of two shots: logged, not drawn');
    put(R.mode_at, 0x1001); ok(ask() === null && /not the rec view's image/.test(ca.log.at(-1)[1]), 'another Mode: logged, not drawn');
  }
  return { checks, bad };
}

export async function recviewSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  const { DEVICE } = await import('../src/lab/display.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const RECVIEW = settingNames(MODEL).id('MODE_RECVIEW'), ASPECT = 269;

  // the mean [Y, Cb, Cr] of each cell of the rectangle at of a composite {w, raw}
  const cells = ({ w, raw }, [x0, y0, pw, ph]) => {
    const out = [];
    for (let j = ROWS[0]; j < ROWS[1]; j++) for (let i = 0; i < CELLS[0]; i++) {
      const sum = [0, 0, 0], a = [i, i + 1].map((k) => x0 + Math.floor(k * pw / CELLS[0])), b = [j, j + 1].map((k) => y0 + Math.floor(k * ph / CELLS[1]));
      for (let y = b[0]; y < b[1]; y++) for (let x = a[0]; x < a[1]; x++) for (let c = 0; c < 3; c++) sum[c] += raw[4 * (y * w + x) + c];
      out.push(sum.map((v) => v / ((a[1] - a[0]) * (b[1] - b[0]))));
    }
    return out;
  };
  // the mean difference over the cells and components
  const apart = (a, b) => a.reduce((n, c, i) => n + c.reduce((m, v, k) => m + Math.abs(v - b[i][k]), 0), 0) / (3 * a.length);

  const run = (device, mutant, body) => {
    const name = `${MODEL} ${device}${mutant ? `, mutant ${mutant}` : ''}`;
    let last = null, shas = [], pl = null;           // the newest composite, and each one's digest since moves() began
    try {
      pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'auto', out: '<out>', no_wait_on_error: true, device, x_mutant: mutant },
        { ...env, onFrame: (w, h, raw, meta) => { last = { w, h, raw: raw.slice(), sha: meta.sha16 }; shas.push(meta.sha16); } });
      pl.open_session();
      const s = pl.session;
      const idle = (ms) => { for (let t = 0; t < ms; t += 50) { const m = pl.marks(); s.idle_slice(s.lab.lab_time() + 50e6); pl.after_lab_time(m); } };
      const go = (inp) => {
        pl.apply({ ...inp, seq: ++pl.input_seq, t_wall: pl.wall() });
        if (pl.phase === 'error') throw pl.error;
        if (pl.input_error) throw new Error(pl.input_error);
      };
      const press = (id, settle) => { go({ type: 'key', id, action: 'down' }); idle(150); go({ type: 'key', id, action: 'up' }); idle(settle); };
      const planes = () => s.lab.vsc.bank(DEVICE[device].channel, true).get('DMAEN') & (IMG1 | IMG2);
      const shown = () => last;
      // a shot with the rec view at `value` tenths of a second: the last composite with IMG2 on, the distinct ones from
      // 100 ms after IMG2 came on, and the lab ms it was on; null where it never was
      const shot = (value) => {
        s.step(`SET:${RECVIEW}=${value}`);
        go({ type: 'key', id: 's2', action: 'down' }); idle(100); go({ type: 'key', id: 's2', action: 'up' });
        let on = null, off = null, view = null;
        const seen = new Set();
        for (let k = 0; k < 80 && off === null; k++) {
          if (planes() & IMG2) {
            on ??= s.lab.lab_time();
            view = shown();
            if (s.lab.lab_time() - on >= 100e6) seen.add(view.sha);
          } else if (on !== null) off = s.lab.lab_time();
          if (off === null) idle(50);
        }
        return on === null ? null : { last: view, n: seen.size, ms: Math.round((off - on) / 1e6) };
      };
      const moves = (what) => {
        shas = [];
        idle(1000);
        const n = new Set(shas).size;
        ok(n >= MOVING && planes() === IMG1, `${name}, ${what}: the live view moves: ${n} composites in a lab second, IMG1 and IMG2 0x${planes().toString(16)}`);
      };
      idle(500);
      go({ type: 'scene', change: { liveview: true } });
      showScene(s, 'moving');
      idle(300);
      body({ s, press, shot, moves, shown, idle, name });
    } catch (e) { ok(false, `${name}: ${e.message.split('\n')[0]}`); } finally { try { pl?.close_session(); } catch { /* the session stopped */ } }
  };

  for (const device of ['tft', 'evf']) {
    const at = device === 'evf' && MODEL_INFO.panels.evf[0] === 1024 ? 'evf_1024' : device;
    run(device, null, ({ s, press, shot, moves, shown, name }) => {
      const views = [];
      for (const value of MODEL === 'E143' && device === 'tft' ? [3, 10, 5, 20] : [5, 20]) {
        const r = shot(value);
        ok(r !== null && r.n === 1 && Math.abs(r.ms - 100 * value) <= 150, `${name}, Rec View ${value / 10} s: IMG2 on for ${r?.ms ?? 0} ms, ${r?.n ?? 0} composites in it (want the set time, and 1)`);
        if (!r) return;
        views.push(cells(r.last, REC[at]));
        moves(`after Rec View ${value / 10} s`);
      }
      const drawn = s.camapp.recview_images, none = shot(0);
      ok(none === null && s.camapp.recview_images === drawn && drawn === views.length, `${name}, Rec View off: IMG2 stays off, ${s.camapp.recview_images - drawn} images drawn (${drawn} before)`);
      ok(s.camapp.images.length === views.length + 1, `${name}: ${s.camapp.images.length} pictures on the card`);
      // PLAY: the last picture (without a rec view), then the ones before it
      press('play', 1500);
      const played = views.map(() => { press('left', 1500); return cells(shown(), PLAY[at]); }).reverse();
      views.forEach((v, i) => played.forEach((p, k) => {
        const d = apart(v, p);
        if (i === k) ok(d <= SAME, `${name}: the rec view ${i + 1} against PLAY's view of its picture: ${d.toFixed(2)} apart (want ${SAME} at most)`);
        else ok(d >= OTHER, `${name}: the rec view ${i + 1} against PLAY's view of picture ${k + 1}: ${d.toFixed(2)} apart (want ${OTHER} at least)`);
      }));
    });
  }
  if (MODEL === 'E143') {
    // the picture's columns and rows with an image, for the other aspect ratios: 3:2, 16:9, 1:1, 3:4
    run('tft', null, ({ s, shot, name }) => {
      for (const [aspect, want] of [[2, [0, 0, 900, 600]], [3, [0, 47, 900, 506]], [4, [150, 0, 600, 600]], [9, [226, 0, 448, 600]]]) {
        s.step(`SET:${ASPECT}=${aspect}`);
        const r = shot(5), f = r?.last;
        if (!f) { ok(false, `${name}, aspect ${aspect}: no rec view`); continue; }
        const lit = (x, y) => f.raw[4 * (y * f.w + x)] > BLACK, xs = [...Array(f.w).keys()].filter((x) => lit(x, 250)), ys = [...Array(f.h).keys()].filter((y) => lit(449, y));
        const got = [xs[0], ys[0], xs.at(-1) - xs[0] + 1, ys.at(-1) - ys[0] + 1];
        ok(got.join() === want.join(), `${name}, aspect ${aspect}: the picture at ${got} (want ${want})`);
      }
    });
  }
  // at the selfie position (the mutant monpins-selfie's start) the application asks for the picture mirrored
  run('tft', 'monpins-selfie', ({ shot, press, shown, name }) => {
    const r = shot(5);
    if (!r) { ok(false, `${name}: no rec view`); return; }
    const v = cells(r.last, REC.tft), turned = v.map((_, i) => v[i - i % CELLS[0] + CELLS[0] - 1 - i % CELLS[0]]);
    press('play', 1500);
    const p = cells(shown(), PLAY.tft), d = apart(turned, p), plain = apart(v, p);
    ok(d <= SAME && plain >= OTHER, `${name}: the rec view against PLAY's view, its left and right changed: ${d.toFixed(2)} apart (want ${SAME} at most), unchanged ${plain.toFixed(2)} (want ${OTHER} at least)`);
  });
  run('tft', 'recview-unfilled', ({ shot, name }) => {
    const r = shot(5), y = r && Math.max(...cells(r.last, REC.tft).map(([v]) => v));
    ok(r !== null && y < BLACK, `${name}: the rec view is black (control): the brightest cell's Y ${y}`);
  });
  return { checks, bad };
}

export const DETAIL_REFUSED = ['E118', 'E120', 'E122'];           // no histogram unit in the lab (kind 3)
// (E125: with the live view on nothing is composed after S2 there, whatever the form: FMT_UNMODELLED of IMG3, +0x19c
// 0x201000, X, before this change too; without the live view its session passes)
export const DETAIL_BODIES = ['E130', 'E133', 'E134', 'E137', 'E139', 'E140', 'E142', 'E143', 'E144', 'E145', 'E146', 'E147', 'E148'];
export async function recviewDetail() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  process.env.OM_EMU_CARD = 'off';
  const { MODEL } = await import('../src/fw/model.mjs'), { BOARD } = await import('../src/fw/board.mjs');
  const { openSession } = await import('../host/session.mjs'), { PROMPT } = await import('../host/walk.mjs');
  const { DEVICE } = await import('../src/lab/display.mjs');
  const later = BOARD.vsc.kind !== 1, HI = later ? [0x250, 0x254, 0x258, 0x25C] : [0x5D0, 0x5D4, 0x5D8, 0x5DC], c = DEVICE.tft.channel, C = later ? 0 : c;
  const session = async () => {
    const x = await openSession({ nvram: 'off', settle: 1000, goOn: true, camapp: '3' });
    const run = (...tokens) => { for (const t of tokens) { const r = x.step(t); if (!r.ok) throw new Error(`${t}: ${String(r.error).slice(0, 400)}`); } };
    run(...PROMPT[MODEL] ?? [], 'SET:19=100');                          // (MODE_RECVIEW on the bodies, X: the names' own where they have them)
    x.player.run_input({ type: 'scene', change: { preset: 'chart', liveview: true, mode: 'manual', shutter_s: 1 / 60, iso: 200, aperture: 5.6 } });
    run('wait:500', 's2', 'wait:3000', 'play', 'wait:500', 'info', 'wait:500');
    return { x, run, s: x.player.session };
  };
  if (DETAIL_REFUSED.includes(MODEL)) {
    const { x, run } = await session();
    let error = null;
    try { run('play', 'wait:500', 's2', 'wait:500'); } catch (e) { error = e.message; } finally { try { x.close(); } catch { /* the refusal stopped it */ } }
    ok(/S-RECVIEW: .*format bits 0x1 .*histogram/.test(error ?? ''), `${MODEL}: refused by name: ${error ?? 'passes'}`);
    return { checks, bad };
  }
  const { x, run, s } = await session();
  try {
    const lab = s.lab, m = lab.sim.m.devices.vsc.ch[C].m, h = (n) => (n === undefined ? 'none' : `0x${n.toString(16)}`), gui = () => lab.state_names.get(lab.state());
    // one image plane alone over the background (its bit in the view), without the unit's modes or as it is
    const plane = (bit, plain) => {
      const word = m[HI[0] / 4];
      if (plain) m[HI[0] / 4] = 0;
      lab.vsc.set_view(C, bit);
      try { return lab.compose('tft', false, false); } finally { lab.vsc.set_view(C, 0x3F); m[HI[0] / 4] = word; }
    };
    const detail = gui(), own = plane(1, true).words, drawn = s.camapp.recview_images;
    let asked = null;
    const draw = s.recview_image.bind(s);
    s.recview_image = (rq, ...a) => { asked = rq; return draw(rq, ...a); };
    run('play', 'wait:500', 's2:down', 'wait:100', 's2:up');
    for (let k = 0; k < 40 && !asked; k++) run('wait:50');
    run('wait:100');
    const word = m[HI[0] / 4], levels = m[HI[1] / 4], [high, low] = later ? [levels >>> 8, levels & 0xFF] : [192 + (levels >>> 10), (levels & 0xFF) >>> 2];
    const [w, hgt] = asked?.size ?? [0, 0], size = lab.compose('tft', false, false).words.length;
    ok(detail === 'SS_PLAY_SINGLE/ID_ST_DISP_DETAIL' && s.camapp.recview_images === drawn + 1 && w > 0 && w * hgt < size / 2, `${MODEL}: ${detail}, then a rec view of ${w} x ${hgt}`);
    ok(word === 0x221, `${MODEL}: HILIGHT1 ${h(word)}, blinking marks on the layer 1`);
    const raw = plane(2, true).words, want = raw.map((v) => ((v & 0xFF) >= high ? m[HI[2] / 4] : (v & 0xFF) <= low ? m[HI[3] / 4] : v)), ground = raw[0];
    let on = null, off = null;
    for (let k = 0; k < 60 && !(on && off); k++) {
      s.frame();
      const f = plane(2, false).words, shown = s.hilight_blink();
      if (shown === false) off ??= f; else if (shown) on ??= f;
      run('wait:50');
    }
    const wrong = (a, b) => (a === null ? 'none' : a.filter((v, i) => v !== b[i] && !(raw[i] === ground && a[i] === ground)).length), marked = want.filter((v, i) => v !== raw[i] && raw[i] !== ground).length;
    ok(wrong(on, want) === 0 && marked > 300, `${MODEL}: IMG2 with its marks as by hand at ${high} and ${low}: ${wrong(on, want)} pixels wrong, ${marked} marked`);
    ok(wrong(off, raw) === 0, `${MODEL}: the blink's other half without marks: ${wrong(off, raw)} pixels wrong`);
    // PLAY's detail view has the picture in the same place (X)
    const at = raw.map((v, i) => i).filter((i) => raw[i] !== ground), mean = at.reduce((n, i) => n + Math.abs((raw[i] & 0xFF) - (own[i] & 0xFF)), 0) / at.length;
    ok(at.length > 0.8 * w * hgt && mean < 6, `${MODEL}: the picture on IMG2 against PLAY's own: Y ${mean.toFixed(2)} apart over ${at.length} of ${w * hgt} pixels`);
    const used = x.player.stand_ins_in_use();
    ok(used.includes(later ? 'A-HILIGHT-3' : 'A-HILIGHT-2'), `${MODEL}: the assumption is listed: ${used.filter((n) => /HILIGHT/.test(n))}`);
    for (let k = 0; k < 24 && (s.frame(), plane(2, false).words.some((v, i, a) => v !== a[0])); k++) run('wait:500');
    run('wait:7000');
    const frame = s.frame(), left = plane(2, false).words;
    ok(gui() === 'SS_COMMON/ID_ST_CA_REQ_DISP' && Array.isArray(frame[2]) && left.every((v) => v === left[0]) && s.camapp.images.length === 2, `${MODEL}: after it ${gui()}, HILIGHT1 ${h(m[HI[0] / 4])}, ${s.camapp.images.length} pictures, nothing on IMG2: ${left.every((v) => v === left[0])}`);
  } catch (e) { ok(false, `${MODEL}: ${e.stack.slice(0, 600)}`); } finally { try { x.close(); } catch { /* stopped */ } }
  const n = await session();
  try {
    n.s.opts.mutant = 'recview-detail';
    let error = null;
    try { n.run('play', 'wait:500', 's2', 'wait:500'); } catch (e) { error = e.message; }
    ok(/S-RECVIEW: .*format bits 0x1 /.test(error ?? ''), `${MODEL}, the mutant recview-detail (control): ${error ?? 'passes'}`);
  } finally { try { n.x.close(); } catch { /* the refusal stopped it */ } }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = process.argv[2], parts = [];
  if (!['--session', '--detail'].includes(only)) parts.push(['units', await recviewUnits()]);
  if (only === '--detail') parts.push([`with playback's INFO at Detail on ${process.env.OM_EMU_MODEL ?? 'E143'}`, await recviewDetail()]);
  else if (only !== '--units') parts.push(['session', await recviewSession()]);
  for (const [name, r] of parts) {
    console.log(`the rec view's picture, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
  }
  process.exit(parts.some(([, r]) => r.bad.length) ? 1 : 0);
}
