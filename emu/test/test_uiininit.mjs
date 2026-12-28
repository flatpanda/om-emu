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
//                    0x000c both ways, the wake factor 1, the IRQ 320 callbacks (PER_SCPU's and UI_IN's, and on E143
//                    and E146 the body expander's, H-IOEXPIRQ, docs/hle-gaps/4.7.md 4.7.31), the
//                    interface word 0x98e00004 cleared, the init's error log (none: H-ADINIT runs on all three,
//                    test_adc.mjs; without it E147's A/D open logs four 0x28001511, one per channel, the entry's
//                    ad_errlog count, checked by the units); and the same screen,
//                    frame and lab time both ways at the start and after each of MENU, down, OK, MENU (the key
//                    handling; the lab times within one turn of each native core, CPU 0 included, A-INTERLEAVE;
//                    from OK on, which H-GIOKEYS' pins take natively, later by one amount). The default with no cable: usb_idle out, the scan's reply PC13 high, the USB switch
//                    0x0400 at its no-cable state in the producer group's image, nothing decoded at the start (on
//                    E147, whose cable-in run leaves UI_IN's start stage out, the A/D groups' codes neither: the start
//                    stage writes their old states, test_uiinstart.mjs).
//                    The key read (E143 0x5014d97a, E146 0x501516db; docs/hle-gaps/4.7.md 4.7.27): natively, one
//                    request 2 to the body IO expander (S-IOEXP), group 3's old state 0xff x 5 and the expander's
//                    callback word set to the read's callback, the group's release codes no longer decoded at the
//                    start; the control (no-uiininit) leaves the word 0 and decodes them; with --held menu the
//                    read's answer holds MENU's event 0x01 and the old state its bit at 0 (fd ff ff ff ff), MENU's
//                    start codes those of the control with MENU held (no-uiininit, --held menu); these runs with
//                    ioexp_task off, and MENU held once more with the expander's own task (the default): the same
//                    answer read from the chip
//   producerGroupSession  the producer's group after a cable's report: the group's own switch (E143's and E146's grip 2
//                    switch, E147's 0x1519) moved with the USB cable in gives its own code alone, no 0x0400, as
//                    does E147's key 0x2202, and the unplug's report leaves the switch where it is (the control
//                    producer-unread). On the three bodies also the Fn lever across the power lever's off: a power-on
//                    starts it where it was left
//   node emu/test/test_uiininit.mjs [units|session|producer]
import { partNamed } from './testrun.mjs';

const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');

