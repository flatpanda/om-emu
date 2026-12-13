// UI_IN's module init natively at the play bring-up (src/lab/play.mjs H-UIININIT, S-WAKEFACTOR; src/fw/models.mjs
// uiin_init; docs/hle-gaps/4.7.md 4.7.17, 4.7.23), on the process's model: E143, E146 or E147 (OM_EMU_MODEL):
//   uiinInitUnits    (firmware: the body's image, no session) the init's calls read from its bytes are the body's
//                    (E143's and E146's seven, E147's six) in order, and the entry's left, its A/D open and its wake
//                    factor's word and getter are the body's; the init's two stores; the SCPU init's store of 1 for
//                    bit 0 of the interface's word 0x90 is where BODIES says; the key table the key step reads for
//                    variant 0 holds the power switch's code 0x000c at the power button's factor 1. Control: an
//                    image whose init has another instruction where its ret is is refused
//   uiinInitSession  a play session's start with the init (the default) and with the mutant no-uiininit (H-UIINRING,
//                    S-BOOTKEY and H-UIINSCAN, the path before), both with the cable in: the stand-ins (H-UIININIT
//                    and S-WAKEFACTOR, neither S-BOOTKEY nor H-UIINRING nor H-UIINSCAN with the init), the boot key
//                    0x000c both ways, the wake factor 1, two IRQ 320 callbacks (PER_SCPU's and UI_IN's), the
//                    interface word 0x98e00004 cleared, the init's error log (none: H-ADINIT runs on all three,
//                    test_adc.mjs; without it E147's A/D open logs four 0x28001511, one per channel, the entry's
//                    ad_errlog count, checked by the units); and the same screen,
//                    frame and lab time both ways at the start and after each of MENU, down, OK, MENU (the key
//                    handling; the lab times within one turn of each other native core, A-INTERLEAVE). The default with no cable: usb_idle out, the scan's reply PC13 high, the USB switch
//                    0x0400 at its no-cable state in the producer group's image, nothing decoded at the start
//   node emu/test/test_uiininit.mjs [units|session]
const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');

// Per body (D): UI_IN's module init and its calls; its two stores; the offset of its ret; the SCPU init's factor for
// bit 0 of word 0x90 (`mov (a0),d0; btst 1,d0; beq; mov 1,d0`, a0 = 0x98e00090); the key step's key-table list (E143
// 0x5014e3c8: `mov 0x6034f958,a0`); the IRQ 320 callback count byte (E143 0x5004df0f, E146 0x5004f991, E147
// 0x5004f6ce); UI_IN's boot key word (src/fw/ports.mjs FACTS boot.key); the producer group (play.mjs PRODUCER_GROUP)
const FACTOR_BYTES = [0x70, 0xF8, 0xEC, 0x01, 0xC8, 0x06, 0x80, 0x01];
const BODIES = {
  E143: { init: 0x5014BF91, calls: [0x5014CB5F, 0x5014E3AB, 0x5014CE00, 0x5014D49E, 0x5005D36A, 0x5014D62E, 0x5014D97A],
    stores: [0xA32DAB3C, 0xA32DABA4], ret: 0x32, factor: 0x5004DDDA, keyTables: 0x6034F958, callbacks: 0xA32BFF5C,
    bootKey: 0xA32DAB30, producer: 4, adErrs: 0, adOpens: 1 },
  E146: { init: 0x5014FCF2, calls: [0x501508C0, 0x5015210C, 0x50150B61, 0x501511FF, 0x5005EDEC, 0x5015138F, 0x501516DB],
    stores: [0xA32DAB3C, 0xA32DABA4], ret: 0x32, factor: 0x5004F85C, keyTables: 0x6034FAAC, callbacks: 0xA32BFF5C,
    bootKey: 0xA32DAB30, producer: 4, adErrs: 0, adOpens: 1 },
  E147: { init: 0x5015704B, calls: [0x50157D7D, 0x50159460, 0x50158038, 0x50158F84, 0x50059F64, 0x50159114],
    stores: [0xA32D9CA4, 0xA32D9D08], ret: 0x2D, factor: 0x5004F5A7, keyTables: 0x603595E4, callbacks: 0xA32BFF60,
    bootKey: 0xA32D9C98, producer: 6, adErrs: 0, adOpens: 4 },
};
const SCPU_WORD4 = 0x98E00004, POWER = 0x000C, USB_SWITCH = 0x0400;
const KEYS = ['menu', 'down', 'ok', 'menu'];

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

