// Playback's views that the imgpro unit's rectangle copy writes, under control camapp 3 on the body of OM_EMU_MODEL
// (E143, E146, E147; docs/hle-gaps/4.2.md 4.2.17): the image library copies a picture to one of its own size with that
// unit (0x5048f80a..73), and the IMG edge guard's decoded_fit takes the copy as the run that wrote IMG1's frame
//   indexEvfSession  one picture, PLAY in the viewfinder, the main dial's -1 detent: the index view composes on the EVF,
//                    IMG1 on the plane its page was copied to one pixel per pixel, and the picture's cell holds the
//                    thumbnail out of its own file, by the independent decoder and the test's own scale
//   panSession       one picture at the monitor, MAIN+1 to the enlarged view of one source pixel per output pixel, then
//                    the arrows: each step composes with a new frame, IMG1's bank holds the source's rows outside the
//                    navigator, and two ways to one place give one frame
//   Control in both: a guard that does not see the copies refuses the frame, IMG_EDGE_UNKNOWN
//   node emu/test/test_playcopy.mjs    (OM_EMU_MODEL=E146 / E147 for the other bodies)
import { fileURLToPath } from 'node:url';

const INDEX = 'SS_PLAY_INDEX/ID_ST_INDEX_DISPLAY', ZOOM = 'SS_PLAY_SINGLE/ID_ST_ZOOM_MODE2', RCOPY = 1, THUMB = [160, 120];
const hex = (x) => '0x' + (x >>> 0).toString(16);

async function session(tag, setup, body) {
  process.env.OM_EMU_CARD = 'off';
  const { MODEL } = await import('../src/fw/model.mjs');
  const { openSession } = await import('../host/session.mjs');
  const bad = [];
  let checks = 0;
  const check = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}, ${tag}: ${what}`); };
  const s = await openSession({ nvram: 'off', osdErrors: 'report', goOn: true });
  try {
    const step = (t) => { const r = s.step(t); if (!r.ok) throw new Error(`${t}: ${r.error}`); return r; };
    setup.forEach(step);
    const lab = s.player.session.lab, { bus, imgpro } = lab.sim.m.devices;
    const read = (at, pitch, w, h) => { const o = new Uint8Array(2 * w * h); for (let k = 0; k < h; k++) bus.read(at + k * pitch, o, 2 * w * k, 2 * w); return o; };
    // the composite's refusals with the guard as it is, and with the unit's copies hidden from it
    const refusals = (device, hide = false) => {
      const was = lab.img_filled;
      if (hide) lab.img_filled = () => was().filter((r) => r.mode !== RCOPY);
      try { return lab.compose(device, false, true).errors.filter((e) => e.name === 'IMG_EDGE_UNKNOWN').length; } finally { lab.img_filled = was; }
    };
    const plane = (c) => { const r = lab.img_steps(c, true); return { base: (r[5] << 4) >>> 0, pitch: (r[6] >>> 3) * 128, fit: lab.decoded_fit(c, r) }; };
    await body({ s, step, check, lab, read, imgpro, refusals, plane });
  } catch (e) { bad.push(`${MODEL}, ${tag}: ${String(e.stack).slice(0, 600)}`); }
  finally { try { s.close(); } catch { /* the session stopped */ } }
  return { checks, bad };
}

const PICTURE = ['wait:1500', 'scene:preset=chart,liveview=1', 'wait:300', 's1:down', 's2', 's1:up', 'wait:2000'];

export const indexEvfSession = () => session('the index view on the EVF', [...PICTURE, 'switch:eye=1', 'wait:300', 'play', 'wait:900'],
  async ({ s, step, check, lab, read, imgpro, refusals, plane }) => {
    const { openVolume } = await import('../refs/volume.mjs');
    const { decodeJpeg } = await import('../refs/jpeg.mjs');
    const { expectedView } = await import('./test_imgpipe.mjs');
    const EVF = 1, seq = s.player.frame_seq, runs0 = imgpro.runs, r = step('main_dial:-1'), { base, pitch, fit } = plane(EVF);
    check(r.gui === INDEX && !r.frame_error && s.player.frame_seq > seq, `the detent: ${r.gui}, ${r.frame_error ?? 'no refusal'}`);
    const page = imgpro.log.find((x) => x.n > runs0 && x.mode === RCOPY && x.dst === base);
    check(page && page.pitch === pitch && fit?.base === base && 2 * fit.src[0] === page.bytes && fit.src[1] === page.rows, `the page's copy to ${hex(base)}: ${JSON.stringify(page)}`);
    check(refusals('evf') === 0 && refusals('evf', true) === 1, `refusals ${refusals('evf')}, with the copies hidden ${refusals('evf', true)}`);
    // the cell: its first run after the detent writes it into the page the copy then takes
    const run = lab.img_decoded().find((x) => x.memory && x.t_ns < page.t_ns && x.dst >= page.src && x.dst < page.src + page.rows * page.src_pitch);
    const off = run.dst - page.src, y = Math.floor(off / page.src_pitch), x = off % page.src_pitch / 2, [w, h] = [run.dst_width, run.dst_height];
    const ca = s.player.session.camapp, vol = openVolume((lba, n) => s.player.session.storage.card.read(lba, n));
    const file = vol.data(vol.find(ca.images[0].file.path.slice(3).replaceAll('\\', '/')));
    let thumb = null;
    for (let i = 2; i + 3 < file.length && !thumb; i++) if (file[i] === 0xff && file[i + 1] === 0xd8 && file[i + 2] === 0xff) { const d = decodeJpeg(file.subarray(i)); if (d.width === THUMB[0] && d.height === THUMB[1]) thumb = d; }
    const want = expectedView(thumb, w, h, null).out, got = read(base + y * pitch + 2 * x, pitch, w, h);
    let n = 0;
    for (let i = 0; i < want.length; i++) if (want[i] !== got[i]) n++;
    check(n === 0 && new Set(want).size > 8, `the cell of ${w} x ${h} at ${x}, ${y}: ${n} of ${want.length} bytes differ, ${new Set(want).size} values`);
  });