// Per body (D): UI_IN's module init and its calls; its two stores; the offset of its ret; the SCPU init's factor for
// bit 0 of word 0x90 (`mov (a0),d0; btst 1,d0; beq; mov 1,d0`, a0 = 0x98e00090); the key step's key-table list (E143
// 0x5014e3c8: `mov 0x6034f958,a0`); the IRQ 320 callback count byte (E143 0x5004df0f, E146 0x5004f991, E147
// 0x5004f6ce); UI_IN's boot key word (src/fw/ports.mjs FACTS boot.key); the producer group (play.mjs PRODUCER_GROUP);
// the key read (play.mjs ioexpKeysRead): group 3's working image and old state, the record (the run-time copy of the
// callback after the init), the expander's registration and its word, the expander's key request (E147: none)
const FACTOR_BYTES = [0x70, 0xF8, 0xEC, 0x01, 0xC8, 0x06, 0x80, 0x01];
const BODIES = {
  E143: { init: 0x5014BF91, calls: [0x5014CB5F, 0x5014E3AB, 0x5014CE00, 0x5014D49E, 0x5005D36A, 0x5014D62E, 0x5014D97A],
    stores: [0xA32DAB3C, 0xA32DABA4], ret: 0x32, factor: 0x5004DDDA, keyTables: 0x6034F958, callbacks: 0xA32BFF5C,
    bootKey: 0xA32DAB30, producer: 4, adErrs: 0, adOpens: 1,
    keyRead: { init: 0x5014D97A, image: 0x62988821, bytes: 5, old: 0x6298881C, record: 0x6016EA0A, register: 0x50055F73,
      word: 0xA32C543C, request: 0x50055F8C, group: 3 } },
  E146: { init: 0x5014FCF2, calls: [0x501508C0, 0x5015210C, 0x50150B61, 0x501511FF, 0x5005EDEC, 0x5015138F, 0x501516DB],
    stores: [0xA32DAB3C, 0xA32DABA4], ret: 0x32, factor: 0x5004F85C, keyTables: 0x6034FAAC, callbacks: 0xA32BFF5C,
    bootKey: 0xA32DAB30, producer: 4, adErrs: 0, adOpens: 1,
    keyRead: { init: 0x501516DB, image: 0x629B3305, bytes: 5, old: 0x629B3300, record: 0x6017276B, register: 0x500579F5,
      word: 0xA32C543C, request: 0x50057A0E, group: 3 } },
  E147: { init: 0x5015704B, calls: [0x50157D7D, 0x50159460, 0x50158038, 0x50158F84, 0x50059F64, 0x50159114],
    stores: [0xA32D9CA4, 0xA32D9D08], ret: 0x2D, factor: 0x5004F5A7, keyTables: 0x603595E4, callbacks: 0xA32BFF60,
    bootKey: 0xA32D9C98, producer: 6, adErrs: 0, adOpens: 4 },
};
const SCPU_WORD4 = 0x98E00004, POWER = 0x000C, USB_SWITCH = 0x0400, MENU = 0x0089;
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
  const { uiinInitCalls, WAKE_POWER_BUTTON, ioexpKeysRead, ioexpKeysImage } = await import('../src/lab/play.mjs');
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
  // the key read: the entry's, its addresses read from its bytes; E147 has none
  const K = B.keyRead;
  ok((f.ioexp_keys ?? null) === (K?.init ?? null) && (!K || calls.includes(K.init)), `${MODEL}: the entry's key read ${f.ioexp_keys && h8(f.ioexp_keys)}`);
  if (K) {
    const got = ioexpKeysRead(image, K.init);
    ok(Object.keys(K).every((k) => got[k] === K[k]), `${MODEL}: the key read's addresses ${JSON.stringify(Object.fromEntries(Object.entries(got).map(([k, x]) => [k, k === 'bytes' || k === 'group' ? x : h8(x)])))}`);
    // control: another instruction where its registration call is is refused
    const b2 = new Uint8Array(image), at = runtime(K.init) - IMAGE_BASE + 0x66;
    b2[at] = 0xCD;
    let e2 = null;
    try { ioexpKeysRead(b2, K.init); } catch (x) { e2 = x; }
    ok(e2 !== null && /not the instructions/.test(e2.message), `${MODEL}: control: a key read without its registration call is refused: ${e2?.message ?? 'read'}`);
  }
  // 0x5014da91's application of the events: none leaves the fill; MENU's 0x01 clears byte 0's bit 1; a release (bit 7)
  // sets it again; with RIGHT (0x02) held a second press of 0x02, 0x03, 0x12, 0x13 is not applied, its release is
  const hx = (a) => Array.from(a, (x) => x.toString(16).padStart(2, '0')).join('');
  ok(hx(ioexpKeysImage(5, [])) === 'ffffffffff' && hx(ioexpKeysImage(5, [0x01])) === 'fdffffffff' && hx(ioexpKeysImage(5, [0x01, 0x81])) === 'ffffffffff'
    && hx(ioexpKeysImage(5, [0x02, 0x03, 0x13])) === 'fbffffffff' && hx(ioexpKeysImage(5, [0x02, 0x82, 0x13])) === 'fff7ffffff' && hx(ioexpKeysImage(5, [0x51])) === 'ffffffffff',
    `the key read's events: ${hx(ioexpKeysImage(5, [0x02, 0x03, 0x13]))} ${hx(ioexpKeysImage(5, [0x02, 0x82, 0x13]))}`);
  return t;
}

