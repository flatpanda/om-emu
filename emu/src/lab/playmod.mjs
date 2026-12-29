// The play module natively under control camapp 3 (docs/hle-gaps/4.8.md 4.8.11, 4.8.13, 4.8.18; E143, E146, E147 and,
// since docs/model-survey.md finding 213, the thirteen bodies of the E144 family's boards, whose block is
// src/dev/imgpipeold.mjs; the Player's camapp_play_native, on there with camapp 3 unless told otherwise): segment 9's PLAY tasks take the HLS play components'
// requests on PLAY_EXEC themselves, load the picture's file from the card, parse its Exif and JPEG headers and ask the
// image library for the view's decode, which runs natively on the pipeline block's model (src/dev/imgpipe.mjs).
// Addresses are E143's (D unless tagged); on E146 and E147 the tasks' id words and the decode's calls and request
// layout are the rules' (src/fw/facts.mjs playTasks, playDecode: fact 'play.tasks', 'play.decode'), the data the port's
// (A()).
//
//   H-PLAYSTART  the play module's six tasks started with act_tsk in USTART5's order (task 39, 0x501e9e94: after its
//                waits for the stages 8, 9 and 10, 0x501e9ec0..0x501e9ef2, and its calls 0x518f724a and 0x50155412,
//                it starts them at 0x501e9f17..0x501e9fab, the tids from the id words below, each logged by name):
//                PLAY_MAIN (25, 0x518a5a7a), PLAY_LOAD (24), PLAY_IMAGE (23), PLAY_SOUND (26), PLAY_DECODE (118) and
//                PLAY_LOADDRAW (119). Each runs its own init at its start (PLAY_MAIN's play_init 0x518a5a3c) and then
//                waits on its queue (X); the play module has no init of its own in the start functions (D: neither
//                0x518f724a, which checks a log area at 0x63ae0000 and starts the task of the word 0x60042e34, nor
//                0x50155412 is the play module's; neither runs in the lab). Run after CA_MAIN's start: on the camera
//                USTART4 starts CA_MAIN (0x501e9e03) before it starts USTART5 (0x501e9e5c, D). The conditions the
//                camera waits for first are not met in the lab then (X: the stages 8 and 10 not readied, USTART4's
//                two bytes 0; what they mark is ?, docs/hle-gaps/4.8.md 4.8.11). PLAY_EXEC (0x3f) leaves S-MODACK:
//                PLAY_MAIN takes the play API's requests and answers them to their reply queue
//                PLAY_SOUND plays a picture's sound memo (docs/hle-gaps/4.5.md 4.5.8): with a .WAV beside the picture
//                shown, the application has PLAY_LOAD read it (PLAY_EXEC command 0, kind 10) and PLAY_SOUND play it
//                (command 4: a request of kind 1, the play buffer's id at +8, the progress interval in ms at +16; X).
//                PLAY_SOUND (0x518bee7b) runs 0x518bea2c: a player opened, AUD_EXEC's commands 65 and 69, then the flag
//                of the id word 0x60042fde, its pattern in hand at 0x518bec9d: 1 the sound's end (0x518bedee), 2 the
//                stop 0x518be87b with its fade in ms (kept at 0x62ce0818), 4 an abort, 8 progress (0x518bee04). A stop
//                sends command 70 with a fade of 0 or 1000 ms (0x518bed3d) and waits for bit 1 too; then command 73
//                (0x518bed9a) and the player's close. Bit 1 needs the driver's own end of a sound (A-AUDIO-3)
//   H-EFFECTSTART  the slideshow's fade (docs/model-survey.md finding 223; the thirteen bodies before the OM-1): USTART5
//                calls the inits of EFFECT_EXE and EFFECT and starts both (fact 'play_effects', facts-play.mjs effectTasks;
//                D), and so does the lab, after H-PLAYSTART. The show's Set_Effect and Start_Effect send EFFECT their
//                requests synchronously, and the application then waits without a timeout for the event EFFECT_EXE posts
//                when the fade is over (D): S-MODACK leaves EFFECT's queue. The mutant no-effectstart leaves the tasks out (test_playfuncs.mjs's control)
//   S-PLAYBGM    the slideshow's music. The show's start has the music's task load a sound resource (type 2) from the NAND
//                (D). No update carries the sounds (hle-gaps/4.5.md 4.5), and on a body
//                without H-RESINIT their index is not loaded, so the resource reader asks for its least, 1024 bytes, at
//                flash address 0 (operation 0x101; X, E130, E125, E142). That one read is answered as erased flash, as
//                S-RESNAND answers the sound area; the show has no music. E130 and E125 stop in the NAND driver without
//                it (0x98d011c0; the mutant no-playbgm)
//   H-EVENTRING  the application's event ring at an edit (docs/model-survey.md finding 223). The application's receive parks
//                in a ring the messages that came while it was busy; the settings init chain's step 10 gives the ring its
//                size, 300 (hle-gaps/4.6.md 4.6.10). On E125, E129, E130, E132, E133, E134, E137, E140, E142 and E145 the
//                lab does not run that chain (H-STOREINIT), the size stays 0 and every parked message is dropped (X): a
//                save's end came with its last progress, was dropped, and the application stayed busy for good (X, E142
//                and E145). The camera's boot runs the init before the application starts; the lab runs the firmware's
//                own (fact 'event_ring') at the first edit PLAY_EXEC is asked for (command 2), if the size is 0 then, so
//                that sessions without an edit stay as they were. The mutant no-eventring leaves it out
//                (test/test_playedit3.mjs's control)
//   H-MOVESTART  the movie editor behind it (MoviePlayer; docs/hle-gaps/4.8.md 4.8.59): USTART5's call of its init and
//                its starts of MOVE_MAIN, MOVE_VIDEO, MOVE_AUDIO, MOVE_TRIM, MOVE_FILEREAD, MOVE_FILEWRITE and
//                MOVE_TIMELAPSE, between H-MOVPSTART's two groups, each then waiting. The synchronous sends to
//                MOVE_MAIN's queue, and those one of these tasks makes to another's, go to them (owns). The mutant
//                no-movestart leaves them out (test_playmovie.mjs's control). MOVE_TIMELAPSE makes Interval Shooting's
//                movie by itself at the last picture (docs/hle-gaps/4.8.md 4.8.62): it encodes, through the AV middleware
//                and not through MVR, so the encoder unit's stand-in (src/dev/venc.mjs S-VENC) is there with these tasks
//   H-MOVPSTART  the movie player (MoviePlayer below; docs/hle-gaps/4.8.md 4.8.46), with CPUs 1 and 2 native: USTART5's
//                call of its init (0x501ea271 -> 0x518ccee0) and its starts through OlyTaSt, MOVP_MAIN (71, entry
//                0x518ccf32), MOVP_VIDEO (72), MOVP_AUDIO (73) and, on CPU 2, MOVP_ASB (0x2014) at 0x501ea278..
//                0x501ea2e3, and the six AV middleware starts right behind the AV init's call (H-CPU1AVM), AVM_COM0
//                (0x8096), AVM_COM2, AVM_A0, AVM_V0, AVM_A2 and AVM_V2 at 0x501ea3c9..0x501ea46a: movp_open's second
//                half asks AVM_COM0 (queue word 0x60042d0e) and waits for its answer without a timeout (X). Made from
//                the lab task after H-PLAYSTART, each then waiting; between them the MOVE_* starts (H-MOVESTART).
//                The API's requests (the synchronous send 0x518d8f9e to the queue of the word 0x6004331c) go to
//                MOVP_MAIN and are recorded; the player's own synchronous sends to MOVP_AUDIO (the word 0x60043318:
//                0x518d4be4, and 0x518c1150 at the sound's first data, whose callback starts the output) and to
//                MOVP_ASB (0x60043696, 0x518c101c) go to those tasks. The AV framework's thread pool
//                (AVMDL_THREAD00..20, cpu1.mjs AV_ON_DEMAND), which AVM_CPUSW starts for the open, and the sinks' clock
//                (task 0x1040, entry 0x5166a26d: its loop 0x5167c90b waits for the cyclic handler's wake-ups and calls
//                the sinks back) are allowed on CPU 1. The view needs no picture of the stream: the file's own
//                thumbnail is shown. Play Movie (movp_run, command 5) flushes a cache at 0x50528cf8 (called at
//                0x5175164e; src/dev/bus.mjs, A-NACH-1), checks the file's form (a file it does not take ends in
//                ID_ST_MOVIE_WARNING; docs/hle-gaps/4.8.md 4.8.54), has the decoder read the first picture's headers
//                and make each picture (src/dev/vdec.mjs S-VDEC), scales it (src/dev/imgpipe.mjs, A-IMGPIPE-25), shows
//                one at each tick of its own timer (0x518c2941) and is back at the movie's view after the last (X;
//                4.8.57)
//   S-IMGPIPE    the view's decode, the image library's request the play module makes: the library's issue
//                0x5048f331 and its wait 0x5048f6e4, called only by the play module, from
//                play_img_make_view_division (0x518b44fc: 0x518b478b, 0x518b4799) and the decode before it
//                (0x518b446f, 0x518b447d), D. The issue's block (a0): +0 the request (120 bytes, 0x518b452e): +0 the
//                file's address in the play buffer (X: a bus address, the whole file, SOI first), +8 u16 the source
//                format (7171, or 7170 where the play record's +24 is 1; X: 7170 for the lab's 4:2:2 picture), +10 u16
//                the width rounded up to 16, +12 / +14 and +16 / +18 the width and height, +28 a work buffer for the
//                decoded planes, +36 its bytes; +4 the destination (the request's +64): +0 its address, +8 u16 the
//                format 3074 (0x518b4643), +10 u16 the pitch in pixels rounded up to 64, +12 / +14 the width and
//                height, +16 / +18 the view's x and y in it (the caller's centre less half the view, 0x518b4674..
//                0x518b4697; recorded as dst_x, dst_y; the library adds y rows to the resizer's destination, its
//                +0xb560, and puts x in +0xb588, A-IMGPIPE-9: docs/hle-gaps/4.1.md 4.1.49, 4.1.51). Of a file above
//                0x40000 bytes the first issue gives the bytes loaded so far, and an issue with d0 not 0 goes on with
//                the same decode (0x5048f33e, 0x504938d8 -> 0x504818db; the record's parts, A-IMGPIPE-10, 4.1.51). The issue makes it the library's kind 10 (0x5048f39d), whose generic handler 0x5046d994
//                packs the pipeline block's words, sets its units up and starts them; the codec at 0x99900000 decodes
//                the stream and the resizer writes the destination (src/dev/imgpipe.mjs, the block's and the codec's
//                model: the decode with the lab's own baseline decoder, the scaling under A-IMGPIPE-2, the run's time
//                A-IMGPIPE-1). Its end comes through IRQ 288 (the handler 0x5048bb88, which H-IMGPROINIT's attach
//                0x5048c3a0 registers), and the request's callback (0x518b4b0b) and the wait run natively. The lab
//                records each request at the issue. The library pre-reduces a picture it scales by more than 3.249
//                on an axis (its ratio ((source - 1) * 100 << 10) / ((destination - 1) * 100), .10 fixed, above 3327:
//                X, INFO's detail view, 474 x 316 of 1620 x 1080, 3504 and 3507); that request runs on the block's
//                model too, through its reduction unit (B bit 12, A-IMGPIPE-8; docs/hle-gaps/4.1.md 4.1.45). The lab
//                records each request's ratios and codes by the library's rule (reduction() below); S-PLAYDEC, which
//                stood such a request in, is retired
//   A-JPEGDHT-1  the camera's JPEG carries the Huffman tables the firmware's own JPEG header maker writes (its op 0,
//                0x50428ee6 -> 0x50428f7f: 420 bytes from 0x60626338, one DHT segment with T.81 Annex K.3's four
//                tables), so the lab's stream (S-JPEGENC, src/lab/jpeg.mjs) carries that segment, read from the
//                image, in place of its one-symbol AC tables: the play module's JPEG parse 0x50429055 refuses a DC
//                table whose code count is not 12 and an AC table whose count is not 162 (0x5042928a, 0x504292c0:
//                12428, X: the lab's tables failed there and the header getter answered 6152). I: the encoder's own
//                output is not read
import { Venc } from '../dev/venc.mjs';
import { FirmwareError, where, disasm, runtime } from './hle.mjs';
import { NativeKernel } from './kernel.mjs';
import { CPU2_TASKS } from './cpu2.mjs';
import { startsFor, OLY_TA_ST, AV_ON_DEMAND, AV_INIT_SITE } from './cpu1.mjs';
import { dhtTables } from './jpeg.mjs';
import { A, fact, ON_LAB_MODEL, MODEL } from '../fw/model.mjs';
import { OLYQEWR } from './display.mjs';
import { PLAY_TASKS_E143, PLAY_DECODE_E143, PLAY_DHT_E143, valueAt } from '../fw/facts-const.mjs';
import { boardKnows } from '../fw/board.mjs';
import { FACTS } from '../fw/ports.mjs';
import { bank0 } from './rawframe.mjs';
import { cicRun } from './rec.mjs';
import { packRegs } from './sim.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