export const panSession = () => session('the enlarged view', [...PICTURE, 'play', 'wait:900'],
  async ({ s, step, check, read, imgpro, refusals, plane }) => {
    const TFT = 2, hashes = [];
    for (const t of ['main_dial:+1', 'right', 'right', 'down', 'left', 'up']) {
      const seq = s.player.frame_seq, runs0 = imgpro.runs, r = step(t), { base, pitch } = plane(TFT);
      hashes.push(r.frame);
      check(r.gui === ZOOM && !r.frame_error && s.player.frame_seq > seq, `${t}: ${r.gui}, ${r.frame_error ?? 'no refusal'}`);
      const view = imgpro.log.find((x) => x.n > runs0 && x.mode === RCOPY && x.dst === base), nav = t !== 'main_dial:+1' && imgpro.log.at(-1);
      if (!view) { check(false, `${t}: no copy to ${hex(base)}`); continue; }
      // the rows above the navigator's
      const rows = nav ? Math.floor((nav.dst - base) / pitch) : view.rows >> 1, a = read(base, pitch, view.bytes >> 1, rows), b = read(view.src, view.src_pitch, view.bytes >> 1, rows);
      check(rows > 100 && a.every((v, i) => v === b[i]) && new Set(a).size > 8, `${t}: the bank's ${rows} rows against ${hex(view.src)}`);
      if (nav) check(refusals('tft') === 0 && refusals('tft', true) === 1, `${t}: refusals ${refusals('tft')}, with the copies hidden ${refusals('tft', true)}`);
    }
    check(hashes[1] === hashes[5] && new Set(hashes).size === 5, `right and right, right, down, left, up show one part: ${hashes}`);
  });

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = await indexEvfSession(), p = await panSession();
  console.log(`playback's index view on the EVF: ${i.checks - i.bad.length}/${i.checks}; the enlarged view moved: ${p.checks - p.bad.length}/${p.checks}`);
  [...i.bad, ...p.bad].forEach((x) => console.log('  ', x));
  process.exit(i.bad.length || p.bad.length ? 1 : 0);
}
