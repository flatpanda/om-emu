// The VSC's highlight and shadow unit in the kind-1 compositor (src/dev/vsccompose.mjs HI; docs/hle-gaps/4.2.md 4.2.10):
//   hilightUnits     channel 2 programmed as the TFT's open leaves it (the window 64 x 32 at {40, 4}) with IMG1, 16 x 8
//                    pixels, over the background, and the unit's registers in their writers' forms, against the
//                    composite without them.
//                    Off (A-HILIGHT-1): HILIGHT1 written 0 with the seven other registers written leaves the composite
//                    word for word as it is, header ASSUMED bit 6, an ASSUMED note per register, HILIGHT_OFF counting
//                    it. Controls: without the opt-in, and with HILIGHT1 never written, each is FEATURE_UNOBSERVED
//   node emu/test/test_hilight.mjs [--units]
import fs from 'node:fs';
import path from 'node:path';

const IMAGE = path.join(path.resolve(new URL('../../', import.meta.url).pathname), 'unpacked/E143/OLY_E_143_1900_0000_0000.BIN.blk00000000.OE.0100.bin');
const HI = { HIAREA1: 0x48C, HIAREA2: 0x490, HIAREA3: 0x494, HIBC: 0x4CC, HILIGHT1: 0x5D0, HILIGHT2: 0x5D4, HILIGHT3: 0x5D8, HILIGHT4: 0x5DC };
const ALL = Object.values(HI).sort((a, b) => a - b), A_OFF = 64;
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const h = (x) => '0x' + (x >>> 0).toString(16);
const tester = (tag) => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); }, get checks() { return checks; } };
};