class PlayModError extends FirmwareError {}

// E143's play module (D):
//   tasks   USTART5's starts in order: [the id word, the name its log gives] (0x501e9f10..0x501e9fab; src/fw/facts.mjs
//           PLAY_TASKS_E143, playTasks)
//   dht     the header maker's Huffman tables (op 0's copy at 0x50428f7f): their address and length (src/fw/facts.mjs
//           PLAY_DHT_E143, playDht: found by their form)
//   prefilter  the image library's rows by scale ratio (0x504e23a5): the thresholds (halfwords, run-time 0x60690b78),
//           the rows' pointers (run-time 0x606c5a84) and their number; a row's first halfword is its pre-reduction
//           (the port's places on E146 and E147: their code loads both at the same places, E146 0x504d5a66 /
//           0x504d5a76, and the 420 DHT bytes and the 40 thresholds are E143's byte for byte, X)
//   issue   the image library's issue and wait the play module's decode calls, each with the return addresses of its
//           two call sites (0x518b446f / 0x518b478b, 0x518b447d / 0x518b4799; src/fw/facts.mjs PLAY_DECODE_E143,
//           playDecode)
//   request the request's fields the lab records at the issue: the source's address, format and size, the size the
//           library's packing scales from (+16 / +18, 0x50477e57), the work buffer and its bytes, the destination's
//           address, format, pitch, size and offsets (above; on E146 and E147 the source's address is 64-bit and
//           the fields after it 8 bytes on, playDecode)
const playModule = (tasks, d, dht) => ({
  tasks,
  dht: { at: dht, bytes: 420 },
  prefilter: { thresholds: A(0x60690B78), rows: A(0x606C5A84), n: 40 },
  issue: { fn: d.issue, from: d.issue_from },
  wait: { fn: d.wait, from: d.wait_from },
  request: d.request, dest: d.dest,
});
const CIC_INIT = 0x51017051;     // the RAW codec's module init (src/lab/rec.mjs RECRAW_E143)
const WAI = 4;
const PLAY_OPEN = 6, OPEN_IMG1 = 8;   // DISPLAY's command that opens playback, and its request's place for IMG1 (display_message)
const PLAY_EDIT = 2;                              // PLAY_EXEC's command that edits a picture, its message's third word (H-EVENTRING)
const BGM_READ = { op: 0x101, bytes: 1024 };      // S-PLAYBGM: the resource reader's read of an entry of an index not loaded
// the play module runs natively where the rules read its start and its decode and the board has the pipeline block the
// decode runs on: E143, E146 and E147, and the thirteen bodies with src/dev/imgpipeold.mjs (docs/model-survey.md
// findings 193 and 213). On the E118 family the rules read four tasks' starts and no decode
export const PLAY_NATIVE = ON_LAB_MODEL || ((boardKnows('imgpipe') || boardKnows('imgpipeold')) && valueAt(FACTS[MODEL], 'play.tasks') !== undefined && valueAt(FACTS[MODEL], 'play.decode') !== undefined);

