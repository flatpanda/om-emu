#!/usr/bin/env node
// A scripted, headless play session: the tokens of --script FILE, then those on the command line, run in order on the
// play runtime's Player in this process (no HTTP server), each step's record one JSON line on stdout and a summary
// line at the end; the human lines on stderr. The module is host/session.mjs openSession, the supported scripting API
// (emu/README.md "Scripted sessions").
//   node emu/bin/session.mjs [--model CODE] [--patch FILE... | --main FILE] [--card FILE] [--no-card] [--card-locked]
//                            [--card-put DOS/PATH=LOCAL]... [--card-dir DIR]... [--card-get DOS/PATH=LOCAL]...
//                            [--mod-code 0xLO-0xHI]... [--nvram off|FILE]
//                            [--loaded auto|on|off] [--sec-ready] [--cpu-faults strict|lenient|report] [--strict on|cache|off] [--creative-dial K] [--held KEY]... [--lens KEY|none|list] [--nand extract|bin] [--a15 auto|off|on] [--device tft|evf]
//                            [--hdmi off|on] [--usb cable|host|storage|charger] [--battery PERCENT[:RATE]|silent|empty] [--rotate auto|off|on] [--cpu2 auto|stand-in|native] [--loader stand-in|native] [--jpeg blocks|full] [--lv-frames auto|off|on] [--speaker-drc off|on] [--af stand-in|native] [--dml scene|net|auto] [--wifi stand-in|native] [--irq any] [--time lab|machine [--insn-ns NS]]
//                            [--camapp auto|1|2|3] [--play-native auto|on|off] [--lang CODE] [--sleep off|on]
//                            [--osd-errors fail|report] [--on-reset fail|restart] [--frame-errors fail|report] [--mask-report] [--image-requests]
//                            [--settle MS] [--out DIR] [--script FILE]... [TOKEN...]
// --rotate runs PER_ROTATE natively (play's --rotate, H-ROTINIT; auto by default: on where the lab has the body's
// accelerometer, src/fw/models.mjs acc_native; off keeps the orientation at 0), and tilt:roll=R[,pitch=P] is the play
// input tilt (degrees), which waits its own lab time; on E129, E132 and E145 also heading=H, 0 to below 360: the way
// the lens points for the camera's compass, north at the start.
// --sleep on lets the camera sleep as its firmware does, inside the session, after MODE_SLEEP's time without a key (a minute
// on a blank camera). On E143, E146 and E147 a half press, a key, a control dial or the power lever wakes it, and any other
// input is refused while it sleeps; on E144 and E148 any input wakes it. After 300 s asleep it powers itself off, and the
// session is closed as after power:off: restart (in the players also the power lever) starts it again, a key does not.
// Off, the default, keeps it awake (H-AWAKE).
// --loader native (E143, E146, E147; off by default): CPU 2 reads the boot's sections from the serial NOR flash itself and
// their constructors run natively beside CPU 0's start (src/lab/loader.mjs): a patched build whose code runs in a section
// that is not loaded yet, as on a camera that then crashes, stops there with the section named.
// --jpeg full: a picture's file has all its detail, at the size and quality the camera is set to, as in the two players
// (some seconds of CPU a picture); blocks, the default here: 1600 x 1200 with each 8 x 8 block its mean.
// --lv-frames auto, the default (E143, E146, E147 with TAKE native): while subject detection is on and the scene is in the
// live view (scene:), the live view's frames run through the firmware's frame sequencer, so that the camera's own
// tracking runs and S1 focuses on the subject it chose (src/lab/take.mjs S-THRSRC); on runs them always, slower; off never.
// --speaker-drc on (E143, E146, E147; off by default): the sound IC's level control on the speaker, which the camera
// has on (src/lab/codecfx.mjs A-WM8946-4): quiet sounds up to 19.5 dB louder, loud ones held at one level.
// --af native (E143, E146, E147 with TAKE and CPU 1 native; off by default): C-AF runs in the camera's own phase AF task,
// on frames whose defocus follows from the scene's distance and the lens's position (src/lab/afnative.mjs); slower.
// --dml net (E143, E146, E147; scene by default): subject detection finds what the subject network in the user's firmware
// finds in the picture, not the scene's own subjects where they are; auto: only for a picture of the user's own in which
// no subject is marked. It takes one to two seconds of CPU for each picture and kind, so a scene that moves runs far slower
// than a camera (15 pictures a second). A weak subject takes up to 11 pictures, 0.7 s, to appear, and lone frames may blink.
// --lens KEY puts a lens on the mount (play's --lens: a key of --lens list, or a part only one has); --nand bin reads the
// whole NAND from the model's .BIN, for a record the unpacked extract does not keep (src/fw/nand.mjs).
// --card-dir puts every file under DIR on the card; --mod-code names RAM a mod loads its own code into (H-MODCODE).
// --irq any, the default and the only choice, accepts interrupts at every instruction boundary where PSW IE and IM
// allow it (emu/ARCHITECTURE.md F03; the TB-layout look model, tb, was removed on 2026-12-14).
// --osd-errors fail, the default, fails a step in which the OSD engine refused a picture (no body's stock screens
// have one: host/session.mjs osdFail); report only lists them.
// --frame-errors report, the default, says in the records, the summary and the last line when the display's composite was
// refused (the frame then stays the last one drawn: a stock screen the lab cannot compose, host/session.mjs frameFail)
// and marks a shot of such an older frame (stale); fail fails both steps.
// --mask-report adds the longest stretches the firmware ran with interrupts masked to each record (masked) and the
// longest of the run to the summary (masked_longest) and to a line of its own; it never fails a step.
// --image-requests adds the image library's requests to each record (image_requests: kind, name, unit, stage, mode, first
// source; src/lab/imgwatch.mjs) and names the newest one where a device refuses a run.
// Refused on E118, E120 and E122, whose library has no dispatch of the form it reads.
// --on-reset fail, the default, fails a step in which the firmware asks for the camera's reset (a crash's end, or a
// card mod's own restart); restart starts the camera again within the step, with --card's card and --nvram's settings
// (A-RESET-1), and lists each in the step's reset and the summary's resets: check there that only the wanted ones came.
// --nvram is off by default (a blank camera at each start), unlike play's: a scripted verification starts from a known
// camera unless told otherwise. --card FILE is written back in place at each session's end, as play's OM_EMU_CARD;
// a session that ends in the middle of a write to it (at a debug stop, by an error) leaves it as it was and says so.
// --no-card starts with the first slot empty (the card, --card's or a blank one, out of it until card:in); card:out
// and card:in (card:out:2, card:in:2 the second slot's, empty at the start: card:in:2:size=GIB puts a new blank card of
// that capacity in) take the card out and put it back while the camera runs, and
// a restart keeps the slot as the last session left it.
// --card-locked starts with the lock switch of --card's card set (a card the firmware formatted; with --no-card any
// card); card:lock and card:unlock (:2 the second slot's) move the switch of a card that is out, as on a camera. On
// E143, E146 and E147, whose write-protect pin the lab knows; refused elsewhere.
// Each argument and each --script line is split into tokens at white space ("..." keeps spaces; # starts a comment).
// The tokens: KEY (a press: down, 150 ms, up, then --settle of lab time), KEY:down, KEY:up, hold:KEY[:MS],
// main_dial:+N / sub_dial:-N, wait:MS, play's own tokens (WAIT:MS, EV:..., SET:id=v, GET:id, ...; a SET or GET
// setting may be named, SET:MODE_SLEEP=60),
// touch:X,Y[:MS] (a tap, or a press held MS, at a pixel of the TFT panel), touch:X,Y-X2,Y2[:MS] (a drag),
// touch:down:X,Y, touch:move:X,Y, touch:up:X,Y (one sample), scene:on, scene:off (S-SCENE's live view) and
// scene:KEY=VALUE[,KEY=VALUE] (the scene before the lens, preset=moving, ev=3, shutter_s=1/125, af_point=X/Y,
// layer.0.speed=2, photo=FILE.jpg (a picture of your own, a baseline JPEG, as the scene), subject=person (one more
// subject: car, airplane, train, bird, dog, cat or person, for the subject detection and, the person, for Face & Eye
// Priority; with subject.depth_m=1.6, subject.at=X/Y the middle of a face too near to show the whole person;
// subject=none takes them away), ...),
// sound:tone=HZ[,level=DB], sound:off (S-SOUNDIN, a tone at the sound input; L/R for the two
// channels, level=off a silent one), flash:on, flash:off and flash:KEY=VALUE[,KEY=VALUE]
// (S-SHOEFLASH, an invented flash on the hot shoe of E143, E146 and E147, which the camera finds within half a second or
// so; mode=manual, or ttl, auto, fp-ttl, fp-manual, multi, charge=camera (the camera switches its charge), ready=0,
// code=20, caps=ttl+manual (the modes it has), manual_light=0 (no light commands in its manual modes), warning=1, closed=1,
// form=new or relative (how it takes the light; a guide value by default)),
// position:lat=DEG,lon=DEG (S-PHONEPOS, the position a phone sends, a minus for
// south and west; E143, E146, E147, E144, E148, E145), position:search (switched on, none yet), position:off,
// battery:PERCENT (with --battery), heat:VALUE (with --heat) and pack-temp:VALUE (with --battery, --usb charger or --heat;
// the temperature of the camera and of its battery pack: degrees, with a rate a minute after them, or the sensor's reading; --heat's forms), usb:plug,
// usb:unplug (the USB cable; with --usb host a host answers and the camera shows its USB select screen), with --usb storage usb:eject,
// usb:put:DOS/PATH=LOCAL (a file, or a directory with all it holds), usb:mkdir:DOS/PATH, usb:rm:DOS/PATH and
// usb:rmtree:DOS/PATH (the computer that has the card), hdmi:plug, hdmi:unplug (the HDMI cable, with --hdmi on),
// hdmi:plug:SINK (another sink on the cable, one of 720p60, 1080p50, 1080i60, 480p60, dvi, noddc, src/lab/edid.mjs SINKS),
// with --wifi native, once Device Connection's last page is up (E143, E146, E147), wifi:join[:IP] and wifi:leave
// (S-WIFIPEER, a station of the lab's on the camera's own access point, with nothing of the computer's network),
// wifi:get:/NAME.cgi?QUERY and wifi:post:/NAME.cgi?QUERY=FILE (a request, the body from FILE: the record has the
// status, the errorcode and the head, and --out gets the answer's body) and wifi:frame:FILE.jpg (the next picture of
// the live view that the request exec_takemisc startliveview opens, its items in the record),
// with --wifi native --ble shutter (S-BLEPEER, a wireless shutter release of the lab's; no radio, no real device),
// ble:pair (the camera at Start Pairing), ble:connect (the paired remote comes back), ble:half, ble:full and ble:up
// (its shutter button), ble:movie, ble:sleep and ble:awake (what it tells the camera), ble:wake (it wakes the sleeping
// camera), ble:drop (the link ends); with --ble phone ble:key and ble:key:wrong (the pass key), ble:go, ble:wifi (the
// phone asks for the camera's access point), ble:remote (for the remote control over Bluetooth), and position: goes to
// the camera as the phone's own packets,
// switch:ID=V,
// switch:ID+N or switch:ID-N (creative_dial, mode_dial, still_movie, lever, ...), power:off, restart[:card=FILE] (a new session in this process
// on the same nvram file and card, or the card FILE), shot:FILE.png (the last published frame, /api/frame's pixels),
// shot:hdmi:FILE.png (the HDMI output's picture, once the cable is in and the firmware has opened it),
// read:ADDR:LEN, dump:ADDR:LEN:FILE (up to 64 MiB into FILE), write:ADDR=HEX (a poke: flagged in the summary and the last line), call:FN[:d0=..,a0=..,limit=N]
// (and entry=PC, stop=PC..., frame=MASK/SIZE: a mid-function call; mdr=V, mdr at the entry; space=notation|runtime for
// an address outside the image's two ranges), call:@FILE (the call op's whole request as JSON, sp in its scratch among it;
// one with mem is a poke), setting:ID or setting:NAME (a setting's value by the getter, with its id and the firmware's
// own name for it and for the value (value_name): setting:44, setting:MODE_MOVIE; a name is this body's, read from its .BIN, and one it lacks is a
// usage error), setting:ID:bank=N[,row=0|1] (the word a custom mode's bank keeps for it, whatever the mode dial's position;
// on E143 banks 5 to 8 are what the dial's C1 to C4 recall, 1 to 4 what the menu's Recall reads, 0 the dial's other
// positions'; the stored word, not the getter's value), settings-save:FILE (the camera's settings now, as the text its
// software on a PC or a phone keeps), settings-save:SECTION[,SECTION...]=FILE (current, c1 to c4 for the custom modes,
// on E147 also c5 and m1 to m5 for its movie modes, or all) and settings-load:FILE (such a text given back to the
// camera; the record's settings_text.not_taken holds the lines it did not take, in its own words, and
// other_camera says when the text names another model or version, which is loaded all the same), on E134, E139,
// E143, E144, E146, E147 and E148, written and read by the firmware's own code (H-SETTEXT), photo and photo:steps (the
// settings a photo taken now would be made with, without taking it, host/photosettings.mjs),
// card-ls, card-get:DOS/PATH=LOCAL, card-put:DOS/PATH=LOCAL (the file as it is on the first slot's card
// while the camera runs, by taking the card out, writing it and putting it in again), card-photo:LOCAL (a JPEG put there
// for playback, as bin/card.mjs put --photo makes it, under the next DCF name, which the record's put field gives),
// exif:DOS/PATH, and the checks expect:gui=NAME (or ~TEXT),
// expect:mem:ADDR=HEX (or !=HEX), expect:setting:ID=V (or NAME, or !=V), expect:photo:SETTING=V (or !=V), expect:card:DOS/PATH, expect:standin:NAME, expect:exif:DOS/PATH:FIELD=TEXT (or ~TEXT); a card path may end in a
// pattern with * and ? (the last match by name). Relative LOCAL and FILE paths of the tokens resolve against --out.
// Traces and stops: trace:PC[,PC...][:stack=N] and trace:mem:ADDR:LEN[:r|w|rw] record each hit in the later steps'
// records, with N stack words per pc hit (trace:off disarms), a PC@N core N's arrivals alone (0 to 3; a plain PC any
// core's); core:N reads native CPU 1, 2 or 3 (registers, tasks, idle or running); break:PC[,PC...] (CPU 0's) and
// break:mem:ADDR:LEN[:r|w|rw] (any core's access) end the step that meets one at the stop (at a hooked pc before the
// hook answers), where the next tokens (reads, dumps, writes, a call, after break:off at a watchpoint's stop, expects,
// the card, trace:, break:) run until resume (break:off disarms). A run whose tokens end at a stop ends there, nothing run after it (the summary's ended_at_stop, the last
// line), exit 0 when every step passed.
// Exit 0 when every step passed; 1 a firmware or lab error, a refused input or option, a local file a step cannot write
// or an --out it cannot make ('FILE: cannot write it (CODE)'), or a failed expect (the step named on stderr); 2 a usage
// error.
import fs from 'node:fs';
import { takeModel, importLab } from '../host/modelarg.mjs';
import { parseArgs, UsageError } from '../checks/lib/args.mjs';
import { openSession, splitScript, parseToken, SessionRefused } from '../host/session.mjs';      // the lab only inside openSession
import { lensLines } from '../src/lab/lenses.mjs';
import { mainUrl } from '../host/ismain.mjs';

