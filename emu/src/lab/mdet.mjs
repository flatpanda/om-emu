// CPU 3's MDET_DL, the subject network's control code, run natively on the lab CPU with S-DML for the engine
// (docs/om1-subject-spec.md 5.3 to 5.7, step C's parts; src/fw/models.mjs mdet has the firmware's side with its
// evidence, src/dev/dml.mjs the engine's model).
//
// With CPU 3 native (--cpu3 auto on E143, E146 and E147, the default; cpu3.mjs) MDET's tasks run on core 3 instead
// (install_native, H-CPU3MDET; docs/hle-gaps/4.6.md 4.6.15): what follows about the lab CPU, S-MDETDL and S-CPU3 is the
// --cpu3 stand-in path; S-TAKEMDET, S-DML, S-LEARNDATA, H-FCSAF and H-MDETINIT serve both.
//
// On the camera, TAKE (CPU 0) starts subject detection with mdet_dl_start(kind), changes the kind with
// mdet_dl_change_mode and take_mov offers each live-view YC frame with mdet_dl_offer_yc_data; each call posts a
// request to CPU 3 (sys_callrequest, ring [3][0]), whose MDET_DL_REQ task takes it: START and CHANGE_MODE wake
// MDET_DL_LDL to load the kind's learning data, OFFER_YC_DATA builds the DML's register images, starts the engine,
// waits for its IRQ 285 (dml_start_callback sets the flag the wait is on), reads the engine's records back, filters and
// stabilises them into up to 8 subjects and hands those to LAF. The lab has one CPU (ARCHITECTURE.md C02); here that
// code runs on it, natively, at the seams below.
//
//   S-TAKEMDET  TAKE's and take_mov's requests. With --take stand-in neither runs (TAKE_MOV is dormant), and this and
//               what follows describe that route; TAKE's native route, the default on E143, E146 and E147, is told
//               below ("On TAKE's native route"): at MDET's first request TAKE's registration of its LAF
//               status-change callback (mdet.status_cb), as TAKE's start makes it before it starts MDET; without it
//               the status callback posts through an empty record, a deferred
//               call of address 0 (X: the trap at pc 0x16, spec 5.7); then, while the camera's
//               subject-detection setting names a kind (1..5) and S-SCENE's live view shows the live scene (subject.mjs
//               live(), the conditions S-SUBJECT had), mdet_dl_start(kind) once, mdet_dl_change_mode(kind) at a change
//               of kind, and one mdet_dl_offer_yc_data per 1/15 s of lab time (S-SCENE's frame step) with the record
//               {frame number, buffer id, 640, 480, still (movie flag 0), no digital zoom (100 %), DISP_FRAME's aspect
//               code}, its other fields 0, or with the mode dial at Movie 640 x 360 (17:9: 340) and the movie flag 1
//               (MOVIE_ROWS below); at OFF, mdet_dl_end. Each runs natively on the lab task. LAF derives the
//               frame getter's aspect pair from the offer's aspect code (src/fw/models.mjs mdet), so the frames
//               DISP_FRAME draws follow the aspect TAKE offers (X). With MDET started and the live scene shown,
//               S-TAKEFRAME's frame mode has the subject bit (camapp.mjs take_subject_frames). The buffer id names a
//               640 x 480 YC buffer (Y plane, then C plane: 614,400 bytes) at an address of the lab's with no memory
//               behind it (YC_AT); the YC buffer manager's calls for that id (lock, address, release) are answered for
//               it (the id's bank is one the manager refuses natively, so it names no buffer of the firmware's), others
//               run natively. Nothing reads its pixels (S-DML does not run the network; until 2026-12-25 it was a block
//               of S-HEAP's, more than half of CPU 0's share of the pool). That TAKE offers every frame step and the
//               frame's size are I (take_mov's YC frame is not read, spec 4.2). TAKE's message 81, which
//               TAKE's callback posts at a change of LAF's tracking status, stays in TAKE's queue: take_serve, which
//               hands it on as TAKE's handler would (take_mov's LAF mode, TAKE_MOV's start, LAF's end), runs only in a
//               test (spec 5.9: LAF started without the chase requests TAKE_MOV's frame events would bring writes no
//               frame table).
//               On TAKE's native route (--take native, camapp.mjs take_native; docs/hle-gaps/4.1.md 4.1.32) TAKE_FUNC
//               runs and makes TAKE's part itself (X): its start has registered the status-change callback before
//               any MDET request (the record holds take), it calls mdet_dl_start(kind) (0x506da363) at the setting's
//               change to a kind, mdet_dl_change_mode (0x503a48d5) and mdet_dl_end (0x503a43b8), and its own
//               frame-mode request sets the subject bit (0x5039f629: 0x95 after the start, 0x84 after the end). There
//               S-TAKEMDET narrows to take_mov's part: the lab observes TAKE's requests at their entries (the kind
//               the offers use), installs MDET at the tick after TAKE's first one (TAKE waits for MDET's answer
//               meanwhile; its post's IRQ 324 work on core 3 has queued the request for MDET_DL_REQ, which takes it
//               once started) and makes the offers alone, while MDET's request slot is free and LAF is started;
//               neither the callback's registration, the three requests nor S-TAKEFRAME's subject bit. Made too,
//               the lab's mdet_dl_start after TAKE's waited forever for MDET's answer on the CPU 0 flag 0x10a (bit
//               value 8), which TAKE's wait had taken and cleared; core 3 answered once (X: one cpu_conn to 0x10a;
//               why MDET_DL_REQ gives a second START no answer is not read) and the session stopped with "all tasks
//               blocked"; the mutant takemdet-requests keeps them.
//               take_mov's LAF mode is held off there too: TAKE_FUNC takes message 81 natively, and its handler
//               (X: from 0x5039e951) and any rebuild of TAKE's live-view mode after a setting's change (X: SET 269)
//               hand take_mov's mode setter the tracking source's bit 0x400 (0x480 under 0x7f8), whose rise starts
//               LAF's chase through TAKE_MOV; without the chase cycle's frame events (above) MDET's frames then stop
//               (X: the table writer's runs stop, no frame drawn after the aspect's change). So TAKE's calls of the
//               setter go on natively with the tracking sources' bits (take.laf_sources) cleared, the rest of the
//               mode as TAKE gives it (the mutant takemdet-laf lets them through); take_serve, a test's, sets them as
//               before. With the through image's own frames (--lv-frames auto, the default, and on: take.mjs S-THRSRC,
//               H-EMS1INIT) TAKE_MOV gets those events, the bits pass, and LAF's chase cycle runs natively beside the
//               offers here (X). TAKE_MOV then makes offers of its own too, which are not all the firmware's: with the
//               mode dial at Movie the lab changes the rows in their record at the call, 480 to 360 (17:9: 340), as
//               S-THRSRC's frames have a still's drive mode there (watch_movie, I)
//   S-MDETDL    CPU 3's MDET tasks on the lab CPU: MDET_DL_REQ and MDET_DL_LDL as below, and MDET_E_SEND_CPU3 and
//               MDET_CALC_MAIN_CPU3 when S-CPU3 serves one of LAF's event setters (mdet.events): the setter runs in
//               interrupt context and sets MDET_E_SEND's flag, whose turn forwards the event to MDET_CALC_MAIN's queue
//               (kept by the lab like the flags: OlyQeWr / OlyQeRd on its id, 16-byte messages in order), whose turn
//               runs the event's LAF handler; a read of the empty queue ends that turn; and MDET_PDT_CPU3 and
//               MDET_TRC_CPU3, LAF's PDT and TRC sides, when S-CPU3 serves their dispatch (mdet.posts), whose flag
//               (0x300a's, 0x300b's) the lab keeps like the others. No lab session posts a LAF event of its own: LAF's
//               chase cycle, whose end-frame event runs the main-subject trace (spec U9), needs take_mov's LAF
//               parameters and chase requests (spec 5.8). MDET's code runs with the core register (0x8050) at 0, so
//               the firmware's tests for core 3 post to ring [3][0] what CPU 3 would call directly (the EMS2 clear),
//               which S-CPU3 serves after the turn (I). PDT's and TRC's run with it at 3 (as_core): their message
//               queues refuse another core (mdet_util_q_cpu_check 0x50855ce5, X: error 8 with 0), and the deferred
//               calls their drivers' interfaces post land on CPU 3's ring, which the lab then runs through CPU 3's IRQ
//               53 handler; a post from CPU 3 through an IPI ring has no server and stops the session. A turn's wait
//               on the flag 0x300f (mdet_laf_stop_trc_pdt's, for PDT's and TRC's ends) serves CPU 3's ring at once,
//               the dispatched tasks' turns nested on a stack of their own (nested_wait, one level); a CPU 0 wait for
//               LAF's answer (mdet_laf_end's) is preceded by the same service (S-CPU3).
//               The poster's return path (its interrupt mask restored) serves
//               ring [3][0] at once, through S-CPU3 (camapp.mjs drain_cpu3), as CPU 3's IRQ 324 would take the post:
//               MDET's function runs natively in interrupt context with the request slot, then each MDET_DL task whose
//               flag it set runs a turn: its body, natively, from its entry on a harness stack of its own, until it
//               waits for its flag with the flag clear, where the turn ends (as the task would block there). CPU 3's
//               event flags MDET_DL uses (the four flag words of mdet.flags, 0x3003..0x3006) are kept by the lab: the
//               kernel's object calls (OlyEvSt, iOlyEvSt, OlyEvWt, OlyEvCl) on their ids set, wait for and clear them
//               (uITRON's semantics: OR in, wait OR / AND, clear ANDs); CPU 3's kernel does not run, and natively each
//               would be a cross-core call (the ids' core bits differ from the lab task's; mdet's comment). A wait that
//               the flag does not satisfy is an error unless it ends a turn or is the offer's wait for the engine
//               (dml_done): there the deferred call dml_start posted (mdet.deferred, IRQ 53) is taken first, which
//               starts the engine through the driver, then the lab clock runs to S-DML's completion and its IRQ 285 is
//               delivered (a lab-delivered source, as the VSC's: the handler the firmware attached runs in interrupt
//               context), whose callback sets the flag. Requests then complete before the CPU 0 call returns: CPU 3
//               works in zero lab time apart from the engine's run (I). DISP_FRAME's posts made meanwhile (UP_FACE from
//               MDET's own code, after it writes the frame table) wait for S-CPU3's next drain outside the call: a
//               DISP_FRAME turn is a harness call of its own, which inside the poster's return path would reuse that
//               call's stack (camapp.mjs drain_cpu3, nested). S-TAKEMDET drains them as each call returns, so an offer
//               makes one DISP_FRAME turn at once (as CPU 3's DISP_FRAME task would take its flag, I); left to the next
//               tick's drain, the frame drawn lagged the table by an offer (X)
//   S-DML       (src/dev/dml.mjs; here its output) the records each run of the engine writes: S-SCENE's subjects of the
//               offer's kind at the offer's scene time, every one of them, in MDET's 640 x 480 frame (subject.mjs
//               frames(), S-SUBJECT's placement: S-SCENE's box on the panel taken back through DISP_FRAME's transform),
//               each a body record of class 3g (g: the subject's group of classes 3g, 3g + 1, 3g + 2, scene.mjs: 2 for
//               the race's motorcycles, else 0), and each part S-SCENE names for it (the racer's helmet) a record at
//               the part's own box in class 3g + PART below (what the network has learned as each class:
//               docs/hle-gaps/4.6.md 4.6.42), all with the score 0x0e00 (223 after
//               MDET's scaling, above the stabilisation's thresholds), centre and size made even (spec 5.2.1). MDET's
//               own stabilisation then reports a box from its seventh run on (6 hits to register; X, spec 5.4), and its
//               combination pairs each part with the body whose box it overlaps (spec 5.6, X)
// The learning data (docs/hle-gaps/4.3.md 4.3.99): learning_data_load's read of the kind's item of group 0x800f
// (mdet.learning: 9,383,936 bytes) runs natively in the resource reader, down to the NAND access, where S-RESNAND puts
// the item on the bus at the destination (0x9511ca00: a bus address the engine takes, not one of the CPU's), on core 3
// at a stop of its own. S-DML does not read the weights.
//   S-LEARNDATA that read where the host does not have the item (it is in no NAND extract; node takes it from the
//               user's unpacked blocks or .BIN, the browser player from what it kept, web/learning.mjs): answered with
//               the record {address, size} the reader returns, and nothing is copied. Other groups' reads run natively
//   H-FCSAF     at MDET's first request, three steps of the AF library's init natively (mdet.fcs): the AF target
//               record from the camera's AF target settings and the info record CPU 3's FCS call fills for LAF, whose
//               pointer was 0 (spec 5.7); LAF's AF area is then the AF target's cells in the AF grid
//   H-MDETINIT  then the boot chain's MDET steps natively (mdet.init): MDET's message queues and the PDT and TRC
//               drivers' inits, which attach IRQs 279 and 278 on CPU 3 and open and close the unit (S-PDT,
//               src/dev/pdt.mjs; spec 5.8). Their runs serve LAF's chase cycle (TRC) and the AF library's IP information
//               (PDT, which no session reaches)
//   With --lv-frames on (the through image's own frames always) MDET's tasks and these inits come at the through image's start:
//               C-AF + TR runs LAF's chase cycle at S1 with no request to MDET at all (docs/hle-gaps/4.4.md 4.4.23).
//               What TRC and EMS1 find for it is the scene's: trcsrc.mjs (S-TRCRESULT), emssrc.mjs (S-EMSMOTION)
// What follows the engine's records runs natively: get_dml_result, judge_dml_result, the stabilisation, the
// combination, set_subject_detect_result (mdet.result) and LAF, which fills the frame table's inputs with MDET's
// subjects (X, spec 5.4), writes the getter's aspect pair, marks a subject that overlaps the AF area its main-subject
// candidate and sets its tracking status (X, spec 5.7), writes the frame table (mdet.table_writer: a list record per
// body, X, spec 5.6; none at an offer that changes the tracking status) and posts UP_FACE after each offer; DISP_FRAME
// draws that table (X, spec 5.5). The table's main and part records stay empty: the state that fills them is set by
// LAF's main-subject trace at its end-frame event (spec U9, 5.7), which only LAF's chase cycle posts (spec 5.8).
// S-SUBJECT does not run on such a body: its writes are for one where MDET_DL does not run natively (subject.mjs).
//
// E146 and E147 (docs/hle-gaps/4.6.md 4.6.31): the facts are src/fw/facts.mjs mdetFacts' reads (FACTS). Their MDET is
// E143's with a sixth kind, HUMAN (mdet.kinds, learning item 5), a longer offer record (112 bytes; mdet.record.tail,
// the two bytes past E143's fields, is filled from take_mov's own bytes as its packer does: MDET keeps +109 with its
// result, and at 0 the frame getter clears its answer for the kinds other than HUMAN, E147 0x508517bf..0x50851894, D;
// TAKE's start sets it to 1, E147 0x503ae781, X), subject records of three parts and a frame table of 24-byte records
// (subject.mjs TABLE_BOX). Without MDET's tasks a request there waits for ever, as TAKE's does on the camera's own
// condition: mdet_dl_start's wait on the CPU 0 flag has no timeout (E143 0x5080a658..0x5080a66a). The rule reads at
// these E143 places, named here for the port (it translates the literals of src/lab alone):
// 0x500094b0, 0x50025747, 0x500258d4, 0x500258e8, 0x50025931, 0x500417da, 0x500502a6, 0x502cd07b, 0x5039ac95,
// 0x503a425b, 0x503a47ae, 0x506d9101, 0x506d93d0, 0x506d98ed, 0x506e691b, 0x506e6aba, 0x507f6abd, 0x507f9c18,
// 0x507fbdd9, 0x50800b03, 0x50800b1f, 0x50800fe2, 0x50801316, 0x50801c63, 0x50802b6d, 0x50802c2d, 0x50802ced,
// 0x50802da5, 0x50802e65, 0x50802f1d, 0x50802fdd, 0x5080309d, 0x508033f5, 0x508034ad, 0x5080356d, 0x5080a79a,
// 0x5080a912, 0x5080ad65, 0x5080ade0, 0x5080aec7, 0x5080aee5, 0x5080bae8, 0x5080bb09, 0x5080c304, 0x5080c8a1, 0x5080c8b7,
// 0x5080c93a, 0x5080ca14, 0x508231a1, 0x508251d2, 0x50825b54, 0x50825ceb, 0x50829b5e, 0x50835002,
// 0x508375dc, 0x508375f3, 0x5083942e, 0x50839ed0, 0x50839ede, 0x5083a368, 0x5083a766, 0x5083a9d2, 0x50841edd,
// 0x50842033, 0x50842051, 0x508486c6, 0x50848822, 0x50848840, 0x50855239, 0x508c33f4, 0x508c70c0, 0x509748d7,
// 0x5099cbd9, 0x5100d08d, 0x5100d469, 0x5100d799, 0x5100dfbc
import { FirmwareError, disasm, runtime, where, ISR_SP, ISR_CALLER, HEAP_END, CORE_INDEX } from './hle.mjs';
import * as K from './kernel.mjs';
import { RTOS } from './rtos.mjs';
import { HANDLER_TABLE } from './irq.mjs';
import { TASK_STACKS, TASK_CALLERS, EXPECTED_ERRLOG } from './display.mjs';
import { packRegs } from './sim.mjs';
import { pack } from '../util/bytes.mjs';
import { KINDS, TABLE_BOX } from './subject.mjs';
import { TrcSource } from './trcsrc.mjs';
import { EmsSource } from './emssrc.mjs';
import { sceneKey } from './scene.mjs';
import { MdetNet } from './mdetnet.mjs';
import { fact } from '../fw/model.mjs';
import { STORAGE_E143 } from '../fw/facts-const.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

