// The burst-fps delta between E143 and E146 (analysis/feature-gap/README.md, "Step 2: the drive-handler delta behind
// configurable burst fps", 2026-12-14), pinned on the two unpacked main blocks and their block 2 (the setting names):
//   burstFpsUnits  (firmware: unpacked/E143 and unpacked/E146) the port pairs TAKE's readout request 0x503b8e73 with
//                  E146's 0x503b95a6; the request's 0x400 gate reads one context byte on E143 (+3640) and two on E146
//                  (+3768, +3808), and E143's 0x1000 / 0x2000 block on +3684 is not in E146's; Standby's copy of the
//                  mode record gains E146's byte +20 (into +3808) and the mode builder its byte +18, setting kind 43329;
//                  through the store's kind table and the block-2 names, kind 7745 (+17, +3640 on E143) is
//                  MODE_DIGITAL_ND on both and 43329 MODE_DIGITAL_GND on E146; the burst-fps writer (continue_fps,
//                  E143 +3124, E146 +3326) and its choice and default functions are in both, the two choice
//                  functions the same bytes but for their call's displacement, reading the speed settings
//                  MODE_ZERO_TIME_LAG_SPEED_LOW, MODE_ELECTRIC_SHUTTER_SPEED_LOW and MODE_CONTINUE_TAKE_SPEED_LOW;
//                  E143's High Res handheld 240 path and E146's continue_fps_general gate; the cam.c log strings (SP3
//                  only on E143, CFPS only on E146). Controls: E146's two-byte gate and the GND kind are nowhere in
//                  E143 (that the pins could fail), E143's one-byte gate's bytes are not at E146's site, the
//                  continue_fps dump name is E146's only
//   node emu/test/test_burstfps.mjs
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(new URL('../../', import.meta.url).pathname);
const BASE = 0x50000000;          // disassembly notation of the main block (offset + 0x50000000)
const DATA = 0x60021020;          // the run-time image base of E143 and E146 (src/fw/models.mjs image_base)
const KINDS_E143 = 0x606217e4;    // the store's id -> {u16 kind, u16 index} table, ids 0..2128 (docs/om1-settings-spec.md 2)
const tester = () => {
  const t = { checks: 0, bad: [] };
  t.ok = (cond, what) => { t.checks++; if (!cond) t.bad.push(what); };
  return t;
};
// a body's block in unpacked/ by its flags (0100 the main code block, 0106 block 2), or null
const block = (model, flags) => {
  const dir = path.join(REPO, 'unpacked', model);
  let f;
  try { f = fs.readdirSync(dir).find((x) => x.startsWith(`OLY_E_${model.slice(1)}_`) && x.endsWith(`.OE.${flags}.bin`)); } catch { return null; }
  return f ? new Uint8Array(fs.readFileSync(path.join(dir, f))) : null;
};
const hexAt = (b, a, n) => Buffer.from(b.subarray(a - BASE, a - BASE + n)).toString('hex');
const count = (b, hex) => {
  const needle = Buffer.from(hex, 'hex'), buf = Buffer.from(b.buffer, b.byteOffset, b.length);
  let n = 0;
  for (let i = buf.indexOf(needle); i >= 0; i = buf.indexOf(needle, i + 1)) n++;
  return n;
};
const has = (b, s) => Buffer.from(b.buffer, b.byteOffset, b.length).indexOf(Buffer.from(s + '\0', 'latin1')) >= 0;

// the setting name of a kind through a kind table at run-time address `table` (index 0 entries only): [id, name] or null
function kindName(main, table, names, kind) {
  const o = table - DATA;
  for (let id = 0; id < names.length; id++) {
    const k = main[o + 4 * id] | main[o + 4 * id + 1] << 8, ix = main[o + 4 * id + 2] | main[o + 4 * id + 3] << 8;
    if (k === kind && ix === 0) return [id, names[id]];
  }
  return null;
}