export async function hilightUnits() {
  const t = tester('highlight unit'), { ok } = t;
  const { createMachine } = await import('../src/machine.mjs');
  const V = await import('../src/dev/vsc.mjs');
  const IMG = 0xA0100000, BG = 0x00808010, CB = 0x40, CR = 0xC0, rom = new Uint8Array(fs.readFileSync(IMAGE));
  // the Y of IMG1's pixel (i, j): 16 values a row, both ends of the range and each side of the thresholds used below
  const YS = [0, 1, 4, 5, 6, 63, 64, 100, 128, 191, 192, 249, 250, 251, 254, 255];
  // the unit as playback's INFO leaves it (X, E143's TFT: 0x220, 0x0000fc00, 0x00d33289, 0x006ee54a, HIBC 0x1f), its
  // window this one's
  const RUN = { HIAREA1: 40 << 16 | 64, HIAREA2: 4 << 16 | 32, HIAREA3: 4, HIBC: 0x1F, HILIGHT1: 0x220, HILIGHT2: 0xFC00, HILIGHT3: 0x00D33289, HILIGHT4: 0x006EE54A };
  const fresh = (regs = {}, assume = 0, C = 2) => {
    const v = createMachine({ rom }).devices.vsc, CH = C * V.CHAN_STRIDE;
    v.dset(V.chanDbg(C, V.CH.LINE_NS), 1000);
    const reg = (off, value) => v.write(CH + off, value, 4, false);
    // the TFT open's A13 values (vsccompose.mjs FEATURES) and the registers the model reads
    for (const [off, value] of [[0x004, 0x1C0], [0x008, 1], [0x03C, 0x4000], [0x044, 0x4000], [0x428, C === 1 ? 0x29 : 8], [0x580, 0x2E], [0x584, 0x2E],
      [0x588, 0x2E], [0x58C, 0x2E], [0x590, 0x30], [0x594, 0x32], [0x598, 0x2E], [0x5A0, 0x100], [0x5A8, 0x100],
      [0x5AC, 0x100], [0x5B0, 0x100], [0x5B4, 0x100], [0x720, 1 << 24], [0x728, 100], [0x420, 40 << 16 | 64],
      [0x424, 4 << 16 | 32], [0x63C, BG], [0x61C, 8], [0x638, 0x111111], [0x4C0, 0], [0x40C, 0x111], [0x410, 0x11], [0x4E0, 0],
      [0x060, 0x20], [0x42C, (40 + 4) << 16 | 16], [0x430, (4 + 2) << 16 | 8], [0x390, IMG >>> 4], [0x3A8, 8], [0x3C0, 8],
      [0x400, 0], [0x620, 0x100], [0x4F0, 0]]) reg(off, value);
    const img = new Uint8Array(128 * 8);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 16; i++) { img[128 * j + 2 * i] = YS[i]; img[128 * j + 2 * i + 1] = i & 1 ? CR : CB; }
    v.bus.write(IMG, img);
    for (const [n, x] of Object.entries(regs)) if (x !== null) reg(HI[n], x);
    v.dbg[V.chanDbg(C, V.CH.ASSUME)] = assume;
    const bell = (cmd) => { v.doorbell(0, cmd | C << 8, 4, false); return v.dget(V.D.LAST_RESULT); };
    // the composite of the next frame, its errors' and notes' offsets, header and pixels
    const compose = () => {
      bell(4); bell(2);
      const status = bell(3), hd = (i) => v.dget(V.D.HDR + 4 * i), errs = [], notes = [];
      for (let k = 0; k < v.dget(V.D.ERR_TOTAL); k++) errs.push([v.dget(V.D.ERR_RING + 32 * k), v.dget(V.D.ERR_RING + 32 * k + 12)]);
      for (let k = 0; k < v.dget(V.D.NOTE_TOTAL); k++) if (v.dget(V.D.NOTE_RING + 16 * k) === V.NOTE.ASSUMED) notes.push(v.dget(V.D.NOTE_RING + 16 * k + 8) & 0xFFFF);
      return { status, refused: errs.filter(([e]) => e === V.E.FEATURE_UNOBSERVED).map(([, o]) => o).sort((a, b) => a - b), errs: errs.length,
        notes: notes.sort((a, b) => a - b), assumed: hd(14), frame: hd(3), words: Array.from(v.out.subarray(0, hd(1) * hd(2))), off: v.dget(V.D.HILIGHT_OFF) };
    };
    return { v, reg, compose };
  };
  const base = fresh().compose();
  ok(base.status === 0 && base.errs === 0 && base.words[0] === BG && YS.every((y, i) => base.words[2 * 64 + 4 + i] === (CR << 16 | CB << 8 | y)), `the composite without the unit: ${base.status}, ${base.errs} errors`);

  // off: HILIGHT1 written 0, the others as the end leaves them
  {
    const off = { ...RUN, HILIGHT1: 0 }, c = fresh(off, A_OFF).compose();
    ok(c.status === 0 && c.errs === 0 && same(c.words, base.words) && c.assumed === A_OFF && same(c.notes, ALL) && c.off === 1,
      `off with A-HILIGHT-1 is the composite without the unit: ${c.status}, ASSUMED ${h(c.assumed)}, notes ${c.notes.map(h)}, counted ${c.off}`);
    const n = fresh(off, 0).compose();
    ok(n.status === V.E.FEATURE_UNOBSERVED && same(n.refused, ALL) && n.off === 0, `off without the opt-in is refused at the eight: ${n.refused.map(h)}`);
    const u = fresh({ ...RUN, HILIGHT1: null }, A_OFF).compose();
    ok(u.status === V.E.FEATURE_UNOBSERVED && same(u.refused, ALL.filter((o) => o !== HI.HILIGHT1)) && u.off === 0, `HILIGHT1 never written is refused at the seven: ${u.refused.map(h)}`);
    for (const x of [0x220, 0x110, 0x200, 0x20, 1]) {
      const d = fresh({ ...RUN, HILIGHT1: x }, A_OFF).compose();
      ok(d.status === V.E.FEATURE_UNOBSERVED && same(d.refused, ALL) && d.off === 0, `HILIGHT1 ${h(x)} is not off: refused at the eight: ${d.refused.map(h)}`);
    }
  }
  return { checks: t.checks, bad: t.bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = await hilightUnits();
  console.log(`the VSC's highlight unit: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  process.exit(u.bad.length ? 1 : 0);
}