class MdetError extends FirmwareError {}
class TurnDone extends Error {}

// the NAND access the resource reader ends in (E143 0x500022c2), the one S-RESNAND answers on CPU 0
const NAND_ACCESS = () => fact('storage', STORAGE_E143).nand.access;

const rtosAt = (name) => [...RTOS].find(([, n]) => n === name)[0];
const OLY = { set: rtosAt('OlyEvSt'), iset: rtosAt('iOlyEvSt'), wait: rtosAt('OlyEvWt'), clear: rtosAt('OlyEvCl'),
  qrd: rtosAt('OlyQeRd'), qwr: rtosAt('OlyQeWr') };
// OlyQeRd's / OlyQeWr's timeout that waits without limit, the only one the MDET tasks use (D: 0x50800b28, 0x5080367c)
const TMO_FOREVER = -1;
// uITRON's polling timeout and its answer on an empty queue (X: OlyQeRd on TAKE's queue, empty, returns -2)
const TMO_POLL = 0, E_TMOUT = -2;
// uITRON's wait modes (OlyEvWt's a1): TWF_ANDW, TWF_ORW
const TWF_ANDW = 0, TWF_ORW = 1;
// S-MDETDL's task stack and trampoline: the lab's scratch below the display runs' third stack (each 0x30000 bytes), and
// the slot after their trampolines (display.mjs TASK_STACKS, TASK_CALLERS)
const STACK_SIZE = 0x30000, CPU3_STACK = TASK_STACKS[2] - STACK_SIZE, CPU3_CALLER = TASK_CALLERS[2] + 0x40;
// a nested turn's (a turn run while another waits for it, nested_wait below): the 48 KiB of lab scratch below that
// stack, above the harness's records at 0xa2021000..0xa2023fff (sim.mjs LAND, OUT, STRUCT), and the trampoline slot
// after the first turn's
const NESTED_STACK = CPU3_STACK - STACK_SIZE, NESTED_CALLER = CPU3_CALLER + 0x10;
// the stub calls a request, a turn or a serve may take
const LIMIT = 2000000;
// S-TAKEMDET's YC frame: 640 x 480, a Y plane then a C plane (dml_set_control_reg's +307200, spec 5.2), 128-byte
// aligned (the engine's input address registers hold (address >> 7) << 3); its buffer id: bank 0x77, element 1 (the
// manager refuses banks of 119 and up)
export const YC_W = 640, YC_H = 480, YC_ID = 0x7701;
// the buffer's address: in the lab stub's range, past every lab region (src/dev/stub.mjs refuses a load or store there)
export const YC_AT = 0x8A400000;
export const NO_ZOOM = 100;
// A movie's offer (docs/hle-gaps/4.6.md 4.6.42): the picture's own rows by DISP_FRAME's aspect code, 16:9 and 17:9, with
// no bars, and the movie flag 1. D: get_index_yc_aspect 0x5081255c knows the two heights beside 480, and get_dml_result
// takes a movie's cy from the 480 rows the network sees back to the letterboxed frame (0x508122eb..0x50812308); and
// the size TAKE_MOV puts into an offer's buffer (0x506e1d55) is that of the frame's drive mode, from the table 6356
// (0x18d4) of 25 modes of 392 bytes (0x506e1914..0x506e1ab5): 640 x 360 or 640 x 340 in eight of them, 640 x 480 in the
// others (X, E143: read). The handler drops an offer whose flag is not FCS's (0x5080c304..0x5080c326, D; X: the still
// form gives no subject there), as it may at a turn of the dial; OFFERS_LOST in a row, as many as lose any track, are
// the lab's error
const MOVIE_ROWS = { 3: 360, 10: 340 }, OFFERS_LOST = 8;
// S-TAKEMDET's pace: an offer per 1/15 s of lab time, S-SCENE's frame step (play.mjs SCENE_STEP_NS), still scene or
// moving (I: take_mov offers each live-view frame; the lab's live view moves at that step)
export const OFFER_NS = 1e9 / 15;
// S-DML's records: the score (Q12; spec 5.2.1 asks 0x0d00..0x1000); the 10-bit centre's bounds (the clamp at 639 / 479,
// spec 5.2). PART: the class within the subject's group, 3g + PART, of each part S-SCENE names (scene.mjs SUBJECTS), as
// the network itself has them (docs/hle-gaps/4.6.md 4.6.42: which classes its last stage has learned, D from the
// weights, and what each finds, X by the model of it, src/dev/dmlnet.mjs): a helmet and a driver's cab are part 1, and
// neither MOTOR_SPORTS nor TRAIN has a part 2 at all; a head and an airliner's nose (S-SCENE's cockpit) are part 2, an
// eye part 1. E147's LAF fits: it gives the birds', animals' and humans' list record part 2's box where there is one, and
// no other kind's (0x5084e98d..0x5084e9ce, D). AIRPLANE: the kind whose network writes classes 7 and 8 the other way
// round (change_parts_data swaps them, D: spec 5.2)
const SCORE = 0x0E00, MAX_X = 639, MAX_Y = 479;
const PART = { helmet: 1, head: 2, cockpit: 2, cab: 1, face: 2, eye: 1, eye_1: 1, eye_2: 1 }, AIRPLANE = 2, HUMAN = 6;
// the AF library's area kinds MDET's subjects give, by their setters' names fcs_coordinate_set_af_point_mdet_* (E143
// 0x508c4562, 0x508c46f3, 0x508c4955, 0x508c4bb3, D), and where an area holds its middle (face.mjs reads the same)
const SUBJECT_AREAS = new Map([[6, 'tracking'], [7, 'body'], [8, 'part 1'], [9, 'part 2']]), AREA_X = 16, AREA_Y = 20;
// HUMAN's classes (E146's and E147's sixth kind; docs/hle-gaps/4.6.md 4.6.37) are the same three: the bodies 0, the eyes 1
// and the faces 2. D, from its own combination and its functions' names in MDET's trace: a face from class 2, for each up
// to two eyes from class 1, a body from class 0 and one box from class 3, whose meaning is not known (?), and none is
// written. So a person is a body, and where the live view shows the face, that and two eyes (scene.mjs subjectsAt)
const even = (v) => v & ~1;
const record = (cls, [x0, y0, x1, y1]) => ({ cls, score: SCORE, h: even(y1 - y0), w: even(x1 - x0),
  cy: Math.min((y0 + y1) >> 1, MAX_Y), cx: Math.min((x0 + x1) >> 1, MAX_X) });