export async function burstFpsUnits() {
  const t = tester(), { ok } = t;
  const m3 = block('E143', '0100'), m6 = block('E146', '0100'), b3 = block('E143', '0106'), b6 = block('E146', '0106');
  if (!m3 || !m6 || !b3 || !b6) { ok(false, 'E143\'s and E146\'s main block and block 2 must be unpacked'); return t; }
  const { PORTS } = await import('../src/fw/ports.mjs');
  const { nameTable, readNames } = await import('../src/fw/setnames.mjs');
  const pin = (what, b, a, hex) => ok(hexAt(b, a, hex.length / 2) === hex, `${what} at 0x${a.toString(16)}: ${hexAt(b, a, hex.length / 2)}, want ${hex}`);

  // the handler pair, by the port
  ok(PORTS.E146?.[0x503b8e73] === 0x503b95a6, `the port pairs E143 0x503b8e73 with E146 0x${PORTS.E146?.[0x503b8e73]?.toString(16)}`);
  // the 0x400 gate: E143 `movbu (3640,a2),d0; cmp 0,d0; bne; mov 1024,d0; mov d0,(a1)`, E146 the same on 3768 and 3808
  const GATE3 = 'fa42380ea000c9062c000461', GATE6 = 'fa42b80ea000c90efa42e00ea000c9062c000461';
  pin('E143\'s one-byte gate', m3, 0x503b8eaf, GATE3);
  pin('E146\'s two-byte gate', m6, 0x503b95e2, GATE6);
  ok(count(m3, GATE6) === 0, 'control: E146\'s two-byte gate is nowhere in E143');
  ok(hexAt(m6, 0x503b95e2, GATE3.length / 2) !== GATE3, 'control: E143\'s gate bytes are not at E146\'s site');
  // E143's 0x1000 / 0x2000 block on +3684 after the kind call's store; E146 goes on to `mov d2,a0; clr d0; movbu d0,(19,a3)`
  pin('E143\'s +3684 block', m3, 0x503b8ed7, '24640ef168f040a002c916');
  const block3 = hexAt(m3, 0x503b8ed7, 0x1f);
  ok(block3.includes('fae40020') && block3.includes('fae40010'), 'E143\'s +3684 block ors 8192 or 4096 into the packet\'s word');
  pin('E146 without it', m6, 0x503b9611, '62f1e800f85313');
  // Standby's copy into TAKE's context: E143 +19 -> +3640 (0x62a4b190), +20 a halfword; E146 +19 -> +3768, +20 -> +3808
  pin('E143\'s Standby copy of +19 and +20', m3, 0x503b0acf, 'f84113fc8290b1a462f86114fc8394afa462');
  pin('E146\'s Standby copy of +19, +20 and +22', m6, 0x503b0f06, 'f84113fc824088a762f84114fc826888a762f86116fc839086a762');
  // the mode builder: E143 +17 from 0x503c464c (kind 7745), E146 +18 from the new 0x503c4e5a (kind 43329)
  pin('E143\'s +17 helper reads kind 7745', m3, 0x503c4663, '2c411e');
  pin('E146\'s new +18 helper reads kind 43329', m6, 0x503c4e71, 'fccc41a90000');
  pin('E146\'s builder stores it at +18', m6, 0x503c3153, 'cd071d0004f85212');
  ok(count(m3, 'fccc41a90000') === 0, 'control: E143 never loads kind 43329');

  // the kinds' names: E143's table at its address, E146's found by E143's first 64 bytes (one place)
  const n3 = readNames(b3, nameTable(b3)), n6 = readNames(b6, nameTable(b6));
  const sig = m3.subarray(KINDS_E143 - DATA, KINDS_E143 - DATA + 64);
  ok(count(m6, Buffer.from(sig).toString('hex')) === 1, 'E146\'s kind table: one place with E143\'s first 64 bytes');
  const at6 = Buffer.from(m6.buffer, m6.byteOffset, m6.length).indexOf(Buffer.from(sig)) + DATA;
  const named = (main, table, names, kind, want) => {
    const r = kindName(main, table, names, kind);
    ok(r?.[1] === want, `kind ${kind}: ${JSON.stringify(r)}, want ${want}`);
  };
  named(m3, KINDS_E143, n3, 7745, 'MODE_DIGITAL_ND');
  named(m6, at6, n6, 7745, 'MODE_DIGITAL_ND');
  named(m6, at6, n6, 43329, 'MODE_DIGITAL_GND');
  ok(kindName(m3, KINDS_E143, n3, 43329) === null, 'control: E143\'s table has no kind 43329');
  for (const [k, name] of [[21506, 'MODE_ZERO_TIME_LAG_SPEED_LOW'], [61762, 'MODE_ELECTRIC_SHUTTER_SPEED_LOW'], [30658, 'MODE_CONTINUE_TAKE_SPEED_LOW'],
    [23714, 'MODE_ELECTRIC_SHUTTER_SPEED_SH1'], [23762, 'MODE_ZERO_TIME_LAG_SPEED_SH2'], [61633, 'MODE_PIXSHIFT_SR'], [7729, 'MODE_PIXSHIFT_SR_HANDHELD']]) {
    named(m3, KINDS_E143, n3, k, name);
    named(m6, at6, n6, k, name);
  }

  // the burst-fps writer: `mov 3124,a0; add a3,a0; movhu d2,(a0)` (E143), 3326 (E146)
  pin('E143\'s continue_fps store', m3, 0x503b7c5c, '24340cf17cf078');
  pin('E146\'s continue_fps store', m6, 0x503b834f, '24fe0cf17cf078');
  // the choice function (600 / 150 fixed, else the three speed settings by the property read) and the default bound
  const choice3 = hexAt(m3, 0x503b96ff, 0x43), choice6 = hexAt(m6, 0x503b9e26, 0x43);
  ok(choice3.slice(0, 0x39 * 2) === choice6.slice(0, 0x39 * 2) && choice3.slice(0x3d * 2) === choice6.slice(0x3d * 2) && choice3 !== choice6,
    'the choice functions are the same bytes but for the call\'s displacement');
  for (const imm of ['2c5802', '2c9600', '2c0254', 'fccc42f10000', '2cc277']) ok(choice3.includes(imm), `E143's choice function holds ${imm}`);
  ok(hexAt(m3, 0x503b9742, 0x23) === hexAt(m6, 0x503b9e69, 0x23) && hexAt(m3, 0x503b9742, 0x23).endsWith('de0000'), 'the default bound (600 / 150 / 200 / 100) is the same bytes');
  // E143's High Res path (+3604 at 1: 240 with +3605 at 1, else 0); E146 0 on +3736 at 1
  pin('E143\'s High Res handheld 240', m3, 0x503b7baa, '24140ef17cf040a001c90ff84001a001c96b2ef000');
  pin('E146\'s High Res 0', m6, 0x503b82ad, 'fa43980ea001c865');
  // continue_fps_general: E146's gate on +3736 and +3737 both 1; E143 goes straight to the mode test
  pin('E146\'s general gate', m6, 0x503b15d4, 'fca82088a762a001c90cfca82188a762a001c827');
  pin('E143 without it', m3, 0x503b1103, 'fca98aafa462');

  // the names: the dump's continue_fps (E146 only), cam.c's SP strings
  ok(!has(m3, 'continue_fps                  ') && has(m6, 'continue_fps                  '), 'the continue_fps dump name is E146\'s only');
  const sp = (n, tail = '') => `RS-ULTRA(CAM_STILL_TYPE_CONTINE_SHOT_SP${n}) [%d] FPS${tail}\n`;
  ok(has(m3, sp(3)) && !has(m6, sp(3)), 'SP3\'s log string is E143\'s only');
  ok(has(m3, sp(2)) && !has(m6, sp(2)) && has(m6, sp(2, ' [%d] CFPS')) && !has(m3, sp(2, ' [%d] CFPS')), 'SP2 logs CFPS on E146 only');
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await burstFpsUnits();
  console.log(`burst fps delta (E143, E146): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
