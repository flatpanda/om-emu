// The TAKE probe (docs/hle-gaps/4.1.md 4.1.4; `--take probe`, off by default; E143, and E146 and E147 since 4.1.34):
// TAKE_FUNC (task 0x69) and TAKE_FUNC_CP (task 0x6a) run natively in place of S-MODACK's answers to TAKE_FUNC's queue,
// under either camapp mode, and every request they make of a module or driver the lab does not run goes to a recording
// stand-in, which records it and answers only where TAKE waits. Addresses are E143's, the port's on the others (D
// unless tagged).
//
//   H-TAKEINIT  before the application starts: USTART2's stage word 0xa32d6d58 set to 1, as USTART2 sets it after its
//               stage 2_1 (0x5012abef from 0x501e8eac; TAKE_FUNC_CP's start polls it through 0x5012abe6 at
//               0x502cda22..0x502cda3f, and TAKE_FUNC's first message starts take_mov's state 0x506d9a35 on it); then
//               TAKE_FUNC's module init (0x502ccff8, USTART's call at 0x50024c2d: the context 0x62a3f140.. cleared and
//               its constants set) natively, and TAKE_FUNC and TAKE_FUNC_CP started with act_tsk as USTART starts them
//               right after it (0x50024c3b, 0x50024c54; the tids from the words 0x60042df8 / 0x60042dfa); both then
//               wait on their queues (0x5e, 0x5f). The application's requests to TAKE_FUNC (its queue 0x5e, the
//               synchronous ones included) leave S-MODACK and go to it
//   S-TAKEREQ   the recording stand-in for each queue TAKE_FUNC and TAKE_FUNC_CP post to (OlyQeWr from their tasks)
//               whose reader the lab does not run (TAKE_REQ_QUEUES): every request is recorded (queue, command,
//               parameter, token, synchronous or not, the sender's return address) and the message dropped; it is
//               answered only where TAKE waits, with what the waiting code reads:
//                 - a synchronous request (TAKE_FUNC's own 0x502ce86d, which posts with the reply queue
//                   TAKE_FUNC_IMDFUNC 0xa7 and returns the reply's u16 status, 0x502ce8ba; or the kernel's sends
//                   0x5002e39d / 0x5002e56e from TAKE_FUNC_CP) returns the status 0;
//                 - an asynchronous request whose word 0 names TAKE_FUNC_CP_POST (0x61), where TAKE_FUNC_CP's start
//                   sequence waits (0x502cdad2), is answered after the step with {u16 status 0, token = word 1, 0}
//                   to 0x61: the sequence clears the token from its pending bits (0x502cdad7..0x502cdae3) and keeps
//                   the first nonzero status as its result (0x502cdb7b..0x502cdb81);
//                 - BC_EXEC's request from that sequence (0x502cd9a8) carries TAKE's completion callback in its
//                   parameter (+4: 0x502cdc0b, which posts token 0x80 to 0x61, the second of the two bits the sequence
//                   sets for BC, 0x502cd9b3): the stand-in calls it natively after the reply (I: that BC calls it when
//                   its start is done; how BC calls it is not read); that is BC's commands 0 and 29, whose handler
//                   reads the parameter's completion; its commands 1 and 28 (TAKE_FUNC_CP's stop) read no
//                   parameter and get the reply alone, and another BC command throws (BC_COMMANDS, 4.1.32);
//                 - a request with word 0 = 0 is not answered (nothing waits for it).
//               Posts to TAKE's own queues, to LENS_EXEC with the native lens and TAKE's replies to its requesters
//               (TAKE's reply function 0x502ce619) go natively and are recorded too. A queue the probe does not know,
//               and a reply queue it has no reading of, throw
//   S-TAKECAM   the camera driver's request switch (cam.c, 0x502a4a46) from TAKE's tasks: TAKE_FUNC_CP's start makes
//               requests 148 and 6 (0x502cd411 -> 0x502cd41f: the 192-byte request on its stack, +0 the id, +3 the
//               argument, +72 TAKE's completion 0x502cd4d0, then a wait on flag TAKE_CAM_EVENT bit 1 under semaphore
//               0x19). The driver's own init did not run in the lab (its request pool 0x6299726c was not built: the
//               allocator handed request 148's handler 0x502a4b74 address 0, which it takes as a failed allocation,
//               logging 0x0a103000, X); since round 4 its first init runs (H-CAMINIT, below), but natively request 148
//               (and 144) only queues an item of its sequence engine, which nothing completes in the lab, and request 6
//               logs 0x0a273000 (X; I: the front end would complete them, after the second init). So the stand-in
//               records the request, returns 0 (accepted) and after the step calls the request's completion natively
//               with d0 0 and a0 the request, as the driver does (0x502a4b92..0x502a4b96, 0x502a4c31..0x502a4c3f).
//               Round 6 (below; docs/hle-gaps/4.2.md 4.2.6): request 6 is the sensor's power-on, which natively stops at
//               the sensor's serial unit even with the second init run, so the stand-in keeps requests 6 and 5
//   S-TAKEUSF   the dust filter's gate-on API (0x50064a69, "USF GATE CONTROL") from TAKE's tasks: TAKE_FUNC_CP's start
//               asks it (0x502cdb34) with its record {callback 0x502cdc97, 0} and waits on flag TAKE_FUNC_CP bit 1,
//               which the callback's deferred count sets (0x502cdcae); the API drives the filter through the timer
//               block at 0x9b880000, which the lab does not model. The stand-in records the call and after the step
//               calls the record's callback natively with d0 0 and a0 the record, as the filter's completion does
//               (0x50064d40..0x50064d5b; 0xffff there is its error)
// The probe keeps H-LENSON (lens.mjs): the lens's bring-up comes before the application starts TAKE, whose start then
// sends LENS_EXEC its own camera-on, which LENS_MAIN takes natively (with S-LENS, its reply: LENS_COMMANDS).
//
// Round 2, the release route to TAKE_EXEC (docs/hle-gaps/4.1.md 4.1.7): TAKE_MAIN and TAKE_MAIN_CP run natively too, and
// under control camapp 3 (the components with their transactions native) the shooting sequence's own take requests
// reach TAKE_MAIN:
//   H-TAKEMAIN  after H-TAKEINIT: TAKE_MAIN's module init (0x50399619, the boot stage 0x501e8e84's call at 0x501e8f7b,
//               after USTART2's stage word at 0x501e8eac: TAKE_EXEC 0x5a and TAKE_POST 0x63 bound to its flag
//               (0x60042ffe) bits 2 and 4, its context 0x62a3f018.. set) natively, then TAKE_MAIN (task 107) and
//               TAKE_MAIN_CP (task 114) started with act_tsk as the boot stage 0x501e94a5 starts them (0x501e9bbf,
//               0x501e9bcd; the tids from the words 0x60042dfc / 0x60042e0a; TAKE_PROXY, which it starts next at
//               0x501e9bdb: H-TAKEPROXY). TAKE_EXEC leaves S-MODACK, so the take requests go to TAKE_MAIN natively;
//               what TAKE_MAIN and TAKE_MAIN_CP take joins the record (TAKE_MAIN's mailbox, TAKE_EXEC and TAKE_POST),
//               their requests go through S-TAKEREQ as TAKE_FUNC's do (a reply on TAKE_POST only where TAKE_MAIN's
//               handler for its token was read, MAIN_REPLIES; any other throws), and TAKE's synchronous request
//               0x502ce86d from TAKE_MAIN to a queue whose task runs natively (TAKE_FUNC; TAKE_MAIN's helper
//               0x5039a01c, reply queue TAKE_IMDFUNC 0xa8) runs natively. Since 2026-12-03 (docs/hle-gaps/4.3.md
//               4.3.45) the application's synchronous sends to TAKE_EXEC (the kernel's 0x5002e39d; the one reached
//               is the movie recorder's prepare, command 2, at REC in the dial's Movie, X) go to TAKE_MAIN natively too
//               and wait for its reply on the send's own queue; until then S-MODACK answered them E_OK and TAKE_MAIN
//               never saw them
//   H-TAKEPROXY (docs/hle-gaps/4.3.md 4.3.72) TAKE_PROXY (task 120, the tid word 0x60042e16, entry 0x503a9880), the task
//               that keeps a burst's take requests, started after H-TAKEMAIN as the boot stage starts it (0x501e9bdb);
//               its module init 0x503a97c7 is a call of TAKE_MAIN's own (0x503996b2), so it has run. TAKE_PROXY_EXEC
//               0xc5 and TAKE_PROXY_POST 0xc6 are native; TAKE_MAIN's start of a burst (0x503b32af, command 0x80000000)
//               is synchronous and its reply is the task's (0x503a9c60). The mutant no-takeproxy: not started, a
//               burst drive's S2 stops at that request (the lab until 4.3.72)
//   H-ISEQ      (docs/hle-gaps/4.3.md 4.3.85) the four tasks of the still sequences that merge frames, ISEQ_MAIN, ISEQ_PROC,
//               ISEQ_COMP and ISEQ_COMP2 (E143's tasks 68, 125, 124 and 128): their module's init 0x50863cb5 natively and
//               act_tsk of each, between TAKE_MAIN's init and its start as the boot stage 0x501e94a5 has them
//               (0x501e9ad3..0x501e9b32); each then waits on its flag or queue. ISEQ_MAIN's three queues are native, so
//               TAKE_MAIN's hand-over of a High Res Shot's frame goes to it. The addresses are read from the image
//               (src/fw/facts.mjs iseqTasks, iseqFrames, imageLibrary). The mutant no-iseq: not started, the hand-over
//               ends the session (the lab until 4.3.85)
//   S-UHSCAP    (with take_still; 4.3.72) the camera driver's request 7 of StlUhs, TAKE_MAIN's state of the SH1 and SH2
//               drives and of Pro Capture's two (0x503ae440, its call's return 0x503ae4ea): accepted (0), then the frames
//               the driver would take, one per UHS_FRAME_NS: the frame's number in its result, bit 1 (start) of each
//               plane's slot, at the next frame bit 2 (end) of each whose packet does not ask for none (UHS_QUIET,
//               4.3.96), until the module's stop is taken; then the completion (UHS_E143's comment).
//               Each picture is the lab's at TAKE_PROXY's event 0x0408003b for its shot (proxy_shot). SH2's request adds
//               the planes 0x300 and 0x400 and the event 0x200 before each frame (4.3.78); any other slot or mask is
//               refused by name. Live ND's request (state DigitalNd, 4.3.100) has the frames' number and ends by itself
//               (DIGITAL_ND, nd_tick), its frames as far apart as the driver takes them (ndPeriod, 4.3.101); its picture is S-NDSUM's (dspeng.mjs). With Pro Capture the request starts at
//               S1 and TAKE keeps the frames: the shots kept before S2 are posted after it, so their pictures are the
//               lab's of that moment, not of their frames'. The mutant uhs-all-slots: events for a plane without a
//               packet too, and SH2's first frame never ends. The mutant uhs-all-ends: the end of every plane, and
//               takepic runs for a frame without a shot (the lab until 4.3.96). The AE planes' result names the frame,
//               with statistics of 0 (4.3.87); the mutant no-uhsae writes none, and EXP gives up after 2 s (the lab
//               until 4.3.87)
//   S-PIXCLEAN  (4.7.76) Setup's Pixel Mapping on a sensor without defects (pixclean.mjs): TAKE_FUNC's mapping
//               (0x503a87b4) sends LENS_EXEC command 6 (natively with the native lens) and asks the camera driver for an
//               exposure, then has the image pipe look for defects in it; each look finds none, and the rest is native
//   S-THRTAKEOVER (control camapp 3) the through image capability's state word (0x60362b38, CapThr_ThroughImage's
//               "entryState": a byte scan finds only its getter 0x50bcccc9 and its setter 0x50bcecb8 naming it) set to
//               0x01010202 through that setter, as the boot take-over (API 70405, 0x50adffda) sets it together with
//               module 9's state 2 (0x50ae0044..0x50ae0055), the state S-TAKEOVER writes alone (the rest of that
//               path, 0x50ae005c..0x50ae007b, runs in neither; what it does is not read). The sequence parts
//               take a half press only while the state's top byte is 1 (the S1 guard 0x50c8d4a4 -> 0x50bcdef7); with
//               the word's static 0x02010202 (which the take-over's kind 0 writes, 0x50ae000f) every S1 was refused (X)
// The native route (--take native, E143, E146 and E147; docs/hle-gaps/4.1.md 4.1.28, 4.1.34): every task of the probe,
// with two stand-ins more where TAKE waits on what the lab does not run, and S-TAKEPIC's capture (camapp.mjs
// take_native_post):
//   S-TAKEAE    TAKE_EXPOSE's commands that wait on EXP's per-frame AE (TAKE_AE.commands; until 4.1.32 0x500, RdyFcsRdy2's, which
//               posts EXP_MOVIE 0x509 and waits for its answer on EXP_MOVIE_POST, while EXP_MOVIE waits on its flag 21
//               for the front end's frame event 0x300 (docs/hle-gaps/4.2.md 4.2.3); 0x600, RdyFcsTake's synchronous one,
//               whose EXP call waits on EXP's semaphore (the id at 0x60042e92, 0x5058bf4e -> 0x50585f0f) that EXP_MOVIE's
//               frame loop releases (0x5056ba6e) and then reads EXP's frame record (errlog 0x0e001606 at line 672 with it
//               empty, X); 0x501, RdyAbort's, which waited in EXP too (4.1.10's experiment)) are not posted: the reply
//               TAKE_EXPOSE sends after every command, {u16 status, token, parameter} to the request's word 0 through
//               OlyQeWr (0x505916fd..0x50591717, D), goes there after the step with status 0 (I: the AE stood in, as
//               S-EXPOSE stands in for its result). TAKE_EXPOSE's other commands run natively (0x400 and 0x503 at
//               API_LEVER_SW_2, X); what TAKE_EXPOSE writes around a reply (the properties 40979 and 40980,
//               0x505916df, 0x5059171f) is not written (I). Since 2026-12-04 (docs/hle-gaps/4.1.md 4.1.32) 0x500 and
//               0x501 run natively too, their EXP side answered by round 2's take_ae_exp (X: 0x509 to EXP_MOVIE,
//               answered, then their reply to TAKE_IMDFUNC); only 0x600 is left, which this route does not reach
//               (S-TAKEPIC holds the take-picture request before TAKE_MAIN). Answered here they left TAKE_EXPOSE's
//               state byte (0x62abd78a) where 0x503 put it: 0x503 steps 2 to 3 (0x50592ec8..0x50592ee4), 0x500 3 to 4
//               (0x505932cd..0x505932d9), 0x501 4 or 3 back to 1 (0x50593521..0x5059356b; D). Left at 3, the next
//               release's 0x400 and 0x503 and the power-off's command 1 each log 0x0e001f04 {line, state 3, command}
//               (0x50592f16 for 0x503, X) and H-POWER stops on it; the mutant takeae-500 answers them here again
//               (4.1.28's form, the control)
//   (both routes) S-TAKEREQ answers TAKE_FUNC_POST replies by token (FUNC_POST below), and TAKE_FUNC's synchronous
//               request to TAKE_FUNC_CP runs natively (sync_request)
//   S-TAKECAM   (as the probe's) also request 145, which RdyAbort makes after BC_EXEC 38 (X: from TAKE's helper
//               0x502cd411, with the completion 0x502cd4d0 that request 144 carries; the driver posts its handler
//               0x501558b8 as a deferred call, 4.2.3)
// Round 2 of the native route (docs/hle-gaps/4.1.md 4.1.29), at the default lever API_LEVER_SW_1 (S-AF) and across the
// through start (the menu's close, the return from playback):
//   S-TAKEAE    also EXP's side of TAKE_EXPOSE's other commands (TAKE_AE.exp_*): a request EXP's API posts to EXP_MOVIE is
//               not posted and EXP_MOVIE's answer {u16 0, 0, 0} goes to EXP_MOVIE_POST after the step (take_ae_exp); EXP's
//               frame-synchronous evaluation 0x5058bf17 is not run and returns 0 (take_ae_frame), and the frame loop's
//               answer TAKE_EXPOSE then waits for on EXP_MOVIE_POST comes after the step (take_ae_wait); the AF result's
//               wait for the AE with the shutter down (0x50592077) is not waited either (ae_lock_wait)
//   S-FCSREQ    the AF library's posts to FCS_MOVIE_EXEC and FCS_IP_EXEC (FCS_REQ): not posted; after the step what the
//               reader does with a single AF (FCS_AF): its result through the library's report entry and its end, both
//               natively, then for every command its reply {u16 0, token, parameter} to word 0 (fcs_req)
//   H-TAKEMOV   TAKE_MOV's init and task (TAKE_MOV_E143, mov_bring_up)
//   S-TAKECAM   no completion call for request 8 (CAM_NO_COMPLETION; every route), and the through request's end at
//               TAKE_FUNC's through stop (CAM_THROUGH, through_end)
//   (every route) TAKE's tasks' module events through the system's publish go to the application natively (TAKE_EVENT)
// The still states (docs/hle-gaps/4.1.md 4.1.33; the session's take_still on the native route, the default since round 3;
// the mutant takepic-hold is round 2's default, S-TAKEPIC's hold before TAKE_MAIN):
// S-TAKEPIC does not hold the take-picture request, so TAKE_MAIN takes command 11 in RdyTrig2Wait natively and walks
// RdyFcsTake, StlRdy1 and StlRdy2 into StlTake, and since round 2 StlTake to StlEnd2 (the paragraph after this one),
// where S-TAKEPIC stands in for the capture at StlTake's capture request 7 (0x503b89f7). On the way:
//   H-STBSEQ    after H-STBINIT: STB_SEQ's module init (0x501c169d, USTART2's call at 0x501e901b; it writes the
//               mechanism unit's +0x02c and opens, writes and closes the strobe's trigger unit, src/dev/mec.mjs, stbunit.mjs) and
//               STB_SEQ (task 102, the tid word 0x60042df2, entry 0x501c15c8) started with act_tsk as the stage starts
//               it (0x501e9029); it waits on its queue STB_SEQ (0x58), which then goes natively: StlRdy2's command 1
//               (token 45, reply on TAKE_POST, 0x503b81b0) is STB_SEQ's own, and its reply TAKE_MAIN's
//   S-STLCAP    StlRdy2's cam.c request 7 (0x503b8462, its call's return 0x503b846d; STILL below): accepted (0); after the
//               step its event-0x100 slot 0x503b8471 natively with the bits 0x10 (token 87, after 0x503a5166(1, 1)
//               and 0x5039b88d() where 0x62a4af9c is 0) and 0x100 (token 23, after 0x503b2c44(1) where 0x62a4af72 is
//               not 1 and 0x62a4b0c4 is 0), then its completion 0x503b84ce (token 22 with the status), each as cam.c's
//               notifier 0x50155e66 calls a slot (`calls`, d0 its u16, d1 the event's bits under the mask, a0 the
//               request; 0x50155f12..0x50155f24) and a completion (d0 the status, a0 the request). The order and the
//               times are the lab's (I: the front end's events are not read)
//               also HsContRdy's request 7 for a series' next picture (0x503b9197, its call's return 0x503b91a2,
//               SERIES.next, still_next; docs/hle-gaps/4.3.md 4.3.74): its event-0x100 slot 0x503b91a6 takes the bit
//               0x100 (token 23), and 0x10 (token 87) only where the packet's kind sets it in the mask, and its
//               completion is 0x503b923a (token 43)
//   S-TAKEBC    BC's API 0x5013e7be (the record's u16 command, its +4 a completion, its +12 a parameter) from TAKE_MAIN
//               with command 7, which StlRdy2's path sends at 0x503b2c32 (the record 0x62a4b274: {7, the completion 0x503b994e, ..,
//               the parameter}, 0x503b2c12..0x503b2c2c) (token 55, which
//               clears StlRdy2's pending bit 0x20000 at 0x503b69da): not run (BC's driver 0x50145f7b was never
//               started in the lab and has no IS controller to talk to); after the step the completion with the
//               status 0 and the record, as BC's completion 0x5013ebee calls it (`calls (a1)` with a0 the record and d0
//               its u16 status, 0x5013efcb..0x5013efda).
//               What BC's completion writes into the parameter for command 7 first (0x5013ec34..) is not written (I).
//               BC's other commands from TAKE's tasks, and command 7 from another task, run natively
// StlTake to StlEnd2 (docs/hle-gaps/4.1.md 4.1.33, round 2; with take_still): StlTake sets its pending words (0x62a3f03c..0x62a3f048,
// the set 0x5039a192, the clear 0x5039a2bb) and registers continuations on them (0x5039a5ad: a function run when its
// bits are all clear, a 12-entry table at 0x62a3f050); every bit is cleared by a reply-table handler (STILL.tokens
// lists who sends each token). S-TAKEPIC (camapp.mjs) stands in for the capture pipeline at StlTake's capture request:
//   S-TAKEPIC   StlTake's cam.c request 7 (packet type 1, its call's return 0x503b89f7, STILL.capture): accepted (0);
//               the lab's capture starts (camapp.mjs takepic_still_capture) and at its end, after the lab's picture,
//               its events in STILL.capture.events (the lab's order, I) and its completion, as cam.c's notifier calls
//               a slot (the slot of event n << 8 at +76 + 4(n - 1), its mask at +128 + 4(n - 1)); the readout request 7
//               that a continuation makes when 0x12000 clears (packet type 6, 0x503b8e73, its call's return 0x503b8f7b,
//               STILL.readout) the same way after the step; the synchronous ones (STILL.sync: no completion, no slot)
//               accepted (0)
//   S-TAKEREQ   also TAKE_MAIN's BC_EXEC commands 2 (token 58) and 25 (token 61) on TAKE_POST: BC's reply form {0,
//               token, parameter} (its task replies so after the handler, 0x5014a642); both handlers read the status
//               alone (0x503b2889, 0x503b69fe)
//               and command 25 with token 62, HsContTake's between two pictures of Focus BKT and Focus Stacking
//               (0x503b4f0f..0x503b4f45), the same way: its handler 0x503b75d5 clears the pending bit 0x800000 and
//               returns the reply's status (docs/hle-gaps/4.3.md 4.3.74)
//               (BC's API command 10, which the capture's slot gives, 0x503b2d4a -> token 56, runs natively: BC's
//               driver is in state 0, not 4, logs 0x2d000403 and completes it with status 0; X)
//   S-TAKEBC    also BC_EXEC command 2's driver completion: BC's command-2 handler
//               (0x5014009f -> 0x501400bc) puts the parameter's word 0 into the record it hands BC's driver, and
//               StlTake's is 0x503b2ce8, which posts mailbox token 59 and reads no argument: called after the reply
//               and BC's API command 23 of the capture's slot (0x503b2d26, no parameter, only a status for token 60),
//               with status 0 as command 7, but as the slot returns (docs/hle-gaps/4.7.md 4.7.58). Natively BC's
//               driver finds the IS controller's pin 169 low, as the lab has no such controller, and gives 0x8221;
//               BC's error routine then sets its fault byte for the session and the panel's status has the bit
//               0x8000: S-IS Auto in orange (X). The mutant bc23-native is that
//               With S-THRSRC's frames also command 54, which the step 0x506dcff4 sends where a frame's record has another
//               value at the 0xb00 record's +800 (0x506dd058, D; no completion, the parameter read by
//               nothing else): taken with status 0. Natively it ends as 23 does, S-IS Auto in orange from the first
//               frame on (X, the mutant bc54-native; docs/hle-gaps/4.2.md 4.2.21)
//   S-TAKEAE    also TAKE_EXPOSE 0x601's callback: StlTake's 0x601 (sent at 0x503b7153, the parameter 0x62a4b654:
//               +45 1, +48 the callback 0x503b7176, which posts TAKE_POST token 84) runs natively; TAKE_EXPOSE keeps the
//               callback (0x505940e7..0x505940f3) and calls it through 0x5059448b at once only where its still state
//               0x62abd8d0 is 3 (0x50594132..0x50594150), else from EXP's side of the still's AE (I: the lab runs no
//               EXP; S-TAKEAE answers EXP_MOVIE). Round 3 (4.1.33): the AE stays open to TAKE_MAIN's still end.
//               TAKE_EXPOSE's 0x601 posts EXP_MOVIE 0x509 and waits on EXP_MOVIE_POST with +45 and +48 kept, which it
//               clears after the answer (0x50594202..0x50594228); TAKE_EXPOSE's still end 0x505919db (TAKE_MAIN's
//               0x503b719f, its one call in the image, from StlTake's continuation 0x503b303f in a single still)
//               takes TAKE_EXPOSE out of its state 5 only while they are kept (0x50591b10..0x50591b24): argument 0
//               5 -> 4 (0x50594262), 1 (a stop held) 5 -> 1 (0x50594512); and 0x503b719f's flag 0x62a4b874 has
//               StlTake's TAKE_FOCUS command at the 0x601's reply (token 82) be 0x501, not RELEASE_END, so that
//               RdyAbort's 0x401 is called back and sends TAKE_EXPOSE 0x501 (4 -> 1). S-TAKEAE holds the callback
//               and EXP_MOVIE's answer to the 0x509 until the still end (ae601_release; StlEnd2's exit where none
//               came) (I: on the camera EXP_MOVIE answers at the front end's frame event, 4.2.3; the order is the
//               firmware's need, the time not read). RdyFcsTake's 0x600 runs natively under take_still (4 -> 5,
//               its EXP side as round 2's). The mutant no-aehold answers both after the 0x601's step (the control)
//   (the AF maker-note fill 0x509b08f0, which TAKE_MAIN's record fill 0x503bcd51 calls at 0x503bceee, runs natively
//               since docs/hle-gaps/4.3.md 4.3.94: the AF point and the result's words the AF library wrote at S-FCSREQ's
//               report (0x508c9dce), the copy of FCS's log (0x508caa31, a job of the image library), and Focus BKT's and
//               Focus Stacking's plan 0x508c23f9 (at 0x508c9d04; docs/hle-gaps/4.4.md 4.4.15). What FCS itself would have
//               measured, its log and its blocks, is 0: FCS's AF does not run)
//               A call without a shot's record stops the session by name: TAKE's look-up 0x503afc3e gives 0 for the shot
//               id 0, and the fill would write from the address 0 on. No frame asks for it since 4.3.96
//   S-DARKSUB   a shot with a dark frame (B, a long time of M or S; docs/hle-gaps/4.3.md 4.3.76): the image library's
//               job that takes the dark frame off the exposure, at TAKE_MAIN's call of it (0x503bdd9c): not run, status
//               0. S-TAKEPIC holds BULB's exposure open and times the dark frame (still_step, still_open_stop,
//               still_capture_end), and S-TAKEAE keeps only EXP_MOVIE's answer until the still end where the 0x601's
//               +45 is 0 (0x503b7105..: a shot with a dark frame): its callback's token 84 makes the still end itself
// E146 and E147 (2026-12-05, docs/hle-gaps/4.1.md 4.1.34): the tables' addresses go through A() (src/fw/ports.mjs, the
// port's map; each was in it already), checked where a body differs by the code that uses them: the queue ids by name
// in the body's queue run (QID, bind_queues; one higher from TAKE_FUNC on), TAKE_FOCUS's relay offsets by the relays'
// own instructions (relay_offsets: +96 / +104 on E146), CA53_POWER_MNG_REQ's id where TAKE_POWER_MANAGER loads it
// (ca53_queue: 0x1017 on E146), the hot shoe's channel where STB's init stores it (shoe.mjs: 10 on E147). The route
// needs CPUs 2 and 3 native there (src/lab/play.mjs E143_FAMILY) and runs at the lever's API_LEVER_SW_1, E143's (the
// bodies' idle lever since 4.1.38; API_LEVER_SW_2, MF, until then)
import { FirmwareError, where, disasm, runtime, ISR_SP, ISR_CALLER, CALLER } from './hle.mjs';
import { OUT } from './sim.mjs';
import * as K from './kernel.mjs';
import { A, ON_LAB_MODEL, fact } from '../fw/model.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { COMMON_BLACK } from './rawscene.mjs';
import { queueIds } from '../fw/facts-play.mjs';
import { ndTiming } from '../fw/facts-sensor.mjs';
import { ems1Init, iseqTasks, iseqFrames, imageLibrary, liveGnd } from '../fw/facts-system.mjs';
import { pack } from '../util/bytes.mjs';
import { OLYQEWR, EXPECTED_ERRLOG } from './display.mjs';
import { lensEvent } from './ismcu.mjs';
import { HotShoe } from './shoe.mjs';
import { apexExposure, exposureOf, sceneLight } from './scene.mjs';
import { viewParts } from './rawframe.mjs';
import { CPU2_TASKS } from './cpu2.mjs';
import { STATE_READ } from './mec.mjs';
import { startsFor } from './cpu1.mjs';
import { CamFe } from '../dev/camfe.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { PixClean } from './pixclean.mjs';
import { FLASH_VIEW, PIXEL_MAP_E143 } from '../fw/facts-const.mjs';
import { focusOpenBlock } from '../fw/facts-focus.mjs';

class TakeError extends FirmwareError {}

const TAKE_E143 = {
  init: A(0x502CCFF8),
  ustart2: A(0xA32D6D58),        // USTART2's stage word (0x5012abe6 reads it, 0x5012abef sets it, H-TAKEINIT)
  // the tasks' tid words, entries and the return of their receive (a2 the message)
  func: { tid: A(0x60042DF8), entry: A(0x502CD1CA), received: A(0x502CD1EC) },
  cp: { tid: A(0x60042DFA), entry: A(0x502CD604), received: A(0x502CD626) },
  send: A(0x502CE57B),           // TAKE's send helper: OlyQeWr(d0 queue, a0 message, d1 size, a1 timeout)
  send_return: A(0x502CE58C),    // its OlyQeWr call's return
  imd: A(0x502CE86D),            // TAKE_FUNC's synchronous request (d0 queue, d1 command, a0 parameter, a1 reply queue)
  request: A(0x506D9854),        // the synchronous request API (d0 queue, d1 command, a0 parameter)
  request_imd: A(0x506D9897),    // its call of imd's return
  xcpu_send: A(0x5002E56E),      // the kernel's synchronous send to another core's queue (queue ids 0x1000..0x3fff)
  bc_callback: A(0x502CDC0B),    // TAKE_FUNC_CP's BC completion callback (BC_EXEC's parameter +4)
  // the helpers whose call of send (by its return address) names the request's real sender one level up
  helpers: { [A(0x502CE5D9)]: A(0x502CE5B7), [A(0x502CE613)]: A(0x502CE5E6), [A(0x502CE63B)]: A(0x502CE619), [A(0x506EA982)]: A(0x506EA965) },
  names: A(0x51A220B2),          // the object-name table, {char name[24], u16 id} by id from 1 (ids 1..218)
  queue_words: A(0x600431C6),    // the static queue-id table, id n at +2(n - 1)
};
// TAKE's own queues and the reply queues it waits on (read natively)
let TAKE_QUEUES = { 0x5E: 'TAKE_FUNC', 0x5F: 'TAKE_FUNC_CP', 0x60: 'TAKE_FUNC_CP_APPEVENT', 0x61: 'TAKE_FUNC_CP_POST', 0x62: 'TAKE_FUNC_POST', 0xA7: 'TAKE_FUNC_IMDFUNC' };
let CP_POST = 0x61;
// TAKE_FUNC_POST (0x62), where TAKE_FUNC's helpers wait for the replies to their posts (2026-12-04, 4.1.28; D): the
// through start's MOV_COMMAND 1 (0x506d8751, token 4) and TAKE_FUNC 31's MOV_COMMAND 17 (0x5039d9c0, token 0x4000) each
// set the token in TAKE_FUNC's pending word 0x62a3f2b0 and then receive 12 bytes from TAKE_FUNC_POST (0x502ce67e at
// 0x506d883e / 0x5039dacf) and clear the reply's +4, the token, from the word until it is 0 (0x506d8883..0x506d8893,
// 0x5039dad6..0x5039dae2), reading the reply's u16 status after (0x506d889c); the first loop's own work for the tokens 1
// (a free of its own buffer) and 4 (only where the function's mode word (28,sp) is 0x20: a call with its own words and a
// free; 0x506d8845..0x506d887d) reads nothing else of the reply.
// The through start's WB_MOV 1 (token 0x10) and MOV_COMMAND 1 (token 4) go through that loop (X). S-TAKEREQ answers a
// request whose word 0 names TAKE_FUNC_POST with {0, token, 0} there after the step
let FUNC_POST = 0x62;
// send's return in TAKE's reply function 0x502ce619 ({u16 status, token, word 3} to the request's word 0)
const T_REPLY = A(0x502CE63B);
// S-TAKEREQ's queues: id -> name (the object-name table's, CPU 2's from its own table, docs/hle-gaps/4.1.md 4.1.1).
// WB_MOV's only where core 2 does not run the task (cpu2_queue). MOV_COMMAND's reader MVR_MAIN runs there too, but its
// commands stay here (docs/hle-gaps/4.6.md 4.6.32): it takes command 1, goes to its state 1 and does not reply (X); it
// would after the frame event TAKE_MOV's take job posts it, with that frame's record in MVR's ring (D), and the lab
// runs no such frame (4.3.51). Command 16 before that is refused with no reply (X). --mvr native gives it such frames
// (H-MVRFRAME) and lets it take 1 and 2 and a recording's 16, 26, 17 and 23 (mvrec.mjs, docs/hle-gaps/4.3.md 4.3.90,
// 4.3.112)
let TAKE_REQ_QUEUES = {
  0x09: 'BC_EXEC', 0x57: 'STB_EXTERNAL', 0x5B: 'TAKE_EXPOSE', 0x5D: 'TAKE_FOCUS', 0xD7: 'TAKE_POWER_MANAGER_EXEC',
  0x2001: 'MOV_COMMAND', 0x2005: 'SDET_EXEC', 0x2006: 'WB_MOV',
};
let BC_EXEC = 0x09;
// S-LENS's side of LENS_EXEC (with the native lens LENS_MAIN's own, the default; docs/hle-gaps/4.4.md 4.4.14; D):
// TAKE_FUNC_CP's start sends command 1, or 4 by its argument (0x502cd9d1..0x502cd9f2, token 1), its stop 2 or 3
// (0x503a0c97..0x503a0cb8, token 0x20), each with a 12-byte buffer. LENS_MAIN (0x502a5e37) runs the camera-on or -off
// and replies {u16 0, token, buffer} to word 0 (0x502a5e8f..0x502a5ecb; its handler 0x502a5ed5 returns 0 on every
// path, at once where the lens is on, or off, already). The two waits read the reply's status and token
// (0x503a0f55..0x503a0f76). S-LENS's lens is on the mount and on from the bring-up, so the answer is the reply alone
const LENS_COMMANDS = { 1: 'camera-on', 4: 'camera-on', 2: 'camera-off', 3: 'camera-off' };
// BC_EXEC's commands as BC's task reads them (2026-12-04, docs/hle-gaps/4.1.md 4.1.32; D): its loop (0x5013e666:
// receive 16 bytes from BC_EXEC) finds the command's handler in the table 0x60221ef8 ({command + 1, handler}, 64
// entries, the runtime copy of 0x5013e6c7..) and, after it, replies {u16 the handler's status, token, parameter} to
// word 0 (0x5014a642 from 0x5013e7b4). Commands 0 and 29 (0x5013e6c7 -> 0x5013ffd0, 0x5013e6e0 -> 0x50140096 ->
// 0x5013ffd0) hand the handler the message, which reads the parameter's +4 as a completion (0x50140020..0x5014002a;
// TAKE_FUNC_CP's start sends 0 or 29 with 0x502cdc0b there, 0x502cd970..0x502cd997); commands 1 and 28 (0x5013e6d0 ->
// 0x5014005f, 0x5013e6d8 -> 0x5014008d -> 0x5014005f) pass no message and read no parameter: TAKE_FUNC_CP's stop
// (0x503a0c18, TAKE_FUNC_CP command 1) sends 1 with a parameter whose +4 it never writes (0x503a0cdc..0x503a0d17) or
// 28 with parameter 0 (0x503a0d05..0x503a0d16), sets 0x40 in its pending word (0x503a0d31..0x503a0d3a) and clears
// the replies' tokens from it until it is 0 (0x503a0f31..0x503a0f76): nothing waits for 0x502cdc0b's token 0x80
const BC_COMMANDS = { 0: 'completion', 29: 'completion', 1: 'reply', 28: 'reply' };
// Round 2 (docs/hle-gaps/4.1.md 4.1.6; H-TAKENBINIT): TAKE_EXPOSE and TAKE_POWER_MANAGER natively behind the same probe.
// USTART2's stage 0x501e8e84 runs TAKE_EXPOSE's module init (0x50591220, its call at 0x501e90bd) and starts it with
// act_tsk (tid word 0x60042df4, 0x501e90cb..0x501e90d8); it starts TAKE_POWER_MANAGER the same way (0x60042e2c,
// 0x501e9364..0x501e936b), whose init (0x502ce4d4: the flag pattern 0x62a48760 = 3, its two queues bound to the flag
// 0x60043140's bits 1 and 2, its two 24-byte slots 0x62a48764) is TAKE_FUNC's init's second call (0x502ccffd), which
// H-TAKEINIT already runs. Their queues then go natively: TAKE_EXPOSE 0x5b (its loop 0x5059145d receives 16 bytes and
// replies {u16 status, token, parameter} to word 0 at 0x50591717), TAKE_POWER_MANAGER_EXEC 0xd7 and _POST 0xd8 (its
// loop 0x503a9241 replies through TAKE's reply function 0x502ce619). What the two tasks post or ask synchronously goes
// through the same hooks as TAKE_FUNC's (task() names them): recorded, and a queue the probe does not know throws
const NB = {
  tasks: {
    expose: { name: 'TAKE_EXPOSE', tid: A(0x60042DF4), entry: A(0x5059145D), init: A(0x50591220), queues: [0x5B] },
    power: { name: 'TAKE_POWER_MANAGER', tid: A(0x60042E2C), entry: A(0x503A9241), init: null, queues: [0xD7, 0xD8] },
  },
  imd_send_return: A(0x502CE8A8),   // imd's (0x502ce86d) call of TAKE's send helper: the post a native neighbour takes
  replies: new Set([A(0x5059171E)]),   // TAKE_EXPOSE's reply OlyQeWr's return (0x50591717)
  // TAKE_EXPOSE's AE result writer (S-EXPOSE's objects 0xc12a / 0xc0ba / 0xc0ca and eight more through the property
  // setter 0x5004188b), called from five callbacks (0x5059757f, 0x5059781d, 0x5059790f, 0x5059794c, 0x505979a5)
  // that the AE launchers (0x505964e7, 0x505943cb, 0x5059699d) put into the requests they build for EXP's 0x505536be
  // (the first and the last hand theirs to it; docs/hle-gaps/4.1.md 4.1.6); not one of TAKE_EXPOSE's command cases.
  // Observed, so that a run that reaches it shows (none does: S-EXPOSE stands in for it)
  ae_writer: A(0x50596187),
};
// S-TAKECAM: the camera driver's (cam.c) request switch and the request's completion callback (+72, called with d0
// the status and a0 the request, 0x502a4b92..0x502a4b96, 0x502a4c31..0x502a4c3f); the requests TAKE makes, by id
const CAM = { request: A(0x502A4A46), callback: 72 };
// S-TAKEUSF: the dust filter's (USF, "USF GATE CONTROL") gate-on API 0x50064a69 (a0 TAKE's record {callback, 0}),
// whose completion calls the record's callback with d0 0 (0xffff on an error) and a0 the record
// (0x50064d40..0x50064d5b)
const USF = { gate_on: A(0x50064A69) };
// (5: TAKE_FUNC_CP's command 25, 0x506d99db, when its command 0 set 0x62a3f39a, 0x502cdbd8; not reached in the lab)
// S-TAKECAM's through request (2026-12-04, 4.1.28; D unless tagged): at the through start (back from playback, X) TAKE_FUNC
// gives cam.c request 7 from 0x506defa2 (its call's return 0x506defa9) with the completion 0x506defc1 and four
// per-frame event slots, 0x500 0x506dfaa0, 0x600 0x506dfcde, 0xb00 0x506df079 (mask 0x10193) and 0xd00 0x506df8f0 (X:
// the record read in the session). The front end would fire them each frame (4.2.3) and complete the request when
// it ends (I); the lab runs no frame, so the stand-in accepts it and calls nothing
// Its end (the native route, 2026-12-04, 4.1.29; D unless tagged): the through stop (TAKE_FUNC's 0x503a40af, at the
// return to playback) sets the stop word 0x62a41624 through 0x506decc1 -> 0x506defad, which the request's per-frame
// callbacks read (0x506dffaf), and waits on its flag (0x60043120) bit 1 (0x503a40ee -> 0x503a50a5); the request's
// completion 0x506defc1 calls the word 0x62a41718's function, 0x506decc9 (X), whose 0x506da4ba sets that bit (X:
// called from 0x506decd9). The front end would end the request at its next frame after the stop (I); the stand-in
// calls the completion after the step in which the stop was set. The through stop then hands TAKE_MOV a function
// (0x503a7bb8, H-TAKEMOV) and waits on its own flag for bit 0x200
// S-PIXCLEAN: Pixel Mapping's place in TAKE_FUNC (D, src/fw/facts.mjs pixelMapping): {from, the return address of the call
// that starts its exposure; refused, the status a detection keeps as the mapping's result}
const pixelMap = () => fact('pixel_map', PIXEL_MAP_E143);
const CAM_THROUGH = { from: A(0x506DEFA9), stop: A(0x506DEFAD) };
// S-TAKEAE (the native route): TAKE_EXPOSE's queue and the commands answered in its reply form (0x500 and 0x501 native
// since 4.1.32: their EXP side is take_ae_exp's; commands_4128 is the mutant takeae-500's, 4.1.28's form; with the
// still states none, commands_still: 0x600 natively, 4.1.33 round 3); exp_still, the EXP_MOVIE kind the 0x601's AE posts
const TAKE_AE = { queue: 0x5B, commands: new Set([0x600]), commands_still: new Set(), commands_4128: new Set([0x500, 0x501, 0x600]), exp_queue: 0x17, exp_post: 0x18, exp_frame: A(0x5058BF17), lock_wait: A(0x50592077), exp_frame_wait: A(0x50553A97), exp_still: 0x509 };
// the still states (take_still; the header's last paragraph): StlRdy2's still request 7 (its call's return), its
// event-0x100 bits in S-STLCAP's order; STB_SEQ's init, tid word, entry and queue (H-STBSEQ); BC's API and the
// command S-TAKEBC answers. On E146 and E147 by the port's map (src/fw/ports.mjs places every one of them since the
// refresh after 4.1.33: the same instruction streams with their call and data operands moved, D; the still states
// run there, X; docs/hle-gaps/4.1.md 4.1.35). The queues are QID's (bind_queues: STB_SEQ 0x59 on E146 and E147)
const LIVE_FRAME = [1, 2].flatMap((bit) => [0xB00, 0xC00, 0x500, 0x600, 0x700].map((ev) => [ev, bit]));  // (STILL.live)
const STILL = {
  from: A(0x503B846D), bits: [0x10, 0x100],
  stbseq: { name: 'STB_SEQ', init: A(0x501C169D), tid: A(0x60042DF2), entry: A(0x501C15C8), queue: 0x58 },
  bc_api: A(0x5013E7BE),
  // round 2 (the header's StlTake paragraph): the capture request (its slots' tokens: event 0xb00 bit 1 -> 28 or 29 by
  // 0x62a4af6c, 0x503b8b4c; event 0x100 by the bit's table 0x605c2324: 0x20 -> 34, 0x2000 -> 33, 0x400 -> 39 or 40
  // by the packet's type, 0x100 -> 38; event 0xb00 bit 2, 0x500, 0x600, 0x700 and 0xc00 bit 2 each clear their bit
  // of 0x62a4af7a and post token 30 once it is 0 (0x503b8be7.., 0x503b8c26.., 0x503b8d48.., 0x503b8d86..,
  // 0x503b8dc3..); the completion 0x503b89fb -> 24, the readout's 0x503b8f7f -> 41). Only events whose token clears a
  // bit StlTake waits on: 0x62a4af7a reads 0xc7 at the request (X), so 0xb00, 0xc00, 0x500, 0x600 and 0x700 each
  // once, not 0x300; not 0x10000 (no token); 0x40000's token 37 clears nothing but its handler makes TAKE's lens fill
  // (0x503b6bd3 -> 0x503bd137: the focal length into the record, H-TAKEFILLS's "StlTake's reply 37"), so it comes
  // Event 0x100 bit 0x400 comes from one of the two requests, the third item of its entry the pending bit [word, bit]
  // its token clears, sent only where TAKE_MAIN waits on that bit at the request (docs/hle-gaps/4.3.md 4.3.71):
  // StlTake's entry sets word 0's 0x80 (0x503b1f96, the mechanical shutter) or, at rs_flg 1 (0x62a4af80, the
  // electronic shutter), word 2's 0x8 in its place (0x503b1f1b..0x503b1f39); the readout's 0x400 is token 39, which
  // clears 0x80 (0x503b2834), the capture's token 40, which clears 0x8 (0x503b2811). cam.c's driver raises it so too:
  // the packet's +4 is 1 or, at rs_flg 1, 0x40 (0x503b9383), and its program for a mechanical still has 0x400 in the
  // readout's steps (0x60359714), the electronic one's in the capture's (0x6035ad24), after 0x40000 (D; E146 and E147
  // the same tables). The other one sent as well logs 0x25002003 (X)
  // Bit 0x80000 the same way: its token 32 clears word 0's 0x10 (0x503b8a55, 0x503b26b0), which a sequential's capture
  // sets and StlEnd2 waits on before the next frame; a single's does neither (X)
  capture: { from: A(0x503B89F7), type: 1, events: [[0x100, 0x10000, 'kind'], [0xB00, 1], [0x100, 0x20], [0x100, 0x2000], [0x100, 0x40000], [0x100, 0x80000, [0, 0x10]], [0x100, 0x400, [2, 0x8]], [0xB00, 2], [0x500, 2], [0x600, 2], [0x700, 2], [0xC00, 2], 'completion'] },
  // Bit 0x10000 (a sequential's or a bracket's, `sequential` below) comes before the exposure's end, event 0xb00 bit 1 (D,
  // the firmware's need; when the driver raises it is not read, I): that event's token 28 (0x503b24e2) takes the decision
  // from 0x62a4b6cc, which the take's start clears (0x503b0b06) and the bit's slot sets (0x503b8aec). At 1 TAKE_FUNC 84
  // and TAKE_EXPOSE 0x800 ready the next frame (0x503b2554 -> 0x503b313e); at 0 the picture is taken for the last and
  // TAKE_EXPOSE's 0x601 (0x503b25e7 -> 0x503b7078) has TAKE_FOCUS sent RELEASE_END (0x503b6ab7), after which the AF
  // between two frames, TAKE_CONTINUE_START, is refused and never ends (0x509aa3f4 in the state 1; X: the lab's order
  // until 4.6.29, the mutant seqnext-late)
  // the capture's one more event where its packet has a second output (docs/hle-gaps/4.6.md 4.6.26): StlTake sets bit 3
  // of the wait byte where the packet's words +12 and +16 are both not 0 (0x503b89ce..0x503b89dd; 0xcf in a sequential
  // or a bracket, X), and only the slot 0x300's bit 2 clears it, as the other ends then posting token 30 at 0 (0x503b8dfc)
  // the still kinds (UHS_E143.mode) of a sequential, for which bit 0x10000 is asked (0x503b8ab4): no token, the firmware
  // decides there whether a further frame comes (0x62a4b6cc 1: StlTake goes to ContAf, else to StlEnd1, 0x503b2f41)
  sequential: [1, 2],
  capture_second: { wait: A(0x62A4AF7A), bit: 8, event: [0x300, 2], before: 0x500 },
  readout: { from: A(0x503B8F7B), type: 6, events: [[0x100, 0x100], [0x100, 0x400, [0, 0x80]], 'completion'] },
  // the same request at the end of a burst (HsContEnd, 0x62a4af8a 4: readout_kind): that state waits on token 35 (word
  // 1's 0x20) too, which the packet types 5 and 6 post at bit 0x20 (0x503b8a94), in the request's mask (0x503b8f21)
  readout_uhs: { from: A(0x503B8F7B), type: 6, events: [[0x100, 0x20], [0x100, 0x100], [0x100, 0x400], 'completion'] },
  // (a series', docs/hle-gaps/4.3.md 4.3.73) HsContEnd's readout, type 5 (0x503b8f8f, from its continuation 0x503b5dd6
  // at 0x503b5df4), with the capture's slot 0x503b8a0b, whose bits give for the types 5 and 6 0x20 token 35, 0x100
  // token 38 and 0x400 token 39 (its table 0x605c2324), and the completion 0x503b9044 token 42; the mask's 0x120 only
  // where TAKE's context +3122 is 3, as in an HDR series: another mask throws
  // ContEnd makes the same request (0x503b4a66, its continuation 0x503b4a63 once token 84 has cleared 0x10000), with the
  // mask 0x400 alone (0x503b8faf; X), and waits for its tokens 39 and 42 (0x503b4964, 0x503b6cbd), not for 35 or 38
  // (Live ND's, asked in its state DigitalNd after the last frame; docs/hle-gaps/4.3.md 4.3.100) with the mask 0x120: bit
  // 0x400 is asked for only where TAKE's context +3640 is 0 (0x503b8e73's code, D), which Live ND's start does not
  // leave. After its dark frames the mask is 0x100 alone (0x503b8f15..0x503b8f1d, by the context's +3641, D; 4.3.108)
  readout_nd: { from: A(0x503B8F7B), type: 6, events: [[0x100, 0x20, 'asked'], [0x100, 0x100], 'completion'] },
  // (and Live GND's, in DigitalGnd; 4.3.106) with the mask 0x100: that state takes no token 35 (D, its table)
  readout_gnd: { from: A(0x503B8F7B), type: 6, events: [[0x100, 0x100], 'completion'] },
  // (LIVE COMP's, asked in the state after LvCompTake once the series' last frame is worked on, 0x503ac8b1; 4.3.107) with the
  // mask 0x100 (0x503a1b5c): its slot 0x503a1f86 gives token 38, its completion 0x503a20c9 token 41
  readout_comp: { from: A(0x503A1BA7), type: 6, events: [[0x100, 0x100], 'completion'] },
  end_readout: { from: A(0x503B9040), type: 5, events: [[0x100, 0x20, 'series'], [0x100, 0x100, 'series'], [0x100, 0x400], 'completion'] },
  // the exposure record the capture request's +4 names (docs/hle-gaps/4.3.md 4.3.76; D): its Tv +6 (0x8000 an exposure
  // held open: BULB and TIME, which the plan gives the same code; 0x8001 Live Composite's), its Av +10 and Sv +14 (each
  // frame of an HDR series its own, the ISO of the seventh among them; X, against the files' Exif), the bulb limit +28 in ms
  // (setting object 39586's minutes, 0x503b8938..0x503b895e), the time exposed +68 in ms, which takepic copies into
  // the shot's record +38212 (0x503bcf0e) and the EXIF set divides into ExposureTime (0x5042c3a6), and the running
  // time +72 in ms, which the tokens of the events below read (0x503b2792, 0x503b28ea, 0x503b2950). The driver that
  // writes +68 and +72 on the camera does not run in the lab: S-TAKEPIC writes both (I). A composite's frame time is
  // the u16 at +42, in ms (0x503a1cfc; X: 500 at MODE_COMPOSITE_TIME's 1/2 s)
  exposure: { rec_at: 4, tv: 6, av: 10, sv: 14, open: -32768, composite: -32767, limit: 28, frame: 42, exposed: 68, running: 72 },
  // an exposure held open: TAKE_EXEC's commands 15 and 16 (0x503b241d) and 14 (0x503b661c) make the synchronous request
  // 7 of these packet types; the running time's event (token 25, which posts the application the time at each 500 ms)
  stop: { 2: 'the exposure\'s end', 3: 'the exposure\'s end, the shot given up' }, given_up: 3, open_step: [0x100, 0x4000],
  // the capture request of an exposure and its dark frame (packet +12 and +14 both 1, where long-exposure noise
  // reduction takes one: B, and a long time of M or S; 0x503b8995..0x503b89a9: 0x62a4af7a 0x35 and no 0x600 or 0x700
  // slot): the events at the exposure's end, then those at the dark frame's. Event 0xb00 bit 2 and 0x500 bit 2 come for
  // each frame and clear 0x1 and 0x4, then 0x10 and 0x20 (0x503b8bab.., 0x503b8cd0..); 0x500 bit 1 readies the dark
  // frame's record once 0x4 is clear (0x503b8c77..). The dark's running time (event 0x100 bit 0x8000, token 26) is taken
  // from the exposed time the token 33 kept (0x503b2795, 0x503b295e): the dark frame lasts as long as the exposure (D)
  dark: { exposure: [[0xB00, 1], [0x100, 0x20], [0x100, 0x2000], [0x100, 0x40000], [0xB00, 2], [0x500, 2]],
    frame: [[0xB00, 1], [0x500, 1], [0xB00, 2], [0x500, 2], 'completion'], step: [0x100, 0x8000] },
  // LIVE TIME (docs/hle-gaps/4.3.md 4.3.86; D): StlLiveTake's capture request (0x503be63f) has a slot table of its own.
  // While it is open TAKE_EXEC's command 19, which the application sends at a half press (X), makes the synchronous
  // request 7 of type 8 (0x503bf235, not while the last readout is still worked on): a readout. Its events are the
  // starts and the ends (bits 1 and 2) of 0xb00, 0xc00, 0x500, 0x600 and 0x700, whose slots count them: each fifth end
  // posts token 27, or after the exposure's end (0x100 bit 0x2000) 30, or for the dark frame 31. Their order is I
  // (given: TAKE_MAIN's function for a readout, a0 its record: the Bayer handle, +20 the four black sums, +36 its number)
  live: { from: A(0x503BE752), type: 1, readout: 8, frame: LIVE_FRAME, given: { at: A(0x503BA6A3), black: 20, number: 36 },
    events: [[0x100, 0x2000], [0x100, 0x40000], ...LIVE_FRAME, 'completion'],
    dark: { exposure: [[0x100, 0x2000], [0x100, 0x40000], ...LIVE_FRAME], frame: [...LIVE_FRAME, 'completion'],
      step: [0x100, 0x8000] } },
  // LIVE COMP (docs/hle-gaps/4.3.md 4.3.86; D). The first press prepares: StlTake's capture request, packet +4 0x10,
  // no 0x600 or 0x700 slot (its pending byte 5: 0xb00 and 0x500; X), then its readout; StlEnd2 replies to the
  // take-picture request itself (0x503b4181) and the application asks for no record (X). The second runs the series in
  // LvCompTake (17): a request of its own (0x503a1831), each frame read out while the next is exposed, on slots that
  // count as LIVE TIME's do: each fifth end is a frame's token 30. The first frame waits in a list and the second
  // starts the merge (0x503a11f1, TAKE_FUNC_CP's job 0x503a146a). The frames' place, each half composite time, is I. Of
  // the merges those of an even frame are shown and kept for the picture (0x503ac6bb, D), which so has whole composite
  // times. The next press is a stop of type 2 (0x503a1ac5): the frame then open is read out and dropped, a dark frame follows (one frame's
  // time, I) and the end readout (readout_comp) (docs/hle-gaps/4.3.md 4.3.107)
  // (given: its function for a frame, whose a0 points to the record: the handle, +4 the sums, +36 the number, +40 the
  // flags: 1 valid, 2 the last)
  comp: { from: A(0x503A1F2C), type: 1, frame: LIVE_FRAME, given: { at: A(0x503A11F1), black: 4, number: 36, flags: 40 },
    events: [[0x100, 0x2000], [0x100, 0x40000], ...LIVE_FRAME, 'completion'],
    prepare: [[0xB00, 1], [0x100, 0x20], [0x100, 0x2000], [0x100, 0x40000], [0x100, 0x400, [2, 0x8]],
      [0xB00, 2], [0x500, 2], [0xC00, 2], 'completion'] },
  sync: { [A(0x503B9314)]: 'request 7 of type 2, 3, 9 or 10 (0x503b92c5)', [A(0x503B92B3)]: 'request 137 (0x503b928e)',
    [A(0x503BF285)]: 'request 7 of type 2, 3 or 8 (0x503bf253, a live exposure\'s)',
    [A(0x503A1F62)]: 'request 7 of type 2, 3 or 9 (0x503a1f30, a composite\'s)',
    [A(0x503A1BC9)]: 'request 137 (0x503a1bab, a composite\'s)' },   // (X on E147 alone, at the start)
  // and 50, the frame's exposure figures a burst's frame end asks for (0x506ddec0, UHS_E143's comment)
  // S-TAKEBC's command by its call's return (10 natively, 23 since 4.7.58: the header's StlTake paragraph)
  bc_from: { [A(0x503B2C39)]: 7, [A(0x506DDF02)]: 50, [A(0x503B2D26) + 0x21]: 23,
    [A(0x503A3B64)]: 23 },                               // (the last slot of LIVE COMP's series, 0x503a3b43)
  bc_exec: [{ queue: 0x09, command: 2, token: 58, callback: true }, { queue: 0x09, command: 25, token: 61 },
    { queue: 0x09, command: 25, token: 62 }],   // (62: Focus BKT's and Focus Stacking's, docs/hle-gaps/4.3.md 4.3.74)
  // TAKE_EXPOSE 0x601: its handler, the parameter's +45 and +48, TAKE_EXPOSE's still state (3: the handler calls the
  // callback itself); round 3: TAKE_EXPOSE's still end (0x505919db, from TAKE_MAIN's 0x503b719f at 0x503b71bd, its one
  // call in the image) and StlEnd2's exit (its call of the state change at 0x503b420e)
  exp601: { handler: A(0x505940A7), flag: 45, callback: 48, still_state: A(0x62ABD8D0), end: A(0x505919DB), stlend2_exit: A(0x503B420E) },
  // after S-DARKSUB, by the call's return: TAKE_MAIN's request 7 that reads the reduced picture back from memory for the
  // shot's block values (0x503bb52b from 0x503b808f; its completion 0x503bb824 sets TAKE_MAIN's flag bit 1, on which it
  // waits, 0x503bb7cd; its three result blocks are zeroed when it is built, 0x503bb568..0x503bb58c, and stay 0, I), then
  // request 151 (0x503b94a1 from 0x503b2f28; its completion 0x503b94e4 posts token 88, which clears word 0's 0x1000,
  // 0x503b6f07; what the driver does for it is not read): accepted, the completion with status 0 after the step
  after: { [A(0x503BB7B5)]: { id: 7, what: 'the picture less its dark frame, from memory' }, [A(0x503B94D2)]: { id: 151, what: '0x503b94a1, after the dark frame' } },
  // TAKE_MAIN's call of the image library with the exposure, its dark frame and their result (0x503bdd95, from
  // 0x503b7e61 where 0x62a4af6c is set: a shot with a dark frame; S-DARKSUB)
  darksub: A(0x503BDD9C),
  // its request by the offset of the four levels it leaves, the caller's `mov AT,a1`: the source and the destination, each
  // with its address and, at size, the pixels of a line and the lines; the source's four levels. E146's and E147's
  // addresses are of 64 bits
  darksub_at: { insn: A(0x503BDDAB), 286: { to: 128, size: 10, black: 254 }, 334: { to: 152, size: 18, black: 302, wide: true } },
  // the shot's buffers of the two (TAKE's lookups, as 0x503af9de is of its own Bayer; 0x503b7ead, 0x503b7eb9), and the
  // sums of the black pixels the driver leaves in the packet of the event 0x500 (the request's +24) for a readout: four
  // words, whose rounded shift by 18 is the black level of a site, taken at the event's bit 2 for the exposure and for
  // the dark frame (0x503b8cf2.., 0x503b8d0f..; Live ND's 0x503aaf17..; docs/hle-gaps/4.3.md 4.3.108). Their place in
  // the packet is in the first instruction of the function that takes them, `add imm16,a1` (0x506e52a0: 192; E146 224)
  dark_buffers: { light: A(0x503AFA28), dark: A(0x503AFA73) }, black_sums: { ev: 0x500, taken: A(0x506E52A0), form: [0xFA, 0xD1], shift: 18 },
  // after LIVE TIME's dark frame E146 and E147 run one more pass of the picture, with 1.25 MB of the camera's own flash
  // (flash area 5, below the .BIN's data blocks) read into a buffer that only the driver's request takes (+48 of the
  // pass's parameter, D); E143 has no such pass in this state (S-DARKSUB)
  camera_flash: { at: 0x418C0000, size: 0x140000, read: 0x10200 },
  afinfo: A(0x509B08F0),                          // the AF maker-note fill (refused without a record)
};
// TAKE_MAIN's state ContEnd: the end of a sequential or an AE bracket, from the states between two pictures (its
// continuation 0x503b4a74 goes on to StlEnd1; docs/hle-gaps/4.6.md 4.6.29)
const CONT_END = 24;
// why a Pro Capture drive whose setting alone was written takes no picture (4.3.78, 4.6.29)
export const BASE_SEQUENCE = 'the application still runs its base sequence, not Pro Capture\'s, since the drive was written past it; choose the drive with the Drive button, or open and close the menu after the write';
const LIVE_BLACK = 1024 << 18;   // a live frame's black sum for the common level: TAKE divides by 1 << 18, rounded (4.3.107)
const STILL_LIVE_TAKE = 16, COMP_TAKE = 17;   // TAKE_MAIN's states StlLiveTake and LvCompTake (0x605bfbc8's names, D)
// and DigitalNd, Live ND's frames (4.3.78, 4.3.100; D): the slots of its request 7 with their masks, the exposure packet's
// two flags of the exposed frames (light) and of the second round of as many dark ones (dark, with the bit 0x8000 in
// the mask, the running time's: token 26; 4.3.108), the end of an exposure (token 33) and the reply of TAKE_MAIN_CP's
// copy of a frame's record (token 81), at which TAKE_MAIN hands the frame on to ISEQ_MAIN, its shot by these offsets
// from the parameter. Between the rounds TAKE_MAIN is in the state after it (DARK_READY), whose still request 7 has a
// completion and no slot (0x503ab492, D)
const STILL_DIGITAL_ND = 31, DARK_READY = 32, ND_LAST_NS = 1e9;   // (the limit for the last frame's way through TAKE_MAIN_CP)
//   timed, mode, rate, flag, long: what the frames' period depends on: the packet's bits with the driver's calculation for
//              these frames (+4, bit 1024), the sensor mode at the request's +12, the packet's frame rate (0 here, X), the
//              exposure record's flag of a slower read-out (0, X), and the packet's byte of another list of modes (4.3.101)
const DIGITAL_ND = { slots: { 0x100: 0x2000, 0x500: 3, 0xB00: 3 }, dark_at: 12, light: [1, 0, 0, 0], dark: [0, 0, 1, 0], step: 0x8000, end: 0x2000, copied: 81, shot: [4, 8, 0], packet: 64, timed: [4, 1024], mode: 12, rate: 28, flag: 44, long: [16, 16] };
// The period of Live ND's frames as the camera driver sets the sensor up for them (4.3.101; D): t the timing of the mode
// (facts-sensor.mjs ndTiming), tv the exposure of each in 1/256 EV, flag the exposure record's, steps(address) the words
// of the firmware's tables of an exposure's lines. The frame has the mode's own length, its full read-out, while the
// exposure and the blank fit in it; else it is the exposure and the blank, over more than one frame of the sensor past
// 32766 lines, each a multiple of 4 lines. So the frames follow each other without a gap but for the blank and, below the
// read-out's time, the rest of it. Returns {ns, exposure_ns, lines, frames}, or null for an exposure outside the mode's
export function ndPeriod(t, tv, flag, steps) {
  const f = t.frame[flag];
  if (!f || tv > t.top || tv < t.low) return null;
  const n = steps(t.columns[flag] + 8 * Math.trunc((t.top - tv + 8) / 16)), sum = n + t.blank, long = sum > f.lines;
  const frames = long && sum > ND_FRAME_LINES ? Math.trunc(sum / ND_FRAME_LINES) + 1 : 1;
  const lines = Math.ceil((long ? Math.trunc((sum + frames - 1) / frames) : f.lines) / 4) * 4, ns = (v) => v * f.line * 1000 / 256;
  return { ns: ns(lines * frames), exposure_ns: ns(n), lines, frames };
}
const ND_FRAME_LINES = 32766;
// What TAKE_MAIN's two states ask ISEQ_MAIN to make one frame of: Live ND's, and Live GND's DigitalGnd (E146 and E147;
// its number by facts-system.mjs liveGnd), whose request 7 has the same form (4.3.106, X)
const LIVE_ND = { name: 'Live ND', state: 'DigitalNd', sum: 'S-NDSUM', where: 'docs/hle-gaps/4.3.md 4.3.100' };
const LIVE_GND = { name: 'Live GND', state: 'DigitalGnd', sum: 'S-GNDSUM', where: 'docs/hle-gaps/4.3.md 4.3.106' };
// Live GND: ISEQ_MAIN's command 2, a frame handed on; the sensor's black level as the driver gives it for each of the
// four colours, in 14 bits over 18 bits of fraction (at 0x87f757 of E147's block, D), here the lab's; and the camera
// driver's requests of ISEQ_PROC for the composed frame: 5 and 6 around 7 (at 0x88019a and 0x87ff40 of E147's block,
// D), whose block (+12) has at +16 what to correct, 8 and one of the three below (0x10208 X, the others D), and at +28
// the frame, corrected in its place
const GND = { frame: 2, black: COMMON_BLACK * 2 ** 18, link: { 5: 'before the correction', 6: 'after it' }, correct: 7, block: 12, kind_at: 16, kinds: [0x48, 0x10108, 0x10208], frame_at: 28 };
// the running time's steps the token 25 and 26 handlers post (0x503b28ed.., 0x503b2958..)
export const STILL_STEP_MS = 500;
// A series on TAKE_MAIN's high-speed states (docs/hle-gaps/4.3.md 4.3.73; D on E143): HsContTake 25 -> HsContWait 26 ->
// HsContRdy 27 -> 25 for each further frame (command 12), then HsContEndPre 28 and HsContEnd 29. What StlTake's does
// not ask for:
//   next         HsContRdy's still request 7 (0x503b9069 builds it, 0x503b9197 sends it; its slot 0x503b91a6 gives
//                tokens 23 and, for the bit 0x10, 87; its completion 0x503b923a token 43): S-STLCAP
//   rec          TAKE's record sequencer's REC_EXEC_MAIN command 19 of token 71 (0x503c15fa, the first frame's; the
//                parameter a block it frees at the reply): REC_MAIN's reply form is {u16 status, token, parameter}
//                (0x5053984b), and TAKE's handler (0x503b76a8 -> 0x503c04f4) reads the status, 0 or 7937. The parameter's
//                148 bytes have the shot at +8, the Mode 8200 at +72 and at +84 2 where 0x62a4b99c or 0x62a4b99e is 1
//                (an HDR series, Focus BKT, Focus Stacking, 4.3.73, 4.3.74; High Res Shot, 4.3.75; X), else 0: with 2
//                REC_MAIN hands the Mode to CPU 2's REC_MAIN_CPU2 (0x50539af1..0x50539b23; the task 0x5053d5dc), which
//                works on the shot's readout (0x50538536 from 0x5053d694; I: its development), which the lab does not
//                run
//   focus        TAKE_FOCUS's command by which a focus series is known: HsContRdy asks it there and not in an HDR
//                series (X). Its frames differ in focus alone: the lens takes the target it leaves in the driver before
//                the next capture (series_lens, docs/hle-gaps/4.4.md 4.4.15), and camapp.mjs takepic_still_reply stops
//                by name at a frame whose lens did not move
//   prepro_sent  the return of 0x503c0d61's call of REC's pre-process request 0x5053a473 (mode 0x2001 at the block's
//                +20, the callback 0x503c0fbf at its +92): it fills a slot of the packet ring 0xa3323328 and sets CPU
//                2's REC_MAIN_CPU2 flag (the word 0x6004365a), whose task hands the packet to REC_PREPRO_STLNML
//                (0x5053d7a7 -> 0x5053990f); that writes the result at the packet's status (+208 on E143), marks the slot
//                for REC_MAIN (0x5054e6eb at 0x50552fc8) and sets its flag; REC_MAIN finds the slot (0x5054e61b), takes
//                it (0x5054e855, d1 1) and calls the packet's callback with its status (0x50539736..0x5053976d). TAKE's
//                callback posts mailbox token 71, which sets the frame's record bit 1; without it the frame has no
//                token 69 and no reply. The lab runs no REC_PREPRO_STLNML (H-CPU2TASKS): S-RECPREPRO makes REC_MAIN's
//                reading of the slot, with the result 0. What the pre-process works out for the frame is not made (?)
//   end_state    HsContEnd's continuation 0x503b5dd6 (the readout whose token 39 calls the still end 0x503b719f,
//                0x503b5b62) waits for pending word 1's 0x10000, which only the 0x601's callback (token 84,
//                0x503b5cbb) clears, where StlTake's still end comes without it (0x503b306d). TAKE_EXPOSE calls the
//                callback from EXP's side of the AE (0x50594488), the request to EXP_MOVIE still open (0x505964e7
//                waits; +45 and +48 are cleared after it, 0x50594221): so S-TAKEAE gives the callback after the
//                0x601's step there and holds the answer alone
// The dark frame of a High Res Shot on a tripod (docs/hle-gaps/4.3.md 4.3.108; D unless tagged). With 0x62a4b16e at 1
// (the rule of TAKE_DARK's byte, which 0x503b16b0 moves there for a tripod shot) TAKE_MAIN has one taken after the
// eighth frame (0x503b5fa3..0x503b6011), into a buffer of its own (0x62a4b858), by TAKE_FUNC_CP's job 0x503bfb43. That
// makes a request 7 of its own three times with the packet's type 0, 1 and 6, each with the completion 0x503bfe3f, for
// which it waits: the start, the exposure and its readout, the end. In between it makes synchronous ones, 9 after the
// exposure's start (3 once, where TAKE_MAIN gives the shot up while it waits: TAKE_EXEC 14 in PixShiftSrEnd posts
// TAKE_FUNC_CP command 87, 0x503b604c, which the wait's poll 0x503a0a29 sees, 0x503bfee1..0x503bfeed; it then waits for the
// exposure's completion all the same) and request 137. The black level is at the request's +24, as a still's
// (STILL.black_sums, 0x503bfddf). TAKE_MAIN then has the image library take the frame off each of the eight
// (0x503ba4a3, S-DARKSUB's call)
const TRIPOD_DARK = { exposed: 1, stop: 3, asked: { [A(0x503BFD81)]: 0, [A(0x503BFDB5)]: 1, [A(0x503BFDFF)]: 6 },
  sync: { [A(0x503BFE8D)]: [7, 3, 9], [A(0x503BFEBD)]: [137] } };
const SERIES = {
  next: A(0x503B91A2), rec: { queue: 0x47, command: 19, token: 71, mode_at: 72, mode: 8200, readout_at: 84, readout: 2, live_mode: 8193, live_word: 3, live_done: 4, live_shot: 8 }, end_state: 29, focus: 0x603,
  prepro_sent: A(0x503C0EE9), slot_find: A(0x5054E61B), slot_take: A(0x5054E855), flag: A(0x6004365A), callback: A(0x503C0FBF),
  bit: 2, owner: 1, packet: 316, taken: A(0x5053976D), at: null,   // (at: slot_reader's {callback, status}, at first use)
};
// Focus BKT and Focus Stacking (docs/hle-gaps/4.4.md 4.4.15): the two settings the AF library's plan of the series
// (0x508c23f9, called by the AF maker-note fill at 0x508c9d04) tests (the ids of its `mov imm32,d0` at 0x508c23fc and
// 0x508c2418), and the lens driver's aperture module (0x506ee09e, a0 its request block)
export const FOCUS_SERIES = {
  settings: [A(0x508C23FC), A(0x508C2418)], drive: A(0x506EE09E),
  block: 32, av_at: 6, busy: A(0x6296E242), at: null,           // (at: focus_series's reading, at first use)
};
// H-FOCUSBLOCK: TAKE_FOCUS's target function hands the lens driver a block on its stack whose byte 13 it never writes
// (src/fw/facts-focus.mjs focusOpenBlock; not on E146 and E147, whose builds clear it, D). The driver tests it
// (0x502bf8e8): not 0, and the aperture's drive goes out without the focus (0x502bfc28), so that the frame has the focus
// of the one before (X, E143). What stands there is what an earlier call or interrupt left on the stack, which on a
// camera is ?; the lab gives the byte the later builds' 0. lab.focus_block: how often it was not 0 already, or null
export function closeFocusBlock(s) {
  const { lab } = s;
  if (lab.focus_block !== undefined) return;
  const at = ruleOf(lab.image, 'focusOpenBlock', () => focusOpenBlock(lab.image));
  lab.focus_block = at === null ? null : 0;
  if (at === null) return;
  lab.observe(FLASH_VIEW + at, (l, r) => {
    const b = (r.a0 + 13) >>> 0, left = l.sim.read(b, 1)[0];
    if (s.opts.mutant === 'focus-residue') l.sim.write(b, Uint8Array.of(0x4F));
    else if (left !== 0) { l.sim.write(b, Uint8Array.of(0)); l.focus_block += 1; }
  }, 'H-FOCUSBLOCK');
}
function focus_series(image) {
  const imm = (a, op) => {
    const o = a - 0x50000000;
    if (image[o] !== 0xFC || image[o + 1] !== op) throw new TakeError(`Focus BKT: ${h8(a)} is not the instruction fc ${op.toString(16)} read on E143`);
    return (image[o + 2] | image[o + 3] << 8 | image[o + 4] << 16 | image[o + 5] << 24) >>> 0;
  };
  return { settings: FOCUS_SERIES.settings.map((a) => imm(a, 0xCC)) };
}
// where REC_MAIN's reader finds the callback and the status in the packet it took (D): its `calls (a0)` SERIES.taken
// follows `mov (X,sp),a0; movhu (Y,sp),d0` (5c X; f8 bc Y), and the packet lies at `mov sp,a3; add B,a3` (3f 23 B),
// one in the function before it: X - B and Y - B, 12 and 208 on E143 (0x50539768), 8 and 184 on E146 and E147
// (0x50516c9e, 0x50525d86)
function slot_reader(image) {
  const o = SERIES.taken - 0x50000000, b = image.subarray(o - 5, o + 2), bases = [];
  for (let k = o - 0xC0; k < o - 5; k++) if (image[k] === 0x3F && image[k + 1] === 0x23) bases.push(image[k + 2]);
  if (b[0] !== 0x5C || b[2] !== 0xF8 || b[3] !== 0xBC || b[5] !== 0xF0 || b[6] !== 0xF0 || bases.length !== 1) throw new TakeError(`S-RECPREPRO: REC_MAIN's reader before ${h8(SERIES.taken)} is not mov (X,sp),a0; movhu (Y,sp),d0; calls (a0) on one packet at (B,sp) (${bases.length} places)`);
  return { callback: b[1] - bases[0], status: b[4] - bases[0] };
}
// High Res Shot (TAKE_EXEC 18, camapp.mjs takepic_highres; docs/hle-gaps/4.3.md 4.3.75; D unless tagged): after StlRdy2
// TAKE_MAIN goes to HsContTake (the capture, STILL.capture's own builder and call), HsContWait and HsContRdy for each
// frame (X). It asks what a series asks, and gets the same answers (SERIES):
// - HsContRdy's request 7 for the next frame, its packet's type 4 (still_next)
// - REC_EXEC_MAIN 19 (SERIES.rec) with the readout word 2: REC's white-balance values of the frame for the merge
//   (0x50538536), not computed. TAKE_MAIN then calls REC's image library itself (0x503c0d61 -> 0x5053a473), which fails
//   without REC's tasks and logs 0x1e040001 and 0x1e00000c (X). Where the merge is made REC is up and S-RECPREPRO answers
//   the call, which TAKE_MAIN waits for before it hands on the next frame (series_prepro; docs/hle-gaps/4.3.md 4.3.104)
// Then the frame's hand-over to the merge (0x503b737e -> 0x50863e9c -> 0x50867bc4, the message {2, 1, 1, 0} to ISEQ_MAIN
// from 0x5086ff0f) goes to ISEQ_MAIN's task (H-ISEQ), which passes frame 1 on to ISEQ_PROC (0x50867d4f, {2, 2, 1}); that
// has the image library develop the captured Bayer frame into a small luma picture (0x50867ddf, 0x50868e0e). The
// merge of the twelve frames is hireshand.mjs's (docs/hle-gaps/4.3.md 4.3.104); where the lab does not make it (no CPU 1, no
// REC) the session ends at that development by name (iseq_go; docs/hle-gaps/4.3.md 4.3.85)
const CAM_REQUESTS = { 148: 'TAKE_FUNC_CP command 0, 0x502cd948', 6: 'TAKE_FUNC_CP command 0, 0x502cda61', 5: 'TAKE_FUNC_CP command 25, 0x506d99db' };
// ... and those that S-CAMFE answers in its place (cam_request)
const CAM_FE_NATIVE = new Map([[5, CAM_REQUESTS[5]], [6, CAM_REQUESTS[6]], [134, 'TAKE_EXPOSE at S2, 0x5056c0b3']]);
const LIMIT = 2000000;
// The answers due after the step, S-TAKEREQ's (TakeProbe.pending) and S-MODACK's (CamApp.acks): each entry is stamped
// with its place in one sequence when it is queued, so that the pump (camapp.mjs pump) answers the two queues in the
// order their requests came, as two modules each answering its own request in turn would, and not every S-TAKEREQ
// answer of a chain before an S-MODACK reply that was due first (docs/hle-gaps/4.1.md 4.1.38)
let ANSWER_SEQ = 0;
export function answerQueue() {
  const q = [];
  q.push = (...items) => { for (const x of items) x.seq ??= ++ANSWER_SEQ; return Array.prototype.push.apply(q, items); };
  return q;
}
// Round 2 (H-TAKEMAIN, S-THRTAKEOVER; the header's round-2 paragraph). TAKE_MAIN's loop (0x503996c3) waits on its flag
// and takes, by the bits, its internal mailbox (bit 1, 0x502ce7c8), TAKE_EXEC (bit 2, 16 bytes) and TAKE_POST (bit 4,
// 12 bytes), each through its state's command table (0x605bfbc8, 20 bytes a state; its state the u16 0x62a3f018)
const TAKE_MAIN_E143 = {
  init: A(0x50399619),
  main: { tid: A(0x60042DFC), entry: A(0x503996C3) },
  cp: { tid: A(0x60042E0A), entry: A(0x5039A09E), received: A(0x5039A0BC) },   // TAKE_MAIN_CP's receive's return, a2 the message
  proxy: { tid: A(0x60042E16), entry: A(0x503A9880), exec_received: A(0x503A98F1), post_received: A(0x503A9A15) },   // H-TAKEPROXY: its receives' returns, a2 the 16-byte and a3 the 12-byte message
  exec_received: A(0x5039985F),  // TAKE_MAIN's TAKE_EXEC receive's return: (32,sp) points to the 16-byte message
  post_received: A(0x50399997),  // its TAKE_POST receive's return: (28,sp) points to the 12-byte message
  mbx_received: A(0x50399725),   // its mailbox receive's (0x502ce7c8) return: d0 0 for a message, (28,sp) as TAKE_POST's
  handler: A(0x503998D0),        // its call of a TAKE_EXEC command's handler (a1) in its state's table
  state: A(0x62A3F018),
  pending: 0x24,                 // the four pending words' offset from the state (0x62a3f03c.., 0x5039a192)
};
// whether the shot being taken has a dark frame (0x503b1688 stores the rule's 0x503ba885 answer; docs/hle-gaps/4.3.md
// 4.3.108): by the setting MODE_NR, or MODE_ELECTRIC_NR with the electronic shutter (Live ND's; off by default): ON
// always, AUTO by the exposure time, the ISO and the temperature
const TAKE_DARK = A(0x62A4AF6C);
let TAKE_EXEC = 0x5A, TAKE_POST = 0x63;
let TAKE_MAIN_QUEUES = { 0x5A: 'TAKE_EXEC', 0x63: 'TAKE_POST', 0xA8: 'TAKE_IMDFUNC', 0xB8: 'TAKE_MAIN_CP' };
// H-TAKEPROXY: TAKE_PROXY's queues, and its event to the application for one picture of a burst, the shot's id its
// parameter (0x503aa057, 0x503aa14a)
const PROXY_SHOT_EVENT = 0x0408003B, TAKE_COMPLETE = 0x04080033;
const PROXY_TAKES = new Set([11, 12]);   // its take requests to TAKE_MAIN, one a frame (the first, each further)
let TAKE_PROXY_QUEUES = { 0xC5: 'TAKE_PROXY_EXEC', 0xC6: 'TAKE_PROXY_POST' };
// S-UHSCAP (docs/hle-gaps/4.3.md 4.3.72; E143, D unless tagged). StlUhs (TAKE_MAIN's state 15, entry 0x503acb17) hands
// the driver one request 7 for the whole burst (packet type 1, its +28 the frame rate, 120 for SH1, X): a slot per
// plane, event 0xb00, 0xc00, 0x500, 0x600 and 0x700, with the bits 1 and 2 (masks 3, 0xc00 0x13; 0x300, 0x400 and 0xa00
// 0). Bit 1 is the plane's start (0x503aea24 and its like: the frame record of the pool's head; the frame is open once
// all the planes' low bits are in, 0x503ae813), bit 2 its end (0x503aeaf6; with all in, the module's frame-done call,
// 0x503ae84a). Its stop sets 0x62a4934e (0x503ae67f); the next start then sets `stopped` and opens no frame
// (0x503af3cb, 0x503aea5a), and the completion 0x503ae6eb ends the burst.
//   number     the 0xb00 packet's result +40: the frame's number. The result's place in the packet is read from the
//              slot's own code (UHS_SLOT at UHS_SLOT_AT: E143 +744, E146 and E147 +804). A six-entry table keys the open frames by it
//              (0x503c2555, -1 the free mark) and the stop is taken only at a frame whose number is not 0 (0x503ad287)
//   mode       TAKE_MAIN's still kind, 4 in StlUhs and at its end: what HsContEnd's entry (0x503b58fa) tests
// SH2's request (4.3.78; 0x503acbe5..0x503acbf4 where the state's +3684 is 2) has the slots 0x200 mask 1, 0x300, 0x400
// and 0xa00 mask 3 too, and 0xb00 mask 0x63:
//   0x200      bit 1 alone, before a frame: the still sequence's step 0x50862d14 (0x50862d39) raises it in the entry that
//              prepares the packet (0x20004000) and in the one that sets a next frame (0x20010000, raised at 0x5085ffe5);
//              the slot calls TAKE's hook and opens no frame record (0x503af2f2)
//   no packet  a plane whose packet pointer in the request is 0 has no events: the module does not count it among those
//              that make a frame (0x503ae4ee: 0xa00's +60, 0 in SH2's request, X), and one more start would leave the
//              frame open for good (0x503ae824 compares for equality)
//   0x20, 0x40 of 0xb00: the driver's unit calls them for its interrupts 0x100..0x20000 (one of ten blocks of the frame,
//              0x50190be3..0x50190f61) and 0x40000 (once a frame, 0x50191016), which it enables only where the packet's
//              +4 has the bit 0x40 or 0x80 (0x5018f137, 0x5018f147). TAKE clears both at each frame's start (0x503ae722)
//              and they read 0 in every frame of SH2 (X), so neither comes; a packet with one of them stops by name
//   0x300, 0x400  the planes of the AE: their starts and ends run EXP's callbacks (0x5056fff0, 0x50570024), which take
//              the driver's result in the plane's packet (UHS_AE; uhs_ae, 4.3.87)
// Pro Capture (drives 42 and 43): the application's own sequence for it (its factory 0x50c57439, the kind 10) asks with
// command 18 at the half press, with SH1's or SH2's form of the request, and TAKE_PROXY posts the kept shots at S2
// A frame's end also asks BC for the frame's exposure figures (command 50, 0x506ddefb), whose completion 0x506de11b
// gives the frame back; the driver's completion waits for it (0x503c2345): S-TAKEBC answers it, its figures as they are
const UHS_E143 = { from: A(0x503AE4EA), stopped: A(0x62A49350), mode: A(0x62A4AF8A), kind: 4, number: 40, rate: 28 };
// TAKE_MAIN's byte of High Res Shot (0x503b0a19 from the shot's settings, 0x503b09dd; docs/hle-gaps/4.3.md 4.3.75; D)
const HIGH_RES = A(0x62A4B16C);
// the plane's packet pointer in the request by its event, the masks of a burst's slots, and the 0xb00 packet's word of
// the bits that enable its events 0x20 and 0x40 (4.3.78)
const UHS_PACKET = { 0x300: 16, 0x400: 20, 0x500: 24, 0x600: 28, 0x700: 32, 0xA00: 60, 0xB00: 48, 0xC00: 52 };
const UHS_MASKS = { 0x200: [1], 0x300: [3], 0x400: [3], 0x500: [3], 0x600: [3], 0x700: [3], 0xA00: [3], 0xB00: [3, 0x63], 0xC00: [3, 0x13] };
const UHS_BLOCKS = { at: 4, bits: 0xC0 };
// S-UHSCAP, a plane without an end (docs/hle-gaps/4.3.md 4.3.96; E143, D unless tagged). TAKE_PROXY gives out a shot id for
// a frame while the series allows one (0x503aa32a); the driver exposes on until S2 is up, and the frames after the last
// picture have the id 0. For such a frame TAKE sets, at the plane's start, bit 15 of the 0xb00 packet's +4 (0x503c1e4c)
// and bit 31 of the 0x700 packet's +0 (0x503c2033), and puts the planes' end bits in its frame record's +12 itself
// (0x503aeab9, 0x503aef40). The driver tests the bit before it arms the plane's interrupt (0x50165c9c), and takes the
// plane off its list instead (0x50165cd0): at 0x5018f107 and 0x5018f284 for the two planes of +4, at 0x5015906a,
// 0x501596fc (the AE's, by their packets' places +24 and +28, as at 0x5015bd74 and 0x5015be25), 0x50159d8d, 0x5015a6c5,
// 0x5015ad36 and 0x5015b3a9 for those of +0. Such a plane gives no end (I: no other interrupt sends it). The frame then
// ends by its token 66 alone (0x503ae84a: +4 or +12), not by the token 63 of five real ends (0x503c1cf2), whose handler
// 0x503ace04 calls takepic and does not test the id. TAKE clears both bits at the next frame's start, so they are read
// at the end. (The 0xb00 packet's bit 19 is the same with the events 0x20 or 0x40 on, 0x503c1e39: UHS_BLOCKS)
const UHS_QUIET = Object.fromEntries([[[0x300, 0x400, 0x500, 0x600, 0x700], { at: 0, bit: 0x80000000 }], [[0xB00, 0xC00], { at: 4, bit: 0x8000 }]].flatMap(([evs, q]) => evs.map((ev) => [ev, q])));
// S-UHSCAP, the AE planes' result (docs/hle-gaps/4.3.md 4.3.87; E143, D unless tagged). EXP_MOVIE's loop of a burst
// (TAKE_MAIN's command 0xb00) waits for each frame's evaluation, 2000 ms at most (0x5056ba5c; then the error 0x0e00210d,
// 0x5056bac5, and 0x5056c661, a branch to itself). What ends the wait is 0x5056fb09, once both planes of one frame of
// EXP's ring have had their end (bit 2). EXP finds that frame at 0x300's start by a pointer in the driver's result:
//   exposure  EXP gives the driver a frame's exposure parameters at the event 0x200, one block for each plane (the
//             request's +4 and +8, copied from the ring at 0x5056fd61); their +24 points to the frame's number
//             (0x5056b5df)
//   result    the driver's still sequence builds the frame record right after that event's call (0x50862d14, then
//             0x50862d41 in the same lists 0x20004000 and 0x20010000): exposure +24 to record +8 (0x50862deb, the second
//             plane 0x50862eb3), the rate to +16 and +18 (0x50862e02, 0x50862e0e). At a plane's start it copies the
//             record's 60 bytes to the packet's result, with the sensor mode at +0 and the frames left out at +100
//             (0x5015bd26, called at 0x5015bd7d and for the second plane from 0x5015be1d). Mode and rate are taken from
//             the request's +12, EXP's own block for the frame (I: that they are the driver's)
//   packet    EXP reads the pointer, the mode and the rate there (0x50570077..0x505700b4) and looks the number up
//             (0x50571080); 0 for the pointer is no frame (0x5057009b). Where the result lies in the packet is read from
//             that code (mov RESULT,a3: 264 on E143, 268 on E146 and E147)
//   statistics  the unit's sums, at the result's +64, +80, +96, +104 (144 bytes) and +248 (1024). The driver clears them
//             when it arms a plane (0x50158f35..0x50158fc6) and the unit fills them; the lab has no unit: they stay 0.
//             In SH2's burst of 39 frames the parameters EXP asks for are the same with 0, 60000 or 3000000 in all (X)
const UHS_AE = {
  code: A(0x50570077), form: [0x27, null, null, 0xf1, 0x63],
  exposure: { 0x300: 4, 0x400: 8 }, user: 24, mode: 12, rate: 20, bytes: 104, sums: [[104, 144], [248, 1024]],
};
const ISEQ_HALF_ND = 4;            // ISEQ_MAIN's message for Live GND's composition (pixshift_merge)
// H-ISEQ: ISEQ_MAIN's queues by their names in the queue run (the flag's bits 1, 2 and 4) and ISEQ_COMP's, which gets
// {2, 4, 0, 0} after the merge's last frame (docs/hle-gaps/4.3.md 4.3.104), and the first byte of ISEQ_MAIN's message
// for the pixel-shift merge (0x5086554d; E146's and E147's task takes others too)
const ISEQ_QUEUES = ['ISEQ_MAIN', 'ISEQ_MAIN_POST', 'ISEQ_MAIN_SYNC', 'ISEQ_IMG_COMP'], ISEQ_PIXSHIFT = 2;
// the 0xb00 slot's start case: mov (PACKET,a0),d1; exthu d0; add RESULT,d1; mov d1,a1 (PACKET at byte 2, RESULT at 6..7)
const UHS_SLOT_AT = 21, UHS_SLOT = [0xf8, 0x04, null, 0x1c, 0xfa, 0xc1, null, null, 0xf1, 0xe5];
// a burst's frames' spacing in the lab (I): not the packet's rate, since a picture takes the lab about 36 ms of its own time
const UHS_FRAME_NS = 50e6;
// S-THRTAKEOVER: CapThr's state word, its setter and the value the boot take-over's kinds 1 and 2 write
// (E143's addresses: thr_takeover, here and in camapp.mjs, ports them with A())
export const THR_TAKEOVER = { set: 0x50BCECB8, word: 0x60362B38, value: 0x01010202 };
// S-TAKEREQ's queues for TAKE_MAIN's requests: CPU 3's FACE_FD (queue 2 of CPU 3's run in the object-name table,
// pointer at 0x6034d0d4 + 0x20 * 5 + 4 * 3), only where core 3 does not run the task (H-CPU3FACE, face_sync)
Object.assign(TAKE_REQ_QUEUES, { 0x3002: 'FACE_FD', [SERIES.rec.queue]: 'REC_EXEC_MAIN' });
// CA53_POWER_MNG_REQ (0x1018, the id word 0x600435a6; 2026-12-04, docs/hle-gaps/4.1.md 4.1.32; D unless tagged):
// TAKE_POWER_MANAGER's slot 1 is the A53. TAKE_FUNC 29 (0x5039c6a3) asks it state 2 where the settings 61633 and 7729
// both read 1 (0x506d8cd0), else 0 (0x506d8c72 -> TAKE_POWER_MANAGER_EXEC, no callbacks); the EXEC handler 0x503a949f
// for slot 1 marks the slot busy (+3 = 1, the target at +1) and posts {TAKE_POWER_MANAGER_POST, token 1, command, word 3
// unwritten} here (0x503a9525: the command 1 for state 2, else 0, 0x503a9615). The reader is CPU 1's SYS_CA53_PWR_MNG
// (entry 0x5003c8f4, H-CPU1TASKS): command 1 runs the A53's start (0x5003c9ec -> 0x5003b819's resource reads,
// SYS_CA53_start 0x5003bd93), command 0 its power-off (0x5003ca4e -> 0x5003beca), and either replies {u16 1, token, word 3}
// (0x5003ca39 / 0x5003ca43 / 0x5003ca91, the record 0x5003c983) to word 0. The lab has no A53 (X: delivered natively,
// core 1 faults at 0x60021e52 on 0x98d011c0), so S-TAKEREQ answers in that form. The reply is waited for:
// TAKE_POWER_MANAGER's POST handler (0x503a9556) takes the token as the slot, sets its state to the target and runs the
// request a busy slot queued meanwhile (0x503a9460), or calls the slot's callback and clears busy (0x503a95d3..0x503a960b)
// (2026-12-05, 4.1.34) the queue is read where the handler loads it, `movhu (W),d0` at its post's +0x16 (0x503a953b:
// W 0x600435a6, D): 0x1018 on E143 and E147, 0x1017 on E146 (X, bind_queues)
const CA53_PWR = { queue: 0x1018, post: 0xD8, status: 1, post_site: A(0x503A9525), load_at: 0x16 };
Object.assign(TAKE_REQ_QUEUES, { [CA53_PWR.queue]: 'CA53_POWER_MNG_REQ' });
// S-TAKEREQ's replies on TAKE_POST, only where TAKE_MAIN's handler for the token was read (queue, command, token):
// TAKE_FOCUS's 0x300 with token 1, whose handler in RdyFcsRdy1 (0x503c2e8d) clears pending bit 0x01, asks TAKE_FUNC
// 80 and returns the reply's status, reading nothing else of it. Another request with TAKE_POST as its reply queue
// throws: TAKE_EXPOSE's 0x400 with token 11 (sent by 0x503c2c3a), whose handler 0x503c2ce6 frees the reply's word 2,
// would not be answered right by {0, token, 0}. Since round 3 (H-TAKEFOCUS, with every probe) TAKE_FOCUS's queue is
// native, so send takes its 0x300 natively and this entry is not reached (docs/hle-gaps/4.1.md 4.1.8)
const MAIN_REPLIES = [{ queue: 0x5D, command: 0x300, token: 1 }];

export class TakeProbe {
  // session: the PlaySession; camapp: its CamApp (S-MODACK's queues, its pump)
  constructor(session, camapp) {
    this.s = session; this.camapp = camapp; this.lab = session.lab;
    bind_queues(this.lab);                                // (the body's queue ids, QID)
    this.face_asked = new Map();                          // face_sync: the task -> the face queue its next post goes to
    this.cpu2_asked = new Map();                          // cpu2_sync: the task -> the CPU 2 queue its next post goes to
    // the record, in order: {dir 'in', task, command, reply, token, parameter} for each message TAKE takes and {dir
    // 'out', task, queue (null for a driver call), name, command, parameter, token, sync, from, via, answer} for each
    // request it makes
    this.requests = [];             // the last ones (PlaySession.trim)
    this.last_sent = new Map();     // queue -> {command -> its last request}, the latest at the end: what trim must not lose
    this.pending = answerQueue();   // the answers due after the step: {what, run, seq}
    this.posts_held = new Map();    // queue -> the posts to it held for the lab's picture (hold_post)
    this.log = [];             // [kind, detail]
    this.tids = null;
    this.callers = new Map();  // helper entry -> its caller's return address (the last call)
    this.native = new Set(Object.keys(TAKE_QUEUES).map(Number));
    this.native_route = session.opts.take === 'native';   // --take native (4.1.28): S-TAKEAE
    this.mov_tid = null;                                  // H-TAKEMOV's task (the native route)
    this.through_rq = null;                               // S-TAKECAM's open through request {q, cb} (the native route)
    this.through_ends = 0;
    this.thr_frame_due = false; this.thr_frame_sets = [];  // S-THRFRAME's answers {k, t_ns}
    this.thr_ready_sets = 0;                              // S-THRREADY's sets (the native route)
    this.lock_records = new Set(); this.lock_at = null; this.lock_posts = 0; this.lock_last = null;   // S-LVLOCKON
    // S-THRSRC runs the through request's frames: 'on' always, 'auto' while subject detection runs on S-SCENE's live
    // view (thr_frames), else 'off'
    this.thr_mode = !this.native_route || !session.opts.through_frames ? 'off' : session.opts.through_frames === 'auto' ? 'auto' : 'on';
    this.thr_run = { frames: 0, dropped: 0, open: 0 };    // its frames so far, those of them begin gave no stage, those of the last request
    this.thr_id = 0;                                      // its last frame's id
    this.thr_code = 0;                                    // its frames' drive code (a test sets another)
    this.ae_answers = 0;                                  // S-TAKEAE's replies so far
    this.fcs_req_answers = 0;                             // S-FCSREQ's replies so far
    this.fcs_loop = null;                                 // S-FCSREQ's C-AF that follows: {q, what, answers: its end and reply}
    this.fcs_follows = [];                                // those that have ended: {reader, command, flags, ended}
    this.ae_frames = 0;                                   // S-TAKEAE's EXP frame evaluations not run
    // the still states (4.1.33): the session's take_still on the native route (the Player's default since round 3; the
    // mutant takepic-hold is S-TAKEPIC's hold before TAKE_MAIN, round 2's default, the control)
    // (E146 and E147 too since 4.1.35: STILL's addresses are in the port's map, D, X their run)
    this.still = this.native_route && !!session.opts.take_still && session.opts.mutant !== 'takepic-hold';
    this.still_reqs = [];                                 // S-TAKEPIC's StlTake requests {kind, q, cb, events, t_ns}
    this.live_readouts = 0;                               // LIVE TIME's, taken while it was open
    this.darksubs = 0;                                    // S-DARKSUB's jobs not run
    this.exp601_calls = 0;                                // S-TAKEAE's 0x601 callbacks
    this.ae601 = null;                                    // S-TAKEAE's open 0x601 AE {items, answer, p} (round 3)
    this.stbseq_tid = null;                               // H-STBSEQ's task
    this.stb_frames = [];                                 // S-STBCAM's frames {number, flash, shutter_s, aperture, iso}
    this.still_caps = [];                                 // S-STLCAP's requests {q, t_ns}
    this.uhs = null;                                      // S-UHSCAP's open request {q, cb, slots, number, frames, next}
    this.pixclean = null;                                 // S-PIXCLEAN (pixclean.mjs), from TAKE_FUNC's first request
    this.dark_due = null;                                 // the end due of a High Res Shot's dark exposure (tripod_dark)
    this.tripod_darks = 0;
    this.uhs_frames = 0;                                  // its frames started, all bursts
    this.uhs_quiets = 0;                                  // its planes without an end (UHS_QUIET), all bursts
    this.iseq = null;                                     // H-ISEQ's tasks {tids, entries: by name, watched: iseq_watch ran}
    this.gnd = null;                                      // Live GND in TAKE_MAIN (facts-system.mjs liveGnd), with H-ISEQ's tasks
    this.iseq_frame = null;                               // the merge's newest frame number
    this.iseq_job = null;                                 // an ISEQ task's newest image library request {task, kind, frame}
    this.next_caps = [];                                  // a series' further ones (SERIES.next), {q, t_ns}
    this.prepros = 0;                                     // S-RECPREPRO's answers so far
    this.bc_answers = [];                                 // S-TAKEBC's answers {command, record, t_ns}, a through frame's first alone
    this.bc_frames = 0;                                   // its answers to the through frames' command 50
    this.bc_native = [];                                  // BC's API calls with the IS controller's model {command, from, t_ns}
    this.bc_due = null;                                   // its completions due as the pending item's call returns (deliver)
  }
  queue_word(n) { const b = this.lab.sim.read(TAKE_E143.queue_words + 2 * (n - 1), 2); return b[0] | b[1] << 8; }
  name(q) {
    if (TAKE_REQ_QUEUES[q]) return TAKE_REQ_QUEUES[q];
    if (q >= 1 && q <= 218) {
      const b = this.lab.image.subarray(TAKE_E143.names + 26 * (q - 1) - 0x50000000, TAKE_E143.names + 26 * q - 0x50000000);
      return String.fromCharCode(...b.subarray(0, 24)).replace(/\0[\s\S]*$/, '');
    }
    return `queue 0x${q.toString(16)}`;
  }
  task() {
    const cur = this.lab.lt.current();
    if (cur === this.lab.nk.tcb(this.tids.func)) return 'TAKE_FUNC';
    if (cur === this.lab.nk.tcb(this.tids.cp)) return 'TAKE_FUNC_CP';
    return this.neighbour_task(cur) ?? this.main_task() ?? this.focus_task(cur);   // rounds 2, 3
  }
  // before the application starts (CamApp.install): TAKE_FUNC's queue leaves S-MODACK, the stand-ins' hooks
  install() {
    const lab = this.lab, T = TAKE_E143, ca = this.camapp;
    const lens = this.s.lens ? this.queue_word(QID.LENS_EXEC) : null;   // LENS_EXEC: LENS_MAIN's with the native lens
    if (lens !== null) this.native.add(lens);
    if (this.s.is_mcu) this.native.add(BC_EXEC);                        // BC_MAIN's with the IS controller's model (ismcu.mjs)
    ca.module_queues.delete(QID.TAKE_FUNC);
    const sync = lab._sync_send.bind(lab);
    lab._sync_send = (h, r) => {
      const q = r.d0 & 0xFFFF;
      if (q === QID.TAKE_FUNC) {                       // the application's to TAKE_FUNC: natively
        this.s.through_command?.(r.d1 >>> 0, r.a0 >>> 0);
        return lab.passthrough(r);
      }
      if (q === TAKE_EXEC && this.main_tids && !this.task()) {          // H-TAKEMAIN: the application's to TAKE_EXEC
        this.log.push(['sync', `the application's synchronous TAKE_EXEC command ${r.d1 >>> 0} (parameter ${h8(r.a0)}) from ${h8(disasm(r.mdr))}: to TAKE_MAIN natively`]);
        return lab.passthrough(r);
      }
      if (this.tids && this.task()) return this.sync_request(h, r, 'kernel 0x5002e39d');
      if (q === STB_E143.queue && this.stb_tids && lab.lt.current() === lab.nk.tcb(this.s.stb_charge_tid)) {   // H-STBINIT: STB_EXTERNAL answers STB_CHARGE itself
        this.log.push(['sync', `STB_CHARGE's synchronous STB_EXTERNAL command ${r.d1 >>> 0}: natively`]);
        return lab.passthrough(r);
      }
      return sync(h, r);
    };
    lab.hook(T.xcpu_send, (h, r) => {
      if (this.tids && this.task()) return this.sync_request(h, r, 'kernel 0x5002e56e');
      return lab.passthrough(r);                                        // (another task's: as without the probe)
    }, 'S-TAKEREQ (other core)');
    for (const fn of [T.request, ...new Set(Object.values(T.helpers))]) lab.observe(fn, (l, r) => this.callers.set(fn, disasm(r.mdr)), 'S-TAKEREQ (sender)');
    lab.hook(T.imd, (h, r) => this.sync_request(h, r, 'TAKE_FUNC_IMDFUNC'), 'S-TAKEREQ (TAKE_FUNC sync)');
    lab.observe(T.send, (l, r) => { this.send_via = disasm(r.mdr); }, 'S-TAKEREQ (send)');
    // each message TAKE_FUNC and TAKE_FUNC_CP take, after their receive (a2 the 16-byte message), into the record
    for (const [at, task] of [[T.func.received, 'TAKE_FUNC'], [T.cp.received, 'TAKE_FUNC_CP']]) lab.observe(at, (l, r) => {
      const m = r.a2 >>> 0, w = [0, 1, 2, 3].map((k) => l.sim.u32(m + 4 * k) >>> 0);
      this.requests.push({ dir: 'in', task, command: w[2], reply: w[0], token: w[1], parameter: w[3] });
      this.log.push(['command', `${task} takes command ${w[2]} (reply queue ${w[0]}, token ${h8(w[1])}, parameter ${h8(w[3])})`]);
    }, 'S-TAKEREQ (command)');
    lab.hook(CAM.request, (h, r) => this.cam_request(h, r), 'S-TAKECAM');
    lab.hook(TAKE_AE.exp_frame, (h, r) => this.take_ae_frame(h, r), 'S-TAKEAE (EXP frame)');
    lab.observe(CAM_THROUGH.stop, () => this.through_end(), 'S-TAKECAM (the through stop)');
    lab.observe(TAKE_AE.exp_frame_wait, (l, r) => this.take_ae_wait(r), 'S-TAKEAE (EXP frame wait)');
    lab.hook(CAM_E143.exp.frame_wait, (h, r) => this.exp_flag_wait(h, r), 'S-TAKEAE (EXP flag wait)');
    lab.hook(TAKE_AE.lock_wait, (h, r) => this.ae_lock_wait(h, r), 'S-TAKEAE (the AF result\'s wait for the AE)');
    lab.observe(THR_READY.wait, () => this.thr_ready(this.task() === 'TAKE_FUNC' ? 'TAKE_FUNC' : 'TAKE_FUNC_CP', THR_READY.wait),
      'S-THRREADY (the live-view mode update\'s wait)');
    lab.observe(THR_READY.wait_func, () => this.thr_ready('TAKE_FUNC', THR_READY.wait_func), 'S-THRREADY (TAKE_FUNC 25\'s wait)');
    if (this.still) for (const k of Object.keys(THR_FRAME)) lab.observe(THR_FRAME[k].read, () => this.thr_frame(k), `S-THRFRAME (${THR_FRAME[k].what})`);
    this.lock_on_at = this.thr_mode !== 'off' ? lockOn() : null;              // (auto: the frames may come later)
    if (this.lock_on_at) lab.observe(this.lock_on_at.filled, (l, r) => { if (this.through_rq?.slots) this.lock_records.add(r.a0 >>> 0); }, 'S-LVLOCKON (a frame\'s tracking place)');
    lab.hook(USF.gate_on, (h, r) => this.usf_gate(h, r), 'S-TAKEUSF');
    lab.wrap(OLYQEWR, (prev) => (h, r) => (this.tids && this.task() ? this.send(h, r, prev) : this.s.af?.current() ? this.af_send(h, r, prev) : prev(h, r)), null);
    this.neighbours_install();                                          // round 2 (below)
    this.install_main();
    this.stb_install();                                                 // the strobe (below)
    this.focus_install();                                               // round 3 (below)
    this.cam_install();                                                 // round 4 (below)
    if (this.still) this.still_install();                               // the still states (4.1.33)
  }
  // H-TAKEINIT
  bring_up() {
    const lab = this.lab, T = TAKE_E143, s = this.s;
    this.cam_bring_up();                                // round 4: H-CAMINIT (USTART runs it before TAKE_FUNC's init)
    lab.sim.write(T.ustart2, pack('<I', 1));            // (USTART2's stage word, as its 0x5012abef sets it)
    lab.call(T.init, null, null, null, LIMIT);
    const tid = (a) => { const b = lab.sim.read(a, 2); return b[0] | b[1] << 8; };
    this.tids = { func: tid(T.func.tid), cp: tid(T.cp.tid) };
    for (const [k, t] of Object.entries(this.tids)) {
      const e = lab.nk.entry(t);
      if (e !== T[k].entry || lab.nk.state(t) !== 0x10) throw new TakeError(`H-TAKEINIT: task ${t} has entry ${h8(e)} state ${lab.nk.state(t)}, not a dormant ${h8(T[k].entry)}`);
      lab.lt.allow.add(e);
      const [rc] = lab.nk.svc('act_tsk', { d0: t });
      if (rc !== 0) throw new TakeError(`H-TAKEINIT: act_tsk(${t}) = ${rc}`);
    }
    s.settle('H-TAKEINIT');
    for (const t of Object.values(this.tids)) if ((lab.nk.state(t) & 0xF) !== 4) throw new TakeError(`H-TAKEINIT: task ${t} is not waiting after its start (state ${lab.nk.state(t)})`);
    this.log.push(['init', `TAKE_FUNC task ${this.tids.func}, TAKE_FUNC_CP task ${this.tids.cp} waiting`]);
    this.cam_fe_bring_up();                                             // round 5: H-CAMINIT2 (the cam_fe opt-in)
    this.neighbours_bring_up();                                         // round 2 (below)
    this.cam_exp_bring_up();                                            // round 4: H-EXPINIT (--cpu2 native)
    this.cam_still_bring_up();                                          // H-CAMINIT3 (the cam_fe opt-in)
    this.bring_up_main();
    if (this.native_route) this.mov_bring_up();                         // H-TAKEMOV (the native route)
    this.stb_bring_up();                                                // the strobe (below)
    if (this.still) this.stbseq_bring_up();                             // H-STBSEQ (4.1.33)
    // H-EXIFINIT before TAKE_MAIN's still states: StlRdy2's shot-record fill copies the EXIF template (rec.mjs exif_init)
    if (this.still) s.storage?.rec?.exif_init();
    this.focus_bring_up();                                              // round 3 (below)
    s.af?.bring_up();                                                   // --af native: H-FCSTASKS
  }
  // the request's sender: the caller of the send helper it went through (TAKE's 0x502ce57b and its wrappers, the
  // focus path's 0x506ea965), else the OlyQeWr call's own return
  sender(ra) {
    const T = TAKE_E143;
    let at = disasm(ra);
    if (at === T.send_return) at = this.send_via;
    if (at === NB.imd_send_return) {
      if (this.main_task() && this.imd_from) return this.imd_from;      // round 2: TAKE_MAIN's imd (install_main)
      at = this.imd_caller;                                             // round 2: imd's own post to a native neighbour
    }
    if (at === T.request_imd) return this.callers.get(T.request);
    if (T.helpers[at]) return this.callers.get(T.helpers[at]);
    return at;
  }
  record(rq) {
    if (rq.task === 'TAKE_MAIN' && rq.name === 'TAKE_FOCUS' && rq.command === SERIES.focus) for (const x of this.camapp.takepic_series) x.focus = true;
    rq.dir = 'out';
    this.requests.push(rq);
    if (rq.queue !== null && rq.command !== null) {
      const sent = this.last_sent.get(rq.queue) ?? new Map();
      sent.delete(rq.command); sent.set(rq.command, rq);
      this.last_sent.set(rq.queue, sent);
    }
    this.log.push(['request', `${rq.task}: ${rq.name}${rq.queue === null ? '' : ` (0x${rq.queue.toString(16)})`} ${rq.command !== null ? `command ${rq.command}` : rq.status != null ? `status ${rq.status}` : ''} parameter ${h8(rq.parameter)}${rq.sync ? ' sync' : ''} from ${h8(rq.from)}: ${rq.answer}`]);
  }
  // OlyQeWr from TAKE's tasks (d0 queue, a0 {message, size}): natively to TAKE's own queues, the native modules' and a
  // requester's reply (TAKE's reply function); to S-TAKEREQ's queues recorded (the message dropped) and answered
  // where TAKE waits
  send(h, r, prev) {
    const lab = this.lab, task = this.task();
    const q = r.d0 & 0xFFFF, m = lab.sim.u32(r.a0 >>> 0) >>> 0, n = lab.sim.u32((r.a0 >>> 0) + 4) >>> 0;
    const via = disasm(r.mdr) === TAKE_E143.send_return ? this.send_via : disasm(r.mdr), from = this.sender(r.mdr);
    const w = [0, 1, 2, 3].map((k) => (4 * k < n ? lab.sim.u32(m + 4 * k) >>> 0 : 0));
    if (this.native_route && this.s.opts.mutant !== 'no-takeae' && q === TAKE_AE.queue && (this.s.opts.mutant === 'takeae-500' ? TAKE_AE.commands_4128 : this.still ? TAKE_AE.commands_still : TAKE_AE.commands).has(w[2])) return this.take_ae(h, r, task, w, via, from);   // S-TAKEAE
    if (this.native_route && this.s.opts.mutant !== 'no-takeae' && task === 'TAKE_EXPOSE' && q === TAKE_AE.exp_queue) return this.take_ae_exp(h, r, task, w, via, from);   // S-TAKEAE (EXP)
    if (this.native_route && this.s.af?.takes(q, w, r)) {                          // --af native: FCS_IP's own (afnative.mjs)
      this.record({ task, queue: q, name: FCS_REQ.queues[q].name, command: w[2], parameter: w[3], token: w[1], sync: false, from, via, answer: 'native: FCS_IP (H-FCSTASKS)' });
      return prev(h, r);
    }
    if (this.native_route && FCS_REQ.queues[q] && this.s.opts.mutant !== 'no-fcsreq') return this.fcs_req(h, r, task, q, w, via, from);   // S-FCSREQ
    // S-UHSCAP: TAKE_PROXY's event for a burst's picture, posted after the lab's picture
    if (this.still && task === 'TAKE_PROXY' && q === TAKE_EVENT.queue && w[1] === PROXY_SHOT_EVENT) return this.proxy_shot(h, r, q, w, via, from);
    // S-NDSUM: TAKE_MAIN's own event for Live ND's picture, and the frames' levels before it hands them on
    if (this.still && task === 'TAKE_MAIN' && q === TAKE_EVENT.queue && w[1] === PROXY_SHOT_EVENT && this.camapp.takepic_nd) return this.nd_shot(h, r, q, w, via, from);
    if (this.still && task === 'TAKE_MAIN_CP' && q === TAKE_POST && via === T_REPLY && w[1] === DIGITAL_ND.copied && this.nd_state() === LIVE_ND) return this.nd_copied(h, r, q, w, via, from);
    // (silent Sequential's and Pro Capture's frames: TAKE_PROXY's own requests to TAKE_MAIN, natively, their shots noted)
    if (this.still && task === 'TAKE_PROXY' && q === TAKE_EXEC && PROXY_TAKES.has(w[2])) this.camapp.takepic_frame_note(lab.sim.u32(w[3]) & 0xFFFF);
    // S-TAKEPIC at StlTake (the header's StlTake paragraph): TAKE_MAIN's reply to the take-picture request it took
    // (the request's reply queue and token), taken off; after the step the lab's picture, then this reply
    // (a burst's: command 18's request without High Res Shot: its pictures are recorded at TAKE_PROXY's events, so the
    // reply goes as it is)
    const open = this.still && task === 'TAKE_MAIN' && n === 12 ? this.camapp.takepic_open(q, w[1]) : null;
    if (open?.highres && !this.highres_mode()) this.camapp.takepic_held = null;
    else if (open) {
      const words = [w[0] & 0xFFFF, w[1], w[2]];
      this.record({ task, queue: q, name: this.name(q), command: null, parameter: w[2], token: w[1], status: words[0], sync: false, from, via, answer: 'S-TAKEPIC: TAKE_MAIN\'s reply to the take-picture request, posted after the lab\'s picture' });
      this.hold_post(q, `S-TAKEPIC: the lab's picture, then TAKE_MAIN's reply {${words[0]}, ${h8(words[1])}, ${h8(words[2])}} to queue ${q}`, () => this.camapp.takepic_still_reply(q, words));
      h.finish(r, { d0: 0 });
      return;
    }
    if (this.posts_held.get(q) && this.s.opts.mutant !== 'posts-overtake') return this.post_behind(h, r, task, q, m, n, w, via, from);
    if (this.focus_tid && this.focus_post(h, r, prev, task, q, via, w, from)) return;   // round 3
    if (task === 'TAKE_MAIN' && this.name(q) === 'ISEQ_MAIN') {
      if (this.iseq && this.gnd && (w[0] & 0xFF) === ISEQ_HALF_ND) { if (w[1] === GND.frame) this.gnd_handed(); }
      else if (this.iseq && (w[0] & 0xFF) === ISEQ_PIXSHIFT) this.iseq_watch();
      else this.pixshift_merge(q, w, from);                                      // (throws)
    }
    if (this.face_asked.get(task) === q) { this.face_asked.delete(task); return prev(h, r); }   // face_sync's own post
    if (this.cpu2_asked.get(task) === q) { this.cpu2_asked.delete(task); return prev(h, r); }   // cpu2_sync's own post
    if (this.native.has(q) || this.face_queue(q) || this.cpu2_queue(q, w[2]) || via === T_REPLY || FOCUS_REPLIES.has(via)) {       // natively, recorded (round 3 too)
      if (via === T_REPLY && task === 'TAKE_FUNC') this.s.cpu2?.mvrec?.mode_update();
      const reply = via === T_REPLY || NB.replies.has(via);              // (round 2: TAKE_EXPOSE's own reply too)
      this.record({ task, queue: q, name: this.name(q), command: reply ? null : w[2], parameter: w[3], token: w[1], status: reply ? w[0] & 0xFFFF : null, sync: via === NB.imd_send_return, from, via, answer: reply ? 'native: TAKE\'s reply to the requester' : 'native' });
      return prev(h, r);
    }
    if (q === QID.LENS_EXEC && this.camapp.slens() && this.s.opts.mutant !== 'no-lensexec') return this.lens_exec(h, r, task, w, via, from);   // S-LENS
    if (!TAKE_REQ_QUEUES[q]) throw new TakeError(`${task} sends to ${this.name(q)} (queue 0x${q.toString(16)}) [${w.map(h8).join(' ')}] from ${h8(from)} (via ${h8(via)}): not a queue the probe knows`);
    let answer = 'none: word 0 is 0, nothing waits';
    if (w[0] === CP_POST) {
      const bc = q === BC_EXEC ? (this.s.opts.mutant === 'bc-completion-all' ? 'completion' : BC_COMMANDS[w[2]]) : null;
      if (q === BC_EXEC && !bc) throw new TakeError(`${task} sends BC_EXEC command ${w[2]} [${w.map(h8).join(' ')}] from ${h8(from)}: not a command whose handler was read (BC_COMMANDS)`);
      const then = bc === 'completion' ? lab.sim.u32(w[3] + 4) >>> 0 : null;
      if (then !== null && disasm(then) !== TAKE_E143.bc_callback) throw new TakeError(`BC_EXEC's parameter ${h8(w[3])} holds the callback ${h8(then)}, not TAKE_FUNC_CP's ${h8(TAKE_E143.bc_callback)}`);
      this.pending.push({ what: `{0, 0x${w[1].toString(16)}, 0} -> TAKE_FUNC_CP_POST (${this.name(q)}'s reply)`, run: () => this.reply(CP_POST, [0, w[1], 0]) });
      // (BC's callback by calls: its own frame is add -16,sp ... ret [],16, D; how BC calls it is not read)
      if (then !== null) this.pending.push({ what: `BC's completion ${h8(disasm(then))}`, run: () => this.lab.calls(disasm(then), null, undefined, undefined, LIMIT) });
      answer = `reply {0, token 0x${w[1].toString(16)}, 0} to TAKE_FUNC_CP_POST${then === null ? '' : `, then BC's callback ${h8(disasm(then))}`}`;
    } else if (w[0] === TAKE_POST) {
      answer = this.main_reply(q, w);                                            // (round 2)
    } else if (q === CA53_PWR.queue && w[0] === CA53_PWR.post) {
      const rw = [CA53_PWR.status, w[1], w[3]];
      this.pending.push({ what: `{${rw[0]}, 0x${w[1].toString(16)}, ${h8(w[3])}} -> TAKE_POWER_MANAGER_POST (CA53_POWER_MNG_REQ ${w[2]}'s reply)`, run: () => this.reply(CA53_PWR.post, rw) });
      answer = `reply {${rw[0]}, token 0x${w[1].toString(16)}, ${h8(w[3])}} to TAKE_POWER_MANAGER_POST (SYS_CA53_PWR_MNG's form; no A53)`;
    } else if (w[0] === FUNC_POST) {
      this.pending.push({ what: `{0, 0x${w[1].toString(16)}, 0} -> TAKE_FUNC_POST (${this.name(q)}'s reply)`, run: () => this.reply(FUNC_POST, [0, w[1], 0]) });
      answer = `reply {0, token 0x${w[1].toString(16)}, 0} to TAKE_FUNC_POST`;
    } else if (w[0] !== 0) throw new TakeError(`${task} sends to ${this.name(q)} [${w.map(h8).join(' ')}] with reply queue ${w[0]} from ${h8(from)} (via ${h8(via)}): no reading of what waits there`);
    this.record({ task, queue: q, name: this.name(q), command: w[2], parameter: w[3], token: w[1], sync: false, from, via, answer });
    h.finish(r, { d0: 0 });
  }
  // OlyQeWr from FCS_IP (--af native, afnative.mjs): its request for another pattern of the phase pixels (0x5090cfca ->
  // TAKE_FOCUS's callback 0x509af4c1 -> EXP's API 0x505536be) posts to EXP_MOVIE and waits for its answer (0x505539b6):
  // S-TAKEAE's, as TAKE_EXPOSE's. Any other goes on
  af_send(h, r, prev) {
    const { sim } = this.lab, q = r.d0 & 0xFFFF, m = sim.u32(r.a0 >>> 0) >>> 0;
    if (FCS_REQ.queues[q]?.reader === 'FCS_MOVIE') {
      // FCS_IP's command 0 to FCS_MOVIE as an AF of its own starts (0x5091ce7b -> 0x508c0040 -> 0x508c007b), a legal one
      // (0x5090b67b) with no reply queue, so no reply (0x5090b3bd): S-FCSREQ's too
      const [post, , command] = [0, 1, 2].map((k) => sim.u32(m + 4 * k) >>> 0);
      if (post || command) throw new TakeError(`S-FCSREQ: ${this.s.af.current()} sends FCS_MOVIE_EXEC 0x${command.toString(16)} with the reply queue ${post}: only its command 0 without one was read`);
      this.log.push(['request', 'S-FCSREQ: FCS_IP: FCS_MOVIE_EXEC command 0, no reply asked for']);
      return h.finish(r, { d0: 0 });
    }
    if (q !== TAKE_AE.exp_queue) return prev(h, r);
    return this.take_ae_exp(h, r, this.s.af.current(), [0, 1, 2, 3].map((k) => sim.u32(m + 4 * k) >>> 0), disasm(r.mdr), disasm(r.mdr));
  }
  // S-LENS (LENS_COMMANDS' comment): a request to LENS_EXEC, w its words, not posted; LENS_MAIN's reply after the step
  lens_exec(h, r, task, w, via, from) {
    const what = LENS_COMMANDS[w[2]];
    if (!what || w[0] !== CP_POST) throw new TakeError(`S-LENS: ${task} sends LENS_EXEC command ${w[2]} [${w.map(h8).join(' ')}] from ${h8(from)}: not a camera-on or camera-off for TAKE_FUNC_CP_POST, the only requests read (LENS_COMMANDS)`);
    this.pending.push({ what: `{0, 0x${w[1].toString(16)}, ${h8(w[3])}} -> TAKE_FUNC_CP_POST (LENS_EXEC ${w[2]}'s reply, the ${what}, S-LENS)`, run: () => this.reply(w[0], [0, w[1], w[3]]) });
    this.record({ task, queue: QID.LENS_EXEC, name: 'LENS_EXEC', command: w[2], parameter: w[3], token: w[1], sync: false, from, via, answer: `S-LENS: LENS_MAIN's reply {0, token 0x${w[1].toString(16)}, parameter} to TAKE_FUNC_CP_POST` });
    h.finish(r, { d0: 0 });
  }
  // S-TAKEAE (the native route; the header's paragraph): a post to TAKE_EXPOSE of one of TAKE_AE's commands, w its
  // words, not posted; TAKE_EXPOSE's reply form after the step. A synchronous one (TAKE's imd, its reply queue
  // TAKE_IMDFUNC) is answered the same way: imd waits on that queue
  take_ae(h, r, task, w, via, from) {
    if (!w[0]) throw new TakeError(`S-TAKEAE: ${task} sends TAKE_EXPOSE 0x${w[2].toString(16)} with no reply queue from ${h8(from)}: no reading of what follows`);
    this.pending.push({ what: `{0, 0x${w[1].toString(16)}, ${h8(w[3])}} -> queue ${w[0]} (TAKE_EXPOSE 0x${w[2].toString(16)}'s reply, S-TAKEAE)`, run: () => { this.reply(w[0], [0, w[1], w[3]]); this.ae_answers += 1; } });
    this.record({ task, queue: TAKE_AE.queue, name: 'TAKE_EXPOSE', command: w[2], parameter: w[3], token: w[1], sync: via === NB.imd_send_return, from, via, answer: `S-TAKEAE: TAKE_EXPOSE's reply {0, token, parameter} to queue ${w[0]}` });
    h.finish(r, { d0: 0 });
  }
  // S-TAKEAE (EXP_MOVIE's side): TAKE_EXPOSE's request to EXP_MOVIE, w its words, not posted; EXP_MOVIE's answer
  // {u16 0, 0, 0} to word 0 (EXP_MOVIE_POST) after the step
  take_ae_exp(h, r, task, w, via, from) {
    if (w[0] !== TAKE_AE.exp_post) throw new TakeError(`S-TAKEAE: ${task} sends EXP_MOVIE 0x${w[2].toString(16)} with the reply queue ${w[0]}, not EXP_MOVIE_POST, from ${h8(from)}`);
    const item = { what: `{0, 0, 0} -> EXP_MOVIE_POST (EXP_MOVIE 0x${w[2].toString(16)}'s answer, S-TAKEAE)`, run: () => { this.reply(w[0], [0, 0, 0]); this.ae_answers += 1; } };
    const held = this.ae601 && !this.ae601.answer && w[2] === TAKE_AE.exp_still;   // the 0x601's AE (exp601)
    if (held) { this.ae601.items.push(item); this.ae601.answer = true; } else this.pending.push(item);
    this.record({ task, queue: TAKE_AE.exp_queue, name: 'EXP_MOVIE', command: w[2], parameter: w[3], token: w[1], sync: false, from, via, answer: `S-TAKEAE: EXP_MOVIE's answer {0, 0, 0} to EXP_MOVIE_POST${held ? ' at TAKE_MAIN\'s still end (the 0x601\'s AE)' : ''}` });
    h.finish(r, { d0: 0 });
  }
  // S-FCSREQ (the native route; FCS_REQ's comment): a post to FCS_MOVIE_EXEC or FCS_IP_EXEC from TAKE's tasks, w its
  // words, not posted; after the step, in its reader's order (FCS_AF's comment): a single AF's result and end, then the
  // reply {u16 0, token, parameter} to word 0. The C-AF's following, the command after its first AF, gives its end and
  // reply when the library stops it (fcs_running)
  fcs_req(h, r, task, q, w, via, from) {
    const Q = FCS_REQ.queues[q], what = `${Q.reader} 0x${w[2].toString(16)}`, mutant = this.s.opts.mutant;
    if (w[0] !== Q.post) throw new TakeError(`S-FCSREQ: ${task} sends ${Q.name} 0x${w[2].toString(16)} with the reply queue ${w[0]}, not ${Q.post_name}, from ${h8(from)}: no reading of what waits there`);
    const answers = [{ what: `{0, 0x${w[1].toString(16)}, ${h8(w[3])}} -> ${Q.post_name} (${what}'s reply, S-FCSREQ)`, run: () => { this.reply(w[0], [0, w[1], w[3]]); this.fcs_req_answers += 1; } }];
    const af = FCS_AF.commands.has(w[2]) && mutant !== 'no-fcsresult' && this.fcs_system() === Q.system;
    if (af) {
      const rec = { reader: Q.reader, command: w[2], status: null, armed: null, left: null, ended: false };
      const items = [
        { what: `the AF's result to the AF library's report entry ${h8(FCS_AF.report)} (${what}, S-FCSREQ)`, run: () => this.fcs_report(rec) },
        { what: `the AF's end through ${h8(FCS_AF.end)} (${what}, S-FCSREQ)`, run: () => this.fcs_end(rec, w[3]) },
      ];
      if (mutant === 'fcs-reply-first') answers.push(...items); else answers.unshift(...items);
    }
    const follow = w[2] === FCS_AF.follow && Q.system === 0 && mutant !== 'no-fcsresult' && mutant !== 'caf-noend';
    if (follow) {
      if (this.fcs_loop) throw new TakeError(`S-FCSREQ: ${what} while the one before still runs`);
      const rec = { reader: Q.reader, command: w[2], flags: null, ended: false };
      answers.unshift({ what: `the AF's end through ${h8(FCS_AF.end)} (${what}, S-FCSREQ)`, run: () => { this.fcs_call(FCS_AF.end, { a0: this.lab.sim.u32(w[3] + FCS_AF.end_at) >>> 0 }); rec.ended = true; } });
      this.fcs_loop = { q, what, rec, answers: answers.splice(0) };
    }
    // (the task reads its next request when the C-AF's loop has left)
    const behind = this.fcs_loop?.q === q;
    if (behind) this.fcs_loop.answers.push(...answers); else this.pending.push(...answers);
    this.record({ task, queue: q, name: Q.name, command: w[2], parameter: w[3], token: w[1], sync: false, from, via, answer: `S-FCSREQ: ${af ? 'the AF\'s result and end, then ' : follow ? 'the AF\'s end, then ' : ''}${Q.reader}'s reply {0, token, parameter} to ${Q.post_name}${behind ? ', when the library stops the C-AF' : ''}` });
    h.finish(r, { d0: 0 });
  }
  // the C-AF's loop in FCS_IP: it follows the subject until one of the library's stop flags stands (FCS_AF.stops: S2's
  // stop before the picture, S1's release), then gives the end and the reply; asked before each of the pump's items
  fcs_running() {
    const loop = this.fcs_loop;
    if (!loop) return;
    const set = FCS_AF.stops.filter((w) => this.lab.sim.read(w, 1)[0] !== 0);
    if (!set.length) return;
    this.fcs_loop = null;
    loop.rec.flags = set;
    this.fcs_follows.push(loop.rec);
    this.log.push(['fcsresult', `${loop.what}'s loop leaves: the library's stop flag ${set.map(h8).join(', ')}`]);
    this.pending.push(...loop.answers);
  }
  // the AF library's system for the running command: 1 FCS_MOVIE's (contrast), 0 FCS_IP's (phase detection), whose
  // result callback 0x50988ab0 has set before the posts (0x508c306d); of a command posted to both that one reports (D)
  fcs_system() { return this.lab.sim.read(FCS_AF.system_word, 1)[0]; }
  // TAKE_FOCUS's armed result and end relays (TAKE_MAIN's tokens 2 and 3), for the record
  fcs_armed() {
    const sim = this.lab.sim, ctx = sim.u32(FCS_RESULT.ctx) >>> 0;
    return { result: sim.u32(ctx + FCS_RESULT.result_at) >>> 0, end: sim.u32(ctx + FCS_RESULT.end_at) >>> 0 };
  }
  // a call of the AF library as FCS_MOVIE's task makes it, on the lab task. The result callback may wait up to 30 ms on
  // TAKE_FOCUS's flag (0x509adeb3, bit 2: with the shutter down and release priority, whether the release goes ahead),
  // while the other tasks run: at an idle point with a task in a timed wait, lab time runs to the next event
  fcs_call(fn, regs) {
    const lab = this.lab, lt = lab.lt, idlePrev = lt.on_idle, deadline = lab.lab_time() + FCS_AF.wait_ms * 1e6;
    lt.on_idle = (x) => {
      const p = idlePrev ? idlePrev(x) : false;
      if (p !== false || !lab.nk.timed_waiters().length) return p;
      if (lab.lab_time() >= deadline) throw new TakeError(`S-FCSREQ: ${h8(fn)} had not returned after ${FCS_AF.wait_ms} ms of lab time; tasks ${JSON.stringify([...lab.task_states()])}`);
      lab.run_to_event(deadline);
      return 'again';
    };
    try { return lab.call(fn, regs, null, null, LIMIT); } finally { lt.on_idle = idlePrev; }
  }
  // the library's area, by its own getter: what its AF is aimed at (its first byte the kind; face.mjs aim)
  fcs_area() { return this.native_route ? this.lab.call(FCS_AF.area, null, null, null, LIMIT).a0 >>> 0 : 0; }
  // the result: the record {u16 status, u8 3 (told at once), u16 0, u32 0, the library's area} to the report entry
  fcs_report(rec) {
    const lab = this.lab, area = this.fcs_area();
    if (this.s.af && rec.command !== FCS_AF.preset) this.s.scene_focus?.();               // --af native: S1 has left the scene's focus to the result
    rec.status = rec.command === FCS_AF.preset || this.camapp.focus_ok() ? 0 : FCS_AF.not_in_focus;
    rec.t_ns = lab.lab_time();
    rec.armed = this.fcs_armed();
    this.fcs_results.push(rec);
    this.camapp.af_native(rec.status === 0);
    // an AF the AFL button asks (TAKE_FOCUS's LOCK_START, 0x100; docs/hle-gaps/4.7.md 4.7.70): S-SCENE focuses with the
    // result, as at S1, whose focus is the key's (play.mjs scene_key). The mutant no-aflfocus leaves the scene as it is
    const asked = this.requests.findLast((q) => q.dir === 'in' && q.task === 'TAKE_FOCUS');
    if (asked?.command === LOCK_START && this.s.opts.mutant !== 'no-aflfocus') this.s.scene_focus?.();
    this.fcs_call(FCS_AF.report, { a0: lab.alloc(pack('<HBBHHII', rec.status, this.s.opts.mutant === 'fcs-untold' ? 0 : FCS_AF.told, 0, 0, 0, 0, area), 4) });
    this.log.push(['fcsresult', `${rec.reader} 0x${rec.command.toString(16)}'s result ${rec.status} to ${h8(FCS_AF.report)}`]);
  }
  // the end: the context's end callback, unless the library's abort flag stands (0x5090c1d9..0x5090c245)
  fcs_end(rec, ctx) {
    const lab = this.lab;
    if ((lab.call(FCS_AF.aborted, null, null, null, LIMIT).d0 & 0xFFFF) !== 1) {
      this.fcs_call(FCS_AF.end, { a0: lab.sim.u32(ctx + FCS_AF.end_at) >>> 0 });
      rec.ended = true;
    }
    rec.left = this.fcs_armed();
    this.log.push(['fcsresult', `${rec.reader} 0x${rec.command.toString(16)}'s end${rec.ended ? '' : ': aborted, not given'}; relays left ${h8(rec.left.result)} ${h8(rec.left.end)}`]);
  }
  // S-TAKEAE (EXP's frame-synchronous evaluation, TAKE_AE.exp_frame): from TAKE_EXPOSE's task on the native route not
  // run; it returns 0, and EXP's API posts the request to EXP_MOVIE instead (0x50553805..0x5055380e), which take_ae_exp
  // answers; from any other task, or off the route, natively
  take_ae_frame(h, r) {
    const task = this.tids ? this.task() : null;
    if (!this.native_route || this.s.opts.mutant === 'no-takeae' || task !== 'TAKE_EXPOSE') return this.lab.passthrough(r);
    const a = r.a0 >>> 0, b = this.lab.sim.read(a + 24, 2), kind = b[0] | b[1] << 8;
    this.ae_frames += 1;
    this.record({ task, queue: null, name: 'EXP frame evaluation', command: kind, parameter: a, token: null, sync: true, from: disasm(r.mdr), via: `EXP ${h8(TAKE_AE.exp_frame)}`, answer: 'S-TAKEAE: not run, 0 (EXP\'s API posts the request to EXP_MOVIE)' });
    h.finish(r, { d0: 0 });
  }
  // S-TAKEAE (EXP's frame path, TAKE_AE.exp_frame_wait): TAKE_EXPOSE about to wait on EXP_MOVIE_POST for EXP_MOVIE's
  // frame loop's answer to the request EXP's API queued without a post (0x505539bc..0x50553a97); EXP_MOVIE's answer
  // {u16 0, 0, 0} there after the step
  take_ae_wait(r) {
    const task = this.tids ? this.task() : null;
    if (!this.native_route || this.s.opts.mutant === 'no-takeae' || task !== 'TAKE_EXPOSE') return;
    const a = r.a3 >>> 0, b = this.lab.sim.read(a + 24, 2), kind = b[0] | b[1] << 8;
    this.pending.push({ what: `{0, 0, 0} -> EXP_MOVIE_POST (EXP_MOVIE's frame-loop answer to 0x${kind.toString(16)}, S-TAKEAE)`, run: () => { this.reply(TAKE_AE.exp_post, [0, 0, 0]); this.ae_answers += 1; } });
    this.record({ task, queue: TAKE_AE.exp_post, name: 'EXP_MOVIE_POST', command: kind, parameter: a, token: null, sync: true, from: TAKE_AE.exp_frame_wait, via: 'EXP 0x505539bc', answer: 'S-TAKEAE: EXP_MOVIE\'s frame-loop answer {0, 0, 0} to EXP_MOVIE_POST' });
  }
  // EXP's wait on a flag for the frame loop (CAM_E143.exp.frame_wait, 0x50585dc2: d0 the flag id, d1 the bits): from
  // EXP_MOVIE's task, or off the native route, natively (recorded, as cam_install observed it before 4.1.31); from
  // TAKE_EXPOSE's task on the native route (EXP's API kinds 0x505, 0x506 and 0x510 hand EXP_MOVIE's frame loop the
  // request through the word 0x62abd76c and wait on the flag (0x60042fa0) bit 1 for it, 0x50590069..0x50590080)
  // S-TAKEAE: not waited, as if the frame loop had taken the request (I)
  exp_flag_wait(h, r) {
    const task = this.tids ? this.task() : null;
    const w = { flag: r.d0 & 0xFFFF, bits: r.d1 >>> 0, from: disasm(r.mdr) };
    if (!this.native_route || this.s.opts.mutant === 'no-takeae' || task !== 'TAKE_EXPOSE') {
      this.cam.waits.push(w);
      this.log.push(['cam', `EXP_MOVIE waits on flag ${w.flag} for ${h8(w.bits)} (from ${h8(w.from)})`]);
      return this.lab.passthrough(r);
    }
    this.ae_frames += 1;
    this.record({ task, queue: null, name: 'EXP frame-loop wait', command: w.bits, parameter: w.flag, token: null, sync: true, from: w.from, via: `EXP ${h8(CAM_E143.exp.frame_wait)}`, answer: 'S-TAKEAE: not waited' });
    h.finish(r, { d0: 0 });
  }
  // the AF result callback's wait for the AE (0x50592077, its one call 0x509adf36: with S2 down before the AF ended):
  // up to 1 s on (0x60042fa4) bit 1, which the callback 0x5059799a of EXP's request 0x50d sets with the AE's result (D;
  // a timeout logs 0x0e001f05 and returns 1). The lab does not run EXP's per-frame AE. S-TAKEAE: not waited, 0, as the
  // settled AE its other answers stand for (I)
  ae_lock_wait(h, r) {
    if (!this.native_route || this.s.opts.mutant === 'no-takeae') return this.lab.passthrough(r);
    this.ae_frames += 1;
    this.log.push(['takeae', 'the AF result callback\'s wait for the AE: not waited, 0']);
    h.finish(r, { d0: 0 });
  }
  // S-THRREADY (the native route; THR_READY's comment): TAKE_FUNC_CP (command 85) or TAKE_FUNC (command 25's through
  // start in movie mode, command 80's mode update at REC's prepare at P) is about to wait on TAKE_FUNC_CP's flag for
  // THR_READY.bit with TAKE's through running; where the through request's frame path has not run (its history word 0)
  // and has not set the bit for this through (the guard byte 0), after the step the firmware's own setter natively and
  // its guard store, as 0x506ddf22..0x506ddf2b make them
  // (S-THRSRC's frames set it; under auto those of an earlier through may have left the history word, and with no frame
  // of this one the byte is 0)
  thr_ready(waiter, site) {
    const lab = this.lab, T = THR_READY;
    if (!this.native_route || this.thr_frames || this.s.opts.mutant === 'no-thrready' || this.task() !== waiter) return;
    if (waiter === 'TAKE_FUNC' && site === T.wait && this.s.opts.mutant === 'thrready-cp-only') return;
    const guard = lab.sim.read(T.guard, 1)[0], hist = lab.sim.u32(T.history) >>> 0;
    if (!this.through_rq || guard !== 0 || (hist !== 0 && !this.thr_run.frames)) { this.log.push(['thrready', `${waiter} waits for ${h8(T.bit)}: not answered (through ${!!this.through_rq}, guard ${guard}, history ${h8(hist)})`]); return; }
    this.pending.push({ what: `S-THRREADY: ${h8(T.setter)} sets TAKE_FUNC_CP's flag bit ${h8(T.bit)} (${waiter} waits)`, run: () => {
      lab.call(T.setter, null, null, null, LIMIT);
      lab.sim.write(T.guard, pack('<B', 1));
      this.thr_ready_sets += 1;
    } });
    this.record({ task: waiter, queue: null, name: 'through frame-path flag', command: T.bit, parameter: lab.sim.read(T.ready, 1)[0], token: null, sync: true, from: site, via: 'flag (0x600431a0)', answer: 'S-THRREADY: the setter 0x5039f1bb after the step' });
  }
  // S-THRFRAME (the still states; THR_FRAME's comment): TAKE waits for one of the three things the through's first frame
  // does (k 'shown': TAKE_MAIN in ContWait; 'idle': TAKE_FUNC 83 behind its through stop; 'seen': TAKE_FUNC 84 behind
  // its through start): where its byte reads as before that frame, after the step what the frame does to it
  thr_frame(k) {
    const lab = this.lab, F = THR_FRAME[k];
    if (this.thr_frames && k !== 'seen') return;                                    // (S-THRSRC's frames do it)
    if (!this.tids || this.task() !== F.task || this.thr_frame_due || lab.sim.read(F.at, 1)[0] !== F.before || this.s.opts.mutant === `no-thrframe-${k}`) return;
    if (k !== 'idle' && !this.through_rq) { this.log.push(['thrframe', `${F.task} polls ${h8(F.at)} with no through request open: not answered`]); return; }
    this.thr_frame_due = true;
    this.pending.push({ what: `S-THRFRAME: ${F.what}`, run: () => {
      this.thr_frame_due = false;
      if (k === 'idle') lab.call(F.give, { a0: lab.call(F.take, null, null, null, LIMIT).a0 }, null, null, LIMIT);
      else { if (F.set) lab.call(F.set, null, null, null, LIMIT); lab.sim.write(F.at, pack('<B', 1 - F.before)); }
      if (lab.sim.read(F.at, 1)[0] === F.before) throw new TakeError(`S-THRFRAME: ${h8(F.at)} still reads ${F.before} after ${F.what}: TAKE_MOV holds a through frame's record`);
      this.thr_frame_sets.push({ k, t_ns: lab.lab_time() });
    } });
    this.record({ task: F.task, queue: null, name: 'through frame byte', command: null, parameter: F.at, token: null, sync: true, from: F.read, via: `the byte ${h8(F.at)}`, answer: `S-THRFRAME: ${F.what}, after the step` });
  }
  // a synchronous request from TAKE: recorded, status 0
  sync_request(h, r, path) {
    const task = this.tids ? this.task() : null;
    if (!task) throw new TakeError(`TAKE's synchronous request ${path} from ${where(r.mdr)} outside TAKE's tasks`);
    const q = r.d0 & 0xFFFF;
    if (path === 'TAKE_FUNC_IMDFUNC' && this.nb_queues.has(q)) return this.neighbour_sync(h, r);   // round 2
    // (4.1.28) TAKE_FUNC's synchronous request to TAKE_FUNC_CP, whose task runs: natively, as to a native neighbour
    // (TAKE_FUNC 31 at REC's stop, through the request API 0x506d9854, X)
    if (path === 'TAKE_FUNC_IMDFUNC' && q === QID.TAKE_FUNC_CP && task === 'TAKE_FUNC') return this.neighbour_sync(h, r);
    if (this.face_queue(q)) return this.face_sync(h, r, task, path, q);                            // H-CPU3FACE
    // (4.4.18) Pixel Mapping's request to LENS_EXEC, command 6 (E143 0x503a882b), with the native lens: natively, LENS_MAIN
    // answers it
    if (q === QID.LENS_EXEC && this.native.has(q) && task === 'TAKE_FUNC') return this.neighbour_sync(h, r);
    if (this.cpu2_queue(q, r.d1 >>> 0)) return this.cpu2_sync(h, r, task, path, q);                           // H-CPU2TASKS
    if (this.focus_tid && q === FOCUS_E143.queue) return this.focus_sync(h, r, task, path);       // round 3
    if (q === BC_EXEC && this.native.has(q)) {                                                    // BC_MAIN replies
      this.record({ task, queue: q, name: this.name(q), command: r.d1 >>> 0, parameter: r.a0 >>> 0, token: null, sync: true, from: this.sender(r.mdr), via: path, answer: 'native' });
      return this.neighbour_sync(h, r);
    }
    if (q === this.s.scene_light?.queue) return this.lab.passthrough(r);                          // H-IMGPRECON: TAKE_FUNC_CP's store (send records it)
    if (this.native.has(q)) throw new TakeError(`${task}'s synchronous request to its own or a native queue ${q} from ${where(r.mdr)}: not read`);
    if (!TAKE_REQ_QUEUES[q]) throw new TakeError(`${task} asks ${this.name(q)} (queue 0x${q.toString(16)}) command ${r.d1 >>> 0} synchronously from ${h8(this.sender(r.mdr))} (${path}): not a queue the probe knows`);
    this.record({ task, queue: q, name: this.name(q), command: r.d1 >>> 0, parameter: r.a0 >>> 0, token: null, sync: true, from: this.sender(r.mdr), via: path, answer: 'status 0' });
    h.finish(r, { d0: 0 });
  }
  // H-CPU3FACE (face.mjs, docs/hle-gaps/4.6.md 4.6.30): the name of a queue of core 3's face tasks where they run
  face_queue(q) { return this.s.cpu3?.face?.queues.get(q) ?? null; }
  // a synchronous request to one of them, natively: recorded once, here, where its sender is known; the kernel's
  // synchronous send that TAKE_FUNC's own (0x502ce86d) makes of it comes here too, and the kernel's post of it to send:
  // neither is recorded
  face_sync(h, r, task, path, q) {
    if (path !== 'TAKE_FUNC_IMDFUNC' && this.face_asked.get(task) === q) return this.lab.passthrough(r);
    this.record({ task, queue: q, name: this.face_queue(q), command: r.d1 >>> 0, parameter: r.a0 >>> 0, token: null, sync: true, from: this.sender(r.mdr), via: path, answer: 'native' });
    this.face_asked.set(task, q);
    return this.lab.passthrough(r);
  }
  // H-CPU2TASKS (cpu2.mjs take_route, docs/hle-gaps/4.6.md 4.6.32): the name of a queue of TAKE's whose task answers on
  // core 2 (WB_MOV; with --mvr native MVR_MAIN, for the commands mvrec.mjs lets through), else null
  cpu2_queue(q, command) { return this.s.cpu2?.take_queues.get(q) ?? (this.s.cpu2?.mvrec?.takes(q, command) ? 'MVR_MAIN' : null); }
  // a synchronous request to one, natively, the status the task's own: recorded once, here, where its sender is known.
  // The kernel's sends that TAKE_FUNC's own request makes of it come here again, and the kernel's post to send: neither
  // is recorded
  cpu2_sync(h, r, task, path, q) {
    if (path !== 'TAKE_FUNC_IMDFUNC' && this.cpu2_asked.get(task) === q) return this.lab.passthrough(r);
    this.record({ task, queue: q, name: this.cpu2_queue(q, r.d1 >>> 0), command: r.d1 >>> 0, parameter: r.a0 >>> 0, token: null, sync: true, from: this.sender(r.mdr), via: path, answer: 'native' });
    this.cpu2_asked.set(task, q);
    return this.lab.passthrough(r);
  }
  // after the step (CamApp.pump): the answers TAKE waits for, each followed by a settle
  deliver() {
    const a = this.pending.shift();
    this.bc_due = [];                                    // (take_bc's command 23, asked by a capture slot this item calls)
    try { a.run(); for (const run of this.bc_due) run(); } finally { this.bc_due = null; }
    this.log.push(['answer', a.what]);
    this.s.settle(`S-TAKEREQ ${a.what}`);
    a.then?.();                                          // (S-TAKEPIC's next event, still_events)
  }
  // a reply {u16 status, token, word} to one of TAKE's reply queues
  reply(queue, words, high = 0) {                        // (high: the u16 beside the status, mvrec.mjs's note 1)
    const lab = this.lab;
    const payload = lab.alloc(pack('<HHII', words[0], high, words[1], words[2]), 4);
    const desc = lab.alloc(pack('<II', payload, 12), 4);
    const rc = lab.call(OLYQEWR, { d0: queue, d1: 0xFFFFFFFF, a0: desc }, null, null, LIMIT).d0;
    if (rc !== 0) throw new TakeError(`S-TAKEREQ: the reply to queue ${queue} = ${rc}`);
  }
  // S-UHSCAP: TAKE_PROXY's event {u16 0, PROXY_SHOT_EVENT, shot} to the application (q, w its words) for a picture of a
  // burst: after the step the lab's picture of that shot, then the event as the task built it
  proxy_shot(h, r, q, w, via, from, task = 'TAKE_PROXY', picture = (shot) => this.camapp.takepic_burst_picture(shot)) {
    const shot = w[2] >>> 0, of = task === 'TAKE_PROXY' ? 'S-UHSCAP' : this.camapp.takepic_nd.of.sum;
    this.record({ task, queue: q, name: this.name(q), command: null, event: w[1], parameter: shot, token: null, status: w[0] & 0xFFFF, sync: false, from, via, answer: `${of}: ${task}'s event ${h8(w[1])} for the shot ${shot} after the lab's picture` });
    this.hold_post(q, `${of}: the lab's picture of the shot ${shot}, then ${task}'s event ${h8(w[1])}`, () => { picture(shot); this.reply(q, [w[0] & 0xFFFF, w[1], shot]); });
    h.finish(r, { d0: 0 });
  }
  // S-NDSUM, S-GNDSUM: the same event of TAKE_MAIN's, for the picture of Live ND's frames (state 33, D) or Live GND's (37)
  nd_shot(h, r, q, w, via, from) { this.proxy_shot(h, r, q, w, via, from, 'TAKE_MAIN', (shot) => this.camapp.takepic_nd_picture(shot)); }
  // a post to queue q held for the lab's picture (S-TAKEPIC, S-UHSCAP), made by run after the step
  hold_post(q, what, run) {
    this.posts_held.set(q, (this.posts_held.get(q) ?? 0) + 1);
    this.pending.push({ what, run: () => { try { run(); } finally { this.posts_held.set(q, this.posts_held.get(q) - 1); } } });
  }
  // The posts that TAKE's tasks make to a queue after one held for the lab's picture stay behind it, as they are behind
  // it in the queue on the camera. StlEnd2 posts the take-complete event 0x04080033 (0x503b41f6) in the same run as the
  // last frame's reply where S2 went up in StlTake: ahead of that reply, the event had the application end the series
  // without its record request (REC_EXEC_MAIN 16) for the frame (X; docs/hle-gaps/4.6.md 4.6.29; the mutant posts-overtake)
  post_behind(h, r, task, q, m, n, w, via, from) {
    const lab = this.lab, bytes = lab.sim.read(m, n), reply = via === T_REPLY;
    if (n > 16) throw new TakeError(`${task} posts ${n} bytes to ${this.name(q)} from ${h8(from)} behind a reply held for the lab's picture: not a message of a form read`);
    this.record({ task, queue: q, name: this.name(q), command: null, event: reply ? null : w[1], parameter: w[2], token: reply ? w[1] : null, status: reply ? w[0] & 0xFFFF : null, sync: false, from, via, answer: 'as posted, behind a post held for the lab\'s picture' });
    this.hold_post(q, `${task}'s post [${w.map(h8).join(' ')}] to queue ${q}, behind the one held for the lab's picture`, () => {
      const desc = lab.alloc(pack('<II', lab.alloc(bytes, 4), n), 4), rc = lab.call(OLYQEWR, { d0: q, d1: 0xFFFFFFFF, a0: desc }, null, null, LIMIT).d0;
      if (rc !== 0) throw new TakeError(`S-TAKEREQ: ${task}'s post to queue ${q} = ${rc}`);
      if (!reply && w[1] === TAKE_COMPLETE) this.camapp.stack_complete();
    });
    h.finish(r, { d0: 0 });
  }
  // LIVE_ND in TAKE_MAIN's state DigitalNd, LIVE_GND in DigitalGnd, else null
  nd_state() { const b = this.lab.sim.read(TAKE_MAIN_E143.state, 2), n = b[0] | b[1] << 8; return n === STILL_DIGITAL_ND ? LIVE_ND : this.gnd && n === this.gnd.state ? LIVE_GND : null; }
  // S-NDSUM: TAKE_MAIN_CP's reply {status, token, parameter} (w) to TAKE_MAIN for a frame of Live ND: after the step the
  // levels in the shot's record, then the reply, at which TAKE_MAIN hands the frame on
  nd_copied(h, r, q, w, via, from) {
    const shot = DIGITAL_ND.shot.reduce((at, k) => this.lab.sim.u32(at + k) >>> 0, w[2]), words = [w[0] & 0xFFFF, w[1], w[2]];
    this.record({ task: 'TAKE_MAIN_CP', queue: q, name: this.name(q), command: null, parameter: w[2], token: w[1], status: words[0], sync: false, from, via, answer: `S-NDSUM: the reply for the shot ${shot}, a frame of Live ND, after its levels` });
    this.hold_post(q, `S-NDSUM: the levels of the shot ${shot}, then TAKE_MAIN_CP's reply {${words.map(h8).join(', ')}}`, () => { this.camapp.takepic_nd_added(shot); this.reply(q, words); });
    h.finish(r, { d0: 0 });
  }
  // S-UHSCAP: whether TAKE_MAIN's still kind is the SH drives' (StlUhs and the states after it)
  uhs_mode() { return this.lab.sim.read(UHS_E143.mode, 1)[0] === UHS_E143.kind; }
  // S-UHSCAP (from cam_request): StlUhs's request 7 (q the request, cb its completion): accepted; its frames come from
  // uhs_tick. Refused where a plane's slot or the completion is missing
  uhs_request(h, r, q, cb) {
    const lab = this.lab, sim = lab.sim, slots = [];
    for (let n = 1; n <= 13; n++) {
      const at = sim.u32(q + 76 + 4 * (n - 1)) >>> 0, mask = sim.u32(q + 128 + 4 * (n - 1)) >>> 0, ev = n << 8;
      if (at && mask) slots.push({ ev, at: disasm(at), mask, packet: UHS_PACKET[ev] ? sim.u32(q + UHS_PACKET[ev]) >>> 0 : null });
    }
    if (this.nd_state()) return this.nd_request(h, r, q, cb, slots);
    if (!cb || !slots.some((s) => s.ev === 0xB00 && s.packet) || slots.some((s) => !UHS_MASKS[s.ev]?.includes(s.mask)) || this.uhs) throw new TakeError(`S-UHSCAP: StlUhs's request 7 at ${h8(q)} has the completion ${h8(cb)} and the slots ${slots.map((s) => `${h8(s.ev)}: ${h8(s.at)} mask ${h8(s.mask)}`).join(', ') || 'none'}${this.uhs ? ', with the last burst still open' : ''}: neither SH1's request nor SH2's, the two read`);
    // Commands 11 and 12 here are the application's base sequence on a Pro Capture drive (X): a write of the drive's
    // setting alone leaves the sequence object as it was; the application changes it (0x50c75f7a) when the Drive button's
    // panel or a menu closes the live view, and Pro Capture's asks with command 18
    const held = this.camapp.takepic_held, more = this.camapp.takepic_series.length;
    if (held && !held.highres) throw new TakeError(`S-UHSCAP: StlUhs's request 7 for TAKE_EXEC ${held.w[2]} and ${more} commands 12: ${BASE_SEQUENCE} (docs/hle-gaps/4.3.md 4.3.78)`);
    const number = this.uhs_number(q, slots);
    const rate = sim.u32((sim.u32(q + 64) >>> 0) + UHS_E143.rate) >>> 0;
    this.uhs = { q, cb, slots: slots.filter((s) => s.packet !== 0 || this.s.opts.mutant === 'uhs-all-slots'), number, frames: 0, next: lab.lab_time() };
    this.record({ task: 'TAKE_MAIN', queue: null, name: 'camera driver request 7 (StlUhs, the burst)', command: 7, parameter: q, token: null, sync: false, from: disasm(r.mdr), via: 'camera driver 0x502a4a46', answer: `S-UHSCAP: accepted (0); a frame each ${UHS_FRAME_NS / 1e6} ms (the packet's rate ${rate} a second) until its stop, then its completion` });
    h.finish(r, { d0: 0 });
  }
  // whether Live ND's readout request q asks for the end of an exposure (0x100's bit 0x20): not after its dark frames
  asked_nd(q) { return (this.lab.sim.u32(q + 128) & 0x20) !== 0 || !this.camapp.takepic_nd?.light; }
  // where the frame's number goes in the driver's result, by the 0xb00 slot's own code (UHS_SLOT)
  uhs_number(q, slots) {
    const sim = this.lab.sim, code = sim.read(runtime(slots.find((s) => s.ev === 0xB00).at) + UHS_SLOT_AT, UHS_SLOT.length);
    if (!UHS_SLOT.every((v, i) => v === null || code[i] === v)) throw new TakeError(`S-UHSCAP: the burst's 0xb00 slot has another form on this body: ${Array.from(code, (b) => b.toString(16).padStart(2, '0')).join(' ')}`);
    return ((sim.u32(q + code[2]) >>> 0) + (code[6] | code[7] << 8) + UHS_E143.number) >>> 0;
  }
  // S-UHSCAP: Live ND's and Live GND's request 7 (DIGITAL_ND; slots as uhs_request reads them), accepted: as many
  // frames as the 0xb00 packet's first halfword says, 1 << step, then the completion (nd_tick). The frames' exposure
  // is the record's that the request's +4 names, as a still's (STILL.exposure)
  nd_request(h, r, q, cb, slots) {
    const of = this.nd_state(), lab = this.lab, sim = lab.sim, x = STILL.exposure, b = slots.find((s) => s.ev === 0xB00)?.packet, n = b ? sim.read(b, 2) : [0, 0], count = n[0] | n[1] << 8;
    const flags = sim.read((sim.u32(q + 64) >>> 0) + DIGITAL_ND.dark_at, 4), want = Object.entries(DIGITAL_ND.slots), form = slots.map((s) => `${h8(s.ev)}: ${h8(s.at)} mask ${h8(s.mask)}`).join(', ');
    const is = (round) => round.every((v, k) => flags[k] === v), dark = of === LIVE_ND && is(DIGITAL_ND.dark) && this.s.opts.mutant !== 'nd-nodark';   // (the mutant: the lab until 4.3.108)
    if (!dark && !is(DIGITAL_ND.light)) throw new TakeError(`S-UHSCAP: ${of.name}: TAKE_MAIN's request 7 at ${h8(q)} takes ${count} frames with the flags ${[...flags].join(' ')} (${form}): ${of === LIVE_ND ? 'neither its exposed frames nor its dark ones (docs/hle-gaps/4.3.md 4.3.108)' : `not its exposed frames, and its dark ones are not modelled (${of.where})`}`);
    if (dark) want[0][1] |= DIGITAL_ND.step;                                       // (0x100's, the first of the table)
    if (!cb || !count || this.uhs || slots.length !== want.length || want.some(([ev, mask]) => !slots.some((s) => s.ev === +ev && s.mask === mask))) throw new TakeError(`S-UHSCAP: ${of.name}: TAKE_MAIN's request 7 at ${h8(q)} asks for ${count} frames with the completion ${h8(cb)} and the slots ${form || 'none'}${this.uhs ? ', with the last burst still open' : ''}: not the one read (${of.where})`);
    const rec = sim.u32(q + x.rec_at) >>> 0, s16 = (at) => { const t = sim.read(rec + at, 2); return ((t[0] | t[1] << 8) << 16) >> 16; }, tv = s16(x.tv);
    if (tv === x.open || tv === x.composite) throw new TakeError(`S-UHSCAP: ${of.name}: TAKE_MAIN's request 7 at ${h8(q)} has the Tv ${tv}: no exposure time`);
    const period = this.nd_period(of, q, tv, s16(DIGITAL_ND.flag));
    const exposure = apexExposure(tv, s16(x.av), s16(x.sv));
    this.camapp.takepic_nd_start(of, count, exposure, period.ns, dark);
    this.uhs = { q, cb, slots, number: this.uhs_number(q, slots), frames: 0, next: lab.lab_time(), nd: { of, count, at: b, period: period.ns, shot: null, handed: 0, dark, rec, ms: Math.round(exposure.shutter_s * 1000), from: lab.lab_time(), steps: 1 } };
    this.record({ task: 'TAKE_MAIN', queue: null, name: `camera driver request 7 (${of.state}, ${of.name})`, command: 7, parameter: q, token: null, sync: false, from: disasm(r.mdr), via: 'camera driver 0x502a4a46', answer: `S-UHSCAP: accepted (0); ${count} ${dark ? 'dark ' : ''}frames, one each ${(period.ns / 1e6).toFixed(3)} ms of the scene (${period.frames} x ${period.lines} lines, the exposure ${(period.exposure_ns / 1e6).toFixed(3)} ms), then its completion` });
    h.finish(r, { d0: 0 });
  }
  // the time from one of Live ND's or Live GND's frames to the next (ndPeriod), from the request q as the driver reads
  // it: the exposure record's Tv and flag, and what else the timing depends on, held to what is read
  nd_period(of, q, tv, flag) {
    const { lab } = this, sim = lab.sim, N = DIGITAL_ND, packet = sim.u32(q + N.packet) >>> 0, mode = sim.u32(q + N.mode) >>> 0, u16 = (at) => { const b = sim.read(at, 2); return b[0] | b[1] << 8; };
    const t = ruleOf(lab.image, 'ndTiming', () => ndTiming(lab.image) ?? null), no = (why) => { throw new TakeError(`S-UHSCAP: ${of.name}: TAKE_MAIN's request 7 at ${h8(q)}: ${why}: how far apart the driver takes the frames is not known (docs/hle-gaps/4.3.md 4.3.101)`); };
    if (!t) no('the driver\'s sensor timing is not found in this firmware');
    const id = mode && sim.u32(mode) >>> 0, rate = u16(packet + N.rate), bits = sim.u32(packet + N.timed[0]) >>> 0, long = sim.read(packet + N.long[0], 1)[0];
    if (id !== t.mode || rate || !(bits & N.timed[1]) || long === N.long[1]) no(`the sensor mode ${id} (want ${t.mode}), the rate ${rate} (want 0), the packet's +4 ${h8(bits)} and +16 ${long}`);
    return ndPeriod(t, tv, flag, (at) => sim.u32(at) >>> 0) ?? no(`the exposure's Tv ${tv} with the flag ${flag}`);
  }
  // Live ND's frames (u the open request): at each frame's end the event 0x100 with the bit 0x2000 first, then its planes'
  // ends, as the driver's sequence calls them (4.3.100, D), and the next frame's starts. The completion follows once
  // TAKE_MAIN has handed the last frame on (I): it asks ISEQ_MAIN for the sum of those handed on, so an earlier one leaves
  // the last out (X, E147, whose TAKE_MAIN_CP runs after TAKE_MAIN: 7 of 8)
  nd_tick(u) {
    const lab = this.lab, n = u.frames, { of, count, at } = u.nd, planes = u.slots.filter((s) => s.ev !== 0x100), left = lab.sim.read(at, 2);
    const event = (s, bit) => this.pending.push({ what: `S-UHSCAP: ${of.name}'s frame ${u.frames} of ${count}: event ${h8(s.ev)} bit ${h8(bit)}: ${h8(s.at)}`, run: () => lab.calls(s.at, { d0: 0, d1: bit, a0: u.q }, undefined, undefined, LIMIT) });
    if ((left[0] | left[1] << 8) !== count) throw new TakeError(`S-UHSCAP: ${of.name}: the number of frames ${count} became ${left[0] | left[1] << 8} after ${n}: TAKE_MAIN's stop of the frames is not modelled (${of.where})`);
    if (n && !u.nd.last && of === LIVE_ND) this.nd_time(u, n);
    if (n && !u.nd.last) {
      event(u.slots.find((s) => s.ev === 0x100), DIGITAL_ND.end);
      for (const s of planes) {
        if (of === LIVE_GND && s.ev === 0x500) this.pending.push({ what: `S-UHSCAP: Live GND's frame ${n}: its black levels in the driver's result`, run: () => this.gnd_frame(u, s) });
        event(s, 2);
      }
    }
    const handed = Math.min(this.camapp.takepic_nd.frames.length, of === LIVE_GND ? u.nd.handed : count);
    if (n === count && handed < count) {
      if ((u.nd.last ??= lab.lab_time() + ND_LAST_NS) < lab.lab_time()) throw new TakeError(`S-UHSCAP: ${of.name}: TAKE_MAIN handed on ${handed} of ${count} frames ${ND_LAST_NS / 1e6} ms after the last one's end`);
    } else if (n === count) {
      this.uhs = null;
      this.pending.push({ what: `S-UHSCAP: ${of.name}'s completion ${h8(disasm(u.cb))}(0, request) after ${n} frames`, run: () => lab.calls(disasm(u.cb), { d0: 0, a0: u.q }, undefined, undefined, LIMIT) });
    } else {
      this.pending.push({ what: `S-UHSCAP: ${of.name}'s frame ${n}'s number`, run: () => { this.camapp.takepic_nd_expose(); lab.sim.write(u.number, pack('<I', n)); } });
      u.frames += 1; this.uhs_frames += 1;
      for (const s of planes) event(s, 1);
      u.next += u.nd.period;                      // (past already where the lab takes longer over a frame: the next one then follows at once)
    }
    this.camapp.pump();
  }
  // S-UHSCAP, S-GNDSUM: a frame of Live GND at the end of its plane 0x500 (s that slot): the sensor's black levels in
  // the driver's result, which TAKE_MAIN's slot copies into the frame's record and TAKE_MAIN gives ISEQ_MAIN with the
  // frame. The frame's shot is noted; a further one's levels are taken now, as TAKE_MAIN frees its shot when it hands
  // the frame on
  gnd_frame(u, s) {
    const sim = this.lab.sim, entry = sim.u32(s.packet + this.gnd.list) >>> 0, record = entry && sim.u32(entry) >>> 0, shot = record && sim.u32(record) >>> 0;
    if (!shot) throw new TakeError(`S-UHSCAP: Live GND: the driver's packet ${h8(s.packet)} has the frame ${h8(entry)} with the record ${h8(record)}: no shot (${LIVE_GND.where})`);
    sim.write(s.packet + this.gnd.black, pack('<IIII', GND.black, GND.black, GND.black, GND.black));
    u.nd.shot = shot;
    if (this.camapp.takepic_nd.frames.length) this.camapp.takepic_nd_added(shot);
  }
  // TAKE_MAIN hands a frame of Live GND to ISEQ_MAIN. After the step the first one's levels (rec.mjs nd_frame): REC's
  // step for the white balance of that frame, which TAKE_MAIN has just asked for (REC_EXEC_MAIN 19), needs the shot's
  // record as TAKE_MAIN filled it on this token, and gives ISEQ_MAIN the gains itself
  gnd_handed() {
    const nd = this.uhs?.nd, shot = nd?.shot;
    if (nd?.of !== LIVE_GND || !shot) throw new TakeError(`Live GND: TAKE_MAIN hands ISEQ_MAIN a frame with no frame of the lab's taken for it (${LIVE_GND.where})`);
    nd.handed += 1;
    if (!this.camapp.takepic_nd.frames.length) this.pending.push({ what: `S-GNDSUM: the levels of Live GND's first frame, the shot ${shot}`, run: () => this.camapp.takepic_nd_added(shot) });
  }
  // S-GNDSUM (from cam_request): ISEQ_PROC's requests of the camera driver for the composed frame (GND): accepted, and
  // the completion with status 0 after the step. The correction of the frame in its place is not made: it takes the
  // shading from the camera's own flash (camera_flash) and the sensor's bad pixels, and the lab's frames have neither
  // (I)
  iseq_cam(h, r) {
    const lab = this.lab, sim = lab.sim, q = r.a0 >>> 0, b = sim.read(q, 2), id = b[0] | b[1] << 8, frame = this.camapp.takepic_nd?.job?.target;
    if (!this.iseq || this.iseq_task() !== 'ISEQ_PROC' || this.camapp.takepic_nd?.of !== LIVE_GND || !(GND.link[id] || id === GND.correct)) return false;
    const cb = sim.u32(q + CAM.callback) >>> 0, block = sim.u32(q + GND.block) >>> 0, kind = id === GND.correct ? sim.u32(block + GND.kind_at) >>> 0 : null, at = kind === null ? null : sim.u32(block + GND.frame_at) >>> 0;
    if (!cb || (kind !== null && (!GND.kinds.includes(kind) || at !== frame))) throw new TakeError(`S-GNDSUM: ISEQ_PROC's camera driver request ${id} at ${h8(q)} has the completion ${h8(cb)}${kind === null ? '' : `, the kind ${h8(kind)} and the frame ${h8(at)}, not the composed one at ${h8(frame ?? 0)}`}: not the request read (${LIVE_GND.where})`);
    this.pending.push({ what: `S-GNDSUM: ISEQ_PROC's camera driver request ${id}: completion ${h8(disasm(cb))}(0, request)`, run: () => lab.calls(disasm(cb), { d0: 0, a0: q }, undefined, undefined, LIMIT) });
    this.record({ task: 'ISEQ_PROC', queue: null, name: `camera driver request ${id} (${GND.link[id] ?? `the composed frame's correction ${h8(kind)}`})`, command: id, parameter: q, token: null, sync: false, from: disasm(r.mdr), via: 'camera driver 0x502a4a46', answer: 'S-GNDSUM: accepted (0), not made, its completion with status 0 after the step' });
    h.finish(r, { d0: 0 });
    return true;
  }
  // The running time of Live ND's rounds where TAKE_MAIN has dark frames taken (docs/hle-gaps/4.3.md 4.3.108): the
  // record's time after n exposed frames, which their end keeps (0x503ab26b, D), then a dark round's own (nd_step); and
  // the readout's black level
  nd_time(u, n) {
    if (!this.lab.sim.read(TAKE_DARK, 1)[0]) return;
    this.black_sums(u.q);
    if (!u.nd.dark) this.nd_running(u, u.nd.ms * n);
  }
  nd_running(u, ms) { this.lab.sim.write(u.nd.rec + STILL.exposure.running, pack('<I', ms)); }
  // a dark round's running time, an event at each STILL_STEP_MS of it, in the middle of a frame too, from which TAKE_MAIN
  // counts the kept time down (0x503aaf49, D). Returns whether one was due
  nd_step(u) {
    const { lab } = this, ms = u.nd.steps * STILL_STEP_MS, slot = u.slots.find((s) => s.ev === 0x100);
    if (!u.nd.dark || lab.lab_time() - u.nd.from < ms * 1e6 || u.nd.last) return false;
    u.nd.steps += 1;
    this.pending.push({ what: `S-UHSCAP: Live ND's dark frames' time ${ms} ms: event 0x100 bit ${h8(DIGITAL_ND.step)}: ${h8(slot.at)}`, run: () => { this.nd_running(u, ms); lab.calls(slot.at, { d0: 0, d1: DIGITAL_ND.step, a0: u.q }, undefined, undefined, LIMIT); } });
    this.camapp.pump();
    return true;
  }
  // STILL.black_sums for the readouts of the request q: the common black level of the lab's Bayer frames
  black_sums(q) {
    const { sim } = this.lab, { ev, taken, form, shift } = STILL.black_sums, packet = sim.u32(q + UHS_PACKET[ev]) >>> 0, code = sim.read(runtime(taken), 4);
    if (form.some((v, i) => code[i] !== v)) throw new TakeError(`S-TAKEPIC: TAKE_MAIN's take of a readout's black level ${h8(taken)} has another form on this body`);
    if (!packet) throw new TakeError(`S-TAKEPIC: TAKE_MAIN's capture request at ${h8(q)} has no packet for the event ${h8(ev)}: the black level of its dark frame has no place`);
    sim.write(packet + (code[2] | code[3] << 8), pack('<IIII', ...Array(4).fill(COMMON_BLACK * 2 ** shift)));
  }
  dark_buffers() { return STILL.dark_buffers; }
  // S-UHSCAP (UHS_AE's comment): the driver's result in an AE plane's packet (s its slot) at the frame's start: the frame
  // EXP's exposure parameters name, no frame left out before it, and the statistics as the driver clears them
  uhs_ae(q, s) {
    const sim = this.lab.sim, code = sim.read(runtime(UHS_AE.code), UHS_AE.form.length);
    if (!UHS_AE.form.every((v, i) => v === null || code[i] === v)) throw new TakeError(`S-UHSCAP: EXP's read of the AE plane's result has another form on this body: ${Array.from(code, (b) => b.toString(16).padStart(2, '0')).join(' ')}`);
    const at = s.packet + (code[1] | code[2] << 8), exposure = sim.u32(q + UHS_AE.exposure[s.ev]) >>> 0, mode = sim.u32(q + UHS_AE.mode) >>> 0;
    const user = exposure && sim.u32(exposure + UHS_AE.user) >>> 0;
    if (!user || !mode) throw new TakeError(`S-UHSCAP: the event ${h8(s.ev)} of the request ${h8(q)} has the exposure parameters ${h8(exposure)} with the pointer ${h8(user)} and the sensor mode at ${h8(mode)}: without them EXP finds no frame to evaluate (docs/hle-gaps/4.3.md 4.3.87)`);
    const r = new Uint8Array(UHS_AE.bytes), rate = sim.read(mode + UHS_AE.rate, 2);
    r.set(sim.read(mode, 4), 0); r.set(pack('<I', user), 8); r.set(rate, 16); r.set(rate, 18);
    sim.write(at, r);
    for (const [o, n] of UHS_AE.sums) sim.write(at + o, new Uint8Array(n));
  }
  // S-UHSCAP (UHS_QUIET): whether the slot's plane has no end in the frame that is open
  uhs_quiet(s) {
    const q = UHS_QUIET[s.ev];
    return !!q && !!s.packet && (this.lab.sim.u32(s.packet + q.at) & q.bit) !== 0 && this.s.opts.mutant !== 'uhs-all-ends';
  }
  // S-UHSCAP (from the application's tick): the burst's next frame where it is due: the open frame's end (bit 2 of each
  // plane's slot, but UHS_QUIET's), SH2's event 0x200, then the next one's number and start (bit 1); after the start that
  // took the stop, the completion alone
  uhs_tick() {
    const u = this.uhs, lab = this.lab;
    if (!u || this.pending.length || (u.nd && this.nd_step(u)) || lab.lab_time() < u.next) return;
    if (u.nd) return this.nd_tick(u);
    if (lab.sim.read(UHS_E143.stopped, 1)[0]) {
      this.uhs = null;
      this.pending.push({ what: `S-UHSCAP: the burst's completion ${h8(disasm(u.cb))}(0, request) after ${u.frames} frames`, run: () => lab.calls(disasm(u.cb), { d0: 0, a0: u.q }, undefined, undefined, LIMIT) });
    } else {
      const n = u.frames, before = u.slots.filter((s) => s.ev === 0x200), planes = u.slots.filter((s) => s.ev !== 0x200);
      const slots = (bit, of = planes) => { for (const s of of) this.pending.push({ what: `S-UHSCAP: frame ${bit === 1 ? n : n - 1}'s event ${h8(s.ev)} bit ${bit}: ${h8(s.at)}`, run: () => { if (bit === 2 && this.uhs_quiet(s)) this.uhs_quiets += 1; else lab.calls(s.at, { d0: 0, d1: bit, a0: u.q }, undefined, undefined, LIMIT); } }); };
      if (n) slots(2);
      slots(1, before);
      this.pending.push({ what: `S-UHSCAP: frame ${n}'s number`, run: () => lab.sim.write(u.number, pack('<I', n)) });
      for (const s of planes) if (UHS_AE.exposure[s.ev] && this.s.opts.mutant !== 'no-uhsae') this.pending.push({ what: `S-UHSCAP: frame ${n}'s AE result for the event ${h8(s.ev)}`, run: () => this.uhs_ae(u.q, s) });
      slots(1);
      const b = planes.find((s) => s.ev === 0xB00);
      if (b.mask & 0x60) this.pending.push({ what: `S-UHSCAP: frame ${n}'s 0xb00 packet`, run: () => {
        const v = lab.sim.u32(b.packet + UHS_BLOCKS.at) >>> 0;
        if (v & UHS_BLOCKS.bits) throw new TakeError(`S-UHSCAP: frame ${n}'s 0xb00 packet ${h8(b.packet)} has +4 ${h8(v)}: it asks for the driver's events 0x20 or 0x40, which the lab does not send (docs/hle-gaps/4.3.md 4.3.78)`);
      } });
      u.frames += 1; this.uhs_frames += 1;
      u.next = lab.lab_time() + UHS_FRAME_NS;
    }
    this.camapp.pump();
  }
  // S-STBCAM (from cam_request; docs/hle-gaps/4.7.md 4.7.68): a frame of the flash's metering, the camera driver's request
  // 7 of STB_SEQ (E143 0x501aef5f; q the request): accepted; after the step its event-0x100 slot, where it has one, then
  // the frame's brightness in the buffer the request names, and its completion. STB_SEQ's other requests go on natively
  // as before. True when it took the request
  stb_frame(h, r) {
    const lab = this.lab, sim = lab.sim, q = r.a0 >>> 0, F = STB_FRAME, u32 = (a) => sim.u32(a) >>> 0, u16 = (a) => u32(a) & 0xFFFF, s16 = (a) => u16(a) << 16 >> 16;
    if (this.stbseq_tid === null || u16(q) !== 7 || lab.lt.current() !== lab.nk.tcb(this.stbseq_tid)) return false;
    const no = (why) => { throw new TakeError(`S-STBCAM: STB_SEQ's request 7 at ${h8(q)} from ${where(r.mdr)}: ${why}`); };
    const cb = u32(q + CAM.callback), middle = u32(q + 76), mask = u32(q + 128), set = u32(q + F.exposure), ae = u32(q + F.ae), strobe = u32(q + F.strobe) !== 0;
    if (!cb || !set || !ae || mask !== F.mask) no(`completion ${h8(cb)}, exposure ${h8(set)}, brightness ${h8(ae)}, mask ${h8(mask)}: not a metering frame with a brightness result, the form that was read`);
    // the frame's block, in the metering's record: record + 36 + 100 x its number; the record's first word is the
    // sequence's block, which holds the size of a cell of the frame
    const block = u32(q + F.block), number = u16(block - 4), record = u32(block - 16), info = u32(record), out = u32(block + 44);
    if (block !== record + 36 + 100 * number || !out) no(`its block ${h8(block)} (number ${number}, record ${h8(record)}, result ${h8(out)}) is not the metering record's`);
    const cell = [u16(info + 38), u16(info + 36)], shift = sim.read(ae + (this.stb_shift_at ??= shiftPlace(lab.image)), 1)[0];
    if (cell.some((n) => n < 8 || n > METER_SENSOR[0] / F.cells) || shift < 1 || shift > 16) no(`cells of ${cell.join(' x ')} pixels, shifted by ${shift}`);
    const exposure = apexExposure(s16(set + 6), s16(set + 10), s16(set + 8));
    if (middle) this.pending.push({ what: `S-STBCAM: the metering frame ${number}'s event 0x100: ${h8(disasm(middle))}`, run: () => lab.calls(disasm(middle), { d0: 0, d1: mask, a0: q }, undefined, undefined, LIMIT) });
    this.pending.push({ what: `S-STBCAM: the metering frame ${number}'s brightness, then its completion ${h8(disasm(cb))}(0, request)`, run: () => {
      const flash = strobe ? this.shoe.preflash() : null;
      if (strobe && !flash) throw new TakeError(`S-STBCAM: the metering frame ${number} has the strobe on and no light command came for it over the shoe: only a flash there gives light`);
      sim.write(out + F.result, this.stb_brightness(exposure, flash, cell, shift));
      this.stb_frames = [...this.stb_frames.slice(-31), { number, flash, ...exposure }];
      lab.calls(disasm(cb), { d0: 0, a0: q }, undefined, undefined, LIMIT);
    } });
    this.record({ task: 'STB_SEQ', queue: null, name: `camera driver request 7 (the flash's metering, frame ${number}${strobe ? ', the pre-flash' : ''})`, command: 7, parameter: null, token: null, sync: false, from: disasm(r.mdr), via: 'camera driver 0x502a4a46', answer: `S-STBCAM: accepted (0), the frame's brightness from S-SCENE, then its completion ${h8(disasm(cb))} with status 0` });
    h.finish(r, { d0: 0 });
    return true;
  }
  // A frame's brightness (A-STBCAM-1): 18 x 18 cells as the AE unit's result has them, the word +0 of each the linear sum
  // of a cell's Y (the firmware's reader 0x501aacee, D): the metering's target 627 of 4095 for mid-grey, times a quarter
  // of the cell's pixels, shifted (the firmware's own target, 0x501ad9be..0x501ad9ea, D). Without the live view it is dark
  stb_brightness(exposure, flash, cell, shift) {
    const s = this.s, F = STB_FRAME, rows = new Uint8Array(F.row * F.cells), dv = new DataView(rows.buffer);
    if (!s.scene?.liveview) return rows;
    const scene = { ...s.scene, exposure: { ...s.scene.exposure, mode: 'auto', camera: exposure }, ...(flash && { flash }) }, [w, h] = s.lv_frame();
    const field = [cell[0] * F.binned * F.cells / METER_SENSOR[0], cell[1] * F.binned * F.cells / METER_SENSOR[1]], k = exposureOf(scene).exposure;
    const light = sceneLight(scene, this.lab.lab_time() / 1e9, h / w, { cols: F.cells, rows: F.cells, field, spot: F.spot });
    light.cells.forEach((l, i) => dv.setUint32(F.row * Math.floor(i / F.cells) + F.cell * (i % F.cells),
      Math.floor(Math.min(METER_FULL, METER_TARGET * l * k) * cell[0] * cell[1] / 4 / 2 ** shift), true));
    return rows;
  }
  // S-TAKECAM: the camera driver's request switch (0x502a4a46, a0 the 192-byte request) from TAKE's tasks
  cam_request(h, r) {
    const lab = this.lab, task = this.tids ? this.task() : null;
    if (!task && this.s.af?.cam_request(h, r)) return;                   // H-AFFRAME: the AF library's (afnative.mjs)
    if (!task && this.iseq_cam(h, r)) return;                           // (S-GNDSUM: ISEQ_PROC's)
    if (!task && this.s.opts.mutant !== 'no-stbcam' && this.stb_frame(h, r)) return;   // S-STBCAM
    if (!task) return this.cam_native(r);                               // (round 4: recorded, natively)
    const q = r.a0 >>> 0, b = lab.sim.read(q, 4), id = b[0] | b[1] << 8, cb = CAM_NO_COMPLETION.has(id) ? 0 : lab.sim.u32(q + CAM.callback) >>> 0;
    const through = id === 7 && task === 'TAKE_FUNC' && disasm(r.mdr) === CAM_THROUGH.from;   // the through start's frame request
    if (this.still && id === 7 && task === 'TAKE_MAIN' && disasm(r.mdr) === STILL.from) return this.still_cap(h, r, q, cb);   // S-STLCAP
    if (this.still && id === 7 && task === 'TAKE_MAIN' && disasm(r.mdr) === SERIES.next) return this.still_next(h, r, q, cb);   // S-STLCAP
    if (this.still && task === 'TAKE_MAIN' && this.still_request(h, r, q, id, cb)) return;   // S-TAKEPIC at StlTake
    if (this.still && task === 'TAKE_MAIN' && id === 7 && disasm(r.mdr) === UHS_E143.from) return this.uhs_request(h, r, q, cb);   // S-UHSCAP
    if (task === 'TAKE_FUNC_CP' && this.tripod_dark(h, r, q, id, cb)) return;   // S-TAKEPIC (TRIPOD_DARK)
    if (task === 'TAKE_FUNC' && pixelMap() && (this.pixclean ??= new PixClean(this, pixelMap())).request(h, r, q, id, cb, LIMIT)) return;   // S-PIXCLEAN
    // with the camera front end (S-CAMFE, the cam_fe opt-in) the sensor's power-on and power-off and TAKE_EXPOSE's request
    // 134 before a shot run natively, to their own completions (docs/hle-gaps/4.2.md 4.2.27)
    if (this.cam_fe_inited && CAM_FE_NATIVE.has(id)) {
      this.record({ task, queue: null, name: `camera driver request ${id} (${CAM_FE_NATIVE.get(id)})`, command: id, parameter: b[3], token: null, sync: false, from: disasm(r.mdr), via: 'camera driver 0x502a4a46', answer: 'native' });
      return lab.passthrough(r);
    }
    if (!CAM_REQUESTS[id] && !through) {
      // a request 7 of StlLiveTake (16) that still_request does not know: with the mutant no-livetime LIVE TIME's own
      const st = task === 'TAKE_MAIN' ? lab.sim.read(TAKE_MAIN_E143.state, 2) : null;
      const live = st && (st[0] | st[1] << 8) === STILL_LIVE_TAKE;
      if (live && id === 7) throw new TakeError(`S-TAKEPIC: TAKE_MAIN's capture request at ${h8(q)} from ${h8(disasm(r.mdr))} in StlLiveTake is a live exposure's (LIVE TIME): its readouts while exposing are not modelled`);
      const slots = [];
      for (let n = 1; n <= 13; n++) { const f = lab.sim.u32(q + 76 + 4 * (n - 1)) >>> 0; if (f) slots.push(`event 0x${(n << 8).toString(16)}: ${h8(disasm(f))} mask ${h8(lab.sim.u32(q + 128 + 4 * (n - 1)))}`); }
      throw new TakeError(`${task} makes the camera driver's request ${id} (bytes +2 ${b[2]}, +3 ${b[3]}; completion ${cb ? h8(disasm(cb)) : 'none'}, +64 ${h8(lab.sim.u32(q + 64))}, +68 ${h8(lab.sim.u32(q + 68))}${slots.length ? `; ${slots.join(', ')}` : ''}) from ${where(r.mdr)}: not a request the probe knows`);
    }
    let answer = 'none: no completion callback';
    if (id === 8) answer = this.cam_exposure(q);
    if (through) {
      this.through_rq = { q, cb, ...(this.thr_mode === 'on' ? this.thr_source(q) : {}) };
      answer = `accepted (0): no completion and ${this.thr_frames ? 'the lab\'s frames (S-THRSRC)' : 'no frame event (the front end runs no frame)'}`;
    }
    else if (cb) {
      const at = disasm(cb);
      this.pending.push({ what: `camera driver request ${id}: completion ${h8(at)}(0, request)`, run: () => lab.calls(at, { d0: 0, a0: q }, undefined, undefined, LIMIT) });
      answer = `accepted (0), then its completion ${h8(at)} with status 0`;
    }
    this.record({ task, queue: null, name: `camera driver request ${id} (${through ? 'TAKE_FUNC, the through start 0x506defa2' : CAM_REQUESTS[id]})`, command: id, parameter: b[3], token: null, sync: false, from: disasm(r.mdr), via: 'camera driver 0x502a4a46', answer });
    h.finish(r, { d0: 0 });
  }
  // S-TAKECAM's answer to request 8 (CAM_EXPOSURE's comment): cam.c's own fixed one, its number read from the handler
  cam_exposure(q) {
    const sim = this.lab.sim, b = sim.read(runtime(CAM_EXPOSURE), 32), f = [0xF0, 0x04, 0x80, null, 0x61, 0xF0, 0x00, 0x00, 0xF8, 0x70, 0x14];
    if (!f.every((v, i) => v === null || b[17 + i] === v)) throw new TakeError(`S-TAKECAM: request 8's handler ${h8(CAM_EXPOSURE)} is not the form read (${[...b].map((v) => v.toString(16)).join(' ')})`);
    const out = sim.u32(q + 12) >>> 0;
    if (!out) return 'accepted (0): no record asked for';
    sim.write(out, pack('<I', b[20]));
    sim.write(out + 20, pack('<H', 0));
    return `accepted (0): the record ${h8(out)} +0 ${b[20]}, +20 0, cam.c's answer without a running exposure`;
  }
  // S-TAKECAM's end of the through request (the native route; CAM_THROUGH's comment): TAKE_FUNC has set the through
  // stop (0x506defad); after the step the request's completion natively, with status 0 and the request, as cam.c calls
  // a request's completion when it ends
  through_end() {
    const t = this.through_rq;
    if (!this.native_route || !t || !t.cb || this.s.opts.mutant === 'no-throughend') return;
    this.through_rq = null;
    const lab = this.lab, at = disasm(t.cb);
    this.through_ends += 1;
    this.pending.push({ what: `the through request 7's end: its completion ${h8(at)}(0, request) (S-TAKECAM)`, run: () => lab.calls(at, { d0: 0, a0: t.q }, undefined, undefined, LIMIT) });
    this.record({ task: this.task(), queue: null, name: 'camera driver request 7 (the through start), its end', command: 7, parameter: t.q, token: null, sync: false, from: CAM_THROUGH.stop, via: 'camera driver 0x502a4a46', answer: `S-TAKECAM: its completion ${h8(at)} with status 0 after the step` });
  }
  // Whether the through image's frames run now. auto: while TAKE has MDET started at a kind, whose main-subject cycle
  // needs them (mdet.mjs watch_take), and S-SCENE's live view is on, without which MDET is offered no picture and LAF
  // has no subject; else a session runs as with off. Not subject.live(): its holds of the live view in a shot and in
  // playback would stop the frames in the middle of one
  get thr_frames() { return this.thr_mode === 'on' || (this.thr_mode === 'auto' && !!this.s.scene?.liveview && !!this.camapp.mdet?.tracking()); }
  // S-THRSRC (from cam_request, under auto from thr_tick; THR_SRC's comment): the through request's slots and parameter
  // blocks, and where a frame's record lies in each block, read from the slots' own code; the first frame one frame time
  // later
  thr_source(q) {
    const lab = this.lab, sim = lab.sim, out = {};
    for (const [k, S] of Object.entries(THR_SRC.slots)) {
      const slot = sim.u32(q + 76 + 4 * ((S.ev >> 8) - 1)) >>> 0, mask = sim.u32(q + 128 + 4 * ((S.ev >> 8) - 1)) >>> 0, code = slot ? sim.read(slot + S.at, S.code.length) : [];
      if (!slot || mask !== S.mask || !S.code.every((v, i) => v === null || code[i] === v)) throw new TakeError(`S-THRSRC: the through request at ${h8(q)} has the event-${h8(S.ev)} slot ${h8(slot && disasm(slot))} with the mask ${h8(mask)} and the code ${Array.from(code, (b) => b.toString(16).padStart(2, '0')).join(' ')}: not the frame sequencer's read`);
      out[k] = { at: disasm(slot), block: sim.u32(q + S.block) >>> 0, F: code[S.imm] | code[S.imm + 1] << 8 };
    }
    if (out.d00.F !== out.b00.F + THR_SRC.id) throw new TakeError(`S-THRSRC: the event-0xd00 slot reads the frame's id at the 0xb00 block's +${out.d00.F}, not at +${out.b00.F + THR_SRC.id}`);
    this.thr_run.open = 0;
    return { slots: out, next: lab.lab_time() + THR_SRC.frame_ns, apart: 0, again: 0 };
  }
  // S-THRSRC (from the application's tick): the open through request's next frame where it is due, whole: the record into
  // the three blocks that hold one, bit 1 of the four events, then, once the tasks those woke have run, the middle, the
  // next frame's announcement and the end of each stage taken. A stage is refused by its answer 0 or its refusal bit
  // (0x506df1fa, 0x506dfb6e); a frame begin gave no stage has all four refused, which frees its entry (0x506dffee)
  thr_tick() {
    const t = this.through_rq, lab = this.lab, sim = lab.sim;
    if (t && this.thr_mode === 'auto') {
      if (!this.thr_frames) { t.slots = null; return; }                              // detection or the scene off: they stop
      if (!t.slots) {                                                                // on: the first a frame time later
        if (!this.camapp.ems1_ready) this.ems1_bring_up();                           // H-EMS1INIT, once
        Object.assign(t, this.thr_source(t.q));
      }
    }
    if (!t?.slots || lab.lab_time() < Math.max(t.next, t.apart) || this.pending.length) return;
    const { b00, g500, g600, d00 } = t.slots, id = this.thr_id += 1, mutant = this.s.opts.mutant;
    const fire = (s, bit) => K.in_interrupt(lab.lt, () => lab.calls(s.at, { d0: 0, d1: bit, a0: t.q }, ISR_SP, ISR_CALLER, LIMIT));
    const taken = (s, answer, word, bit) => { const a = sim.read(s.block + answer, 2); return (a[0] | a[1] << 8) !== 0 && !(sim.u32(s.block + word) & bit); };
    const mv = this.s.cpu2?.mvrec?.movie_frame(), rate = mv?.rate ?? THR_SRC.rate, now = lab.lab_time(), due = t.next;
    t.next = Math.max(t.next + (mv?.frame_ns ?? THR_SRC.frame_ns), mv ? now - THR_SRC.behind_ns : now);
    this.camapp.delivered += 1;
    const code = mv?.code ?? this.thr_code, F = pack('<IIIHHHHHHIIIII', code, 0, mv?.settings ?? 0, 0, 0, rate, rate, 1, 0, 0, 0, 0, id + 1, id);
    for (const s of [b00, g500, g600]) { sim.write(s.block + s.F, new Uint8Array(THR_SRC.size)); sim.write(s.block + s.F, F); }
    for (const s of [b00, g500, g600, ...(mutant === 'thrsrc-no-d00' ? [] : [d00])]) fire(s, 1);
    this.s.settle(`S-THRSRC frame ${id}`);
    const on = [[b00, taken(b00, 0, 4, 0x8000)], [g500, taken(g500, 8, 0, 0x80000000)], [g600, taken(g600, 8, 0, 0x80000000)], [d00, taken(d00, 0, 4, 0x8000)]];
    this.thr_run.frames += 1; this.thr_run.open += 1;
    if (on[0][1]) { fire(b00, 0x10); t.again = 0; } else {
      this.thr_run.dropped += 1;
      if (mv && this.camapp.filming() && t.again < THR_SRC.again) { t.again += 1; t.next = due; }   // (THR_SRC's comment)
    }
    if (mutant !== 'thrsrc-no-announce') fire(b00, 0x10000);
    for (const s of [g500, g600, d00, b00]) if (on.find((x) => x[0] === s)[1]) fire(s, 2);
    this.s.settle(`S-THRSRC frame ${id}'s end`);
    if (mv) t.apart = lab.lab_time() + THR_SRC.apart_ns;
    this.lock_on();
    this.camapp.pump();
  }
  // where a slice of lab time to `target` stops for the through's next movie frame (play.mjs elapse_to), or null: its due
  // time, or where the lab is behind with it THR_SRC.apart_ns after the last one. A still's kind has no such stop:
  // nothing counts its frames, and one a tick is enough
  thr_stop(target) {
    const t = this.through_rq, mv = this.s.cpu2?.mvrec;
    if (!t?.slots || !mv?.through_movie() || !this.camapp.started || this.s.opts.mutant === 'movie-one-slice') return null;
    const now = this.lab.lab_time(), due = Math.max(t.next, t.apart), at = due > now ? Math.ceil(due) : now + THR_SRC.apart_ns;
    return at < target ? at : null;
  }
  // a recording begins: the frames the lab is behind with (THR_SRC.behind_ns) were the live view's and are not made up
  thr_on_time() { const t = this.through_rq; if (t?.slots) t.next = Math.max(t.next, this.lab.lab_time()); }
  // S-LVLOCKON (lockOn's comment): the records TAKE_MOV has filled for this frame, each through the two calls of mvr's
  // display stage
  lock_on() {
    const lab = this.lab, sim = lab.sim, records = [...this.lock_records];
    this.lock_records.clear();
    if (!records.length || this.s.opts.mutant === 'no-lockon') return;
    const calls = this.lock_on_at, at = this.lock_at ??= lockFields(sim, calls.stage);
    for (const rec of records) {
      lab.call(calls.copy, { d0: sim.read(rec + at.on, 1)[0], d1: sim.read(rec + at.off, 1)[0], a0: OUT, a1: rec + at.place });
      const r = sim.read(OUT, 12);
      if (r[10] !== 1 || r[11] === 1) continue;                         // (0x504347a5..0x504347b7)
      lab.call(calls.post, { a0: OUT }, null, null, LIMIT);
      this.s.settle('S-LVLOCKON');
      this.camapp.drain_cpu3();
      this.lock_posts += 1;
      this.lock_last = { x: r[0] | r[1] << 8, y: r[2] | r[3] << 8, w: r[4] | r[5] << 8, h: r[6] | r[7] << 8, state: r[8] };
    }
  }
  // S-TAKEUSF
  usf_gate(h, r) {
    const lab = this.lab, task = this.tids ? this.task() : null;
    if (!task) return lab.passthrough(r);
    const rec = r.a0 >>> 0, cb = disasm(lab.sim.u32(rec) >>> 0);
    this.pending.push({ what: `the dust filter's completion: ${h8(cb)}(0, record)`, run: () => lab.calls(cb, { d0: 0, a0: rec }, undefined, undefined, LIMIT) });
    this.record({ task, queue: null, name: 'dust filter gate on (USF 0x50064a69)', command: null, status: null, parameter: rec, token: null, sync: false, from: disasm(r.mdr), via: 'USF 0x50064a69', answer: `its completion ${h8(cb)} with status 0` });
    h.finish(r, { d0: 0 });
  }
  take_log() { const l = this.log; this.log = []; return l; }

  // ---- the still states (docs/hle-gaps/4.1.md 4.1.33; take_still): H-STBSEQ, S-STLCAP, S-TAKEBC ----
  // install(): STB_SEQ's queue joins the native ones; S-TAKEBC's hook on BC's API
  still_install() {
    const lab = this.lab;
    this.native.add(STILL.stbseq.queue);
    lab.hook(STILL.bc_api, (h, r) => this.take_bc(h, r), 'S-TAKEBC');
    lab.observe(STILL.exp601.handler, (l, r) => this.exp601(r), 'S-TAKEAE (TAKE_EXPOSE 0x601)');
    lab.observe(STILL.exp601.end, () => this.ae601_release(`TAKE_EXPOSE's still end ${h8(STILL.exp601.end)}`), 'S-TAKEAE (the still end)');
    lab.observe(STILL.exp601.stlend2_exit, () => this.ae601_release(`StlEnd2's exit ${h8(STILL.exp601.stlend2_exit)}`), 'S-TAKEAE (StlEnd2\'s exit)');
    if (this.s.opts.mutant !== 'no-recprepro') lab.observe(SERIES.prepro_sent, (l, r) => this.series_prepro(r), 'S-RECPREPRO');
    lab.hook(STILL.darksub, (h, r) => this.darksub(h, r), 'S-DARKSUB');
    lab.hook(STILL.afinfo, (h, r) => this.afinfo(h, r), 'the AF maker-note fill');
    lab.observe(STILL.live.given.at, (l, r) => this.live_given(STILL.live.given, r.a0 >>> 0), 'S-LIVEEXP (LIVE TIME)');
    lab.observe(STILL.comp.given.at, (l, r) => this.live_given(STILL.comp.given, l.sim.u32(r.a0 >>> 0) >>> 0), 'S-LIVEEXP (LIVE COMP)');
    const nand = this.s.storage?.f.nand.access;
    if (nand && lab.hooks.has(runtime(nand))) lab.wrap(nand, (prev) => (h, r) => this.camera_flash(h, r, prev));
  }
  // S-TAKEPIC: the requests of a High Res Shot's dark frame (from cam_request; TRIPOD_DARK's comment); true when taken.
  // The exposure ends after its record's time, that of the shot's frames (X; dark_tick)
  tripod_dark(h, r, q, id, cb) {
    const { lab } = this, from = disasm(r.mdr), pk = lab.sim.u32(q + 64) >>> 0, type = TRIPOD_DARK.asked[from], sync = TRIPOD_DARK.sync[from];
    if (type === undefined && !sync) return false;
    const got = pk && id === 7 ? lab.sim.read(pk, 1)[0] : null;
    if (sync ? cb || !sync.includes(id) || (id === 7 && !sync.includes(got)) : id !== 7 || !cb || got !== type) throw new TakeError(`S-TAKEPIC: TAKE_FUNC_CP's request ${id} at ${h8(q)} from ${h8(from)}, a High Res Shot's dark frame, has the packet type ${got} and the completion ${h8(cb && disasm(cb))}: not the request read`);
    const what = `S-TAKEPIC: request ${id}${got === null ? '' : ` of type ${got}`} of a High Res Shot's dark frame`, run = () => lab.calls(disasm(cb), { d0: 0, a0: q }, undefined, undefined, LIMIT);
    let answer = 'S-TAKEPIC: accepted (0)' + (sync ? ', no completion' : ', then its completion');
    if (type === TRIPOD_DARK.exposed) {
      const b = lab.sim.read((lab.sim.u32(q + STILL.exposure.rec_at) >>> 0) + STILL.exposure.tv, 2), ms = Math.round(1000 * apexExposure((b[0] | b[1] << 8) << 16 >> 16, 0, 0).shutter_s);
      this.dark_due = { at: lab.lab_time() + ms * 1e6, what: `${what}: its end after ${ms} ms`, run: () => { this.black_sums(q); run(); } };
      this.tripod_darks += 1;
      answer += ` after ${ms} ms, its record's Tv`;
    } else if (!sync) this.pending.push({ what, run });
    // the shot given up: the exposure ends now, as a still's held open does at the same type (still_open_stop); that it does
    // on the camera, and with the status 0, is I
    if (sync && got === TRIPOD_DARK.stop && this.dark_due) {
      this.dark_due.at = Math.min(this.dark_due.at, lab.lab_time());
      answer += '; the dark exposure is given up: its end is due now';
    }
    this.record({ task: 'TAKE_FUNC_CP', queue: null, name: `camera driver request ${id} (a High Res Shot's dark frame${got === null ? '' : `, type ${got}`})`, command: id, parameter: q, token: null, sync: !!sync, from, via: 'camera driver 0x502a4a46', answer });
    h.finish(r, { d0: 0 });
    return true;
  }
  // (from the application's tick) the end of that exposure, where it is due
  dark_tick() {
    if (!this.dark_due || this.pending.length || this.lab.lab_time() < this.dark_due.at) return;
    this.pending.push(this.dark_due);
    this.dark_due = null;
    this.camapp.pump();
  }
  // S-TAKEPIC at StlTake (from cam_request; the header's StlTake paragraph): TAKE_MAIN's capture, readout and
  // synchronous requests by their call's return; true when taken
  still_request(h, r, q, id, cb) {
    const lab = this.lab, from = disasm(r.mdr), S = STILL;
    const live = from === S.live.from && this.s.opts.mutant !== 'no-livetime';   // (the mutant: the lab until 4.3.86)
    const comp = from === S.comp.from;                                       // (LvCompTake's; StlTake's own prepares it)
    const kind = live || comp || from === S.capture.from ? 'capture' : from === S.readout.from ? (this.nd_state() ? this.nd_state() === LIVE_GND ? 'readout_gnd' : 'readout_nd' : this.uhs_mode() ? 'readout_uhs' : 'readout') : from === S.readout_comp.from ? 'readout_comp' : from === S.end_readout.from ? 'end_readout' : S.after[from] ? 'after' : S.sync[from] ? 'sync' : null;
    if (!kind) return false;
    const pk = lab.sim.u32(q + 64) >>> 0, b = lab.sim.read(pk, 2), type = b[0] | b[1] << 8;
    if (kind === 'sync') {
      if (cb) throw new TakeError(`S-TAKEPIC: TAKE_MAIN's ${S.sync[from]} at ${h8(q)} from ${h8(from)} has the completion ${h8(disasm(cb))}: not the synchronous request read`);
      if (id === 7 && S.stop[type]) this.still_open_stop(type);
      if (id === 7 && type === S.live.readout) this.live_readout();
      this.record({ task: 'TAKE_MAIN', queue: null, name: `camera driver request ${id} (StlTake, ${S.sync[from]})`, command: id, parameter: q, token: null, sync: true, from, via: 'camera driver 0x502a4a46', answer: 'S-TAKEPIC: accepted (0), no completion' });
      h.finish(r, { d0: 0 });
      return true;
    }
    const spec = live ? S.live : comp ? S.comp : S[kind];
    if (kind === 'after') {
      if (id !== spec[from].id || !cb) throw new TakeError(`S-TAKEPIC: TAKE_MAIN's request ${id} at ${h8(q)} from ${h8(from)} has the completion ${h8(cb && disasm(cb))}: not the request ${spec[from].id} read (${spec[from].what})`);
      this.record({ task: 'TAKE_MAIN', queue: null, name: `camera driver request ${id} (StlTake, ${spec[from].what})`, command: id, parameter: q, token: null, sync: false, from, via: 'camera driver 0x502a4a46', answer: 'S-TAKEPIC: accepted (0), its completion after the step' });
      h.finish(r, { d0: 0 });
      this.still_events({ kind, id, q, cb, events: ['completion'] });
      return true;
    }
    if (id !== 7 || type !== spec.type || !cb) throw new TakeError(`S-TAKEPIC: TAKE_MAIN's ${kind} request ${id} at ${h8(q)} from ${h8(from)} has the packet type ${type} and the completion ${h8(cb && disasm(cb))}: not the request 7 of type ${spec.type} read`);
    const rq = { kind, q, cb, t_ns: lab.lab_time() }, count = lab.sim.read(pk + 12, 4);
    if (kind === 'capture') {
      const x = S.exposure, rec = lab.sim.u32(q + 4) >>> 0, s16 = (at) => { const t = lab.sim.read(rec + at, 2); return ((t[0] | t[1] << 8) << 16) >> 16; }, tv = s16(x.tv);
      rq.rec = rec;
      rq.sv = s16(x.sv);                                      // (an exposure held open's too: the dark frame's gain goes by it)
      if (tv === x.open || comp) rq.open = { limit_ms: lab.sim.u32(rec + x.limit) >>> 0 };
      if (rq.open && !rq.open.limit_ms) throw new TakeError(`S-TAKEPIC: TAKE_MAIN's capture request at ${h8(q)} holds the exposure open with no bulb limit in ${h8(rec)} +${x.limit}`);
      if (count[0] === 1 && count[2] === 1) rq.dark = live || comp ? S.live.dark : S.dark;
      if (live && !rq.open) throw new TakeError(`S-TAKEPIC: TAKE_MAIN's live capture request at ${h8(q)} has the Tv ${tv}: not the exposure held open read`);
      // LIVE COMP: StlTake's request is the preparation, one dark frame of the composite time; LvCompTake's is the series
      if (comp || tv === x.composite) {
        const frame_ms = s16(x.frame) & 0xFFFF;
        if (tv !== x.composite || !frame_ms) throw new TakeError(`S-TAKEPIC: TAKE_MAIN's ${comp ? 'Live Composite series' : 'capture'} request at ${h8(q)} has the Tv ${tv} and the frame time ${frame_ms} ms: not Live Composite's`);
        // the driver's own choice between its two times for +42 (0x5018c1f0..0x5018c227, 0x5016bac6..0x5016bafc, D; that
        // the one is the whole and the other half of it is I, A-LIVEEXP-1): the packet's +12 at 1, the series', is the half,
        // at 0, the preparation's, the whole (X; docs/hle-gaps/4.3.md 4.3.119). (The mutant livecomp-whole: the lab before)
        const half = count[0] !== 0 && this.s.opts.mutant !== 'livecomp-whole', span_ms = half ? frame_ms / 2 : frame_ms;
        if (comp && count[0] === 0) throw new TakeError(`S-TAKEPIC: TAKE_MAIN's Live Composite series request at ${h8(q)} has the packet +12 at 0: frames of the whole composite time (the shot's halfword 2, 0x503a1c98), which its merge would add up to twice the light, are not modelled (docs/hle-gaps/4.3.md 4.3.119)`);
        rq.comp = { frame_ms, span_ms, series: comp, frames: 0 };
        // (what the release's capture is recorded with: the composite time, as in the file; span_ms is the frames' alone)
        rq.exposure = { ...apexExposure(0, s16(x.av), s16(x.sv)), shutter_s: frame_ms / 1000 };
      }
      rq.live = live;
      if (live || comp) { const { aperture, iso } = apexExposure(0, s16(x.av), s16(x.sv)); rq.camera = { aperture, iso }; }
      if (!rq.open && !rq.comp) rq.exposure = apexExposure(tv, s16(x.av), s16(x.sv));
    }
    // (an event with a pending bit only where TAKE_MAIN waits on it; the mutant no-rsevent never sends the capture's
    // 0x400, the lab until 4.3.71)
    const waits = (e) => e === 'kind' ? S.sequential.includes(lab.sim.read(UHS_E143.mode, 1)[0]) : e === 'series' ? lab.sim.read(TAKE_MAIN_E143.state, 1)[0] !== CONT_END : e === 'asked' ? this.asked_nd(q) : wait_bit(e);
    const wait_bit = ([word, bit]) => (lab.sim.u32(TAKE_MAIN_E143.state + TAKE_MAIN_E143.pending + 4 * word) & bit) !== 0 && !(kind === 'capture' && this.s.opts.mutant === 'no-rsevent');
    rq.events = (rq.dark ? rq.dark.exposure : rq.comp && !comp ? S.comp.prepare : spec.events).filter((e) => e === 'completion' || !e[2] || waits(e[2]));
    if (rq.events[0][2] === 'kind' && this.s.opts.mutant === 'seqnext-late') rq.events.splice(1, 0, rq.events.shift());
    for (const e of [...rq.events, ...(rq.dark ? [...rq.dark.frame, rq.dark.step] : []), ...(rq.open ? [S.open_step] : [])]) {
      if (e === 'completion') continue;
      const [ev, bit] = e, n = ev >> 8, slot = lab.sim.u32(q + 76 + 4 * (n - 1)) >>> 0, mask = lab.sim.u32(q + 128 + 4 * (n - 1)) >>> 0;
      if (!slot || !(mask & bit)) throw new TakeError(`S-TAKEPIC: TAKE_MAIN's ${kind} request at ${h8(q)} has the event-${h8(ev)} slot ${h8(slot && disasm(slot))} with the mask ${h8(mask)}: no bit ${h8(bit)}`);
    }
    this.still_reqs.push(rq);
    this.record({ task: 'TAKE_MAIN', queue: null, name: `camera driver request 7 (StlTake, the ${kind}, type ${type})`, command: 7, parameter: q, token: null, sync: false, from, via: 'camera driver 0x502a4a46', answer: kind === 'capture' ? 'S-TAKEPIC: accepted (0); the lab\'s capture starts, its events and completion at its end' : 'S-TAKEPIC: accepted (0), its events and completion after the step' });
    h.finish(r, { d0: 0 });
    // the lab's capture (camapp.mjs) starts after the step (its H-MECCOUNT calls the firmware)
    if (kind === 'capture') this.pending.push({ what: 'S-TAKEPIC: the lab\'s capture of StlTake\'s request starts', run: () => this.camapp.takepic_still_capture() });
    else this.still_events(rq);
    return true;
  }
  // S-TAKEPIC: a StlTake request's events (rq.events, those still_request kept), each a pending answer: its
  // slot with the event's bit (calls, d0 the slot's u16 0, d1 the bit, a0 the request), the completion with status 0 and the request
  // One at a time: each event's item queues the next after its settle (deliver's then), behind what TAKE_MAIN's
  // handling of it asked for (BC's answers, the readout's events), so a module's answer comes before the next event
  still_events(rq, events = rq.events, k = 0) {
    const lab = this.lab, e = events[k];
    if (e === undefined) return;
    const next = () => this.still_events(rq, events, k + 1);
    if (e === 'completion') {
      const at = disasm(rq.cb);
      this.pending.push({ what: `S-TAKEPIC: StlTake's ${rq.kind} request 7's completion ${h8(at)}(0, request)`, run: () => lab.calls(at, { d0: 0, a0: rq.q }, undefined, undefined, LIMIT), then: next });
      return;
    }
    const [ev, bit] = e, at = disasm(lab.sim.u32(rq.q + 76 + 4 * ((ev >> 8) - 1)) >>> 0);
    this.pending.push({ what: `S-TAKEPIC: StlTake's ${rq.kind} request 7's event ${h8(ev)} bit ${h8(bit)}: ${h8(at)}`, run: () => lab.calls(at, { d0: 0, d1: bit, a0: rq.q }, undefined, undefined, LIMIT), then: next });
  }
  // S-TAKEPIC (camapp.mjs takepic_capture): the capture's end, after the lab's picture: the capture request's events
  // (ms the time exposed, written into the exposure record). An exposure with a dark frame ends twice: at the exposure's
  // end its events and true (the dark frame starts, as long as the exposure), at the dark frame's the rest
  still_capture_end(ms) {
    const rq = this.still_capture_open(), x = STILL.exposure;
    if (!rq) throw new TakeError('S-TAKEPIC: the capture\'s end with no open StlTake capture request');
    if (!rq.exposed) for (const at of [x.exposed, x.running]) this.lab.sim.write(rq.rec + at, pack('<I', ms));
    if (!rq.exposed) this.capture_second_end(rq);
    if (rq.dark && !rq.exposed) { rq.exposed = true; this.still_events(rq); return true; }
    rq.ended = true;
    this.still_events(rq, rq.dark ? rq.dark.frame : rq.events);
    return false;
  }
  // the capture request whose end is still due, or null
  still_capture_open() {
    const rq = this.still_reqs.findLast((x) => x.kind === 'capture');
    return rq && !rq.ended ? rq : null;
  }
  live_state() { return [STILL_LIVE_TAKE, COMP_TAKE].includes(this.lab.sim.read(TAKE_MAIN_E143.state, 1)[0]); }
  // S-TAKEPIC: a readout of LIVE TIME's exposure while it goes on (STILL.live): its events, on the capture's slots
  live_readout() {
    const rq = this.still_capture_open();
    if (!rq?.live || rq.exposed || rq.stop) throw new TakeError('S-TAKEPIC: TAKE_MAIN asks for a live readout (request 7 of type 8) with no live exposure open');
    this.live_readouts += 1;
    this.still_events(rq, STILL.live.frame);
  }
  // S-TAKEPIC: when the next frame of LIVE COMP's series is read out (STILL.comp), ms from the series' start: at each
  // of its frame times, half the composite time each, which need not be whole steps of the running time (4.3.119;
  // MODE_COMPOSITE_TIME's 0.6, 0.8 and 1.6 s; X); null without a series open. And that frame
  comp_next() {
    const rq = this.still_capture_open();
    return rq?.comp?.series && !rq.exposed ? (rq.comp.frames + 1) * rq.comp.span_ms : null;
  }
  comp_frame() {
    const rq = this.still_capture_open();
    rq.comp.frames += 1;
    this.still_events(rq, STILL.comp.frame);
  }
  // S-LIVEEXP: the frame record at `at` as TAKE_MAIN's own function for a live frame takes it: the lab's scene in its buffer
  // (camapp.mjs takepic_live_frame), and the sums over the sensor's masked pixels, from which TAKE takes the frame's black levels.
  // LIVE COMP's last frame, which the stop cuts short, is not valid (the flag 1 clear, 0x503a3adb) and is merged by nothing
  live_given({ black, number, flags }, at) {
    const sim = this.lab.sim, h = sim.read(at, 2);
    if (flags && !(sim.read(at + flags, 1)[0] & 1)) return;
    if (this.camapp.takepic_live_frame(h[0] | h[1] << 8, sim.u32(at + number) >>> 0)) sim.write(at + black, pack('<4I', ...new Array(4).fill(LIVE_BLACK)));
  }
  // S-TAKEREQ: REC's work on a live readout (Mode 8193, the readout word's low byte 3; docs/hle-gaps/4.3.md 4.3.86):
  // REC_MAIN hands it to REC_PREPRO, which develops it, then calls the parameter's +4 with (1, the parameter)
  // (0x50552e3c) and then replies. The function (0x503c08a6) posts token 89, which gives token 69, and that clears the
  // readout's busy word: without it no further readout is taken and the exposure's end waits for ever (X)
  live_developed(block, readout) {
    const lab = this.lab, cb = lab.sim.u32(block + SERIES.rec.live_done) >>> 0;
    if ((readout & 0xFF) !== SERIES.rec.live_word || !cb) throw new TakeError(`S-TAKEREQ: a live readout's REC_EXEC_MAIN has the readout word ${h8(readout)} and the function ${h8(cb && disasm(cb))}: not the ones read`);
    const shot = lab.sim.u32(block + SERIES.rec.live_shot) >>> 0;
    this.pending.push({ what: `S-LIVEEXP: the shot ${shot} so far on the display`, run: () => this.camapp.takepic_live_shown(shot) });
    this.pending.push({ what: `S-TAKEREQ: REC_PREPRO's end of the live readout: ${h8(disasm(cb))}(1, ${h8(block)})`, run: () => lab.calls(disasm(cb), { d0: 1, d1: block, a0: 0 }, undefined, undefined, LIMIT) });
  }
  // the running time of an exposure held open, or of a dark frame, ms: written, then its event's slot
  still_step(ms) {
    const rq = this.still_capture_open(), e = rq?.exposed ? rq.dark.step : rq?.open ? STILL.open_step : null;
    if (e === null) return;
    this.lab.sim.write(rq.rec + STILL.exposure.running, pack('<I', ms));
    this.still_events(rq, [e]);
  }
  // TAKE_MAIN's stop of an exposure held open (STILL.stop): the lab's capture ends now. A stop with no such exposure
  // running (a timed exposure's, or a second one) ends nothing, as before 4.3.76. The shot given up (type 3, TAKE_EXEC 14)
  // during its dark frame ends that one: TAKE_MAIN makes the request whatever is exposed (0x503b6634, D), and waits for
  // the capture's completion (that the driver ends it early: I)
  still_open_stop(type) {
    const rq = this.still_capture_open();
    if (rq?.exposed && type === STILL.given_up) { this.camapp.takepic_dark_lost = this.camapp.takepic_due_shot; this.camapp.takepic_open_stop('the dark frame\'s end, the shot given up'); return; }
    if (!rq?.open || rq.exposed || rq.stop) return;
    rq.stop = type;
    this.camapp.takepic_open_stop(STILL.stop[type]);
  }
  // S-TAKEPIC: a capture request with a second output (STILL.capture_second) also gives that output's end; without it
  // TAKE_MAIN waits for it with no error and the session takes no further picture (the mutant no-second-end, the control)
  capture_second_end(rq) {
    const sim = this.lab.sim, S = STILL.capture_second, [ev, bit] = S.event, n = ev >> 8;
    if (rq.live || !(sim.read(S.wait, 1)[0] & S.bit) || this.s.opts.mutant === 'no-second-end') return;
    const slot = sim.u32(rq.q + 76 + 4 * (n - 1)) >>> 0, mask = sim.u32(rq.q + 128 + 4 * (n - 1)) >>> 0;
    if (!slot || !(mask & bit)) throw new TakeError(`S-TAKEPIC: TAKE_MAIN waits for the capture's event ${h8(ev)}, whose slot is ${h8(slot && disasm(slot))} with the mask ${h8(mask)}`);
    rq.events = [...rq.events];
    rq.events.splice(rq.events.findIndex((e) => e[0] === S.before), 0, S.event);
    this.log.push(['still', `S-TAKEPIC: the capture request ${h8(rq.q)} has a second output: its end ${h8(ev)} bit ${bit} too`]);
  }
  // S-TAKEAE (the header's StlTake paragraph): TAKE_EXPOSE's 0x601 with a callback at the parameter's +48: called after
  // the step (calls, no argument read by 0x503b7176)
  // Since 4.1.33 round 3 the AE the 0x601 opens stays open until TAKE_MAIN's still end (E.end): its callback and
  // EXP_MOVIE's answer to its 0x509 (take_ae_exp) are held in this.ae601 and go after the step of that call
  // (ae601_release); the mutant no-aehold answers both after the 0x601's step (round 2's order, the control)
  exp601(r) {
    const p = r.a1 >>> 0, E = STILL.exp601, lab = this.lab;
    if (!p || this.s.opts.mutant === 'no-exp601') return;
    if (lab.sim.read(E.still_state, 1)[0] === 3) return;   // the handler calls the callback itself (0x50594132..0x50594150)
    const cb = lab.sim.u32(p + E.callback) >>> 0;
    if (!cb && lab.sim.read(p + E.flag, 1)[0] !== 1) return;   // no AE launched (0x50594202..0x50594214)
    const at = cb ? disasm(cb) : null;
    const items = at === null ? [] : [{ what: `S-TAKEAE: TAKE_EXPOSE 0x601's callback ${h8(at)}`, run: () => { this.exp601_calls += 1; lab.calls(at, { d0: 0 }, undefined, undefined, LIMIT); } }];
    // a burst's end (HsContEnd): its readout is the continuation of the callback's own token (84, word 1's 0x10000, posted
    // by 0x503b7176; 0x503b5dd6 registered at 0x503b5990..0x503b59a2) and the still end comes after the readout
    // (token 39's 0x503b5b62), so the callback cannot wait for that end
    const burst = this.uhs_mode();
    if (this.s.opts.mutant === 'no-aehold' || burst) {
      this.pending.push(...items);
      this.log.push(['ae', `TAKE_EXPOSE 0x601 (parameter ${h8(p)}): its callback ${at === null ? 'none' : h8(at)} after the step (S-TAKEAE, ${burst ? 'a burst\'s end' : 'the mutant no-aehold'})`]);
      return;
    }
    // a series' end (SERIES.end_state's comment): the callback after the 0x601's step, EXP_MOVIE's answer alone held
    if (lab.sim.read(TAKE_MAIN_E143.state, 1)[0] === SERIES.end_state) {
      this.pending.push(...items);
      this.ae601 = { items: [], answer: false, p };
      this.log.push(['ae', `TAKE_EXPOSE 0x601 (parameter ${h8(p)}) in HsContEnd: its callback ${at === null ? 'none' : h8(at)} after the step, EXP_MOVIE's answer held until TAKE_MAIN's still end (S-TAKEAE)`]);
      return;
    }
    // Sent with +45 0 (a shot with a dark frame, 0x503b7105..0x503b712d) the still end is made by the callback's own token
    // 84 (0x503b6b7e..0x503b6b93, the same test), so the callback goes after the step and EXP_MOVIE's answer alone is
    // held (docs/hle-gaps/4.3.md 4.3.76)
    if (cb && lab.sim.read(p + E.flag, 1)[0] === 0) {
      this.pending.push(...items);
      this.ae601 = { items: [], answer: false, p };
      this.log.push(['ae', `TAKE_EXPOSE 0x601 (parameter ${h8(p)}, +${E.flag} 0): its callback ${h8(at)} after the step, EXP_MOVIE's answer held until TAKE_MAIN's still end (S-TAKEAE)`]);
      return;
    }
    this.ae601 = { items, answer: false, p };
    this.log.push(['ae', `TAKE_EXPOSE 0x601 (parameter ${h8(p)}): its AE held open, its callback ${at === null ? 'none' : h8(at)} and EXP_MOVIE's answer until TAKE_MAIN's still end (S-TAKEAE)`]);
  }
  // S-TAKEAE: the 0x601's AE ends: what exp601 and take_ae_exp held goes after the step (from TAKE_EXPOSE's still end
  // E.end, TAKE_MAIN's task, or StlEnd2's exit E.stlend2_exit where nothing called it)
  ae601_release(why) {
    const a = this.ae601;
    if (!a) return;
    this.ae601 = null;
    this.pending.push(...a.items);
    this.log.push(['ae', `TAKE_EXPOSE 0x601 (parameter ${h8(a.p)}): its AE ends at ${why}: ${a.items.length} answers after the step (S-TAKEAE)`]);
  }
  // the AF maker-note fill on the record a0: native. Without one, for a frame that has no shot, it would write from the
  // address 0 on; what a camera would do there is not known, and no frame asks for it (UHS_QUIET)
  afinfo(h, r) {
    if (r.a0 >>> 0) return this.lab.passthrough(r);
    throw new TakeError(`the AF maker-note fill ${h8(STILL.afinfo)} without a shot's record, from ${h8(disasm(r.mdr))}: takepic for a frame whose shot id is 0 (docs/hle-gaps/4.3.md 4.3.96)`);
  }
  // The lens's part of a capture request 7 in a Focus BKT or Focus Stacking series, which S-TAKEPIC takes whole:
  // cam.c's still sequence asks its lens sub-module to stop the lens down before the exposure (cam_lens's request 128
  // at 0x5014feef, whose step 0x5015026b gives the driver's aperture module 0x506ee09e a block of kind 0 with the
  // exposure record's Av, D), and the aperture module takes the focus target TAKE_FOCUS's 0x603 left in the driver
  // (0x502bf2dd) with that drive, in one: 0x506ee98b -> 0x502bf1bb -> the target (type 4) -> the aperture. The lab
  // makes that call, with cam_lens's block but no completion (+0); the frames reach S-LENSMCU by the native driver. The
  // opening after the exposure (request 129, kind 1, 0x5015008d) is not made: the lens's state poll reports it wide
  // open again. shot.lens_moved: whether a further frame has its own focus: the lens went where it was driven, elsewhere
  // than at the frame before or to an end of its range, where the firmware holds its target (0x508c20b9; the first of
  // Focus Stacking's with the lens at the near end, X; lensmcu.mjs took)
  series_lens(rq, shot) {
    const F = FOCUS_SERIES, s = this.s, lab = this.lab, lens = s.lens;
    if (!lens) return;
    const at = (F.at ??= focus_series(lab.image));
    if (!at.settings.some((id) => (lab.call(STATE_READ, { d0: id, d1: 0, a0: 0 }, null, null, 20000).d0 & 0xFF) !== 0)) return;
    closeFocusBlock(s);
    const from = shot.series && shot.focus ? this.lens_at : null, block = new Uint8Array(F.block), av = lab.sim.read(rq.rec + STILL.exposure.av, 2);
    block.set(av, F.av_at);
    lens.mcu.driven = null;
    lab.call(F.drive, { a0: lab.alloc(block, 4) }, null, null, 2000000);
    s.settle('S-TAKEPIC: the lens stopped down');
    if (lab.sim.read(F.busy, 1)[0]) throw new TakeError(`S-TAKEPIC: the aperture module ${h8(F.drive)} is still busy (${h8(F.busy)}) after the lens's drive`);
    this.lens_at = lens.mcu.position;
    // the sub-module's request 129 opens it after the exposure (0x5015008d), which is not made (4.4.15): open here
    lens.mcu.stopped = null;
    shot.lens_moved = from !== null && lens.mcu.took(from);
    this.log.push(['lens', `the series' frame ${shot.id}: the lens stopped down to Av ${av[0] | av[1] << 8}, its focus at ${this.lens_at}${from === null ? '' : ` (${from} at the frame before)`}`]);
  }
  // S-DARKSUB: the image library's job that takes the dark frame off the exposure (0x5049076d, a job of the pipeline
  // block with its unit at +0x2900, X), at its one call in TAKE_MAIN: not run, status 0. The request is zeroed when it
  // is built (0x503bde06), so the four values and the flag the caller copies from it on 0 (0x503bddab..0x503bddcd)
  // read 0. The lab's picture is S-SCENE's, which has no dark noise to take off (I)
  // Since 4.3.108 the job runs where the lab has made both its frames (camapp.mjs takepic_dark_ready: Live ND's sums, a
  // still of a scene with hot pixels, and since 4.3.120 every still below ISO 200, where the job has a gain): the pipeline
  // block takes the one off the other (src/dev/imgraw.mjs, A-IMGRAW-2), and the library's CPU part gives the reduced
  // picture the same gain and counts its histogram (0x50490853..0x504908b9), which the caller copies (0x503bddc8)
  // LIVE TIME and LIVE COMP keep their picture in a buffer of their own, and this job is what brings it to the shot's: with
  // nothing to take off it is copied (darksub_copy; docs/hle-gaps/4.3.md 4.3.107)
  darksub(h, r) {
    if (this.s.opts.mutant !== 'darksub-status' && this.camapp.takepic_dark_ready()) {
      this.log.push(['darksub', `the image library's dark-frame job at ${h8(STILL.darksub)} (request ${h8(r.a0)}): run, on the lab's two Bayer frames`]);
      return this.lab.passthrough(r);
    }
    this.darksubs += 1;
    const rq = this.still_reqs.findLast((q) => q.kind === 'capture');
    if (rq?.live || rq?.comp?.series) this.darksub_copy(r.a0 >>> 0);
    this.log.push(['darksub', `the image library's dark-frame job at ${h8(STILL.darksub)} (request ${h8(r.a0)}): not run, status 0 (S-DARKSUB)`]);
    h.skip_call({ ...r, d0: 0 });
  }
  // the request q: its source's pixels to its destination, and the source's black levels as the ones left (STILL.darksub_at)
  darksub_copy(q) {
    const sim = this.lab.sim, bus = sim.m.devices.bus, S = STILL.darksub_at, c = sim.read(S.insn, 3), left = c[1] | c[2] << 8, L = c[0] === 0x25 ? S[left] : undefined;
    if (!L) throw new TakeError(`S-DARKSUB: the caller's code at ${h8(disasm(S.insn))} does not have the levels of its request where they were read (${left})`);
    const u16 = (at) => { const b = sim.read(q + at, 2); return b[0] | b[1] << 8; }, [from, to] = [0, L.to].map((at) => sim.u32(q + at) >>> 0), stride = u16(L.size), rows = u16(L.size + 4), size = stride / 10 * 16 * rows;
    if (from !== to) {
      const high = L.wide && [0, L.to].some((at) => sim.u32(q + at + 4)), all = new Uint8Array(size);
      if (high || !size || stride % 10 || ![from, to].every((a) => viewParts(a, size).every(([p, n]) => bus.span(p, n)))) throw new TakeError(`S-DARKSUB: the live exposure's picture of ${stride} x ${rows} at ${h8(from)}, for ${h8(to)}, is not in the bus's memory`);
      for (const [p, n, at] of viewParts(from, size)) { const b = new Uint8Array(n); bus.read(p, b); all.set(b, at); }
      for (const [p, n, at] of viewParts(to, size)) bus.write(p, all, at, n);
    }
    sim.write(q + left, sim.read(q + L.black, 8));
  }
  // S-DARKSUB, S-GNDSUM: LIVE TIME's, LIVE COMP's and Live GND's read of the camera's own flash (STILL.camera_flash):
  // nothing read, status 0; any other access of the flash goes on to the layers below, which refuse what they do not hold
  camera_flash(h, r, prev) {
    const F = STILL.camera_flash, gnd = this.camapp.takepic_nd?.of === LIVE_GND && this.iseq_task() === 'ISEQ_PROC', rq = this.still_reqs.findLast((q) => q.kind === 'capture');
    if (!(gnd || rq?.live || rq?.comp?.series) || r.a1 >>> 0 !== F.at || r.d0 >>> 0 !== F.size || r.d1 >>> 0 !== F.read) return prev(h, r);
    this.log.push(['darksub', `the camera's own flash at ${h8(F.at)}, ${F.size} bytes, from ${h8(disasm(r.mdr))}: not read, status 0 (${gnd ? 'S-GNDSUM' : 'S-DARKSUB'})`]);
    return h.finish(r, { d0: 0 });
  }
  // H-STBSEQ (from bring_up, after H-STBINIT): STB_SEQ's module init natively, then its task started; it waits on its
  // queue. Checked: the init leaves the mechanism unit's +0x02c at 4 and the strobe unit's +0x024 at 1 (src/dev/mec.mjs, stbunit.mjs)
  stbseq_bring_up() {
    const lab = this.lab, S = STILL.stbseq, { mec, stbunit } = lab.sim.m.devices;
    lab.call(S.init, null, null, null, LIMIT);
    if (!mec || mec.mec.words.get(0x02c) !== 4 || stbunit?.words.get(0x024) !== 1) throw new TakeError(`H-STBSEQ: STB_SEQ's init ${h8(S.init)} left the units ${JSON.stringify([mec?.status(), stbunit?.status()])}`);
    const b = lab.sim.read(S.tid, 2), t = b[0] | b[1] << 8, e = lab.nk.entry(t);
    if (e !== S.entry || lab.nk.state(t) !== 0x10) throw new TakeError(`H-STBSEQ: STB_SEQ task ${t} has entry ${h8(e)} state ${lab.nk.state(t)}, not a dormant ${h8(S.entry)}`);
    lab.lt.allow.add(e);
    const [rc] = lab.nk.svc('act_tsk', { d0: t });
    if (rc !== 0) throw new TakeError(`H-STBSEQ: act_tsk(${t}) = ${rc}`);
    this.stbseq_tid = t;
    this.s.settle('H-STBSEQ');
    if ((lab.nk.state(t) & 0xF) !== 4) throw new TakeError(`H-STBSEQ: STB_SEQ (task ${t}) is not waiting after its start (state ${lab.nk.state(t)})`);
    this.log.push(['init', `STB_SEQ task ${t} waiting`]);
  }
  // S-STLCAP (from cam_request): StlRdy2's still request 7 (q the request, cb its completion): accepted; after the step
  // its event-0x100 slot with each of STILL.bits, then its completion
  still_cap(h, r, q, cb) {
    const lab = this.lab, slot = lab.sim.u32(q + 76) >>> 0, mask = lab.sim.u32(q + 128) >>> 0;
    // Live ND before its dark frames (DIGITAL_ND's comment; docs/hle-gaps/4.3.md 4.3.108): the completion alone, on
    // which TAKE_MAIN goes back to DigitalNd for them
    if (cb && !slot && !mask && lab.sim.read(TAKE_MAIN_E143.state, 1)[0] === DARK_READY && this.s.opts.mutant !== 'nd-nodark') {
      this.pending.push({ what: `S-STLCAP: the completion ${h8(disasm(cb))}(0, request) of the still request 7 before Live ND's dark frames`, run: () => lab.calls(disasm(cb), { d0: 0, a0: q }, undefined, undefined, LIMIT) });
      this.still_caps.push({ q, t_ns: lab.lab_time() });
      this.record({ task: 'TAKE_MAIN', queue: null, name: 'camera driver request 7 (Live ND, before its dark frames)', command: 7, parameter: q, token: null, sync: false, from: disasm(r.mdr), via: 'camera driver 0x502a4a46', answer: 'S-STLCAP: accepted (0), its completion after the step' });
      h.finish(r, { d0: 0 });
      return;
    }
    if (!cb || !slot || STILL.bits.some((b) => !(mask & b))) throw new TakeError(`S-STLCAP: the still request 7 at ${h8(q)} has the completion ${h8(cb)}, the event-0x100 slot ${h8(slot)} with the mask ${h8(mask)}: not the request whose slots were read`);
    // with S-ISMCU BC's own command 7 waits for the lens driver's event 32 (ismcu.mjs lensEvent), which the camera
    // driver's still sequence raises with the aperture drive it orders, before the exposure
    if (this.s.is_mcu && this.s.opts.mutant !== 'no-lensevent') this.pending.push({ what: 'S-STLCAP: the still sequence\'s lens event 32', run: () => lensEvent(this.s) });
    for (const b of STILL.bits) this.pending.push({ what: `S-STLCAP: the still request 7's event 0x100 bit ${h8(b)}: ${h8(disasm(slot))}`, run: () => lab.calls(disasm(slot), { d0: 0, d1: b, a0: q }, undefined, undefined, LIMIT) });
    this.pending.push({ what: `S-STLCAP: the still request 7's completion ${h8(disasm(cb))}(0, request)`, run: () => lab.calls(disasm(cb), { d0: 0, a0: q }, undefined, undefined, LIMIT) });
    this.still_caps.push({ q, t_ns: lab.lab_time() });
    this.record({ task: 'TAKE_MAIN', queue: null, name: 'camera driver request 7 (StlRdy2, the still 0x503b8462)', command: 7, parameter: q, token: null, sync: false, from: disasm(r.mdr), via: 'camera driver 0x502a4a46', answer: `S-STLCAP: accepted (0), then its event 0x100 bits ${STILL.bits.map(h8).join(' and ')} and its completion after the step` });
    h.finish(r, { d0: 0 });
  }
  // S-STLCAP on a series (SERIES' comment): HsContRdy's still request 7 (SERIES.next), as still_cap: accepted, its
  // event-0x100 slot with each of STILL.bits its mask asks for (0x100 always; 0x10 where TAKE's context +3122 is 1 or
  // 2), then its completion, after the step. The packet's type is 0, or 4 where +3122 is 3 (an HDR series', High Res
  // Shot's; X), for which the slot leaves out its call 0x503b2c44 and gives the same token 23
  still_next(h, r, q, cb) {
    const lab = this.lab, slot = lab.sim.u32(q + 76) >>> 0, mask = lab.sim.u32(q + 128) >>> 0, pk = lab.sim.u32(q + 64) >>> 0, t = lab.sim.read(pk, 2);
    const bits = STILL.bits.filter((b) => mask & b), type = t[0] | t[1] << 8;
    if (!cb || !slot || !(mask & 0x100) || (mask & ~(STILL.bits[0] | STILL.bits[1])) || (type !== 0 && type !== 4)) throw new TakeError(`S-STLCAP: HsContRdy's still request 7 at ${h8(q)} has the packet type ${type}, the completion ${h8(cb)}, the event-0x100 slot ${h8(slot)} with the mask ${h8(mask)}: not the request whose slots were read (${h8(SERIES.next)})`);
    for (const b of bits) this.pending.push({ what: `S-STLCAP: the next still request 7's event 0x100 bit ${h8(b)}: ${h8(disasm(slot))}`, run: () => lab.calls(disasm(slot), { d0: 0, d1: b, a0: q }, undefined, undefined, LIMIT) });
    this.pending.push({ what: `S-STLCAP: the next still request 7's completion ${h8(disasm(cb))}(0, request)`, run: () => lab.calls(disasm(cb), { d0: 0, a0: q }, undefined, undefined, LIMIT) });
    this.next_caps.push({ q, t_ns: lab.lab_time() });
    this.record({ task: 'TAKE_MAIN', queue: null, name: `camera driver request 7 (HsContRdy, ${this.highres_held() ? 'High Res Shot\'s next frame' : `the series' next still ${h8(SERIES.next)}`}, type ${type})`, command: 7, parameter: q, token: null, sync: false, from: disasm(r.mdr), via: 'camera driver 0x502a4a46', answer: `S-STLCAP: accepted (0), then its event 0x100 bits ${bits.map(h8).join(' and ')} and its completion after the step` });
    h.finish(r, { d0: 0 });
  }
  // whether TAKE_MAIN's open request is High Res Shot's: its own byte (HIGH_RES), set from the shot's settings after the
  // request and before the first capture. The application sends command 18 for SH1's, SH2's and silent Sequential's
  // series too (X), with the byte 0
  highres_mode() { return this.lab.sim.read(HIGH_RES, 1)[0] === 1; }
  // whether the open request is High Res Shot's: TAKE_EXEC 18, which silent Sequential and SH1 send too, with its byte 1
  highres_held() { return !!this.camapp.takepic_held?.highres && this.highres_mode(); }
  // S-RECPREPRO (SERIES' comment): REC's pre-process request, made by TAKE_MAIN at SERIES.prepro_sent's call (its
  // result r.d0): after the step REC_MAIN's own reader of the answer, on the slot the request took: the slot found by
  // the flag and state it was marked with, taken (its record's callback and status; the slot free), the callback called
  // with the status, which the request left 0 (REC_PREPRO_STLNML's done)
  series_prepro(r) {
    // (the same call comes for each frame of a handheld High Res Shot, answered where its merge is made, 4.3.104: TAKE_MAIN
    // waits for the answer before it hands on the next frame)
    if (![this.camapp.takepic_held, ...this.camapp.takepic_series].some((x) => x?.series) && !this.camapp.takepic_hand) return;
    const lab = this.lab, V = SERIES, rc = r.d0 << 16 >> 16, at = (V.at ??= slot_reader(lab.image));
    if (rc !== 0) throw new TakeError(`S-RECPREPRO: REC refused TAKE_MAIN's pre-process request (${rc}, from ${h8(V.prepro_sent)}): no slot of its packet ring (H-RECSHARED) or no post; the series' shot would wait for ever`);
    this.pending.push({ what: 'S-RECPREPRO: REC_PREPRO_STLNML\'s answer to the series\' pre-process request', run: () => {
      const b = lab.sim.read(V.flag, 2), buf = lab.alloc(new Uint8Array(V.packet), 4);
      const k = lab.call(V.slot_find, { d0: b[0] | b[1] << 8, d1: V.bit, a0: V.owner }, null, null, LIMIT).d0 & 0xFF;
      if (k > 1) throw new TakeError(`S-RECPREPRO: no slot of REC's ring holds the request for the flag ${b[0] | b[1] << 8} (0x5054e61b gives ${k})`);
      lab.call(V.slot_take, { d0: k, d1: 1, a0: buf }, null, null, LIMIT);
      const cb = disasm(lab.sim.u32(buf + at.callback) >>> 0), s = lab.sim.read(buf + at.status, 2), status = s[0] | s[1] << 8;
      if (cb !== V.callback || status !== 0) throw new TakeError(`S-RECPREPRO: the slot ${k} holds the callback ${h8(cb)} and the status ${status}, not TAKE's ${h8(V.callback)} and 0`);
      this.prepros += 1;
      lab.calls(cb, { d0: status }, undefined, undefined, LIMIT);
    } });
    this.log.push(['series', `REC's pre-process request (mode 0x2001) made; REC_PREPRO_STLNML's answer after the step (S-RECPREPRO)`]);
  }
  // TAKE_MAIN's message to ISEQ_MAIN (queue q, w its words) that no task of the lab takes: the pixel-shift merge's
  // without H-ISEQ's tasks (the mutant no-iseq), or another kind's; it ends the session by name. A Live GND shot (E146,
  // E147) is asked with High Res Shot's command 18 and hands its frame to ISEQ_MAIN too, with word 0 = 4, the
  // firmware's "half ND" (iseq_main_half_nd_send_msg, D; X), where the pixel-shift merge's is 2 (docs/hle-gaps/4.2.md 4.2.14)
  pixshift_merge(q, w, from) {
    const kind = w[0] & 0xFF;
    if (kind !== ISEQ_PIXSHIFT && kind !== ISEQ_HALF_ND) throw new TakeError(`TAKE_MAIN sends ISEQ_MAIN (queue 0x${q.toString(16)}) the message ${kind} [${w.map(h8).join(' ')}] from ${h8(from)}: not the pixel-shift merge's ${ISEQ_PIXSHIFT} or Live GND's ${ISEQ_HALF_ND}, not read: no picture is written`);
    const [what, job, where] = kind === ISEQ_HALF_ND ? ['Live GND', 'the composition of its exposures', '4.2.md 4.2.14'] : ['High Res Shot', 'the pixel-shift merge', '4.3.md 4.3.75'];
    throw new TakeError(`${what}: TAKE_MAIN hands a frame to ${job} (ISEQ_MAIN, queue 0x${q.toString(16)}, [${w.map(h8).join(' ')}] from ${h8(from)}), which the lab does not run: no picture is written (docs/hle-gaps/${where})`);
  }
  // S-TAKEBC: BC's API (a0 the record) from STILL.bc_from's call (StlRdy2's 7, the capture slot's 23): not run; after
  // the step (23: as the slot returns) its completion (+4) with the status 0 and the record. Anything else natively
  take_bc(h, r) {
    const lab = this.lab, rec = r.a0 >>> 0, b = lab.sim.read(rec, 2), command = b[0] | b[1] << 8, task = this.tids ? this.task() : null;
    // (by the call's return: commands 10 and 23 come from the capture request's slots, which cam.c's notifier calls
    // outside TAKE_MAIN; the mutants no-takebc: test_take_native.mjs still's control; bc23-native: test_isfault.mjs's)
    const mutant = this.s.opts.mutant;
    // with the IS controller's model (S-ISMCU, ismcu.mjs) 7 and 23 go to BC too; 50 (0x506ddf02) is still answered here
    if (this.s.is_mcu && (command === 7 || command === 23 || STILL.bc_from[disasm(r.mdr)] !== command)) {
      this.bc_native.push({ command, from: disasm(r.mdr), t_ns: lab.lab_time() });
      return lab.passthrough(r);
    }
    if (this.thr_frames && command === 54 && mutant !== 'bc54-native') {     // a through frame's (the header)
      this.bc_answers.push({ command, record: rec, t_ns: lab.lab_time() });
      h.finish(r, { d0: 0 });
      return;
    }
    if (STILL.bc_from[disasm(r.mdr)] !== command || mutant === 'no-takebc' || (mutant === 'bc23-native' && command === 23)) return lab.passthrough(r);
    const cb = lab.sim.u32(rec + 4) >>> 0;
    if (!cb) throw new TakeError(`S-TAKEBC: TAKE's BC command ${command} at ${h8(rec)} from ${where(r.mdr)} has no completion`);
    const run = () => lab.calls(disasm(cb), { d0: 0, a0: rec }, undefined, undefined, LIMIT);
    // the slot's command: once the slot has returned and before TAKE_MAIN runs; BC's driver completes it 3.6 us after
    // the request (X). After the settle instead, token 24 comes before 61 and 70, the record lookup 0x503afc3e logs
    // 0x25000402 and PLAY's work buffer then lies past the bank the lab backs: the shot kept its buffers (X; why, I)
    if (command === 23 && this.bc_due) this.bc_due.push(run);
    else this.pending.push({ what: `S-TAKEBC: BC's command ${command} completion ${h8(disasm(cb))}(0, record)`, run });
    // (a through frame's 50 comes for every frame of the live view: the first is recorded, the others are counted)
    if (this.thr_frames && command === 50 && ++this.bc_frames > 1) { h.finish(r, { d0: 0 }); return; }
    this.bc_answers.push({ command, record: rec, t_ns: lab.lab_time() });
    this.record({ task: task ?? 'TAKE_MAIN (a capture slot)', queue: null, name: `BC API command ${command}`, command, parameter: lab.sim.u32(rec + 12) >>> 0, token: null, sync: false, from: disasm(r.mdr), via: `BC ${h8(STILL.bc_api)}`, answer: `S-TAKEBC: not run; its completion ${h8(disasm(cb))} with status 0 after the ${command === 23 && this.bc_due ? 'slot' : 'step'}` });
    h.finish(r, { d0: 0 });
  }

  // ---- round 2 (docs/hle-gaps/4.1.md 4.1.6): TAKE's neighbours natively ----
  // install(): the neighbours' queues join the native ones (S-TAKEREQ no longer takes them)
  neighbours_install() {
    this.nb_tids = null;
    this.nb_queues = new Set();
    this.imd_caller = null;                // the caller of imd (0x502ce86d) whose post a native neighbour takes
    for (const t of Object.values(NB.tasks)) for (const q of t.queues) { this.native.add(q); this.nb_queues.add(q); }
    this.ae_writes = 0;                    // the AE result writer's native runs but the lab's own calls (S-EXPOSE): none in the lab's scenarios
    this.lab.observe(NB.ae_writer, (l, r) => { if (r.mdr === CALLER + 7) return; this.ae_writes += 1; this.log.push(['ae', `TAKE_EXPOSE's AE result writer from ${where(r.mdr)} in ${(this.tids && this.task()) || 'another task'}`]); }, 'H-TAKENBINIT (AE result writer)');
  }
  // H-TAKENBINIT, after H-TAKEINIT: TAKE_EXPOSE's module init natively, then both tasks started as USTART2's stage
  // starts them; each then waits (TAKE_EXPOSE on its queue, TAKE_POWER_MANAGER on its flag)
  neighbours_bring_up() {
    const lab = this.lab;
    for (const t of Object.values(NB.tasks)) if (t.init !== null) lab.call(t.init, null, null, null, LIMIT);
    const tid = (a) => { const b = lab.sim.read(a, 2); return b[0] | b[1] << 8; };
    this.nb_tids = {};
    for (const [k, t] of Object.entries(NB.tasks)) {
      const n = tid(t.tid), e = lab.nk.entry(n);
      if (e !== t.entry || lab.nk.state(n) !== 0x10) throw new TakeError(`H-TAKENBINIT: ${t.name} task ${n} has entry ${h8(e)} state ${lab.nk.state(n)}, not a dormant ${h8(t.entry)}`);
      lab.lt.allow.add(e);
      const [rc] = lab.nk.svc('act_tsk', { d0: n });
      if (rc !== 0) throw new TakeError(`H-TAKENBINIT: act_tsk(${n}) = ${rc}`);
      this.nb_tids[k] = n;
    }
    this.s.settle('H-TAKENBINIT');
    for (const [k, n] of Object.entries(this.nb_tids)) if ((lab.nk.state(n) & 0xF) !== 4) throw new TakeError(`H-TAKENBINIT: ${NB.tasks[k].name} (task ${n}) is not waiting after its start (state ${lab.nk.state(n)})`);
    this.log.push(['init', Object.entries(this.nb_tids).map(([k, n]) => `${NB.tasks[k].name} task ${n}`).join(', ') + ' waiting']);
  }
  neighbour_task(cur) {
    if (!this.nb_tids) return null;
    for (const [k, n] of Object.entries(this.nb_tids)) if (cur === this.lab.nk.tcb(n)) return NB.tasks[k].name;
    return null;
  }
  // TAKE_FUNC's synchronous request (imd) to a native neighbour: natively (its post is recorded by send, its reply
  // comes on TAKE_FUNC_IMDFUNC from the neighbour's task)
  neighbour_sync(h, r) {
    this.imd_caller = disasm(r.mdr);
    this.lab.passthrough(r);
  }
  // Round 2 (H-TAKEMAIN, S-THRTAKEOVER): TAKE_MAIN's and TAKE_MAIN_CP's tasks once started (main_tids), else null
  main_task() {
    if (!this.main_tids) return null;
    const cur = this.lab.lt.current();
    if (cur === this.lab.nk.tcb(this.main_tids.main)) return 'TAKE_MAIN';
    if (cur === this.lab.nk.tcb(this.main_tids.cp)) return 'TAKE_MAIN_CP';
    if (this.proxy_tid !== null && cur === this.lab.nk.tcb(this.proxy_tid)) return 'TAKE_PROXY';
    return null;
  }
  // (from install) TAKE_EXEC leaves S-MODACK; TAKE_MAIN's queues are native; the record of what TAKE_MAIN and
  // TAKE_MAIN_CP take ({dir 'in', task, queue, command, reply, token, parameter, state} for a request; a TAKE_POST or
  // mailbox message has status and no command; handler, TAKE_MAIN's handler of a TAKE_EXEC command); S-THRTAKEOVER
  install_main() {
    const lab = this.lab, M = TAKE_MAIN_E143, ca = this.camapp;
    this.main_tids = null;
    this.proxy_tid = null;
    this.thr_takeover_set = false;
    ca.module_queues.delete(TAKE_EXEC);
    for (const q of Object.keys(TAKE_MAIN_QUEUES)) this.native.add(Number(q));
    const words = (l, m, n) => [0, 1, 2, 3].slice(0, n).map((k) => l.sim.u32(m + 4 * k) >>> 0);
    const take = (rq) => {
      rq.state = lab.sim.read(M.state, 2).reduce((a, b, k) => a | b << 8 * k, 0);
      this.requests.push({ dir: 'in', ...rq });
      this.log.push(['command', `${rq.task} takes ${rq.queue} ${rq.command === null ? `status ${rq.status}` : `command ${rq.command}`} (reply queue ${rq.reply}, token ${h8(rq.token)}, parameter ${h8(rq.parameter)}) in state ${rq.state}`]);
    };
    lab.observe(M.exec_received, (l, r) => {
      const w = words(l, l.sim.u32((r.sp >>> 0) + 32) >>> 0, 4);
      take({ task: 'TAKE_MAIN', queue: 'TAKE_EXEC', command: w[2], reply: w[0], token: w[1], parameter: w[3] });
    }, 'H-TAKEMAIN (TAKE_EXEC)');
    lab.observe(M.post_received, (l, r) => {
      const w = words(l, l.sim.u32((r.sp >>> 0) + 28) >>> 0, 3);
      take({ task: 'TAKE_MAIN', queue: 'TAKE_POST', command: null, status: w[0] & 0xFFFF, reply: null, token: w[1], parameter: w[2] });
    }, 'H-TAKEMAIN (TAKE_POST)');
    // its mailbox (flag bit 1: the posts through 0x502ce7b7, a callback's token), 12 bytes as TAKE_POST's
    lab.observe(M.mbx_received, (l, r) => {
      if ((r.d0 >>> 0) !== 0) return;
      const w = words(l, l.sim.u32((r.sp >>> 0) + 28) >>> 0, 3);
      take({ task: 'TAKE_MAIN', queue: 'mailbox', command: null, status: w[0] & 0xFFFF, reply: null, token: w[1], parameter: w[2] });
    }, 'H-TAKEMAIN (mailbox)');
    lab.observe(M.cp.received, (l, r) => {
      const w = words(l, r.a2 >>> 0, 4);
      take({ task: 'TAKE_MAIN_CP', queue: 'TAKE_MAIN_CP', command: w[2], reply: w[0], token: w[1], parameter: w[3] });
    }, 'H-TAKEMAIN (TAKE_MAIN_CP)');
    lab.observe(M.handler, (l, r) => {
      const rq = this.requests.findLast((x) => x.dir === 'in' && x.task === 'TAKE_MAIN' && x.queue === 'TAKE_EXEC');
      if (rq) rq.handler = disasm(r.a1);
    }, 'H-TAKEMAIN (handler)');
    // TAKE's synchronous request from TAKE_MAIN to a queue whose task runs natively: natively (its post and the reply
    // are recorded by send); imd_from names its caller for the record
    lab.wrap(TAKE_E143.imd, (prev) => (h, r) => {
      if (!this.main_task() || !this.native.has(r.d0 & 0xFFFF)) return prev(h, r);
      this.imd_from = disasm(r.mdr);
      return lab.passthrough(r);
    }, null);
    if (ca.native_tra && !this.s.native_boot_through) this.thr_takeover();   // (not on the native route's kind 0, 4.1.30)
  }
  // S-THRTAKEOVER (control camapp 3; the header's round-2 paragraph): before the application starts
  thr_takeover() {
    if (this.camapp.thr_takeover_set) return;                                   // S-TAKEPIC's route set it (camapp.mjs)
    const lab = this.lab, T = THR_TAKEOVER, word = A(T.word), was = lab.sim.u32(word) >>> 0;
    lab.call(A(T.set), { d0: T.value }, null, null, LIMIT);
    if ((lab.sim.u32(word) >>> 0) !== T.value) throw new TakeError(`S-THRTAKEOVER: CapThr's state ${h8(lab.sim.u32(word))} after its setter, not ${h8(T.value)}`);
    this.thr_takeover_set = true;
    this.log.push(['init', `S-THRTAKEOVER: CapThr's state ${h8(was)} -> ${h8(T.value)}`]);
  }
  // S-TAKEREQ's answer to a request whose word 0 names TAKE_POST (0x63), where TAKE_MAIN takes 12-byte replies: after
  // the step {u16 status 0, token = word 1, 0} there. TAKE_MAIN's TAKE_POST branch (0x50399971..0x50399a86) looks the
  // token up in its state's reply table (row +16: [u16 token, handler], 0xffff ends it) and calls the handler with the
  // message, then its state step 0x50399acf; what a handler reads is its own, so only MAIN_REPLIES are answered
  main_reply(q, w) {
    const bc = this.still && this.task() === 'TAKE_MAIN' ? STILL.bc_exec.find((x) => x.queue === q && x.command === w[2] && x.token === w[1] && !(x.token === 62 && this.s.opts.mutant === 'no-bkt62')) : null;
    if (bc) return this.still_bc_exec(q, w, bc);                       // StlTake's BC_EXEC (the header's StlTake paragraph)
    const R = SERIES.rec;
    if (this.still && this.task() === 'TAKE_MAIN' && q === R.queue && w[2] === R.command && w[1] === R.token) {
      const u16 = (at) => { const b = this.lab.sim.read((w[3] >>> 0) + at, 2); return b[0] | b[1] << 8; }, mode = u16(R.mode_at), readout = u16(R.readout_at);
      if (mode !== R.mode && !(mode === R.live_mode && this.live_state())) throw new TakeError(`S-TAKEREQ: TAKE_MAIN asks REC_EXEC_MAIN ${w[2]} of Mode ${mode} (+${R.readout_at} ${readout}): not the Mode ${R.mode} read (${h8(w[3])})`);
      if (this.highres_held() && readout !== R.readout) throw new TakeError(`High Res Shot: TAKE_MAIN asks REC_EXEC_MAIN ${w[2]} of Mode ${mode} with the readout word ${readout}: not the merge's ${R.readout}`);
      if (mode === R.live_mode) this.live_developed(w[3] >>> 0, readout);
      this.pending.push({ what: `{0, 0x${w[1].toString(16)}, ${h8(w[3])}} -> TAKE_POST (REC_EXEC_MAIN ${w[2]}'s reply)`, run: () => this.reply(TAKE_POST, [0, w[1], w[3]]) });
      return `S-TAKEREQ: REC_MAIN's reply {0, token 0x${w[1].toString(16)}, parameter} to TAKE_POST (Mode ${mode}, +${R.readout_at} ${readout}: its work on the shot's readout is not run)`;
    }
    if (!MAIN_REPLIES.some((x) => x.queue === q && x.command === w[2] && x.token === w[1])) throw new TakeError(`${this.task()} asks ${this.name(q)} command 0x${w[2].toString(16)} with reply token ${w[1]} on TAKE_POST: no reading of what TAKE_MAIN's handler for that token reads`);
    this.pending.push({ what: `{0, 0x${w[1].toString(16)}, 0} -> TAKE_POST (${this.name(q)}'s reply)`, run: () => this.reply(TAKE_POST, [0, w[1], 0]) });
    return `reply {0, token 0x${w[1].toString(16)}, 0} to TAKE_POST`;
  }
  // S-TAKEREQ / S-TAKEBC: StlTake's BC_EXEC command (w its words): BC's reply {0, token, parameter} on TAKE_POST after
  // the step; for command 2 with a parameter then BC's driver completion, the parameter's word 0 (calls)
  still_bc_exec(q, w, bc) {
    const lab = this.lab;
    this.pending.push({ what: `{0, 0x${w[1].toString(16)}, ${h8(w[3])}} -> TAKE_POST (BC_EXEC ${w[2]}'s reply)`, run: () => this.reply(TAKE_POST, [0, w[1], w[3]]) });
    if (!bc.callback) return `S-TAKEREQ: BC's reply {0, token 0x${w[1].toString(16)}, parameter} to TAKE_POST`;
    // (HsContTake's in a High Res Shot on a tripod has no parameter: TAKE_MAIN's 0x503b2c9b clears it where its d0 is not
    // 1, and BC's handler takes none as no completion, `cmp 0,a1; beq` at 0x501400c7, D; docs/hle-gaps/4.3.md 4.3.93)
    if (w[3] >>> 0 === 0) return `S-TAKEREQ: BC's reply {0, token 0x${w[1].toString(16)}, 0} to TAKE_POST; no parameter, so no driver completion`;
    const cb = lab.sim.u32(w[3]) >>> 0;
    if (!cb) throw new TakeError(`S-TAKEBC: TAKE_MAIN's BC_EXEC command ${w[2]} has the parameter ${h8(w[3])} with no completion in its word 0`);
    this.pending.push({ what: `S-TAKEBC: BC_EXEC ${w[2]}'s driver completion ${h8(disasm(cb))}`, run: () => lab.calls(disasm(cb), { d0: 0 }, undefined, undefined, LIMIT) });
    this.bc_answers.push({ command: `exec ${w[2]}`, record: w[3], t_ns: lab.lab_time() });
    return `S-TAKEREQ: BC's reply {0, token 0x${w[1].toString(16)}, parameter} to TAKE_POST; S-TAKEBC: then its driver completion ${h8(disasm(cb))}`;
  }
  // H-TAKEMAIN (from bring_up, after H-TAKEINIT)
  bring_up_main() {
    const lab = this.lab, M = TAKE_MAIN_E143;
    if (this.thr_mode === 'on') this.ems1_bring_up();                                // (auto: at the first frame, thr_tick)
    lab.call(M.init, null, null, null, LIMIT);
    this.iseq_bring_up();
    const tid = (a) => { const b = lab.sim.read(a, 2); return b[0] | b[1] << 8; };
    const tids = { main: tid(M.main.tid), cp: tid(M.cp.tid) };
    for (const [k, t] of Object.entries(tids)) {
      const e = lab.nk.entry(t);
      if (e !== M[k].entry || lab.nk.state(t) !== 0x10) throw new TakeError(`H-TAKEMAIN: task ${t} has entry ${h8(e)} state ${lab.nk.state(t)}, not a dormant ${h8(M[k].entry)}`);
      lab.lt.allow.add(e);
      const [rc] = lab.nk.svc('act_tsk', { d0: t });
      if (rc !== 0) throw new TakeError(`H-TAKEMAIN: act_tsk(${t}) = ${rc}`);
    }
    this.main_tids = tids;
    this.s.settle('H-TAKEMAIN');
    for (const t of Object.values(tids)) if ((lab.nk.state(t) & 0xF) !== 4) throw new TakeError(`H-TAKEMAIN: task ${t} is not waiting after its start (state ${lab.nk.state(t)})`);
    this.log.push(['init', `TAKE_MAIN task ${tids.main}, TAKE_MAIN_CP task ${tids.cp} waiting`]);
    this.proxy_bring_up();
  }

  // H-EMS1INIT (with S-THRSRC's frames): the EMS1 driver's init natively, which the boot stage calls right before
  // TAKE_MOV's and TAKE_MAIN's (src/fw/facts.mjs ems1Init): it attaches IRQ 276 to the driver's handler on CPU 0
  // (0x501a5bbd) and powers the engine up and down (D). Only TAKE_MOV's frames make a job in the lab (0x503a7276,
  // 0x503a687b), and without the handler each one ends at the driver's watchdog, 1000 ms later, with 0x420000fe (X)
  ems1_bring_up() {
    if (this.s.opts.mutant === 'thrsrc-no-ems1init') return;       // the control
    const lab = this.lab, e0 = lab.kernel.errors.length, init = ems1Init(lab.image, TAKE_MAIN_E143.init);
    lab.call(init, null, null, null, LIMIT);
    if (lab.kernel.errors.length !== e0) throw new TakeError(`H-EMS1INIT: ${h8(init)} logs ${lab.kernel.errors.slice(e0).map(([c]) => h8(c)).join(', ')}`);
    this.camapp.ems1_ready = true;
    this.s.settle('H-EMS1INIT');
    this.log.push(['init', `EMS1's driver by ${h8(init)}`]);
  }
  // H-ISEQ (from bring_up_main; the header): the module's init and the four tasks' starts natively, in the boot stage's
  // order
  iseq_bring_up() {
    const lab = this.lab;
    if (this.s.opts.mutant === 'no-iseq') return;                  // the control
    this.gnd = ruleOf(lab.image, 'liveGnd', () => liveGnd(lab.image)) ?? null;
    const T = iseqTasks(lab.image, startsFor(lab.image)), tids = {}, entries = {};
    if (!T) throw new TakeError('H-ISEQ: the block starts no task named ISEQ_PROC');
    lab.call(T.init, null, null, null, LIMIT);
    for (const { name, word } of T.tasks) {
      const b = lab.sim.read(word, 2), t = b[0] | b[1] << 8, e = lab.nk.entry(t);
      if (lab.nk.state(t) !== 0x10) throw new TakeError(`H-ISEQ: ${name} (task ${t}, entry ${h8(e)}) has the state ${lab.nk.state(t)}, not dormant`);
      lab.lt.allow.add(e);
      const [rc] = lab.nk.svc('act_tsk', { d0: t });
      if (rc !== 0) throw new TakeError(`H-ISEQ: act_tsk(${t}) = ${rc}`);
      tids[name] = t; entries[name] = e;
    }
    this.s.settle('H-ISEQ');
    for (const [name, t] of Object.entries(tids)) if ((lab.nk.state(t) & 0xF) !== 4) throw new TakeError(`H-ISEQ: ${name} (task ${t}) is not waiting after its start (state ${lab.nk.state(t)})`);
    for (const q of Object.values(queueIds(lab.image, TAKE_E143.names, ISEQ_QUEUES))) this.native.add(q);
    this.iseq = { tids, entries, watched: false };
    this.log.push(['init', `${Object.entries(tids).map(([name, t]) => `${name} task ${t}`).join(', ')} waiting`]);
  }
  // Observers from TAKE_MAIN's first message of a pixel-shift merge on (a session without one makes no stop at them): a
  // frame as ISEQ_MAIN and ISEQ_PROC take it; the four tasks' image library requests, at the library's dispatch by kind;
  // and the pipeline job of each at its go, when the set-up has written all its words
  iseq_watch() {
    if (this.iseq.watched) return;
    this.iseq.watched = true;
    const lab = this.lab, E = this.iseq.entries, F = iseqFrames(lab.image, E.ISEQ_MAIN, E.ISEQ_PROC), L = ruleOf(lab.image, 'imageLibrary', () => imageLibrary(lab.image));
    if (!L) throw new TakeError('H-ISEQ: the image library\'s dispatch and go are not in the block');
    const frame = (task) => (l, r) => {
      this.iseq_frame = r.d0 >>> 0;
      this.requests.push({ dir: 'in', task, queue: task, command: ISEQ_PIXSHIFT, reply: null, token: null, parameter: this.iseq_frame });
      this.log.push(['command', `${task} takes the pixel-shift merge's frame ${this.iseq_frame}`]);
    };
    lab.observe(F.main_frame, frame('ISEQ_MAIN'), 'H-ISEQ (ISEQ_MAIN, a frame)');
    lab.observe(F.proc_frame, frame('ISEQ_PROC'), 'H-ISEQ (ISEQ_PROC, a frame)');
    lab.observe(L.dispatch, (l, r) => {
      lab.image_watch?.(l, r);                       // (the probe's observer, which this one takes the place of: imgwatch.mjs)
      const task = this.iseq_task();
      if (!task) return;
      this.iseq_job = { task, kind: l.sim.read((r.a0 >>> 0) + L.kind_at, 1)[0], frame: this.iseq_frame };
      this.requests.push({ dir: 'out', task, queue: null, name: 'image library request', command: this.iseq_job.kind, parameter: r.a0 >>> 0, token: null, sync: true, from: disasm(r.mdr), via: `the image library ${h8(L.dispatch)}`, answer: 'native' });
      this.log.push(['request', `${task}: an image library request of kind ${this.iseq_job.kind} (${h8(r.a0)}) for the frame ${this.iseq_frame}: native`]);
    }, 'H-ISEQ (the image library\'s request)');
    lab.observe(L.go, () => { if (this.iseq_task()) this.iseq_go(); }, 'H-ISEQ (the pipeline\'s go)');
  }
  // the ISEQ task that runs, or null
  iseq_task() {
    const cur = this.lab.lt.current();
    return Object.keys(this.iseq.tids).find((name) => cur === this.lab.nk.tcb(this.iseq.tids[name])) ?? null;
  }
  // an ISEQ task's pipeline job as its set-up left it. A frame's development to its luma runs where the merge of command
  // 18's shot is made (S-HANDLUMA, hireshand.mjs); any other, which src/dev/imgpipe.mjs refuses at the go, ends the session
  // here with what was asked; a program the device models goes on
  iseq_go() {
    const J = this.iseq_job, pipe = this.lab.sim.m.devices.imgpipe, job = pipe?.development() ?? null, hand = this.camapp.takepic_hand;
    if (job === null) return;
    const L = hand && J.kind === 0 ? pipe.lumaJob() : null;
    if (L && !L.skip) { hand.luma(J.frame, L); pipe.luma_go = true; return; }           // S-HANDLUMA
    throw new TakeError(`High Res Shot: ${J.task}'s image library request of kind ${J.kind} for the frame ${J.frame} of the pixel-shift merge is ${job}: the lab does not model it${L ? ` (${L.skip})` : ''}, no picture is written (docs/hle-gaps/4.3.md 4.3.85)`);;
  }

  // H-TAKEPROXY (from bring_up_main; the header): act_tsk alone, its init having run in TAKE_MAIN's; it waits on its flag
  proxy_bring_up() {
    const lab = this.lab, P = TAKE_MAIN_E143.proxy;
    if (this.s.opts.mutant === 'no-takeproxy') return;             // the control
    const b = lab.sim.read(P.tid, 2), t = b[0] | b[1] << 8, e = lab.nk.entry(t);
    if (e !== P.entry || lab.nk.state(t) !== 0x10) throw new TakeError(`H-TAKEPROXY: task ${t} has entry ${h8(e)} state ${lab.nk.state(t)}, not a dormant ${h8(P.entry)}`);
    lab.lt.allow.add(e);
    const [rc] = lab.nk.svc('act_tsk', { d0: t });
    if (rc !== 0) throw new TakeError(`H-TAKEPROXY: act_tsk(${t}) = ${rc}`);
    this.proxy_tid = t;
    this.s.settle('H-TAKEPROXY');
    if ((lab.nk.state(t) & 0xF) !== 4) throw new TakeError(`H-TAKEPROXY: TAKE_PROXY (task ${t}) is not waiting after its start (state ${lab.nk.state(t)})`);
    for (const q of Object.keys(TAKE_PROXY_QUEUES)) this.native.add(Number(q));
    const take = (queue, n) => (l, r) => {
      const m = (n === 4 ? r.a2 : r.a3) >>> 0, w = [0, 1, 2, 3].slice(0, n).map((k) => l.sim.u32(m + 4 * k) >>> 0);
      this.requests.push(n === 4 ? { dir: 'in', task: 'TAKE_PROXY', queue, command: w[2], reply: w[0], token: w[1], parameter: w[3] } : { dir: 'in', task: 'TAKE_PROXY', queue, command: null, status: w[0] & 0xFFFF, reply: null, token: w[1], parameter: w[2] });
      this.log.push(['command', `TAKE_PROXY takes ${queue} ${n === 4 ? `command ${h8(w[2])} (reply queue ${w[0]}, token ${h8(w[1])}, parameter ${h8(w[3])})` : `status ${w[0] & 0xFFFF} (token ${h8(w[1])}, parameter ${h8(w[2])})`}`]);
    };
    lab.observe(P.exec_received, take('TAKE_PROXY_EXEC', 4), 'H-TAKEPROXY (TAKE_PROXY_EXEC)');
    lab.observe(P.post_received, take('TAKE_PROXY_POST', 3), 'H-TAKEPROXY (TAKE_PROXY_POST)');
    this.log.push(['init', `TAKE_PROXY task ${t} waiting`]);
  }

  // H-TAKEMOV (the native route; TAKE_MOV_E143's comment): TAKE_MOV's init natively, then its task started; it waits
  // on its flag
  mov_bring_up() {
    const lab = this.lab, M = TAKE_MOV_E143;
    lab.call(M.init, null, null, null, LIMIT);
    const b = lab.sim.read(M.tid, 2), t = b[0] | b[1] << 8, e = lab.nk.entry(t);
    if (e !== M.entry || lab.nk.state(t) !== 0x10) throw new TakeError(`H-TAKEMOV: task ${t} has entry ${h8(e)} state ${lab.nk.state(t)}, not a dormant ${h8(M.entry)}`);
    lab.lt.allow.add(e);
    const [rc] = lab.nk.svc('act_tsk', { d0: t });
    if (rc !== 0) throw new TakeError(`H-TAKEMOV: act_tsk(${t}) = ${rc}`);
    this.mov_tid = t;
    this.s.settle('H-TAKEMOV');
    if ((lab.nk.state(t) & 0xF) !== 4) throw new TakeError(`H-TAKEMOV: TAKE_MOV (task ${t}) is not waiting after its start (state ${lab.nk.state(t)})`);
    this.log.push(['init', `TAKE_MOV task ${t} waiting`]);
  }

  // ---- the strobe natively (docs/hle-gaps/4.12.md 4.12.1; H-STBINIT, S-HOTSHOE; STB_E143 below the class) ----
  // install(): STB_EXTERNAL's queue joins the native ones (S-TAKEREQ no longer takes it); its reply to a requester is
  // recorded ({dir 'out', task 'STB_EXTERNAL', status, token}); the hot shoe's channel (shoe.mjs)
  stb_install() {
    const lab = this.lab, S = STB_E143;
    this.stb_tids = null;
    this.stb_props = false;                // H-STBPROP run at the strobe's bring-up (stb_props_bring_up)
    this.stb_taken = [];                   // the requests STB_EXTERNAL takes with a reply queue {t_ns, command, token}
    this.native.add(S.queue);
    this.shoe = new HotShoe(lab);
    lab.observe(S.reply, (l, r) => {
      const q = r.d0 & 0xFFFF, m = l.sim.u32(r.a0 >>> 0) >>> 0, w = [0, 1, 2].map((k) => l.sim.u32(m + 4 * k) >>> 0);
      this.record({ task: 'STB_EXTERNAL', queue: q, name: this.name(q), command: null, parameter: w[2], token: w[1], status: w[0] & 0xFFFF, sync: false, from: S.reply, via: 'OlyQeWr', answer: 'native: STB_EXTERNAL\'s reply to the requester', t_ns: l.lab_time() });
    }, 'H-STBINIT (reply)');
    // a request STB_EXTERNAL takes with a reply queue (its receive's return, the message at (44,sp)): after the step
    // lab time runs until it has replied (stb_wait), as the requester's own wait for the reply lets it run
    lab.observe(S.received, (l, r) => {
      if ((r.d0 | 0) !== 0) return;
      const w = [0, 1, 2].map((k) => l.sim.u32((r.sp >>> 0) + S.message + 4 * k) >>> 0), from = this.requests.length;
      if (w[0] === 0) return;
      this.stb_taken.push({ t_ns: l.lab_time(), command: w[2], token: w[1] });
      this.pending.push({ what: `STB_EXTERNAL's reply to command ${w[2]} (token ${w[1]})`, run: () => this.stb_wait(w[2], w[1], from) });
    }, 'H-STBINIT (request)');
  }
  // the requester waits for STB_EXTERNAL's reply: lab time runs in STB_STEP_MS slices until it is recorded, at most
  // STB_ANSWER_MS (a reply that takes longer stops the session: with nothing on the shoe the strobe's own timers make
  // it 1 + 64 + 20 ms after the request, D, docs/hle-gaps/4.12.md 4.12.1)
  stb_wait(command, token, from) {
    const lab = this.lab, t0 = lab.lab_time();
    const replied = () => this.requests.slice(from).some((r) => r.task === 'STB_EXTERNAL' && r.dir === 'out' && r.token === token);
    while (!replied() && lab.lab_time() - t0 < STB_ANSWER_MS * 1e6) this.shoe.run(STB_STEP_MS);
    if (!replied()) throw new TakeError(`H-STBINIT: STB_EXTERNAL has not replied to command ${command} (token ${token}) ${STB_ANSWER_MS} ms of lab time on (shoe ${JSON.stringify(this.shoe.status())})`);
  }
  // H-STBPROP before H-STBINIT: the strobe module's property table, which the session fills at its play bring-up in
  // the boot's place (src/lab/play.mjs stb_props_bring_up, docs/hle-gaps/4.3.md 4.3.48), must be filled before the
  // strobe's tasks start; rec.mjs's H-TAKEFILLS then does not fill it again
  stb_props_bring_up() {
    const rec = this.s.storage?.rec, P = this.s.stb_props;
    if (!P) throw new TakeError('H-STBPROP: the strobe module\'s property table is not filled at the play bring-up (src/lab/play.mjs stb_props_bring_up)');
    this.stb_props = true;
    if (rec) rec.stb_props = true;
    this.log.push(['init', `H-STBPROP: the strobe module's ${P.count} property rows filled by ${P.fill} at the play bring-up`]);
  }
  // H-STBINIT, after H-TAKEMAIN: the hot shoe's channel brought up (H-SIOMAP, S-HOTSHOE), then STB_HANDLER_PROC and
  // STB_EXTERNAL started with act_tsk as USTART2's stage starts them, in its order; each then waits (STB_HANDLER_PROC
  // on its flag, STB_EXTERNAL on its queue)
  stb_bring_up() {
    const lab = this.lab, tid = (a) => { const b = lab.sim.read(a, 2); return b[0] | b[1] << 8; };
    this.stb_props_bring_up();
    // STB_CHARGE runs since the play bring-up (play.mjs stb_charge_bring_up): what TAKE's tasks send it goes natively.
    // They send only while the charge is on, that is with a flash on the shoe whose charge the camera controls (X)
    if (this.s.stb_charge_queue != null) this.native.add(this.s.stb_charge_queue);
    this.shoe.bring_up();
    this.stb_tids = {};
    for (const [k, t] of Object.entries(STB_E143.tasks)) {
      const n = tid(t.tid), e = lab.nk.entry(n);
      if (e !== t.entry || lab.nk.state(n) !== 0x10) throw new TakeError(`H-STBINIT: ${t.name} task ${n} has entry ${h8(e)} state ${lab.nk.state(n)}, not a dormant ${h8(t.entry)}`);
      lab.lt.allow.add(e);
      const [rc] = lab.nk.svc('act_tsk', { d0: n });
      if (rc !== 0) throw new TakeError(`H-STBINIT: act_tsk(${n}) = ${rc}`);
      this.stb_tids[k] = n;
    }
    this.s.settle('H-STBINIT');
    for (const [k, n] of Object.entries(this.stb_tids)) if ((lab.nk.state(n) & 0xF) !== 4) throw new TakeError(`H-STBINIT: ${STB_E143.tasks[k].name} (task ${n}) is not waiting after its start (state ${lab.nk.state(n)})`);
    this.log.push(['init', Object.entries(this.stb_tids).map(([k, n]) => `${STB_E143.tasks[k].name} task ${n}`).join(', ') + ' waiting']);
  }

  // ---- round 3 (docs/hle-gaps/4.1.md 4.1.8): TAKE_FOCUS natively (H-TAKEFOCUS; the paragraph after the class) ----
  focus_task(cur) {
    if (!this.focus_tid) return null;
    return cur === this.lab.nk.tcb(this.focus_tid) ? FOCUS_E143.name : null;
  }
  // (from install) TAKE_FOCUS's queue leaves S-TAKEREQ: TAKE_FUNC's posts and TAKE's synchronous requests to it go
  // natively; what TAKE_FOCUS takes joins the record
  focus_install() {
    const lab = this.lab, F = FOCUS_E143;
    this.focus_tid = null;
    this.focus_ksync = false;          // the kernel's synchronous send to TAKE_FOCUS recorded, its post not yet seen
    this.native.add(F.queue); this.nb_queues.add(F.queue);
    this.native.add(F.post);
    lab.observe(F.received, (l, r) => {
      const m = (r.sp >>> 0) + 4, w = [0, 1, 2, 3].map((k) => l.sim.u32(m + 4 * k) >>> 0);
      this.requests.push({ dir: 'in', task: F.name, command: w[2], reply: w[0], token: w[1], parameter: w[3] });
      this.log.push(['command', `${F.name} takes command 0x${w[2].toString(16)} (reply queue ${w[0]}, token ${h8(w[1])}, parameter ${h8(w[3])})`]);
    }, 'H-TAKEFOCUS (command)');
    this.fcs_results = [];             // S-FCSREQ's single AFs {reader, command, status, armed, left, ended, t_ns}
  }
  // H-TAKEFOCUS (from bring_up, after H-TAKEMAIN): the two inits natively, then act_tsk; TAKE_FOCUS waits on its queue
  focus_bring_up() {
    const lab = this.lab, F = FOCUS_E143;
    if (!this.s.cpu1) this.af_lib_init();
    for (const at of F.inits) lab.call(at, null, null, null, LIMIT);
    if (lab.sim.read(F.ready, 1)[0] !== 1) throw new TakeError(`H-TAKEFOCUS: TAKE_FOCUS's ready byte ${h8(F.ready)} is ${lab.sim.read(F.ready, 1)[0]} after its inits, not 1`);
    const b = lab.sim.read(F.tid, 2), t = b[0] | b[1] << 8, e = lab.nk.entry(t);
    if (e !== F.entry || lab.nk.state(t) !== 0x10) throw new TakeError(`H-TAKEFOCUS: task ${t} has entry ${h8(e)} state ${lab.nk.state(t)}, not a dormant ${h8(F.entry)}`);
    lab.lt.allow.add(e);
    const [rc] = lab.nk.svc('act_tsk', { d0: t });
    if (rc !== 0) throw new TakeError(`H-TAKEFOCUS: act_tsk(${t}) = ${rc}`);
    this.focus_tid = t;
    this.s.settle('H-TAKEFOCUS');
    if ((lab.nk.state(t) & 0xF) !== 4) throw new TakeError(`H-TAKEFOCUS: task ${t} is not waiting after its start (state ${lab.nk.state(t)})`);
    this.log.push(['init', `TAKE_FOCUS task ${t} waiting`]);
  }
  // H-TAKEFOCUS's first step: the AF library's init at its boot stage's call (F.af_init), natively on CPU 0, where CPU 1 is not
  // native (H-CPU1TASKS runs the same call before it starts FCS_IMG_2NDCPU_MAIN, cpu1.mjs CPU1_STARTS), with the
  // lab's expected logs only (EXPECTED_ERRLOG: its settings reads' 0x1c005002, as under H-CPU1TASKS). Without it
  // the AF library's info pointer (0xa33d9520, set by its step 0x5099cbd9) stays 0, and TAKE_FOCUS's settings step
  // (0x508c388f, its call at 0x5099d44e) logs 0x31060016 (0x5082d911) for each command that reaches it
  af_lib_init() {
    const lab = this.lab, at = runtime(FOCUS_E143.af_init), c = lab.sim.read(at, 7);
    if (c[0] !== 0xDD) throw new TakeError(`H-TAKEFOCUS: the AF library's init site ${h8(FOCUS_E143.af_init)} is not a call d32`);
    const init = disasm((at + (c[1] | c[2] << 8 | c[3] << 16 | c[4] << 24)) >>> 0), e0 = lab.kernel.errors.length;
    lab.call(init, null, null, [c[5], c[6]], 200000);
    const logs = lab.kernel.errors.slice(e0).filter(([code]) => !EXPECTED_ERRLOG.has(code)).map(([code, , , w]) => `0x${code.toString(16)} at ${w}`);
    if (logs.length) throw new TakeError(`H-TAKEFOCUS: the AF library's init ${h8(init)} logged ${logs.join(', ')}`);
    this.af_init_ran = h8(init);
    this.log.push(['init', `the AF library's init ${h8(init)} (the call at ${h8(FOCUS_E143.af_init)}) on CPU 0`]);
  }
  // the kernel's synchronous send (0x5002e39d; TAKE_FOCUS's request API 0x506eab1f sends through it at 0x506ea9cc, with
  // the ready byte 1 every command but 0x601) from a probe task to TAKE_FOCUS's queue: natively, recorded once (its own
  // post, below, is not)
  focus_sync(h, r, task, path) {
    this.record({ task, queue: FOCUS_E143.queue, name: FOCUS_E143.name, command: r.d1 >>> 0, parameter: r.a0 >>> 0, token: null, sync: true, from: this.sender(r.mdr), via: path, answer: 'native' });
    this.focus_ksync = true;
    return this.lab.passthrough(r);
  }
  // (from send) a post round 3 lets through: the kernel's own post of focus_sync's message, and TAKE's event to the
  // application; true when handled
  focus_post(h, r, prev, task, q, via, w, from) {
    if (this.focus_ksync && q === FOCUS_E143.queue && via === FOCUS_E143.ksync_post) {
      this.focus_ksync = false;
      prev(h, r);
      return true;
    }
    if (q !== TAKE_EVENT.queue || (via !== TAKE_EVENT.via && via !== TAKE_EVENT.publish)) return false;
    this.record({ task, queue: q, name: this.name(q), command: null, event: w[1], parameter: w[2], token: null, status: null, sync: false, from, via, answer: `native: TAKE's event 0x${w[1].toString(16).padStart(8, '0')} to the application` });
    prev(h, r);
    if (w[1] === TAKE_COMPLETE) this.camapp.stack_complete();
    return true;
  }

  // ---- round 4 (docs/hle-gaps/4.2.md 4.2.3): cam.c's init and EXP natively (H-CAMINIT, H-EXPINIT; CAM_E143 below) ----
  // (from install) the record of what the camera driver does natively and of EXP's frame events: the switch's requests
  // from tasks other than TAKE's (cam_native), cam.c's error log, EXP's four frame callbacks, EXP_MOVIE's frame wait
  // and its answer on EXP_MOVIE_POST
  cam_install() {
    const lab = this.lab, C = CAM_E143;
    this.cam_inited = false;
    this.cam_fe_inited = false;       // round 5 (H-CAMINIT2)
    this.camfe = null;
    this.exp_tid = null;
    this.cam = { native: [], errlogs: [], lines: [], frames: [], waits: [], answers: [], power: [] };
    lab.observe(C.errlog, (l, r) => {
      this.cam.errlogs.push(r.d0 >>> 0);
      this.cam.lines.push([r.d0 >>> 0, r.d1 >>> 0, disasm(r.mdr)]);
      this.log.push(['cam', `cam.c's error log ${h8(r.d0)} (line ${r.d1 >>> 0}) from ${h8(disasm(r.mdr))}`]);
    }, 'H-CAMINIT (error log)');
    for (const [at, what] of C.exp.callbacks) lab.observe(at, () => {
      this.cam.frames.push(what);
      this.log.push(['cam', `EXP's frame callback ${h8(at)} (${what})`]);
    }, 'H-EXPINIT (frame callback)');
    // (EXP's flag wait C.exp.frame_wait is recorded by exp_flag_wait's hook, S-TAKEAE's since 4.1.31)
    lab.observe(C.exp.answer, (l, r) => {
      this.cam.answers.push(disasm(r.mdr));
      this.log.push(['cam', `EXP_MOVIE answers EXP_MOVIE_POST (from ${h8(disasm(r.mdr))})`]);
    }, 'H-EXPINIT (answer)');
    // round 6 (docs/hle-gaps/4.2.md 4.2.6): cam_seq_power.c's sequences, when something runs them natively (S-TAKECAM
    // answers TAKE's requests 6 and 5, so nothing in the probe's own flows does): each event its handlers take and
    // each power rail step, in order ({what 'on' / 'off', event, t_ns} and {what 'rail', step})
    for (const [at, what] of [[C.power.on, 'on'], [C.power.off, 'off']]) lab.observe(at, (l, r) => {
      this.cam.power.push({ what, event: r.d1 >>> 0, t_ns: l.lab_time() });
      this.log.push(['cam', `cam_seq_power.c's power-${what} takes event ${h8(r.d1)}`]);
    }, 'H-CAMINIT2 (power sequence)');
    lab.observe(C.power.rail, (l, r) => {
      this.cam.power.push({ what: 'rail', step: r.d0 & 0xFF });
      this.log.push(['cam', `the sensor's power rail step ${r.d0 & 0xFF} (from ${h8(disasm(r.mdr))})`]);
    }, 'H-CAMINIT2 (power rail)');
  }
  // A-CAMFE-9: how often BC's driver, not started in the lab, has refused the mechanism driver's command 35 (the status
  // 0x8206), by the error the mechanism driver's completions log for that status alone (0x50111226, 0x50111325)
  mec_refusals() { return this.cam_fe_inited ? this.lab.kernel.errors.filter(([c]) => c >>> 0 === MEC_REFUSED).length : 0; }
  // (from cam_request) the switch called from a task that is not TAKE's: natively, recorded (EXP_MOVIE's requests 8
  // and 7 once H-EXPINIT runs)
  cam_native(r) {
    const lab = this.lab, b = lab.sim.read(r.a0 >>> 0, 2), cur = lab.lt.current();
    const task = this.exp_tid !== null && cur === lab.nk.tcb(this.exp_tid) ? 'EXP_MOVIE' : 'another task';
    this.cam.native.push({ task, id: b[0] | b[1] << 8, record: r.a0 >>> 0, from: disasm(r.mdr) });
    this.log.push(['cam', `${task} makes the camera driver's request ${b[0] | b[1] << 8} from ${h8(disasm(r.mdr))} (native)`]);
    lab.passthrough(r);
  }
  // H-CAMINIT (from bring_up, before H-TAKEINIT): cam.c's first init natively, as USTART calls it (0x50024aa2, before
  // the lens init at 0x50024ab6 and TAKE_FUNC's at 0x50024c2d). It touches no device but the interrupt controller
  // (IRQs 146 and 147 attached through the timer API, X); checked: it returns 0, logs nothing and leaves the request
  // pool's free list non-empty (its head 0x6299726c not 0xffff)
  cam_bring_up() {
    const lab = this.lab, C = CAM_E143, e0 = this.cam.errlogs.length;
    const rc = lab.call(C.init, null, null, null, LIMIT).d0 & 0xFFFF;
    const head = lab.sim.read(C.pool, 2), h = head[0] | head[1] << 8;
    if (rc !== 0 || this.cam.errlogs.length !== e0 || h === 0xFFFF) throw new TakeError(`H-CAMINIT: cam.c's init ${h8(C.init)} returned ${rc}, logged [${this.cam.errlogs.slice(e0).map(h8)}], pool head 0x${h.toString(16)}`);
    this.s.settle('H-CAMINIT');
    this.cam_inited = true;
    this.log.push(['init', `cam.c's init ${h8(C.init)}: the request pool's head ${h}`]);
  }
  // H-CAMINIT2 (from bring_up, after H-TAKEINIT; only with the session's cam_fe opt-in, off by default;
  // docs/hle-gaps/4.2.md 4.2.5): cam.c's second init natively against S-CAMFE (src/dev/camfe.mjs, built here), as USTART
  // calls it (0x50024d80) after TAKE_FUNC's init and its tasks' start (0x50024c2d..0x50024c54) and before USTART2's
  // stage task (0x50024d9b). Its ten steps register the movie sequence's queues (0x5019868e) and run the front end's
  // init (0x5016efcd), which attaches the camera units' interrupts (IRQs 15-22, 24-42, 243-247). Checked: it returns 0,
  // cam.c logs nothing and it writes every register of S-CAMFE's program
  // H-MECINIT (just before it; docs/hle-gaps/4.2.md 4.2.27): the mechanism driver's two inits natively, which USTART
  // calls before cam.c's first (0x50024a73, 0x50024a7a). They build the driver's records in RAM and attach its IRQ 13
  // (0x5010b923), which the lens's sync needs: the lens driver programs the pulse channels through them. They touch no
  // register of the mechanism unit (X)
  cam_fe_bring_up() {
    if (!this.s.opts.cam_fe) return;
    const lab = this.lab, C = CAM_E143, e0 = this.cam.errlogs.length;
    this.camfe = new CamFe(lab.sim.m);
    for (const at of C.mec_inits) { lab.call(at, null, null, null, LIMIT * 25); this.s.settle(`H-MECINIT ${h8(at)}`); }
    const rc = lab.call(C.init2, null, null, null, LIMIT * 25).d0 & 0xFFFF;
    this.s.settle('H-CAMINIT2');
    const fe = this.camfe;
    if (rc !== 0 || this.cam.errlogs.length !== e0 || fe.regs.size !== fe.allowed.size) {
      throw new TakeError(`H-CAMINIT2: cam.c's second init ${h8(C.init2)} returned ${rc}, logged [${this.cam.errlogs.slice(e0).map(h8)}], wrote ${fe.regs.size} of S-CAMFE's ${fe.allowed.size} registers`);
    }
    this.cam_fe_inited = true;
    this.cam_fe_init = { writes: fe.writes, reads: fe.reads, regs: fe.regs.size };   // the init's own, for a test
    this.log.push(['init', `cam.c's second init ${h8(C.init2)}: ${fe.writes} writes and ${fe.reads} reads of S-CAMFE`]);
  }
  // H-CAMINIT3 (from bring_up, after H-EXPINIT; only with the cam_fe opt-in; docs/hle-gaps/4.2.md 4.2.27): cam.c's third
  // init 0x501553fa natively, as USTART2's stage calls it (0x501e94fd, after EXP's init at 0x501e90c4). It makes the
  // still sequencer's 51 event queues (0x5085e000, called at 0x50858667, into 0x62ad58a8..) and copies them to the array
  // 0x62ad7a18 (0x5085e3e0, called at 0x5085e57f), which cam_still_drv.c's sequences wait on. It touches no register of
  // the front end (X). Checked: it returns 0, cam.c logs nothing and every slot is filled
  cam_still_bring_up() {
    if (!this.cam_fe_inited) return;
    const lab = this.lab, C = CAM_E143, e0 = this.cam.errlogs.length;
    const rc = lab.call(C.init3, null, null, null, LIMIT * 25).d0 & 0xFFFF;
    this.s.settle('H-CAMINIT3');
    this.cam_still_queues = Array.from({ length: C.still_queues.n }, (_, i) => lab.sim.u32(C.still_queues.at + 4 * i) >>> 0);
    if (rc !== 0 || this.cam.errlogs.length !== e0 || this.cam_still_queues.includes(0)) {
      throw new TakeError(`H-CAMINIT3: cam.c's third init ${h8(C.init3)} returned ${rc}, logged [${this.cam.errlogs.slice(e0).map(h8)}], filled ${this.cam_still_queues.filter(Boolean).length} of ${C.still_queues.n} queues`);
    }
    this.log.push(['init', `cam.c's third init ${h8(C.init3)}: ${C.still_queues.n} event queues of the still sequencer`]);
  }
  // H-EXPINIT (from bring_up, after H-TAKENBINIT; with --cpu2 native only, as EXP's evaluation runs on CPU 2): what
  // USTART2's stage runs for EXP, in its order: IMG_PRECON's module init (0x502a49b3, the stage's call at 0x501e8ec0),
  // EXP's init (0x50553649, at 0x501e90c4), EXP_MOVIE (task 88) started with act_tsk (0x501e90f3) and EXP_MOVIE2 and
  // EXP_MOVIE3 started on CPU 2 through OlyTaSt (0x501e910e, 0x501e912f). The stage runs IMG_PRECON's init before
  // TAKE_MAIN's and EXP's init before TAKE_EXPOSE's act_tsk, which H-TAKENBINIT has made (I: TAKE_EXPOSE waits on its
  // queue, which nothing posts to before the application starts). EXP's queues EXP_MOVIE (0x17) and EXP_MOVIE_POST
  // (0x18) then go natively. Checked: each init returns 0, EXP_MOVIE waits, core 2 has started both tasks
  cam_exp_bring_up() {
    if (!this.s.cpu2) return;
    const lab = this.lab, X = CAM_E143.exp, tid = (a) => { const b = lab.sim.read(a, 2); return b[0] | b[1] << 8; };
    for (const at of X.inits) {
      const rc = lab.call(at, null, null, null, LIMIT * 10).d0;
      if (rc !== 0) throw new TakeError(`H-EXPINIT: the init ${h8(at)} returned ${rc}`);
      this.s.settle(`H-EXPINIT ${h8(at)}`);
    }
    const t = tid(X.movie.tid), e = lab.nk.entry(t);
    if (e !== X.movie.entry || lab.nk.state(t) !== 0x10) throw new TakeError(`H-EXPINIT: EXP_MOVIE task ${t} has entry ${h8(e)} state ${lab.nk.state(t)}, not a dormant ${h8(X.movie.entry)}`);
    lab.lt.allow.add(e);
    const [rc] = lab.nk.svc('act_tsk', { d0: t });
    if (rc !== 0) throw new TakeError(`H-EXPINIT: act_tsk(${t}) = ${rc}`);
    this.exp_tid = t;
    this.s.settle('H-EXPINIT EXP_MOVIE');
    // core 2 parks a task start whose entry it does not list (cpu2.mjs CPU2_TASKS): EXP's two servers join the list for
    // these two starts only, as the map is the process's and a later session in it must not inherit them
    for (const [, entry, name] of X.cpu2) CPU2_TASKS.set(entry, name);
    try {
      for (const [id, entry, name] of X.cpu2) {
        const r = lab.call(X.start_cpu, { d0: id }, null, null, LIMIT * 10).d0;
        this.s.settle(`H-EXPINIT ${name}`);
        if (r !== 0 || !this.s.cpu2.started.some(([at]) => at === h8(entry))) throw new TakeError(`H-EXPINIT: ${name} (0x${id.toString(16)}) not started on CPU 2 (OlyTaSt ${r}, core 2's starts ${JSON.stringify(this.s.cpu2.started)})`);
      }
    } finally { for (const [, entry] of X.cpu2) CPU2_TASKS.delete(entry); }
    if ((lab.nk.state(t) & 0xF) !== 4) throw new TakeError(`H-EXPINIT: EXP_MOVIE (task ${t}) is not waiting after its start (state ${lab.nk.state(t)})`);
    for (const q of X.queues) this.native.add(q);
    this.log.push(['init', `EXP_MOVIE task ${t} waiting, ${X.cpu2.map(([, , n]) => n).join(' and ')} started on CPU 2`]);
  }
}

// The strobe (docs/hle-gaps/4.12.md 4.12.1). USTART2's stage 0x501e8e84 starts STB_HANDLER_PROC (task 139, tid word
// 0x60042e3c, 0x501e8fbd), STB_CHARGE (task 35, 0x60042d6c, 0x501e8fd8) and STB_EXTERNAL (task 101, 0x60042df0,
// 0x501e8ff3) through OlyTaSt 0x5002c546, with no strobe module init before them. STB_EXTERNAL (0x501b7465) is queue
// 0x57's one reader and replies {u16 status, token, parameter} to the request's word 0 with OlyQeWr at 0x501b76fb
// (d0 the queue, a0 the descriptor {message, 12}); STB_HANDLER_PROC (0x501bb24a) runs the functions the strobe's
// timer handlers queue (0x501bb29c: ten slots at 0x62a29b4c, flag (0x6004317c) bit 1), among them the end of a
// channel-11 transfer (0x501b69cd -> 0x501b69fc), so STB_EXTERNAL's waits need it. STB_CHARGE is started earlier, at the
// play bring-up (src/lab/play.mjs stb_charge_bring_up, H-STBCHARGE, 4.7.66)
// (STB_EXTERNAL's loop receives 16 bytes {reply queue, token, command, parameter} into (44,sp) with OlyQeRd, its return
// at 0x501b759b with d0 0 for a message, 0x501b7585..0x501b7594)
const STB_E143 = {
  tasks: {
    handler: { name: 'STB_HANDLER_PROC', tid: A(0x60042E3C), entry: A(0x501BB24A) },
    external: { name: 'STB_EXTERNAL', tid: A(0x60042DF0), entry: A(0x501B7465) },
  },
  queue: 0x57,
  reply: A(0x501B76FB),
  received: A(0x501B759B), message: 44,
};
const STB_ANSWER_MS = 1000, STB_STEP_MS = 10;
// H-TAKEMOV: TAKE_MOV's init (USTART2's stage 2_d at 0x501e8f74, before TAKE_MAIN's init) and its task (task 0x70, the
// tid word 0x60042e06, started at 0x501e8f9c), whose loop (0x506e4326) waits on its flag (0x6004309a) for bit 1
// (0x506e458b) and bit 2 (0x503a7bd1: the function TAKE_FUNC left at 0x62a48498 through 0x503a7bb8)
const TAKE_MOV_E143 = { init: A(0x506E41FE), tid: A(0x60042E06), entry: A(0x506E4326) };
// Round 3, TAKE_FOCUS natively (docs/hle-gaps/4.1.md 4.1.8; `--take probe`, E143):
//   H-TAKEFOCUS after H-TAKEMAIN: TAKE_FOCUS's two inits natively in the boot's order, its interface's (0x506ea9d7,
//               USTART2's stage 0x501e8e84 at 0x501e9088: its context pointer 0xa33d9560 -> 0xa33d9564, the ready byte
//               0xa33d955c cleared, the UI_IN edge callback 0x506eac7a registered for 0x101 through 0x5014c420) and its
//               module's (0x509a0e37, the boot stage 0x501e94a5 at 0x501e9541: its context, the ready byte set to 1,
//               0x509a0eb5), then TAKE_FOCUS (task 104, 0x68) started with
//               act_tsk as that stage starts it (0x501e964f); it waits on its queue 0x5d (0x506ea9a8, timeout -1).
//               The AF library's own init (0x508bede6, the same stage's call at 0x501e9533) runs before them on CPU
//               0 where CPU 1 is not native (af_lib_init; with CPU 1 native H-CPU1TASKS runs it, cpu1.mjs; 4.1.40;
//               H-FCSAF runs three of its steps for MDET, docs/om1-subject-spec.md 5.7). TAKE_FOCUS's queue leaves
//               S-TAKEREQ: its commands run natively and it replies itself ({u16 status 0, token, parameter} to word
//               0, 0x506ea985, after every command, 0x509a13dc..0x509a13e7). With the ready byte 1 TAKE_FOCUS's request API
//               (0x506eab1f) sends every command but 0x601 synchronously through the kernel (0x506ea9cc; 0x601 it runs
//               in the caller's task, 0x506eabd7), where with the byte 0 it posts commands 0 and 0x700 with no reply
//               queue and logs any other before it sends it synchronously all the same (0x506eab3a..0x506eab75)
// Natively too, recorded: TAKE's event post 0x502ce5e6 to API_EVENT (the application's queue 6) and TAKE_MAIN's reply
// to the take request's requester (0x50399c4f). S-TAKECAM takes the camera driver's request 144 as it takes 148
const FOCUS_E143 = {
  name: 'TAKE_FOCUS', tid: A(0x60042DF6), entry: A(0x509A0EBE), queue: 0x5D,
  // TAKE_FCS_POST: the reply queue TAKE_FOCUS names in its posts to TAKE_EXPOSE (0x509af235..0x509af247, the word
  // 0x6004327c) and reads them back from (0x509af26e..0x509af279: 0x506ea9ba, the receive 0x5002c067, no timeout);
  // TAKE_EXPOSE's reply (0x50591717) goes there natively (docs/hle-gaps/4.1.md 4.1.32: AF-ON's 0xb00)
  post: 0x5C,
  received: A(0x509A0EF5),       // its receive's (0x506ea9a8 at 0x509a0eee) return: the 16-byte message at sp + 4
  reply: A(0x506EA9A5),          // its reply's (0x506ea985) OlyQeWr return
  inits: [A(0x506EA9D7), A(0x509A0E37)],
  af_init: A(0x501E9533),        // the AF library's init call 0x508bede6, in the stage just before 0x509a0e37's (0x501e9541)
  ready: A(0xA33D955C),          // the ready byte (0x506ea9d7 clears it, 0x509a0e37 sets it, 0x509a0eb5)
  ksync_post: A(0x5002E411),     // the kernel's synchronous send's own OlyQeWr return (its post of the message)
};
// S-FCSREQ: the AF library's two request queues, by id: their reader, the library's system that reader is, the reply
// queue the poster names
const FCS_REQ = {
  queues: {
    0x1C: { name: 'FCS_MOVIE_EXEC', reader: 'FCS_MOVIE', system: 1, post: 0x1D, post_name: 'FCS_MOVIE_POST' },
    0xA3: { name: 'FCS_IP_EXEC', reader: 'FCS_IP', system: 0, post: 0xA4, post_name: 'FCS_IP_POST' },
  },
};
const LOCK_START = 0x100;     // TAKE_FOCUS's command for the AFL's AF (docs/hle-gaps/4.1.md 4.1.8's table)
// S-FCSREQ's single AFs (docs/hle-gaps/4.4.md 4.4.19; D unless tagged): the commands RELEASE_READY_START starts by the
// focus mode (0x509a5b24..0x509a5f5a, 0x509a6130): 0x1100 S-AF, 0x1200 C-AF, 0x1b00 the starry sky AF, 0x1800 the preset
// focus. FCS_MOVIE runs the whole AF in its handler (0x5090bb80 for the first two, 0x5090c003, 0x5090be2c), then calls
// the library's report entry 0x50988b36 with a 16-byte record {u16 status, u8 how it is told, u16, u32, the area}, then
// its end 0x509889e1 with the request's end callback (the context's +12, 0x5090c4c5), and only then sends its reply
// (0x5090b3d7), for which the library's stop waits (0x508c314d). FCS_IP reports by the same entry and end (0x5091783f,
// 0x5091760d). The status is 0 in focus, 9984 not (0x508f6d86, 0x508f6f33, 0x509177c9; the first two can also give 2
// and 9991, the third 9990, 9991 and 9992, whose meaning is ?), and 0 always for the preset (0x5090be81); told 3 fills
// the block 0xa33d8bf0 and calls the request's result callback with it at once, 0 tells nobody
// (0x50989640..0x5098977c). The words +4 and +8 are 0 as in FCS_MOVIE's own hand-made records (0x5090bbe7..0x5090bbff);
// the entry reads +0, +2 and +12 alone (0x50988ce1).
// The C-AF is two commands (D, FCS_IP's handlers; X): 0x1200, one AF with its result and end like the others, and, once
// TAKE_MAIN has that end and sends TAKE_FOCUS 0x403 and 0x400, 0x1202, which follows the subject until one of the
// library's stop flags stands, then gives its end and its reply. The flags (stops) are four bytes, each read by a getter
// of one form, the abort's first: S1's release sets the first, the stop S2 makes the last (X). At S2 TAKE_FOCUS's 0x500
// makes that stop and waits with no time limit for the end callback, which counts only an end that comes after it: with
// 0x1202 replied to at once and no end S2 took no picture (X; the mutant caf-noend, test/test_afmodes.mjs). What it
// would report while it follows is not given
// What the stand-in gives is the status alone, by S-SCENE's live view (I), and its time, S1's step (I): the scan, the
// drive and the task's own set-up are not done
const FCS_AF = {
  commands: new Set([0x1100, 0x1200, 0x1800, 0x1B00]), preset: 0x1800, not_in_focus: 9984, told: 3, end_at: 12, wait_ms: 1000,
  report: A(0x50988B36), end: A(0x509889E1), area: A(0x508C5133), system: A(0x508C2B5B), system_load: 0x1F, aborted: A(0x508C01A4),
  follow: 0x1202, stops: null,                                  // (stops: stop_flags, at the first session)
};
// S-THRREADY (4.1.31): TAKE_FUNC_CP's command 85 (a live-view mode update, from TAKE_FUNC 29) waits on its flag
// (0x600431a0) for bit 0x400000 (0x5039c812..0x5039c828, where the request's +1 and +4 are 1); the bit's one setter
// 0x5039f1bb is called from the deferred call 0x506ddec0 (0x506ddf22, when 0x5039efe0() (0x62a3f392) is 1, (0x62a40fa6)
// is 1 and the guard (0x62a415bf) is 0, which it then sets, 0x506ddf2b), posted through 0x500503d4 by 0x506ddb3a /
// 0x506ddb0a, the callbacks TAKE_FUNC's through builder registers (0x506da07a, 0x506da222), which the through
// request's frame path reaches (I). The guard is cleared at the through's start (0x506d9b3b) and stop (0x503a51a4);
// the frame path's history word 0x62a4164c stays 0 while no slot of the request has run (X). The same flag and bit
// are waited on by TAKE_FUNC itself in the through start (command 25's 0x506d83f9, the same call form at 0x506d8927)
// where its argument's byte (40,sp) and its context's +232 both read 1 (0x506d88ff..0x506d8911, D; what they stand
// for is ?): a power-on in movie mode (the dial's Movie, E147's switch at a movie position) takes it, a still start does
// not (X, docs/hle-gaps/4.1.md 4.1.41); S-THRREADY answers it as TAKE_FUNC_CP's (wait_func)
// The wait at 0x5039c828 is in the live-view mode update 0x5039c70e, which TAKE_FUNC runs too, in its command 80
// (0x5039bb7e -> 0x5039c2bc -> 0x5039c70e). It waits while the context's bit 0x100000 is clear (0x5039c7ec), which the
// update sets behind the wait (0x5039c847): at the dial's Movie TAKE_FUNC_CP 85 did that at the dial's change, so
// REC's prepare does not wait; at the dial's P the prepare's own command 80 (TAKE_MAIN's 0x503c2e5b) is the first
// (X, docs/hle-gaps/4.3.md 4.3.63). The mutant thrready-cp-only leaves that one unanswered (the control)
const THR_READY = { wait: A(0x5039C828), wait_func: A(0x506D8927), bit: 0x400000, setter: A(0x5039F1BB), guard: A(0x62A415BF), history: A(0x62A4164C), ready: A(0x62A3F392) };
// S-THRFRAME (docs/hle-gaps/4.6.md 4.6.29; D unless tagged): three things the through's first frame does in TAKE, and
// that TAKE waits for between two pictures of a mechanical sequential. The lab's through request runs no frame (S-TAKECAM):
//   shown  0x62a415b8: the through builder sets it to 1 (0x506da1dd, 0x506da25d); the frame callback 0x506daed0 clears
//          it (0x506daf60) at the first frame whose flags have no 0x4000. TAKE_MAIN's ContWait (entry 0x503b44d9, then
//          token 91's 0x503b461f, 16 ms apart) goes on once 0x503a5140 no longer reads 1. The store is made here as the
//          callback makes it: the callback's other work needs the frame
//   idle   0x62a48608: whether TAKE_MOV has given back all five of its frame records: a frame's start takes one and
//          clears it (0x506e4ea8), the end of TAKE_MOV's work on it gives it back and sets it once all five are in
//          (0x506e4ef7). TAKE_FUNC 83 (the through's stop before the next picture) waits for it (0x5039ea1c..0x5039ea3b,
//          1 ms apart). The init leaves it 0 with all five in, so with no frame ever run it stays 0: here the two
//          functions run natively on one record, which is a frame TAKE_MOV had nothing to do for
//   seen   0x62a48609: whether TAKE_MOV has had a frame whose flags have none of 0xc000 and 0x800000 since the last
//          through start of TAKE_FUNC 84 cleared it (0x503a7c00): at the first one it sets bit 4 of TAKE_FUNC's flag
//          (0x5039ef66, for 0x62a3f2b9 1) and the byte (0x506e4745..0x506e476d, 0x506e47b7..0x506e47df). TAKE_FUNC 84
//          (the through between two pictures, for the AF of the next one) waits for the bit at 0x5039ed25 before its
//          live-view update and its reply. The setter runs natively, then the store
// When the first frame comes on the camera is not read (I: within a frame of the start; here after the step)
const THR_FRAME = {
  shown: { task: 'TAKE_MAIN', read: A(0x503A5140), at: A(0x62A415B8), before: 1, what: 'the through\'s first frame is shown (0x506daf60)' },
  seen: { task: 'TAKE_FUNC', read: A(0x5039ED25), at: A(0x62A48609), before: 0, set: A(0x5039EF66), what: 'TAKE_MOV has the through\'s first frame (0x5039ef66)' },
  idle: { task: 'TAKE_FUNC', read: A(0x503A7BEE), at: A(0x62A48608), before: 0, take: A(0x506E4EA8), give: A(0x506E4EF7), what: 'a through frame\'s record taken and given back (0x506e4ea8, 0x506e4ef7)' },
};
// S-THRSRC (docs/hle-gaps/4.2.md 4.2.18; D unless tagged): the frames of TAKE's through request, the camera driver's
// request 7 that TAKE_FUNC's through start makes (CAM_THROUGH). Its four event slots are TAKE's frame sequencer
// (0x506deee3..0x506e0363): it keeps one of six entries of 368 bytes a frame (0x62a41720) and calls TAKE_MOV's callbacks,
// the first stage of a frame its begin 0x506daed0, the end of its last one its done 0x506da82a, whose take job gives the
// frame's record back (0x506e4ef7). The driver calls a slot with one bit at a time (each compares d1 with single values,
// 0x506df07f..0x506df09a), in interrupt context (mvr's early start, inside bit 0x10, sets its flag 0x2012 with the
// interrupt's call only, 0x5045c551, which routes a flag of CPU 2 to it only there, 0x5002bd7b: from a task -25 (X)):
// bit 1 asks where the output goes, the slot answering in the event's block; bit 2 its end
//   slots   by event: the mask, the block's pointer in the request, and the slot's own instructions that name the frame's
//           record in the block (0xb00: mov (48,a0),d2; add F,d2 at 0x506df0ba; the grids: mov (24 or 28,a0),a1;
//           add F,a1 at 0x506dfabf and 0x506dfcfd; 0xd00: mov (44,a0),a1; mov (id,a1),d0 at 0x506df93a, a0 the
//           request + 4: the 0xb00 block's id). E143 744 and 128, E146 and E147 804 and 160
//   record  +0 the drive code, 0 the ordinary live view, +4 flags, +8 the frame's settings (0: the readers test it), +16
//           the rate, +18 over +20 the rate again (0x506da77d divides by +20), +36 the next frame's id, +40 its own. An id
//           is not 0, which the sequencer finds in its list of dropped ones (0x506e02ab, 0x506e02ef), nor the last one's
//   order   the record in all three blocks, bit 1 of 0xb00, 0x500, 0x600 and 0xd00, then 0xb00's 0x10 (the middle) and
//           0x10000, then bit 2 of the stages taken. All four bits 1 come before the first bit 2: a stage that is not
//           wanted is taken off an entry only with all four open (0x506df5ea), and a dropped frame's entry is freed by its
//           fourth refusal (0x506dffee). 0x10000 announces the next frame (0x506df67f): its request to BC (command 50)
//           calls the setter of TAKE_FUNC_CP's through frame bit where TAKE wants it (0x506ddec0, 0x506ddf22), what
//           S-THRREADY does in its place. Within that the order is the lab's (A-THRSRC-1)
// With +8 0 and TAKE's words of wanted consumers (0x62a41180, 0x62a41182) 0, as at P (X), no consumer starts. At Movie the
// first is 0x80 (X): the one consumer of that bit (0x506e4cbb) posts its own end, so nothing waits. The outputs' memory
// and the results in the blocks stay as they are (A-THRSRC-2). mvr answers TAKE_MOV's take job 0x9d15 (X), so the first
// frame is not 'seen' (S-THRFRAME keeps that one)
// With --mvr native (4.2.23) a movie's frames have the code, the rate and the settings of mvrec.mjs movie_frame
// (A-THRSRC-3) and come at the movie's rate, between two ticks too (thr_stop). Those the lab is late with, up to
// behind_ns, are made up apart_ns after each other: with no lab time between two the second finds MVR's mailbox full
// (0x9d08). MVR_MAIN takes a frame about 10 ms after its post (X), so TAKE_MOV's begin has no place for the fifth of a
// row: while recording that one is given again, `again` times at most, as it is late by the lab's doing alone
const THR_SRC = {
  frame_ns: 1e9 / 60, behind_ns: 1e9, apart_ns: 1e6, again: 20, rate: 60, size: 64, id: 40,
  slots: {
    b00: { ev: 0xB00, mask: 0x10193, block: 48, at: 65, code: [0xf8, 0x08, 0x30, 0xfa, 0xc2, null, null, 0xf1, 0xe9], imm: 5 },
    g500: { ev: 0x500, mask: 3, block: 24, at: 31, code: [0xf8, 0x24, 0x18, 0xfa, 0xd1, null, null], imm: 5 },
    g600: { ev: 0x600, mask: 3, block: 28, at: 31, code: [0xf8, 0x24, 0x1c, 0xfa, 0xd1, null, null], imm: 5 },
    d00: { ev: 0xD00, mask: 3, block: 56, at: 74, code: [0xf8, 0x24, 0x2c, 0xfa, 0x01, null, null], imm: 5 },
  },
};
// S-LVLOCKON (docs/hle-gaps/4.4.md 4.4.23; D unless tagged): the tracking frame's way to the display. At a frame's end
// TAKE_MOV asks LAF for the place of what it follows (0x506dae4f, a0 the frame's record; mdet_laf_get_dsp_coordinates
// 0x5082e2c0) and gives the record on to mvr, whose display stage for the live view (0x5045d252) copies {x, y, state,
// width, height} with two bytes of the record into a block of 12 (0x5043498a) and, where the first byte is 1 and the
// second is not (0x504347a5..0x504347b7), posts it to CPU 3's DISP_FRAME (0x5045215e, UP_LOCKON 0x50025764). mvr's
// stages are not run with the lab's frames, so the lab makes the two calls itself, once the frame's end has settled; where
// the three lie in the record comes from the stage's own instructions at 0x5045d29a. DISP_FRAME draws the frame
// (0x5100d7e7), and removes it, by the state alone: 0 none, 1 and 2 two colours
const lockOn = () => ({ filled: A(0x506DAE4F), stage: A(0x5045D29A), copy: A(0x5043498A), post: A(0x5045215E) });
// The three places in a frame's record: movbu (on,a2),d0; movbu (off,a2),d1; mov d3,a0, then the place's as add place,a2
// (E143, E146) or mov place,a1; add a2,a1 (E147)
function lockFields(sim, stage) {
  const b = sim.read(runtime(stage), 14), is = (f) => f.every((v, i) => v === null || b[i] === v), head = [0xFA, 0x42, null, null, 0xFA, 0x46, null, null, 0xF1, 0xEC];
  const place = is([...head, 0xFA, 0xD2, null, null]) ? b[12] | b[13] << 8 : is([...head, 0x95, null, 0xF1, 0x79]) ? b[11] : null;
  if (place === null) throw new TakeError(`S-LVLOCKON: mvr's display stage ${h8(stage)} is not the form read (${[...b].map((v) => v.toString(16)).join(' ')})`);
  return { on: b[2] | b[3] << 8, off: b[6] | b[7] << 8, place };
}
// TAKE_FOCUS's context pointer, its result and end relays and the words they call (TAKE_MAIN's tokens 2 and 3), which
// the native callbacks take (0x509aded9, 0x509af118): fcs_armed's record
const FCS_RESULT = { ctx: A(0xA33D9560), result_at: 108, end_at: 116, result_relay: A(0x509AD948), end_relay: A(0x509AF010) };
// the replies that go natively to whatever queue the request named: TAKE_FOCUS's, and TAKE_MAIN's to the take
// request's requester (0x50399c4f: {u16 status, token, parameter} through TAKE's send helper, whose call returns to
// 0x50399ca6; RdyFcsRdy1's token 5 sends it, 0x503c2c47)
const FOCUS_REPLIES = new Set([FOCUS_E143.reply, A(0x50399CA6)]);
for (const at of FOCUS_REPLIES) NB.replies.add(at);
// TAKE's event post 0x502ce5e6 (d0 the queue, d1 the event, a0 the parameter: {u16 0, event, parameter} through TAKE's
// send helper, whose call returns to 0x502ce613) to API_EVENT (queue 6, the application's)
// (the native route, 4.1.29) also the system's module event post's own OlyQeWr (0x503eaf3b: {u16, event, parameter}
// to the queue word 0x600431d0, API_EVENT; its return 0x503eaf6a), which TAKE_EXPOSE's task reaches at S1 at
// API_LEVER_SW_1 with the event 0x04030021 (X)
const TAKE_EVENT = { via: A(0x502CE613), queue: 0x06, publish: A(0x503EAF6A) };
// S-TAKECAM's request 144: RdyFcsRdy1's 0x503c2d08 makes it (0x503c2e21) once tokens 0 and 11 are in; the driver posts
// its handler 0x5015582d as a deferred call (IRQ 55's ring, 0x502a4b08), which queues a sequence item 144 (24 bytes
// from the driver's pool, its completion 0x50155a00) through 0x501524c0; what the item drives is not read
CAM_REQUESTS[144] = 'TAKE_MAIN RdyFcsRdy1, 0x503c2e21';
CAM_REQUESTS[145] = 'TAKE_MAIN RdyAbort, after BC_EXEC 38';   // (the native route, 4.1.28)
// request 8 from TAKE_FOCUS's task at the through start back from playback (the AF code's 0x50908a7d, its call's return
// 0x50908a84; X), with no completion: recorded and accepted, as 8 runs in the caller's task (0x501556fb, 4.2.3)
CAM_REQUESTS[8] = 'TAKE_FOCUS, the AF code 0x50908a84';
// requests whose handler calls no completion: 8's (0x501556fb..0x5015572b) reads the request's +12 and gives the movie
// sequence's dispatcher a kind-3 message, and never the +72 slot, which the AF code's request on its stack leaves
// unset (X: 0xa33d9591 there after the menu's close, which S-TAKECAM called before 2026-12-04, 4.1.29)
// S-STBCAM: the flash's metering frame, STB_SEQ's request 7 as E143's 0x501aef5f fills it (D): where it names the exposure
// {+6 Tv, +8 Sv, +10 Av}, the brightness result's settings (its shift at +234, on E146 and E147 at +238: shiftPlace),
// the strobe's settings (0: a frame without the flash) and the frame's block, and its event-0x100 slot's mask. The
// result's cells: from +16 of the buffer, a row's and a cell's bytes (0x501aacee, D). binned: the still read-out's
// 272 x 204 pixels a cell over the frame's 90 x 68 (I)
const STB_FRAME = { exposure: 4, ae: 16, strobe: 44, block: 180, mask: 0x20000, result: 16, cells: 18, row: 768, cell: 40, binned: 3, spot: [0.1, 0.1] };
// Where the brightness result's settings hold its shift, read from the code that writes it, `mov 6,dN; movbu dN,(place,a0)`
// (E143 0x501af06f, D)
function shiftPlace(image) {
  const from = A(0x501AEF5F), at = from - 0x50000000, c = image.subarray(at, at + 0x180), found = [];
  for (let i = 0; i + 6 <= c.length; i++) if ((c[i] & 0xF0) === 0x80 && c[i + 1] === 6 && c[i + 2] === 0xFA && (c[i + 3] & 0xF3) === 0x50 && (c[i] & 3) === (c[i + 3] >> 2 & 3)) found.push(c[i + 4] | c[i + 5] << 8);
  if (found.length !== 1) throw new TakeError(`S-STBCAM: ${h8(from)} sets the brightness's shift at ${found.length} places, not one`);
  return found[0];
}
// the brightness of mid-grey in the metering, its full scale, and the sensor's pixels, as camapp.mjs S-METER has them
const METER_TARGET = 627, METER_FULL = 4095, METER_SENSOR = [5208, 3906];
const CAM_NO_COMPLETION = new Set([8]);
// Request 8 asks for the running exposure: the driver fills the records the request's +4 and +12 point to. The lab runs
// no sensor sequence, so there is none, and until the Mark II's MDET (docs/hle-gaps/4.6.md 4.6.31) the records kept
// what the caller's stack held. The AF code copies +0 and +20 of the +12 record, the read-out mode's number, to where
// LAF's FCS call looks the mode up (0x508ce5d9 -> 0x502c63fc, D): X, 0x1c8e on E143 (above 24, which skips the look-up)
// and 4 on E147, which is no mode there (its table 0x6031e124 has 0..3, 6, 8, 64 and 200) and logged 0x14010001.
// The stand-in writes cam.c's own fixed answer, which the handler gives while the byte 0x629a7aed is 1, before the
// first exposure of a start by the +64 block: +0 the constant (E143 29, E147 30, read from the handler), +20 0
// (0x50155705..0x50155714, D). That it is the live view's mode is I; the +4 record stays unwritten, as there
const CAM_EXPOSURE = A(0x501556FB);
// Round 4, cam.c and EXP natively (docs/hle-gaps/4.2.md 4.2.3; `--take probe`, E143):
//   H-CAMINIT  before H-TAKEINIT: cam.c's first init (0x502a49ec, USTART's call at 0x50024aa2) natively: its error log
//              state (0x501504c0), its four pools (0x501529dc: the request pool's free list at 0x6299726c, not
//              built before, so request 148's handler logged 0x0a103000), the instances its sequence engine works on
//              (0x5015368b, 0x50150f69, 0x50152f4c, 0x50152495; I from their users) and two timer channels (0x50154a12:
//              the timer API 0x50064323 with 8 and 9, which attaches IRQs 146 and 147, X; 0x50154704). It touches no
//              other device (X). cam.c's second init (0x50155357, USTART's call at 0x50024d80) is not run: its tenth
//              step, the front end's init 0x5016efcd, writes the camera clock gate 0x9b500800, which the lab does not
//              model (X). S-TAKECAM stays for TAKE's requests: natively, with the first init, requests 148 and 144 are
//              accepted and queued as items of the sequence engine (0x501524c0), which nothing completes in the lab,
//              and request 6 logs 0x0a273000 (X; it is queued too once the second init's first nine steps have run)
//   H-EXPINIT  (with --cpu2 native) after H-TAKENBINIT: IMG_PRECON's and EXP's inits, EXP_MOVIE and its two CPU 2
//              servers, as test_expcb.mjs brought them up by hand (cam_exp_bring_up; EXP's init includes H-AEINIT's
//              table init 0x50560b29, which so runs a second time). EXP's requests to cam.c (8 and 7,
//              from EXP_MOVIE) then go natively and are recorded; EXP's frame callbacks (request 7's completion +72 and
//              the slots for the events 0x200, 0x300 and 0x400, +80, +84, +88) are observed. What fires them on the
//              camera is the front end (not read to an interrupt), so EXP_MOVIE waits on its flag 21
// Round 5, cam.c's second init (docs/hle-gaps/4.2.md 4.2.5; `--take probe` or `native` with the cam_fe opt-in, off by
// default):
//   H-CAMINIT2 after H-TAKEINIT: cam.c's second init natively against S-CAMFE (src/dev/camfe.mjs; cam_fe_bring_up);
//              without the opt-in it is not run (above). With it cam.c takes EXP_MOVIE's requests 8 and 7 without an
//              error, and since the sync generator runs (docs/hle-gaps/4.2.md 4.2.27) the movie sequence's frame step
//              calls EXP's callbacks 0x200, 0x300 and 0x400 every frame
// Round 6, cam.c's request 6 (docs/hle-gaps/4.2.md 4.2.6; no new stand-in). Requests 6 and 5 go to cam_seq_power.c, the
// module the second init's seventh step 0x5019c70f sets up (0x5015552a / 0x5015553b -> 0x50155ad9: a 24-byte record,
// +0 the kind 1 / 2, +8 the request's argument +3, +12 the completion relay 0x50155d90, +16 the request), which runs
// each as a chain of events on an event queue of its own (0x50150f8e(4, 1) / (5, 1); power-on 0x5019c843, handler
// 0x5019c8de, its table 0x602a29f8; power-off 0x5019ce1c, handler 0x5019ceaa, table 0x602a2af8). The power-on: the
// sensor's eight power rails (0x500236fe, steps 0..7 of the table 0x600472e0: a GIO port and a delay each) and, with
// an argument of 1 or 2, cam_mec_ctrl.c's item 13 for the mechanism driver beside them (TAKE_FUNC_CP's start passes
// 0, 0x502cda60); then the camera clocks (0x5019d213), four more ports, the configuration of SSG1's command unit (the
// SSG's requests 7 and 8, applied by 0x5019dc8f), three requests of cam_frame_driver.c (0x50171ade with 131), the
// units' set-up (0x5019d287) and the kind-7 sender 0x5019d460, which calls the front end's entry (hle-gaps/4.2.md 4.2.5),
// twice. Under cam_fe requests 6 and 5 run natively to their completion 0x502cd4d0 (CAM_FE_NATIVE; 4.2.27): the rails,
// the clocks, the command unit's batches, the units' set-up by the register DMA, SSG1's frame and the sensor's link.
// Without it S-TAKECAM answers them. cam_install records the sequences' events and rail steps (test_expcb.mjs
// camFrontEndSession)
const MEC_REFUSED = 0x15020001;   // the mechanism driver's error log for BC's status 0x8206 (A-CAMFE-9)
const CAM_E143 = {
  init: A(0x502A49EC),
  init2: A(0x50155357),          // cam.c's second init (USTART's call at 0x50024d80; H-CAMINIT2, round 5)
  init3: A(0x501553FA),          // cam.c's third init (USTART2's stage, 0x501e94fd; H-CAMINIT3)
  still_queues: { at: A(0x62AD7A18), n: 51 },   // the still sequencer's event queues, which it makes
  mec_inits: [A(0x50108FE0), A(0x5010FC72)],   // the mechanism driver's (USTART's calls at 0x50024a73, 0x50024a7a; H-MECINIT)
  pool: A(0x6299726C),           // the request pool's free-list head (u16; 0xffff: empty)
  errlog: A(0x501504D0),         // cam.c's error log (d0 the code, d1 the source line; X: the code reaches the kernel's)
  // round 6: cam_seq_power.c's event handlers (a0 the record, d1 the event) and the power rail step (d0 the step)
  power: { on: A(0x5019C8DE), off: A(0x5019CEAA), rail: A(0x500236FE) },
  exp: {
    inits: [A(0x502A49B3), A(0x50553649)],                                  // IMG_PRECON's module init, EXP's init
    movie: { tid: A(0x60042DD6), entry: A(0x50553697) },                    // EXP_MOVIE, task 88
    cpu2: [[0x2009, A(0x505536A4), 'EXP_MOVIE2'], [0x200A, A(0x505536B1), 'EXP_MOVIE3']],
    start_cpu: A(0x5002C546),    // OlyTaSt: a task start sent to its core
    queues: [0x17, 0x18],     // EXP_MOVIE, EXP_MOVIE_POST
    frame_wait: A(0x50585DC2),   // EXP's wait on a flag (d0 its id, d1 the bits), from 0x5056ba07 for flag 21
    answer: A(0x5057240C),       // EXP_MOVIE's answer on EXP_MOVIE_POST (0x50585ccc)
    // request 7's record 0x62a98a0c (0x5056a6e4): its completion and the callbacks the notifier 0x50155e66 calls by
    // event (slot +76 + 4 (n - 1) for event n << 8, its mask +128 + 4 (n - 1))
    callbacks: [[A(0x5056FD44), 'request 7 completion'], [A(0x5056FD61), 'event 0x200'], [A(0x5056FFF0), 'event 0x300'], [A(0x50570024), 'event 0x400']],
  },
};

// The queue ids (2026-12-05, docs/hle-gaps/4.1.md 4.1.34; D): the tables above give E143's. On E146 and E147 the CPU 0
// queues from TAKE_FUNC on sit one id higher (TAKE_FUNC 0x5f, TAKE_EXEC 0x5b, TAKE_POST 0x64; the api rule's TAKE_EXEC
// and TAKE_FUNC agree, src/fw/ports.mjs FACTS), the others not, so each is read by its name in the body's queue run
// (src/fw/facts.mjs queueIds at TAKE_E143.names) once per process, at the first TakeProbe, and the tables re-keyed; on
// E143 the reading is checked against them. The other cores' queues are not in that run. MOV_COMMAND 0x2001, SDET_EXEC
// 0x2005 and WB_MOV 0x2006 on CPU 2 and FACE_FD 0x3002 on CPU 3 keep E143's ids (X: the same posts from the same senders
// on E146 and E147, test_take_native.mjs); CA53_POWER_MNG_REQ on CPU 1 is read where TAKE_POWER_MANAGER loads it
// (ca53_queue): 0x1018 on E143 and E147, 0x1017 on E146 (X)
export const QID = {
  TAKE_FUNC: 0x5E, TAKE_FUNC_CP: 0x5F, TAKE_FUNC_CP_APPEVENT: 0x60, TAKE_FUNC_CP_POST: 0x61, TAKE_FUNC_POST: 0x62,
  TAKE_FUNC_IMDFUNC: 0xA7, BC_EXEC: 0x09, STB_EXTERNAL: 0x57, STB_SEQ: 0x58, TAKE_EXPOSE: 0x5B, TAKE_FCS_POST: 0x5C, TAKE_FOCUS: 0x5D,
  TAKE_POWER_MANAGER_EXEC: 0xD7, TAKE_POWER_MANAGER_POST: 0xD8, TAKE_EXEC: 0x5A, TAKE_POST: 0x63, TAKE_IMDFUNC: 0xA8,
  TAKE_MAIN_CP: 0xB8, TAKE_PROXY_EXEC: 0xC5, TAKE_PROXY_POST: 0xC6, EXP_MOVIE: 0x17, EXP_MOVIE_POST: 0x18, FCS_MOVIE_EXEC: 0x1C, FCS_MOVIE_POST: 0x1D,
  FCS_IP_EXEC: 0xA3, FCS_IP_POST: 0xA4, API_EVENT: 0x06, LENS_EXEC: 0x2E, REC_EXEC_MAIN: 0x47,
};
// FCS_RESULT's context offsets by the relays' own code (D): the result relay opens `mov (CTX),a0; mov (R,a0),a0`
// (fc a0 CTX; f8 20 R), the end relay `mov (CTX),d0; mov E,a0` (fc a4 CTX; 90 E): E143 108 and 116 (0x509ad948,
// 0x509af010), E146 96 and 104 (0x509c6a08, 0x509c7de7), E147's at its relays; CTX is FCS_RESULT.ctx on each
function relay_offsets(image) {
  const at = (a, n) => image.subarray(a - 0x50000000, a - 0x50000000 + n), u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
  const r = at(FCS_RESULT.result_relay, 9), e = at(FCS_RESULT.end_relay, 8);
  if (r[0] !== 0xFC || r[1] !== 0xA0 || u32(r, 2) !== FCS_RESULT.ctx || r[6] !== 0xF8 || r[7] !== 0x20) throw new TakeError(`S-FCSREQ: the result relay ${h8(FCS_RESULT.result_relay)} does not open with mov (${h8(FCS_RESULT.ctx)}),a0; mov (R,a0),a0`);
  if (e[0] !== 0xFC || e[1] !== 0xA4 || u32(e, 2) !== FCS_RESULT.ctx || e[6] !== 0x90) throw new TakeError(`S-FCSREQ: the end relay ${h8(FCS_RESULT.end_relay)} does not open with mov (${h8(FCS_RESULT.ctx)}),d0; mov E,a0`);
  return { result_at: r[8], end_at: e[7] };
}
// S-FCSREQ: the word of the AF library's system, by its getter's own code (FCS_AF.system: `movhu (W),d0; extb d0`, D)
function system_word(image) {
  const o = FCS_AF.system + FCS_AF.system_load - 0x50000000, b = image.subarray(o, o + 7);
  if (b[0] !== 0xFC || b[1] !== 0xAC || b[6] !== 0x10) throw new TakeError(`S-FCSREQ: ${h8(FCS_AF.system + FCS_AF.system_load)} is not the AF library's movhu (W),d0; extb d0`);
  return (b[2] | b[3] << 8 | b[4] << 16 | b[5] << 24) >>> 0;
}
// S-FCSREQ: the AF library's stop flags, by the code of the abort flag's getter and the three behind it (FCS_AF.aborted:
// `movbu (W),d0; cmp 0,d0; beq; mov 1,d0; bra; clr d0; retf`, 18 bytes each, D)
function stop_flags(image) {
  const form = [0xFC, 0xA8, null, null, null, null, 0xA0, 0x00, 0xC8, 0x06, 0x80, 0x01, 0xCA, 0x03, 0x00, 0xDE, 0x00, 0x00];
  return [0, 1, 2, 3].map((k) => {
    const o = FCS_AF.aborted - 0x50000000 + form.length * k, b = image.subarray(o, o + form.length);
    if (form.some((v, i) => v !== null && b[i] !== v)) throw new TakeError(`S-FCSREQ: ${h8(FCS_AF.aborted + form.length * k)} is not a getter of the AF library's stop flags`);
    return (b[2] | b[3] << 8 | b[4] << 16 | b[5] << 24) >>> 0;
  });
}
// the queue-name run's address on this body (src/fw/facts.mjs queueIds)
export const takeQueueNames = () => TAKE_E143.names;
let bound = false;
function ca53_queue(lab) {
  const o = CA53_PWR.post_site + CA53_PWR.load_at - 0x50000000, b = lab.image.subarray(o, o + 6);
  if (b[0] !== 0xFC || b[1] !== 0xAC) throw new TakeError(`CA53_POWER_MNG_REQ: ${h8(CA53_PWR.post_site + CA53_PWR.load_at)} is not TAKE_POWER_MANAGER's movhu (W),d0`);
  const w = lab.sim.read((b[2] | b[3] << 8 | b[4] << 16 | b[5] << 24) >>> 0, 2);
  return w[0] | w[1] << 8;
}
function bind_queues(lab) {
  if (bound) return;
  FCS_AF.system_word = system_word(lab.image);
  FCS_AF.stops = stop_flags(lab.image);
  const image = lab.image, read = queueIds(image, TAKE_E143.names, Object.keys(QID)), off = relay_offsets(image), ca53 = ca53_queue(lab);
  if (ON_LAB_MODEL) {
    const bad = Object.keys(QID).filter((n) => read[n] !== QID[n]);
    if (bad.length) throw new TakeError(`the queue run at ${h8(TAKE_E143.names)} gives ${bad.map((n) => `${n} 0x${read[n].toString(16)}`).join(', ')}, not take.mjs's E143 ids`);
    if (off.result_at !== FCS_RESULT.result_at || off.end_at !== FCS_RESULT.end_at) throw new TakeError(`S-FCSREQ: the relays read +${off.result_at} / +${off.end_at}, not FCS_RESULT's`);
    if (ca53 !== CA53_PWR.queue) throw new TakeError(`CA53_POWER_MNG_REQ: TAKE_POWER_MANAGER's post loads 0x${ca53.toString(16)}, not 0x${CA53_PWR.queue.toString(16)}`);
    bound = true;
    return;
  }
  Object.assign(FCS_RESULT, off);
  delete TAKE_REQ_QUEUES[CA53_PWR.queue];
  CA53_PWR.queue = ca53;
  TAKE_REQ_QUEUES[ca53] = 'CA53_POWER_MNG_REQ';
  const to = new Map(Object.keys(QID).map((n) => [QID[n], read[n]]));
  const re = (id) => to.get(id) ?? id;
  const rekey = (t) => Object.fromEntries(Object.entries(t).map(([k, v]) => [re(Number(k)), v]));
  TAKE_QUEUES = rekey(TAKE_QUEUES); TAKE_REQ_QUEUES = rekey(TAKE_REQ_QUEUES); TAKE_MAIN_QUEUES = rekey(TAKE_MAIN_QUEUES); TAKE_PROXY_QUEUES = rekey(TAKE_PROXY_QUEUES);
  FCS_REQ.queues = Object.fromEntries(Object.entries(FCS_REQ.queues).map(([k, v]) => [re(Number(k)), { ...v, post: re(v.post) }]));
  CP_POST = re(CP_POST); FUNC_POST = re(FUNC_POST); BC_EXEC = re(BC_EXEC); TAKE_EXEC = re(TAKE_EXEC); TAKE_POST = re(TAKE_POST);
  for (const t of Object.values(NB.tasks)) t.queues = t.queues.map(re);
  TAKE_AE.queue = re(TAKE_AE.queue); TAKE_AE.exp_queue = re(TAKE_AE.exp_queue); TAKE_AE.exp_post = re(TAKE_AE.exp_post);
  CA53_PWR.post = re(CA53_PWR.post);
  for (const m of MAIN_REPLIES) m.queue = re(m.queue);
  STB_E143.queue = re(STB_E143.queue);
  SERIES.rec.queue = re(SERIES.rec.queue); STILL.stbseq.queue = re(STILL.stbseq.queue); for (const x of STILL.bc_exec) x.queue = re(x.queue);
  FOCUS_E143.queue = re(FOCUS_E143.queue); FOCUS_E143.post = re(FOCUS_E143.post);
  TAKE_EVENT.queue = re(TAKE_EVENT.queue);
  CAM_E143.exp.queues = CAM_E143.exp.queues.map(re);
  Object.assign(QID, read);
  bound = true;
}