export class PlayModule {
  // session: the play session; camapp: its camera application (src/lab/camapp.mjs), under control camapp 3
  constructor(session, camapp) {
    if (!PLAY_NATIVE) throw new PlayModError(`the play module natively (camapp_play_native): ${MODEL}'s rules read no play.tasks or play.decode (src/fw/facts.mjs playTasks, playDecode), or its board has no pipeline block (src/fw/board.mjs imgpipe, imgpipeold)`);
    this.s = session; this.lab = session.lab; this.ca = camapp;
    this.P = playModule(fact('play.tasks', PLAY_TASKS_E143), fact('play.decode', PLAY_DECODE_E143), fact('play.dht', PLAY_DHT_E143));
    this.unit = this.lab.sim.m.devices.imgpipe ?? this.lab.sim.m.devices.imgpipeold ?? null;      // S-IMGPIPE, or S-IMGPIPEOLD on the older boards
    if (!this.unit) throw new PlayModError('the play module natively: the board has no pipeline block (src/fw/board.mjs imgpipe, imgpipeold)');
    this.tids = [];                // H-PLAYSTART: [tid, name] as started
    this.decodes = [];             // each request at the issue {from, src, format, width, height, dst, ...}
    this.waits = 0;
    this.rows_off = 0;             // H-REQEND: the through image's vertical scaler taken off at playback's opening
    this.movie = null;             // H-MOVPSTART: the movie player, once started
    this.effects = this.s.opts.mutant === 'no-effectstart' ? null : valueAt(FACTS[MODEL], 'play_effects') ?? null;   // H-EFFECTSTART
    this.effect_queue = this.effects && this.id16(this.effects.queue);
    this.effect_sends = 0;         // the requests EFFECT was sent
    this.bgm_reads = 0;            // S-PLAYBGM: reads answered
    this.ring = this.s.opts.mutant === 'no-eventring' ? null : valueAt(FACTS[MODEL], 'event_ring') ?? null;                 // H-EVENTRING
    this.ring_asked = false;
    this.ring_inits = 0;
    this._dht = null;
  }
  // H-EVENTRING: the ring's init, from the lab's own turn after the request that asked for it
  tick() {
    if (!this.ring_asked) return;
    this.ring_asked = false;
    const r = this.lab.call(this.ring.init, null, null, null, 200000), size = this.id16(this.ring.size);
    if (r.d0 !== 0 || size === 0) throw new PlayModError(`H-EVENTRING: the event ring's init ${h8(this.ring.init)} = ${r.d0}, size ${size}`);
    this.ring_inits += 1;
    this.ca.log.push(['eventring', `the event ring's init ${h8(this.ring.init)}: ${size} messages`]);
  }
  id16(at) { const b = this.lab.sim.read(at, 2); return b[0] | b[1] << 8; }
  // A-JPEGDHT-1: the firmware's DHT segment, read from the image and checked (one segment of the four tables)
  get dht() {
    if (this._dht) return this._dht;
    const b = this.lab.sim.read(this.P.dht.at, this.P.dht.bytes), t = dhtTables(b);
    if (t.size !== 4 || [0x00, 0x10, 0x01, 0x11].some((k) => !t.has(k))) throw new PlayModError(`A-JPEGDHT-1: the DHT at ${h8(this.P.dht.at)} holds tables ${[...t.keys()].map((k) => k.toString(16))}`);
    this._dht = b;
    return b;
  }
  // The ratios and pre-reduction codes [x, y] the image library picks for a request (rec: its fields above; a code 0
  // is none), recorded with it (the block's model reads the codes from the words the library writes, +0xf00). Its
  // packing 0x50477d5b scales from the source's +16 / +18 to the destination's +12 / +14: per axis the ratio ((source
  // - 1) * 100 << 10) / ((destination - 1) * k), .10 fixed, from a 32-bit dividend to a 16-bit quotient
  // (0x50477e57..0x50477e86, 0x50478284..0x504782ab; X: 1844 for 1620 to 900, the firmware's own at 0x504782ac), k 100
  // for a source format whose bits 15..10 are not 1, 3 or 4 (0x50477d68..0x50477d7a, 0x50477e43; the play module's
  // 7170 and 7171 are 7; the others take k from a table, not read: not recorded). An axis whose ratio is above 1024
  // (0x504e2437) takes the row of the first threshold the ratio does not exceed, the last row above them all
  // (0x504e23a5..0x504e23c8). X: both of the play module's requests reach this choice (0x50478271)
  reduction(rec) {
    const sim = this.lab.sim, T = this.P.prefilter, u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
    // a source format the library divides by another k (not read), or a size the rule does not follow: not recorded
    if ([1, 3, 4].includes(rec.format >> 10) || rec.area_width < 1 || rec.area_height < 1 || rec.dst_width < 2 || rec.dst_height < 2) return { ratio: null, codes: null };
    const axis = (n, m) => {
      const ratio = Math.floor(((((n - 1) * 100) << 10) >>> 0) / ((m - 1) * 100)) & 0xFFFF;
      if (ratio <= 1024) return [ratio, 0];
      let i = 0;
      while (i < T.n - 1 && ratio > u16(T.thresholds + 2 * i)) i++;
      return [ratio, u16(sim.u32(T.rows + 4 * i) >>> 0)];
    };
    const x = axis(rec.area_width, rec.dst_width), y = axis(rec.area_height, rec.dst_height);
    return { ratio: [x[0], y[0]], codes: [x[1], y[1]] };
  }
  // H-REQEND. A message DISPLAY takes, before its handler runs (play.mjs on_display_message): with command 6 the
  // application opens planes on the display, playback's picture among them: its request's +8 then names IMG1's (X; the
  // AF frame's plane alone, which E130 opens at its first S1, has only +16). H-REQ's request, the harness's own size for the scene's frame, may
  // have IMG1 scaled vertically. On the bodies whose attach of a still picture leaves that scaler alone (fact
  // 'play_rows', D) the picture would be drawn through it, so the harness ends its request with the firmware's own
  // setter; that the camera's through image does not scale there, or ends so, is I. True when it called the firmware
  display_message([, , cmd, block]) {
    const { s, lab } = this, fn = valueAt(FACTS[MODEL], 'play_rows') ?? null;
    if (cmd !== PLAY_OPEN || fn === null || s.lv === null || !(lab.sim.u32((block >>> 0) + OPEN_IMG1) >>> 0) || !lab.img_rows_off(s.lv.device, fn)) return false;
    this.rows_off += 1;
    return true;
  }
  // The decode's requests at the issue and the wait: recorded, and run natively on the block's model (S-IMGPIPE).
  // The frames the block's runs wrote are those the display may show unscaled (src/lab/display.mjs img_edge)
  install() {
    const lab = this.lab, sim = lab.sim, P = this.P, u32 = (a) => sim.u32(a) >>> 0;
    const u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
    lab.hook(P.issue.fn, (h, r) => {
      if (!P.issue.from.includes(disasm(r.mdr))) throw new PlayModError(`the image library's issue ${h8(P.issue.fn)} from ${where(r.mdr)}: only the play module's decode is known to call it`);
      // d0 not 0: the rest of the stream of the decode in progress (0x5048f33b..3e), not a request of its own
      if (r.d0 >>> 0) {
        const cur = this.decodes.at(-1);
        if (!cur) throw new PlayModError(`the image library's issue ${h8(P.issue.fn)} goes on (d0 ${h8(r.d0)}) with no decode issued`);
        cur.parts = (cur.parts ?? 1) + 1;
        this.ca.log.push(['playdec', `view decode from ${h8(cur.from)}: part ${cur.parts} of its stream`]);
        lab.passthrough(r);
        return;
      }
      const blk = r.a0 >>> 0, req = u32(blk), dst = u32(blk + 4), Q = P.request, D = P.dest;
      const rec = { from: disasm(r.mdr), t_ns: this.unit.clock.t, src: u32(req + Q.src), format: u16(req + Q.format), width: u16(req + Q.width), height: u16(req + Q.height),
        area_width: u16(req + Q.area_width), area_height: u16(req + Q.area_height),
        work: u32(req + Q.work), bytes: u32(req + Q.bytes), dst: u32(dst + D.addr), dst_format: u16(dst + D.format), pitch: u16(dst + D.pitch), dst_width: u16(dst + D.width), dst_height: u16(dst + D.height),
        dst_x: u16(dst + D.x), dst_y: u16(dst + D.y) };
      const pick = this.reduction(rec);
      rec.ratio = pick.ratio; rec.reduction = pick.codes;
      this.decodes.push(rec);
      this.ca.log.push(['playdec', `view decode from ${h8(rec.from)}: ${rec.width} x ${rec.height} (format ${rec.format}) at ${h8(rec.src)} -> ${rec.dst_width} x ${rec.dst_height} (format ${rec.dst_format}, pitch ${rec.pitch}) at ${h8(rec.dst)}${rec.reduction?.some((k) => k !== 0) ? `, pre-reduction ${rec.reduction}` : ''}`]);
      lab.passthrough(r);
    }, 'obs-playdec');
    lab.hook(P.wait.fn, (h, r) => {
      if (!P.wait.from.includes(disasm(r.mdr))) throw new PlayModError(`the image library's wait ${h8(P.wait.fn)} from ${where(r.mdr)}: only the play module's decode is known to call it`);
      this.waits += 1;
      lab.passthrough(r);
    }, 'obs-playdec');
    // a RAW file's strip expanded for the RAW edit (docs/hle-gaps/4.3.md 4.3.91): the RAW codec's init before the
    // session's first run of it (H-CICINIT), which a RAW picture taken in the session has done already
    const rec = this.s.storage?.rec ?? null, run = rec ? cicRun(lab.image, A(CIC_INIT)) : null;
    if (typeof run === 'number') lab.hook(run, (h, r) => {
      const saved = { ...r };
      rec.cic_decode();
      if (sim.packet('G' + packRegs(saved)) !== 'OK') throw new PlayModError('H-CICINIT: the registers could not be put back');
      this.ca.log.push(['playraw', `the RAW codec's decoder asked from ${h8(disasm(r.mdr))}`]);
      lab.passthrough(r);
    }, 'H-CICINIT');
    const exec = this.queue_id;
    if (this.ring && exec !== null) lab.observe(OLYQEWR, (l, r) => {                             // H-EVENTRING
      if ((r.d0 & 0xFFFF) === exec && u32(u32(r.a0 >>> 0) + 8) === PLAY_EDIT && this.id16(this.ring.size) === 0) this.ring_asked = true;
    }, 'H-EVENTRING');
    lab.img_decoded = () => this.unit.log;
    this.unit.mm_bank0 = () => bank0(sim);               // (a decode's work buffer in MM's bank 0, 4.8.51)
    // the frames the imgpro unit filled (its rectangle fills clear the view's frame before the decode, X: E147's EVF),
    // for the guard's fill frame (src/lab/display.mjs decoded_fit)
    lab.img_filled = () => sim.m.devices.imgpro?.log ?? [];
  }
  start_task(what, word, name) {
    const lab = this.lab, tid = this.id16(word), entry = lab.nk.entry(tid);
    if (!tid || entry === null) throw new PlayModError(`${what}: ${name}'s id word ${h8(word)} names task ${tid}, which has no entry`);
    lab.lt.allow.add(entry);
    const [rc] = lab.nk.svc('act_tsk', { d0: tid });
    if (rc !== 0) throw new PlayModError(`${what}: act_tsk(${tid}) for ${name} = ${rc}`);
    this.s.settle(`${what} ${name}`);
    this.tids.push([tid, name]);
  }
  // H-PLAYSTART: the six tasks in USTART5's order; each waits on its input afterwards
  start() {
    const lab = this.lab;
    for (const [word, name] of this.P.tasks) this.start_task('H-PLAYSTART', word, name);
    for (const [init, word, name] of this.effects?.tasks ?? []) {                  // H-EFFECTSTART
      lab.call(init, null, null, null, 200000);
      this.start_task('H-EFFECTSTART', word, name);
    }
    if (valueAt(FACTS[MODEL], 'play_effects') && !this.s.resnand && this.s.storage && this.s.opts.mutant !== 'no-playbgm') {      // S-PLAYBGM
      const at = this.s.storage.f.nand.access;
      lab.wrap(at, (prev) => (h, r) => {
        if (r.a1 >>> 0 !== 0 || r.d1 >>> 0 !== BGM_READ.op || r.d0 >>> 0 !== BGM_READ.bytes) return prev(h, r);
        lab.sim.write(r.a0 >>> 0, new Uint8Array(BGM_READ.bytes).fill(0xFF));
        this.bgm_reads += 1;
        this.ca.log.push(['playbgm', `sound resource read to ${h8(r.a0)} from ${where(r.mdr)}: erased`]);
        return h.finish(r, { d0: 0 });
      }, `${lab.hooks.get(runtime(at))[1]}, S-PLAYBGM`);
    }
    const busy = this.tids.filter(([t]) => (lab.nk.state(t) & 0xF) !== WAI || lab.nk.timed_waiters().includes(t));
    if (busy.length) throw new PlayModError(`H-PLAYSTART: ${busy.map(([t, n]) => `${n} (task ${t}, state 0x${lab.nk.state(t).toString(16)})`).join(', ')} not waiting after the start`);
    this.ca.log.push(['playmod', `${this.tids.map(([t, n]) => `${n} ${t}`).join(', ')} started and waiting`]);
    // the mutant no-movpstart leaves the movie player out (test_playmovie.mjs's control)
    if (this.s.cpu1 && this.s.cpu2 && this.s.opts.mutant !== 'no-movpstart') this.movie = new MoviePlayer(this).start();
  }
}
// H-MOVPSTART (the head comment). The starts are read from the block by their log names (src/fw/facts.mjs taskStarts,
// cpu1.mjs startsFor): each name once, each group's starts one after the other as USTART5 has them, MOVP_MAIN's right
// behind the init's `call d32` (E143 0x501ea271) and AVM_COM0's right behind the AV init's (AV_INIT_SITE), so no
// address of theirs is given here; MOVP_QUEUE is the id word MOVP_MAIN receives by (0x518ccfcc, 0x518ccfed, D)
const MOVP_STARTS = ['MOVP_MAIN', 'MOVP_VIDEO', 'MOVP_AUDIO', 'MOVP_ASB'];
const MOVE_STARTS = ['MOVE_MAIN', 'MOVE_VIDEO', 'MOVE_AUDIO', 'MOVE_TRIM', 'MOVE_FILEREAD', 'MOVE_FILEWRITE', 'MOVE_TIMELAPSE'];
const AVM_STARTS = ['AVM_COM0', 'AVM_COM2', 'AVM_A0', 'AVM_V0', 'AVM_A2', 'AVM_V2'];
const MOVP_QUEUE = A(0x6004331C), CALL_D32 = 0xDD, CALL_LEN = 7;
export class MoviePlayer {
  constructor(pm) {
    this.s = pm.s; this.lab = pm.lab; this.ca = pm.ca;
    this.queue = null;             // MOVP_MAIN's request queue
    this.move = null;              // MOVE_MAIN's, once its tasks are started
    this.editors = new Set();      // the entries of the movie editor's tasks (MOVE_*)
    this.sender = null;            // where the player's synchronous send returns to, learned from the API's first request
    this.tids = [];                // [id, name] as started
    this.requests = [];            // the API's requests {cmd, from, lab_ns}
    this._k = new Map();
  }
  kernel(core) { if (!this._k.has(core)) this._k.set(core, new NativeKernel(this.lab, core)); return this._k.get(core); }
  // a group's starts in the block, and the end of the call before the first
  group(names, what) {
    const starts = startsFor(this.lab.image), rows = names.map((name) => {
      const hits = starts.filter((x) => x.name === name);
      if (hits.length !== 1 || hits[0].word === null) throw new PlayModError(`H-MOVPSTART: the block starts ${name} at ${hits.map((x) => h8(x.site)).join(', ') || 'no site'}, want one start by an id word`);
      return hits[0];
    });
    const apart = rows.findIndex((x, i) => i > 0 && x.site !== rows[i - 1].next);
    if (apart > 0) throw new PlayModError(`H-MOVPSTART: ${names[apart]}'s start ${h8(rows[apart].site)} is not right behind ${names[apart - 1]}'s`);
    const at = rows[0].site - CALL_LEN, c = this.lab.sim.read(runtime(at), CALL_LEN);
    if (c[0] !== CALL_D32) throw new PlayModError(`H-MOVPSTART: no call d32 of ${what} right before ${names[0]}'s start (${h8(at)})`);
    return { rows, at, init: disasm((runtime(at) + (c[1] | c[2] << 8 | c[3] << 16 | c[4] << 24)) >>> 0), frame: [c[5], c[6]] };
  }
  start() {
    const lab = this.lab, sim = lab.sim, s = this.s, id16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
    const movp = this.group(MOVP_STARTS, "the movie player's init"), avm = this.group(AVM_STARTS, "the AV middleware's init");
    if (avm.at !== AV_INIT_SITE) throw new PlayModError(`H-MOVPSTART: ${AVM_STARTS[0]}'s start is behind ${h8(avm.at)}, not the AV init's call ${h8(AV_INIT_SITE)}`);
    const move = s.opts.mutant === 'no-movestart' ? null : this.group(MOVE_STARTS, "the movie editor's init");
    for (const [g, what] of [[movp, 'H-MOVPSTART'], [move, 'H-MOVESTART']]) if (g) { lab.call(g.init, null, null, g.frame, 2000000); s.settle(`${what} init`); }
    if (move) this.ca.module_queues.delete(this.move = this.ca.move_queue);
    for (const { word, name } of [...movp.rows, ...(move?.rows ?? []), ...avm.rows]) {
      const id = id16(word), core = (id >> 12) & 3, k = this.kernel(core), entry = k.entry(id);
      if (![0, 2].includes(core) || entry === null || k.state(id) !== 0x10) throw new PlayModError(`H-MOVPSTART: ${name}'s id word ${h8(word)} names task 0x${id.toString(16)}, which is not a dormant task of CPU 0 or 2`);
      const known = core === 0 || CPU2_TASKS.has(entry);
      if (move?.rows.some((x) => x.name === name)) this.editors.add(entry);
      if (core === 0) lab.lt.allow.add(entry);
      else if (!known) CPU2_TASKS.set(entry, name);
      try {
        const r = lab.call(OLY_TA_ST, { d0: id << 16 >> 16 }, null, null, 200000);
        if ((r.d0 | 0) !== 0) throw new PlayModError(`H-MOVPSTART: OlyTaSt(0x${id.toString(16)}) for ${name} = ${r.d0 | 0}`);
        s.settle(`H-MOVPSTART ${name}`);
      } finally { if (!known) CPU2_TASKS.delete(entry); }
      this.tids.push([id, name]);
    }
    // (one for the session: mvrec.mjs takes the same one with --mvr avm)
    if (move) { const { vdec, imgpipe } = sim.m.devices; vdec.encoder ??= new Venc(vdec, imgpipe); }
    const p = s.cpu1.problem() ?? s.cpu2.problem();
    if (p) throw new PlayModError(`H-MOVPSTART: ${p}`);
    const busy = this.tids.filter(([t]) => (this.kernel((t >> 12) & 3).state(t) & 0xF) !== WAI);
    if (busy.length) throw new PlayModError(`H-MOVPSTART: ${busy.map(([t, n]) => `${n} (0x${t.toString(16)})`).join(', ')} not waiting after the start`);
    const k1 = this.kernel(1);
    for (const [word, name] of AV_ON_DEMAND) {
      if (name.startsWith('AVMDL_THREAD')) s.cpu1.on_demand.set(k1.entry(id16(word)), name.slice(0, -2));
      else if (name === 'task 0x1040') s.cpu1.on_demand.set(k1.entry(id16(word)), name);
    }
    this.queue = id16(MOVP_QUEUE);
    this.ca.log.push(['playmod', `H-MOVPSTART: the init ${h8(movp.init)}, ${this.tids.map(([t, n]) => `${n} 0x${t.toString(16)}`).join(', ')} started and waiting`]);
    return this;
  }
  // whether a synchronous send is the player's: the API's to MOVP_MAIN, or one to MOVP_AUDIO or MOVP_ASB, which its code
  // makes through the same function 0x518d8f49 (D), so it returns to the same address
  owns(q, r) {
    if (q === this.queue || (this.sender !== null && r.mdr >>> 0 === this.sender)) return true;
    if (this.move === null) return false;
    // (the editor's own: MOVE_MAIN's requests, and what one of its tasks sends to another task's queue)
    return q === this.move || (!this.ca.module_queues.has(q) && this.editors.has(this.lab.nk.running_entry()));
  }
  // one request of the API (d1 the command, 0 open, 1 close, 2 file information, D) on its way to MOVP_MAIN, or one of
  // the player's own to its sound tasks
  request(q, r) {
    if (q === this.queue) { this.sender = r.mdr >>> 0; this.requests.push({ cmd: r.d1 >>> 0, from: disasm(r.mdr), lab_ns: this.lab.lab_time() }); }
    this.ca.log.push(['movpsync', `queue ${q} cmd ${r.d1 >>> 0} from ${where(r.mdr)}`]);
  }
  // What to say where core 1 finds no end behind one of the requests that start reading in the middle of the file (search
  // 10, go on 11, step 12): the files of the lab's own that lead there (docs/hle-gaps/4.8.md 4.8.58)
  endless() {
    if (![10, 11, 12].includes(this.requests.at(-1)?.cmd)) return null;
    return '. The movie player looks for a picture of the movie shown and finds none. A movie recorded with om-emu v2026.12.27 or earlier cannot be stepped or searched: '
      + 'record it again, or only play it from start to end';
  }
}
// the stand-ins the native play module uses, in place of S-PLAYSEQ, S-PLAYCOMP and S-PLAYVIEW (src/lab/player.mjs,
// which lists the older boards' block by its runs)
export const PLAY_NATIVE_STAND_INS = ['H-PLAYSTART', ...(boardKnows('imgpipeold') ? [] : ['S-IMGPIPE', 'A-IMGPIPE-1', 'A-IMGPIPE-2']), 'A-JPEGDHT-1'];