const PROG = 'session.mjs';
// An option added here has its argument in the MCP server's om_start, or a line in SESSION_ONLY with the reason
// (bin/mcp.mjs; test/test_mcp.mjs startGate).
export const SPEC = [
  { name: 'tokens', positional: true, rest: true, metavar: 'TOKEN' },
  { opt: '--patch', type: 'path', repeat: true, metavar: 'FILE' },
  { opt: '--main', type: 'path', metavar: 'FILE' },
  { opt: '--card', type: 'path', metavar: 'FILE' },
  { opt: '--no-card', type: 'flag', default: false },
  { opt: '--card-locked', type: 'flag', default: false },
  { opt: '--card-put', type: 'str', repeat: true, metavar: 'DOS/PATH=LOCAL' },
  { opt: '--card-dir', type: 'path', repeat: true, metavar: 'DIR' },          // every file under DIR, at the same path on the card
  { opt: '--card-get', type: 'str', repeat: true, metavar: 'DOS/PATH=LOCAL' },
  { opt: '--mod-code', type: 'str', repeat: true, metavar: '0xLO-0xHI' },      // RAM a modification loads its code into (H-MODCODE)
  { opt: '--nvram', type: 'str', default: 'off', metavar: 'off|FILE' },
  { opt: '--loaded', type: 'str', choices: ['auto', 'on', 'off'], default: 'auto' },
  { opt: '--cpu-faults', type: 'str', choices: ['strict', 'lenient', 'report'], default: 'lenient' },   // src/core/cpufaults.mjs
  { opt: '--sec-ready', type: 'flag', default: false },
  { opt: '--strict', type: 'str', choices: ['on', 'cache', 'off'] },                 // absent: OM_STRICT (src/lab/strict.mjs)
  { opt: '--creative-dial', type: 'int', metavar: 'K' },
  { opt: '--held', type: 'str', repeat: true, metavar: 'KEY' },
  { opt: '--a15', type: 'str', choices: ['auto', 'off', 'on'], default: 'auto' },
  { opt: '--device', type: 'str', choices: ['tft', 'evf'], default: 'tft' },
  { opt: '--lens', type: 'str', metavar: 'KEY|none|list' },
  { opt: '--nand', type: 'str', choices: ['extract', 'bin'], default: 'extract' },
  { opt: '--hdmi', type: 'str', choices: ['off', 'on'], default: 'off' },
  { opt: '--usb', type: 'str', choices: ['cable', 'host', 'storage', 'charger'], default: 'cable' },   // host: a USB host behind the cable, the select screen at usb:plug; storage: a computer that takes the card as a drive (src/lab/usbstore.mjs)
  { opt: '--battery', type: 'str', metavar: 'PERCENT[:RATE]|silent|empty' },   // the body's battery, RATE percent a minute of lab time lost; the token battery:PERCENT sets it (src/lab/battery.mjs)
  { opt: '--rotate', type: 'str', choices: ['auto', 'off', 'on'], default: 'auto' },
  { opt: '--sleep', type: 'str', choices: ['off', 'on'], default: 'off' },
  { opt: '--heat', type: 'str', metavar: 'C[:RATE]|raw=N' },        // the heat module runs, with the camera's temperature (src/lab/heat.mjs); the token heat:VALUE sets it
  { opt: '--pack-temp', type: 'str', metavar: 'C[:RATE]|raw=N' },   // the battery pack's; the token pack-temp:VALUE
  { opt: '--cpu2', type: 'str', choices: ['auto', 'stand-in', 'native'], default: 'auto' },
  { opt: '--lv-frames', type: 'str', choices: ['auto', 'off', 'on'], default: 'auto' },   // the through image's own frames (src/lab/take.mjs S-THRSRC)
  { opt: '--jpeg', type: 'str', choices: ['blocks', 'full'], default: 'blocks' },   // a picture's file: each 8 x 8 block its mean, or all its detail (src/lab/rec.mjs S-JPEGENC)
  { opt: '--speaker-drc', type: 'str', choices: ['off', 'on'], default: 'off' },   // the sound IC's DRC on the speaker (src/lab/codecfx.mjs A-WM8946-4)
  { opt: '--af', type: 'str', choices: ['stand-in', 'native'], default: 'stand-in' },   // the phase AF's own task (src/lab/afnative.mjs)
  { opt: '--dml', type: 'str', choices: ['scene', 'net', 'auto'], default: 'scene' },   // what subject detection finds (src/lab/mdetnet.mjs)
  { opt: '--loader', type: 'str', choices: ['stand-in', 'native'], default: 'stand-in' },   // the section loads by the firmware (src/lab/loader.mjs)
  { opt: '--wifi', type: 'str', choices: ['stand-in', 'native'], default: 'stand-in' },   // the wireless manager on CPU 1 (src/lab/wifimgr.mjs)
  { opt: '--ble', type: 'str', choices: ['none', 'shutter', 'phone'], default: 'none' },   // with --wifi native: a remote or a phone of the lab's at the other end of the Bluetooth (src/lab/blepeer.mjs)
  { opt: '--irq', type: 'str', choices: ['any'], default: 'any' },
  { opt: '--time', type: 'str', choices: ['lab', 'machine'], default: 'machine' },   // machine (the default since 2026-12-03): src/dev/sched.mjs
  { opt: '--insn-ns', type: 'int', metavar: 'NS' },                               // --time machine's rate (A-INSNTIME)
  { opt: '--camapp', type: 'str', choices: ['auto', '1', '2', '3'], default: 'auto' },   // auto: 3 on E143, E146 and E147, 1 elsewhere (src/lab/camapp.mjs CAMAPP_DEFAULT)
  { opt: '--play-native', type: 'str', choices: ['auto', 'on', 'off'], default: 'auto' },
  { opt: '--lang', type: 'str', default: 'en', metavar: 'CODE' },
  { opt: '--osd-errors', type: 'str', choices: ['fail', 'report'] },       // the default: openSession's, fail
  { opt: '--frame-errors', type: 'str', choices: ['fail', 'report'] },     // openSession's, report
  { opt: '--mask-report', type: 'flag', default: false },
  { opt: '--image-requests', type: 'flag', default: false },
  { opt: '--on-reset', type: 'str', choices: ['fail', 'restart'] },        // the default: openSession's, fail
  { opt: '--settle', type: 'int', metavar: 'MS' },
  { opt: '--out', type: 'path', metavar: 'DIR' },
  { opt: '--script', type: 'path', repeat: true, metavar: 'FILE' },
];
const line = (doc) => process.stdout.write(JSON.stringify(doc) + '\n');
const err = (s) => process.stderr.write(`${PROG}: ${s}\n`);