const POLL_TURN_NS = 48000;    // one turn of a task that polls with dly_tsk(0) (X, E143; uiinInitSession's comment)
// a session's start and KEYS on the process's model; usb_idle 'in' or null (the default); ioexp_task 'off' but for the
// key read's last check: on E143 and E146 the IO expanders' tasks (H-IOEXPTASK, the default) hold the start 17 ms of
// lab time (the driver init's wait, X), which the control no-uiininit, without them, does not have
async function startAndKeys(mutant, usb, B, held = null, ioexp_task = 'off') {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { parseToken, stepInputs } = await import('../host/session.mjs');
  const { uiin_layout, G4_IMAGE } = await import('../src/lab/play.mjs');
  const { MODEL_INFO } = await import('../src/fw/model.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, ioexp_task, ...(usb && { usb_idle: usb }) };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, x_mutant: mutant, ...(held && { held }) }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab;
  const group = uiin_layout(lab.image).groups[B.producer], usbAt = group.entries.find((x) => x[2] === USB_SWITCH);
  const img = lab.sim.read(G4_IMAGE, group.bytes);
  const at = () => ({ gui: pl.status_doc?.gui_name ?? null, frame: pl.frame?.[3] ?? null, ns: lab.lab_time() });
  const r = { used: pl.stand_ins_in_use(), init: s.uiin_init ?? null, boot_key: s.boot_key ?? null, key: lab.sim.u32(B.bootKey),
    factor: lab.sim.read(MODEL_INFO.uiin_init.wake[0], 2)[0], callbacks: lab.sim.read(B.callbacks, 1)[0], word4: lab.sim.u32(SCPU_WORD4), states: [],
    usb_idle: s.usb_idle, idle_codes: s.idle_codes ?? null, ioexp: s.ioexp?.taken.map((x) => `${x.expander} ${x.cmd}`) ?? null, key_reads: s.ioexp_task?.chip.key_reads ?? null,
    cbword: B.keyRead ? lab.sim.u32(B.keyRead.word) >>> 0 : null,
    usb_bit: usbAt ? [(img[usbAt[0]] >> usbAt[1]) & 1, usbAt[4]] : null,
    ad_codes: (MODEL_INFO.uiin_init.ad ?? []).flatMap(([, , g]) => uiin_layout(lab.image).groups[g].entries.map((e) => e[2])), uiin_start: s.uiin_start ?? null };
  // A-INTERLEAVE: the lab time one turn of each other native core can add where a step ends between two turns, and
  // the quantum of CPU 0 it can then run on before it sees that turn's work (each a quantum of instructions at the
  // machine time's ns); 0 with CPU 0 alone or under lab time
  const cores = lab.sim.m.cores ?? null;
  r.turn_ns = cores?.time ? (cores.others.length + 1) * cores.quantum * cores.time.nsPerInsn : 0;
  pl.publish_status?.();
  r.states.push(at());
  // H-GIOKEYS' inputs (play.mjs gio_push): the lab time group 1's keys took through their pins so far, per state
  const gioNs = () => (pl.session?.gio_presses ?? []).reduce((a, [, , ns]) => a + ns, 0);
  r.gio_ns = [gioNs()];
  if ((!usb || usb === 'in') && !held) {
    for (const k of KEYS) {
      // a press's waits as the Player's WAIT tokens, as host/session.mjs sends them (the Player takes no 'wait' input):
      // E146's MENU opens the menu in the wait after the release, E143's within the key's step
      for (const step of stepInputs(parseToken(k))) {
        const inp = step.type === 'wait' ? { type: 'token', token: `WAIT:${step.ms}` } : step;
        const seq = pl.submit(inp); pl.tick();
        const res = pl.pop_result(seq);
        if (!res || res.error) throw new Error(`${k}: ${JSON.stringify(inp)}: ${res?.error ?? 'no result after its tick'}`);
      }
      pl.publish_status?.();
      r.states.push(at());
      r.gio_ns.push(gioNs());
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
  // On E147 and E146 the native run leaves UI_IN's start stage out (the mutant no-uiinstart): on E147 its four A/D polls
  // run from the bring-up on (every 12 ms), the start ends 83 ms later and MENU and DOWN, keys of its A/D ladder, reach
  // UI_IN through a poll, so the lab times are the polls' and not the init's (X; test_uiinstart.mjs, docs/hle-gaps/4.7.md
  // 4.7.30). On E146, whose MENU and DOWN go through the body expander's IRQ 320 path (4.7.31), the mode dial's one poll
  // moves DOWN's step 13844 ns later than the control's (X, 2026-12-13; within the bound without the poll), so the
  // poll's work and not the init's; E143's one poll moves none of these steps (X)
  const n = await startAndKeys(MODEL !== 'E143' ? 'no-uiinstart' : null, 'in', B), o = await startAndKeys('no-uiininit', 'in', B);
  ok(n.used.includes('H-UIININIT') && n.used.includes('S-WAKEFACTOR') && !['S-BOOTKEY', 'H-UIINRING', 'H-UIINSCAN'].some((x) => n.used.includes(x)),
    `${MODEL}: the init's stand-ins: ${n.used.filter((x) => /UIIN|BOOTKEY|WAKE/.test(x))}`);
  ok(['S-BOOTKEY', 'H-UIINRING', 'H-UIINSCAN'].every((x) => o.used.includes(x)) && !o.used.includes('H-UIININIT'), `${MODEL}: control (no-uiininit): ${o.used.filter((x) => /UIIN|BOOTKEY|WAKE/.test(x))}`);
  ok(n.init !== null && n.boot_key === null && n.key === POWER && o.key === POWER && n.factor === 1 && o.factor === 0,
    `${MODEL}: the boot key 0x${n.key.toString(16)} natively (factor ${n.factor}), 0x${o.key.toString(16)} by S-BOOTKEY (factor ${o.factor})`);
  const cbs = B.keyRead ? 3 : 2;
  ok(n.callbacks === cbs && o.callbacks === cbs && n.word4 === 0, `${MODEL}: IRQ 320 callbacks ${n.callbacks} / ${o.callbacks} (want ${cbs}); word 0x04 ${h8(n.word4)}`);
  const errlog = JSON.stringify(Array.from({ length: B.adErrs }, () => ['0x28001511', h8(B.calls[2])]));
  ok(JSON.stringify(n.init?.errlog) === errlog && n.init?.scan?.reply === '04880000', `${MODEL}: the init's error log ${JSON.stringify(n.init?.errlog)} (want ${errlog}), scan ${JSON.stringify(n.init?.scan)}`);
  ok(n.states.every((x) => x.frame !== null), `${MODEL}: frames published: ${JSON.stringify(n.states)}`);
  // (the screens and frames the same; the lab times the same but where a step ends between the other cores' turns:
  // the init's instructions run natively where the stand-ins run none, so CPU 0's quantum count has another phase
  // after it, and with CPUs 2 and 3 native a step can end one turn of each later or earlier. X, E146 under its
  // defaults since 2026-12-05 (TAKE's native route): MENU's step, at the through stop's camera driver request 5, and
  // DOWN's release each ended 7952 ns later natively, cores 2 and 3 one turn more each (1988 instructions); equal
  // with --time lab or CPU 3 stood in; docs/hle-gaps/4.1.md 4.1.41. X, E146 at the monitor's normal start
  // (A-MONPINS-2, 2026-12-13; docs/hle-gaps/4.7.md 4.7.24): DOWN's step ended 9530 ns later natively, cores 2 and 3
  // 1925 and 1988 instructions more, CPU 0 852 more (its quantum phase 595 against 155 after it). Each run's step can
  // so end a turn of each core off a common point, later or earlier, and two runs twice that apart: X, E146 with
  // H-STBPROP at the play bring-up (2026-12-13; docs/hle-gaps/4.3.md 4.3.48), whose 9042 ns of CPU 0 before the
  // cores' start move both runs' phases: DOWN's step ended 15904 ns earlier natively (5123935724 against
  // 5123951628; before the fill 5123945254 against 5123935724), four turns of 1988 instructions at 2 ns (I: two of
  // each other core). X, E143 since MENU's step ends after the background picture's job (H-YIELDREST, 2026-12-23): the
  // turn of a task that polls with dly_tsk(0), 48 us long, came inside DOWN's release step in the control (its yield at
  // 4523649352) and 966 us later, after the step, natively (4524614922): DOWN's step ended 45736 ns earlier natively.
  // The bound is two turns of each core and of CPU 0's quantum, and one such turn)
  // From the first key of group 1 (OK) on, the native run's keys go through their GIO pins (H-GIOKEYS' inputs,
  // play.mjs gio_push), whose callback debounces in lab time where the control's S-KEYBITS push takes none: from that
  // state on the native run is later, by one amount at every later state within the bound (X, 2026-12-14: OK's step
  // 66.7 ms later on E143, E146 and E147, against 75.6, 75.0 and 73.0 ms of pin time: the step ends at its own rests,
  // not at the pins' time), and the control routes none
  const bound = 2 * Math.max(n.turn_ns, o.turn_ns) + POLL_TURN_NS, first = n.gio_ns.findIndex((x) => x > 0);
  const lag = (k) => n.states[k].ns - o.states[k].ns;
  const near = (a, b) => a.length === b.length && first > 0 && lag(first) > bound && a.every((x, k) => x.gui === b[k].gui && x.frame === b[k].frame
    && Math.abs(lag(k) - (k < first ? 0 : lag(first))) <= bound);
  ok(near(n.states, o.states) && o.gio_ns.every((x) => x === 0),
    `${MODEL}: the start and ${KEYS.join(', ')} (lab times within ${bound} ns, two turns of each core and a poll's, before the first pin input, then later by one amount; pin time ${JSON.stringify(n.gio_ns)}): ${JSON.stringify(n.states)} natively, ${JSON.stringify(o.states)} without`);
  ok(new Set(n.states.map((x) => x.gui)).size > 1, `${MODEL}: the keys change the screen: ${n.states.map((x) => x.gui).join(' ')}`);
  // the default: no cable. The scan's reply has bit 0 (PC13) set, the producer group's image holds the USB switch at
  // its no-cable state (the bit at the other level than its polarity, play.mjs IDLE_SWITCH_STATES), with the cable in
  // at its polarity; the start decodes the codes it decodes with the cable in but the USB switch's
  const d = await startAndKeys(null, null, B);
  ok(d.usb_idle === 'out' && n.usb_idle === 'in' && d.init?.scan?.reply === '04880100' && d.usb_bit?.[0] === 1 - d.usb_bit[1] && n.usb_bit?.[0] === n.usb_bit[1]
    && JSON.stringify(d.idle_codes) === JSON.stringify(n.idle_codes.filter((c) => (c & 0xFFFF) !== USB_SWITCH && (n.uiin_start || !d.uiin_start || !d.ad_codes.includes(c & 0xFFFF)))) && JSON.stringify(d.init?.errlog) === errlog,
    `${MODEL}: the default start: usb_idle ${d.usb_idle}, scan ${JSON.stringify(d.init?.scan)}, the USB switch [bit, polarity] ${JSON.stringify(d.usb_bit)} (cable in ${JSON.stringify(n.usb_bit)}), start codes ${d.idle_codes?.map(h8)} / ${n.idle_codes?.map(h8)}`);
  // the key read (docs/hle-gaps/4.7.md 4.7.27): natively one key request to the body expander and its effects; the
  // control has neither (the word 0, group 3's keys' release codes decoded against an old state of 0)
  const K = B.keyRead;
  if (K) {
    const g3 = (c) => c.filter((x) => (x >>> 16) === 0x0201 && [0x120A, 0x0089, 0x0008, 0x1205, 0x0006, 0x0087, 0x0007, 0x0084].includes(x & 0xFFFF));
    const ik = n.init?.ioexp_keys;
    ok(ik?.group === K.group && ik.old === 'ffffffffff' && ik.held.length === 0 && ik.callback === h8(K.record) && n.cbword === K.record && d.cbword === K.record
      && n.ioexp?.filter((x) => x.startsWith('body')).join() === 'body 2' && !n.init.left.includes(h8(K.init)) && n.init.calls.includes(h8(K.init)),
      `${MODEL}: the key read: ${JSON.stringify(ik)}, callback word ${h8(n.cbword)}, expander requests ${n.ioexp}`);
    ok(o.cbword === 0 && !o.init && !o.ioexp?.some((x) => x.startsWith('body')) && g3(o.idle_codes).length === 8 && g3(n.idle_codes).length === 0,
      `${MODEL}: control (no-uiininit): callback word ${h8(o.cbword)}, expander requests ${o.ioexp}; group 3's release codes at the start ${g3(o.idle_codes).map(h8)} without, ${g3(n.idle_codes).map(h8)} with the init`);
    // --held menu: the read's answer holds MENU's event and the old state its bit at 0. MENU's codes at the start are
    // those of the control with the key held (no-uiininit, --held menu): none either way (X, E143), since the old
    // path's old state of 0 already equals the held bit at polarity 0, so the read changes nothing there
    const m = await startAndKeys(null, 'in', B, ['menu']), mk = m.init?.ioexp_keys;
    const mo = await startAndKeys('no-uiininit', 'in', B, ['menu']), menu = (c) => c.filter((x) => (x & 0xFFFF) === MENU);
    ok(mk?.old === 'fdffffffff' && JSON.stringify(mk.held) === '["0x0001"]' && !mo.init && mo.used.includes('S-BOOTKEY')
      && JSON.stringify(menu(m.idle_codes)) === JSON.stringify(menu(mo.idle_codes)),
      `${MODEL}: --held menu: the key read ${JSON.stringify(mk)}; MENU's codes at the start ${menu(m.idle_codes).map(h8)} with the init, ${menu(mo.idle_codes).map(h8)} without`);
    // the same with the expander's own task (the default): the key read reads the chip, no stand-in takes a request
    const a = await startAndKeys(null, null, B, ['menu'], 'auto'), ak = a.init?.ioexp_keys;
    ok(JSON.stringify(ak) === JSON.stringify(mk) && a.cbword === K.record && a.callbacks === cbs && a.key_reads === 1 && a.ioexp.length === 0 && a.used.includes('H-IOEXPTASK') && !a.used.includes('S-IOEXP')
      && JSON.stringify(menu(a.idle_codes)) === JSON.stringify(menu(m.idle_codes)),
      `${MODEL}: --held menu through PER_IOEXP: the key read ${JSON.stringify(ak)}, the chip's key reads ${a.key_reads}, requests a stand-in took ${JSON.stringify(a.ioexp)}, callback word ${h8(a.cbword)}, IRQ 320 callbacks ${a.callbacks}`);
  }
  return t;
}

export async function producerGroupSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!BODIES[MODEL]) return t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true }, env);
  pl.open_session();
  const id = MODEL === 'E147' ? 'fw_1519' : 'fw_2003', code = 0x02020000 | parseInt(id.slice(3), 16), USB = 0x02020000 | USB_SWITCH;
  const s = () => pl.session, idle = (ms) => s().idle_slice(s().lab.lab_time() + ms * 1e6);
  const codes = (inp) => { const n = s().lab.uiin_codes.length; pl.run_input(inp); idle(300); return s().lab.uiin_codes.slice(n).map(([, c]) => c >>> 0); };
  try {
    const at = s().bit_of(id), plug = codes({ type: 'usb', action: 'plug' }), moved = codes({ type: 'switch', id, value: 1 - at });
    ok(plug.includes(USB) && moved.join() === String(code) && s().usb_cable_in(), `${MODEL}: ${id} with the cable in: codes ${moved.map(h8)} (want ${h8(code)} alone), the plug's ${plug.map(h8)}`);
    // E147's group has a key too, 0x2202 (key(), where the switch goes through switch_input)
    if (MODEL === 'E147') {
      const key = ['down', 'up'].map((action) => codes({ type: 'key', id: 'fw_2202', action }).join());
      ok(key.join('/') === `${0x02002202}/${0x02012202}` && s().bit_of(id) === 1 - at, `E147: fw_2202 with the cable in: ${key} (want ${0x02002202} and ${0x02012202}, each alone), ${id} ${s().bit_of(id)}`);
    }
    const out = codes({ type: 'usb', action: 'unplug' });
    ok(out.includes(USB) && !out.includes(code) && s().bit_of(id) === 1 - at, `${MODEL}: the unplug after it: codes ${out.map(h8)}, ${id} ${s().bit_of(id)} (want ${1 - at})`);
    const lever = s().bit_of('lever');
    pl.run_input({ type: 'switch', id: 'lever', value: 1 - lever }); idle(500);
    pl.power('off');
    pl.control({ type: 'control', op: 'power', value: 1 });
    ok(s().bit_of('lever') === 1 - lever && s().status().carried?.lever === 1 - lever, `${MODEL}: the Fn lever over a power-off: ${s().bit_of('lever')} (want ${1 - lever}), carried ${JSON.stringify(s().status().carried)}`);
  } finally { pl.close_session(); }
  // the control, on the two bodies without H-G4SET: the producer's image not read back, the switch gives the cable's code too
  if (MODEL !== 'E143') {
    pl.a.x_mutant = 'producer-unread';
    pl.open_session();
    try {
      codes({ type: 'usb', action: 'plug' });
      const moved = codes({ type: 'switch', id, value: 1 - s().bit_of(id) });
      ok(moved.includes(USB) && moved.includes(code), `${MODEL}: the control producer-unread: codes ${moved.map(h8)} (want ${h8(USB)} among them)`);
    } finally { pl.close_session(); }
  }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv[2] ?? 'all';
  partNamed(which, ['all', 'units', 'session', 'producer']);
  let failed = 0;
  for (const [name, fn] of [['units', uiinInitUnits], ['session', uiinInitSession], ['producer', producerGroupSession]]) {
    if (which !== 'all' && which !== name) continue;
    const r = await fn();
    console.log(`UI_IN's module init, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