// S-TAKEMDET's answers of the YC buffer manager for the lab's buffer, on CPU 0 and, with CPU 3 native, for core 3's own
// calls: once a session, by whichever detector is offered an image first (face.mjs S-TAKEFACE has the same buffer). yc:
// the manager's three functions (src/fw/models.mjs mdet.yc). The lock is the offer's, which CPU 0 makes
export function ycAnswers(s, yc) {
  if (s.yc_answers) return;
  s.yc_answers = true;
  const lab = s.lab, on = (v) => (h, r) => ((r.d0 & 0xFFFF) === YC_ID ? h.finish(r, { d0: v }) : lab.passthrough(r));
  lab.hook(yc.lock, on(0), 'S-TAKEMDET lock');
  if (s.cpu3) {
    const on3 = (v) => (api) => ((api.R[0] & 0xFFFF) === YC_ID ? s.cpu3.finish(api, v) : 'step');
    s.cpu3.add_stops([[runtime(yc.address), 'S-TAKEMDET address', on3(YC_AT)], [runtime(yc.release), 'S-TAKEMDET release', on3(0)]]);
    return;
  }
  lab.hook(yc.address, on(YC_AT), 'S-TAKEMDET address');
  lab.hook(yc.release, on(0), 'S-TAKEMDET release');
}

