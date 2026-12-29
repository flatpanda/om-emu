// The camera models the lab knows: each one's firmware release (the .BIN the vendor's updater API serves for its code),
// the two blocks the lab reads (main code, resources) and their digests: the main block's (BLOBS.sha256 has it too for
// E142, E143, E144, E146, E147 and E148) and that of the part of the resource block the lab reads. E143 is
// the build every address in src/lab is written against; another model translates those addresses through A()
// (src/fw/model.mjs, backed by src/fw/ports.mjs from bin/port.mjs and the cross-build map src/fw/xmap.mjs). `overrides`
// places an E143 address the map cannot (hex E143 address -> {to: hex address or null, why}). `panels`: the TFT and EVF
// sizes the VSC model composes at (the firmware programs the channel; these are the panels the vendor's specifications give).
// `image_base`: the run-time address of the main block's byte 0 (src/fw/model.mjs IMAGE_BASE), which import-time
// constants need before any image is read; src/fw/facts.mjs imageBase reads it from the reset head, and
// test/test_facts.mjs checks every entry whose block is unpacked against that rule.
// `res`: the size limits of the font and string slots the resource loader copies a language's records to (the `cmp
// imm32` after each slot's mov in the loader that follows the index read; E143's are 0xC7C00 at 0x501a8f35 and 0x5FC00
// at 0x501a9197, D), read through src/fw/model.mjs fact(). bin/port.mjs reads them on every model it ports
// (src/fw/facts.mjs resLoader, into src/fw/ports.mjs FACTS), so an entry gives them only until its port does.
// `port_via`: a model ported before whose hand overrides this one takes over through the map between the two builds
// (bin/port.mjs, src/fw/place.mjs carryOverrides), where they pair better than either does with E143 (the evidence at
// the entry); the model's own overrides come first. `carry`: the reference's knobs that hold addresses (src/fw/knobs.mjs)
// this model takes through the same map, each checked by its kind (src/fw/ports.mjs KNOBS, read through knob() in
// src/fw/model.mjs); a knob is either carried or given here.
// `board`: the board family (src/fw/board.mjs FAMILIES) and the facts this model gives by hand where its firmware's
// differ from the family's or no rule of src/fw/facts.mjs reads them yet, each with its evidence; a fact the port
// reads (FACTS[code].board) is not given here too. `checked`: in bin/modelcheck.mjs's default set, which it passes.
import { OVERRIDES_E144 } from './overrides-E144.mjs';
import { OVERRIDES_E122 } from './overrides-E122.mjs';

// The VSC register blocks the kind-1 compositor composes without (board vsc.unapplied; src/dev/vsccompose.mjs A21):
// the NV block (NVEN, NV11SET1..NV23SET6: 0x9a0..0xc54), which E147 sets for its EVF (X). Open: what it does to the
// panel's picture; the composite shows the planes without it. The highlight block (0x48c..0x494, 0x4cc, 0x5d0..0x5dc)
// was in it until the unit was drawn (A-HILIGHT-1 and A-HILIGHT-2, docs/hle-gaps/4.2.md 4.2.10)
const VSC_UNAPPLIED = [[0x9A0, 0xC54]];
// UI_IN's GIO key pins on E143 and E146 (src/dev/gio.mjs, board gio_keys; each body's entry gives the evidence)
const GIO_KEYS_E143 = { pins: [
  { pin: 18, word: 0x9B880680, status: 0x9B882F8C, enable: 0x9B8830CC, bits: [0x1, 0x2], irq: 66, shared: false },
  { pin: 47, word: 0x9B880DC0, status: 0x9B882FF8, enable: 0x9B883138, bits: [0x1, 0x2], irq: 93, shared: false },
  { pin: 20, word: 0x9B880700, status: 0x9B882F94, enable: 0x9B8830D4, bits: [0x1, 0x2], irq: 68, shared: false },
  { pin: 48, word: 0x9B880E00, status: 0x9B882FFC, enable: 0x9B88313C, bits: [0x1, 0x2], irq: 94, shared: false },
  { pin: 49, word: 0x9B880E40, status: 0x9B883000, enable: 0x9B883140, bits: [0x1, 0x2], irq: 95, shared: true },
  { pin: 108, word: 0x9B883E80, status: 0x9B883094, enable: 0x9B8831D4, bits: [0x10000, 0x20000], irq: 132, shared: true },
  { pin: 25, word: 0x9B880840, status: 0x9B882FA8, enable: 0x9B8830E8, bits: [0x1, 0x2], irq: 73, shared: false },
  { pin: 164, word: 0x9B882A80, status: 0x9B88308C, enable: 0x9B8831CC, bits: [0x40000, 0x80000], irq: 130, shared: true },
] };

// H-G4SET not applied (src/lab/play.mjs g4set): UI_IN's group 4 is pushed like the other groups. A stand-in on the
// bodies that give it, while their group-4 producer (the port places E143's) is not checked: start and S1 run so (X)
const G4SET_UNCHECKED = false;

// S-NOPOWEROFF, retired 2026-10-23: the lab stepped over the power-off post in the PC sub-app state's USB-disconnect
// handler (fact power_off.usb_disconnect, src/fw/facts.mjs usbPowerOff) on eight E144-family bodies. The start had
// reached it because the idle image left the USB connection 0x0400 at "cable in" (and E144's and E137's power lever
// off): the application went to its PC state, ending the shooting service. With the power lever on and no cable
// (src/lab/play.mjs IDLE_SWITCH_STATES) no body's start reaches the post (X: E144, E139, E137, E142, E140, E125, E145,
// E130), so the call runs as the firmware's

// The movie time query's log on the shooting screen (E143's card_fs below, where it is read; E146's and E147's): its
// time code conversion finds the movie info's frame rate 0, which the movie module's set-up fills only at a movie take
// (docs/model-survey.md finding 60), so the camera logs it too before its first one (I)
const MOVIE_TIME_ERRLOG = [0x39000903, 'the movie time query\'s frame rate is 0: the movie module\'s info is set up at a movie take, none yet (the time left is the card\'s)'];
// A movie's album queries (E143 0x503dc9ca, 0x503dd346, 0x503dd43e, 0x503dd6e6, 0x503ddd40, the code's only sites, D):
// the album manager answers 255 while its state byte (0xa33b0060) is not 2 ("[ALBM]yet init", 0x508b7548..0x508b756c, D),
// and it is never 2 here, since S-ALBM returns from its init; the query logs this code and goes on without the movie's
// album. LV to the EVF on a movie in playback asks three times (E143, E146, E147, X). E137, E130 and E125 ask for a
// still's too, as playback shows it (E137 0x502b57fd, the manager's answer at 0x506319f5, its state byte 0xa268111c; D, X)
const ALBUM_ERRLOG = [0x0410800C, 'a movie\'s album is asked for: the album manager does not run (S-ALBM)'];

// The start of the buffer the settings' text is written in and read from on E134, E139, E144 and E148 (the request
// function's word, src/fw/facts-ui.mjs settingsText: 0xb0000000, 0xa754880 bytes; D), which is past the DRAM the lab
// gives them (src/dev/bus.mjs busRanges; docs/hle-gaps/4.7.md 4.7.69). 4 MiB of it, a harness choice: the bodies' whole
// texts are under 1 MiB (X); a longer one stops the session at the first byte past it
const TEXT_BUFFER = [0xB0000000, 0xB0400000];

// The mechanism's unit on the E144 family's bodies with a lens mount, which the lens's attach powers (docs/hle-gaps/4.4.md
// 4.4.21; E148's code, run-time addresses 0x600f1808 and its fields 0x600f1859, D; the same words in the same code on E144,
// E139, E134, E137, E142, E140 and E125, X, a scan; X: their sessions touch no other register). The lens's controller and
// detect pin are read by src/fw/facts.mjs lensPort
const MEC_BOARD_E144 = {
  mec: { base: 0x9BA00000, size: 0x1000, regs: { 0x000: 'reset', 0x004: 'power mask', 0x030: 'fields 0', 0x034: 'fields 1', 0x038: 'fields 2' } },
};

// The audio hardware of E134, E137, E139, E144 and E148 (AUDIO_OLD: MODELS audio and the board's; docs/hle-gaps/4.5.md
// 4.5.11; E134's addresses, D, the other four's code the same but for theirs, X: test/test_audioold.mjs): the port at
// 0x9bf00000 with byte addresses, its ISR 0x5080885b attached to IRQ 23 at level 3 (0x50808c92), the SCA at 0x9c600000,
// its handler 0x5080b636 on IRQ 24 at level 5 (0x5080aa7c) (src/dev/audiosca.mjs)
const AUDIO_OLD = { port: 0x9BF00000, irq: 23, sca: 0x9C600000, sca_irq: 24, addr_shift: 0, kind: 'old' };

// The lens's controller on E118 (4.1; D, disassembly notation): 0x9bb00000 with IRQ 3 at level 3 (open 0x5014a53d) in the
// E118 family's layout (src/dev/lensssc.mjs), whose DMA word is the address as it is (0x5014b3c9), the detect pin 77
// (0x50125e66; its word 0x9b800954 by the pin table 0x6002b1e8 of 0x50001bf1) and the FCS unit's two words (0x5014a587)
const LENS_BOARD_E118 = {
  lens: {
    ssc: 0x9BB00000, irq: 3, dma: 'address', layout: 'E118', detect: { pin: 77, word: 0x9B800954, init: true },
    units: [{ name: 'fcs', base: 0x9BF00000, size: 0x770, words: [0x000, 0x068] }],
  },
  // the shutter mechanism's unit, which the lens's attach powers (0x50113c2c; its fields 0x50113c7a..0x50113c9e)
  mec: { base: 0x9BA00000, size: 0x1000, regs: { 0x000: 'reset', 0x004: 'power mask', 0x010: 'fields 0', 0x014: 'fields 1', 0x018: 'fields 2', 0x254: 'cleared at the power-on' } },
};
// Its driver (4.1; D), which src/fw/facts.mjs lensDriver does not read: USTART's module init (its call 0x50020f5e) and
// the four static tasks, LENS_MAIN and LENS_ASKDATA started there and the two others at 0x50176bb0 and 0x50176bcb. The
// start's second lens call (0x50176110) loads 0x50130bf5's data and sets the byte 0x6182d04b, without which the lens's
// start parks its last job (0x50124464): cache_init here. There is no task-variables call before LENS_MAIN's entry
const LENS_DRIVER_E118 = {
  module_init: 0x50123BEA, cache_init: 0x501270A3, task_vars: null,
  tasks: [0x50123D46, 0x50129621, 0x5014A062, 0x50128CF2], exec_queue: 0x600410E8,
  flags: { valid: 0x6182D0CC, attach: 0xA1C00364, ready: 0x6182DE1E, lock: 0x6182DCD6 },
  cache_area: [0x40140000, 0xE0000], cache_read: 0x101,          // the area table 0x603437ec, the read 0x50280cdc
  // PER_PCNT, which the lens's power-on asks (0x501554d7), and the transfer to the power chip it queues (S-PWRSIO):
  // the packet's op at +1 (0x30 a write), the chip's word at +4, the data at +12 and the completion at +24
  power: { init: 0x5006AC81, task: 0x5006AE52, transfer: 0x5006C1F2 },
  // the lens's state for a picture, which the shutter module asks (0x5016dfdc): it posts 0x5012c863, whose command 75
  // (0x5012c8e2) the driver parses into the capture snapshot 0x6182d730 (0x50142a10, 0x5013322d)
  snapshot: 0x5012C850,
  focus_margin: 1 / 8,         // the travel past infinity and the nearest focus (src/lab/lensmcu.mjs A-LENSMCU-6)
};

// FACE_BEAUTY, a CPU 1 task of E143's (src/lab/cpu1.mjs CPU1_STARTS), which E146 and E147 have not (D: no start in the
// block logs the name "TSK_FACE_BEAUTY", src/fw/facts.mjs taskStarts; their CPU 1 has 96 static tasks to E143's 97): its
// addresses have no place there, where the map pairs them with the start next to FCS_IP_RANGING_SUB's
const FACE_BEAUTY_NONE = (near, word) => Object.fromEntries([['0x600433d2', 'id word'], ['0x501e96c2', "init's call"], ['0x501e96c9', 'start'], ['0x50512a3c', 'init'], ['0x50512a46', 'entry']]
  .map(([a, what]) => [a, { to: null, why: `FACE_BEAUTY's ${what}: the build has not the task; USTART3 goes from FCS_IP_RANGING_SUB's start to a CPU 0 task's (${near}, id word ${word}), the map's pair, and on to its next stage mark (D)` }]));
