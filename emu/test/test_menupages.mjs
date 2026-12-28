// Setup pages that stopped or froze a play session (docs/hle-gaps/4.4.md 4.4.18), E143, E146 and E147 (OM_EMU_MODEL):
//   certSession  the Certification page: MENU, five RIGHTs, six DOWNs and OK draw it with the NAND extract the hosts
//                keep, the frame the one a session on the whole .BIN draws (openSession nand 'bin', which reads
//                nothing of the extract); the page reads record 603 of the images block (E143 0x4e22b800, 88576 bytes,
//                E147 0x4e1e8a00, 76288 bytes, above the extract's RECORD_MAX); MENU twice goes back to shooting.
//                Controls: the frame is not the Setup page's, and with that record refused, as the extract before it
//                kept the images refused it, the page's step fails in S-RESNAND
//   pixmapSession  Pixel Mapping, Yes (S-PIXMAP): the Busy screen comes, the mapping ends by itself and the menu is back
//                as before, the stand-in is reported; S1 and S2 after it put a picture on the card. The mapping asked the
//                driver for one exposure and no detection. Control: with the exposure's request unknown, as before, the
//                session stops at it by name
//   node emu/test/test_menupages.mjs [--cert] [--pixmap]    (all of them without a name)
import * as N from '../src/fw/nand.mjs';

const CERT = 603, TO_CERT = ['menu', 'right', 'right', 'right', 'right', 'right', 'down', 'down', 'down', 'down', 'down', 'down'];
const SHOOTING = 'SS_COMMON/ID_ST_CA_REQ_DISP';
const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');

export async function certSession() {
  const bad = [];
  let checks = 0;
  const ok = (c, what) => { checks++; if (!c) bad.push(what); };
  const { openSession } = await import('../host/session.mjs');
  const { loadNand } = await import('../checks/lib/env.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const nand = loadNand(), im = nand.areas.find((a) => a.flags === N.IMAGES_FLAGS);
  const rec = N.nandIndex(nand.read(im.load, 0x3000)).entries[CERT];
  ok(rec.size > N.RECORD_MAX === (MODEL !== 'E146'), `the page's record ${CERT} (${h8(rec.address)}) has ${rec.size} bytes`);
  // the extract's reads, and one of its records refused (the control)
  const read0 = nand.read, reads = [];
  let refuse = false;
  nand.read = (a, n) => {
    reads.push([a >>> 0, n]);
    if (refuse && a >>> 0 >= rec.address && a >>> 0 < rec.address + rec.size) throw new N.NandError(`${h8(a)}: refused by the test`);
    return read0.call(nand, a, n);
  };
  const page = async (opts, back) => {
    const s = await openSession({ nvram: 'off', say: () => {}, ...opts });
    try {
      let last = null;
      for (const t of TO_CERT) { last = s.step(t); if (!last.ok) return { error: `${t}: ${last.error}` }; }
      const setup = last.frame;
      reads.length = 0;
      const p = s.step('ok');
      if (!p.ok) return { setup, error: String(p.error) };
      const drawn = s.step('wait:1000'), out = { setup, frame: drawn.frame, gui: drawn.gui, reads: reads.slice(), error: drawn.ok ? null : drawn.error };
      if (back) for (const t of ['menu', 'menu']) out.back = s.step(t);
      return out;
    } finally { s.close(); }
  };
  try {
    const x = await page({}, true), b = await page({ nand: 'bin' }, false);
    ok(!x.error && x.gui?.startsWith('SS_MENU') && x.reads.some(([a, n]) => a === rec.address && n === rec.size),
      `the page on the extract: ${x.error ?? x.gui}, its reads ${(x.reads ?? []).map(([a, n]) => `${h8(a)}+${n}`).join(' ')}, want ${h8(rec.address)}+${rec.size}`);
    ok(!b.error && b.reads?.length === 0 && x.frame && x.frame === b.frame, `its frame ${x.frame}, the whole .BIN's ${b.frame}, drawn with ${b.reads?.length} reads of the extract ${b.error ?? ''}`);
    ok(x.frame !== x.setup && x.setup === b.setup, `the frame is the page's (${x.frame}), not the Setup tab's (${x.setup}, ${b.setup})`);
    ok(x.back?.ok && x.back.gui === SHOOTING, `MENU twice from the page: ${JSON.stringify(x.back?.error ?? x.back?.gui)}`);
    refuse = true;
    const c = await page({}, false);
    ok(/S-RESNAND/.test(c.error ?? ''), `control: with the record refused the page's step fails in S-RESNAND: ${c.error ?? 'it passed'}`);
  } finally { nand.read = read0; }
  return { checks, bad };
}

export async function pixmapSession() {
  const bad = [];
  let checks = 0;
  const ok = (c, what) => { checks++; if (!c) bad.push(what); };
  const { openSession } = await import('../host/session.mjs');
  const run = async (control) => {
    const s = await openSession({ nvram: 'off', say: () => {} }), out = {};
    try {
      const steps = (list) => { let r = null; for (const t of list) { r = s.step(t); if (!r.ok) { out.error = `${t}: ${r.error}`; return null; } } return r; };
      out.menu = steps(['menu', 'right', 'right', 'right', 'right', 'right', 'down', 'down', 'down', 'down'])?.frame;
      out.asks = steps(['ok'])?.frame;
      const take = s.player.session.camapp.take;
      if (control) take.pixmap_refuse = () => { throw new Error('the exposure is not a request the test knows'); };
      out.busy = steps(['ok:down', 'wait:100'])?.frame;
      if (out.error) return out;
      const end = steps(['ok:up', 'wait:3000']);
      if (!end) return out;
      Object.assign(out, { end: end.frame, gui: end.gui, refusals: take.pixmaps, used: s.player.stand_ins_in_use().includes('S-PIXMAP') });
      steps(['menu', 'wait:500', `expect:gui=${SHOOTING}`, 's1', 's2', 'wait:2000', 'expect:card:DCIM/100OMSYS/P*.JPG']);
      return out;
    } finally { s.close(); }
  };
  const x = await run(false), c = await run(true);
  ok(x.busy && new Set([x.menu, x.asks, x.busy]).size === 3, `the menu, Yes / No and the Busy screen are three frames: ${x.menu}, ${x.asks}, ${x.busy}`);
  ok(x.end === x.menu && x.gui?.startsWith('SS_MENU'), `the mapping ends on the menu's frame: ${x.end} (${x.menu}), ${x.gui}`);
  ok(x.refusals === 1 && x.used, `one exposure refused, S-PIXMAP reported: ${x.refusals}, ${x.used}`);
  ok(!x.error, `a picture afterwards: ${x.error}`);
  ok(/not a request the test knows/.test(c.error ?? ''), `control: ${c.error ?? 'the session went on'}`);
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const all = !process.argv.slice(2).some((a) => a.startsWith('--'));
  let n = 0;
  for (const [flag, name, run] of [['--cert', 'the Certification page', certSession], ['--pixmap', 'Pixel Mapping', pixmapSession]]) {
    if (!all && !process.argv.includes(flag)) continue;
    const r = await run();
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  process.exit(n ? 1 : 0);
}