export class MdetDl {
  // session: the PlaySession; camapp: its CamApp (S-CPU3's drain, S-SUBJECT's setting and conditions); f: the model's
  // mdet facts (src/fw/models.mjs)
  constructor(session, camapp, f) {
    this.s = session; this.camapp = camapp; this.f = f;
    this.installed = false;
    this.kind = null;          // S-TAKEMDET: the kind MDET was started with or changed to, null before a start / after END
    this.step = null;          // the offer step (OFFER_NS) last offered
    this.requests = [];        // [api name, kind] of the requests made but the offers, the last ones (PlaySession.trim)
    this.requests_n = 0;       // the requests, all of them and the offers
    this.offers = 0;
    this.rows = YC_H;          // S-TAKEMDET: the last offer's rows, and its movie flag (null: none yet)
    this.movie = null;
    this.movie_watched = false;   // TAKE_MOV's own offers at Movie: watched for their rows (watch_movie),
    this.rows_changed = 0;     // and how many had them changed
    this.lost = 0;             // the offers in a row whose movie flag was not FCS's (the handler drops them)
    this.flags = new Map();    // S-MDETDL: CPU 3's flags by id -> pattern
    this.tasks = [];           // [{name, entry, id, bit}]
    this.turns = new Map();    // task name -> turns run
    this.turn = null;          // the task whose turn runs (the innermost)
    this.waiting = null;       // the task whose turn waits for a nested one (nested_wait), else null
    this.nested = 0;           // nested turns run
    this.serves = 0;           // ring [3][0] posts served
    this.irqs = 0;             // IRQ 285 deliveries (the handler's entries)
    this.callbacks = 0;        // dml_start_callback's entries
    this.deferred = 0;         // the deferred call's IRQ taken in the engine waits
    this.deferred3 = 0;        // CPU 3's deferred-call IRQ runs (as_core)
    this.loads = [];           // the learning data's items loaded, or answered by S-LEARNDATA
    this.unloaded = 0;         // S-LEARNDATA: those answered without a copy
    this.yc = null;            // S-TAKEMDET's YC buffer address
    this.boxes = [];           // S-DML: the bodies' boxes of the last offer's records (MDET's frame)
    this.parts = [];           // S-DML: per body, its parts' boxes {name: box} in the last offer's records
    this.depths = [];          // S-DML: per body, its distance in S-SCENE (main_depth)
    this.net = ['net', 'auto'].includes(session.opts.dml) ? new MdetNet(this, session.opts.dml) : null;   // --dml net, auto: the network itself
    this.by_net = false;       // whether the last offer's records are the network's
    this.offer_t = null;       // the scene time (s) of the last offer's records
    this.table_writes = 0;     // runs of MDET's frame table writer (mdet.table_writer), observed
    this.queues = new Map();   // S-MDETDL: CPU 3's message queues MDET_CALC_MAIN reads, by id -> [message bytes]
    this.events = [];          // S-CPU3's MDET event posts served: [function, argument]
    this.counts = {};          // observed entries of LAF's frame steps (mdet.laf.observe): name -> runs
    this.laf_waits = 0;        // S-CPU3: CPU 0 waits for LAF's answer preceded by a drain
    this.take_msgs = [];       // TAKE's messages 81 served (take_serve): [tracking-source bits, take_mov's LAF mode]
    this.native = false;       // --cpu3 native: MDET's tasks on core 3 (install_native)
    this.mdet_tids = [];       // H-CPU3MDET: [name, task id]
    // TAKE's native route: TAKE_FUNC makes the start, change of kind and end (watch_take), S-TAKEMDET the offers alone
    // (the mutant takemdet-requests: S-TAKEMDET's own requests as well, the double start that hangs)
    this.take_native = !!camapp.take_native && session.opts.mutant !== 'takemdet-requests';
    this.take_seen = 0;        // TAKE's own requests observed (watch_take)
    this.laf_held = 0;         // TAKE's native route: TAKE's mode settings whose tracking-source bits were cleared
    this.serving = false;      // take_serve's own mode setting (not held)
    this.trc = null;           // S-TRCRESULT (trcsrc.mjs), with the through image's own frames
    this.ems = null;           // S-EMSMOTION (emssrc.mjs), with them too
    this.trc_step = null;      // the scene step whose subjects it has
  }
  // TAKE's native route: TAKE's requests observed at the API's entries on CPU 0 (TAKE_FUNC's calls, X), each recorded
  // as S-TAKEMDET's were, with the kind the offers use; installed with the TAKE probe, before TAKE's first request
  watch_take() {
    if (!this.take_native) return;
    const lab = this.lab();
    for (const name of ['start', 'change_mode', 'end']) {
      lab.observe(this.f.api[name], (l, r) => {
        const kind = r.d0 & 0xFF;
        this.requests_n += 1;
        this.requests.push([name, kind]);
        this.take_seen += 1;
        if (name === 'end') { this.kind = null; this.step = null; } else this.kind = kind;
        this.log('takemdet', `TAKE's ${name}(${kind}${kind ? `, ${KINDS[kind]}` : ''}) from ${where(r.mdr)}`);
      }, `obs-take-mdet-${name}`);
    }
    const T = this.f.take;
    // with the through image's own frames (--lv-frames auto or on) the chase cycle has its frame events and the bits pass
    if (this.s.opts.mutant === 'takemdet-laf' || this.s.opts.through_frames === true) return;
    lab.hook(T.mode_set, (h, r) => {
      const bits = (r.d0 & r.d1 & T.laf_sources) >>> 0;
      if (!this.serving && bits && !this.camapp.take?.thr_frames) {
        this.laf_held += 1;
        this.log('takemdet', `take_mov's mode ${h8(r.d0)} under ${h8(r.d1)} from ${where(r.mdr)}: tracking-source bits ${h8(bits)} held off`);
        lab.sim.set_registers({ ...r, d0: (r.d0 & ~T.laf_sources) >>> 0, fault: 0 });
      }
      lab.passthrough(r);
    }, 'S-TAKEMDET LAF mode');
  }
  get used() { return this.requests_n > 0; }
  // TAKE has MDET started at a kind it runs: under --lv-frames auto the through image's frames run then, with
  // S-SCENE's live view (take.mjs thr_frames)
  tracking() { return this.kind !== null && this.runs(this.kind); }
  // whether MDET runs at a kind (its start's own range, 1..kinds: 5 on E143, 6 on E146 and E147)
  runs(kind) { return kind >= 1 && kind <= this.f.kinds; }
  lab() { return this.s.lab; }
  u16(a) { const b = this.lab().sim.read(a, 2); return b[0] | b[1] << 8; }
  log(kind, what) { this.camapp.log.push([kind, what]); }
  // The hooks, at MDET's first request (a session that never turns subject detection on runs as before)
  install() {
    if (this.s.cpu3) { this.install_native(); return; }                            // --cpu3 native: on core 3
    const lab = this.lab(), f = this.f;
    this.ids = new Set(f.flags.map((w) => this.u16(w)));
    for (const id of this.ids) if ((id & 0x3000) !== 0x3000) throw new MdetError(`S-MDETDL: flag id ${h8(id)} is not a CPU 3 object`);
    for (const id of this.ids) this.flags.set(id, 0);
    this.tasks = f.tasks.map((t) => (t.queue ? { name: t.name, entry: t.entry, queue: this.u16(t.queue) } : { name: t.name, entry: t.entry, id: this.u16(t.flag), bit: t.bit, core3: !!t.core3 }));
    this.core3_fns = new Set(Object.values(f.posts));
    for (const t of this.tasks.filter((x) => x.queue !== undefined)) {
      if ((t.queue & 0x3000) !== 0x3000) throw new MdetError(`S-MDETDL: queue id ${h8(t.queue)} of ${t.name} is not a CPU 3 object`);
      this.queues.set(t.queue, []);
    }
    this.dml_done = [this.u16(f.dml_done[0]), f.dml_done[1]];
    this.nested_flag = this.u16(f.nested_wait);
    this.dml = lab.sim.m.devices.dml;
    if (!this.dml) throw new MdetError('S-MDETDL: the machine has no DML engine (src/fw/board.mjs dml)');
    this.pdt = lab.sim.m.devices.pdt;
    if (!this.pdt) throw new MdetError('S-MDETDL: the machine has no PDT / TRC unit (src/fw/board.mjs pdt)');
    // S-MDETDL: the kernel's flag calls on CPU 3's flags
    const mine = (r) => this.ids.has(r.d0 & 0xFFFF);
    lab.wrap(OLY.set, (prev) => (h, r) => (mine(r) ? this.set_flag(h, r) : prev(h, r)));
    lab.wrap(OLY.iset, (prev) => (h, r) => (mine(r) ? this.set_flag(h, r) : prev(h, r)));
    lab.wrap(OLY.clear, (prev) => (h, r) => (mine(r) ? this.clear_flag(h, r) : prev(h, r)));
    lab.wrap(OLY.wait, (prev) => (h, r) => (mine(r) ? this.wait_flag(h, r) : prev(h, r)));
    // S-CPU3: a CPU 0 wait for LAF's answer (mdet_laf_end's, take.laf_wait) is preceded by the service of CPU 3's ring,
    // where its request waits (nested: the waiting call's stack stays; DISP_FRAME's posts wait for the next drain)
    const lafWait = this.u16(f.take.laf_wait);
    lab.wrap(OLY.wait, (prev) => (h, r) => {
      if ((r.d0 & 0xFFFF) !== lafWait || this.turn) return prev(h, r);
      const saved = { ...r };
      this.camapp.drain_cpu3(true);
      this.laf_waits += 1;
      if (lab.sim.packet('G' + packRegs(saved)) !== 'OK') throw new MdetError('S-CPU3: registers not restored after the drain before LAF\'s answer');
      return prev(h, saved);
    });
    // S-MDETDL: the kernel's queue calls on MDET_CALC_MAIN's queue
    const myq = (r) => this.queues.has(r.d0 & 0xFFFF);
    lab.wrap(OLY.qwr, (prev) => (h, r) => (myq(r) ? this.queue_write(h, r) : prev(h, r)));
    lab.wrap(OLY.qrd, (prev) => (h, r) => (myq(r) ? this.queue_read(h, r) : prev(h, r)));
    // S-MDETDL: the poster's return path serves the ring (S-CPU3)
    lab.hook(f.post.done, (h, r) => {
      const saved = { ...r };
      this.camapp.drain_cpu3(true);
      if (lab.sim.packet('G' + packRegs(saved)) !== 'OK') throw new MdetError('S-MDETDL: registers not restored after the post');
      lab.passthrough(saved);
    }, 'S-MDETDL post');
    lab.hook(f.post.busy, (h, r) => { throw new MdetError(`S-MDETDL: MDET's request slot is busy at a post from ${where(r.mdr)}: its retry timer is not modelled`); }, 'S-MDETDL busy');
    // S-DML: IRQ 285 as a lab-delivered source; the handler and the callback observed (counts)
    lab.kernel.add_source(this.dml.cfg.irq, () => this.dml.pending());
    lab.observe(f.dml.irq_handler, () => { this.irqs += 1; }, 'obs-dml-irq');
    lab.observe(f.dml.callback, () => { this.callbacks += 1; }, 'obs-dml-callback');
    lab.observe(f.table_writer, () => { this.table_writes += 1; }, 'obs-mdet-table');
    for (const [name, at] of Object.entries(f.laf.observe)) lab.observe(at, () => { this.counts[name] = (this.counts[name] ?? 0) + 1; }, `obs-mdet-${name}`);
    // S-LEARNDATA
    lab.hook(f.learning.read, (h, r) => this.learning_read(h, r), 'S-LEARNDATA');
    // S-TAKEMDET: the YC buffer
    this.yc = YC_AT;
    ycAnswers(this.s, f.yc);
    this.installed = true;
    this.fcs_init();                                                                 // H-FCSAF
    this.mdet_init();                                                                // H-MDETINIT
    this.take_init();                                                                // S-TAKEMDET
    this.log('mdet', `installed: CPU 3 flags ${[...this.ids].map(h8).join(', ')}, queue ${[...this.queues.keys()].map(h8).join(', ')}, the YC buffer ${h8(this.yc)}`);
  }
  // --cpu3 native (cpu3.mjs, docs/hle-gaps/4.6.md 4.6.15): MDET's tasks on core 3. H-FCSAF, H-MDETINIT and TAKE's
  // callback as above on CPU 0, then MDET's six tasks started through the boot stage's OlyTaSt sites (H-CPU3MDET), each
  // to its first wait on core 3. From then on S-TAKEMDET's requests post to ring [3][0] as on the camera and core 3's
  // IRQ 324 takes them: MDET's function, its tasks, their flags and queue, the engine's deferred start (IRQ 53 on bank
  // 3), the engine's IRQ 285 (attached on core 3 by MDET's lazy init, so bank 3 presents it) and LAF's events all run
  // natively on core 3, with lab time moving between them. S-MDETDL, S-CPU3's MDET service, the lab-kept flags and
  // queue and the nested turns are not used. Core 3's stops: the learning data's read (S-LEARNDATA) and its NAND
  // access (S-RESNAND), the YC buffer manager's answers for S-TAKEMDET's id, and the counting observers of the
  // engine's IRQ handler and callback, MDET's table writer and LAF's steps; the lock, which the CPU 0 offer makes, stays CPU 0's hook
  install_native() {
    const lab = this.lab(), f = this.f, c3 = this.s.cpu3;
    this.native = true;
    this.ids = new Set(f.flags.map((w) => this.u16(w)));
    for (const id of this.ids) if ((id & 0x3000) !== 0x3000) throw new MdetError(`H-CPU3MDET: flag id ${h8(id)} is not a CPU 3 object`);
    this.dml = lab.sim.m.devices.dml;
    if (!this.dml) throw new MdetError('H-CPU3MDET: the machine has no DML engine (src/fw/board.mjs dml)');
    this.pdt = lab.sim.m.devices.pdt;
    if (!this.pdt) throw new MdetError('H-CPU3MDET: the machine has no PDT / TRC unit (src/fw/board.mjs pdt)');
    lab.hook(f.post.busy, (h, r) => { throw new MdetError(`S-TAKEMDET: MDET's request slot is busy at a post from ${where(r.mdr)}: its retry timer is not modelled`); }, 'S-TAKEMDET busy');
    this.yc = YC_AT;
    this.learn_rec = this.heap_block(8, 4);
    lab.sim.write(this.learn_rec, pack('<II', f.learning.dest, f.learning.size));
    ycAnswers(this.s, f.yc);
    const count = (fn) => () => { fn(); return 'step'; };
    c3.add_stops([
      [runtime(f.dml.irq_handler), 'obs-dml-irq', count(() => { this.irqs += 1; })],
      [runtime(f.dml.callback), 'obs-dml-callback', count(() => { this.callbacks += 1; })],
      [runtime(f.table_writer), 'obs-mdet-table', count(() => { this.table_writes += 1; })],
      ...Object.entries(f.laf.observe).map(([name, at]) => [runtime(at), `obs-mdet-${name}`, count(() => { this.counts[name] = (this.counts[name] ?? 0) + 1; })]),
      // S-TRCRESULT, S-EMSMOTION: LAF's start event, once a tracking and before its engines' first runs (X)
      [runtime(f.events.laf_start), 'obs-mdet-laf-start', count(() => { this.trc?.restart(); this.ems?.restart(); })],
      [runtime(f.learning.read), 'S-LEARNDATA', (api) => this.learning_read3(api)],
      [runtime(NAND_ACCESS()), 'S-RESNAND', (api) => this.nand_access3(api)]]);
    this.installed = true;
    this.fcs_init();                                                                 // H-FCSAF
    this.mdet_init();                                                                // H-MDETINIT
    this.take_init();                                                                // S-TAKEMDET
    this.mdet_tids = c3.start_mdet();                                                // H-CPU3MDET
    if ((this.camapp.take?.thr_mode ?? 'off') !== 'off') {                           // S-TRCRESULT, S-EMSMOTION
      const { bus, ems1 } = lab.sim.m.devices;
      this.trc = new TrcSource(bus);
      this.ems = new EmsSource(bus, () => this.trc.things);
      if (this.s.opts.mutant !== 'no-trcresult') this.pdt.e.trc.source = (p) => this.trc.words(p);
      if (this.s.opts.mutant !== 'no-emsmotion') ems1.motion = (ch, p) => this.ems.run(ch, p);
    }
    this.log('mdet', `installed on core 3: ${this.mdet_tids.map(([n, id]) => `${n} ${h8(id)}`).join(', ')}, the YC buffer ${h8(this.yc)}`);
  }
  // the learning data's read on core 3 (as learning_read): the reader runs on where the host has the item, else
  // S-LEARNDATA's answer, the reader's record {address, size} in a0
  learning_read3(api) {
    const R = api.R, L = this.f.learning;
    if ((R[0] & 0xFFFF) !== L.group) return 'step';
    const item = R[1] & 0xFFFF;
    if ((R[4] >>> 0) !== L.dest || item >= this.f.kinds) {
      return api.park(`S-LEARNDATA: read of group ${h8(L.group)} item ${item} to ${h8(R[4])} on core 3 from ${h8(disasm(R[11] >>> 0))}: not learning_data_load's`);
    }
    if (this.learning_held(item)) return 'step';
    this.log('learndata', `item ${item} (${KINDS[item + 1]}): ${L.size} bytes to ${h8(L.dest)} answered on core 3, not copied`);
    R[4] = this.learn_rec | 0;
    return this.s.cpu3.finish(api);
  }
  // S-RESNAND on core 3: the NAND access of the learning data's read; no other is known of MDET's tasks. With
  // S-NANDCTL (opt-in) the learning data is served here too, and any other access runs natively
  nand_access3(api) {
    const R = api.R, [op, n, mem, at] = [R[1], R[0], R[4], R[5]].map((v) => v >>> 0);
    if (this.s.resnand?.serve(op, n, mem, at, R[11] >>> 0)) return this.s.cpu3.finish(api, 0);
    if (this.s.nand_ctl) return 'step';
    return api.park(`S-RESNAND: NAND access 0x${op.toString(16)} of ${n} bytes at ${h8(at)} on core 3 from ${h8(disasm(R[11] >>> 0))}: not the learning data's`);
  }
  // H-FCSAF: the AF library's init steps that give LAF's FCS call its record (src/fw/models.mjs mdet.fcs), natively
  // and in the init's order; any error log they make stops the session
  fcs_init() {
    const lab = this.lab(), e0 = lab.kernel.errors.length;
    for (const fn of this.f.fcs.init) lab.call(fn, null, null, null, LIMIT);
    this.errlog_check(e0, 'H-FCSAF', 'H-FCSAF');
    this.s.settle('H-FCSAF');
    this.log('fcsaf', `AF library init steps ${this.f.fcs.init.map(h8).join(', ')}: the AF target record ${[...this.lab().sim.read(this.f.fcs.target, 8)].join(' ')}`);
  }
  // H-MDETINIT: the boot chain's MDET steps after the DML driver's (src/fw/models.mjs mdet.init), natively and in its
  // order: MDET's message queues, then the PDT and the TRC drivers' inits (each attaches its IRQ on CPU 3 and opens and
  // closes its engine, S-PDT); any error log they make stops the session
  mdet_init() {
    const lab = this.lab(), e0 = lab.kernel.errors.length;
    for (const fn of this.f.init) lab.call(fn, null, null, null, LIMIT);
    this.errlog_check(e0, 'H-MDETINIT', 'H-MDETINIT');
    this.s.settle('H-MDETINIT');
    const h3 = (irq) => h8(lab.sim.u32(this.f.cpu3_handlers + 4 * irq));
    this.log('mdetinit', `${this.f.init.map(h8).join(', ')}: CPU 3's handlers of IRQs ${Object.values(this.pdt.cfg.irqs).map((q) => `${q} ${h3(q)}`).join(', ')}`);
  }
  // S-TAKEMDET: TAKE's registration of its LAF status-change callback, as TAKE's start does before it starts MDET
  // (src/fw/models.mjs mdet.status_cb), natively
  take_init() {
    const lab = this.lab(), cb = this.f.status_cb, e0 = lab.kernel.errors.length;
    if (this.take_native) {
      // TAKE's native route: TAKE's start registered it (X); its absence would be a route that did not run that start
      const got = lab.sim.u32(cb.record);
      if (got !== runtime(cb.take)) throw new MdetError(`S-TAKEMDET: on TAKE's native route the status-change callback ${h8(cb.record)} holds ${h8(got)}, not TAKE's ${h8(runtime(cb.take))}`);
      this.log('takemdet', `status-change callback ${h8(cb.take)} registered by TAKE's start`);
      return;
    }
    lab.call(cb.set, { a0: runtime(cb.take) }, null, null, LIMIT);
    this.errlog_check(e0, 'set_status_change_callback', 'S-TAKEMDET');
    this.s.settle('S-TAKEMDET callback');
    this.log('takemdet', `status-change callback ${h8(cb.take)} registered`);
  }
  // A block from S-HEAP's memory, kept for the session (aligned up; S-HEAP's bump, as its malloc takes new blocks)
  heap_block(size, align) {
    const lab = this.lab(), a = Math.ceil(lab.heap / align) * align;
    if (a + size > HEAP_END) throw new MdetError(`S-TAKEMDET: S-HEAP has no ${size} bytes left (at ${h8(lab.heap)})`);
    lab.heap = a + size;
    lab.heap_sizes.set(a, size);
    return a;
  }
  // ---- S-MDETDL: CPU 3's flags
  set_flag(h, r) {
    const id = r.d0 & 0xFFFF;
    this.flags.set(id, (this.flags.get(id) | r.d1) >>> 0);
    h.finish(r, { d0: 0 });
  }
  clear_flag(h, r) {
    const id = r.d0 & 0xFFFF;
    this.flags.set(id, (this.flags.get(id) & r.d1) >>> 0);
    h.finish(r, { d0: 0 });
  }
  // ---- S-MDETDL: CPU 3's queue (OlyQeWr / OlyQeRd: d0 the id, d1 the timeout, a0 a descriptor {address, size}); a
  // message is kept as its bytes, in order; a read on an empty queue ends the turn of the queue's own task and is an
  // error anywhere else
  queue_write(h, r) {
    const lab = this.lab(), id = r.d0 & 0xFFFF, [at, size] = [lab.sim.u32(r.a0), lab.sim.u32(r.a0 + 4)];
    if ((r.d1 | 0) !== TMO_FOREVER || size !== this.f.queue_message) {
      throw new MdetError(`S-MDETDL: OlyQeWr on queue ${h8(id)} with timeout ${r.d1 | 0} and ${size} bytes from ${where(r.mdr)}: not modelled`);
    }
    this.queues.get(id).push(lab.sim.read(at, size).slice());
    h.finish(r, { d0: 0 });
  }
  queue_read(h, r) {
    const lab = this.lab(), id = r.d0 & 0xFFFF, q = this.queues.get(id), saved = { ...r };
    const [at, size] = [lab.sim.u32(r.a0), lab.sim.u32(r.a0 + 4)];
    if ((r.d1 | 0) !== TMO_FOREVER) throw new MdetError(`S-MDETDL: OlyQeRd on queue ${h8(id)} with timeout ${r.d1 | 0} from ${where(r.mdr)}: not modelled`);
    if (!q.length) {
      if (this.turn && this.turn.queue === id) throw new TurnDone();
      throw new MdetError(`S-MDETDL: OlyQeRd on the empty queue ${h8(id)} from ${where(r.mdr)} would block${this.turn ? ` in ${this.turn.name}'s turn` : ''}`);
    }
    const m = q.shift();
    if (m.length > size) throw new MdetError(`S-MDETDL: a ${m.length}-byte message on queue ${h8(id)} for a ${size}-byte buffer`);
    lab.sim.write(at, m);
    h.finish(saved, { d0: 0 });
  }
  satisfied(id, want, mode) {
    const p = this.flags.get(id);
    if (mode === TWF_ORW) return (p & want) !== 0;
    if (mode === TWF_ANDW) return (p & want) === want;
    throw new MdetError(`S-MDETDL: wait mode ${mode} on flag ${h8(id)}`);
  }
  wait_flag(h, r) {
    const lab = this.lab(), id = r.d0 & 0xFFFF, want = r.d1 >>> 0, mode = r.a1 & 0xFF, saved = { ...r };
    if (!this.satisfied(id, want, mode)) {
      if (this.turn && id === this.turn.id) throw new TurnDone();
      if (id === this.dml_done[0] && (want & this.dml_done[1])) this.engine_wait(saved);
      else if (this.turn && id === this.nested_flag && !this.waiting) this.nested_wait();
      if (lab.sim.packet('G' + packRegs(saved)) !== 'OK') throw new MdetError('S-MDETDL: registers not restored after the engine wait');
      if (!this.satisfied(id, want, mode)) {
        throw new MdetError(`S-MDETDL: wait for CPU 3 flag ${h8(id)} pattern ${h8(want)} (mode ${mode}) from ${where(saved.mdr)} would block: the flag is ${h8(this.flags.get(id))}${this.turn ? ` in ${this.turn.name}'s turn` : ''}`);
      }
    }
    if (saved.a0) lab.sim.write(saved.a0, pack('<I', this.flags.get(id)));
    h.finish(saved, { d0: 0 });
  }
  // A turn's wait for other tasks' answers (mdet_laf_stop_trc_pdt's wait on the flag 0x300f for PDT's and TRC's ends,
  // mdet.nested_wait): CPU 3's ring served at once (S-CPU3), the posted dispatches' tasks taking their turns nested, on
  // a stack of their own, as CPU 3's scheduler would run them while the waiting task blocks (I: their order); the
  // waiting task's turn then goes on with its registers restored (wait_flag). One level only
  nested_wait() {
    this.waiting = this.turn;
    try { this.camapp.drain_cpu3(true); } finally { this.waiting = null; }
  }
  // The offer's wait for the engine: the driver's deferred start taken, then the lab clock to the run's completion,
  // whose IRQ the lab delivers
  engine_wait(saved) {
    const lab = this.lab(), irq = this.f.deferred, intc = lab.nk.intc;
    if ([...intc.present_now().values()].includes(irq)) {
      const handler = lab.sim.u32(HANDLER_TABLE + 4 * irq);
      if (!handler) throw new MdetError(`S-MDETDL: IRQ ${irq} presented with no handler attached`);
      K.in_interrupt(lab.lt, () => lab.calls(disasm(handler), null, ISR_SP, ISR_CALLER, LIMIT));
      this.deferred += 1;
    }
    if (!this.dml.busy() && !this.dml.pending()) {
      throw new MdetError(`S-MDETDL: the wait for the engine from ${where(saved.mdr)}: no run in progress (the driver's start did not come)`);
    }
    if (this.dml.busy()) lab.advance(this.dml.due - lab.lab_time(), `S-DML run ${this.dml.runs}`);
    if (this.dml.pending()) lab.kernel.deliver();
  }
  // ---- S-CPU3's MDET posts (camapp.mjs drain_cpu3): the function in interrupt context, then the tasks' turns
  // fn: the posted function (disassembly address), MDET's request function or one of its event setters (event_fn)
  serve(arg, fn = this.f.post.fn) {
    const lab = this.lab();
    if (this.turn && this.turn !== this.waiting) throw new MdetError(`S-MDETDL: a post of ${h8(fn)} served inside ${this.turn.name}'s turn`);
    this.serves += 1;
    if (fn !== this.f.post.fn) this.events.push([fn, arg]);
    this.as_core(this.core3_fns.has(fn), () => K.in_interrupt(lab.lt, () => lab.calls(fn, { a0: arg }, ISR_SP, ISR_CALLER, LIMIT)));
    for (let n = 0; ; n++) {
      const t = this.tasks.find((x) => this.runnable(x));
      if (!t) break;
      if (n >= 64) throw new MdetError(`S-MDETDL: ${n} turns after one post and ${t.name} still runnable`);
      this.run_turn(t);
    }
  }
  // a task's turn is due when its flag has a bit it waits for, or its queue a message
  runnable(t) {
    if (t === this.waiting) return false;
    return t.queue !== undefined ? this.queues.get(t.queue).length > 0 : (this.flags.get(t.id) & t.bit) !== 0;
  }
  // S-CPU3: the disassembly address of an MDET event setter posted to CPU 3 (models.mjs mdet.events), else null
  event_fn(fn) {
    const a = disasm(fn);
    return this.installed && (Object.values(this.f.events).includes(a) || Object.values(this.f.posts).includes(a)) ? a : null;
  }
  // fn with the core register (0x8050) at 3 when on, as CPU 3 reads it, and back at the lab's 0 after. The deferred
  // calls CPU 3's code posted meanwhile (its own ring, mdet.cpu3_deferred: the PDT and TRC drivers' interfaces post
  // their open, close and start callbacks so) then run as CPU 3's IRQ 53 would take them: the handler CPU 3's table
  // holds (mdet.cpu3_handlers), in interrupt context with the core register at 3, until the ring is empty (I: on CPU 3
  // they would preempt the task at once; here they follow the turn). A post through a ring [t][3] (CPU 3 to any CPU)
  // has no server in the lab: one is the session's error. A TurnDone from fn ends the turn after these
  as_core(on, fn) {
    if (!on) return fn();
    const lab = this.lab(), sim = lab.sim, ipi = this.cpu3_ipi(), was = sim.u32(CORE_INDEX);
    let err = null;
    sim.word(CORE_INDEX, 3);
    try { fn(); } catch (e) { err = e; } finally { sim.word(CORE_INDEX, was); }
    if (err && !(err instanceof TurnDone)) throw err;
    this.cpu3_deferred_run();
    const after = this.cpu3_ipi(), moved = [0, 1, 2, 3].filter((t) => after[t] !== ipi[t]);
    if (moved.length) throw new MdetError(`S-MDETDL: CPU 3's code posted through ${moved.map((t) => `ring [${t}][3]`).join(', ')}, which the lab does not serve`);
    if (err) throw err;
  }
  // the write indexes of the rings [0..3][3]
  cpu3_ipi() { const lab = this.lab(); return [0, 1, 2, 3].map((t) => lab.sim.read(lab.ipi_desc(t, 3)[0], 1)[0]); }
  // CPU 3's deferred calls: its ring's write and read indexes (+0x180, +0x184; the runner 0x5005062d) differ while
  // calls wait; IRQ 53's handler runs them
  cpu3_deferred_run() {
    const lab = this.lab(), sim = lab.sim, d = this.f.cpu3_deferred, irq = this.f.deferred;
    for (let n = 0; sim.u32(d + 0x180) !== sim.u32(d + 0x184); n++) {
      if (n >= 8) throw new MdetError(`S-MDETDL: CPU 3's deferred calls still waiting after ${n} runs of IRQ ${irq}`);
      const handler = sim.u32(this.f.cpu3_handlers + 4 * irq);
      if (!handler) throw new MdetError(`S-MDETDL: CPU 3's deferred calls wait and its IRQ ${irq} has no handler attached`);
      const was = sim.u32(CORE_INDEX);
      sim.word(CORE_INDEX, 3);
      try { K.in_interrupt(lab.lt, () => lab.calls(disasm(handler), null, ISR_SP, ISR_CALLER, LIMIT)); } finally { sim.word(CORE_INDEX, was); }
      this.deferred3 += 1;
    }
  }
  run_turn(t) {
    const lab = this.lab(), outer = this.turn, nested = outer !== null;
    this.turn = t;
    this.turns.set(t.name, (this.turns.get(t.name) ?? 0) + 1);
    if (nested) this.nested += 1;
    try {
      this.as_core(t.core3, () => lab.calls(t.entry, null, nested ? NESTED_STACK : CPU3_STACK, nested ? NESTED_CALLER : CPU3_CALLER, LIMIT));
      throw new MdetError(`S-MDETDL: ${t.name}'s body returned`);
    } catch (e) {
      if (!(e instanceof TurnDone)) throw e;
    } finally { this.turn = outer; }
  }
  // ---- the learning data
  // whether the resource reader can run on for the item: the host has it (src/lab/resnand.mjs learning, which holds it
  // for the read's NAND access). On the lab CPU with S-NANDCTL the access runs down to the controller, whose chip has
  // only the extract's records: S-LEARNDATA there
  learning_held(item) {
    const L = this.f.learning, r = this.s.resnand;
    this.loads.push(item);
    if (r && (this.native || !this.s.nand_ctl) && r.learning(L.group, item, L.size)) {
      this.log('learndata', `item ${item} (${KINDS[item + 1]}): ${L.size} bytes to ${h8(L.dest)} read natively`);
      return true;
    }
    this.unloaded += 1;
    return false;
  }
  learning_read(h, r) {
    const lab = this.lab(), L = this.f.learning;
    if ((r.d0 & 0xFFFF) !== L.group) { lab.passthrough(r); return; }
    const item = r.d1 & 0xFFFF;
    if ((r.a0 >>> 0) !== L.dest || item >= this.f.kinds) {
      throw new MdetError(`S-LEARNDATA: read of group ${h8(L.group)} item ${item} to ${h8(r.a0)} from ${where(r.mdr)}: not learning_data_load's`);
    }
    if (this.learning_held(item)) { lab.passthrough(r); return; }
    const rec = lab.alloc(pack('<II', L.dest, L.size), 4);
    this.log('learndata', `item ${item} (${KINDS[item + 1]}): ${L.size} bytes to ${h8(L.dest)} answered, not copied`);
    h.finish(r, { a0: rec });
  }
  // ---- S-TAKEMDET
  // After lab time passed (camapp.mjs tick): the requests, then S-TAKEFRAME's subject bit (on while MDET runs and the
  // live scene is shown), then the offer, so that the offer's UP_FACE finds the bit
  tick() {
    const s = this.s, sub = this.camapp.subject;
    if (!this.camapp.started || !sub) return;
    if (this.take_native) { this.tick_take(); return; }
    const live = sub.live(), kind = live ? sub.kind() : null, run = kind !== null && this.runs(kind);
    if (run) {
      if (this.kind === null) this.request('start', kind);
      else if (kind !== this.kind) this.request('change_mode', kind);
      this.kind = kind;
    } else if (kind === 0 && this.kind !== null) {
      this.request('end', 0);
      this.kind = null; this.step = null;
    }
    this.camapp.take_subject_frames(live && this.kind !== null);                     // S-TAKEFRAME
    if (!run) return;
    const step = Math.floor(s.lab.lab_time() / OFFER_NS);
    if (step !== this.step) { this.step = step; this.offer(); }
  }
  // TAKE's native route: MDET installed after TAKE's first request, then an offer per step while TAKE has MDET
  // started at a kind, the live scene is shown, MDET's request slot is free (no request of TAKE's in flight: an offer
  // then would take the poster's busy branch) and LAF is started (subject.active, which START's LAF start sets and
  // END's clears)
  tick_take() {
    const sub = this.camapp.subject, lab = this.lab();
    // with the through image's own frames LAF also runs for C-AF + TR, with no request to MDET at all: the tasks are
    // then started once TAKE's start has registered its callback (on the camera they run from the boot on). Not under
    // --lv-frames auto, whose frames come with MDET's request
    const early = this.camapp.take?.thr_mode === 'on' && this.s.cpu3 && lab.sim.u32(this.f.status_cb.record) === runtime(this.f.status_cb.take);
    if (!this.take_seen && !early) return;
    if (!this.installed) this.install();
    this.trc_tick(sub);
    if (this.kind === null || !this.runs(this.kind) || !sub.live()) return;
    if (lab.sim.read(this.f.post.slot, 1)[0] || lab.sim.read(sub.f.active, 1)[0] !== 1) return;
    const step = Math.floor(lab.lab_time() / OFFER_NS);
    if (step !== this.step) { this.step = step; this.offer(); }
  }
  // S-TRCRESULT: the subjects in view, at each step of the scene (ready for the tracking's first frame: the engine's
  // start comes inside core 3's step, where the placer's calls cannot run)
  trc_tick(sub) {
    if (!this.trc) return;
    if (!sub.shown()) { this.trc.things = []; this.trc_step = null; return; }
    const { step, t } = this.s.scene_step(), key = JSON.stringify([step, this.s.device, sceneKey(this.s.scene, 'subject'), this.s.lv_window()]);
    if (key === this.trc_step) return;
    this.trc_step = key;
    this.trc.things = sub.things(t);
  }
  request(name, kind) {
    if (!this.installed) this.install();
    const lab = this.lab();
    // --cpu3 native: while the engine runs, MDET_DL_REQ on core 3 waits in the offer for its IRQ, and the request
    // (start, change_mode and end wait for MDET's answer on a CPU 0 flag) would wait inside a lab call, where lab time
    // does not move: the lab clock first runs to the run's completion, as the S-MDETDL path's engine wait runs it (the
    // camera's TAKE waits with time moving; core 3 then takes IRQ 285 and the request at CPU 0's idle point)
    if (this.native && this.dml.busy()) lab.advance(this.dml.due - lab.lab_time(), `S-DML run ${this.dml.runs} before ${name}`);
    if (lab.sim.read(this.f.post.slot, 1)[0]) throw new MdetError(`S-TAKEMDET: MDET's request slot is busy before ${name}`);
    this.requests_n += 1;
    this.requests.push([name, kind]);
    const e0 = lab.kernel.errors.length;
    const rc = lab.call(this.f.api[name], { d0: kind }, null, null, LIMIT).d0 & 0xFFFF;
    this.errlog_check(e0, name);
    this.s.settle(`S-TAKEMDET ${name}`);
    if (rc !== 0) throw new MdetError(`S-TAKEMDET: mdet_dl_${name}(${kind}) returned ${rc}`);
    this.log('takemdet', `${name}(${kind}${kind ? `, ${KINDS[kind]}` : ''})`);
    this.camapp.drain_cpu3();                                                       // S-CPU3: DISP_FRAME's posts
  }
  offer() {
    const lab = this.lab(), R = this.f.record, sub = this.camapp.subject;
    const rec = new Uint8Array(R.size), dv = new DataView(rec.buffer);
    this.offers += 1;
    dv.setUint32(0, this.offers, true);
    dv.setUint16(R.buff_id, YC_ID, true);
    dv.setUint16(R.w, YC_W, true);
    dv.setUint16(R.zoom, NO_ZOOM, true);
    rec[R.aspect] = sub.call(sub.f.aspect_code).d0 & 0xFF;
    this.offer_form(rec[R.aspect]);
    dv.setUint16(R.h, this.rows, true);
    rec[R.movie] = +this.movie;
    for (const [o, a, is] of R.tail) { const v = lab.sim.read(a, 1)[0]; rec[o] = is === null ? v : +(v === is); }
    this.requests_n += 1;
    this.by_net = this.net?.on() ?? false;
    const records = this.by_net ? null : this.records(), e0 = lab.kernel.errors.length;
    if (this.by_net) { const at = this.s.scene_step(); this.offer_t = at.t; this.net.prepare(at, this.rows); }
    this.dml.source = records ? () => records : (reg) => this.net_records(reg);    // S-DML's output, this run
    // with --cpu3 native the engine starts on core 3 after the call returns: the records stay the source until the next
    // offer's
    let rc;
    try { rc = lab.call(this.f.api.offer, { a0: lab.alloc(rec, 4) }, null, null, LIMIT).d0 & 0xFFFF; } finally { if (!this.native) this.dml.source = null; }
    this.errlog_check(e0, 'offer_yc_data');
    this.s.settle('S-TAKEMDET offer');
    if (rc !== 0) throw new MdetError(`S-TAKEMDET: mdet_dl_offer_yc_data(frame ${this.offers}) returned ${rc}`);
    this.camapp.drain_cpu3();                                                       // S-CPU3: MDET's UP_FACE, one turn
  }
  // The form of the next offer: a still's or a movie's, by the camera's own movie position (asked without lab time),
  // after a look at what became of the last one
  offer_form(aspect) {
    const lab = this.lab(), F = this.f.movie, mt = lab.sim.m, held = mt?.machineTime ? mt.timeHold(true) : false;
    if (this.movie !== null) this.lost = lab.sim.read(F.fcs, 1)[0] === +this.movie ? 0 : this.lost + 1;
    if (this.lost >= OFFERS_LOST) throw new MdetError(`S-TAKEMDET: MDET dropped ${this.lost} offers: their movie flag is ${+this.movie}, FCS's (${h8(F.fcs)}) is not`);
    try { this.movie = (this.camapp.subject.call(F.on).d0 & 0xFF) !== 0 && this.s.opts.mutant !== 'movie-still'; } finally { if (mt?.machineTime) mt.timeHold(held); }   // (a control: the still form)
    this.rows = this.movie ? MOVIE_ROWS[aspect] : YC_H;
    if (this.rows === undefined) throw new MdetError(`S-TAKEMDET: a movie of DISP_FRAME's aspect code ${aspect}: only 16:9 (3) and 17:9 (10) are known`);
    if (this.movie) this.watch_movie();
  }
  // With the through image's frames TAKE_MOV makes offers of its own beside these. S-THRSRC's frames have a still's
  // drive mode at Movie too, so their record says 480 rows with the movie flag, a form the movie's drive modes do not
  // have (I). E143's MDET would take such a one's places back by 340 rows, E146's and E147's not at all (D, X), and
  // S-DML's records are for the rows of the lab's own offer: from the first movie's offer on, the rows are put right at
  // the call
  watch_movie() {
    if (this.movie_watched) return;
    this.movie_watched = true;
    const lab = this.lab(), R = this.f.record;
    lab.observe(this.f.api.offer, (l, r) => {
      const b = lab.sim.read(r.a0, R.size), h = b[R.h] | b[R.h + 1] << 8, rows = MOVIE_ROWS[b[R.aspect]];
      if (b[R.movie] !== 1 || h !== YC_H || !rows || ['movie-still', 'movie-take480'].includes(this.s.opts.mutant)) return;   // (controls: the rows as TAKE_MOV gives them)
      lab.sim.write(r.a0 + R.h, pack('<H', rows));
      this.rows_changed += 1;
    }, 'obs-take-mdet-offer');
  }
  // TAKE's message 81, which TAKE's status-change callback posts to TAKE's queue when LAF's tracking status changes
  // (its guard byte set until the handler clears it), taken from the queue as TAKE's task would take it (the queue's
  // other messages, which no task of the lab reads, written back in their order) and served by its handler's step to
  // take_mov (mdet.take): the guard cleared, TAKE's tracking-source bits from TAKE's own builders and take_mov's mode
  // setter with them under their mask, natively. The rest of TAKE's live-view rebuild (0x5039bb7e) does not run. A rise
  // of take_mov's LAF mode runs TAKE_MOV's start, whose mdet_laf_start LAF's tasks take on CPU 3 (S-CPU3); a fall runs
  // mdet_laf_end, whose wait S-CPU3 serves (laf_wait). No session calls it (test_mdet.mjs does, spec 5.9): with the LAF
  // mode on, take_mov asks a chase cycle of LAF every live-view frame after its EMS1 run, which the lab cannot make
  // (TAKE_MOV's frame events come from the image pipeline's live-view sequencer, which does not run), and LAF started
  // without them stops taking MDET's subjects (X): a state the camera does not stay in. So in a session with
  // --take stand-in the message stays in TAKE's queue; on the native route TAKE_FUNC takes it, with the tracking bits it
  // hands take_mov cleared unless --lv-frames is on (docs/hle-gaps/4.1.md 4.1.32)
  take_serve() {
    if (this.take_native) { this.take_serve_native(); return; }
    const lab = this.lab(), T = this.f.take;
    if (lab.sim.read(T.posted, 1)[0] !== 1) return;
    const id = this.u16(T.queue), msgs = [];
    for (let m; (m = this.take_queue(id, 'read')); ) msgs.push(m);
    const is = (m) => { const dv = new DataView(m.buffer); return dv.getUint32(8, true) === T.message && dv.getUint32(12, true) === runtime(T.handler); };
    const mine = msgs.filter(is);
    for (const m of msgs.filter((x) => !is(x))) this.take_queue(id, 'write', m);
    if (mine.length !== 1) throw new MdetError(`S-TAKEMDET: TAKE's guard ${h8(T.posted)} is set and its queue ${h8(id)} holds ${mine.length} messages ${T.message}`);
    const e0 = lab.kernel.errors.length, call = (fn, regs = null) => lab.call(fn, regs, null, null, LIMIT).d0 >>> 0;
    lab.sim.write(T.posted, new Uint8Array([0]));
    const bits = (call(T.sources[0], { a0: T.ctx }) | call(T.sources[1])) & T.mask;
    call(T.mode_set, { d0: bits, d1: T.mask, a0: call(T.lv_kind) & 0xFFFF });
    this.errlog_check(e0, 'TAKE\'s message 81', 'S-TAKEMDET');
    this.s.settle('S-TAKEMDET message 81');
    const laf = this.u16(T.laf_mode);
    this.take_msgs.push([bits, laf]);
    this.log('takemdet', `TAKE's message ${T.message}: tracking-source bits ${h8(bits)}, take_mov's LAF mode ${h8(laf)}`);
    this.camapp.drain_cpu3();                                                       // S-CPU3: LAF's start or end
  }
  // TAKE's native route: TAKE_FUNC took message 81 itself (its guard cleared, X) with the tracking-source bits held
  // off; the step to take_mov as above, without the queue, the bits passing
  take_serve_native() {
    const lab = this.lab(), T = this.f.take;
    const e0 = lab.kernel.errors.length, call = (fn, regs = null) => lab.call(fn, regs, null, null, LIMIT).d0 >>> 0;
    const bits = (call(T.sources[0], { a0: T.ctx }) | call(T.sources[1])) & T.mask;
    this.serving = true;
    try { call(T.mode_set, { d0: bits, d1: T.mask, a0: call(T.lv_kind) & 0xFFFF }); } finally { this.serving = false; }
    this.errlog_check(e0, 'TAKE\'s message 81', 'S-TAKEMDET');
    this.s.settle('S-TAKEMDET message 81');
    const laf = this.u16(T.laf_mode);
    this.take_msgs.push([bits, laf]);
    this.log('takemdet', `take_mov's mode as TAKE's message ${T.message}: tracking-source bits ${h8(bits)}, take_mov's LAF mode ${h8(laf)}`);
    this.camapp.drain_cpu3();                                                       // S-CPU3: LAF's start or end
  }
  // one message of TAKE's queue (OlyQeRd / OlyQeWr natively, without waiting): read gives its 16 bytes or null when the
  // queue is empty; write puts one back
  take_queue(id, op, m = null) {
    const lab = this.lab(), size = this.f.queue_message, buf = lab.alloc(m ?? new Uint8Array(size), 4);
    const rc = lab.call(op === 'read' ? OLY.qrd : OLY.qwr, { d0: id, d1: TMO_POLL, a0: lab.alloc(pack('<II', buf, size), 4) }, null, null, LIMIT).d0 | 0;
    if (op === 'read') {
      if (rc === E_TMOUT) return null;
      if (rc !== 0) throw new MdetError(`S-TAKEMDET: OlyQeRd on TAKE's queue ${h8(id)} returned ${rc}`);
      return lab.sim.read(buf, size).slice();
    }
    if (rc !== 0) throw new MdetError(`S-TAKEMDET: OlyQeWr of a message back to TAKE's queue ${h8(id)} returned ${rc}`);
    return null;
  }
  // S-DML's records for an offer: S-SCENE's subjects of the kind now, placed in MDET's frame (subject.mjs frames()),
  // each body in class 3g of its group g and each part it shows in class 3g + PART at its own box, in the network's class order (for
  // AIRPLANE, MDET's classes 7 and 8 are the network's 8 and 7). MDET pairs a part with the body whose box it overlaps
  // and whose centre and size are nearest (judge_comb, spec 5.6): the scene's own geometry, no placement for it
  records() {
    const sub = this.camapp.subject, { t } = this.s.scene_step();
    this.offer_t = t;
    const fr = sub.frames(this.kind, t), none = this.kind === HUMAN && this.s.opts.mutant === 'face-none';   // (a control: nobody found)
    this.boxes = none ? [] : fr.boxes; this.parts = none ? [] : fr.parts; this.depths = none ? [] : fr.depths;
    const first = (i) => 3 * (this.s.opts.mutant === 'subject-group0' ? 0 : fr.groups[i]);         // (a control: every subject in group 0)
    const net = (cls) => (this.kind === AIRPLANE && (cls === 7 || cls === 8) ? 15 - cls : cls);
    const rec = (cls, box) => this.in_rows(record(net(cls), box));
    const out = this.boxes.map((b, i) => rec(first(i), b));
    this.parts.forEach((ps, i) => {
      for (const [name, b] of Object.entries(ps)) {
        if (!Object.hasOwn(PART, name)) throw new MdetError(`S-DML: S-SCENE's part ${JSON.stringify(name)} has no class`);
        out.push(rec(first(i) + PART[name], b));
      }
    });
    return out;
  }
  // --dml net, auto: the network's records for the run; the bodies among them are what the status and the focus go by,
  // in the letterboxed frame MDET takes a movie's middles back to
  net_records(reg) {
    const out = this.net.records(reg), back = (cy) => (this.rows === YC_H ? cy : Math.trunc((cy - YC_H / 2) * this.rows / YC_H) + YC_H / 2);
    this.boxes = out.filter((r) => r.cls % 3 === 0).map(({ cx, cy, w, h }) => [cx - w / 2, back(cy) - h / 2, cx + w / 2, back(cy) + h / 2]);
    this.parts = this.boxes.map(() => ({})); this.depths = this.boxes.map(() => null);
    return out;
  }
  // a record of the letterboxed frame as the network gives it for the offer's rows: MDET makes trunc((cy - 240) rows /
  // 480) + 240 of a movie's cy, so a cy rounded away from the middle comes back as it was; w, h and cx are the frame's (D)
  in_rows(r) {
    const mid = YC_H / 2, d = r.cy - mid;
    return this.rows === YC_H ? r : { ...r, cy: Math.min(MAX_Y, mid + Math.sign(d) * Math.ceil(Math.abs(d) * YC_H / this.rows)) };
  }
  // A request (its CPU 3 side included) that made the firmware log an error stops the session: MDET logs each refusal
  // it makes (a bad state, kind, record or read), and none is expected of the path the lab runs (X)
  errlog_check(e0, what, label = 'S-TAKEMDET') {
    const bad = this.lab().kernel.errors.slice(e0).filter(([code]) => !EXPECTED_ERRLOG.has(code));
    if (bad.length) throw new MdetError(`${label}: ${label === 'S-TAKEMDET' ? 'mdet_dl_' : ''}${what}: the firmware logged ${bad.map(([c, , , w]) => `${h8(c)} from ${w}`).join('; ')}`);
  }
  // MDET's subject records (set_subject_detect_result's, mdet.result): [{sbj_kind, body, parts: [part 1, part 2]}]
  // of the slots whose kind is not 0 and that hold a detected box (at HUMAN the writer gives all 8 slots the kind 13,
  // the empty ones with their boxes 0: X on E147), each box [cx, cy, w, h, rel, dtct] (all 0: none)
  subjects() {
    const lab = this.lab(), R = this.f.result, out = [];
    for (let i = 0; i < R.count; i++) {
      const b = lab.sim.read(R.records + R.size * i, R.size), dv = new DataView(b.buffer, b.byteOffset, b.length);
      const box = (o) => [dv.getUint16(o, true), dv.getUint16(o + 2, true), dv.getUint16(o + 4, true), dv.getUint16(o + 6, true), b[o + 8], b[o + 9]];
      const kind = dv.getUint16(0, true), body = box(R.body), parts = R.parts.map(box);
      if (kind && [body, ...parts].some((x) => x[5])) out.push({ sbj_kind: kind, body, parts });
    }
    return out;
  }
  // The distance (m) of the subject the AF is on, for S-SCENE's focus, or null: with the through image's frames that of
  // the area the AF library chose (aim), else of LAF's candidate (main_depth)
  focus_depth() { return this.camapp.take?.thr_frames ? this.aim()?.depth_m ?? null : this.main_depth(); }
  // The subject the AF library aims at, {what, depth_m}, or null where its area is none of MDET's. The AF's start reads
  // LAF's main subject (0x5082d8aa) and makes its body or part the area where LAF has one (0x508c6718, D; docs/hle-gaps/
  // 4.4.md 4.4.24); the area's middle, in MDET's 640 x 480 frame, names S-DML's box, the nearest one by its own size
  // (within one size: the area is that of an earlier frame)
  aim() {
    const area = this.camapp.take?.fcs_area() ?? 0, sim = this.lab().sim, what = area ? SUBJECT_AREAS.get(sim.read(area, 1)[0]) : null;
    if (!what || this.s.opts.mutant === 'subject-noaim') return null;
    const x = sim.u32(area + AREA_X) >>> 0, y = sim.u32(area + AREA_Y) >>> 0;
    if (this.by_net) { const depth_m = this.net.depth_at([x, y]); return depth_m === null ? null : { what, depth_m }; }   // (no scene's box: what is there)
    const off = ([x0, y0, x1, y1]) => Math.max(Math.abs((x0 + x1) / 2 - x) / (x1 - x0), Math.abs((y0 + y1) / 2 - y) / (y1 - y0));
    const near = this.boxes.map((b, i) => [Math.min(...[b, ...Object.values(this.parts[i] ?? {})].map(off)), this.depths[i]]).sort((a, b) => a[0] - b[0])[0];
    return near && near[0] < 1 ? { what, depth_m: near[1] } : null;
  }
  // The distance (m) of the subject LAF has chosen, for S-SCENE's focus at S1, or null without one. LAF marks a subject
  // that reaches into the AF target's area as its main-subject candidate and keeps it in slot 0 (D, spec 5.6, 5.7), and
  // the table's list has slot 0's box first (table_writer's loop, D); S-SCENE's subject is the one whose box holds that
  // box's middle, the nearest middle of several. That the AF then takes the subject is I: without
  // the through image's frames LAF's main subject stays empty (spec U9), so the AF library sees none, and S1's focus is
  // S-SCENE's own.
  main_depth() {
    const sub = this.camapp.subject;
    if (!this.installed || this.kind === null || !sub?.live()) return null;
    if (this.lab().sim.read(this.f.laf.candidates, 1)[0] !== 1) return null;
    const [box] = this.frames_status().boxes;
    if (!box) return null;
    const mid = ([x0, y0, x1, y1]) => [(x0 + x1) / 2, (y0 + y1) / 2], [x, y] = mid(box), far = (b) => Math.hypot(mid(b)[0] - x, mid(b)[1] - y);
    if (this.by_net) return this.net.depth_at([x, y]);
    const in_ = this.boxes.map((b, i) => [b, this.depths[i]]).filter(([b]) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]);
    return in_.length ? in_.reduce((a, b) => (far(b[0]) < far(a[0]) ? b : a))[1] : null;
  }
  // The subject frames MDET's table holds as the getter would give them to DISP_FRAME (src/fw/models.mjs subject): the
  // kind, the device, the aspect code of the getter's pair, the scene time of the last offer, the list records as
  // [x0, y0, x1, y1] (subject.mjs TABLE_BOX), the main and part records' flags (0 in the lab's sessions, where the
  // list is all of it, X; the state that fills them is spec U9) and the runs of MDET's writer
  frames_status() {
    const lab = this.lab(), F = this.camapp.subject.f, tb = F.table, rd = (a) => lab.sim.read(a, 1)[0];
    const n = rd(F.active) === 1 ? rd(tb.count) : 0, boxes = [];
    for (let i = 0; i < n; i++) boxes.push(TABLE_BOX[tb.size](new Uint16Array(lab.sim.read(tb.list + tb.size * i, tb.size).slice().buffer)));
    const pair = [rd(F.aspect[0]), rd(F.aspect[1])];
    const aspect = Number(Object.keys(F.aspect_pairs).find((k) => F.aspect_pairs[k][0] === pair[0] && F.aspect_pairs[k][1] === pair[1]) ?? 0);
    return { source: 'mdet', kind: this.kind, device: this.s.device, aspect, t: this.offer_t, frames: boxes.length, boxes, main: rd(tb.main[0]), part: rd(tb.part[0]), writes: this.table_writes };
  }
  status() {
    const d = this.dml;
    return { kind: this.kind, requests: this.requests_n, offers: this.offers, serves: this.serves, turns: Object.fromEntries(this.turns),
      deferred: this.deferred, dml_runs: d ? d.runs : 0, irqs: this.irqs, callbacks: this.callbacks, loads: this.loads.length,
      ...(this.net && { net: this.net.status() }), records: this.boxes.length, parts: this.parts.reduce((n, p) => n + Object.keys(p).length, 0),
      subjects: this.installed ? this.subjects().length : 0, laf: this.installed ? this.laf_status() : null,
      events: this.events.length, laf_steps: { ...this.counts }, deferred3: this.deferred3,
      pdt_runs: this.installed ? Object.fromEntries(Object.entries(this.pdt.e).map(([k, x]) => [k, x.runs])) : null };
  }
  // LAF's main-subject state (src/fw/models.mjs mdet.laf): the AF area {x0, y0, x1, y1} its candidate test uses, the
  // candidate byte of each of LAF's subjects, its tracking status and the copy the status callback keeps, and the state
  // in which MDET's writer fills the main and part records (spec U9)
  laf_status() {
    const lab = this.lab(), L = this.f.laf, rd = (a) => lab.sim.read(a, 1)[0];
    return { area: [...new Uint16Array(lab.sim.read(L.area, 8).slice().buffer)], candidates: [...lab.sim.read(L.candidates, 8)],
      tracking: rd(L.tracking), tracking_seen: rd(L.tracking_seen), main_state: rd(L.main_state) };
  }
}