// The digests of the subject networks' learning data, items 0..5 of the resource group 0x800f (docs/om1-subject-spec.md
// 3.5): MOTOR_SPORTS, AIRPLANE, TRAIN, BIRD, ANIMAL, the same on the three bodies, and HUMAN, which E143 does not have
// (X). res_nand.learning_sha256: an item a host serves past its NAND extract is checked against them (src/lab/mdet.mjs)
const LEARNING_SHA256 = [
  '3726ebaa6baf8acd46159aa51a6f79cc6a72c385e1af96eb52423d4a2a28e157',
  '7d276839cd12a21d85c1b8671dbcfad0b96ef98217cac8babd3c1e3db1de5405',
  '43800f7e8047d8f1b690c8f315c6295498d0a39959527ce1bfbca0a6a7b900ad',
  '7476ac5a9ab52b1bb6b28d8c258c08293c19b9cffb95c9c827d655647a99dcca',
  'dff22d678065355b298c77927f9b331ac027eb8b3044dda10b51499371bffd73',
  '80f8477268bfed5e4576d5b8c12cecf9a14c45d34a5dbb4463c64c5ac8b2cdcb',
];
// `scpu_port`: UI_IN's group 0 through the SCPU interface's port and event words (src/lab/play.mjs H-SCPUIRQ,
// H-UIINPORT, H-SCPUPORT; docs/hle-gaps/4.7.md 4.7.2), in the model's disassembly notation: irq [handler, level], the IRQ
// 320 handler the SCPU init attaches; register, the IRQ 320 callback registration; callback, UI_IN's callback, which
// its port init registers; old_state, the init of UI_IN's group-0 old state from the port byte, which UI_IN's start
// stage calls first. A body before the OM-1 gives none: the same four are read from its image (src/fw/facts-controls.mjs
// scpuPort; docs/model-survey.md finding 204)
//
// `ioexp_irq`: the body IO expander's key path (src/lab/power.mjs ioexpKeyPath, src/lab/play.mjs H-IOEXPIRQ;
// docs/hle-gaps/4.7.md 4.7.31), in the model's disassembly notation: register_at, the driver init's `mov cb,a0; call
// register` of its IRQ 320 callback (through scpu_port's register); callback, that callback; state_desc and
// state_map, the expander task's state machine set-up's `mov desc,d0` and `mov map,d0`, whose state 1 row for the
// callback's event is the handler. Each is checked against its bytes at the bring-up. A body without it keeps group 3
// on S-KEYBITS. init and task, for H-IOEXPTASK (src/lab/play.mjs ioexp_task_bring_up; docs/hle-gaps/4.7.md
// 4.7.44; the default where both are given, 4.7.60): the driver init (boot stage 1_b), whose first call is the state
// machine's set-up (the one state_desc sits in, at +0xb5) and whose call at +0x5a the function register_at sits in (at
// +0x38), and PER_IOEXP's task entry, the static task's; checked so at the bring-up
//
// `uiin_init`: UI_IN's module init run natively at the play bring-up (src/lab/play.mjs H-UIININIT, S-WAKEFACTOR;
// docs/hle-gaps/4.7.md 4.7.17), in the model's disassembly notation: init, the module init, whose calls the lab reads
// from its bytes and runs in its order; left, the calls it leaves out; wake [word, getter], the SCPU init's wake
// factor halfword and its getter (`movhu (word),d0; retf`); ad_errlog [code, call, count], the error log the init's A/D
// channel open makes in the lab without the A/D driver's init (the mutant no-adinit, or a body H-ADINIT does not run on;
// with H-ADINIT it logs none), and how many times (one for each channel the open opens; 1 when not given); keys
// [read, list, map], the init's call that reads and arms UI_IN's GIO key pins, the per-variant list of its pin table
// and the GIO driver's pin map (the lab checks the call's bytes, maps each table pin through the firmware's map and
// sets the board's gio_keys pins to the idle image's levels before the call runs, H-GIOKEYS), absent where the body
// leaves that call out (then it is in left); ad [[channel, word, group]], the A/D channels the init's A/D open opens,
// each with the word where the open stores its threshold table and the UI_IN group whose image its completion writes
// as 1 << position (H-ADINIT gives each channel a value from the lab's image of the group by that table, A-ADC-5;
// docs/hle-gaps/4.7.md 4.7.20, 4.7.25); start [stage, ad], UI_IN's start stage, which the boot calls after the module
// init and before it starts the task (E143 0x50024b84 -> 0x5014b729 -> 0x5014bfc6), and its call that waits for the
// A/D open's completions, writes each A/D group's old state and starts the groups' polls (H-UIINSTART, run with
// H-ADINIT; docs/hle-gaps/4.7.md 4.7.30). Given on E143, E146 and E147 (2026-12-05). A body without it runs only
// the ring init (H-UIINRING) and sets the boot key (S-BOOTKEY)
//
// `ad_reference`: {channel, read}, the A/D channel PER_CCD_TEMP_MAIN's reference read (read, the model's disassembly
// notation) asks for, where the body's A/D table holds it: the read's bytes name the channel (`mov channel,d0` at +9,
// H-ADINIT checks them), and H-ADINIT gives it the value at which the read corrects nothing (A-ADC-6; docs/hle-gaps/4.7.md
// 4.7.36). Given on E147 (channel 16); E143's and E146's read asks for channel 13, which their tables do not hold
//
// `hdmi`: the HDMI port (src/dev/hdmi.mjs with the board's hdmi; src/lab/display.mjs H-GIOSLOTS, src/lab/play.mjs the
// hdmi input; docs/hle-gaps/4.9.md 4.9), in the model's disassembly notation: gio_slots, the reset of the GIO interrupt
// slots the GIO init ends with (the init does not run in the lab; without the reset the display init's registration
// of the hot-plug pin finds no free slot and does nothing); state [address, bytes], the driver's EDID state, which its
// getter reads (0xf0 the EDID read and parsed, 0xff failed, 0 not read). A body without it has no HDMI port
//
// `acc_native`: the accelerometer's module, PER_SLOPE and PER_ROTATE run natively, the sensor stood in at its sample
// cache (src/lab/acc.mjs H-ACCINIT, S-ACCREG, S-ACCSAMPLE, H-SLOPEINIT, H-ROTINIT; docs/hle-gaps/4.7.md 4.7.3), at the
// addresses src/fw/facts.mjs accelerometer reads (fact 'acc'), and S-HEAP (src/lab/play.mjs) serves the block get and
// release of the heap's pool 2, which Level Adjust's sampling loop calls instead of malloc and free; given for a body
// whose gauge and Level Adjust are known to run so (X). On E145 the sample is stored where its module asks for it, and
// on E129 and E132 the chip is on the sensors' bus (field_sensors) and the module runs down to it. A body without it keeps
// the accelerometer and PER_SLOPE off (the gauge reads the BSS; Level Adjust's loop waits for samples that never come)
//
// `sio_devices`: the devices on PER_SIO's channels the lab has, [{channel, device}] (src/lab/sio.mjs S-SIOIIC and
// H-SIOMAP; a device name of its DEVICES, 'charger': src/lab/charger.mjs S-CHARGER). A body without it runs PER_SIO's
// channels natively against lab-stub pages, its channel map unset
//
// `field_sensors`: the chips on the TG bodies' sensor bus, [{channel, device}] (src/lab/tgsensors.mjs CHIPS), with the
// pressure sensor's module started (H-PRESSINIT, fact 'pressure')
//
// `card_fs`: whether the card's file system runs natively (src/lab/storage.mjs; docs/hle-gaps/4.8.md 4.8.4): native, at
// the seams src/fw/facts.mjs fileSystem reads (fact storage); errlog, the error logs its card's queries make in the lab
// (src/lab/display.mjs EXPECTED_ERRLOG); hls, the HLS media side's addresses (src/lab/media.mjs: Card Formatting from
// the menu, the card out and in; E143, E146, E147 and E148, whose HLS function component formats the card), or 'rule'
// where src/fw/facts.mjs mediaHls reads them (fact 'media': the E118 family and the E144 family but E148, whose
// application formats it itself). Every body gives it, one that does not run it with its reason (why);
// such a body keeps S-CARD's card without a file system (src/lab/camapp.mjs); second_slot, the lab models the body's
// second card slot (src/lab/storage.mjs S-SDCARD: two slots, the second empty unless the host gives its card, each
// slot's card-detect pin; docs/hle-gaps/4.8.md 4.8.12) at what src/fw/facts.mjs cardSlots reads (fact 'card.slots'):
// given for a body whose two slots are known to run so (X); a body that gives it and whose forms the rule does not
// read throws at its first session
//
// `audio`: the audio hardware a session runs with --audio auto (the default) or on (src/lab/audiohw.mjs,
// src/dev/audio.mjs; E143): AUD_MAIN's entry and id word, the id words of the CPU 0 tasks it starts and of its CPU 2
// tasks [word, name] (the first, its wake-up, posts the reply), OlyTaStCpu and the wake-up's reply. A body without it
// runs --audio auto as off and refuses --audio on. AUDIO_OLD: the five bodies before the OM-1 whose audio driver is
// E143's but for the port's place, its byte addresses and the other SCA (src/dev/audiosca.mjs; docs/hle-gaps/4.5.md
// 4.5.11): --audio on alone runs it there
//
// `ui_out`: UI_OUT, the module of the camera's lamps, its operation sounds and its sound input, where the lab runs it
// (src/lab/play.mjs H-UIOUTSTART: E134, whose file layer asks it for the card's access lamp; E143, whose AF beep is a
// request to it; E146 and E147, as E143). Its init and its static task are read by src/fw/facts.mjs uiOutStart (fact
// ui_out_start). A body without it runs UI_OUT under control camapp 3 alone, and the TGs never
// `serv_main`: SERV_MAIN, the AF module's event service, where the lab runs it (src/lab/play.mjs H-SERVSTART: E143,
// E146 and E147, whose camapp 3 posts the AF module's events to it at every shot): init, its init's entry, and task,
// its static task's entry. A body without it does not run SERV_MAIN, but every other body does under
// control camapp 3, by the fact serv_main (src/fw/facts.mjs servMain; docs/model-survey.md findings 192, 198, 216)
// `lens_native`: the lens on the mount runs natively, the default (src/lab/lens.mjs with S-LENSMCU; OM_EMU_LENS=stand-in
// takes S-LENS; docs/hle-gaps/4.4.md 4.4.2), on a body whose card's file system runs too; the driver's addresses are read
// by src/fw/facts.mjs lensDriver (fact lens_driver), E118's given by hand (`lens_driver`, `uiin_port_init`; 4.4.26). A
// body without it has S-LENS (src/lab/camapp.mjs), locked on the mount (src/lab/play.mjs slens_locked;
// docs/hle-gaps/4.7.md 4.7.57); so has one with 'option', unless
// OM_EMU_LENS=native asks for the native lens (docs/model-survey.md finding 220)
// `res_nand`: the resource tables are loaded natively from the NAND at the play bring-up where the host gives the
// NAND (env.nand; src/lab/resnand.mjs H-RESINIT, S-RESNAND): loader, USTART_L's resource loader; size and read,
// res_size and res_read; slot, where USTART_L loads sound 0; erase, the NAND access's erase operation; sound {load,
// guard, end}, the sound area's address, the flash access guard's window for its writes, and the most of it a host's
// image may cover; sprites, false where the extract does without the GPU's sprites (src/fw/nand.mjs keptResources);
// extract_sha256, the digest of the NAND extract the hosts keep (src/fw/labfw.mjs labNand; on node
// unpacked/<code>/<bin>.nand5.bin, nandPath). A body without it (or a host without env.nand) keeps the tables at 0
// `power_native`: the power manager starts at the play bring-up and the power lever's off runs the firmware's own
// power-off to its last write (src/lab/power.mjs H-PWRSTART, S-IOEXP, S-SHUTDOWN, H-POWER; docs/hle-gaps/4.7.md 4.7.4), at
// the addresses src/fw/facts.mjs powerOff reads (fact 'power.off'); given for a body whose power-off is known to run so
// (X). A body without it closes the session at the lever's off at once
//
// `rec_native`: REC_FILE's own task records S2's picture from the packet REC_IMAGE's own task posts it, with the
// file's header built by REC_IMAGE's header maker natively (src/lab/rec.mjs H-EXIFINIT, H-RECINIT, H-RECSHARED,
// H-RECIMGPRO, H-RECFILE, H-RECIMAGE, S-EXIFPRM, S-RECREQ, S-JPEGENC with the encode alone; docs/hle-gaps/4.8.md 4.8.10,
// docs/hle-gaps/4.3a.md 4.3.3, docs/hle-gaps/4.3a.md 4.3.5), at the addresses and layouts src/fw/facts.mjs recFile and recImage read (facts 'rec_file' and
// 'rec_image'; recImage throws where REC_IMAGE's forms differ, so a body with recFile's parts read has both); on the
// E144 family's REC version (REC_FILE waiting on its queue alone, no header fill) at the addresses src/fw/facts.mjs
// recFileQueue reads, REC_IMAGE natively by recImageQueue ('rec_image'; H-EXIFINIT, H-RECINIT, H-RECFILE, H-RECIMAGE,
// S-EXIFPRM, S-RECREQ, S-JPEGENC at rec_jpeg_make_image's inner points; docs/model-survey.md findings 177, 186, 196 and
// 197; E145's REC_FILE loop inlining its start and finish); on the REC version before the family's
// (E130, E133, E129, E132: a 284-byte packet, REC_FILE's loop inlining its start and finish, rec_make_file's file
// context on its stack, E132's reached through rec_file_destination_record) at the addresses src/fw/facts.mjs
// recFileInline reads, with the same stand-ins; on the E118 family's older REC version (REC_FILE's
// packet on its stack, the file context in rec_file_record's frame, the reservation its own call of the file system)
// the same stand-ins at the addresses src/fw/facts.mjs recFileFrame reads (docs/model-survey.md findings 143 to 146);
// given for a body whose S2 is known to record so (X). A body without it keeps S-RECFILE (src/lab/storage.mjs)
//
// `scpu_lle`: the sub-CPU's own firmware, which the lab can run on the STM32L4 machine in S-SCPUDEV's place (opt-in,
// src/lab/scpum4.mjs; docs/om1-scpu-spec.md section 8 step 6), given only for a body whose image that machine is known
// to boot: block, the SCPU block's file name in unpacked/<code> beside the main block's (scpuPath; a full unpack of the
// .BIN makes it, BLOBS.md; else it is read from the .BIN, at the offset the name gives), and sha256, its digest; pins,
// the image's link pins (the MN's request line in, the ready and message lines out, scpu spec 3.1); gate, the SRAM byte
// of its command manager's power-on flag (in the image's address notation). A body without it keeps S-SCPUDEV
export const MODELS = {
  E143: {
    name: 'OM-1', bin: 'OLY_E_143_1900_0000_0000.BIN', version: '1.9', res_block: 'blk02000000.OE.0101.bin',
    rom_len: 33554368, rom_sha256: '7f791611580925f3550d394baa9e8cca4e8f4c38e427ccd498170e8d1feb67e9',
    // the reset head's jump into the run-time copy at 0x50000082: mov 0x600210c5,a0; jmp (a0) (D)
    image_base: 0x60021020,
    res_len: 10031072, res_sha256: '03a18d68e950ab0f55df3f1379d26ace4ee654a6e4a276bc8872daa1e9ebfa6c',
    panels: { tft: [900, 600], evf: [1600, 1200] },
    // gio_keys (src/dev/gio.mjs): the GIO pins of UI_IN's key init 0x5014d62e, by the pin the driver drives: its pin
    // table 0x602241d0 names 18, 47, 20, 48, 49, 108, 25 and 131 for group 1's bits 0..7, and the pin map 0x500029ad
    // turns 131 into 164 on core 0 (the class-0 list 0x6034def4[core] = 0x6034de34, pair 131 -> 164; the lab task's
    // core byte is 0), D; each pin's word (0x60025ff8)[pin] and its interrupt record 0x600268f4 + 32 x
    // (0x60026788)[pin]: dedicated (+4 = 1) or a group's, its IRQ, its status and enable words and its type-0 and
    // type-1 bits (D, the tables' bytes)
    board: { family: 'E143', gio_keys: GIO_KEYS_E143 },
    // the SCPU's block at file offset 0x0e560000 (docs/om1-scpu-spec.md section 2; X: it boots on the STM32L4 machine,
    // section 8 step 5); pins (D, section 3.1): PB12 the request's EXTI input, PC3 pin 102, PC2 the message line;
    // gate: the literal pool word 0x80135c4 the power-on gate 0x8012d72 and the release 0x801305d reach their flag
    // object through holds 0x20008390, whose byte +0 is the flag (D)
    scpu_lle: {
      block: 'blk0e560000.OE.0107.bin', sha256: '2d930ac588014c250391d6af3a49fe7372852fc5eafbac5d2ac73df04be94807',
      pins: { request: 'PB12', ready: 'PC3', message: 'PC2', wake: 'PA0' }, gate: 0x20008390,
    },
    // the SCPU init 0x5004dc55 attaches 0x5004e1fd at level 5 (0x5004de8e..99); 0x5004ded1 adds a callback to its
    // table of 4; UI_IN's port init 0x5014e3ab registers 0x5014e534 (0x5014e50e..14); UI_IN's start stage 0x5014bfc6
    // calls 0x5014e51e (D)
    scpu_port: { irq: [0x5004E1FD, 5], register: 0x5004DED1, callback: 0x5014E534, old_state: 0x5014E51E },
    // the body expander's driver init 0x50055e10 (boot stage 1_b) calls 0x50057bb4, which registers 0x50057c07
    // (0x50057bec..f2); the state machine set-up 0x50056b18 loads its description 0x60119990 (0x50056bcd) and request
    // map 0x60119798 (0x50056bd9), whose state 1 row for event 4 is 0x600775ec = 0x500565cc (D; 4.7.31)
    // (H-IOEXPTASK) the init 0x50055e10 calls 0x50056b18 first and 0x50057bb4 at 0x50055e6a; the task entry 0x50055d4c
    ioexp_irq: { register_at: 0x50057BEC, callback: 0x50057C07, state_desc: 0x50056BCD, state_map: 0x50056BD9, init: 0x50055E10, task: 0x50055D4C },
    // UI_IN's module init 0x5014bf91 calls 0x5014cb5f, 0x5014e3ab, 0x5014ce00, 0x5014d49e, 0x5005d36a, 0x5014d62e,
    // 0x5014d97a (0x5014bf9e..0x5014bfbe, D); 0x5014d62e reads and arms the GIO pins 18, 47, 20, 48, 49, 108, 25 and
    // 131 (its table 0x602241d0 = (0x6034f978)[variant 0], loaded at 0x5014d64d, D; the board's gio_keys above; the pin
    // map 0x500029ad) and eight IO expander pins it reads from their drivers' RAM; 0x5014d97a (ioexp_keys) reads the
    // keys held from the body IO expander (request 2, 0x50055f8c; S-IOEXP answers it) into group 3's image 0x62988821
    // and old state 0x6298881c and registers its callback 0x5014d9ea (run-time 0x6016ea0a) with the expander's driver
    // (0x50055f73: the word 0xa32c543c), docs/hle-gaps/4.7.md 4.7.27. The
    // SCPU init 0x5004dc55 stores the wake factor halfword 0xa32bff5e (0x5004ddca..0x5004de3b), which 0x5004dec8
    // returns; 0x5014ce00's A/D channel open 0x5004d4f4 fails (the A/D driver's init does not run, its channel count
    // 0xa32bff14 stays 0) and it logs 0x28001511 (0x5014ce92..ceb0, D); with H-ADINIT it opens channel 12 (the record
    // 0x6034f998[variant 0] = 0x602243f4, +4), its threshold table stored at 0x6298877c (0x5014ce1e), the mode dial's
    // group 2 (0x5014cf0a, D; docs/hle-gaps/4.7.md 4.7.20)
    uiin_init: { init: 0x5014BF91, left: [], wake: [0xA32BFF5E, 0x5004DEC8], ad_errlog: [0x28001511, 0x5014CE00],
      keys: [0x5014D62E, 0x6034F978, 0x500029AD], ad: [[12, 0x6298877C, 2]], ioexp_keys: 0x5014D97A, start: [0x5014BFC6, 0x5014CF0A] },
    // the GIO init 0x50002a20 ends with 0x50002b5d (0x50002a2d), which marks the 325 slots at 0xa32c1f74 free (255);
    // the EDID state byte 0x62a3c8ec, read by 0x501d30f6 (D)
    hdmi: { gio_slots: 0x50002B5D, state: [0x62A3C8EC, 1] },
    // the audio hardware (--audio auto, on; src/lab/audiohw.mjs H-AUDSTART, S-AUDCPU2, whose AUDIO_E143 has the
    // addresses with their evidence): PER_SIO's channel of the sound IC, which the register access exec_data
    // 0x50a632c5 opens (`mov 14,d0` before 0x5005f0f7) and its callback 0x50a63385 configures (src/lab/wm8946.mjs), D
    audio: { codec_channel: 14 },
    // the accelerometer (src/fw/facts.mjs ACC_E143, its evidence at the rule accelerometer)
    acc_native: true,
    // the lens on the mount natively, the default (src/lab/lens.mjs, src/lab/lensmcu.mjs; docs/hle-gaps/4.4.md 4.4.2): the
    // driver's entry points, LENS_EXEC's queue, the lens-0 flags and the lens caches' NAND are read by src/fw/facts.mjs
    // lensDriver (E143's LENS_DRIVER_E143 there, with their evidence)
    lens_native: true,
    // The resource tables natively (src/lab/resnand.mjs H-RESINIT, S-RESNAND; docs/hle-gaps/4.5.md 4.5): USTART_L's loader
    // 0x501a8ca0 (its call 0x500241d8), res_size 0x501a976d and res_read 0x501a921f (USTART_L's sound 0 at
    // 0x5002433b / 0x50024353, into the slot 0xa4000000), the NAND erase operation 0x10300 (the type-2 write path's,
    // 0x501a9a76); the sound area: load, the loader's first read (0x501a8cc0); guard, the flash access guard's window
    // for it (0x50000735: writes and erases in 0x4e420000..0x4e460000) (D); end: the guard's next window, the RAM log
    // at 0x4e820000 (D), taken as the most a host's image may cover (I: the area's real extent is not known);
    // extract_sha256: the digest of the NAND extract the hosts keep (src/fw/labfw.mjs labNand, src/fw/nand.mjs
    // nandExtract over this .BIN: 566 spans, 9,001,867 bytes, X)
    res_nand: {
      loader: 0x501A8CA0, size: 0x501A976D, read: 0x501A921F, slot: 0xA4000000, erase: 0x10300,
      sound: { load: 0x4E420000, guard: [0x4E420000, 0x4E460000], end: 0x4E820000 },
      extract_sha256: 'c811af0574b8535722858cbd5ec59f4f77487f2a85d74b7626b58c6cad76f403',
      learning_sha256: LEARNING_SHA256.slice(0, 5),
    },
    // the AF Target Mode Settings screen's constructor 0x511b1665 clears 2344 bytes from +2160 (0x511b16c0..0x511b16c8)
    // of an object its creator 0x511b1645 allocates with 3040: 1464 bytes past it (D). The camera's 3040-byte request
    // gets a 16512-byte block (heapBlocks: 192 / 256, 2112 / 2176, 16448 / 16512); packed at 16 bytes the clear took
    // the next blocks, at the screen's second opening the 8-byte object of the GUI's sub-state: with its vtable word 0
    // the dispatch at 0x51238a6f called address 0 (X; docs/hle-gaps/4.4.md 4.4.16, src/lab/play.mjs heapPools)
    // the power manager started and the power-off run natively (src/lab/power.mjs; docs/hle-gaps/4.7.md 4.7.4), at the
    // addresses src/fw/facts.mjs powerOff reads (POWER_OFF_E143 there, with their evidence)
    power_native: true,
    // REC_FILE and REC_IMAGE natively (src/lab/rec.mjs), at the addresses src/fw/facts.mjs recFile and recImage read
    // (REC_FILE_E143 and REC_IMAGE_E143 there)
    rec_native: true,
    // UI_OUT, the module of the camera's lamps and its operation sounds (src/lab/play.mjs H-UIOUTSTART; D unless
    // tagged): the boot calls its init 0x5014f4e9 after its checkpoint "2_9" (0x501e8f24..0x501e8f31), then starts the
    // task whose id is the halfword 0x60042d72 (38; entry 0x5014f56c) and names it "UI_OUT" (0x501e8f38..0x501e8f46).
    // The init clears the sound player's state (0x5014f77d) and links its two queues to the task's flag 0x57 (the
    // halfword 0x6004301e): UI_OUT (the halfword 0x600432a4, 0x70) on bit 2, UI_OUT_EXEC (0x600432a6, 0x71) on bit 4
    // (0x5014f4f3..0x5014f566). The task drains the first without replies and answers each request of the second
    // with {u16 status, word 1, word 3} to the queue in its word 0 (0x5014f6aa..0x5014f736), S-MODACK's layout; a
    // message of kind 2 is a sound request (0x5014f7e0). The sound API 0x5041ee45 the AF beep reaches sends to the
    // first (docs/hle-gaps/4.5.md 4.5)
    ui_out: true,
    // SERV_MAIN, the AF module's event service (src/lab/play.mjs H-SERVSTART; docs/hle-gaps/4.3.md 4.3.31; D unless
    // tagged): the boot calls its init 0x509b2281 after its checkpoint "3_e" (0x501e9aa4; the init clears the eight
    // subscriber slots 0x62af2350.. and their count, the byte 0x62af2370), then starts the task whose id is the
    // halfword 0x60042d6a (entry 0x509b229f; 0x501e9aab..0x501e9ab2). The task waits on its flag (the halfword
    // 0x600431b8, bits 0 and 4); bit 0: it drains its event queue (the halfword 0x600433a4, 8-byte messages {event,
    // parameter}, trcv_dtq with a timeout of 10) and writes each message to every subscriber's queue (OlyQeWr,
    // 0x509b2321); bit 4: its command queue (0x600433a6), 1 subscribes a queue, 2 unsubscribes it. The post
    // 0x509b2415 (called only by the AF module's event post 0x5042010f) sends to the event queue without a timeout
    // and sets bit 0; 0x509b245e (called only by 0x5180df01) sends a command and sets bit 4
    serv_main: { init: 0x509B2281, task: 0x509B229F },
    // The card's file system runs natively (src/lab/storage.mjs; docs/hle-gaps/4.8.md 4.8.2): its seams are read by
    // src/fw/facts.mjs fileSystem (fact storage; E143's values STORAGE_E143 there, with their evidence), the SD host's
    // pages are the board's (src/fw/board.mjs sd). errlog: the logs its card's queries make in the lab. The movie
    // time query (0x5042da58) takes the time left from the movie module's copy, which the DCF remain count fills from
    // the card (0x5045c4ac, called from 0x50448d83, X), and converts the movie info's frame rate (+720 of the static
    // info 0xa32ed128, which the movie module's set-up 0x5045c3fd copies in from TAKE_MOV's take job, D; the image
    // loads the address there and in one copy-out only, X: so 0 before a movie take; docs/model-survey.md finding 60)
    // for the recording's time code: 0x5044949b takes 23, 24, 25, 30, 50 or 60 and logs this code for any other (D);
    // the time left is computed before it (0x5045ada2)
    card_fs: {
      native: true,
      errlog: [MOVIE_TIME_ERRLOG, ALBUM_ERRLOG],
      // the second card slot (X: test_storage's --slot2 sessions, docs/hle-gaps/4.8.md 4.8.12)
      second_slot: true,
      // The HLS side of the card (src/lab/media.mjs; docs/hle-gaps/4.8.md 4.8.3). D unless tagged.
      // reception: OlyHfwReception's singleton getter (0x6035f0fc, made by 0x50af8959) and its vtable slot 2
      // (0x50af8c96: the receive body 0x50af89f9 with d0 = 1), which hands an event to every receptor of its list
      // (+20: u16 count at +2, items at +8; 0x50af8156, 0x50af818b) whose isInterested (vt[3]) takes it, through the
      // receptor's synchronous slot (vt[2], 0x50ac8f27: the reactive's handleEvent, OMReactive vt[6] 0x50d9bd10).
      // Slot 1 (0x50af89e5, d0 = 0) is the asynchronous one: the receptor's vt[1] (0x50ac8eed) gens the event to the
      // reactive's OXF thread (+100), the OXF main thread HIGHLEVEL_MAIN, which runs only with the HLS components.
      // OlyHfwOpeMdaCtrl's receptor (vtable 0x60de6808) takes the events of class 696 (its filter, +8), and its
      // reactive (vtable 0x60de8ffc) handles them in its state 6 (0x50acb4b9 -> 0x50acb53e) by posting the
      // application's callbacks (0x50ab8390) and events (0x50b7a392). `new`: operator new (size d0, line d1, file
      // a0), as every sender allocates its events
      hls: {
        reception: 0x50ABC5A3, sync_slot: 2, new: 0x50D9BA46,
        // the event classes (each derived from 696, ctor 0x50ac89d0): 1513 / 1514 (0x50ac8d0d: id d0, +28 the CBC
        // id d1, +32 a1, +36 / +40 the two stack words; 44 bytes, 0x50cec2bb), 697 (0x50ac89f8: +28 d0, +32 u16 d1;
        // 36 bytes, 0x50cec316), 711 (0x50ac8c70: +28 the media kind, +32 d1, +36 a1; 40 bytes, 0x50bb8a00)
        events: { result: [0x50AC8D0D, 44], media: [0x50AC89F8, 36], mount: [0x50AC8C70, 40] },
        ids: { progress: 1513, result: 1514 },
        // The media control request the menu's Card Formatting sends (TRA 1511, OlyHfwOpeMdaCtrl 0x50ac937f; its
        // class's ctor 0x50ac052e: +32 u8 the command, +34 u16 the media, +36 u16 the option; X: Format Card's Yes
        // sends command 1, media 0). The HLS function component CmpCst_Function (CmpCst_Function.cpp), which takes it
        // (rcvReqFncMediaCtrlStart 0x50ceb3be), does not run in camapp 1. Its parts the lab calls: getMediaCtrlCBC
        // 0x50cebeea (command -> the callback id: 1 -> 16), the start table 0x60364a44 (24 bytes a command, filled
        // at boot; X: command 1's entries are executeMediaFormatStart 0x50ceb9b0, getMediaProgress 0x50ceb96c and
        // executeMediaFormatEnd 0x50ceba28), getMediaProgress (entered by calls; api_media 0x503f093a's percent of
        // the file layer's progress words 0x62ae4cd4 / 0x62ae4cd8). executeMediaFormatStart calls api_media's
        // format 0x503f0820 (API 0xe0005) with the media: for media 0 or 1 it posts FILECLBK {reply queue (the API's,
        // the halfword 0x600431d0; X: 6), token, 0x34, block} (0x503f08fb) and returns the token (X: 0xf00a0000); the
        // file module's progress events 0x04020011 (0x508902cd) and its reply {u16 status, token, block} to the API
        // queue (0x508a4bd5, X) follow. At the end (rcvReqFncMediaCtrlStartComplete 0x50cec0ff, status 0): for each
        // slot whose media status (api 0x503f0bd7) has bit 0 clear and whose mount state (0x50aca51d) is mounted it
        // sets 15261 + slot to 1 (0x50ab4f75; 0x50cec212..0x50cec25e), sends 1513 {CBC, 3, 100, 0} (0x50cec2e3) and
        // 697 {1, media} (0x50cec334), stores kind 72 and result 0, and for the format starts a request whose
        // completion (cbMediaCtrlResult 0x50ceb6c1) sends 1514 {CBC, 72, 0, 0} (0x50ceb71e); each progress event
        // sends 1513 {CBC, 3, percent, 0} (0x50cebeb4). An error status ends in kinds 70 / 71 / 118 (0x50cec268..)
        // erase_all: the command the playback menu's Erase All sends (X: its Erase and Yes send command 3, media 0;
        // the start table's command 3 is executeEraseAllStart 0x50cebba1, getMediaProgress and executeEraseAllEnd
        // 0x50cebc19, X; getMediaCtrlCBC gives 54; the same command from E146's, E147's and E148's menus, X; docs/hle-gaps/4.8.md
        // 4.8.15). unlock_all and rating_erase (docs/hle-gaps/4.8.md 4.8.16): the commands Reset All Images' Reset Protect
        // and Erase All's Save send (X, E143: 5 and 6, media 0; the start table's executeUnlockAllStart 0x50cebc59 and
        // executeRatingExclusiveEraseAllStart 0x50cebd29). wifi: what executeUnlockAllStart calls before the picture
        // file API's unlock all, CapWif_WifiRemoteTake's instance getter 0x50bd6bb9 (the singleton 0x60362b64, made
        // at the first call) and its Wifi_Notify_Callback 0x50bd8f5e with the event 0x041b0055 (d1 0, a1 0, a0 the
        // instance; 0x50cebc9d..0x50cebcad, D; the same three calls on E146, E147 and E148, D)
        // copy_all: the start table's command 2 (executeCopyAllStart 0x50ceba68, getCopyAllProgress 0x50cebaf6,
        // executeCopyAllEnd 0x50cebb61; getMediaCtrlCBC gives 56; docs/hle-gaps/4.8.md 4.8.21). The start registers for
        // 0x04020011 as the format's, keeps the count of the record's media (+2) at the record's +20 (api 0x503fdc1d,
        // API 0x70011: the DCF count of the drive, 0x50874b39) and calls the picture file API's copy all
        // (0x503fd811, API 0x7000e) with d0 the record's +2 and d1 its +4: both below 2, it posts FILECLBK code 38
        // with the block's +2 and +28 the two drives and returns the token (0x503fd935..0x503fd96c). The progress is
        // the copied of the total (0x5041899b, getCopyAllProgress). The end check (0x50cec5d1) answers 0xf0000024 for
        // command 2 where the +2 media's count is still the start's (D)
        ctrl: { request: 1511, cmd: 32, media: 34, option: 36, format: 1, erase_all: 3, unlock_all: 5, rating_erase: 6,
          wifi: { instance: 0x50BD6BB9, notify: 0x50BD8F5E, event: 0x041B0055 }, cbc: 0x50CEBEEA, progress: 0x50CEB96C,
          api: 0x503F0820, reply_queue: 0x600431D0, progress_event: 0x04020011, kinds: { progress: 3, done: 72 },
          status: 0x503F0BD7, flag: [0x50AB4F75, 15261],
          copy_all: 2, copy: { api: 0x503FD811, count: 0x503FDC1D, progress: 0x50CEBAF6, no_copy: 0xF0000024 } },
        // The HLS mount state words, by media kind (getter 0x50aca51d, setter 0x50aca6b1(kind d0, a0 -> value)):
        // CapMed_MediaManager's unmountPreprocess (0x50bb8292) sets 0 (0x50bb8288), S-CARD's start value is 8.
        // CapMed's notifications to the application's media control (event 711 through the reception's slot 2):
        // {kind, flag, 0} at a card's change (0x50bb8a1b), {kind, 1, 2} at the REC mount's end (notifyRecMountEnd,
        // 0x50bb8de9), {kind, 1, 4} (0x50bb8d55), {kind, 1, 8} at mountProcEnd (0x50bb8c6c). The reactive's 711
        // handler (0x50acaeb5) posts the application's 29 (with the card switch's EV, 0x50424f9a) for a change with
        // the flag 1, 30 for one with 0, 193 / 194 / 195 for the states 2 / 4 / 8 (X: 29, 193, 30)
        mount: { get: 0x50ACA51D, set: 0x50ACA6B1, unmounted: 0, mounted: 8, rec_end: 2, end: 8 },
        // The card slots: the media kind, and the card switch UI_IN decodes (port 1 byte 1 bits 0 and 1; the level
        // getter 0x5014c015). The file layer registers its callback for both codes with UI_IN at its init
        // (0x50877e75..0x50877e92, 0x5014c420(code, 3, fn); the callback 0x5087ace0 / 0x5087acec -> 0x5087bb09 marks
        // the slot's card as changed, X: it runs at each toggle) and logsec waits 740 ms before a mount's sdmem
        // command 2 when UI_IN's last code is the slot's (0x508ac202). Level 0 is a card in the slot (I: the start
        // the lab's card mounts at, round 1, has 0; 0x501ea9f1 clears a bit when the level is not 0)
        // UI_IN publishes a switch's change as the module event 0x02020000 | code (X: 0x02021506 at each toggle,
        // from 0x5014c417) through the module event post 0x50025095, which the file layer's progress uses too
        slots: [{ kind: 4, switch: 0x1506 }, { kind: 8, switch: 0x1518 }],
        switch_level: 0x5014C015, switch_event: 0x02020000, publish: 0x50025095,
      },
    },
    // Subject detection's frames on the display (src/lab/subject.mjs S-SUBJECT; docs/om1-subject-spec.md 4.3 and 5.1).
    // D unless tagged. setting: the subject-detection setting, the data object 0x1e71 (settings id 1682, six values,
    // default 0), which TAKE reads through the property read 0x500417da(0x1e71, 0, 0) (0x5039ac95..9b, 0x5039bb03..08,
    // 0x506d8011..17) into its context +206 and hands to take_mov (0x503a4882 -> 0x62a411a3 -> mdet_dl_change_mode
    // 0x5080a79a, 0x503a48ac..ce); its value is MDET's kind, whose names are at 0x50338100 (0 OFF, 1 MOTOR_SPORTS,
    // 2 AIRPLANE, 3 TRAIN, 4 BIRD, 5 ANIMAL; 0x50812dc9 maps 1..5 to the learning items). table: MDET's frame table, as
    // its writer 0x5082ac64..0x5082af98 fills it and its getter 0x5083a299 (trace id 227) copies it: main {flag, the
    // record}, subject 0's box (0xa33790b2..b8, or the centre and size at 0xa3379060..66), written only while the byte
    // 0xa337f082 is 1 (0x5082acb3, 0x5082ad02..0x5082ae76; LAF's frame trace sets it, spec 5.6 U9); part {flag,
    // record}, a box at 0xa33790f2..f8 taken in the same state when 0xa337811b is 1 (0x5082ae7d..0x5082af1a); count
    // and list, the
    // subjects' boxes (0xa33790b2 + 8 n, valid at 0xa337d53c + n; n from 0, or from 1 in that state, up to 8 records,
    // 0x5082af23..0x5082af98). The writer that runs in the lab is another, mdet.table_writer, which writes the main and
    // part flags 0 and the list alone. A record is 16 bytes (size), four corners (x, y) as halfwords, top left, top
    // right, bottom left, bottom right (the writer's order; FACE's 0x50523fe3 takes x0, y0, x1 and the third corner's y for the centre,
    // width and height). active: the byte 0x50839ed0 returns, which the getter requires
    // (else no frames) and the writer requires before it posts UP_FACE (0x5082af9a..0x5082afee). aspect: the pair of
    // bytes the getter maps to the frame's aspect code (0x5083a368..0x5083a3f8; all zero: no frames): code -> pair
    // below. up_face: the frame plane's UP_FACE (flag 1 to DISP_FRAME when the frame mode has bit 1, 0x50025747).
    // DISP_FRAME's side (S-DISPFRAME runs it): draw_face 0x5100d751 asks FACE's 0x5052202c for an 88-byte record, which
    // takes MDET's table through the getter unless FACE's own mode byte 0xa32f3e06 is 1, and draws only when its
    // aspect code equals the one DISP_FRAME computes for the frame (0x5100d469: the still aspect, object 0x3081 /
    // settings id 269, or the movie's; aspect_code); 0x5100dfef turns the list into frames of kind 1 colour 3, the
    // main record into kind 7 colour 4 and the part into kind 8 colour 4 when the mode has bit 0x10. The frames' plane
    // coordinates come from a 24-byte transform {width, height, x num, x den, y num, y den, x offset, y offset, clip x0,
    // y0, x1, y1} (0x500259bd), picked from the table 0x60365754 (a pointer per output, 0x500258e8(state, object 0x8971,
    // 0x500258d4()) the index; 0x5100d77d..0x5100d7a5) and the aspect (0x50025931(code) the row)
    subject: {
      setting: 0x1E71, prop_read: 0x500417DA,
      table: { main: [0xA337EFA1, 0xA337EFA2], part: [0xA337EFB2, 0xA337EFB4], count: 0xA337EFC4, list: 0xA337EFC6, max: 8, size: 16 },
      active: 0xA337F084, aspect: [0xA3378119, 0xA337811A],
      aspect_pairs: { 1: [4, 3], 2: [3, 2], 3: [16, 9], 4: [6, 6], 9: [3, 4], 10: [17, 9] },
      up_face: 0x50025747,
      face_mode: 0xA32F3E06,
      aspect_code: 0x5100D469, state: 0x5100DFBC,
      transform: { table: 0x60365754, index: 0x500258E8, object: [0x8971, 0x62F4FE68], device: 0x500258D4, row: 0x50025931 },
    },
    // CPU 3's MDET_DL run on the lab CPU with the DML engine's model (src/lab/mdet.mjs S-MDETDL, S-TAKEMDET,
    // S-LEARNDATA; src/dev/dml.mjs S-DML; docs/om1-subject-spec.md 2.1, 4.1, 5.2, 5.3). D unless tagged.
    // api: the CPU 0 calls TAKE and take_mov make (trace ids 588, 589, 590, 592): mdet_dl_start(kind) and
    // mdet_dl_change_mode(kind) accept 1..5 (0x5080a62f, 0x5080a7e6); start waits for the CPU 0 flag (0x60043184)
    // bit 8 without timeout (0x5080a658..0x5080a66a), end for (0x60043186) bit 16; offer(record) posts the record
    // whose +4 is the YC buffer's id (locked first through yc.lock, 0x5080a9cb), +6 / +8 the YC frame's width and
    // height, +13 the movie flag, +32 the digital zoom in percent (calc_disp_area_lv 0x508130d0 hands it to
    // 0x50813294, which returns at once for 100 and divides by it otherwise), +34 the aspect code (take_mov's packer
    // 0x503a4e2d..0x503a4ee5: +32 is its buffer descriptor's halfword +14; the posted copy starts 12 bytes on, so
    // these are the spec's +16, +18, +20, +25, +44, +46). post: the poster 0x5080ad65 they all call
    // copies the request into MDET's slot (0xa3375b98, its kind byte the slot's busy mark) and posts fn with the slot
    // to CPU 3 (sys_callrequest 0x50035afd(3, ...) at 0x5080aed5, ring [3][0]); done, its return path after it
    // restores the interrupt mask (0x5080aede); busy, the branch it takes when the slot is still busy, which arms a
    // 50 ms software timer to post later (0x5080ade0..0x5080adfa, 0x5080af28, 0x5080b017). fn (0x5080b987, run by
    // CPU 3's IRQ 324 drainer) runs MDET's lazy init 0x5080b1c6 (dl_init_boot: the DML driver's init 0x507f906b,
    // which attaches IRQ 285, the request image at 0xa3375c78, dl_prm_init; once, by the magic 0x20202022 at
    // 0xa3376c68), queues the slot (0x50817244), sets REQ's flag bit 1 and clears the slot's mark.
    // tasks: CPU 3's MDET_DL_REQ (0x3004; entry 0x5080bae8: its flag (0x600436d0) bit 1, then each queued request
    // by kind: 1 START 0x5080bc34, 2 END 0x5080bd49, 3 CHANGE_MODE 0x5080be27, 4 NOTIFY_START_STILL, 5 OFFER_YC_DATA
    // 0x5080c033, 6 NOTIFY_1ST_AFL) and MDET_DL_LDL (0x3005; entry 0x5080c8a1: its flag (0x600436d2) bit 2, then the
    // learning data of the kind START or CHANGE_MODE stored at 0xa3375c74 when it is not the one loaded at
    // 0xa3375c75, through learning_data_load 0x5080c9b4; it waits for (0x600436d4) bit 4 first while the DML runs).
    // dml_done: the flag word (0x600436d6) and bit 4 that dml_start_callback 0x50812052 sets (0x508120c5), on which
    // the offer's handler waits without timeout after dml_start (0x5080c20d..0x5080c224). The four flag words hold
    // 0x3003..0x3006, CPU 3 objects (the id's bits 12..13, which the kernel's object calls compare with the calling
    // task's, 0x5002cfb0). deferred: the deferred-call IRQ through whose ring dml_start reaches the driver's start
    // (0x507f9099 -> 0x500503d4, IRQ 53's post, src/dev/dpc.mjs; the run 0x507f90c1 -> 0x507f69cb). dml: the IRQ 285
    // handler the driver's init attaches (0x507f68a8) and the completion callback it calls (the request image's +36,
    // 0x60833072 in the ROM copy at 0x609e9bf8), observed by the lab
    // learning: learning_data_load's read of item kind - 1 of group 0x800f to 0x9511ca00 through the resource reader
    // 0x501a921f(group d0, item d1, destination a0, a1 0, size 0 on the stack: the item's length), which returns in a0
    // the record {address, size} learning_data_load checks for 0 (0x5080ca1c..0x5080ca62); size: each item's length
    // (spec 3.2, X: the 0106 block's directory). yc: the YC buffer manager's lock (from the CPU 0 offer), address (d0,
    // read twice by dml_set_control_reg for the Y and C planes, 0x5080cd6d, 0x5080cd81) and release (from the offer's
    // handler, which wants 0) of a buffer id (0x50534d3f, 0x50534dd1, 0x50534bbd). result: set_subject_detect_result's
    // word and 8 records of 32 bytes (0x50816d37: +0 sbj_kind, +2 the body {cx, cy, w, h, rel, dtct}, +12 part 1,
    // +22 part 2), which offer_yc_data hands to LAF (0x50839ede) at the end of each offer. LAF's start and end, which
    // START, CHANGE_MODE and END call (0x50839498 -> 0x508395ce, 0x50839533 -> 0x508397d2), write subject.active (1 at
    // 0x50839766, 0 at 0x508398c8), and LAF's setter refuses an offer's result while it is 0 (0x50839f29..0x50839f5b).
    // LAF's setter also writes the getter's aspect pair (subject.aspect) from its copy of the offer
    // (0x5083998d..0x508399a0 copies 0xa337b4e4.. to 0xa337b5f4..): the byte 0xa337b702 (X: the offer record's aspect
    // code) mapped 1 -> (4, 3), 2 -> (3, 2), 3 -> (16, 9), 4 -> (6, 6), 9 -> (3, 4), 10 -> (17, 9), anything else
    // logged and (4, 3) (0x50839cb8..0x50839d34), then, unless the bytes 0xa337f087 and 0xa337d948 pick the other
    // branch (0x50839d79..0x50839da4, which calls 0x506e6ac8 instead; not met in the lab), runs table_writer, a frame
    // table writer of its own (0x5083a761, entered by call at 0x5083a766 from 0x50839db5: mdet_laf_calc_not_tr_dl
    // 0x50837b05, then the main and part flags 0, the count 0 and a list record per valid box, 0xa33790b2 + 8 n while
    // 0xa337d53c + n is 1, 0x5083a843..0x5083a90c), and posts UP_FACE (0x50839dba). The other writer,
    // 0x5082ac64..0x5082af98 (spec 5.1), did not run in the lab's sessions (X: its count stores 0x5082af2a and
    // 0x5082af55 never executed while the table held the rider)
    // MDET's event tasks and LAF's main subject (docs/om1-subject-spec.md 5.7; D unless tagged). tasks 3 and 4:
    // MDET_E_SEND_CPU3 (0x3007's task, entry 0x50800fe2) waits on its flag (0x600436d8) = 0x3007 for 0xfe77003e (OR,
    // no timeout) and turns each bit into an event it sends with mdet_laf_q_send 0x5080362d (or mdet_iauto_q_send) to
    // MDET_CALC_MAIN_CPU3's queue (0x600436f8) = 0x3005, a 16-byte message {.., .., event, argument} (0x50801384:
    // OlyQeWr, timeout -1); MDET_CALC_MAIN_CPU3 (entry 0x50800b03) reads it (OlyQeRd, timeout -1) and dispatches the
    // event less 0x10000000 through its table 0x609d9b54 (event & 31 the slot): e.g. 0x30000008, the end frame, to
    // mdet_laf_end_frame_calc_cpu_func 0x50825b54 (trace id 242), which runs mdet_laf_exec_trace 0x50825ceb (96),
    // which with a candidate runs mdet_laf_dl_internal_start (0x50835002, sets 0xa337f082 = 1) and then
    // mdet_laf_calc_offer_data 0x50829b5e (laf.observe). events: LAF's event setters, which mdet_set_event_* posts to
    // CPU 3 through 0x508017b4(3, setter, argument) (always sys_callrequest) and which name the flag's bits: the eleven
    // functions 0x508017b4's name table lists (0x50801800..0x508018b9), and mdet_laf_ems2_img_info_clear_delayint
    // 0x508251d2, which its wrapper calls directly when (0x8050) is 3 and posts otherwise (0x50825324..0x5082538f).
    // laf: the AF area {x0, y0, x1, y1} LAF's candidate test uses (copied from the record CPU 3's FCS call 0x508c00a3
    // fills, spec 5.6 U9), the candidate bytes of LAF's eight subjects, the tracking status (written by
    // mdet_laf_dl_set_tracking_status_force 0x506e6bc6), its copy the status callback keeps, and the main-record state.
    // status_cb: TAKE's start registers TAKE's callback take through mdet_laf_dl_set_status_change_callback set
    // (trace id 21; 0x506d8103..0x506d8109), which fills the record 0xa33458cc {0,
    // mdet_laf_dl_status_change_callback_exec 0x50802700, 0, (0x8050)} and record 0xa33458dc (take's run-time address;
    // X: so on the native route before any MDET request, docs/hle-gaps/4.1.md 4.1.32); the status callback posts that
    // record (0x508026a1 -> 0x50801a5b: a deferred call of +4 on the record's core, else a post to it), and take
    // (0x506d98ed) posts TAKE's message 81 to its queue 0x5e once until TAKE's handler clears 0xa32df204
    // (0x506d98f0..0x506d9934). take (docs/om1-subject-spec.md 5.9): that message {0, 0, 81, handler} (posted, the
    // guard byte; queue, the word holding TAKE's queue id), whose handler 0x506d993e clears posted (0x506d9966) and
    // rebuilds TAKE's live-view mode (0x5039c864 -> 0x5039bb7e -> 0x5039c2bc), handing take_mov the bits of mask 0x7f8
    // through its mode setter mode_set (0x503a47ae: new = (old & ~mask) | (value & mask), then 0x503a43c9). Of those,
    // the tracking sources' bits come from the answer of 0x506da448 (the AF library's tracking 1, 2, 3 through
    // 0x506eab07, else FACE's 0x505221aa, else mdet_laf_dl_tracking_status 0x506e698e, i.e. 0xa337f085): sources[0]
    // 0x506d9101(ctx) maps 1, 2, 4, 5 to 0x10, 0x100, 0x200, 0x400 (0 while ctx bit 0x40000) and sources[1] 0x506d913b
    // maps 3 to 0x40; mask is theirs. 0x506d9c04 turns TAKE's 0x10 / 0x100 / 0x200 / 0x400 into take_mov's LAF mode
    // bits 0x2 / 0x4 / 0x8 / 0x10 (laf_mode, 0x62a41180), whose rise makes TAKE_MOV's start 0x506da276 call
    // mdet_laf_start and whose fall makes 0x503a42e5 call mdet_laf_end. lv_kind: the getter (0x62a3f228) the mode
    // setter's other argument comes from at TAKE's live-view start (0x506d895a; I for the rebuild's). laf_wait: the CPU
    // 0 flag word mdet_laf_end 0x50802347 clears, posts LAF's end request against and waits on for bit 4 (OR, 50 ms; a
    // timeout logs 0x310b000a), which LAF's end on CPU 3 sets. laf_sources: those four bits. fcs: the AF library's init
    // 0x508bede6 (from the boot chain at 0x501e9533) steps H-FCSAF runs: 0x509748d7 sets the rebuild flag 0xa33d8bea,
    // 0x508c70c0 copies the AF target record target (0xa33b015c, through 0x508c33c0 -> 0x508c51fa), which 0x5097500a
    // builds from the objects 0x88b2 (point, row * 39 + column; 526 the centre), 0x84d1 (mode), 0x9a41, 0x1dd1 (height,
    // width), 0x1df1, 0x1e01; 0x5099cbd9 points 0xa33d9518 / 0xa33d951c at 0xa33d8c5c and 0xa33d9520 at 0xa33d8c80
    // and resets them. 0x5099d7d5 then makes the AF area from the target: grid columns c - w / 2 - 1 .. c + w / 2 + 2,
    // rows r - h / 2 - 1 .. r + h / 2 + 2, through the tables 0x60a63a48 (x) and 0x60a63ae8 (y) into +24..+30
    // LAF's PDT and TRC sides (docs/om1-subject-spec.md 5.8; D unless tagged). tasks 5 and 6: MDET_PDT_CPU3 (0x300a,
    // entry 0x50842033) waits through mdet_ev_wait 0x50855345 on (0x600436dc) bit 1 and reads its queue
    // (mdet_util_q_read 0x508559fb) by kind: 1 pdt_start 0x508422b4, 2 pdt_set_info 0x50842392, 3 pdt_end 0x50842993;
    // MDET_TRC_CPU3 (0x300b, entry 0x50848822) on (0x600436e2) bit 0x100: 1 trc_start 0x50848a47, 2 tracking_color
    // 0x50848b5b, 3 judge_color 0x508490f3, 4 trc_end 0x50849530; core3: their code runs with the core register at 3
    // (their queues' check 0x50855ce5 refuses another core). posts: pdt_request 0x50841d6a and trc_request 0x5084854d
    // copy a request to 0xa3380224 / 0xa338b114 and post their dispatch to CPU 3 (sys_callrequest), which queues it
    // (mdet_util_q_write 0x508557c5) and sets the task's flag. init: the boot chain's steps after the DML driver's
    // (0x501e9720..0x501e972e): mdet_util_q_init 0x50855239 (MDET's two queue records, 72 bytes from ROM 0x609ef4d8 to
    // 0xa338b8a4), pdt_drv_if_init 0x507f9c18 (pdt_drv_init: IRQ 279 attached on CPU 3 through 0x50053fcd with handler
    // 0x507f9b4d, then open and close) and trc_drv_if_init 0x507fbdd9 (IRQ 278, handler 0x507fbd0e); the step's MDET
    // logger init 0x5080445f is left out. cpu3_deferred: CPU 3's deferred-call ring (the post 0x500503d4 picks it by
    // the core register; its write and read indexes at +0x180 / +0x184, the runner 0x5005062d), cpu3_handlers: CPU 3's
    // IRQ handler table (ATTACH 0x5002e84e stores core 3's handlers there; core 0's at 0xa32600c0)
    // movie: on, whether the camera is at its movie position, as DISP_FRAME's aspect code asks it first (0x5100d469);
    // fcs, the flag the FCS call 0x508c0139 leaves for the offer's handler, which drops an offer whose record's movie
    // flag is another (0x5080c304..0x5080c326; docs/hle-gaps/4.6.md 4.6.42)
    // kinds: the last kind start takes. record.tail: what a longer record holds past these fields (E146, E147:
    // src/fw/facts.mjs mdetFacts)
    mdet: {
      kinds: 5,
      api: { start: 0x5080A5E2, end: 0x5080A6DC, change_mode: 0x5080A79A, offer: 0x5080A912 },
      record: { size: 96, buff_id: 4, w: 6, h: 8, movie: 13, zoom: 32, aspect: 34, tail: [] },
      movie: { on: 0x506E6475, fcs: 0xA3376B54 },
      post: { done: 0x5080AEE5, busy: 0x5080ADE0, fn: 0x5080B987, slot: 0xA3375B98 },
      tasks: [{ name: 'MDET_DL_REQ', entry: 0x5080BAE8, flag: 0x600436D0, bit: 1 },
        { name: 'MDET_DL_LDL', entry: 0x5080C8A1, flag: 0x600436D2, bit: 2 },
        { name: 'MDET_E_SEND_CPU3', entry: 0x50800FE2, flag: 0x600436D8, bit: 0xFE77003E },
        { name: 'MDET_CALC_MAIN_CPU3', entry: 0x50800B03, queue: 0x600436F8 },
        { name: 'MDET_PDT_CPU3', entry: 0x50842033, flag: 0x600436DC, bit: 0x1, core3: true },
        { name: 'MDET_TRC_CPU3', entry: 0x50848822, flag: 0x600436E2, bit: 0x100, core3: true }],
      flags: [0x600436D0, 0x600436D2, 0x600436D4, 0x600436D6, 0x600436D8, 0x600436DC, 0x600436E2, 0x600436E8],
      nested_wait: 0x600436E8,
      queue_message: 16,
      events: { laf_init: 0x50802B6D, laf_start: 0x50802C2D, laf_start_request: 0x50802CED, laf_end: 0x50802DA5,
        laf_end_request: 0x50802E65, laf_end_frame: 0x50802F1D, laf_moving_object_detect: 0x50802FDD,
        laf_chase_object_trc_e1: 0x5080309D, laf_end_wait_clear: 0x508033F5, laf_start_still: 0x508034AD,
        laf_end_still: 0x5080356D, ems2_info_clear: 0x508251D2 },
      posts: { pdt_dispatch: 0x50841EDD, trc_dispatch: 0x508486C6 },
      init: [0x50855239, 0x507F9C18, 0x507FBDD9],
      cpu3_deferred: 0xA32C125C, cpu3_handlers: 0xA3261170,
      laf: { observe: { end_frame_calc: 0x50825B54, exec_trace: 0x50825CEB, internal_start: 0x50835002,
        offer_data: 0x50829B5E },
        area: 0xA337F050, candidates: 0xA337D948, tracking: 0xA337F085, tracking_seen: 0xA337F087,
        main_state: 0xA337F082 },
      status_cb: { set: 0x506E68B4, take: 0x506D98ED, record: 0xA33458DC },
      take: { posted: 0xA32DF204, queue: 0x60043280, message: 81, handler: 0x506D993E, ctx: 0x62A3F148,
        sources: [0x506D9101, 0x506D913B], mask: 0x750, laf_sources: 0x710, lv_kind: 0x506D93D0, mode_set: 0x503A47AE, laf_mode: 0x62A41180,
        laf_wait: 0x600430C4 },
      fcs: { init: [0x509748D7, 0x508C70C0, 0x5099CBD9], target: 0xA33B015C },
      dml_done: [0x600436D6, 4], deferred: 53,
      dml: { irq_handler: 0x507F6ABD, callback: 0x50812052 },
      learning: { read: 0x501A921F, group: 0x800F, dest: 0x9511CA00, size: 0x8F3000 },
      yc: { lock: 0x50534D3F, address: 0x50534DD1, release: 0x50534BBD },
      result: { word: 0xA3376B58, records: 0xA3376B5C, count: 8, size: 32, body: 2, parts: [12, 22] },
      table_writer: 0x5083A766,
    },
  },
  E146: {
    name: 'OM-1 II', bin: 'OLY_E_146_1300_0000_0000.BIN', version: '1.3', res_block: 'blk02000000.OE.0101.bin', checked: true,
    rom_len: 33554368, rom_sha256: '125c9ff8f43396f48f55b9b3a62279a9fea29623038e02cb4b397f6a76c7c95c',
    // the reset head's jump into the run-time copy at 0x50000082: mov 0x600210c5,a0; jmp (a0) (D)
    image_base: 0x60021020,
    res_len: 10176992, res_sha256: 'b05dac40db4a90d93476a46a705611f4653cfde224befd3bdbd46427d4c41a6b',
    panels: { tft: [900, 600], evf: [1600, 1200] },
    // E143's board; the compositor leaves the register blocks VSC_UNAPPLIED unapplied, as on E147 (I: which of them
    // E146's firmware writes was not read). The play banks (src/fw/board.mjs play_banks): MM's bank 0x5a at 0xc917e480
    // (0x505116aa..0x505116bf) and bank 0x22 at 0xd2b44480 (0x505110a5..0x505110ba), the sizes and counts E143's (D)
    // gio_keys: UI_IN's GIO key pins, E143's eight (pin words, interrupt records, IRQs and bits): E146's pin table
    // 0x60026000 (the class-0 pin read 0x50002a36), slot table 0x60026790 and records 0x600268fc (the port's places of
    // E143's; each record's +0 is the pin's word) hold E143's values for them (D, emu/test/test_giokeys.mjs units)
    // work_pool: the pool of REC's work buffers (its construction's words, 0x50512f29 and 0x50512f2f, D);
    // still_pool: the image library's pictures between a still's requests (0x505132ad, D);
    // hires_pool: that of a High Res Shot's composition (0x50513138 and 0x5051313e, D);
    // gnd_pool: that of Live GND's two frames after the noise reduction (0x50512fe8 and 0x50512fee, D);
    // noise_pool: the noise reduction's work buffer between two passes (0x50521cba and 0x50521cb3, D)
    board: { family: 'E143', vsc: { unapplied: VSC_UNAPPLIED }, play_banks: [0xC917E480, 0xD2B44480 + 4 * 0x99C6000],
      work_pool: [0x47FD8000, 0x47FD8000 + 0x2DFE3400], still_pool: [0x832F1080, 0x832F1080 + 0x19C2000], gio_keys: GIO_KEYS_E143,
      hires_pool: [0x08000000, 0x08000000 + 0x6E000000], gnd_pool: [0x75FBB400, 0x75FBB400 + 0x4000000],
      noise_pool: [0x79FBB400, 0x79FBB400 + 0x7FFB000] },
    vsc_extra: [0x6800, 0x1400],
    // the touch panel runs (no touch: false) since 2026-11-14, as E147's: E143's driver and controller with a close
    // that waits for the touch task before its release (0x501ea754: OlyEvSt of pattern 4 on its flag at 0x501ea77d,
    // OlySmWt without timeout at 0x501ea78d on the semaphore the task signals at 0x501ea64a; the task's wait has mask
    // 15 at 0x501ea480) and the wake's 1 ms sleep (0x501eaa94, OlyTaSS at 0x501eaacd), D; X: test/test_touch.mjs,
    // test/test_dispswitch.mjs. The sleep is read by rule (src/fw/facts.mjs touchWake: src/lab/play.mjs chain_sleeps)
    // SERV_MAIN, the AF module's event service (src/lab/play.mjs H-SERVSTART; docs/hle-gaps/4.3.md 4.3.42; D): E143's
    // init and task (0x509b2281, 0x509b229f) instruction for instruction at 0x509cab41 and 0x509cab5f (its flag the
    // halfword 0x600431f6, its event and command queues 0x600433e2 and 0x600433e4, the subscriber count the byte
    // 0x62b4a484); the boot calls the init after its checkpoint "3_e" (0x501f00a1) and starts the task whose id is the
    // halfword 0x60042d94 (0x501f00a8..0x501f00af). The post 0x509cacd5 is called only by the AF module's event post
    // (0x5041b98b), the command post 0x509cad1e only by the adjustment module's subscription (0x5181a720)
    serv_main: { init: 0x509CAB41, task: 0x509CAB5F },
    // UI_OUT, the lamps' and the operation sounds' module (src/lab/play.mjs H-UIOUTSTART; docs/hle-gaps/4.5.md 4.5.6):
    // E143's, its init 0x5015324a and its task 0x501532cd (39)
    ui_out: true,
    g4set: G4SET_UNCHECKED,
    // the lens on the mount natively, the default (src/lab/lens.mjs; docs/hle-gaps/4.4.md 4.4.3): its driver is E143's
    // but for addresses, the debug log's line numbers and the order of a few instructions (X: its serial layer, init
    // chain, power-on and detect paths and frame table compared with E143's instruction for instruction), the addresses
    // read by src/fw/facts.mjs lensDriver; its start sends E143's 15 frames (X)
    lens_native: true,
    // The resource tables natively, as E143's (src/lab/resnand.mjs H-RESINIT, S-RESNAND; docs/hle-gaps/4.5.md 4.5, D unless
    // tagged): USTART_L's loader 0x501ada65 (its call 0x500242b5, before the lens data cache load 0x500242eb), res_size
    // 0x501ae532 and res_read 0x501adfe4 (USTART_L's sound 0 at 0x500243ef / 0x50024407, into 0xa4000000), the NAND
    // erase operation 0x10300 (the type-2 write path's, 0x501ae83b); the sound area: load, the loader's first read
    // (0x501ada85: 0x4e3e0000, E143's 0x4e420000; the loader's tables and its eleven sub-indexes, src/fw/facts.mjs
    // resTables); guard, the flash access guard 0x50000735's window for it (0x4e3e0000..0x4e420000, the window below
    // E143's); end, the guard's next window, the RAM log at 0x4e820000 as E143's (the area's real extent is I);
    // extract_sha256: src/fw/nand.mjs nandExtract over this .BIN (568 spans, 8,964,018 bytes, X)
    res_nand: {
      loader: 0x501ADA65, size: 0x501AE532, read: 0x501ADFE4, slot: 0xA4000000, erase: 0x10300,
      sound: { load: 0x4E3E0000, guard: [0x4E3E0000, 0x4E420000], end: 0x4E820000 },
      extract_sha256: '8f5a7c811844d8e2abf090b83ebae3365ae2f659fa9d62353d7433f2aa6eb196',
      learning_sha256: LEARNING_SHA256,
    },
    // the SCPU's block at file offset 0x0e520000, byte-identical to E143's (docs/om1-scpu-spec.md section 2; D: the same
    // sha256), so E143's pins and gate
    scpu_lle: {
      block: 'blk0e520000.OE.0107.bin', sha256: '2d930ac588014c250391d6af3a49fe7372852fc5eafbac5d2ac73df04be94807',
      pins: { request: 'PB12', ready: 'PC3', message: 'PC2', wake: 'PA0' }, gate: 0x20008390,
    },
    // the SCPU's backed-up words the firmware writes and reads, [index, byte], and its writes without data or an
    // answer (src/lab/scpudev.mjs S-SCPUDEV; E143's [2, 0] and none): the time-zone record's write and read wrappers
    // at 0x5005c164 and 0x5005c171 pass index 2, byte 0 (D); port_scan: UI_IN's port-scan request 0x5005edec and the
    // inbound 0x08 handler 0x5005eec0 are E143's 0x5005d36a and 0x5005d43e instruction for instruction (D;
    // src/lab/play.mjs H-UIINSCAN)
    scpu: { words: [[2, 0]], quiet: [], port_scan: true },
    // as E143's (D): the SCPU init 0x5004f6d7 attaches 0x5004fc7f at level 5 (0x5004f910..1b); UI_IN's port init
    // registers 0x50152295 (0x5015226f..75); its start stage calls 0x5015227f (0x5014fd27)
    scpu_port: { irq: [0x5004FC7F, 5], register: 0x5004F953, callback: 0x50152295, old_state: 0x5015227F },
    // E143's (D: bin/xto.mjs pairs each, 0x1a82 on, and the bring-up checks their bytes, docs/hle-gaps/4.7.md 4.7.31):
    // 0x5005966e registers 0x50059689 (0x6007a6a9) through 0x5004f953; the set-up's loads at 0x5005864f and 0x5005865b
    // (description 0x6011d1c0, map 0x6011cfc8), state 1's row for event 4 the handler 0x5005804e
    // (H-IOEXPTASK) the init 0x50057892 and the task entry 0x500577ce, E143's 0x1a82 on (bin/xto.mjs, D)
    ioexp_irq: { register_at: 0x5005966E, callback: 0x50059689, state_desc: 0x5005864F, state_map: 0x5005865B, init: 0x50057892, task: 0x500577CE },
    // UI_IN's module init 0x5014fcf2 is E143's with its calls moved (D, docs/hle-gaps/4.7.md 4.7.23): it clears
    // 0xa32dab3c and 0xa32daba4 and calls the ring init 0x501508c0, the key step 0x5015210c (variant word 0xa32dab38;
    // its key table list 0x6034faac[0] = 0x60238dd0, E143's twelve codes, 0x000c at factor 1), the A/D channel open
    // 0x50150b61 (E143's 0x5014ce00 instruction for instruction but for addresses: one channel, 12; H-ADINIT runs here),
    // 0x501511ff (group 4's image and old state), the port scan 0x5005edec, the key init 0x5015138f and 0x501516db,
    // then ret (0x5014fcf2..0x5014fd24). The SCPU init 0x5004f6d7 stores the wake factor halfword 0xa32bff5e (1 for
    // bit 0 of 0x98e00090 at 0x5004f85c, the store 0x5004f8bd), which 0x5004f94a returns. The key init 0x5015138f
    // is E143's 0x5014d62e instruction for instruction but for addresses (D, docs/hle-gaps/4.7.md 4.7.26): its list
    // 0x6034facc (loaded at 0x501513ae), whose variant-0 table 0x60238f0c names E143's sixteen pins (18, 47, 20, 48,
    // 49, 108, 25, 131 and the same eight IO expander pins), the old state 0xa32dadac, the pin read 0x50002980, whose
    // map 0x500029ae turns 131 into 164 on core 0 as E143's (the class-0 list 0x6034e048[0] = 0x6034df88, E143's
    // fifteen pairs); the board's gio_keys (above) are those pins. 0x501516db (ioexp_keys) is
    // E143's 0x5014d97a instruction for instruction but for addresses (group 3's image 0x629b3305 and old state
    // 0x629b3300, the expander's request 0x50057a0e and registration 0x500579f5, its callback 0x5015174b, run-time
    // 0x6017276b), as is the body expander's request 2 handler 0x50057ee4 (E143 0x50056462), docs/hle-gaps/4.7.md
    // 4.7.27. The A/D open's channel's threshold table is stored at 0x629b3260 (0x50150b7f)
    uiin_init: { init: 0x5014FCF2, left: [], wake: [0xA32BFF5E, 0x5004F94A], ad_errlog: [0x28001511, 0x50150B61],
      keys: [0x5015138F, 0x6034FACC, 0x500029AE], ad: [[12, 0x629B3260, 2]],
      ioexp_keys: 0x501516DB, start: [0x5014FD27, 0x50150C6B] },
    // the accelerometer: as E143's (D: the module init, ACC_MAIN, the probe, the sampler's completion, the copy, the
    // correction, the register API, PER_SLOPE and PER_ROTATE compare instruction for instruction with E143's but for
    // addresses; the gauge's getter calls the adjust state machine with a 72-byte frame, which has a seventh operation)
    acc_native: true,
    // as E143's: the constructor 0x511c00e5 clears 2344 bytes from +2160 of 3040 (0x511c00ce, the memset at 0x511c0148)
    // the card's file system natively (src/lab/storage.mjs; X: modelcheck's card), and its HLS side (src/lab/media.mjs;
    // docs/hle-gaps/4.8.md 4.8.7): E143's (its entry has the meaning of each field), each function paired by the map
    // (bin/xto.mjs) and compared with E143's instruction for instruction but for absolute addresses and source line
    // numbers (D): the reception's getter, slot 2 and the receive body, operator new, the event classes' ctors (697,
    // 711 and 696 as E143's; the senders allocate 44, 36 and 40 bytes), the media control's class ctor (0x50aca769),
    // getMediaCtrlCBC, getMediaProgress, executeMediaFormatStart (the progress event 0x04020011), api_media's format
    // and media status, the flag setter, the mount state getter and setter, UI_IN's level getter and the module event
    // post. Three ids differ: the media control request is TRA 1509 (its ctor's id; E143's 1511), the progress and
    // the result 1511 and 1512 (cbMediaCtrlResult 0x50cfbf3c, the progress send 0x50cfc6e5, the sender 0x50cfcb36 and
    // the reactive's state 6 0x50ad5b24 test them; E143's 1513 and 1514); the API's reply queue is the halfword
    // 0x6004320e (api_media's format reads it at 0x503ecb06; the map's data pairing, 0x60043200, is not it). errlog:
    // E143's movie time query's (MOVIE_TIME_ERRLOG), from the same time code conversion (E146 0x5043fa3d: E143's
    // 0x5044949b instruction for instruction but for the log's line number, X), on the shooting screen with either
    // lens (X)
    card_fs: {
      native: true,
      errlog: [MOVIE_TIME_ERRLOG, ALBUM_ERRLOG],
      // the second card slot at the forms the rule reads in its image (X: test_storage's --slot2 sessions)
      second_slot: true,
      hls: {
        reception: 0x50AC655A, sync_slot: 2, new: 0x50DACAF5,
        events: { result: [0x50AD32E7, 44], media: [0x50AD2FD2, 36], mount: [0x50AD324A, 40] },
        ids: { progress: 1511, result: 1512 },
        // rating_erase on E146 and E147 (docs/hle-gaps/4.8.md 4.8.16, 4.8.22): Erase All's Save sends command 6 there
        // too (X); refused until 2026-12-01 because the DCF edit's 64 KiB buffer (0xbc849400 on E146) lay past the
        // lab's 384 MiB DRAM. Since 2026-11-23 the E143 family's DRAM is 512 MiB (src/fw/facts.mjs mmDramSize), which
        // holds it, and the command runs natively (X, 2026-12-01: test_eraseall.mjs, a rated picture kept)
        // copy_all: E143's (docs/hle-gaps/4.8.md 4.8.27, D): the start table's command 2 is executeCopyAllStart
        // 0x50cfc2e3 and getCopyAllProgress 0x50cfc371 (their run-time addresses loaded by the table's fill,
        // 0x50cf466d and 0x50cf468e, where E143's loads its own); the start calls the count 0x503f9dc4 (API 0x70011)
        // and the picture file API's copy all 0x503f99b8 (API 0x7000e), each E143's instruction for instruction but
        // for call targets, branches and the reply queue 0x6004320e; the end check 0x50cfce4c loads 0xf0000024
        // (0x50cfce85)
        ctrl: { request: 1509, cmd: 32, media: 34, option: 36, format: 1, erase_all: 3, unlock_all: 5, rating_erase: 6,
          wifi: { instance: 0x50BE6384, notify: 0x50BE8650, event: 0x041B0055 }, cbc: 0x50CFC765, progress: 0x50CFC1E7,
          api: 0x503ECA4D, reply_queue: 0x6004320E, progress_event: 0x04020011, kinds: { progress: 3, done: 72 },
          status: 0x503ECE04, flag: [0x50ABEF30, 15261],
          copy_all: 2, copy: { api: 0x503F99B8, count: 0x503F9DC4, progress: 0x50CFC371, no_copy: 0xF0000024 } },
        mount: { get: 0x50AD4AF7, set: 0x50AD4C8B, unmounted: 0, mounted: 8, rec_end: 2, end: 8 },
        slots: [{ kind: 4, switch: 0x1506 }, { kind: 8, switch: 0x1518 }],
        switch_level: 0x5014FD76, switch_event: 0x02020000, publish: 0x50025160,
      },
    },
    // the power manager and the power-off natively, with E143's IO expanders (X: test_scpu's and test_scpum4's power
    // sessions; docs/hle-gaps/4.7.md 4.7.4)
    power_native: true,
    // REC_FILE and REC_IMAGE natively, at the addresses recFile and recImage read (X: test_storage's S2 file, its Exif
    // Model 'OM-1MarkII', made in REC_IMAGE's task 28 since 2026-11-10, docs/hle-gaps/4.3a.md 4.3.5)
    rec_native: true,
    // as E143's (D): the GIO init 0x50002a21 ends with 0x50002b5e (0x50002a2e), slots at 0xa32c1f74; the EDID state is
    // the word 0x62a67880 its getter 0x501d8647 reads. The hot-plug handler's work runs in the display init's HDMI task
    // 0x501dc568 (extra_tasks), not in task 16 as E143's
    hdmi: { gio_slots: 0x50002B5E, state: [0x62A67880, 4] },
    // the audio hardware (docs/hle-gaps/4.1.md 4.1.35): E143's audio module and driver (AUD_MAIN 0x50a5b175 and its
    // inits, AUD_WAKEUP, AUD_LEVEL_MONITOR 0x50ab499e, the port driver 0x50ab2ce9..0x50ab3715 and its seven uses of
    // the port's base 0x9b700000, the SCA's init 0x50ab8e40 and its 0x9bb00000, the RX period callback, the GUI's
    // CPU 2 function 0x50ab4173, the codec's register access 0x50a5ba35 and callback 0x50a5baf5) instruction for
    // instruction with E143's, operands too but the build's addresses (D); the sound IC on PER_SIO's channel 14, as
    // E143 (exec_data's `mov 14,d0`)
    audio: { codec_channel: 14 },
    extra_tasks: [
      0x501DC568,   // started by the display task init (E143 0x501c2f13 starts no task; E147 starts 0x501e3eca)
    ],
    overrides: FACE_BEAUTY_NONE('0x501efcab', '0x60042e20'),
  },
  E147: {
    name: 'OM-3', bin: 'OLY_E_147_1100_0000_0000.BIN', version: '1.1', res_block: 'blk02000000.OE.0101.bin', checked: true,
    rom_len: 33554368, rom_sha256: '5e8d376e9111a44ac0352f26030d7c1b17026d42c45f3600cfa02a0e8c5b7d59',
    // the reset head's jump into the run-time copy at 0x50000082: mov 0x600210c5,a0; jmp (a0) (D)
    image_base: 0x60021020,
    res_len: 10197472, res_sha256: '119370d5dab0d5fc9b1e58357f3fd60595603076127ab60199a4c2bc5712d724',
    panels: { tft: [900, 600], evf: [1024, 768] },
    // the flash library's get-core-id (disassembly notation, flash 0x50002900): E143 has it in the image (0x50002fd3,
    // `mov (0x97f00254),d0; retf`); E147 calls the flash copy from the same 21 sites (paired, X)
    flash_core_id: 0x3FFE18E0,
    // task entries a later build starts where E143 starts none, run natively (each with what starts it)
    // the VSC's per-channel block 0x6800..0x7c00 (word indices 0x1a00..0x1eaf in ten runs of 0x30), which the
    // display init clears (0x501ed5bc, table 0x602eb7a8) and E143's VSC has not (X)
    vsc_extra: [0x6800, 0x1400],
    // the feature registers' values E147 writes for its EVF (1024 x 768 panel) where E143's differ (X: the EVF start)
    vsc_features: { 0x428: [0x22], 0x580: [0], 0x584: [0], 0x588: [0], 0x58c: [0], 0x598: [0] },
    // the touch panel runs (no touch: false) since 2026-11-14: E143's driver and controller (slave 0x70, the power mode
    // register 0xa5, the 11-byte report at register 2, D; X: a tap on the touch mode icon reaches HFW at its pixel,
    // test/test_touch.mjs), with two differences (D; docs/hle-gaps/4.4.md 4.4.4). Its close (0x501f2327) waits for the
    // touch task before its release: OlyEvSt of pattern 4 on its flag (0x501f2350), then OlySmWt without timeout
    // (0x501f2360) on a semaphore the task signals after its own work and clearing the open byte (0x501f2203), then
    // E143's inline release (0x501f2367..0x501f2391); E143's close (0x501e4139) does the release without the wait, and
    // its task's wait does not take that pattern (mask 11 at 0x501e3eee, E147's 63 at 0x501f2063). The application's
    // output change closes the panel (called from 0x5042fbdd), so with the touch task not run its event task did not
    // come back from that wait at the lab's display switch and the screen was not built again (X: the close's pcs
    // traced through the switch). touch: false dated from the first port (2026-10-15), whose touch init met a wait on
    // the controller's I2C completion (X then); the touch I2C transport's places and arguments are read by rules since
    // (facts touch, touch_args) and the start runs through (X now; which change it was is not bisected). And its wake
    // (0x501f2667) sleeps 1 ms after the power mode write (OlyTaSS at 0x501f26a0), where E143's (0x501e4459) returns,
    // read by rule (src/fw/facts.mjs touchWake: src/lab/play.mjs chain_sleeps)
    g4set: G4SET_UNCHECKED,
    // the lens on the mount natively, the default, as on E146 (src/lab/lens.mjs; docs/hle-gaps/4.4.md 4.4.3; X: the same
    // compares and frames); LLPSW is bit 6 of group 1 byte 0 in its UI_IN tables (E143's bit 4 of byte 1)
    lens_native: true,
    // The resource tables natively, as E143's (src/lab/resnand.mjs H-RESINIT, S-RESNAND; docs/hle-gaps/4.5.md 4.5, D unless
    // tagged): USTART_L's loader 0x501b5a59 (its call 0x50024234, before the lens data cache load 0x5002426a), res_size
    // 0x501b6526 and res_read 0x501b5fd8 (USTART_L's sound 0 at 0x5002436e / 0x50024386, into 0xa4000000), the NAND
    // erase operation 0x10300 (the type-2 write path's, 0x501b682f); the sound area: load, the loader's first read
    // (0x501b5a79: 0x4e3e0000, as E146's; its tables and eleven sub-indexes, src/fw/facts.mjs resTables); guard, the
    // flash access guard 0x50000724's window for it (0x4e3e0000..0x4e420000); end, the RAM log at 0x4e820000 as E143's
    // (the area's real extent is I); extract_sha256: src/fw/nand.mjs nandExtract over this .BIN (581 spans, 16,348,342
    // bytes, X)
    res_nand: {
      loader: 0x501B5A59, size: 0x501B6526, read: 0x501B5FD8, slot: 0xA4000000, erase: 0x10300,
      sound: { load: 0x4E3E0000, guard: [0x4E3E0000, 0x4E420000], end: 0x4E820000 },
      extract_sha256: '8533f0bec1b36bd6096450b235a9abd08d3c473e75d49bd43c78c6f4270ec500',
      learning_sha256: LEARNING_SHA256,
    },
    // property 4513 (the output device) reads the play path makes from one more site than E143's GUI (X)
    prop_sites: [0x503DAF24],
    // the SCPU's backed-up words the firmware writes and reads, [index, byte], and its writes without data or an
    // answer (src/lab/scpudev.mjs S-SCPUDEV; E143's [2, 0] and none): the time-zone record's write and read wrappers
    // at 0x50057330 and 0x5005733d pass index 2, byte 0 (D); port_scan: UI_IN's port-scan request 0x50059f64 and the
    // inbound 0x08 handler 0x5005a038 are E143's instruction for instruction (D; src/lab/play.mjs H-UIINSCAN)
    scpu: { words: [[2, 0]], quiet: [], port_scan: true },
    // the SCPU's block at file offset 0x0e520000 (sha1 89b94842759c..., docs/om1-scpu-spec.md section 2), a build of its
    // own; a session without the block in unpacked/E147 reads it from the .BIN (checks/lib/env.mjs). S-SCPUDEV takes the
    // 0x14 and answers the 0x11 as this image does (src/lab/scpudev.mjs SCPU_IMAGES; docs/hle-gaps/4.7.md 4.7.45,
    // 4.7.53). pins (D, 4.7.53): its GIO table 0x8005e7c gives ports 28, 35 and 34 E143's PB12, PC3 and PC2, and its
    // command manager uses them as E143's does: 28's level read (0x80120f2), 35 driven by 0x80120ca, 34 by 0x8012386
    // and 0x8012710. gate: the literal 0x8012aa8 its power-on gate 0x8012256 and the release 0x8012540 load (D)
    scpu_lle: {
      block: 'blk0e520000.OE.0107.bin', sha256: '9a9e7abef58daf72da495f8e18140043ecf2632b0ae5ea820e83be2ae2d0e377',
      pins: { request: 'PB12', ready: 'PC3', message: 'PC2', wake: 'PA0' }, gate: 0x200083a0,
    },
    // as E143's (D): the SCPU init attaches 0x5004f9bc at level 5 (0x5004f64c..57), its registration 0x5004f690 keeps
    // its count at 0xa32bff60 (E143's 0xa32bff5c); UI_IN's port init registers 0x501595dc (0x501595b6..bc); its start
    // stage calls 0x501595c6 (0x5015707b)
    scpu_port: { irq: [0x5004F9BC, 5], register: 0x5004F690, callback: 0x501595DC, old_state: 0x501595C6 },
    // UI_IN's module init 0x5015704b (D, docs/hle-gaps/4.7.md 4.7.23): it clears 0xa32d9ca4 and 0xa32d9d08 and makes
    // six calls, E143's but for 0x5014d97a, which E147's has no counterpart of: the ring init 0x50157d7d (the ring
    // 0xa32d9cc4, pointers 0xa32d9d00 / 0xa32d9d04), the key step 0x50159460 (variant word 0xa32d9ca0; its key table
    // list 0x603595e4[0] = 0x60240814, E143's codes but 0x1506 at factor 5, 0x000c at factor 1), the A/D channel open
    // 0x50158038, 0x50158f84 (the producer group's image 0x629b1dfc and old state 0xa32da080: UI_IN's group 6 of one
    // byte, where E143's is group 4 of two), the port scan 0x50059f64 and the key init 0x50159114, then ret
    // (0x5015704b..0x50157078). The A/D open opens four channels, 12..15 (codes 0x0ffa..0x0ffd, the per-variant
    // records 0x60359624[0] = 0x60240c00, 16 bytes each), and logs 0x28001511 for each it does not find
    // (0x501580c3..0x50158179): all four without H-ADINIT (the mutant no-adinit), none with it. Its four threshold
    // tables are stored at 0x629b1ca4..0x629b1cb0 from 0x60359614..0x60359620[variant] (0x5015803e..0x50158080), and
    // the completion 0x5015817f maps each code's sample by its own (0x501587e7, 0x50158953, 0x50158abe, 0x50158c29: 8,
    // 10, 3, 5 positions), posting to and starting groups 2, 3, 4 and 5 (0x50157d92's second argument, 0x50157c22's
    // argument at 0x5015830b, D; docs/hle-gaps/4.7.md 4.7.25). The SCPU init
    // stores the wake factor halfword 0xa32bff62 (1 for bit 0 of 0x98e00090 at 0x5004f5a7, the store 0x5004f608),
    // which 0x5004f687 returns. The key init 0x50159114 is E143's 0x5014d62e but for addresses and its key count, 13
    // (`cmp 13` in its three loops, 0x5015912a, 0x50159194, 0x50159247; D, docs/hle-gaps/4.7.md 4.7.26): its list
    // 0x603595f4 (loaded at 0x50159133), whose variant-0 table 0x60240938 names thirteen GIO pins, none an IO
    // expander's (18, 20, 87, 25, 27, 28, 29, 47, 48, 49, 108, 31, 30), the old state 0xa32da084 (UI_IN's group 1, two
    // bytes, thirteen entries), the pin read 0x5000296e, whose map 0x5000299c turns 87 into 21 on core 0 (the class-0
    // list 0x60357dd0[0] = 0x60357d90, three pairs: 87 -> 21, 21 -> 255, 23 -> 255); the board's gio_keys are those
    // pins. It has no counterpart of 0x5014d97a, so nothing is left out
    uiin_init: { init: 0x5015704B, left: [], wake: [0xA32BFF62, 0x5004F687], ad_errlog: [0x28001511, 0x50158038, 4],
      keys: [0x50159114, 0x603595F4, 0x5000299C],
      ad: [[12, 0x629B1CA4, 2], [13, 0x629B1CA8, 3], [14, 0x629B1CAC, 4], [15, 0x629B1CB0, 5]], start: [0x5015707B, 0x5015822F] },
    // PER_CCD_TEMP_MAIN's reference read 0x5005161b (`mov a0,a2; movhu (a2),d0; movhu d0,(0xa32c0012); mov 16,d0; call
    // 0x50050ecb`): channel 16, which E147's table holds (converter channel 2), corrects a thermistor reading by its
    // distance from 2048 (D, docs/hle-gaps/4.7.md 4.7.36)
    ad_reference: { channel: 16, read: 0x5005161B },
    // the card's file system natively (src/lab/storage.mjs; X: modelcheck's card). errlog: the file system's first call
    // of the SCPU clock's API (0x50135923 -> 0x5005720a; what it asks is ?) comes at the bring-up before anything ran the
    // SCPU clock's wait 0x50057348, which sets the interface's state field (0x98e00000 bits 2..7) to 42; the API logs
    // this code for any other state (0x50057211..0x5005721d, D); the field is 42 4 ms later (X: 0 at 323 ms, 42 at
    // 327 ms; the wait's `mov 42,d0; call 0x5004fb2c` at 0x50057378, D). On E143 and E146 the field is 42 before the
    // bring-up (X); which boot step sets it first on the camera is ?
    // hls: its HLS side (src/lab/media.mjs; docs/model-survey.md finding 149), E143's (its entry has the meaning of
    // each field), each function paired by the map (bin/xto.mjs) and compared with E143's instruction for instruction
    // but for absolute addresses and source line numbers (D), as E146's: the reception's getter, creator, slot 2 and
    // the receive body, operator new, the event classes' ctors (697, 711 and 696 as E143's; the senders allocate 44, 36
    // and 40 bytes, 0x50d080ff, 0x50d0815a, 0x50bd3c7a), the media control's class ctor (0x50ad49bb) and its sender
    // (0x50addc80), getMediaCtrlCBC, getMediaProgress, executeMediaFormatStart (the progress event 0x04020011),
    // api_media's format and media status, the flag setter, the mount state getter and setter and the module event
    // post. The ids are E146's: the media control request TRA 1509, the progress 1511 and the result 1512
    // (cbMediaCtrlResult 0x50d07505, the progress send 0x50d07cae, the end 0x50d07f43 and the reactive's state 6
    // 0x50adfe58 test them); the API's reply queue is the halfword 0x60043180 (api_media's format reads it at
    // 0x503fa89d). The end sets the flags 15261 and 15262 for the media kinds 4 and 8 as E143's (0x50d08056..
    // 0x50d080a2), though the body has one card slot: its file layer registers both switch codes with UI_IN
    // (0x50896d7e, 0x50896d90) for one drive (`cmp 1,a2` at 0x50896d7a, E143's 2), and its UI_IN tables hold 0x1506
    // alone (X: src/lab/play.mjs uiin_layout; group 0 byte 0 bit 4). UI_IN's level getter 0x501570c5 is E143's
    // 0x5014c015 with 7 groups (`cmp 7,d1`, E143's 5) and the special codes 0x1901, 0x1909 and 0x1906 (E143's 0x1901,
    // 0x1235, 0x200f, 0x1234 and 0x200e; D)
    card_fs: {
      native: true,
      errlog: [[0x19001004, 'the file system\'s first call of the SCPU clock\'s API finds its state not yet set (the clock\'s first wait sets it)'], MOVIE_TIME_ERRLOG, ALBUM_ERRLOG],
      hls: {
        reception: 0x50AD0628, sync_slot: 2, new: 0x50DB82B6,
        events: { result: [0x50ADD60E, 44], media: [0x50ADD2F9, 36], mount: [0x50ADD571, 40] },
        ids: { progress: 1511, result: 1512 },
        // (rating_erase: E146's)
        ctrl: { request: 1509, cmd: 32, media: 34, option: 36, format: 1, erase_all: 3, unlock_all: 5, rating_erase: 6,
          wifi: { instance: 0x50BF7506, notify: 0x50BF981A, event: 0x041B0055 }, cbc: 0x50D07D2E, progress: 0x50D077B0,
          api: 0x503FA7E4, reply_queue: 0x60043180, progress_event: 0x04020011, kinds: { progress: 3, done: 72 },
          status: 0x503FAB9B, flag: [0x50AC8F6B, 15261] },
        mount: { get: 0x50ADEE2B, set: 0x50ADEFBF, unmounted: 0, mounted: 8, rec_end: 2, end: 8 },
        slots: [{ kind: 4, switch: 0x1506 }, { kind: 8, switch: 0x1518 }],
        switch_level: 0x501570C5, switch_event: 0x02020000, publish: 0x500250DF,
      },
    },
    // the power manager and the power-off natively; its power-off sends no IO expander a command (D: the sequence
    // 0x50045807; X: a scan finds the expanders' task names only in a name list no code loads), so S-IOEXP does not
    // run (X: test_scpu's power session; docs/hle-gaps/4.7.md 4.7.4)
    power_native: true,
    // REC_FILE and REC_IMAGE natively, at the addresses recFile and recImage read (X: test_storage's S2 file, its Exif
    // Model 'OM-3', made in REC_IMAGE's task 28 since 2026-11-10, docs/hle-gaps/4.3a.md 4.3.5)
    rec_native: true,
    // the creative dial (src/lab/play.mjs creative_dial): UI_IN's 0x1906 on bits 0..4 of group 5, polarity 1 (its
    // tables, X). UI_IN's level getter 0x501570c5 answers 0x1906 through 0x501571c5: the entry of the board's value
    // table (0x60360010 + 4 board) at the decoded position's index (byte 0xa32d9d0e, 0..4; D). A turn to position k
    // sets the picture-mode family, setting 897, natively: 988, 901, 898, 899, 900 for k = 0..4 (X: test_cdial.mjs,
    // the getter after each turn; the start's position 1 reads 901), and the application opens the Picture Mode page of
    // MONO 1, COLOR 1, ART 1 (Pop Art) and the Color Creator for positions 0, 1, 3 and 4 (X: their frames, the wheel
    // plane left out of the composite); at position 2 (898) no page opens and the screen stays as it was (X). The labels
    // follow those pages; position 2 is unnamed (?). Caduceus for OM-3's camera report (2026-11-10): the body's four
    // positions CRT, ART, COLOR, MONO set 897 to 900, 899, 901, 988, and 898 is no position of the body's dial; which
    // way the dial turns between the lab's positions is not in the firmware (?)
    creative_dial: { labels: ['MONO', 'COLOR', 'position 2', 'ART', 'CRT'] },
    // the still / movie switch (src/lab/play.mjs switch_idle): UI_IN's 0x1909 on bits 0..2 of group 4, polarity 1
    // (its tables, X), which the application's mode reader reads right after the mode dial's 0x1901 (D). At its
    // positions 0 and 1 the application's setting 44 reads 1, at 2 it reads 0 (X); E143 sets 44 to 1 at the mode
    // dial's MOVIE (X), its button functions take their movie column while 44 is 1 and OlyHfwOpeShoot::ctrlRelease
    // is then given no release keys, so S1 and S2 never reach the shooting sequence's phase 101 cases (D, X under
    // control camapp 3: phase 101 throughout; docs/hle-gaps/4.1.md 4.1.13). The lab's sessions are stills sessions: the
    // switch starts at position 2. The Super Control Panel agrees (X): at position 2 its shooting-mode cell shows the
    // stills icon and P, at position 1 that cell is empty, the other cells the same. That 44 is the movie mode is I
    // (its name is not read)
    switch_idle: { 0x1909: 2 },
    // the switch as a player input (src/lab/play.mjs still_movie): UI_IN's level getter answers 0x1909 from the board's
    // value table at its decoded position (0..2), which for board 0 holds 3, 2, 1, and the mode reader above gives the
    // shooting mode 10, the mode dial's MOVIE code on E143 and E146, for the levels 2 and 3 and the mode dial's own
    // mode for 1 (D; the addresses in docs/hle-gaps/4.1.md 4.1.13). The application takes the level as it is (its
    // level map 0x50ace832: 1, 2, 3) as the API_ACTION_DIAL value, which the firmware's name table calls 1 STILL, 2
    // MOVIE and 3 SQ (D), and keeps the value less one in MODE_ACTION_DIAL (2188: 2 at position 0, 1 at 1, 0 at 2, X),
    // whose readers take MODE_IMAGE_QUALITY_MOVIE_SQ in place of _STD where it is 2 (D): position 0 is S&Q, 1 the
    // movie, 2 the stills (docs/hle-gaps/4.1.md 4.1.46)
    still_movie: { labels: ['S&Q', 'movie', 'stills'] },
    // as E146's (D): the GIO init 0x50002a11 ends with 0x50002b50 (0x50002a1e), slots at 0xa32c1c44; the EDID state
    // word 0x62a655e4 (its getter at 0x501e078a); the hot-plug work runs in the HDMI task 0x501e3eca
    hdmi: { gio_slots: 0x50002B50, state: [0x62A655E4, 4] },
    // the audio hardware (docs/hle-gaps/4.1.md 4.1.35): E143's audio module and driver (AUD_MAIN 0x50a62a25 and its
    // inits, AUD_WAKEUP, the port driver 0x50abcce9..0x50abd715 and its seven uses of the port's base 0x9b700000,
    // the SCA's init 0x50ac2e79 and its 0x9bb00000, the RX period callback, the GUI's CPU 2 function 0x50abe173)
    // instruction for instruction with E143's, operands too but the build's addresses; AUD_LEVEL_MONITOR 0x50abe99e
    // E143's but for its register allocation around one load (D). The sound IC is on PER_SIO's channel 13: the
    // codec's register access 0x50a632e5 and callback 0x50a633a5 are E143's but for `mov 13,d0` where E143 has
    // `mov 14,d0`, twice in each (D; E147's hot shoe is one channel lower too, 4.1.34)
    audio: { codec_channel: 13 },
    // the accelerometer: E146's layout with E147's own probe (WHO_AM_I 0x70) and cadence (30 ms) (D;
    // docs/hle-gaps/4.7.md 4.7.3 and 4.7.7)
    acc_native: true,
    // as E143's: the constructor 0x511d18f2 clears 2680 bytes from +2464 of 3456 (0x511d18db, the memset at 0x511d1955)
    extra_tasks: [
      0x501E3ECA,   // started by the display task init (0x501cfd03, E143 0x501c2f13 starts no task), X
    ],
    // SERV_MAIN, the AF module's event service (src/lab/play.mjs H-SERVSTART; docs/hle-gaps/4.3.md 4.3.42; D): E143's
    // init and task (0x509b2281, 0x509b229f) instruction for instruction at 0x509cf892 and 0x509cf8b0 (its flag the
    // halfword 0x60043168, its event and command queues 0x60043354 and 0x60043356, the subscriber count the byte
    // 0x62b43948); the boot calls the init after its checkpoint "3_e" (0x501f7e71) and starts the task whose id is the
    // halfword 0x60042d14 (0x501f7e78..0x501f7e7f). The post 0x509cfa26 is called only by the AF module's event post
    // (0x50429ae0), the command post 0x509cfa6f only by the adjustment module's subscription (0x51824673)
    serv_main: { init: 0x509CF892, task: 0x509CF8B0 },
    // UI_OUT, the lamps' and the operation sounds' module (src/lab/play.mjs H-UIOUTSTART; docs/hle-gaps/4.5.md 4.5.6):
    // E143's, its init 0x5015a6c7 and its task 0x5015a74a (39)
    ui_out: true,
    // E143's board (src/fw/board.mjs) but for the flash library, which E147 runs from its image head linked at
    // 0x3FFDEFE0 (memcpy/memset, the core-id getter: d32 calls from flash into it, X); the compositor leaves the
    // register blocks VSC_UNAPPLIED unapplied. The play banks (src/fw/board.mjs play_banks): MM's bank 0x5a at
    // 0xc917e480 (0x50520831..0x50520846) and bank 0x22 at 0xd2b44480 (0x5052022c..0x50520241), the sizes and counts
    // E143's (D)
    // gio_keys: UI_IN's GIO key pins (the key init 0x50159114, above): the driven pins 18, 20, 21 (the table's 87), 25,
    // 27, 28, 29, 47, 48, 49, 108, 31 and 30, each pin's word (0x60026004)[pin] (the class-0 pin read 0x50002a26) and its
    // interrupt record 0x60026900 + 32 x (0x60026794)[pin] (the port's places of E143's tables; each record's +0 is the
    // pin's word): all dedicated but 49 and 108, which are each the only modelled pin of their groups, thirteen IRQs
    // (D, the tables' bytes; emu/test/test_giokeys.mjs units)
    // work_pool: the pool of REC's work buffers (its construction's words, 0x505220ad and 0x505220b3, D);
    // still_pool: the image library's pictures between a still's requests (0x505223d4, D);
    // hires_pool: that of a High Res Shot's composition (0x505222bc and 0x505222c2, D);
    // gnd_pool: that of Live GND's two frames after the noise reduction (0x5052216c and 0x50522172, D);
    // noise_pool: the noise reduction's work buffer between two passes (0x50530ea2 and 0x50530e9b, D)
    board: {
      family: 'E143', library: { base: 0x3FFD0000, size: 0x30000, image: [0, 0x30000 - 0xEFE0, 0xEFE0] },
      vsc: { unapplied: VSC_UNAPPLIED }, play_banks: [0xC917E480, 0xD2B44480 + 4 * 0x99C6000], work_pool: [0x4DFD4400, 0x4DFD4400 + 0x31FE0C00], still_pool: [0x8C7D1800, 0x8C7D1800 + 0x19C2000],
      hires_pool: [0x08000000, 0x08000000 + 0x7D800000], gnd_pool: [0x7FFB5000, 0x7FFB5000 + 0x4000000],
      noise_pool: [0x83FB5000, 0x83FB5000 + 0x7FFB000],
      gio_keys: { pins: [
        { pin: 18, word: 0x9B880680, status: 0x9B882F8C, enable: 0x9B8830CC, bits: [0x1, 0x2], irq: 66, shared: false },
        { pin: 20, word: 0x9B880700, status: 0x9B882F94, enable: 0x9B8830D4, bits: [0x1, 0x2], irq: 68, shared: false },
        { pin: 21, word: 0x9B880740, status: 0x9B882F98, enable: 0x9B8830D8, bits: [0x1, 0x2], irq: 69, shared: false },
        { pin: 25, word: 0x9B880840, status: 0x9B882FA8, enable: 0x9B8830E8, bits: [0x1, 0x2], irq: 73, shared: false },
        { pin: 27, word: 0x9B8808C0, status: 0x9B882FB0, enable: 0x9B8830F0, bits: [0x1, 0x2], irq: 75, shared: false },
        { pin: 28, word: 0x9B880900, status: 0x9B882FB4, enable: 0x9B8830F4, bits: [0x1, 0x2], irq: 76, shared: false },
        { pin: 29, word: 0x9B880940, status: 0x9B882FB8, enable: 0x9B8830F8, bits: [0x1, 0x2], irq: 77, shared: false },
        { pin: 47, word: 0x9B880DC0, status: 0x9B882FF8, enable: 0x9B883138, bits: [0x1, 0x2], irq: 93, shared: false },
        { pin: 48, word: 0x9B880E00, status: 0x9B882FFC, enable: 0x9B88313C, bits: [0x1, 0x2], irq: 94, shared: false },
        { pin: 49, word: 0x9B880E40, status: 0x9B883000, enable: 0x9B883140, bits: [0x1, 0x2], irq: 95, shared: true },
        { pin: 108, word: 0x9B883E80, status: 0x9B883094, enable: 0x9B8831D4, bits: [0x10000, 0x20000], irq: 132, shared: true },
        { pin: 31, word: 0x9B8809C0, status: 0x9B882FC0, enable: 0x9B883100, bits: [0x1, 0x2], irq: 79, shared: false },
        { pin: 30, word: 0x9B880980, status: 0x9B882FBC, enable: 0x9B8830FC, bits: [0x1, 0x2], irq: 78, shared: false },
      ] },
    },
    overrides: {
      ...FACE_BEAUTY_NONE('0x501f7a74', '0x60042da0'),
      '0x50468ad3': { to: '0x50468a69', why: 'MVR_MOVIE\'s handler of command 21 (src/lab/mvrec.mjs MVR.prepare), which the map has no place for (the frame is 136 bytes, E143\'s 80): the same steps with d0 the context: the parameter test with 40197, the copy of 168 bytes at 0x50468aa0, the state store at 0x50468b78 (1 here and on E146, E143\'s 13) (D)' },
    },
  },
  E144: {
    name: 'OM-5', bin: 'OLY_E_144_1200_0000_0000.BIN', version: '1.2', res_block: 'blk017c0000.OE.0101.bin', checked: true,
    rom_len: 24903616, rom_sha256: 'cf4babeab5f516514e4a9b6032b0374e643830511e083b9cdd26bcb02980af88',
    // the reset head's jump into the run-time copy at 0x500000b6: mov 0x600210f9,a0; jmp (a0) (D)
    image_base: 0x60021020,
    res_len: 7835616, res_sha256: '1bc282d99c073bee159fbffa85c27b48782a7c083cfcc55bd086410790960b36',
    panels: { tft: [720, 480], evf: [1024, 768] },
    // the start's clock prompt (the unset clock's warning over the shooting screen; src/lab/play.mjs live_switch) is GUI
    // state 0x0108 panel 206, as on the E118 family, not E143's 324 (X: ShowPanelEx(206) at the start, the frame's clock
    // and Y/M/D, also on E139, E134, E137, E125, E140 and E130; the panel alone on E142 and E133; E148 shows 324;
    // docs/model-survey.md finding 170)
    date_prompt_panel: 206,
    overrides: OVERRIDES_E144,
    // the card's file system natively (src/lab/storage.mjs; X: modelcheck's card)
    // hls 'rule': the HLS media side (Format from Card Setup, the card out and in; src/lab/media.mjs S-MDAEND and
    // S-MEDIA) at the addresses src/fw/facts.mjs mediaHls reads (fact 'media': the family's application runs the media
    // control itself, as the E118 family's), since 2026-11-11 (docs/model-survey.md findings 151 and 152; X:
    // test/test_storage.mjs --hls)
    card_fs: { native: true, hls: 'rule' },
    // the accelerometer: E143's sensor and 80 ms cadence on channel 10, its axis table {-1, 2, 3} (D;
    // docs/hle-gaps/4.4.md 4.4.18). Without it Level Adjust's Adjust never ended (X)
    acc_native: true,
    // REC_FILE natively, at the addresses src/fw/facts.mjs recFileQueue reads (X: test_storage's S2 file, its Exif
    // Model 'OM-5')
    rec_native: true,
    // The resource tables natively, as E143's (src/lab/resnand.mjs H-RESINIT, S-RESNAND; docs/hle-gaps/4.7.md 4.7.69,
    // D): the boot's stage calls the loader 0x50157432 at 0x50024771 and loads sound 0 into 0xa3000000
    // (0x500248ca..0x500248e2); res_size and res_read are the names' reader's calls (0x502dacfc, 0x502dad5b); erase, the
    // type-2 write's (0x501584d7); guard, the flash access guard's window from the sound area (0x5000073e:
    // 0x463c0000..0x469e0000), whose end is the next window's start (0x500007c9: 0x469e0000..0x50000000), taken as the
    // most a host's image may cover, as on E143 (I). sprites false: the extract does without the GPU's
    // (src/fw/nand.mjs keptResources). The extract: 697 spans, 12,188,104 bytes (X)
    res_nand: {
      loader: 0x50157432, size: 0x5015810F, read: 0x50157A46, slot: 0xA3000000, erase: 0x200, sprites: false,
      sound: { load: 0x463C0000, guard: [0x463C0000, 0x469E0000], end: 0x469E0000 },
      extract_sha256: '6b9862eb057c5a3a3295d248cebbe0fbea319371ebd7cbf246ad0e659c883ee4',
    },
    g4set: G4SET_UNCHECKED,
    // the menus are the older Menu_Viewer / Cursor_2CNL framework, not ListMenu (src/fw/ports.mjs FACTS menu.list_menu,
    // read by src/fw/facts.mjs listMenu): no tab/page tables, variable 226 a 382-byte publish (D, the menu-entry chain
    // 0x50301ef8)
    // the VSC ch0 ISR sets a second vsync flag besides 0x60041680, waited by the task whose id is in (0xa2693e80)
    // (0x5018595f..0x501859ba, D)
    vsync_alias_flags: [0x600417B2],
    // the device open's interrupt wait (its timeout's errlog 0x37005206 expected, src/lab/display.mjs
    // EXPECTED_ERRLOG): IRQ 120 (0x5018a924: attach 120, poll (0x620c662c)), called at 0x50181efb, the code at
    // 0x50181f10 (D)
    // the cache flushes besides the DB init's (menu.mjs K-CFLUSH; return addresses): the driver at 0x50003a99 flushes
    // the data cache (0x5004821b: CHCTR 0x8070, the tag area 0x28a00000) before its DMA (X)
    cflush_returns: [0x50003AA0],
    // the save of the 1 MiB state block 0x62be0000 to flash 0x46c60000 (camapp.mjs S-SETSAVE): 0x50003a64 runs its
    // registered callbacks, flushes the cache, sums the block and writes it through the flash access 0x5003b76c,
    // which programs the flash controller 0x98d01800 the lab does not have (D); the application's RPC 0xc0036
    // handler calls it at power-on (0x503021b8, X)
    block_save: { fn: 0x50003A64, returns: [0x503021BF] },
    // the devices on PER_SIO's channels (src/lab/sio.mjs): the internal charger (S-SMBCHARGER), whose register write
    // 0x50041179 the GUI's power-state change 0x50041a4c makes about 4 s after power-on (X), and the body's IO expander
    // (S-PORTEXP), whose driver the power-off and the sleep go through
    sio_devices: [{ channel: 6, device: 'smbus-charger' }, { channel: 12, device: 'port-expander-wide' }],
    // its board family's (src/fw/board.mjs FAMILIES.E144); its core byte (the getter 0x5000276d `movbu
    // (0x8ff00198),d0`), library (flash 0x41e02000 -> 1536 words at 0x47000800, 0x5000027d..0x5000028e) and preload
    // (the reset head's copies 0x500000f7..0x50000117, 0x5000018b..0x500001c5) are read by bin/port.mjs
    // (src/fw/ports.mjs FACTS.E144)
    // the lens on the mount natively (X: test/test_lens.mjs; docs/hle-gaps/4.4.md 4.4.21)
    lens_native: true,
    // the application's power-off followed to its last step, the supply cut (src/lab/power.mjs SupplyCut), and its sleep
    // run (src/lab/standby.mjs); both reach two register pages the family's others do not (0x98300000, 0x99E00000: kept
    // as written)
    power_to_cut: true, sleeps: true,
    // the DMP SMAPH-F vector GPU ("SMAPH-F" 1.1 in the library's strings, D) under the OpenVG / EGL library: its
    // render manager's init 0x613e48fc stores the register base 0x9c200000, and the ISR glue 0x60cd04e8 attaches its
    // three handlers (0x613e4cd2, 0x613e4cf2, 0x613e4d12: acknowledge +0x1020, +0xc18, +0x1c and set event-flag bits 1, 2, 4) on IRQs
    // 159, 160 and 161 at level 5; the C3D driver's clock and reset code (0x60cd1119..0x60cd1218) writes the page at +0x4000
    // (D, read in this body's run-time image). The device: src/dev/c3d.mjs
    // the audio hardware (AUDIO_OLD), with --audio on alone
    audio: {},
    board: { family: 'E144', audio: AUDIO_OLD, ...MEC_BOARD_E144, text_buffer: TEXT_BUFFER, c3d: { base: 0x9C200000, clock: 0x9C204000, irqs: { vg: 159, copy: 160, fill: 161 }, level: 5 }, stub_pages: [0x98800000, 0x98F20000, 0x9A200000, 0x9B800000, 0x9B801000, 0x9BC00000, 0x9BD00000, 0x98200000, 0x98600000, 0x98300000, 0x99E00000] },
  },
  E148: {
    name: 'OM-5 II', bin: 'OLY_E_148_1100_0000_0000.BIN', version: '1.1', res_block: 'blk017c0000.OE.0101.bin', checked: true,
    rom_len: 24903616, rom_sha256: 'f9c6b0bb37675a2b031ccf09292796ab5793994b8ce2053dcfd7f9fe68035cd8',
    // the reset head's jump into the run-time copy at 0x500000b6: mov 0x600210f9,a0; jmp (a0) (D)
    image_base: 0x60021020,
    res_len: 12582848, res_sha256: 'b31199742b06197e17bf3386ab48f3a936c8c333dd1b3b8a04a419bef862a369',
    panels: { tft: [720, 480], evf: [1024, 768] },
    // the start's clock prompt is E143's 324, not E144's 206 (X)
    date_prompt_panel: 324,
    // the card's file system natively (src/lab/storage.mjs; X: modelcheck's card). hls: its HLS side
    // (src/lab/media.mjs; docs/model-survey.md finding 150). E148's application holds no media control process (no
    // OlyHfwOpeMdaCtrlProcessEvFw.cpp, X), unlike the family's other bodies: its OlyHfwOpeMdaCtrl sends the HLS
    // function component a transaction (0x50847f19, E143's 0x50ac937f; CmpCst_Function.cpp), so the block is E143's
    // (its entry has the meaning of each field), each function paired by the map (bin/xto.mjs) and compared with E143's
    // instruction for instruction but for absolute addresses and source line numbers (D): the reception's getter,
    // creator, slot 2 and the receive body, operator new, the event classes' ctors (the senders allocate 44, 36 and 40
    // bytes), the media control's class ctor (0x5084029e), getMediaCtrlCBC, getMediaProgress, executeMediaFormatStart,
    // the end (rcvReqFncMediaCtrlStartComplete 0x50a6c61c, its flags 15261 and 15262), the flag setter and the mount
    // state getter and setter. Its ids are one higher than E143's: the media control request TRA 1512, the progress
    // 1514, the result 1515, and 698 and 712 where E143 has 697 and 711 (the ctors' ids). api_media's format takes one
    // drive (`cmp 1,d0` at 0x502d6139, E143's 2) and reads the reply queue's halfword 0x600417f8 (0x502d61af); the
    // media status (0x502d64ad, API 0xe000b) and UI_IN's level getter (0x5010ff98) are of E143's shape with other
    // registers and special codes, and the module event post is 0x50025611 (E143's 0x50025095 behind another opening,
    // `mov d0,d3; mov d1,a2`; D)
    card_fs: {
      native: true,
      hls: {
        reception: 0x5083BF33, sync_slot: 2, new: 0x50B1BB11,
        events: { result: [0x5084A01D, 44], media: [0x50849D08, 36], mount: [0x50849F80, 40] },
        ids: { progress: 1514, result: 1515 },
        ctrl: { request: 1512, cmd: 32, media: 34, option: 36, format: 1, erase_all: 3, unlock_all: 5, rating_erase: 6,
          wifi: { instance: 0x5095BA27, notify: 0x5095DF02, event: 0x041B0055 }, cbc: 0x50A6C407, progress: 0x50A6BE89,
          api: 0x502D60F6, reply_queue: 0x600417F8, progress_event: 0x04020011, kinds: { progress: 3, done: 72 },
          status: 0x502D64AD, flag: [0x50834A90, 15261] },
        mount: { get: 0x50849183, set: 0x50849317, unmounted: 0, mounted: 8, rec_end: 2, end: 8 },
        slots: [{ kind: 4, switch: 0x1506 }, { kind: 8, switch: 0x1518 }],
        switch_level: 0x5010FF98, switch_event: 0x02020000, publish: 0x50025611,
      },
    },
    // REC_FILE natively, at the addresses src/fw/facts.mjs recFileQueue reads (X: test_storage's S2 file, its Exif
    // Model 'OM-5MarkII')
    rec_native: true,
    // The resource tables natively, as E144's, its notes with these addresses (D; docs/hle-gaps/4.7.md 4.7.69): the
    // loader's call 0x50024826, sound 0's load 0x50024997, the guard's windows 0x5000073e and 0x500007c9.
    // The extract: 662 spans, 13,538,636 bytes (X)
    res_nand: {
      loader: 0x50157D16, size: 0x501589F3, read: 0x5015832A, slot: 0xA3000000, erase: 0x200, sprites: false,
      sound: { load: 0x46620000, guard: [0x46620000, 0x46C40000], end: 0x46C40000 },
      extract_sha256: '5420958d9aee6b87db5bd1202dc70a8e25e466f96d5ed59fe6b1822cade4e4ef',
    },
    // its family's group-4 stand-in (H-G4SET not applied; the producer, the port's place of E143's, is not checked on
    // E144 either, and its start and S1 run so; X: modelcheck)
    g4set: G4SET_UNCHECKED,
    // the accelerometer: E147's sensor and cadence on channel 10, its axis table {-1, 2, 3} the other way round (D;
    // docs/hle-gaps/4.4.md 4.4.18). Without it Level Adjust's Adjust never ended (X)
    acc_native: true,
    // the charger and the IO expander, the power-off to the supply cut and the sleep, as E144's
    sio_devices: [{ channel: 6, device: 'smbus-charger' }, { channel: 12, device: 'port-expander' }],
    power_to_cut: true, sleeps: true,
    // its board family's (src/fw/board.mjs FAMILIES.E144; the same MMIO family the survey reads, ISC 0x8fe00000,
    // VSC 0x9c000000, engine 0x9c100000), as E144's, with the lens on the mount natively (X: test/test_lens.mjs;
    // docs/hle-gaps/4.4.md 4.4.21)
    lens_native: true,
    // the DMP SMAPH-F vector GPU ("SMAPH-F" 1.1 in the library's strings, D) under the OpenVG / EGL library: its
    // render manager's init 0x613e48fc stores the register base 0x9c200000, and the ISR glue 0x60cd01c5 attaches its
    // three handlers (0x613e4cd2, 0x613e4cf2, 0x613e4d12: acknowledge +0x1020, +0xc18, +0x1c and set event-flag bits 1, 2, 4) on IRQs
    // 159, 160 and 161 at level 5; the C3D driver's clock and reset code (0x60cd0df6..0x60cd0ef5) writes the page at +0x4000
    // (D, read in this body's run-time image). The device: src/dev/c3d.mjs
    // the audio hardware (AUDIO_OLD), with --audio on alone
    audio: {},
    board: { family: 'E144', audio: AUDIO_OLD, ...MEC_BOARD_E144, text_buffer: TEXT_BUFFER, c3d: { base: 0x9C200000, clock: 0x9C204000, irqs: { vg: 159, copy: 160, fill: 161 }, level: 5 }, stub_pages: [0x98800000, 0x98F20000, 0x9A200000, 0x9B800000, 0x9B801000, 0x9BC00000, 0x9BD00000, 0x98200000, 0x98600000, 0x98300000, 0x99E00000] },
    // through E144 (port_via): the map from E144 pairs 9.50M instructions with 41 conflicts, the one from E143 2.47M
    // with 66 (X: port.json port_via.map and map, bin/port.mjs), and the OM-5 it succeeds has the same main block size
    // and its resource block at the same file offset
    port_via: 'E144',
    // USTART's first inits: the map alone can pair the camera driver's and the lens module's with the two calls before
    // them, which have their shape (a call, then the error log 0x500031a3 with a string)
    overrides: {
      '0x50024aa2': { to: '0x50024fe2', why: 'USTART\'s call of cam.c\'s first init (D)' },
      '0x502a49ec': { to: '0x501efc03', why: 'cam.c\'s first init: seven inits called one after the other, as E143\'s (D)' },
      '0x50024ab6': { to: '0x50024ff6', why: 'USTART\'s call of the lens module\'s init, `call 0x501f5548,[],8` (D)' },
      '0x502a5d10': { to: '0x501f5548', why: 'the lens module\'s init: two calls, then the three state words cleared, as E143\'s (D)' },
    },
    // E144's knobs this body takes through that map (src/fw/knobs.mjs; src/fw/ports.mjs KNOBS): its state block's save
    // 0x50003c39 has E144's 0x50003a64 line for line (its first read 0x50003c3d is of 0x61e5d500 where E144's 0x50003a66
    // reads 0x61e635f4, and its cache flush 0x50048f9f returns to 0x50003c75 as E144's 0x5004821b does to 0x50003aa0; D)
    carry: ['cflush_returns', 'block_save'],
  },
  // The bodies at the run-time bases 0x60021020, 0x60020020 and 0x60400020 (docs/model-survey.md tiers A-C). Each
  // entry's .BIN is the one the updater API serves for its code (the name: its reply's model_name; the reply is not
  // committed), pinned in BLOBS.sha256; rom_* and res_* are the main block's and the resource prefix's
  // digests by the lab's own path (src/fw/olyfw.mjs labBlocks, src/fw/resprefix.mjs resPrefix with the block's load
  // address, X). panels: the vendor's specification's dot counts as RGB pixels, 1.037M dots 720 x 480 and 2.36M dots
  // 1024 x 768 (I), null where it gives no geometry or the body has no EVF. Read for the touch panel's bounds, the bodies
  // without an EVF and the page's touch pixels. On the TGs it is not the composite's size, which is the channel's view:
  // 1440 x 480 on E145, 960 x 480 on E129 and E132 (src/lab/display.mjs panel_view).
  // board.family: the family scan's (src/fw/board.mjs FAMILIES, whose comments name the bodies scanned, X); the
  // family's per-body facts are read by bin/port.mjs (src/fw/ports.mjs FACTS), none is given here.
  E139: {
    name: 'E-M1 III', bin: 'OLY_E_139_1600_0000_0000.BIN', version: '1.6', res_block: 'blk01a00000.OE.0101.bin', checked: true,
    rom_len: 27262912, rom_sha256: '3f8bcc3248e63a823dd978607f019f2063ead83080b9c93cddc836d556ff42dd',
    // the reset head's jump into the run-time copy at 0x500000b6: mov 0x600210f9,a0; jmp (a0) (D)
    image_base: 0x60021020,
    res_len: 11726816, res_sha256: '0d4c92407626a32ae4173fc2d6efc5360d75b5c271f088339830ffe1455e157e',
    // TFT 1.037M dots, EVF 2.36M dots
    panels: { tft: [720, 480], evf: [1024, 768] },
    // the start's clock prompt, as E144's (X)
    date_prompt_panel: 206,
    // the card's file system natively (src/lab/storage.mjs; X: modelcheck's card); its HLS media side by the rule
    // as E144's (hls 'rule', X: test/test_storage.mjs --hls)
    // second_slot: the second card slot, its detect UI_IN's level alone (docs/hle-gaps/4.8.md 4.8.17). cab.copy_all: the
    // media control's command 2, whose case of the application's switch (0x5080624c..) calls the picture file API's copy
    // all (0x502dcc55, D); S-MDAEND takes its end (docs/hle-gaps/4.8.md 4.8.30; X: test/test_copyall.mjs)
    card_fs: { native: true, hls: 'rule', second_slot: true, cab: { copy_all: 2 } },
    // the accelerometer: as E144's, on channel 9 (X: test/test_acc.mjs --session)
    acc_native: true,
    // REC_FILE natively, at the addresses src/fw/facts.mjs recFileQueue reads (X: test_storage's S2 file, its Exif
    // Model 'E-M1MarkIII')
    rec_native: true,
    // the SCPU clock ticks, as on E143 (src/fw/board.mjs: the family's stands still): its start, S1 and S2 run as with
    // the clock standing still (X: bin/modelcheck.mjs). The sub-CPU link (src/dev/linkpins.mjs, src/lab/scpulink.mjs):
    // its PER_SCPU is E143's but for its pins, ready 77, request 76 and reset 57 (0x50051ed3..0x50051ede, 0x5005362a, D); the GIO driver maps a
    // pin through the board variant's remap table (0x61a22bfc by (0x61f0e4bc), the variant byte BSS in the lab: table 0, which leaves
    // the three alone), its words are (0x600251f4)[pin]: 0x9b80092c, 0x9b800b8c, 0x9b800bac, the level in bit 4 and the
    // output in bit 0 as on E143 (0x500020f3, 0x5004c5ad), and pin 77's slot (0x600258e0)[77] = 67 is a group slot: record 0x600259b4 +
    // 32 x 67 = {77, its pin word, IRQ 40, the group handler, status 0x9b801e4c, enable 0x9b801f28, type-0 bit 0x40,
    // type-1 bit 0x80}, the words shared with the group's other pins (D); the message line is port 3, the word 0x64
    // (the port byte reader 0x50048fbd reads bit 31 of 0x58..0x68, D)
    // the lens on the mount natively where asked for (OM_EMU_LENS=native; X: test/test_lens.mjs; docs/model-survey.md
    // finding 220)
    lens_native: 'option',
    // the audio hardware (AUDIO_OLD), with --audio on alone
    audio: {},
    board: {
      family: 'E144', ...MEC_BOARD_E144, audio: AUDIO_OLD, scpu: { ticks: true, events: { pending: 0x50, ports: 0x58, count: 5, irq: 166, message: 3 } },
      text_buffer: TEXT_BUFFER,
      scpu_link: {
        ready: { pin: 77, word: 0x9B800BAC, status: 0x9B801E4C, enable: 0x9B801F28, bits: [0x40, 0x80], irq: 40, shared: true },
        request: { pin: 76, word: 0x9B800B8C },
        reset: { pin: 57, word: 0x9B80092C },
      },
    },
    // the map from E144 pairs 7.29M instructions with 14 conflicts, the one from E143 2.18M with 110 (X: port.json
    // port_via.map and map, bin/port.mjs)
    port_via: 'E144',
    // E144's knobs this body takes through that map (src/fw/knobs.mjs; src/fw/ports.mjs KNOBS)
    carry: ['cflush_returns', 'block_save'],
    // The resource tables natively, as E144's, its notes with these addresses (D; docs/hle-gaps/4.7.md 4.7.69): the
    // loader's call 0x50024a0d, sound 0's load 0x50024b7e, the guard's windows 0x5000073e and 0x500007c9.
    // The extract: 561 spans, 6,474,672 bytes (X)
    res_nand: {
      loader: 0x50158830, size: 0x5015950D, read: 0x50158E44, slot: 0xA3000000, erase: 0x200, sprites: false,
      sound: { load: 0x47600000, guard: [0x47600000, 0x47C20000], end: 0x47C20000 },
      extract_sha256: '8329170dafeec5c61091a743578a5645d9e2aef70b44831b713d010290473ead',
    },
    // the device open's interrupt wait (its timeout's errlog 0x37005206 expected, src/lab/display.mjs
    // EXPECTED_ERRLOG): IRQ 88 (0x5018b4dc), called at 0x501827eb, the code at 0x50182800 (D)
    g4set: G4SET_UNCHECKED,
    // the SCPU's backed-up words the firmware writes and reads, [index, byte], and its writes without data or an
    // answer (src/lab/scpudev.mjs S-SCPUDEV; E143's [2, 0] and none): the time-zone record's write and read wrappers
    // at 0x50051013 and 0x50051020 pass index 2, byte 0 (D); port_scan false: no port-scan request of E143's shape
    // in the image (X: a byte scan for 0x5005d36a's head finds none; its sub-CPU is another lineage, with keys)
    scpu: { words: [[2, 0]], quiet: [], port_scan: false },
    // the SCPU block's sha256 (file offset 0x06880000, docs/om1-scpu-spec.md section 2; not in unpacked/E139, read from
    // fw/): the image S-SCPUDEV's 0xa1 is read from (src/lab/scpudev.mjs SCPU_IMAGES)
    scpu_sha256: '0f0f90933d52df1e7fccc410b5b3f3a34ebfcebd385c94a4f960d599b43a0d09',
    overrides: {
      '0x5005b424': { to: '0x50051e16', why: 'PER_SCPU\'s task entry (src/lab/scpulink.mjs PER_SCPU_TASK), which the map from E144 (whose PER_SCPU differs) pairs with a generic table walker at 0x50051cbc: 0x50051e16 runs the reset check 0x5005360d (pin 57 pulsed when the cause is 0 or 8) and the init 0x50051eb2 (block flag, the IRQ 320 callback, pin 77\'s mode, handler and enable, pin 76 = 1, the 0x85 {2} send 0x5005364e), then loops on PER_SCPU_RECEIVE through the table machine with event 11 deferred outside states 0 and 2 (0x50051e25..0x50051e8b), as E143\'s 0x5005b424 (D)' },
      '0x50002b5d': { to: '0x500022c3', why: 'the GIO init\'s slot reset (src/lab/scpulink.mjs GIO_SLOTS), which the map places inside another function (0x50001e0e): 0x500022c3 writes 255 and five zero words to each of the 232 slot states from 0xa26bb79c, the free mark the mode function 0x5004c5ee takes a slot by (0x5004c948), as E143\'s 0x50002b5d for its 325 (D)' },
      '0x5014e374': { to: '0x5011080a', why: 'the joystick decoder publish return, as the map from E143 places it (E144 has no joystick and gives null): the UI_IN code has E143\'s branch on 0x1235/0x1234 (D cmp at 0x50110999/0x501109a5 and 0x50110a59/0x50110a65, E143 0x5014c07a/0x5014c086 and 0x5014c13a/0x5014c146), and 0x501107fe..0x5011080a is E143\'s 0x5014e368..0x5014e374, the call of the publisher 0x500257d0 with d1 0, a0 0 (D; play)' },
    },
  },
  E134: {
    name: 'E-M1X', bin: 'OLY_E_134_2400_0000_0000.BIN', version: '2.4', res_block: 'blk01a00000.OE.0101.bin', checked: true,
    rom_len: 27262912, rom_sha256: '7b0d72f88cfed079c6e3367a910856f9e4f69bc9e020f9c06d7ed0980bd66d3f',
    // the reset head's jump into the run-time copy at 0x500000b6: mov 0x600210f9,a0; jmp (a0) (D)
    image_base: 0x60021020,
    res_len: 22175200, res_sha256: '1b390ea79011cf8a4946344c909078b320f8dc46000ab9f07018b8e0c76e9176',
    // TFT 1.037M dots, EVF 2.36M dots
    panels: { tft: [720, 480], evf: [1024, 768] },
    // the start's clock prompt, as E144's (X)
    date_prompt_panel: 206,
    // UI_OUT, the module of the camera's lamps (src/lab/play.mjs H-UIOUTSTART; D unless tagged): the boot calls its
    // init 0x5010cb57 after its checkpoint "2_9" (0x50180afd), then starts the task whose id is the halfword
    // 0x600413fa (41; the static row of task 41 at 0x500180a8 holds the entry 0x5010cbda) and names it "UI_OUT"
    // (0x50180b04..0x50180b18). The lamp request 0x5010c328 ({lamp id, u16, word}; the id checked through the table
    // 0x5010caa2 reads) sends a 44-byte message to the queue of the halfword 0x6004192e (117), which the init sets up
    // (0x5010cb61), with no timeout (0x50030432(queue, -1) at 0x5010c35f). X: with the init and the task run, the task
    // waits, and a session's 72 lamp requests to the shooting screen, S2 and PLAY all complete
    ui_out: true,
    // the card's file system natively (src/lab/storage.mjs; X: modelcheck's card), since UI_OUT runs: E134's file
    // layer asks for the card's access lamp around its accesses (0x5066dea4: lamp 6, 0xffff and 500 to start, 0 to
    // stop, I: a blink of 500 ms; from the file layer's 0x50648255, 0x506483cf, 0x5064840c, 0x50648540, 0x50648562 and
    // 0x506595b8), and with UI_OUT not run the 54th send blocked FILECLBK in S-RECFILE's first fopen (X: 53 sends, no
    // read in 10 s of lab time). E143's and E144's file layers make no such request (X). Its HLS media side by the
    // rule as E144's (hls 'rule', X: test/test_storage.mjs --hls)
    // second_slot: the second card slot, its detect UI_IN's level alone (docs/hle-gaps/4.8.md 4.8.17). slave_file: the
    // second slot is the slave ASIC's, whose file side S-SASICFILE stands in for (src/lab/sasicfile.mjs, with the
    // protocol; docs/hle-gaps/4.8.md 4.8.31; D): sys_sasic_cmd_snd (its log name) and the return of file_cci_com's
    // send of a request (0x50657570's call); the handler of the slave's answers, the receive table's type 1 (the
    // table 0x5005f82c's row {1, 0x60679be6}); the CCI transfers to and from the slave and the returns of 0x50657400's
    // calls; the slave address of its card information (0x50657781); sdmem's three per-drive records the master
    // copies it into, [first drive's address, size] (0x50657357 through 0x50678751, 0x5067a902, 0x5067873b: drive d
    // at base + size x d); the master's table of the slave buffers (35 entries of 32 bytes: 0x50658b96's loop); the
    // gates of commands 8 and 9 in the master's code (docs/hle-gaps/4.8.md 4.8.33): scc, the speed class control's
    // sender (0x5067bae8, sdmem operation 9, CMD20: sent only where the drive's first record's +40, the SCR's bytes
    // 0..3, has bit 0 of its top byte, the SCR's bit 32, CMD20 support, 0x5067baf6..0x5067baff), remount, command 9's
    // (0x50657f81, sdmem operation 10, called through its address: sent only where the record's byte +336 is not 0,
    // 0x50657fa6..0x50657fb0); [the function, the record's offset]. hls_second: the HLS side's media kind of the second
    // slot (docs/hle-gaps/4.8.md 4.8.34, D): the application's handler of the media manager's mount notification
    // (0x5082ab90..0x5082acdf) posts the card-in event 324 and the card-out 325 with the switch event 0x02021518 for
    // the kind 8 (29 and 30 with 0x02021506 for the kind 4), and the media status setter (0x508295d3) stores the kind
    // 8's word 8 bytes below the kind 4's (0x620bd784, 0x620bd78c); its switch is card.slots' second (0x1518).
    // cab.copy_all: the media control's command 2, whose case of the application's switch (0x5082a670.., case 2 at
    // 0x5082a6ba) calls the DCF count (0x502f96e5) and the picture file API's copy all (0x502f92d8), E139's form;
    // S-MDAEND takes its end, the copy to the second card going through S-SASICFILE's writes (docs/hle-gaps/4.8.md
    // 4.8.35, D; X: test/test_copyall.mjs)
    card_fs: {
      native: true, hls: 'rule', second_slot: true, cab: { copy_all: 2 },
      hls_second: { kind: 8 },
      slave_file: {
        send: 0x5003A38C, send_ret: 0x5065757D, reply: 0x50658BC6,
        cci: { write: 0x5003761C, write_ret: 0x5065748C, read: 0x50037928, read_ret: 0x506574C7 },
        card_info: 0xA9E380C0, sdmem: [[0xA282B6E0, 340], [0xA282BFD8, 92], [0xA282BC40, 3]],
        buffers: { table: 0xA29107EC, count: 35, size: 32 },
        gates: { scc: [0x5067BAE8, 40], remount: [0x50657F81, 336] },
      },
    },
    // REC_FILE natively, at the addresses src/fw/facts.mjs recFileQueue reads (X: test_storage's S2 file, its Exif
    // Model 'E-M1X')
    rec_native: true,
    // the SCPU clock ticks, as on E143 (src/fw/board.mjs: the family's stands still): its start, S1 and S2 run as with
    // the clock standing still (X: bin/modelcheck.mjs). The sub-CPU link (src/dev/linkpins.mjs, src/lab/scpulink.mjs):
    // its PER_SCPU is E143's but for its pins, ready 77, request 76 and reset 57 (0x500528ac..0x500528b7, 0x50053fad, D); the GIO driver maps a
    // pin through the board variant's remap table (0x61c2299c by (0x6214512c), the variant byte BSS in the lab: table 0, which leaves
    // the three alone), its words are (0x60024054)[pin]: 0x9b80092c, 0x9b800b8c, 0x9b800bac, the level in bit 4 and the
    // output in bit 0 as on E143 (0x5004cfb1), and pin 77's slot (0x60024740)[77] = 67 is a group slot: record 0x60024814 +
    // 32 x 67 = {77, its pin word, IRQ 40, the group handler, status 0x9b801e4c, enable 0x9b801f28, type-0 bit 0x40,
    // type-1 bit 0x80}, the words shared with the group's other pins (D); the message line is port 3, the word 0x64
    // (the port byte reader 0x500486b8 reads bit 31 of 0x58..0x68, D)
    // the lens on the mount natively where asked for (OM_EMU_LENS=native; X: test/test_lens.mjs; docs/model-survey.md
    // finding 220)
    lens_native: 'option',
    // the audio hardware (AUDIO_OLD), with --audio on alone
    audio: {},
    board: {
      family: 'E144', ...MEC_BOARD_E144, audio: AUDIO_OLD, scpu: { ticks: true, events: { pending: 0x50, ports: 0x58, count: 5, irq: 166, message: 3 } },
      text_buffer: TEXT_BUFFER,
      scpu_link: {
        ready: { pin: 77, word: 0x9B800BAC, status: 0x9B801E4C, enable: 0x9B801F28, bits: [0x40, 0x80], irq: 40, shared: true },
        request: { pin: 76, word: 0x9B800B8C },
        reset: { pin: 57, word: 0x9B80092C },
      },
    },
    // the map from E139 pairs 8.12M instructions with 34 conflicts, the one from E144 5.88M with 47; through E139, 106
    // of the overrides carry, 15 against the direct map's answer and 11 fail, through E144 102, 22 and 16 (X: port.json
    // port_via.map, carried, carry_failed, bin/port.mjs with each; since the frame-wait knob left the seeds and E144's
    // rule-placed overrides went, through E139 102, 13 and 10, X). None of E139's knobs carries: the block save's
    // function and the calls before the cache flush's and the DISPLAY send's returns are not paired (carryKnob, X; the
    // DISPLAY sends are read by a rule since, src/fw/facts.mjs displaySends)
    port_via: 'E139',
    // The resource tables natively, as E144's, its notes with these addresses (D; docs/hle-gaps/4.7.md 4.7.69): the
    // loader's call 0x50021a22, sound 0's load 0x50021bb5, the guard's windows 0x500b1719 and 0x500b17a4.
    // The extract: 561 spans, 6,558,131 bytes (X)
    res_nand: {
      loader: 0x50151018, size: 0x50151DCB, read: 0x5015163F, slot: 0xA3000000, erase: 0x200, sprites: false,
      sound: { load: 0x47560000, guard: [0x47560000, 0x47B80000], end: 0x47B80000 },
      extract_sha256: '807316da1a209956641d95d45cb62e12fe2024c50d7db0e1c59259077aa6a1cc',
    },
    g4set: G4SET_UNCHECKED,
    // the SCPU's backed-up words the firmware writes and reads, [index, byte], and its writes without data or an
    // answer (src/lab/scpudev.mjs S-SCPUDEV; E143's [2, 0] and none): the time-zone record's write and read wrappers
    // at 0x5005239a and 0x500523a7 pass index 23, byte 0 (D); the dial init sends 0x21 with no data, no
    // completion and nothing waiting for it (0x50109328..0x50109342, D; its meaning is ?); port_scan false: no
    // port-scan request of E143's shape in the image (X: a byte scan for 0x5005d36a's head finds none)
    scpu: { words: [[23, 0]], quiet: [0x21], port_scan: false },
    // the SCPU block's sha256 (file offset 0x07400000, docs/om1-scpu-spec.md section 2; not in unpacked/E134, read from
    // fw/): the image S-SCPUDEV's 0xa1 is read from (src/lab/scpudev.mjs SCPU_IMAGES)
    scpu_sha256: 'dbe849ba727d546f2cb56f3d3b05a3d8d046090caf8a7375328a3510f7d473f0',
    overrides: {
      '0x5002bfb9': { to: '0x500302c9', why: 'the queue bind tables\' init (H-QUEUEBIND): the call the boot makes between its marks "QIS" and "QIE", the clear form (src/fw/facts.mjs queueBindInit, test_queuebind.mjs; D); the map gave 0x50002ad1, not that call\'s target (bin/port.mjs all, 2026-12-14)' },
      '0x5014e374': { to: '0x50109a26', why: 'the joystick decoder publish return, not paired by the map: the decoder 0x5010968f posts through 0x50109872 and 0x5010993e, whose last call, at 0x50109a1f, is the publisher 0x500228b0 with d1 0, a0 0, as E143\'s 0x5014e36d and E139\'s 0x50110803 (D; X: test_joystick)' },
      '0x5005b424': { to: '0x500527ef', why: 'PER_SCPU\'s task entry (src/lab/scpulink.mjs PER_SCPU_TASK), which neither map places right: 0x500527ef runs the reset check 0x50053f90 (pin 57 pulsed when the cause is 0 or 8) and the init 0x5005288b (pins 77 and 76 as E139\'s, the 0x85 {2} send 0x50053fd1), then loops on PER_SCPU_RECEIVE through the table machine (0x500527fe..0x50052864), as E139\'s 0x50051e16 and E143\'s 0x5005b424 (D)' },
      '0x50002b5d': { to: '0x50001ce5', why: 'the GIO init\'s slot reset (src/lab/scpulink.mjs GIO_SLOTS), which neither map places: 0x50001ce5 writes 255 and five zero words to each slot state from 0xa28a1e30, the free mark the mode function 0x5004cff0 takes a slot by, as E139\'s 0x500022c3 (D)' },
      '0x50023bab': { to: '0x5021050d', why: 'the EVF vtotal getter (display.mjs DEVICE.evf), which neither map places (E139\'s is the direct map\'s alignment 0x50021641): after the retf at 0x5021050a, `movbu (0x62316834),d1; mov 819,d2; cmp 1,d1` with 787 for mode 1 and 900 for a 20000 us period read through 0x50210666, as E139\'s 0x50021641 (D)' },
    },
  },
  E137: {
    name: 'E-M5 III', bin: 'OLY_E_137_1700_0000_0000.BIN', version: '1.7', res_block: 'blk017e0000.OE.0101.bin', checked: true,
    rom_len: 25034688, rom_sha256: '4097f57751ac30c24589448865b2824891a754744eae63ab14359fd46c1cf4be',
    // the reset head's jump into the run-time copy at 0x500000b6: mov 0x600210f9,a0; jmp (a0) (D)
    image_base: 0x60021020,
    res_len: 24465888, res_sha256: '4d0643ac1b46c33c074f5fad669d197c80a62d9590586904e68a53379ff9712f',
    // TFT 1.037M dots, EVF 2.36M dots
    panels: { tft: [720, 480], evf: [1024, 768] },
    // the start's clock prompt, as E144's (X)
    date_prompt_panel: 206,
    // the card's file system natively (src/lab/storage.mjs; X: modelcheck's card); its HLS media side by the rule
    // as E144's (hls 'rule', X: test/test_storage.mjs --hls)
    card_fs: { native: true, hls: 'rule', errlog: [ALBUM_ERRLOG] },
    // the accelerometer: as E144's (X: test/test_acc.mjs --session)
    acc_native: true,
    // REC_FILE natively, at the addresses src/fw/facts.mjs recFileQueue reads (X: test_storage's S2 file, its Exif
    // Model 'E-M5MarkIII')
    rec_native: true,
    // the DMP SMAPH-F vector GPU ("SMAPH-F" 1.1 in the library's strings, D) under the OpenVG / EGL library: its
    // render manager's init 0x611c60fc stores the register base 0x9c200000, and the ISR glue 0x60c27898 attaches its
    // three handlers (0x611c64d2, 0x611c64f2, 0x611c6512: acknowledge +0x1020, +0xc18, +0x1c and set event-flag bits 1, 2, 4) on IRQs
    // 159, 160 and 161 at level 5; the C3D driver's clock and reset code (0x60c2890b..0x60c28a0c) writes the page at +0x4000
    // (D, read in this body's run-time image). The device: src/dev/c3d.mjs
    // the lens on the mount natively where asked for (OM_EMU_LENS=native; X: test/test_lens.mjs; docs/model-survey.md
    // finding 220)
    lens_native: 'option',
    // the audio hardware (AUDIO_OLD), with --audio on alone
    audio: {},
    board: { family: 'E144', ...MEC_BOARD_E144, audio: AUDIO_OLD, c3d: { base: 0x9C200000, clock: 0x9C204000, irqs: { vg: 159, copy: 160, fill: 161 }, level: 5 } },
    // the image engine's jobs 0-10 (src/dev/fenykl/, host/dspjob.mjs). bank: the program table in the .BIN's block
    // 0x106, one 16-byte entry per job {flash address, size, 0, 0}, the flash address mapped to the block's body as
    // address - load - 0x20 (D; X: entry 8 placed at its program address runs as job 8's copy, test/test_fenykl.mjs).
    // The lab's start does not copy them to DRAM (the boot loader's step), so host/dspjob.mjs places them. programs: the DRAM address each job's setter writes to E+0x200010 (X: each setter on a zero
    // packet, host/dspjob.mjs setters), job 0 after the program list's first entry (its setter writes E+0x400000..
    // instead, D). wrappers: each job's wrapper (notation), called with a0 = the job's record; it reloads the program
    // through load (bit 1 << job of the reload mask) and calls submit (job, 0, record, flags), which copies 17 words of
    // the record into a packet from alloc and posts it to CPU 1 (D). start (a0 = packet + 8, d0 = 0, d1 = 1) calls the
    // job's setter from the table at setters. status answers the slot's bit 5, the engine's end (0x502f84dd). end is what
    // the interrupt's code calls first (0x502f77df): the go and bit 10 cleared, bit 8 set, the job's own end entry from
    // the table at 0x61e93110, and that entry's answer plus 1; where bit 0 of it is set, finisher completes the job
    // (0x502f781a). stop clears the slot (D, X: job 8 end to end). slots: the word per engine slot the start and the
    // interrupt's code read the running packet from (D)
    engine: {
      bank: 0x45b20020, programs: [0xa411f540, 0xa4170d40, 0xa41cc140, 0xa41e5540, 0xa41f9d40, 0xa420b540, 0xa4217540,
        0xa421c540, 0xa422b540, 0xa422d140, 0xa4265540],
      wrappers: [0x502f72e1, 0x502f72ee, 0x502f72fc, 0x502f7343, 0x502f738a, 0x502f73d1, 0x502f7421, 0x502f7471,
        0x502f74b8, 0x502f755b, 0x502f75a3],
      load: 0x50146040, submit: 0x502f75cb, alloc: 0x50002327, start: 0x502f8539, status: 0x502f84c5,
      end: 0x502f8484, finisher: 0x502f8468, stop: 0x502f8429, setters: 0x61e92ff0, slots: 0x8ff001b0,
    },
    // the map from E144 pairs 7.94M instructions with 107 conflicts, the one from E139 7.43M with 99; through E144, 119
    // of the overrides carry (66 not null), 14 against the direct map's answer and 12 fail, through E139 109 (64), 15
    // and 8 (X: port.json port_via.map, carried, carry_failed, bin/port.mjs with each; through E144 116 (63), 13 and 12
    // since three of E144's overrides went to rules, X). E144 is taken: E137 has its board traits where E139's differ
    // (no SCPU backup, font limit 0x9fc00; src/fw/ports.mjs FACTS) and its EVF code (the vtotal getter `mov 825,d0;
    // retf` 0x50020f74 and the period setter 0x50021078, as E144's 0x5002183a and 0x5002193e, D). None of E144's knobs
    // carries: the calls before the DISPLAY send's and the cache flush's returns and the block save's function are not
    // paired (carryKnob, X; the DISPLAY sends are read by a rule since, src/fw/facts.mjs displaySends)
    port_via: 'E144',
    g4set: G4SET_UNCHECKED,
  },
  E142: {
    name: 'E-P7', bin: 'OLY_E_142_1100_0000_0000.BIN', version: '1.1', res_block: 'blk01900000.OE.0101.bin', checked: true,
    rom_len: 26214336, rom_sha256: '5dd9af164b4590c7e82f6905c919b3cc450bb58f2d5742ab2a0e3a4eb2e26190',
    // the reset head's jump into the run-time copy at 0x500000b6: mov 0x600200f9,a0; jmp (a0) (D)
    image_base: 0x60020020,
    res_len: 22091232, res_sha256: '61d008779b2952a50936d58aa45390a7b1e918f4edcd49f20b3c82d235dac9da',
    // TFT 1.037M dots; no EVF
    panels: { tft: [720, 480], evf: null },
    // the start's clock prompt, as E144's (X)
    date_prompt_panel: 206,
    // the card's file system natively (src/lab/storage.mjs; X: modelcheck's card); its HLS media side by the rule
    // as E144's (hls 'rule', X: test/test_storage.mjs --hls)
    card_fs: { native: true, hls: 'rule' },
    // the accelerometer: as E144's, on channel 9, its axis table {-1, -2, -3} (X: test/test_acc.mjs --session)
    acc_native: true,
    // REC_FILE natively, at the addresses src/fw/facts.mjs recFileQueue reads (X: test_storage's S2 file, its Exif
    // Model 'E-P7')
    rec_native: true,
    // the lens on the mount natively where asked for (OM_EMU_LENS=native; X: test/test_lens.mjs; docs/model-survey.md
    // finding 220)
    lens_native: 'option',
    board: { family: 'E144', ...MEC_BOARD_E144 },
    // the map from E144 pairs 3.47M instructions with 116 conflicts, the one from E139 4.63M with 115, the one from
    // E137 3.92M with 141; through E144, 116 of the overrides carry (63 not null), 16 against the direct map's answer
    // and 10 fail, through E139 108 (63), 17 and 3, through E137 128 (65), 14 and 4 (X: port.json port_via.map,
    // carried, carry_failed, bin/port.mjs with each). E144 is taken: E142 has its board traits where E139's differ (no
    // SCPU backup: through E144 the four SCPU wait words stay null, through E139 they take the direct map's places,
    // src/fw/ports.mjs FACTS), and E144's get_still_info dump site carries to E142's createDate.year trace at
    // 0x50760ab2, where through E139 it lands on the WBMode trace 0x50760cc9 (D). Through any of the three the touch
    // panel's I2C write and read are E144's (0x5016c8bc, 0x5016cbe8: E144's 0x5018aab3 and 0x5018adf3 instruction for
    // instruction, D), which the map from E143 does not place (it gave the write 0x5016c69f, a reader of the
    // controller's register 0x1c14, D)
    port_via: 'E144',
    // the device open's interrupt wait (its timeout's errlog 0x37005206 expected, src/lab/display.mjs
    // EXPECTED_ERRLOG): IRQ 120 (0x5016c6d5), called at 0x50164055, the code at 0x5016406a (D); reached, X
    // the shared stand-in (G4SET_UNCHECKED); start and S1 run with it (X)
    g4set: G4SET_UNCHECKED,
    // its state block's save 0x50003994 (E144's 0x50003a64, with a time check round each callback) and the cache flush
    // in it, called from the RPC 0xc0036 handler (0x502d8a63, D) as E144's is; the power lever's off calls it after the
    // settings' save (X). By hand: the map from E144 does not pair the flush's call (carryKnob)
    cflush_returns: [0x500039E5],
    block_save: { fn: 0x50003994, returns: [0x502D8A6A] },
  },
  E140: {
    name: 'E-M10 IV', bin: 'OLY_E_140_1100_0000_0000.BIN', version: '1.1', res_block: 'blk01900000.OE.0101.bin', checked: true,
    rom_len: 26214336, rom_sha256: '5f2bfb367a7d65278fae1338bb10181ca8de8ebbd9a83f9e89bec4db9ade1fa5',
    // the reset head's jump into the run-time copy at 0x500000b6: mov 0x600200f9,a0; jmp (a0) (D)
    image_base: 0x60020020,
    res_len: 21919200, res_sha256: '483aa7d7b8b64f11d851f5e9083ceea479b22905f0b338ff9229600e5d315aa6',
    // TFT 1.037M dots, EVF 2.36M dots
    panels: { tft: [720, 480], evf: [1024, 768] },
    // the start's clock prompt, as E144's (X)
    date_prompt_panel: 206,
    // the card's file system natively (src/lab/storage.mjs; X: modelcheck's card); its HLS media side by the rule
    // as E144's (hls 'rule', X: test/test_storage.mjs --hls)
    card_fs: { native: true, hls: 'rule' },
    // the accelerometer: as E144's, its axis table E142's (X: test/test_acc.mjs --session)
    acc_native: true,
    // REC_FILE natively, at the addresses src/fw/facts.mjs recFileQueue reads (X: test_storage's S2 file, its Exif
    // Model 'E-M10MarkIV')
    rec_native: true,
    // the lens on the mount natively where asked for (OM_EMU_LENS=native; X: test/test_lens.mjs; docs/model-survey.md
    // finding 220)
    lens_native: 'option',
    board: { family: 'E144', ...MEC_BOARD_E144 },
    // the map from E142 pairs 6.56M instructions with 81 conflicts, the one from E144 3.49M with 111; through E142, 134
    // of the overrides carry (60 nulls) and none fails, through E144 118 (53) and 8 fail (X: port.json port_via.map,
    // carried, carry_failed, bin/port.mjs with each). The two ports give the same places but for three E143 addresses
    // that through E142, which has no EVF, stay unplaced: the eye-state compare 0x501e806c, which through E144 lands on
    // E140's `cmp 2,d0` after its eye reader 0x5004847f, at 0x5016fe49 (D); the eye-state setter 0x50050efd, which
    // through E144 is filled at 0x500487de, a loop of `calls (a0)`, not a setter (D; E140's stores its eye word
    // (0xa2717360) at 0x5004869b in another shape than E144's 0x5004a521, D); and the YCbCr conversion 0x501db1c8
    // (through E144 0x50165945, not checked). E142 is taken; the eye state's two addresses are open on E140
    port_via: 'E142',
    // the device open's interrupt wait (its timeout's errlog 0x37005206 expected, src/lab/display.mjs
    // EXPECTED_ERRLOG): IRQ 120 (0x5016c5a4), called at 0x50163fee, the code at 0x50164003 (D); reached, X
    // the shared stand-in (G4SET_UNCHECKED); start and S1 run with it (X)
    g4set: G4SET_UNCHECKED,
  },
  E125: {
    name: 'E-M1 II', bin: 'OLY_E_125_3700_0000_0000.BIN', version: '3.7', res_block: 'blk01600000.OE.0101.bin', checked: true,
    rom_len: 23068608, rom_sha256: '0a41fb8e1105751f7817e5664f2edf2a1bdf399f070e91b4e3c84e6943113803',
    // the reset head's jump into the run-time copy at 0x500000b6: mov 0x600210f9,a0; jmp (a0) (D)
    image_base: 0x60021020,
    res_len: 23330784, res_sha256: 'bd25f933ce5572b799776b5eaadc11876cd096e78a4182c71cebc44649ad386e',
    // TFT 1.037M dots, EVF 2.36M dots
    panels: { tft: [720, 480], evf: [1024, 768] },
    // the start's clock prompt, as E144's (X)
    date_prompt_panel: 206,
    // the card's file system natively (src/lab/storage.mjs; X: modelcheck's card); its HLS media side by the rule
    // as E144's (hls 'rule', X: test/test_storage.mjs --hls)
    // second_slot: the second card slot, its detect UI_IN's level alone (docs/hle-gaps/4.8.md 4.8.17). cab.copy_all: the
    // media control's command 2, whose case of the application's switch (0x507a0c24..) calls the picture file API's copy
    // all (0x502e8bf8, D); S-MDAEND takes its end (docs/hle-gaps/4.8.md 4.8.30; X: test/test_copyall.mjs)
    card_fs: { native: true, hls: 'rule', errlog: [ALBUM_ERRLOG], second_slot: true, cab: { copy_all: 2 } },
    // REC_FILE natively, at the addresses src/fw/facts.mjs recFileQueue reads (X: test_storage's S2 file, its Exif
    // Model 'E-M1MarkII')
    rec_native: true,
    // the lens on the mount natively where asked for (OM_EMU_LENS=native; X: test/test_lens.mjs; docs/model-survey.md
    // finding 220)
    lens_native: 'option',
    board: { family: 'E144', ...MEC_BOARD_E144 },
    // the map from E134 pairs 4.22M instructions with 28 conflicts, the one from E139 3.85M (37), from E144 4.72M
    // (51); through E134 108 of the overrides carry (54 nulls) and 7 fail, 60 lab addresses stay unplaced, through
    // E139 96 (45), 13 and 60, through E144 104 (53), 20 and 68 (X: port.json port_via.map, carried, carry_failed,
    // unmapped, bin/port.mjs with each). All three place the kernel tick init (0x50034f34) and the TFT vtotal function
    // (0x5022aaa8); only through E134 is the EVF vtotal function placed at its entry, 0x501729ab `movbu (0x6223ab28),d1;
    // mov 787,d0; cmp 1,d1` as E139's 0x50021641 (through E139 0x501729a6, a `mov 1,d0; retf` before it, through E144
    // 0x501729e0, inside it, D). E134 is taken
    port_via: 'E134',
    // three of the IMG_PRECON init's callees, which src/lab/take.mjs names in comments only (nothing on E125 reads
    // them): pinned so a re-port's seed set cannot move them again (c1e2e0c's did). E143's call row after the init's
    // `ret [],4` at 0x502a49e9 is 0x501504c0 [],0, 0x501529dc [],4, 0x5015368b [],0, 0x50154a12 [],4, 0x50150f69
    // [],4, 0x50154704 [d2,a2],12, 0x50152f4c [],4, then if d0 is 0 0x50152495 [],4; E125's after 0x501fb8ce is
    // 0x5010499d, 0x50107530, 0x501087df, 0x5010a0f6, 0x50104f54, 0x5010563f, 0x50109de9 [d2,a2],12, 0x50107d07 [],8,
    // then 0x50106e75 (D). 0x50150f69 (a 10064-byte clear and an allocation) matches neither 0x50104f54 nor 0x5010563f
    // (two-call stubs) and stays the map's
    overrides: {
      '0x5002bfb9': { to: '0x5003033b', why: 'the queue bind tables\' init (H-QUEUEBIND): the call the boot makes between its marks "QIS" and "QIE", the clear form (src/fw/facts.mjs queueBindInit, test_queuebind.mjs; D); the map gave 0x50002d3f, not that call\'s target (bin/port.mjs all, 2026-12-14)' },
      '0x50154704': { to: '0x50109de9', why: 'the call row\'s [d2,a2],12 callee: E143\'s `mov 115,d1; mov 128,d0; ...; call` allocation, `mov a0,(G); clr d0; movbu d0,(a0); call; mov (G),a0; mov d0,(4,a0); mov 1,d0; call` is E125\'s 0x50109de9 from its `mov 128,d0` on, the same tail (D; the map gave the stub 0x5010563f, `clr d0; mov d0,(G); call; ret`)' },
      '0x50152f4c': { to: '0x50107d07', why: 'the callee after the [d2,a2],12 call: E143\'s allocation and store `mov imm,d0; call alloc [d2,d3,a2],28; mov a0,(G); clr d0` has the shape of E125\'s 0x50107d07 `mov 136,d0; call 0x501075b7,[d2,d3,a2],28; mov a0,(G); clr d0` at the same place in the row (D; the map gave 0x50109de9, the row\'s [d2,a2],12 callee)' },
      '0x50152495': { to: '0x50106e75', why: 'the row\'s conditional callee (d0 0): E143\'s `mov imm,a0; clr d0; mov 4,d1; call ...,[d2,a2],8` is E125\'s 0x50106e75 `mov imm,a0; clr d0; mov 8,d1; call ...,[d2,a2],8` (D; the map gave 0x50106e66, the helper `add 500,d0; mov 1000,d1; ...; divu` that ends just before it, which the init never calls)' },
    },
    // the shared stand-in (G4SET_UNCHECKED)
    g4set: G4SET_UNCHECKED,
    extra_tasks: [
      0x5078D50B,   // OlyHfwBatteryManager's thread ("thread_entry()"), which its init creates (priority 54, stack 1792,
                    // 0x5078d2ba..d3) and starts in the camera application's start (S-CAMAPP, X); E143 has no battery
                    // manager (no "OlyHfwBatteryManager" string, X)
    ],
    // the Super Control Panel's constructor 0x50e3656c fills 13 words from +196 (0x50e366ba..0x50e366f3, the loop's
    // `cmp 13,d2` at 0x50e366f1), to +248, of an object its creators allocate with 240 bytes (0x50e3676a, 0x50e3679a:
    // D). The camera's 240-byte request gets a 2112-byte block (heapBlocks: 128 / 192, 2048 / 2112, 16384 / 16448);
    // packed at 16 bytes the last two words fell on the child object allocated next, 1 over its vtable word
    // (X: 0x50e366e7), and the panel's destructor 0x50e366fa faulted on it at 0x50e3672e
    // S-CARD's mount test (src/lab/camapp.mjs): E125's DCF remain count 0x505f49ad tests the drive status 0x5061cb03
    // returns for its error bits only, `btst 63,d0; mov 1,d1; beq` at 0x505f49d0, where E143's (0x5087d7dc) goes on
    // only with the mount bit 0x1000 set too, `btst 4096,d1; bne` at 0x5087d80a, the status's bit 12 copied from the
    // device state's bit 16 (0x508a83e7; E125's 0x5061cbb5, D). The lab's drive status is 0x8600 on both (X), so
    // getMovieTimeInMedia's count (from 0x502de73d, E143's from 0x503f1bcd) returned on E143 and on E125 counted the
    // free clusters of drive 0's volume, null in the table 0x622907d4, and divided by its zero cluster field at
    // 0x505feaf0 (X). Of the 16 bodies scanned only E125's count lacks a second test (E129's tests bit 0x80, E145's
    // and E132's `and` the error mask before `btst 4096`; X, a byte scan of the expanded images for the count's
    // property reads 0xf021, 0xf051 and the tests before them). With it the count takes its own not-mounted return
    // (its type-4 call 0x5031a8d0, as E143's 0x5087e9f5, then 0) and the start goes on (X)
    dcf_mount_test: { at: 0x505F49D0, reg: 'd0' },
  },
  E145: {
    name: 'TG-7', bin: 'OLY_E_145_1103_0000_0000.BIN', version: '1.1', res_block: 'blk01380000.OE.0101.bin', checked: true,
    rom_len: 20447168, rom_sha256: 'e52660cc0aad6057831d15f721c5d4bd159fc728cdbf78772a35ec11c33e8c47',
    // the reset head's jump into the run-time copy at 0x500000b6: mov 0x600210f9,a0; jmp (a0) (D)
    image_base: 0x60021020,
    res_len: 13577184, res_sha256: '5404cb456e2f5cddb7fa1ace6fa3210b6b2ea3e55908d71c3140434880b7fd98',
    // TFT 1.04M dots; no EVF
    panels: { tft: [720, 480], evf: null },
    // no clock prompt: the start is on the date and time setting, GUI state 0x1103 panel 232 (X)
    date_prompt_panel: null,
    // the card's file system natively (src/lab/storage.mjs; X: modelcheck's card); its HLS media side by the rule
    // as E144's (hls 'rule', X: test/test_storage.mjs --hls, docs/model-survey.md finding 157)
    card_fs: { native: true, hls: 'rule' },
    // REC_FILE natively, the E144 family's version with its loop inlining the start and the finish (src/fw/facts.mjs
    // recFileQueue; X: test_storage's session, 2026-11-16)
    rec_native: true,
    board: { family: 'E144' },
    // the field sensors' chips on their one IIC bus, index 3 (src/lab/tgsensors.mjs). The pressure chip's calibration read
    // 0x50050f1d, set-up writes 0x500510ac, measurement 0x5004eff8, data read 0x5004f094 and formula 0x5005131e (the one
    // of a board byte below 2, 0x50002662); the compass's init 0x500477e3, WHOAMI 0x500487a1, start 0x500478be and mode
    // write 0x500487c1, its task 0x5004796a, data copy 0x50047cdf and getter 0x50047951, the library's data check
    // 0x50186b6f (D)
    field_sensors: [{ channel: 4, device: 'ms5849' }, { channel: 5, device: 'compass0d' }],
    // the accelerometer's module by a request (fact acc form 'request'; docs/model-survey.md finding 202): its init
    // 0x50041611, ACC_MAIN 0x50041825, the copy 0x500418aa, answered at 0x500faf8a from the words at 0xa21c2410; the
    // boot's calls 0x50184f93, then PER_SLOPE's init 0x50184fa2 and PER_ROTATE's 0x50184fb6 (D)
    acc_native: true,
    // the map from E142 pairs 2.01M instructions with 121 conflicts, the one from E140 2.17M (116), from E144 1.83M
    // (117); through E142 120 of the overrides carry (60 nulls) and 14 fail, 77 lab addresses stay unplaced, through
    // E140 120 (60), 15 and 79, through E144 106 (53), 20 and 80 (X: port.json port_via.map, carried, carry_failed,
    // unmapped, bin/port.mjs with each). Through E142 the DB init and its flash save return are placed (0x5028eb02,
    // 0x5028eb32), through E140 and E144 not; none of the three places the touch I2C functions, which E145 lacks
    // (src/fw/facts.mjs touchDriver). E142 is taken
    port_via: 'E142',
    // the shared stand-in (G4SET_UNCHECKED)
    g4set: G4SET_UNCHECKED,
  },
  E133: {
    name: 'E-PL9', bin: 'OLY_E_133_1101_0000_0000.BIN', version: '1.1', res_block: 'blk01900000.OE.0101.bin', checked: true,
    rom_len: 26214336, rom_sha256: '8e39c335d54fd8ddea189db82fe708159f43f9995bba42c2cd47dd22b8814267',
    // the reset head's jump into the run-time copy at 0x500000b6: mov 0x604000f9,a0; jmp (a0) (D)
    image_base: 0x60400020,
    res_len: 21456352, res_sha256: 'd777456e3c2e41db6a55458cb8ec37d1a6589391f8103b3ec38be7cae59aaa43',
    // TFT 1.037M dots; no EVF
    panels: { tft: [720, 480], evf: null },
    // the start's clock prompt, as E144's (X)
    date_prompt_panel: 206,
    // the card's file system natively (src/lab/storage.mjs; X: modelcheck's card); its HLS media side by the rule
    // as E144's (hls 'rule', X: test/test_storage.mjs --hls, docs/model-survey.md finding 157)
    card_fs: { native: true, hls: 'rule' },
    // REC_FILE natively, as E130's (src/fw/facts.mjs recFileInline; X: test_storage's session, 2026-11-11)
    rec_native: true,
    board: { family: 'E144' },
    // the map from E143 pairs 1.04M instructions; from E142 2.24M with 122 conflicts, from E140 2.35M (120), from E125
    // 5.20M (84), from E145 2.04M (79); through E142 120 of the overrides carry (60 nulls) and 12 fail, through E140
    // 120 (60) and 13, through E125 131 (60) and 3, through E145 133 (72) and 6 (X: port.json port_via.map, carried,
    // carry_failed, bin/port.mjs with each). Through E142 and E140 the start runs to the session's touch start, through
    // E125 it stops at the settings store's unplaced init (E143 0x503c5473; X, the tft child with each). E142 is taken
    port_via: 'E142',
    // the shared stand-in (G4SET_UNCHECKED)
    g4set: G4SET_UNCHECKED,
  },
  E130: {
    name: 'E-M10 III', bin: 'OLY_E_130_1200_0000_0000.BIN', version: '1.2', res_block: 'blk01900000.OE.0101.bin', checked: true,
    rom_len: 26214336, rom_sha256: '8c3099214a3ec1aa29a9058997c4472072bdeddda8c8df93ec707d7a0bc31eb9',
    // the reset head's jump into the run-time copy at 0x500000b6: mov 0x604000f9,a0; jmp (a0) (D)
    image_base: 0x60400020,
    res_len: 21476832, res_sha256: 'a21935005597087e0a43f0a99cee28376c142a4e55339d76ab2ed8286228cb15',
    // TFT 1.037M dots, EVF 2.36M dots
    panels: { tft: [720, 480], evf: [1024, 768] },
    // the start's clock prompt, as E144's (X)
    date_prompt_panel: 206,
    // the card's file system natively (src/lab/storage.mjs; X: modelcheck's card); its HLS media side by the rule
    // as E144's (hls 'rule', X: test/test_storage.mjs --hls)
    card_fs: { native: true, hls: 'rule', errlog: [ALBUM_ERRLOG] },
    // REC_FILE natively (src/lab/rec.mjs; src/fw/facts.mjs recFileInline: the REC version before the E144 family's;
    // X: test_storage's session, 2026-11-11)
    rec_native: true,
    board: { family: 'E144' },
    // the map from E143 pairs 1.02M instructions; from E142 2.11M with 45 conflicts, from E140 2.15M (47), from E145
    // 1.98M (71); through E142 118 of the overrides carry (60 nulls) and 14 fail, through E140 117 (60) and 16, through
    // E145 133 (72) and 6 (X: port.json port_via.map, carried, carry_failed, bin/port.mjs with each). Through E142 and
    // E140 the start runs to the session's touch start, through E145 it stops before, at the settings store's unplaced
    // init (E143 0x503c5473; X, the tft child with each). E142 is taken
    port_via: 'E142',
    // the shared stand-in (G4SET_UNCHECKED)
    g4set: G4SET_UNCHECKED,
    // the AF module's OSD upload (camapp.mjs S-AFOSD), which neither map places, was a hand override here until the
    // rule framePlane (src/fw/facts.mjs) placed it at the same 0x50022dd8, the plane's mode-3 upload (2026-10-29)
  },
  E129: {
    name: 'TG-5', bin: 'OLY_E_129_1101_0000_0000.BIN', version: '1.1', res_block: 'blk01900000.OE.0101.bin', checked: true,
    rom_len: 26214336, rom_sha256: 'a57f3d72282b2f923bcc38e53f1159f51af708c219e065986936064ca4cf93a5',
    // the reset head's jump into the run-time copy at 0x500000b6: mov 0x604000f9,a0; jmp (a0) (D)
    image_base: 0x60400020,
    res_len: 17276384, res_sha256: '110a674b5dfe8d127eb241b24c4cb60a5675ce14a1d435687a53eb36c6663f1b',
    // the vendor's specification gives the TFT as 460K dots, not its pixel geometry (I: unchecked); no EVF
    panels: { tft: null, evf: null },
    // no clock prompt: the start is on the date and time setting, GUI state 0x1103 panel 232 (X)
    date_prompt_panel: null,
    // the card's file system natively (src/lab/storage.mjs; X: modelcheck's card); its HLS media side by the rule
    // as E144's (hls 'rule', X: test/test_storage.mjs --hls, docs/model-survey.md finding 157)
    card_fs: { native: true, hls: 'rule' },
    // REC_FILE natively, as E130's (src/fw/facts.mjs recFileInline; X: test_storage's session, 2026-11-11)
    rec_native: true,
    // the family's stub pages and the serial controllers' blocks of channels 9, 2 and 3, as E132's (its sessions write
    // those blocks and no other, X)
    board: { family: 'E144', stub_pages: [0x98800000, 0x98F20000, 0x9A200000, 0x9B800000, 0x9B801000, 0x9BC00000, 0x9BD00000, 0x9A100000, 0x98500000, 0x98600000] },
    // the map from E143 pairs 0.94M instructions; from E145 2.61M with 33 conflicts, from E142 1.76M (129), from E140
    // 1.84M (117); through E145 137 of the overrides carry (72 nulls) and 2 fail, through E142 116 (60) and 16, through
    // E140 117 (60) and 16 (X: port.json port_via.map, carried, carry_failed, bin/port.mjs with each). Through E142 and
    // E140 the display start stops at E143's EVF frame period word, which neither places (this TG-5 has no EVF),
    // through E145 (TG-7, no EVF either) it runs past it (X, the tft child with each). E145 is taken
    port_via: 'E145',
    // the shared stand-in (G4SET_UNCHECKED)
    g4set: G4SET_UNCHECKED,
    // PER_SIO's devices the lab has (src/lab/sio.mjs S-SIOIIC): the internal charger on channel 9 (S-CHARGER,
    // src/lab/charger.mjs), as E132's: its start writes register 1 and reads it back over the same transfers (X)
    sio_devices: [{ channel: 9, device: 'charger' }],
    // the field sensors' chips on their one IIC bus, index 3 (src/lab/tgsensors.mjs; the compass answers on channel 3
    // too). The pressure's measurement 0x5004e0b0: the open at 0x28 0x5004e3db, the command 0xac 0x5004e402, the 10 ms
    // timer 0x5004e41a, the 5 bytes' read 0x5004e46c, their first tested at 0x5004e3a8, the formula 0x5004e361. The
    // compass's init 0x5004720e and start 0x500472dd ask WHOAMI at 0x50047fba and set the mode at 0x50047fda. The
    // accelerometer's start 0x50041fce asks WHO_AM_I and closes channel 5 at 0x50041fff; its failure path closes channel
    // 3 at 0x50042019, which left the controller held for good (D). Its samples (fact acc form 'pin';
    // docs/model-survey.md finding 202): pin 105's callback 0x50042031 starts the task 0x50041be9, which reads them at
    // 0x5004204e; the readers take the last one at 0x50041930. The boot calls the module's init at 0x50176d9a, then
    // PER_SLOPE's (0x50176daa) and PER_ROTATE's (0x50176dbe)
    field_sensors: [{ channel: 3, device: 'abs5' }, { channel: 4, device: 'compass04' }, { channel: 5, device: 'lis331' }],
    acc_native: true,
  },
  E132: {
    name: 'TG-5 (KOUICHIRO)', bin: 'OLY_E_132_1300_0000_0000.BIN', version: '1.3', res_block: 'blk01900000.OE.0101.bin', checked: true,
    rom_len: 26214336, rom_sha256: 'e3ecb52bb83d376ff97b2543293e7a20c44490671fae5c1ebad327c8584c09f7',
    // the reset head's jump into the run-time copy at 0x500000b6: mov 0x604000f9,a0; jmp (a0) (D)
    image_base: 0x60400020,
    res_len: 18550240, res_sha256: 'd0fa5807f2e4fbbf384b464082c35a9a59355c12fb73830987d15d08d4b162bc',
    // a TG-5 (the reply's model_name TG-5(KOUICHIRO)): its TFT of 460K dots, no geometry given; no EVF
    panels: { tft: null, evf: null },
    // no clock prompt: the start is on the date and time setting, GUI state 0x1103 panel 232 (X)
    date_prompt_panel: null,
    // the card's file system natively (src/lab/storage.mjs; X: modelcheck's card); its HLS media side by the rule
    // as E144's (hls 'rule', X: test/test_storage.mjs --hls, docs/model-survey.md finding 157)
    card_fs: { native: true, hls: 'rule' },
    // REC_FILE natively, as E130's but through rec_file_destination_record (src/fw/facts.mjs recFileInline; X:
    // test_storage's session, 2026-11-16)
    rec_native: true,
    // the family's stub pages (src/fw/board.mjs FAMILIES.E144) and the register blocks of the serial controllers its
    // channels use once PER_SIO's channel map is set (H-SIOMAP, src/lab/sio.mjs): channel map 0x604aa840 (core 0's,
    // the setter's table 0x604aa830 / 0x604aa86c), channel 9 -> index 7, 2 -> index 2 and 3, 4 and 5 -> index 3, and
    // the driver's register table 0x604aa1a8 (132 bytes an index): index 7's registers at 0x9a100000.., index 2's at
    // 0x98500000.., index 3's at 0x98600000.. (D). The driver's configurations write them (I: the pages keep what is
    // written, as the family's). The transfers on channel 9 are the charger's and those on 3, 4 and 5 the pressure
    // sensor's, the compass's and the accelerometer's, all served by S-SIOIIC with the chips of sio_devices and
    // field_sensors below; on channel 2 the panel's
    board: { family: 'E144', stub_pages: [0x98800000, 0x98F20000, 0x9A200000, 0x9B800000, 0x9B801000, 0x9BC00000, 0x9BD00000, 0x9A100000, 0x98500000, 0x98600000] },
    // as E129, a TG-5 whose main block has E129's size and base: E145 is taken; the map from E145 pairs 2.68M
    // instructions with 20 conflicts, 137 of the overrides carry (72 nulls) and 2 fail (X: port.json port_via.map,
    // carried, carry_failed); the other references were not measured
    port_via: 'E145',
    // the shared stand-in (G4SET_UNCHECKED)
    g4set: G4SET_UNCHECKED,
    // PER_SIO's devices the lab has (src/lab/sio.mjs S-SIOIIC): the internal charger on channel 9 (S-CHARGER,
    // src/lab/charger.mjs), which the charger init 0x5003fa04 configures (0x5003fa27: channel 9 at 400 kHz, D) and the
    // camera application's start writes and reads back (X). The charger request 0x5003fa92: its table of register
    // values 0x5003fb04..0x5003fb84, the address bytes 0x36 at 0x5003faeb and 0x37 at 0x5003fc2b, the read-back test
    // 0x5003fc70..7e (a mismatch to the error path 0x5003fe6e(2)), the type-2 read 0x5003fc87..0x5003fd12, the
    // completion waits' errlogs 0x1d003003 / 0x1d003004; the IIC layer's write 0x5004ba70 and write-read 0x5004bac8
    // (its restart list through 0x5004ba5c -> 0x500505e1 mode 2) start the driver's 0x500506cb and 0x500509be with a1
    // 0 (the polled path 0x50050821), and the interrupt's ends 0x50051719..0x50051770 and 0x500519f2..0x50051a84
    // dispatch through 0x50051814 (D)
    sio_devices: [{ channel: 9, device: 'charger' }],
    // the field sensors' chips on their one IIC bus, index 3 (src/lab/tgsensors.mjs), as E129's, each function 0x24
    // lower (the pressure's measurement 0x5004e08c, D)
    field_sensors: [{ channel: 3, device: 'abs5' }, { channel: 4, device: 'compass04' }, { channel: 5, device: 'lis331' }],
    acc_native: true,
  },
  E118: {
    name: 'E-M5 II', bin: 'OLY_E_118_4100_0000_0000.BIN', version: '4.1', res_block: 'blk01460000.OE.0101.bin', checked: true,
    rom_len: 21364672, rom_sha256: 'ecd9603c4a264a358d91ef110a05f9236055e6369399f7c7de5985b21a2fd96a',
    // the reset head's jump into the run-time copy at 0x500000d1: mov 0x60021114,a0; jmp (a0) (D)
    image_base: 0x60021020,
    res_len: 19291104, res_sha256: 'b1e448561edfc9c56a08fd5fa5c3d6307fc4741149bb40d951940e82364ccc5f',
    // TFT 1.037M dots, EVF 2.36M dots
    panels: { tft: [720, 480], evf: [1024, 768] },
    // the card native since 2026-10-30 (docs/model-survey.md finding 50): its SD driver switches a card line through
    // the sub-CPU (src/lab/storage.mjs S-SDSWITCH) and its movie record time divides by the movie info's frame rate,
    // 0 before a movie take, the MN103's DIVU by 0 (A-CPU-DIV0 under lenient, docs/model-survey.md finding 59); the
    // blank 8 GiB card formatted FAT32 'NO NAME' at 8192 with 32 KiB clusters, 2116 shots and 0:37:19 from it, S2's
    // file read back (X: bin/modelcheck.mjs, the OSD records); its HLS media side read by the rule as E122's (hls 'rule', X:
    // test/test_storage.mjs --hls)
    card_fs: { native: true, hls: 'rule' },
    // REC_FILE records S2's file natively, its header the header maker's (X: test_storage's S2 file, its Exif Model
    // 'E-M5MarkII', the firmware's count and directory entry; docs/model-survey.md finding 146)
    rec_native: true,
    board: { family: 'E118', ...LENS_BOARD_E118 },
    lens_native: true, lens_driver: LENS_DRIVER_E118,
    // UI_IN's port init (called at 0x50167457): it takes the board's group-0 key table into 0x6182fe9c (0x5016a6da),
    // which the dispatch of a code to its callbacks reads (0x5016a847), and registers the port callback (0x5016a7e8) (D)
    uiin_port_init: 0x5016A6BE,
    // the image engine, as E122's (D; X: test/test_fenykl.mjs --copy); its init loads ten programs (0x5045f6a5..)
    engine: {
      bank: 0x43e60020, entries: 18, irq: 106,
      programs: { 7: 0xa3222c00, 8: 0xa3240c00, 9: 0xa325d800, 10: 0xa326fc00, 11: 0xa3282800, 12: 0xa3287800, 13: 0xa3290400,
        15: 0xa329bc00, 16: 0xa32b0400, 17: 0xa32b3400 },
      wrappers: { 15: 0x5045f80c }, submit: 0x5045f87a, alloc: 0x50002432, start: 0x5046054d, status: 0x50460518,
      handler: 0x5045f9f1, setters: 0x615de324, running: 0x8ff00194,
    },
    // the start's clock prompt (the unset clock's warning over the shooting screen; src/lab/play.mjs live_switch): GUI
    // state 0x0108 panel 206, where E143's is 324 (X: ShowPanelEx(206) at the start, the frame's orange clock and Y/M/D,
    // then panel 10 about 3 s of lab time on; docs/hle-gaps/4.9.md 4.9.5)
    date_prompt_panel: 206,
    // through E122 (port_via): the family's reference, whose overrides it takes over (the evidence at E122's entry)
    port_via: 'E122',
    // as E122's (src/fw/models.mjs E122, the evidence there): the reset path's early driver inits, the table walk
    // 0x50065a9d (called at 0x50000293; the same code as E122's 0x50062ed4, X: twin.mjs bytes with the calls and addresses
    // masked), no disp_sync module ("disp_sync_work" absent, X), the frame period assumed (A-PERIOD; the rule reads no
    // period word on it either, src/fw/facts.mjs framePeriod null, X)
    boot_drivers: 0x50065A9D,
    disp_sync_init: false,
    frame_period_us: { tft: 16683, evf: 16683 },
    // the dial init 0x5016558b takes one fixed id table, 0x601b1e58 (`mov 0x601b1e58,d0` for its slot set-up from 0xa1c184a8), with
    // no board select and no table pointer (D): src/lab/menu.mjs dial_init runs it alone
    dial: { table_ptr: null, table0: 0x601B1E58 },
    // E122's display task (src/fw/models.mjs E122): the static task table's row 0x51, whose entry word (image offset
    // 0x18f70, as on E122 and E120) holds 0x602f3fed (D), which the display task init starts (X: the kernel's start of
    // it from that step); the same opening as E122's 0x502f90f5 in another order (D), which the map does not pair
    extra_tasks: [0x502D2FCD],
    g4set: G4SET_UNCHECKED,
    // the touch panel runs (no touch: false) since 2026-11-10 (docs/model-survey.md findings 84 to 89): as E122's, and
    // its own power-up list's INT waits (src/fw/facts.mjs touchIntWait, inline), register list (touchRegList,
    // S-TPREGLIST) and controller version (src/lab/touchpanel.mjs 0x1c14)
    frame_plane: null,
    // no position switch but the mode dial: neither E122's compensation dial (0x1905) nor its creative dial (0x1906) is
    // in E118's UI_IN tables (X: the lab's reading of them, src/lab/play.mjs)
    switch_idle: null, comp_dial: null,
    creative_dial: null,
    overrides: {
      '0x5014b7c7': { to: '0x5016558b', why: 'the dial init (DIAL_INIT): the dial module init, which sets up the dial slots from 0xa1c184a8 with the fixed id table 0x601b1e58 (D); E122\'s, which selects a table by board, does not carry (menu)' },
      '0x5002e758': { to: '0x5004c674', why: 'LEVEL_HANDLERS[2]: the kernel\'s level-handler table kcb[88] after its init holds 0x5004c674 (X); the leg map put levels 2 and 3 on level 1\'s handler and levels 4 and 5 one handler late (irq)' },
      '0x5002e715': { to: '0x5004c636', why: 'LEVEL_HANDLERS[3]: the kernel\'s level-handler table kcb[88] after its init holds 0x5004c636 (X); the leg map put levels 2 and 3 on level 1\'s handler and levels 4 and 5 one handler late (irq)' },
      '0x5002e6d2': { to: '0x5004c5f8', why: 'LEVEL_HANDLERS[4]: the kernel\'s level-handler table kcb[88] after its init holds 0x5004c5f8 (X); the leg map put levels 2 and 3 on level 1\'s handler and levels 4 and 5 one handler late (irq)' },
      '0x5002e68f': { to: '0x5004c5ba', why: 'LEVEL_HANDLERS[5]: the kernel\'s level-handler table kcb[88] after its init holds 0x5004c5ba (X); the leg map put levels 2 and 3 on level 1\'s handler and levels 4 and 5 one handler late (irq)' },
    },
  },
  E122: {
    name: 'PEN-F', bin: 'OLY_E_122_3101_0000_0000.BIN', version: '3.1', res_block: 'blk01460000.OE.0101.bin', checked: true,
    rom_len: 21364672, rom_sha256: 'a2eb1d1f1afe47cce148e9aae0a04dfb82547d9de9437d342e012341140913f4',
    // the reset head's jump into the run-time copy at 0x500000b6: mov 0x600210f9,a0; jmp (a0) (D)
    image_base: 0x60021020,
    res_len: 19767776, res_sha256: '8509050a3374abf6237254ad0a2627fa33aaccf7612e2dafae7e6ba481e77407',
    // TFT 1.037M dots, EVF 2.36M dots
    panels: { tft: [720, 480], evf: [1024, 768] },
    // the card native since 2026-10-30 (docs/model-survey.md finding 41): src/fw/facts.mjs fileSystem reads the family's
    // forms; the blank 8 GiB card formatted FAT32 'NO NAME' at 8192 with 32 KiB clusters, 1470 shots and 0:37:19 from
    // it, S2's file read back (X: bin/modelcheck.mjs, the OSD records)
    // hls 'rule': the HLS media side (Format from Card Setup, the card out and in; src/lab/media.mjs S-MDAEND and
    // S-MEDIA) at the addresses src/fw/facts.mjs mediaHls reads (fact 'media'), since 2026-11-10 (docs/model-survey.md
    // findings 124 to 129; X: test/test_storage.mjs --hls)
    card_fs: { native: true, hls: 'rule' },
    // REC_FILE records S2's file natively, its header the header maker's (X: test_storage's S2 file, its Exif Model
    // 'PEN-F', the firmware's count and directory entry; docs/model-survey.md finding 146)
    rec_native: true,
    board: { family: 'E118' },
    // the image engine (src/dev/fenykl/, host/dspjob.mjs; docs/model-survey.md finding 204): the older kind as E137's, with
    // one slot and IRQ 106 (attached at level 4, 0x504786d9). bank: the program table in the .BIN's third block, as
    // E137's; entries: its length, indexed by the resource id of group 0x8007, whose five resident programs the driver's
    // init loads at `programs` (0x50478707..0x50478782, each the address its setter writes to 0x9d200010; the other
    // ids are a stub of 24 words, but on E118, which loads ten), D. wrappers: the copy's, job 15 = id 16 less 1, whose setter
    // 0x50479112 writes source, destination and length; it submits them and copies the destination's ends outside
    // whole 16-byte lines itself (D, X: test/test_fenykl.mjs --copy). submit, alloc, start, status: as E137's; handler: IRQ 106's, which
    // reads the running job's packet from the word `running` (D). setters: the start's table by job
    engine: {
      bank: 0x44040020, entries: 18, irq: 106,
      programs: { 7: 0xa2d63c00, 13: 0xa2d81c00, 15: 0xa2d8d400, 16: 0xa2da1c00, 17: 0xa2da4c00 },
      wrappers: { 15: 0x50478823 }, submit: 0x50478891, alloc: 0x50002439, start: 0x504791ff, status: 0x504791ca,
      handler: 0x50478a08, setters: 0x616000dc, running: 0x8ff00194,
    },
    // the start's clock prompt (the unset clock's warning over the shooting screen; src/lab/play.mjs live_switch): GUI
    // state 0x0108 panel 206, where E143's is 324 (X: ShowPanelEx(206) at the start, the frame's orange clock and Y/M/D,
    // then panel 10 about 3 s of lab time on; docs/hle-gaps/4.9.md 4.9.5)
    date_prompt_panel: 206,
    // the map from E143 leaves 116 of the lab's addresses unplaced; through E125 113 (107 of its overrides carried, 62
    // nulls, 26 failed), through E130 114 (122 carried, 71 nulls, 18 failed); through E142, E137, E144 and E140 the
    // port stops at the hardware-timer rule on a carried place (X: bin/port.mjs with each). E130 is taken, the family's
    // reference for E118 and E120 (port_via E122), with E122's own overrides first
    port_via: 'E130',
    overrides: OVERRIDES_E122,
    // the creative dial (src/lab/play.mjs creative_dial): UI_IN's 0x1906 on five bits, answered through 0x50177f87's
    // value table as 0x1905 below (its pointers at 0x615fcc00, 0x50178006; D). A turn to position k sets setting 906, and 1083 with
    // it, to 976, 910, 907, 908, 909 for k = 0..4 (X), ids the build names (src/fw/setnames.mjs, D):
    // MODE_COLORTONE_DIAL_MONOCHROME_CREATOR, _COLOR_CREATOR_2, _NEUTRAL, _ART and _COLOR_CREATOR. The application opens
    // the page of each but NEUTRAL (X: panels 25, 129, 82 and 129; "Mono Profile 1" in the Super Control Panel at 0,
    // "Pop Art" at 3), so 0, 1, 3 and 4 have E147's labels. A turn while such a page is open is acted on when the page
    // closes, by OK or by itself (X); what holds it is ?
    creative_dial: { labels: ['MONO', 'COLOR', 'NEUTRAL', 'ART', 'CRT'] },
    // the exposure compensation dial (src/lab/play.mjs comp_dial): UI_IN's 0x1905 on bits 0..18 of group 9, polarity 1
    // (its tables, X). UI_IN's level getter 0x50177e44 answers it through 0x50177f87: the board's value table (the
    // pointers at 0x615fcbf0, 0x50177fdc) at the decoded position's index (byte 0xa1c5802d, 19 for none; D). A turn to
    // position k sets the exposure compensation, setting 2 (E143's MODE_EXPREV; E122's build has no name at that id; in
    // 1/256 EV), natively to 768 - 256 k / 3:
    // +3.0 EV at 0, 0 at 9, -3.0 at 18, and the start sets it from the dial too (X: test_compdial.mjs, every position,
    // with the shooting screen's plan following). The dial stands at 0 EV unless it is turned: the lab's default idle
    // position, the second, is +2.7 EV. Which way round it turns on the body is not in the firmware (?)
    switch_idle: { 0x1905: 9 },
    comp_dial: { labels: Array.from({ length: 19 }, (_, k) => (k === 9 ? '0.0' : `${k < 9 ? '+' : '-'}${(Math.abs(9 - k) / 3).toFixed(1)}`)) },
    // the early driver inits the reset path runs through 0x50062ed4 (called at 0x50000278, before the kernel): four
    // entries of the table 0x6012b74c, of which 0x50001b8d does the work (the GIO pins' configuration, 0x9b800000 and
    // 0x9b801000, and at 0x50001e0d..0x50001e6c the timer pool: its 15 records and the free masks 0xa1c3ac48 = 0x7fff,
    // 0xa1c3ac4c = 0x3f) and the other three return (D). The software-timer init allocates its channels from that pool
    // and logs 0x19001802 when it finds none free (0x5006600d, X: without the step); the lab's start enters at the
    // kernel, so H-DRVINIT runs it (src/lab/display.mjs)
    boot_drivers: 0x50062ED4,
    // no disp_sync module of E143's form (0x507f2fe0, its work table "disp_sync_work": no such string, X); its display
    // module keeps a disp_sync parameter of its own (disp_update_image_disp_sync_param, 0x502cb203.., D), so the display
    // start has no disp_sync init to run (src/lab/display.mjs)
    disp_sync_init: false,
    // A-PERIOD: the TFT's and the EVF's vtotal functions return constants (0x50302e5f 495 lines, 0x502fa8eb 825, D) and
    // no frame period getter follows them (src/fw/facts.mjs framePeriod null, X); the period is ?, the lab assumes E143's
    // TFT period word's 16683 us (59.94 Hz) for both, which sets only the lab clock's line time
    frame_period_us: { tft: 16683, evf: 16683 },
    // the dial-table select (src/lab/menu.mjs dial_init), of a form src/fw/facts.mjs dialSelect and dialStore do not
    // read: the dial module init 0x50176f46 (E143's DIAL_INIT's place, src/fw/overrides-E122.mjs) stores the board's id
    // table from the preloaded table 0x615fc838 into 0xa1c57f34, indexed through 16 {board byte, index} pairs at
    // 0x601c2fec (D). The board byte is 4: H-DRVINIT's board-id read (0x50001d91) packs three strap pins' level bits,
    // which the lab stub reads 0, and maps id 0 to 4 through the pairs at 0x60026864 (0:4, 3:3, 5:1, 6:2, 7:0; any other
    // id halts at 0x50002388, D); board 4 takes index 1, the table 0x601c3054 (X). Which revision a PEN-F has is ?
    dial: { select: 0x50176F46, select_end: 0x59, table_ptr: 0xA1C57F34, table0: 0x601C3054, board: 4 },
    // the shared stand-in (G4SET_UNCHECKED)
    g4set: G4SET_UNCHECKED,
    // no frame plane of E143's form (src/lab/camapp.mjs S-TAKEFRAME, S-AFOSD): src/fw/facts.mjs framePlane reads none and
    // the map places neither the frame display mode set (E143 0x500256d9) nor the AF upload (0x500257ce) (X); where its
    // AF frames are drawn is ?
    frame_plane: null,
    // the touch panel runs (no touch: false) since 2026-11-10 (docs/model-survey.md findings 84 to 89): its open
    // read by its form (src/fw/facts.mjs touchOpen), the gesture mask's word at its set's store (touchMask), HFW's
    // callback and statuses at the map's places; before, the open was unplaced and the map's mask word another word
    // (X: port.json)
    extra_tasks: [
      0x502F90F5,   // a display task (static row 0x51, stack 0x800) that the display task init starts (OlyTaSt at
                    // 0x502f8f6a, after its mailbox 0x5004adef); it waits on the flag in 0x60041034 and drives the VSC
                    // driver's 0x503078b9 and 0x5030a68b (D); no E143 code pairs with it (X: xwhere)
    ],
  },
  E120: {
    name: 'E-M10 II', bin: 'OLY_E_120_1400_0000_0000.BIN', version: '1.4', res_block: 'blk01460000.OE.0101.bin', checked: true,
    rom_len: 21364672, rom_sha256: '309682c05a96d3079ebcae598169d487fea7f8b2531d8ae99445d63e80ea7a39',
    // the reset head's jump into the run-time copy at 0x500000d1: mov 0x60021114,a0; jmp (a0) (D)
    image_base: 0x60021020,
    res_len: 18415584, res_sha256: 'f12ebf2598496f11bfdecff105f933a9f60c2cfff6a479258e9c6c34cb9236f0',
    // TFT 1.037M dots, EVF 2.36M dots
    panels: { tft: [720, 480], evf: [1024, 768] },
    // the card native since 2026-10-30 (docs/model-survey.md finding 50): the play bring-up mounts it, the blank 8 GiB
    // card formatted FAT32 and DCF folder 100, file 1 (X: a play session per device, and modelcheck's path, finding
    // 56); its HLS media side read by the rule as E122's (hls 'rule', X: test/test_storage.mjs --hls)
    card_fs: { native: true, hls: 'rule' },
    // REC_FILE records S2's file natively, its header the header maker's (X: test_storage's S2 file, its Exif Model
    // 'E-M10MarkII', the firmware's count and directory entry; docs/model-survey.md finding 146)
    rec_native: true,
    board: { family: 'E118' },
    // the image engine, as E122's (D; X: test/test_fenykl.mjs --copy)
    engine: {
      bank: 0x43e60020, entries: 18, irq: 106,
      programs: { 7: 0xa3222c00, 13: 0xa3240c00, 15: 0xa324c400, 16: 0xa3260c00, 17: 0xa3263c00 },
      wrappers: { 15: 0x5043bd3f }, submit: 0x5043bdad, alloc: 0x5000245b, start: 0x5043c71b, status: 0x5043c6e6,
      handler: 0x5043bf24, setters: 0x615dfb40, running: 0x8ff00194,
    },
    // the start's clock prompt (the unset clock's warning over the shooting screen; src/lab/play.mjs live_switch): GUI
    // state 0x0108 panel 206, where E143's is 324 (X: ShowPanelEx(206) at the start, the frame's orange clock and Y/M/D,
    // then panel 10 about 3 s of lab time on; docs/hle-gaps/4.9.md 4.9.5)
    date_prompt_panel: 206,
    // through E122 (port_via): the family's reference, whose overrides it takes over (the evidence at E122's entry)
    port_via: 'E122',
    // as E122's (src/fw/models.mjs E122, the evidence there): the reset path's early driver inits, the table walk
    // 0x50064732 (called at 0x50000293; the same code as E122's 0x50062ed4, X: twin.mjs bytes with the calls and addresses
    // masked), no disp_sync module ("disp_sync_work" absent, X), the frame period assumed (A-PERIOD; the rule reads no
    // period word on it either, src/fw/facts.mjs framePeriod null, X)
    boot_drivers: 0x50064732,
    disp_sync_init: false,
    frame_period_us: { tft: 16683, evf: 16683 },
    // the dial init 0x5015d3a6 takes one fixed id table, 0x601a8810 (`mov 0x601a8810,d0` for its slot set-up from 0xa1c17b80), with
    // no board select and no table pointer (D): src/lab/menu.mjs dial_init runs it alone
    dial: { table_ptr: null, table0: 0x601A8810 },
    // E122's display task (src/fw/models.mjs E122, E118): the static task table's row 0x51, whose entry word (image
    // offset 0x18f70) holds 0x602e7a9d (D), which the display task init starts (X: the kernel's start of it from that step)
    extra_tasks: [0x502C6A7D],
    g4set: G4SET_UNCHECKED,
    // the touch panel runs (no touch: false) since 2026-11-10, as E122's (docs/model-survey.md findings 84 to 89)
    frame_plane: null,
    // no position switch but the mode dial: neither E122's compensation dial (0x1905) nor its creative dial (0x1906) is
    // in E120's UI_IN tables (X: the lab's reading of them, src/lab/play.mjs)
    switch_idle: null, comp_dial: null,
    creative_dial: null,
    overrides: {
      '0x5014b7c7': { to: '0x5015d3a6', why: 'the dial init (DIAL_INIT): the dial module init, which sets up the dial slots from 0xa1c17b80 with the fixed id table 0x601a8810 (D); E122\'s, which selects a table by board, does not carry (menu)' },
      '0x51049ebb': { to: '0x508eaf45', why: 'CA_MAIN, the camera application\'s main task: its object of 68 bytes created, its constructor 0x5090c80e and run 0x5090c824 called, then 0x508eafe2, as E122\'s 0x50b738ce in short call forms (D); neither map places it (camapp)' },
      '0x5002e758': { to: '0x5004c624', why: 'LEVEL_HANDLERS[2]: the kernel\'s level-handler table kcb[88] after its init holds 0x5004c624 (X); the leg map put levels 2 and 3 on level 1\'s handler and levels 4 and 5 one handler late (irq)' },
      '0x5002e715': { to: '0x5004c5e6', why: 'LEVEL_HANDLERS[3]: the kernel\'s level-handler table kcb[88] after its init holds 0x5004c5e6 (X); the leg map put levels 2 and 3 on level 1\'s handler and levels 4 and 5 one handler late (irq)' },
      '0x5002e6d2': { to: '0x5004c5a8', why: 'LEVEL_HANDLERS[4]: the kernel\'s level-handler table kcb[88] after its init holds 0x5004c5a8 (X); the leg map put levels 2 and 3 on level 1\'s handler and levels 4 and 5 one handler late (irq)' },
      '0x5002e68f': { to: '0x5004c56a', why: 'LEVEL_HANDLERS[5]: the kernel\'s level-handler table kcb[88] after its init holds 0x5004c56a (X); the leg map put levels 2 and 3 on level 1\'s handler and levels 4 and 5 one handler late (irq)' },
    },
  },
};
export const codeOf = (m) => 'E' + m.bin.slice(6, 9);
export const romPath = (m) => `unpacked/${codeOf(m)}/${m.bin}.blk00000000.OE.0100.bin`;
// the main code block's container tail (32 bytes, src/fw/olyfw.mjs), which provisioning keeps beside the blocks; a
// checkout provisioned before it has none, and reads it from the .BIN (checks/lib/env.mjs loadRomTail)
export const tailPath = (m) => `unpacked/${codeOf(m)}/${m.bin}.blk00000000.tail.bin`;
export const resPath = (m) => `unpacked/${codeOf(m)}/${m.bin}.${m.res_block}`;
// the NAND extract of a body that gives res_nand (src/fw/labfw.mjs labNand, made at provisioning), else null. The name
// changes with what nandExtract keeps (2: Grainy Film's grain, until then .nand.bin; 3: every image; 4: C3D's sprites;
// 5: the setting names), so an extract an older checkout made is not taken for this one's: it counts as missing and is
// made again (host/firmware.mjs provision), and the older file stays for a checkout that shares the directory
export const nandPath = (m) => (m.res_nand ? `unpacked/${codeOf(m)}/${m.bin}.nand5.bin` : null);
// the SCPU block of a body that gives scpu_lle, else null
export const scpuPath = (m) => (m.scpu_lle ? `unpacked/${codeOf(m)}/${m.bin}.${m.scpu_lle.block}` : null);