async function main(argv) {
  const a = parseArgs(PROG, argv, SPEC);
  if (a.settle !== undefined && a.settle < 0) a.error(`--settle ${a.settle}: not a lab time in ms`);
  if (!a.lang) a.error('--lang: language code must not be empty');
  if (a.lens === 'list') { process.stdout.write(`${lensLines().join('\n')}\n`); return 0; }
  const tokens = [];
  for (const f of a.script) {
    let text;
    try { text = fs.readFileSync(f, 'utf8'); } catch (e) { a.error(`--script ${f}: cannot read it (${e.code ?? e.message})`); }
    tokens.push(...splitScript(text));
  }
  for (const t of a.tokens) tokens.push(...splitScript(t));
  // the usage checks that need no lab, before any (the controls the model has are checked once the lab is imported)
  if (a.main !== undefined && a.patch.length) a.error('--main and --patch exclude each other (--main is the whole change to the main code block)');
  for (const [opt, list] of [['--card-put', a.card_put], ['--card-get', a.card_get]]) for (const x of list) if (!/^[^=]+=.+$/.test(x)) a.error(`${opt} ${x}: DOS/PATH=LOCAL`);
  for (const x of a.mod_code) if (!/^0x[0-9a-f]{1,8}-0x[0-9a-f]{1,8}$/i.test(x)) a.error(`--mod-code ${x}: 0xLO-0xHI`);
  tokens.forEach(parseToken);
  const { provision } = await importLab(PROG, new URL('../host/firmware.mjs', import.meta.url).href);     // after takeModel
  if (await provision(PROG, { make: false })) return 1;       // no download here: a model without its blocks is refused
  let s;
  try {
    s = await openSession({ patch: a.patch, main: a.main, card: a.card, noCard: a.no_card, cardLocked: a.card_locked, cardPut: a.card_put, cardDir: a.card_dir, modCode: a.mod_code, cardGet: a.card_get, nvram: a.nvram, loaded: a.loaded, cpuFaults: a.cpu_faults, secReady: a.sec_ready, strict: a.strict ?? undefined,
      creativeDial: a.creative_dial, held: a.held, lens: a.lens, nand: a.nand, a15: a.a15, device: a.device, hdmi: a.hdmi, usb: a.usb, battery: a.battery, rotate: a.rotate, sleep: a.sleep, heat: a.heat, packTemp: a.pack_temp, cpu2: a.cpu2, loader: a.loader, jpeg: a.jpeg, lvFrames: a.lv_frames, speakerDrc: a.speaker_drc, af: a.af, dml: a.dml, wifi: a.wifi, ble: a.ble, irq: a.irq, time: a.time, insnNs: a.insn_ns ?? null, camapp: a.camapp, playNative: a.play_native, lang: a.lang, osdErrors: a.osd_errors, onReset: a.on_reset, frameErrors: a.frame_errors, maskReport: a.mask_report, imageRequests: a.image_requests, settle: a.settle, out: a.out, tokens, say: err, onRecord: line });
  } catch (e) {
    if (!(e instanceof SessionRefused)) throw e;
    err(e.message);
    line({ summary: true, ok: false, errors: [e.message] });
    return 1;
  }
  line(s.first);
  if (s.first.ok) s.run(tokens);              // each record printed as it ends (onRecord): a debug stop's record first
  const sum = s.close();
  line(sum);
  if (sum.strict) {
    const { strictLine } = await import('../src/lab/strict.mjs');
    err(strictLine(sum.strict));
  }
  if (sum.cpu_faults) {
    const { cpuFaultsLine } = await import('../src/core/cpufaults.mjs');
    err(cpuFaultsLine(sum.cpu_faults));
  }
  if (sum.play_unanswered) {
    err(`playback requests with no answer modelled (S-PLAYSEQ, S-PLAYCOMP): ${Object.entries(sum.play_unanswered).map(([id, n]) => `${id} x${n}`).join(', ')}`);
  }
  if (a.mask_report) {
    const { maskText } = await import('../src/lab/maskreport.mjs');
    err(sum.masked_longest ? `interrupts masked longest at step ${sum.masked_longest.step} (${sum.masked_longest.token}): ${maskText(sum.masked_longest)}` : 'interrupts masked: no stretch seen');
  }
  const f = sum.failed;
  const poked = sum.pokes.length ? `; POKED: ${sum.pokes.length} write(s) (${sum.pokes.map((p) => `step ${p.step} ${p.addr ?? p.token}`).join(', ')}): the run depends on memory the firmware did not write` : '; no poke';
  const e = sum.ended_at_stop, atStop = e ? `; ended at the debug stop of step ${e.step} (${e.kind} at ${e.pc}): nothing ran after it` : '';
  const fe = sum.frame_errors, refused = fe.refused && fe.policy === 'report' ? `; ${fe.refused} composite(s) refused (first at step ${fe.first.step} (${fe.first.token}): ${fe.first.error})${fe.stale_shots.length ? `, ${fe.stale_shots.length} shot(s) of an older frame` : ''}` : '';
  err(`${f ? `FAILED at ${f.step === null ? f.token : `step ${f.step} (${f.token})`}: ${f.message}` : 'passed'}; ${sum.steps} step(s) on ${sum.model}${sum.patch ? ', patched' : ''}${refused}${atStop}${poked}`);
  return f ? 1 : 0;
}

if (import.meta.url === mainUrl()) {      // not when a test imports SPEC
  const argv = takeModel(PROG, process.argv.slice(2));
  main(argv).then((rc) => { process.exitCode = rc; }, async (e) => {
    if (e instanceof UsageError) { process.stderr.write(`${PROG}: ${e.message}\n${e.usage ? `${e.usage}\n` : ''}`); process.exitCode = 2; return; }
    const { exitFor } = await import('../checks/lib/env.mjs');    // a bug: its stack, exit 1
    process.exitCode = exitFor(PROG, e);
  });
}