export async function uiinInitUnits() {
  const t = tester(), { ok } = t;
  const { MODEL_INFO, IMAGE_BASE, MODEL } = await import('../src/fw/model.mjs');
  const B = BODIES[MODEL];
  if (!B) return t;
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { uiinInitCalls, WAKE_POWER_BUTTON } = await import('../src/lab/play.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const { imageView } = await import('../src/fw/image.mjs');
  const image = loadImage(), v = imageView(image, IMAGE_BASE, MODEL), f = MODEL_INFO.uiin_init;
  const { stores, calls } = uiinInitCalls(image, B.init);
  ok(f?.init === B.init && JSON.stringify(calls) === JSON.stringify(B.calls) && f.left.every((c) => calls.includes(c)) && calls.includes(f.ad_errlog[1])
    && calls[2] === f.ad_errlog[1] && (f.ad_errlog[2] ?? 1) === B.adOpens,
    `${MODEL}: the init ${h8(B.init)} calls ${calls.map(h8).join(' ')}; the entry leaves ${f?.left.map(h8).join(' ')}, its A/D open ${f && h8(f.ad_errlog[1])} x${f?.ad_errlog[2] ?? 1}`);
  ok(JSON.stringify(stores) === JSON.stringify(B.stores), `${MODEL}: the init's two stores: ${stores.map(h8).join(' ')}`);
  const [word, getter] = f.wake, g = runtime(getter);
  ok(v.u8(g) === 0xFC && v.u8(g + 1) === 0xAC && v.u32(g + 2) === word && v.u8(g + 6) === 0xDE, `${MODEL}: the wake factor's getter ${h8(getter)} reads ${h8(word)}`);
  // the SCPU init's factor 1 for bit 0 of 0x90, and its later store of the factor into the getter's word (`movhu
  // d0,(word)`, the factor's merge, 0x59 bytes on: E143 0x5004de3b, E146 0x5004f8bd, E147 0x5004f608)
  const st = runtime(B.factor) + 0x61;
  ok(FACTOR_BYTES.every((b, i) => v.u8(runtime(B.factor) + i) === b) && WAKE_POWER_BUTTON === 1 && v.u8(st) === 0xFC && v.u8(st + 1) === 0x83 && v.u32(st + 2) === word,
    `${MODEL}: the SCPU init stores ${WAKE_POWER_BUTTON} for bit 0 of word 0x90 at ${h8(B.factor)}, into ${h8(word)} at ${h8(B.factor + 0x61)}`);
  const table = v.u32(B.keyTables);       // variant 0 (CONTROLS are variant 0; the bring-up checks the variant word)
  ok(v.u32(table + 4 * WAKE_POWER_BUTTON) === POWER && v.u32(table) !== POWER, `${MODEL}: the key table ${h8(table)}: factor ${WAKE_POWER_BUTTON} gives 0x${v.u32(table + 4 * WAKE_POWER_BUTTON).toString(16)}, factor 0 0x${v.u32(table).toString(16)}`);
  // control: the init with its ret replaced is refused
  const bad = new Uint8Array(image), ret = runtime(B.init) + B.ret - IMAGE_BASE;
  ok(bad[ret] === 0xDF && bad[ret + 1] === 0x00 && bad[ret + 2] === 0x04, `${MODEL}: the init's ret at ${h8(B.init + B.ret)}`);
  bad[ret] = 0x00;
  let e = null;
  try { uiinInitCalls(bad, B.init); } catch (x) { e = x; }
  ok(e !== null && /not a call or its ret/.test(e.message), `${MODEL}: control: an init without its ret is refused: ${e?.message ?? 'read'}`);
  return t;
}

// a session's start and KEYS on the process's model; usb_idle 'in' or null (the default)
async function startAndKeys(mutant, usb, B) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { parseToken, stepInputs } = await import('../host/session.mjs');
  const { uiin_layout, G4_IMAGE } = await import('../src/lab/play.mjs');
  const { MODEL_INFO } = await import('../src/fw/model.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, ...(usb && { usb_idle: usb }) };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, x_mutant: mutant }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab;
  const group = uiin_layout(lab.image).groups[B.producer], usbAt = group.entries.find((x) => x[2] === USB_SWITCH);
  const img = lab.sim.read(G4_IMAGE, group.bytes);
  const at = () => ({ gui: pl.status_doc?.gui_name ?? null, frame: pl.frame?.[3] ?? null, ns: lab.lab_time() });
  const r = { used: pl.stand_ins_in_use(), init: s.uiin_init ?? null, boot_key: s.boot_key ?? null, key: lab.sim.u32(B.bootKey),
    factor: lab.sim.read(MODEL_INFO.uiin_init.wake[0], 2)[0], callbacks: lab.sim.read(B.callbacks, 1)[0], word4: lab.sim.u32(SCPU_WORD4), states: [],
    usb_idle: s.usb_idle, idle_codes: s.idle_codes ?? null,
    usb_bit: usbAt ? [(img[usbAt[0]] >> usbAt[1]) & 1, usbAt[4]] : null };
  // A-INTERLEAVE: the lab time one turn of each other native core can add where a step ends between two turns (its
  // quantum of instructions at the machine time's ns each); 0 with CPU 0 alone or under lab time
  const cores = lab.sim.m.cores ?? null;
  r.turn_ns = cores?.time ? cores.others.length * cores.quantum * cores.time.nsPerInsn : 0;
  pl.publish_status?.();
  r.states.push(at());
  if (!usb || usb === 'in') {
    for (const k of KEYS) {
      // a press's waits as the Player's WAIT tokens, as host/session.mjs sends them (the Player takes no 'wait' input):
      // E146's MENU opens the menu in the wait after the release, E143's within the key's step
      for (const step of stepInputs(parseToken(k))) {
        const inp = step.type === 'wait' ? { type: 'token', token: `WAIT:${step.ms}` } : step;
        const seq = pl.submit(inp); pl.tick();
        const res = pl.pop_result(seq);
        if (res?.error) throw new Error(`${k}: ${JSON.stringify(inp)}: ${res.error}`);
      }
      pl.publish_status?.();
      r.states.push(at());
    }
  }
  pl.close_session();
  return r;
}

export async function uiinInitSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const B = BODIES[MODEL];
  if (!B) return t;
  // the cable in for both runs (env's usb_idle): the control (no-uiininit) can only start with it (play.mjs usbIdle),
  // and the default has none (docs/hle-gaps/4.3.md 4.3.28; 4.7.md 4.7.23), which moves the scan's reply (PC13) and the
  // screens after; the comparison is of the init against its stand-ins at one cable state
  const n = await startAndKeys(null, 'in', B), o = await startAndKeys('no-uiininit', 'in', B);
  ok(n.used.includes('H-UIININIT') && n.used.includes('S-WAKEFACTOR') && !['S-BOOTKEY', 'H-UIINRING', 'H-UIINSCAN'].some((x) => n.used.includes(x)),
    `${MODEL}: the init's stand-ins: ${n.used.filter((x) => /UIIN|BOOTKEY|WAKE/.test(x))}`);
  ok(['S-BOOTKEY', 'H-UIINRING', 'H-UIINSCAN'].every((x) => o.used.includes(x)) && !o.used.includes('H-UIININIT'), `${MODEL}: control (no-uiininit): ${o.used.filter((x) => /UIIN|BOOTKEY|WAKE/.test(x))}`);
  ok(n.init !== null && n.boot_key === null && n.key === POWER && o.key === POWER && n.factor === 1 && o.factor === 0,
    `${MODEL}: the boot key 0x${n.key.toString(16)} natively (factor ${n.factor}), 0x${o.key.toString(16)} by S-BOOTKEY (factor ${o.factor})`);
  ok(n.callbacks === 2 && o.callbacks === 2 && n.word4 === 0, `${MODEL}: IRQ 320 callbacks ${n.callbacks} / ${o.callbacks}; word 0x04 ${h8(n.word4)}`);
  const errlog = JSON.stringify(Array.from({ length: B.adErrs }, () => ['0x28001511', h8(B.calls[2])]));
  ok(JSON.stringify(n.init?.errlog) === errlog && n.init?.scan?.reply === '04880000', `${MODEL}: the init's error log ${JSON.stringify(n.init?.errlog)} (want ${errlog}), scan ${JSON.stringify(n.init?.scan)}`);
  ok(n.states.every((x) => x.frame !== null), `${MODEL}: frames published: ${JSON.stringify(n.states)}`);
  // (the screens and frames the same; the lab times the same but where a step ends between the other cores' turns:
  // the init's instructions run natively where the stand-ins run none, so CPU 0's quantum count has another phase
  // after it, and with CPUs 2 and 3 native a step can end one turn of each later or earlier. X, E146 under its
  // defaults since 2026-12-05 (TAKE's native route): MENU's step, at the through stop's camera driver request 5, and
  // DOWN's release each ended 7952 ns later natively, cores 2 and 3 one turn more each (1988 instructions); equal
  // with --time lab or CPU 3 stood in; docs/hle-gaps/4.1.md 4.1.41)
  const near = (a, b) => a.length === b.length && a.every((x, k) => x.gui === b[k].gui && x.frame === b[k].frame && Math.abs(x.ns - b[k].ns) <= Math.max(n.turn_ns, o.turn_ns));
  ok(near(n.states, o.states), `${MODEL}: the start and ${KEYS.join(', ')} (lab times within ${n.turn_ns} ns, the other cores' turns): ${JSON.stringify(n.states)} natively, ${JSON.stringify(o.states)} without`);
  ok(new Set(n.states.map((x) => x.gui)).size > 1, `${MODEL}: the keys change the screen: ${n.states.map((x) => x.gui).join(' ')}`);
  // the default: no cable. The scan's reply has bit 0 (PC13) set, the producer group's image holds the USB switch at
  // its no-cable state (the bit at the other level than its polarity, play.mjs IDLE_SWITCH_STATES), with the cable in
  // at its polarity; the start decodes the codes it decodes with the cable in but the USB switch's
  const d = await startAndKeys(null, null, B);
  ok(d.usb_idle === 'out' && n.usb_idle === 'in' && d.init?.scan?.reply === '04880100' && d.usb_bit?.[0] === 1 - d.usb_bit[1] && n.usb_bit?.[0] === n.usb_bit[1]
    && JSON.stringify(d.idle_codes) === JSON.stringify(n.idle_codes.filter((c) => (c & 0xFFFF) !== USB_SWITCH)) && JSON.stringify(d.init?.errlog) === errlog,
    `${MODEL}: the default start: usb_idle ${d.usb_idle}, scan ${JSON.stringify(d.init?.scan)}, the USB switch [bit, polarity] ${JSON.stringify(d.usb_bit)} (cable in ${JSON.stringify(n.usb_bit)}), start codes ${d.idle_codes?.map(h8)} / ${n.idle_codes?.map(h8)}`);
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv[2] ?? 'all';
  let failed = 0;
  for (const [name, fn] of [['units', uiinInitUnits], ['session', uiinInitSession]]) {
    if (which !== 'all' && which !== name) continue;
    const r = await fn();
    console.log(`UI_IN's module init, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
