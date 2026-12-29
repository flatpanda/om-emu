// S-CAMAPP: the camera application (CA_MAIN, task 58) running natively in every play session, with the stand-ins it
// needs below it. docs/om1-shutter-spec.md section 7 has the evidence (items 14 to 22 and on). The application maps the
// keys and takes the GUI from power-on to the shooting screen itself (the lab's own stand-ins for it, S-CAMSEQ and
// S-KEYMAP, are gone).
//
//   S-CAMAPP   the event broker init 0x502a48b6 and then the boot chain's HighLevel steps (create 0x50ab222a, init
//              0x50ab22bc, called at 0x501e9dbc / 0x501e9dd1), in the start tasks' order (docs/hle-gaps/4.6.md 4.6.3),
//              with the components (control camapp 2) act_tsk(57) (HIGHLEVEL_MAIN
//              0x50ab2293: the OXF main thread's event loop, which every HLS reactive's events wait for), act_tsk(58); the task entries they start are allowed,
//              the places the application reads module 9's state join S-TAKEOVER's readers, its output-device read
//              joins S-PROP's sites
//   S-LONGTIMER the system timer module's long timers: the HLS timer service hands timers of 1000 ms and more to it
//              through two API calls (timer number, ms; 0 ms stops), each a class of the module's: 0x5041fd71 class 0
//              (0x50424b4f), 0x5041fd0d class 1 (0x50424b25). When a timer runs out the module publishes the event of
//              its class and number, 0x03000000 | number for class 1 and 0x03010000 | number for class 0
//              (0x50424d0f..0x50424d1f, 0x50424e38..0x50424e4e; D, the same on all 19 bodies). The module's task
//              SC_TTIMER does not run here, so the application's 3 s and 1 s timers never ran out; S-LONGTIMER
//              publishes the event (0x50025095) once the lab time is due. Until 2026-12-24 it gave both classes the
//              base 0x03010000 and one place per number
//   H-AWAKE    of those timers, class 1's numbers 0 and 1 are the camera's own power saving: 1 the sleep (setting 32,
//              0x50b77ba7), 0 the power off (setting 115, 0x50b77b81), whose handler 0x50b7786f takes 0x03000001 and
//              0x03000000. When one runs out its event is withheld: the camera stays awake, as a session left alone
//              for a minute of lab time should. With the option sleep on they come: natively on E143, E146
//              and E147 (src/lab/sleep.mjs), through S-LONGTIMER on E144 and E148 (src/lab/standby.mjs)
//   S-WIFIMNGR (control camapp 3, E143, E146 and E147 by the rule wifiManager; docs/hle-gaps/4.10.md 4.10.7) the
//              wireless manager WIFI_MNGR, a CPU 1 task the lab does not run: its ready byte, which the application's
//              thread otherwise waits for without end, and its answers to a start of the Bluetooth and of Wi-Fi: the
//              pairing's fails, as with a radio that does not come up, and Device Connection's setup comes up
//              (A-WIFIAP). Where S-TRAACK answers the transactions (control camapp 1 and 2; E137 to
//              E148 by the rule bluetoothEnds; 4.10.12) the end of the start or stop instead, as the HLS component
//              posts it to the application, and of the setup the manager's two answers about Wi-Fi (4.10.17)
//   S-QRPAGE   (control camapp 1 and 2, E137 to E148; docs/hle-gaps/4.10.md 4.10.17) the page with the QR code of Device
//              Connection's setup, which the shooting component draws under the GUI's texts (src/lab/qrpage.mjs)
//   S-BOOTDONE (control camapp 2 only) the HLS components' boot completion: the camera base (Cab_CameraBase, vtable 0x60ef0b88) and the
//              still-shooting category (CtgStl_StillImageShooting, 0x60ef81d0) wait in their state 3 for event 415,
//              which the application's own HighLevel init sends as TRA 415 through the transaction exec (the event
//              of vtable 0x60dca154 built at 0x50ab2dda, the exec at 0x50ab2def, X), and S-TRAACK answered it at the
//              exec (with S-RPC in the receiver's place; control camapp 3 runs both natively); S-BOOTDONE
//              dispatches 415 to each that waits there, and 420 (the shooting mode, as OlyHfwOpeComRsbChangeMode makes it for mode
//              0x10000; its RSB request reaches the components through S-RPC's other entry, 0x50ac734c) to the camera
//              base waiting in its state 11. The camera base then creates the shoot mode
//              (ModSht_ShootMode), which creates the category, which creates Cmp_ShootingComponent. The sub-CPU status
//              read 0x5012b8b7 the component's constructor makes (SCPU 0x98e000c0 / 0xd0, not in the lab's SCPU) returns 0.
//              Off by default: with the components running the GUI shows its shooting panel over a black image area
//              (disp_shooting 1, docs/om1-shutter-spec.md section 7 item 40), why is ?
//   S-CPU3     (control camapp 2 only) the posts the running components make to CPU 3 (the display API's remote calls, api_disp.c 0x503e8bff ->
//              the inter-CPU post 0x50035b28, ring [3][0], function 0x5002587a) are taken off the ring and acknowledged
//              after each step, as if CPU 3's task had run them; nothing they ask for is done (the lab has no CPU 3)
//   S-MODACK   every request the application's API sender posts (OlyQeWr returning to 0x503eba07) to a module queue
//              is answered after the step with [status 0, token = word 1, word 3] to the reply queue in its word 0
//              (the layout of DISPLAY's replies, 0x501c48bf); every synchronous send (0x5002e39d) the lab's own stand-in
//              refuses returns E_OK. Nothing a module would write back is written. The message is taken, as the
//              module's task would take it off its queue: OlyQeWr returns E_OK without putting it in the kernel's
//              queue, which no task reads (until 2026-11-10 it was put there: PLAY_EXEC's queue holds two, and
//              camapp 3's third play request blocked the OXF main thread for good, docs/hle-gaps/4.3a.md 4.3.2). The
//              queues whose module the lab runs leave S-MODACK (install(): FILECLBK, UI_OUT_EXEC, AUD_EXEC, the
//              native lens's LENS_EXEC and LENS_COMMAND, TAKE's with --take probe). The GUI's send of a histogram's
//              columns to OSD_DRAW_CPU2 is drawn by that task's own code, called in its place (livehist.mjs)
//   S-MODPOST  (E143; E146 and E147 the two posts the lab reaches, by takeRequests; the other bodies
//              those, the E118 family the first alone, and the stops of a series and of an open exposure,
//              modpost_stops; every body but the TGs the zoom requests, modpost_zoom) the posts to S-MODACK's queues from
//              elsewhere than the API sender that the module's task would take (MODPOST_E143; docs/hle-gaps/4.1.md
//              4.1.11 enumerates the senders): the API layer's direct posts to TAKE_EXEC,
//              TAKE_FUNC and ZOOM_EXEC and 0x503a05fb's TAKE_FUNC command 29, of which the lab reaches two under
//              control camapp 3 (TAKE_FUNC 29 at the start, TAKE_EXEC 5 from the take API at S2); none names a reply
//              queue, so none is sent. OlyQeWr returns E_OK without putting the message in the kernel's
//              queue (until 2026-11-10 those two stayed there, one message each). Any other such post stays in the
//              queue, recorded, and the blocked-send guard names it when the queue is full (play.mjs check_sends)
//   S-TAKERDY  (takeRequests, the E118 family's own forms: takeProtocolOld; control camapp 3 without --take probe) what
//              TAKE_MAIN sends beyond S-MODACK's status for the take requests the sequence's take capability makes of
//              TAKE_EXEC (TAKERDY_E143; docs/hle-gaps/4.1.md 4.1.12): the take-ready request's reply is followed by
//              TAKE's module event 0x04080032, from which the application builds the sequence's TakeReadyFinish (794),
//              and the take-picture request (command 11), which TAKE_MAIN answers once the picture is taken, is
//              S-TAKEPIC's; only with that off is it taken and not answered. The stop of a take-ready (command 7) keeps
//              S-MODACK's reply, TAKE_MAIN's own status 0, from which the take capability builds StopTakeReadyDone
//              (793) and the sequence returns to its standby
//   S-TAKEPIC  (with S-TAKERDY, on with control camapp 3, the default of E143 since 2026-12-03 and of E146 and E147
//              since 2026-12-05: the session option camapp_take_reply, Player.take_reply; docs/hle-gaps/4.1.md 4.1.16,
//              4.3.md 4.3.30) the take-picture request (command 11) answered with TAKE_MAIN's own reply once the lab's
//              picture of the request's shot is recorded: the shot is the application's (the packet's +0, which
//              CapBuf_TakeBuff allocated natively through api_rec), so H-SHOTALLOC takes it instead of allocating a
//              second one and leaves its free to the application; H-TAKEFILLS fill it (the EXIF set among them),
//              REC records it, and then S-MODACK's reply {0, token, packet} goes to the request's reply queue, the
//              message TAKE_MAIN's still states send from their token-69 handler 0x503b6e00 through 0x50399c4f (D).
//              The sequence then takes TakePictureDone (791) in phase 106 and the rec view reads the shot's record
//              natively (X). Since 2026-12-02 (docs/hle-gaps/4.1.md 4.1.17) a release whose take-picture request
//              S-TAKEPIC holds is the native sequence's alone: S-RELSEQ posts none of S2's callbacks for it, and the
//              lab's picture is recorded at the capture's end (the exposure time after S2, or after the request
//              where it comes with no S2 in its step, as a touch release's does: 4.3.md 4.3.40; as S-RELSEQ's
//              END_SHOOTING_PICTURE was; I), followed by the reply and S-TAKECMPL's event. On the other bodies,
//              whose TAKE_MAIN the lab does not run, it keeps a release's requests itself: a
//              series' commands 12 or its one command 18, its stop, a BULB's end, and posts TAKE's events of the
//              exposures (takepic_list, takepic_burst, takepic_stop, takepic_event; docs/model-survey.md findings
//              199, 210, 216)
//   S-TAKECMPL (with S-TAKEPIC; docs/hle-gaps/4.1.md 4.1.17) TAKE's module event 0x04080033 after the take-picture
//              reply, as StlEnd2's deferred function 0x503b409c posts it (0x503b41ef: 0x502ce5e6 with the queue word
//              0x62a4b5b4, which Standby's command 11 copies from the packet's +4, 0x503b790c, and parameter 0; D):
//              the 12 bytes {u16 0, 0x04080033, 0} to the queue the packet names (6). The application's event
//              framework hands it to CapTak_NotifyTakeComplateObserver (vtable 0x60e67cb4, registered for the code at
//              0x50bc9cf1), which sends CapTak_Take event 124; its case 0x50bca7ab notifies the subject at +2680, where
//              the record controller's CmpSts_ObserverNotifyTakePictureComplete listens, and the sequence takes
//              TakePictureComplete (790) in phase 106 and goes on natively to STANDBY (X). On E146 and E147 the event
//              and the packet's offset are the rule's reads (takeComplete; docs/hle-gaps/4.1.md 4.1.19)
//   S-TAKEFREE (with S-TAKEPIC, E143, E146 and E147 by the rule takeFree; docs/hle-gaps/4.1.md 4.1.19, 4.1.21) REC_IMAGE's take-free module event 0x040800f0 for
//              the application's still record request (REC_EXEC_MAIN command 16), published before S-MODACK's reply:
//              the record controller's CmpSts_ObserverNotifyTakeFree builds TakeFree (788), and the application frees
//              the shot natively at the next S1 (TAKEFREE_E143's comment). S-RECVIEW on S-TAKEPIC's native route
//              follows the sequence's own REQUEST_DISPLAY_RECVIEW and END_RECVIEW (CBS_REQUEST_DISPLAY_RECVIEW), and
//              draws the picture the application asks REC_VIEW for (RECVIEW_REQUEST)
//   S-AFRESULT (with S-TAKEPIC, E143, E146 and E147 by the rule afResult; docs/hle-gaps/4.1.md 4.1.18, 4.1.21) TAKE_FOCUS's AF result at a half press: the module
//              event 0x04040024 (in focus) or 0x04040025 published through 0x50025088, as the AF library's result
//              callback 0x509ad97d publishes it before the take-ready's end (AFRESULT_E143; D). The sequence takes
//              CapAFL_Notify_OK / NG (781 / 780) in its READY and posts END_FOCUS itself, so S-RELSEQ leaves S1 (X)
//   S-DISPQ's replies (with the application): the replies the DISPLAY loop sends to queue 6 while S-DISPQ runs it
//              (play.mjs, 0x501c490c / 0x501c496d), which S-DISPQ records, go to queue 6 after the step, each followed
//              by a settle: the application's event task (entry 0x50abbf0c) reads that queue (0x503ebf63), and a reply
//              (id 0xf0000000 | slot << 16) frees its request slot's buffer (0x503ea264 -> 0x503ebae0 -> free at
//              0x503ebb3f, the 192 bytes 0x503eb91b allocated). Recorded only, every request's buffer stayed allocated
//              (X: 6 blocks a pass of S1, S2, the menu and playback; docs/hle-gaps/4.4.md 4.4.2). That the camera's reply
//              comes before the requester's next step is I (DISPLAY outranks the GUI)
//   S-DISPSYNC the release of the GUI's synced display updates: while the application's sync word for a panel is
//              set (CameraCommon::setDispSync, which E137's GUI asks for at the start), the GUI's update sends the
//              display manager a request of type 3, which leaves its buffers pending until an image sync names the
//              device (fact display.sync, src/fw/facts.mjs displaySync, which has the evidence). Their one sender, the
//              shooting sequence's stopRecView, does not run in an idle session, so E137's screen stayed one colour
//              and then showed only its wait clock (X). After the step (or idle slice) the lab releases each device
//              with such a request: the sync words of both panels cleared through the application's setter, as
//              stopRecView does, then the image sync of the fact's kind, the one whose event the manager takes in the
//              state the type-3 request leaves, which commits the pending buffers (D, displaySync has the manager's
//              table): kind 1 with the setter's both-panel value 2, and on the E118 family's display sync modules kind
//              0 with one call per panel (0, 1); on E120's record form the request's type (5, its async update) and
//              device are the record's fields, and the release passes a record of code 18, kind 0's, and the device
//              (the fact's record). stopRecView's kind 2 is not taken in that state: under it E137's screen came only
//              with its GUI's next update, a 250 ms redraw of a blinking item that the clear made an ordinary request,
//              and E125's GUI, which sends no further update, kept a one-colour frame (X); E122's composite had no OSD
//              plane enabled (X). The camera releases it with the image's next update: on the E118 family
//              DevDpc_DispCtrlBase's imageUpdate() clears a panel's sync word after its image update once
//              api_disp_Disp_Get_Wait_State answers 0, as setThroughPermit() and the still shooting component's
//              rcvShtDrawThrough() do (D, docs/model-survey.md finding 100); the lab runs no image update and releases
//              at the step's end (I: the camera's first one comes with its through image's start). The shooting component
//              also clears both words as it paints the GUI's background, before its reply; S-TRAACK's answer to that
//              request does the same (background_sync)
//   S-RVSTANDBY the rec view component in standby: the shooting components' RecView, which does not run, would
//              store its standby state (1) in the application's state word as its entryStandby does (fact recview,
//              src/fw/facts.mjs recViewStandby, which has the evidence); the word starts at 0, which getRecViewState
//              takes for a rec view. E142's GUI asks SubAppMdlRecview::isRecviewOn at the start (docs/model-survey.md has
//              the addresses); with the word 0 it posted EVT_REC_DISP_RECVIEW (index 155, 0xf005) where E137's posts
//              EVT_REQ_REC_DISP_INFO, and drew the rec view's items only ("4:3 RAW"), so its screen stayed one colour
//              under S-DISPSYNC (X). Set before the application starts; with it E142 draws its shooting screen (X).
//              That the camera's component is in standby at the start is I (its other states are a shot's rec view)
//   S-TRAACK   the HLS transaction layer's synchronous exec (0x50af7cb9 by calls, 0x50af7cbe by call) returns 0: no
//              local handler is ever registered (the request that would add one is never built, on the camera too), so
//              every transaction takes the remote path to the active state's components, where the shooting component
//              CmpSht_ShootingComponent_NEW answers TRA 990 and 991; it runs only with the HLS components (camapp 2),
//              and the remote channel answers 0xf0000001 (docs/hle-gaps/4.1.md 4.1.2, D). The request is consumed as the
//              exec consumes one itself: its senders allocate it (operator new) and leave it to the exec, which deletes
//              it through its own vt[1] (the event's delete, which honours its delete-after-consume flag) where a
//              local handler took it or no receiver is there, and hands it to the receiver on the remote path (D); so
//              S-TRAACK, in the remote receiver's place, deletes it through vt[1] natively before it returns (I: that
//              the receiver deletes it once dispatched). Without it every request stayed allocated (X: about 5 blocks
//              a second on the idle shooting screen, getHistogramData's 40-byte events). getHistogramData's transaction
//              is answered in the caller's struct, with the bins of the picture on the display (livehist.mjs,
//              docs/hle-gaps/4.2.md 4.2.15)
//   S-MOVAREA  with S-TRAACK: the area of the screen a touch may name, asked by the GUI at each touch on the shooting
//              screen, computed by the firmware's own function and put in the exec's reply (TOUCH_SHOOT's comment;
//              docs/hle-gaps/4.3.md 4.3.84)
//   S-RELSEQ   the modules' notifications of a release, as the callbacks the HLS shooting reactive posts for them
//              (0x50af4451, CBC_SHOOTING_COMMON): S1 down -> START_FOCUS, END_FOCUS(1, or 0 when the S-SCENE live view
//              is on and nothing focusable is under its AF point); S2 down -> START_SHOOTING_PICTURE, with the drive's
//              self timer START_SELF_TIMER and at its end START_EXPOSE and END_SELF_TIMER (release_timer), else
//              START_EXPOSE at once, then (at BULB when S2 goes up, bulb_end; LIVE TIME and LIVE COMP: liveshot.mjs; the
//              other brackets are errors, release_refused; a sequential drive's pictures and callbacks: series_start,
//              and Pro Capture's frames from S1 on: procap_start; before the OM-1 HDR1's and HDR2's one file, a
//              multiple exposure's and the ART bracket's files: release_picture, finding 219; on E144 and E148, whose
//              lens on the mount is native, Focus BKT's too, with the lens moved by the body's own functions:
//              focusbkt.mjs, docs/model-survey.md finding 207; a High Res
//              Shot's eight frames for one file: release_highres, high_frame, finding 218)
//              after the exposure time (S-SCENE's shutter in use, else 1/125 s) END_EXPOSE, END_SHOOTING_PICTURE,
//              START_RECVIEW, and END_RECVIEW after the camera's own rec view time (MODE_RECVIEW x 0.1 s, none at 0;
//              release_recview, docs/hle-gaps/4.3.md 4.3.83), then START_THROUGH_IMAGE_PROCESS, the through
//              image's restart after the rec view: the reactive posts it for the notification 1366 (its handler
//              0x50af4a63), which the through image capability and the sequence parts build (CapThr_ThroughImage,
//              CmpSqp_SequencePartsBase: the builder 0x50af2daf's callers 0x50bd2488, 0x50bd4fc5, 0x50c87ef1,
//              0x50cacf6b, D); that it comes right after the rec view's end is I. The GUIs of the E118 family, E142,
//              E140, E130, E133,
//              E145, E129 and E132 leave their rec view's display on it alone (EVT_REQ_REC_DISP_INFO 0xf001,
//              docs/model-survey.md finding 69): without it their screens kept no OSD after S2 (X). When the
//              application starts its function
//              RECORDING_MOVIE (27; observed at 0x51068e37, past its checks), the recording starts (START_READY_MOVIE,
//              END_READY_MOVIE, START_SHOOTING_MOVIE, START_RECORDING_MOVIE, with the dial at Movie the last one first,
//              MOVIE_START_DIAL, then UPDATE_SHOOTING_TIME(seconds) every second); the next
//              REC press ends it (STOP_SHOOTING_MOVIE, END_RECORDING_MOVIE: while recording the
//              application starts no function on the key), and so does the power lever's off (MOVIE_STOP). The
//              application takes only the callbacks in its translation table (0x5108226d, keyed by id - 2 at
//              0x613062e0): UPDATE_RECORDING_TIME (234) is not among them, and without START_SHOOTING_MOVIE the GUI
//              shows nothing while recording. During the movie the shooting phase
//              query (0x50ab57e9, 100 with no sequence controller) answers the phases the shooting component's sequence
//              would enter (MOVIE_PHASE), so getMovieState is 1 and the GUI lays out its REC mark and recording time.
//              Which notification each module sends, and when, is not known: the order follows the callbacks' names
//              but for a recording's start at the dial's Movie, which is the native sequence's.
//              S1's focus callbacks follow the focus mode as the sequence parts' own test does (HALF_AF's comment; on
//              every body since finding 200): in MF, or with the half-press AF off, none is posted. Under control camapp 3
//              with S-TAKEPIC an S2 whose take-picture request is held posts nothing (the native route, S-TAKEPIC's and
//              S-TAKECMPL's comments; docs/hle-gaps/4.1.md 4.1.17), an S1 whose take-ready S-TAKERDY finishes posts
//              none either (S-AFRESULT, 4.1.18), and since 2026-12-03 S-RELSEQ is retired on that route
//              altogether (relseq_retired; docs/hle-gaps/4.1.md 4.1.21): no S1 or S2 callback without a take request
//              in the step, a movie an error. Its role is control camapp 1's (and camapp 3's without S-TAKEPIC): there
//              no HLS component runs, and the callbacks' notifications have no builder outside the components (4.1.3).
//              Control camapp 3 with S-TAKEPIC is the default on E143, E146 and E147 (CAMAPP_DEFAULT; 4.3.30, 4.1.41), so
//              there S-RELSEQ is retired on the default path; camapp 1 (--camapp 1, and every other body's default) keeps it.
//              A tap in the live view (the touch shutter) starts the same release, S1 and S2 at once, from the
//              application's own request for it, notifyGesture (TOUCH_SHOOT's comment)
//   S-SEQSTANDBY (E143, control camapp 1 (--camapp 1 since 2026-12-03), where no sequence controller exists) the sequence parts' standby at
//              OlyHfwOpeShoot's gate 0x50ab5f6f (STANDBY_GATE_RETURN's comment): the gate's phase query answers 101
//              while S-RELSEQ's release sequence is at rest, so Shooting::setFocusModeChange writes MODE_AF_CHANGE
//              and the AF mode follows the Fn lever. On E137, E142, E140, E145, E133, E130, E129 and E132 (control
//              camapp 1) the same standby at endShootingService's gate (SHOOTING_END_GATE's comment), without which
//              PLAY left the shooting service running and its start was not entered again
//   H-DEFERHOLD (S-RELSEQ's bodies, and under control camapp 3 every body but E143) an event the application defers by posting it to itself again is held between two
//              of its passes, so lab time and S-RELSEQ's next callbacks go on (EVENT_AGAIN's comment)
//   S-AEBKT    (control camapp 1, and S-TAKEPIC's own series under camapp 3: takepic_open_run) the AE bracket's
//              frames, step and next place in the properties the exposure plan reads, which the application and TAKE
//              write on the camera: the plan natively gives each frame its Tv and Av (aebkt_sync, aebkt_next;
//              docs/model-survey.md finding 185); an HDR bracketing's (3, 5 or 7 files) go the same way (hdr_set,
//              finding 207); HDR1's and HDR2's have the plan's own steps (merge_plan, finding 219)
//   S-SHUTTERSND (a host that plays sound: PlaySession.audio, src/lab/audio.mjs) the mechanical shutter's sound,
//              which on the camera is the mechanism's, synthesized (src/lab/shuttersnd.mjs): an open click at each
//              release's START_EXPOSE and a close click at its END_EXPOSE's due time, the shutter time in use later
//   S-AFLOCK   (E143, E146, E147, while UI_OUT runs: H-UIOUTSTART) the AF lock as the shooting sequence, the take
//              capability and the AF module would hold it, fed from S-RELSEQ's focus callbacks (see TAKE_STATUS_SET):
//              S1 down sets the still sequence's READY bit in the shared take status, END_FOCUS(OK) its READY_FINISH bit
//              and the take information's isFocus, and the AF module's state getter answers indicator 1; S1 up clears
//              them.
//              Where S1 runs no AF (HALF_AF's comment) READY_FINISH's bit follows READY's at once, with no isFocus,
//              no indicator and no AF lock callback.
//              It also posts the AF lock's callback, CBS_AF_LOCK(1) after END_FOCUS(OK) and CBS_AF_LOCK(0) at S1 up,
//              whose 0 re-arms the GUI's beep (CBS_AF_LOCK's comment). The application's own changedFocus then plays
//              the AF beep natively down to UI_OUT's sound request and, with the audio hardware, to the audio port
import { FirmwareError, where, runtime, disasm, SP } from './hle.mjs';
import { Standby } from './standby.mjs';
import { OPENED_WORD, HDMI_MASK, HDMI_CHANNEL, VSC_CHANNEL, PROP_GET, OLYQERD, TASK_STACKS, TASK_CALLERS, LATER, DEVICE, K3, SYNC_SEND, DISPLAY_QUEUE } from './display.mjs';
import { AssertionError, ValueError } from './errors.mjs';
import { RPC_ENTRIES, SET_EVENT, TAKEOVER_READERS, bootFacts, more_module_queues } from './menu.mjs';
import { packRegs } from './sim.mjs';
import { pack, unpack } from '../util/bytes.mjs';
import { hex, hex8 as h8 } from '../util/hex.mjs';
import * as SC from './scene.mjs';
import { lensOf, stepOf, apertures, focalOf, varies } from './lenses.mjs';
import { LiveHist } from './livehist.mjs';
import { PlayHist, histogram_request } from './playhist.mjs';
import { PlayPictures } from './playpic.mjs';
import { drawnScale, drawnSize } from './stillrows.mjs';
import { qrAsked, qrCode, qrPage } from './qrpage.mjs';
import { jpegOfFrame } from './jpeg.mjs';
import { COMBINE, sourceGain, sumPictures } from './multiexp.mjs';
import { RAW_EDIT, RawEdit } from './rawedit.mjs';
import { mergeBracket } from '../fw/facts-bracket.mjs';
import { ART_MODE } from './artbkt.mjs';
import { KIND_STACK, KIND_TRIPOD, PC as TO_PC } from './rec.mjs';
import { CHUNK_PICTURES, movFile, MovLimit, MOV_RATES, headOf, wholeChunks } from './movfile.mjs';
import { HlsMedia, MEDIA_NO_MOUNT, MEDIA_NOT_PRESENT, MEDIA_OK, STATUS_PROTECT, mountedStatus } from './media.mjs';
import { SubjectFrames } from './subject.mjs';
import { LvMagnify } from './lvmagnify.mjs';
import { LvPeaking } from './lvpeaking.mjs';
import { MdetDl } from './mdet.mjs';
import { ShutterSound, shutterModeSite } from './shuttersnd.mjs';
import { TakeProbe, THR_TAKEOVER, STILL_STEP_MS, BASE_SEQUENCE, answerQueue } from './take.mjs';
import { dispsyncFacts, observeDispsync, releaseDispsync } from './dispsync.mjs';
import { PlayModule } from './playmod.mjs';
import * as PI from './playindex.mjs';
import { MEMO_RECORD, PlayRecord } from './playrec.mjs';
import * as PM from './playmovie.mjs';
import { AUDIO_MAX_S } from './audio.mjs';
import { zoomLimit, zoomTo, zoomMove, zoomWindow, squareView, zoomFrame, enlargeRecord } from './playzoom.mjs';
import { A, MODEL, ON_LAB_MODEL, MODEL_INFO, IMAGE_BASE, knob, fact, isUnmapped } from '../fw/model.mjs';
import * as K from './kernel.mjs';
import { RECVIEW_E143, ZOOM_STEPS_E143, ENLARGE_STATUS_E143, CBS_E143, RELEASE_E143, TOUCH_SHOOT_E143, LENS_ZOOM_TABLE_E143, LENS_FOCUS_E143, LENS_DRIVER_E143, AE_PLAN_FIELDS_E143, AE_RESULT_E143, AE_METER_E143, AE_LOOP_E143, AE_SMOOTH_E143, ANIMATION_END_E143, CARD_DETECT_E143, STILL_E143, INDEX_RECORD_E143, DCF_COUNTS_E143, ERASE_E143, PICTURE_EDIT_E143, PC_PD_NAME, TAKE_REQUESTS_E143, TAKE_COMPLETE_E143, MOVIE_FRAMES_E143, MOVIE_LEFT_E143, MOVIE_TIMECODE_E143, MOVIE_FILE_E143, MOVIE_ZOOM_E143, MOVIE_RATE_CODES, MOVIE_RATES, AF_RESULT_E143, HALF_AF_E143, TAKE_FREE_E143, SOUND_LEVEL_E143, valueAt, WIFI_MANAGER_E143 } from '../fw/facts-const.mjs';
import { outputDeviceRequest, fixedOutput, smoothMetering } from '../fw/facts-controls.mjs';
import { LiveShot, TakeLive } from './liveshot.mjs';
import { backgroundSync, pairingCode } from '../fw/facts-ui.mjs';
import { movieInfoLayout } from '../fw/facts-play.mjs';
import { objectNameId } from '../fw/facts-scan.mjs';
import { movieSound } from '../fw/facts-audio.mjs';
import { movieVendor } from '../fw/facts-movfile.mjs';
import { bluetoothEnds, objectAfWait, rawEditMode, wifiSetup, zoomPosts } from '../fw/facts-rec.mjs';
import { lensWidest } from '../fw/facts-takeold.mjs';
import { bootPart } from '../fw/facts-bootpart.mjs';
import { installImageLibrary } from './imglib.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { handMerge } from '../fw/facts-system.mjs';
import { HandMerge } from './hireshand.mjs';
import { JOB8 } from './hirescomp.mjs';
import { FocusSeries } from './focusbkt.mjs';
import { FACTS } from '../fw/ports.mjs';
import { C3dStandIn } from './c3d.mjs';
import { BOARD, boardKnows } from '../fw/board.mjs';
import { C3dTask } from './c3dtask.mjs';
import { DISP_FRAME_START } from './cpu3.mjs';
import { WifiManager, wifiNativeWhy } from './wifimgr.mjs';
import { SceneLight, lightRefusal, oneTouch } from './scenelight.mjs';
import { liveLight, liveKey } from './livewb.mjs';
import { driveIds, settingIds, REC_BRACKETS, REFUSED_AS, ART_BRACKET, HDR_BRACKET, FOCUS_BRACKET, MULTI_FRAMES, MULTI_ON, MULTI_SET, CONTINUE_LOW, CONTINUE_HIGH, DRIVE_NORMAL, DRIVE_SELF, DRIVE_CUSTOM, MODE_RECVIEW, openExposure, RECVIEW_AUTO, RECVIEW_UNIT_MS } from './drive.mjs';
import { strictCacheFlush } from '../core/mem.mjs';
//   H-DFTASK   (the clamp-form bodies with an AF upload) DISP_FRAME as CPU 0's own task, started as the boot starts it;
//              each upload wakes it natively, and it draws nothing without a live view (dispframe_task)
//   S-CARD     a card in the SD slot. On a body whose file system runs natively (storage.mjs; MODELS card_fs)
//              the card is a real block device (S-SDCARD) the firmware formats and mounts itself, and of S-CARD only
//              these stay: the HLS media mount state (SD 0x60360bfc and 0x60360c08, read through 0x50aca51d by
//              getMountState) is 8, as the HLS media layer would set it once the file layer reports the mount (the
//              application's card check passes, errFactor 0, and the GUI's count check 0x511ffcc9 too); each picture
//              taken (END_SHOOTING_PICTURE) is kept as the lab's record of its capture (images), and its file is
//              written through the file module (S-RECFILE, storage.mjs) in place of REC_FILE, whose recording modules
//              do not run (on every body since 2026-11-16 REC_FILE's own task records it, rec.mjs).
//              Where REC's recorder or REC_FILE records it (storage.mjs record(), rec.mjs; dcf_db) the firmware's
//              DCF database counts it at once, and the image count (IMAGE_COUNT) and playback's pictures are the
//              database's; elsewhere S-CARD answers the count from its list and the database learns of the file at the
//              next mount (none while the card is out of the slot, and a format from the menu clears them: media.mjs).
//              The firmware counts the remaining shots
//              (getAvailableShootCount's query 0x50419164) and the movie time (0x5042da58) from the card itself, and
//              the card driver's detect state comes from the DCF process's card-in. On the other bodies the card has
//              no file system: the driver's detect state of drive 0 (CARD_DETECT) is set to 2, inserted, so the drive
//              status reports the card present and the GUI asks for the slot's count; the remaining-shots query (the
//              module request getAvailableShootCount makes; src/fw/facts.mjs shotsQuery) answers card_shots
//              (CARD_SHOTS unless bin/modelcheck.mjs's count probe sets it) less the images; the movie time query
//              (the module request behind getMovieCountdownTime's time left, 0x503f3cf5, and the time code,
//              0x503f3e4e) fills its 24-byte reply: +0 and +4 the time left in ms (CARD_MOVIE_S less the recordings'
//              time), +12 the recording's time in ms, +16 its whole seconds (the time code; +20, the frame, 0). Set
//              before CA_MAIN starts. An image is its number, its exposure and S-SCENE's scene at the capture. The
//              file layer sees no card there (its drive status lacks the mount bit 0x1000); a build whose DCF remain
//              count tests only the status's error bits (MODEL_INFO.dcf_mount_test, src/fw/models.mjs) gets the
//              mount test at its error-bit test: with the mount bit clear the stand-in sets error bit 0, so the count
//              returns as not mounted instead of reading the free clusters of a volume that does not exist
//   S-MOVFRAMES (E143, E146, E147; control camapp 3 with the file system native) TAKE_MOV's take job's frame count in
//              the movie module's copy during a recording, which the image pipeline's live-view sequencer's frames
//              drive on the camera and which does not run here (MOVFRAMES_E143, fact movie_frames on E146 and E147;
//              docs/hle-gaps/4.3.md 4.3.47, 4.3.53, 4.3.64, 4.3.82), and the recording's time code by the movie
//              module's own functions (movTimecode, fact movie_timecode)
//   S-MOVLEFT (E143, E146, E147; with S-MOVFRAMES) the recording byte in that copy and the audio driver's once-a-second
//              callback of a recording, whose native code takes a second off the movie's time left, or the movie
//              file's step that does it in its place (MOVLEFT_E143, fact movie_left on E146 and E147; 4.3.65, 4.3.77,
//              4.3.82); on every other ported body, with the
//              file system native, that body's callback of S-RELSEQ's recording, which also adds the second to the
//              recorded time (fact movie_second, 4.3.77), and on eleven of them its time code by the movie module's own
//              functions (fact movie_second_timecode)
//   S-MOVFILE  (E143, E146, E147, with S-MOVFRAMES; the 16 bodies of movie_second, with S-RELSEQ's recording) the
//              recording's .MOV file, which the AVM movie recorder would write: made after the stop with the recorder's
//              own file and DCF steps (movfile_run, storage.mjs write_movie), its content the lab's (movfile.mjs;
//              A-MOVPIC its picture; fact movie_file on E146 and E147, movie_second_file on the 16; 4.3.81,
//              docs/model-survey.md findings 203 and 205, its sound on the 16)
//   S-MOVPLAY  (with S-PLAYSEQ) a movie in playback: its view and Play Movie with its keys, from its file on the card, and
//              its sound to the host (movie_info, movie_start, movie_run, movie_control, movie_sound; playmovie.mjs;
//              docs/model-survey.md finding 206, docs/hle-gaps/4.8.md 4.8.61); A-MOVSOUND its loudness
//   S-PLAYSEQ  the play module's notifications of the HLS play requests (see RSB_EXECUTE); S-PLAYCOMP answers for the
//              play component the HLS components would create (PLAY_COMPONENT); S-PLAYVIEW (play.mjs) shows the image;
//              the synchronous getNumber (5) and getStillInfo (3) are answered from the image shown where PlyCom asks no
//              component, the histogram (7) with the bins of its file's picture (playhist.mjs); the enlarged view's
//              requests by playzoom.mjs
//   S-SNDLEVEL (control camapp 1) the sound component's end of a level readout, which the Recording Volume page waits
//              for (SOUND_LEVEL's comment)
//   S-LENS     (unless the lens runs natively, the default on E143, E146, E147, E144, E148 and E118: src/lab/lens.mjs and S-LENSMCU,
//              docs/hle-gaps/4.4.md 4.4.2, 4.4.3; OM_EMU_LENS=stand-in takes S-LENS there) a lens on the mount, the
//              M.Zuiko 12-40mm F2.8 PRO or the lens asked for (OM_EMU_LENS_MODEL, one of src/lab/lenses.mjs's 76
//              Micro Four Thirds lenses): lens 0's attach
//              flag (0xa32d4b9a, read by 0x50126a20) and its data-valid flag (0xa32d4b98, 0x50126a08) are 1, so getLensConnection (0x504106f8) answers 1 and
//              the application leaves MF (S-AF on the screen, the AF target shown). Its record is the one the lens
//              driver's init (0x502ac2ce) points 0xa32caa8c at (static 0xa3193780), filled as the driver fills it: the
//              current STATE, CHARACTER and zoom-entry copies (0x502ac60b 0/1/2) written, then committed by the driver's
//              own 0x502ac838 and 0x502acb96, the zoom entries 1..n-1 written at +1164 + 16 i; the field names and
//              widths are the record dump's (0x50118662 STATE, 0x50118ab7 CHARACTER, 0x50118d20 CHARACTER_ZM). The
//              values are I (the lens's published specification and measured widest apertures, lenses.mjs: the
//              12-40's 12-40 mm, F2.8-F22, as APEX x 256 apertures, 761 and 2283, the unit 0x5057379f converts, at
//              every zoom step; a variable-aperture zoom's widest aperture per step; the record name in the style of
//              the brand's EXIF LensModel; focal lengths in whole mm); the lens ID is its entry of the lens table
//              (0x506ea4f3: the 12-40's 0x1019, the 12-50's 0x1010; exiftool's LensType). The driver's derived values
//              then run natively (0x502a63c2 apertures, 0x50129a3e / 0x50129980 / 0x501299a2 focal lengths). At a zoom
//              change (S-SCENE's focal length, the nearest step) the step is written and committed and the focal length
//              derived again; for a variable-aperture zoom the aperture wide open there and the step's zoom entry are
//              written too and every derived value runs again, so the exposure plan opens no wider than the step's
//              widest aperture (docs/hle-gaps/4.4.md 4.4.12). No focus confirmation is drawn after END_FOCUS.
//              Asked for on E143, E146 and E147 it is a locked lens (LENS_LOCK) and answers TAKE_FUNC_CP's requests
//              to LENS_EXEC on the native TAKE route (take.mjs LENS_COMMANDS; 4.4.14). Set before CA_MAIN starts
//   S-ZOOMNO   (E129 and E132, the TG-5: fact lens.focal's zoom, src/fw/facts.mjs builtinFocal, which names the
//              addresses: they are the TG-5's own, not E143's for the port) the built-in lens's zoom number byte is 1,
//              the wide end, as the lens module's variable init stores it first (the boot's lens init calls it, D);
//              the init is not run: it goes on to divide by a rate the lab leaves 0 (X). The focal length getter the
//              EXIF set calls then runs natively at a capture (S-CARD's lens_focal: 4.5 mm). E145's getter reads a
//              position word its lens setup writes 0, which the lab leaves 0: no stand-in there
//              (docs/model-survey.md finding 158). Set before CA_MAIN starts
//   S-EXPOSE   the brightness the exposure plan follows: the record of an AE result, which EXP's evaluation gives
//              TAKE_EXPOSE's callback, is made with the scene's brightness as every BV in it (spot, ESP with and
//              without faces, centre-weighted, average, the inner and outer zones), BV = (EV100 - 5) x 256 (APEX x 256:
//              the plan keeps Tv + Av - Sv = BV), no face, and given to the firmware's own writer (fact ae_result:
//              0x50596187 on E143), which sets the eleven data objects the plan reads back (0x50598688) and takes one
//              from by the metering mode (0x505613ea; docs/hle-gaps/4.3.md 4.3.88). Until 2026-12-24 the lab set three
//              of them itself. take_expose_calculate (0x50597e82) runs natively; its plan (0x62a919dc: +6 Tv, +10 Sv,
//              +14 Av) is the camera's shutter, aperture and ISO on the screen and, with S-SCENE, the live view's and
//              the captures' exposure. The scene is S-SCENE's when it has one, else its default (EV 12); the zoom step
//              is the one nearest the scene's focal length. The camera meters the live view continuously (EXP's AE
//              requests, not run, docs/hle-gaps/4.2.md 4.2.2): the lab plans once the application has started and again after each
//              input on the shooting screen. On the setting screens over the live view (+/-, ISO, the direct menus)
//              the application runs the calculation itself as the value changes, and the lab takes its plan over
//              (plan_follow, 4.2.13)
//   S-AELOOP   the live view's AE, which on a camera goes on between the inputs: EXP's loop (E143 0x5058d6a7) evaluates
//              each frame and calls TAKE_EXPOSE's callback (0x5059757f), which gives the AE result to the writer and
//              plans again, at most once in 250 ms (0x50597668). The loop waits on the camera front end's frame events
//              and does not run. After an idle slice and a step the lab makes S-EXPOSE's plan again, at most once in
//              250 ms of lab time, where the light it plans from changed since the last one: the scene's EV, or with
//              meter=frame the scene's subject or a layer that moves. A still scene costs no call. While TAKE_EXPOSE
//              has the AE locked (fact ae_loop: S1 down) the AE result stays, after an input too
//              (docs/hle-gaps/4.3.md 4.3.110). TAKE_EXPOSE does not run on the bodies before E143: A-AELOCKOLD. While a
//              movie records the callback plans nothing (its phase is 7): the light is looked at alike, but the plan and
//              the screen's figures stay, after an input too, but for what a dial or a setting changes in them
//              (film_light, 4.3.116). Without S-AESMOOTH an input plans again there
//   S-AESMOOTH (fact ae_smooth: E143, E146 and E147) the way of the live view's and a movie's exposure to a new one.
//              EXP's loop gives each frame the BV its filter (E143 0x5058a892) makes of the one metered; the lab runs
//              that filter natively, once for each frame of the lab time that passed (A-AESMOOTH-1), and the picture's
//              exposure goes the same part of the way from the old plan's to the new one's (A-AESMOOTH-2). A shot has
//              the plan's exposure. An exposure at rest costs no call, and the filter no lab time
//              (docs/hle-gaps/4.3.md 4.3.116)
//   A-AELOCKOLD (I; the 16 bodies before E143, whatever the scene's meter) S1 down locks the AE there too, but not while a
//              movie records. TAKE_EXPOSE, whose word says so on E143, does not run on them; the AEL/AFL setting, which
//              on a camera can leave the AE to the release, and the AEL key are not read (docs/model-survey.md 222)
//   S-METER    (a scene with meter=frame; fact ae_meter on E143, E146 and E147, ae_meter_old on the other 16) the
//              record is the firmware's own: EXP's metering job (E143 0x5058391c, CPU 2's; the older one E144 0x5042f114)
//              runs on the lab CPU on a request made by hand, and the metering mode chosen in the menu decides. What the
//              lab gives it is the AE unit's part, from S-SCENE's linear light (scene.mjs sceneLight): the grid of
//              18 x 18 cells and the spot's sums (none for the older job), as a frame exposed for the BV the plan last
//              took would give them (docs/hle-gaps/4.3.md 4.3.88, docs/model-survey.md 201; METER_FIELD below). At movie
//              the grid of E143, E146 and E147 is the row of EXP's table that the firmware picks for the movie mode,
//              18 x 14 cells, and their spot lies where TAKE links it to the AF target (docs/hle-gaps/4.3.md 4.3.95).
//              The older bodies have both too, by functions and constants of their own (docs/model-survey.md 222):
//              TAKE's placer of the spot is given the AF target the lab reads from two settings (af_place)

// BROKER_INIT: the event broker's init, which the boot chain calls through its wrapper (the port places it by
// src/fw/facts.mjs brokerInit)
// The control camapp a session runs when none is asked for (play's --camapp auto, the Player's camapp absent or 'auto'):
// 3 on E143 since 2026-12-03 (docs/hle-gaps/4.3.md 4.3.30), with S-TAKEPIC (the Player's take_reply, on by default),
// so S-RELSEQ is retired on the default path (4.1.21), and on E146 and E147 since 2026-12-05 (4.1.41, with their CPUs
// 2 and 3 native); 1 on every other body (they are not followed under it). camapp 1 stays selectable for comparison
// (--camapp 1, control camapp 1).
export const CAMAPP_DEFAULT = ['E143', 'E146', 'E147'].includes(MODEL) ? 3 : 1;
// the camapp number of a session option or a control's value: absent, null or 'auto' -> CAMAPP_DEFAULT
export const camappOf = (v) => (v === undefined || v === null || v === 'auto' ? CAMAPP_DEFAULT : Number(v));

export const HL_CREATE = A(0x50AB222A), HL_INIT = A(0x50AB22BC), BROKER_INIT = A(0x502A48B6), CA_MAIN = A(0x51049EBB);
export const HL_MAIN = A(0x50AB2293);
export const CA_TASK_ENTRIES = [CA_MAIN, HL_MAIN, A(0x50AB83F4), A(0x5108BA1B), A(0x50D9B388), A(0x50ABBF0C)];
// the application's event task entry of the list above (two static tasks run it, docs/hle-gaps/4.4.md 4.4.2): with the GUI
// task, the tasks a display switch's re-entry and the application's start run on (play.mjs chain_rest)
export const CA_EVENT_TASK = CA_TASK_ENTRIES[3];
// S-BOOTDONE: [name, vtable, dispatchEvent], the event classes' vtables (id at +4), the state word of the reactives
const BOOT_OBJECTS = [['Cab_CameraBase', A(0x60EF0B88), A(0x50D744FC)], ['CtgStl_StillImageShooting', A(0x60EF81D0), A(0x50D97281)]];
const EV_BOOT_DONE = [A(0x60DCA154), 415], EV_SHOOT_MODE = [A(0x60DCA2BC), 420], RX_STATE = 256, RX_EVENT = 104;
const HLS_HEAP = A(0x62A00000), HLS_HEAP_END = A(0x62C00000), SCPU_STATUS = A(0x5012B8B7);
// S-BOOTDONE, where the port places no HLS heap (all ported bodies but E144, E146 and E147): the same reactives at their
// places in the firmware's own singletons, {at} or {ptr, offset} (fact 'reactives', src/fw/facts.mjs reactive;
// docs/model-survey.md finding 188), in the order of BOOT_OBJECTS
const REACTIVE_FACTS = isUnmapped(HLS_HEAP) ? valueAt(FACTS[MODEL] ?? {}, 'reactives') ?? null : null;
const REACTIVES = REACTIVE_FACTS && [REACTIVE_FACTS.camera, REACTIVE_FACTS.still];
const CPU3 = 3, CPU3_REMOTE_CALL = A(0x5002587A);
// S-PLAYFACE (E146, E147; docs/hle-gaps/4.3.md 4.3.42; D unless tagged): the play module's face detection on a picture
// (play_mdet_dl_detect_face: E146 0x518c8b00, E147 0x518d09e0), which OK in single playback under camapp 3 asks for
// after the memory program's 640 x 426 picture of the image format 3079: the request of kind 9 (E146 0x50815f89,
// E147 0x5081ff9d) through MDET's poster (E146 0x508160ce, E147 0x508200e2), which copies it into MDET's slot (the
// kind its first byte; E146 0xa33a5cc4, E147 0xa33a1c18) and posts fn with the slot to CPU 3 (E146 0x5081623e, E147
// 0x50820252); the caller then waits without a timeout for bit 0x80 of CPU 0's flag whose id is the halfword flag
// (E146 0x50815f9b, E147 0x5081ffaf). On CPU 3 fn (0x50818609; kinds 1..7 and 9 queued for MDET_DL_REQ, 0x50818690,
// the slot's mark cleared at 0x508186ba) and MDET_DL_REQ's kind 9 (0x5081886c -> 0x50819517: the network's mode 6,
// the YC offer's run 0x50818d94, then the flag's bit 0x80 at 0x508195de..eb; E147 0x50821820) detect and answer.
// With CPU 3 native (S-PLAYFACE's core-3 form, play_face_native) the post reaches core 3, where fn runs natively in
// its IRQ 324 work; fn's jump table (E146 0x609ff748, E147 0x60a06b78, by the slot's kind 0..9) sends kinds 1..7 and
// 9 to one body, queue (E146 0x50818690, E147 0x50820961): it queues the request for MDET_DL_REQ (call 0x5081652f /
// 0x50820543), sets MDET_DL_REQ's flag through MDET's flag setter (E146 0x50868d31, E147 0x5086f985; the call
// set_call E146 0x508186b2, E147 0x50820983, d0 the flag id, d1 the bits, a0 a log line) and clears the slot's mark
// (0x508186b9..ba / 0x5082098a..8b). MDET_DL_REQ ends kind 9 with the same setter on the caller's flag and bit 0x80
// (E146 0x508195de..eb, a0 3304; E147 0x50821820..2d, a0 2858: done_log)
const PLAY_FACE = {
  E146: { fn: 0x50818609, flag: 0x600431DA, bit: 0x80, queue: 0x50818690, set_call: 0x508186B2, done_log: 3304 },
  E147: { fn: 0x508208DE, flag: 0x6004314C, bit: 0x80, queue: 0x50820961, set_call: 0x50820983, done_log: 2858 },
}[MODEL] ?? null, PLAY_FACE_KIND = 9;
// S-LONGTIMER: the module's two setters, each with the event base of its class; H-AWAKE: the power-saving timers' events
const LONG_TIMER_SET = [[A(0x5041FD71), 0x03010000], [A(0x5041FD0D), 0x03000000]];
export const SLEEP_EVENT = 0x03000001, DEEP_OFF_EVENT = 0x03000000;
export const MODULE_EVENT_PUBLISH = A(0x50025095);
export const CA_MODULE9_READERS = [A(0x50ABE026), A(0x50AF63F3), A(0x50ABB039), A(0x50ABA912), A(0x50AE0FA3), A(0x50AE138C), A(0x50AE1559), A(0x50AE1566), A(0x50AE15A2)];
export const CA_PROP_SITE = A(0x50B76DBE);
// the module-9 reads the native transaction path reaches (control camapp 3, X): the shooting component's set-up after
// TRA 990 (0x50c78b35: state 2 takes CapThr's start at 0x50c78bc1, D), the application's second read in 0x50abb032,
// made once the components have set the state to 0 (0x50ca4ae1), the two reads of 0x50d787f0 at the HDMI plug, and
// the sequence parts' two reads, each a test for 3 alone: the STANDBY entry's (0x50c89da1 at 0x50c8a32e, on the way
// back from END_WAIT while the word 0x60364954 is set, the through image's, from 0x50c9d590), which at 3 writes 0
// (0x50c8a32c..0x50c8a33c, D; X: at a lens attach after a shot and at S1's release after a menu and a PLAY pass, the
// state 0 both times, docs/hle-gaps/4.3a.md 4.3.10), and the through start's (0x50ca435e at 0x50ca4a30, while
// 0x50cbcd07 answers non-zero: S1 held on the Super Control Panel's item, X). What they read is the components' own 0
// (0x50ca4ae1, X), and no call of the setter 0x50ab6299 writes 3 there (docs/hle-gaps/4.1.md 4.1.12)
export const CMP_MODULE9_READERS = [A(0x50C78BB4), A(0x50ABB044), A(0x50D78808), A(0x50D78815), A(0x50C8A335),
  A(0x50CA4A37)];
// --take native's kind 0 alone (4.1.30): 0x50ce6f8b, reached with module 9 in state 1 (X). Elsewhere it stays a scope
// error: it acts on S-TAKEOVER's 2 (0x50ce6f8b..0x50ce6fab), and the unplug with the lever on stops there (4.3.43)
export const CMP_MODULE9_READERS_KIND0 = [A(0x50CE6F8B)];
// the target table at 0x606214a0 (docs/om1-shutter-spec.md 2.2) without DISPLAY (0x88), plus PC_PD_CMD_EXEC (0xcf):
// E143's module queues by name, each the target table's entry at its target (src/fw/facts.mjs API_TARGETS_E143), which
// a ported body's fact 'api.queues' gives from its own table (src/fw/facts.mjs apiTargets: its ids differ, E122's
// XTC_APP_EXEC is 0x80; null where its table has no such target, E120's C3D). Until 2026-11-10 the lab read the
// queues' id words in the static queue-id table through the port, which on the E118 family read another queue's id
// for five of them and on ten other bodies for one to five (docs/model-survey.md findings 43 and 99)
const API_QUEUES_E143 = { XTC_APP_EXEC: 0x76, PLAY_EXEC: 0x3F, TFT_EXEC: 0x64, TAKE_EXEC: 0x5A, REC_EXEC_MAIN: 0x47,
  FILECLBK_UEXEC: 0x1F, ADJ_SLF_EXEC: 0x03, BC_EXEC: 0x09, UI_OUT_EXEC: 0x71, LENS_EXEC: 0x2E, ADJ_EXEC: 0x01,
  TAKE_FUNC: 0x5E, ZOOM_EXEC: 0x7D, FCS_EXEC: 0x1B, PWR_EXEC: 0x7C, AUD_EXEC: 0x08, LENS_COMMAND: 0x31,
  MOVE_MAIN: 0xAE, C3D: 0x98 };
// PC_PD_CMD_EXEC, which no target names (D: E143's, E137's and E125's tables), by its name in the object-name table:
// a ported body's fact 'api.pc_pd' (src/fw/facts.mjs objectNameId), null on a body without the name. Until 2026-11-10
// the port's place of E143's id word gave it, which on E137 and E125, holding no such name, read REC_EXEC_PROGRESS
// (0xd6) and FMEMEXEC (0xdc) (docs/model-survey.md finding 130)
const PC_PD_E143 = 0xCF;
export const MODULE_QUEUES = new Set([...Object.values(API_QUEUES_E143), PC_PD_E143]);
// the same queues by their id words in the static queue-id table (0x600431c6, id n at +2(n - 1)), in MODULE_QUEUES'
// order: on E143 they hold the table's ids and the object-name table's PC_PD_CMD_EXEC (module_queues checks it); on
// another body none is read (the last one's place gave another queue on E137 and E125, finding 130)
// (fact() gives undefined for a fact read as null, as for card.movie_rate on most bodies: `?? null` keeps pc_pd's null)
export const pcPdQueue = () => fact('api.pc_pd', PC_PD_E143) ?? null;
export const MODULE_QUEUE_WORDS = [A(0x600432B0), A(0x60043242), A(0x6004328C), A(0x60043278), A(0x60043252), A(0x60043202), A(0x600431CA), A(0x600431D6), A(0x600432A6), A(0x60043220), A(0x600431C6), A(0x60043280), A(0x600432BE), A(0x600431FA), A(0x600432BC), A(0x600431D4), A(0x60043226), A(0x60043320), A(0x600432F4), A(0x60043362)];
const apiQueues = () => fact('api.queues', API_QUEUES_E143);
// A body's API target table can name module queues E143's has no counterpart of (menu.mjs more_module_queues:
// CATEGORY_MAIN on E132 and E145, LOGGER_MAIN on E129, E132, E134 and E145): S-MODACK answers them too
export function module_queues(image) {
  const word = (a) => image[a - IMAGE_BASE] | image[a - IMAGE_BASE + 1] << 8;
  const pc = pcPdQueue(), ids =[...Object.values(apiQueues()).filter((q) => q !== null), ...(pc === null ? [] : [pc])];
  if (ON_LAB_MODEL && (ids.join() !== [...MODULE_QUEUES].join() || MODULE_QUEUE_WORDS.map(word).join() !== ids.join() || objectNameId(image, PC_PD_NAME) !== pc)) throw new Error('module_queues: E143 table is not MODULE_QUEUES');
  const more = more_module_queues(image).map(([q]) => q);
  if (more.some((q) => ids.includes(q))) throw new Error(`module_queues: ${MODEL}'s more_module_queues ${more.join(', ')} repeat a queue of E143's table (${ids.join(', ')})`);
  return new Set([...ids, ...more]);
}
const AUDIO_QUALITY = 7521;   // MODE_AUDIO_QUALITY's property (setting 1608, E147's 1638): 1 is 96 kHz 24-bit
const OLYQEWR = A(0x5002C151), API_SEND_RETURN = A(0x503EBA07);
// H-RECSOUND: REC_MAIN's commands for a sound memo (its table 0x506bbec8, D): record or save, abort
const REC_SOUND_RECORD = 25, REC_SOUND_ABORT = 26;
// S-MODPOST (E143): the posts to S-MODACK's queues that do not come through the API sender, from code the
// application's tasks run, that the module's task would take, by docs/hle-gaps/4.1.md 4.1.11, which enumerates every such
// sender (D): [queue (apiQueues' name), OlyQeWr's return in the sender's wrapper, the 16-byte message {reply queue,
// token, command, parameter}, the sender, the module's task]. Two are reached in the lab (X): TAKE_EXEC 5 at S2 and
// TAKE_FUNC 29 at the start, both under control camapp 3; the others are read only (D). No message names a reply
// queue (word 0 is 0), and TAKE's replies (0x502ce619, X: TAKE_FUNC's and TAKE_MAIN's in the probe; 0x502ce5e6) and
// ZOOM's send nothing for word 0 = 0, so none is sent; what a handler would do besides is not done (as for S-MODACK's
// answers).
//   TAKE_EXEC: TAKE_MAIN receives every TAKE_EXEC message once its wait pattern holds the queue's bit
//     (0x50399839..58) and runs its state's handler for the command, or for one its state lacks logs errlog
//     0x25000e02 after two debug dumps (0x502ce33f, 0x502ce28b); the senders: the take API 0x50417cd9's control 0x40
//     (0x50417efd), API 0x20014 (0x5040f040, by its kind 1..4: 17, 15, 14, 16), API 0x200a0 (0x504148dc) and API
//     0x200eb (0x50418cdb), each through the API's direct post 0x503ebe46; 0x50399cac (API 0x2006b, 0x50411caa)
//     through TAKE's send 0x502ce57b
//   TAKE_FUNC: TAKE_FUNC receives every message (0x502cd1ca) and runs the command's handler (docs/hle-gaps/4.1.md 4.1.1);
//     the senders: API 0x20071 (0x50411e33) and API 0x20139 (0x5041c726) and API 0x20014's kind 5 through
//     0x503ebe46; 0x503a05fb (API 0x200ca, 0x50416123, called by CmpSqp_SequencePartsBase at 0x50c9d778) through
//     0x502ce57b while TAKE's start-up flag 0x62a3f2bc is 0, which it then sets (the byte's absolute stores are that
//     and TAKE_FUNC's init 0x502ccff8's clear), its parameter 0x62a3f2be referenced there alone
//   ZOOM_EXEC: ZOOM's task (task 0x6e) receives every message with timeout -1 and, after the command, replies
//     {status 0, token, word 3}, S-MODACK's layout, to word 0's queue only where word 0 is not 0 (D, docs/hle-gaps/4.1.md
//     4.1.11 has the addresses); the sender: API 0x20030 by its kind 1, 2, 3, 4, 7, 8 (commands 2, 1, 9, 8, 7, 6; kind
//     0's command 3 is a synchronous send) through 0x503ebe46
const API_POST = 0x503EBE71, TAKE_SEND = 0x502CE58C;
export const MODPOST_E143 = [
  ['TAKE_EXEC', API_POST, [0, 0, 5, 0], 'the take API 0x50417cd9 (control 0x40)', 'TAKE_MAIN'],
  ['TAKE_EXEC', API_POST, [0, 0, 17, 0], 'API 0x20014 (0x5040f040), kind 1', 'TAKE_MAIN'],
  ['TAKE_EXEC', API_POST, [0, 0, 15, 0], 'API 0x20014 (0x5040f040), kind 2', 'TAKE_MAIN'],
  ['TAKE_EXEC', API_POST, [0, 0, 14, 0], 'API 0x20014 (0x5040f040), kind 3', 'TAKE_MAIN'],
  ['TAKE_EXEC', API_POST, [0, 0, 16, 0], 'API 0x20014 (0x5040f040), kind 4', 'TAKE_MAIN'],
  ['TAKE_EXEC', API_POST, [0, 0, 19, 0], 'API 0x200a0 (0x504148dc)', 'TAKE_MAIN'],
  ['TAKE_EXEC', API_POST, [0, 0, 20, 0], 'API 0x200eb (0x50418cdb)', 'TAKE_MAIN'],
  ['TAKE_EXEC', TAKE_SEND, [0, 0, 14, 0], '0x50399cac (API 0x2006b, 0x50411caa)', 'TAKE_MAIN'],
  ['TAKE_FUNC', API_POST, [0, 0, 5, 0], 'API 0x20071 (0x50411e33)', 'TAKE_FUNC'],
  ['TAKE_FUNC', API_POST, [0, 0, 37, 0], 'API 0x20139 (0x5041c726)', 'TAKE_FUNC'],
  ['TAKE_FUNC', API_POST, [0, 0, 54, 0], 'API 0x20014 (0x5040f040), kind 5', 'TAKE_FUNC'],
  ['TAKE_FUNC', TAKE_SEND, [0, 0, 29, 0x62A3F2BE], '0x503a05fb (API 0x200ca, 0x50416123)', 'TAKE_FUNC'],
  ...[[1, 2], [2, 1], [3, 9], [4, 8], [7, 7], [8, 6]].map(([kind, c]) => ['ZOOM_EXEC', API_POST, [0, 0, c, 0], `API 0x20030, kind ${kind}`, 'ZOOM']),
];
// TAKE's request protocol on this body (fact 'take_requests', src/fw/facts.mjs takeRequests, which has the evidence):
// E143's, and on every other body read from its code (on the E118 family by facts-takeask.mjs takeProtocolOld:
// OlyQeWr's returns in the API's direct post and TAKE's send, the take API's control-0x40 command, TAKE_FUNC 29's message, the
// packet's offsets and TAKE_MAIN's event); null on a body where the rule reads none, which has no S-TAKERDY and no
// S-MODPOST (fact() has no default for a missing fact)
export const takeRequests = () => (ON_LAB_MODEL ? TAKE_REQUESTS_E143 : valueAt(FACTS[MODEL] ?? {}, 'take_requests') ?? null);
// S-MODPOST's list on this body: MODPOST_E143 on E143; where the rule reads TAKE's protocol (tr) the two senders it
// reads, each by the body's own wrapper return and message (the take API's control 0x40 and TAKE_FUNC 29's sender,
// the two the lab reaches, X on E143); the others of MODPOST_E143 are E143's only, their senders not read elsewhere;
// none on a body without the fact
export function modpost_entries(tr = takeRequests(), onLab = ON_LAB_MODEL) {
  if (onLab) return MODPOST_E143;
  if (!tr) return [];
  const control = ['TAKE_EXEC', tr.api_post, [0, 0, tr.control_post, 0], 'the take API (control 0x40)', 'TAKE_MAIN'];
  if (!tr.func29) return [control];                         // (the E118 family's API posts nothing there, facts-takeask.mjs)
  return [control, ['TAKE_FUNC', tr.take_send, [0, 0, tr.func29.command, tr.func29.param], 'TAKE_FUNC 29\'s sender (API 0x200ca)', 'TAKE_FUNC']];
}
// The end of a series and of an open exposure (TAKE_STOPS, TAKE_EXPOSURE_END), which the application posts the same way
// on the bodies before the OM-1: API 0x20014 by its kinds 1 to 4 (E144 0x502f066b, E148 0x502f4a59, E139 0x502ed951,
// E134 0x50309e48; D), through the API's direct post. S-TAKEPIC takes them where it lists the requests (takepic_stop)
// So come LIVE TIME's readout, 19, and Pro Capture's S2, 20 (X, E144; E143's APIs 0x200a0 and 0x200eb)
export const modpost_stops = (tr = takeRequests()) => (tr ? [...[17, 15, 14, 16].map((c, k) => [c, `API 0x20014, kind ${k + 1}`]),
  [TAKE_READOUT, 'a live exposure\'s readout'], [TAKE_RELEASE, 'S2 in Pro Capture']].map(([c, by]) => ['TAKE_EXEC', tr.api_post, [0, 0, c, 0], by, 'TAKE_MAIN']) : []);
// The zoom requests, API 0x20030's, on the bodies that send them as E143 does (zoomPosts; E143's are in MODPOST_E143,
// none on the TGs): a key with a power zoom's function posts one at each press (X, E120 and E130, no power zoom lens)
export function modpost_zoom(image, onLab = ON_LAB_MODEL) {
  const z = onLab ? null : ruleOf(image, 'zoomPosts', () => zoomPosts(image));
  return z ? z.commands.map((c) => ['ZOOM_EXEC', z.post, [0, 0, c, 0], 'API 0x20030', 'ZOOM']) : [];
}
// the entry of the list a direct post matches (q its queue, ra OlyQeWr's return in disassembly notation, words the
// message's four words, or null for a message of another length; queues: the body's apiQueues(); entries: the body's
// modpost_entries()), or null
export function modpost_entry(q, ra, words, queues = apiQueues(), entries = modpost_entries()) {
  if (!words) return null;
  return entries.find(([name, via, msg]) => queues[name] === q && via === ra && msg.every((w, k) => (words[k] >>> 0) === (w >>> 0))) ?? null;
}
// S-TAKERDY (E143, and E146 and E147 by the rule's reads, takeRequests; control camapp 3; not with --take probe,
// where TAKE_MAIN answers itself): what TAKE_MAIN sends
// for the requests the sequence's take capability (CapTak_Take) makes of TAKE_EXEC through the API sender, where it
// is more than S-MODACK's status (docs/hle-gaps/4.1.md 4.1.12), by the request's command:
//   0, the packet's kind (its word +8) 0: the take-ready (the take API 0x50417cd9's default branch for a control it
//     does not list, CapTak_Take's 0x20 at S1; the kinds 1..4, 0x2000 and 0x4000 are its controls 8, 16, 2048, 128,
//     512 and 1024, D). TAKE_MAIN replies status 0 (RdyFcsRdy1's token 5, 0x50399c4f) to the request's reply queue
//     and then posts its module event 0x04080032 {u16 0, event, 0} to the queue its packet names (+4, the take API's
//     queue word 0x600431d0, which TAKE_MAIN keeps at 0x62a4cef4 from 0x503c275c on taking the request; RdyFcsRdy2's
//     token 13: 0x503c3262 through 0x502ce5e6, unless 0x506e6475 answers non-zero or the word 0x62a4cee0 is 3
//     (the first is the firmware's test for the movie mode, docs/hle-gaps/4.3.md 4.3.95; the second holds the low three
//     bits of the packet's word +8, 4.3.13)), X: the probe's session, where TAKE_FOCUS reports its result at once
//     (4.1.8, 4.1.10), both queues 6 and the event's 12 bytes the stand-in's. Com_EvSenderManager's case 0x50d77e6a
//     builds the sequence's event
//     794 (TakeReadyFinish) from it. S-MODACK's reply is followed by that event, to the queue the packet names when
//     the request is taken; that the camera's take-ready ends without a wait is I (its AF and AE come first)
//   2, sent synchronously (the kernel's send 0x5002e39d through 0x503ec094), E143 only: the movie recorder's prepare
//     at REC in the dial's Movie (CapMov_MovieRecorderSLR 0x50bf19f9 -> 0x50bf172c -> api_movie 0x503f1eda, API
//     0x50017: a 76-byte packet, +4 the take API's queue word 0x600431d0, +8 0 as the take-ready's kind, +16 the
//     prepare's mode; docs/hle-gaps/4.3.md 4.3.45). TAKE_MAIN's Idle takes 0 and 2 with one body (0x503a1172 and
//     0x503a1187 both copy the request, 0x50399c1d, and go to RdyStart, 0x50399a89(1); D), and the probe's session
//     with the send let through to TAKE_MAIN (X) runs the take-ready as for 0: the reply status 0 to the send's own
//     queue at RdyFcsRdy1's token 5, then the event 0x04080032 to queue 6, on which the recorder's observer posts
//     CmpMov_NotifyRecReady (344) and Com_EvSenderManager 794. S-MODACK's E_OK is that reply; the event follows it
//     in the step, as for 0 (that the movie's take-ready ends without a wait is I, as for 0; no AF result is
//     published for it: the probe's take-ready ran none, X). Not with S-RELSEQ: under camapp 1 REC never sends it
//   7, the take-ready's stop (control 0): TAKE_MAIN replies status 0, from Idle at once (0x50399c0b) and from the
//     ready states through RdyAbort and RdyEnd (0x503c3f37, 0x503c4013; D). S-MODACK's reply is that reply; the
//     take capability's observer builds 793 (StopTakeReadyDone) from it (X)
//   11, takePicture (api_rec 0x5040ee43): TAKE_MAIN replies when the picture is taken (I). The reply is the
//     sequence's TakePictureDone (791, X), on which the rec view reads the picture's record: answered status 0 at
//     once, the rec view controller's 0x50bdb01a divides by that record's zero (0x50bdb830, X). S-TAKEPIC holds
//     it and answers it once the lab's picture is recorded. With S-TAKEPIC off (a test's control) it is taken off the
//     queue and not answered: the sequence waits in its phase 106
//   18, takePicture with High Res Shot on (docs/hle-gaps/4.3.md 4.3.75): CapTak's takePicture (0x50bc8765) calls the
//     sender 0x50413661 in place of api_rec 0x5040ee43 where its first argument is 5 (0x50bc89c4, 0x50bc8a2a; D).
//     TAKE_MAIN takes it where it takes 11 (RdyTrig2Wait 0x503c3661, Standby 0x503b0ef1; D) and goes through the same
//     states to StlRdy2 and on to its HsCont states (take.mjs PIXSHIFT). highres_shot_at: the packet's shot id, +18
//     (0x5041374b..0x50413756, D; 1 on the session's first shot, X), where 11's packet has it at +0
// kind_at, queue_at: the kind's and the event queue's offsets in the request's packet (word 3 of the message). On
// E146 and E147 the event and both offsets are the rule's reads, and the rule finds the commands 0 and 7 in TAKE_MAIN's
// Idle and 7 and 11 in its RdyTrig2Wait as on E143 (docs/hle-gaps/4.1.md 4.1.13)
export const TAKERDY_E143 = { queue: 'TAKE_EXEC', ready: 0, ready_kind: 0, kind_at: 8, queue_at: 4, event: 0x04080032,
  take: 11, highres: 18, highres_shot_at: 18, prepare: ON_LAB_MODEL ? 2 : null };
// S-MOVFRAMES (E143, E146, E147; docs/hle-gaps/4.3.md 4.3.46, 4.3.47, 4.3.53): the movie time query reads the recorded
// time from the movie module's copy (copy, 728 bytes) as its +724 over the rate its byte +720 names (fps: the query's
// codes and their rates, 0x5044949b and the doubles at 0x60654934, which 0x50447ca1 gives), and the copy is read only
// through copy_out (0x5045c4bb, a copy of the 728 bytes, called from the query and the time code's reader). On the
// camera the copy is written by the take job TAKE_MOV runs for each live-view frame of a recording (the sequencer's
// callback 0x506da817 posts the job, 0x506e43fe; the callback 0x506daeb6 updates the movie module's request,
// 0x5042d793 -> 0x5045ac88 -> 0x5044e808; the job's set-up 0x5043b907 -> 0x5045c3fd copies it): +724 the request's
// +28, which counts the frames from the first job with the movie module's recording byte set (+28 = +10, then += +10
// at each job; 0x5044c310 gives +10: 1 unless the request's +8, the kind, is 100, and at kind 100 a quotient of the
// rate's and the frame record's parameters, at least 1), +720 the request's +12, the movie module's rate for its mode
// (0x5044d53e: the mode byte at *mode_ptr picks the mode's word in rates, which points at the code; the kind at the
// mode's word in kinds, 0x5044d5f0, is the request's +8: 100 in modes 1, 2, 3, 4 and 7, 50 in mode 8, X; its word in
// speed.words, 0x5044d649, the request's +14, is the recorded rate, 120 in mode 8, else 0, X; 4.3.82). code_at,
// frames_at: +720 and +724. started: api_movie's start after its post of TAKE_FUNC 30 (0x503f1ab8; the API sender
// 0x503eb960; the lab does not stop at 0x503f1aac..0x503f1ab6 after its return, X, why is not read); stop: api_movie's
// stop at its post of TAKE_FUNC 31 (0x503f1b80). On E146 and E147 all but fps are the rule's reads (fact
// 'movie_frames', src/fw/facts.mjs movieFrames, which has the evidence: their copy is 760 bytes with the code at +752
// and the frames at +756, E147's getters read the modes 1, 2, 3, 4, 9, 10, 7 and 8; the query's rate codes and its
// rate table are E143's on both, D); movFrames() is null on a body where the rule reads none
export const MOVFRAMES_E143 = { ...MOVIE_FRAMES_E143, fps: { 23: 24000 / 1001, 24: 24, 25: 25, 30: 30000 / 1001, 50: 50, 60: 60000 / 1001 } };
// S-MOVLEFT (E143, E146, E147; docs/hle-gaps/4.3.md 4.3.65, 4.3.77): the time left the GUI draws is the movie module's
// remain words (0xa32ed404, 0xa32ed408), which each poll's DCF remain computes from the card (0x5044871c) and stores
// only while the copy's recording byte (rec_at: +711, the request's +11) is 0 (0x50448d73): while recording, the words
// go down by one a second in the movie module instead. Of the two writers, second (0x50431c01, its store 0x50431c2d) is
// the audio record's callback (the record's +56, 0x504319a4; the audio driver 0x50aad4d4 calls it each time the samples
// taken in reach one second's), which returns without a store where the record's mode byte (0xa32e22ac) is 3;
// 0x5045a933, from the video's frames, takes the seconds only in mode 3 (a kind other than 100, a speed, or the
// request's +10 at 106: 0x50431262), and there only at a recorded rate (the request's +14) up to file_to (0x5045a81b;
// E146's 0 too, E147 60, 0x5045d90b): above it the query's variant for such a rate takes the clip's seconds off itself
// (+4, 0x5045af01; docs/hle-gaps/4.3.md 4.3.82). record: the audio record the driver passes back; rec: the value the movie module's
// recording start gives the byte (0x50460915, 0x504651ae: 3). words: the remain words; 0x50431c01 takes 1 off without a
// test for 0, so at 0 no more seconds are taken (the camera's movie module ends the recording by then, I; the lab's
// runs on). On E146 and E147 all five are the rule's reads (fact 'movie_left', src/fw/facts.mjs movieLeft: rec_at +743,
// E146's callback 0x5042d7f0, E147's 0x5043bafd; D); movLeft() is null on a body where the rule reads none
export const MOVLEFT_E143 = MOVIE_LEFT_E143;
// S-MOVZOOM (E143, E146, E147): the movie mode's enlarged live view (the magnifier after a tap, or its button) changes
// the area TAKE_MOV's frames show, and TAKE_FUNC waits for the first frame with the new one: it sets a byte and looks at
// it each millisecond without a limit (0x503a7c3c, D), and after TAKE_MOV's init at boot only the end of a take job
// clears it. The lab runs no take job, so TAKE_FUNC, and the application waiting for its answer, stood still for good
// (X). The byte is cleared here a live-view frame after the wait began, a sixtieth of a second (I)
export const movZoom = () => (ON_LAB_MODEL ? MOVIE_ZOOM_E143 : valueAt(FACTS[MODEL] ?? {}, 'movie_zoom') ?? null);
const MOVZOOM_FRAME_NS = 1e9 / 60;
// S-MOVAFRUN (E146, E147): AF-ON in the movie mode. TAKE_FOCUS first waits, without a limit, for the end of a run of the
// subject's AF on a frame (src/fw/facts-rec.mjs objectAfWait, D). The lab runs no such AF, so TAKE_FOCUS stood still for
// good, TAKE_FUNC and the application's movie requests behind it: a recording could not be ended and made no file (X).
// The bit it waits for is set here a live-view frame after the wait began, as S-MOVZOOM's byte is (I)
const OBJECT_AF_BIT = 0x100, FLAG_WAIT = 8;       // (kernel.mjs: the wait's kind in the control block, an event flag's)
// The recording's time code under S-MOVFRAMES (CamApp.movtc_run; docs/hle-gaps/4.3.md 4.3.82; D): the raw count's word,
// which the movie file's frame function 0x50449c20 counts (0x50449d09: one a frame, at the rate codes 50 and 60 one per
// two), and the movie module's three functions on it: 0x5044efa6 at the first frame gives it the setting's time code (Rec
// Run) or the clock's (Free Run), 0x5044eee3 at each frame turns it into the seconds and the frame the display reads,
// drop frame included, 0x5044f02b at the end keeps the last frame's plus one in the setting 884 (Rec Run). to: the
// highest recorded rate with a time code. On E146 and E147 the rule movieTimecode's reads. The bodies of movie_second
// have the same three, begin and update without an argument (E144 0x50327b3f, 0x50327a4b, 0x50327bda; the raw count is
// the movie context's +32, and an ordinary movie's alone is counted), on eleven of the sixteen (fact
// movie_second_timecode, docs/model-survey.md finding 203): null on E129, E130, E132, E133 and E145, which show none
export const movTimecode = () => {
  if (ON_LAB_MODEL) return MOVIE_TIMECODE_E143;
  const F = FACTS[MODEL] ?? {}, old = valueAt(F, 'movie_second_timecode');
  return old ? { ...old, to: 0 } : valueAt(F, 'movie_timecode') ?? null;
};
export const movLeft = () => (ON_LAB_MODEL ? MOVLEFT_E143 : valueAt(FACTS[MODEL] ?? {}, 'movie_left') ?? null);
// S-MOVFILE (E143, E146, E147; docs/hle-gaps/4.3.md 4.3.81): the recorder's sites and words on E143 and the other two's
// by the rule (fact 'movie_file', src/fw/facts.mjs movieFile, which has the evidence); null where the rule reads none.
// The rule's sites, named here so that the port places them: the opening 0x5052ef51, the byte stores of the recorder's
// start from 0x5052d06f on (the drive's 12 bytes on), the stop's least frames 0x5052d47a, the settings' list
// 0x504648aa, the time code's copy 0x5044f290, the drop frame byte's getter 0x5044d6ad.
// MOV_SIZES: the picture's size by the code of the movie mode's size setting (the rule's settings.size), as the movie
// module gives its thumbnail source them (the ladder 0x504430d2; D on E143, the same codes on the other two, I)
// The bodies of movie_second have the recorder's steps in other code (fact 'movie_second_file', movieSecondFile;
// docs/model-survey.md finding 203): no byte for the file's index (the opening's argument), no table of the least frames
// (a stop is taken from the first picture on, E144 0x503e88da) and no store of a time code read here (the raw count of
// movtc_run, 0 without one); the settings by their numbers, the slot's where a body has two (E144 0x5033c5fc). The size
// codes are the same on E144 (0x50322dda). The E118 family's ladder (E118 0x5052f65d) shares 3, 4, 6 and 8, also has 2
// (640 x 480), 1 and 7 (320 x 240), and has no 9 (D); whether a menu there stores 1, 2 or 7 is not read (?):
// movfile_run refuses them by name
const movFileFacts = () => {
  if (ON_LAB_MODEL) return MOVIE_FILE_E143;
  const F = FACTS[MODEL] ?? {}, old = valueAt(F, 'movie_second_file');
  return old ? { ...old, index: null, least: null, tc: null, settings: { size: MOVSECOND_SETTINGS.size, slot: MOVSECOND_SETTINGS.slot } } : valueAt(F, 'movie_file') ?? null;
};
// The sound of a recording on those bodies (movieSound, src/fw/facts-audio.mjs, with the places; docs/model-survey.md
// finding 205), by the settings their code reads for it: gate MODE_MOVIE_RECORD_SOUND (1 records), level the recording
// level (-10 to 10), and by the level + 10 the two sides' codes of the input PGA. step: a code in dB, the driver's own
// division (E142 0x50744f45, D). movSound: null where the path is not in the image; asked at every status, so the last
// image's answer is kept
const MOVSOUND = { gate: 35729, level: 60665, codes: [14353, 14369], step: 0.75 };
let movSoundLast = [null, null];
export const movSound = (image) => {
  if (movSoundLast[0] !== image) movSoundLast = [image, movSecond() ? ruleOf(image, 'movieSound', () => movieSound(image)) : null];
  return movSoundLast[1];
};
const MIC_JACK = 0x1712;                   // the microphone jack's switch (play.mjs JACK_CODES)
const MOV_SIZES = { 3: [1280, 720], 4: [640, 480], 6: [1920, 1080], 8: [3840, 2160], 9: [4096, 2160] };
// the two small pictures in the file's vendor atom (their sizes the lab's choice), the frame inside them on black
const MOV_THUMB = [160, 120], MOV_SCREEN = [640, 480];
// the drop frame setting's byte: 1 drop frame, 2 not (0x504514ad gives the time code library its mode 2 and 1 for them,
// and mode 2's count leaves the numbers out, 0x5053266e; D); a drop frame count only at 29.97 and 59.94 frames a second
// (I)
const MOV_DROP = (v, code) => v === 1 && (code === 30 || code === 60);
const FEW_RATE = 100;                      // movieFile's least: the record rates of its last column start at 100
function shrunk([w, h, rows], [tw, th]) {
  const s = Math.max(w / tw, h / th), iw = 2 * Math.round(w / s / 2), ih = Math.round(h / s), x0 = (tw - iw) >> 2 << 1, y0 = (th - ih) >> 1;
  return [tw, th, Array.from({ length: th }, (_, y) => {
    const out = new Uint8Array(2 * tw), r = rows[Math.min(h - 1, Math.floor((y - y0) * s))];
    for (let x = 1; x < out.length; x += 2) out[x] = 128;
    if (y >= y0 && y < y0 + ih) for (let x = 0; x < iw; x++) {
      const at = Math.min(w - 1, Math.floor(x * s)), o = 2 * (x0 + x);
      out[o] = r[2 * at];
      out[o + 1] = r[2 * (at - at % 2 + x % 2) + 1];
    }
    return out;
  })];
}
// the same seconds on the bodies whose movie module keeps the recorded time itself (every ported body but E143, E146
// and E147; fact 'movie_second', src/fw/facts.mjs movieSecond, which has the evidence; docs/hle-gaps/4.3.md 4.3.77):
// their callback, E144's 0x5031308e, adds a second to the recorded time (time, in 1/600 s, which the movie time query
// reads) and takes one off the time left; rec: the recording byte that holds the poll's store of the time left back,
// run while recording, the body's own value, 3 or 2 (E144 0x503387d5, E118 0x50547e14; D). Null where the rule reads none
export const movSecond = () => (ON_LAB_MODEL ? null : valueAt(FACTS[MODEL] ?? {}, 'movie_second') ?? null);
// The settings of a recording there, by the firmware's settings read (E144's getters 0x5032a00d, 0x5032a021, 0x5032a036):
// the movie mode, and by the mode its rate code and its picture size's; the drop frame setting (0x50327ff8, the byte 1
// drop frame as E143's: 0x5032d754 gives the library its mode 2 for it) and the slot's (D; X their values on the sixteen)
const MOVSECOND_SETTINGS = { mode: 61473, rate: 61537, size: 61489, drop: 61953, slot: 21201 };
const movSecondRate = () => valueAt(FACTS[MODEL] ?? {}, 'movie_second_rate');
export const movFrames = () => {
  const f = ON_LAB_MODEL ? MOVIE_FRAMES_E143 : valueAt(FACTS[MODEL] ?? {}, 'movie_frames') ?? null;
  return f ? { ...f, fps: MOVFRAMES_E143.fps } : null;
};
// S-MOVFRAMES (E147, docs/hle-gaps/4.3.md 4.3.64; E143 and E146, 4.3.82): the frames a recording's take jobs count per
// second, {kind, fps}, from the mode's rate code, its +14 word and, under kind_form 'getter' (E143, E146), its kind
// word (under 'speed' the kind is the table's). A +14 of 0 is the standard movie: kind 100, the
// code's rate. Another is the S&Q set's REC_FRAME_RATE v (X), the rate the live view is started at (0x503ae8cf, the
// dump's movie_rec_framerate, X); the request's kind is then the table's playback speed in percent, and a kind other
// than 100 counts one frame per take job (0x5044ff78, D), so v frames a second (I: a job per live-view frame at that
// rate). The table takes v as v * 1000 / 1001 (D: at v 1 the codes 24, 25, 30, 50 give 2402, 2503, 3000, 5005). Its
// other 100s stand where the set has no such pair (60 at code 50, 100 at 30, ...): nothing says what is counted there,
// so a kind that is not the speed of its pair is refused, as is a v or a code the kind function only logs. At kind 100
// with v the code's own rate the count is the standard movie's
export function movieSpeedOf(M, code, v, word = 100) {
  const at = `the movie module's rate code ${code} with +14 ${v}`;
  if (!(code in M.fps)) throw new FirmwareError(`S-MOVFRAMES: ${at}: a code the movie time query does not convert`);
  if (v === 0) {
    if (word !== 100) throw new FirmwareError(`S-MOVFRAMES: ${at}: the kind ${word}, not 100: its take jobs count one frame each (0x5044c310) at a rate not read`);
    return { kind: 100, fps: M.fps[code] };
  }
  const row = M.speed.kinds?.find(([w]) => w === v);
  if (M.speed.kinds && !row) throw new FirmwareError(`S-MOVFRAMES: ${at}: none of the ${M.speed.kinds.map(([w]) => w)} the request's kind function has a kind for`);
  const kind = row ? row[1][MOVIE_RATE_CODES.indexOf(code)] : word, fps = v * 1000 / 1001, want = 100 * M.fps[code] / fps;
  if (Math.abs(kind - want) >= 1) throw new FirmwareError(`S-MOVFRAMES: ${at}: the kind ${kind} is not the pair's speed (${want.toFixed(1)}%), what its take jobs count is not read`);
  return { kind, fps: kind === 100 ? M.fps[code] : fps };
}
// the clip's whole seconds in n frames, as the movie file's step and the query count them: n * 100000 over the rate
// table's double x 100000, whole (0x5045a868..0x5045a8b2, D)
const clipSeconds = (code, n) => Math.floor(n * 100000 / Math.floor(MOVIE_RATES[MOVIE_RATE_CODES.indexOf(code)] * 100000));
// S-TAKECMPL: TAKE's take-complete module event, posted by StlEnd2's deferred function (0x503b41e1..0x503b41ef) to the
// queue word Standby's command 11 keeps from the packet's +4 (0x503b7901..0x503b790c); 12 bytes {u16 0, event, 0}.
// E143's; on E146 and E147 the event and the packet's offset are the rule's reads at the places of both sites (fact
// 'take_complete', src/fw/facts.mjs takeComplete, which has the evidence; docs/hle-gaps/4.1.md 4.1.19); null on a body
// where the rule reads none
export const TAKECMPL_E143 = TAKE_COMPLETE_E143;
export const takeComplete = () => (ON_LAB_MODEL ? TAKECMPL_E143 : valueAt(FACTS[MODEL] ?? {}, 'take_complete') ?? null);
// S-TAKEFREE (with S-TAKEPIC; docs/hle-gaps/4.1.md 4.1.19; on E146 and E147 the rule's reads, 4.1.21): REC_IMAGE's
// take-free module event for the application's still record request. The
// application's API sender asks REC_EXEC_MAIN for command 16 (API 0x200d6) after 791; REC_MAIN's receive copies, for
// its commands 16 to 27, the parameter block's +8 (15 words from +8 to the packet's +56, 0x50539c50..0x50539c5f) and
// +86 (to the packet's +220, 0x50539d1a), and the still handler sets HandleTarget (+116) from +56 (0x5053a339); after
// its image REC_IMAGE publishes 0x040800f0 with d1 HandleTarget and a0 0 through the module event post 0x50025095
// (0x505421db..0x50542219) where Free is set and +220 is not 0, unless the double-slot test or 0x50551654 says
// otherwise (0x505421a8..0x505421d9; D). CapRec's observer for the code (registered at 0x50bf4e35, vtable 0x60e7d89c)
// notifies its subject (+484), on which the record controller's CmpSts_ObserverNotifyTakeFree (its +688, notify
// 0x50c7571f) builds TakeFree (788, 0x50c810d2, +28 the shot) for the controller (X). queue/command: the request;
// handle_at, flag_at: the parameter block's HandleTarget and +220 sources. On E146 and E147 the command, both offsets
// and the event are the rule's reads at the places of the three sites (fact 'take_free', src/fw/facts.mjs takeFree:
// their packets take HandleTarget at +100 and the flag at +196, the parameter block's offsets are E143's; D,
// docs/hle-gaps/4.1.md 4.1.21); null on a body where the rule reads none
export const TAKEFREE_E143 = { queue: 'REC_EXEC_MAIN', ...TAKE_FREE_E143 };
export const takeFree = () => {
  const f = ON_LAB_MODEL ? TAKE_FREE_E143 : valueAt(FACTS[MODEL] ?? {}, 'take_free') ?? null;
  return f ? { queue: TAKEFREE_E143.queue, ...f } : null;
};
// REC_EXEC_MAIN's parameter block has 15 handles at +8 on E143; on E130, E133, E129 and E132 it has 9, and every
// field after them stands 24 bytes lower (docs/model-survey.md finding 198; D: REC_MAIN's copy of 9 words, the flag at
// +62 for +86; X: the Mode, the rec view's handle and sizes of the requests there). On E118, E120 and E122 the nine
// start at +4 and the fields after them stand closer together, their places read one by one (facts-takeask.mjs
// takeFreeOld, finding 216). blockAt gives E143's offset of such a field on this body: from that list, or by where
// takeFree reads the flag
const blockAt = (at) => {
  const F = takeFree();
  if (!F?.block) return at + (F?.flag_at ?? TAKEFREE_E143.flag_at) - TAKEFREE_E143.flag_at;
  const own = F.block.find(([k]) => k === at);
  if (!own) throw new FirmwareError(`S-TAKEFREE: the field +${at} of E143's REC_MAIN parameter block is not placed on ${MODEL}`);
  return own[1];
};
// the number of shots a request names: a word at E143's +124, on the E118 family the halfword usMultiNum
const blockCount = (sim, p) => { const n = sim.u32(p + blockAt(MERGE.count_at)) >>> 0; return takeFree()?.block ? n & 0xFFFF : n; };
// S-AFRESULT (docs/hle-gaps/4.1.md 4.1.18; on E146 and E147 the rule's reads, 4.1.21): TAKE_FOCUS's AF result. The function the AF library calls back with its result (0x509ad97d, registered through
// 0x508c1735 by the AF starts at 0x509b1021 / 0x509b1086) publishes the module event 0x04040024 (in focus) or
// 0x04040025 (not) with parameter 0 through the system's publish 0x50025088 (0x509ade22 / 0x509ade4c ->
// 0x509ade53; d1 0 on every path), then calls TAKE_FOCUS's result callback 0x509ad948 (0x509aded9), which hands the
// take record's result to TAKE_MAIN (token 2, before RdyFcsRdy2's take-ready event 0x04080032). Com_EvSenderManager
// maps 0x04040024 to CapAFL_Notify_OK (781, case 0x50d77d9b) and 0x04040025 to CapAFL_Notify_NG (780, case
// 0x50d77de0), each while the word (0x60364d6c) is set; the sequence's READY (102) takes them in its cases
// 0x50c5e0e4 / 0x50c5e06f and sends END_FOCUS's transaction 1321 itself (0x50c8fa57 / 0x50c8f7c0 -> 0x50cad03e). D.
// On E146 and E147 the two codes are the rule's reads at the places of both publishes, each a call of the place of
// E143's publish, followed by a call of the place of TAKE_FOCUS's result callback (fact 'af_result', src/fw/facts.mjs
// afResult; D: E146 0x509c6e5c / 0x509c6e86 to 0x50025153, E147 0x509cbbcd / 0x509cbbf7 to 0x500250d2); the place of
// the sequence's READY cases is not read there (X in play: 781 taken, END_FOCUS posted). null on a body where the
// rule reads none
const AF_PUBLISH = A(0x50025088);
export const AFRESULT_E143 = { ...AF_RESULT_E143, publish: AF_PUBLISH };
export const afResult = () => {
  const f = ON_LAB_MODEL ? AF_RESULT_E143 : valueAt(FACTS[MODEL] ?? {}, 'af_result') ?? null;
  return f ? { ok: f.ok, ng: f.ng, publish: AF_PUBLISH } : null;
};
// S-WIFIMNGR (docs/hle-gaps/4.10.md 4.10.7; the addresses are src/fw/facts.mjs wifiManager's reads): the application's
// thread asks WIFI_MNGR for everything wireless: a Bluetooth start (Wireless Shutter Setting > Start Pairing, Device
// Connection's setup) through wifi_mngr_start, which first sleeps 100 ms at a time until the manager's ready byte is
// set, then posts {0, 0, state | command, parameter} to WIFI_MNGR_API_EXEC. WIFI_MNGR sets the byte as it starts (D);
// no session starts it, so the thread never came back and the GUI stayed in ID_ST_BLACK_SCREEN (X). Here the byte is
// set at the first sleep, and the manager's two Bluetooth commands are answered:
//   2 (u_ble_start) takes the parameter block, frees it and has BLE_HDLR enable the module. The A53's blebridge,
//     without a Bluetooth controller, answers the start -102 after 50 tries 100 ms apart (X, src/lab/a53isc.mjs
//     blebridge; docs/a53-spec.md 9.3), and BLE_HDLR's handler_received then calls the application's callback for a
//     Bluetooth that is off with that result (D). The application ends the pairing or the setup itself (X)
//     For the block's modes 0x10 (the setup) and 0x100 BLE_HDLR reports the Bluetooth on before it asks the A53
//     (0x518f3701), and in that state handler_received does nothing with the -102 (0x518f556a) (D). The setup then goes
//     on to Wi-Fi's start
//   3 (u_ble_stop) the same callback with 0 (D): at once with the module not enabled, after the A53's answer to a
//     start still under way (u_ble_stop's wait 0x517e884b)
// and two of Wi-Fi's (docs/hle-gaps/4.10.md 4.10.15), whose callbacks come in the start's parameter block, the one of
// kind K at +172 + 4K (0x517ef6a8); the application's post event 0x41c0001 + K:
//   0 (ap_start 0x517eb3ba, classes 0 and 0x01000000) the access point comes up (A-WIFIAP): the callback of kind 0
//     (0x517eb458 calls 0x517f0704(0, 0); event 0x41c0001), and the block is freed (D). The application shows the page
//     with the QR code, and MENU there sends command 1, then 3, and the screen ends (X). No phone ever comes. The
//     mutant wifi-refused has the other end, the failure path 0x517ecd3d(32) with the callbacks of kinds 6 and 3
//     (events 0x41c0007 and 0x41c0004; D): the application answers the second with command 1, then 3 (X)
//   1 (ap_stop 0x517eb5a7) the callback of kind 3 (D); none before a start gave the callbacks (D: 0x517f0777)
// Assumed: the A53 runs; its Bluetooth controller is missing, and its access point comes up at once (A-WIFIAP): the
// setup's page is what an owner sees, and a start without a controller ends as one no phone answers. An A53 that
// does not start resets the camera instead (D: the start's 10 s timer), which is no answer for a menu row. The
// manager's other commands have no answer read: the session stops there and names the command. Under camapp 1 S-TRAACK
// answers the application's Bluetooth transactions, so none of the two Bluetooth commands comes here (wifi_ask takes the
// transactions), but the application asks for Wi-Fi itself, and those two do (4.10.17)
const WIFI_AP_START = 0, WIFI_AP_STOP = 1, WIFI_BLE_START = 2, WIFI_BLE_STOP = 3, BLE_NO_RADIO = -102, BLE_NO_RADIO_NS = 50 * 100e6;
const WIFI_NAMES = ['Wi-Fi start', 'Wi-Fi stop', 'Bluetooth start', 'Bluetooth stop'];
const WIFI_MODE_AT = 152, WIFI_CALLBACKS_AT = 172, WIFI_KIND_UP = 0, WIFI_KIND_STOPPED = 3, WIFI_KIND_FAILED = 6, WIFI_BLE_FIRST_MODES = [0x10, 0x100];
// the application's callback for a Bluetooth that is on is the first word of BLE_HDLR's callbacks, the one for a
// Bluetooth that is off the fourth (D: 0x50a6d6e3, 0x518f541c; E146 0xa3217098, E147 0xa32166ec)
// --wifi native: the manager's own way from the A53's answer to its callback, the A53's stop and the supply's
// switch-off with their waits in it, to the end of the power-off (0.8 s on E143, 2.0 s on E146, 1.6 s on E147 with its
// second try, X): the power-off's bound after the answer (I)
const WIFI_STOP_NS = 4e9;
const WIFI_BLE_ON_BEFORE_OFF = 12;
export const wifiManager = () => (ON_LAB_MODEL ? WIFI_MANAGER_E143 : valueAt(FACTS[MODEL] ?? {}, 'wifi_manager') ?? null);
// what S-WIFIMNGR does with the words of a post to the manager: {command, param, answers}, or null for one it has no
// answer to. mode: the parameter block's, which a start of the Bluetooth is told by. answers: [callback ('ble_on',
// 'ble_off' or a kind of Wi-Fi's), result, ns after the post]; radio: ns the A53 is busy with a Bluetooth start;
// up: whether the access point comes up (A-WIFIAP)
export function wifi_rule(words, mode = 0, up = true) {
  if (!words || words[0] !== 0 || words[1] !== 0) return null;
  const command = words[2] & 0xFFFFFF, state = words[2] >>> 24, param = words[3] >>> 0;
  if (command === WIFI_BLE_START && param !== 0) {
    const first = WIFI_BLE_FIRST_MODES.includes(mode);
    return { command, param, answers: [first ? ['ble_on', 0, 0] : ['ble_off', BLE_NO_RADIO, BLE_NO_RADIO_NS]], radio: BLE_NO_RADIO_NS };
  }
  if (command === WIFI_BLE_STOP) return { command, param, answers: [['ble_off', 0, 0]] };
  if (command === WIFI_AP_START && param !== 0 && state <= 1) return { command, param, answers: up ? [[WIFI_KIND_UP, 0, 0]] : [[WIFI_KIND_FAILED, 0, 0], [WIFI_KIND_STOPPED, 0, 0]] };
  if (command === WIFI_AP_STOP && param === 0) return { command, param, answers: [[WIFI_KIND_STOPPED, 0, 0]] };
  return null;
}
// S-WIFIMNGR where S-TRAACK answers the transactions (docs/hle-gaps/4.10.md 4.10.12; src/fw/facts-rec.mjs bluetoothEnds
// has the evidence): connectBle and disconnectBle reach no component there. S-TRAACK's 0 is the component's own answer to
// a request that does not wait, "taken" (X: E143's under control camapp 3); its end is an application event, which the
// component posts when the manager reports a Bluetooth that is off. So the same failed start as above, seen one layer up:
//   connectBle of the pairing's kind, wait 0   the event after the same 5 s; the application takes it as a failed start
//                          and asks for the stop
//   connectBle of the setup's kind (0, Device Connection), wait 0   the module reports a Bluetooth that is on before it
//                          asks the radio (D): the component's other event at the step's end, and the application goes on
//                          to Wi-Fi's start (X; 4.10.17)
//   connectBle of another kind   not modelled: the session stops by name
//   disconnectBle, wait 0  the event at the step's end, after a start's still to come (the manager runs one at a time,
//                          I) and after the module's own answer to the setup's start, 5 s after it (u_ble_stop's wait)
//   disconnectBle, wait 1  no event: the component answers the request itself once the module is off, without an error (D),
//                          which S-TRAACK's 0 is. With a start's event still to come it would take that one: not modelled
//   connectBle, wait 1     (the application's shutDown with a paired phone, D) the component answers with an error object
//                          after the 5 s: what the exec returns for it is not read, so the session stops there by name
// The component's properties are cleared with each end, as it does (none on E137 and E139). pairs, sets_up: the start is
// of the pairing's kind, of the setup's. {event, after, on} (event false: none; on: the event of a Bluetooth that is
// on), or null for a start without an answer here
const BLE_SETUP_KIND = 0;
export function ble_rule(start, wait, pairs, sets_up = false) {
  if (start && sets_up && !wait) return { event: true, after: 0, on: true };
  if (start) return wait || !pairs ? null : { event: true, after: BLE_NO_RADIO_NS };
  return { event: !wait, after: 0 };
}
// what S-TAKERDY does with a request the API sender posts to queue q (command: the message's word 2; kind: the
// packet's word at kind_at): 'ready' (the reply, then the event), 'take' (taken, no reply), 'highres' (High Res
// Shot's take-picture request: taken by TAKE_MAIN's still states alone), 'other-kind' (command 0
// of another kind: S-MODACK's status alone, logged) or null (not S-TAKERDY's: S-MODACK's status); null on a body
// without the rule's reads (tr: takeRequests())
export function take_ready_rule(q, command, kind, queues = apiQueues(), tr = takeRequests()) {
  const T = TAKERDY_E143;
  if (!tr || queues[T.queue] !== q) return null;
  if (command === T.ready) return (kind >>> 0) === T.ready_kind ? 'ready' : 'other-kind';
  return command === T.take ? 'take' : command === T.highres ? 'highres' : null;
}
// TAKE_EXEC's command 12, a series' next frame (docs/hle-gaps/4.3.md 4.3.73; D on E143): TAKE_MAIN's handler 0x503b6571
// (HsContWait's, 0x503b652e; HsContTake's and HsContRdy's the same) queues the packet, command 11's form with the shot
// id at +0, on the list 0x62a4b390, and HsContTake takes one for each further capture. The application sends one for
// each frame after the first right behind command 11 (X: two for a 3-frame HDR bracketing, three for HDR1)
const TAKE_NEXT = 12;
// The take-ready's kinds for Pro Capture and for LIVE COMP's preparation, whose take-picture request has its bit too
// (X, E143 and E144; take_ready, takepic_hold). Pro Capture's request, command 18, has READY_PROCAP where it comes at S1
// and RELEASED in its place where S2 is given already, a touch release's (X): TAKE sets by them the byte 0x620d0fac to 1,
// or to 2, as its command 20 does (E144 0x502a3a50..0x502a3a67, in the request's own handler: 0x502a3880..0x502a3889; D)
const READY_PROCAP = 0x4000, READY_COMP = 0x2000, RELEASED = 0x8000;
// Pro Capture's value in the drive's group whose frames go through StlTake (docs/om1-shutter-spec.md; 42 and 43 go
// through StlUhs)
const PRO_CAPTURE = 39;
// The status of TAKE_MAIN's reply to a command 11 or 12 it did not take: StlEnd2 (0x503b407d, docs/hle-gaps/4.6.md
// 4.6.29) and its token 69 handler 0x503b6e00 where (0x62a4b5ac) has bit 2 (`mov 6784,d2` at 0x503b6e1d, D;
// docs/hle-gaps/4.4.md 4.4.15)
const TAKE_NOT_TAKEN = 6784;
// the sensitivity from which the library takes a still's dark frame off without a gain, in TAKE's mode 9: 1536 in 1/256 EV,
// ISO 200 (0x504e94e0, D), of the capture request (0x503bde70, D); below it the gain is 269 / 256
const DARK_GAIN_SV = 1536;
// The commands of TAKE_EXEC that end a series on the bodies before the OM-1, whose requests S-TAKEPIC lists itself
// (takepic_list; docs/model-survey.md finding 199): the abort 14 and the stops 17 and 7, which ContAf, ContAfStop and
// ContWait take to ContEnd (E144 0x502a03af, 0x502a0524, 0x502a060c) and StlTake keeps in the stop word, by which the
// driver's event says that no further frame comes (0x502a49ba..0x502a49d6; D); and 15 and 16, the end of an exposure
// held open (0x5029dece, D), which the abort ends too (0x502a2665)
const TAKE_ABORT = 14, TAKE_STOPS = [7, TAKE_ABORT, 17], TAKE_EXPOSURE_END = [15, 16];
// TAKE's module events of an exposure there, {u16 0, event, parameter} to the queue the release's request named (+4),
// as S-TAKECMPL's (docs/model-survey.md finding 210; D on E144, X their order on E143): start as a frame's exposure
// starts (0x5029dd9d), done at its end (a single frame's 0x5029fa1e, a series' 0x5029e1d3 and 0x502a32e4), over once
// the release's exposures are over (a single frame's behind its done, 0x5029fa8b; a series' at its end). The
// application starts the through image on over and counts the custom self timer's frames on done (X). For command 18,
// TAKE_PROXY's: shot, a frame whose picture may be asked for, with its shot (0x502977b8), and count, the request's
// number of frames taken (0x50297bcc). first: behind the done of the first frame (the count 0x620d0b9c is 1) in a drive
// whose byte 0x620d0bbe is 1 or 2, a sequential one (0x5029e1f7..0x5029e21d, D; docs/model-survey.md finding 215).
// Where a dark frame follows, 0x04080037 comes in over's place (0x5029fa42..0x5029fa65, D)
const TAKE_EXPOSURE = { start: 0x04080036, done: 0x04080034, first: 0x04080050, over: 0x04080035, shot: 0x0408003b, count: 0x0408003d };
// TAKE_EXEC's command 20 there: S2 in Pro Capture (E144 0x5029c8ca, 0x5029cf39, 0x5029f319: the byte 0x620d0fac to 2
// and TAKE_PROXY's own command 20, whose handler 0x5029759d names the frames kept; D)
const TAKE_RELEASE = 20;
// and its command 19: a readout of LIVE TIME's exposure (liveshot.mjs TakeLive)
const TAKE_READOUT = 19;
// Command 18's packet: the u16 at +18 is its number of frames (E144 0x502977fa, D; X: AP's AE bracket 3, a silent
// sequential 826 or 2629); TAKE's allocator answers 255 where no shot is free (0x5029b466, D)
const BURST_COUNT_AT = 18, NO_SHOT = 255;
// The setting with which the custom self timer focuses again as it runs out, before each picture (1, the value at the
// start; E125 0x50977243, 0x50989f44; D, X). The sequence asks for the picture once the marks 2, 4 and 8 are set
// (0x50987892), which it takes from three events. Its request is TAKE_FUNC 42 of kind 0x10 (the packet's +4), and TAKE
// makes them so (D): the handler's branch for the kind sends TAKE_FOCUS 0xb00 (0x50299c20), whose AF publishes its result
// as at S1 (mark 4, or in MF set at once, 0x50989f6a); its reply 0x5029a412 sends TAKE_EXPOSE 0x903, which publishes the
// exposure's OK (0x50441e10; mark 2, or set at once where the exposure is locked, 0x50989f80), and then publishes the end
// (0x5029a47f; mark 8). At setting 0 the timer runs as the other bodies' (X)
// (docs/model-survey.md finding 215). The E118 family's three do the same (E118 0x50820753, E120 0x507cb4ae, E122
// 0x5080ffc6; the marks E122 0x5081c819, set 8 at 0x5081c782, 4 at 0x5081ff95, 2 at 0x5081ffab): the application there
// listens for the end and the AF's two results (E122 0x507a2762, 0x507a279d, 0x507a27dc), and TAKE's reply is E125's,
// TAKE_EXPOSE 0x903 and then the end (E122 0x502176d3, 0x502176fe, E118 0x5020509a, E120 0x501fcbe4; D;
// docs/hle-gaps/4.3.md 4.3.124)
const TAKE_ONCE = ['E125', 'E118', 'E120', 'E122'].includes(MODEL) ? { queue: 'TAKE_FUNC', command: 42, kind: 0x10, exposed: 0x04030021, end: 0x04080040 } : null;
// The HDR merge's still record request (the parameter block of REC_EXEC_MAIN 16; REC_IMAGE pairs Mode 4108 with the
// record's kind 11 at 0x5054c0cd..0x5054c0db; docs/hle-gaps/4.3.md 4.3.79): the Mode's and the frames' count's places,
// and the frames of HDR1 and HDR2 (X). A High Res Shot on a tripod asks with the same Mode for its eight (records of kind
// 20; X, 4.3.93, 4.3.97)
const MERGE = { mode: 4108, mode_at: 72, count_at: 124, frames: 4, tripod: 8 };
const TRA_EXEC_CALLS = A(0x50AF7CB9), TRA_EXEC_CALL = A(0x50AF7CBE);
// camapp 3, the transaction path native (docs/hle-gaps/4.1.md 4.1.5): S-TRAACK hands every transaction to the exec, whose
// remote path sends through the receiver substance's vt[41] (0x50af8487) and, for the RSB requests (the mode change
// that brings 420), the remote-call method 0x50ac734c: both entries S-RPC answered (menu.mjs RPC_ENTRIES), so the
// components were never asked; they run natively there. TRAACK_KEPT: the transactions S-TRAACK still answers 0 at
// the exec in that mode (none: the menu's stop is not one transaction, 4.1.5; PLAY_ANSWERED has the play module's
// requests that end with the lab's answer). TRA_NATIVE_LOG: tra_native's length
const TRAACK_KEPT = new Set(), TRA_NATIVE_LOG = 400;
// The VSC histogram under camapp 3 (docs/hle-gaps/4.2.md 4.2.1, docs/om1-vsc-spec.md section 13): DISPLAY cmd 13 / 14
// start the VSC's histogram on the TFT channel (0x501e14a4: INTEN1 |= 0x100, HIST1 = 1, X); the VSC model ends the run
// (A-VSCHIST-1, src/dev/vsc.mjs) and the ISR's bit-8 branch (0x501dec7f..e4) posts the done callback 0x501d71e1 to
// task 16 (0x50053505), which clears the run word 0x62a3eaf8, posts DISPLAY cmd 16 {0, 0, 16, &slot} from
// HIST_DONE_SEND while the word 0x62a3eabe is set, and sets the flag whose id is at 0x6004303a (D). Cmd 16 reads the
// bins (0x501d70e6) and starts the next run (0x501d6bec), a run every 50 ms of lab time (X). S-DISPQ runs that cmd 16
// as it runs the display manager's requests (dispq_accept, play.mjs).
// S-HISTEND: DISPLAY cmd 15 (0x501d709f) clears 0x62a3eabe and, while a run is on (0x62a3eaf8 = 1), clears the flag
// and waits for it 50 ms (OlyEvWt at 0x501d70d1, returning to HIST_WAIT_RETURN; the flag's only waiter, D: its id word
// is read at 0x501d70b2, 0x501d70c5 and by the done callback only). The menu sends it inside a display run, where lab
// time stands still: the lab clock runs to the run's end, a frame at a time on the channel where the run is (at most
// two frames, A-VSCHIST-1), and the wait then runs natively: S-IRQFIRST takes the VSC's IRQ, the wait blocks, task 16
// runs the done callback, which sets the flag, and the wait returns E_OK (X). Where the run has already ended, its
// interrupt still to be taken or the done callback itself queued on task 16's ring (DEFER_SLOTS calls of
// DEFER_SLOT_BYTES from DEFER_RING, the function first; pending from the read index DEFER_READ to the write index
// DEFER_WRITE: the poster 0x50053505 and the drain 0x50053157, D; docs/om1-kernel-spec.md 9.6), the wait runs
// natively at once; with neither the lab refuses it (another deferred call on the ring sets no flag). Before the unit
// was modelled S-HISTWAIT ran the wait to its 50 ms timeout (E_TMOUT), as it still does on a body whose VSC model has no
// histogram unit (kind 3). Kind 2 has it too (vsccompose2.mjs histMeasure2): E148's shooting screen starts a run (X;
// docs/model-survey.md finding 192), and playback's INFO four on every body with it. On the camera the run ends first,
// within a frame (I)
const HIST_WAIT_RETURN = A(0x501D70D8), OLY_EV_WAIT = A(0x5002BDD8), HIST_DONE_SEND = A(0x501D722E);
const HIST_DONE_CALLBACK = A(0x501D71E1), HIST_END_FRAMES = 2, HIST_WAIT_MS = 50, HIST_TIMEOUT = -50;
const DEFER_WRITE = A(0xA32C3E10), DEFER_READ = A(0xA32C3E12), DEFER_RING = A(0xA32C3E14);
const DEFER_SLOTS = 32, DEFER_SLOT_BYTES = 12;
const { INTEN1: VSC_INTEN1, INTST1: VSC_INTST1 } = BOARD.vsc.regs, HIST_END_BIT = 0x100;
// The imgpro unit at 0x9c600000 under camapp 3 (docs/hle-gaps/4.3a.md 4.3.1, docs/om1-imgpro-spec.md; the model
// src/dev/imgpro.mjs, S-IMGPRO). H-IMGPROINIT: the image library's init 0x5046d7ab, which USTART2's stage calls
// (0x501e91d8) and the lab does not run, in part: its IRQ attach 0x5048c3a0 (the library's 14 IRQs, each attached on
// CPUs 0..3 and disabled there; IRQ 300 with the unit's handler 0x5048bfe3 at level 4, which the go 0x5050a8ba enables
// on the calling core), its id bitmap's clear 0x5048ba3a and, of the units' init 0x50481211, only its call of the
// unit's own init 0x5050a6b2 (0x50481322); the rest of 0x50481211 (the units at 0x9c200000 and the others, which the
// lab does not model) and 0x5048d57f do not run. Without the attach the go's enable writes level 0 and the end is never
// taken: the request's wait runs out (1000 ms, 0x5049362a) and the kind's end runs anyway (X).
// S-STAGE9: the menu's image player (CapImg_ImagePlayer 0x50bad41b -> api_play 0x504067b9 -> the play buffer's
// 0x50a6c59b, command 0x300) waits for the image's stage 9 (0x50024de8(9), 2 ms sleeps until bit 8 of the stages' ready
// word is set; X: the OXF main thread slept there for good), which the boot's per-segment step 0x50024eda sets after
// the segment's read; module 9 has no static constructors (0x501e6102: count 0, D) and the lab's image holds every
// stage's code (as for S-BOOTSTAGE's stages 1 to 7), so the bit is set at the start; on the camera the step is
// posted only after stage 8's bit (docs/hle-gaps/4.6.md 4.6.4). Where CPU 1 is native (E143_FAMILY's default) segment 8's
// step sets stage 8's bit and the lab posts segments 9 and 10's steps after it (H-SEG910, src/lab/cpu1.mjs), which
// set the bit natively, and S-STAGE9 is not used (docs/hle-gaps/4.6.md 4.6.21)
// On the E144 family's boards (docs/model-survey.md finding 188) the unit is at 0x9cb00000 with IRQ 152 in the older
// layout; the attach is E144's 0x5035f908 (IRQs 148 to 152 and others, on its three CPUs), the clear 0x5035f201, and the
// unit has no init of its own: the library's init clears three of its words in line (0x503554d6..0x503554e2: the state
// the model starts in), so IMGPRO_UNIT_INIT has no place there and is not called
const IMGPRO_IRQ_ATTACH = A(0x5048C3A0), IMGPRO_IDS_CLEAR = A(0x5048BA3A), IMGPRO_UNIT_INIT = A(0x5050A6B2);
const STAGE_PLAY = 9;
// S-TRAACK: the request's vtable slot the exec deletes a consumed request through (docs/hle-gaps/4.1.md 4.1.2, D)
const REQUEST_DELETE_SLOT = 1;
// The touch shutter where S-TRAACK answers the transactions (fact 'touch_shoot', src/fw/facts.mjs touchShoot, which has
// the evidence and the bodies' ids; docs/hle-gaps/4.3.md 4.3.84; E143's addresses).
// S-MOVAREA: at a touch on the shooting screen the GUI asks which part of the screen a touch may name
// (OlyHfwOpeShoot::getMovableArea, TRA 988) and forwards the touch as a release (69) inside it, as "no area" (55)
// outside it and without a reply. The shooting component answers with what CapThr_ThroughImage::getMovableArea
// computes: the function runs here natively, on the object the bring-up made, with the request's zoom type, and its
// eight words are put in the exec's object as the exec keeps a remote reply (halfwords in a block of the firmware's own
// allocator at +16, their length at +28), which the reply's reader takes and the object's destructor frees. E143 under
// control camapp 1 gives the area its component answers under camapp 3: 60, 0, 840, 0, 60, 599, 840, 599 (X). Where the
// function answers 0 (no frame record) it wrote no area and the request stays without a reply, as before (I).
// S-RELSEQ's touch release: the application takes the forward as TOUCH_START_SHOOTING and asks for the shot with
// OlyHfwOpeShoot::notifyGesture (TRA 984, +32 the gesture 0, +36 the kind 1 where the body has one). On E143 under
// control camapp 3 that request alone starts the release (X: with it answered at the exec no callback comes and no
// picture; with ctrlRelease 974 or startZoomFrame 966, which the touch also sends, answered so, the picture is taken).
// It starts S-RELSEQ's release at the step's tick; its gesture 1, the finger's lift, is that release's keys up
const TOUCH_SHOOT = ON_LAB_MODEL ? TOUCH_SHOOT_E143 : valueAt(FACTS[MODEL] ?? {}, 'touch_shoot') ?? null;
const REPLY_AT = 16, REPLY_LEN_AT = 28, AREA_WORDS = 8, TRA_ARGS = 32, GESTURE_TOUCH = 0, GESTURE_LIFT = 1;
// S-OUTDEV (E143, E146 and E147 with the HDMI port, docs/hle-gaps/4.9.md 4.9): the application's change of output
// device, TRA 588 (OlyHfwOpeCamCom 0x50abcf49 builds it at 0x50abf14d: +32 the device, +36 the second device, +40 0);
// the active state's component takes it (CmpCst_Function 0x50ce992d..0x50ce9a0a, CmpSqp_SequencePartsBase 0x50c8fd69)
// and sends
// the IO-device capability event 224 (constructor 0x50bf2f4e: +28, +32, +36 the request's three words), which
// CapIod_IODevice (the singleton 0x50be92ca) takes in its state 6 (0x50beace2 -> 0x50beab11) and opens the device;
// its dispatchEvent is the reactive's vtable slot 33 (0x50bea64b)
export const TRA_OUTPUT_DEVICE = 588;
const OUTPUT_HDMI = 8, IOD_INSTANCE = A(0x50BE92CA), IOD_EVENT_NEW = A(0x50BF2F4E);
const IOD_EVENT_BYTES = 40, IOD_STATE_READY = 6, RX_DISPATCH_SLOT = 33;
// the lab time S-OUTDEV's dispatch may run at its idle points (above the display's 1 s guard between two device changes)
const OUTDEV_MS = 2000;
// the property setter CapIod writes the output-device property through (0x50ab4f75 -> 0x503c4b2f, d0 id, d1 value)
const OUTDEV_PROP_SET = A(0x503C4B2F);
// S-OUTDEV's rule (docs/hle-gaps/4.9.md 4.9.2): it runs on a body where the three HLS addresses it calls are placed
// and the HDMI open it leads to gets AUD_EXEC's reply: AUD_MAIN's with the audio hardware (H-AUDSTART), else
// S-HDMIAUD's, where the port places the driver's exchange (E143 with --audio auto; E146, E147). Until 2026-11-23 it
// was gated to E143
const OUTDEV_SITES = [IOD_INSTANCE, IOD_EVENT_NEW, OUTDEV_PROP_SET];
// S-HDMIAUD (docs/hle-gaps/4.9.md 4.9.2; D unless tagged): the HDMI driver's two AUD_EXEC requests, function 36
// (0x501d67b4, the open's, called at 0x501d5cba) and function 37 (0x501d683d, called at 0x501d5f2d), each a 16-byte
// message [reply queue (0x60043308), function, 1, the 52-byte block whose byte 0 is the function] posted with
// OlyQeWr (the calls at 0x501d682b / 0x501d68b4, returning to 0x501d6832 / 0x501d68bb), and the reply's read
// (0x501d68c6: OlyQeRd of 12 bytes from the reply queue, the call at 0x501d68f9; the reply is good when its u16 +0 is
// 0 and its word +4 is 36 or 37, 0x501d6905..0x501d691d). AUD_MAIN's own reply to the open's function 36 is [0, 36,
// the block] and the read returns 0 (X, E143 with --audio auto: the 12 bytes the read returned), S-MODACK's form
const HDMI_AUD_POSTS = new Map([[A(0x501D6832), 36], [A(0x501D68BB), 37]]), HDMI_AUD_READ = A(0x501D68F9);
const HDMI_AUD_MESSAGE = 16, HDMI_AUD_REPLY = 12;
// A-HDMICAL (docs/hle-gaps/4.9.md 4.9.2): the factory calibration word, data object kind 0x874 (2164) of the store F
// (X: E143's image list at 0x600bcbe0, between F's layout 0x600bcac4 and E's 0x600bef28, holds it with the template
// 0xfffffffe, as E146's does; the settings spec 2), which the HDMI connect check's predicate reads on E146 and E147
// (src/fw/facts.mjs hdmiCalib)
const TYPE_CODE = 25937, CALIB_KIND = 0x874, CALIB_UNSET = 0xFFFFFFFE, CALIB_ANSWER = 0, SETTINGS_READ = A(0x500417DA);
const SHOOT_POST = A(0x50AF4451), SHOOT_REACTIVE_VT = A(0x60DFF400);
const HEAP = A(0x62424700), HEAP_END = A(0x6268D380);
// the callbacks' ids, by name in the build's CBS name table (src/fw/facts.mjs cbsIds): a build may number one
// otherwise (E142's END_SHOOTING_PICTURE is 369, E143's 211)
export const CBS = fact('cbs', CBS_E143);
// S-RECVIEW on S-TAKEPIC's native route (docs/hle-gaps/4.1.md 4.1.19): the sequence's own REQUEST_DISPLAY_RECVIEW,
// id 294 in the CBS name table's row {name, id} (E143's at 0x61318690; E146's and E147's rows, read by hand, in the
// section; D), which it posts at the release (phase 109 -> 110), then END_RECVIEW (X on E143, E146 and E147; the
// others' CBS name tables have the same row, docs/model-survey.md findings 192, 198, 216)
export const CBS_REQUEST_DISPLAY_RECVIEW = {
  E143: 294, E146: 294, E147: 294, E144: 294, E148: 294, E139: 294, E134: 294, E137: 294,
  E142: 294, E140: 294, E125: 294, E145: 294, E133: 294, E130: 294, E129: 294, E132: 294,
  E118: 294, E120: 294, E122: 294,
}[MODEL] ?? null;
// S-RECVIEW's picture on that route (docs/hle-gaps/4.1.md 4.1.53): the application's request for the rec view's image,
// REC_EXEC_MAIN command 19 of Mode 0x2001, sent after the capture and before its DISPLAY cmd 5 puts the image on as IMG2.
// The parameter block's fields as REC_MAIN copies them into its packet (E143 0x50539c13..0x50539dfb, E146 from
// 0x5051721a, E147 from 0x50526302: the same offsets; D): +8 the shot, +84 the display form (low byte; 3 sends the TH
// request 0x5054c1ad) and the image's format bits, +86 MM's handle of the element, +88 another handle taken before it,
// +94 the view's size, +98 the picture's centre in the view, +102 its size. REC's destination record (0x505472ca..
// 0x50547318, E146 from 0x50525070, E147 from 0x50534275; D): the picture at (centre - size / 2) with x and the width
// even, YC422 (3074; 3298 with the bit 0x4000), in rows of the element's width. 3298 is 3074 with the output direction 3
// and the mirror bit (4.8.41), whose first pixel goes to the first row's right end (0x5047f1bb..0x5047f1fe, D), so the
// picture's left and right change places (I: from the start); the application asks for it at the monitor's selfie
// position (X, MODE_SELF_SHOT 1). api_rec sets 0x4000 by bit 0 of the application's flags (0x504166e0..0x504166ef), 0x2000
// by their bit 5 (0x50416711..0x50416723) and 0x8000 where the halfword +22 of its argument is 1 (0x504166f1..0x504166ff;
// D): X on E143 and E146 with the save slot 2 in the mode 0, and in the modes 2 and 3 with no card in. REC tests 0x8000
// in 0x5053dcbd alone (E146 0x5051b578, E147 0x5052a668; no other body has the test in this form), where with the
// request's +80 at 2 or 3 it takes the shot record's halfword +37898 for +37900 (the second slot's image type, I).
// Neither destination reads it (0x50547304, 0x5054745e..0x50547692): the picture and its place are the same (D). And the
// form 1 (0x504166c3..0x504166dc; D): the rec view with playback's INFO display
// at Detail, a small picture (X on E143, E118, E120 and E122). REC compares the form with 2 and 3 alone (D: its low byte,
// kept at E143 0x50539dbb and E122 0x5050c103, on the 19 bodies), and the display's highlight unit is then on for the
// layer 1, the image plane 2 (X, E122: HILIGHT1 0x221; A-HILIGHT-2 and A-HILIGHT-3; docs/hle-gaps/4.3.md 4.3.124). On
// the E118 family the application then waits without a limit for the display's histogram event 0x04020301 (E122's wait
// 0x5073f9b4 of its 0x506d10c9, X), which the kind-3 VSC's model has no unit for: the form is refused by name there
// 0x2000: a JPEG of the shot for a computer, into the buffer of the handle at +90 (0xffff: the live view's), beside the
// element's picture or, with +86 at 0, alone (docs/hle-gaps/4.10.md 4.10.13)
// Mode 0x2002, Multiple Exposure's view of a frame that waits for the next one (X: +8 is 0, +12 the shot, +124 1): REC
// takes the shot at +8 + 4 * +124 and, where +124 is 1, makes the image by Mode 0x2001's own routine (0x5054cbe8; D)
export const RECVIEW_REQUEST = { command: 19, mode: 0x2001, frame_mode: 0x2002, mirrored: 0x4000, second: 0x8000, detail: 1, jpeg: 0x2000, live: 0xffff, bytes: 126,
  shot_at: 8, mode_at: 72, form_at: 84, handle_at: 86, first_at: 88, jpeg_at: 90, view_at: 94, centre_at: 98, size_at: 102, count_at: 124 };
// S-RELSEQ under control camapp 3 (docs/hle-gaps/4.1.md 4.1.12, docs/hle-gaps/4.3a.md 4.3.8; D, X): when the native
// shooting sequence runs (through image on, phase 101 -> 102 -> 103 -> 106), the firmware's own shooting reactive
// posts START_SHOOTING_PICTURE (at S1 READY entry), START_FOCUS (at S1 READY entry when half-press AF is on),
// END_SHOOTING_PICTURE (at STANDBY entry from END_WAIT) and START_EXPOSE (at S2 TAKE_PICTURE entry) through
// SHOOT_POST. Observing native SHOOT_POST calls under camapp 3 lets S-RELSEQ skip duplicates of callbacks the native
// sequence already posted, while keeping its fallback whenever the sequence did not run (before the through image
// starts, or S2 with S-TAKERDY off).
export function relseq_skip_native(native_step, native_shot_started, name, cbs = CBS) {
  if (name === 'START_SHOOTING_PICTURE') return native_shot_started || native_step.has(cbs.START_SHOOTING_PICTURE);
  if (name === 'START_FOCUS') return native_step.has(cbs.START_FOCUS);
  if (name === 'START_EXPOSE') return native_step.has(cbs.START_EXPOSE);
  return false;
}
// S-RELSEQ's shooting phase during a movie: the phases the shooting component's sequence enters (CmpSqp_SequencePartsBase,
// setter 0x50cc6121: 113 at 0x50c87a17 (MOV_READY, I), 114 MOV_READY_FINISH, 115 MOV_RECORDING, 117 MOV_END), which the
// phase query 0x50ab57e9 answers in place of 100 (no sequence controller in camapp 1). getMovieState is 1 at 113..116.
const PHASE_QUERY = A(0x50AB57E9);
// S-SEQSTANDBY (E143; docs/hle-gaps/4.3a.md 4.3.8; D unless tagged). OlyHfwOpeShoot's gate 0x50ab5f6f answers 1 where the
// phase query answers 101, the sequence parts' STANDBY (X: control camapp 3's answer at the shooting screen and with
// the menu, the Super Control Panel or playback open; 102 from S1's READY on). The gate has three callers: the two
// forms of Shooting::setFocusModeChange (API 0x20183: 0x50b53072 -> 0x50adfbc3 and 0x50b53009 -> 0x50adfb2a), which
// write MODE_AF_CHANGE (535) only behind it and return 0xf0000058 otherwise, and
// OlyHfwLowApiWrap::getShutterSpeedLimit (at 0x50ac4792, reached with MODE_CAMERA 6 only: the dial's M and B, X). With
// no sequence controller ((0x6035f024) 0: control camapp 1, where the HLS components do not run) the query answers
// 100: the start's setFocusModeChange and every later one of the Fn lever's were refused (X). The stand-in answers
// the gate's own call of the query (the return address 0x50ab5f74, no other of the query's callers) with 101 while
// that word is 0 and S-RELSEQ's release sequence is at rest (standby(): no shutter stage held, no callback of a
// release pending, no recording), under control camapp 1 alone: under control camapp 2 the word is 0 at the start
// too (X: answered there, the start took one more focus-mode request to TAKE, test_take.mjs), and the components'
// query stays the firmware's. That the camera's sequence stands by through a rec view's end is not measured (the
// lab's own shot under control camapp 3 does not end): until S-RELSEQ's last callback of a release the gate keeps
// its refusal
const STANDBY_GATE_RETURN = A(0x50AB5F74), SEQ_CONTROLLER = A(0x6035F024), PHASE_STANDBY = 101;
// the sequence's phase while a self timer runs (X on E143, control camapp 3: 105 from START_SELF_TIMER to START_EXPOSE)
const PHASE_SELF_TIMER = 105;
// ... and through an exposure held open and into its dark frame (X on E143, control camapp 3: LIVE COMP, LIVE TIME and
// BULB). endShootingService goes on at 101 and at 100 alone (D, 0x50ad7e8a's first two queries): with the 100 of no sequence
// controller a PLAY pressed in LIVE COMP was carried out at its end, before its picture was recorded (X)
const PHASE_EXPOSE = 106;
// HALF_AF: whether S1 runs an AF (E143; docs/hle-gaps/4.3a.md 4.3.8; D unless tagged). The sequence parts send
// evTraResShtStartFocus (TRA 1323, the reactive's START_FOCUS) from READY's entry (0x50c88324 -> 0x50cad835) only
// where 0x50ca8b44 answers 1, whose last test 0x50ccef3c reads the property MODE_FOCUS (25, through 0x503ee3bf: 0
// S-AF, 1 MF, 2 C-AF; X: the store's 0 reads 0 and its 2, the shooting screen's MF, reads 1). 0 asks
// MODE_HALF_RELEASE_AF_SAF (1933) for 1, or, with the store's MODE_FOCUS at 11 or 12 (0x50bcacce; which modes they
// are is not read), MODE_START_STAR_AF (2092) for 0; 2 asks MODE_HALF_RELEASE_AF_CAF (1934) for 1; any other value, MF
// among them, answers 0. Without it the sequence builds neither 1323 nor END_FOCUS's 1321 and READY ends at once (X:
// control camapp 3 with --take probe at SW_2, phase 103 and the take status's READY and READY_FINISH bits in S1's
// step, isFocus 0; at SW_1 it builds 1323 and waits in phase 102). 0x50ca8b44's tests before it (0x504106f8, a state
// test and the take capability's 0x50bc71cc, objects control camapp 1 does not have) are taken as passing (I). The
// ids (the property, the store's MODE_FOCUS and its star values, the three settings) are E143's on E143 and the rule's
// reads elsewhere (fact 'half_af', src/fw/facts.mjs halfAf: the two tests' forms at their places, docs/hle-gaps/4.1.md
// 4.1.24; D: E146's are E143's, E147's and E148's settings are 1961, 1962 and 2120, the same names).
// The 15 bodies before E148 ask by the AF lock mode instead (halfAfLock; docs/model-survey.md finding 200; D, and X on
// E134 and E139 under control camapp 3): the mode is MODE_LOCK_SAF (66) + 1 in S-AF, MODE_LOCK_CAF (67) + 1 in C-AF and
// 5 in MF, and 0 for a value outside them; on E144 and E139 the two star modes ask MODE_LOCK_SAF's fellow for the starry
// sky AF (1842, 1841) at 0 for mode 1 and at 1 or 2 for mode 3. The modes 3 and 4 leave the AF to another button (I):
// there S1 runs one only where the property MODE_HALF_RELEASE_AF is 1 (E144 1613, E139 1612), on the 13 others none.
// Mode 5 runs none, every other mode one. LOCK_MODES: a setting's value to its mode
const FOCUS_SAF = 0, FOCUS_CAF = 2, FOCUS_MF = 1;
const LOCK_MODES = { saf: [1, 2, 3], caf: [1, 2, 3, 4], star: [1, 3, 3] }, LOCK_MF = 5, LOCK_OTHER_BUTTON = [3, 4];
export const halfAfIds = () => (ON_LAB_MODEL ? HALF_AF_E143 : valueAt(FACTS[MODEL] ?? {}, 'half_af') ?? null);
// S-RELSEQ's release sequences run only while the application's shooting service runs: OlyHfwOpeShoot's
// startShootingService (its start, 0x50ae1124) and endShootingService (0x50ad7e8a; playback ends it), each at the load
// of its opening trace (bin/port.mjs places both by src/fw/facts.mjs shootingService).
const SHOOTING_START = A(0x50AE1124), SHOOTING_END = A(0x50AD7E8A);
// S-SEQSTANDBY at endShootingService's gate (fact 'shooting_end', src/fw/facts.mjs shootingEnd: E137, E142, E140, E145,
// E133, E130, E129, E132; docs/model-survey.md finding 171, which has the addresses; D unless tagged). There the
// shooting phase is a word that the shooting sequence's parts write, 1 in standby, and the function returns 0xf0000058
// unless it is 1, with the service's own word still 1. No sequence runs under control camapp 1, so the word stays 0 and
// PLAY's end was refused (X); the start at PLAY's return then found the service running and answered API_SUCCESS before
// its start proper, where S-RELSEQ looks for it (X: no picture after playback). The gate's own call of the query is
// answered with the standby while the word is 0 and no release is under way (end_rest: no shutter stage held, no
// END_SHOOTING_PICTURE pending, no recording); the rec view does not count, since the sequence posts
// END_SHOOTING_PICTURE, with which S-RELSEQ starts it, at its standby (E143, control camapp 3; I here). Otherwise the
// firmware's refusal stands, and the service runs on.
const SHOOTING_END_GATE = ON_LAB_MODEL ? null : valueAt(FACTS[MODEL] ?? {}, 'shooting_end') ?? null;
// that word in TAKE_PICTURE_AUTO (E142 0x50934fb1, D; X on E130, E133, E140 and E142: takepic_auto_wait)
const PHASE_AUTO = 9;
// H-DEFERHOLD (docs/model-survey.md findings 22, 179 and 198; D unless tagged). A state table of the
// application answers an event it cannot take yet with the event itself as the pass's next event (E145's action
// 0x50c06881 puts 0x04000013 there), and after each pass the main loop posts that one to its own queue by EVENT_AGAIN
// (d0 the event, 0 for none; d1 its parameter; a0 the queue's object). The event then comes round behind the messages
// that arrived meanwhile until another state takes it: a release's ShootingStill until END_SHOOTING_PICTURE. On the
// camera the modules' notifications arrive while it spins (I). In the lab they are S-RELSEQ's, posted after a settle
// that waits for every task to rest: E145's first S2 brought the GUI's event 19 within START_SHOOTING_PICTURE's
// settle, which then ran 5240 passes of 54 us to its limit (X). So the event that comes DEFER_PASSES times in a row
// from one caller with nothing between is held at its next post, and given back to EVENT_AGAIN after the next pass that
// has no event of its own: behind the message that pass took, where the spin would have it. A deferral that ends by
// itself is left alone, its row ended by the first pass without an event of its own, and so are two events deferred in
// turn, since each one's post starts the other's count again: they would spin to the settle's limit (no session is
// known to do it). Under control camapp 3 the modules' tasks run, but only once the lab's settle has seen every task at
// rest: E145's first S1 and E132's S1 in the rec view spun to the same limit (X), so the hold is on there too, but on
// E143, whose sessions have not needed it
const EVENT_AGAIN = A(0x5108B904), DEFER_PASSES = 100;
export class DeferHold {
  // list: the events held, the first first (E145 with the rec view off defers its event twice in one release, X)
  constructor() { this.last = null; this.passes = 0; this.list = []; this.holds = 0; this.given = 0; }
  get held() { return this.list[0] ?? null; }
  // One call of EVENT_AGAIN: the event and parameter to go on with ([0, d1]: none)
  post(from, event, param) {
    if (event === 0) {
      const k = this.list.findIndex((h) => h.from === from);
      if (k < 0) { if (this.last?.from === from) this.last = null; return [event, param]; }   // (the row ends)
      const [h] = this.list.splice(k, 1);
      this.given += 1;
      this.last = null;
      return [h.event, h.param];
    }
    const l = this.last;
    if (l === null || l.from !== from || l.event !== event || l.param !== param) { this.last = { from, event, param }; this.passes = 1; return [event, param]; }
    this.passes += 1;
    if (this.passes <= DEFER_PASSES) return [event, param];
    this.list.push(l);
    this.last = null;
    this.holds += 1;
    return [0, param];
  }
}
// S-SNDLEVEL (control camapp 1; fact 'sound_level', src/fw/facts.mjs soundLevel; docs/model-survey.md finding 179; D
// unless tagged). The menu's Recording Volume page asks the sound API for the microphone's level (user 22 of category
// 96), which registers the GUI's callback and sends the sound component a request (TRA 671 on E143), and then defers
// every message until that callback's event, EVT_REFRESH_MIC_LEVEL_BAR (0x9c01). The component reads the level, notifies
// the readout's end (302, CBS_END_SOUND_LEVEL) and sends itself the request again. No component runs under control
// camapp 1, S-TRAACK's exec answers the request alone, and the page's first deferred key ran to the lab's storm guard
// (X). The stand-in calls the component's own notification after the step for each request the application sent; the
// page then takes its event as on E143 (X), where the notification came 73 and 104 ms after the request (X, control
// camapp 3). The level itself is the sound driver's, which has measured nothing: the bars show no sound
const SOUND_LEVEL = fact('sound_level', SOUND_LEVEL_E143);
// The callbacks of a recording's start in S-RELSEQ's order, by where the mode dial stands (docs/model-survey.md
// finding 179). At Movie the native sequence posts START_RECORDING_MOVIE first and START_SHOOTING_MOVIE last (X, E143,
// control camapp 3: 216, 205, 206, 233 (ENABLE_AFL, not posted here), 92), and the application's movie state counts on
// it: in ShootingMovie START_RECORDING_MOVIE runs startRecordingMovie, and START_SHOOTING_MOVIE, ignored before that
// state's change, then brings the recording screen (X, E139's trace strings). At the other positions the application
// comes from ShootingStill, where START_SHOOTING_MOVIE runs startRecordingShootingMovie and START_RECORDING_MOVIE
// changes nothing (X, E139), so there the old order stays
const MOVIE_START = ['START_READY_MOVIE', 'END_READY_MOVIE', 'START_SHOOTING_MOVIE', 'START_RECORDING_MOVIE'];
const MOVIE_START_DIAL = ['START_RECORDING_MOVIE', 'START_READY_MOVIE', 'END_READY_MOVIE', 'START_SHOOTING_MOVIE'];
const MOVIE_PHASE = { START_READY_MOVIE: 113, END_READY_MOVIE: 114, START_SHOOTING_MOVIE: 115, START_RECORDING_MOVIE: 115,
  STOP_SHOOTING_MOVIE: 117, END_RECORDING_MOVIE: null };
// The end of a recording, and the time from the power lever's off to it (docs/hle-gaps/4.3.md 4.3.96). At the lever the
// application ends its service only where OlyHfwOpeShoot::ctrlRelease answers 0 (E134 0x50cd1aca, D), which wants the
// phase 100 or 101 (E134 0x50815223, D): during a recording it is refused, and nothing waits with a limit. It asks again
// at the recording's end. That end is the sequence's own: on E143 (X, control camapp 3) the lever has the shooting
// component enter MOV_END, phase 117, beside the application's handler (its event's case 0x50c6229c, 0x50cc85a6,
// 0x50cc6121), and STOP_SHOOTING_MOVIE and END_RECORDING_MOVIE follow 3 ms after the lever, the refusal before them
const MOVIE_STOP = ['STOP_SHOOTING_MOVIE', 'END_RECORDING_MOVIE'], LEVER_STOP_NS = 3e6;
// S-RELSEQ's rec view and self timer (docs/hle-gaps/4.3.md 4.3.83): the application's cancelRecview and abortSelfTimer,
// by which a key ends each early, and its word of the timer's count (fact 'release', src/fw/facts.mjs releaseCalls; D);
// the view's time before 4.3.83, the mutant recview-500ms's
const RELEASE = fact('release', RELEASE_E143), RECVIEW_500MS = 5;
// The rec view component's state while it shows the picture (S-RVSTANDBY's word, fact recview): 4, [RecView]
// entryView's (its entries store 2, 3, 1, 4 in the order Create, DispWait, Standby, View on every body,
// src/fw/facts.mjs recViewStandby, D; X: E143's word goes 1, 2, 3, 4, 1 through a shot). At MENU the application asks
// it, and calls cancelRecview only in a rec view (X: with the word left at 1 E118, E130 and E144 open the menu and
// never call it)
const RECVIEW_VIEW = 4;
const DEFAULT_SHUTTER_S = 1 / 125;
const TV_OPEN = -32768;   // the plan's Tv of an exposure held open (BULB, and TIME: 0x50597033)
// S-CARD's mount state words; the port places the first by the rule (src/fw/facts.mjs mountState: the mount state
// setter's medium 4 store, docs/model-survey.md finding 155)
const CARD_STATE = [A(0x60360BFC), A(0x60360C08)], CARD_MOUNTED = 8, SHOTS_QUERY = A(0x50419164), MOVIE_TIME_QUERY = A(0x5042DA58);
// S-CARD's media status: the HLS media layer's status word of the first slot's card (SD 0x60360bec, SD2 0x60360be4,
// IN 0x60360bdc; its setter 0x50aca703 names the values in its trace: 0 NO_MOUNT, 0x1000 COVER_OPEN, 0x1001
// NOT_PRESENT, 0x2000 UNFORMAT, 0x2001 ERROR, 0x3000 PROTECT, 0x3001 DATA_PROTECT, 0xf000 OK, D), which the media
// manager sets OK after a mount (0x50bb816e..0x50bb8183) and the lab, which does not run it, left at the image's 0,
// NO_MOUNT, beside the mount state 8. The restriction table reads it (0x50b80ba1 -> 0x50aca556): canExecute of the
// erase mode (3238) wants OK, PROTECT or DATA_PROTECT (its condition 122, 0x50b7e96b, list 3 of 0x60e4eafc), so
// E143's Delete opened no dialog (docs/model-survey.md finding 138). The port places the word by the rule
// (src/fw/facts.mjs mediaStatus: the setter's medium 4)
export const CARD_STATUS = A(0x60360BEC), CARD_STATUS_OK = 0xF000;
// The second slot's media status word lies 8 bytes below the first's (D on E143 and E130; src/fw/facts.mjs mediaStatus,
// docs/hle-gaps/4.8.md 4.8.3)
export const CARD_STATUS_SLOT2_OFFSET = -8;
export function cardStatusAddr(base, slot = 0) {
  if (slot === 0) return base;
  if (slot === 1) return (base + CARD_STATUS_SLOT2_OFFSET) >>> 0;
  throw new AssertionError(`cardStatusAddr: unexpected slot ${slot}`);
}
// (drive_status: the mounted card's, whose bit 1 is the lock switch's PROTECT, media.mjs mountedStatus)
export function slotMediaStatus(present, mounted, drive_status = 0) {
  if (!present) return MEDIA_NOT_PRESENT;
  return mounted ? mountedStatus(drive_status) : MEDIA_NO_MOUNT;
}
export const CARD_SHOTS = 999, CARD_MOVIE_S = 3600;
// S-CARD's slot: the card driver's detect state of drive 0 (the first slot) is 2, inserted (src/fw/facts.mjs
// cardDetect: the file layer's drive status reports the card present for 2 and 3, the driver's insertion handler
// writes 2 where it finds 1)
const CARD_DETECT = fact('card.detect', CARD_DETECT_E143), CARD_INSERTED = 2;
// S-CARD's mount test: the drive status's mount bit, and the error bit set where it is clear (the DCF remain count's
// error test is the mask 63; which of its bits means what is not read)
const DRIVE_MOUNTED = 0x1000, DRIVE_ERROR = 0x1;
// S-CARD's images: the media API's image count (0x503feea4: slot, type; the application's getImageCount 0x503d2230 sums
// it over the types 1, 2, 3, 5, 9, 8, 14, and the movies over 4 and 10; the same nine calls on every body, D). A type is
// the DCF kind of a file's fnode: 1 a JPEG, alone or with a RAW of its number, 3 a RAW alone, 4 a .MOV, on E118 6
// an .AVI (X). The lab's own pictures are type 1. The kinds of PICTURE_KINDS are the pictures that have an index in the
// database: 8, 9 and 14 are not in its total (D, docs/model-survey.md finding 203)
const IMAGE_COUNT = A(0x503FEEA4), IMAGE_TYPE = 1, MOVIE_TYPE = 4, PICTURE_KINDS = [1, 2, 3, 5], CARD_FOLDER = 100;
const DCF_COUNTS = fact('dcf.counts', DCF_COUNTS_E143);   // the first slot's counts
const DCF_COUNTS_SLOT = 52;                              // the table's bytes a slot (the getter's row, 0x502d1799, D)
// S-PLAYSEQ: the play module's side of the HLS play requests. An asynchronous one (OlyHfwOpePlyComAsyncRsb::execute
// 0x50ad26fb: the request at +236 holds the id, the notify function 0x50ad2bc2 and the RSB) is finished by the module
// calling the notify with (a0 result word, a1 RSB, d0 the request's id, d1 2), which calls the RSB's callback (+228,
// this at +224): PlyCom's (0x50aceb5f) posts CBC_PLAY_COMMON / CBS_END for id 0 (startPlayService), the single-frame
// one's (0x50b7118d) CBC_PLAY_SINGLE_FRAME / CBS_FINISH_DRAW for id 8 (startSingleFrame); the GUI's callback handlers
// turn them into EVT_GUI_END_PLAY_SINGLE_READY (0x5123bd97) and EVT_GUI_END_PLAY_SINGLE_DISPLAY (0x5123bdd2). A
// synchronous request's id is set at 0x50ad4166 (OlyHfwOpePlyComSyncRsb): 1 is endPlayService (0x50acf764).
const RSB_EXECUTE = A(0x50AD26FB), RSB_REQUEST = 236, RSB_HEAD = 256, SYNC_REQUEST = A(0x50AD4166), SYNC_REQUEST_AT = 188, NOTIFY_DONE = 2;
const PLAY_START = 0, PLAY_SINGLE_FRAME = 8, PLAY_MOVE = 9, PLAY_UPDATE = 13, SYNC_PLAY_END = 1, SYNC_GET_NUMBER = 5, SYNC_CAN_MOVE = 344;
const SYNC_RESPONSE = A(0x60360C88), SYNC_RESPONSE_GET = A(0x50AD46B4), RSB_RESULT = A(0x60360C64);
// Where startSingleFrame (8) and updateImage (13, OlyHfwOpePlySfr::updateImage; docs/hle-gaps/4.8.md 4.8.53) have the
// picture on the display: +16 of the request, {u16 the middle's x and y, the width and height} in the display's pixels,
// the quad the GUI gave, and a sub-area after it (D). X: 8 has the whole display (900 x 600 on E143, 720 x 480 on E118,
// E130, E139 and E144, 1440 x 480 on E145); 13 comes with INFO's detail view and its box (474 x 338 on E143, 344 x 258,
// 688 x 258 on E145), with the views after it and the whole display again, and on E143 when the camera is turned
const PLAY_BOX = 16;
// MODE_ORIENTATION_ROTATE_ONOFF, the setting that has the play module turn a picture (X, E143: 1, the default, turns
// it, 0 does not). Its id is 89 by the names in the user's firmware on the 15 bodies whose name table is read; I on
// E120, E140, E142 and E145
const ROTATE_SETTING = 89, ROTATE_OFF = 0;
const MOVE_LEFT = 3, MOVE_RIGHT = 4, MOVE_RESULT = 1;
// The single move's state (u16; set to 1 by moveCurrent through the hook 0x50ce4c65 registered at 0x50ce46f6; the next
// move is refused while it is not 0): the play single component's start_single_move_current sets it to 0 when the move completes
// (0x50c299f6).
const MOVE_STATE = A(0x60362A7C);
// S-PLAYSEQ's index view (docs/hle-gaps/4.8.md 4.8.47; its requests, their layouts and the page's moves in
// playindex.mjs): request 26 ends by the notify's kind 3 with CBS_FINISH_DRAW as its stack argument, where every other
// one's kind 2 left the GUI in ID_ST_INDEX_PREPARE for good, every key dead (X: the mutant index-kind2, which ends it as
// the others, in test/test_playold.mjs' control on its bodies; the native module's own call, X on E143)
const indexRecord = () => fact('play.index', { record: INDEX_RECORD_E143 }).record;
// S-PLAYCOMP: OlyHfwOpePlyCom's calls into the current play component (Cmp_PlayComponentBase, found through the camera
// base's mode, 0x50d7570b), which the HLS components create when they run; without them the lookup reads a null
// pointer. The wrappers, by the component method each calls (names from the methods' logs).
const PLAY_COMPONENT = {
  cancel_transfer_image: A(0x50ACF156), get_img_type: A(0x50ACF174), isRecording: A(0x50ACF18E), getNumber: A(0x50ACF1A8),
  isProtect: A(0x50ACF1E0), getStillInfo: A(0x50ACF1FA), getEnlargeInfo: A(0x50ACF217), getActualMagnification: A(0x50ACF233),
  getSelectPicNumber: A(0x50ACF251), isMovementAllowed: A(0x50ACF2AF), isMovementAllowedForShare: A(0x50ACF2CB),
  getPlaySoundFormat: A(0x50ACF2E7), 'method 0x50c11859': A(0x50ACF303), getSelectPicNumberSpecifyMedia: A(0x50ACF31F),
  updateMaxPicNo: A(0x50ACF33C), 'method 0x50c176f3': A(0x50ACF356) };
// S-PLAYCOMP hooks every wrapper the build has (fact 'play.wrappers', src/fw/facts.mjs componentWrappers; E143's are
// the sixteen above, D): by its name where the port placed one of E143's there (bin/port.mjs, by the method each
// calls), else by its address. A name the port left unplaced is a wrapper the build lacks, so no wrapper is left to
// read the null pointer.
// getStillInfo's struct (offsets from the fields OlyHfwOpePlyCom's dump at 0x50acd02d prints, found by filling it with a
// pattern): the date at 8 (u16 year, then month, day, hour, minute and second bytes, D: the converter 0x50acc981), the
// picture size u16 x 2 at 16, rationals (u32 numerator, denominator) for the exposure time at 48, the f-number at 56
// and the bias at 72 (I: EXIF's); the focal length (in tenths of a mm, X) and the ISO where the build's converter
// reads them (fact play.still, src/fw/facts.mjs stillFields: E143's u32 +148 and u32 +100, the E118 family's u32
// +136 and u16 +90). The component's struct (S-PLAYCOMP) and the play module's answer (S-PLAYSEQ) go to the same
// converter (D), so both are written alike (still_record). In the play module's response block, which all synchronous
// answers share, the struct is cleared first: the fields not made here are read too (D: the converter's highest is +1008
// on E122, +988 on E118 and E120; the wizard's +152 and the share mark's +972 among them), and held the bytes of the
// answer before (X: after getIndexInfo OK opened no wizard and a picture had a share mark, after getHistogram the detail
// view had shooting data of its own).
const STILL = { date: 8, size: 16, exp_time: 48, f_number: 56, exp_bias: 72 }, STILL_BYTES = 1012;
// S-PLAYSEQ's synchronous getStillInfo and getHistogram (PlyCom's request ids, from its name table: 0
// startPlayService, 1 endPlayService, 2 getImageType, 3 getStillInfo, ..., 5 getNumber; E143's getStillInfo sends 3
// with its mode word at 3, its getHistogram 7, the E118 family's always, D: docs/model-survey.md finding 57).
// getHistogram reads the response's flag byte at +4 and the bins (u32 each, up to 128 copied) from +8, and for the RGB
// display three more pairs at +1032 / +1036, +2060 / +2064, +3088 / +3092 (E143 0x50acdeb0..0x50acdf8e, D; the E118
// family's the same, finding 57)
const SYNC_STILL_INFO = 3, SYNC_HISTOGRAM = 7;
// OSD_DRAW_CPU2's command for a histogram's columns (livehist.mjs)
const OSD_HISTOGRAM = 1;
// The image type (docs/model-survey.md finding 108): the E118 family's PlyCom::getImageType sends sync request 2 and
// reads the response's u16 +0 (E122 0x506aac05, its read 0x506aac2f, D); E143's component's get_img_type maps the
// media API's file type of the picture through its table (0x50c465c5, table 0x60e94248: the file type 1 to the image
// type 1, D), and the lab's pictures are the DCF database's file type 1 (IMAGE_TYPE, X). The GUI's wizard reads the
// type for the kind of its OK menu (E143 0x510dbb29, table 0x613328b4: 1 to the kind 8, or 13; the same table on E122,
// E118, E120 and E130, D): with 0 (S-PLAYCOMP's answer before 2026-11-10; S-PLAYSEQ left the request unanswered and
// the response's +0 at 0) no kind was set, no screen made, and PLAY from the wizard called a null screen (X).
// A movie's type is 3840, the same table's answer for the file type 4 on the 16 bodies whose getImageType asks the
// component (D: E144 0x509c5f92, E145 0x5082424e); the three of the E118 family ask their play module, given the same (I)
const SYNC_IMAGE_TYPE = 2, IMAGE_TYPE_STILL = 1, IMAGE_TYPE_MOVIE = 3840;
// an exposure time in seconds as the still information's fraction: 1/n, and tenths of a second from 1 s on and where no
// 1/n is near (0.8 s, 0.6 s, 0.4 s)
export function exposureTime(t) {
  const n = Math.round(1 / t);
  return t >= 1 || (t >= 0.29 && Math.abs(1 / t - n) > 0.02) ? [Math.round(t * 10), 10] : [1, n];
}
const imageType = (img) => (!img ? 0 : img.kind === MOVIE_TYPE ? IMAGE_TYPE_MOVIE : IMAGE_TYPE_STILL);
// The family's PlyCom requests that read the response's +0 (X: asked at PLAY and OK), each answered 0 as S-PLAYCOMP
// answers its component's: 303 (u32; isProtect by the order of PlayCommon's name table, I), isRecording 304 (u32, its
// trace at 0x6096dfe5), getSelectPicNumber 306 (u16, its trace at 0x6096df0c) and getShortMovieAlbumNo 501 (u16, its
// trace at 0x6096df6d; E122's addresses, D). Unanswered, each read what the last answer left at +0: 0 while no answer
// wrote it, the type 1 once getImageType's did (X: a protect key, a sound mark and an album mark drawn, OK's wizard not
// opened; docs/model-survey.md finding 109). Since finding 155 isProtect answers the attribute of the picture shown,
// bit 0, as S-PLAYCOMP's does (0 for a picture the lab takes; X on E122: with the DCF edit's lock the family's Delete
// opens no erase dialog, as E143's)
const SYNC_IS_PROTECT = 303;
const SYNC_ZERO = new Map([[SYNC_IS_PROTECT, 'isProtect'], [304, 'isRecording'], [306, 'getSelectPicNumber'],
  [501, 'getShortMovieAlbumNo']]);
// The ten-frame jump (UP and DOWN in the single playback) of E130, E133, E140 and E142, the four bodies that send its
// requests (D: a byte scan; E140's names canMoveNFrameJump and moveNFrameJump, its notation addresses here): sync 543
// asks with the direction u16 (1 on, 2 back) and reads the response's u32 +6828 (E140 0x507f5a43, the same offset on
// the four): 1 where a single move does instead, the picture shown the last or the one before it (1), or the first or
// the second (2); its component (0x508d3273) answers an error at +0 with fewer than two pictures. The asynchronous 542
// (direction u16 at +16) goes ten pictures on, to the last where ten do not fit (0x5084c6d5), or ten back, to the first
// where the index is 10 or less (0x5084c725); its first notification's data holds the move result at +4 as moveCurrent's
// does (0x507f5baf), and the single frame's callback finishes both alike (kind 2, 0x507f5d63).
const PLAY_JUMP = 542, SYNC_CAN_JUMP = 543, JUMP_FLAG = 6828, JUMP_ON = 1, JUMP_BACK = 2, JUMP_STEP = 10, JUMP_NONE = 0xF0000001;
// The play requests that erase (docs/model-survey.md findings 110 and 137 to 142, D unless tagged):
// PlaySingleFrame::eraseCurrent 21 (E143 0x50b6fa6d; E122 0x50733116, E118 0x50742bc3, E120 0x506ef09d, E130
// 0x50793ad0, E144 0x508ef872, E146 0x50b7c852), the request the single-frame callback finishes as CBS_ERASE_ALL, 23
// (0x50b712d7; its sender not found, ?), PlyCom::erase 301 (E143 0x50acdc69), PlaySelect::eraseCurrent 510 (E143
// 0x50b6f254), the light box's eraseCurrent 395 and erase 396, and the index playback's eraseAlbum 497 (on the nine
// bodies whose eraseAlbum sends one; E143's fails without a request); each id the same on the 19 bodies and sent from
// that one site (finding 110). The synchronous PlayRecord::erase (265, OlyHfwOpePlyRec::erase; the picture's sound
// record, I) is refused at its request. eraseCurrent (21) is performed natively where the rule reads the build's
// calls (H-OBJDEL, play_erase); the others, whose component paths are not read, are refused
const PLAY_ERASE_CURRENT = 21;
const ERASE_REQUESTS = new Map([[PLAY_ERASE_CURRENT, 'PlaySingleFrame::eraseCurrent'],
  [23, 'the single frame\'s erase all (CBS_ERASE_ALL)'], [301, 'PlyCom::erase'], [510, 'PlaySelect::eraseCurrent'],
  [395, 'PlayLightBox::eraseCurrent'], [396, 'PlayLightBox::erase'], [497, 'the index playback\'s eraseAlbum']]);
const SYNC_ERASE = new Map([[265, 'PlayRecord::erase']]);
// H-PLAYEDIT: the playback wizard's Protect, Share Order and Rotate, sent as synchronous requests (the same ids in
// PlyCom's senders on the 19 bodies, D: a byte scan of the calls of the setter; E143's addresses). What each answers, X
// from E143's own components under control camapp 3, where the response words below were read back:
// - 285 (the wizard's start, its u16 kind 0 Protect, 7 Share Order, 3 Rotate): its response is not read;
// - 290 (PlySel::canMoveCurrent, the direction u16): +8 1 where there is another picture, +12 0 (no page change);
// - 299 canProtect (0x50acbde9), 460 canReserveWiFiTransfer (0x50acbe31) and 385 canRotate: +0 1. The component of 460
//   asks for a card in the slot, a picture and its file type 1, 3 or 5 (0x50c3bb14..0x50c3bb5e, D): the lab's pictures
//   are type 1 (IMAGE_TYPE);
// - 298 changeProtect (0x50acbf1e): the u16 0 toggles, 1 sets, 2 clears; the component calls the picture file API's lock
//   (fact 'picture_edit') and answers the new state at +0 and +4;
// - 458, the share order's change (0x50acc02a), the same u16: the component calls the API's share state change with the
//   state its toggle picks (0x50c3bf8e) and answers +0 1;
// - 383, the rotation: the component writes the next Orientation into the file by the API's Update_PictureFile
//   (0x503fe2c2), whose part (its stack argument) is the play module's own handle of the decoded picture
//   (0x50b95752): there is none without that module, so the request is refused.
const EDIT_START = 285, EDIT_CAN_MOVE = 290, EDIT_PROTECT = 298, EDIT_ROTATE = 383, EDIT_SHARE = 458;
const EDIT_CAN_SHARE = 460, EDIT_CAN = new Map([[299, 'canProtect'], [EDIT_CAN_SHARE, 'canReserveWiFiTransfer'], [385, 'canRotate']]);
const EDIT_SYNC = new Set([EDIT_START, EDIT_CAN_MOVE, EDIT_PROTECT, EDIT_ROTATE, EDIT_SHARE, ...EDIT_CAN.keys()]);
// a synchronous request's block: at +188 (SYNC_REQUEST_AT) of the sender's object (`add 188,a2` in the setter 0x50ad4166,
// the same bytes on the 19 bodies, X), its parameters at +16 (0x50ad46ab, D)
const SYNC_PARAMS = 16;
// the share state a mark sets where the build has one for each image size, by the size setting's value (pictureEdit)
const SHARE_BY_SIZE = [0x201, 0x301, 0x101];
const editFacts = () => fact('picture_edit', PICTURE_EDIT_E143) ?? null;
// H-OBJDEL: what the play component does for eraseCurrent, read on E143 (finding 137): the single component's
// erase_current_start_enter (0x50c2c35f) answers a protected picture 0xf000003a without erasing (its test
// 0x50c3a742: the media API's attribute of the picture, 0x503fdcb1(drive, index), the fnode's byte +89, bit 0), else
// app_play_idle_erase (0x50c328a2) runs the select execute's delete step (0x50c3492b), which calls the picture file
// API's object delete 0x503fd974(d0 drive, d1 the picture's index, a0 the part: 0 the whole object for a JPEG; a RAW
// + JPEG object's part by the setting 139). The API posts FILECLBK the DCF edit's object delete (code 0x21,
// DCFED_OBJ_DEL: the block's +2 drive, +4 the fnode of the index, +12 0) with the API's reply queue, and FILECLBK
// runs it natively (0x508727c4 -> 0x50872887: the file's directory entry and clusters through dosfile's
// FILE_DELETE_FILE, the folder where it is left empty, then the DCF database's delete mount). After the reply the
// component reads the counts again and keeps its index, or takes the count where the index is past it (0x50bc09e6).
// fact 'erase' (src/fw/facts.mjs pictureErase): the two API entries per body, null where the rule reads none
const ERASE_DRIVE = 0, ATTR_PROTECT = 1, ERASE_PROTECTED = 0xF000003A;
const eraseFacts = () => fact('erase', ERASE_E143) ?? null;
// The play requests that save a file an edit made (finding 141, D: each id by its sender's trace on E143, the same
// on the 19 bodies; OlyHfwOpeEdtMov::save's 533 and 535 on E134, E125, E130, E145, E133, E129 and E132 alone, E125
// 0x50823ab5 and 0x50823ac2): the lab runs no edit, so one finished as every request is would report a file that was
// not written: refused
const EDIT_SAVE = new Map([[120, 'EditResize::save'], [131, 'EditTrimming::save'], [142, 'EditColor::save'],
  [164, 'EditRedEyeAdjust::save'], [173, 'EditShadowAdjust::save'], [186, 'EditBeautyAdjust::save'],
  [281, 'EditAspect::save'], [284, 'EditRaw::save'], [331, 'EditImageOverlay::save'],
  [404, 'EditRaw::saveCurrentModeEdit'], [408, 'EditRaw::saveCustomEdit'], [456, 'EditRaw::saveArtBktEdit'],
  [477, 'PlyMov::saveEditMovie'], [533, 'EditMovie::save (its kind 1)'], [535, 'EditMovie::save (its kind 2)']]);
// What S-PLAYSEQ does with an asynchronous play request, by its id: 'erase' (eraseCurrent where the rule reads the
// build's calls and the DCF database holds the pictures: H-OBJDEL), a refusal's text (an erase the lab does not
// perform, an edit's save), or null (finished as the play module would finish it). unnative: why play_erase cannot
// run on this body (CamApp erase_unnative), null where it can
export function playRequestKind(id, unnative) {
  if (id === PLAY_ERASE_CURRENT && unnative === null) return { erase: true };
  if (ERASE_REQUESTS.has(id)) {
    const why = id !== PLAY_ERASE_CURRENT ? 'its component path is not read (only eraseCurrent\'s is, docs/model-survey.md finding 137)' : unnative;
    return { refuse: `play request ${id} (${ERASE_REQUESTS.get(id)}) erases from the card; ${why}, and finishing it would keep the file` };
  }
  if (EDIT_SAVE.has(id)) return { refuse: `play request ${id} (${EDIT_SAVE.get(id)}) saves an edit's file; the lab runs no edit, and finishing it would report a file that was not written (docs/model-survey.md finding 141)` };
  return null;
}
const HISTOGRAM = { flags: [4, 1032, 2060, 3088], bins: [8, 1036, 2064, 3092], bin_bytes: 1024 };
// S-PLAYSEQ's enlarged view (playzoom.mjs; docs/hle-gaps/4.8.md 4.8.48): the requests PlaySingleFrameOperation sends,
// their ids by its traces (D on E143, E144 and E122; X on the 19 for those test/test_playzoom1.mjs sends).
// Asynchronous, offsets in the request: startSingleFrame (8) names the picture's place on the display (+16 u16 centre
// x, y, width, height: the whole display, or a part in INFO's detail view, X) and ends the enlargement, zoomImage (297)
// asks a magnification (+20 u16; +30 u16 1: around the point at +22), scrollImage (16) a direction (u16 +18, the E118
// family +16 alone), startFastZoom (367, the touch bar's press) a magnification (+46 u16). Synchronous, offsets in the
// parameters 16 bytes into the block the RSB's word +188 points to: getEnlargeInfo (18; the E118 family, where the
// others ask the component), 19 (u32 +0, the native module's answer 0 in the enlarged view too, X), getZoomFrame (342,
// a magnification at +30), moveZoomFrame (343, a direction, u16 +0), zoomImageFast (369, the touch bar's drag, a
// magnification at +30); setEnlargeViewArea (452: the navigator's place on the display at +16, u16 centre x, y, width,
// height) has no answer
const SYNC_ENLARGE_INFO = 18, SYNC_IS_ENLARGE = 19, SYNC_ZOOM_FRAME = 342, SYNC_MOVE_FRAME = 343, SYNC_ZOOM_FAST = 369;
const SYNC_VIEW_AREA = 452, ZOOM_SYNC = new Set([SYNC_ENLARGE_INFO, SYNC_IS_ENLARGE, SYNC_ZOOM_FRAME, SYNC_MOVE_FRAME, SYNC_ZOOM_FAST, SYNC_VIEW_AREA]);
// Under control camapp 3 with S-PLAYSEQ (no native play module) a play request's transaction goes on to the firmware's play
// component after the lab's answer. For the requests that ask the play module about the picture, that component has no
// module to ask: its reply replaces the lab's (getStillInfo's date and size went to 0, X), and for getHistogram the
// application's main thread waits for the event flag of the reply without a timeout (E122 0x5073fa2d, the wait
// 0x5092f46d; D, X; docs/model-survey.md finding 216). The lab's answer ends these, as under camapp 1; the others (the
// service's start and end, a move, an erase, an edit), which the component keeps its own state by, go on to it. So do
// they where the lab has no picture to answer for: at PLAY the component finishes the start before the lab has read the
// card's list, and its getNumber gives the first screen's number (its date stays out until the screen is drawn again, X)
const PLAY_ANSWERED = new Set([SYNC_IMAGE_TYPE, SYNC_STILL_INFO, SYNC_GET_NUMBER, SYNC_HISTOGRAM, PM.SYNC_MOVIE_INFO, ...ZOOM_SYNC,
  PI.SYNC_CURRENT, PI.SYNC_CAN, PI.SYNC_DIRECT, PI.SYNC_INFO]);
const PLAY_ZOOM = 297, PLAY_SCROLL = 16, SCROLL_FACE = 5, PLAY_ZOOM_FAST = 367, ZOOM_REQUESTS = new Set([PLAY_SINGLE_FRAME, PLAY_ZOOM, PLAY_SCROLL, PLAY_ZOOM_FAST]);
const NO_ZOOM = { mag: 1, pos: [0, 0] };
// The asynchronous requests whose work S-PLAYSEQ stands in; 238 is OlyHfwOpePlySnd::start (0x50b7175b), whose callback
// takes neither kind (0x50b7183b..0x50b718c6, D). Any other one is finished with nothing done (play_unanswered)
const PLAY_ASYNC = new Set([PLAY_START, PLAY_SINGLE_FRAME, PLAY_MOVE, PLAY_UPDATE, PLAY_ERASE_CURRENT, PI.INDEX_START, PI.INDEX_NUMBER,
  PI.INDEX_MOVE, 238, PI.CAL_START, PI.CLIPS_START, PM.MOVIE_PLAY, PLAY_JUMP, PLAY_ZOOM, PLAY_SCROLL, PLAY_ZOOM_FAST]);
// S-MOVPLAY's sound: the output volume's codes in the driver's settings at the volume's tenth, the sound IC's DAC (0.375 dB a
// code, 0 silence) and the speaker's amplifier (1 dB) (D: the driver's own traces aud_soundic_lr_dac_vol and
// aud_soundic_lr_spk_vol; the codes X on E143, E144, E142 and E118; docs/hle-gaps/4.8.md 4.8.61)
const MOVIE_LEVELS = [{ id: 13345, step: 0.375 }, { id: 30434, step: 1 }];
// The requests that end by the notify's kind 3 with CBS_FINISH_DRAW, and the control's mutant that ends each by kind 2
const PLAY_POSTS = new Map([[PI.INDEX_START, 'index-kind2'], [PI.CLIPS_START, 'clips-kind2']]);
// S-CARD: the camera's clock read (CLOCK_READ: E143's 0x5005a59e, behind the wrapper 0x5012b7cd its 61 callers call)
// fills a0's record {u16 year, month, day, hour, minute, second, hundredths, u16 status at +8} (D): where the SCPU
// window's clock signature (0x5004e384, bits 7..2 of word 0) is 42, the window's clock words (seconds since 1970 and
// the subsecond count) converted by 0x5012bf86 and checked by 0x5012b9ab, else, or where that is no date, the build's
// default with the status 10501 (0x5012b91f: E143's 2022-01-01 00:00:00, D). The port's place is the read on every
// body: on the E118 family the RTC driver's get that api_sctime_GET_REAL_TIME calls (E122 0x50068dbc, behind
// 0x502ee369 -> 0x5016892e, D); X: each of the 19 answers its build's default with the status 10501 in a hermetic
// session, whose window clock counts from 1970 (01-01 of E118 and E120 2015, E122 and E125 2016, E129, E130 and E132
// 2017, E133 2018, E134 and E137 2019, E139 and E140 2020, E142 2021, E143 and E144 2022, E145 2023, E146 2024, E147
// and E148 2025)
const CLOCK_READ = A(0x5005A59E), CLOCK_RECORD = 10, CLOCK_STATUS = 8;
// S-LENS applies on a build with a lens mount, whose driver keeps the mounted lens's record (fact lens.mount,
// src/fw/facts.mjs lensMount); a body with a built-in lens (E145, E129, E132) has no such record to mount one through
export const LENS_MOUNT = fact('lens.mount', true);
// a body with a built-in lens: the focal length getter its EXIF set stores FocalLength from, in hundredths of a mm,
// and on the TG-5 the zoom number byte it reads with its variable init's first value (fact lens.focal,
// src/fw/facts.mjs builtinFocal; S-ZOOMNO); null with a lens mount
export const LENS_FOCAL = fact('lens.focal', null);
const LENS_ATTACHED = A(0xA32D4B9A), LENS_VALID = A(0xA32D4B98), LENS_RECORD = A(0xA32CAA8C), LENS_READY = A(0xA32D4B94);
// S-LENS: the driver's static record and its current copies (0x502ac60b), commits and derived values; a build whose
// driver init points the record at a static buffer of its own has that buffer read (src/fw/facts.mjs lensStatic), the
// others keep E143's
const lensStatic = () => fact('lens_record.static', null) ?? A(0xA3193780);
const LENS_STATE = A(0xA32CA5F4), LENS_CHARACTER = A(0xA32CAA38), LENS_ZOOM_ENTRY = A(0xA32CAA7C);
const LENS_COMMIT_STATE = A(0x502AC838), LENS_COMMIT_CHARACTER = A(0x502ACB96);
// the record's zoom table, 16 bytes a step (src/fw/facts.mjs lensZoomTable: E143's 1164, the E144 family's 1156)
const lensZoomTable = () => fact('lens_record.zoom_table', LENS_ZOOM_TABLE_E143);
const LENS_DERIVE = [A(0x502A63C2), A(0x50129A3E), A(0x50129980), A(0x501299A2)], LENS_FOCAL_NOW = A(0x50129980);
// (the lens S-LENS mounts: the session's lens model, lenses.mjs, the 12-40mm F2.8 PRO by default; the record's name
// field is 32 bytes)
const LENS_NAME_BYTES = 32;
// S-LENS: the focus distance's place in the state block, a u32 in mm (fact lens.focus, src/fw/facts.mjs lensFocus: +8
// on every body with a lens mount; on E118's camera that word followed the AF, docs/hle-gaps/4.4.md 4.4.9); null where
// the body has no lens record
const LENS_FOCUS = fact('lens.focus', LENS_FOCUS_E143) ?? null;
// S-LENS locked on the mount, on a body whose lens can run natively: the halfword the driver keeps the lens lock switch
// in (fact lens_driver.flags.lock, src/fw/facts.mjs lensDriver), which its lens power-on path writes (E143 0x502c0934)
// and S-LENS skips. While it is 0 with the ready byte 1 the driver's lens state (0x50127ba2) is 1, not 0, and the
// sequence of control camapp 3 refuses S1 on any state but 0 (0x50cabba9, in phase 101's guard; docs/hle-gaps/4.4.md
// 4.4.14)
const LENS_LOCK = MODEL_INFO.lens_native === true ? (MODEL_INFO.lens_driver ?? fact('lens_driver', LENS_DRIVER_E143))?.flags.lock ?? null : null;
// The lens as a capture finds it (lens_snapshot). TAKE's lens fill takes the picture's focal length, and the maker
// note's zoom fields, from the lens driver's capture snapshot 0x6296c8dc (its getter 0x502afee4, called at 0x5011fcf4's
// kinds 0 and 4; the EXIF set stores FocalLength from the record it fills), not from the current state. The snapshot is
// written by the state's parser for the command ids 75, 88 and 90 alone (0x502bacaf; the lens module's init copies the
// empty state there once, 0x502ac376), and only the driver's aperture module 0x506ee09e asks for them (0x506eedb6):
// after an aperture drive of its kinds 3, 4 and 5, and for a block whose halfword +4 is 2 (0x506ee738), which cam.c's
// lens sub-module sends as its request 131 (0x501501fa, the block made at 0x5014fde3) from the step 0x5085c5b0 of the
// still sequences (12 of the tables at 0x509d0988..0x509e4280; D all). That sequence is the capture request 7, which
// S-TAKEPIC takes whole. aperture: that module, its block's bytes, the kind's place and value, and its busy byte
// (cleared when the lens has answered); copy: the driver's own copy of the state source block into the snapshot
// (0x502afecb, the one the init runs), for S-LENS, whose driver asks no lens
const LENS_SNAPSHOT = { aperture: A(0x506EE09E), block: 32, kind: [4, 2], busy: A(0x6296E242), copy: A(0x502AFECB) };
// S-LENS locked on the mount under control camapp 3, on a body whose lens does not run natively: the same halfword (fact
// 'lens_lock', src/fw/facts.mjs lensLock; docs/model-survey.md finding 188). E144's power-on path writes it too, 1 where
// LLPSW does not answer 0 (0x5020aa14), and its lens state 0x500ec822 is 1 while it is 0 with the ready byte 1; the
// sequence's S1 guard (0x50a0e41b) refuses that state (0x50a2cd3e). Written under camapp 3 only: no other control
// starts the sequence that asks
const LENS_LOCK_OLD = LENS_LOCK === null ? valueAt(FACTS[MODEL] ?? {}, 'lens_lock') ?? null : null;
// S-EXPOSE: the AE result objects of the three metering modes and the setter (the mutant no-aewriter, and a body whose
// facts have no writer), the plan and its output
const MULTI_AT_AP = ['E130', 'E133'], MODE_EXPOSE = 24, EXPOSE_MULTI = 211;   // (multi_unasked; X, E130)
const SHOT_TV = 41002;                                         // the plan's Tv, a property (rec.mjs exif_values)
const SHOT_PLAN = [SHOT_TV, 41018, 50522];                     // ... with its Av and Sv
const BV_OBJECTS = [0xC12A, 0xC0BA, 0xC0CA], PROP_SET = A(0x5004188B), EXPOSE_CALC = A(0x50597E82);
// the AE result's writer with its record's fields, and EXP's metering job with its request's (src/fw/facts.mjs aeResult,
// aeMeter); null where the body's facts have none
const AE_RESULT = (ON_LAB_MODEL ? AE_RESULT_E143 : valueAt(FACTS[MODEL] ?? {}, 'ae_result')) ?? null;
const AE_METER = (ON_LAB_MODEL ? AE_METER_E143 : valueAt(FACTS[MODEL] ?? {}, 'ae_meter')) ?? null;
// the metering job of the bodies before E143 (src/fw/facts.mjs aeMeterOld), for S-METER there
// S-AELOOP: TAKE_EXPOSE's phase and its AE lock (src/fw/facts.mjs aeLoop), null where the body's facts have none; the least
// time between two plans, as the callback of EXP's live view AE keeps it with a 250 ms timer (E143 0x50597668, D)
const AE_LOOP = (ON_LAB_MODEL ? AE_LOOP_E143 : valueAt(FACTS[MODEL] ?? {}, 'ae_loop')) ?? null, AE_LOOP_NS = 250e6;
const PHASE_MOVIE = 7, PHASE_NO_PLAN = 0x20;            // the phases in which it plans nothing (0x505975c6, 0x505975d8:
                                                        // the whole byte; with the AE locked a movie's is 23, and that passes)
// S-AESMOOTH: EXP's smoothing of the exposure (src/fw/facts.mjs aeSmooth), null where the body's facts have none (S-METER's
// facts give it the two getters it needs); the frames it is asked for, a live view's and, while a movie records, that
// movie's (A-AESMOOTH-1); the least time between two changes of the picture, a moving scene's step; the turns without a
// change behind which the state is the filter's rest: at movie its hold is on after 90 frames (0x5058a9f8)
const AE_SMOOTH = (AE_METER?.movie && AE_METER.place && ((ON_LAB_MODEL ? AE_SMOOTH_E143 : valueAt(FACTS[MODEL] ?? {}, 'ae_smooth')) ?? null)) || null;
const SMOOTH_FRAME_NS = 1e9 / 30, SMOOTH_STEP_NS = 1e9 / 15, SMOOTH_REST = { still: 2, movie: 100 };
const SMOOTH_NO_FACE = 32494, SMOOTH_UNSMOOTHED = 88;   // no face's BV (0x5058acd3), the exposure mode it leaves alone (0x5058ed82)
const AE_KEPT_BYTES = 320;                              // what the AE result's writer reads of its record (to +297, E147, D)
const AFTER_RELEASE = ['END_RECVIEW', 'START_THROUGH_IMAGE_PROCESS'];     // (CamApp.multi_idle)
const MERGE_PHASE = 5;                                          // ... and in which a merge's frame has its step (mergeBracket)
const AE_METER_OLD = (ON_LAB_MODEL ? null : valueAt(FACTS[MODEL] ?? {}, 'ae_meter_old')) ?? null;
// the record S-EXPOSE makes: its fields that hold a BV, the two that hold no face's (2560 and -2560, as the start leaves
// their objects, X), and more room than the writer reads (to +297, E147, D); the rest is 0
const AE_BVS = ['spot', 'esp', 'esp_alone', 'centre', 'mean', 'inner', 'outer'], AE_NO_FACE = { face_max: 2560, face_min: -2560 }, AE_RECORD_BYTES = 1024;
// S-METER: the grid is read as 18 rows of 18 cells and one of optical black, ten words a cell, a row padded to 128 bytes;
// the word the job uses is 256 x log2 of the cell's light at +36, METER_WORD here for light at the firmware's own
// target, 627 of 4095, which reads as the exposure's own BV (E143 0x50583c91, 0x505584e9, 0x5056e37a; D). A cell past
// 4095 reads 4095. The spot is area 8 of the areas, 64 x 64 pixels of 12 bits here: a quarter of them a colour's sum
const METER_CELLS = 18, METER_ROW_BYTES = 768, METER_CELL_BYTES = 40, METER_CELL_Y = 36, METER_WORD = 2048;
const METER_TARGET = 627, METER_FULL = 4095, METER_DEPTH = 12, METER_SPOT_AREA = 8, METER_SPOT_SIDE = 64, METER_GAIN = 64;
const METER_NO_BLACK = 2, METER_ZOOM = 100, METER_BVS = METER_CELLS * METER_CELLS * 2, METER_AREA_BVS = 32;
// The older job (docs/model-survey.md 201) reads planes of 32-bit words, each row padded to a multiple of 16 words with
// one more at least (32 for 18 cells, E144 0x5042f7e7): four colour planes and then the one of brightness, OLD_PLANE
// here. A word there is 256 x log2 of the cell's light, on E118, E120 and E122 the light itself (`linear`), either
// against the reference the request gives: METER_WORD, and for the linear ones OLD_LINEAR, the largest power of two whose
// cell at 1023 keeps its 14 shifted bits in a word (E118 0x5058eb2d). OLD_GRID: the grid block's fields, by whether the
// frame has a block of its own (`frame`), which then holds the reference at OLD_FRAME_REF (E144 0x5042f1df)
const OLD_COLS = 32, OLD_PLANE = 4, OLD_LINEAR = 16384, OLD_LINEAR_FULL = 1023, OLD_FRAME_REF = 212, OLD_FRAME_GRID = 428;
// The older job places the spot's window by 8 bytes as TAKE's placer leaves them, {u8 kind, s16 x +2, s16 y +4, u8 the
// spot's kind}: with a kind other than 0 its 4 x 4 cells begin two before ((x + 100) x 18) / 200, not before the first
// (E144 0x5040bcf5..0x5040bd3c, E130 0x503e875b, E118 0x5058f1ae, E145 0x503e052d; D; X, the spot's BV at five places).
// They follow the area whose BV the spot takes, unless that is 0: in the frame's block at OLD_FRAME_PLACE - 2 (E144
// 0x5042f420), elsewhere in the second block at `use` (E130 0x504068b2)
const OLD_FRAME_PLACE = 412, OLD_PLACE = { kind: 0, x: 2, y: 4, of: 200, block: 256 }, OLD_KIND_AF = 5, OLD_KIND_USER = 2, OLD_AF_AREA = 0x84D1, OLD_AF_POINT = 0x88B2;
// The movie mode set and its resolution (TAKE's readers, E130 0x5041599f and 0x504159e5; D), the resolutions of the second
// and the third read-out, and the rows of each, which the job spreads over 18 (E144 0x5042f823, D)
const OLD_MOVIE_MODE = 0xF021, OLD_MOVIE_SIZE = 0xF031, OLD_MOVIE_SIZES = [8, 9], OLD_MOVIE_ROWS = 14;
const OLD_GRID = { frame: { words: 4, planes: [8] }, own: { words: 16, planes: [20, 24], ref: 12 } };
// and room for its blocks and what is kept of its record (E129's is 236 bytes, the others' 220: the copies at the job's
// end, E129 0x503d00c3, E137 0x504161c6)
const OLD_BLOCK = 1024, OLD_RECORD = 236, OLD_UNSET = -0x8000;
// where in the frame they lie: the still read-out's row of EXP's table has 18 x 18 cells of 272 x 204 pixels (E143's
// 0x62ab1fe8, X), and the frame its positions are scaled to is 5208 x 3906 (E143 0x5056e87e, the same numbers on E146
// and E147, D); the spot's side is 64 sqrt(6 / pi (5208 / 640)(3906 / 480)) = 720 pixels, in fours (0x5056e89a, D). Both are taken in the frame's
// middle (I: the rows' own places are some pixels beside it), the spot without its cut corners. A second spot, area 9,
// lies where TAKE links it, and the job takes its sums in place of the first's where the request names it (E143 +1968,
// 0x50583532, D; docs/hle-gaps/4.3.md 4.3.95). TAKE's place: the kind at +0, x and y at +12 and +14, in percent of half
// the frame (0x50599d41, D), in the block its filler makes (128 bytes, 0x5059893a)
const METER_SENSOR = [5208, 3906], METER_FIELD = [272 * 18 / 5208, 204 * 18 / 3906], METER_SPOT = [720 / 5208, 720 / 3906];
// a movie's grid: the row of EXP's table for its capture mode, 18 x 14 cells in each mode but the high-speed one (18 x
// 18), which the job spreads over 18 rows by repeating the first and the last (E143 0x50583d6f, D). The row counts its
// cells in the read-out's pixels: of every pixel, or, where 18 cells take no more than half the sensor's width, of
// every second one (E143's 2600 x 1498 and 2038 x 1150 against 5192 x 2984; that these skip or bin two is I). The
// packet's movie resolution, mode and codec (E143 0x50569e96..0x50569f49, D) and the group word of a movie
const METER_LINKED = 4, METER_MODE_SPOT = 1, METER_PLACE = { kind: 0, x: 12, y: 14, of: 200, block: 256 };
const METER_GROUP_MOVIE = 2048, METER_PACKET = { codec: 11, size: 18, mode: 19 }, METER_CODEC = 0x6C31, METER_KIND_ROW = { cols: 4, rows: 6, width: 8, height: 10 };
// the frames metered at one plan: the job holds a BV to -3.6 .. +2.7 EV of the exposure's, so a larger step takes more
// than one, each at the BV the plan took from the one before (the plan's bv, on E143 +2, which 0x505613ea writes, D)
const METER_FRAMES = 8;
// S-AEBKT: the properties take_expose_calculate reads an AE bracket from. On the bodies with MODE_AUTOBKT
// (src/lab/drive.mjs) they are its group's: count MODE_AUTOBKT, step MODE_AUTOBKT_REV and kind MODE_AUTO_BRACKET (1
// AUTO_BRACKET_EXPOSE), which E144's and E118's application sets as the bracket menu's switch goes on, and E130's at
// the dial's AP, AE Bracketing, but not where the switch and MODE_BRACKET_AE are written by their setters alone (X); on
// E143, E146, E147 and E148 they are MODE_BRACKET_AE's own. at is the next frame's place, no setting: E144's next-frame
// function 0x504415d5 counts it up modulo the count after a frame (D), and E143's sequence writes its own there (X).
// The plan's own arithmetic makes the exposure: frame 0 the plan's, then the under frames from the farthest, then the
// over ones (X, E118, E130, E144 and E148; D, E143 0x5059801f)
// An HDR bracketing (docs/model-survey.md finding 207) goes the same way: the plan and the next-frame function take the
// kind 4 with the same count, step and place (E144 0x50440b29..0x50440b31, 0x504415ec..0x504415f2; D), and an HDR kind
// of 3 with the AE bracket's own EV function 0x5043ae7d (0x50441db5, 0x50442cfe: 1 and 2, HDR1 and HDR2, have another;
// D: merge_plan). Without MODE_AUTOBKT it has properties of its own, its place 37489 (E148 0x5044888c, E143 0x505997a6;
// D)
const AEBKT_AUTO = { kind: 34289, count: 33409, step: 33002, at: 33425 }, AEBKT_AE = { at: 25841 }, AEBKT_HDR = { at: 37489 };
const AEBKT_EXPOSE = 1;
const driveIdsOf = (image) => ruleOf(image, 'driveIds', () => driveIds(image));
// S-EXPOSE at iAUTO: the plan's program is there the one of the scene the camera has recognized (D, E118: with the
// setting 0x4501 at 1 and no scene mode set, the byte +8 of the current row of a ring of three 24-byte rows). A task of
// its own evaluates it, which the lab does not run (?: its inputs are the live view's), and before anything it takes the
// start scene 3, whose row gives program 3, P's: that call, natively, as the application starts. Without it the ring is
// 0, a program the plan's table does not have, and the plan's output stays what lay on the stack (X on E118, E120 and
// E122: S2's Exif then has a denominator 0). {init, scene, save: the call's register bytes}, by the form of the task's
// head, one on each of the 19 bodies: `add -n,sp; clr d0`, three or more bytes cleared, up to three words, up to three
// bytes more, `mov scene,d0; call init,[d2,d3,a2,a3],48`
export function sceneStart(image) {
  const found = [];
  const store = (o, op) => image[o] === 0xFC && image[o + 1] === op;
  for (let o = image.indexOf(0xF8); o >= 0; o = image.indexOf(0xF8, o + 1)) {
    if (image[o + 1] !== 0xFE || image[o + 3] !== 0 || !store(o + 4, 0x82)) continue;
    let e = o + 4, n = 0;
    for (; store(e, 0x82); e += 6) n++;
    if (n < 3) continue;
    for (let k = 0; k < 3 && store(e, 0x81); k++) e += 6;
    for (let k = 0; k < 3 && store(e, 0x82); k++) e += 6;
    const at = e + 2, wide = image[at] === 0xDD, s = at + (wide ? 5 : 3);
    if (image[e] !== 0x80 || (!wide && image[at] !== 0xCD) || image[s] !== 0xF0 || image[s + 1] !== 48) continue;
    const rel = wide ? image[at + 1] | image[at + 2] << 8 | image[at + 3] << 16 | image[at + 4] << 24 : (image[at + 1] | image[at + 2] << 8) << 16 >> 16;
    found.push({ init: (0x50000000 + at + rel) >>> 0, scene: image[e + 1], save: [image[s], image[s + 1]] });
  }
  if (found.length !== 1) throw new FirmwareError(`S-EXPOSE: ${found.length} heads of the scene recognition's task in the image, want one`);
  return found[0];
}
// S-RELSEQ's sequential drive with S1 kept after S2 (series_run): the bodies whose application, from END_EXPOSE to
// END_SHOOTING_PICTURE, answers a GUI event by posting it to itself again (docs/model-survey.md, "The application's
// deferral"), which on the camera waits for S1 and in the lab never ends a settle (X, E145 and E132; not on the other
// 14 of control camapp 1): there END_EXPOSE waits for S1 to go up as well
const DEFERS_TO_END = ['E145', 'E132'];
// (the plan's Tv, Sv and Av at the fields its publish reads: fact ae_plan, src/fw/facts.mjs aePlan)
const AE_PLAN = A(0x62A919DC), PLAN = fact('ae_plan', AE_PLAN_FIELDS_E143), STATE_SHOOTING = 0x0108;
// the GUI's screens that pick the ART filter or the scene over the live view, where a body's mode dial at ART or SCN
// lands and stays until OK (SS_MENU_LV's states, by the build's own names: E148 0x040f..0x0412, 0x0419 and 0x041a)
const MODE_PICK_STATE = /\/ID_ST_(ART_SELECT|SCN_SELECT|SCN_TOP)_MODE_/;
// the GUI's other screens over the live view, where a setting is made (+/- and ISO, the direct menus, the super control
// panel): the build's own groups of names, SS_REC (ID_ST_SETVAL among them) and SS_MENU_LV, on all 19 bodies (D). The
// full menu is SS_MENU, playback SS_PLAY_*. There the firmware plans by itself: take_expose_calculate runs once a
// detent of the dial and at each repeat of a held arrow key (X, E143; docs/hle-gaps/4.2.md 4.2.13)
const SETTING_STATE = /^SS_(REC|MENU_LV)\//;
// S-ANIMATION: the event that ends a GUI animation state, EVT_END_ANIMATION's number in the body's event-name table
// (fact gui_events.animation_end, src/fw/facts.mjs animationEnd)
const ANIMATION_END = fact('gui_events.animation_end', ANIMATION_END_E143);
// S-DISPFRAME: CPU 3's task DISP_FRAME (id 0x300d, entry 0x5100d05a; the same image) run on the lab CPU. Its start: the
// frame colour table (0x51016eb1) and the data pointers of three settings objects (12417, 61473, 35185 = 0x3081, 0xf021,
// 0x8971 -> 0x62f4fe60/64/68; 0x500417b0 returns an object's data, and the draws read the values through the property
// read with them, 0x5100d469 and 0x5100da04: the still aspect among them; called frame bitmaps here before, D). The
// TFT channel's eight face-plane colours (+0xD00, 0x501e061a), which the channel setup converts from that table
// (0x501db1b4: 0x51016e3e, then Cr Cb Y as below) and which the lab's TFT bring-up set from a table not yet filled. Each
// post to CPU 3 (ring [3][0], function 0x5002587a, argument = the bits of DISP_FRAME's flag) runs one turn of its loop
// (0x5100d0a5..0x5100d150, ported in dispframe_turn) natively: 0x5100dfbc, then 0x5100d19e (erase) or 0x5100d1b8 (draw).
// A build that traces its face colour setter has it placed by src/fw/facts.mjs faceColourSet (bin/port.mjs).
const DF_COLOUR_INIT = A(0x51016EB1), DF_COLOUR = A(0x51016E3E), PROP_DATA = A(0x500417B0), FACE_COLOUR_SET = A(0x501E061A);
const DF_SETTINGS = [[12417, A(0x62F4FE60)], [61473, A(0x62F4FE64)], [35185, A(0x62F4FE68)]];
const DF_STATE = A(0x5100DFBC), DF_ERASE = A(0x5100D19E), DF_DRAW = A(0x5100D1B8), DF_FLUSH_RETURN = A(0x5100D2A7), K_CFLUSH = A(0x5004E68A);
const DF_MODE = A(0xA3209010), DF_MASK = A(0xA3209012), DF_PENDING = A(0x62F4FE57), TFT_CHANNEL = 2, EVF_CHANNEL = 1, FACE_COLOURS = 8;
// the channels' frame-state bytes: the base is what the ports place. The byte's own address is a sum no code holds:
// written as a literal it stayed E143's on E146 and E147, on E146 in the EVF channel's geometry block, whose
// from_target pointer it broke (no scale for IMG1, so no EVF frame with a live view: docs/hle-gaps/4.2.md 4.2.11, X)
const TFT_FRAME_STATE = A(0xA32DDAF4) + TFT_CHANNEL, DF_FUNCTIONS = [DF_COLOUR_INIT, DF_COLOUR, FACE_COLOUR_SET, DF_STATE, DF_ERASE, DF_DRAW];
// DISP_FRAME's wait for the frame plane's buffer swap (0x5100d398..: while the channel's shown address is one of its two
// buffers, OlyTaSS(1) and read again, 0x501c4291) sleeps on the display clock (A10, as the display task's sleeps do):
// natively the lab task would sleep with no timer to wake it.
const DF_SWAP_SLEEPS = new Set([A(0x5100D3C5), A(0x5100D424)]), OLYTASS = A(0x5002C6E5);   // 0xa32ddaf4 + 2: 0 when the TFT display setup's configuration word is 0xFACE
const OLY_TA_ST = A(0x5002C546);                                 // H-DFTASK's task start
// S-TAKEFRAME / S-AFOSD: the writers' side of the frame plane (TAKE and the AF module, CPU 0's tasks), the
// shared-memory API DISP_FRAME reads: the frame display mode (0x500256d9, the TAKE module's 0x5039f583 at live view)
// and the AF module's OSD upload (0x500257ce: indicator, frame
// count, frames of cx, cy, w, h; upload_af_info 0x508c8554).
// FRAME_MODE_SUBJECT: the subject (face) frames' bit, TAKE's request 1 (0x5039f583; docs/om1-subject-spec.md 5.1).
// FRAME_MODE_AF: the AF frames' request. E143's mask form: bit 4, which its UP_AF tests (`and 4` at 0x500257f7, D). The
// clamp form (fact 'frame_plane', src/fw/facts.mjs framePlane: the E144 family's) keeps one number, not a mask: the set
// stores 1, 2 or 3 and 0 for any other (E144 0x500257ec..0x5002582e, D), and each upload acts only while the mode is
// its own number (framePlane's uploads[k - 1] tests k), the AF upload (count and 8-byte frames, the place of UP_AF)
// the third, PLANE_AF_MODE. Its TAKE module asks for that number itself (E144 `mov 3,d0` at 0x5028a982 before the
// request 0x5028dd7e, E145 at 0x5026da0d, D) and its AF module uploads into it (E144 0x506bde32, 0x506be457, D), so
// S-TAKEFRAME requests PLANE_AF_MODE there; E143's 4 would be stored as 0 and drop S-AFOSD's upload (model-survey 165).
const PLANE_AF_MODE = 3;
const framePlaneFact = () => (ON_LAB_MODEL ? null : valueAt(FACTS[MODEL] ?? {}, 'frame_plane') ?? null);
export const frameModeAf = () => (framePlaneFact() !== null ? PLANE_AF_MODE : 4);
const FRAME_MODE_SET = A(0x500256D9), AF_UPLOAD = A(0x500257CE), FRAME_MODE_AF = frameModeAf(), FRAME_MODE_SUBJECT = 1;
// The frame S-AFOSD uploads, in the middle of DISP_FRAME's coordinates: 800 x 600 on E143, 640 x 480 on the clamp form
// (E144: its mirrored x is 640 - x, 0x50ca0fd4, and the middle one of its AF module's 11 x 11 areas is at 320, 240, the
// table 0x607d9008, D); the size is I
const AF_FRAME = framePlaneFact() !== null ? [320, 240, 60, 60] : [400, 300, 60, 60];
const INDICATOR_FOCUS = 1, INDICATOR_NO_FOCUS = 9;
// S-AFLOCK, the AF beep's inputs (D unless tagged; the comment the stand-in's description refers to). The GUI's
// SubAppMDLFocus::changedFocus 0x5105260c (event 0x03000030, after END_FOCUS) plays it through playAfSound 0x51052444
// only when the application's getCondition (OlyHfwOpeShoot 0x50ad8b37) answers isFocus 1 and indicator 1 and no rec
// view (0x5105268b..0x51052707), and the sound control's playTarget 0x50b758b4 refuses sound 0 ("NOT READY",
// 0x50b75962) unless the shared take status's word 0 has one of the bits 2, 4, 8 or 0x1000000 (0x50b758fa..0x50b7592f).
// In the lab nothing writes them: the sequence parts and the take capability run only with the HLS components, the AF
// module's init does not run (X: isFocus 0, indicator 0, word 0 0 at S1).
// - The take status TraShareTakeStatus: its words 0x62af6d00 + 4 i (getter 0x50ab5716(i)) are set by 0x50ab61ee(bits
//   | i << 28) and cleared by 0x50ab52ad(bits | i << 28), both under the status lock (0x50ab2948(5)). Word 0 holds
//   the still sequence's states: CmpSqp_SequencePartsBase's state entries OR their state's bit, after STANDBY's
//   entry clears the four words and sets 1 (0x50c89d3a, from the entry that logs "entrySTANDBY_ErrorEvent",
//   0x50c89da1). The entries that log their state's name set READY_TRIG2 8 (0x50c88ae5, "entryREADY_TRIG2"),
//   END_WAIT 0x400, MOV_END 0x8000, MOV_READY_FINISH 0x1000, MOV_RECORDING 0x2000 and MOV_SELFTIMER_WAIT 0x4000;
//   they lie in their names' alphabetical order. The entries that set 2 (0x50c87e53 and its 0x50c88554: 0x50c88056,
//   0x50c88569) and 4 (0x50c886e7 and its 0x50c88aa4: 0x50c88915, 0x50c88abb) are READY's and READY_FINISH's: the
//   subclass CmpSqp_SequencePartsZeroLag's entry that logs "[%s][%d] entryREADY " (0x50cd9243) calls 0x50c87e53
//   (0x50cd926e), the one that logs "[%s][%d] entryREADY_FINISH " (0x50cd927e) calls 0x50c886e7 (0x50cd92e4), and its
//   STANDBY entry calls 0x50c89da1 (0x50cd922b). playTarget's four bits are then READY, READY_FINISH, READY_TRIG2 and
//   0x1000000 (0x50c89b96, one of the entries between READY_TRIG2's and STANDBY's; which state is ?: by the order
//   SECOND_WAIT or SELFTIMER_WAIT, but the subclass's SECOND_WAIT entry 0x50cda9b0 sets 0x200 itself, 0x50cda9eb).
//   playTarget's test also reads word 1: with a word-0 bit set, either bit 0x4 or bit 0x10000000 of word 1 still gives
//   NOT READY (0x50b75939..0x50b75948); the lab's word 1 stays 0. READY_FINISH is the state of the AF lock (I: READY is
//   entered on S1, "guardTrig1KeyIn_STANDBY_To_READY", and the AE/AF completion leaves it). S1 down sets READY's bit
//   and END_FOCUS(OK) READY_FINISH's through the setter; S1 up clears the two through the clear (on the camera the
//   sequence's return to STANDBY clears the words and sets STANDBY's 1, which the lab's words, never STANDBY's, do not
//   get)
// - isFocus: CapTre_TakeReady::notifyAFOK 0x50bc9551 (CapTak_Take) stores 1 at +280 of the take information
//   (0x50bc95f4), the word 0x62af6e28 that getCondition copies (0x50ab5576, 0x50ab55c0); written 1 at END_FOCUS(OK),
//   0 at S1 up (the take information's reset 0x50ab5243 writes 0 there, 0x50ab5280; when the sequence resets it is ?)
// - the indicator: getCondition's api_rec 0x50413486 calls the AF module's state getter 0x509b06f6 (through
//   0x503c436c) for a record {u16 indicator, u16, u16} and takes the indicator when it is 1 or 2 (0x504134d7..e4);
//   with the module's state flag (0xa33d955c) 0, the lab's, the getter writes zeros (0x509b06f6..0x509b0711). While
//   the AF lock holds, S-AFLOCK answers the getter with {1, 0, 0}: in focus, S-AFOSD's indicator (that the getter's
//   record and the OSD upload's share the code 1 is I); otherwise it runs natively
// S-AFLOCK runs where UI_OUT runs, so the beep's request has a reader (H-UIOUTSTART), and the port places the take
// status's functions and word and the getter with E143's opening (af_getter): E143, E146 and E147 (docs/hle-gaps/4.5.md
// 4.5.6; the take information's isFocus is 0x128 past the take status's word 0 on all three, D)
const TAKE_STATUS_SET = A(0x50AB61EE), TAKE_STATUS_CLEAR = A(0x50AB52AD), TAKE_STATUS_GET = A(0x50AB5716);
const TAKE_IS_FOCUS = A(0x62AF6E28), AF_STATE_GET = A(0x509B06F6);
// the getter's opening on E143 (0x509b06f6..0x509b0713): `movbu (READY),d0; mov a0,a2; cmp 0,d0; bne; cmp 0,a0; bne;
// ret`, then with READY 0 three zero u16 to the caller's record, `clr d0; movhu d0,(a2); movhu d0,(2,a2); movhu
// d0,(4,a2); ret`: the record {indicator, u16, u16} whose form the two stand-ins answer. E146's (0x509c946b) and E147's
// (0x509ce1d5) are the same bytes but READY's address (D)
export const AF_GETTER_HEAD = [0xFC, 0xA8, null, null, null, null, 0x92, 0xA0, 0x00, 0xC9, 0x15, 0xB0, 0x00, 0xC9, 0x05,
  0xDF, 0xF0, 0x1C, 0x00, 0xF0, 0x72, 0xF8, 0x72, 0x02, 0xF8, 0x72, 0x04, 0xDF, 0xF0, 0x1C];
// whether the build's getter is placed and is E143's form (read(address, n): the image's bytes there)
export const af_getter = (at, read) => !isUnmapped(at)
  && [...read(runtime(at), AF_GETTER_HEAD.length)].every((b, i) => AF_GETTER_HEAD[i] === null || b === AF_GETTER_HEAD[i]);
// The getter's other form, a wrapper with the same answer (E134 0x50564810, E137 0x5054331a, E139 0x5054d715, D): with
// READY 0 three zero u16 to the caller's record, else the AF module's own getter; getCondition takes the indicator 1 or 2
// from it as on E143 (E134 0x5030dd03). S-AFLOCK answers it with the audio hardware alone (--audio on): E134's UI_OUT
// runs without, and its sound request would then have no player
export const AF_GETTER_WRAP = [0xFC, 0xA8, null, null, null, null, 0xA0, 0x00, 0xC9, 0x11, 0xB0, 0x00, 0xC8, 0x14, 0x00,
  0xF0, 0x70, 0xF8, 0x70, 0x02, 0xF8, 0x70, 0x04, 0xCA];
export const af_getter_wrap = (at, read) => !isUnmapped(at)
  && [...read(runtime(at), AF_GETTER_WRAP.length)].every((b, i) => AF_GETTER_WRAP[i] === null || b === AF_GETTER_WRAP[i]);
// S-AFRESULT's AF state, the AF beep on S-TAKEPIC's native route (E143, E146 and E147, while UI_OUT runs and the
// getter is E143's form, af_getter; docs/hle-gaps/4.3.md 4.3.34, 4.5.md 4.5.6; D unless tagged, addresses E143's).
// There the sequence posts END_FOCUS itself, and the application's callback switch turns it
// into the same GUI event 0x03000030 (its table 0x613062e0 holds the ids less 2: 212 -> 0x51082356), which in the
// GUI's state on this route goes to 0x51052b6f (X; under camapp 1 to changedFocus 0x5105260c): the same test as
// changedFocus's (getCondition, then isFocus 1, the indicator 1 and no rec view, 0x51052c37..0x51052c4c) before
// playAfSound. Of S-AFLOCK's inputs the components give all but one natively (X): isFocus (notifyAFOK 0x50bc9551 at
// 781), the take status's READY and READY_FINISH bits (the sequence parts) and the re-arm (the sequence's
// END_SHOOTING_PICTURE at S1 up, GUI event 0x0300000f, whose handler clears afSound at 0x51052429; no CBS_AF_LOCK).
// The indicator is not: the AF module's state getter writes zeros while TAKE_FOCUS's ready byte 0xa33d955c is 0 (its
// module init 0x509a0e37, the boot stage 0x501e94a5 at 0x501e9541, is not run by the player), and with it set copies
// the AF library's record ((0xa33b25b0) through 0x508c8442, at 0x509b0788) only where TAKE_FOCUS's context
// (0xa33d9560) has +47 set and neither +37 nor 0x509af672 answers (0x509b073b..0x509b0791): the AF's own state, which
// the AF library and FCS keep (not run, docs/hle-gaps/4.1.md 4.1.8). So while S-AFRESULT's in-focus result holds, from
// its publish to S1 up (I, as S-AFLOCK's lock), the getter answers {1, 0, 0}, S-AFLOCK's answer; with a not-in-focus
// result, or none, it runs natively (zeros: no beep). That is the --take stand-in route's: on the native TAKE route
// the AF library has the result (take.mjs S-FCSREQ; docs/hle-gaps/4.4.md 4.4.19) and the getter answers by itself, {1, 1,
// 1} in focus and {2, 1, 0} not (X)
const SEQ_READY = 0x2, SEQ_READY_FINISH = 0x4, AF_INDICATOR_FOCUS = 1;
// - the AF lock's callback: CBS_AF_LOCK is 155 in the CBS name table (0x60dcfb68, src/fw/facts.mjs cbsIds); the
//   shooting reactive posts it through its post 0x50af4451 from its "haL" case with 1 or 0 by its event's field
//   (0x50af4b73..0x50af4ba6), and the application's callback switch (0x5108226d, case 0x510824af) turns 1 into the GUI
//   event 0x0300002c and anything else into 0x0300002d. 0x0300002c's rows include changedFocus's sibling 0x51052713
//   (which plays through playAfSound too); 0x0300002d's include clearAfSound 0x5105241b and 0x5105254f, which calls it
//   (the event rows {event, 1, 1, handler} at 0x512c955c and on). clearAfSound clears the GUI's afSound flag
//   (0x62b2e0c4) when 0x51069d6d answers 0 (0x5105241e..0x51052429), and playAfSound plays only while that flag is 0.
//   That the camera's sequence posts CBS_AF_LOCK(1) at the AF lock and CBS_AF_LOCK(0) at its release, so that each half
//   press in focus beeps once, is I (by the names; the reactive's event and its field are not traced to the AF module).
//   S-AFLOCK posts them so (X: with them the second half press beeps, without them it does not, afBeepSession)
const CBS_AF_LOCK = 155;
// S-SETSAVE: the settings store's save to flash (0x500421cd: when the store is dirty, 0x5003f5dd copies it to the next
// flash slot, K-CFLUSH, then programs the flash controller 0x98d01800, which the lab does not have). The application
// calls it when the menu closes (0x503f019d).
// S-OUTDISP: the application's choice of output, getOutputDisplay (0x5104fd44: d0 = 2 TFT, 3 EVF, 5 EVF, 6 INTERNAL_EVF,
// ...), which its output switch (0x5104fb9b) compares with the current output and sends to the GUI as request 131.
// Under control camapp 3 the display switch is the firmware's own output change (play.mjs native_switch), which sets
// the session's device before the eye sensor's event: S-OUTDISP's EVF answer is then the input that starts it
// (docs/hle-gaps/4.3a.md 4.3.10), with no OPEN or H-CONNECT of the lab's.
// At the monitor's normal position (A-MONPINS-2, play.mjs MONITOR_NORMAL) with the eye state at the finder (the
// driver's word, play.mjs EYE_WORD, 2: H-EYEPIN's and H-EYESTATE's EVF value) the function's own internal EVF branch answers 6
// itself (X on every body with a monitor switch and an EVF; docs/hle-gaps/4.7.md 4.7.32, docs/model-survey.md finding
// 180): there it runs natively. It still answers at the positions 0x510517a1 refuses (play.mjs monitor_takes_evf: the
// monitor rotated, or lifted where it tilts), on the bodies without a monitor switch (E129, E132, E145), while the eye
// state is not the finder's (an EVF start before any switch, where the eye sensor's driver does not run, H-EYESTATE:
// the setter not yet called) and, under control camapp 1
// and 2, never while the application has fixed an output (facts.mjs fixedOutput: the menu's TFT on ten bodies)
export const OUTPUT_DISPLAY = A(0x5104FD44), OUTPUT_INTERNAL_EVF = 6, OUTPUT_LEGACY_SCP = 3;
// getOutputDisplay's answers by the lab's device; NONE: no output (the monitor turned to the body, position 5)
export const OUTPUT_NONE = 1, OUTPUT_OF = new Map([[2, 'tft'], [3, 'evf'], [5, 'evf'], [6, 'evf']]);
// the devices an output request asks for (S-TRAACK) and the output-device property of each: none, the TFT, the EVF
const OUTPUT_PROPERTY = new Map([[0, 0], [1, 1], [16, 8]]);
const EYE_WORD = A(0xA32C1F44), EYE_AT_FINDER = 2;
// S-THROUGH: OlyHfwOpeShoot::ctrlAutoThrough(ctrl), 0 as the menu opens, 1 as it closes (bin/port.mjs places it by
// src/fw/facts.mjs shootingService, the function that loads its trace)
const AUTO_THROUGH = A(0x50ABD373);
const SET_SAVE = A(0x500421CD), SET_SAVE_RETURNS = new Set([A(0x503F01A4)]);
// the function direct start past its checks, where the function's id is kept at (28,sp) (E143, the entry's second
// instruction; another build keeps it there or in a register, fact 'func_direct.id', src/fw/facts.mjs funcDirect,
// which bin/port.mjs also places the start by)
// RECORDING_MOVIE's id is its row's in the function name table, rows {id, 2, name} from NONE's (E143: the table
// 0x612c303c, row 27 at 0x612c3180, D), read on each build by src/fw/facts.mjs funcMovie (fact 'func_movie': 26 on
// the E118 family, E137, E140, E142 and E145, 28 on E147); REC starts the function of that id (X, docs/hle-gaps/4.5.md
// 4.5.2, 4.5.3)
const FUNC_DIRECT_RUN = A(0x51068E37), FUNC_RECORDING_MOVIE = fact('func_movie', 27);
// The page's texts for the camera application's stand-ins, kept apart from playui.mjs STAND_INS; the Stand-ins tab
// shows both (src/lab/playapi.mjs standInRows).
export const CAMAPP_STAND_INS = {
  "H-GUIBYAPP": "the lab's bring-up does not create the GUI (the creator 0x5108bc37): the application's start does, from CA_MAIN's code (0x510609ce), as on the camera; the lab takes the GUI's task and OSD records after it. Created twice, the lab's idle GUI kept a root of output 0 and one of the two buffers of OSD layer 1 (the registry 0x62b26528), so the shown root's double buffer had layer 1 on one side only: on the EVF the bottom bar and most of the information were missing in every other frame (docs/om1-shutter-spec.md section 7 item 59)",
  "S-C3D": "Color Creator stand-in for bodies whose C3D module queue (apiQueues().C3D, E118 0xA2) is answered by S-MODACK without running CPU 1's SMAPH-H / K3000 GPU tasks: synchronous C3D_CMD_START (5), C3D_CMD_UPDATE (6) and C3D_CMD_END (7) calls render the 256 x 256 R8G8B8a8 colour wheel and hue/saturation marker into the IMG2 buffer (src/lab/c3d.mjs). The commands' layout is X on E118 and E125; on another body with a C3D queue it is I. The wheel's colours and geometry are the lab's own, not the firmware's OpenVG drawing (I). In the viewfinder the display controller scales that plane, and the wheel shows there by A-IMGARGB-2 (docs/hle-gaps/4.2.md 4.2.28)",
"S-CAMAPP": "the camera application runs natively in every session: the event broker init 0x502a48b6, then the boot chain's HighLevel steps (0x50ab222a, 0x50ab22bc), in the start tasks' order, and act_tsk(58) at bring-up; its task entries are allowed, its nine module-9 readers join S-TAKEOVER's, its output-device read (0x50b76dbe) joins S-PROP; the application maps keys and moves the GUI itself (docs/om1-shutter-spec.md section 7); control camapp 2 starts a session with the HLS components running too; control camapp 3 runs them with the transaction path native, the OXF main thread started before HL_INIT",
  "S-MODACK": "the module tasks do not run: every request the application's API sender posts to a module queue (OlyQeWr returning to 0x503eba07; E143's target table's module queues, on another body its own table's entries at the same targets, src/fw/facts.mjs apiTargets, and those E143's table has no counterpart of, src/fw/facts.mjs moreModuleQueues: CATEGORY_MAIN on E132 and E145, LOGGER_MAIN on E129, E132, E134 and E145) is answered after the step with [status 0, token, word 3] to the reply queue in its word 0, the layout of DISPLAY's replies (0x501c48bf); every synchronous send (0x5002e39d) the lab otherwise refuses returns E_OK; with --wifi native the sends to the nine queues of the wireless side's tasks run instead (src/lab/wifimgr.mjs owns). Nothing a module would write back is written (I), but one: OSD_DRAW_CPU2's command 1 on the bodies whose GUI sends it a histogram's columns (src/fw/facts.mjs shootHistogram's osd: 8 bodies) is drawn by the task's own check and column code, called on the GUI's time in the task's place (src/lab/livehist.mjs; docs/hle-gaps/4.2.md 4.2.15). The request's message is taken as the module's task would take it: OlyQeWr returns E_OK and the message is not left in the kernel's queue, which no task reads (until 2026-11-10 it was left there, and a module queue filled: PLAY_EXEC holds two messages, so under control camapp 3 the third play request blocked the OXF main thread for good, X; docs/hle-gaps/4.3a.md 4.3.2). The queues of the modules that run natively are left to them: on E143, E146 and E147 C3D's (H-C3DSTART); the file module's FILECLBK with the card's file system, and with --audio on AUD_MAIN's AUD_EXEC (0x08; H-AUDSTART), synchronous sends included; with the native lens (H-LENSINIT) the requests to LENS_EXEC (0x2e) and LENS_COMMAND (0x31), whose tasks wait on them (X; until 2026-11-10 S-MODACK answered these too, and the tasks took the messages; the golden sessions post none, X), a synchronous send to them still returning E_OK; with S-ISMCU (opt-in) those to BC_EXEC (0x09) go to BC_MAIN. Playback's RAW edit and Image Overlay are not answered, since the play module would take the reply for a developed picture: on E143, E146 and E147 with a card REC's own tasks take the requests (H-RECEDIT, S-RAWDEV), and elsewhere the session stops by name (docs/hle-gaps/4.8.md 4.8.60)",
  "S-MODPOST": "(E143; on every other body (docs/model-survey.md findings 192, 198, 216; the E118 family has no TAKE_FUNC 29), the two the lab reaches, the take API's control 0x40 and TAKE_FUNC 29, and there the stops of API 0x20014 to TAKE_EXEC, 17, 15, 14 and 16, which S-TAKEPIC takes there (finding 199), matched by the body's own wrapper returns and messages that src/fw/facts.mjs takeRequests reads, and on every body but the three TGs the zoom requests of API 0x20030 to ZOOM_EXEC, matched by the return zoomPosts reads (finding 212; X on E118, E120, E125, E130 and E137: a button with the power zoom's function posts one at each press), the others of the list E143's only, their senders not read there) the posts to S-MODACK's module queues that do not come through the API sender, from code that runs in the application's own tasks, and that the module's task would take (docs/hle-gaps/4.1.md 4.1.11 enumerates every such sender, D): the API layer's direct posts to TAKE_EXEC (the take API's control 0x40, command 5; APIs 0x20014, 0x200a0, 0x200eb, 0x2006b: commands 14 to 17, 19, 20) and to TAKE_FUNC (APIs 0x20071, 0x20139, 0x20014: 5, 37, 54) and ZOOM_EXEC (API 0x20030: 2, 1, 9, 8, 7, 6) through the API's direct post 0x503ebe46 or TAKE's send 0x502ce57b, and TAKE_FUNC command 29 with the parameter 0x62a3f2be, which 0x503a05fb posts once while TAKE's start-up flag is 0 (D). TAKE_MAIN receives every TAKE_EXEC message, TAKE_FUNC and ZOOM's task every message of their queues, and none of these names a reply queue, so none is replied to (D: ZOOM's task replies only to a nonzero word 0). On E143 the lab reaches two (X): command 29 at control camapp 3's start and command 5 at its S2 once the through image runs. Each is taken as the module's task would take it: OlyQeWr returns E_OK and the message is not left in the kernel's queue; nothing the handler would do is done (I: as for S-MODACK's answers). Until 2026-11-10 those two stayed in their queues, one message each (X). Any other post of the kind stays in the queue, recorded with its sender and task, and the blocked-send guard names it when the queue is full (X: ZOOM_EXEC's command 3, which no sender of 4.1.11's scan posts, posted from the lab through 0x503ebe46, the queue holding one)",
  "S-DISPSYNC": "the release of the GUI's synced display updates: while the application's sync word for a panel is set (CameraCommon::setDispSync, which E137's GUI asks for at the start), the GUI's update is a request of type 3, which leaves its buffers pending until an image sync; their one sender, the shooting sequence's stopRecView, does not run in an idle session, so E137's screen stayed blank (X). After each step the lab releases each device with such a request: both panels' sync words cleared through the application's setter, as stopRecView does, then the image sync of kind 1, whose event the display manager takes in the state the type-3 request leaves, and the pending buffers are committed (D). stopRecView's kind 2 is not taken there: under it E137's screen came only at its GUI's next update, a 250 ms redraw of a blinking item, and E125's GUI, which sends none, kept a one-colour frame (X). The camera releases it with the image's next update (on the E118 family, D: DevDpc_DispCtrlBase's imageUpdate() clears a panel's sync word after its image update once api_disp_Disp_Get_Wait_State answers 0, as setThroughPermit() and the still shooting component's rcvShtDrawThrough() do); the lab runs no image update and releases at the step's end (I: the camera's first one comes with its through image's start). The camera's shooting component also clears both words as it paints the background the GUI asks for, before its reply (D: E118 0x5081884f, app_disp_view 0x507794cb); it does not run, so S-TRAACK's answer to that request clears them through the same setter: EVF Adjust waits for it before its next draw (docs/hle-gaps/4.9.md 4.9.13). That the display manager's wait state is 0 then is I",
  "S-RVSTANDBY": "the rec view component in standby: the shooting components' RecView does not run; its entryStandby would store state 1 in the application's state word (fact recview), which starts at 0, and getRecViewState takes 0 for a rec view, so E142's GUI showed the rec view's items at the start (EVT_REC_DISP_RECVIEW, 0xf005) instead of the shooting screen (X). The lab stores 1 before the application starts; that the camera's component is in standby then is I. From S-RELSEQ's START_RECVIEW to its END_RECVIEW it stores 4, the state of its entryView (E143's own component goes 1, 2, 3, 4, 1 through a shot, X), so the GUIs draw their rec view's items and MENU makes the application cancel the view (docs/hle-gaps/4.3.md 4.3.83)",
  "S-TRAACK": "(control camapp 1 and 2; camapp 1 is the default on every body but E143, E146 and E147, and theirs with --camapp 1, docs/hle-gaps/4.3.md 4.3.30, 4.1.md 4.1.41) the HLS transaction layer's synchronous exec (0x50af7cb9 / 0x50af7cbe) returns 0: no local handler is ever registered (on the camera either), so every transaction goes to the active state's components (S-PROP's value follows the output device a request 588, or 12963 on nine bodies, asks for: 0 with the monitor turned to the body and no eye at the finder, 1, and 8 for the EVF, device 16, which MENU and PLAY open with that monitor, as CapIod writes them under control camapp 3; a display that is not open is opened within the request, DISPLAY's command 2 sent by the asking task; docs/model-survey.md finding 180), where the shooting component CmpSht_ShootingComponent_NEW answers TRA 990 and 991; it runs only with the HLS components, and the remote channel answers 0xf0000001 (startShootingService fails on TRA 990 without it, X). One is answered with data: getHistogramData's (src/fw/facts.mjs shootHistogram's event), into the caller's struct, with the bins CapHis's request would have the VSC count, from S-SCENE's frame as it stands on the display: 128 of the luminance over the picture, scaled to a sum of 1024 and cut at 64, and 128 over an eighth of it each way in the middle, scaled to 128; without a live view the display drivers' own answer, 64 in bin 5 (0 on E118, E120 and E122, whose drivers have no such code, I); the second area never follows a subject's frame (I), and the transaction's kind 1, whose struct is not read, stays unanswered (src/lab/livehist.mjs; docs/hle-gaps/4.2.md 4.2.15). With the file system native and its HLS side (card_fs.hls: E143, E146) the media control's start (TRA 1511; E146's 1509) also goes to S-MDACTRL (media.mjs). Under control camapp 3 it answers none (its list TRAACK_KEPT is empty): every transaction goes to the exec natively and, S-RPC lifted from the receiver's send and the remote-call method, to the components, which answer the start's 990 and the rest natively (X; docs/hle-gaps/4.1.md 4.1.5); so in the default sessions of E143 (since 2026-12-03) and of E146 and E147 (since 2026-12-05) it is not in use",
  "S-MOVAREA": "(control camapp 1 and 2, where S-TRAACK answers the transactions; a body with a touch panel) the shooting component's answer to the GUI's question which part of the screen a touch may name (OlyHfwOpeShoot::getMovableArea, TRA 988 on E143, the body's own id read by src/fw/facts.mjs touchShoot): the firmware's own CapThr_ThroughImage::getMovableArea (0x50bcd19d) run natively on the object the bring-up made, its eight coordinates put in the exec's reply as the exec keeps a remote one. With no reply the GUI found no area anywhere and the application took a tap on the live view as TOUCH_NONE (X). On E143 it gives what the component answers under control camapp 3 (60, 0, 840, 0, 60, 599, 840, 599, X). Inside the area the tap is the touch shutter's: the application asks for the shot with notifyGesture (TRA 984), from which S-RELSEQ makes the release (docs/hle-gaps/4.3.md 4.3.84)",
  "S-TAKERDY": "(every body (docs/model-survey.md findings 192, 198, 216), control camapp 3 without --take probe; on all but E143 the event and the packet's offsets are src/fw/facts.mjs takeRequests' reads, which find TAKE_MAIN's commands 0, 7 and 11 in the states E143's take them, docs/hle-gaps/4.1.md 4.1.13) what TAKE_MAIN sends, beyond S-MODACK's status, for the requests the shooting sequence's take capability makes of TAKE_EXEC through the API sender (docs/hle-gaps/4.1.md 4.1.12). The take-ready request (command 0 with the packet's kind 0: the take API's control 0x20 at S1) is answered with S-MODACK's status 0 and then TAKE's module event 0x04080032 {u16 0, event, 0} on the queue the request's packet names (+4, the take API's queue word, which TAKE_MAIN keeps on taking the request, 0x503c275c), the order, the queues and the messages TAKE_MAIN sends natively in the probe's session (its reply at RdyFcsRdy1's token 5, the event at RdyFcsRdy2's token 13, 0x503c3262; both to queue 6, the event's 12 bytes the stand-in's; X), from which Com_EvSenderManager builds the sequence's event 794 (TakeReadyFinish) and the sequence goes from its phase 102 to 103; that the camera's take-ready ends without a wait is I (its AF and AE come first). The stop of the take-ready at the S1 release (command 7) keeps S-MODACK's reply, TAKE_MAIN's own status 0 (D), from which the take capability's observer builds 793 (StopTakeReadyDone) and the sequence returns from END_WAIT (111) to its standby (101), where the keys are taken again (X). The take-picture request at S2 (command 11) is S-TAKEPIC's, on by default with control camapp 3: held, and answered once the lab's picture is recorded, since TAKE_MAIN answers it when the picture is taken, and answered at once the rec view divides by the picture record's zero (X). Only with S-TAKEPIC off (a test's control) is it taken off the queue and not answered; the sequence then waits in its phase 106, the keys are refused and the picture on the card is S-RELSEQ's. A command 0 of another kind keeps S-MODACK's status alone, logged. Until 2026-11-11 no take-ready ended: the sequence waited in phase 102 after the first S1 that passed its guard, and no key was taken after it. Since 2026-12-03 (E143 only; docs/hle-gaps/4.3.md 4.3.45) the movie recorder's prepare at REC in the dial's Movie, TAKE_EXEC command 2 sent synchronously (api_movie 0x503f1eda; its packet's kind word 0), which TAKE_MAIN's Idle takes with command 0's body (0x503a1172 / 0x503a1187, D) and answers as the take-ready (X, under --take probe with the send let through: its reply status 0 to the send's queue, then the event 0x04080032 to queue 6), gets S-MODACK's E_OK followed by that event to the packet's queue; on it the recorder's observer posts RecReady (344) and the recording starts (TAKE_FUNC 30 under S-MODACK). Until then the sequence was left in MOV_READY (113) by a REC at Movie and took no picture after it (4.3.44)",
  "S-TAKEPIC": "(with S-TAKERDY, on with control camapp 3, so in E143's default session since 2026-12-03 and E146's and E147's since 2026-12-05: the session option camapp_take_reply, the Player's take_reply, which a test's control sets false; E143, and every other body (docs/model-survey.md findings 192, 198, 216), under --camapp 3 by the rules takeRequests and takeShot, those before the OM-1 without TAKE_MAIN: the requests for a series' further frames (command 12) listed and taken one by one at the speed setting's rate, each with its picture and reply, until the application's stop (command 17), then those not taken answered 6784 and one take-complete event, a BULB's exposure open until command 15 or its limit, without the dark frame that TAKE takes behind it unless MODE_NR is off (E144 0x502a64ea, D), the AE bracket's exposures S-AEBKT's (finding 199); a series by one request (command 18: the electronic shutter's drives and AP's AE bracket) as so many frames of TAKE's own shots, each named to the application in TAKE's event, with one reply at the end; Pro Capture's so too, asked for at S1, whose last frames are kept until S2 (command 20) and then named, the oldest first, or given up with S1, and one asked for with S2 given already (a touch release) names each; LIVE TIME's exposure open until command 15 or its limit, with TAKE's events of its running time each 500 ms, of its readouts (command 19) and of its dark frame, as long as it was open, unless MODE_NR is off (on E130 and E142 the application asks for another exposure if S2 is still down as the picture is finished, X; whether a camera's TAKE leaves it the time is ?); LIVE COMP's first press, two of its frame times (I) and no picture, and the first frame of its series, which ends the session by name at the merge of the second or at its end (finding 214, src/lab/liveshot.mjs TakeLive); TAKE's module events of an exposure's start and end, by which the application counts the custom self timer's pictures (finding 210); in a sequential drive also the event 0x04080050 behind the first frame's end; E125's custom self timer with an AF before each picture (setting 678 at 1; E118's, E120's and E122's too), whose request (TAKE_FUNC 42 of kind 0x10) gets TAKE's three events, the AF's result 0x04040024 or 0x04040025 by S-SCENE's live view, the exposure's OK 0x04030021 and the end 0x04080040, in the request's own step (I: their time); Focus BKT's lens drives, one before each frame, where the lens on the mount is native (findings 215 and 220); HDR1's and HDR2's frames, a multiple exposure and the ART, WB and ISO brackets as under control camapp 1 (finding 219); and Pro Capture in an AE bracket, the FL bracket, Focus Stacking, HDR1 on E120, Focus BKT with a charge time or with S-LENS and the request for a High Res Shot refused by name; docs/hle-gaps/4.1.md 4.1.16, 4.3.md 4.3.30) TAKE_MAIN's reply to the take-picture request (command 11), which S-TAKERDY otherwise takes and leaves unanswered. The request's packet names the application's shot (+0, CapBuf_TakeBuff's allocation through api_rec's API 0x20019, made natively at S2 under control camapp 3, X), so H-SHOTALLOC takes that shot for the lab's picture instead of allocating a second one, and leaves its free (API 0x2001a) to the application; H-TAKEFILLS fill its record (the EXIF set among them) and REC records the picture; then S-MODACK's reply {0, token, packet} goes to the request's reply queue, the form of TAKE_MAIN's reply 0x50399c4f, which its still states send from their token-69 handler 0x503b6e00 (StlRdy2, StlTake, StlEnd1, StlEnd2; D). When the camera's TAKE_MAIN sends it relative to REC is not read (I: after TAKE's fills, whose record the rec view reads on the reply). The sequence takes TakePictureDone (791) in phase 106, the rec view controller reads the shot's tag 0x9402 (two words, which it divides) through api_play 0x5040a86e natively, and 786 follows (its builders are CmpSts_RecordController's, D; X); the application's two requests to REC_EXEC_MAIN after 791 (commands 19 and 16, APIs 0x200d2 and 0x200d6) get S-MODACK's status alone (docs/hle-gaps/4.1.md 4.1.16). Since 2026-12-02 S-TAKECMPL's event follows the reply, and a release whose take-picture request S-TAKEPIC holds at S2 is the native sequence's alone: S-RELSEQ posts none of S2's callbacks for it, and the lab's picture is recorded at the capture's end, the exposure time after S2 as S-RELSEQ's END_SHOOTING_PICTURE was (I: TAKE's capture is not modelled), followed by the reply; a request held with no S2 in its step (a touch release: the sequence's own S1 and S2, docs/hle-gaps/4.3.md 4.3.40) starts its capture at the next tick (its step's end or an idle slice); with no card mounted no picture is recorded, and TAKE's reply is given all the same, as the application's release without a card waits for it (docs/hle-gaps/4.3.md 4.3.124; a handheld High Res Shot's or a focus stack's stays held). On E143 S-THRTAKEOVER goes with it (CapThr's state word at the start, so the first S1 passes the sequence parts' guard; 4.3.30) With --take native's take_still (docs/hle-gaps/4.1.md 4.1.33, round 2; the default since round 3, the mutant takepic-hold the hold before TAKE_MAIN) the take-picture request goes to TAKE_MAIN natively and S-TAKEPIC stands in for the capture at StlTake's cam.c request 7 (packet type 1, its call's return 0x503b89f7): accepted, the lab's capture starts (the release counted, H-MECCOUNT, the shutter's sound) with the exposure of the request's own record (its Tv, Av and Sv: each frame of an HDR bracketing series has its own, 4.3.73) and at its end, the exposure time later, the request's slots are called with the events whose tokens StlTake waits for (0xb00 bit 1, 0x100 bits 0x20, 0x2000 and 0x40000, 0xb00, 0x500, 0x600, 0x700 and 0xc00 bit 2, then the completion; each after the settle of the last, the lab's order, I), the readout request 7 (type 6, 0x503b8f7b) with 0x100 bits 0x100 and 0x400 and its completion (at the electronic shutter, rs_flg 0x62a4af80 1, the 0x400 comes from the capture, after its 0x40000, and not from the readout: TAKE_MAIN waits on word 2's 0x8 in place of word 0's 0x80, 0x503b1f1b, D; docs/hle-gaps/4.3.md 4.3.71), and the synchronous requests 7 of type 9 or 10 and 137 accepted; TAKE_MAIN walks StlTake, StlEnd1 and StlEnd2 natively and makes its own fills of the shot's record (takepic, the lens fill, the third fill and the EXIF set; H-TAKEFILLS does not run); its reply to the take-picture request is taken off and posted after the lab's picture of the record TAKE filled (I: the picture's place), and StlEnd2 posts the take-complete event itself (no S-TAKECMPL) A series (HDR bracketing 3f to 7f, HDR1, HDR2; docs/hle-gaps/4.3.md 4.3.73): each further frame's shot (TAKE_EXEC's command 12) is noted and has a capture of its own at HsContTake's capture request, and TAKE_MAIN's reply to each frame's request comes after that frame's picture; HsContEnd's readout request 7 (type 5, from 0x503b9040) is accepted, then its events 0x100 bits 0x20, 0x100 and 0x400 (tokens 35, 38, 39) and its completion. The frames of an HDR merge (the shot record's kind 11) get no picture of their own; the merge's one picture is recorded at the application's record request for them (REC_EXEC_MAIN 16 with Mode 4108; docs/hle-gaps/4.3.md 4.3.79), in REC's packet as REC_MAIN builds it (S-RECREQ), with the lab's pixels (A-HDRMERGE-1) and the frames' mean shutter time in the scene's capture; REC_IMAGE publishes the take-free event for it itself. At RAW + JPEG it has the second shot's .ORF beside it (docs/hle-gaps/4.3.md 4.3.109); one at RAW alone, which the camera does not offer with it, and one without a card stop the session by name. In a Focus BKT or Focus Stacking series (docs/hle-gaps/4.3.md 4.3.74, 4.4.md 4.4.15) the lab makes the camera driver's call of the lens driver's aperture module (0x506ee09e) before each frame's capture, as the still sequence's lens step does: the lens is stopped down and moved to the next frame's focus by its own frames, and the picture is taken there; a frame whose lens did not move (S-LENS, which has no focus drive) stops the session by name, a frame the series ended before gets TAKE_MAIN's reply and no picture, and after the frames' own files Focus Stacking's one picture is recorded at the application's request for it (REC_EXEC_MAIN 16 with Mode 4108; S-FOCUSDEV, docs/hle-gaps/4.3.md 4.3.105, 4.3.123), which it makes once REC's answer for the last frame has come behind TAKE's take-complete event; without a card it stops the session by name. High Res Shot's request (TAKE_EXEC 18; docs/hle-gaps/4.3.md 4.3.75) goes to TAKE_MAIN there too, its shot noted from the packet's +18; its frames' captures are the lab's exposures, and no ordinary frame stands for the merged one: on a tripod it is command 11 and seven 12s, whose eight frames (the record's kind 20) are captured and answered without pictures, each with its Bayer frame (S-RAWSCENE), and which REC composes and develops at the application's one record request into one JPEG (S-HIRESCOMP, S-JPEGENC), at RAW + JPEG with an .ORF and an .ORI beside it, at RAW alone the first frame's .ORI and nothing composed (docs/hle-gaps/4.3.md 4.3.93, 4.3.97, 4.3.103, 4.3.118); handheld its twelve frames are captured on the one shot and merged by the ISEQ tasks (H-ISEQ, S-HANDCOMP; docs/hle-gaps/4.3.md 4.3.104), and the merged frame's picture is recorded as a still's, at RAW + JPEG and RAW with the same files as on a tripod (4.3.118). On two cards each slot gets the files of its own quality; RAW alone there, for which the firmware's own list has no files, ends the session by name. Without that merge the session ends by name in its first step (docs/hle-gaps/4.3.md 4.3.85), at a reply to the request before that, or where the request comes without the still states. Since docs/hle-gaps/4.3.md 4.3.76 an exposure held open (BULB: the record's Tv 0x8000) ends at TAKE_MAIN's own request 7 of type 2 or 3, or at the record's bulb limit, its running time posted each 500 ms (event 0x100 bit 0x4000); where the request asks for a dark frame (B, a long time of M or S) the exposure ends on events of its own and the dark frame follows for as long, its remaining time posted the same way (bit 0x8000); the time exposed and the running time, the exposure record's +68 and +72, are written by the lab, as the driver that writes them does not run (I). LIVE TIME's exposure (TAKE_MAIN's StlLiveTake; docs/hle-gaps/4.3.md 4.3.86) is read out while it is open where the application asks (a half press; TAKE_EXEC 19, request 7 of type 8): the readout's plane events come at once (their order I), its frame S-LIVEEXP's. Its end is one readout more. LIVE COMP's first press is one exposure of the frame time, which TAKE_MAIN answers with no picture; its second runs the series, a frame read out at each frame time (I), which the DSP merges from the second frame on (S-LIVECOMP), until the next press; stopped before a second frame, it is answered with the status 6784 (0x503abf18, D) and no picture (docs/hle-gaps/4.3.md 4.3.107). A capture with a second output (its packet's words +12 and +16: a sequential, a bracket or Pro Capture) also gives that output's end, which TAKE_MAIN waits for (docs/hle-gaps/4.6.md 4.6.26); a sequential's and an AE bracket's also gives the events 0x100 bit 0x10000, on which the firmware decides whether a further frame comes, before the exposure's end (event 0xb00 bit 1), whose token 28 already acts on it, and bit 0x80000 (token 32). Each further frame of one is captured and recorded as the first, S-THRFRAME answering TAKE's waits between them; ContEnd's readout request 7 (type 5) gets its event 0x100 bit 0x400 (token 39) and its completion, and the frames asked for ahead and not taken, which StlEnd2 replies to with the status 0x1a80, get no picture (docs/hle-gaps/4.6.md 4.6.29; silent Sequential's series is one request (TAKE_EXEC 18 with High Res Shot off): each frame is captured the same way and its picture recorded at TAKE_PROXY's event for its shot)",
  "S-TAKECMPL": "(with S-TAKEPIC; E143, and the other bodies of S-TAKEPIC by the event and the packet's offset src/fw/facts.mjs takeComplete reads at the places of both sites, docs/hle-gaps/4.1.md 4.1.19; docs/hle-gaps/4.1.md 4.1.17) TAKE's take-complete module event after TAKE_MAIN's reply to the take-picture request: StlEnd2's deferred function 0x503b409c posts 0x04080033 with parameter 0 through 0x502ce5e6 (at 0x503b41ef) to the queue word 0x62a4b5b4, which Standby's command 11 copies from the request packet's +4 (0x503b790c), then leaves StlEnd2 (D); the lab posts the same 12 bytes {u16 0, 0x04080033, 0} to that queue (6) after the reply. The application's event framework hands it to CapTak_NotifyTakeComplateObserver (registered for the code at 0x50bc9cf1), which sends CapTak_Take event 124; its case 0x50bca7ab notifies the subject at CapTak_Take's +2680, on which the record controller's CmpSts_ObserverNotifyTakePictureComplete (its +712) builds TakePictureComplete (790) (X). The sequence takes 790 in phase 106, posts END_EXPOSE, goes to phase 109 (786, RECORD_DONE_FIRSTIMAGE, END_RECORD), 110 and 111 on the releases (REQUEST_DISPLAY_RECVIEW) and back to STANDBY (101, END_SHOOTING_PICTURE), natively (X). That the camera's event comes right after the reply is I (StlEnd2 follows the still states whose token-69 handler sends the reply, D)",
  "S-TAKEFREE": "(with S-TAKEPIC, on its bodies; docs/hle-gaps/4.1.md 4.1.19, 4.1.21: on E146 and E147 the request's offsets and the event are src/fw/facts.mjs takeFree's reads, their packets' HandleTarget at +100 and flag at +196) REC_IMAGE's take-free module event 0x040800f0 for the application's still record request: after 791 the application asks REC_EXEC_MAIN for command 16 (API 0x200d6), which S-MODACK answers with its status; REC_MAIN would copy the request's parameter block +8 into the packet's HandleTarget and +86 into its +220 (0x50539c50.., 0x5053a339, 0x50539d1a), and REC_IMAGE, after the image of that packet, publishes 0x040800f0 with HandleTarget through the module event post 0x50025095 where Free and +220 are set (0x505421a8..0x50542219; D). The lab recorded the picture at the capture's end, before that request, on a packet whose +220 is 0, so REC_IMAGE published nothing (X); for a request whose +8 names a shot S-TAKEPIC recorded and answered and whose +86 is not 0 (1 in the session, X), the lab publishes the same event through 0x50025095 before S-MODACK's reply. CapRec's observer for the code (0x50bf4e35) notifies its subject, on which the record controller's CmpSts_ObserverNotifyTakeFree builds TakeFree (788, the shot at +28) for the controller ahead of 787 and 786, and the application frees the shot through api_rec's free natively at the next S1 (CapBuf_TakeBuff's call 0x50b875c4; X). That REC_IMAGE's event comes as the request is taken is I: on the camera it follows REC_IMAGE's image of the request's packet, before REC_FILE's record and REC_MAIN's reply",
  "S-AFRESULT": "(with S-TAKEPIC, on its bodies; docs/hle-gaps/4.1.md 4.1.18, 4.1.21, 4.1.24: on E146 and E147 the codes are src/fw/facts.mjs afResult's reads, and the focus-mode test's ids src/fw/facts.mjs halfAf's) TAKE_FOCUS's AF result at a half press: the function the AF library calls back with its result (0x509ad97d, registered through 0x508c1735) publishes the module event 0x04040024 (in focus) or 0x04040025 (not) with parameter 0 through the system's publish 0x50025088, then hands the result to TAKE_MAIN through TAKE_FOCUS's result callback 0x509ad948, before RdyFcsRdy2's take-ready event (D). The AF library and FCS do not run in the lab, so where S-TAKERDY finishes a take-ready and S1 runs an AF (the sequence's own focus-mode test, HALF_AF) the lab calls that publish with the code S-SCENE's live view gives (in focus unless nothing focusable is under the AF point, S-RELSEQ's old END_FOCUS rule; I), after S-MODACK's reply and before S-TAKERDY's event. Com_EvSenderManager maps the codes to CapAFL_Notify_OK (781) and CapAFL_Notify_NG (780); the sequence's READY (phase 102) takes them and sends END_FOCUS (TRA 1321) itself (0x50c8fa57 / 0x50c8f7c0 -> 0x50cad03e), whose parameter is the sequence's precedence-take flag (19 of its flag set 0x62b1c72c, set only by sendPrecedenceTakeCommand's QUICK_AF -> QUICK), 0 on a half press (D, X). S-RELSEQ then posts no focus callback at S1 (X). Its AF state (E143, E146 and E147, while UI_OUT runs, H-UIOUTSTART; no other body has it, so none plays the AF beep: those on which UI_OUT runs under --camapp 3 for the self timer's lamp have no AUD_MAIN in the lab to take the beep's commands, docs/model-survey.md finding 215; docs/hle-gaps/4.3.md 4.3.34): from an in-focus result's publish to S1 up the AF module's state getter 0x509b06f6 answers indicator 1, as S-AFLOCK answers it under camapp 1 (natively it writes zeros: TAKE_FOCUS's module init and the AF library do not run, so its ready byte and the AF's record are not set; the time is I); the GUI's handler of END_FOCUS's event on this route then plays the AF beep natively, isFocus, the take status and the afSound flag's re-arm at S1 up all native (X); with a not-in-focus result, or none, the getter runs natively and nothing plays",
  "S-CARD": "a card in the SD slot. With the file system native (a body that runs it, src/fw/models.mjs card_fs; storage.mjs) the card is S-SDCARD's, which the firmware formats and mounts itself at the insertion, and S-CARD keeps only the HLS media mount state (0x60360bfc, 0x60360c08) at 8 and, since 2026-11-11, the first slot's media status (0x60360bec, placed on each body by its setter's SD store, src/fw/facts.mjs mediaStatus) at 0xf000, OK, as the HLS media manager would set them on the file layer's mount (the status stayed the image's 0, NO_MOUNT, before: the restriction table's erase mode, which wants OK or a protect status, kept E143's Delete from opening its dialog, docs/model-survey.md finding 138), or at PROTECT, 0x3000, for a card whose lock switch is set (docs/hle-gaps/4.8.md 4.8.50); since 2026-11-14 a session can start with the first slot empty (the card holder's out: host/session.mjs --no-card, or a card left out of the slot at the last power-off), and then the boot sends the card no insertion request and S-CARD sets that status to NOT_PRESENT, 0x1001, as the firmware's own media manager leaves an empty slot's (X: the second slot's under control camapp 3; S-MEDIA keeps the status at a removal and an insertion, media.mjs), and its record of each picture taken (S-RELSEQ's END_SHOOTING_PICTURE: its release, S-SCENE's scene, the clock and the lens at the capture), whose file S-RECFILE writes (on E143, E146, E147, the E118 family and the E144 family but E145 and E132 REC_FILE natively, from the packet of REC_IMAGE's own task: rec.mjs). Where REC's recorder records the file (S-RECFILE's DCF steps) or REC_FILE does, the firmware's own DCF database counts it in the same session: the media API's image count (0x503feea4) and each picture's folder and number in playback are the database's (its fnode by index), S-CARD's image list retired; elsewhere the pictures are S-CARD's list, of folder 100 numbered from 1, the image count answering their number for type 1, and the database learns of each file at the next mount. The firmware answers the remaining shots and the movie time from the card. While the card is out of the slot (media.mjs S-MEDIA) the image count is 0; a format from the menu (S-MDACTRL) clears the records. On the other bodies the card has no file system: the card driver's detect state of the first slot is 2, inserted (src/fw/facts.mjs cardDetect), set before the application starts; the remaining-shots module query 0x50419164 answers 999 less the images; the movie time query 0x5042da58 answers a time left of 1:00:00 less the time recorded so far, and the current recording's time; a DCF remain count that tests only the drive status's error bits (MODEL_INFO.dcf_mount_test) is given the mount test E143's count makes, so it returns as not mounted. An image is its number, its exposure and S-SCENE's scene at the capture. On E143 and E146, whose second card slot the lab models (docs/hle-gaps/4.8.md 4.8.12; since 2026-11-22 E139, E134 and E125 too, whose save mode and slot are the settings their remaining-shots query reads and whose record controller is not read, so E143's controller's rule is taken there, I: 4.8.17): where no media manager runs S-CARD also mounts a card in the second slot (the manager's own request, the DCF numbering mount of drive 1) and sets the slots' media flags (15261 and 15262) by the manager's slot update's rule, 1 for a mounted slot (or a card with no file system) and 0 for an empty one (the flag alone, not the update's other work); and a picture goes to the card the firmware's save settings name, as the HLS record controller picks it: the save slot (setting 1130) in the save modes 0 and 1 (setting 1129), no picture where that slot has no mounted card; in Dual Same (4 and 5) both mounted cards, the packet's Media 0 and Media2 1 with the mode, which REC_FILE's own double-slot record writes on both (docs/hle-gaps/4.8.md 4.8.14), or with the arrow up (5) the one mounted card; Dual Independent (2 and 3) the same on E143 where the shot record's two slots' image settings are alike (one image on both cards, docs/hle-gaps/4.8.md 4.8.20), a stop where they differ (REC_IMAGE's second image, not read); 2 and 4 with one card record nothing, as the application takes no picture for the card there (docs/hle-gaps/4.3.md 4.3.124)",
  "S-PLAYSEQ": "the play module's notifications: each asynchronous HLS play request (OlyHfwOpePlyComAsyncRsb::execute 0x50ad26fb) is finished after the step by its notify function (0x50ad2bc2) with the request's id and kind 2, as the module would: startPlayService (0) makes PlyCom's callback post CBS_END and the GUI leave ID_ST_PREPARE, startSingleFrame (8) and moveCurrent (9) make the single-frame callback post CBS_FINISH_DRAW and the GUI show the image; startIndex (26) ends as the native module ends it, by kind 3 with CBS_FINISH_DRAW as the notify's argument (kind 2 left the GUI in ID_ST_INDEX_PREPARE for good; docs/hle-gaps/4.8.md 4.8.47), and startShortMovieView (483, My Clips, on the seven bodies that have the view) the same way with the result the module gives on a card without a short-movie album, API_ERROR_FAIL, after which getShortMovieAlbumNum (502) is answered with the count in the card's own ALBM/ALBUM.BIN, 0 without one, and the GUI goes on to the view behind; with an album on the card 483 is refused (4.8.52). The pictures are the DCF database's files of the kinds the application counts as pictures (a JPEG, with or without its RAW, or a RAW alone), each erased, protected and shared by its own index there, and its movies, whose view and playback are S-MOVPLAY's. While a request's transaction runs (S-TRAACK) the module's answer is written: canMoveCurrent (sync 344) can move whenever there are two images or more (they wrap around), moveCurrent's result is 1 and the image shown moves (direction 3 left, 4 right). Where PlyCom asks the play module rather than a component (the E118 family always), getNumber (sync 5) is answered with the image's index, file number and folder, getStillInfo (sync 3) with the picture's own record: the date the camera's clock gave at the capture (the family's default while its clock is not set: 2016-01-01 00:00 on E122, 2015-01-01 on E118 and E120), its file's JPEG size, the release's exposure and the lens's focal length at the capture; getHistogram (sync 7), which PlyCom sends on every body, with the bins of the picture shown: its file read back from the card and decoded (a picture with no file on the card: the frame the lab makes for it), turned as its Orientation asks (docs/hle-gaps/4.2.md 4.2.15), its nearest pixels at the size the picture has in the request's box, counted and scaled as CapPlh has the VSC's unit count the picture on the display (Y, R, G and B in 32 bins, or Y alone in 64 or 128; the camera's decode and resizer filter, so a few bins differ by some counts, X against E143's camapp 3), and empty with no image or a file the lab's decoder does not take (src/lab/playhist.mjs; docs/hle-gaps/4.2.md 4.2.15), getImageType (sync 2) with a still's type, 1, the type E143's component gives the DCF file type of the lab's pictures (docs/model-survey.md finding 108), isProtect (303) with the shown picture's attribute, bit 0 (finding 155), and isRecording (304), getSelectPicNumber (306) and getShortMovieAlbumNo (501), which read the same response word, with 0 (finding 109). In the index view getIndexInfo (386), getCurrentInfo (28), canMoveCurrent (335), moveCurrent (31) and moveCurrentDirect (374), and in the calendar its requests 316 to 320 and 410, are answered from the card's list, the cells of the GUI's own request and the page and cursor rules seen on E143's native module; the enlarged view (docs/hle-gaps/4.8.md 4.8.48; src/lab/playzoom.mjs) is kept as a magnification and a place in steps: zoomImage (297) and the touch bar's startFastZoom (367) and zoomImageFast (sync 369) set the one, scrollImage (16) moves the other, one step in a direction or a diagonal, startSingleFrame ends it; the direction 5, the next face, which OK asks for on the E118 family, is refused as the module refuses it in a picture without a face (the transaction returns API_ERROR_FAIL and nothing moves; no picture of the lab has one, docs/model-survey.md finding 212); the zoom frame on the whole picture has a magnification and a place of its own, asked by getZoomFrame, moved by moveZoomFrame (sync 343) and taken by zoomImage, and getEnlargeInfo (sync 18), getZoomFrame (342) and 19 are answered from it by the native module's arithmetic as measured on E143, with the build's own step table; that the other bodies' modules compute alike is an inference (I). zoomImage around a point stops the session, and a drag of the part on the display (370, 372, and sync 343 where there is no zoom frame) is finished without moving it; canMoveNFrameJump (543) and moveNFrameJump (542), the ten-frame jump UP and DOWN make on E130, E133, E140 and E142, as the component works them out (docs/hle-gaps/4.8.md 4.8.49); the wizard's Protect, Share Order and Rotate as H-PLAYEDIT; any other synchronous request is logged as not answered, its response left as the last answer left it. That every request finishes at once, with result 0 and no other data, is an inference from the callbacks (I). PlaySingleFrame::eraseCurrent (21) is performed with the firmware's own calls (H-OBJDEL) where the rule reads them and the DCF database holds the pictures, and then finished as the others: the single-frame callback posts CBS_ERASE_CURRENT, the GUI asks for the single frame again, and S-PLAYSEQ shows the picture that took the erased one's index, the last where it was the last, none (the GUI's No Picture) where none is left (findings 137 to 139); for a protected picture, and on a body without those calls or whose database learns of the files only at a mount, it is refused. The other requests that erase from the card (the single frame's erase all 23, PlyCom::erase 301, PlaySelect::eraseCurrent 510, the light box's eraseCurrent 395 and erase 396, the index playback's eraseAlbum 497; the same ids on the 19 bodies, D) are refused at their execute, and the synchronous PlayRecord::erase (265) at its request: their component paths are not read, and finishing one would keep the file (finding 110). The requests that save an edit's file (EditResize::save 120, EditTrimming 131, EditColor 142, EditRedEyeAdjust 164, EditShadowAdjust 173, EditBeautyAdjust 186, EditAspect 281, EditRaw::save 284, EditImageOverlay 331, EditRaw's saveCurrentModeEdit 404, saveCustomEdit 408 and saveArtBktEdit 456, PlyMov::saveEditMovie 477, the same ids on the 19 bodies; EditMovie::save's 533 and 535 on E134, E125, E130, E145, E133, E129 and E132; D) are refused at their execute too: the lab runs no edit, and until 2026-11-11 one was finished as a success with no file written (finding 141). In the calendar a picture whose directory entry holds no real date (month or day 0, or a 31 February) counts as one without a date (I: what the module answers for one is not read. Under control camapp 3 the request also reaches the firmware's own play component: the lab's answer alone ends the synchronous ones about the picture (its number, record, histogram, enlarged view and index), the component finishes an erase by itself, and on E118, E120 and E122 the first screen after PLAY is without the date (finding 216)",
  "H-OBJDEL": "(S-PLAYSEQ's eraseCurrent, on a body whose calls the rule reads, src/fw/facts.mjs pictureErase: all 19 bodies) the erase the play component makes, by the firmware's own calls in its order (E143's CmpPls_PlaySingleComponent::erase_current_start_enter 0x50c2c35f and the select execute's delete step 0x50c3492b, D), each made from the lab's task: the media API's attribute of the picture shown (0x503fdcb1: the fnode's byte +89, bit 0 the DCF edit's lock), for which the component answers 0xf000003a and erases nothing (the lab refuses it: how that answer reaches the GUI is not read), then the picture file API's object delete (0x503fd974: drive, the picture's index, the whole object), which posts FILECLBK the DCF edit's object delete (code 0x21, DCFED_OBJ_DEL) with the API's reply queue. FILECLBK runs it natively (0x50872887): dosfile's FILE_DELETE_FILE marks the directory entry deleted and frees the cluster chain in the FAT and FSInfo, the folder is removed where it is left empty, and the DCF database's delete mount takes the picture out of its lists, its counts and its numbering; the application's event task takes the reply. A reply status other than 0 stops the session (the component's error path is not read). The lab then follows the component's update after the reply (0x50bc09e6): the pictures are the database's again and the image shown keeps its index or takes the count. Not run: the component's progress notifications, its album test (Get_Album_Num, the short-movie albums 100 to 165), a RAW + JPEG object's part by the setting 139 (the lab's pictures are JPEG alone), and the delete step's other calls before the object delete (its gate, whose answer other than 0 takes another path, the access slot's set and the media access lamp's start; docs/model-survey.md finding 137, D, not read further). Under control camapp 3 without the native play module the play component makes this delete itself, and the lab makes none: it checks that the picture shown is the one gone and stops by name otherwise (finding 216)",
  "H-PLAYEDIT": "(S-PLAYSEQ's answers to the playback wizard's Protect, Share Order and Rotate) the synchronous play requests a key on them sends, answered as E143's own components answer them under control camapp 3 (X): canProtect (299), canReserveWiFiTransfer (460) and canRotate (385) 1 for the picture shown, changeProtect (298) the new state, the share order's change (458) 1, the wizard's canMoveCurrent (290) whether there is another picture. The change itself is made after the step, not inside the request as the component makes it, by the picture file API's own calls (src/fw/facts.mjs pictureEdit), each from the lab's task: Lock_Object (E143 0x503fdd97), whose DCF edit FILECLBK runs natively (the directory entry read-only, or not), and Change_ShareObject (0x50400a78), which writes IMGSHARE/RESERVE on the card itself; the DCF database is read back after each, and an answer that is not the state asked stops the session. With no DCF database in the session the three answer 0. The component's other tests are not run (its media state, the file types other than the lab's stills). The share order's mark is not drawn: the GUI takes it from the component's own picture index or from a field of the still information, neither of which the lab gives. Rotate's change (383) is refused by name: the file is written through the native play module's handle of the decoded picture, which only that module has (docs/hle-gaps/4.8.md 4.8.49)",
  "S-PLAYCOMP": "the play component's answers (Cmp_PlayComponentBase, which only the HLS components create; OlyHfwOpePlyCom's wrappers 0x50acf156..0x50acf356 are answered in its place) for the image S-PLAYSEQ shows, the newest: getNumber its index, file number and folder 100, getStillInfo the picture's own record as S-PLAYSEQ's answer holds it (the date the camera's clock gave at the capture, its JPEG's size, its exposure time, f-number, bias and ISO from S-SCENE at the capture, 1/125 s alone without it, and the lens's focal length at the capture), getEnlargeInfo the enlarged view S-PLAYSEQ keeps (4.8.48; 0 with its record unwritten before, so that the GUI enlarged nothing), get_img_type a still's type, 1 (as S-PLAYSEQ's getImageType, docs/model-survey.md finding 108; 0 before 2026-11-10), isProtect the picture's attribute bit 0, the DCF edit's lock, as the play start read it (finding 139; 0 before 2026-11-11), no recording; a move's completion clears the single-move state (0x60362a7c), as the component's start_single_move_current does. The other wrappers answer 0, each logged (I)",
  "S-MOVPLAY": "(with S-PLAYSEQ, so without the native play module: every body but E143, E146 and E147, and those with control camapp 1; docs/model-survey.md finding 206, docs/hle-gaps/4.8.md 4.8.61) a movie in playback. The play module opens a .MOV with the movie player's tasks, whose decoder driver and demuxer run on CPU 1, and none of them runs there; the lab reads the file from the card itself (src/lab/playmovie.mjs, by the format's public definition) and answers the GUI's requests in the module's place: the image type of a movie (3840, the media API's type 4 by the component's table, D), getMovieInfo (sync 4) with the file's date, size, rate, start time code and, on the builds whose record has them, its bytes and length, at the offsets the build's own converter reads (src/fw/facts-play.mjs movieInfoLayout; the exposure's fields 0), and S-PLAYVIEW shows the small picture of the file's vendor data, as E143's module does. OK, then OK on Play Movie, sends PlyMov::play (101): the pictures are decoded (src/dev/h264.mjs: the form of the lab's own files alone, I_PCM and skipped macroblocks) and shown on the live-view plane at the file's rate by the lab's clock, and the request's notify gives the player's state as E143's native module gives it (X): at the start, at each second and each time code of the file (kind 3, CBS_START_PLAY_MOVIE and CBS_UPDATE_PLAY_TIME) and at the end (kind 2, CBS_END_PLAY_MOVIE), on which the GUI ends the operation (sync 260) and asks for the single frame again; MENU in a movie sends 260 at once, which ends it here. That the other bodies' modules send the same states at the same times is an inference (I); their callback takes the same ids and layout (D). The keys in a movie: pause (106), play on (102), the steps from one intra picture to another (107, 109, 111, 112), a key held in a pause (108, 110) and the searches (103, 104, 105) do to the picture what E143's module did with the same requests (X), each finished by its own notify (kind 2), a step with nowhere to go by the module's error; a play goes on at once with the picture behind the one that stands. The file's sound, 16 or 24 bits a sample without compression, goes to the host with the pictures' times, on the lab's clock and not through the sound hardware, and is silent in a pause, a search and a frame play; its loudness is A-MOVSOUND's. A file of another form shows its small picture, or the display's grey with the reason in the status (play_unshown), and Play Movie on it stops the session by name, as a play from another position than the start does. The jump to a time (555, on some builds 548), which no key was found to send, is finished with nothing done and counted (play_unanswered)",
  "A-MOVSOUND": "(with S-MOVPLAY, once a movie's sound was played; docs/hle-gaps/4.8.md 4.8.61) how loud a movie sounds: the GUI's setVolume (sync 241, 0 to 100 in steps of 20) and at a play's start the setting its keys write (100). A setVolume with no movie playing, or in one whose sound is not played, is counted as not answered (play_unanswered). At 100 the host gets the file's samples as they are (24 bits rounded to 16); at another volume they are lower by what the body's own driver settings are lower there than at 100, the sound IC's DAC (setting 13345, 0.375 dB a step, 0 silence) and the speaker's amplifier (30434, 1 dB a step). The speaker itself, its limits and the fades of the driver at a start and a stop are not modelled",
  "S-PLAYVIEW": "while the GUI shows a card image, from startSingleFrame's finish to endPlayService (sync request 1) or the erase of the last picture (H-OBJDEL; then as at a play start with none, I), the live-view plane holds the picture of its file, read back from the card and decoded by the lab (src/lab/playpic.mjs), whoever put it there: a picture of this session, one of an earlier session on a kept card, one copied onto it. H-REQ's request is for the whole display, whatever area the live view has there, and the picture is fitted into it, between bars in the plane's own frame where its aspect ratio is not the display's (the camera's IMG1 window is the whole display too, X); with INFO's detail view, whose box the GUI's updateImage (13) gives, it is drawn in that box, around it the grey E143's native module has (X: Y 0x0b). It is turned by the file's Orientation less the camera's own at that time (PER_ROTATE's getter; 1 on a body without it in the lab), and not at all with setting 89, MODE_ORIENTATION_ROTATE_ONOFF, at 0, as E143's native play module turns it (X). In the enlarged view (4.8.48) the plane holds the part S-PLAYSEQ's magnification and place name, over the whole display, with the whole file small in the navigator's place; its samples are the nearest, where the camera's scaler filters. A picture that is not shown leaves the plane at that grey, with the reason in the step's log and the status (play_unshown): a file the lab's decoder does not take, and one whose Orientation is not 1, 3, 6 or 8, for which E143's module has No Picture (X). A picture of the session with no file the lab decodes (RAW alone, no file system) shows the frame S-SCENE renders again from the scene kept with it. From the service's end the live view's own request again. In the index view and the calendar the files of a page's pictures, each turned as in the single view (I), stand small in the cells of the GUI's request, over the grey of E143's native page (which of a day's pictures the calendar's cell shows is an inference, the first; on a display whose plane shows a part of it, the cells' parts in it). Where S-SCENE's live view is off the plane is attached for the picture alone and at that grey afterwards, and with --a15 off nothing is attached: the camera would decode the file onto its image plane, which the lab does not have (I: same plane, same scaling as S-RECVIEW)",
  "S-DISPFRAME": "CPU 3's task DISP_FRAME on the lab CPU: its start (the frame colour table 0x51016eb1, the data pointers of the three settings objects its draws read), the TFT and EVF channels' eight face-plane colours converted from that table as the channel setup does (0x501db1b4), the TFT frame-state byte 0xa32ddaf6 at 0 (the value of a display setup with the configuration word 0xFACE, I), and one turn of its loop, natively, for each post to its flag (ring [3][0], function 0x5002587a); its 1 ms sleeps while it waits for the frame plane's buffer swap (0x5100d398..) run on the display clock (A10), so the VSC latches the new address at a frame boundary. It draws the AF frames, the focus indicator and S-SUBJECT's subject frames into its 8-bit plane (VSC IMG3, format 2); the composite shows the plane under the A19 opt-in",
  "H-DFTASK": "(the clamp-form bodies whose frame plane has an AF upload: E144, E139, E134, E137, E142, E140, E133, E125, E130) DISP_FRAME, there a task of CPU 0's own table (E144 0x31, entry 0x50ca0879), started at the camera application's start as the boot starts it: its module init and OlyTaSt of its id word, both read at the boot's own call sites (E144 0x5019007b, 0x50190082). It then runs natively in the kernel, woken by each S-AFOSD upload. Its draw asks the TAKE module's through permit (E144 0x50172776), the display's through-image state (0x506060ef) and a lens: under control camapp 3 with a live view it draws the AF frame there (A-AFPLANE-2); under camapp 1 the lab leaves the state closed and nothing is drawn (docs/model-survey.md finding 166)",
  "S-RECVIEW": "(with S-SCENE's live view) from START_RECVIEW to END_RECVIEW (S-RELSEQ's; on S-TAKEPIC's native route from the sequence's own REQUEST_DISPLAY_RECVIEW, CBS id 294, to its own END_RECVIEW, docs/hle-gaps/4.1.md 4.1.19) the live-view plane holds the frame S-SCENE rendered at the capture (S2 down; on S-TAKEPIC's native route the capture's start; the exposure in use) instead of the live scene. On S-TAKEPIC's native route the rec view has a plane of its own over that one, IMG2 (docs/hle-gaps/4.1.md 4.1.53): the application fills its buffer and asks REC for the image in it (REC_EXEC_MAIN command 19 of Mode 0x2001, or 0x2002 for a multiple exposure's first frame), and the lab, which does not run REC_VIEW, puts the picture as it was recorded there, reduced to the size and at the place the request gives, before S-MODACK's reply (black for a picture taken without the live view); an ART bracket's images (Mode 0x2006) and an HDR merge's (in its own request, command 16) are not drawn, and the view stays as the application filled it, black; the camera develops that image from the sensor's data (D: the request and its destination; I: that it is the picture at that size, which the lab takes from its own drawn picture). For a computer with the shooting control (a test's S-PTPHOST) the request is for a JPEG: the lab writes that picture, coded as its files are, in the size of REC's table into the buffer named, its length into the shot's record (docs/hle-gaps/4.10.md 4.10.13); with Rec View on the one request names the element too, and both are made (docs/hle-gaps/4.10.md 4.10.16)",
  "S-TAKEFRAME": "the frame display mode the TAKE module sets for the live view (0x5039f583 -> 0x500256d9): 4, the AF frames and the indicator (the mask TAKE requests in S-AF is I); on E143, E146 and E147, where MDET_DL runs natively, with 1 added (TAKE's request 1, the subject frames DISP_FRAME draws from MDET's frame table) while S-TAKEMDET has subject detection started and the live scene is shown, and taken away otherwise (I: TAKE's live-view request sets that bit unless one of its conditions clears it, which are not read in a running camera, docs/om1-subject-spec.md 5.1 and U10); not on TAKE's native route (--take auto, the default there), where TAKE sets the bit itself (docs/hle-gaps/4.1.md 4.1.32). On the clamp form of the frame plane (the E144 family, fact frame_plane) 3, the one number its AF upload acts in and its own TAKE module asks for (E144 0x5028a982, D); E143's 4 is no number that set keeps (stored as 0, docs/model-survey.md finding 165)",
  "S-AFOSD": "the AF module's OSD upload (upload_af_info 0x508c8554 -> 0x500257ce) at S-RELSEQ's END_FOCUS (on S-AFRESULT's native route, at its AF result, by the same in-focus decision): in focus, indicator 1 and one frame at the AF target (centre 400, 300, on the clamp form of the frame plane 320, 240, 60 x 60 in DISP_FRAME's coordinates, I); not in focus, indicator 9 and no frame (I); at the S1 release, none; where S1 runs no AF (E143: MF or the half-press AF off, S-RELSEQ) no upload at all (I). A build whose frame plane has no AF upload (E145, the TG-7: modes 1 and 2 only, src/fw/facts.mjs framePlane) is given none: no code of its image stores the plane's mode-3 frames (X, a byte scan), so the camera's AF draws none there either (I). Not with --take native (E143, E146, E147): there the AF library has the result from S-FCSREQ and uploads its own frame and indicator, takes the frame away after 500 ms and the indicator at the S1 release (docs/hle-gaps/4.4.md 4.4.19)",
  "S-AFLOCK": "(E143, E146 and E147, while UI_OUT runs: H-UIOUTSTART, and with --audio on the older bodies with a sound area, E134, E139, E144 and E148; the addresses E143's, the others the port's) the AF lock as the shooting sequence, the take capability and the AF module would hold it, fed from S-RELSEQ's focus callbacks: S1 down sets the still sequence's READY bit (2) of the shared take status's word 0 and END_FOCUS(OK) its READY_FINISH bit (4), both through the status's own setter 0x50ab61ee (which bit is which state: D, the sequence parts' READY and READY_FINISH entries call the setters of 2 and 4), and the take information's isFocus (0x62af6e28) as CapTre_TakeReady::notifyAFOK stores it; while the lock holds the AF module's state getter 0x509b06f6 answers indicator 1, S-AFOSD's in-focus code (natively it answers 0: the module is not initialised in the lab); S1 up clears the two bits through the status's clear 0x50ab52ad and isFocus. The application's getCondition then sees the lock, and its changedFocus plays the AF beep natively through playAfSound, the sound control's playTarget and api_sound to UI_OUT's sound request (X: sound 0, volume 60, the settings id 18 the Setup item 1037 sets too; with the audio hardware it sounds, S-SOUNDRES's lab-made beep). The GUI plays it once per lock until its own afSound flag is cleared again: S-AFLOCK posts the AF lock's callback CBS_AF_LOCK (155) through S-RELSEQ's post, 1 after END_FOCUS(OK) and 0 at S1 up, and the application turns 0 into GUI event 0x0300002d, whose handlers clear the flag (D), so each half press in focus beeps once (X); that the camera's sequence posts it so is I (the shooting reactive's AF lock case posts CBS_AF_LOCK with 1 or 0, D; when the AF module raises it is not traced). Where S1 runs no AF (MF or the half-press AF off, S-RELSEQ) S1 down sets READY's and READY_FINISH's bits at once and nothing else: no isFocus, the getter native, no CBS_AF_LOCK, so no beep (X: control camapp 3's own sequence with TAKE native reaches READY_FINISH in S1's step in MF, the word 0x00100007, isFocus 0; docs/hle-gaps/4.3a.md 4.3.8). Not installed under control camapp 2 (the HLS components run there)",
  "H-DEFERHOLD": "(control camapp 1, and 3 on every body but E143) an event the application's state table defers by posting it to itself again (E143's 0x5108b904, called after each pass of its main loop with the pass's next event) is held after 100 passes in a row with nothing between, and given back after the next pass that took another message, so that lab time and S-RELSEQ's callbacks, which wait for every task to rest, go on; on the camera the modules' notifications arrive while the application spins (I). Without it the first S2 of the TG-7 (E145) ran to the settle's limit, as under camapp 3 its first S1 and E132's S1 in the rec view; docs/model-survey.md findings 22, 179, 198",
  "S-SNDLEVEL": "(control camapp 1) the sound component's end of a microphone level readout: after the step in which the application sent the component's level request (E143's TRA 671; src/fw/facts.mjs soundLevel) the component's own notification (E143 0x50b8398e: category 96, CBS_END_SOUND_LEVEL) is called natively, with which the menu's Recording Volume page draws and takes keys. The component does not run there, and the page deferred every key without it. On E143 with the components native it comes 73 to 104 ms after the request (X). The level bars show the sound driver's rest value: no sound is measured; docs/model-survey.md finding 179",
  "S-SEQSTANDBY": "(on E137, E142, E140, E145, E133, E130, E129 and E132, control camapp 1: the shooting sequence's standby at OlyHfwOpeShoot::endShootingService's gate, src/fw/facts.mjs shootingEnd, docs/model-survey.md finding 171. Their shooting phase is a word the sequence's parts write, 1 in standby, and the end returns 0xf0000058 and leaves the service running unless it is 1 (D); no part runs under control camapp 1, so it stays 0 and PLAY's end was refused (X). The gate's own call of the query is answered 1 while the word is 0 and no release is under way: no shutter stage held, no END_SHOOTING_PICTURE pending, no recording) (E143, control camapp 1, the default until 2026-12-03 and --camapp 1 since (docs/hle-gaps/4.3.md 4.3.30), where no sequence controller exists; not under control camapp 2 or 3) the sequence parts' standby at OlyHfwOpeShoot's gate 0x50ab5f6f, which answers 1 only where the shooting phase query 0x50ab57e9 answers 101 (D). The HLS components' sequence parts answer 101 at the shooting screen and with the menu, the Super Control Panel or playback open, and 102 from S1 on (X: control camapp 3); without them the query answers 100 for good, so both forms of Shooting::setFocusModeChange (0x50adfbc3, 0x50adfb2a) returned 0xf0000058 and MODE_AF_CHANGE (535) was never written: the Fn lever's focus function (the factory lever function, the menu's mode2) was dead (X). The stand-in answers the gate's own call of the query (return 0x50ab5f74; the query's other call sites, 223 by a byte scan, are left alone) with 101 while the controller word (0x6035f024) is 0 and S-RELSEQ's release sequence is at rest: no shutter stage held, no callback of a release pending, no recording (I: that the camera's sequence is back in standby when the rec view ends). The lever then writes 535, 0 at API_LEVER_SW_1 and 1 at API_LEVER_SW_2, and the shooting screen shows S-AF or MF as under control camapp 3 (X: the same frames). The gate's third caller, OlyHfwLowApiWrap::getShutterSpeedLimit (0x50ac4792, with the mode dial at M or B), takes its standby branch too, as under control camapp 3 (X; docs/hle-gaps/4.3a.md 4.3.8)",
  "S-LVMAGNIFY": "(with S-TRAACK and S-SCENE's live view, once magnify was used) the shooting component's part in magnify, which does not run there: its five requests (startZoomFrame, setThroughType, zoomThrough, scrollZoomThrough, endZoomFrame) run the application's own LiveViewZoomController method the component calls for each, natively in the requesting task (which method for which request D), and while magnify is on the through image's capability holds the state it has in a live view (0x01010202 and 0x01010102, X on E143 under control camapp 3), which nothing starts there; the component's refusals and its answering events are left out (I; src/lab/lvmagnify.mjs, docs/model-survey.md finding 187)",
  "S-ENGPEAK": "(with S-SCENE on the kind-3 VSC, E118, E120 and E122, once the peaking was on) the peaking's outline, drawn into S-SCENE's frame by the lab: on the camera MVR_IMG has the image engine's program 15 draw it into the picture's buffer (job 14, E122's setter 0x504793bc, D). The lab's filter, curve, comparison and marks give the same bytes as that program run in the emulated engine (X, with four pairings its emulator has not measured allowed), and the thresholds, offsets and colours are the firmware's tables (D). Assumed (I): the picture has the size it is shown at when the outline is drawn, so the frame is made that size first (src/lab/engpeak.mjs, docs/hle-gaps/4.2.md 4.2.26)",
  "S-LVPEAKING": "(with S-TRAACK and S-SCENE's live view, once the Peaking button was used) the shooting component's part in the Peaking button, which does not run there: its two requests (startMfAssist, endMfAssist) store the colour in the application's own through image capability and run its own sender of the live view's command, natively in the requesting task (D); the component's refusals and its answering events are left out (I; src/lab/lvpeaking.mjs, docs/hle-gaps/4.2.md 4.2.22)",
  "S-SUBJECT": "(on a body where MDET_DL does not run natively: none today, E143, E146 and E147 run it; with S-SCENE's live view, while the camera's subject-detection setting names a kind) the subject detection CPU 3's MDET would run: S-SCENE's subjects of that kind (the rider stands for motorsports) written into MDET's frame table as list records (four corners each, through DISP_FRAME's own transform taken back, so they land on the subject as the panel shows it), the getter's aspect pair and active byte set, the frame mode's subject bit added (I) and UP_FACE posted (0x50025747); DISP_FRAME reads the table through FACE's and MDET's getters and draws the frames natively (subject.mjs; docs/om1-subject-spec.md 5.1, 5.5)",
  "S-TAKEMDET": "(E143, E146 and E147, with S-SCENE's live view, while the camera's subject-detection setting names a kind) the requests TAKE and take_mov would make to MDET, which do not run on TAKE's stand-in route: before the first, TAKE's registration of its LAF status-change callback (0x506d98ed through mdet_laf_dl_set_status_change_callback 0x506e68b4, as TAKE's start does at 0x506d8109), then mdet_dl_start(kind), mdet_dl_change_mode(kind) at a change of kind and mdet_dl_end at OFF, and one mdet_dl_offer_yc_data per S-SCENE frame step with the record {frame number, buffer id, 640 x 480, still, no digital zoom, DISP_FRAME's aspect code} (with the mode dial at Movie 640 x 360, or 340 at 17:9, and the movie flag 1, without which MDET drops the offer: docs/hle-gaps/4.6.md 4.6.42), each natively from the lab task (LAF maps the offer's aspect code to the frame getter's aspect pair natively); the buffer id names a 640 x 480 YC buffer at an address with no memory behind it (nothing reads its pixels; a read would stop the session), whose lock, address and release the YC buffer manager is answered for. TAKE's callback, when LAF's tracking status changes, posts TAKE its message 81, which stays in TAKE's queue: TAKE does not run there. Its handler would hand take_mov the LAF mode bit of MDET's tracking (0x10, from TAKE's tracking sources), whose rise starts LAF's PDT / TRC side through TAKE_MOV's start and makes take_mov ask LAF for a chase cycle after its EMS1 run on every live-view frame; those frames come from the image pipeline's live-view sequencer, which does not run, and LAF started without them stops writing MDET's frame table (X), so the message is not served in a session (test_mdet.mjs serves it: the start and the end run natively). The LAF parameters and the chase requests are not made. On TAKE's native route (--take native) TAKE_FUNC makes TAKE's part itself (the callback's registration at its start, mdet_dl_start, change_mode and end, the frame mode's subject bit) and S-TAKEMDET makes the offers alone, at the kind TAKE's requests name (observed at their entries), while MDET's request slot is free and LAF is started; TAKE's own calls of take_mov's mode setter (its handler of message 81, its live-view rebuilds) go on with the tracking sources' bits (0x10, 0x100, 0x200, 0x400) cleared, for the reason above (X: with them MDET's frames stop; the mutants takemdet-requests and takemdet-laf, test_cpu3.mjs); with the through image's frames (--lv-frames auto, the default, and on: S-THRSRC) TAKE_MOV has its frames, the bits pass and LAF's chase cycle runs natively, beside the offers made here (docs/hle-gaps/4.2.md 4.2.21), so that the AF library takes the subject LAF chose as its area at S1 (4.4.md 4.4.24); TAKE_MOV then makes offers of its own too, and with the mode dial at Movie the lab changes the rows in their record at the call, 480 to 360 (17:9: 340), because S-THRSRC's frames have a still's drive mode there, while S-DML's records are for the rows of the offers made here; E143's MDET takes 480 rows with the movie flag for 340, E146's and E147's leave the place as it is (D) (I: that a camera's frames at Movie have a movie's drive mode; docs/hle-gaps/4.6.md 4.6.42) (mdet.mjs; docs/om1-subject-spec.md 5.3, 5.7, 5.8, 5.9; docs/hle-gaps/4.1.md 4.1.32)",
  "H-TAKEINIT": "(--take probe and native, E143, E146 and E147; addresses E143's) TAKE_FUNC's module init (0x502ccff8, USTART's call at 0x50024c2d) natively before the application starts, after USTART2's stage word 0xa32d6d58 is set to 1 as USTART2 sets it (0x5012abef; TAKE_FUNC_CP's start polls it), then TAKE_FUNC (task 105) and TAKE_FUNC_CP (task 106) started with act_tsk as USTART starts them after the init; the application's requests to TAKE_FUNC's queue (0x5e) then go to it natively, the synchronous ones included, and leave S-MODACK (src/lab/take.mjs; docs/hle-gaps/4.1.md 4.1.4)",
  "S-TAKEREQ": "(--take probe and native, E143, E146 and E147; addresses E143's) the recording stand-in for every queue TAKE_FUNC and TAKE_FUNC_CP post to whose reader the lab does not run (BC_EXEC and CPU 2's MOV_COMMAND and SDET_EXEC; WB_MOV's queue goes to its task on CPU 2 where CPU 2 is native, H-CPU2TASKS, and is stood in elsewhere; MOV_COMMAND's task MVR_MAIN waits there, but replies only after a movie frame, which the lab does not run, docs/hle-gaps/4.6.md 4.6.32; TAKE_EXPOSE's and TAKE_POWER_MANAGER's queues go natively, H-TAKENBINIT, STB_EXTERNAL's, H-STBINIT, and TAKE_FOCUS's, H-TAKEFOCUS): each request is recorded (queue, command, parameter, token, synchronous or not, the sender) and dropped, and answered only where TAKE waits: a synchronous request returns the status 0 (TAKE_FUNC's own 0x502ce86d returns the reply's u16 status, 0x502ce8ba); a request whose reply queue is TAKE_FUNC_CP_POST (0x61) gets {status 0, its token, 0} there after the step, which TAKE_FUNC_CP's start sequence clears from its pending bits (0x502cdad7..0x502cdae3); BC_EXEC's commands 0 and 29, whose parameter BC's handler reads for a completion (0x5013ffd0), are followed by TAKE's own completion callback in it (0x502cdc0b, which posts token 0x80 to 0x61; that BC calls it is I), its commands 1 and 28 (TAKE_FUNC_CP's stop; BC reads no parameter) by the reply alone, and another command throws; a request with no reply queue is not answered. Posts to TAKE's own queues, to LENS_EXEC (the native lens) and TAKE's replies to its requesters go natively and are recorded. Any other queue throws (src/lab/take.mjs; docs/hle-gaps/4.1.md 4.1.4) With take_still (4.1.33, round 2) also StlTake's BC_EXEC commands 2 (token 58) and 25 (token 61) on TAKE_POST in BC's reply form {0, token, parameter} (0x5014a642); both handlers read the status alone (0x503b2889, 0x503b69fe) and, with token 62, HsContTake's command 25 between two pictures of Focus BKT and Focus Stacking (its handler 0x503b75d5 clears the pending bit 0x800000 and returns the status; docs/hle-gaps/4.3.md 4.3.74). A series' REC_EXEC_MAIN command 19 of token 71 (TAKE's record sequencer, 0x503c15fa) is answered in REC_MAIN's reply form {u16 status 0, token, parameter} (0x5053984b) on TAKE_POST (docs/hle-gaps/4.3.md 4.3.73). Its Mode is 8200; with the parameter's +84 2 (Focus BKT, Focus Stacking, High Res Shot: 4.3.74, 4.3.75) REC would work on the shot's readout first, the white-balance values of High Res Shot's merge among it, which is not done. A live readout's (LIVE TIME and LIVE COMP, 4.3.86, 4.3.107) is Mode 8193 with the +84 3: before the reply the lab shows the picture so far in REC_PREPRO's place (S-LIVEEXP), then the function at the parameter's +4 is called as REC_PREPRO calls it after its development (0x50552e74). With S-ISMCU (opt-in, src/lab/ismcu.mjs) BC_EXEC's requests go to BC_MAIN, which runs and replies itself, and calls the completion of commands 0 and 29",
  "S-TAKECAM": "(--take probe and native, E143, E146 and E147; addresses E143's) the camera driver's request switch (cam.c, 0x502a4a46) from TAKE's tasks. Without its init the request pool 0x6299726c was not built (the allocator handed request 148's handler address 0, which it takes as a failed allocation, logging 0x0a103000, X); with the first init natively (H-CAMINIT) requests 148 and 144 are accepted and queued as items of the driver's sequence engine, which nothing completes in the lab, and request 6 logs 0x0a273000 (X; I: the driver's front end would complete them after its second init, which touches devices the lab does not model). TAKE_FUNC_CP's start makes requests 148 and 6 and waits on flag TAKE_CAM_EVENT bit 1 for each (and, under camapp 3 with H-TAKEFOCUS, TAKE_MAIN's RdyFcsRdy1 request 144, 0x503c2e21, docs/hle-gaps/4.1.md 4.1.8); the stand-in records each, returns 0 and after the step calls the request's completion callback (+72, TAKE's 0x502cd4d0) natively with the status 0 and the request, as the driver calls it (0x502a4b92..0x502a4b96). Nothing the driver would do to the sensor is done (src/lab/take.mjs; docs/hle-gaps/4.1.md 4.1.4). Request 6 is the sensor's power-on (cam_seq_power.c; request 5 its power-off; that it is the image sensor's is I): without the second init it cannot run, so the stand-in keeps both (docs/hle-gaps/4.2.md 4.2.6); with the cam_fe opt-in requests 6, 5 and 134 (TAKE_EXPOSE's, before a shot) are not answered here but run natively to their own completions (docs/hle-gaps/4.2.md 4.2.27). Since 2026-12-04 (--take native; docs/hle-gaps/4.1.md 4.1.29): request 8 (the AF code's, 0x50908a84) gets no completion call whatever its +72 holds (its handler 0x501556fb..0x5015572b never reads +72, and the AF code's request on its stack leaves it unset: X, 0xa33d9591 after the menu's close), and the through request 7 (0x506defa2) ends: when TAKE_FUNC's through stop sets the stop word (0x506defad: 0x62a41624, which the request's frame callbacks read, 0x506dffaf) the stand-in calls its completion 0x506defc1 natively after the step with the status 0 and the request, as the driver calls a request's completion at its end (I: at the next frame), whose 0x506decc9 sets TAKE_FUNC's flag (0x60043120) bit 1 that the through stop waits on (0x503a40ee -> 0x503a50a5; X) Since 2026-12-24 (docs/hle-gaps/4.6.md 4.6.31) request 8's answer: the record its +12 points to gets cam.c's own fixed one, +0 the number the handler's branch for its state 1 gives (0x5015570e: E143 29, E146 and E147 30, read from the image) and +20 0 (I: that it is the live view's read-out mode; without a running sensor sequence the handler's other branch has nothing to read, and the AF code took what its stack held); the record at +4 stays unwritten",
  "S-TAKEAE": "(--take native, E143, E146 and E147; addresses E143's; docs/hle-gaps/4.1.md 4.1.28, 4.1.29) TAKE_EXPOSE's work that waits on EXP's per-frame AE, which the lab does not run (the camera front end's frame events, docs/hle-gaps/4.2.md 4.2.3). (1) Its commands 0x500 (RdyFcsRdy2's: it posts EXP_MOVIE 0x509 and waits on EXP_MOVIE_POST while EXP_MOVIE waits on its flag 21 for the frame event 0x300), 0x600 (RdyFcsTake's, synchronous: its EXP call waits on EXP's semaphore, the id at 0x60042e92, which EXP_MOVIE's frame loop releases, then reads EXP's frame record) and 0x501 (RdyAbort's): from TAKE's tasks they are not posted; after the step the reply TAKE_EXPOSE sends after every command, {u16 status 0, token, parameter} to the request's word 0 (0x505916fd..0x50591717, D), goes there; a synchronous one's reply queue is TAKE_IMDFUNC, where TAKE's imd waits. (2) Since 4.1.29, EXP's side of TAKE_EXPOSE's other commands (0x400 and 0x503 at API_LEVER_SW_1, 0xa00 / 0xa01 at the through start and stop): a request EXP's API posts to EXP_MOVIE (0x50553942: {EXP_MOVIE_POST, 0, kind, request}, then a 12-byte wait there) is not posted, and EXP_MOVIE's answer, {u16 0, 0, 0} to EXP_MOVIE_POST (0x50585ccc, its status cleared at 0x50585d10, its one caller 0x50572416, D), goes there after the step; EXP's frame-synchronous evaluation 0x5058bf17 (from the API at 0x505537fc where object 14017 is not 1: a wait on EXP's semaphore, then EXP's frame record) is not run and returns 0, whereupon the API queues the request for EXP_MOVIE's frame loop and waits on EXP_MOVIE_POST (0x50553805..0x50553a97, D), where the same answer goes after the step. Kinds seen: 0x502, 0x507, 0x50d at the first S1, 0x504 after the through start, 0x500 and 0x801 at the through's start and stop (X); what EXP_MOVIE does with each is not read (?). The status 0 and the AE it stands for are I (S-EXPOSE stands in for the AE result; the AE result callbacks in the requests do not run); the properties 40979 and 40980 TAKE_EXPOSE writes around its reply are not written (I) (3) Since 4.1.31, EXP's flag wait 0x50585dc2 from TAKE_EXPOSE's task (EXP's API kinds 0x505, 0x506 and 0x510 hand EXP_MOVIE's frame loop the request through 0x62abd76c and wait on (0x60042fa0) bit 1, 0x50590069..0x50590080; D) is not waited (I: as if the frame loop had taken the request); from EXP_MOVIE's own task it runs natively With take_still (4.1.33, round 2) also TAKE_EXPOSE 0x601's callback: StlTake's 0x601 runs natively and keeps the parameter's +48 (0x503b7176, TAKE_POST token 84), which EXP's completion of the AE request the 0x601 launches calls through 0x50594488 -> (0x62abd7d0); the lab runs no EXP, so S-TAKEAE calls it (I). Since round 3 the AE stays open to TAKE_MAIN's still end: the callback and EXP_MOVIE's answer to the 0x601's 0x509 go after the step of TAKE_EXPOSE's still end 0x505919db (from TAKE_MAIN's 0x503b719f, StlTake's continuation 0x503b303f; or StlEnd2's exit where none came), which takes TAKE_EXPOSE out of its state 5 only while the 0x601's +45 and +48 are kept (0x50591b10..0x50591b24), and whose flag 0x62a4b874 has StlTake send TAKE_FOCUS 0x501, not RELEASE_END, so RdyAbort's 0x501 follows (4 -> 1); RdyFcsTake's 0x600 runs natively then (4 -> 5). The order is the firmware's need, the time I (EXP_MOVIE answers at the front end's frame event); the mutant no-aehold answers both after the 0x601's step (TAKE_EXPOSE left in 5, the control). At the end of a burst or a series (HsContEnd), and for a shot with a dark frame (the 0x601's +45 0), the 0x601's callback comes after the 0x601's step, as the readout, and with it the still end, waits for the callback's token 84 (0x503b5dd6, 0x503b5cbb; 0x503b6b7e); EXP_MOVIE's answer alone waits for the still end (docs/hle-gaps/4.3.md 4.3.72, 4.3.73, 4.3.76). Since 2026-12-24 (docs/hle-gaps/4.4.md 4.4.19) the AF result callback's wait for the AE too (0x50592077, up to 1 s where S2 is down before the AF ended; the AE request's own callback 0x5059799a ends it, D) is not waited and gives 0, the AE settled (I). With --af native also FCS_IP's request to EXP_MOVIE for another pattern of the phase pixels (0x5090cfca, which waits at 0x505539b6), answered the same way",
  "S-FCSREQ": "(--take native; docs/hle-gaps/4.1.md 4.1.29, docs/hle-gaps/4.4.md 4.4.19) the AF library's requests to its two CPU 0 tasks, which the lab does not run: FCS_MOVIE (queue FCS_MOVIE_EXEC 0x1c, its loop 0x5090b27c) and FCS_IP (queue FCS_IP_EXEC 0xa3, its loop 0x50952a34). The AF library runs in its caller's task (TAKE_FOCUS's) and posts {reply queue, token, command, the AF context 0xa33b0090} to them (FCS_MOVIE: 0x508c3063 at 0x508c30b0, reply queue FCS_MOVIE_POST 0x1d; FCS_IP: 0x50954bee, reply queue FCS_IP_POST 0xa4). The posts are not made. For a command that runs one AF (0x1100 S-AF, 0x1200 C-AF, 0x1b00 the starry sky AF, 0x1800 the preset focus, which TAKE_FOCUS's RELEASE_READY_START 0x300 starts by the focus mode) the lab gives, after the step and in the order of FCS_MOVIE's handler, the AF's result: a record {u16 status, u8 3, u16 0, u32 0, the library's area} to the library's report entry 0x50988b36, natively, which tells TAKE_FOCUS at once (0x509ad97d: the AF state in its context's +47, the event 0x04040024 in focus or 0x04040025 not, TAKE_MAIN's result relay); then the library's end 0x509889e1 with the request's end callback (0x509af065: TAKE_MAIN's end relay), unless the abort flag stands (D). The C-AF's first AF (0x1200) is one of these; the command after it, 0x1202, in which FCS_IP follows the subject, gives its end and its reply when the library stops it, at S2 before the picture or at the S1 release (one of its four stop flags, D), and no result before (I: the camera's reports again as it follows). Then, for every command, the reply each task sends, {u16 status, token, parameter} to word 0 (FCS_MOVIE 0x5090b2ec..0x5090b3d7 through 0x50988896; FCS_IP 0x50966f4e -> 0x50954c06 -> 0x506ea985; D), with status 0 (I: the command done). The AF's status is I: 0 where S-SCENE's live view has something to focus on under the AF point, else 9984 (the preset focus always 0, D), and so is its time, within S1's step. What the tasks do before that (the AF scan, phase detection on CPU 1, the lens's drive) is not done, so a picture's maker note has 0 where it would hold their measurements (FCS's log and blocks, docs/hle-gaps/4.3.md 4.3.94). Seen (X): 0x1700 to both at the through start (TAKE_FOCUS's LV_START), 0x1100 to FCS_MOVIE_EXEC at S1 after it (RELEASE_READY_START's AF request, 0x509ae67b -> 0x508bf76d). Until 2026-12-24 S-FCSRESULT gave the result and the end past the library, with S-AFRESULT's publish. With --af native FCS_IP itself takes 0x1200, 0x1202, 0x1600 and 0x1700 (H-FCSTASKS) and this stands for FCS_MOVIE and for FCS_IP's other commands; FCS_IP's own command 0 to FCS_MOVIE as an AF starts (0x508c007b) names no reply queue and gets no reply (0x5090b3bd)",
  "H-TAKEMOV": "(--take native, E143, E146 and E147; addresses E143's; docs/hle-gaps/4.1.md 4.1.29) TAKE_MOV natively: its init 0x506e41fe (USTART2's stage 2_d at 0x501e8f74, before TAKE_MAIN's) and its task (task 0x70, the tid word 0x60042e06, entry 0x506e4326) started with act_tsk as the stage starts it (0x501e8f9c) after H-TAKEMAIN; it waits on its flag (0x6004309a) for bit 1 (0x506e458b) and bit 2 (0x503a7bd1: the function TAKE_FUNC hands it through 0x503a7bb8). TAKE_FUNC's through stop at the return to playback hands it 0x503a42ce (the movie detection's ends) and waits on its own flag for bit 0x200, which that function sets (X)",
  "S-THRREADY": "(--take native, E143, E146 and E147; addresses E143's; docs/hle-gaps/4.1.md 4.1.31) TAKE_FUNC_CP's wait on its flag (0x600431a0) for bit 0x400000 in command 85 (a live-view mode update from TAKE_FUNC 29, e.g. the mode dial's change; 0x5039c812..0x5039c828) while TAKE's through image runs. The bit's one setter 0x5039f1bb is called by the deferred call 0x506ddec0 (at 0x506ddf22, when (0x62a3f392) is 1, (0x62a40fa6) is 1 and the guard (0x62a415bf) is 0, which it then sets at 0x506ddf2b; D), posted through 0x500503d4 by 0x506ddb3a / 0x506ddb0a, callbacks TAKE_FUNC's through builder registers (0x506da07a, 0x506da222), which the through request's frame path would reach (I: the chain from cam.c request 7's slots is not read). The lab runs no frame of that request (its history word 0x62a4164c stays 0, X). Where TAKE_FUNC_CP is about to wait, the through request is open, the history word is 0 and the guard is 0, the stand-in calls the setter natively after the step and stores the guard 1 as 0x506ddf2b does; the setter's other conditions are the deferred call's ((0x62a3f392) read 1, X). TAKE_FUNC waits on the same flag and bit in its through start (0x506d8927, where its argument's byte and its context's +232 read 1: a power-on in movie mode, docs/hle-gaps/4.1.md 4.1.41) and in command 80's live-view mode update (0x5039c828 again, while its context's bit 0x100000 is clear: REC's prepare at the dial's P, docs/hle-gaps/4.3.md 4.3.63), answered the same way. Mutant thrready-cp-only: REC at P stays in MOV_READY. Mutant no-thrready: TAKE_FUNC_CP 85 never replies, and a power-on in movie mode stays on the power-on screen",
  "H-TAKENBINIT": "(--take probe and native, E143, E146 and E147; addresses E143's) TAKE's neighbour tasks TAKE_EXPOSE (task 103) and TAKE_POWER_MANAGER (task 131) natively, started after H-TAKEINIT as USTART2's stage 0x501e8e84 starts them: TAKE_EXPOSE's module init 0x50591220 (its call at 0x501e90bd) natively, then act_tsk of both (0x501e90d8, 0x501e936b); TAKE_POWER_MANAGER's init (0x502ce4d4) is TAKE_FUNC's init's second call, which H-TAKEINIT runs. Their queues (TAKE_EXPOSE 0x5b, TAKE_POWER_MANAGER_EXEC 0xd7, TAKE_POWER_MANAGER_POST 0xd8) leave S-TAKEREQ: TAKE_FUNC's synchronous request to TAKE_EXPOSE (0x502ce86d) runs natively and TAKE_EXPOSE replies on TAKE_FUNC_IMDFUNC itself; what they post to a queue the probe does not know throws. TAKE_EXPOSE's AE result writer 0x50596187 is observed: it does not run in the lab's scenarios, so S-EXPOSE is unchanged (src/lab/take.mjs; docs/hle-gaps/4.1.md 4.1.6)",
  "S-TAKEUSF": "(--take probe and native, E143, E146 and E147; addresses E143's) the dust filter's gate-on API (0x50064a69, 'USF GATE CONTROL') from TAKE's tasks: TAKE_FUNC_CP's start asks it with its record {callback 0x502cdc97, 0} and waits on flag TAKE_FUNC_CP bit 1, which that callback's deferred count sets; the API drives the filter through the timer block at 0x9b880000, which the lab does not model. The stand-in records the call and after the step calls the record's callback natively with the status 0 and the record, as the filter's completion does (0x50064d40..0x50064d5b). The filter does not run (src/lab/take.mjs; docs/hle-gaps/4.1.md 4.1.4)",
  "H-STBINIT": "(--take probe and native, E143, E146 and E147; addresses E143's) the strobe's tasks natively, after H-TAKEMAIN: STB_HANDLER_PROC (task 139, entry 0x501bb24a) and STB_EXTERNAL (task 101, 0x501b7465) started with act_tsk as USTART2's stage 0x501e8e84 starts them (0x501e8fbd, 0x501e8ff3; STB_CHARGE, which it starts between them, is H-STBCHARGE's, at the play bring-up). STB_EXTERNAL's queue 0x57 leaves S-TAKEREQ: it answers TAKE_FUNC_CP's start's commands 1 and 4 (tokens 4 and 8) itself, over the hot shoe's channel (S-HOTSHOE), and its replies are recorded. A request it takes with a reply queue makes the step run lab time in 10 ms slices until it has replied, at most 1 s (more stops the session), as its requester's wait lets the camera's time run: with nothing on the shoe its own timers make the reply 1 + 64 + 20 ms after command 1 (D; X: 85.4 ms). STB_HANDLER_PROC runs the functions the strobe's timer handlers queue, among them the end of a channel-11 transfer (src/lab/take.mjs; docs/hle-gaps/4.12.md 4.12.1)",
  "H-STBSEQ": "(--take native with the session's take_still, the default since 4.1.33 round 3; E143, and E146 and E147 by the port's map since 4.1.35; docs/hle-gaps/4.1.md 4.1.33) STB_SEQ's module init (0x501c169d, USTART2's call at 0x501e901b) natively after H-STBINIT, then STB_SEQ (task 102, the tid word 0x60042df2, entry 0x501c15c8) started with act_tsk as USTART2's stage starts it (0x501e9029); its queue STB_SEQ (0x58) then goes natively. The init writes the mechanism unit's +0x02c (0x5010a019(4) -> 0x5010e2cb, d0 & 7) between the mechanism's reference-counted power-on and power-off, and opens the strobe's trigger unit at 0x9b800000 (S-STBUNIT), writes its +0x024 = 1, the X contact's enable, and closes it (src/dev/mec.mjs). Checked: the two registers read 4 and 1 after it and STB_SEQ waits; StlRdy2's command 1 (token 45) is STB_SEQ's own, its reply TAKE_MAIN's (src/lab/take.mjs)",
  "S-RECPREPRO": "(--take native, a series on TAKE_MAIN's high-speed states; docs/hle-gaps/4.3.md 4.3.73) REC_PREPRO_STLNML's answer to the pre-process request TAKE's record sequencer makes for each frame (0x503c0d61 -> 0x5053a473, mode 0x2001): the request fills a slot of REC's packet ring (0xa3323328) and sets REC_MAIN_CPU2's flag (the word 0x6004365a), and CPU 2, whose task the lab does not run, would work on the frame, write the result at the packet's +208 and hand the slot to REC_MAIN, which calls the packet's callback with it (0x50539736..0x5053976d, D). After the step the stand-in reads the slot as REC_MAIN does (0x5054e61b, 0x5054e855 natively) and calls the callback 0x503c0fbf with the result 0, which posts TAKE_MAIN's mailbox token 71; without it (the mutant no-recprepro) no frame of the series is replied to. A request REC refuses, or a slot with another callback or status, throws. What the pre-process measures of the frame is not made. A handheld High Res Shot's frames get the same answer (docs/hle-gaps/4.3.md 4.3.104)",
  "S-STLCAP": "(--take native with take_still; E143, E146 and E147; docs/hle-gaps/4.1.md 4.1.33, 4.1.35) TAKE_MAIN's StlRdy2 still request to the camera driver (cam.c request 7 from 0x503b8462): accepted (0); after the step its event-0x100 slot 0x503b8471 natively with the bit 0x10 (token 87, after 0x503a5166(1, 1) and 0x5039b88d() where 0x62a4af9c is 0) and the bit 0x100 (token 23, after 0x503b2c44(1) where 0x62a4af72 is not 1 and 0x62a4b0c4 is 0), then its completion 0x503b84ce (token 22 with the status 0), as cam.c's notifier 0x50155e66 calls a slot and the driver a completion (D). The one before Live ND's dark frames (0x503ab492) has no slot: the completion alone (4.3.108). The front end's capture events themselves, their order and their times are not modelled (I: the lab's order) HsContRdy's still request 7 for a series' next frame (0x503b9197: its slot 0x503b91a6 with the bits in its mask, 0x100 -> token 23, 0x10 -> token 87, and its completion 0x503b923a -> token 43) is answered the same way (docs/hle-gaps/4.3.md 4.3.73, 4.3.74). High Res Shot's next frame asks the same (its packet's type 4; docs/hle-gaps/4.3.md 4.3.75). With S-ISMCU (opt-in) the lens driver's event 32 comes first, which that sequence's aperture drive raises (E143 0x506ee09e, 0x502a9fc1; D) and BC's command 7 waits for; its time in the sequence and its value, 0, are I (docs/hle-gaps/4.7.md 4.7.61)",
  "S-TAKEBC": "(--take native with take_still; E143, E146 and E147; docs/hle-gaps/4.1.md 4.1.33, 4.1.35) BC's API 0x5013e7be from TAKE_MAIN with command 7 (StlRdy2's record 0x62a4b274 with the completion 0x503b994e, sent at 0x503b2c32): not run, as BC's driver (0x50145f7b) was never started in the lab and has no IS controller to talk to; after the step the completion with the status 0 and the record, as BC's completion 0x5013ebee calls it (0x5013efcb..0x5013efda, D), which posts token 55 and clears StlRdy2's pending bit 0x20000 (0x503b69da). What BC's completion writes into the command's parameter first (0x5013ec34..) is not written (I). BC's other commands, and command 7 from other tasks, run natively Since round 2 (4.1.33) also StlTake's BC_EXEC command 2's driver completion: BC's command-2 handler (0x5014009f -> 0x501400bc) hands BC's driver the parameter's word 0, StlTake's 0x503b2ce8 (mailbox token 59, no argument read), called after S-TAKEREQ's reply (I: when BC's driver ends it); a command 2 without a parameter, HsContTake's in a High Res Shot on a tripod, has no completion (0x501400c7, D; docs/hle-gaps/4.3.md 4.3.93). BC's API command 23 from the capture's slot (0x503b2d26; no parameter, its status goes to token 60) is completed with the status 0 too, as the slot returns (docs/hle-gaps/4.7.md 4.7.58): the lab has no IS controller, natively BC's driver reads its pin 169 low and gives 0x8221, and the camera shows a body IS fault, S-IS Auto in orange, for the rest of the session (X). Command 10 from the capture's slot runs natively: BC's driver, never started, is in state 0, not 4, logs 0x2d000403 and completes it with status 0 (X). A burst's frame end asks command 50 (0x506ddefb), completed the same way, its figures not computed (4.3.72). With the through image's frames (S-THRSRC: --lv-frames auto, the default, while subject detection is on with S-SCENE's live view, or on) command 54, a through frame's (0x506dd058; no completion), is taken with status 0 as well: natively it ends as 23 does, in the body IS fault, from the first frame on (X, the mutant bc54-native; docs/hle-gaps/4.2.md 4.2.21). With S-ISMCU (opt-in, src/lab/ismcu.mjs) commands 7 and 23 run in BC's driver on the controller's model and only 50 is answered here (docs/hle-gaps/4.7.md 4.7.61)",
  "S-DARKSUB": "(take_still; E143, E146 and E147; docs/hle-gaps/4.3.md 4.3.76) a shot with a dark frame (long-exposure noise reduction: B by default, a long time of M or S): the image library's job that takes the dark frame off the exposure (0x5049076d, a program of the pipeline block 0x9c200000 with a unit at +0x2900 of its own, X), at its one call in TAKE_MAIN (0x503bdd9c, from StlTake's 0x503b7e61): not run, status 0; the values its caller copies from the request on 0 stay 0, as the request is zeroed when it is built. S-SCENE's picture has no dark noise to take off (I). Not where the lab has made both of the job's Bayer frames, which then runs (A-IMGRAW-2): Live ND's, a still of a scene with hot pixels (A-HOTPIX-1; 4.3.108), and any still below ISO 200, where the job multiplies what it leaves by 269 / 256 (0x504e94da, D; 4.3.120); below ISO 200 is by the sensitivity the capture is asked with, also where the scene's exposure is set by hand. What is left to this stand-in: stills from ISO 200 on, every still without hot pixels where the lab cannot make the shot's levels (OM_EMU_REC_WB=off, or a body whose forms S-RAWFRAME or H-RECWB does not find), which so lacks the gain below ISO 200, LIVE TIME, LIVE COMP and the eight subtractions of a High Res Shot on a tripod (0x503ba4a3). A High Res Shot below ISO 200 so lacks the gain, and so do a multiple exposure's frames, whose Bayer frames the lab makes after the job (S-RAWSCENE). In LIVE TIME and LIVE COMP the job's output is another buffer than its source, so there the source is copied to it, with its four black levels (E143's request, +254 to +286; docs/hle-gaps/4.3.md 4.3.107). The dark frame itself is S-TAKEPIC's: as long as the exposure (D, the running time TAKE_MAIN counts down, 0x503b295e), LIVE COMP's as long as one frame (I), with the shutter closed. After LIVE TIME's dark frame (4.3.86) E146 and E147 make one more pass of the picture, with 1.25 MB of the camera's own flash (0x418c0000), below the .BIN's data blocks: not read, status 0; only the driver's request takes the buffer (D)",
  "S-THRFRAME": "(--take native with take_still, E143, E146 and E147; docs/hle-gaps/4.6.md 4.6.29) what the first frame of TAKE's through image does for TAKE between two pictures of a mechanical sequential or an AE bracket: the lab's through request runs no frame (S-TAKECAM), so where a TAKE task is about to read one of three bytes that still reads as before that frame, the stand-in does after the step what the frame does. Shown (TAKE_MAIN's ContWait, its read 0x503a5140): 0x62a415b8, which the through builder sets (0x506da1dd, 0x506da25d), is cleared as the frame callback 0x506daed0 does at 0x506daf60. Seen (TAKE_FUNC 84's wait for its flag's bit 4 at 0x5039ed25): TAKE_MOV's setter 0x5039ef66 natively, then its byte 0x62a48609 set (0x506e4745..0x506e476d). Idle (TAKE_FUNC 83 behind its through stop, 0x503a7bee): one of TAKE_MOV's five frame records taken and given back natively (0x506e4ea8, 0x506e4ef7), which sets 0x62a48608. The first two only while the through request is open. The frame's other work is not done, and when it comes is the lab's (I). The mutants no-thrframe-shown, -seen and -idle leave one out: the series stops there with no error",
  "S-THRSRC": "(--take native with --lv-frames auto, the default, while subject detection is on with S-SCENE's live view, or on; E143, E146 and E147; docs/hle-gaps/4.2.md 4.2.18, 4.2.21, 4.4.md 4.4.24) the camera driver's side of TAKE's through image: request 7 of TAKE_FUNC's through start (0x506defa2) gets its frames, one each 1/60 s of lab time and at most one a tick of the application's (a movie's with --mvr native at their due times between two ticks too), while it is open. For each the frame's record goes into the blocks of the events 0xb00, 0x500 and 0x600 (code 0, no settings, 60 a second, its id and the next one's) and the request's own slots are called as the driver's notifier calls them, with one bit each and in interrupt context (from a task mvr's 0x5045c551 is refused: -25, X): bit 1 of the four events, then 0xb00's 0x10 and 0x10000 (the next frame's announcement) and bit 2 of the stages TAKE took. TAKE's frame sequencer (0x506deee3..0x506e0363), TAKE_MOV's callbacks, its take job and the announcement's request to BC run natively, so TAKE_FUNC_CP's through frame bit is set at 0x506ddf22 and S-THRREADY is not used, nor are S-THRFRAME's shown and idle. The live view's frames have a still's drive mode with the mode dial at Movie too (X), so TAKE_MOV's offers to MDET say 480 rows there, which S-TAKEMDET changes. With --mvr native too (4.2.23) the begin and the take job's post of each frame reach MVR_MAIN on CPU 2, a movie's frames come at the movie's own rate with their settings (A-THRSRC-3), and a recording's go on to MVR_MOVIE: neither H-MVRFRAME nor S-MOVFRAMES makes one, but for a recording that MVR_MAIN does not take (E147's REC at P), whose count is S-MOVFRAMES'. S-THRFRAME's seen stays: mvr answers the take job 0x9d15 (X), so TAKE_MOV does not count the frame as the first. No picture reaches the display from it. The mutants thrsrc-no-announce and thrsrc-no-d00 leave out the announcement and the event 0xd00",
  "S-LVLOCKON": "(--take native with --lv-frames auto, while subject detection is on, or on; E143, E146 and E147; docs/hle-gaps/4.4.md 4.4.23) mvr's part of the tracking frame: its display stage for the live view (0x5045d252), which does not run with S-THRSRC's frames, copies the place, size and state TAKE_MOV had from LAF (0x506dae4f, into the frame's record) and posts them to CPU 3's DISP_FRAME (UP_LOCKON 0x50025764) where the record says so (D). The lab makes the stage's two calls (0x5043498a, 0x5045215e) for each frame's record once the frame's end has settled; DISP_FRAME draws the frame and removes it natively. The mutant no-lockon leaves it out (take.mjs lock_on)",
  "A-THRSRC-1": "(S-THRSRC, I) the order of the events within a frame and their times: all of a frame's events come at one lab time, those of its end once the tasks its start woke have run; the driver's own order and spacing are not read. That bit 1 of all four comes before the first bit 2 is what the sequencer needs (D: 0x506df5ea, 0x506dffee). The frame's record says the ordinary live view (code 0) at 60 a second in every mode, the movie's standby and recording too, where the driver's own code is not known (?); with --mvr native a movie's says what A-THRSRC-3 has",
  "A-THRSRC-3": "(S-THRSRC with --mvr native; E143, E146 and E147; docs/hle-gaps/4.2.md 4.2.23; src/lab/mvrec.mjs movie_frame) what a movie frame's record says, in the movie's standby and while recording. On the camera the exposure program chooses the front end's drive code and TAKE gives the frame its settings; in the lab the movie's program does not run. The code and the rate are those of that program's own table (0x50569e76, D; docs/hle-gaps/4.8.md 4.8.62) for the settings as they are: the movie mode, the codec, the picture mode and the size; the rate is the movie module's rate code for the mode, or the recorded rate where it has one, and 60 in the high speed's standby. The settings have the movie flag at +89, the codec at +92 and, at +75, +76 and +91, the values TAKE_MOV itself takes for a frame without settings, the rest 0 (I). A frame comes each 1/rate of a second of lab time, where a slice of lab time stops for it (play.mjs elapse_to). Those the lab is late with, up to a second (a settle that waits for the display lasts some frames, X), are made up 1 ms apart, and while recording one for which TAKE_MOV has no place yet is given again, 20 times at most. So a recording has the frames of its length but for its start (the first one 27 to 111 ms after REC, X), though their spacing is the lab's; at the recording's start none is owed. A recording at the size code 3 is refused at its first frame, and with --mvr avm one in H.265 too (mvrec.mjs recordable)",
  "A-THRSRC-2": "(S-THRSRC) the frame carries no data: the RAW's and the two grids' memory is not written, nor are the results the driver leaves in the blocks (on E143 +192..+335 of the 0x500 and 0x600 blocks), which read as they were, 0 at P and at Movie (X). So what TAKE gives the AF library and TAKE_EXPOSE from them is that of a black frame, and nothing may be concluded from it",
  "S-HOTSHOE": "(--take probe and native, E143, E146 and E147; addresses E143's) the hot shoe's serial channel with nothing on the shoe (src/lab/shoe.mjs): PER_SIO channel 11, controller index 6 (registers 0x98580000..0x985800a0, allowed in the lab stub, which keeps what is written), mode 0 at 20833 per second, served at mode 0's transfer and receive starts (0x5005dc2c, 0x5005df40) for that index. PER_SIO's channel map is set first by its own setter (H-SIOMAP, as on the TG-5s) if nothing set it; PER_SIO's channel API, its configuration and close, the completions and the strobe's code run natively. A transfer's bytes go nowhere and it ends at the MN's next idle point (A-HOTSHOE-1) in interrupt context through the index's transmit completion, as mode 0's transmit handler ends it (0x5005ea80..0x5005ea99); a receive is kept, nothing arrives (A-HOTSHOE-2), and the index's close drops it. A polled transfer, an index of kind 1 and a second receive while one is kept stop the session. On the camera the index's interrupts (IRQs 205, 206, 207) are attached by the driver's init 0x5005d5c7, which the lab does not run, on CPU 0 (the board configuration's byte for index 6, D), the strobe's CPU, where the lab ends the transfer too. With a flash put on by the input the transfer goes to it (S-SHOEFLASH)",
  "A-HOTSHOE-1": "(--take probe and native, E143, E146 and E147; addresses E143's) a transfer on the hot shoe's channel takes no line time: it ends at the MN's next idle point (at 20833 per second a byte with a start and a stop bit takes 0.48 ms, I); every wait the strobe makes after a transfer is longer (1, 6, 20, 50 ms, D), so the order of events is the same",
  "A-HOTSHOE-2": "(--take probe and native, E143, E146 and E147; addresses E143's) without the flash input nothing is on the hot shoe and nothing reaches channel 11's receiver: a receive never ends and its first-byte event never fires. What the camera's receive line presents with an empty shoe (its pull, a break) is ?; the firmware itself reads 20 ms with no first byte after its ID exchange [0x55, 0x82] as no flash (D) and polls the shoe again about every 250 ms (D, X)",
  "S-STBUNIT": "(E143, E146 and E147 with TAKE's tasks native; docs/hle-gaps/4.7.md 4.7.74; addresses E143's) the strobe's trigger unit at 0x9b800000 (src/dev/stbunit.mjs), which times the shoe's X contact, the sync terminal and a wireless commander's optical trains. Its registers, IRQ 10 and its callbacks are the firmware's (D 0x501b3a61..0x501b4497). A light the driver starts itself ends by the unit's own time; one armed on the X contact, a curtain or the row counter is refused by name, because nothing in the lab gives those edges. In a picture nothing arms it: that is the camera driver's part (0x50154483), which S-TAKECAM and S-STBCAM stand in for",
  "A-STBUNIT-1": "(with S-STBUNIT, I) what the unit does with its registers: a light begins +0x01c after its start's edge and ends +0x020 and the output's width after its end's, for one pulse the same edge; its end sets status bit 4 for the built-in tube and the shoe and bit 8 for the terminal (the executor waits for two ends when the terminal goes with another, 0x501b125a, D; which bit is whose is not known); a train ends after its gaps and pulses and clears its start bit. The tick is two periods of clock 105 (D 0x501b4431), 12 MHz with the clock words the lab has (X)",
  "S-SHOEFLASH": "(E143, E146 and E147 with TAKE's tasks native; off until the input asks: {type: 'flash'}, the session tokens flash:on, flash:off and flash:KEY=VALUE) a flash on the hot shoe, invented (src/lab/shoeflash.mjs; docs/hle-gaps/4.7.md 4.7.66). It answers STB_EXTERNAL's requests by the firmware's own rules for their lengths, sums and bits (D): the status 0x82, the capabilities 0x86, the waits 0x88, the names 0xd6 to 0xd8, the mode set 0x87, the charge 0x08 of a flash the camera charges, the light commands 0x02, 0x03, 0x04 and 0xe0, and the power-off 0x7f; with the input's form new also the status 0x8d, the mode set 0x0b and, in place of 0x03, the main light 0x0a; with form relative also the guide values' limits 0x8a to 0x8c and, in place of 0x03, the main light 0x09 (A-SHOEFLASH-3). Any other request, a wrong sum or another length stops the session. A reply arrives at the next idle point after its request's end through the index's first-byte event and receive completion, as mode 0's receive handler delivers it (0x5005ed8a). Its light is A-FLASHLIGHT, and the frames the camera meters it with are S-STBCAM. The trigger unit that would close its contact (S-STBUNIT) is not reached by a picture: the camera driver that arms it does not run",
  "A-SHOEFLASH-1": "(with S-SHOEFLASH) what the flash says of itself is invented: id 4, the code (20, which names no product), all five modes (or the input's caps), light commands accepted in the manual modes (unless the input says not), a warning or a closed state only where the input asks for it, guide values 24 to 80 (super FP to 60) in eighths of an EV (I: the unit), 10 ms from a light command to ready, no lamp, no wireless, its names 0, firmware 0x1000 and serial number 1. It is in the mode of its switch while the camera's mode set allows that (byte 5: ttl, auto and manual; byte 8 where it is the whole set of allowed modes), else in the mode of byte 8 or in ttl or manual as byte 5 allows, and reports it in its next status; that a real one does so is I. The mode set 0x87 does not say at once that super FP or multi alone is left out (byte 8 is property 54674's mode, 0x501b9cd7): such a flash stays in its mode until the set just before a picture, one in fp-ttl for good. What a real flash answers is ?: no capture of a shoe's data line was at hand",
  "A-SHOEFLASH-3": "(with S-SHOEFLASH, the input's form new or relative; docs/hle-gaps/4.7.md 4.7.74) the numbers of the two other forms are invented as A-SHOEFLASH-1's are. New: generation 5, the bit for the new light commands, the four bytes more of its status 0 (the second is the time of a radio link: none). Relative: kind 1, the pre-flashes at 40 and 24 eighths of an EV as the camera gives an old flash of the same limits, the main light from 24 to 80 around each, the same for red-eye and for the wireless groups. How the camera words each light is its own (0x501b7074..0x501b71a8, D); that a flash gives a light as it is worded is I: after a pre-flash relative to it in both forms; without one a part of 1/1, or to the new form a guide value. I too: a relative flash says ttl in its status in manual as well, without which the camera does not stay in manual (X)",
  "A-SHOEFLASH-2": "(with S-SHOEFLASH) the flash takes no time: a reply has no line time (as A-HOTSHOE-1), so its first-byte event and its completion come together, and a flash the camera charges reports a full charge at the first status after the charge is switched on and keeps it, also after a main light command",
  "A-FLASHLIGHT": "(with S-SHOEFLASH, docs/hle-gaps/4.7.md 4.7.68; the lab's own arithmetic) the flash's light in S-SCENE's picture and in S-STBCAM's frames. The light command's guide value (eighths of an EV) is taken as APEX has it, Av + Dv at ISO 100, so 80 is a guide number of 32 m; a layer at d metres gets GN^2 (ISO / 100) / (N d)^2 of mid-grey, the inverse square law, added to the ambient light and without a moving layer's smear. The flash covers the whole frame evenly, has the colour of the scene's light, gives what was asked for (below its own minimum too) and all of it at any shutter time, in super FP too; it fires at the start of the exposure whatever the curtain, so of the frames that Live ND, Live GND, LIVE TIME and LIVE COMP put together the first has it; the frames of a bracket, of Focus Stacking and of a High Res Shot have it where a light command came for each. The live view does not show it. A picture takes the last main light command before its exposure",
  "S-STBCAM": "(E143, E146 and E147 with TAKE's tasks native; docs/hle-gaps/4.7.md 4.7.68) the camera driver's frames for the flash's metering: request 7 of STB_SEQ (E143 0x501aef5f), two of the ambient light and one for each pre-flash. Each is accepted; after the step its event-0x100 slot is called with its bit, its brightness is written into the buffer it names, and its completion is called with status 0. The firmware's own metering (0x501aacee, 0x501ad899, 0x501abf94) then makes the main flash's guide value. The frames take no lab time. Another form of the request, or a pre-flash without a light command over the shoe, stops the session. The mutant no-stbcam leaves the request to the driver as before: the wait for the frame then runs out after 1000 ms (error logs 0x23000112, 0x24000111) and the main flash is at full power",
  "A-STBCAM-1": "(with S-STBCAM) a metering frame's brightness is S-SCENE's light in the frame's 18 x 18 cells at the exposure the request names, with A-FLASHLIGHT for a pre-flash: the metering's target, 627 of 4095, for mid-grey, held at 4095, no noise. The cells' size is the firmware's own; that the frame is binned 3 x 3 (90 x 68 pixels a cell against the still read-out's 272 x 204) and lies in the frame's middle is I",
  "S-MDETDL": "(--cpu3 stand-in, or a body without CPU 3 in the lab; with CPU 3 native, the default on E143, E146 and E147, H-CPU3MDET runs them on core 3) CPU 3's MDET tasks natively on the lab CPU: MDET_DL_REQ and MDET_DL_LDL (the MDET poster's return path serves ring [3][0] at once, S-CPU3: MDET's function in interrupt context), and MDET_E_SEND_CPU3 and MDET_CALC_MAIN_CPU3 when S-CPU3 serves one of LAF's event setters (the eleven 0x508017b4 names, which set MDET_E_SEND's flag 0x3007; it forwards each event to MDET_CALC_MAIN's queue 0x3005); each task whose flag has a bit it waits for, or whose queue a message, runs a turn of its body on a harness stack until it waits with nothing there; CPU 3's flags 0x3003..0x3007 and the queue 0x3005 are kept by the lab (OlyEvSt, iOlyEvSt, OlyEvWt, OlyEvCl and OlyQeWr, OlyQeRd on their ids, uITRON's semantics, the queue's 16-byte messages in order, waits without limit only); the offer's wait for the engine takes the deferred call's IRQ 53 (the driver's start), runs the lab clock to S-DML's completion and delivers IRQ 285, whose callback sets the flag; the post-processing, the subject records and LAF run natively, LAF writing MDET's frame table and posting UP_FACE after each offer; those posts wait for the call's return, where S-CPU3 serves them with one turn of DISP_FRAME, which draws the subject frames from that table. CPU 3's MDET code runs with the core register (0x8050) at 0, so the firmware's own tests for core 3 post to ring [3][0] what CPU 3 would call directly (the EMS2 clear 0x508251d2), which S-CPU3 serves after the turn (I). LAF's PDT and TRC sides run with the core register at 3, as their queues require: MDET_PDT_CPU3 and MDET_TRC_CPU3 (flags 0x300a's and 0x300b's words 0x600436dc / 0x600436e2, kept by the lab too) take a turn when their dispatch (0x50841edd, 0x508486c6), served by S-CPU3 in interrupt context, sets their flag; the deferred calls their drivers' interfaces post on CPU 3 (the opens, closes and starts) run after the turn through CPU 3's IRQ 53 handler, and a post from CPU 3 through any ring is an error. A turn's wait on the flag 0x300f (mdet_laf_stop_trc_pdt's, for TRC's and PDT's ends at LAF's end; its word 0x600436e8 kept by the lab too) serves CPU 3's ring at once, the dispatched tasks' turns running nested on a second harness stack, one level. No lab session posts a LAF event of its own: LAF's chase cycle needs take_mov's LAF parameters and chase requests, which follow TAKE_MOV's frame events (docs/om1-subject-spec.md 5.8, 5.9)",
  "S-LEARNDATA": "(a host without the items: a browser that did not keep them of the .BIN, or runs with dml=scene, or node with neither the user's unpacked block nor the .BIN) the learning data's copy: learning_data_load's read of the kind's item of group 0x800f (9,383,936 bytes) to its destination is answered with the reader's record {address, size} and nothing is copied (S-DML reads no weights; --dml net, which does, is refused there). Elsewhere the resource reader runs natively and S-RESNAND puts the item on the bus; other groups run natively (mdet.mjs; docs/hle-gaps/4.3.md 4.3.99)",
  "H-FCSAF": "(E143, at MDET's first request: S-TAKEMDET) three steps of the AF library's init (0x508bede6, which the boot chain calls at 0x501e9533 and the lab does not run) natively, in its order: 0x509748d7 (the AF target record's rebuild flag), 0x508c70c0 (the per-point table and the AF target record 0xa33b015c, built from the camera's AF target settings, objects 0x88b2, 0x84d1, 0x1dd1, 0x9a41, 0x1df1, 0x1e01) and 0x5099cbd9 (the info record whose pointer 0xa33d951c CPU 3's FCS call 0x508c00a3 writes and LAF reads; it was 0, so that call wrote and read low memory). LAF's AF area is then the AF target's cells in the 39 x 27 grid (the default centre 3 x 3 target: x 279..361, y 196..284 in MDET's 640 x 480 frame). The init's other steps log errors in the lab and do not run; a later change of the AF target is followed on --take native alone, where the AF's start runs the AF library's settings step 0x508c388f (X) (mdet.mjs; docs/om1-subject-spec.md 5.7)",
  "H-MDETINIT": "(E143, at MDET's first request: S-TAKEMDET, after H-FCSAF) the boot chain's MDET steps after the DML driver's (0x501e9720..0x501e9733, which the lab does not run) natively, in its order: MDET's message queues (mdet_util_q_init 0x50855239, two queue records copied from ROM; without them PDT's and TRC's dispatches log errors), the PDT driver's init (0x507f9c18: IRQ 279 attached on CPU 3 with handler 0x507f9b4d, the unit opened and closed) and the TRC driver's (0x507fbdd9: IRQ 278, 0x507fbd0e); MDET's logger init 0x5080445f, the step's first part, does not run (mdet.mjs; docs/om1-subject-spec.md 5.8)",
  "S-PDT": "the PDT / TRC unit (src/dev/pdt.mjs, board pdt): its registers as storage (the common page's resets and LLF tables, each engine's control words, parameters and results; any other address a bus error), a start of either engine (+0x2018 / +0x3018 bit 0) refused while the unit or the engine is held in reset, keeping the parameter image written since the last start (the debug API's pdt op), the start bit then reading 0 (I: TRC's open writes the word back), setting the result registers from the lab's words (S-TRCRESULT's with --lv-frames on, or with --lv-frames auto, the default, while subject detection is on with S-SCENE's live view, where LAF's chase cycle starts TRC, for C-AF + TR or subject detection; no other flow does; else 0) and completing after 2 ms of lab time (A-PDT-1) with status bit 0 (write 1 to clear) and IRQ 279 (PDT) or 278 (TRC), delivered by the lab through CPU 3's handler; neither engine's computation runs (docs/om1-subject-spec.md 5.8)",
  "S-TRCRESULT": "(with S-PDT and the frames of --lv-frames auto or on; E143, E146 and E147; docs/hle-gaps/4.4.md 4.4.23) what the colour tracker TRC finds for LAF's tracking (C-AF + TR, and subject detection's), in the formats LAF's readers have (D): the subject of S-SCENE that was under the window when the tracking began, else the place itself, with the colours, their counts, the place, the count and the weight of the particles, and the particles' memory. Without a scene the ground is followed: it stands still. The mutant no-trcresult leaves the results 0: LAF then trusts none of TRC's places and goes by EMS1's motion alone (src/lab/trcsrc.mjs)",
  "A-TRCRESULT-1": "(S-TRCRESULT, I) what no scene gives: a subject is of one colour and the ground of another; a quarter of the 4096 particles are like the subject's in the like-colour pass and all are on it after the relocation; they fill the subject's box, cut to LAF's 60 x 60 pixels. The tracker never takes another subject of the same colour, nor loses one by its speed",
  "S-EMSMOTION": "(with S-EMS1 and the frames of --lv-frames auto or on; E143, E146 and E147; docs/hle-gaps/4.4.md 4.4.23) the motion EMS1 measures for LAF's areas (its channels 1 and on), written to each area's summary as the engine's DMA would: how far S-SCENE's subject under the middle of the area's pattern moved between the run's two images, in the engine's reduced pixels, or the distrust bit where the subject has gone or left the search range. The blocks' own records stay 0. With 0 everywhere LAF takes the subject to stand still, whatever TRC found (X): the mutant no-emsmotion (src/lab/emssrc.mjs)",
  "A-EMSMOTION-1": "(S-EMSMOTION, I) which of an area's registers hold the block counts and sizes, the reduction and the image's size (their values are LAF's own, X); and that the ground stands still: a pan of the scene's view is not measured",
  "S-EMS1": "the EMS1 engine of the camera front end (src/dev/ems1.mjs, board ems1): its registers as storage (the state, start, control and channel words, the common parameters, the five area channels' registers of the driver's table 0x602a3820, the power words, the clock tables, the four look-up tables, which read back what was written; any other address a bus error), the status write 1 to clear, a start (+0x008 with a channel's run bit 5k + 4, while the state word is 0) keeping the parameter image written since the last start (the debug API's ems1 op) and completing after 1 ms of lab time (A-EMS1-1) with each run channel's status bit and IRQ 276; the result RAMs read the lab's words (none) or 0; a run by blocks waits for its block trigger and is taken only where the lab says what it leaves (S-HANDVEC); any other block trigger is taken for the blocks of a running channel, whose completion stands for theirs, and refused for any other block; nothing is written to memory but the summaries of LAF's areas (S-EMSMOTION): the engine's computation (its motion, statistics and correlation outputs by DMA) does not run. TAKE_MOV makes its jobs with --lv-frames on, for C-AF + TR and subject detection, and with --lv-frames auto, the default, for the latter alone (docs/om1-subject-spec.md 2.4, 5.9; docs/hle-gaps/4.2.md 4.2.21); a handheld High Res Shot makes them too (docs/hle-gaps/4.3.md 4.3.104); no other camera flow the lab runs makes one",
  "S-DML": "the DML engine (src/dev/dml.mjs, board dml): its registers as storage, the power words, a start (+0x010 = 1) that keeps the register image written since the last one (the debug API's dml op), zeroes the network's 20 classes of 32 records at (+0x1118) << 4, writes the records the lab gives (on E143, E146 and E147 with S-TAKEMDET: S-SCENE's subjects of the offer's kind, each of them, placed in MDET's 640 x 480 frame through DISP_FRAME's own transform taken back, subject.mjs frames(), as body records of the first class of their group (class 0, a motorcycle's 6) and the parts S-SCENE names at their own boxes in their class of the group, a racer's helmet in the second (part 1; which classes the network has learned: docs/hle-gaps/4.6.md 4.6.42), all with score 0x0e00, mdet.mjs; at HUMAN on E146 and E147 the scene's people whose face the live view shows, a body, a face and two eyes each, docs/hle-gaps/4.6.md 4.6.37; MDET's own combination pairs each part with its body, docs/om1-subject-spec.md 5.6) and completes after 10 ms of lab time (A-DML-1) with status bit 14 (write 1 to clear) and IRQ 285. The network does not run, except with --dml net, and with --dml auto for a picture of the user's own in which no subject is marked: there the records are what the subject network in the user's firmware finds in the live view's picture (src/dev/dmlnet.mjs, src/lab/mdetnet.mjs, A-DMLNET-1 to 4), one to two seconds of the computer's time for each picture and kind",
  "S-LENS": "(unless the lens runs natively: the default on E143, E146, E147, E144, E148 and E118, S-LENSMCU, OM_EMU_LENS=stand-in for S-LENS there; on E139, E134, E137, E142, E140 and E125 with OM_EMU_LENS=native, docs/model-survey.md finding 220) a lens locked on the mount (the lens lock pin switch LLPSW 0x121c released in the idle image), the session's lens model (src/lab/lenses.mjs, OM_EMU_LENS_MODEL or the page's lens_model: the M.Zuiko 12-40mm F2.8 PRO by default, or another of its Micro Four Thirds lenses): lens 0's attach and data-valid flags (0xa32d4b9a, 0xa32d4b98) are 1 and its record (0xa32caa8c -> the driver's static 0xa3193780) is filled through the driver's current copies and its own commits 0x502ac838 / 0x502acb96, the zoom entries at +1164; the field layout is the record dump's (0x50118662, 0x50118ab7, 0x50118d20), the values I (the 12-40's 12-40 mm, F2.8-F22 as APEX x 256 761 / 2283; a variable-aperture zoom's widest aperture per zoom step, measured or estimated between measured focal lengths); the driver's derived apertures and focal lengths run natively, the focal length again at each zoom step S-SCENE's focal length moves to, and for a variable-aperture zoom all of them with that step's aperture wide open and zoom entry, so the exposure plan opens no wider than the lens there; the lens-ready byte 0xa32d4b94 is 1 (0x50127ba2 answers 1, not 0x21, which DISP_FRAME requires, I); where it is asked for on E143, E146 and E147, the driver's lock halfword 0xa32caac0 is 1 too, as its power-on path 0x502c0934 leaves it (0x50127ba2 then answers 0, on which S1 focuses), and the native TAKE route's LENS_EXEC camera-on and camera-off (commands 1, 4 and 2, 3) get LENS_MAIN's reply {0, token, buffer} (0x502a5e8f), any other command an error; under control camapp 3 the lock halfword is 1 on the older bodies with a lens mount too (fact lens_lock: E144 0x62061366, whose power-on path writes it at 0x5020aa14 and whose lens state 0x500ec822 then answers 0, X; docs/model-survey.md finding 188), else left 0; set before the application starts",
  "S-ZOOMNO": "(E129 and E132, the TG-5) the built-in lens's zoom number byte (fact lens.focal's zoom.word) is 1, the wide end, as the lens module's variable init (zoom.init, which the boot's lens init calls, D) stores it first; the init itself is not run, as it goes on to divide by a rate the lab leaves 0 (X). The focal length getter the EXIF set calls then runs natively at a capture and the picture's record carries its 4.5 mm (docs/model-survey.md finding 158); S-ZOOMDRV writes the zoom's later steps there. Set before the application starts",
  "S-ANIMATION": "the end of a GUI animation: in SS_MENU_LV/ID_ST_ANIMATION, which a press of right on the shooting screen enters on E118, E120, E122 and the other bodies of docs/hle-gaps/4.4.md 4.4.11, the lab posts EVT_END_ANIMATION (0x9ac9, its number in the body's event-name table: src/fw/facts.mjs animationEnd) through GESetEvent, which the firmware's EFFECT tasks do where the lab runs them (H-EFFECTSTART) and nothing else does here (docs/hle-gaps/4.1.md 4.1.50, docs/hle-gaps/4.3.md 4.3.124)",
  "S-EXPOSE": "the brightness the exposure plan follows: an AE result record with the scene's BV = (EV100 - 5) x 256 (S-SCENE's scene, else its default EV 12) as each of its BVs (spot, ESP with and without faces, centre-weighted, average, the inner and outer zones) and no face, in place of the one EXP's evaluation makes (S-METER runs that one), given to the firmware's own writer (E143 0x50596187; src/fw/facts.mjs aeResult), which TAKE_EXPOSE's callback calls and which sets the eleven objects 0xc12a, 0xc0ba, 0xc57a, 0xc0ca, 0xc2ea, 0xc2da, 0xc2ca, 0xc4ba, 0xcdca, 0xcdda and 0xcdb1 (docs/hle-gaps/4.3.md 4.3.88; until 2026-12-24 the lab set the first, second and fourth itself, as it does still where a body's facts have no writer); the zoom step nearest its focal length; take_expose_calculate 0x50597e82 runs natively, once the application has started on the shooting screen (else, as on --take native, where the GUI reaches it only after TAKE's power-on through start, at the first pump that finds it there: docs/hle-gaps/4.1.md 4.1.32; the mutant no-exposeshoot keeps the start's call alone) and after each input on the shooting screen (on the screens over the live view where a setting is made the application runs it itself as the value changes, and the lab takes that plan over, running it only for a change of the scene or the lens: docs/hle-gaps/4.2.md 4.2.13; the mutant no-exposeset keeps the plan until the shooting screen); its plan (0x62a919dc +6 Tv, +10 Sv, +14 Av) is the shutter, aperture and ISO the screen shows and, in S-SCENE's auto, the live view's and the captures' exposure. At iAUTO the program is the recognized scene's: the camera's recognition is not run, only its task's first call, natively as the application starts (src/lab/camapp.mjs sceneStart), so the scene stays the one the camera starts from, whose program is P's (D; that the camera would keep it for the scene shown is I). The camera meters the live view continuously (EXP's AE requests, not run: the lab never reaches the through start's request, and posted by hand it stops before the callback, docs/hle-gaps/4.2.md 4.2.2). In BULB and LIVE TIME the plan gives no time (Tv 0x8000): the live view keeps the time that meters the scene (I), as does the lab's picture of a BULB shot, whatever time it was held (LIVE TIME's is its own time's, S-LIVEEXP), and S-TAKEPIC holds the exposure open to TAKE_MAIN's own stop, the camera driver's request 7 of type 2 at S2's release, at most the bulb limit of the exposure record (docs/hle-gaps/4.3.md 4.3.76)",
  "S-AELOOP": "(a session whose light changed between inputs) the live view's AE loop: EXP's (E143 0x5058d6a7) evaluates each frame, and TAKE_EXPOSE's callback (0x5059757f) gives the AE result to the writer and plans again, at most once in 250 ms (0x50597668). It waits on the camera front end's frame events, which the lab does not make, so the lab makes S-EXPOSE's plan again itself after an idle slice or a step, at most once in 250 ms of lab time, where the light changed since the last plan: the scene's EV, or with meter=frame the scene's subject or a layer that moves; not in a release or with a finger down. In a recording, where the callback plans nothing (phase 7, 0x505975d8), the plan and the figures stay and the exposure alone follows (S-AESMOOTH). The event 0x04030020 the callback publishes outside a recording is not. While TAKE_EXPOSE has the AE locked (src/fw/facts.mjs aeLoop: S1 down) the AE result stays as it was, after an input too; the bodies before E143 do not run TAKE_EXPOSE, and S1 itself is the lock there (A-AELOCKOLD). A scene that stands still costs no call (docs/hle-gaps/4.3.md 4.3.110; the mutants no-aeloop and no-aelock)",
  "A-AELOCKOLD": "(the 16 bodies before E143, with every scene and metering; listed once S1 has kept the exposure though the light changed) S1 down locks the AE until it is up, as on E143, E146 and E147, but not while a movie records (I). There TAKE_EXPOSE's own lock word says so; on these bodies TAKE_EXPOSE does not run in the lab. The AEL/AFL setting, which on a camera can leave the AE to the release, and the AEL key are not read (docs/model-survey.md 222; the mutant no-aelock)",
  "S-AESMOOTH": "(E143, E146, E147; a session whose exposure changed) the smoothing of the live view's and a movie's exposure: EXP's loop, which waits on the camera front end's frame events and does not run in the lab, gives each frame the BV its filter (E143 0x5058a892) makes of the metered one. The lab runs the filter natively, with the exposure's context by TAKE_EXPOSE's own filler (0x50596d19) and a record without a face, once for each frame of lab time that passed, and puts the BV in its state as the loop does (0x5058a867). Not while the AE is locked (S1 down, or the AEL function on), as the loop (0x5058deae). A shot has the plan's exposure at once. The first five frames of a started live view, which the loop does not filter, are not told apart (docs/hle-gaps/4.3.md 4.3.116; the mutants no-aesmooth and no-filmae)",
  "A-AESMOOTH-1": "(with S-AESMOOTH) the loop's frames come at 30 a second in the live view, the time EXP itself counts a live view frame as for Live ND (E143 0x505649a6), and at the movie's own rate while one records; how often a camera's sensor is read out for its live view is not known here (I)",
  "A-AESMOOTH-2": "(with S-AESMOOTH) the exposure of a frame on the way is the old plan's and the new one's in the share the filter's BV has gone of its way, in place of the frame's own shutter speed, aperture and gain, which EXP works out from that BV (E143 0x50587af1): the same where the exposure follows the light, and none where it is set by hand (I)",
  "S-METER": "(a scene with meter=frame: scene:meter=frame in a script, the scene input's meter) the AE units' part of the metering (0x9b380000, not in the lab) and EXP's request: the firmware's own metering job (E143 0x5058391c, CPU 2's, run on the lab CPU) makes the AE result from a request the lab fills, and the camera's metering mode decides which of its values is planned. E143, E146 and E147 have one form of the job (src/fw/facts.mjs aeMeter), the other bodies an older one (aeMeterOld), which has its request and its record in static variables: the lab fills those for the call and puts them back. The lab gives it S-SCENE's linear light before exposure and noise (src/lab/scene.mjs sceneLight): 18 x 18 cells over the middle 94 % of the frame, or at movie on E143, E146 and E147 the row of EXP's table that the firmware's own functions pick for the movie mode set (18 x 14 cells of the 16:9 or 17:9 middle, 18 x 18 of the smaller one in the high-speed mode; asked with an exposure packet made by hand: the mode, its resolution and codec), on the older bodies the 18 x 14 cells of the read-out their code has for the movie's resolution (a high-speed movie is metered on the first of them, though its own grid is another), each 256 x log2 of its mean against mid-grey, and the spot, 720 x 720 of 5208 x 3906 pixels in the middle and, where TAKE's own function links it to the AF target or to a place of the user interface, a second one there that the job then takes, as four equal colour sums, both as a frame exposed for the BV last planned would read them and cut at 4095; no optical black, no histogram, no faces, zoom 100 %. It is metered again at the BV the plan took until that stays, at most 8 times. The older job takes no spot sums: its spot is 4 x 4 cells of the grid, in its middle or where TAKE's own function places it on the 12 older bodies that have one (not E120, E129, E132 and E145); the lab gives that function the AF target, read from the AF area's two settings, as a place of the user interface for the call, since the AF task's own answer is not up. Its capture mode is 0, one still frame of 18 rows, or at movie the read-out's, and it is told to smooth nothing. Its assumptions (I): that light at the firmware's target level, 627 of 4095 (644 or 560 of 4095 or 161 of 1023 on the older ones), is the scene's mid-grey, that a movie's read-out of half the width has every second pixel of the sensor, that on the older bodies its cells cover all of the read-out and a 4K movie takes the second one where the choice is not read (E129, E130, E132, E133 and E145), that the Digital Tele-converter changes no grid, that the grid and the unlinked spot lie in the frame's middle at every Image Aspect, that the AF target's 640 x 480 are the whole frame's. It plans when S-EXPOSE and S-AELOOP do, not frame by frame (docs/hle-gaps/4.3.md 4.3.88, 4.3.95; docs/model-survey.md 201, 222). The mutant meter-stillgrid meters a movie on the still's grid, meter-centrespot leaves the spot in the middle",
  "S-OUTDISP": "while the lab's display switch (SWITCH: H-CONNECT 131 with lOutput 7) has the EVF open, the application's getOutputDisplay (0x5104fd44) answers 6 (INTERNAL_EVF), the device H-CONNECT's lOutput 7 stands for; on the TFT it runs natively. Without it the application, told of the GUI's change, answers the TFT (its EVF branch needs a monitor position the lab's switch bits do not give, docs/om1-shutter-spec.md section 7 item 53) and sends 131 with lOutput 2, and the two alternate. The camera decides from the eye sensor, the monitor position and the settings (I). Under control camapp 3 it answers 6 from the start of a SWITCH to the EVF (play.mjs native_switch), the input that with H-EYESTATE starts the firmware's own output change (docs/hle-gaps/4.3a.md 4.3.10). At the monitor's normal position (A-MONPINS-2) with the eye state (H-EYEPIN's or H-EYESTATE's) at the finder (2) the function's own internal EVF branch answers 6 and it runs natively, under every control (docs/hle-gaps/4.7.md 4.7.32, docs/model-survey.md finding 180): listed there only when it answered, i.e. an EVF start before its first switch (not on the ten bodies named below, whose EVF start gives the eye at the finder too), or an EVF with the monitor rotated, or lifted where it tilts, which the function refuses. While the application has fixed the output it runs natively: E118, E120, E122, E125, E130, E134, E137, E139, E140 and E144 fix the TFT at MENU whatever the eye sensor says, so the menu goes to the monitor and the EVF comes back at its close (docs/hle-gaps/4.9.md 4.9.13). While an adjust screen holds the display (getOutputDisplay's three flags) it runs natively, and after a firmware's own output change it goes by the display the user looks at, not the one shown (docs/hle-gaps/4.9.md 4.9.11)",
  "S-OUTDEV": "(--hdmi on, a body where CapIod's singleton, its event 224's constructor and the property setter are placed: E143, E146, E147) the application's change of output device, TRA 588, which S-TRAACK answers at the exec: the part its component would do (CmpCst_Function, CmpSqp_SequencePartsBase: the IO-device capability's event 224 with the request's device), done after the step, the event built by its own constructor and dispatched to CapIod_IODevice natively, as its OXF thread would; CapIod opens the device natively (the HDMI output 8 at the plug), and S-PROP's output-device property follows the value CapIod writes. The components' own steps around it (the through image's bank, their reply to the transaction, the change's notification 494) are not done. Not used under control camapp 3: there the component answers TRA 588 natively and the device opens through it (X)",
  "S-THROUGH": "(with S-SCENE's live view) the application's through-image control OlyHfwOpeShoot::ctrlAutoThrough (0x50abd373; ctrl 0 as the menu opens, 1 as it closes, D from its log) stops and restarts S-SCENE's frames: while stopped the live-view plane shows black (I: what the camera's plane shows while the through image is stopped). At the restart (under control camapp 3 whenever the firmware's through permit is on, docs/hle-gaps/4.2.md 4.2.11), where the channel's IMG1 no longer holds H-REQ's frame (img[0] taken by a request of the application's meanwhile: under control camapp 3 the menu's DISPLAY cmd 28 on the EVF carries an IMG1 entry of address 0, X), H-REQ's TH request is sent again after the step, as MVR_IMG's requests for the running through image would put IMG1 back (I; docs/hle-gaps/4.3.md 4.3.41)",
  "S-SETSAVE": "the settings store's save to flash (0x500421cd, called by the application as the menu closes, return 0x503f01a4) returns 0 without saving, the value of its path for a store that is not dirty: the flash controller (0x98d01800) is not in the lab and persistence is not modelled; a call from anywhere else is an error. A store the firmware saves at once by its own save function (0x5003f5dd: the Wi-Fi settings' reset, the pixel mapping's end on E148) runs natively down to the NAND write 0x5003d9da, as with S-NVRAM, which answers 0 and writes the image to its mirror alone: the values hold for the session and are then lost, which the step's record and the session's stderr say",
  "S-NVRAM": "(a host that keeps the camera's non-volatile state, env.nvram: bin/play.mjs by default, in ~/.om-emu/nvram-<model>.json, --nvram off / OM_EMU_NVRAM=off for a blank camera, OM_EMU_NVRAM=FILE elsewhere; the browser player by default, in OPFS, nvram=0 for a blank camera; on every ported body, at the sites src/fw/facts.mjs nvramStores reads, X; a changed setting is saved as the menu closes on E143, E146, E147, E144, E148, E139 and E134, at the power lever's off on the others, except while a movie is recorded, where their application does not save and the step's record, the session's stderr and the page say that the changes are lost) the settings stores' saves run natively down to the NAND write 0x5003d9da (direct, or posted to the flash task through 0x5003d95c, whose callback runs after it, where the build posts), which writes the image to its mirror and to the host (on E143, E146 and E147 the write runs too, into the two banks the host keeps, A-NVAREA); the next session's registry bootstrap restores M and E from those images ('MlR.', 'ElR.'); the SCPU window's backed-up words (the clock signature 0x00, the B store 0x08..0x3c, which the native power-off saves and the bootstrap restores when its check takes them, 'BlR.', src/lab/menu.mjs B_WORDS) and the sub-CPU's memory S-SCPUDEV keeps (its RTC: the host's local time, read once at the session's start, plus the offset the camera's own clock setting left, advancing with lab time in the session; and its backup registers) come back too, and the window clock starts at that date, so the start shows no date prompt (instead of S-SETSAVE). A session is then a function of that state, that one clock read and its inputs: session.json records both per session (src/lab/nvramdoc.mjs), with the network names, passwords and keys that store E is known to hold masked (src/lab/nvmask.mjs: the joined networks' names and passwords on E134, E139, E143, E144, E146, E147 and E148; the camera's own passphrase on E139, E142, E143, E144, E145, E146, E147 and E148; on E118 to E133, E137 and E140 where they are kept is not known, so a record of those may hold them), and --replay starts from them in memory. A store with no good image in the kept state (nvram.rejected in the status) starts at its defaults, where the banks are kept, and is said; elsewhere it stops the session",
  "H-STOREINIT": "(OM_EMU_SETTINGS_CHAIN=0, or a body whose image holds no settings init chain src/fw/facts.mjs settingsChain reads; elsewhere the chain runs whole, natively, in its place: docs/hle-gaps/4.6.md 4.6.9) the property store's module init (E143 0x503ee2d6, the sixth call of the settings init chain 0x503dae30, which the boot runs between the registry bootstrap and the settings-DB init; the body's read by src/fw/facts.mjs propStore) natively at the store init, between the two: it keeps the data pointers of the mode store's three objects (the banks, the recalled rows, the working copy), which a mode change stages the settings from; the chain's other inits do not run",
  "H-SCPUSTART": "the firmware's PER_SCPU started natively at the store init (act_tsk of its static task, as the boot chain would long before; its entry allowed) with the sub-CPU's model at the far end of its link: the task pulses the reset pin, waits for pin 102, sends 0x85 {2} and takes its reply natively; checked: the task waiting, the gate open, that one frame (docs/hle-gaps/4.7.md 4.7.1)",
  "S-SIO2": "PER_SIO's channel API for the one channel PER_SCPU opens (channel 2 on E143; PER_SIO's registers, init and interrupt handlers are not modelled): open calls the opener's callback, a full-duplex transfer hands its bytes to the sub-CPU's model and writes its answer to the rx buffer, and its end is delivered at the MN's next idle point in interrupt context, the rx callback with the descriptor and then the tx callback, as the driver's interrupt calls them; another channel's calls run natively as before (the EVF panel's channel 0), another kind of transfer on PER_SCPU's stops the session",
  "S-SCPUDEV": "the sub-CPU at the far end of the link (src/lab/scpudev.mjs; docs/om1-scpu-spec.md 3): its ready line (pin 102), message line (the window's port 3, dropped while a message of its own waits for the MN's poll [2, 0x8f], whose reply carries it), SPI slave and command manager from its firmware's code: the 10-byte receive, the power-on gate (only 0x85 and 0x02 before 0x85 {2}; anything else stops the session, as it stops the sub-CPU), replies [length, command, data] padded to 4, long writes and reads in chunks. Its handlers: 0x85 (the reply its handler builds; the gate opens at the release), the date (0x01 sets the RTC and its valid flag, backup register 1, for status 0, clears the flag otherwise; 0x81 answers the RTC, advancing with lab time (from the host's clock at the session's start under S-NVRAM), or 2019-01-01 with status 10501 while the flag is clear), the backup words 0x06 / 0x86 (0 on a blank camera), the port scan 0x88 ({result, not busy}: bit 0 PC13, bit 1 PC5: PC5 low; PC13 high by default, no USB cable (usb_idle out, the default under every camapp on E143 since docs/hle-gaps/4.3.md 4.3.28 and on E146 and E147 since docs/hle-gaps/4.7.md 4.7.23, which UI_IN's own init reads into the producer group, E143's group 4), low with the cable in (usb_idle in); the read enables the scan's report, a later change of PC13 is posted as the message 0x08), the GIO read 0x82 of those two ports, the power manager's 0x12 {5}, answered with the message 0x12 {5}, and, on E143, E146 and E147 (whose sub-CPU images its handler is read from), its 0x14, the notice of its two battery slots (body and PBH: inserted, recommend), a write taken with no answer, the slots' bytes kept as the sub-CPU keeps them (on E143 and E146 a frame that changes an inserted byte while the PBH's is 1 stops the session: what the sub-CPU then does depends on flags of its own that are not modelled; docs/hle-gaps/4.7.md 4.7.6; E147's image does nothing then, 4.7.53), and the battery check's 0x11 {0, 0, kind, 0} for kinds 0..2, answered at once with the message its battery task posts: 0x11 of 57 bytes {0, 0, kind, 1, 0x33, result, a record of 51 bytes}, from S-BATTERY's pack result 0 and the percent in the record, and with none (OM_BATTERY=silent or empty) result 1 and zero bytes, as on the lab board (kinds 3 and 4 and slot 1, the PBH's, stop the session; docs/hle-gaps/4.7.md 4.7.19), on E143 and E146 and on E147, whose sub-CPU image answers it so (its path E143's instruction for instruction; 4.7.45); 0x85's releases set its power state (steady, bkground, pwr_save, standby, hibernation) and, for a power-off, drop its messages, stop the link as the sub-CPU leaves steady (pin 102 low) and stop the session at the next request (the wake is not modelled). Any other command stops the session naming it",
  "H-UIINSCAN": "(a body whose UI_IN has the request, fact scpu.port_scan, and no H-UIININIT: the mutant no-uiininit; on E143, E146 and E147 the module init makes the request itself) UI_IN's module init's port scan (0x5005d36a, not run with the init) natively at play bring-up: the request 0x88 over the link, the reply's bit 0 to group 4's switch 0x0400 through the group-4 producer; checked: one 0x88 frame, not busy, no errlog, group 4 still the idle image (docs/hle-gaps/4.7.md 4.7.1)",
  "A-SCPUDEV-1": "the sub-CPU acts only at the MN's idle points, one action (a level change, or the handling of one event) per step and in zero lab time; a transfer's end is delivered first. The real sub-CPU answers within microseconds while PER_SCPU arms each wait before it blocks, so only the order is modelled",
  "A-LINKPINS-1": "pin 102's GIO interrupt is level-sensitive: type 0 its high level, type 1 its low level; a status bit stays set while its level holds, and a write clears only bits whose level has gone (PER_SCPU's callbacks disable the interrupt first, and the sub-CPU raises and drops the pin back to back, D); with S-ISMCU the IS controller's RDY and RQ (pins 168 and 170, IRQ 131) are taken the same way",
  "S-SCPUBOARD": "(OM_EMU_SCPU=native: the sub-CPU's own firmware on the STM32L4 machine in S-SCPUDEV's place, src/lab/scpum4.mjs) the sub-CPU's board: nothing attached but the MN's link (no battery pack answers on USART1 / USART2, no I2C device acknowledges: the chargers, the PBH IO expander, the USB PD controller; every ADC channel reads 0; LSE present, HSE absent; the hardware-phase straps on their pull-ups, phase 7) and the port scan's inputs PC13 and PC5 at S-SCPUDEV's levels (PC5 low; PC13 high in a session started with no USB cable, usb_idle out, the default of E143, E146 and E147, low with usb_idle in): PC13 low keeps UI_IN's switch 0x0400 at the idle image's state and selects bkground at a power-off, where its pull-up would take the sub-CPU into standby 3 s after reset. What the camera's board answers is ?",
  "A-SCPUM4-1": "(OM_EMU_SCPU=native) the sub-CPU's time runs in step with lab time: before it takes an input of the MN's (a pin, a transfer) it runs up to the lab time of that input, and at the MN's idle points up to the lab's now; each input also opens an answer window of 50 ms of its own time (0.5 s after its power-on or reset) in which it runs on at the idle points while lab time stands still, stopping at each change of its link lines, which reach the MN one per idle point (A-SCPUDEV-1's order); a transfer's bytes pass its SPI2 at the link's clock, eight bit times of its own each, in zero lab time. The windows let it boot and answer while the MN waits on it in zero lab time and stay short of its command manager's 1000-tick monitor",
  "A-SCPUM4-2": "(OM_EMU_SCPU=native) a link line the sub-CPU does not drive (its pin not an output, an open-drain 1, the reset held) reads as S-SCPUDEV's lines while its reset is held: pin 102 low, the message line high; what the board makes of a released pin is ?",
  "A-SCPUM4-3": "(OM_EMU_SCPU=native) MN pin 107 high holds the sub-CPU's NRST low, S-SCPUDEV's polarity: a pin reset of the STM32L4 that keeps its backup domain (the RTC, the backup registers) and its SRAM; the sub-CPU is powered on at the link's start with a blank backup domain (the camera's has run since its battery went in, ?)",
  "S-MOVFRAMES": "(E143, E146, E147; control camapp 3 with the file system native; docs/hle-gaps/4.3.md 4.3.47, 4.3.53; on E146 and E147 the copy, its fields and the sites are the rule movieFrames' reads, their copy 760 bytes with the rate code at +752 and the frames at +756; E147's kind 100 where the mode's +14 word is 0, else (S&Q, 4.3.64) the playback speed its kind function 0x50451069 reads by that word and the rate code (D), the frames then counted at the word's rate, the S&Q set's REC_FRAME_RATE (I), and the word written at the copy's +748; a pair whose kind is not its speed an error; on E143 and E146 (4.3.82) the mode's +14 word, 120 in mode 8, is the recorded rate too, its kind 50 the word 0x5044d5f0 reads, written at the copy's +716 (E146's +748)) TAKE_MOV's take job's frame count in the movie module's copy (0xa32ed128) during a recording. The GUI polls getTime every 200 ms and, from START_SHOOTING_MOVIE to STOP_SHOOTING_MOVIE, shows api_movie's recorded time, which the movie time query takes from the copy as its +724 over the frame rate its +720 names (4.3.46, D, X). On the camera the copy is the set-up of the take job TAKE_MOV runs for each live-view frame the image pipeline's sequencer delivers to the callbacks of TAKE_MOV's live-view record (0x506da817 posts the job and sets TAKE_MOV's flag bit 1, 0x506e43fe; 0x506daeb6 updates the movie module's request), and the request's +28, which becomes +724, counts the frames from the first job with the movie module's recording byte set, 1 a job unless the request's +8, the kind, is 100, and at 100 a quotient of the rate's and the frame record's parameters, at least 1 (0x5044e808, 0x5044c310; D). Neither the sequencer's frames nor the movie module's recording run in the lab, so the copy stayed at 0 and the counter at 00:00. From api_movie's start (its post of TAKE_FUNC 30) to its stop (its post of TAKE_FUNC 31) the stand-in writes, whenever the copy is read (its one reader, 0x5045c4bb), +720 the movie module's rate code for its mode (the rate getter 0x5044d53e's reads) and +724 the frames at that rate in the lab time since the start, and after the stop the count at the stop; a new recording counts from 0 again, as the request's reset does (0x5042e03b, D). Its assumptions: that frames are counted from the start's post of TAKE_FUNC 30 to the stop's post of TAKE_FUNC 31 (I: on the camera from the first frame with the recording byte set, after the movie start's work, to the last), the frames counted adding up to the movie's rate per second at its kind 100 (I: the request's increment at kind 100 is a quotient of the rate's and the sequencer's frame record's parameters, not read; kind 100 read as normal speed, the lab's modes 1, 2, 3, 4 and 7, X; at another kind one a take job, so the recorded rate's per second, I), and that the copy's other fields (+711, +712, +718) do not matter for the time shown (X: the control of 4.3.46 wrote +720 and +724 alone). A mode the getter does not read, a rate code the query does not convert, or a kind that is not its rates' speed (other than 100 with no recorded rate, or not 100 times the rate played over the rate recorded) is an error (FirmwareError). The recording's time code runs with it (4.3.82): on the camera the movie file's frame function counts the frames into the raw count 0xa32ec7bc, one a frame and at 50p and 60p one per two (0x50449d09), and each frame turns the count into the time code the display reads. Its frames do not come here, so the stand-in calls the movie module's own functions: 0x5044efa6 at the start (the count the setting's or, in Free Run, the clock's time code), 0x5044eee3 with the frames counted so far written as the raw count wherever that has moved, at the end of a slice of lab time (drop frame is the firmware's), and 0x5044f02b with the last frame's count at the stop, which keeps the next one in the setting 884 (Rec Run). Assumed (I): the end's argument is the last frame's count, as the frame's descriptor carries it. At a recorded rate above the bound the rule movieTimecode reads (0 on E143 and E146, 60 on E147) the camera keeps the count at 0 and none of the three is called here; the mutant no-movtimecode leaves them out. The mutant no-movframes (a test's control) leaves the copy at 0. What it stands for (docs/hle-gaps/4.3.md 4.3.51, D, X): the through request 7's event slots (0x500, 0x600, 0xb00, 0xd00), whose bit 1 (but 0xd00's) reaches TAKE_MOV's record's +12 and bit 2 its +4 through the wrapper record 0x62a416d4, are never called while recording (cam.c's notifier 0x50155e66 does not run: S-TAKECAM accepts the request with no frame); with two 0x500 frames called by hand the take job and the set-up run natively and the copy gets +720, but +724 stays 0 (with --lv-frames on and --mvr native, for which --lv-frames auto, the default, gives none, they do come, the movie module counts them and runs the time code itself, and the stand-in writes neither, 4.2.23) because the frame record's +8 (the descriptor whose +89 gives TAKE_MOV's movie record +352) is 0, and the count also needs the movie module's recording byte, whose setters are MVR's (0x50460dc7, MVR_MOVIE's states) and do not run (TAKE_FUNC 30's MOV_COMMAND 16 is S-TAKEREQ's). So three producers stand behind it, not one",
  "S-MOVZOOM": "(E143, E146, E147; control camapp 3 with the file system native) in the movie mode, the enlarged live view: TAKE_FUNC, told of the area the frames are to show, sets a byte and waits for it to be 0, looking each millisecond without a limit (E143 0x503a7c3c, D; the byte and the wait are the rule movieZoom's reads on E146 and E147). On the camera the end of TAKE_MOV's take job clears it once a frame has the new area (0x506e4835, D). The lab runs no take job, so the stand-in clears the byte a sixtieth of a second after the wait began (I: a live-view frame), and the application goes on. What the frames themselves show is not this stand-in's",
  "S-MOVAFRUN": "(E146, E147; control camapp 3 with the file system native) AF-ON in the movie mode: TAKE_FOCUS waits without a limit for the end of a run of the subject's AF on a frame, a bit of its flag (the rule objectAfWait's reads, src/fw/facts-rec.mjs, D). On the camera that AF runs on the live view's frames and sets the bit after each. The lab does not run it, so the stand-in sets the bit a sixtieth of a second after the wait began (I: a live-view frame), and AF-ON goes on to the lab's AF as on E143, which has no such wait. What the subject's AF finds is not this stand-in's",
  "S-MOVLEFT": "(every ported body: E143, E146, E147 with S-MOVFRAMES, the others at the end here; docs/hle-gaps/4.3.md 4.3.65, 4.3.77, 4.3.82; on E146 and E147 the recording byte's offset, the callback, its record and the words are the rule movieLeft's reads) the movie's time left going down while recording. The GUI's countdown draws the movie module's remain words (0xa32ed404, 0xa32ed408). Each poll's DCF remain computes them from the card's free space and stores them only while the recording byte in the movie module's copy (+711) is 0 (0x50448d73, D); while recording the movie module takes 1 off both each second: in the lab's modes in the audio record's once-a-second callback 0x50431c01 (its store 0x50431c2d), which the audio driver calls each time one second's samples are in (0x50aad4d4, D), and where the audio record's mode byte 0xa32e22ac is 3 (a kind other than 100, a speed, or the request's +10 at 106) in the movie file's step (0x5045a933, D), one at each whole second of the clip's frames, and there only at a recorded rate up to a bound the rule reads (0 on E143 and E146, 60 on E147: 0x5045a81b); at a higher one, mode 8's 120, neither writer takes one: the movie time query takes the recorded clip's seconds off the second word itself (0x5045af01, D). Neither MVR, which sets the recording byte (0x5044be0f) and starts the audio record (0x50431262), nor a sound input runs in the lab, so each poll stored the standby's value and the countdown stayed (X). From S-MOVFRAMES' start to its stop the stand-in writes the copy's +711 as 3, the value MVR's recording start sets (D), when the copy is read (with --mvr native or avm only once MVR_MAIN has MVR_MOVIE started: before that the recorder's own query of the time left would find the byte set and give the recording up, 4.8.md 4.8.62), and calls 0x50431c01 natively at each whole second of lab time since the start, or, at E147's S&Q rates up to 60, at each whole second of the clip's frames in the file step's place (whose take is the callback's own code, the rule compares them), and in mode 8 not at all; the store, the display event it publishes and the GUI's redraw are the firmware's. After the stop +711 is 0 again and the next poll computes from the card, on which S-MOVFILE's file takes less than a camera's would, so the time left returns to about the standby's (X). Its assumptions (I): that the audio record starts with S-MOVFRAMES' count, that the request's +10 is not 106 (which would give the other writer; who writes it is not read), and that no second is taken once a word is 0 (0x50431c01 does not test for it; on the camera the movie module ends the recording by then, in the lab it runs on with [00:00]). On the other ported bodies, with the file system native, the movie module keeps the recorded time itself (fact movie_second; E144's addresses, D): the movie time query reads a word in 1/600 s (0xa269ad90), to which the audio record's once-a-second callback (0x5031308e) adds 600, taking 1 off the time left beside it, and which one function puts to 0 (0x503249a9). Neither runs in the lab, so the recording screen's counter stood at REC 00:00 (X). From S-RELSEQ's START_SHOOTING_MOVIE to its STOP_SHOOTING_MOVIE the stand-in puts the word to 0, sets the recording byte (0xa269ad70), which holds the poll's store of the time left back, to the recorder's value for a running movie, 3 or 2 by body (E144 0x503387d5, E118 0x50547e14; D), and at the end to 0, as the recorder does, and calls the callback natively at each whole second of lab time. Its assumption (I): that the audio record starts with S-RELSEQ's recording. The recording's time code runs with it on the eleven of them that show one (fact movie_second_timecode, docs/model-survey.md finding 203; not E129, E130, E132, E133, E145): as in S-MOVFRAMES (4.3.82), the movie module's own functions, begin (0x50327b3f), update (0x50327a4b) with the pictures counted so far written as the raw count, and end (0x50327bda) with the last picture's count, the pictures counted by lab time at the movie mode's rate (fact movie_second_rate); a slow or quick movie gets none. The mutant no-movtimecode leaves them out. After the stop the time left these bodies draw is the card's again, less S-MOVFILE's file (at 1740 s, 29 minutes, on six of them while the card holds more, X). The mutant no-movleft (a test's control) leaves both alone, on the other bodies no-movframes too",
  "S-MOVFILE": "(E143, E146, E147 with S-MOVFRAMES, the 16 older bodies at the end here; docs/hle-gaps/4.3.md 4.3.81; on E146 and E147 the recorder's sites and words are the rule movieFile's reads) a movie recording's .MOV file on the card. On the camera the AVM movie recorder opens it at the start (its path callback 0x5052daec), writes the encoders' streams into it, and at the stop registers it in the DCF database (0x5052d417); neither the encoders nor the recorder's tasks run in the lab, so no file was written, the next still took the movie's number and the time left did not fall (X). After S-MOVFRAMES' stop, once the stop's own code has returned, the stand-in makes the recorder's steps: its opening natively (0x5052ef51: the next DCF number's fnode and the path DCIM/100OMSYS/P1010001.MOV), on the card the movie's slot setting names; the bytes through the file module's own fopen, fwrite and fclose; then the completion's: the fnode's cluster and size filled from the file natively (0x50876993), its kind 4 and its registration (code 51). The DCF's next number, the card's free space and the time left follow. A recording of fewer frames than the recorder keeps (63 at 59.94 a second, by its table at 0x5052d47a; D) leaves no file, as on the camera. The file's content is the lab's, not the camera's (src/lab/movfile.mjs): a QuickTime file with S-MOVFRAMES' frame count at the mode's rate and size, cut down to whole chunks of about half a second (4.8.59, I: Movie Edit takes no other), the sound the bytes the audio port's RX received from the start to the stop (A-AUDIO-2: silence, or S-SOUNDIN's tone); outside Movie the lab starts RX for a plugged-in headphone alone (the recorder's own input is the AVM recorder's, which does not run), and for the time RX does not run the sound is silence, or S-SOUNDIN's tone (4.5.8); the time code the raw count the movie module's own start gave the first frame (S-MOVFRAMES; 0 at a recorded rate without one), and a vendor atom of the type and size the body's playback parser reads (0x5052b859, D; movieVendor), with a model name of the body's own type code (camera state 25937, S0095 on E143), which Movie Edit asks for (4.8.59), and om-emu and the body's code behind it and, where the play module runs, the Huffman tables its thumbnail parse asks for (A-JPEGDHT-1): PLAY shows the file's movie view by H-MOVPSTART's player (X), and the form is the one the check of the menu's Play Movie takes too (4.8.54), which plays it to its end (X, 4.8.57). Its assumptions (I): the file is named, stamped and written at the stop, not at the start; the card and the size are the settings' at the stop; a card too full for it gets no file, where a camera would have ended the recording and kept what it had; no recording is split in two files, and one past the file's 32-bit sizes (4 GiB: 6.2 h of sound at 48 kHz and 16 bits) gets none; a slow or quick movie has no sound track. Its picture is A-MOVPIC. On the 16 bodies of the fact movie_second (docs/model-survey.md finding 203; E144's addresses, D) the recording is S-RELSEQ's and the same steps are those of the body's own recorder (fact movie_second_file): the opening (0x503e747f, which takes the file's index as an argument), the fill (0x5066c315), the kind 4 and the registration (0x503e6ae1). Their recorder has no least length: any recording of a whole picture leaves a file (0x503e88da drops only one with nothing but its header). The pictures are counted by lab time at the movie mode's rate; these bodies run no audio driver in the lab, so once a sound input came the sound is its source over the whole recording, in the format the body's movie module asks the recorder for (48 kHz and 16 bits, or 96 kHz and 24 bits where the body has it and MODE_AUDIO_QUALITY says so), with the recording level's gain (S-SOUNDIN, A-SOUNDIN-3); before that, with MODE_MOVIE_RECORD_SOUND off, or on a body where the rule movieSound does not find the path, it is silence (docs/model-survey.md finding 205). Assumed there (I): the time code of a movie on E129, E130, E132, E133 and E145, which show none, starts at 0. A slow or quick movie gets no file there: its rates are not read. PLAY there lists the movies with the pictures and plays them (S-MOVPLAY), without their sound. The mutant no-movfile (a test's control) writes none. The file's dates are 32 bits of seconds since 1904, which wrap on 2040-02-06 (I: what a camera writes for a later clock is not known); S-MOVPLAY reads one from before 1970 in a file with the vendor's data as a date after it",
  "A-MOVPIC": "(with S-MOVFILE) the picture in the lab's movie file: S-SCENE's frame at the recording's start, black without the live view, and where the light or the exposure changed since (S-AESMOOTH) the frame as it was at the time of each picture below: an H.264 intra picture in the lab's own coder (src/lab/h264enc.mjs: Intra_16x16 and CAVLC, quantiser 22, coarser for a picture past 2 MB and in a long movie) at the mode's size every half second, and between them pictures that repeat it. The lab models no video encoder: the file shows no motion, a change of the light in steps, and its size (of the test chart 0.23 MB a second at 1920 x 1080 and 0.32 at 3840 x 2160, 192 KB of it the sound; more of a detailed picture) is not a camera's, so the time left does not fall by the time recorded. A movie whose intra pictures pass 1 GiB at the coarsest quantiser, 50 (noise at 3840 x 2160 for more than ten minutes), has one only every one or two seconds: Movie Edit's trim (H-MOVESTART) may leave a damaged file of it or none",
  "S-LONGTIMER": "the system timer module's long timers (1000 ms and more, set through api_system.c 0x5041fd71 (class 0) / 0x5041fd0d (class 1) by the HLS timer service): when one is due in lab time the module's event of its class and number is published, 0x03010000 | number or 0x03000000 | number, as the module would (not with the option sleep on on E143, E146 and E147, where the module's task runs: H-TTIMER)",
  "H-AWAKE": "(the option sleep off, the default) the camera stays awake: the event of its own sleep timer (0x03000001, MODE_SLEEP, a minute on a blank camera) or power-off timer (0x03000000) is withheld when S-LONGTIMER finds it due, so a session left alone keeps running; listed once one was. With the option sleep on the camera sleeps as its firmware does (E143, E146, E147: H-TTIMER, H-SLEEP; E144, E148: S-STANDBY)",
  "S-WIFIMNGR": "(control camapp 3: E143, E146 and E147, by src/fw/facts.mjs wifiManager; docs/hle-gaps/4.10.md 4.10.7; camapp 1: below) the wireless manager WIFI_MNGR, a CPU 1 task the lab does not run, for the camera application's Bluetooth requests (Wireless Shutter Setting > Start Pairing, Device Connection's setup): its ready byte is set where wifi_mngr_start waits for it, and a Bluetooth start is answered through the application's own callback as BLE_HDLR does when the module's start fails: result -102, blebridge's answer without a Bluetooth controller, after its 50 tries 100 ms apart; the setup's is reported on at once, as BLE_HDLR does before it asks the module, and the start of Wi-Fi that follows comes up (A-WIFIAP). A stop of Wi-Fi is answered at once, one of the Bluetooth after the module's answer to its start. The application then ends the screen itself. Assumed: the A53 runs and its Bluetooth controller is missing. On E145 to E148 the random generator that the Wi-Fi password and the Bluetooth passcode are made with is set up at the first Bluetooth start, by the firmware's function, as the manager's own start does. Any other command of the manager stops the session by name. Under control camapp 1 and 2 (E137 to E148, by src/fw/facts-rec.mjs bluetoothEnds; docs/hle-gaps/4.10.md 4.10.12) S-TRAACK answers the application's connectBle and disconnectBle, and the stand-in posts the event by which the HLS component ends them, the pairing's start after the same 5 s, the start of Device Connection's setup as on at once, and a stop at once or after the module's answer to a start; the setup's Wi-Fi goes to the manager as above (docs/hle-gaps/4.10.md 4.10.17; E137 to E142 included). A start of another kind and one that waits for its end (the power-off with a paired phone) stop the session by name",
  "A-WIFIAP": "(with S-WIFIMNGR) the camera's Wi-Fi comes up when Device Connection's setup starts it: the manager's callback of kind 0 with result 0 (event 0x41c0001), at once, as its access point's start does when it succeeds (0x517eb458). So the page with the QR code stays until MENU, and no phone ever connects. What the camera's own radio takes for it is not known (docs/hle-gaps/4.10.md 4.10.17)",
  "S-QRPAGE": "(control camapp 1 and 2, E137 to E148; docs/hle-gaps/4.10.md 4.10.17) the page with the QR code of Device Connection's setup: the GUI draws its texts and asks the shooting component, which does not run, for the picture and the code under them. The lab makes the code with the firmware's own functions (the SSID, the password, the Bluetooth name and the passcode, their text, its modules: src/fw/facts-ui.mjs pairingCode) and paints it in the plane of the live view, in the middle of the request's rectangle at the firmware's module size. Assumed: the picture behind it, white between a black bar above and a dark one below as on E143, where the native component draws it; the other bodies' ROM pictures are in blocks the lab does not read. The code is of the lab's own serial number: no camera answers to it",
  "S-BOOTDONE": "the HLS components' boot completion: the camera base (Cab_CameraBase) and the still-shooting category wait in their state 3 for event 415, which the application's HighLevel init sends as TRA 415 through the transaction exec (X), and S-TRAACK answers at the exec; S-BOOTDONE dispatches 415 to each waiting there, and 420 (the shooting mode) to the camera base waiting in its state 11, so the shoot mode, the category and Cmp_ShootingComponent are created and run on the OXF main thread (HIGHLEVEL_MAIN, started by S-CAMAPP). The component's sub-CPU status read (0x5012b8b7) returns 0. Not installed under control camapp 3, where the transaction path runs natively and the application's own TRA 415 and the mode change's 420 bring the camera base to its state 13 and the category to its state 11 (X)",
  "S-HISTWAIT": "(control camapp 3 on a body whose VSC model has no histogram unit: the E118 family; docs/model-survey.md finding 192) the VSC histogram's end in DISPLAY cmd 15's wait: nothing ends a run that was started, and the command waits up to 50 ms for the flag that only the histogram's done callback sets. The wait runs to its timeout: the lab clock moves 50 ms and it returns E_TMOUT, which the command does not read (D). On the camera the histogram ends first (I)",
  "S-HISTEND": "(control camapp 3) the VSC histogram's end in DISPLAY cmd 15's wait: the shooting component starts the VSC's histogram on the TFT channel (0x501e14a4: INTEN1 bit 8, HIST1 = 1; X), a run every 50 ms, each ended by the VSC model (A-VSCHIST-1), its interrupt taken natively and its done callback (0x501d71e1) run by task 16 (X). DISPLAY cmd 15 (0x501d709f), which the menu sends inside a display run, waits up to 50 ms for the flag only that callback sets (D); in a display run lab time stands still, so the lab clock runs a frame at a time to the run's end (at most two frames) and the wait then runs natively and returns E_OK (X). The camera's DISPLAY task waits the same time for the same end (I)",
  "A-VSCHIST-1": "(control camapp 3) a run of the VSC's histogram unit, started by a write of HIST1 bit 0 (D: 0x501e14a4 writes HIST1 = 1 for every run), measures the frame that begins at the channel's next boundary and ends at the boundary after it, where INTST1 bit 8 is set and, with INTEN1 bit 8, raises the channel's IRQ; a run is one-shot. The firmware waits for the run's registers to latch before it starts one (0x501d6e17..a2, D), so a whole latched frame is the earliest the run can cover (I); the unit's real time per run is not known (?), and the lab's pace depends on it (a run every 50 ms of lab time, X). The run's bins are counted at that end, from the bank latched for the frame and the source plane's rows as memory holds them then (A-VSCHIST-4)",
  "A-VSCHIST-2": "(control camapp 3) a run of the VSC's histogram unit whose source plane (the IMG plane HIST2[17:16] names: the set-up 0x501e127f stores there the index of the IMG plane whose DMA address is the request's, else 0, and the live start passes no address, so the field is 0, IMG1, D) had its DMAEN bit clear in the bank latched for the frame it measured has no source, and its bins read 0. Here the firmware discards what it read: the written DMAEN bit 5 (IMG1) clear and HIST2[17:16] 0 at the read (the firmware's test, 0x501e1462, also takes 3, which the set-up does not write, D; the model refuses it), after which 0x501d70e6 overwrites the bins with 0 and puts 64 in bin 5 (0x501d712d..0x501d7154, D), so the value read does not matter. What the unit gives without a source is ? (A-VSCHIST-5 where the firmware keeps it)",
  "A-VSCHIST-3": "(control camapp 3) the VSC histogram unit's registers HIST1, HISTAREA1-3, HIST2 and HIST3, written in the forms of their only writers (the set-up 0x501e127f, 0x501e1488 and the start 0x501e14a4; no other store names their addresses and no call of the generic writer 0x501e2ce6 passes their indices, D), leave the TFT's composite unchanged (src/dev/vsccompose.mjs histForm; A13 otherwise refuses them, FEATURE_UNOBSERVED): the unit is a measurement the CPU reads back (the bins at +0x4000, 0x501e150e) and the histogram the camera shows is drawn by CPU 2's OSD_DRAW_CPU2 into a GUI layer from them (D, X: docs/hle-gaps/4.6.md 4.6.2); that the unit adds nothing to the output is I (a photo of the panel with a run on settles it). Forms: HIST1 0 or 1; HIST2 bit 20 with the bin count's code, the clip and scale bits, a source plane 0..2 and the component [25:24] (0x501e1488's field: 0 from the live start, the playback kind - 1 = 0..3 from 0x501d6fd8, D), bits 12 and 31..26 clear; HIST3 any; HISTAREA1 / HISTAREA2 a non-empty area inside the window; HISTAREA3 HISTAREA2's y. Any other value stays FEATURE_UNOBSERVED (docs/hle-gaps/4.2.md 4.2.4)",
  "H-C3DSTART": "(E143, E146, E147) the task C3D, which answers the GUI's requests for the wheels, dials and lines the K3000 GPU draws, is started with act_tsk at the first request instead of at the boot, and runs natively from then on: which kinds it takes, the wait of a START while a drawing is on, the replies it holds until a picture is finished, its state words and the drawn buffer's address the GUI asks for are the firmware's (src/lab/c3dtask.mjs; docs/hle-gaps/4.2.md 4.2.19). A session that asks for no such drawing does not start it",
  "S-C3DEXE": "(E143, E146, E147) the work C3D hands to CPU 1 is done in the lab at the send: the GPU's set-up and its end (C3D_EXE) at once, a drawing into START's two buffers in turn, the first one first (D), and C3D_UPDATE's message to C3D that the picture is finished, with the buffer's address. The camera's GPU takes a time the lab does not have (src/lab/c3dtask.mjs; docs/hle-gaps/4.2.md 4.2.19)",
  "S-C3DDRAW": "(E143, E146, E147) the picture the GUI asks the graphics processor for is drawn by a small painter of the lab's in the GPU's place: Color Creator's and Partial Color's wheels, Live GND's line and E147's Profile Select (the colour profile's twelve-cornered figure, the monochrome filters' wheel), each with its markers, at the places C3D_EXE's drawings compute and with the firmware's own sprites, read from its resources (D; src/lab/c3ddraw.mjs). How the GPU smooths an edge (a line's by its distance, the figure's by 4 x 4 samples a pixel), the line's width where the firmware sets none (1, OpenVG's default), the figure's corners (OpenVG's default joins) and that the buffer's first row is the top one are I (docs/hle-gaps/4.2.md 4.2.19, 4.2.28)",
  "S-C3DREQ": "a drawing the GUI asked the graphics processor for is missing. On E143, E146 and E147: one the lab has no drawing of (E147's PROFILE_SELECT on HDMI, whose places go by the output's format; the kinds these bodies take are S-C3DDRAW's else), or whose sprites the host's NAND extract lacks; its buffer is cleared, as every drawing of the firmware begins with (D), because the still pipe uses the same memory (src/lab/c3dtask.mjs). There too the ART selection's, which the firmware's C3D refuses: no drawing is missing, but the GUI shows its plane, so its buffers are cleared at the START (what they hold on the camera is not known). On the older bodies: every drawing but the Color Creator's wheel, which is S-C3D's, among others those of the mode dial's ART, SCN, ADV and Movie selections; S-MODACK answers C3D_CMD_START, UPDATE and END, in five commands a kind or the same three (docs/hle-gaps/4.2.md 4.2.17), and the buffers are cleared at a START and then not written (I that the drawing begins so there too; src/lab/c3d.mjs). The plane the GUI shows it on (IMG2, on the older bodies IMG3 too) is then transparent, so the picture and the GUI's own layers show without the drawing. The setting and its values are the firmware's (docs/hle-gaps/4.2.md 4.2.14, 4.2.19)",
  "A-EVFFIELDS-1": "(control camapp 3) the EVF's two-field scan, which EVF Frame Rate High (MODE_FRAME_RATE_LIVEVIEW 1) opens the panel in (the frame-rate setter's two-field branch: SYNC1 bit 24 clear, SYNC2 and SYNC4 the fields' lines, every area's y and height halved, AREA3 the second field's first line; D, X): each field is taken to show every other row of the picture the progressive scan shows, the first field the even rows, so the lab's frame is the two woven, one picture as with Normal (I: the DMA addresses, strides and vertical steps are the progressive scan's, X). The panel shows a field every 8.341 ms, each from what memory holds then; the lab's frame is both at one time. The histogram unit counts both fields' rows (I: its scale is over the whole height). The registers a change of the setting leaves otherwise than an open does (CTRL2, CTRL3, VLFRM, the blink counts, AREA3) are taken to change nothing. Any other form is refused, FIELD_MODE (docs/hle-gaps/4.2.md 4.2.14)",
  "A-IMGARGB-1": "the VSC's IMG2 in format 3 (R8G8B8a8, the format setter's name, D) at PLANC 0x1100, the plane the GUI has C3D's GPU draw into (S-C3DREQ): 32 bits a pixel, the bytes alpha, B, G, R (I: as the E144 family's drawn buffer holds them, X there), the colour through the firmware's full-range BT.601 and blended by alpha / 255 over the planes below it, at one source pixel per output pixel. How the scaler mixes pixels with an alpha is ?: a scaled plane (Live GND on the EVF) is taken while all its pixels are transparent and refused, RSZ_UNMODELLED, with the first other one (src/dev/vsccompose.mjs argbRow, drawArgb), unless A-IMGARGB-2 is on. On from the first C3D_CMD_START of a session (docs/hle-gaps/4.2.md 4.2.14)",
  "A-IMGARGB-2": "the plane C3D's drawing is shown on, where the display controller scales it (the EVF, and HDMI): two taps across and two down, linear, by the steps the scaler's registers hold, on each of the four stored bytes alone, the alpha's as a colour's, then blended as A-IMGARGB-1 blends a pixel; a tap past the source's last column or row takes that one again. D: the setters of the steps take no pixel format and write nothing that would choose another mix. I: that the scaler treats the plane as it does the picture's (two taps, A6), does not weigh a colour by its alpha, and what it takes past the edge. If the chip weighs the colours, a figure's edge pixels are lighter there than here and nothing else differs; a photo of a finder with Live GND's line or a wheel over a bright and a dark ground settles it. On the VSC of kinds 2 and 3 the plane is any IMG plane in that format with its own alpha (src/dev/vsccompose2.mjs). On from the first request to C3D of a session; without it such a plane is refused, RSZ_UNMODELLED, with its first pixel that is not transparent (src/dev/vsccompose.mjs argbRows; docs/hle-gaps/4.2.md 4.2.28)",
  "A-EVFLEVEL-1": "(control camapp 3) the EVF's OSD planes at a level of the EVF level table 0x602ae4b4 below 128 (PLANC 2 x 126 .. 38; the application's EVF open sets 101, the table's +-0 entry, through DISPLAY cmd 7, and the menu's dim 89, entry 9, through DISPLAY cmd 30): the VSC shows the planes' palette colours scaled toward black by level / 128, each pixel still blended by its own weight. The level's only writers are the EVF's brightness path (the table trades a rising panel byte against a falling level; the TFT's brightness sets a backlight and no level, D); that the level is the OSD's own brightness rather than its opacity, which DISPLAY cmd 5 and 6's name for the IMG field (a transmittance) would suggest, is I: a photo of the EVF over a known live view settles it (docs/hle-gaps/4.3.md 4.3.29). Any other level, plane or channel stays PLANC_UNOBSERVED",
  "A-EVFLEVEL-2": "the EVF's OSD planes at a level below full on the VSC of the other bodies (kinds 2 and 3, src/dev/vsccompose2.mjs): the GUI's planes on the EVF show their palette colours scaled toward black by level / 256, each pixel blended by its own transmittance, as A-EVFLEVEL-1 has it on the OM-1. D: the level words OSD7-9 hold 2 x floor(percent x 128 / 100), the percentages come from the EVF's brightness path alone, and in the OM-5's brightness table (E144) they fall from 88 to 70 as the panel's light rises. X: 70 and 80 % on E122's EVF, 80 % on E144's, never less than 100 % on a TFT. I: that the level is the OSD's own brightness, not its opacity; a level above 100 % (128 %, at E139's EVF open) is drawn as full. A photo of an EVF with the menu over a picture settles it (docs/model-survey.md finding 181)",
  "A-IMGLEVEL-1": "(I) the VSC's image plane 2 at a level below 128 (PLANC 2 x the level) is blended over the live view below it, level / 128 of its own colour: Multiple Exposure's overlay of the last frame on the live view sets 39 (IMG2PLANC 0x4e, X). DISPLAY commands 5 and 6 write 128 - the image request's img_trans there (D), a transmittance by its name; the blend's curve is I. Without it no composite is made while the overlay is on, and the display keeps the last picture, the rec view's (docs/hle-gaps/4.3.md 4.3.80). The overlay's picture is the frame S-RECVIEW drew into IMG2's buffer for the rec view, not a display image REC made (REC_EXEC_MAIN 19; src/dev/vsccompose.mjs)",
  "A-HILIGHT-1": "the VSC's highlight unit while it is off: with HILIGHT1 written 0 (the highlight's mode [9:8] and the shadow's [5:4] both off, D: DISPLAY cmd 8, 0x501e1b8f) its window HIAREA1-3, its blink period HIBC, its thresholds HILIGHT2 and its colours HILIGHT3 and HILIGHT4 leave the composite as it is (src/dev/vsccompose.mjs; A13 otherwise refuses them, FEATURE_UNOBSERVED). DISPLAY cmd 7 (0x501dcd8f, 0x501e1ac2) writes them before cmd 8 sets a mode and nothing clears them: INFO's detail view in playback turns the warning on, and leaving it only sets both modes to 0 (D, X), so every later frame carries them. That the chip looks at none of them while both modes are 0 is I (docs/hle-gaps/4.2.md 4.2.10)",
  "A-HILIGHT-2": "the VSC's highlight unit on, the camera's highlight and shadow warning (playback's detail view, and the live view with 'Highlight & Shadow' on in its information views): inside the window HIAREA1-3 the picture's (IMG1's) pixels whose Y is at or above the highlight's level show the colour HILIGHT3 and those at or below the shadow's the colour HILIGHT4, under the GUI's planes; steady in mode 1 (the live view), in mode 2 (playback) for HIBC frames and then not for HIBC frames (src/dev/vsccompose.mjs hilightForm, hilightRow). D: the modes (api_disp 0x503e6bc6 turns the application's exec_mode[API_DISP_SELECT_HILIGHT] and [API_DISP_SELECT_SHADOW] 0, 1, 2 into 2, 1, 0, and both ends send 2; the starts choose 0 for a blink type other than 0), the levels (192 to 255 and 0 to 63, stored as the low byte of four times the level), the colours and the blink's half period in frames. I: that the level compared is the pixel's Y, that the pixel is replaced whole, that layer 0 is IMG1 and layer 1 IMG2 (the rec view's small picture with playback's INFO at Detail) and the blink's phase (counted from the channel's first frame); a photo of a panel over a known ramp settles them. The low-pass filter on, or a value outside the writers' forms stays FEATURE_UNOBSERVED (docs/hle-gaps/4.2.md 4.2.10)",
  "A-HILIGHT-3": "the highlight and shadow warning on the VSC of the other bodies (kinds 2 and 3, src/dev/vsccompose2.mjs), read as A-HILIGHT-2 reads the OM-1's: the picture's (IMG1's) pixels whose Y is at or above the highlight's level show the colour HILIGHT3 and those at or below the shadow's the colour HILIGHT4, under the GUI's planes. D: the registers and their fields, from each body's DISPLAY cmd 7 and cmd 8 (the levels as they are, not times four); on kind 2 also the window AREA28-30 and the blink's half period in frames BC3. I: what A-HILIGHT-2 infers, and that a unit whose modes are 0 does nothing. Kind 3 (E118, E120, E122): its code writes no window and no blink period, so the window is taken as the video area (I) and a blinking mode (playback's detail view) is drawn steady, in its shown half: its period is unknown (?). The layer 1 is IMG2, as A-HILIGHT-2 has it. What the lab itself puts on the plane is marked like a picture: the black of one taken without the live view. A photo or a film of a panel over a known ramp settles them. The low-pass filter on, or a value outside the writers' forms is refused (FEATURE_UNOBSERVED; docs/model-survey.md finding 181)",
  "A-OSDBLINK-1": "the GUI's blinking pixels: a pixel of an OSD plane with bit 7 set shows the colour of its low seven bits for half a blink and nothing for the other half, and the player publishes a frame at each turn (src/dev/vsccompose.mjs osdBlink). D: every plane's palette holds 128 colours, and each plane has a blink's half period of its own (O1BC..O3BC, 15 frames: a blink of half a second). X: the orange sign of an almost empty battery is drawn in such pixels. I: that the bit is the blink, and that the shown half comes first; a film of the display settles both (docs/hle-gaps/4.10.md 4.10.19)",
  "A-PEAK-1": "the VSC's peaking unit, which outlines the sharp edges of the live view's picture (IMG1) in the peaking's colour: the picture is shown at its request's place, though the firmware starts its area two lines earlier while the unit is on; inside the window PEAKAREA1-3 each pixel's Y goes through the curve PEAK10-14 and the 5 x 5 filter PEAK6-8, and a pixel whose sum is above PEAK2 shows the colour PEAK4, one below PEAK3 the colour PEAK5; PEAK9 ('Image Brightness Adj.') moves the Y of the picture's other pixels; under the GUI's planes; switched off (PEAK1 0), the registers it was left with change nothing (src/dev/vsccompose.mjs peakForm, peakPlane). D: the values, which the camera's own TH API writes, and their fields. I: the filter's order of weights (the one in which both of the firmware's sets sum to 0), that the curve comes before it and takes an 8-bit Y, that each threshold has the colour next to it, the offset's scale and use, and that the line is not widened; a photo of a panel over a known picture settles them. Plane IMG2, or a value outside the writers' forms, stays refused (docs/hle-gaps/4.2.md 4.2.16)",
  "A-PEAK-2": "the peaking on the VSC of the E144 family (kind 2, src/dev/vsccompose2.mjs peakForm2), read as A-PEAK-1 reads the OM-1's: the live view's sharp edges in the peaking's colour, under the GUI's planes. D: the firmware's own names number its registers as the OM-1's, their writers give the filter and the curve the same words, the colours the same values at 8 bits instead of 10 and the brightness offset +-40 instead of +-160; the TH request has the peaking's fields at the same places of its layout on all 13 bodies. I: what A-PEAK-1 infers; that the two scales agree speaks for its reading of the offset. A value outside the writers' forms is refused (FEATURE_UNOBSERVED). The bodies of kind 3 (E118, E120, E122) have no such unit: their image engine draws the outline into the picture (docs/hle-gaps/4.2.md 4.2.22)",
  "A-AFPLANE-2": "(control camapp 3) the AF frame's plane on the VSC of the E144 family (kind 2, src/dev/vsccompose2.mjs), which DISP_FRAME draws over the live view: IMG3 as rows of 8-bit indices, 0 the pixel below and 1 to 7 a colour of the eight words at +0x2e00. D: the channel's set-up converts those words from DISP_FRAME's own colour table; X: the plane stays on, all 0, over the whole live view, so an index 0 with a colour would hide it. I: that 1 to 7 cover the pixel whole, and which source pixel an output pixel takes (as the GUI's planes, A6). The OM-1's is A19 (docs/hle-gaps/4.2.md 4.2.26)",
  "A-VSCHIST-4": "(control camapp 3) what the VSC's histogram unit counts, which no code says: the pixels of its source plane (HIST2[17:16]) as the plane's resizer puts them on the output, inside the area HISTAREA1 / HISTAREA2 give in output coordinates (D: the set-up adds the window's origin, 0x501e1379..f6, and the scale the start path programs divides by the area's size in those pixels, 0x501d6d24..4b), a pixel of value v in bin v * count >> 8 of the 32, 64 or 128 bins HIST2[1:0] codes (D for the codes, 0x501e12b1..cb; I for 32 at code 0: the count of every request that gives it, X), each bin count * HIST3[15:0] >> 17 with HIST2 bit 8 (D: the firmware writes HIST3[15:0] = 2 s, s = N << 16 / (width * height), at most 8190, N 1024 for the live view's full area, 128 for its spot area and half the request's word in playback, so the bins sum to about N; I: the unit's arithmetic) and clipped to HIST3[31:16] with bit 4. Sampled as the lab's compositor samples the plane (src/dev/vsccompose.mjs histMeasure), at the run's end (A-VSCHIST-1). A plane the compositor does not draw as YC 4:2:2, an area not inside the plane or a register outside its writers' form leaves the bins unknown: a read of them is the model's error HIST_UNMODELLED and a bus error (docs/hle-gaps/4.2.md 4.2.7)",
  "A-VSCHIST-5": "(control camapp 3) the bins of a run of the VSC's histogram unit without a source (A-VSCHIST-2) read 0 where the firmware keeps them too: the plane's DMAEN bit was clear in the frame measured and is set in the written bank at the read (X: the live view coming on between the two, one run at S-SCENE's start). What the unit gives without a source is ?, and the camera would show that for one histogram (I)",
  "A-VSCHIST-6": "(control camapp 3) the component the VSC's histogram unit counts, HIST2[25:24] (0x501e1488, D): 0 the pixel's Y; 1, 2 and 3 its R, G and B, as the firmware names the four runs of playback's histogram (CapPlh::execute 0x50be03c2: the starts of kinds 1..4 with the logs Disp_Start_Histogram_Calculation Y / R / G / B err, D). The unit's conversion from the plane's YCbCr is ? (no constant for it in the VSC's code): the lab takes A9's, the inverse full-range BT.601 its PNG uses (src/dev/vsccompose.mjs histComponent, I)",
  "A-VSCHIST-7": "(control camapp 3 on E144, E148, E139, E134, E137, E142, E140, E125, E130, E133, E129, E132 and E145) an area of the VSC's histogram unit that lies partly outside its source plane: the pixels of the plane inside the area are counted, the rest of the area adds nothing (I; what the unit does there is ?). In the movie mode the firmware measures the live view's 16:9 area, 720 x 404 of the TFT, while the lab leaves its plane at 4:3, 640 x 480 (X: E144, E139, E137, E134, E125), so the histogram drawn there is that of the 4:3 picture's rows inside the area and sums to less than a camera's. An area with none of the plane in it leaves the bins unknown (A-VSCHIST-4)",
  "H-IMGPROINIT": "(control camapp 3) the image library's init 0x5046d7ab, which USTART2's stage calls (0x501e91d8) and the lab does not run, in part, natively at the application's start: its IRQ attach 0x5048c3a0 (the library's 14 IRQs, each attached on CPUs 0..3 and disabled there, IRQ 300 with the imgpro unit's handler 0x5048bfe3 at level 4 among them), its request ids' bitmap clear 0x5048ba3a and, of the units' init 0x50481211, only the imgpro unit 0x9c600000's own init 0x5050a6b2 (S-IMGPRO). The rest of 0x50481211 (the units at 0x9c200000 and the others, which the lab does not model) and 0x5048d57f do not run. Without the attach a request's go (0x5050a8ba) enables IRQ 300 at level 0 and the unit's end is never taken: the request's wait runs out after 1000 ms and the kind's end runs anyway (X; docs/hle-gaps/4.3a.md 4.3.1). On the older boards (src/fw/board.mjs imgpro.layout 2: the unit at 0x9cb00000, IRQ 152) the attach (E144 0x5035f908) and the clear (E144 0x5035f201) run and no init of the unit: it has none, the library's init clears its words in line (E144 0x503554d6..0x503554e2; docs/model-survey.md finding 188)",
  "S-USTART5": "(E120, control camapp 3) the application's first report of its start to the boot, 0xffffff, counted as given: its bits set in the word that keeps the reports before the application's main thread runs (src/fw/facts-bootpart.mjs). On the camera that report has the boot wait for the image's part under way, load part 7 and start the task USTART5 (0x5016bdfe..0x5016be5e); the lab has the whole image in memory from the start and makes the drivers' starts of that task itself, so the report must start neither. Without it the application waits for the loader for good (docs/model-survey.md finding 216)",
  "S-IMGLIB": "(E118, E120, E122, control camapp 3) the image library's fills: the block at 0x9e000000 that the library works by there is not modelled, so a fill it is asked for (request kind 13, E122 0x5049e794: the rec view's element made black before each picture) is done by the lab at the function that runs a request (E122 0x504a1d69), its value stored over the range or the rectangle, and answered 0 at once where the camera waits for the block's interrupt. Other requests go on to the library and stop at the block's first register (docs/model-survey.md finding 216)",
  "S-STAGE9": "(control camapp 3) the image's stage 9 readied: bit 8 of the stages' ready word (src/fw/facts.mjs bootState) set at the application's start, as the boot's per-segment step 0x50024eda would set it after the segment's read (where CPU 1 runs natively, the default on E143, E146 and E147, that step runs and sets it, H-SEG910, and S-STAGE9 is not used; docs/hle-gaps/4.6.md 4.6.21); the lab's image holds every stage's code (as for S-BOOTSTAGE) and module 9 has no static constructors (0x501e6102, D). The menu's image player (CapImg_ImagePlayer 0x50bad41b -> api_play 0x504067b9 -> the play buffer's 0x50a6c59b, command 0x300) waits for it in 2 ms sleeps (0x50024de8(9)); without it the OXF main thread slept there for good and the menu stayed at ID_ST_MENU_ENTRY (X; docs/hle-gaps/4.3a.md 4.3.1)",
  "S-IMGPRO": "the imgpro unit at 0x9c600000, the image library's unit 7 (src/dev/imgpro.mjs, board imgpro; docs/om1-imgpro-spec.md): its registers as storage (the power, control and parameter words its driver 0x5050a6b2..0x5050b547 names as operands; any other address a bus error, kind 6's parameter blocks, which its set-up 0x5050b328 writes through a base register, among them), the status write 1 to clear, IRQ 300 high while its end bit and the enable are set, a run started by +0x00c then +0x018 written 1 while powered up. Of the runs only kind 14's fills are computed (op 3: mode 4 the linear fill, mode 5 the rectangle fill, from the address, pitch, sizes and 32-bit value the set-up 0x5050b118 writes, and only when no other parameter word was written since the last start; how the unit reads these words is I, and the value is taken as a little-endian word at 4-byte aligned addresses, I) and their bytes written to the bus's memory; every other operation (kind 13's copies, kind 16, kind 17's scaler, which writes no +0x380, kind 6, whose op 3 writes +0x380..+0x3ac whole), a fill whose value's phase off a 4-byte boundary would matter and a read of kind 16's result are refused (a bus error). Only control camapp 3 reaches it: the menu's fill of the through image's bank (900 x 600 pixels, 0x800b800b, X; docs/hle-gaps/4.3a.md 4.3.1). On the thirteen bodies of the E144 family's boards the same unit at 0x9cb00000 with IRQ 152 and the older register layout: the two fills and kind 13's two copies (E144 0x50350091, 0x5034ff82; the rectangle copy: A-IMGPRO-2; docs/model-survey.md findings 188 and 213)",
  "A-IMGPRO-1": "(with S-IMGPRO) a run of the imgpro unit writes its bytes and raises its end 1 ms of lab time after its start (I: the unit's time is not known; the request's wait allows 1000 ms, 0x5049362a, so only the lab's pace depends on it)",
  "S-PLAYFACE": "(E146, E147: OK in single playback under camapp 3) the play module's face detection on the picture (play_mdet_dl_detect_face, E146 0x518c8b00) is MDET's request of kind 9, posted to CPU 3 (fn E146 0x50818609, E147 0x508208de, with MDET's slot) after the memory program's 640 x 426 picture of the image format 3079; the caller waits without a timeout for bit 0x80 of a CPU 0 flag (E146 the halfword 0x600431da, E147 0x6004314c), which CPU 3's MDET_DL_REQ sets after its run (E146 0x50819517: the network's mode 6, the YC offer's run, the flag at 0x508195de). A detection run would need S-DML's records of a played picture, which the lab does not make, so the request is answered without one, whether MDET's tasks have started (at TAKE's first subject request) or not: S-PLAYFACE takes the post off the ring, clears the slot's mark as fn does and sets that bit (src/lab/camapp.mjs play_face; docs/hle-gaps/4.3.md 4.3.42). With CPU 3 native the post reaches core 3, where fn runs natively; at fn's queueing body (E146 0x50818690, E147 0x50820961) a kind 9 is not queued for MDET_DL_REQ and fn's own call of MDET's flag setter is made with MDET_DL_REQ's kind-9 end (the caller's CPU 0 flag, bit 0x80), so core 3 sets it natively and fn clears the slot's mark and returns (play_face_native; docs/hle-gaps/4.1.md 4.1.35)",
  "A-PLAYFACE-1": "(with S-PLAYFACE) the face detection finds no face: no detection runs, so MDET's results stay as the boot left them; the play module's face getters are not called in the lab's wizard session (X); that the camera finds none in the lab's pictures is I",
  "S-CPU3": "(--cpu3 stand-in, or a body without CPU 3 in the lab) the posts to CPU 3 through ring [3][0] are taken off the ring in order and acknowledged, each by its function: DISP_FRAME's remote calls of 0x5002587a (each setting bits of DISP_FRAME's flag), after each step, S-DISPFRAME then running one turn of DISP_FRAME for their bits; on E143 MDET's post, at once at its poster's return, and LAF's event setters, the EMS2 clear and PDT's and TRC's dispatches (src/fw/models.mjs mdet.events, mdet.posts; the dispatches with the core register at 3), each run in interrupt context, S-MDETDL then running CPU 3's tasks (mdet.mjs); a CPU 0 wait for LAF's answer (mdet_laf_end's on the flag 0x600430c4's id) is preceded by this service, the waiting call's stack kept (nested); a post of any other function stops the session; the lab has no CPU 3",
  "A-RELSEQ-1": "(S-RELSEQ, control camapp 1; listed once the power lever's off has ended a recording) the camera's shooting sequence ends a recording at the lever's off as E143's does: the phase 117 at once, STOP_SHOOTING_MOVIE and END_RECORDING_MOVIE 3 ms later, after the application's first request to end the release was refused (X on E143's native sequence under control camapp 3; E146, E147 and E134 have the same component's code and E118, E129, E137 and E142 its trace string, D; on the other bodies how the camera ends a movie at the lever is not read, ?). Without it the application waits for the recording's end for ever and never saves its settings (docs/hle-gaps/4.3.md 4.3.96)",
  "S-RELSEQ": "the modules' notifications of a release as the callbacks the HLS shooting reactive posts for them (0x50af4451, CBC_SHOOTING_COMMON), while the application's shooting service runs (from startShootingService 0x50ae1124 to endShootingService 0x50ad7e8a; in playback S1 only takes the application back to shooting): S1 down -> START_FOCUS, END_FOCUS (OK, or NG when S-SCENE's live view has nothing focusable under its AF point), only where the focus mode runs an AF at S1, as the sequence parts' own test before evTraResShtStartFocus decides, its ids read on each body (docs/hle-gaps/4.1.md 4.1.24; 0x50ccef3c on E143, E146, E147 and E148: the property MODE_FOCUS 0, S-AF, with MODE_HALF_RELEASE_AF_SAF 1, or 2, C-AF, with MODE_HALF_RELEASE_AF_CAF 1; on the 15 bodies before them by the AF lock mode, MODE_LOCK_SAF or MODE_LOCK_CAF, whose mode 3 or 4 runs none but with MODE_HALF_RELEASE_AF 1 on E144 and E139, docs/model-survey.md finding 200: on a blank store E134 alone runs none in S-AF; in MF, or where none runs, neither callback is posted and S-SCENE's lens stays where it is; D, and X: control camapp 3's sequence builds no START_FOCUS in MF, nor on E134 on a blank store); S2 down, or the touch shutter's request (OlyHfwOpeShoot::notifyGesture's transaction, with S1's callbacks before it; docs/hle-gaps/4.3.md 4.3.84) -> START_SHOOTING_PICTURE, START_EXPOSE (with the drive's 2 s, 12 s or custom self timer START_SELF_TIMER first, and START_EXPOSE and END_SELF_TIMER when it has run out, each frame of a custom one after the next timer; the count the GUI polls is written, the phase query answers 105, and MENU or OK, the application's own abortSelfTimer, ends it with no picture, as E143's sequence does, X, docs/hle-gaps/4.3.md 4.3.83), END_EXPOSE after the shutter time in use, or, with MODE_SHUTTER at BULB, when S2 goes up (the picture's ExposureTime is the time held, on E143, E146 and E147 written after their EXIF set, which has no measured time of TAKE's; no dark frame), at LIVE TIME when S2 goes down again or the bulb limit has passed (src/lab/liveshot.mjs, docs/model-survey.md findings 208 and 217: UPDATE_LIVEBULB each 500 ms and at a half press, with which the GUI draws the running time and the readouts' count, two getters of TAKE's answered and the application's attribute words set while it is open, the phase query answering 106 as E143's sequence does (X), at which the application refuses PLAY, the picture so far on the live view at each half press, S-LIVEEXP; no dark frame), at LIVE COMP a first press's preparation with no picture (NR_EXPOSE, then NR_UPDATE and END_NR_EXPOSE after one of its frame times, a dark frame: E143's own request under control camapp 3, X, and I on the other bodies, docs/hle-gaps/4.3.md 4.3.119; and the application's ready state, which PLAY, MENU or another shutter mode gives up) and a second one's series, whose frames are merged from the second on (S-LIVECOMP), every second merge shown and counted, until the next press or the series' limit: the frame under way is dropped, a dark frame follows where MODE_NR is on, then the file, or none with fewer than two frames; errors are the shots of the FL bracket, focus stacking and the handheld High Res Shot, of Focus BKT where S-LENS stands in for the lens, of HDR1 and HDR2 in a self timer's drive and, where REC_IMAGE does not take the whole packet, of HDR1, HDR2, the ART bracket and a multiple exposure; the white-balance and ISO brackets' only where REC_IMAGE's own task, which makes their files, does not run), END_SHOOTING_PICTURE, START_RECVIEW (for the touch shutter once the finger has lifted), END_RECVIEW after MODE_RECVIEW (setting 19) x 0.1 s, neither at 0, at MODE_RECVIEW_AUTO REQUEST_PLAY in the rec view, which opens the playback, then START_THROUGH_IMAGE_PROCESS (S1, the application's cancelRecview at MENU and the shooting service's end at PLAY end the rec view before, X on E118, E130 and E144 in E143's order, docs/hle-gaps/4.3.md 4.3.83; START_THROUGH_IMAGE_PROCESS is the through image's restart, on which the GUIs of the E118 family, E142, E140, E130, E133, E145, E129 and E132 leave the rec view's display); in a sequential drive (MODE_TAKE 1) one START_EXPOSE, a picture each 10000 / the speed setting ms while S2 is down (MODE_CONTINUE_TAKE_SPEED_LOW or _HIGH, the electronic shutter's MODE_ELECTRIC_SHUTTER_SPEED_LOW or _HIGH; at most the frame limiter's count; a further one starts at the last one's end at the earliest), START_THROUGH_IMAGE_PROCESS and END_EXPOSE once S2 is up, END_SHOOTING_PICTURE and the rec view once S1 is (X: E143's own order; its END_RECORD of each picture and RECORD_DONE_FIRSTIMAGE are not posted, docs/model-survey.md finding 185); in Pro Capture, under control camapp 1, a frame each interval of its own speed setting from S1 on, the last ones kept (its pre-shutter frames and one more) and recorded at S2, then those after it, in the sequential drive's callbacks (docs/model-survey.md finding 209); the application's RECORDING_MOVIE function starts a recording (READY_MOVIE, START_SHOOTING_MOVIE, START_RECORDING_MOVIE, with the mode dial at Movie the last one first as E143's native sequence posts it, then UPDATE_SHOOTING_TIME every second) or ends it (STOP_SHOOTING_MOVIE, END_RECORDING_MOVIE), and the power lever's off ends it too (A-RELSEQ-1, docs/hle-gaps/4.3.md 4.3.96); meanwhile the shooting phase query 0x50ab57e9 answers the movie phases of the shooting component's sequence (113 ready, 114 ready finish, 115 recording, 117 end), so getMovieState is 1 and the GUI lays out its REC mark. The callbacks due at one lab time (END_EXPOSE and END_SHOOTING_PICTURE) are posted together before the application runs, as the modules' notifications would reach its queue while it works (E145's application defers an event until END_SHOOTING_PICTURE, X). The order follows the callbacks' names (I). No image is developed: S-RECVIEW shows the capture's frame. Focus BKT on E144 and E148 (S-LENSMCU; docs/model-survey.md finding 207): the calls TAKE_MAIN, TAKE_FOCUS and cam.c's still sequence make on the camera, the AF library's plan and target and the lens driver's aperture module, all the body's own, are made between two frames, and the lens goes back at the end. On the 16 bodies before the OM-1 (docs/model-survey.md finding 219) HDR1 and HDR2 take their four frames at one press and have one file recorded (A-HDRMERGE-1), a multiple exposure one file at its last release (A-OLDSUM-1; two frames, the only number the setting takes there; left after the first one by MENU, PLAY or the mode dial, one file of that frame, as the application asks under control camapp 3; on E130 and E133 at the dial's AP alone), an ART bracket a file a picture mode of TAKE's own list, all drawn as the shot's picture without the filters: under control camapp 1 no part asks REC for these, so S-RELSEQ has them recorded with the last frame, as the application asks under control camapp 3. Under control camapp 3 with S-TAKEPIC (opt-in) an S2 whose take-picture request S-TAKEPIC holds posts none of S2's callbacks: the native sequence posts its own (docs/hle-gaps/4.1.md 4.1.17); since 2026-12-02 (4.1.18) an S1 whose take-ready S-TAKERDY finishes there posts neither START_FOCUS nor END_FOCUS: S-AFRESULT publishes TAKE_FOCUS's AF result and the native sequence posts both itself; since 2026-12-03 (4.1.21) S-RELSEQ is retired on that route altogether: an S1 with no take-ready in its step and an S2 with no take-picture request post nothing (the sequence made no take request, so no module notifies anything), and a movie there is an error (the components' movie route is not modelled), and the player does not list it. It remains the whole release under control camapp 1 (the default on every body but E143, E146 and E147, theirs with --camapp 1; every one of E143's 16 callbacks is in the application's translation table 0x613062e0 with a GUI event, X) and under control camapp 3 without S-TAKEPIC (a test's control). Control camapp 3 with S-TAKEPIC is the default session of E143 since 2026-12-03 and of E146 and E147 since 2026-12-05, so there S-RELSEQ is retired on the default path (docs/hle-gaps/4.3.md 4.3.30, docs/hle-gaps/4.1.md 4.1.41); on every other body but the E118 family it is with --camapp 3 (docs/model-survey.md findings 192, 198). High Res Shot on a tripod before the OM-1 (E125, E134, E137, E139, E144, E148; docs/model-survey.md finding 218): eight frames with the electronic shutter for one press, each from the end of the one before (I: the time the sensor takes to move is not read), and one file after the last; its handheld form, and the mode in an AE bracket or Focus BKT, are refused by name",
  "S-AEBKT": "(control camapp 1, and S-TAKEPIC's series on the 16 bodies before the OM-1 under camapp 3, docs/model-survey.md findings 199, 216; there a bracket the application has not taken into MODE_AUTOBKT itself is refused in a sequential drive, and on E142, E140, E133 and E130 one kept there from before) the AE bracket as the exposure plan reads it: at a release with MODE_BRACKET_AE on (and, on the bodies with MODE_AUTOBKT, the bracket menu's switch) the next frame's place, which TAKE counts on the camera, is written to the property take_expose_calculate reads it from (25841 on E143, E146, E147 and E148, 33425 elsewhere; through the setter 0x5004188b), and on the bodies with MODE_AUTOBKT its group (the properties 33409, 33002 and 34289: the frames, the step, the kind), as the application of E144 and E118 sets it from the switch and E130's at the mode dial's AP, AE Bracketing, where MODE_BRACKET_AE is 0 and the bracket is taken from there (X; E130's does not follow the two settings written by their setters alone); the plan natively makes each frame's Tv and Av from them (S-EXPOSE), and after each picture the place counts up modulo the frames, as TAKE's next-frame function does (E144 0x504415d5, D). In a sequential drive S2 held takes the frames left and stops; else each S2 takes one (E143: X, three short presses take the three frames; its setter puts the drive at sequential with the bracket, as E148's does, X). Changing the bracket starts it again at its first frame (I). An HDR bracketing (MODE_BRACKET_HDR at 3, 5 or 7 frames), which the application puts in MODE_AUTOBKT itself on E118, E120, E122, E125, E134, E137, E139 and E144 (E148 has none, and its place is the property 37489), has its place counted the same way, and one press takes all its frames (X, as E143's own sequence; finding 207). The four frames of HDR1 and HDR2 on the bodies before the OM-1 have the steps of TAKE's own table, added and held to the shutter's times by the firmware's own plan: it does so between the start and the end of the bracket that TAKE_MAIN calls and in its exposing phase, both bytes in its memory (the E118 family has the phase alone) that the lab writes for each such plan and puts back (D; finding 219); before the press and after the last frame the plan is a single picture's. docs/model-survey.md finding 185",
  "S-SHUTTERSND": "(a host that plays sound: the players' pages) the mechanical shutter's sound at each release, S-RELSEQ's or, on the default route of E143, E146 and E147, S-TAKEPIC's, synthesized (src/lab/shuttersnd.mjs: seeded noise through decaying resonators, no audio asset): an open click at START_EXPOSE and a close click with the charge motor at END_EXPOSE, the shutter time in use later (S-SCENE's, else 1/125 s), sent to the page over the lab's audio output (src/lab/audio.mjs, GET /api/audio) and played with WebAudio once a key or a click has started it. On the camera that sound is the mechanism's own, not the firmware's: the stock firmware plays nothing at a release and the electronic shutter is silent (I: the patch tool om-c, on the same base images, has to add both a call of the sound engine's play method before the capture's begin and the sound; in the lab's S2, where S-RELSEQ stands in for the release and that capture begin does not run, the play method is not called, X of the lab only); the shutter is TAKE's own choice: at a release whose TAKE_MAIN Standby ran (the take_still path) the shutter mode Standby copies from its record (E143 0x62a4b0c2, the word TAKE's debug dump names shutter_mode; read by its instructions on each body, shuttersnd.mjs shutterModeSite) is read at the open, 0 the mechanical shutter (both clicks), 2 the electronic one (no click: the drive's silent records, MODE_ELECTRIC_SHUTTER_ONOFF 1; docs/om1-shutter-spec.md section 7 item 61), another value stops the session; a release without Standby (S-RELSEQ's own) sounds as the mechanical shutter, the mode unread. Nothing about the clicks is measured from a camera (I)",
};
// Focus Stacking's merge (docs/hle-gaps/4.3.md 4.3.105): after its frames, each with a file of its own (Mode 4097), the
// application asks REC for one file of them all with the HDR merge's Mode and its count (MERGE; X: at S2's release, or
// after the last frame where S2 is up by then, stack_hold; Mode 4108, the frames' shots from +8 on, 3 to 15 as
// MODE_FOCUS_STACKING_NUMBER has them), and each shot's record has the kind 19. The shots of such a request, or null for another; what the lab has no frames for is refused by name
const STACK_FRAMES = [3, 15], STACK_NUMBER = 38978;   // the property of MODE_FOCUS_STACKING_NUMBER (drive.mjs settingIds)
function stackShots(app, p, F, what) {
  const sim = app.s.lab.sim, m = sim.read(p + blockAt(MERGE.mode_at), 2), n = blockCount(sim, p);
  if ((m[0] | m[1] << 8) !== MERGE.mode) return null;
  const shots = Array.from({ length: Math.min(n, STACK_FRAMES[1]) }, (_, k) => sim.u32(p + F.handle_at + 4 * k) >>> 0);
  const kinds = shots.map((id) => app.s.storage?.rec?.shot_kind(id) ?? 0), kept = shots.map((id) => app.views.has(app.takepic_releases.get(id)));
  if (n >= STACK_FRAMES[0] && n <= STACK_FRAMES[1] && kinds.every((k) => k === KIND_STACK) && new Set(shots).size === n) {
    // (without the scene the frames are black, and so is their merge)
    if (kept.every(Boolean) || !kept.some(Boolean)) return shots;
  }
  throw new FirmwareError(`S-TAKEPIC: the Focus Stacking merge: the application asks REC for one file of the ${n} frames ${shots.join(', ')} (${what}, Mode ${MERGE.mode}): not ${STACK_FRAMES.join(' to ')} frames of the kind ${KIND_STACK} that the lab has pictures of (their records' kinds ${kinds.join(', ')}; docs/hle-gaps/4.3.md 4.3.105)`);
}

export class CamApp {
  constructor(session) {
    this.s = session;
    this.takepic_timer = null; // the sequence's START_SELF_TIMER to look at, on a body before the OM-1 (takepic_open_run)
    this.acks = answerQueue(); // module requests waiting for their reply (stamped: take.mjs answerQueue)
    this.delivered = 0;        // the replies and timed posts delivered so far (pump, tick): tick's H-CHAINREST runs after some
    this.modpost_taken = 0;    // S-MODPOST: the posts taken so far (the player lists the stand-in once one was),
    this.zoom_posts = null;    // S-MODPOST: the zoom requests' posts (modpost_zoom)
    this.modpost_left = new Map();  // queue -> [{what, from, task, step}] of the direct posts left in it
    // S-TAKERDY: on (control camapp 3 on a body whose TAKE protocol the rule reads, every one but the E118
    // family's, without the TAKE probe, whose TAKE_MAIN answers itself; a test's control sets it false before the
    // first take request); the take-ready events posted so far (the player lists the stand-in once one was); the
    // take-picture requests taken and not answered [lab ns, token]
    this.take_requests = takeRequests();
    this.takerdy_on = !!this.take_requests && !!session.opts.camapp_components && !!session.opts.camapp_native_tra
      && (session.opts.take ?? 'stand-in') === 'stand-in';
    // the TAKE probe's native route (--take native, E143, E146 and E147; take.mjs, docs/hle-gaps/4.1.md 4.1.28):
    // TAKE_MAIN answers the take-ready and its stop itself, S-TAKEPIC holds the take-picture request before TAKE_MAIN
    // (take_native_post)
    this.take_native = (session.opts.take ?? 'stand-in') === 'native' && !!this.take_requests
      && !!session.opts.camapp_components && !!session.opts.camapp_native_tra;
    this.takerdy_events = 0;
    this.takerdy_takes = [];
    this.outdisp_answers = 0;        // S-OUTDISP's answers given (install; none at the normal position's switches)
    this.animation_ends = 0;         // S-ANIMATION's posts of the animation's end
    // S-TAKEPIC (opt-in, with S-TAKERDY): the take-picture request held for its reply {q, w, id, used} (id the shot the
    // packet names; used once H-SHOTALLOC took it for the lab's picture), and the replies sent so far
    this.takepic_on = (this.takerdy_on || this.take_native) && !!session.opts.camapp_take_reply;
    this.thr_takeover_set = false;   // S-THRTAKEOVER on S-TAKEPIC's route (install)
    this.takepic_held = null;
    this.takepic_frames = [];        // TAKE_PROXY's own take requests of the open series, {shot, release} (takepic_frame_note)
    this.takepic_tripod_n = 0;       // the place of a High Res Shot's frame in its series, the last answered one's
    this.takepic_series = [];        // command 12's shots, {q, w, id, ..., captured, release}, till their replies
    this.ems1_ready = false;         // H-EMS1INIT has run: for a handheld High Res Shot, a focus stack or TAKE_MOV's frames
    this.takepic_hand = null;        // S-HANDCOMP: the merge of the open High Res Shot's frames (hand_open)
    this.takepic_merge = new Map();  // the shots answered as an HDR merge's or a High Res Shot's frames, without a picture: {release, raw: a High Res Shot's (rec.mjs tripod_raw)}
    this.takepic_merges = 0;         // the merges recorded
    this.takepic_nd = null;          // Live ND's frames being taken (takepic_nd_start)
    this.takepic_live = null;        // LIVE TIME's or LIVE COMP's exposure (takepic_live_start)
    this.takepic_dark = null;        // a still's exposure and dark frame as Bayer frames, of the request held (takepic_dark_fill)
    this.takepic_dark_lost = null;   // the request held whose dark frame TAKE_MAIN gave up: nothing is taken off its exposure
    this.multi_shots = new Map();    // a multiple exposure's frames without a picture yet, shot -> {release, gain, raw: rec.mjs multi_raw's}
                                     // and an ART bracket's shot, with keep: whether its Bayer buffer holds its own frame
    this.multi_target = null;        // and the combination asked for, {id, frames: its sources' entries, summed: true}
    this.takepic_due_shot = null;    // the shot of the capture that is due; the one whose picture is being recorded
    this.takepic_picture = null;
    this.raw_edit = null;          // playback's RAW edit and Image Overlay by REC's own tasks (rawedit.mjs), at the first one
    this.takepic_replies = 0;
    this.cardless_view = null;                                                     // the last release without a card (takepic_cardless)
    // a body before the OM-1: the release's requests as TAKE_MAIN would keep them (takepic_list), {list: the command 12s
    // not taken yet, more: whether further frames follow the first, ms: their interval, due: the next one's lab ns,
    // stop: the command that ended it, or null, bulb: the bulb limit in ms or null, ended: whether a command ended the
    // exposure, to: the queue of the take-complete, live: LIVE TIME's, LIVE COMP's or BULB's (TakeLive); Pro Capture's
    // are keep and kept, the frames kept before S2 (kept null after it), and released, S2 came (command 20)}, from its
    // command 11 or 18 to that event; and the frames of commands 12
    this.takepic_run = null;
    this.takepic_nexts = 0;
    // S-TAKEPIC's native route (a release whose take-picture request is held at S2): the lab ns of the capture's end
    // (null: none due); S-TAKECMPL: TAKE's take-complete events posted so far
    this.takepic_due = null;
    this.takepic_from = 0; this.takepic_steps = null;   // the exposure's or its dark frame's start; its running time's next step
    this.takecmpl_events = 0;
    // S-TAKEFREE: the shots whose picture S-TAKEPIC recorded and answered and whose take-free event is still to come,
    // and the events published so far
    this.takepic_shots = new Set();
    this.stack_count = 0; this.stack_held = null;   // a focus stack's frames answered so far, and its last one's answer (stack_hold)
    this.host_pictures = [];       // the pictures for the PC in REC_FILE's order {img, device, status, ack} (host_run)
    this.host_shots = new Map();   // and by its shot, until the application's record request for it
    // S-RECVIEW: the application's shot -> the release whose picture was recorded for it, and the rec view images drawn
    this.takepic_releases = new Map();
    this.recview_images = 0; this.recview_jpegs = 0;
    this.takefree_events = 0;
    // S-RECVIEW on S-TAKEPIC's native route: a release went that route and its rec view has not ended (takepic_route);
    // the sequence's rec view callback still to take up after its run (recview_due: true for REQUEST_DISPLAY_RECVIEW,
    // false for END_RECVIEW, null none); the frame held (recview_native) and the holds so far
    this.takepic_route = false;
    this.recview_due = null;
    this.recview_native = false;
    this.recview_native_holds = 0;
    // S-AFRESULT (with S-TAKEPIC, E143): TAKE_FOCUS's AF result events published so far, and the result of the one
    // in the current key step ({ok}; null: none), on which S-RELSEQ leaves S1 to the native sequence
    this.afresult_events = 0;
    this.osd_native = false;                       // the firmware uploads this half press's AF frame itself (af_native)
    this.af_results = 0;                           // the AF's results in all, S-AFRESULT's and the native route's (af_native)
    this.afresult_step = null;
    // S-AFRESULT's AF state (AF_STATE_GET's comment, with UI_OUT running): installed; whether an in-focus result
    // holds (from its publish to S1 up), and the getter's answers given so far
    this.afstate = false;
    this.afstate_focus = false;
    this.afstate_answers = 0;
    this.dispsync = new Set(); // S-DISPSYNC: the device codes with a synced display request waiting
    this.dispsync_released = 0; // S-DISPSYNC: the releases so far (the player lists the stand-in once one ran)
    this.dispsync_cleared = 0; // S-DISPSYNC: the background draws whose answer cleared a sync word (background_sync)
    this.fixed_output = null;  // the address of the output the application has fixed (install; null: not asked)
    this.log = [];             // [kind, detail] of every stand-in action, the session's record
    this.reactive = null;
    this.timed = [];           // [due lab ns, CBS name, param] posts
    this.in_recview = false;   // S-RELSEQ: START_RECVIEW posted and END_RECVIEW not yet (play.mjs live_switch)
    // S-RELSEQ's self timer: { left, ms, interval, t0, due } from the release to its last exposure (the frames left,
    // this timer's length and the interval's, its start and end, lab ns; docs/hle-gaps/4.3.md 4.3.83), or null
    this.timer = null;
    this.keys_refused = [];    // the shutter keys that went down in the last key step and focus or release nothing (key)
    // S-RELSEQ's sequential drive, from S2 to END_SHOOTING_PICTURE: { ms the interval, left the frames still to take,
    // due the next one's lab ns, end the end of the one exposed or null, up when S2 went up or null, shut whether its
    // END_EXPOSE is posted }, or null
    this.series = null;
    // S-RELSEQ's Pro Capture, from S1 to S2: { ms, left, keep the pre-shutter frames it keeps at most, due, end as the
    // series', open the release of the one exposed, kept the releases of those kept, oldest first }, or null;
    // procap_frames, procap_dropped: the frames it has exposed before an S2, and those it has given up
    this.procap = null;
    this.procap_frames = 0;
    this.procap_dropped = 0;
    this.aebkt = null;             // S-AEBKT: { count, step, at the next frame's place }, or null; aebkt_frames: the
    this.merge_from = [];          // S-RELSEQ's frames of HDR1 or HDR2 so far, {release, tv}; merges_recorded: the files
    this.merges_recorded = 0;
    this.multi_open = [];          // S-RELSEQ's frames of a multiple exposure of multi_n so far, {release, gain}
    this.multi_n = 0;
    this.aebkt_frames = 0;         // pictures taken with one (the player lists the stand-in once one was)
    this.bulb = null;              // S-RELSEQ: when a BULB exposure, open until S2 goes up, started (lab ns), or null
    this.live = null;              // S-RELSEQ: LIVE TIME's and LIVE COMP's exposure (liveshot.mjs), once one is released
    this.take_live = null;         // S-TAKEPIC's of a body before the OM-1, under control camapp 3 (TakeLive)
    this.takepic_released = false; // S2 in Pro Capture came before the series' request (TAKE_RELEASE)
    this.held_ms = null;           // S-RELSEQ: how long it was open, while its picture is recorded (rec.mjs exif_values)
    this.timer_abort = false;      // S-RELSEQ: the application aborted it in the run (tick ends the release)
    this.recview_play = false;     // S-RELSEQ: MODE_RECVIEW_AUTO's REQUEST_PLAY waits for its rec view and the keys up
    this.recview_cancel = null;    // S-RELSEQ: 'key' or 'service', what ended the rec view in the run (tick posts its end)
    this.sleeper = null;           // S-STANDBY (standby.mjs), with the option sleep on on a body of MODELS sleeps (E144, E148)
    this.long_timers = new Map();   // S-LONGTIMER: the timer's event -> due lab ns
    this.kept_awake = 0;            // H-AWAKE: the power-saving timers' events withheld
    this.wifi = null;               // S-WIFIMNGR: the rule's reads, on a body that has them
    this.wifi_due = [];             // its answers to come: {command, param, to (wifi_rule), result, due (lab ns)}, or under S-TRAACK {ble, event, due}
    this.ble = null;                // S-WIFIMNGR under S-TRAACK: the rule's reads, on a body that has them
    this.wifi_setup = null;         // and the application's side of Device Connection's setup
    this.wifi_seeded = false;       // whether its random generator is set up (wifi_random)
    this.qr_code = null;            // S-QRPAGE: the rule's reads, on a body that has them; the last background draw's
    this.qr_due = null;             // {asked} until the step's end (qr_tick), and the page shown {asked, code}
    this.qr_page = null;
    this.qr_pages = 0;              // S-QRPAGE: the pages shown so far
    this.wifi_native = null;        // --wifi native: the manager on CPU 1 (wifimgr.mjs) in the stand-in's place
    this.wifi_radio = 0;            // until when the A53 is busy with a Bluetooth start (lab ns)
    this.wifi_callbacks = null;     // Wi-Fi's callbacks of the last start's parameter block: [kind, function]
    this.wifi_requests = 0;         // the requests it took, the waits for the ready byte included
    this.movframes = null;     // S-MOVFRAMES: { code, t0 lab ns, stopped lab ns or null } of the last recording, or null
    this.movfile = null;       // S-MOVFILE: the running recording's { F, mode, view, tc, sound, start, stop } until its file is made, or null
    this.movfiles = 0;         // S-MOVFILE: the files written so far
    this.movsounds = 0;        // ... and the movies whose track took it (A-SOUNDIN-3)
    this.movsound_gain = null; // S-MOVFILE there: the recording level's gain by side, null at the microphone jack (movsound)
    this.movsecond = null;     // S-MOVLEFT on the bodies of movie_second: { fn, time, t0 lab ns, seconds } of the last recording
    this.movleft_seconds = 0;  // S-MOVLEFT: the audio record's once-a-second callbacks run so far
    this.movleft_byte = false; // S-MOVLEFT: whether it has written the copy's recording byte
    this.movzoom_at = null; this.movzoom_waits = 0;   // S-MOVZOOM: when TAKE_FUNC's wait began, and the waits ended
    this.movafrun_at = null; this.movafrun_waits = 0;  // S-MOVAFRUN: when TAKE_FOCUS's wait began, and the waits ended
    this.movframes_writes = 0; // S-MOVFRAMES: the copy's writes so far (the player lists the stand-in once one was)
    this.funcs = [];           // function direct ids the application started in the step
    this.movarea_answers = 0;  // S-MOVAREA: the areas answered so far (the player lists the stand-in once one was)
    this.touch_gestures = [];  // S-RELSEQ: the touch shutter's gestures asked for and not yet played (touch_release)
    this.touch_held = false;   // a touch release's finger is still on the panel (its S1 and S2 not yet up)
    this.touch_recview = null; // S-RELSEQ: a touch release's rec view waits for the lift: due from this lab time
    this.touch_releases = 0;   // the releases the touch shutter started so far
    this.recording = null;     // the lab ns a recording started, or null
    this.movie_phase = null;   // S-RELSEQ: the shooting phase the phase query answers during a movie, or null
    this.lever_stops = 0;      // S-RELSEQ: recordings the power lever's off ended (A-RELSEQ-1)
    this.card_used_ms = 0;     // S-CARD: the recordings' time so far, off the movie time left
    this.card_shots = CARD_SHOTS;   // S-CARD: the card's shots before any image (bin/modelcheck.mjs's count probe sets it)
    // S-CARD: the pictures taken, { folder, number, release, drive, ... }: the lab's record of each
    this.images = [];
    this.play_list = [];       // S-PLAYSEQ: the card's pictures at the play start, { folder, number }
    this.release = 0;          // S-CARD: the releases (S2 down while shooting) so far; views: release -> S-SCENE's view
    this.views = new Map();    // of its capture; view_release: the release whose view S-SCENE gives next
    this.view_release = null;
    this.play_pending = [];    // S-PLAYSEQ: play requests to finish after the step
    this.play_cur = null;      // S-PLAYCOMP: the index of the image shown (in play_list)
    this.play_exec = null;     // S-PLAYSEQ: the play request whose transaction runs next
    this.play_served = null;   // during a display switch's connect: the lab's request count (rpc_log) at each play request
    //                            answered by name, false where one was not (play_serve; play.mjs connect)
    this.play_result = 0;      // S-PLAYSEQ: what that transaction returns (scroll_face)
    this.play_unanswered = {}; // S-PLAYSEQ, S-PLAYCOMP: the requests and wrappers the session met with no answer modelled,
    //                            {id or name: count}: a synchronous one's response left as it was, an asynchronous one
    //                            finished with nothing done, a wrapper's 0 (the player's status, bin/session.mjs)
    this.play_index = null;    // S-PLAYSEQ: the index view's page (playindex.mjs IndexPage) while the view is open
    this.play_calendar = null; // S-PLAYSEQ: the calendar's page (CalendarPage; cells: the GUI's) while it is open
    this.play_place = null;    // S-PLAYSEQ: the size of the picture's place as startSingleFrame named it
    this.play_pixel = 1;       // S-PLAYSEQ: a panel pixel's width by its height, read at the play start
    this.play_nav = null;      // S-PLAYSEQ: the navigator's place on it, as setEnlargeViewArea named it
    this.play_zoom = NO_ZOOM;  // S-PLAYSEQ: the enlarged view: magnification, and place in steps (playzoom.mjs)
    this.play_frame = null;    // S-PLAYSEQ: the zoom frame on the whole picture, as play_zoom (getZoomFrame)
    this.rsb_head = null;      // S-PLAYSEQ: the copy of a freed RSB's head the notify gets (play_execute)
    this.erased = 0;           // H-OBJDEL: the pictures erased
    this.edited = 0;           // H-PLAYEDIT: the protections and share orders changed
    this.playrec = new PlayRecord(session, this, () => apiQueues().REC_EXEC_MAIN);   // H-PLAYREC (playrec.mjs): the sound memo's requests
    this.tra_deleted = 0;      // S-TRAACK: the requests deleted after their exec
    this.magnify = new LvMagnify(session);   // S-LVMAGNIFY (lvmagnify.mjs): magnify's requests among them
    this.peaking = new LvPeaking(session);   // S-LVPEAKING (lvpeaking.mjs): the Peaking button's
    this.outdev = null;        // S-OUTDEV (install, its rule): TRA 588 requests to take after the step
    this.outdev_done = [];     // S-OUTDEV: [device, second, CapIod's state after the event]
    this.hdmi_aud = null;      // S-HDMIAUD (install): the replies kept for the read, reply queue -> message
    this.hdmi_aud_answered = 0;   // S-HDMIAUD: the reply reads answered
    this.calib_answered = 0;   // A-HDMICAL: the predicate's reads of the calibration word answered
    this.outdev_prop = undefined;   // S-OUTDEV: the output-device property CapIod writes in the event (null: none yet)
    this.prop_follow = false;       // control camapp 3: S-PROP follows the property's writes (install; set below)
    this.aflock = false;       // S-AFLOCK: installed (with UI_OUT running); af_stage: null, 'ready' (S1 down),
    this.af_stage = null;      // 'focus' (the AF lock holds); aflock_fed: the END_FOCUS(OK)s fed so far (the player
    this.aflock_fed = 0;       // lists the stand-in once one was); 'finish': READY_FINISH with no AF (HALF_AF)
    this.standby_answers = 0;  // S-SEQSTANDBY: the gate's queries answered 101 so far
    this.end_answers = 0;      // S-SEQSTANDBY: endShootingService's gate answered with the standby so far
    this.end_refusals = 0;     // ... and left to the firmware's refusal
    this.defer = null;         // H-DEFERHOLD: DeferHold (not on E143 under control camapp 3)
    this.sound_due = 0;        // S-SNDLEVEL: the level requests to answer at the next tick, and
    this.sound_answers = 0;    // the readouts' ends notified so far
    this.service_starts = 0;   // S-RELSEQ: the shooting service's starts so far (SHOOTING_START)
    this.s1_af = null;         // S-RELSEQ: whether the release's S1 held ran an AF (HALF_AF); null with none held
    this.s1_waits = false;     // the sequence posted START_FOCUS for the S1 held, and the AF's result has not come yet (af_native)
    this.components = !!session.opts.camapp_components;   // S-BOOTDONE / S-CPU3: the HLS components run (control camapp 2)
    // control camapp 3: the components with the transaction path native (TRAACK_KEPT); tra_native: [id, caller, the
    // exec's result or null where its return was not observed] of each transaction handed to the exec
    this.native_tra = this.components && !!session.opts.camapp_native_tra;
    this.prop_follow = this.native_tra;
    this.livehist = new LiveHist(session);   // S-TRAACK's histogram of the live view (not under camapp 3)
    this.pictures = new PlayPictures(session);   // S-PLAYVIEW: the shown picture's file, decoded
    this.playhist = new PlayHist(session, this.pictures);   // S-PLAYSEQ's histogram of the picture shown
    this.play_box = null;      // S-PLAYVIEW: where the last request 8 or 13 has the picture, { box, screen }
    this.play_pose = null;     // S-PLAYVIEW: the camera's Orientation as the picture was drawn last (null: no turning)
    this.play_quarters = 0;    // S-PLAYVIEW: the quarter turns of the picture drawn last
    this.movie_play = null;    // S-MOVPLAY: the movie being played, { player, notify, head } (movie_start)
    this.movie_record = null;  // S-MOVPLAY: the layout of getMovieInfo's answer (movieInfoLayout), read at the first one
    this.movies_played = 0;    // S-MOVPLAY: the movies played to their end; movie_pictures: the pictures of the last one so far
    this.movie_pictures = 0;
    this.movie_heard = 0;      // S-MOVPLAY: the samples of sound played in the session
    this.play_unshown = null;  // S-PLAYVIEW: { path, why } of the picture on the screen that it cannot show, or null
    this.tra_native = [];
    this.tra_returns = new Map();
    this.posting_cbs = false;  // true while S-RELSEQ / S-AFLOCK is calling SHOOT_POST itself
    this.native_cbs = [];      // camapp 3: [cbsId, param] posted natively through SHOOT_POST (capped at TRA_NATIVE_LOG)
    this.native_cbs_step = new Set();   // camapp 3: CBS ids posted natively since the last key() step
    this.native_shot_started = false;   // camapp 3: native sequence posted START_SHOOTING_PICTURE and not yet END_SHOOTING_PICTURE
    this.hist_waits = 0;       // S-HISTWAIT: those run to their timeout, on a body without the unit
    this.hist_ends = 0;        // S-HISTEND: DISPLAY cmd 15's histogram waits the lab clock ran to the run's end
    this.hist_waited = [];     // camapp 3: [d0, lab ns] where each of cmd 15's histogram waits returned
    this.imgpro_inited = false; // camapp 3: H-IMGPROINIT done
    this.imglib = null;         // camapp 3 on the E118 family: S-IMGLIB's {fills, last} (imglib.mjs)
    this.boot_part_set = false; // camapp 3 on E120: S-USTART5 done
    this.stage9_set = false;    // camapp 3: S-STAGE9 done (not where H-SEG910's step set the bit)
    this.media = null;         // S-MDACTRL / S-MEDIA (media.mjs): with the file system native
    // subject.mjs: subject detection's frames, on a body that gives its facts (models.mjs subject; on E146 and E147 the
    // rule's, src/fw/facts.mjs mdetFacts): S-SUBJECT's writes
    // where MDET_DL does not run natively, else the setting, the live condition and the placement S-TAKEMDET and S-DML use
    const subjectF = MODEL_INFO.subject ?? FACTS[MODEL]?.subject, mdetF = MODEL_INFO.mdet ?? FACTS[MODEL]?.mdet;
    this.subject = subjectF ? new SubjectFrames(session, this, subjectF, (mode) => this.frame_mode(mode), FRAME_MODE_AF) : null;
    // S-TAKEMDET / S-MDETDL / S-LEARNDATA (mdet.mjs): CPU 3's MDET_DL natively with S-DML, on a body that gives its
    // facts (models.mjs mdet) and the subject ones; df_bits: DISP_FRAME's bits a nested drain left (S-CPU3)
    this.mdet = mdetF && this.subject ? new MdetDl(session, this, mdetF) : null;
    this.take_mode = null;     // S-TAKEFRAME: the frame mode last set
    this.df_bits = 0;
    this.take = null;          // the TAKE probe (take.mjs, --take probe): TAKE_FUNC and TAKE_FUNC_CP natively
    // the play module natively (playmod.mjs: the Player's camapp_play_native, under control camapp 3 only)
    this.play_native = this.native_tra && !!session.opts.camapp_play_native ? new PlayModule(session, this) : null;
    this.shoot_mode = false;   // S-BOOTDONE: 420 sent
    this.boot_finished = false; // S-BOOTDONE: the category left its state 3
    this.started = false;
    this.expose_deferred = false;   // S-EXPOSE: the start's step ended before the shooting screen (pump)
    this.planned_for = null;        // S-EXPOSE: the scene's brightness, zoom and focus the last plan was made for
    this.metered = 0;               // S-METER: the frames the firmware's job has metered
    this.planned_light = null;      // S-AELOOP: the scene's light the last plan was made for (light_key)
    this.planned_at = 0;            // ... and its lab time (ns)
    this.planned_locked = false;    // ... and whether the AE was locked then
    this.plans_looped = 0;          // S-AELOOP: the plans made between inputs
    this.filmed_light = null; this.filmed_at = 0; this.lights_filmed = 0;   // S-AELOOP in a recording (film_light): the light last looked at, when, how often
    this.ae_written = null; this.ae_kept = null;    // ... the AE result's record last written, and the shown plan's
    this.smooth = null; this.smoothed = 0;          // S-AESMOOTH: where the exposure is on its way, and the filter's turns
    this.plan_took = null;                          // ... the BV the shown plan's calculation took (plan_bv)
    this.eased = 0;                                 // ... and how often that moved the picture's exposure
    this.s1_held_light = false;     // A-AELOCKOLD: S1 kept the exposure though the light had changed
    this.plans_followed = 0;        // S-EXPOSE: the firmware's own plans taken on the setting screens (plan_follow)
    this.shooting = false;     // S-RELSEQ: the shooting service runs
    // S-SHUTTERSND (shuttersnd.mjs): the mechanical shutter's sound at each release, where the host plays sound
    // and TAKE's shutter mode at each release whose Standby ran: none at the electronic shutter (shutterModeSite)
    this.shutter_sound = session.audio ? new ShutterSound(session.audio, () => session.audio_hw?.drain(),
      { site: shutterModeSite(session.tables.v), read: (w) => session.lab.sim.read(w, 1)[0] }) : null;
  }
  // S-CAMAPP: run inside the session's step 'camapp start'.
  start() {
    const s = this.s, lab = s.lab;
    for (const e of CA_TASK_ENTRIES) lab.lt.allow.add(e);
    // a ported model's: every module-9 read of its build (fact app.module9_readers, src/fw/facts.mjs); E143's: those
    // its application reaches (CA_MODULE9_READERS)
    for (const r of [...CA_MODULE9_READERS, ...fact('app.module9_readers', [])]) lab.takeover_allowed.add(r);
    if (this.native_tra) for (const r of CMP_MODULE9_READERS) lab.takeover_allowed.add(r);
    if (this.native_tra && s.native_boot_through) for (const r of CMP_MODULE9_READERS_KIND0) lab.takeover_allowed.add(r);
    lab.prop_sites.push(CA_PROP_SITE);
    this.shutter_sound?.attach(lab);                                               // S-SHUTTERSND: Standby's runs
    this.install();
    if (this.fixed_output !== null && s.asked === 'evf') s.eye_at_start();   // H-EYESTATE
    if (this.native_tra) this.imgpro_init();                                       // H-IMGPROINIT, S-STAGE9
    // S-CARD: the slots' HLS mount states, 8 for both: the media manager's start leaves an empty second slot's at 8
    // too, its mount process ended (X under control camapp 3, docs/hle-gaps/4.8.md 4.8.12)
    for (const a of CARD_STATE) lab.sim.write(a, pack('<I', CARD_MOUNTED));       // S-CARD
    // S-CARD: the media status (NOT_PRESENT where the first slot is empty at the start, PROTECT where its card is
    // locked, storage.mjs; media.mjs)
    lab.sim.write(CARD_STATUS, pack('<I', !s.storage ? CARD_STATUS_OK : s.storage.card.present ? mountedStatus(s.storage.drive_status) : MEDIA_NOT_PRESENT));
    // S-CARD: the second slot's media status on dual-slot bodies where no media manager runs (camapp 1 / 2);
    // under control camapp 3 the firmware's own media manager writes it (docs/hle-gaps/4.8.md 4.8.3)
    if (s.storage?.second && !this.native_tra) {
      this.card_status(slotMediaStatus(!!s.storage.second.card?.present, s.storage.second.mounted, s.storage.second.drive_status), 1);
    }
    this.media?.flags();                                                            // and the media flags (media.mjs)
    if (!s.storage) lab.sim.write(CARD_DETECT.table, pack('<H', CARD_INSERTED));    // natively: the DCF card-in (storage.mjs)
    if (this.slens()) {                                                             // S-LENS
      lab.sim.write(LENS_ATTACHED, Uint8Array.of(1));
      lab.sim.write(LENS_READY, Uint8Array.of(1));
      const lock = LENS_LOCK ?? (this.native_tra ? LENS_LOCK_OLD : null);
      if (s.slens_locked && lock !== null && s.opts.mutant !== 'no-lenslock') lab.sim.write(lock, pack('<H', 1));
    }
    const rv = fact('recview', RECVIEW_E143);                                       // S-RVSTANDBY
    if (rv) lab.sim.write(rv.word, pack('<I', rv.standby));                         // (null: no rec view word read, facts.mjs)
    // S-DISPFRAME, where the port places DISP_FRAME's start and loop (the E118 family's three cores run no CPU 3 task
    // and the port places only some of them, X; whether and where it draws its AF frames is ?)
    if (this.s.cpu3) this.dispframe_native();                                      // --cpu3 native: on core 3
    else if (DF_FUNCTIONS.every((a) => !isUnmapped(a))) this.dispframe_start();
    else if (framePlaneFact()?.uploads[PLANE_AF_MODE - 1]) this.dispframe_task();     // H-DFTASK
    if (this.slens()) this.lens_mount();                                            // S-LENS
    if (LENS_FOCAL?.zoom) lab.sim.write(LENS_FOCAL.zoom.word, Uint8Array.of(1));    // S-ZOOMNO
    if (LENS_FOCAL) this.zoom = 0;                                                  // (builtin_zoom)
    // the event broker's init before the HighLevel steps, as the boot runs them: its wrapper is called from a start
    // task that runs before the one that creates and inits the HighLevel object (E143: USRSTART2, then USRSTART4 at
    // 0x501e9dbc / 0x501e9dd1, with all of USRSTART3 between; the 18 other bodies' images hold the three calls after
    // boot marks of the same start functions, 2 or 3 and then 4: docs/hle-gaps/4.6.md 4.6.3). Until 2026-11-11 the lab
    // ran it after them, and its clear undid the one broker state the HighLevel init sets, the flag byte the broker's
    // publish path tests (4.6.3: the default sessions differ only in instruction counts, X)
    lab.call(BROKER_INIT, null, null, null, 2000000);
    s.settle('S-CAMAPP broker');
    lab.call(HL_CREATE, null, null, null, 2000000);
    // camapp 3: the OXF main thread runs before HL_INIT, whose TRA 415 waits in the receiver for its answer
    // (TRAACK_KEPT's comment)
    if (this.native_tra) { this.boot_part(); this.highlevel_main(); }
    lab.call(HL_INIT, null, null, null, 2000000);
    s.settle('S-CAMAPP HighLevel');
    this.boot_done();                                                               // S-BOOTDONE: the camera base's 415
    if (this.components && !this.native_tra) {
      this.highlevel_main();
      this.boot_done();
    }
    this.take?.bring_up();                                                          // H-TAKEINIT (take.mjs)
    const tid = [...lab.nk.tasks()].filter(([, [e]]) => e === CA_MAIN).map(([t]) => t);
    if (tid.length !== 1) throw new FirmwareError(`S-CAMAPP: static tasks with entry ${h8(CA_MAIN)}: ${tid}`);
    const [rc] = lab.nk.svc('act_tsk', { d0: tid[0] });
    if (rc !== 0) throw new FirmwareError(`S-CAMAPP: act_tsk(${tid[0]}) = ${rc}`);
    s.settle('S-CAMAPP CA_MAIN');
    s.loader?.reach(2, 'USTART5\'s steps');                                         // PLAY_MAIN's start is USTART5's
    this.play_native?.start();                                                      // H-PLAYSTART, H-MOVPSTART (playmod.mjs)
    lab.gui_await();                                                                // H-GUIBYAPP
    this.pump();
    this.frame_mode(FRAME_MODE_AF);                                                 // S-TAKEFRAME
    this.started = true;
    if (s.opts.mutant !== 'no-scenestart') {                                        // S-EXPOSE at iAUTO
      const c = ruleOf(lab.image, 'sceneStart', () => sceneStart(lab.image));
      lab.call(c.init, { d0: c.scene }, null, c.save, 200000);
    }
    this.expose_deferred = this.expose() === null;                                  // S-EXPOSE (or at the screen, pump)
  }
  // camapp 3: H-IMGPROINIT (the image library's init in part) and S-STAGE9 (the image's stage 9 readied); see
  // IMGPRO_IRQ_ATTACH's comment
  // On the E118 family, whose board has another block in that unit's place, S-IMGLIB instead (imglib.mjs)
  imgpro_init() {
    const lab = this.s.lab, unit = lab.sim.m.devices.imgpro;
    if (!unit && this.s.opts.mutant !== 'no-imglib') {   // (the mutant: test/test_takeold.mjs)
      this.imglib = installImageLibrary(lab);
      if (!this.imglib) throw new FirmwareError('H-IMGPROINIT: the board has no imgpro unit (src/fw/board.mjs imgpro)');
    }
    const inits = unit ? [IMGPRO_IRQ_ATTACH, IMGPRO_IDS_CLEAR, ...(unit.cfg.layout === 1 ? [IMGPRO_UNIT_INIT] : [])] : [];
    for (const fn of inits) lab.call(fn, null, null, null, 200000);
    if (unit && (unit.powered || unit.runs)) throw new FirmwareError(`H-IMGPROINIT: the unit's init left it ${unit.powered ? 'powered' : 'with a run'}`);
    const attached = unit ? `the library's IRQs attached${inits.length === 3 ? ', the unit\'s init run' : ''}` : 'the library\'s fills taken (S-IMGLIB)';
    this.imgpro_inited = !!unit;
    if (bootFacts().stage === null) {                    // (the E118 family's image has no stage word: facts-system.mjs bootState)
      this.log.push(['imgpro', `${attached}; no stage word`]);
      return;
    }
    const at = bootFacts().stage + ((STAGE_PLAY - 1) >> 3), bit = 1 << ((STAGE_PLAY - 1) & 7), b = lab.sim.read(at, 1)[0];
    // H-SEG910 (CPU 1 native): segment 9's step set the bit at the bring-up; any other setter is an error
    const native = !!this.s.loader || this.s.cpu1?.segs_after8?.some((x) => x.n === STAGE_PLAY);   // (--loader native: src/lab/loader.mjs)
    if (b & bit) {
      if (!native) throw new FirmwareError(`S-STAGE9: the stage word ${h8(bootFacts().stage)} has stage ${STAGE_PLAY}'s bit before the start`);
      this.log.push(['imgpro', `${attached}; stage ${STAGE_PLAY} ready (${this.s.loader ? 'the loader' : 'H-SEG910'})`]);
      return;
    }
    if (this.s.loader) {                                 // USTART_L2 brings section 9 beside this start (H-LOADHOLD)
      this.log.push(['imgpro', `${attached}; stage ${STAGE_PLAY} left to the loader`]);
      return;
    }
    if (native) throw new FirmwareError(`S-STAGE9: segment ${STAGE_PLAY}'s step ran (H-SEG910) and the stage word ${h8(bootFacts().stage)} lacks its bit`);
    lab.sim.write(at, Uint8Array.of(b | bit));
    this.stage9_set = true;
    this.log.push(['imgpro', `${attached}; stage ${STAGE_PLAY} readied`]);
  }
  // S-USTART5 (E120, camapp 3): the application's first report to the boot counted as given (src/fw/facts-bootpart.mjs)
  boot_part() {
    const lab = this.s.lab, f = ruleOf(lab.image, 'bootPart', () => bootPart(lab.image));
    if (!f || this.s.opts.mutant === 'no-ustart5') return;                           // (the mutant: test/test_takeold.mjs)
    lab.sim.write(f.word, pack('<I', lab.sim.u32(f.word) | f.mask));
    this.boot_part_set = true;
    this.log.push(['boot', `the report ${h8(f.mask)} counted as given in ${h8(f.word)} (S-USTART5)`]);
  }
  // S-CAMAPP: act_tsk of the OXF main thread (task 57, HIGHLEVEL_MAIN), then a settle
  highlevel_main() {
    const s = this.s, lab = s.lab;
    const hl = [...lab.nk.tasks()].filter(([, [e]]) => e === HL_MAIN).map(([t]) => t);
    if (hl.length !== 1) throw new FirmwareError(`S-CAMAPP: static tasks with entry ${h8(HL_MAIN)}: ${hl}`);
    const [hrc] = lab.nk.svc('act_tsk', { d0: hl[0] });
    if (hrc !== 0) throw new FirmwareError(`S-CAMAPP: act_tsk(${hl[0]}) = ${hrc}`);
    s.settle('S-CAMAPP HIGHLEVEL_MAIN');
  }
  // S-LENS applies on a body with a lens mount whose lens does not run natively (play.mjs lens, lens.mjs)
  slens() { return LENS_MOUNT && !this.s.lens; }
  // the lens S-LENS mounts: the session's lens model (play.mjs lens_model, lenses.mjs), the 12-40 when none is asked
  // for
  lens_spec() { return this.s.lens_model ?? lensOf(); }
  // S-LENS: a zoom entry, the step z's focal length and apertures, at `at` (L_FLenc, L_APmin, L_APmax, L_APACTmin,
  // L_APACTmax: the widest and the narrowest aperture twice, APEX x 256)
  lens_entry(at, z) {
    const L = this.lens_spec(), sim = this.s.lab.sim, [wide, narrow] = apertures(L, z);
    sim.write(at, pack('<H', focalOf(L, z)));
    for (let k = 0; k < 4; k++) sim.write(at + 2 + 2 * k, pack('<H', k % 2 ? narrow : wide));
  }
  // S-LENS: the lens mounted (see S-LENS above), at its wide end
  lens_mount() {
    const lab = this.s.lab, sim = lab.sim, L = this.lens_spec();
    const u16 = (v) => pack('<H', v & 0xFFFF);
    if (L.record.length >= LENS_NAME_BYTES) throw new FirmwareError(`S-LENS: the lens name ${JSON.stringify(L.record)} does not fit the record's ${LENS_NAME_BYTES} bytes with its end`);
    const [wide] = apertures(L, 0);
    sim.write(LENS_VALID, Uint8Array.of(1));
    const record = lensStatic();
    sim.write(LENS_RECORD, pack('<I', record));
    sim.write(LENS_STATE, pack('<I', 0x8000));                    // L_STATUS_M
    sim.write(LENS_STATE + 12, u16(wide));                        // L_APACTnow: wide open
    sim.write(LENS_STATE + 14, u16(wide));                        // L_APACTnow(infinity)
    sim.write(LENS_CHARACTER + 4, Uint8Array.from(L.id));         // L_ID[]
    const name = new Uint8Array(LENS_NAME_BYTES);                 // L_NAME[], its end and the rest 0
    name.set(Array.from(L.record, (c) => c.charCodeAt(0)));
    sim.write(LENS_CHARACTER + 10, name);
    sim.write(LENS_CHARACTER + 42, Uint8Array.of(L.zoom.length));  // L_ZMENCdiv: the zoom entries
    sim.write(LENS_CHARACTER + 48, u16(focalOf(L, 0)));           // L_FLwide
    sim.write(LENS_CHARACTER + 50, u16(focalOf(L, L.zoom.length - 1)));  // L_FLtele
    this.lens_entry(LENS_ZOOM_ENTRY, 0);                          // the current zoom entry: the wide end's
    lab.call(LENS_COMMIT_STATE, null, null, null, 200000);
    lab.call(LENS_COMMIT_CHARACTER, null, null, null, 200000);
    const table = lensZoomTable();
    L.zoom.forEach((fl, i) => { if (i) this.lens_entry(record + table + 16 * i, i); });
    this.zoom = 0;
    this.focus_mm = null;
    for (const f of LENS_DERIVE) lab.call(f, null, null, null, 200000);
  }
  // S-CARD: the lens's focal length in mm now (a capture's): the native lens's zoom (lens.mjs), S-LENS's zoom step, or
  // on a body with a built-in lens what the getter its EXIF set calls answers, run natively (LENS_FOCAL: hundredths of
  // a mm at the zoom step builtin_zoom left; 4.5 mm at the start); null where neither is (none of the 19)
  lens_focal() {
    if (this.s.lens) return this.s.lens.mcu.focal();
    if (this.slens()) return this.lens_spec().zoom[this.zoom];
    if (!LENS_FOCAL) return null;
    return (this.s.lab.call(LENS_FOCAL.getter, null, null, null, 2000000).d0 >>> 0) / 100;
  }
  // The lens's state at a capture, into the driver's capture snapshot (LENS_SNAPSHOT), which TAKE's fills of the shot
  // read: the native lens is asked for it by the driver's aperture module, as cam.c's still sequence asks (cam_lens's
  // request 131, with no completion, +0, as the lab waits for the answer itself); S-LENS has the driver copy the
  // state S-LENS wrote (I: the lens's answer would be that state). Called where S-TAKEPIC starts the capture of
  // TAKE_MAIN's still states and, on the older routes, before H-TAKEFILLS' lens fill (rec.mjs). The mutant
  // no-lenssnap: never, the snapshot as the lens module's init and the lens's start left it (test/test_lenssnap.mjs's
  // control)
  lens_snapshot() {
    const s = this.s, lab = s.lab, P = LENS_SNAPSHOT;
    if (s.opts.mutant === 'no-lenssnap') return;
    if (!s.lens) { if (this.slens()) lab.call(P.copy, null, null, null, 200000); return; }
    // (E118, whose driver has that request as an entry of its own: src/fw/models.mjs lens_driver snapshot)
    const own = MODEL_INFO.lens_driver?.snapshot;
    if (own) { lab.call(own, null, null, null, 200000); s.settle('S-TAKEPIC: the lens\'s state at the capture'); return; }
    const block = new Uint8Array(P.block);
    block.set(pack('<H', P.kind[1]), P.kind[0]);
    lab.call(P.aperture, { a0: lab.alloc(block, 4) }, null, null, 2000000);
    s.settle('S-TAKEPIC: the lens\'s state at the capture');
    if (lab.sim.read(P.busy, 1)[0]) throw new FirmwareError(`S-TAKEPIC: the aperture module ${h8(P.aperture)} is still busy (${h8(P.busy)}) after the lens's state for the capture`);
  }
  // the driver's widest apertures from the lens's record, which the shot's lens fill of the E118 family reads
  // (facts-takeold.mjs lensWidest): the driver derives them in the row LENS_DERIVE has the ends of. Called by rec.mjs
  // take_fills_old, as LENS_DERIVE itself is at the mount
  // (own: the bodies after that family, where one derivation gives them, facts-takemid.mjs; null where no rule reads it)
  lens_widest(own) {
    if (!this.slens()) return;
    if (own !== undefined) { if (own !== null) this.s.lab.call(own, null, null, null, 200000); return; }
    const lab = this.s.lab, [, first, , last] = LENS_DERIVE;
    this.widest ??= ruleOf(lab.image, `lensWidest:${first}:${last}`, () => lensWidest(lab.image, first, last));
    for (const fn of this.widest) lab.call(fn, null, null, null, 200000);
  }
  // S-CARD: the camera's clock now (a capture's) as its own read gives it (CLOCK_READ, run natively): {date: [year,
  // month, day, hour, minute, second], status}, or null on a build where the read is not placed
  clock() {
    if (isUnmapped(CLOCK_READ)) return null;
    const lab = this.s.lab, rec = lab.alloc(new Uint8Array(CLOCK_RECORD), 4);
    lab.call(CLOCK_READ, { a0: rec }, null, null, 2000000);
    const b = lab.sim.read(rec, CLOCK_RECORD);
    return { date: [b[0] | b[1] << 8, b[2], b[3], b[4], b[5], b[6]], status: b[CLOCK_STATUS] | b[CLOCK_STATUS + 1] << 8 };
  }
  // S-LENS: the zoom step nearest focal_mm (L_ZMENC), committed, and the driver's current focal length again. A
  // variable-aperture zoom reports with it the aperture wide open at that step (L_APACTnow) and the step's zoom entry,
  // and the driver's apertures and focal lengths are all derived again (LENS_DERIVE), so its widest aperture follows
  lens_zoom(focal_mm) {
    const lab = this.s.lab;
    if (this.s.lens) {                                              // the native lens: its zoom ring (lens.mjs)
      // (the start's move plans once more only for a lens whose widest aperture follows the zoom: with the default
      // 12-40 the start's plan is the later ones', X, E143, Av 1276; with the 12-50 it was the wide end's, Av 1358 for
      // 1497)
      if (this.s.lens.zoom(focal_mm) && (this.plan || varies(this.lens_spec()))) this.s.lens_moved();
      return;
    }
    if (!LENS_MOUNT) { this.builtin_zoom(focal_mm); return; }
    const z = stepOf(this.lens_spec(), focal_mm);
    if (z === this.zoom) return;
    const L = this.lens_spec(), moves = varies(L);
    lab.sim.write(LENS_STATE + 4, Uint8Array.of(z));
    if (moves) {
      const wide = pack('<H', apertures(L, z)[0]);
      lab.sim.write(LENS_STATE + 12, wide);
      lab.sim.write(LENS_STATE + 14, wide);
      this.lens_entry(LENS_ZOOM_ENTRY, z);
    }
    lab.call(LENS_COMMIT_STATE, null, null, null, 200000);
    for (const f of moves ? LENS_DERIVE : [LENS_FOCAL_NOW]) lab.call(f, null, null, null, 200000);
    this.zoom = z;
  }
  // S-ZOOMDRV on a body with a built-in lens (LENS_FOCAL): the zoom step nearest focal_mm where the firmware's focal
  // length getter reads it, the TG-5's zoom number byte (1..21) or the TG-7's position word (the step's position in its
  // table), as the zoom task the lab does not run would leave it
  builtin_zoom(focal_mm) {
    const L = this.s.scene_lens, F = LENS_FOCAL, lab = this.s.lab;
    if (!L || !F) return;
    const z = stepOf(L, focal_mm);
    if (z === this.zoom) return;
    if (F.zoom) lab.sim.write(F.zoom.word, Uint8Array.of(z + 1));
    else if (F.position) lab.sim.write(F.position.word, lab.sim.read(F.position.table + 2 * z, 2));
    this.zoom = z;
  }
  // S-LENS: the scene's focus distance in the driver's state block (LENS_FOCUS), committed to the record; a native lens
  // moves its focus group there (lens.mjs)
  lens_focus(focus_m) {
    if (this.s.lens) { this.s.lens.focus(focus_m); return; }
    if (LENS_FOCUS === null || !this.slens()) return;
    const mm = Math.min(Math.round(focus_m * 1000), 0xFFFFFFFE);    // 0xffffffff is the driver's "no distance"
    if (mm === this.focus_mm) return;
    const lab = this.s.lab;
    lab.sim.write(LENS_STATE + LENS_FOCUS, pack('<I', mm));
    lab.call(LENS_COMMIT_STATE, null, null, null, 200000);
    this.focus_mm = mm;
  }
  // Whether the GUI is on a screen the camera plans its exposure on: the shooting screen, or the live view under the
  // choice of the ART filter or the scene (docs/hle-gaps/4.4.md 4.4.13)
  exposes() {
    const lab = this.s.lab, st = lab.state();
    return st === STATE_SHOOTING || (this.s.opts.mutant !== 'no-exposepick' && MODE_PICK_STATE.test(lab.state_names.get(st) ?? ''));
  }
  // Whether the GUI is on a screen over the live view where the camera itself plans again as a setting changes
  // (SETTING_STATE), the choice screens of ART and SCN apart, which exposes() has; the mutant no-exposeset: never
  // (test/test_expose.mjs's control)
  setting_screen() {
    const lab = this.s.lab, name = lab.state_names.get(lab.state()) ?? '';
    return this.s.opts.mutant !== 'no-exposeset' && SETTING_STATE.test(name) && !MODE_PICK_STATE.test(name);
  }
  // S-EXPOSE: the camera's exposure plan for the scene's brightness; null before the application has started or off
  // the screens it plans on (exposes; the last plan stays). On a setting screen over the live view the plan is the one
  // the firmware's own run left (plan_follow), and the lab's run is due only where what it plans from has changed: the
  // scene's brightness or the lens's zoom or focus
  // release: S-RELSEQ's own ask within a release, whatever the screen (S-AEBKT)
  // While a movie records the AE result stays (film_light), and the calculation alone runs, for a dial turned; the frames'
  // exposure is that of the light now
  expose(release = false) {
    const s = this.s, lab = s.lab;
    if (!this.started) return this.plan ?? null;
    const sc = s.scene ?? SC.startScene(s.scene_lens), frame = this.meters(sc);
    const planned_for = [sc.ev, sc.lens.focal_mm, sc.lens.focus_m, ...(frame ? [SC.sceneKey(sc, 'subject'), this.meter_place()] : [])].join();
    if (!release && !this.exposes() && !(this.plan && this.setting_screen() && planned_for !== this.planned_for)) { this.plan_follow(); return this.plan ?? null; }
    if (this.aebkt) this.aebkt_sync();
    // the AE locked at the last plan and still: its AE result stays, and the calculation alone runs (a dial turned)
    const locked = this.ae_locked(), kept = locked && this.planned_locked && !!this.plan, filmed = !release && this.films_light(), held = kept || filmed;
    if (held && AE_METER_OLD !== null && this.light_key(sc) !== this.planned_light) this.s1_held_light = true;
    this.planned_for = planned_for;
    this.planned_at = lab.lab_time();
    this.planned_locked = locked;
    if (!held) this.planned_light = this.light_key(sc);
    if (!filmed) this.filmed_light = null;
    this.lens_zoom(sc.lens.focal_mm);
    if (s.opts.mutant !== 'no-lens-focus') this.lens_focus(sc.lens.focus_m);
    const level = Math.round((sc.ev - 5) * 256), bv = held ? this.plan.bv : frame ? this.meter(sc, level) : level;
    if (held || !frame) {
      if (filmed && !kept) this.ae_again();
      else if (!held && AE_RESULT && s.opts.mutant !== 'no-aewriter') this.ae_write(this.ae_record(level));
      else if (!held) for (const id of BV_OBJECTS) lab.call(PROP_SET, { d0: id, d1: 0, a0: 0, a1: level & 0xFFFF }, null, null, 2000000);
      lab.call(EXPOSE_CALC, { d0: 0 }, null, null, 20000000);
    }
    s.settle('S-EXPOSE');
    if (!held) this.ae_kept = this.ae_written;
    this.expose_deferred = false;
    this.merge_plan();
    this.plan_take(bv, this.plan_read());
    // (where the plan is not that of the light now, or the metering may have been set anew)
    if (filmed && (this.filmed_light !== null || this.meters(sc) || this.light_key(sc) !== this.planned_light)) this.film_light(true);
    return this.plan;
  }
  // S-AELOOP: whether TAKE_EXPOSE holds the AE result (S1 down); the mutant no-aelock: never
  // (test/test_aeloop.mjs's control). On the bodies before E143 TAKE_EXPOSE does not run in the lab and its word stays 0:
  // there S1 down is the lock, but in a recording (A-AELOCKOLD in the header)
  ae_locked() {
    if (this.s.opts.mutant === 'no-aelock') return false;
    if (AE_METER_OLD !== null) return this.s.pressed.has('s1') && !this.filming();
    return AE_LOOP !== null && this.s.lab.sim.u32(AE_LOOP.lock) === 1;
  }
  // ... and what of the scene the plan's brightness comes from
  light_key(sc) { return this.meters(sc) ? `${sc.ev} ${SC.sceneKey(sc, 'subject')}` : String(sc.ev); }
  // The plan made again between inputs (S-AELOOP in the header), true where it was. No call and no lab time but then.
  // Not in a release, a recording or with a finger down, where the camera's own flow has the exposure; with S1 down not
  // while the AE is locked. The mutant no-aeloop: never (test/test_aeloop.mjs's control)
  ae_loop() {
    const s = this.s, sc = s.scene, lab = s.lab;
    if (!sc || !this.plan || !this.started || this.expose_deferred || lab.lab_time() < this.planned_at + AE_LOOP_NS || s.opts.mutant === 'no-aeloop') return false;
    if (this.light_key(sc) === this.planned_light && !(SC.moves(sc) && this.meters(sc))) return false;
    if (!this.exposes() && !this.setting_screen()) return false;
    if (s.pressed.has('s2') || this.finger_down() || this.timed.length) return false;
    if (this.filming()) return false;
    if ([this.timer, this.bulb, this.series, this.procap, this.takepic_run, this.takepic_held, this.takepic_due].some((x) => (x ?? null) !== null)) return false;
    if (AE_LOOP !== null) { const phase = lab.sim.read(AE_LOOP.state, 1)[0]; if (phase === PHASE_MOVIE || phase & PHASE_NO_PLAN) return false; }
    if (this.ae_locked()) { this.s1_held_light ||= AE_METER_OLD !== null; return false; }
    this.expose(true);
    this.plans_looped += 1;
    return true;
  }
  // how often the exposure has been looked at or moved: a slice in which this changes is one that --replay runs at the same
  // time (play.mjs idle_slice), as the next look and the filter's turns count from there
  exposure_acts() { return this.plans_followed + this.plans_looped + this.lights_filmed + this.smoothed + this.eased + (this.s.scene_light?.live?.acts ?? 0); }
  // S-EXPOSE's AE result: a record in the lab's scratch memory with bv as each of its BVs and no face; its address
  ae_record(bv) {
    const rec = new Uint8Array(AE_RECORD_BYTES), dv = new DataView(rec.buffer);
    for (const k of AE_BVS) dv.setInt16(AE_RESULT[k], bv, true);
    for (const [k, v] of Object.entries(AE_NO_FACE)) dv.setInt16(AE_RESULT[k], v, true);
    return this.s.lab.alloc(rec, 32);
  }
  // the record's values into the AE result's objects, by the firmware's writer, whose second argument, the callback's
  // two status bytes (the objects 0xc0d1 and 0xc0e1), is 0 as the start leaves them
  ae_write(record) {
    const lab = this.s.lab;
    if (AE_SMOOTH !== null) this.ae_written = Uint8Array.from(lab.sim.read(record, AE_KEPT_BYTES));
    lab.call(AE_RESULT.writer, { a0: record, a1: lab.alloc(new Uint8Array(4), 4) }, null, null, 2000000);
  }
  // the shown plan's AE result written again, for the calculation to run on
  ae_again() {
    const rec = new Uint8Array(AE_RECORD_BYTES);
    rec.set(this.ae_kept);
    this.ae_write(this.s.lab.alloc(rec, 32));
  }
  // S-METER: whether the camera meters the scene's frame here (its meter 'frame'); can_meter: whether this body can
  can_meter() { return (AE_METER ?? AE_METER_OLD) !== null && AE_RESULT !== null; }
  meters(sc) { return sc.meter === 'frame' && this.can_meter(); }
  // S-METER: the frame metered and planned until the plan takes the BV the frame was exposed for; the BV it took.
  // level: the scene's EV as a BV, the exposure of the first frame (so a scene of that level alone needs no second)
  meter(sc, level) {
    const s = this.s, lab = s.lab, [w, h] = s.lv_frame(), grid = this.meter_grid(), at = this.meter_place();
    const light = SC.sceneLight(sc, s.scene_step().t, h / w, { ...grid, spot: METER_SPOT, at });
    let std = level;
    for (let n = 0; n < METER_FRAMES; n++) {
      this.ae_write(AE_METER !== null ? this.meter_frame(light, level, std, grid) : this.meter_frame_old(light, level, std, grid, at));
      lab.call(EXPOSE_CALC, { d0: 0 }, null, null, 20000000);
      this.metered += 1;
      const bv = this.plan_bv();
      if (bv === std) break;
      std = bv;
    }
    return std;
  }
  // S-METER: where the spot is linked, [x, y] in fractions of the frame from its middle, or null for the middle: TAKE's
  // own answer for the metering mode and the spot's kind set (the AF target, or a place the user interface gave, where
  // the kind's link to the AF target is on and AF tracking off). Its other modes meter no spot and are not asked. The
  // mutant meter-centrespot leaves the spot in the middle (test/test_expose.mjs's control)
  meter_place() {
    const lab = this.s.lab, V = AE_METER?.place ?? AE_METER_OLD?.place, P = AE_METER !== null ? METER_PLACE : OLD_PLACE;
    if (!V?.fn || this.s.opts.mutant === 'meter-centrespot') return null;
    const go = (fn, regs) => lab.call(fn, regs, null, null, 2000000), mode = go(V.mode).d0 & 0xFF;
    if (mode !== METER_MODE_SPOT) return null;
    const block = lab.alloc(new Uint8Array(P.block), 32), kind = go(V.spot).d0 & 0xFF, back = AE_METER === null ? this.af_place() : null;
    go(V.fn, { a0: block, d0: mode, d1: kind });
    if (back) lab.sim.write(V.user, back);
    const b = lab.sim.read(block + V.at, 16), s16 = (o) => (b[o] | b[o + 1] << 8) << 16 >> 16;
    return b[P.kind] === 0 ? null : [s16(P.x) / P.of, s16(P.y) / P.of];
  }
  // The AF target handed to the placer of the bodies before E143. The AF task's state it asks is not up in the lab (E130
  // 0x5052cd4b and E144 0x5057dac0 answer "none" before the task has started; E118's 0x5045e0f6 scales by a ratio still 0),
  // so the lab answers as they do from the two properties they read: a target where the AF area is a single one (0x84d1
  // is 0: E118 0x5045e11e, E130 0x50670c88), the point 0x88b2 in the firmware's table, in percent of the picture. It
  // goes where the user interface's place does, unless that is set, and only for the call: the bytes to put back, or null
  af_place() {
    const lab = this.s.lab, { user, points } = AE_METER_OLD.place, go = (id) => lab.call(SETTINGS_READ, { d0: id, d1: 0, a0: 0 }, null, null, 2000000).d0;
    const was = Uint8Array.from(lab.sim.read(user, 8)), point = go(OLD_AF_POINT) & 0xFF;
    if (was[0] !== 0 || (go(OLD_AF_AREA) & 0xFF) !== 0 || point >= points.count) return null;
    const b = lab.sim.read(points.table + points.stride * point + points.at, 4), pc = (v, of) => Math.floor(v * 200 / of) - 100;
    const x = pc(b[0] | b[1] << 8, 640), y = pc(b[2] | b[3] << 8, 480);
    lab.sim.write(user, Uint8Array.of(OLD_KIND_USER, 0, x & 0xFF, x >> 8 & 0xFF, y & 0xFF, y >> 8 & 0xFF, 0, 0));
    return was;
  }
  // S-METER: the grid a frame is read out in, {cols, rows, field}: a still's, or, where the firmware says it is at
  // movie (the test its reader of the metering mode makes), the row its own functions pick for the movie mode set: the
  // mode and its resolution as TAKE reads them, the capture mode from an exposure packet made by hand with them (the
  // group word is EXP's, written for the call and put back), its kind and its row, without the tele-converter's column.
  // The mutant meter-stillgrid keeps the still's grid (test/test_expose.mjs's control)
  meter_grid() {
    const s = this.s, lab = s.lab, V = AE_METER?.movie;
    const still = { cols: METER_CELLS, rows: METER_CELLS, field: METER_FIELD, capture: 0 };
    if (AE_METER_OLD !== null && s.opts.mutant !== 'meter-stillgrid') return this.meter_grid_old() ?? still;
    if (!V || s.opts.mutant === 'meter-stillgrid') return still;
    const go = (fn, regs, stack = null) => lab.call(fn, regs, stack, null, 200000), word = (v) => pack('<I', v), P = METER_PACKET;
    if ((go(V.on).d0 & 0xFF) === 0) return still;
    const mode = go(V.mode).d0 & 0xFF, packet = new Uint8Array(280), pick = new Uint8Array(68);
    packet[P.mode] = mode;
    packet[P.size] = go(V.size, { d0: mode }).d0;
    packet[P.codec] = go(SETTINGS_READ, { d0: METER_CODEC, d1: 0, a0: 0 }).d0;
    const at = lab.alloc(packet, 4), out = lab.alloc(new Uint8Array(12), 4), group = lab.sim.read(V.group, 4);
    pick.set(word(at), 64);
    lab.sim.write(V.group, word(METER_GROUP_MOVIE));
    go(V.pick, { a0: lab.alloc(pick, 4), a1: out });
    lab.sim.write(V.group, group);
    const fps = lab.sim.read(out + 4, 2), kind = go(V.kind, { a0: at, d0: lab.sim.u32(out), d1: fps[0] | fps[1] << 8 }).d0;
    const row = lab.sim.read(go(V.row, { d0: kind }, word(0)).a0 >>> 0, 12), n = (k) => row[METER_KIND_ROW[k]] | row[METER_KIND_ROW[k] + 1] << 8;
    const [cols, rows, width, height] = ['cols', 'rows', 'width', 'height'].map(n), step = cols * width * 2 <= METER_SENSOR[0] ? 2 : 1;
    if (cols !== METER_CELLS || rows < 1 || rows > METER_CELLS) throw new FirmwareError(`S-METER: movie mode ${mode} has a grid of ${cols} x ${rows} cells (kind ${kind}), not 18 columns and up to 18 rows`);
    return { cols, rows, field: [cols * width * step / METER_SENSOR[0], rows * height * step / METER_SENSOR[1]] };
  }
  // The same on the bodies before E143, null where the camera is not at its movie position: the read-out of 14 rows for
  // the resolution of the movie mode set, both as TAKE reads them for EXP's packet (E130 0x5041599f, 0x504159e5), and its
  // capture mode, which tells the job. EXP takes the first read-out for the resolutions 3, 5 and 6 (Full HD), and for
  // one it does not know after a report, the second for 8 (4K), the third for 9 (C4K) (D: E144 0x5041ba0d, its table
  // 0x6057ee2c; the same on E125, E134, E137, E139, E140, E142 and E148). On E130 and E133 a flag of the packet that is
  // not read chooses between the first and the second for 8 (0x503f46bc), on E129, E132 and E145 the choice itself is not
  // read: the second, as the first has too few pixels for 4K (I). High speed's read-out has another grid, not modelled
  meter_grid_old() {
    const lab = this.s.lab, { place, movie, rows14 } = AE_METER_OLD, go = (fn, regs = {}) => lab.call(fn, regs, null, null, 2000000).d0;
    if ((go(place.on) & 0xFF) === 0) return null;
    const mode = go(SETTINGS_READ, { d0: OLD_MOVIE_MODE, d1: 0, a0: 0 }) & 0xFF, size = go(SETTINGS_READ, { d0: OLD_MOVIE_SIZE, d1: mode, a0: 0 }) & 0xFFFF;
    const n = Math.min(OLD_MOVIE_SIZES.indexOf(size) + 1, movie.grids.length - 1), [w, h] = movie.grids[n], [W, H] = movie.full, step = 2 * w <= W ? 2 : 1;
    return { cols: METER_CELLS, rows: OLD_MOVIE_ROWS, field: [w * step / W, h * step / H], capture: rows14[n] };
  }
  // One frame's evaluation by the firmware's job: the request with the light's grid and spot as a frame exposed for the
  // BV std gives them; the address of the AE result's record in it
  meter_frame(light, level, std, { cols, rows }) {
    const lab = this.s.lab, M = AE_METER, over = 256 * Math.log2(METER_FULL / METER_TARGET);
    const seen = (l) => Math.min(over, 256 * Math.log2(l) + level - std);           // 256 log2 of the light over the target's
    const raw = new Uint8Array(METER_ROW_BYTES * rows), cell = new DataView(raw.buffer);
    light.cells.forEach((l, k) => cell.setUint32(Math.floor(k / cols) * METER_ROW_BYTES + k % cols * METER_CELL_BYTES + METER_CELL_Y,
      Math.max(0, Math.round(METER_WORD + seen(l))), true));
    const size = M.state + 4, req = new Uint8Array(size), dv = new DataView(req.buffer), at = lab.alloc(req, 32);
    const buffer = (n) => lab.alloc(new Uint8Array(n), 32);
    dv.setInt16(M.std, std, true);
    dv.setInt16(M.cells, cols, true); dv.setInt16(M.cells + 2, rows, true);
    dv.setUint32(M.grid, lab.alloc(raw, 128), true);
    req[M.black] = METER_NO_BLACK;
    dv.setInt16(M.zoom, METER_ZOOM, true);
    dv.setInt32(M.offset, METER_WORD, true);
    const spots = [light.spot, ...(light.linked === null ? [] : [light.linked])];
    req[M.spots] = spots.length; req[M.spots + 1] = 1;                                // the areas, and valid
    req[M.spots + METER_LINKED] = spots.length - 1;                                   // the spot is the second's
    req[M.areas + 16] = METER_DEPTH;
    for (let c = 0; c < 4; c++) dv.setInt16(M.areas + M.area.gains + 2 * c, METER_GAIN, true);
    spots.forEach((l, k) => {
      const area = METER_SPOT_AREA + k, row = M.areas + 20 + area * M.area.row + M.area.row - 10;
      dv.setInt16(row, METER_SPOT_SIDE, true); dv.setInt16(row + 2, METER_SPOT_SIDE, true);
      const sum = Math.round(METER_SPOT_SIDE ** 2 / 4 * METER_TARGET * 2 ** (seen(l) / 256));
      for (let c = 0; c < 4; c++) dv.setUint32(M.areas + M.area.sums + 16 * area + 4 * c, sum, true);
    });
    // the record's three tables and CPU 2's, which the job fills and copies: the BVs, the clamped ones, the areas'
    for (const from of [116, M.buffers]) [METER_BVS, METER_BVS, METER_AREA_BVS].forEach((n, i) => dv.setUint32(M.record + from + 4 * i, buffer(n), true));
    dv.setUint32(M.state, 1, true);
    lab.sim.write(at, req);
    lab.calls(M.job, { a0: at }, undefined, undefined, 20000000);
    if (lab.sim.u32(at + M.state) !== 3) throw new FirmwareError(`S-METER: the metering job left its request in the state ${lab.sim.u32(at + M.state)}, not 3`);
    lab.sim.write(at + M.record + 120, new Uint8Array(4));                            // the writer keeps this pointer: none
    return at + M.record;
  }
  // The same by the job of the bodies before E143, which takes no argument: the request is four blocks its statics point
  // to, the record a static too. Both are put back as they were, and a copy of the record is given. capture: 0, a mode
  // with 18 rows and one frame on each body (rows14, frames2), or a movie's of 14 rows; no area is in use, so the spot is
  // the job's own window of 4 x 4 cells, in the grid's middle (E144 0x5040bcb0 on, its four corners with the weight 0)
  // or at `place` (meter_place); no face, no correction, nothing kept from a frame before
  meter_frame_old(light, level, std, { rows, capture } = { rows: METER_CELLS, capture: 0 }, place = null) {
    const lab = this.s.lab, sim = lab.sim, M = AE_METER_OLD, full = M.linear ? OLD_LINEAR_FULL : METER_FULL;
    const over = 256 * Math.log2(full / M.target), seen = (l) => Math.min(over, 256 * Math.log2(l) + level - std);
    const word = (l) => Math.max(0, Math.round(M.linear ? OLD_LINEAR * 2 ** (seen(l) / 256) : METER_WORD + seen(l)));
    const buffer = (n) => lab.alloc(new Uint8Array(n), 32), blocks = [0, 1, 2, 3].map(() => buffer(OLD_BLOCK)), [grid, settings, , exposure] = blocks;
    const frame = buffer(OLD_BLOCK), set = (at, v, n = 2) => sim.write(at, Uint8Array.from({ length: n }, (_, i) => Math.floor(v) >> 8 * i & 0xff));
    const words = new Uint32Array(OLD_COLS * rows * (OLD_PLANE + 1));
    light.cells.forEach((l, k) => { words[OLD_COLS * (OLD_PLANE * rows + Math.floor(k / METER_CELLS)) + k % METER_CELLS] = word(l); });
    const G = M.frame ? OLD_GRID.frame : OLD_GRID.own, planes = lab.alloc(new Uint8Array(words.buffer), 128);
    set(grid, METER_CELLS); set(grid + 2, rows);
    set(grid + G.words, planes, 4);
    for (const n of G.planes) set(grid + n, planes, 4);                               // the other grid and the gains, not in use
    set(M.frame ? frame + OLD_FRAME_REF : grid + G.ref, M.linear ? OLD_LINEAR : METER_WORD);
    if (M.frame) set(frame + OLD_FRAME_GRID, planes, 4);
    set(frame + M.zoom, METER_ZOOM);
    set(exposure, frame, 4);
    if (M.mode === 8) set(exposure + 4, buffer(16), 4);                               // whether to smooth: 2 would (E144 0x5042f2f9)
    set(exposure + M.mode, capture, 4);
    if (place !== null) {
      const at = M.frame ? frame + OLD_FRAME_PLACE : settings + M.use + 2;
      [OLD_KIND_AF, ...place.map((v) => Math.round(v * OLD_PLACE.of))].forEach((v, i) => set(at + 2 * i, v));
    }
    set(exposure + M.std, std);
    if (M.std2 !== null) set(exposure + M.std2, std);
    const statics = [[M.kind, 8], [M.request, 16], [M.record, OLD_RECORD]].map(([at, n]) => [at, Uint8Array.from(sim.read(at, n))]);
    sim.write(M.record, new Uint8Array(OLD_RECORD));
    set(M.record + AE_RESULT.spot, OLD_UNSET);
    [METER_BVS, METER_BVS, METER_AREA_BVS].forEach((n, i) => set(M.record + M.grids + 4 * i, buffer(n), 4));
    blocks.forEach((b, i) => set(M.request + 4 * i, b, 4));
    set(M.kind, 0, 4);
    lab.call(M.job, {}, null, null, 20000000);                                        // (a CALL with a frame, unlike E143's)
    const record = new Uint8Array(AE_RECORD_BYTES);
    record.set(sim.read(M.record, OLD_RECORD));
    for (const [at, was] of statics) sim.write(at, was);
    if (new DataView(record.buffer).getInt16(AE_RESULT.spot, true) === OLD_UNSET) throw new FirmwareError(`S-METER: the metering job ${MODEL} left no spot in its record`);
    record.fill(0, M.grids, M.grids + 12);                                            // the writer keeps the second pointer: none
    return lab.alloc(record, 4);
  }
  // the plan's [Tv, Av, Sv] as the firmware's last calculation left them
  plan_read() {
    const v = (k) => { const b = this.s.lab.sim.read(AE_PLAN + PLAN[k], 2); return ((b[0] | b[1] << 8) << 16) >> 16; };
    return [v('tv'), v('av'), v('sv')];
  }
  // the BV the calculation took of the AE result's, by the metering mode
  plan_bv() { const b = this.s.lab.sim.read(AE_PLAN + PLAN.bv, 2); return (b[0] | b[1] << 8) << 16 >> 16; }
  // the plan taken over: S-EXPOSE's and, with S-SCENE, the live view's exposure
  plan_take(bv, [tv, av, sv]) {
    const s = this.s, sc = s.scene ?? SC.startScene(s.scene_lens), old = this.plan, e = this.smooth;
    const took = AE_SMOOTH === null ? null : this.plan_bv(), stays = this.films_light() && bv === old.bv, other = stays && this.meters(sc) && took !== this.plan_took;
    this.plan_took = took;
    if (other) bv = took;                              // (the metering mode set anew in a recording: another of the kept result's BVs)
    this.plan = { bv, tv, av, sv, ...SC.apexExposure(tv, av, sv) };
    // BULB and TIME (Tv 0x8000, 0x50597033; docs/hle-gaps/4.3.md 4.3.76) plan no time: the live view keeps the time
    // that meters the scene at the plan's aperture and ISO (I: B's live view gain is not read), the shot its own
    if (tv === TV_OPEN) this.plan.shutter_s = SC.meteredShutter(sc, this.plan.aperture, this.plan.iso);
    if (s.scene) { s.scene.exposure.camera = { shutter_s: this.plan.shutter_s, aperture: this.plan.aperture, iso: this.plan.iso }; SC.touchScene(s.scene); }
    // in a recording that looked at another light since (film_light) the exposure is on its way to that one's: the plan's
    // step moves it, and where it goes stays
    const apart = stays && !other && this.filmed_light !== null && tv !== TV_OPEN && old.tv !== TV_OPEN;
    if (apart) this.smooth_take(e.bv, e.goal + tv + av - sv - (old.tv + old.av - old.sv));
    else this.smooth_take(bv, tv === TV_OPEN ? null : tv + av - sv);
    return this.plan;
  }
  // S-AELOOP while a movie records: the light has changed since the last look at it, at most every AE_LOOP_NS. There
  // EXP's loop goes on with every frame, but TAKE_EXPOSE's callback writes no AE result and plans nothing (0x505975d8), so
  // the plan and the screen's figures stay and only the exposure of the frames follows (S-AESMOOTH): the plan for the new
  // light is made and read, and the one shown made again behind it, in no lab time. Under the AE lock nothing. The mutant
  // no-filmae: never (test/test_aesmooth.mjs's control). now: an input's look (expose), whenever the last one was. Each
  // look that --replay has to make at the same time counts in lights_filmed (play.mjs idle_slice)
  film_light(now = false) {
    const s = this.s, sc = s.scene, lab = s.lab;
    if (!this.filming()) {
      // (a recording that ended before the light it had left was looked at again)
      if (this.filmed_light !== null && this.plan && sc && this.light_key(sc) === this.planned_light) {
        this.filmed_light = null;
        this.smooth_take(this.plan.bv, this.plan.tv + this.plan.av - this.plan.sv);
        this.lights_filmed += 1;
      }
      return false;
    }
    if (!this.films_light() || (!now && lab.lab_time() < this.filmed_at + AE_LOOP_NS) || this.ae_locked()) return false;
    const light = this.light_key(sc);
    if (!now && light === (this.filmed_light ?? this.planned_light) && !(SC.moves(sc) && this.meters(sc))) return false;
    const mt = lab.sim.m, held = mt?.machineTime ? mt.timeHold(true) : false;
    try {
      const level = Math.round((sc.ev - 5) * 256), frame = this.meters(sc), calc = () => lab.call(EXPOSE_CALC, { d0: 0 }, null, null, 20000000);
      const bv = frame ? this.meter(sc, level) : level;
      if (!frame) { this.ae_write(this.ae_record(level)); calc(); }
      const [tv, av, sv] = this.plan_read();
      this.ae_again();
      calc();
      this.smooth_take(bv, tv === TV_OPEN ? null : tv + av - sv);
    } finally { if (mt?.machineTime) mt.timeHold(held); }
    s.settle('S-AELOOP');
    this.filmed_light = light;
    this.filmed_at = lab.lab_time();
    this.lights_filmed += 1;
    return true;
  }
  // whether a movie records whose frames' exposure follows the light apart from the plan, which stays
  films_light() { return this.filming() && this.smooth !== null && this.ae_kept !== null && !!this.s.scene && !!this.plan && this.s.opts.mutant !== 'no-filmae'; }
  // S-AESMOOTH: a new exposure asked for, by the BV bv, which with the settings in use gives Tv + Av - Sv = goal (null
  // for BULB, whose live view has no such sum). The live view's own, `sum`, goes there with the filter's turns
  // (smooth_run); at the first one, or without the filter, it is there at once. A dial's step (the same BV) moves both.
  // The mutant no-aesmooth: never eased, as the lab was before (test/test_aesmooth.mjs's control)
  smooth_take(bv, goal) {
    const now = this.s.lab.lab_time(), e = this.smooth;
    if (AE_SMOOTH === null || AE_LOOP === null || !this.s.scene || this.s.opts.mutant === 'no-aesmooth') return;
    if (goal === null) { this.smooth = null; return; }
    if (e === null) { this.smooth = { bv, goal, sum: goal, at: now, frame: SMOOTH_FRAME_NS, turns: 0, movie: null, busy: false, rest: 0 }; return; }
    if (bv === e.bv) { e.sum += goal - e.goal; e.goal = goal; } else {
      this.smooth_run(true);
      Object.assign(e, { bv, goal, at: now, frame: this.smooth_frame(), turns: 0, busy: true, rest: 0 });
    }
    this.smooth_apply();
  }
  // ... the time from one frame to the next (A-AESMOOTH-1)
  smooth_frame() { return this.filming() && this.movframes ? 1e9 / this.movframes.fps : SMOOTH_FRAME_NS; }
  // ... the picture's exposure against the plan's, in EV (scene.mjs exposureOf), as `sum` has it
  smooth_apply() {
    const cam = this.s.scene?.exposure.camera, e = this.smooth;
    if (!cam || !this.plan || this.plan.tv === TV_OPEN) return;
    const ease = e === null ? 0 : (this.plan.tv + this.plan.av - this.plan.sv - e.sum) / 256;
    if ((cam.ease ?? 0) === ease) return;
    const { ease: was, ...plain } = cam;
    this.s.scene.exposure.camera = ease === 0 ? plain : { ...plain, ease };
    this.eased += 1;
    SC.touchScene(this.s.scene);
  }
  // S-AESMOOTH: the filter run for each frame since its last (A-AESMOOTH-1), with the exposure's context made for it by
  // the firmware's own filler and put back behind it, and a record with the BV and no face. EXP's loop does not filter
  // while the AE is locked (its request's +28, 0x5058deae): the exposure stays where it is. all: up to now, however
  // little it is, before another BV is asked for; it also brings the filter to rest at this BV first, where it has not
  // run yet or the camera went to or from movie since (EXP resets it there, 0x50590306). In no lab time
  smooth_run(all = false) {
    const s = this.s, lab = s.lab, e = this.smooth, V = AE_SMOOTH, now = lab.lab_time();
    if (e === null || !(e.busy || all)) return;
    const frame = this.smooth_frame();
    if (this.ae_locked() || (e.busy && frame !== e.frame)) { Object.assign(e, { at: now, frame, turns: 0 }); if (!all) return; }
    // (in whole steps from its start, so that where it is depends on the time alone, in a --replay too)
    const due = Math.floor((all ? now - e.at : Math.floor((now - e.at) / SMOOTH_STEP_NS) * SMOOTH_STEP_NS) / frame + 1e-6) - e.turns;
    if (!all && due < 1) return;
    const mt = lab.sim.m, held = mt?.machineTime ? mt.timeHold(true) : false;
    try {
      const go = (fn, regs, stack = null) => lab.call(fn, regs, stack, null, 2000000), s16 = (v) => v << 16 >> 16;
      const ctx = go(V.ctx).a0 >>> 0, was = Uint8Array.from(lab.sim.read(ctx, V.ctx_size)), movie = (go(AE_METER.movie.on).d0 & 0xFF) === 0 ? 0 : 1;
      const kind = go(AE_METER.place.mode).d0 & 0xFF;
      // (the filter's first turn in another metering mode goes to its BV at once, X: that is the new BV's, not one of the
      // frames that passed in the mode before)
      if (all && e.movie === movie && kind !== e.kind) return;
      e.kind = kind;
      go(V.fill, { a0: ctx, d0: movie });
      const plain = lab.sim.read(ctx + V.mode, 1)[0] === SMOOTH_UNSMOOTHED, rest = movie ? SMOOTH_REST.movie : SMOOTH_REST.still;
      const rec = new Uint8Array(AE_RECORD_BYTES), dv = new DataView(rec.buffer);
      dv.setInt16(AE_RESULT.esp, e.bv, true);
      for (const [k, v] of Object.entries(AE_NO_FACE)) dv.setInt16(AE_RESULT[k], v, true);
      rec[V.same] = lab.sim.read((go(V.other).a0 >>> 0) + V.other_at, 1)[0];
      const at = lab.alloc(rec, 32), stack = new Uint8Array(12);
      stack[(this.smooth_metering ??= ruleOf(lab.image, `smoothMetering:${V.filter}`, () => smoothMetering(lab.image, V.filter))) - 4] = kind;   // (the others 0: no face)
      const turn = () => {
        const b = lab.sim.read(V.state, 2), from = s16(b[0] | b[1] << 8), to = s16(go(V.filter, { a0: at, d0: e.bv, d1: SMOOTH_NO_FACE, a1: from }, stack).d0);
        go(V.set, { d0: to });
        e.rest = to === from ? e.rest + 1 : 0;
        if (to === e.bv || from === e.bv) e.sum = e.goal;
        else e.sum = e.goal + (e.sum - e.goal) * (e.bv - to) / (e.bv - from);
        this.smoothed += 1;
      };
      let turns = due;
      if (e.movie !== movie) {
        go(V.reset, { d0: e.movie === null ? 0 : 2 });
        Object.assign(e, { movie, sum: e.goal, rest: 0 });
        turns = Math.min(rest + 4, Math.max(4, due));                                // (the first turns set it to its zoom and metering)
      }
      if (plain) { go(V.set, { d0: e.bv }); Object.assign(e, { sum: e.goal, rest }); }
      for (; turns > 0 && e.rest < rest; turns--) turn();
      e.busy = e.rest < rest;
      if (e.busy) e.turns += due; else Object.assign(e, { at: now, turns: 0 });
      lab.sim.write(ctx, was);
    } finally { if (mt?.machineTime) mt.timeHold(held); }
    s.settle('S-AESMOOTH');
    this.smooth_apply();
  }
  // On a setting screen: the firmware's own plan, where it has made another since; true when it was taken. It reads
  // memory alone: no lab time, no call. After each input (expose) and each tick, as a held arrow key goes on changing
  // the value between inputs
  plan_follow() {
    if (!this.plan || !this.setting_screen()) return false;
    const { bv, tv, av, sv } = this.plan, now = this.plan_read();
    if (now[0] === tv && now[1] === av && now[2] === sv && (!this.s.scene || this.s.scene.exposure.camera)) return false;
    this.plan_take(bv, now);
    this.plans_followed += 1;
    return true;
  }
  // the VSC channels A19 and A20 are assumed on: the EVF's and the TFT's, and with the HDMI port channel 0, where the
  // same registers take the same forms (X, E143, E146 and E147: PLAY writes HILIGHT1 = 0 there, and a shot, or S1
  // after a return from PLAY, sets the face plane up: IMG3's format 2, PLANC 0x1100, the steps 2048 and the eight
  // colours of the filled table; docs/hle-gaps/4.9.md 4.9.9)
  gui_channels() { return this.s.hdmi_port ? [HDMI_CHANNEL, EVF_CHANNEL, TFT_CHANNEL] : [EVF_CHANNEL, TFT_CHANNEL]; }
  // S-DISPFRAME: DISP_FRAME's start on the lab CPU and the TFT channel's face-plane colours (see DF_COLOUR_INIT)
  dispframe_start() {
    const s = this.s, lab = s.lab;
    lab.assume('A19', true, this.gui_channels());
    lab.wrap(K_CFLUSH, (prev) => (h, r) => (disasm(r.mdr) === DF_FLUSH_RETURN ? (strictCacheFlush(), h.finish(r)) : prev(h, r)), 'K-CFLUSH');
    lab.wrap(OLYTASS, (prev) => (h, r) => (DF_SWAP_SLEEPS.has(disasm(r.mdr)) ? lab._sleep(h, r) : prev(h, r)), 'S-DISPFRAME (swap wait)');
    lab.call(DF_COLOUR_INIT, null, null, null, 2000000);
    for (const [id, at] of DF_SETTINGS) lab.sim.write(at, pack('<I', lab.call(PROP_DATA, { d0: id }, null, null, 5000000).a0 >>> 0));
    this.face_colours();
    s.settle('S-DISPFRAME start');
    this.df_state = 0;
  }
  // H-DFTASK: DISP_FRAME on a clamp-form body whose plane has an AF upload (fact frame_plane), a task of CPU 0's own
  // table there (E144: id 0x31, entry 0x50ca0879, X), started as the boot starts it: the module's init at its call
  // site (E144 0x5019007b -> 0x50ca082c), then OlyTaSt of the id word the start site loads (E144 0x50190082, D). The
  // places are cpu3.mjs DISP_FRAME_START's, by the port, each checked against the code. The task then waits on its flag
  // in the kernel, and each upload wakes it: no turn, swap-wait or colour stand-in. It draws only while the TAKE
  // module's through permit and the display's through-image state are on (E144 0x50172776, 0x506060ef, D). Under
  // control camapp 3 with a live view both are, and it draws the AF frame (A-AFPLANE-2, docs/hle-gaps/4.2.md 4.2.26,
  // X); under camapp 1 the state stays closed and the plane erased (docs/model-survey.md finding 166)
  dispframe_task() {
    const s = this.s, lab = s.lab, [word, site, entry, name, initSite] = DISP_FRAME_START;
    const u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
    const at = lab.sim.read(runtime(site), 6), w = lab.sim.read(word, 2), id = w[0] | w[1] << 8;
    if (at[0] !== 0xFC || at[1] !== 0xAC || u32(at, 2) !== word >>> 0) throw new FirmwareError(`H-DFTASK: ${name}'s start site ${h8(site)} does not load the id word ${h8(word)}`);
    if (lab.nk.entry(id) !== entry || lab.nk.state(id) !== 0x10) throw new FirmwareError(`H-DFTASK: ${name}'s task 0x${id.toString(16)}: entry ${h8(lab.nk.entry(id) ?? 0)}, state 0x${lab.nk.state(id).toString(16)}: not ${h8(entry)}, dormant`);
    const c = lab.sim.read(runtime(initSite), 7);
    if (c[0] !== 0xDD) throw new FirmwareError(`H-DFTASK: ${name}'s init site ${h8(initSite)} is not a call d32`);
    lab.lt.allow.add(entry);
    lab.call(disasm((runtime(initSite) + u32(c, 1)) >>> 0), null, null, [c[5], c[6]], 200000);
    const r = lab.call(OLY_TA_ST, { d0: id }, null, null, 200000);
    if ((r.d0 | 0) !== 0) throw new FirmwareError(`H-DFTASK: OlyTaSt(0x${id.toString(16)}) = ${r.d0 | 0}`);
    s.settle('H-DFTASK');
    if ((lab.nk.state(id) & 0xF) !== 4) throw new FirmwareError(`H-DFTASK: ${name} (0x${id.toString(16)}) is 0x${lab.nk.state(id).toString(16)} after its start, not waiting`);
    this.df_task = id;
  }
  // the TFT and EVF channels' eight face-plane colours from DISP_FRAME's colour table (see DF_COLOUR_INIT) and the TFT
  // frame-state byte (S-DISPFRAME's start; H-DFCOLOURS with --cpu3 native)
  face_colours() {
    const lab = this.s.lab;
    const rgb = lab.alloc(new Uint8Array(8), 4), word = lab.alloc(new Uint8Array(4), 4);
    for (let i = 0; i < FACE_COLOURS; i++) {
      lab.call(DF_COLOUR, { d0: i, a0: rgb, a1: rgb + 1, d1: rgb + 2 }, null, null, 200000);
      const [R, G, B] = lab.sim.read(rgb, 3);
      const cr = ((((R << 15) - G * 27440 - B * 5328) >> 16) + 128) & 0xFF;      // 0x501db1c8..0x501db22b
      const cb = (((-11056 * R - 21712 * G + (B << 15)) >> 16) + 128) & 0xFF, y = ((19595 * R + 38470 * G + 7471 * B) >> 16) & 0xFF;
      lab.sim.write(word, pack('<I', (cr << 16) | (cb << 8) | y));
      for (const ch of [EVF_CHANNEL, TFT_CHANNEL]) lab.call(FACE_COLOUR_SET, { d0: ch, d1: i, a0: word }, null, null, 200000);
    }
    lab.sim.write(TFT_FRAME_STATE, Uint8Array.of(0));
  }
  // --cpu3 native (cpu3.mjs): DISP_FRAME started on core 3 as USTART5 starts it (H-CPU3TASKS), which runs its own start
  // (the frame colour table, the settings objects' data pointers) and then waits on its flag; the posts to it go to core
  // 3 natively. H-DFCOLOURS: the TFT and EVF channels' face-plane colours from that table, as S-DISPFRAME's start sets
  // them (the channel setup's conversion, 0x501db1b4, which the lab's TFT bring-up ran on a table not yet filled), and
  // the TFT frame-state byte as S-DISPFRAME's, under the A19 opt-in. K-CFLUSH3 answers DISP_FRAME's flushes on core 3,
  // and its swap waits (0x5100d398..) sleep on core 3's own tick
  dispframe_native() {
    const s = this.s, lab = s.lab;
    lab.assume('A19', true, this.gui_channels());
    s.cpu3.start_disp_frame();
    this.face_colours();
    s.settle('H-DFCOLOURS');
    if (PLAY_FACE) this.play_face_native();                                         // S-PLAYFACE on core 3
  }
  // S-PLAYFACE's core-3 form (E146, E147 with CPU 3 native; PLAY_FACE above): MDET's fn runs natively on core 3 up to
  // its queueing body; for a kind 9 there the request is not queued for MDET_DL_REQ (MDET's tasks start at TAKE's
  // first subject request, mdet.mjs, and the detection run would need S-DML's records of a played picture) and fn's
  // own call of MDET's flag setter is made with MDET_DL_REQ's
  // kind-9 end instead (the caller's CPU 0 flag, bit 0x80, its log line): core 3 sets it natively, from fn's interrupt
  // context, as MDET_DL_REQ would at the end of its run (A-PLAYFACE-1: no detection run, no face found); fn then
  // clears the slot's mark and returns natively. Other kinds run on, to MDET_DL_REQ
  play_face_native() {
    const s = this.s, lab = s.lab, c3 = s.cpu3, P = PLAY_FACE;
    const at = lab.sim.read(runtime(P.set_call), 7);
    if (at[0] !== 0xDD) throw new FirmwareError(`S-PLAYFACE: ${h8(P.set_call)} is not fn's call of MDET's flag setter`);
    c3.add_stops([[runtime(P.queue), 'S-PLAYFACE', (api) => {
      const R = api.R, slot = R[6] >>> 0;                                          // a2: fn's slot
      if (api.read(slot, 1)[0] !== PLAY_FACE_KIND) return 'step';
      const [lo, hi] = api.read(P.flag, 2), flag = lo | (hi << 8);
      R[0] = (flag << 16) >> 16; R[1] = P.bit; R[4] = P.done_log;
      R[9] = runtime(P.set_call) | 0;
      this.play_faces = (this.play_faces ?? 0) + 1;
      this.log.push(['cpu3', `S-PLAYFACE: MDET's face detection (kind 9, slot ${h8(slot)}) answered on core 3 on flag ${flag} bit ${h8(P.bit)} through fn's setter call, no detection run`]);
      return 'go';
    }]]);
  }
  // One turn of DISP_FRAME's loop for the flag bits a2 (0x5100d0a5..0x5100d150), its calls native.
  dispframe_turn(a2) {
    const s = this.s, lab = s.lab, pend0 = lab.sim.read(DF_PENDING, 1)[0];
    let d1 = lab.sim.read(DF_MODE, 1)[0];
    if (a2 === 0x80) {
      if ((pend0 & 0x4F) && (d1 & 0x4F)) {
        if (!(~d1 & pend0 & 0x4F)) return;
        a2 &= ~0x80; d1 &= pend0;
      }
    } else if (a2 & 0x80) { d1 &= pend0; a2 &= ~0x80; }
    const pend = d1 & ~((lab.sim.u32(DF_MASK & ~3) >>> 16) >>> 8) & 0xFF;
    lab.sim.write(DF_PENDING, Uint8Array.of(pend));
    const st = lab.call(DF_STATE, null, null, null, 5000000).d0 & 0xFF;
    if (this.df_state !== st && this.df_state) lab.call(DF_ERASE, { d0: this.df_state }, null, null, 20000000);
    this.df_state = st;
    if (!(pend & 0x4F)) lab.call(DF_ERASE, { d0: st }, null, null, 20000000);
    else lab.call(DF_DRAW, { d0: st, d1: a2 }, null, null, 20000000);
    s.settle('S-DISPFRAME');
    this.log.push(['dispframe', `flag ${h8(a2)} pending ${h8(pend)} state ${st}`]);
  }
  // S-TAKEFRAME: the frame display mode the TAKE module sets (0x500256d9), S-SUBJECT's too (its subject bit). A build
  // with no frame plane of this form (fact frame_plane null, src/fw/models.mjs: the E118 family's) is given none
  frame_mode(mode) {
    const s = this.s;
    this.take_mode = mode;
    if (isUnmapped(FRAME_MODE_SET) && fact('frame_plane', null) === null) {
      this.log.push(['takeframe', `none: the build has no frame plane of E143's form (mode ${mode})`]);
      return;
    }
    s.lab.call(FRAME_MODE_SET, { d0: mode }, null, null, 2000000);
    s.settle('S-TAKEFRAME');
    this.drain_cpu3();
  }
  // S-TAKEFRAME's subject bit where MDET_DL runs natively (mdet.mjs S-TAKEMDET calls it at each tick): on while MDET
  // is started and the live scene is shown, as TAKE's live-view request adds its request 1 (I: its conditions, spec
  // U10), so that MDET's UP_FACE posts reach DISP_FRAME (0x50025747 acts only with the bit, D); off otherwise, the
  // frames going with it
  take_subject_frames(on) {
    if (framePlaneFact() !== null) throw new FirmwareError('S-TAKEFRAME: the subject frames on the clamp form of the frame plane (one mode at a time, model-survey 165) are not modelled');
    const want = FRAME_MODE_AF | (on ? FRAME_MODE_SUBJECT : 0);
    if (want !== this.take_mode) this.frame_mode(want);
  }
  // S-AFOSD: the AF module's OSD upload of the indicator and frames (cx, cy, w, h each). Not on the native TAKE route:
  // there the AF library has the result (S-FCSREQ), and its upload_af_info 0x508c8554 makes the upload itself (D; X on
  // E143, E146 and E147): at the result indicator 1 and the frames of the area that is in focus, or 9 and none, again
  // every 100 ms while S1 is held (a cyclic timer), no frame from 500 ms after the result (a one-shot timer; the
  // settings' AF frame display at 1, ON), and 0 at S1 up. The mutant afosd-native: S-AFOSD's upload there as well (test/test_afnative.mjs's control). A build whose frame plane has
  // no AF upload (fact frame_plane, its mode-3 upload null: E145, src/fw/facts.mjs framePlane), or that has no frame
  // plane of this form (frame_plane null), is given none
  af_upload(indicator, frames) {
    const s = this.s, lab = s.lab;
    // a touch release's focus: the indicator alone. The camera's AF runs where the finger is, and how the application
    // tells it the place is not read (?): AF_FRAME's, the screen's centre, would be a wrong one
    if (this.touch_held && frames.length) { frames = []; this.log.push(['afosd', 'the touch shutter: no AF frame (its place is not modelled)']); }
    if (isUnmapped(AF_UPLOAD) && (fact('frame_plane', null)?.uploads[PLANE_AF_MODE - 1] ?? null) === null) {
      this.log.push(['afosd', `none: the frame plane has no AF upload (indicator ${indicator}, ${frames.length} frame(s))`]);
      return;
    }
    const buf = lab.alloc(pack('<' + 'H'.repeat(4 * Math.max(1, frames.length)), ...(frames.length ? frames.flat() : [0, 0, 0, 0])), 4);
    lab.call(AF_UPLOAD, { d0: indicator, d1: frames.length, a0: buf }, null, null, 2000000);
    s.settle('S-AFOSD');
    this.log.push(['afosd', `indicator ${indicator}, ${frames.length} frame(s)`]);
    this.drain_cpu3();
  }
  // S-AFLOCK (TAKE_STATUS_SET's comment): 'ready' at S1 down, before START_FOCUS; 'focus' at END_FOCUS(OK), before
  // its post (the take capability's notifyAFOK comes with the AF module's result, before the application's
  // callback, I); 'finish' where S1 runs no AF (HALF_AF's comment): READY_FINISH's bit with no isFocus;
  // 'release' at S1 up. The take status through its own setter and clear, natively; the AF lock's
  // callback CBS_AF_LOCK (CBS_AF_LOCK's comment) posted after END_FOCUS(OK) with 1 (af_lock_post) and at the release
  // of a lock with 0, while the shooting service runs
  af_lock(stage) {
    if (!this.aflock || (stage === 'release' && this.af_stage === null)) return;
    const lab = this.s.lab;
    if (stage === 'release') {
      if (this.af_stage === 'focus' && this.shooting) this.af_lock_post(0);
      lab.call(TAKE_STATUS_CLEAR, { d0: SEQ_READY | SEQ_READY_FINISH }, null, null, 200000);
      lab.sim.write(TAKE_IS_FOCUS, pack('<I', 0));
      this.af_stage = null;
    } else {
      lab.call(TAKE_STATUS_SET, { d0: stage === 'ready' ? SEQ_READY : SEQ_READY_FINISH }, null, null, 200000);
      if (stage === 'focus') { lab.sim.write(TAKE_IS_FOCUS, pack('<I', 1)); this.aflock_fed += 1; }
      this.af_stage = stage;
    }
    const word0 = lab.call(TAKE_STATUS_GET, { d0: 0 }, null, null, 200000).d0;
    this.log.push(['aflock', `${stage}: take status word 0 ${h8(word0)}, isFocus ${lab.sim.u32(TAKE_IS_FOCUS)}, the AF indicator ${this.af_stage === 'focus' ? AF_INDICATOR_FOCUS : 'native'}`]);
  }
  // S-AFLOCK: CBS_AF_LOCK(locked) through S-RELSEQ's post (the shooting reactive's own, as its "haL" case posts it)
  af_lock_post(locked) {
    const lab = this.s.lab;
    this.log.push(['cbs', `AF_LOCK(${locked})`]);
    this.posting_cbs = true;
    try { lab.call(SHOOT_POST, { a0: this.find_reactive(), d0: CBS_AF_LOCK, d1: locked }, null, null, 50000000); }
    finally { this.posting_cbs = false; }
    this.s.settle('S-AFLOCK AF_LOCK');
  }
  // S-TAKERDY (TAKERDY_E143's comment): a request the API sender posts to S-MODACK's queue q, w its four words;
  // returns null (S-MODACK's status alone; 'other-kind' logged), 'take' (taken, recorded, no reply) or, for the
  // take-ready, the event that follows the caller's reply in pump: {to, msg}, to the queue the packet names now,
  // as TAKE_MAIN reads it on taking the request (0x503c275c)
  take_ready(q, w) {
    if (!this.takerdy_on) return null;
    if (TAKE_ONCE !== null && this.take_once_asked(q, w)) return { once: true };
    const lab = this.s.lab, T = TAKERDY_E143, tr = this.take_requests, queues = apiQueues();
    if (!tr || queues[T.queue] !== q) return null;
    const kind = (w[2] >>> 0) === T.ready ? lab.sim.u32((w[3] >>> 0) + tr.kind_at) >>> 0 : 0;
    const asked = take_ready_rule(q, w[2] >>> 0, kind, queues, tr), what = `${this.queue_name(q)} cmd ${w[2]} [${w.map(h8).join(' ')}]`;
    // Pro Capture's take-ready (bit 0x4000 of the kind, as its request's; X) and LIVE COMP's (0x2000,
    // E144 0x502a38b8; D) end as another's: E143's do (X). On its event the application asks for Pro Capture's series
    // at once, with command 18 (X); with S-MODACK's status alone it waits and asks for nothing at S2 (X)
    const own = asked === 'other-kind' && this.takepic_lists() && this.s.opts.mutant !== 'take-other-ready' && kind & (READY_PROCAP | READY_COMP);
    const procap = own === READY_PROCAP, rule = own ? 'ready' : asked;
    if (procap) this.takepic_released = false;
    // S-AFRESULT (with S-TAKEPIC): TAKE_FOCUS's AF result goes before the take-ready event (pump decides it)
    // (one sent right behind a stop is answered once the stopped release has ended: takepic_end_first)
    if (rule === 'ready') return { to: lab.sim.u32((w[3] >>> 0) + tr.queue_at) >>> 0, msg: [0, tr.event, 0], ...(this.takepic_on && afResult() ? { af: true } : {}), ...((this.takepic_run?.stop ?? null) !== null && this.s.opts.mutant !== 'takepic-ready-first' ? { behind: true } : {}) };
    if (rule === 'take') {
      this.takerdy_takes.push([lab.lab_time(), w[1] >>> 0]);
      if (this.takepic_on) { this.takepic_hold(q, w, what); return rule; }       // S-TAKEPIC: held for the picture
      this.log.push(['takerdy', `${what} (take picture): taken, not answered: TAKE's capture is not modelled`]);
      return rule;
    }
    if (rule === 'highres' && !this.takepic_lists()) throw this.takepic_highres_refused(`${what} on the route without TAKE_MAIN's still states`);
    if (rule === 'highres') { this.takepic_burst(q, w, what); return 'take'; }
    if (this.takepic_lists()) {
      if ((w[2] >>> 0) === TAKE_NEXT) { this.takepic_list(q, w, what); return 'take'; }
      this.takepic_stop(w[2] >>> 0, what);
    }
    if (rule === 'other-kind') {
      this.log.push(['takerdy', `${what} of kind ${h8(kind)}: not the take-ready S-TAKERDY knows, S-MODACK's status alone`]);
    }
    return null;
  }
  // S-TAKEPIC, E125 and the E118 family: whether the request is the custom self timer's AF as it runs
  // out (setting 678 at 1), and what TAKE
  // publishes for it, behind S-MODACK's reply: the AF's result by S-SCENE's live view as S-AFRESULT's, the exposure's OK
  // and the end. That the result comes in the timer's own step is I, as S-AFRESULT's
  take_once_asked(q, w) {
    const T = TAKE_ONCE;
    return this.takepic_lists() && q === apiQueues()[T.queue] && (w[2] >>> 0) === T.command
      && this.s.lab.sim.u32((w[3] >>> 0) + 4) === T.kind && this.s.opts.mutant !== 'takepic-no-once';
  }
  take_once() {
    const af = afResult(), ok = this.focus_ok();
    this.af_results += 1;
    for (const event of [ok ? af.ok : af.ng, TAKE_ONCE.exposed, TAKE_ONCE.end]) {
      this.log.push(['takerdy', `TAKE's event ${h8(event)} (the self timer's AF, ${ok ? '' : 'not '}in focus, S-TAKEPIC)`]);
      this.s.lab.call(af.publish, { d0: event, d1: 0 }, null, null, 50000000);
      this.s.settle('S-TAKEPIC event');
    }
  }
  // S-TAKEPIC: the take-picture request (q its queue, w its four words) held for the lab's picture of the shot its
  // packet names; native: the still states' (take_native_post), the request not held but its shot noted
  takepic_hold(q, w, what, native = false) {
    const lab = this.s.lab;
    if (this.takepic_held) throw new FirmwareError(`S-TAKEPIC: ${what} while the take-picture request of token ${h8(this.takepic_held.w[1])} is still ${this.takepic_held.native ? 'open' : 'held'}`);
    const id = lab.sim.u32(w[3] >>> 0) & 0xFFFF, tc = takeComplete();
    this.takepic_held = { q, w: [...w], id, used: false, ...(native && { native: true }) };
    if (!native && this.takepic_lists()) {                                         // (pump: takepic_open_run)
      this.takepic_held.prepares = !!(lab.sim.u32((w[3] >>> 0) + this.take_requests.kind_at) & READY_COMP);
      if (this.takepic_run) throw new FirmwareError(`S-TAKEPIC: ${what} (take picture) before the last release's series has ended`);
      this.takepic_held.check = what;
      this.takepic_run = { list: [], more: false, ms: 0, due: 0, stop: null, bulb: null, ended: false };
    }
    this.takepic_merge.delete(id);                                                 // (the application reuses the ids)
    if (tc && !native) (this.takepic_run ?? this.takepic_held).to = lab.sim.u32((w[3] >>> 0) + tc.queue_at) >>> 0;   // S-TAKECMPL's queue
    this.log.push(['takerdy', native ? `${what} (take picture): to TAKE_MAIN natively; the application's shot ${id} noted for the lab's picture at StlTake's capture (S-TAKEPIC)` : `${what} (take picture): held for the lab's picture of the application's shot ${id} (S-TAKEPIC)`]);
  }
  // whether S-TAKEPIC keeps a release's take-picture requests itself: on a body before the OM-1, whose TAKE_MAIN the lab
  // does not run (docs/model-survey.md findings 192, 199)
  takepic_lists() { return this.takepic_on && !!this.s.storage?.rec?.old_shot; }
  // There S-TAKEPIC answers a series as TAKE_MAIN does (finding 199; D, E144's addresses): each command 12 goes to the
  // end of a list (0x502a2577, 0x502a25ba), the next frame's start takes the first off it (0x502a06d4), each frame has
  // its own reply, and after the stop StlEnd2 replies to those left with TAKE_NOT_TAKEN (0x502a0108) and posts the
  // take-complete event once (0x502a018b), to the queue command 11's packet named
  takepic_list(q, w, what) {
    const id = this.s.lab.sim.u32(w[3] >>> 0) & 0xFFFF, run = this.takepic_run;
    if (!run) throw new FirmwareError(`S-TAKEPIC: ${what} (a series' next frame, the shot ${id}) with no take-picture request before it: not modelled on ${MODEL}`);
    this.takepic_merge.delete(id);
    run.list.push({ q, w: [...w], id, used: false, at: this.s.lab.lab_time() });
    this.log.push(['takerdy', `${what} (a series' next frame): listed for the application's shot ${id}, ${run.list.length} waiting (S-TAKEPIC)`]);
  }
  // Command 18 there: one request for a whole series, of the electronic shutter's drives and of AP's AE bracket (X).
  // TAKE's task TAKE_PROXY allocates each frame's shot itself and names it to the application in an event, and
  // TAKE_MAIN answers the request once the series is over (docs/model-survey.md finding 210; D on E144: 0x502973cb,
  // 0x5029771c). The lab records a picture before the next frame starts, in some 33 ms of lab time: at most 30 frames a
  // second (X)
  takepic_burst(q, w, what) {
    const sim = this.s.lab.sim, p = w[3] >>> 0;
    if (this.takepic_held || this.takepic_run) throw new FirmwareError(`S-TAKEPIC: ${what} (a series by one request) before the last release has ended`);
    this.takerdy_takes.push([this.s.lab.lab_time(), w[1] >>> 0]);
    const kind = sim.u32(p + this.take_requests.kind_at), touched = (kind & (READY_PROCAP | RELEASED)) === RELEASED && this.s.opts.mutant !== 'procap-no-touch';
    const released = this.takepic_released || touched;
    this.takepic_released = false;
    this.takepic_run = { list: [], released, kept: null, more: true, ms: 0, due: 0, stop: null, bulb: null, ended: false, burst: { q, w: [...w] }, left: sim.u32(p + BURST_COUNT_AT - 2) >>> 16,
      check: what, to: sim.u32(p + takeComplete().queue_at) >>> 0 };                // (pump: takepic_open_run)
    this.log.push(['takerdy', `${what} (a series by one request): held for at most ${this.takepic_run.left} frames of TAKE's own shots (S-TAKEPIC)`]);
  }
  // its next frame's shot by TAKE's own allocator, or null while none is free: the frame waits (E144 0x50297b7f, D).
  // Pro Capture gives up the oldest frame it keeps for it (0x50297d87: with no shot free as many are kept as before, D)
  takepic_burst_shot({ burst: { q, w }, kept }) {
    const alloc = () => this.s.lab.call(this.s.storage.rec.old_shot.take.alloc, { d0: 0 }, null, null, 2000000).d0 & 0xFFFF;
    let id = alloc();
    if (id === NO_SHOT && kept?.length) { this.takepic_drop(kept.shift()); id = alloc(); }
    if (id === NO_SHOT) return null;
    this.takepic_merge.delete(id);
    return { q, w, id, used: false, burst: true };
  }
  takepic_shot_free(id) { this.s.lab.call(this.s.storage.rec.old_shot.take.free, { d0: id }, null, null, 2000000); }
  // the frame's end: its picture, then its event; the shot is the application's to free, as a still's (S-TAKEFREE), an
  // aborted frame's goes back, and so does one behind the request's number, which Pro Capture's kept frames can have
  // made up (E144 0x5029778e..0x50297799, D)
  takepic_burst_end(aborted) {
    const held = this.takepic_held, run = this.takepic_run;
    this.takepic_event(TAKE_EXPOSURE.done);
    if (aborted || run.left === 0) { this.takepic_shot_free(held.id); this.views.delete(this.release); }
    else if (run.kept) this.takepic_keep(run, { ...held, release: this.release });
    else {
      this.release_picture();
      if (!held.used && !this.takepic_cardless(held)) { this.log.push(['takerdy', `the shot ${held.id} has no picture: the series stays held`]); return; }
      this.takepic_named(run, held.id, this.release, held.bare);
    }
    this.takepic_held = null;
    this.pump();
  }
  // a frame's picture is there: TAKE_PROXY names its shot to the application, and at the request's number says so
  // (bare: a release without a card, whose shot no record request names)
  takepic_named(run, id, release, bare = false) {
    if (!bare) this.takepic_shots?.add(id);
    this.takepic_releases?.set(id, release);                                        // S-RECVIEW's
    this.takepic_event(TAKE_EXPOSURE.shot, id);
    run.left -= 1;
    if (run.left === 0) this.takepic_event(TAKE_EXPOSURE.count);
  }
  // Pro Capture there (docs/model-survey.md finding 214; D, E144): command 18 comes at S1, and until S2 TAKE_PROXY
  // keeps the last frames, by the rule of S-RELSEQ's (procap_run; 0x50297d87)
  takepic_keep(run, shot) {
    while (run.kept.length >= run.keep) this.takepic_drop(run.kept.shift());
    run.kept.push(shot);
    this.procap_frames += 1;
  }
  takepic_drop({ id, release }) {
    this.takepic_shot_free(id);
    this.views.delete(release);
    this.procap_dropped += 1;
  }
  // S2 (command 20): the frames kept, the oldest first, each with its picture and its event (0x50297ea6), then those
  // under way and to come as another series' (0x502977a1), all of them to the request's number
  takepic_deliver(run) {
    const { kept } = run;
    run.kept = null;
    this.log.push(['takerdy', `S2 in Pro Capture: ${kept.length} frames kept since S1 (S-TAKEPIC)`]);
    for (const shot of this.s.opts.mutant === 'procap-no-pre' ? [] : kept) {
      this.takepic_picture = shot;
      try { this.record_picture(shot.release); } finally { this.takepic_picture = null; }
      if (shot.used || this.takepic_cardless(shot)) this.takepic_named(run, shot.id, shot.release, shot.bare);
      else { this.takepic_drop(shot); this.log.push(['takerdy', `the shot ${shot.id} has no picture: not named to the application`]); }
    }
    if (this.s.opts.mutant === 'procap-no-pre') kept.forEach((shot) => this.takepic_drop(shot));
    this.pump();
  }
  // TAKE's event (TAKE_EXPOSURE) to the release's queue, with the next replies
  takepic_event(event, param = 0, to = this.takepic_run?.to) {
    if (to !== undefined && this.s.opts.mutant !== 'takepic-no-exposure') this.acks.push({ w: null, then: { to, msg: [0, event, param], kind: 'exposure' } });
  }
  // a command that ends what is open: a stop the series (S-MODACK replies to it), 15 and 16 an exposure held open (at
  // most once, by the end word 0x620d12d2), the abort both; the frame an abort finds in its exposure is not taken
  takepic_stop(command, what) {
    const run = this.takepic_run, open = this.takepic_due !== null;
    if (command === TAKE_RELEASE) { if (run && run.stop !== TAKE_ABORT) run.released = true; else this.takepic_released = true; return; }
    if (command === TAKE_READOUT) { run?.live?.readout(); return; }
    if (!run || this.s.opts.mutant === 'takeseries-no-stop') return;               // (the mutant: test/test_takeseries.mjs)
    if (TAKE_STOPS.includes(command) && run.stop !== TAKE_ABORT) {
      run.stop = command;
      this.log.push(['takerdy', `${what}: the series ends${open ? ' with the frame under way' : ''} (S-TAKEPIC)`]);
    }
    if (!TAKE_EXPOSURE_END.includes(command) && command !== TAKE_ABORT) return;
    run.ended = true;                                                              // (perhaps before the exposure starts)
    run.live?.stop();
    if (run.bulb !== null) this.takepic_open_stop(what);
  }
  // What the release's settings make of its first request, read by pump with the application idle (the request itself
  // is taken inside the application's send): the frames' interval in a sequential drive, the AE bracket, a BULB's
  // limit, LIVE TIME's and LIVE COMP's exposure (liveshot.mjs TakeLive); what needs more of TAKE than that stops by
  // name: LIVE COMP's series, a High Res Shot's request, Pro Capture asked for with command 11 (the base sequence),
  // and what release_refused and release_series
  // name. Focus BKT's series is a sequential's to the application, which asks for as
  // many frames as it has shots and then stops it (X, E144, E148): its lens drives are focusbkt.mjs's, the first before
  // the first exposure, one before each further frame; the range's end ends the series, whose requests left are then
  // answered as not taken, as TAKE_MAIN's (docs/hle-gaps/4.4.md 4.4.15). The custom self timer needs nothing else here:
  // the application asks for its frames one by one and counts them (TAKE_EXPOSURE).
  // The interval is TAKE's own, 10000 / the speed setting (0x502a52dd, D). TAKE asks the drive alone whether further
  // frames follow (its drive byte 0x620d0bbe is the property 17601, the drive record's `take`: 0x502a7996..0x502a79a5,
  // 0x502a90ee, 0x502a498e; D), so an AE bracket in the single drive is a frame a release, and the application asks for
  // no next one then (X, E144); E148's puts the drive at the sequential itself while the bracket is on (X). The
  // bracket's exposures are S-AEBKT's; one it had to put in MODE_AUTOBKT itself (the setters alone on seven bodies, not the
  // camera's own screens) is a plain series to the application, which asks for more frames than the bracket has:
  // refused in a sequential drive (and takepic_auto_wait, where it asks for none). BULB's limit is MODE_BULB_LIMITTER's
  // minutes (0x502a4856..0x502a486e, D). A self timer is looked at as it starts too (run null: no request yet), so
  // that what is refused stops there and not after the wait
  takepic_open_run() {
    const timer = this.takepic_timer, asked = this.takepic_held?.check ? this.takepic_held : this.takepic_run;
    const what = timer ?? asked.check, run = timer === null ? this.takepic_run : null;
    if (timer === null) asked.check = null;
    this.takepic_timer = null;
    const lab = this.s.lab, ids = this.drive_ids ??= driveIdsOf(lab.image), drive = lab.get(ids.drive), rec = ids.records.get(drive);
    let why = null;
    try {
      this.aebkt_sync();
      this.release_refused();
      const series = this.release_series(), bulb = this.release_bulb(null);
      if (this.several_with(series, bulb)) why = this.several_with(series, bulb);
      // E120: after the four frames the application reports the merge's progress (sendCallBack_CBS_CHANGE_PROGRESS)
      // through an object it has not made there, and calls its method through address 0 (0x507cda1b, X; why it is not
      // made is not read): stopped as the first frame is asked for
      else if (series?.whole && MODEL === 'E120') why = 'the HDR merge, whose progress the application reports through an object it has not made,';
      else if (bulb && (series || this.aebkt)) why = `${bulb.what} in ${series ? 'a sequential drive' : 'an AE bracket'}`;
      else if (series?.keep && this.aebkt) why = `${this.procap_name(ids, drive)} in an AE bracket`;
      else if (series?.keep && run && !run.burst) why = `${this.procap_name(ids, drive)} with TAKE_EXEC ${asked.w[2]}: ${BASE_SEQUENCE}:`;
      else if (series && this.aebkt?.lent) why = `an AE bracket that the application has not put in MODE_AUTOBKT (setting ${ids.bracket.auto}) in a sequential drive`;
      else if (run?.burst && ids.highres !== null && lab.get(ids.highres) !== 0) why = `a High Res Shot (MODE_PIXSHIFT_SR, setting ${ids.highres}, at ${lab.get(ids.highres)})`;
      else if (run?.burst && !series) why = `a series by one request in the drive (setting ${ids.drive}) ${drive}`;
      else if (series && run) {
        Object.assign(run, { more: true, ms: series.ms, due: lab.lab_time(), ...(series.keep && { keep: Math.min(series.keep, run.left), kept: [] }) });
        if (series.focus) (run.focus = new FocusSeries(this.s, this.plan.av)).first();   // before the first exposure
      }
      if (bulb && !why) {
        const minutes = ids.bulb_limit === null ? 0 : lab.get(ids.bulb_limit), comp = bulb.kind === 'LIVE COMP';
        if (!comp && !(minutes > 0)) why = `${bulb.what} with the limit ${minutes} (setting ${ids.bulb_limit})`;
        else if (run) {
          run.live = (this.take_live ??= new TakeLive(this)).start(bulb.kind, this.takepic_held.prepares, bulb.plan);
          run.bulb = comp ? run.live.ms() : 60000 * minutes;
        }
      }
    } catch (e) {
      if (!(e instanceof FirmwareError)) throw e;
      why = e.message.replace(/^S-[A-Z]+: /, '').replace(/(: its pictures are| is) not modelled$/, '');
    }
    if (why) throw new FirmwareError(`S-TAKEPIC: ${what}: ${why} is not modelled under control camapp 3 on ${MODEL} (control camapp 1 takes the single, sequential and AE bracket shots)`);
    if (run) this.merge_open();
    if (run && this.aebkt) this.expose(true);                                      // the plan of the bracket's next frame
  }
  // An AE bracket already in MODE_AUTOBKT in a sequential drive on E130, E133, E140 and E142, outside the dial's AP: S2
  // takes the shooting sequence to its state TAKE_PICTURE_AUTO instead of the series' (E142: the branch
  // 0x50912065..0x50912073, the entry 0x50934f90, D), and takePicAuto 0x5094297e asks for a picture only with one of
  // the sequence's attributes 0x40, 0x10000 (AP's AE bracket) and 4, else returns at 0x50942a8e (D). They were 3 (X),
  // so no request is ever sent, and the sequence stays there after S2 and S1 are up (X, the four). None of the camera's
  // own screens makes this combination. Stopped by name as the state is entered; at AP the bracket's one request
  // (command 18, takepic_burst) comes in the same step
  takepic_auto_wait() {
    if (!this.takepic_on || !SHOOTING_END_GATE || this.takepic_held || this.takepic_run || this.s.lab.sim.u32(SHOOTING_END_GATE.word) !== PHASE_AUTO) return;
    const lab = this.s.lab, ids = this.drive_ids ??= driveIdsOf(lab.image), { auto, frames } = ids.bracket, v = auto === null ? 0 : lab.get(auto);
    if (v === 0 || !frames.has(v) || !ids.records.get(lab.get(ids.drive))?.take) return;
    throw new FirmwareError(`S-TAKEPIC: S2: an AE bracket (MODE_AUTOBKT, setting ${auto}, at ${v}) in a sequential drive: the application waits in TAKE_PICTURE_AUTO and asks for no picture; it is not modelled under control camapp 3 on ${MODEL} (control camapp 1 takes the single, sequential and AE bracket shots)`);
  }
  // The release's requests after a capture's end, at lab time now: the next frame's capture at its time, or once
  // stopped the end; with nothing listed the wait goes on (ContAf's and ContWait's)
  takepic_run_tick(now) {
    if (this.takepic_run?.released && this.takepic_run.kept) this.takepic_deliver(this.takepic_run);
    for (let run = this.takepic_run; run && !run.check && !this.takepic_held && this.takepic_due === null; run = this.takepic_run) {
      if (run.stop !== null || !run.more) { this.takepic_run_end(); return; }
      const at = run.burst ? (run.left > 0 ? run.due : Infinity) : run.list.length ? Math.max(run.due, run.list[0].at) : Infinity;
      if (at > now) return;
      this.takepic_held = run.burst ? this.takepic_burst_shot(run) : run.list.shift();
      if (!this.takepic_held) { run.due = now; return; }
      this.takepic_nexts += 1;
      if (run.focus?.next()) run.last = true;                                      // Focus BKT: the lens first; at its range's end the last frame
      this.takepic_start(`S-TAKEPIC's capture of the series' next frame, the shot ${this.takepic_held.id}, starts`, this.takepic_held, at);
      if (this.takepic_due <= now) this.takepic_capture(this.takepic_due);
    }
  }
  // A take-ready sent in the same step as the stop before it, ahead of the lab's tick (E129, E132, E139 and E145 as the card
  // is taken out with S1 held in Pro Capture: 14, 0, and on its event 18; X): TAKE_MAIN takes its queue in order, so the
  // stopped release ends first, an aborted one's exposure with it (0x502a2665, D). ready: that request's ack and those
  // behind it, taken off by pump
  takepic_end_first(ready) {
    const now = this.s.lab.lab_time();
    delete ready[0].then.behind;
    if (this.takepic_due !== null && this.takepic_run?.stop === TAKE_ABORT) this.takepic_capture(this.takepic_due = Math.min(this.takepic_due, now));
    this.takepic_run_tick(now);
    this.acks.push(...ready);
  }
  // StlEnd2's end of a release: the requests not taken, command 18's own reply, then S-TAKECMPL's event
  takepic_run_end() {
    const { list, to, more, burst, stop, kept, focus } = this.takepic_run, tc = takeComplete();
    this.takepic_run = null;
    if (kept) this.log.push(['takerdy', `Pro Capture ends without S2: ${kept.length} frames kept are given up (S-TAKEPIC)`]);
    kept?.forEach((shot) => this.takepic_drop(shot));                              // (0x50297e66; at which end, I)
    if (focus) this.focus_end(focus);
    this.merge_close();
    if (more) this.takepic_event(TAKE_EXPOSURE.over, 0, to);
    for (const x of this.s.opts.mutant === 'takeseries-no-untaken' ? [] : list) {  // (the mutant: test/test_takeseries.mjs)
      this.takepic_replies += 1;
      this.log.push(['takerdy', `${this.queue_name(x.q)} cmd ${x.w[2]} token ${h8(x.w[1])}: the shot ${x.id} was not taken, the reply ${TAKE_NOT_TAKEN} (S-TAKEPIC)`]);
      this.acks.push({ q: x.q, w: x.w, status: TAKE_NOT_TAKEN });
    }
    if (burst) {
      this.takepic_replies += 1;
      this.log.push(['takerdy', `${this.queue_name(burst.q)} cmd ${burst.w[2]} token ${h8(burst.w[1])}: the series is over, TAKE_MAIN's reply (S-TAKEPIC)`]);
      this.acks.push({ ...burst, status: stop === TAKE_ABORT ? TAKE_NOT_TAKEN : 0 });
    }
    if (tc && to !== undefined) this.acks.push({ w: null, then: { to, msg: [0, tc.event, 0], kind: 'complete' } });
    this.pump();
  }
  // S-TAKEPIC on the native route (--take native; docs/hle-gaps/4.1.md 4.1.28): the API sender's post (OlyQeWr's r) to
  // TAKE_EXEC, whose reader TAKE_MAIN runs natively; the take-picture request (take_ready_rule's 'take', command 11) is
  // taken off before TAKE_MAIN and held as on S-TAKERDY's route: TAKE_MAIN stays in RdyTrig2Wait, the state its still
  // states' StlEnd2 leaves to where no request is queued (0x503b41fd..0x503b420e), and takes the stop (command 7) there
  // natively. True when taken. TAKE_MAIN's still states (RdyFcsTake to StlEnd2) wait on what the lab does not run:
  // TAKE_EXPOSE 0x600's EXP frame state, cam.c's capture request 7 and its events, STB_SEQ, whose init writes the
  // mechanism unit 0x9b900000 (4.1.28)
  take_native_post(r, q) {
    const lab = this.s.lab, T = TAKERDY_E143, tr = this.take_requests, queues = apiQueues();
    if (!this.take_native || !this.takepic_on || queues[T.queue] !== q) return false;
    const p = lab.sim.u32(r.a0 >>> 0) >>> 0, w = [0, 1, 2, 3].map((k) => lab.sim.u32(p + 4 * k) >>> 0);
    if (this.take?.still && w[2] === TAKE_NEXT) { this.takepic_series_note(q, w); return false; }   // (native, noted)
    const rule = take_ready_rule(q, w[2], 0, queues, tr), highres = rule === 'highres' && this.s.opts.mutant !== 'takepic-no-highres';
    if (rule !== 'take' && !highres) return false;
    this.takerdy_takes.push([lab.lab_time(), w[1]]);
    const what = `${this.queue_name(q)} cmd ${w[2]} [${w.map(h8).join(' ')}]`;
    if (highres) { this.takepic_highres(q, w, what); return false; }
    // the still states (take.mjs, docs/hle-gaps/4.1.md 4.1.33; take_still): command 11 goes to TAKE_MAIN natively;
    // S-TAKEPIC keeps the packet's shot for the picture of StlTake's capture (takepic_still_capture), and TAKE_MAIN
    // replies and posts the take-complete event itself
    if (this.take?.still) { this.takepic_hold(q, w, what, true); return false; }
    this.takepic_hold(q, w, what);
    return true;
  }
  // S-UHSCAP (take.mjs proxy_shot): the lab's picture of a burst's shot, which TAKE_MAIN allocated and the application
  // frees after its record request as a single's (S-TAKEFREE). A shot of silent Sequential or Pro Capture has its own
  // capture, by its number (takepic_frame_note); one of an SH burst is exposed here
  takepic_burst_picture(shot) {
    this.log.push(['cbs', `TAKE_PROXY's event for the shot ${shot} of a burst: the lab's picture first (S-UHSCAP)`]);
    const k = this.takepic_frames.findIndex((f) => f.shot === shot && f.release !== null);
    if (k < 0) this.expose_release();                                              // (each frame its own scene)
    const release = k < 0 ? this.release : this.takepic_frames.splice(k, 1)[0].release;
    // (handed over as a still states' reply does: command 18's request stays open, and TAKE_MAIN may answer it while
    // the picture is recorded, which runs lab time; docs/hle-gaps/4.8.md 4.8.51)
    if (this.takepic_file({ id: shot, used: false, native: true, release })) this.takepic_shots?.add(shot);
    this.takepic_releases?.set(shot, release);
  }
  // S-NDSUM: Live ND (take.mjs nd_request; docs/hle-gaps/4.3.md 4.3.100). One release of count frames, each S-SCENE's at its
  // own time, period ns after the last one's however long the lab is over it (4.3.101), and with its own noise, taken with
  // the exposure of TAKE_MAIN's request. TAKE_MAIN gives each to ISEQ_MAIN by its shot (takepic_nd_added, before it
  // does), ISEQ_MAIN has the DSP make one Bayer frame of them (dspeng.mjs, by takepic_nd_sum), and TAKE_MAIN tells the
  // application of the shot that has it (takepic_nd_picture, before it does).
  // S-GNDSUM: Live GND's the same way (4.3.106), its frame made by two jobs. of: which (take.mjs LIVE_ND, LIVE_GND); made:
  // where the DSP wrote the picture's Bayer frame
  // dark (docs/hle-gaps/4.3.md 4.3.108): Live ND's second round, of as many dark frames, whose sum the image library then
  // takes off the first's (light: that round) on the pipeline block (A-IMGRAW-2; take.mjs darksub), off: that it has
  takepic_nd_start(of, count, exposure, period, dark = false) {
    const light = this.takepic_nd;
    if (dark ? !light || light.light : light) throw new FirmwareError(`${of.sum}: ${of.name}'s ${dark ? 'dark frames start with no exposed ones before them' : 'frames start with the last series\' picture not taken'}`);
    this.takepic_nd = { of, count, exposure, period, from: null, release: light?.release ?? null, views: [], frames: [], zoom: null, size: null, job: null, made: null, light, off: false };
    const nd = this.takepic_nd, dsp = this.s.cpu1.dsp;
    if (of.sum === 'S-NDSUM') dsp.nd_source = (job) => this.takepic_nd_sum(job, 'nd_sum');
    else { dsp.gnd_source = (job) => this.takepic_nd_sum(job, 'gnd_sum'); dsp.gnd_made = (at) => { nd.made = at; }; dsp.gnd_cleaned = () => this.s.storage.rec.gnd_cleaned(); }
  }
  // the next frame's exposure starts
  takepic_nd_expose() {
    const nd = this.takepic_nd, k = nd.views.length;
    if (nd.light) nd.views.push(null);                                             // (a dark frame has no scene)
    else if (k === 0) {
      this.lens_snapshot();
      nd.from = this.s.lab.lab_time();
      this.expose_release(nd.exposure);
      nd.release = this.release;
      nd.views.push(this.views.get(nd.release) ?? null);
    } else nd.views.push(this.s.scene_capture?.(nd.release + k / nd.count, nd.exposure, this.s.opts.mutant === 'nd-lab-time' ? undefined : nd.from + Math.round(k * nd.period)) ?? null);   // (the noise's seed)
    this.log.push(['cbs', `${nd.of.name}'s ${nd.light ? 'dark ' : ''}frame ${k + 1} of ${nd.count} (S-UHSCAP), the release ${nd.release}`]);
  }
  takepic_nd_added(shot) {
    const nd = this.takepic_nd, rec = this.s.storage?.rec;
    if (!nd || !rec || nd.frames.length >= nd.views.length) throw new FirmwareError(`${nd?.of.sum ?? 'S-NDSUM'}: TAKE_MAIN hands on the shot ${shot} as ${nd?.of.name ?? 'Live ND'}'s frame ${(nd?.frames.length ?? 0) + 1}, of ${nd?.views.length ?? 0} taken`);
    if (nd.frames.length === 0 && !nd.light) rec.light_know(shot, nd.views[0]);         // (its colour: every frame's)
    nd.frames.push(rec.nd_frame(shot, nd.light?.frames[0] ?? nd.frames[0] ?? null, nd.of));
    if (nd.frames.length === 1 && !nd.light) { nd.zoom = rec.zoom_ratio(shot); nd.size = rec.picture_size(); }   // (read here: the sum comes in the middle of CPU 1's run)
    if (nd.views[0]?.light) for (const v of nd.views) if (v) v.light = nd.views[0].light;
  }
  takepic_nd_sum(job, by) {
    const nd = this.takepic_nd?.light && !this.takepic_nd.light.job ? this.takepic_nd.light : this.takepic_nd;   // (a round's own)
    if (!nd) throw new FirmwareError(`S-NDSUM, S-GNDSUM: the DSP's job for a composed frame (${by}) with no frame taken for it`);
    nd.job = job;
    if (by === 'nd_sum') nd.made = job.target.address;                            // (Live GND's: gnd_made)
    for (const view of nd.views) if (view) this.s.view_tele(view, nd.zoom);           // (record_picture's, before the frames are drawn)
    // (a dark frame's noise: the exposure's ISO and a seed none of the exposed frames has)
    const raws = nd.views.map(SC.rawView), light = nd.light && SC.rawView(nd.light.views[0]).noise, noise = nd.light ? light && { ...light, seed: light.seed + 0.5 / nd.count } : raws[0].noise;
    const hot = this.hot_exposure((nd.light ?? nd).views[0], nd.exposure.shutter_s);
    const dsp = this.s.cpu1.dsp, own = (k) => (nd.light ? light && { ...light, seed: light.seed + (k + 0.5) / nd.count } : raws[k].noise);      // (--dsp model: each frame by itself)
    if (dsp.model) dsp.model.frame = (k) => this.s.storage.rec.nd_raw(nd.frames[0], nd.light ? null : this.s.picture_frame(raws[k].view, nd.size), own(k), hot);
    return this.s.storage.rec[by](job, nd.frames, nd.light ? null : (k) => this.s.picture_frame(raws[k].view, nd.size), noise, hot);
  }
  // A-HOTPIX-1 (hotpix.mjs; docs/hle-gaps/4.3.md 4.3.108): the exposure {seconds, iso} of a view of a scene with hot
  // pixels, null for another
  hot_exposure(view, seconds) { return view?.scene.hot_pixels && seconds ? { seconds, iso: view.capture.iso } : null; }
  // whether a still with a dark frame gets the two Bayer frames of the image library's job: where the scene has hot
  // pixels, and below ISO 200, where the job's gain is not 1 (DARK_GAIN_SV; docs/hle-gaps/4.3.md 4.3.120), by the sensitivity
  // sv of the capture request: a scene whose exposure is set by hand has an ISO of its own. The second only where the lab can
  // make the shot's levels (rec.mjs still_ready; not with OM_EMU_REC_WB=off): S-DARKSUB answers else, and the file is
  // written without the gain. The mutant dark-nogain leaves the second out, as the lab did before
  takepic_dark_wanted(view, sv) {
    const rec = this.s.storage?.rec;
    if (!view || !rec) return false;
    return !!view.scene.hot_pixels || (sv < DARK_GAIN_SV && this.s.opts.mutant !== 'dark-nogain' && rec.still_ready());
  }
  // whether the image library's subtraction of a dark frame has its two Bayer frames of the lab's (take.mjs darksub),
  // and so runs: Live ND's two sums, and a still's exposure and dark frame (takepic_dark_fill)
  takepic_dark_ready() {
    const d = this.takepic_nd?.light && this.takepic_nd.job ? this.takepic_nd : this.takepic_dark;
    if (!d || d.off) return false;
    d.off = true;
    return true;
  }
  // the exposure's and the dark frame's Bayer frames of the still being taken, at the dark frame's end
  takepic_dark_fill(seconds, sv) {
    const rec = this.s.storage?.rec, view = this.views.get(this.release) ?? null, hot = this.hot_exposure(view, seconds), held = this.takepic_due_shot, { id } = held;
    this.takepic_dark = null;
    if (this.takepic_dark_lost === held || !this.takepic_dark_wanted(view, sv)) return;
    // (its white balance waits for TAKE's fills: before them the step finds gains of 1, and REC keeps those for the
    // shot, X. So the frame is the sensor's own signal of the light, which takepic_hot balances)
    rec.light_know(id, view);
    const bare = SC.rawView(view.light ? { ...view, light: { ...view.light, gains: [1, 1] } } : view);
    // (the converter's part of the frame as the capture took it: TAKE has not filled the record yet)
    this.takepic_dark = { held, off: false, levels: rec.still_raw(id, this.s.picture_frame(bare.view), hot, bare.noise, this.take.dark_buffers()) };
  }
  // the held shot's picture, where its scene has hot pixels or its dark frame was taken off it by the library: its Bayer
  // frame's, made now for a shot without a dark frame; the frame stays in the shot's buffer for REC (rec.mjs raw_keep)
  takepic_hot(held, release) {
    const rec = this.s.storage?.rec, view = rec ? this.views.get(release) ?? null : null, hot = this.hot_exposure(view, view?.hot_s ?? view?.capture.shutter_s);
    // (a handheld High Res Shot's picture is its merge's: its frames, S-HANDLUMA's, have no hot pixels, and the shot has no
    // Bayer buffer of a still's)
    if (!view || view.picture || held.hand) return;
    // (this request's own: TAKE uses a shot's number again, and a multiple exposure's frame leaves the ones made for it)
    const dark = this.takepic_dark?.held === held ? this.takepic_dark : null;
    if (!hot && !dark) return;
    if (dark && !dark.off) throw new FirmwareError(`${hot ? 'A-HOTPIX-1' : 'S-RAWSCENE'}: the shot ${held.id} has a dark frame that TAKE_MAIN did not have taken off its exposure: its picture is not known`);
    if (!dark) this.s.view_tele(view, rec.zoom_ratio(held.id));                    // (record_picture's, before the frame is made)
    rec.light_wb(held.id, view);
    if (!dark) {
      const bare = SC.rawView(view);
      rec.still_raw(held.id, this.s.picture_frame(bare.view), hot, bare.noise);
    }
    this.takepic_dark = null;
    // (under a light the dark frame's exposure is not balanced yet: the gains found now are the picture's, R, Gr, Gb, B)
    const g = view.light?.gains, taken = dark && g ? { ...dark.levels, wb: dark.levels.wb.map((v, k) => v * [g[0], 1, 1, g[1]][k]) } : dark?.levels;
    this.views.set(release, { ...view, picture: rec.still_picture(held.id, taken) });
    rec.raw_keep = held.id;
  }
  // The shot's picture is the DSP's Bayer frame developed by the lab (as a multiple exposure's sum, rawscene.mjs), kept
  // as the release's view; the file is recorded as a burst's
  takepic_nd_picture(shot) {
    const nd = this.takepic_nd, rec = this.s.storage?.rec;
    if (!nd?.made) throw new FirmwareError(`${nd?.of.sum ?? 'S-NDSUM'}: TAKE_MAIN tells the application of ${nd?.of.name ?? 'Live ND'}'s picture, the shot ${shot}, with no frame made of its frames by the DSP: its picture is not known`);
    this.log.push(['cbs', `TAKE_MAIN's event for the shot ${shot}, ${nd.of.name}'s ${nd.count} frames: the lab's picture first (${nd.of.sum})`]);
    if (nd.light && !nd.off) throw new FirmwareError(`${nd.of.sum}: TAKE_MAIN tells the application of ${nd.of.name}'s picture, the shot ${shot}, whose dark frames were not taken off it: its picture is not known`);
    this.views.set(nd.release, { ...(nd.light ?? nd).views[0], picture: rec.nd_picture(shot, nd.light ? null : nd.made, (nd.light ?? nd).frames[0], nd.of) });
    rec.light_know(shot, this.views.get(nd.release));                              // (whichever shot has it: its record can be an earlier one's)
    this.takepic_nd = null;
    rec.raw_keep = shot;
    try { if (this.takepic_file({ id: shot, used: false, native: true, release: nd.release })) this.takepic_shots?.add(shot); } finally { rec.raw_keep = null; }
    this.takepic_releases?.set(shot, nd.release);
  }
  // S-LIVEEXP: LIVE TIME and LIVE COMP (take.mjs STILL.live, STILL.comp; docs/hle-gaps/4.3.md 4.3.107). Each frame TAKE_MAIN is
  // handed is the scene over its own part of the exposure (play.mjs scene_span): LIVE COMP's of half the composite time,
  // LIVE TIME's of the time since the last readout. TAKE_MAIN has them summed or merged into the shot's Bayer buffer, which is developed
  // for the display (takepic_live_shown) and at the end for the file (takepic_live_picture). rq: TAKE_MAIN's capture request
  takepic_live_start(held, rq) {
    this.takepic_live = null;
    this.s.scene_liveexp(null);
    const rec = this.s.storage?.rec, dsp = this.s.cpu1?.dsp;
    if (!rec || !(rq?.live || rq?.comp?.series)) return;
    const from = this.takepic_from, frame_ns = rq.comp ? rq.comp.span_ms * 1e6 : null;
    this.takepic_live = { id: held.id, release: this.release, from, frame_ns, done: from, end: null, camera: rq.camera, frames: [], levels: rec.live_levels(held.id) };
    if (dsp) dsp.comp_done = (job) => this.takepic_live_merged(job);
    if (rq.comp) dsp?.model?.comp_start(rq.comp);
  }
  // the frame number (LIVE COMP's own, from 1) in the buffer of the Bayer handle, as TAKE_MAIN is handed it (in its run)
  takepic_live_frame(handle, number) {
    const L = this.takepic_live, rec = this.s.storage?.rec;
    if (!L) return false;
    const [from, to] = L.frame_ns ? [L.from + (number - 1) * L.frame_ns, L.from + number * L.frame_ns] : [L.done, L.end ?? this.s.lab.lab_time()], n = L.frames.length;
    // (the noise's seed, each frame's own; a flash fires at the exposure's start: its light is in the first frame)
    const view = this.s.scene_span(from, to, L.camera, L.release + n / (n + 1), n === 0 ? this.views.get(L.release)?.scene.flash ?? null : null);
    L.done = to;
    const bare = SC.rawView(view);                                                 // (the noise is the Bayer frame's)
    L.frames.push(rec.live_fill(handle, this.s.picture_frame(bare.view, L.levels.size), L.levels, bare.noise));
    this.log.push(['cbs', `the live exposure's frame ${n + 1}: the scene from ${((from - L.from) / 1e9).toFixed(3)} to ${((to - L.from) / 1e9).toFixed(3)} s in the Bayer handle 0x${handle.toString(16)} (S-LIVEEXP)`]);
    return true;
  }
  // S-LIVECOMP: a merge of the DSP's (dspeng.mjs comp_output): of the two frames put in last
  takepic_live_merged(job) {
    const L = this.takepic_live, last = L?.frames.slice(-2) ?? [], given = job.frames.slice(0, 2);
    if (!L?.levels || last.join() !== given.join()) throw new FirmwareError(`S-LIVECOMP: DSP job 2 merges the frames at ${given.map(h8).join(', ')}, the lab put in ${last.map(h8).join(', ') || 'none'}`);
    this.s.storage.rec.live_merged();
  }
  // REC_PREPRO's development of the shot so far, on the display
  takepic_live_shown(shot) {
    const L = this.takepic_live;
    if (!L?.frames.length) return;
    if (L.id !== shot) throw new FirmwareError(`S-LIVEEXP: TAKE_MAIN has REC show the shot ${shot} while the live exposure's is ${L.id}`);
    this.s.scene_liveexp(this.s.storage.rec.live_picture(shot, L.levels));
  }
  // the picture of the finished shot, as its release's view; false where the shot is no live exposure's, or none of its
  // frames was handed on
  takepic_live_picture(held) {
    const L = this.takepic_live;
    if (L?.id !== held.id) return false;
    const release = held.release ?? this.release, view = this.views.get(release), own = L.frames.length > 0;
    if (own && view) this.views.set(release, { ...view, picture: this.s.storage.rec.live_picture(held.id, L.levels) });
    this.takepic_live = null;
    this.s.scene_liveexp(null);
    return own;
  }
  // S-TAKEPIC, silent Sequential and Pro Capture: TAKE_PROXY's own take request to TAKE_MAIN (take.mjs send: TAKE_EXEC 11
  // or 12, its packet's first word the shot, X), one a frame and before its capture. Pro Capture drops the oldest shots
  // it keeps and takes their numbers again: the release that had the number has no picture then
  takepic_frame_note(shot) {
    const k = this.takepic_frames.findIndex((f) => f.shot === shot && f.release !== null);
    if (k >= 0) this.views.delete(this.takepic_frames.splice(k, 1)[0].release);
    this.takepic_merge.delete(shot);
    this.multi_shots.delete(shot);
    this.takepic_frames.push({ shot, release: null });
  }
  // S-TAKEPIC, High Res Shot (TAKERDY_E143's command 18; docs/hle-gaps/4.3.md 4.3.75): the request goes to TAKE_MAIN
  // natively and its shot is noted, as command 11's; its frames' captures are the lab's exposures. The picture is the
  // merge of the frames by the ISEQ tasks (take.mjs PIXSHIFT, hireshand.mjs; docs/hle-gaps/4.3.md 4.3.104); a frame alone
  // never stands for it: takepic_still_reply refuses where the merge was not made. Without the still states nothing takes the request, so it is refused here
  takepic_highres(q, w, what) {
    if (!this.take?.still) throw this.takepic_highres_refused(`${what} without TAKE_MAIN's still states`);
    if (this.takepic_held) throw new FirmwareError(`S-TAKEPIC: ${what} while the take-picture request of token ${h8(this.takepic_held.w[1])} is still open`);
    const id = this.s.lab.sim.u32(((w[3] >>> 0) + TAKERDY_E143.highres_shot_at - 2) >>> 0) >>> 16;
    this.takepic_held = { q, w: [...w], id, used: false, native: true, highres: true };
    this.takepic_hand = null;
    for (const f of this.takepic_frames) if (f.release !== null) this.views.delete(f.release);
    this.takepic_frames = [];                                                      // (a new series: the last one's are given up)
    this.log.push(['takerdy', `${what} (take picture, High Res Shot): to TAKE_MAIN natively; the application's shot ${id} noted for its frames' captures (S-TAKEPIC)`]);
  }
  takepic_highres_refused(what) {
    return new FirmwareError(`S-TAKEPIC: High Res Shot: ${what}: its picture is the pixel-shift merge of its frames, which the lab does not run, and an ordinary frame is not written for it (docs/hle-gaps/4.3.md 4.3.75)`);
  }
  // S-TAKEPIC at StlTake (take.mjs still_request): TAKE_MAIN's capture request 7; the lab's capture of the shot noted at
  // command 11 starts (its end: takepic_capture)
  takepic_still_capture() {
    const held = this.takepic_held;
    if (held?.highres && !this.take.highres_mode()) return this.takepic_silent_capture(held);
    if (held?.highres) return this.takepic_hand_capture(held);
    // (a series: command 11's shot is captured, and perhaps replied to, when the next capture's request comes)
    if (this.takepic_series.length && (!held || held.captured)) return this.takepic_series_capture();
    if (!held?.native || held.captured || this.takepic_due !== null) throw new FirmwareError(`S-TAKEPIC: StlTake's capture request with ${held ? `the shot ${held.id} ${held.captured ? 'captured' : 'held'}${held.native ? '' : ' (not the still states\')'}` : 'no take-picture request noted'}${this.takepic_due !== null ? ', a capture still due' : ''}`);
    // Pro Capture (39) asked for with command 11 is the application's base sequence, as at S-UHSCAP's request for 42 and
    // 43 (take.mjs uhs_request): it asks REC for a frame's file before the lab has its picture, frees no shot, and PLAY
    // takes its work buffer from MM's bank 0 (X; docs/hle-gaps/4.8.md 4.8.51; the mutant procap-setting: not refused, the
    // test of that buffer, test_playswipe.mjs)
    const drive = held.captured || held.highres || this.s.opts.mutant === 'procap-setting' ? null : (this.drive_ids ??= driveIdsOf(this.s.lab.image)).drive;
    if (drive !== null && this.s.lab.get(drive) === PRO_CAPTURE) throw new FirmwareError(`S-TAKEPIC: Pro Capture (the drive's setting ${drive} at ${PRO_CAPTURE}) with TAKE_EXEC ${held.w[2]}: ${BASE_SEQUENCE} (docs/hle-gaps/4.6.md 4.6.29)`);
    // a series: TAKE_MAIN calls REC's pre-process request itself after the first frame (take.mjs S-RECPREPRO),
    // before the lab's first picture, so REC's inits (H-RECINIT, H-RECSHARED: the packet ring it takes a slot of) come
    // first
    const rec = this.takepic_series.length ? this.s.storage?.rec : null;
    if (rec && !rec.started) rec.bring_up();
    this.takepic_start('StlTake\'s capture request 7: S-TAKEPIC\'s capture starts (TAKE_MAIN\'s still states)');
    held.release = this.release;
    const rq = this.take.still_capture_open();
    held.prepares = rq?.comp?.series === false;                                    // (LIVE COMP's first press)
    this.takepic_live_start(held, rq);
  }
  // S-TAKEPIC, a handheld High Res Shot (docs/hle-gaps/4.3.md 4.3.104): the captures of its one shot's twelve frames, each
  // asked for by HsContTake as StlTake asks for a still's. Its merge (hireshand.mjs HandMerge) is opened at the first one, where
  // REC and the DSP service run; without them the ISEQ tasks' first job ends the session by name (take.mjs iseq_go). REC's
  // inits come first, as for a series: TAKE_MAIN calls its pre-process request after each frame (S-RECPREPRO)
  takepic_hand_capture(held) {
    if (this.takepic_due !== null) throw new FirmwareError(`S-TAKEPIC: High Res Shot: a capture request of the shot ${held.id} with a capture still due`);
    if (!held.captured) this.takepic_hand = this.hand_open(held.id);
    this.takepic_start(`the capture request 7 of High Res Shot's frame ${(this.takepic_hand?.releases.length ?? 0) + 1}: S-TAKEPIC's capture starts`, held);
    this.takepic_hand?.releases.push(this.release);
  }
  // the merge of the shot id, or null where the lab does not make it. The stand-ins' hooks are set at a session's first one
  hand_open(id) {
    const { s } = this, { lab, storage, cpu1 } = s, rec = storage?.rec, dsp = cpu1?.dsp, { mutant } = s.opts;
    if (!rec?.shot || !dsp?.unit || mutant === 'takepic-no-hand') return null;
    if (!rec.started) rec.bring_up();
    if (rec.hand_no() !== null) return null;
    this.hand_facts ??= ruleOf(lab.image, 'handMerge', () => handMerge(lab.image)) ?? null;
    const F = this.hand_facts, { bus, ems1 } = lab.sim.m.devices, hand = () => this.takepic_hand;
    if (!F || !ems1) return null;
    if (!this.hand_ready) {
      this.hand_ready = true;
      if (!this.ems1_ready) lab.call(F.ems1, null, null, null, 2000000);           // H-EMS1INIT (--lv-frames' frames or a focus stack ran it)
      this.ems1_ready = true;
      rec.hand_ran('init');
      ems1.blocks = (ch, params) => hand().blocks(ch, params); ems1.waits = () => hand() !== null;
      lab.hook(F.ask, (h, r) => { hand().ask(r.a0 >>> 0, mutant !== 'handcomp-lost' || hand().asks.length < 6 || hand().asks.length > 7); h.finish(r, { d0: 0 }); }, 'S-HHHR');
      for (const [n, job] of Object.entries(F.jobs)) dsp.job(+n, job, 'S-HANDCOMP, the merge of a handheld High Res Shot', {
        asked: (h, r) => { hand().asked(+n, r.a0 >>> 0); return false; }, output: (c) => hand().output(+n, c), ends: mutant !== 'handcomp-fail' || +n !== 14 });
    }
    return new HandMerge(id, { bus, wide: MODEL !== 'E143', u32: (a) => lab.sim.u32(a >>> 0) >>> 0, write: (a, b) => lab.sim.write(a, b), ran: (step) => rec.hand_ran(step),
      frame: (k) => { const bare = SC.rawView(this.views.get(hand().releases[k]) ?? null); return rec.hand_frame(s.picture_frame(bare.view, hand().size), hand().levels, bare.noise); } });
  }
  // S-TAKEPIC, silent Sequential (command 18 with High Res Shot off; docs/hle-gaps/4.6.md 4.6.29): one request for the
  // whole series, whose frames' shots are TAKE's own: TAKE_PROXY asks TAKE_MAIN for each, and its event names the shot
  // (S-UHSCAP's proxy_shot, takepic_burst_picture). Each capture is an ordinary still's, of the first shot asked for and
  // not yet captured; its release is kept for that event. Pro Capture (drive 39) captures from S1 on and posts only the
  // shots it still keeps at S2
  takepic_silent_capture(held) {
    const next = this.takepic_frames.find((f) => f.release === null);
    if (this.takepic_due !== null || !next) throw new FirmwareError(`S-TAKEPIC: silent Sequential: StlTake's capture request with ${next ? 'a capture still due' : 'no shot TAKE_PROXY asked for'}`);
    this.takepic_start('StlTake\'s capture request 7: S-TAKEPIC\'s capture of silent Sequential\'s next frame starts', held);
    next.release = this.release;
  }
  // S-TAKEPIC on a series (TAKE_NEXT's comment): the further frame's shot noted for its own capture and picture
  takepic_series_note(q, w) {
    const id = this.s.lab.sim.u32(w[3] >>> 0) & 0xFFFF;
    if (this.takepic_held) this.takepic_held.series = true;                        // (command 11's shot, its first)
    this.takepic_series.push({ q, w: [...w], id, used: false, native: true, series: true });
    this.takepic_merge.delete(id);
    this.log.push(['takerdy', `${this.queue_name(q)} cmd ${w[2]} [${w.map(h8).join(' ')}] (a series' next frame): to TAKE_MAIN natively; the application's shot ${id} noted for the lab's picture at its own capture (S-TAKEPIC)`]);
  }
  // HsContTake's capture request 7 (StlTake's own request, from the same call): the next noted shot's, in the order of
  // command 12's list
  takepic_series_capture() {
    const next = this.takepic_series.find((x) => !x.captured);
    if (!next || this.takepic_due !== null) throw new FirmwareError(`S-TAKEPIC: a series' further capture request with ${next ? `a capture still due before the shot ${next.id}` : 'no command 12 shot left for it'}`);
    this.takepic_start(`HsContTake's capture request 7: S-TAKEPIC's capture of the series' shot ${next.id} starts`, next);
    next.release = this.release;
  }
  // the shot of the still states whose take-picture request TAKE_MAIN answers with the token to the queue q: command
  // 11's, or one of command 12's; null for another post
  takepic_open(q, token) {
    return [this.takepic_held, ...this.takepic_series].find((x) => x?.native && !x.replied && x.w[0] === q && x.w[1] === token) ?? null;
  }
  // S-TAKERDY's synchronous take-ready (TAKERDY_E143's command 2, E143): a synchronous send to S-MODACK's queue q of
  // command d1 with the packet a0; returns the event that follows S-MODACK's E_OK in pump ({to, msg}) or null
  take_ready_sync(q, command, packet) {
    const T = TAKERDY_E143, tr = this.take_requests;
    if (!this.takerdy_on || T.prepare === null || command !== T.prepare || apiQueues()[T.queue] !== q || !packet) return null;
    if (this.s.opts.mutant === 'takerdy-no-prepare') return null;                 // (test_moviedial.mjs's control)
    const lab = this.s.lab, kind = lab.sim.u32(packet + tr.kind_at) >>> 0;
    if (kind !== T.ready_kind) {
      this.log.push(['takerdy', `${this.queue_name(q)} sync cmd ${command} of kind ${h8(kind)}: not the take-ready S-TAKERDY knows, S-MODACK's E_OK alone`]);
      return null;
    }
    return { to: lab.sim.u32(packet + tr.queue_at) >>> 0, msg: [0, tr.event, 0] };
  }
  // S-TAKEPIC: the shot id of the held take-picture request for H-SHOTALLOC (rec.mjs shot_alloc), marked used; null
  // with none held (or the stand-in off)
  takepic_shot() {
    const held = this.takepic_picture ?? this.takepic_held;                        // (a still states' reply names its own)
    if (!held || held.used) return null;
    held.used = true;
    return held.id;
  }
  // S-TAKEPIC: TAKE_MAIN's reply to the held request once its shot's picture is recorded (S-MODACK's reply form
  // {0, token, packet}, 0x50399c4f's: the status, the request's token and parameter, to its reply queue)
  takepic_reply() {
    const held = this.takepic_held;
    if (!held?.used) return;
    this.takepic_held = null;
    this.takepic_replies += 1;
    if (this.takepic_run?.stop === TAKE_ABORT) {                                   // (token 65's handler, E144 0x502a2e26, D)
      this.log.push(['takerdy', `${this.queue_name(held.q)} cmd ${held.w[2]} token ${h8(held.w[1])}: the shot ${held.id} aborted in its exposure, the reply ${TAKE_NOT_TAKEN} (S-TAKEPIC)`]);
      this.acks.push({ q: held.q, w: held.w, status: TAKE_NOT_TAKEN });
      return this.takepic_run_end();
    }
    this.log.push(['takerdy', `${this.queue_name(held.q)} cmd ${held.w[2]} token ${h8(held.w[1])}: TAKE_MAIN's reply ${held.prepares ? 'to LIVE COMP\'s preparation, no picture' : 'after the picture'} of shot ${held.id} (S-TAKEPIC)`]);
    if (!held.prepares && !this.takepic_merge.has(held.id)) {
      if (!held.bare) this.takepic_shots?.add(held.id);                            // S-TAKEFREE's shot (none without a card)
      this.takepic_releases?.set(held.id, this.release);                            // S-RECVIEW's
    }
    // S-TAKECMPL: StlEnd2's take-complete event after the reply, to the queue the packet named when the request was
    // taken (held.to; Standby's command 11 keeps it, 0x503b790c)
    const tc = takeComplete();
    this.acks.push(tc && held.to !== undefined ? { q: held.q, w: held.w, then: { to: held.to, msg: [0, tc.event, 0], kind: 'complete' } } : { q: held.q, w: held.w });
    if (this.takepic_run && (!this.takepic_run.more || this.takepic_run.last || this.takepic_run.stop !== null)) return this.takepic_run_end();
    this.pump();
  }
  // S-TAKEFREE (TAKEFREE_E143's comment): for a request the API sender posts to S-MODACK's queue q (w its four words),
  // the shot whose take-free event REC_IMAGE would publish for it, {shot}, published before S-MODACK's reply (pump):
  // the application's still record request (REC_EXEC_MAIN command 16) whose parameter block names at +8 a shot that
  // S-TAKEPIC recorded and answered, with +86 (the packet's +220) not 0. Else null (logged where the request is the
  // still record request)
  take_free(q, w, queues = apiQueues()) {
    const F = takeFree();
    if (!this.takepic_on || !F || queues[F.queue] !== q || (w[2] >>> 0) !== F.command) return null;
    const sim = this.s.lab.sim, p = w[3] >>> 0, shot = sim.u32(p + F.handle_at) >>> 0, b = sim.read(p + F.flag_at, 2), flag = b[0] | b[1] << 8;
    const what = `${this.queue_name(q)} cmd ${w[2]} token ${h8(w[1])} (shot ${shot}, +${F.flag_at} ${flag})`;
    if (this.takepic_merge.has(shot)) {
      // the merge (docs/hle-gaps/4.3.md 4.3.73, 4.3.79): the block's +72 is the Mode, 4108 for HDR1 and HDR2 (4097 for
      // a still's file), +8..+20 the frames' shots, +124 their count (X). Its one picture is recorded before
      // S-MODACK's reply (pump), and REC_IMAGE publishes the take-free event itself; another request is refused
      const m = sim.read(p + blockAt(MERGE.mode_at), 2), mode = m[0] | m[1] << 8, n = blockCount(sim, p);
      const tripod = this.s.storage?.rec?.merge_frame(shot) === KIND_TRIPOD, frames = tripod ? MERGE.tripod : MERGE.frames;
      const shots = Array.from({ length: Math.min(n, frames) }, (_, k) => sim.u32(p + F.handle_at + 4 * k) >>> 0);
      const known = n === frames && shots.every((id) => this.takepic_merge.has(id));
      if (mode === MERGE.mode && known) return { merge: { w: [...w], shots, what, tripod, flag }, shot: shots[1] };
      throw new FirmwareError(`S-TAKEPIC: ${tripod ? 'High Res Shot' : 'the HDR merge'}: the application asks REC for one file of the ${n} frames ${shots.join(', ')} (${what}, Mode ${mode}): not the request of Mode ${MERGE.mode} for ${frames} frames without a picture that the lab records (docs/hle-gaps/4.3.md 4.3.79)`);
    }
    const stack = stackShots(this, p, F, what);
    if (stack) return { merge: { w: [...w], shots: stack, what, stack: true } };
    if (!this.takepic_shots.has(shot)) { this.log.push(['takefree', `${what}: not a shot S-TAKEPIC recorded, no take-free event`]); return null; }
    if (flag === 0) { this.log.push(['takefree', `${what}: REC_IMAGE publishes no take-free event for a packet whose +220 is 0`]); return null; }
    this.takepic_shots.delete(shot);
    const host = this.host_shot(shot, this.record_device(p), what);
    return host ? { shot, host } : { shot };
  }
  // The RecordDevice of the still record request with the block p, where a PTP host can ask for the picture; else null
  record_device(p) {
    const H = this.s.storage?.rec?.to_host;
    if (!H) return null;
    const d = this.s.lab.sim.read(p + H.device_at, 2);
    return d[0] | d[1] << 8;
  }
  // The picture of the shot that REC_FILE holds for the PC, or null, at the request that names device: compared with
  // the one it was recorded with (REC takes a value outside 1 to 7 for 1, 0x50539ce2)
  host_shot(shot, device, what) {
    if (device === null) return null;
    const host = this.host_shots.get(shot) ?? null, want = host?.device ?? 1;
    this.host_shots.delete(shot);
    if ((device >= 1 && device <= 7 ? device : 1) !== want && this.s.lab.mutant !== 'pcrec-card') throw new FirmwareError(`S-RECREQ: ${what}: the request's RecordDevice (+${this.s.storage.rec.to_host.device_at}) is ${device}, the picture was recorded with ${want}`);
    return host;
  }
  // S-TAKEPIC, HDR1 and HDR2 (docs/hle-gaps/4.3.md 4.3.79): the one picture of the merge's shots, at the application's
  // record request w: REC's packet is REC_MAIN's own of that request (rec.mjs request_packet; takepic_request), whose
  // HandleTarget is the second shot (0x5053a01d), and the pixels the lab's merge of the frames' captures
  // (A-HDRMERGE-1, scene.mjs mergeFrame). The view is kept as the last frame's release, its shutter time the frames'
  // mean in EV, which is what the EXIF set gives the file (X). A High Res Shot's on a tripod (docs/hle-gaps/4.3.md 4.3.97) is
  // REC's own composition of the shots' Bayer frames (takepic_file) with S-HIRESCOMP for the DSP, developed from it
  // (rec.mjs image_native); HandleTarget is its first shot (4.3.93)
  takepic_merge_picture({ w, shots, what, tripod = false, stack = false, flag = 0 }) {
    if (tripod) return this.takepic_tripod_picture(w, shots, what);
    if (stack) return this.takepic_stack_picture(w, shots, what);
    const releases = shots.map((id) => this.takepic_merge.get(id).release), views = releases.map((n) => this.views.get(n));
    const text = `the HDR merge of the shots ${shots.join(', ')} (Mode ${MERGE.mode})`;
    this.log.push(['takerdy', `${what}: ${text}: the lab's picture first (S-TAKEPIC, A-HDRMERGE-1)`]);
    const shot = this.takepic_picture = { id: shots[1], used: false, native: true, request: [...w], one: views[1] };
    this.merge_view(releases);
    try {
      if (this.several_here()) this.merge_record(shots.map((id) => this.takepic_merge.get(id)));
      else this.record_picture(releases.at(-1));
    } finally { this.takepic_picture = null; }
    if (!shot.used) throw new FirmwareError(`S-TAKEPIC: ${what}: the HDR merge's picture was not recorded (no card mounted): REC's answer to such a request is not modelled`);
    for (const id of shots) this.takepic_merge.delete(id);
    this.takepic_merges += 1;
    // (before the OM-1 REC_IMAGE's own packet is the lab's, without the flag: its publish for the second shot, at E144
    // 0x503f7651..0x503f76d3 and E130 0x503d9489, not at the usual place, 0x503d9f51..0x503d9f5f, D, is S-TAKEFREE's)
    return this.several_here() && flag !== 0;
  }
  // the view of the merge of the captures of releases, under the last one's
  merge_view(releases) {
    const views = releases.map((n) => this.views.get(n));
    if (!views.every(Boolean)) return;
    const mean = (f) => views.reduce((a, v) => a + f(v.capture), 0) / views.length;
    const capture = { ...views.at(-1).capture, shutter_s: 2 ** mean((c) => Math.log2(c.shutter_s)), ev_offset: +mean((c) => c.ev_offset).toFixed(2) };
    this.views.set(releases.at(-1), { ...views.at(-1), merge: views, capture });
  }
  takepic_tripod_picture(w, shots, what) {
    const held = shots.map((id) => this.takepic_merge.get(id)), raws = held.map((x) => x.raw), no = this.s.storage.rec.tripod_no(raws);
    if (no !== null) throw this.takepic_highres_refused(`the request for the file of the shots ${shots.join(', ')} (${what}): ${no}`);
    this.log.push(['takerdy', `${what}: a High Res Shot's file of the shots ${shots.join(', ')} (Mode ${MERGE.mode}): REC composes their Bayer frames first (S-TAKEPIC, S-HIRESCOMP)`]);
    const shot = this.takepic_picture = { id: shots[0], used: false, native: true, request: [...w], tripod: raws };
    try { this.record_picture(held[0].release); } finally { this.takepic_picture = null; }
    if (!shot.used) throw new FirmwareError(`S-TAKEPIC: ${what}: the High Res Shot's file was not recorded (no card mounted): REC's answer to such a request is not modelled`);
    for (const id of shots) this.takepic_merge.delete(id);
    this.takepic_merges += 1;
  }
  // Focus Stacking's one file (docs/hle-gaps/4.3.md 4.3.105), after the frames' own: REC's packet is REC_MAIN's own of the
  // request w, whose HandleTarget is the first shot, the reference (0x50539fa3..0x5053a001, D), and the picture is the image
  // library's own merge (focusrun.mjs, S-FOCUSDEV, 4.3.123), or none where it left too many frames out. Its view has a key of its own behind the last frame's release: the
  // frames' views stay their files'. REC publishes the take-free event itself, so none is left for S-TAKEFREE
  takepic_stack_picture(w, shots, what) {
    const releases = shots.map((id) => this.takepic_releases.get(id)), views = releases.map((n) => this.views.get(n)), key = Math.max(...releases) + 0.5;
    this.log.push(['takerdy', `${what}: the focus stack of the shots ${shots.join(', ')} (Mode ${MERGE.mode}): REC's merge first (S-TAKEPIC, S-FOCUSDEV)`]);
    if (views.every(Boolean)) this.views.set(key, { ...views[0], stack: views.map((v) => ({ ...v })) });   // (copies: the merge's gains are one, the frames' their own)
    const shot = this.takepic_picture = { id: shots[0], used: false, native: true, request: [...w], stack: shots };
    try { this.record_picture(key); } finally { this.takepic_picture = null; }
    if (!shot.used) throw new FirmwareError(`S-TAKEPIC: ${what}: the focus stack's file was not recorded (no card mounted): REC's answer to such a request is not modelled`);
    for (const id of shots) this.takepic_shots.delete(id);
    if (this.s.storage.rec.stacks.at(-1)?.lost) this.views.delete(key); else this.takepic_merges += 1;
  }
  // Focus Stacking's last frame (docs/hle-gaps/4.3.md 4.3.105): REC's answer to its record request waits for TAKE's
  // take-complete event, as on the camera, where REC still develops the frame when the sensor's part is over. The
  // application counts REC's answers (event 908, the object's +148) in its state 107, where the frames are taken, and in
  // 109, which the take-complete event (790) brings, and only there compares them with MODE_FOCUS_STACKING_NUMBER and
  // asks for the merge. With the last answer ahead of the event it asked for none until the next key (X).
  // ack: the answer about to be given; true where it is kept (stack_complete gives it back)
  stack_hold(ack) {
    const shot = ack.before.shot;
    if (ack.before.merge) { if (ack.before.merge.stack) this.stack_count = 0; return false; }
    if (!shot || ack.late || !this.take?.still || this.s.storage?.rec?.shot_kind(shot) !== KIND_STACK) return false;
    const lab = this.s.lab, id = (this.stack_number ??= settingIds(lab.image)(STACK_NUMBER));
    this.stack_count += 1;
    if (id === null || this.stack_count !== lab.get(id) || this.s.opts.mutant === 'stack-early') return false;
    this.log.push(['takefree', `the still record request of token ${h8(ack.w[1])}, a focus stack's last frame: its answer waits for TAKE's take-complete event`]);
    this.stack_held = ack;
    return true;
  }
  // TAKE posted its take-complete event (take.mjs): the answer kept, behind it
  stack_complete() {
    const ack = this.stack_held;
    this.stack_count = 0; this.stack_held = null;
    if (ack) this.acks.push({ ...ack, seq: undefined, late: true });
  }
  // the shots of the focus stack whose file is being recorded (rec.mjs record), null for another picture
  takepic_stack() { return this.takepic_picture?.stack ?? null; }
  // the Bayer frames of the High Res Shot whose file is being recorded (rec.mjs record), null for another picture
  takepic_tripod() { return this.takepic_picture?.tripod ?? null; }
  // the merge of the handheld High Res Shot whose file is being recorded (rec.mjs record), null for another picture
  takepic_hand_picture() { return this.takepic_picture?.hand ?? null; }
  // the picture of an HDR merge's second shot alone, whose Bayer frame is the merge's .ORF (rec.mjs record; its view's
  // window is set with the merge's, view_tele): its JPEG, null where the merge's captures had no live view
  takepic_one_jpeg() {
    const view = this.takepic_picture?.one ?? null;
    return view && jpegOfFrame(this.s.picture_frame(view), this.play_native ? { dht: this.play_native.dht } : {});
  }
  // the capture a RAW file of the picture being recorded holds (rec.mjs orf_scene): its own, of an HDR merge the second
  // shot's (docs/hle-gaps/4.3.md 4.3.109); null without the live view
  raw_view() { return this.takepic_picture?.one ?? this.picture_view ?? null; }
  // the application's record request whose picture is being recorded (rec.mjs record), null for a still's
  takepic_request() { return this.takepic_picture?.request ?? null; }
  // Multiple Exposure's still record requests (multiexp.mjs; docs/hle-gaps/4.3.md 4.3.80), of take_free's form (q the
  // queue, w the four words). Mode 4098 names the combination's target and its sources, which multi_record has REC add
  // ({shot, multi: {id, frames, sum: the request}}; docs/hle-gaps/4.3.md 4.3.89) before the reply, so that the picture
  // is there when the application asks for its rec view, which it does before the file (X). Mode 4097 of the target, or
  // of a frame on its own, asks for the file: {shot, multi: {id, frames}} for multi_record, which pump runs before
  // S-TAKEFREE's event and the reply; device: the RecordDevice it names (host_shot). Else null, and take_free's rule
  // holds
  multi_request(q, w, queues = apiQueues()) {
    const F = takeFree();
    if (!this.takepic_on || !F || queues[F.queue] !== q || (w[2] >>> 0) !== F.command) return null;
    const sim = this.s.lab.sim, p = w[3] >>> 0, shot = sim.u32(p + F.handle_at) >>> 0, b = sim.read(p + blockAt(COMBINE.mode_at), 2), mode = b[0] | b[1] << 8;
    const what = `${this.queue_name(q)} cmd ${w[2]} token ${h8(w[1])}`;
    if (mode === COMBINE.mode) {
      const n = blockCount(sim, p), ids = Array.from({ length: Math.min(n, COMBINE.max) }, (_, k) => sim.u32(p + F.handle_at + 4 * (k + 1)) >>> 0);
      const from = `the combination of the ${n} shots ${ids.join(', ')} into the shot ${shot} (${what}, Mode ${mode})`;
      // (a shot that is no capture of the lab's may be Overlay's RAW file, setting 268: multi_record asks its record, as
      // no call of the firmware's functions can be made from here)
      const no = (id) => `S-TAKEPIC: ${from}: the shot ${id} is no frame of a multiple exposure the lab captured: not modelled, no picture is written`;
      if (n < 1 || n > COMBINE.max) throw new FirmwareError(`S-TAKEPIC: ${from}: 1 to ${COMBINE.max} sources are read: not modelled, no picture is written`);
      if (!this.multi_shots.has(ids.at(-1))) throw new FirmwareError(no(ids.at(-1)));
      const frames = ids.map((id) => this.multi_shots.get(id) ?? { release: null, unread: { id, no: no(id) } }), release = frames.at(-1).release;
      this.multi_target = { id: shot, frames, summed: true };
      for (const id of ids) this.multi_shots.delete(id);
      this.takepic_releases.set(shot, release);                                    // S-RECVIEW's
      this.log.push(['takerdy', `S-TAKEPIC: ${from}: REC adds them, the file at the request for it`]);
      return { shot, multi: { ...this.multi_target, sum: [...w] } };
    }
    if (mode !== COMBINE.still && mode !== ART_MODE) return null;
    const m = this.multi_target?.id === shot ? this.multi_target : this.multi_shots.has(shot) ? { id: shot, frames: [this.multi_shots.get(shot)] } : null;
    if (m === null) return null;
    if (mode === ART_MODE) m.mode = mode;                                          // the ART bracket (artbkt.mjs): a file a mode
    if (m === this.multi_target) this.multi_target = null; else this.multi_shots.delete(shot);
    return { shot, multi: m, device: this.record_device(p) };
  }
  // What multi_request asked for. sum: the frames' combination, made by REC_IMAGE in the target's Bayer buffer (rec.mjs
  // multi_sum); its picture takes the last frame's place in the kept views, and the request gets no take-free event.
  // Else the picture: a frame's own, or the combination's, over the Bayer frame its shot has (rec.mjs raw_keep).
  // Whether it was recorded (not without a card)
  // mode: the ART bracket's request, whose Mode REC_IMAGE counts the files by; summed: the shot is a combination's target
  multi_record({ id, frames, mode = null, sum = null, summed = false }) {
    const release = frames.at(-1).release, rec = this.s.storage.rec;
    if (sum && this.several_here()) { this.multi_add(frames); return false; }     // A-OLDSUM-1
    if (sum) {
      for (const f of frames) if (f.unread) {                                      // Overlay's (docs/hle-gaps/4.8.md 4.8.60)
        const { id: file, no } = f.unread;
        if (!rec?.overlay_frame(file)) throw new FirmwareError(no);
        Object.assign(f, { gain: sourceGain(rec.multi_frame(file)), raw: rec.overlay_raw(file), unread: null });
        this.log.push(['takerdy', `S-TAKEPIC: the shot ${file} is Overlay's, the frame of a RAW file the play module decoded`]);
      }
      rec.light_know(id, null);                                                    // (its record was another shot's before)
      const picture = rec.multi_sum(sum, id, frames.map((f) => f.raw)), last = frames.map((f) => this.views.get(f.release)).findLast((v) => v);
      if (last) this.views.set(release, { ...last, picture });
      return false;
    }
    const shot = this.takepic_picture = { id };
    this.log.push(['takerdy', `${mode === ART_MODE ? 'S-TAKEPIC: the files' : 'S-TAKEPIC: the file'} of the shot ${id}, ${frames.length > 1 ? `the releases ${frames.map((f) => f.release ?? 'of Overlay\'s RAW file').join(', ')} added with the gains ${frames.map((f) => f.gain).join(', ')} (2048: 1.0)` : mode === ART_MODE ? 'an ART bracket' : 'a multiple exposure\'s frame on its own'}`]);
    if (this.several_here()) {                                                    // (an ART bracket's shot asked for as a still: gain null)
      const what = mode === ART_MODE ? { what: 'art' } : frames[0].gain !== null ? { what: 'multi', frames: frames.length } : null;
      try { this.record_several(what, release); } finally { this.takepic_picture = null; }
      return !!shot.used;
    }
    if (mode !== null) rec.picture_mode = mode;
    if (frames.every((f) => f.raw || f.keep)) { rec.raw_keep = id; rec.raw_sum = summed; }
    try { this.record_picture(release); } finally { this.takepic_picture = null; rec.raw_keep = null; rec.raw_sum = false; if (mode !== null) rec.picture_mode = null; }
    return !!shot.used;
  }
  // S-MODACK answers a synchronous send with E_OK and nothing done, but the play module goes on with the picture REC has
  // made of a RAW file's frame at the send's return, and polls for the reply to a post (docs/hle-gaps/4.3.md 4.3.91). On
  // E143, E146 and E147 REC's own tasks take these requests (rawedit.mjs, docs/hle-gaps/4.8.md 4.8.60): true, the message
  // goes on to the queue, and pump() runs them. The USB transfer's (4115), whose file goes to a host, and any of them on
  // another body, or without a card, are refused by name. false: another request
  raw_edit_request(q, r, command = r.d1 >>> 0, block = r.a0 >>> 0) {
    if (q !== apiQueues()[TAKEFREE_E143.queue] || command !== RAW_EDIT.command) return false;
    const lab = this.s.lab, b = lab.sim.read(block + ruleOf(lab.image, 'rawEditMode', () => rawEditMode(lab.image)), 2), mode = b[0] | b[1] << 8, overlay = [RAW_EDIT.sum, RAW_EDIT.screen2].includes(mode);
    if (!overlay && ![RAW_EDIT.screen, RAW_EDIT.usb, ...RAW_EDIT.files].includes(mode)) return false;
    const rec = this.s.storage?.rec ?? null, why = mode === RAW_EDIT.usb ? 'the picture is for a USB host, which is not modelled' : !(boardKnows('work_pool') && BOARD.work_pool) ? 'which the lab does not do on this body' : !rec?.image ? 'and this session has no recorder' : null;
    if (why) throw new FirmwareError(`S-MODACK: ${overlay ? 'Image Overlay' : 'RAW edit'}, Mode ${mode}: the play module asks REC to develop ${overlay ? 'RAW files\' frames' : 'a RAW file\'s frame'} (${where(r.mdr)}): ${why} (docs/hle-gaps/4.8.md 4.8.60)`);
    (this.raw_edit ??= new RawEdit(this, rec)).take(mode, block);
    return true;
  }
  // the same request as a message of a module's own post (OlyQeWr's r: {reply queue, token, command, block})
  raw_edit_post(q, r) {
    if (q !== apiQueues()[TAKEFREE_E143.queue] || this.raw_edit?.posting) return false;   // (run()'s own post)
    const sim = this.s.lab.sim, p = sim.u32(r.a0 >>> 0);
    if (!this.raw_edit_request(q, r, sim.u32(p + 8) >>> 0, sim.u32(p + 12) >>> 0)) return false;
    this.raw_edit.hold(q, sim.read(r.a0 >>> 0, 8));
    return true;
  }
  // S-RECVIEW (RECVIEW_REQUEST's comment): the request for the rec view's image among those the API sender posts to
  // S-MODACK's queue q (w its four words), read as REC_MAIN reads it; null for another request, or for a shot without a
  // picture of the lab's (an HDR merge's frame), whose view keeps the application's own fill (logged)
  recview_request(q, w, queues = apiQueues()) {
    const R = RECVIEW_REQUEST;
    if (!this.takepic_on || queues[TAKEFREE_E143.queue] !== q || (w[2] >>> 0) !== R.command) return null;
    const b = this.s.lab.sim.read(w[3] >>> 0, blockAt(R.count_at) + 2), u = (at) => b[at] | b[at + 1] << 8, f = (at) => u(blockAt(at)), pair = (at) => [f(at), u(blockAt(at) + 2)];
    const mode = f(R.mode_at), frame = mode === R.frame_mode && f(R.count_at) === 1, at = (takeFree()?.handle_at ?? R.shot_at) + (frame ? 4 : 0);
    const shot = (u(at) | u(at + 2) << 16) >>> 0, release = this.takepic_releases.get(shot);
    const what = `${this.queue_name(q)} cmd ${w[2]} token ${h8(w[1])} (shot ${shot}, Mode ${hex(mode)})`;
    if (mode !== R.mode && !frame) { this.log.push(['recview', `${what}: not the rec view's image`]); return null; }
    const second = this.s.opts.mutant === 'recview-second' ? 0 : R.second;           // (the mutant: test_refusals.mjs)
    const form = f(R.form_at), mirrored = !!(form & R.mirrored), one = (form & 0xFF) === R.detail, detail = one && BOARD.vsc.kind !== 3 && this.s.opts.mutant !== 'recview-detail', element = f(R.handle_at);
    if (form & R.jpeg) {                                                             // for a remote host
      const jpeg = f(R.jpeg_at), view = element !== 0, says = `S-RECVIEW: ${what} for a JPEG with the display form and format bits ${hex(form)}, the element ${hex(element)} at +${blockAt(R.handle_at)} and the buffer ${hex(jpeg)} at +${blockAt(R.jpeg_at)}`;
      // (with Rec View on the element's picture too: REC makes a destination for each, the element's from the same fields
      // as alone, 0x50546c74..0x50546cad; the JPEG's reads no other bit of the form, 0x5054745e..0x50547692; D)
      if ((form & ~(R.jpeg | second | (view ? R.mirrored : 0))) || f(R.first_at) || frame || !jpeg || jpeg === R.live) throw new FirmwareError(`${says}: only ${hex(R.jpeg)}, with ${hex(R.mirrored)} for an element and ${hex(R.second)} for the second slot, and a buffer of the memory manager's are modelled (docs/hle-gaps/4.10.md 4.10.16)`);
      if (release === undefined) throw new FirmwareError(`${says}: no picture of the lab's for the shot`);
      return { release, shot, jpeg, ...(view && { handle: element, view: pair(R.view_at), centre: pair(R.centre_at), size: pair(R.size_at), mirrored: !!(form & R.mirrored) }) };
    }
    if (release === undefined) { this.log.push(['recview', `${what}: no picture of the lab's for the shot, the rec view's image is not drawn`]); return null; }
    if ((form & ~(R.mirrored | second | (detail ? 0xFF : 0))) || f(R.first_at)) throw new FirmwareError(`S-RECVIEW: ${what} with the display form and format bits ${hex(form)} and the handle ${hex(f(R.first_at))} at +${blockAt(R.first_at)}: only 0${BOARD.vsc.kind === 3 ? '' : ` or ${R.detail}`}, with ${hex(R.mirrored)} and ${hex(R.second)} or without, and 0, are modelled${one ? '. The form 1 is the rec view with playback\'s INFO display at Detail, a small picture with its highlights and shadows marked and its histogram' : ''}${one && BOARD.vsc.kind === 3 ? ', whose event 0x04020301 the application waits for: the lab has no histogram unit for this body (docs/hle-gaps/4.3.md 4.3.124; INFO in playback changes the display)' : ''}`);
    return { release, handle: element, view: pair(R.view_at), centre: pair(R.centre_at), size: pair(R.size_at), mirrored };
  }
  // S-RECVIEW: the picture of the shot, as its file has it, where REC_VIEW would put the image it develops for the view
  recview_draw({ release, ...rq }) {
    const s = this.s, img = this.images.find((x) => x.release === release);
    if (s.opts.mutant === 'recview-unfilled') return;                              // (test/test_recview.mjs's control)
    if (rq.jpeg) {
      const r = s.storage.rec.view_jpeg(rq.shot, rq.jpeg, (size) => s.picture_frame(this.views.get(release) ?? null, size));
      this.recview_jpegs += 1;
      this.log.push(['recview', `the host's JPEG: the picture of release ${release}, ${r.size.join(' x ')}, ${r.length} bytes in handle ${hex(rq.jpeg)} (${h8(r.address)}, S-RECVIEW)`]);
      if (!rq.handle) return;
    }
    const at = s.recview_image(rq, s.picture_frame(this.views.get(release) ?? null, drawnSize(img?.size, s.jpeg_full)));
    this.recview_images += 1;
    this.log.push(['recview', `the rec view's image: the picture of release ${release}, ${rq.size.join(' x ')}${rq.mirrored ? ' mirrored' : ''} at ${at.at.join(', ')} of ${rq.view.join(' x ')} in handle ${hex(rq.handle)} (${h8(at.address)}, S-RECVIEW)`]);
  }
  // S-RELSEQ / S-AFRESULT: whether the AF finds focus now: not where S-SCENE's live view has nothing focusable under
  // its AF point, unless the AF library aims at a face (face.mjs aim) or a detected subject (mdet.mjs focus_depth)
  focus_ok() {
    const sc = this.s.scene;
    return !(sc !== null && sc.liveview && !this.s.cpu3?.face?.aim() && (this.mdet?.focus_depth() ?? null) === null && SC.focusAt(sc, this.s.lab.lab_time() / 1e9, undefined, this.s.lv_window?.() ?? null) === null);
  }
  // S-AFRESULT (AFRESULT_E143's comment): TAKE_FOCUS's AF result for the take-ready S-TAKERDY finishes, published
  // through the system's publish as 0x509ad97d publishes it, where S1 runs an AF: where the sequence posted START_FOCUS
  // in the step, which its READY entry sends only where its own focus-mode test answers 1 (0x50c88324 -> 0x50ca8b44,
  // HALF_AF's comment), as RELEASE_READY_START asks the AF library only then (4.1.8; D on E143, E146 and E147, where
  // the test is HALF_AF's with the body's ids, docs/hle-gaps/4.1.md 4.1.21, 4.1.24; X: all three start in S-AF
  // and post it, 4.1.38); in focus by S-SCENE's live view, as S-RELSEQ's END_FOCUS was. The sequence then posts
  // END_FOCUS itself, and S-RELSEQ leaves S1's focus callbacks to it (key())
  af_result() {
    const af = afResult(), lab = this.s.lab;
    if (!af || !this.native_cbs_step.has(CBS.START_FOCUS)) { this.log.push(['afresult', 'the take-ready with no START_FOCUS from the sequence in the step (its focus-mode test: no half-press AF): no AF result']); return; }
    const ok = this.focus_ok();
    this.afresult_events += 1;
    this.af_results += 1;
    this.afresult_step = { ok };
    this.afstate_focus = this.afstate && ok;                                       // the AF state: before the publish
    this.log.push(['afresult', `TAKE_FOCUS's AF result ${h8(ok ? af.ok : af.ng)} (${ok ? 'in focus' : 'not in focus'})`]);
    lab.call(af.publish, { d0: ok ? af.ok : af.ng, d1: 0 }, null, null, 50000000);
    this.s.settle('S-AFRESULT event');
  }
  // The AF's result on the native TAKE route (take.mjs S-FCSREQ, FCS_AF; docs/hle-gaps/4.4.md 4.4.19): the AF library and
  // TAKE_FOCUS publish it themselves, and the library's AF OSD module draws from it (S-AFOSD's comment); here only that
  // the key's step had one, for key(). It can come after that step, while S1 is held (X, E147 with the through image's
  // frames: 67 ms after the press; what the sequence waited for is not read; docs/hle-gaps/4.4.md 4.4.24). S-SCENE then
  // focuses with it (the mutant afresult-late: it does not)
  af_native(ok) {
    this.af_results += 1;
    const osd = this.s.opts.mutant !== 'afosd-native';
    if (this.native_cbs_step.has(CBS.START_FOCUS)) this.afresult_step = { ok, osd };
    else if (this.s1_waits && this.s.opts.mutant !== 'afresult-late') {
      this.s1_waits = false; this.s1_af = true;
      this.s1_result({ ok, osd });
      this.s.scene_focus?.();
    }
    this.log.push(['afresult', `the AF's result from S-FCSREQ (${ok ? 'in focus' : 'not in focus'}): published natively`]);
  }
  // S-MODPOST: a post to one of S-MODACK's queues that does not come through the API sender (MODPOST_E143's comment;
  // docs/hle-gaps/4.1.md 4.1.11). Taken (true) where MODPOST_E143 lists it; any other goes to the kernel's queue as before,
  // which no task reads, recorded by queue so that the blocked-send guard names it once the queue fills
  modpost(r, q) {
    const lab = this.s.lab, ra = disasm(r.mdr), [p, n] = unpack('<II', lab.sim.read(r.a0 >>> 0, 8));
    const words = n === 16 ? [0, 1, 2, 3].map((k) => lab.sim.u32(p + 4 * k) >>> 0) : null;
    const what = `${this.queue_name(q)} ${words ? `cmd ${words[2]} [${words.map(h8).join(' ')}]` : `${n}-byte message`}`;
    const e = modpost_entry(q, ra, words) ?? (this.takepic_lists() ? modpost_entry(q, ra, words, apiQueues(), modpost_stops()) : null)
      ?? modpost_entry(q, ra, words, apiQueues(), this.zoom_posts ??= modpost_zoom(lab.image));
    if (e) {
      this.modpost_taken += 1;
      this.log.push(['modpost', `${what} from ${where(r.mdr)}: taken as ${e[4]} would take it (${e[3]}; no reply queue)`]);
      if (e[0] === 'TAKE_EXEC') this.takepic_stop(words[2] >>> 0, what);
      return true;
    }
    const task = lab.nk && typeof lab._tsnd_task === 'function' ? lab._tsnd_task() : null;   // the posting task
    if (!this.modpost_left.has(q)) this.modpost_left.set(q, []);
    this.modpost_left.get(q).push({ what, from: h8(ra), task, step: lab.step_tag });
    this.log.push(['modpost', `${what} from ${where(r.mdr)} in task ${task}: left in the queue, not a post S-MODPOST takes`]);
    return false;
  }
  // S-WIFIMNGR: a post to the manager's queue, answered in tick() when it is due (wifi_rule)
  wifi_post(r) {
    const lab = this.s.lab, now = lab.lab_time(), [p, n] = unpack('<II', lab.sim.read(r.a0 >>> 0, 8));
    const words = n === 16 ? [0, 1, 2, 3].map((k) => lab.sim.u32(p + 4 * k) >>> 0) : null;
    const mode = words?.[3] ? lab.sim.u32(words[3] + WIFI_MODE_AT) & 0xFFFF : 0, a = this.wifi.ble_off === null && [WIFI_BLE_START, WIFI_BLE_STOP].includes(words?.[2] & 0xFFFFFF) ? null : wifi_rule(words, mode, lab.mutant !== 'wifi-refused');
    if (!a) throw new FirmwareError(`S-WIFIMNGR: the wireless manager was sent ${words ? `command ${words[2] & 0xFFFFFF} [${words.map(h8).join(' ')}]` : `a ${n}-byte message`} from ${where(r.mdr)}: the lab has no wireless module, and what the camera answers without one is not read (docs/hle-gaps/4.10.md 4.10.7)`);
    this.wifi_requests += 1;
    if (a.command === WIFI_AP_START) this.wifi_callbacks = [WIFI_KIND_UP, WIFI_KIND_FAILED, WIFI_KIND_STOPPED].map((k) => [k, lab.sim.u32(a.param + WIFI_CALLBACKS_AT + 4 * k) >>> 0]);
    // the Bluetooth's stop waits for the A53's answer to a start (u_ble_stop's wait)
    const from = a.command === WIFI_BLE_STOP ? Math.max(now, this.wifi_radio) : now;
    if (a.radio) this.wifi_radio = now + a.radio;
    a.answers.forEach(([to, result, after], k) => this.wifi_due.push({ command: a.command, param: k ? 0 : a.param, to, result, due: from + after }));
    this.log.push(['wifi', `WIFI_MNGR command ${a.command} (${WIFI_NAMES[a.command]}): ${a.answers.map(([to, result, after]) => `${to === 'ble_on' ? 'on, ' : to === 'ble_off' ? '' : `kind ${to}, `}result ${result} in ${(from + after - now) / 1e6} ms`).join('; ')}`]);
  }
  // S-WIFIMNGR under S-TRAACK (ble_rule): connectBle or disconnectBle at the exec, its end given in wifi_tick() when it is due
  wifi_ask(id, req, mdr) {
    const lab = this.s.lab, B = this.ble, start = id === B.start;
    if ((!start && id !== B.stop) || lab.mutant === 'no-wifimngr') return;
    const kind = start ? lab.sim.u32(req + TRA_ARGS) >>> 0 : null, wait = lab.sim.u32(req + TRA_ARGS + (start ? 4 : 0)) >>> 0;
    const what = `${start ? `connectBle (TRA ${id}, kind ${kind}, ` : `disconnectBle (TRA ${id}, `}wait ${wait})`, a = ble_rule(start, wait, kind === B.pairing, kind === BLE_SETUP_KIND), now = lab.lab_time();
    if (!a) throw new FirmwareError(`S-WIFIMNGR: ${what} from ${where(mdr)} ${wait ? 'waits for the Bluetooth to start: the lab has no radio, and what the application is answered then is not read' : 'is neither the pairing\'s start nor the setup\'s: the lab has no wireless module, and what follows such a start without one is not modelled'} (docs/hle-gaps/4.10.md 4.10.12)`);
    // a stop waits for the starts' ends to come, and for the module's own answer to the setup's (u_ble_stop's wait)
    const pending = Math.max(now, ...this.wifi_due.map((x) => x.due)), last = Math.max(pending, this.wifi_radio);
    if (a.on) this.wifi_radio = now + BLE_NO_RADIO_NS;
    if (!a.event && pending > now) throw new FirmwareError(`S-WIFIMNGR: ${what} from ${where(mdr)} while a Bluetooth start has not ended: the component would answer it with the start's end, which is not modelled (docs/hle-gaps/4.10.md 4.10.12)`);
    this.wifi_requests += 1;
    this.wifi_due.push({ ble: what, on: a.on, event: a.event, due: start ? now + a.after : last });
    this.log.push(['wifi', `${what}: ${a.event ? `event ${a.on ? B.on.event : B.event} in ${(start ? a.after : last - now) / 1e6} ms` : 'answered, no event'}`]);
  }
  // when the wireless side's answers to come are due (lab ns): the application's end waits for them (power.mjs)
  wifi_dues() {
    if (!this.wifi_native) return this.wifi_due.map((x) => x.due);
    const due = this.wifi_native.node.ble_due;
    return due === null ? [] : [due + WIFI_STOP_NS];
  }
  // when a Bluetooth start that has no answer yet ends (lab ns; Start Pairing's 5 s), or null
  ble_start_due() {
    if (this.wifi_native) return this.wifi_native.node.ble_due;
    return this.wifi_due.find((x) => x.command === WIFI_BLE_START || x.ble?.startsWith('connectBle'))?.due ?? null;
  }
  // the answers due, in order: the parameter block freed as the command frees it, then the manager's call of the
  // application's callback (none where its word is 0: 0x517f0730..)
  wifi_tick() {
    const lab = this.s.lab;
    for (let n = 0; this.wifi_due.some((x) => x.due <= lab.lab_time()); n++) {
      if (n >= 20) throw new FirmwareError(`S-WIFIMNGR: more than 20 answers in one step (${this.wifi_due.length} pending)`);
      const a = this.wifi_due.filter((x) => x.due <= lab.lab_time()).sort((x, y) => x.due - y.due)[0], ble = a.to === 'ble_on' || a.to === 'ble_off';
      this.wifi_due.splice(this.wifi_due.indexOf(a), 1);
      this.delivered += 1;
      if (a.on || a.to === 'ble_on') this.wifi_random();
      if (a.ble) { this.ble_end(a); continue; }
      if (a.param) lab.call(this.wifi.free, { a0: a.param }, null, null, 2000000);
      const word = this.wifi.ble_off - (a.to === 'ble_on' ? WIFI_BLE_ON_BEFORE_OFF : 0);
      const fn = ble ? lab.sim.u32(word) >>> 0 : (this.wifi_callbacks ?? []).find(([k]) => k === a.to)?.[1] ?? 0;
      if (ble && !fn) throw new FirmwareError(`S-WIFIMNGR: no callback at ${h8(word)} for command ${a.command}'s result ${a.result}`);
      this.log.push(['wifi', `${ble ? `Bluetooth ${a.to === 'ble_on' ? 'on' : 'off'}` : `Wi-Fi ${a.to === WIFI_KIND_UP ? 'up' : a.to === WIFI_KIND_FAILED ? 'failed' : 'stopped'}`}, result ${a.result} (command ${a.command}) -> ${fn ? `the application's callback ${where(fn)}` : 'no callback'}`]);
      if (!fn) continue;
      lab.calls(disasm(fn), { d0: a.result }, undefined, undefined, 50000000);
      this.s.settle('S-WIFIMNGR answer');
      this.pump();
    }
  }
  // before the application makes Device Connection's name and password: the random generator WIFI_MNGR's start sets up
  wifi_random() {
    if (!this.wifi_setup?.random || this.wifi_seeded || this.s.lab.mutant === 'wifi-unseeded') return;
    this.wifi_seeded = true;
    const got = this.s.lab.call(this.wifi_setup.random, null, null, null, 50000000).d0 >>> 0;
    this.log.push(['wifi', `the random generator set up as WIFI_MNGR's start does (${h8(this.wifi_setup.random)}): ${got}`]);
  }
  // S-QRPAGE: the GUI's last background draw of the step, followed once the firmware rests: the page with the code
  // (qrpage.mjs), or its end at the next draw without one
  qr_tick() {
    if (!this.qr_due) return;
    const { asked } = this.qr_due;
    this.qr_due = null;
    if (asked) {
      const code = qrCode(this.s.lab, this.qr_code, asked.set);
      this.s.settle('S-QRPAGE');                                                     // the tasks its calls' time has woken
      this.pump();
      this.qr_page = { asked, code };
      this.qr_pages += 1;
      this.log.push(['qrpage', code.why ? `the page without its code: ${code.why}` : `the page with the code of ${code.side} x ${code.side} modules, "${code.text}"`]);
      this.qr_show();
    } else if (this.qr_page) {
      this.qr_page = null;
      this.log.push(['qrpage', 'the page ended']);
      this.s.scene_playview?.(null);
      if (this.play_cur !== null) this.play_redraw();
    }
  }
  qr_show() { this.s.scene_page?.(true, (size, pixel) => qrPage(size, this.qr_page.asked, this.qr_page.code, this.qr_code, pixel)); }
  // the component's end of a Bluetooth start or stop: its properties cleared, or for a Bluetooth that is on the last of
  // them set, then the application's event (ble_rule). The application starts Wi-Fi at the second (4.10.17), with the
  // callbacks the settings init chain's last step has set: on a body where the lab does not run the chain, that step
  ble_end(a) {
    const lab = this.s.lab, B = this.ble, props = !a.on ? B.props : B.on.prop === null ? [] : [B.on.prop], event = a.on ? B.on.event : B.event;
    if (a.on && !lab.sim.u32(this.wifi_setup.callbacks)) {
      lab.call(this.wifi_setup.init, null, null, null, 2000000);
      this.log.push(['wifi', `the application's Wi-Fi callbacks set up (${h8(this.wifi_setup.init)}, the settings init chain's last step)`]);
    }
    for (const p of props) lab.call(B.set, { d0: p, d1: a.on ? 1 : 0 }, null, null, 2000000);
    this.log.push(['wifi', `Bluetooth ${a.on ? 'on' : 'off'}: ${props.map((x) => `property ${x} ${a.on ? 'set' : 'cleared'}, `).join('')}${a.event ? `event ${event} to the application` : 'no event'} (${a.ble})`]);
    if (a.event) lab.call(B.post, { a0: lab.call(B.get, null, null, null, 2000000).a0 >>> 0, d0: event, d1: 0 }, null, null, 2000000);
    this.s.settle('S-WIFIMNGR answer');
    this.pump();
  }
  // the direct posts to queue q S-MODPOST passed on to the kernel (the one a full queue blocks among them), for the
  // blocked-send guard's report (play.mjs check_sends)
  modpost_note(q) {
    const left = this.modpost_left.get(q);
    if (!left?.length) return '';
    const by = new Map();
    for (const x of left) { const k = `${x.what} from ${x.from} in task ${x.task}`; by.set(k, (by.get(k) ?? 0) + 1); }
    return ` [S-MODPOST passed on ${left.length} direct posts to it: ${[...by].map(([k, c]) => `${c} x ${k}`).join('; ')}]`;
  }
  // MOVE_MAIN's queue, whose task H-MOVESTART starts (playmod.mjs MoviePlayer)
  get move_queue() { return apiQueues().MOVE_MAIN; }
  // a module queue's name: the API target table's (apiQueues), PC_PD_CMD_EXEC or more_module_queues' name
  queue_name(q) {
    const named = Object.entries(apiQueues()).find(([, id]) => id === q)?.[0]
      ?? (q === pcPdQueue() ? PC_PD_NAME : more_module_queues(this.s.lab.image).find(([id]) => id === q)?.[1]);
    return named ? `${named} (${q})` : `queue ${q}`;
  }
  // S-HDMIAUD: installed with --hdmi on where AUD_MAIN does not run (no audio hardware): the driver's request is
  // taken from the queue it would wait in for good, and its reply kept for the driver's read, which it answers
  // (the read of an empty queue passes on to the kernel). Where the port does not place the three sites, or their
  // bytes are not the calls of OlyQeWr and OlyQeRd, nothing is installed and the open blocks at the read as before
  hdmi_aud_install() {
    const lab = this.s.lab, sites = [...HDMI_AUD_POSTS.keys(), HDMI_AUD_READ];
    if (sites.some((a) => isUnmapped(a))) return;
    const callOf = (at) => { const b = lab.sim.read(runtime(at), 7); return b[0] === 0xdd ? (at + unpack('<i', b.subarray(1, 5))[0]) >>> 0 : null; };
    const bad = [...[...HDMI_AUD_POSTS.keys()].map((ret) => [ret - 7, OLYQEWR]), [HDMI_AUD_READ, OLYQERD]].find(([at, to]) => callOf(at) !== to);
    if (bad) throw new FirmwareError(`S-HDMIAUD: ${h8(bad[0])} is not a call of ${h8(bad[1])}`);
    this.hdmi_aud = new Map();
    lab.hook(HDMI_AUD_READ, (h, r) => {
      const q = r.d0 & 0xFFFF, msg = this.hdmi_aud.get(q);
      if (!msg) { lab.passthrough(r); return; }
      const [buf, n] = unpack('<II', lab.sim.read(r.a0 >>> 0, 8));
      if (n !== HDMI_AUD_REPLY) throw new FirmwareError(`S-HDMIAUD: the reply's read from ${where(r.pc)} takes ${n} bytes, not ${HDMI_AUD_REPLY}`);
      this.hdmi_aud.delete(q);
      lab.sim.write(buf, msg);
      this.hdmi_aud_answered += 1;
      this.log.push(['hdmiaud', `AUD_EXEC's reply [${[...msg].map((x) => x.toString(16).padStart(2, '0')).join('')}] read from queue ${q}`]);
      h.skip_call({ ...r, d0: 0 });
    }, 'S-HDMIAUD (reply)');
  }
  hdmi_aud_post(r, q) {
    const lab = this.s.lab, fn = HDMI_AUD_POSTS.get(disasm(r.mdr)), [p, n] = unpack('<II', lab.sim.read(r.a0 >>> 0, 8));
    const w = n === HDMI_AUD_MESSAGE ? unpack('<4I', lab.sim.read(p, n)) : null;
    if (q !== apiQueues().AUD_EXEC || !w || w[1] !== fn || w[2] !== 1 || lab.sim.read(w[3], 1)[0] !== fn) {
      throw new FirmwareError(`S-HDMIAUD: a post to queue ${q} from ${where(r.mdr)} (${n} bytes${w ? ` [${w.map(h8).join(' ')}]` : ''}): not AUD_EXEC function ${fn}`);
    }
    if (this.hdmi_aud.has(w[0])) throw new FirmwareError(`S-HDMIAUD: function ${fn} posted from ${where(r.mdr)} while the reply to queue ${w[0]} is not read`);
    this.hdmi_aud.set(w[0], Uint8Array.from(pack('<III', 0, fn, w[3])));
    this.log.push(['hdmiaud', `AUD_EXEC function ${fn} from ${where(r.mdr)}: taken, its reply kept for queue ${w[0]}`]);
  }
  // A-HDMICAL: where the build's predicate reads the calibration word (fact hdmi.calib), its value as the read
  // returns it, when the store holds the image's template, is taken as a calibrated value (0); the predicate keeps the
  // value only for its trace log (E146 0x504096df, E147 0x504177e6), so which calibrated value does not matter there
  calib_install() {
    const c = fact('hdmi.calib', null);
    if (!c) return;
    const lab = this.s.lab, ret = c.call + 7, b = lab.sim.read(runtime(c.call - 6), 13);
    if (c.read !== SETTINGS_READ || b[0] !== 0x2c || unpack('<H', b.subarray(1, 3))[0] !== CALIB_KIND || b[6] !== 0xdd) {
      throw new FirmwareError(`A-HDMICAL: the read at ${h8(c.call)} is not the settings read ${h8(SETTINGS_READ)}'s of kind 0x${CALIB_KIND.toString(16)}`);
    }
    lab.hook(ret, (h, r) => {
      if ((r.d0 >>> 0) === CALIB_UNSET) {
        this.calib_answered += 1;
        if (lab.sim.packet('G' + packRegs({ ...r, d0: CALIB_ANSWER })) !== 'OK') throw new AssertionError('');
      }
      lab.passthrough(r);
    }, 'A-HDMICAL');
  }
  install() {
    this.module_queues = module_queues(this.s.lab.image);
    // with the file system native (storage.mjs) the file module's own task, FILECLBK, takes its queue's requests
    const fileq = this.s.storage ? this.s.storage.f.fileclbk.queue : null;
    if (fileq !== null) this.module_queues.delete(fileq);
    // with UI_OUT run (H-UIOUTSTART, play.mjs) its task answers the requests to its second queue, UI_OUT_EXEC, itself
    // (src/fw/models.mjs ui_out: E143 0x5014f6aa..0x5014f736; the other bodies' inits link theirs the same way)
    const uioutq = this.s.ui_out_tid ? apiQueues().UI_OUT_EXEC : null;
    if (uioutq !== null) this.module_queues.delete(uioutq);
    // with --audio on AUD_MAIN takes its queue AUD_EXEC natively, synchronous sends included (src/lab/audiohw.mjs
    // H-AUDSTART)
    const audq = this.s.audio_hw ? this.s.audio_hw.exec_queue() : null;
    if (audq !== null) this.module_queues.delete(audq);
    // with the IS controller's model (S-ISMCU, ismcu.mjs) BC_MAIN takes BC_EXEC's requests and replies itself
    const bcq = this.s.is_mcu ? apiQueues().BC_EXEC : null;
    if (bcq !== null) this.module_queues.delete(bcq);
    const c3dq = apiQueues().C3D ?? null;
    // the OM-1's board: C3D runs and takes its queue itself, CPU 1's side of it in the lab (c3dtask.mjs)
    const c3dtask = c3dq !== null && BOARD.vsc.kind === 1 ? new C3dTask(this.s.lab, c3dq, (t) => this.log.push(['c3d', t]), (atlas) => this.s.resnand?.sprites(atlas) ?? null, this.s.opts.mutant) : null;
    if (c3dtask) this.module_queues.delete(c3dq);
    // with the C3D driver's own tasks run (c3dnative.mjs H-C3DBOOT) "C3D" takes its queue's requests and answers them
    // itself: S-MODACK leaves the queue, and S-C3D is not there to draw beside it
    const c3dn = this.s.c3d ? this.s.c3d.queue : null;
    if (c3dn !== null) this.module_queues.delete(c3dn);
    this.c3d = c3dtask ?? (c3dq !== null && c3dn === null ? new C3dStandIn(this.s.lab.sim, this.s.lab.image, IMAGE_BASE) : null);
    if (this.s.hdmi_port && audq === null) this.hdmi_aud_install();                // S-HDMIAUD: no AUD_MAIN to answer
    if (this.s.hdmi_port && OUTDEV_SITES.every((a) => !isUnmapped(a)) && (audq !== null || this.hdmi_aud)) this.outdev = [];   // S-OUTDEV's rule
    // A-HDMICAL in every camapp session, not only with --hdmi on: the predicate it answers is also the USB API
    // isCommunicateUsbDevice's (68118: E146 0x50b0d755 -> 0x50ac5574 -> 0x50409695, which answers 1 when the
    // predicate returns 0), so with the template the camera application took a USB host as talking to it and PLAY
    // posted PC_START_PC_USB_SELECT (docs/hle-gaps/4.8.md 4.8.26)
    this.calib_install();
    // with the native lens (lens.mjs) LENS_MAIN (E143's task 92) and LENS_COMMAND (task 91) wait on their queues
    // (X: the tasks in the queues' receive-wait lists after the bring-up), so S-MODACK, which takes the message,
    // would take it from them: the two queues leave it; a synchronous send to them still returns E_OK below, the
    // lab's own stand-in refusing it
    if (this.s.lens) for (const q of [apiQueues().LENS_EXEC, apiQueues().LENS_COMMAND]) if (q !== null) this.module_queues.delete(q);
    // with the play module native (playmod.mjs) PLAY_MAIN takes PLAY_EXEC's requests; its decode runs on S-IMGPIPE,
    // one with a pre-reduction through the block's reduction unit (A-IMGPIPE-8, docs/hle-gaps/4.1.md 4.1.45)
    if (this.play_native) { this.play_native.queue_id = apiQueues().PLAY_EXEC; this.module_queues.delete(apiQueues().PLAY_EXEC); this.module_queues.delete(this.play_native.effect_queue); this.play_native.install(); }
    if (this.s.storage?.f.hls) { this.media = new HlsMedia(this.s, this.s.storage); this.media.install(); }   // its HLS side (card_fs.hls)
    this.s.lab.panel_done = true;                                                  // S-PANELDONE (menu.mjs)
    const lab = this.s.lab;
    lab.xcpu_served.add(CPU3);                                                     // S-CPU3: S-CPU2 leaves bank 3 to drain_cpu3
    if (this.native_tra && !isUnmapped(HIST_DONE_SEND)) lab.dispq_accept(HIST_DONE_SEND);   // the histogram's cmd 16 (no place on the E118 family)
    if (this.native_tra) lab.assume('A-VSCHIST-3', true, [0, 1, 2]);              // its registers in a composite
    if (this.native_tra && !LATER) lab.assume('A-EVFLEVEL-1', true, [1]);         // the EVF's OSD level after its open
    if (this.native_tra) lab.wrap(OLY_EV_WAIT, (prev) => (h, r) => {                // S-HISTEND
      if (disasm(r.mdr) !== HIST_WAIT_RETURN || !lab.in_display_run()) { prev(h, r); return; }
      const from = `S-HISTEND from ${where(r.mdr)}`, busy = [0, 1, 2].filter((c) => lab.vsc.hist(c).state !== 0);
      if (busy.length > 1) throw new FirmwareError(`${from}: the histogram runs on channels ${busy.join(', ')}`);
      if (!busy.length) {
        // the run has ended: its interrupt or its done callback is still to come, and the wait takes it natively
        const vsc = (c, off) => lab.sim.u32(VSC_CHANNEL[c] + off);
        const irq = VSC_CHANNEL.some((_, c) => vsc(c, VSC_INTST1) & vsc(c, VSC_INTEN1) & HIST_END_BIT);
        const u16 = (at) => { const x = lab.sim.read(at, 2); return x[0] | x[1] << 8; };
        const write = u16(DEFER_WRITE);
        let queued = false;
        for (let k = u16(DEFER_READ), n = 0; k !== write && n < DEFER_SLOTS; k = (k + 1) % DEFER_SLOTS, n++) {
          if (lab.sim.u32(DEFER_RING + DEFER_SLOT_BYTES * k) === runtime(HIST_DONE_CALLBACK)) queued = true;
        }
        if (!irq && !queued && BOARD.vsc.kind === 3) {   // S-HISTWAIT
          const was = { ...r };
          this.hist_waits += 1;
          this.log.push(['histwait', `DISPLAY cmd 15's histogram wait from ${where(r.mdr)}: ${HIST_WAIT_MS} ms, timed out (no histogram unit in this body's VSC model)`]);
          lab.advance(HIST_WAIT_MS * 1e6, `S-HISTWAIT from ${where(r.mdr)}`);
          h.finish(was, { d0: HIST_TIMEOUT });
          return;
        }
        if (!irq && !queued) throw new FirmwareError(`${from}: no histogram run, no end interrupt and no done callback queued to set the flag`);
        this.log.push(['histend', `DISPLAY cmd 15's histogram wait from ${where(r.mdr)}: the run already ended (${irq ? 'its interrupt' : 'its done callback'} pending)`]);
        prev(h, r);
        return;
      }
      const c = busy[0], n0 = lab.vsc.hist(c).runs, saved = { ...r };
      for (let k = 0; lab.vsc.hist(c).runs === n0; k++) {
        if (k >= HIST_END_FRAMES) throw new FirmwareError(`${from}: the run on channel ${c} did not end in ${k} frames`);
        lab.run_to_frame(c, from);
      }
      this.hist_ends += 1;
      this.log.push(['histend', `DISPLAY cmd 15's histogram wait from ${where(r.mdr)}: the run on channel ${c} ended at lab ${lab.lab_time()} ns`]);
      if (lab.sim.packet('G' + packRegs(saved)) !== 'OK') throw new AssertionError('');
      prev(h, saved);
    }, 'S-HISTEND');
    // the wait's result where it returns (its d0, which cmd 15 does not read) and the lab time, for the record
    if (this.native_tra) lab.observe(HIST_WAIT_RETURN, (l, r) => this.hist_waited.push([r.d0 | 0, l.lab_time()]), 'obs-hist-wait');
    // camapp 3 (TRAACK_KEPT): the receiver substance's send and the remote-call method run natively, not S-RPC
    if (this.native_tra) for (const entries of RPC_ENTRIES) for (const e of entries) {
      if (lab.hooks.get(runtime(e))?.[1] !== 'S-RPC') throw new FirmwareError(`camapp 3: ${h8(e)} is not S-RPC's hook`);
      lab.hooks.delete(runtime(e));
    }
    // (on MODELS ui_out's bodies: where UI_OUT runs for the self timer's lamp alone (play.mjs, docs/model-survey.md
    // finding 215) no AUD_MAIN takes the beep's commands, and the fifth focused half press found AUD_EXEC full: X, E144
    // and E148, the two of those bodies whose getter is of E143's form)
    const code_at = (at, n) => lab.sim.read(at, n);
    // no AF beep on the older bodies without a sound area (E137's is in nothing the lab reads; a host without env.nand on
    // the others): AUD_MAIN would wait for good for the end of a sound that never started, and no recording starts after
    // it (docs/hle-gaps/4.5.md 4.5.11, X)
    const heard = !!this.s.audio_hw && this.s.sound_area !== null;
    const beeps = heard || this.s.opts.mutant === 'afstate-any' || (!!MODEL_INFO.ui_out && !movSecond());
    const getter = uioutq !== null && ((beeps && af_getter(AF_STATE_GET, code_at)) || (heard && af_getter_wrap(AF_STATE_GET, code_at)));
    const take_status = [TAKE_STATUS_SET, TAKE_STATUS_CLEAR, TAKE_STATUS_GET, TAKE_IS_FOCUS].every((a) => !isUnmapped(a));
    if (getter && !this.components && take_status) {                               // S-AFLOCK (TAKE_STATUS_SET's comment)
      this.aflock = true;
      lab.hook(AF_STATE_GET, (h, r) => {                                           // the AF module's state getter
        if (this.af_stage !== 'focus' || !(r.a0 >>> 0)) { lab.passthrough(r); return; }
        lab.sim.write(r.a0 >>> 0, pack('<HHH', AF_INDICATOR_FOCUS, 0, 0));
        h.finish(r);
      }, 'S-AFLOCK');
    } else if (getter && this.takepic_on && afResult()) {  // S-AFRESULT's AF state (AF_STATE_GET's comment)
      this.afstate = true;
      lab.hook(AF_STATE_GET, (h, r) => {
        if (!this.afstate_focus || !(r.a0 >>> 0)) { lab.passthrough(r); return; }
        lab.sim.write(r.a0 >>> 0, pack('<HHH', AF_INDICATOR_FOCUS, 0, 0));
        this.afstate_answers += 1;
        h.finish(r);
      }, 'S-AFRESULT');
    }
    this.wifi = wifiManager();                                                     // S-WIFIMNGR (wifiManager's comment)
    if (!this.native_tra) this.ble = ruleOf(lab.image, 'bluetoothEnds', () => bluetoothEnds(lab.image) ?? null);   // and its part under S-TRAACK (ble_rule)
    if (this.ble || this.wifi) this.wifi_setup = ruleOf(lab.image, 'wifiSetup', () => wifiSetup(lab.image));   // Device Connection's setup (4.10.17)
    if (this.ble) {
      this.wifi ??= { ...this.wifi_setup, ble_off: null };                         // (E137 to E142)
      this.qr_code = ruleOf(lab.image, 'pairingCode', () => pairingCode(lab.image) ?? null);   // S-QRPAGE
    }
    if (this.s.opts.wifi === 'native') {
      const why = this.native_tra ? wifiNativeWhy(this.s, this.wifi) : 'under control camapp 1 and 2 S-TRAACK answers the application\'s transactions, so none reaches the manager';
      if (why) throw new ValueError(`--wifi native: ${why}`);
      this.wifi_native = new WifiManager(this.s, this.wifi, (what) => this.log.push(['wifi', what])).install();
    }
    if (this.wifi) lab.hook(this.wifi.wait, (h, r) => {
      if (this.wifi_native) this.wifi_native.asked = true;                         // H-WIFISTART, in tick()
      else if (lab.mutant !== 'no-wifimngr') {
        this.wifi_requests += 1;
        lab.sim.write(this.wifi.ready, Uint8Array.of(1));
        this.log.push(['wifi', 'WIFI_MNGR\'s ready byte set where the application waits for it']);
      }
      lab.passthrough(r);
    }, 'S-WIFIMNGR');
    lab.dispq_deliver = [];                                                        // S-DISPQ's replies (pump)
    lab.wrap(OLYQEWR, (prev) => (h, r) => {                                         // on top of S-DISPQ's hook
      const q = r.d0 & 0xFFFF;
      this.playrec.post(r);                                                        // H-PLAYREC: REC's replies
      if (c3dtask?.post(h, r)) return;                                             // H-C3DSTART, S-C3DEXE
      if (disasm(r.mdr) === API_SEND_RETURN && this.module_queues.has(q)) {
        const p = lab.sim.u32(r.a0 >>> 0), w = [0, 1, 2, 3].map((k) => lab.sim.u32(p + 4 * k));
        if (this.rec_sound(q, w[2])) {                                               // H-RECSOUND: REC_MAIN's own
          if (this.s.storage.rec.sound_tids.length) return prev(h, r);
          this.acks.push({ q, w, post: true });
          h.finish(r, { d0: 0 });
          return;
        }
        const then = this.take_ready(q, w), before = this.multi_request(q, w) ?? this.take_free(q, w);   // S-TAKERDY, S-TAKEPIC, S-TAKEFREE
        const view = this.recview_request(q, w);                                   // S-RECVIEW
        if (then !== 'take') this.acks.push({ q, w, ...(then ? { then } : {}), ...(before ? { before } : {}), ...(view ? { view } : {}) });
        h.finish(r, { d0: 0 });                                                    // taken: not left in the queue
        return;
      }
      if (disasm(r.mdr) === API_SEND_RETURN && this.take_native_post(r, q)) { h.finish(r, { d0: 0 }); return; }   // S-TAKEPIC, native route
      if (this.hdmi_aud && HDMI_AUD_POSTS.has(disasm(r.mdr))) { this.hdmi_aud_post(r, q); h.finish(r, { d0: 0 }); return; }   // S-HDMIAUD
      if (this.module_queues.has(q) && this.modpost(r, q)) { h.finish(r, { d0: 0 }); return; }   // S-MODPOST
      if (this.raw_edit_post(q, r)) { h.finish(r, { d0: 0 }); return; }             // S-RAWDEV: posted again by pump()
      if (this.wifi && !this.wifi_native && q === (lab.sim.u32(this.wifi.queue) & 0xFFFF)) { this.wifi_post(r); h.finish(r, { d0: 0 }); return; }   // S-WIFIMNGR
      return prev(h, r);
    }, 'S-MODACK');
    this.sleeper = Standby.of(this.s);                                             // S-STANDBY, S-SLEEPFILL (the option sleep on)
    this.sleeper?.install();
    this.s.supply_watch();                                                         // H-POWER to the supply cut
    lab.queue_note = (q) => this.modpost_note(q);                                  // the blocked-send guard's
    const own = lab._sync_send.bind(lab), osdq = this.livehist.osd_queue;
    let argbScale = false;                                                       // (kinds 2 and 3: A-IMGARGB-2 is on)
    lab._sync_send = (h, r) => {
      const q = r.d0 & 0xFFFF;
      if (this.s.fwupdate?.owns(q, r)) return lab.passthrough(r);                  // H-EFFECTSTART
      if (q === this.sleeper?.queue) return lab.passthrough(r);                    // S-STANDBY takes its post (standby.mjs)
      if (q === c3dq && !c3dtask && !argbScale) { argbScale = true; lab.assume('A-IMGARGB-2', true, [0, 1, 2]); }   // (--c3d model too)
      if (q === fileq || q === uioutq || q === audq || q === bcq || q === c3dn) return lab.passthrough(r);   // FILECLBK, UI_OUT, AUD_MAIN, BC_MAIN and C3D reply natively
      if (c3dn !== null && this.s.c3d.own_send(q, r.d1 >>> 0)) return lab.passthrough(r);   // --c3d model: C3D's END to C3D_EXE on CPU 1
      // PLAY_MAIN too, where the play module runs (H-PLAYSTART): the index view's copy of its page to the plane, the
      // play API's PLAY_EXEC command 10 (0x518a96e3; docs/hle-gaps/4.8.md 4.8.37), was answered here undone
      if (this.play_native && q === apiQueues().PLAY_EXEC) { this.log.push(['playsync', `queue ${q} cmd ${r.d1} from ${where(r.mdr)}`]); return lab.passthrough(r); }
      if (this.play_native && q === this.play_native.effect_queue) { this.play_native.effect_sends += 1; return lab.passthrough(r); }   // H-EFFECTSTART
      if (q === osdq && !this.native_tra && r.d1 === OSD_HISTOGRAM) {              // the histogram's box (livehist.mjs)
        this.log.push(['osd', `queue ${q} cmd ${r.d1} from ${where(r.mdr)}`]);
        this.livehist.osd_draw(r.a0 >>> 0);
        h.finish(r, { d0: 0 });
        return;
      }
      if (this.wifi_native?.owns(q)) { this.log.push(['wifisync', `${this.wifi_native.queues.get(q)} cmd ${r.d1} from ${where(r.mdr)}`]); return lab.passthrough(r); }
      // MOVP_MAIN takes the movie player's requests and answers them, MOVP_AUDIO and MOVP_ASB the player's own
      // (H-MOVPSTART, playmod.mjs MoviePlayer)
      const movie = this.play_native?.movie;
      if (movie?.owns(q, r)) { movie.request(q, r); return lab.passthrough(r); }
      if (this.s.storage?.rec?.sound_tids.length && q === apiQueues().REC_EXEC_MAIN && r.d1 >>> 0 === REC_SOUND_ABORT) return lab.passthrough(r);   // H-RECSOUND
      if (c3dtask) {
        if (q === c3dq) {
          this.log.push(['sync', `queue ${q} cmd ${r.d1} from ${where(r.mdr)}`]);
          if (r.d1 >>> 0 === 0) for (const a of ['A-IMGARGB-1', 'A-IMGARGB-2']) lab.assume(a, true, [0, 1, 2]);   // START: IMG2 shows the plane
        }
        if (c3dtask.sync(h, r)) return;
      }
      if (!this.module_queues.has(q)) {
        try { return own(h, r); } catch (e) { if (!/its receiver does not run in the lab/.test(e.message)) throw e; }
      }
      this.log.push(['sync', `queue ${q} cmd ${r.d1} from ${where(r.mdr)}`]);
      if (q === apiQueues().TAKE_FUNC) this.s.through_command?.(r.d1 >>> 0, r.a0 >>> 0);   // H-REQ's peaking (play.mjs)
      if (q === c3dq && this.c3d) {
        const kind = this.c3d.started(r.d1 >>> 0, r.a0 >>> 0);                    // S-C3DREQ
        if (kind !== null) this.log.push(['c3d', `C3D is asked to draw ${kind}: no GPU in the lab, its plane stays empty (S-C3DREQ)${this.c3d.held ? `, cleared of ${this.c3d.held} bytes the memory held` : this.c3d.held === null ? ', the START names no two buffers in a row: not cleared' : ''}`]);
        this.c3d.sync(r.d1 >>> 0, r.a0 >>> 0);                                    // S-C3D
      }
      if (this.raw_edit_request(q, r)) return lab.passthrough(r);                  // the RAW edit's: REC's own tasks reply
      const then = this.take_ready_sync(q, r.d1 >>> 0, r.a0 >>> 0);              // S-TAKERDY (command 2)
      if (then) this.acks.push({ q, w: [0, 0, r.d1 >>> 0, r.a0 >>> 0], then, sync: true });
      h.finish(r, { d0: 0 });
    };
    // the request's id on the body: TRA 588, 12963 on nine of the bodies (src/fw/facts.mjs)
    const outputTra = this.native_tra ? null : outputDeviceRequest(lab.image, TAKEOVER_READERS[0]);
    const tra = (h, r, calls) => {
      const req = r.a1 >>> 0, b = req ? lab.sim.read(req + 4, 2) : null;
      let output = null;                                                           // the device this request has the lab open
      this.log.push(['tra', `${b ? b[0] | (b[1] << 8) : -1} from ${where(r.mdr)}`]);
      if (b && this.media?.f.ctrl && (b[0] | (b[1] << 8)) === this.media.f.ctrl.request) this.media.control(req);   // S-MDACTRL
      // (a panel's device with the HDMI output closed is the change below, with the HDMI port modelled too: the adjust
      // screens' own display, docs/hle-gaps/4.9.md 4.9.11)
      const panel = b && this.outdev !== null && OUTPUT_PROPERTY.has(lab.sim.u32(req + 32)) && !(lab.sim.u32(OPENED_WORD) & HDMI_MASK);
      if (b && !panel && this.outdev !== null && !this.native_tra && (b[0] | (b[1] << 8)) === TRA_OUTPUT_DEVICE) {   // S-OUTDEV
        const [device, second, third] = unpack('<3I', lab.sim.read(req + 32, 12));
        if (device !== OUTPUT_HDMI) throw new FirmwareError(`S-OUTDEV: TRA ${TRA_OUTPUT_DEVICE} from ${where(r.mdr)} asks for output device ${device}: only the HDMI output (${OUTPUT_HDMI}) is stood in`);
        this.outdev.push([device, second, third]);
      } else if (b && !this.native_tra && this.s.opts.mutant !== 'no-outputoff' && (b[0] | (b[1] << 8)) === outputTra) {
        // the TFT's output taken off (device 0: getOutputDisplay answers 1 with the monitor turned to the body and no
        // eye at the finder, MONITOR_POSITION 5) and on again (1): S-PROP's value follows the request, the value CapIod
        // writes for it under control camapp 3 (X, 0 and 1). Held at the TFT's 1 the application found the output
        // unchanged after each change and asked for it again without end (docs/model-survey.md finding 180). The EVF is
        // device 16, whose property is 8 (ChangeOutline's pairs, D; X under control camapp 3), which the application
        // asks for itself at MENU and PLAY with that monitor; the lab then opens it (play.mjs follow_output)
        const device = lab.sim.u32(req + 32), prop = OUTPUT_PROPERTY.get(device);
        if (prop !== undefined && lab.props.get(lab.prop_device) !== prop) {
          this.log.push(['outdev', `S-PROP: property ${lab.prop_device} = ${prop}, TRA ${outputTra} asks for the device ${device}`]);
          lab.props.set(lab.prop_device, prop);
          output = Object.keys(DEVICE).find((d) => DEVICE[d].prop === prop && d !== lab.device) ?? null;
        }
      }
      if (b && SOUND_LEVEL && !this.native_tra && !this.components && (b[0] | (b[1] << 8)) === SOUND_LEVEL.request) this.sound_due += 1;   // S-SNDLEVEL
      if (b && this.ble) this.wifi_ask(b[0] | (b[1] << 8), req, r.mdr);              // S-WIFIMNGR (ble_rule)
      const answered = this.native_tra && PLAY_ANSWERED.has(this.play_exec?.sync) && (this.shown() || this.play_exec.sync === SYNC_HISTOGRAM) && this.s.opts.mutant !== 'play-component';
      if (this.play_exec !== null) {                                                // S-PLAYSEQ
        this.play_answer(this.play_exec);
        // the answer may call the firmware (response_block), which leaves the machine at that call's end; tra_through
        // lets it run on from the hook, so it gets the transaction's registers back (the other ways out set them)
        if (this.native_tra) lab.sim.set_registers(r);
      }
      const result = this.play_result;                                             // the transaction's, 0 but for scroll_face
      this.play_exec = null; this.play_result = 0;
      if (b && !this.native_tra) this.livehist.answer(b[0] | (b[1] << 8), req);      // the live view's histogram
      if (b && ground && (b[0] | (b[1] << 8)) === ground.request && this.s.opts.mutant !== 'no-bgsync') this.background_sync(ground, req);   // S-DISPSYNC
      if (b && req && this.qr_code && lab.mutant !== 'no-qrpage' && ground && (b[0] | (b[1] << 8)) === ground.request) this.qr_due = { asked: qrAsked((a) => lab.sim.u32(a) >>> 0, req + ground.args) };   // S-QRPAGE
      if (this.native_tra && req && !answered && !TRAACK_KEPT.has(b[0] | (b[1] << 8))) { this.tra_through(b[0] | (b[1] << 8), r); return; }   // camapp 3
      if (!req) { if (calls) h.finish_calls(r, { d0: result }); else h.finish(r, { d0: result }); return; }
      if (TOUCH_SHOOT !== null) this.touch_request(b[0] | b[1] << 8, req, calls ? 0 : r.a0 >>> 0);   // S-MOVAREA, S-RELSEQ
      // the request consumed: its vt[1] natively, then its result
      const del = disasm(lab.sim.u32(lab.sim.u32(req) + 4 * REQUEST_DELETE_SLOT));
      this.tra_deleted += 1;
      if (output !== null && !calls && this.s.opts.mutant !== 'output-unfollowed') { this.open_output(r, output, del, req); return; }
      if (this.magnify.answer(r, req, b[0] | (b[1] << 8), del, calls)) return;       // S-LVMAGNIFY
      if (this.peaking.answer(r, req, b[0] | (b[1] << 8), del, calls)) return;       // S-LVPEAKING
      if (calls) h.finish_calls_after(r, del, { a0: req }, result); else h.finish_after(r, del, { a0: req }, null, result);
    };
    // (none on a build whose display sync the rule does not read, src/fw/facts.mjs displaySync)
    const sync = dispsyncFacts();                    // (src/lab/dispsync.mjs, shared with nav's bring-up)
    this.dispsync_fns = sync;
    if (sync) observeDispsync(lab, sync, (code) => this.dispsync.add(code));
    // the background draw's answer (background_sync)
    const ground = !sync || this.native_tra ? null : ruleOf(lab.image, `backgroundSync ${sync.sync_set}`, () => backgroundSync(lab.image, sync.sync_set));
    lab.observe(SHOOTING_START, () => { this.shooting = true; this.service_starts += 1; }, 'S-RELSEQ (shooting service)');
    lab.observe(SHOOTING_END, () => {
      this.shooting = false;
      if (this.in_recview) this.recview_cancel ??= 'service';                        // (PLAY in the rec view)
      if (this.live) this.live.left = true;
      if (this.native_tra) { this.native_shot_started = false; this.native_cbs_step.clear(); }
    }, 'S-RELSEQ (shooting service end)');
    // the application ends the rec view itself (MENU in it): S-RELSEQ's is ended after the run (tick)
    lab.observe(RELEASE.cancel_recview, () => { if (this.in_recview) this.recview_cancel ??= 'key'; }, 'S-RELSEQ (cancelRecview)');
    lab.observe(RELEASE.abort_timer, () => { if (this.timer !== null) this.timer_abort = true; }, 'S-RELSEQ (abortSelfTimer)');
    if (this.native_tra) lab.observe(SHOOT_POST, (l, r) => {
      if (this.posting_cbs) return;
      const id = r.d0 >>> 0, param = r.d1 >>> 0;
      this.native_cbs.push([id, param]);
      if (this.native_cbs.length > TRA_NATIVE_LOG) this.native_cbs.shift();
      this.native_cbs_step.add(id);
      if (id === CBS.START_SHOOTING_PICTURE) this.native_shot_started = true;
      else if (id === CBS.END_SHOOTING_PICTURE) this.native_shot_started = false;
      if (id === CBS.START_SELF_TIMER && this.takepic_lists()) {
        this.takepic_timer = 'the sequence\'s START_SELF_TIMER';                      // S-TAKEPIC: which timer (takepic_open_run)
      }
      // S-RECVIEW on S-TAKEPIC's native route: the sequence's rec view callbacks, taken up after the run (tick)
      if (this.takepic_route && (id === CBS_REQUEST_DISPLAY_RECVIEW || id === CBS.END_RECVIEW)) this.recview_due = id !== CBS.END_RECVIEW;
    }, 'camapp 3 (native shooting callbacks)');
    const fd = fact('func_direct.id', { sp: 28 });
    lab.observe(FUNC_DIRECT_RUN, (l, r) => this.funcs.push(fd.reg ? r[fd.reg] >>> 0 : lab.sim.u32((r.sp >>> 0) + fd.sp)), 'S-RELSEQ function direct');
    lab.hook(TRA_EXEC_CALL, (h, r) => tra(h, r, false), 'S-TRAACK');
    // CapIod's write of the output-device property. S-OUTDEV keeps the one its event makes (output_device). Under
    // control camapp 3 (prop_follow: the whole session) CapIod runs every output change itself (TRA 588 natively: the
    // display switch, play.mjs native_switch; the HDMI plug and unplug, hdmi_input), and S-PROP's value follows its
    // write as it is made, so that the application's reads at S-PROP's sites see the device the firmware opened: with
    // the value of the lab's last open the application sends the GUI 131 again and again (X; docs/hle-gaps/4.3a.md
    // 4.3.10), and setOutputType finds no HDMI output and lays nothing out on channel 0 (X; docs/hle-gaps/4.9.md
    // 4.9.3). It is not scoped to the input's step, since the firmware's chain is not: under K-DISPVSYNC the plug's
    // second open (TRA 588, CapIod's 17) comes after the plug's 100 ms, and with S-PROP held at 16 there the
    // application asked for the output change again at each read (X; docs/hle-gaps/4.1.md 4.1.23)
    if (this.outdev !== null || this.native_tra) lab.observe(OUTDEV_PROP_SET, (l, r) => {
      if ((r.d0 & 0xFFFF) !== lab.prop_device) return;
      if (this.prop_follow) {
        const v = r.d1 >>> 0;
        this.log.push(['outdev', `S-PROP: property ${lab.prop_device} = ${v}, as written from ${where(r.mdr)} (the firmware's output change)`]);
        lab.props.set(lab.prop_device, v);
        this.s.output_change?.(v);
      } else if (this.outdev_prop !== undefined) this.outdev_prop = r.d1 >>> 0;
    }, 'S-OUTDEV (output-device property)');
    if (this.components) lab.hook(SCPU_STATUS, (h, r) => h.finish(r, { d0: 0 }), 'S-BOOTDONE (sub-CPU status)');
    if (!this.s.sleep) for (const [a, base] of LONG_TIMER_SET) lab.observe(a, (l, r) => {
      const event = base | (r.d0 & 0xFF), ms = r.d1 >>> 0;
      if (ms === 0) this.long_timers.delete(event); else this.long_timers.set(event, l.lab_time() + ms * 1e6);
    }, 'S-LONGTIMER');
    // with the file system native (storage.mjs) the firmware counts the card's remaining shots and movie time itself,
    // and its DCF remain count finds the drive mounted
    const native = !!this.s.storage;
    if (!native) lab.hook(SHOTS_QUERY, (h, r) => {
      const n = Math.max(0, this.card_shots - this.images.length);
      this.log.push(['card', `remaining shots from ${where(r.mdr)}: ${n}`]);
      h.finish(r, { d0: n });
    }, 'S-CARD');
    if (!this.dcf_db()) lab.hook(IMAGE_COUNT, (h, r) => h.finish(r, { d0: (r.d1 >>> 0) === IMAGE_TYPE ? this.card_images() : 0 }), 'S-CARD (images)');
    const mt = MODEL_INFO.dcf_mount_test;                                         // E143's count makes its own
    if (mt && !native) lab.hook(mt.at, (h, r) => {
      const status = r[mt.reg] >>> 0;
      if (!(status & DRIVE_MOUNTED)) {
        r = { ...r, [mt.reg]: (status | DRIVE_ERROR) >>> 0 };
        if (lab.sim.packet('G' + packRegs(r)) !== 'OK') throw new AssertionError('');
        this.log.push(['card', `DCF remain count from ${where(r.mdr)}: drive status ${hex(status)}, not mounted`]);
      }
      lab.passthrough(r);
    }, 'S-CARD (mount test)');
    // S-PLAYSEQ and S-PLAYCOMP: not with the play module native, whose tasks and the components answer (playmod.mjs)
    if (!this.play_native) lab.observe(RSB_EXECUTE, (l, r) => this.play_execute(r.a0 >>> 0, r.mdr >>> 0), 'S-PLAYSEQ');
    if (!this.play_native) lab.observe(SYNC_REQUEST, (l, r) => this.play_sync(r.d0 >>> 0, r.mdr >>> 0, r.a0 >>> 0), 'S-PLAYSEQ (sync)');
    const wrappers = fact('play.wrappers', Object.values(PLAY_COMPONENT).map((entry) => ({ entry }))).map((w) => w.entry);
    const named = new Map(Object.entries(PLAY_COMPONENT).filter(([, at]) => !isUnmapped(at)).map(([name, at]) => [at, name]));
    for (const [at, name] of named) if (!wrappers.includes(at)) throw new FirmwareError(`S-PLAYCOMP: ${name} placed at ${h8(at)}, not a wrapper of the component getter (fact play.wrappers)`);
    if (!this.play_native) for (const at of wrappers) lab.hook(at, (h, r) => this.play_component(named.get(at) ?? `wrapper ${h8(at)}`, h, r), 'S-PLAYCOMP');
    if (!native) lab.hook(MOVIE_TIME_QUERY, (h, r) => {
      const ms = this.recording === null ? 0 : Math.floor((lab.lab_time() - this.recording) / 1e6);
      const left = Math.max(0, CARD_MOVIE_S * 1000 - this.card_used_ms - ms);
      lab.sim.write(r.a0 >>> 0, pack('<IIIIII', left, left, 0, ms, Math.floor(ms / 1000), 0));
      this.log.push(['card', `movie time from ${where(r.mdr)}: ${left} ms left, ${ms} ms recording`]);
      h.finish(r, { d0: 0 });
    }, 'S-CARD (movie time)');
    // S-MOVZOOM (movZoom's comment)
    const Z = movZoom();
    if (Z && native && this.components) lab.observe(Z.back, (l) => {
      this.movzoom_at ??= l.lab_time();
      if (l.lab_time() - this.movzoom_at < MOVZOOM_FRAME_NS) return;
      l.sim.write(Z.flag, Uint8Array.of(0));
      this.movzoom_at = null;
      this.movzoom_waits += 1;
    }, 'S-MOVZOOM');
    // S-MOVAFRUN (OBJECT_AF_BIT's comment): the wait is ended in tick
    this.object_af = Z && native && this.components ? ruleOf(lab.image, 'objectAfWait', () => objectAfWait(lab.image)) : null;
    if (this.object_af) lab.observe(this.object_af.wait, (l) => { this.movafrun_at = l.lab_time(); }, 'S-MOVAFRUN');
    // S-MOVFRAMES (MOVFRAMES_E143's comment): from api_movie's start to its stop the movie module's copy holds, when it
    // is read, the frames a take job would have counted by then at the movie module's rate, and after the stop the
    // count at the stop; the copy's other fields are not written. Not with the mutant no-movframes (a test's control).
    // The reader is hooked from the first count on: its stop, hooked from the start, moved every E143 session's timing
    // (golden: devices and output, X)
    const M = movFrames(), L = movLeft();
    if (M && native && this.components && this.s.opts.mutant !== 'no-movframes') {
      lab.observe(M.started, (l) => {
        const { mode, code, kind, rec, fps } = this.movie_speed(M);
        if (!this.movframes) copyOut();                                          // the copy's reader hooked from the first count on
        this.movframes = { code, kind, rec, fps, t0: l.lab_time(), stopped: null, seconds: 0 };
        this.movfile_start(mode);
        this.log.push(['movie', `S-MOVFRAMES: the recording's frames counted from lab ${l.lab_time()} ns, api_movie's start's post of TAKE_FUNC 30, at rate code ${code} (mode ${mode}, kind ${kind}${rec ? `, recorded at ${rec}` : ''})`]);
      }, 'S-MOVFRAMES (start)');
      lab.observe(M.stop, (l) => {
        if (!this.movframes || this.movframes.stopped !== null) return;
        this.movframes.stopped = l.lab_time();
        this.movfile_stop();
      }, 'S-MOVFRAMES (stop)');
      const copyOut = () => lab.observe(M.copy_out, (l) => {
        const m = this.movframes;
        if (!m || this.own_frames()) return;
        const frames = this.movie_frames();
        l.sim.write(M.copy + M.code_at, Uint8Array.of(m.code));
        l.sim.write(M.copy + M.frames_at, pack('<I', frames));
        l.sim.write(M.copy + M.speed.at, pack('<H', m.rec));                     // the set-up's copy of +14: the query's other variant where not 0 (E147: from 100 on)
        if (this.movleft() && !this.recorder_starts()) { l.sim.write(M.copy + L.rec_at, Uint8Array.of(m.stopped === null ? L.rec : 0)); this.movleft_byte = true; }
        this.movframes_writes += 1;
      }, 'S-MOVFRAMES');
    }
    lab.hook(TRA_EXEC_CALLS, (h, r) => tra(h, r, true), 'S-TRAACK (calls)');
    lab.assume('A20', true, this.gui_channels());                                  // playback's entry writes HILIGHT1 = 0
    if (LATER) {
      lab.assume('A-EVFLEVEL-2', true, [0]);                                       // the EVF's OSD level, kinds 2 and 3
      lab.assume('A-HILIGHT-3', true, [0, 1]);                                     // the highlight unit on there
      if (BOARD.vsc.kind === 2) {
        lab.assume('A-PEAK-2', true, [0, 1]);                                      // and the peaking unit
        lab.assume('A-AFPLANE-2', true, [0]);                                      // the AF frame's plane over the live view
      }
    } else {
      lab.assume('A-IMGLEVEL-1', true, [1, 2]);                                    // Multiple Exposure's overlay
      lab.assume('A-EVFFIELDS-1', true, [1]);                                      // the EVF's two-field scan
      lab.assume('A-HILIGHT-1', true, [0, 1, 2]);                                  // the highlight unit set up and off
      lab.assume('A-HILIGHT-2', true, [0, 1, 2]);                                  // and on
      lab.assume('A-PEAK-1', true, [0, 1, 2]);                                     // the peaking unit
      lab.assume('A-OSDBLINK-1', true, [0, 1, 2]);                                 // the GUI's blinking pixels
    }
    // the GUI's background draw natively: the shooting component answers its TRA 992 (play.mjs S-BGDRAW; the mutant
    // bgdraw-stand-in keeps the stand-in, test/test_lvmenu.mjs's control). It does with S-TAKEPIC on, as control camapp
    // 3 always has it; in a test's session without, it refuses each one and the GUI's paint would stay held (X). Under
    // --take stand-in the stand-in stays: with the draw native there the lever-on power-off after a USB unplug stopped
    // between startShutDown and the sequence's check of the power switch (X, test/test_usbcable.mjs; why is ?). Not on
    // the kind-2 VSC, whose bodies have the stand-in for TAKE alone and no USB event (usb_input refuses it): with the
    // draw answered the live view stood still after the menu and after a shot (docs/hle-gaps/4.2.md 4.2.26, X)
    lab.bgdraw_native = this.native_tra && this.takepic_on && (this.take_native || BOARD.vsc.kind === 2) && this.s.opts.mutant !== 'bgdraw-stand-in';
    lab.observe(AUTO_THROUGH, (l, r) => this.s.scene_through?.((r.d0 >>> 0) !== 0), 'S-THROUGH');
    // the output the application has fixed itself (fixedOutput): the bodies but the E143 family and E148 fix the TFT
    // for the menu, and the function answers that word before it looks at the monitor's position or the eye sensor (D:
    // E144 0x50cdcbcd, the word's getter 0x50cdcf70). So while it is not 0 the function runs natively: the menu goes to
    // the TFT with the eye at the finder and the EVF comes back at its close (play.mjs follow_output; X, all ten), and
    // E144's EVF Adjust gets the change it waits for (docs/hle-gaps/4.9.md 4.9.13). The mutant menu-keeps-evf answers
    // the EVF then, as S-OUTDISP did until 2026-12-26
    this.fixed_output = this.native_tra ? null : ruleOf(lab.image, `fixedOutput ${OUTPUT_DISPLAY}`, () => fixedOutput(lab.image, OUTPUT_DISPLAY));
    const free = () => this.s.opts.mutant !== 'menu-keeps-evf' || this.fixed_output === null || [0, OUTPUT_INTERNAL_EVF].includes(lab.sim.u32(this.fixed_output));
    lab.hook(OUTPUT_DISPLAY, (h, r) => {
      if (this.s.asked !== 'evf' || this.s.output_held() || this.s.output_fixed() || (this.s.monitor_takes_evf() && lab.sim.read(EYE_WORD, 1)[0] === EYE_AT_FINDER && free())) { lab.passthrough(r); return; }
      this.outdisp_answers += 1;
      h.finish(r, { d0: OUTPUT_INTERNAL_EVF });
    }, 'S-OUTDISP');
    // with S-NVRAM the save runs natively down to the NAND write (menu.mjs), which keeps the store for the next session
    if (!lab.env.nvram) lab.hook(SET_SAVE, (h, r) => {
      if (!SET_SAVE_RETURNS.has(disasm(r.mdr))) throw new FirmwareError(`S-SETSAVE: 0x500421cd called from ${where(r.mdr)}; only the menu close (return 0x503f01a4) is listed`);
      this.log.push(['setsave', `settings save from ${where(r.mdr)} skipped`]);
      h.finish(r, { d0: 0 });
    }, 'S-SETSAVE');
    // a store the firmware saves at once from elsewhere, past that call (menu.mjs _s_nand_write): the step's record says so
    if (!lab.env.nvram) lab.save_dropped = (x) => this.log.push(['setsave', `store ${x.store}'s save from ${x.from} answered, not kept (S-SETSAVE)`]);
    // a later model's save of its whole state block to flash (knob block_save): skipped the same way, from its
    // listed callers only
    const bs = knob('block_save', undefined);
    if (bs) lab.hook(bs.fn, (h, r) => {
      if (!bs.returns.includes(disasm(r.mdr))) throw new FirmwareError(`S-SETSAVE: the block save ${hex(bs.fn)} called from ${where(r.mdr)}, not a listed caller`);
      this.log.push(['setsave', `block save from ${where(r.mdr)} skipped`]);
      h.finish(r, { d0: 0 });
    }, 'S-SETSAVE (block)');
    if (!(ON_LAB_MODEL && this.components) && this.s.opts.mutant !== 'no-deferhold') {
      this.defer = new DeferHold();
      lab.hook(EVENT_AGAIN, (h, r) => {
        const from = r.mdr >>> 0, event = r.d0 >>> 0, param = r.d1 >>> 0, [d0, d1] = this.defer.post(from, event, param);
        if (d0 === event && d1 === param) { lab.passthrough(r); return; }
        this.log.push(['defer', `event ${h8(event || d0)} ${event ? 'held after' : 'given back to'} ${where(from)}`]);
        lab.sim.set_registers({ ...r, d0, d1 });
        lab.passthrough(r);
      }, 'H-DEFERHOLD');
    }
    const end = this.components ? null : SHOOTING_END_GATE;
    if (end && end.query !== PHASE_QUERY) throw new FirmwareError(`S-SEQSTANDBY: endShootingService's gate calls ${h8(end.query)}, not the phase query ${h8(PHASE_QUERY)}`);
    lab.hook(PHASE_QUERY, (h, r) => {
      if (end && disasm(r.mdr) === end.gate) {                                       // S-SEQSTANDBY (endShootingService)
        if (this.s.opts.mutant !== 'no-seqend' && lab.sim.u32(end.word) === 0 && this.end_rest()) {
          this.end_answers += 1;
          h.finish(r, { d0: end.standby });
          return;
        }
        if (lab.sim.u32(end.word) !== end.standby) {                                 // refused: it runs on
          this.end_refusals += 1;
          this.shooting = true;
          if (this.recview_cancel === 'service') this.recview_cancel = null;
        }
      }
      if (this.movie_phase !== null) h.finish(r, { d0: this.movie_phase });
      else if (this.timer !== null && this.timer.due !== Infinity) h.finish(r, { d0: PHASE_SELF_TIMER });   // S-RELSEQ
      else if (this.live?.open && this.s.opts.mutant !== 'live-phase') h.finish(r, { d0: PHASE_EXPOSE });   // (liveshot.mjs)
      else if (ON_LAB_MODEL && !this.components && disasm(r.mdr) === STANDBY_GATE_RETURN && lab.sim.u32(SEQ_CONTROLLER) === 0
        && this.standby()) {
        this.standby_answers += 1;                                                   // S-SEQSTANDBY
        h.finish(r, { d0: PHASE_STANDBY });
      } else lab.passthrough(r);
    }, 'S-RELSEQ (shooting phase)');
    // S-THRTAKEOVER on S-TAKEPIC's route where TAKE is not on its native one (E143, docs/hle-gaps/4.3.md 4.3.30; E146
    // and E147, their setter and word by the port, 4.3.36), so not in their default sessions:
    // CapThr's state word as the boot take-over's kinds 1 and 2 write it beside module 9's state 2, which S-TAKEOVER
    // writes, so the sequence parts' S1 guard passes from the start as it does after the menu (4.1.7); without it the
    // first S1 before a menu or playback took no picture on the route (X). Under camapp 3 also where the body's TAKE
    // protocol is not read (take_requests null: the older bodies), where the same guard refuses S1 (E144 0x50a0e41b ->
    // 0x5094efa3 on the word 0x61e452dc; docs/model-survey.md finding 188)
    if ((this.takepic_on || (this.native_tra && !this.take_requests)) && this.s.opts.mutant !== 'no-thrtakeover' && !this.s.native_boot_through) this.thr_takeover();   // (not on the native route's kind 0, 4.1.30)
    // the TAKE probe (take.mjs, --take probe): TAKE_FUNC's queue leaves S-MODACK, S-TAKEREQ on top of its hooks
    if ((this.s.opts.take ?? 'stand-in') !== 'stand-in') { this.take = new TakeProbe(this.s, this); this.take.install(); }
    this.mdet?.watch_take();                                                        // the native route: TAKE's MDET requests (mdet.mjs)
  }
  // S-THRTAKEOVER (above; take.mjs for the probe's): CapThr's state word set through its own setter before the
  // application starts
  thr_takeover() {
    const lab = this.s.lab, T = THR_TAKEOVER, set = A(T.set), word = A(T.word), was = lab.sim.u32(word) >>> 0;
    lab.call(set, { d0: T.value }, null, null, 2000000);
    if ((lab.sim.u32(word) >>> 0) !== T.value) throw new FirmwareError(`S-THRTAKEOVER: CapThr's state ${h8(lab.sim.u32(word))} at ${h8(word)} after its setter ${h8(set)}, not ${h8(T.value)}`);
    this.thr_takeover_set = true;
    this.log.push(['init', `S-THRTAKEOVER: CapThr's state ${h8(was)} -> ${h8(T.value)}`]);
  }
  // H-RECSOUND (rec.mjs): whether a request to REC_EXEC_MAIN is the sound memo's, REC_MAIN's to take
  rec_sound(q, command) {
    if (q !== apiQueues().REC_EXEC_MAIN || command !== REC_SOUND_RECORD) return false;
    const why = !this.s.storage?.rec ? 'no card file system with a recorder' : !this.s.audio_hw ? 'no audio hardware (--audio on)' : null;
    if (why) throw new FirmwareError(`H-RECSOUND: the application asks REC_MAIN for a sound memo (command ${command}): this session has ${why}`);
    return true;
  }
  // the first request, taken in the application's task: REC started after the step, then the message posted to it
  rec_sound_post(q, w) {
    const s = this.s, lab = s.lab, rec = s.storage.rec;
    if (!rec.sound_tids.length) rec.sound_bring_up();
    this.log.push(['recsound', `queue ${q} [${w.map(h8).join(' ')}] to REC_MAIN`]);
    const desc = lab.alloc(pack('<II', lab.alloc(pack('<4I', ...w), 4), 16), 4);
    lab.call(OLYQEWR, { d0: q, d1: 0xFFFFFFFF, a0: desc }, null, null, 2000000);
    s.settle('H-RECSOUND request');
  }
  // S-MODACK: the replies, each followed by a settle (a reply can bring the next request); S-DISPSYNC's releases;
  // S-DISPQ's replies to the application's queue.
  pump() {
    const s = this.s, lab = s.lab, dq = lab.dispq_deliver ?? [];
    if (this.host_pictures.length) this.host_run();
    while (this.raw_edit?.asks.length) this.raw_edit.run();                                  // the play module waits for REC's reply
    this.take?.fcs_running();                                                       // S-FCSREQ: a C-AF stopped in the step
    for (let n = 0, m = 0, k = 0, d = 0, t = 0; dq.length || this.acks.length || this.play_pending.length || this.dispsync.size || this.take?.pending.length;) {
      this.delivered += 1;
      if (this.takepic_timer !== null || this.takepic_held?.check || this.takepic_run?.check) this.takepic_open_run();   // before the replies that go on with it
      // S-TAKEREQ's replies (take.mjs), but not ahead of an S-MODACK reply queued before them (answerQueue)
      if (this.take?.pending.length && !(this.acks.length && this.acks[0].seq < this.take.pending[0].seq)) {
        if (++t > 200) throw new FirmwareError(`S-TAKEREQ: more than 200 replies in one step (${this.take.pending.length} pending)`);
        this.take.deliver();
        this.take.fcs_running();
        continue;
      }
      if (dq.length) {
        if (++d > 200) throw new FirmwareError(`S-DISPQ: more than 200 DISPLAY replies in one step (${dq.length} pending)`);
        const { q, msg } = dq.shift();
        this.log.push(['dispq', `DISPLAY reply [${[...msg].map((b) => b.toString(16).padStart(2, '0')).join('')}] -> queue ${q}`]);
        const desc = lab.alloc(pack('<II', lab.alloc(msg, 4), msg.length), 4);
        lab.call(OLYQEWR, { d0: q, d1: 0xFFFFFFFF, a0: desc }, null, null, 2000000);
        s.settle('S-DISPQ reply');
        continue;
      }
      if (this.dispsync.size) {
        if (++k > 20) throw new FirmwareError(`S-DISPSYNC: more than 20 releases in one step (devices ${[...this.dispsync].join(', ')})`);
        const [code] = this.dispsync;
        this.dispsync.delete(code);
        this.dispsync_released += 1;
        this.log.push(['dispsync', `sync words cleared, image sync kind ${this.dispsync_fns.kind} for device ${code}`]);
        releaseDispsync(lab, this.dispsync_fns, code);
        s.settle('S-DISPSYNC');
        continue;
      }
      if (this.acks.length) {
        if (++n > 200) throw new FirmwareError(`S-MODACK: more than 200 module requests in one step (${this.acks.length} pending)`);
        if (this.acks[0].then?.behind) { this.takepic_end_first(this.acks.splice(0)); continue; }
        const ack = this.acks.shift(), { q, w, then, before, view, sync, post, status: own = 0, host } = ack;
        if (before && this.stack_hold(ack)) continue;                             // a focus stack's last frame
        if (post) { this.rec_sound_post(q, w); continue; }                         // H-RECSOUND
        if (view) this.recview_draw(view);                                         // S-RECVIEW: REC's image, then its reply
        const free = before?.merge ? this.takepic_merge_picture(before.merge) : before && (!before.multi || this.multi_record(before.multi));
        if (free) {                                                                // S-TAKEFREE: REC_IMAGE's event first
          const F = takeFree();
          this.takefree_events += 1;
          this.log.push(['takefree', `REC_IMAGE's take-free event ${h8(F.event)} for shot ${before.shot} (the still record request of token ${h8(w[1])}, S-TAKEFREE)`]);
          lab.call(MODULE_EVENT_PUBLISH, { d0: F.event, d1: before.shot, a0: 0 }, null, null, 50000000);
          s.settle('S-TAKEFREE event');
          const what = `${this.queue_name(q)} cmd ${w[2]} token ${h8(w[1])} (shot ${before.shot})`;
          if (before.multi) before.host = this.host_shot(before.shot, before.device, what);
        }
        if (before?.host?.status === null) { before.host.ack = { q, w, host: before.host }; continue; }   // REC_FILE holds it (host_run)
        const status = (host ?? before?.host)?.status ?? own;
        if (!sync && w) {                                                          // (a synchronous send had its E_OK)
          this.log.push(['ack', `queue ${q} [${w.map(h8).join(' ')}] -> queue ${w[0]}${status ? `, status ${status}` : ''}`]);
          const payload = lab.alloc(pack('<III', status, w[1], w[3]), 4);
          const desc = lab.alloc(pack('<II', payload, 12), 4);
          lab.call(OLYQEWR, { d0: w[0], d1: 0xFFFFFFFF, a0: desc }, null, null, 2000000);
          s.settle('S-MODACK reply');
        }
        if (then?.af) this.af_result();                                           // S-AFRESULT: before the take-ready
        if (then?.once) this.take_once();                                         // the custom self timer's AF
        else if (then) {                                                                // S-TAKERDY / S-TAKECMPL: TAKE's module event
          const done = then.kind === 'complete', step = then.kind === 'exposure';
          if (done) this.takecmpl_events += 1; else if (!step) this.takerdy_events += 1;
          const of = !w ? 'the release' : sync ? `synchronous command ${w[2]}` : `token ${h8(w[1])}`;
          this.log.push(['takerdy', `TAKE's event ${h8(then.msg[1])} -> queue ${then.to} (${step ? `an exposure's, parameter ${then.msg[2]}, S-TAKEPIC` : `the ${done ? 'take-picture' : 'take-ready'} of ${of} ${done ? 'complete, S-TAKECMPL' : 'finished'}`})`]);
          const event = lab.alloc(pack('<II', lab.alloc(pack('<III', ...then.msg), 4), 12), 4);
          lab.call(OLYQEWR, { d0: then.to, d1: 0xFFFFFFFF, a0: event }, null, null, 2000000);
          s.settle(step ? 'S-TAKEPIC event' : done ? 'S-TAKECMPL event' : 'S-TAKERDY event');
        }
        continue;
      }
      if (++m > 50) throw new FirmwareError(`S-PLAYSEQ: more than 50 play requests in one step (${this.play_pending.length} pending)`);
      this.play_finish(this.play_pending.shift());
    }
    if (this.takepic_timer !== null || this.takepic_held?.check || this.takepic_run?.check) this.takepic_open_run();
    while (this.outdev?.length) this.output_device(this.outdev.shift());           // S-OUTDEV
    // S-EXPOSE where the start's step ended before the shooting screen (--take native: the GUI leaves ID_ST_POWER_ON
    // only after TAKE's power-on through start, which S-TAKEREQ's replies end after the start's step; docs/hle-gaps/4.1.md
    // 4.1.32): the plan, and the lens's zoom ring with it, at the first pump that finds the screen
    if (this.expose_deferred && s.opts.mutant !== 'no-exposeshoot' && lab.state() === STATE_SHOOTING) this.expose();
    // S-ANIMATION, where the lab does not run EFFECT and EFFECT_EXE (H-EFFECTSTART, playmod.mjs: with them the firmware
    // posts the end itself, 267 ms on, X): nothing sends the completion that posts the animation's end, so
    // SS_MENU_LV/ID_ST_ANIMATION never ends; post it here through GESetEvent, as that completion would (docs/hle-gaps/4.1.md
    // 4.1.50; under control camapp 3 too, where E130, E140 and E142 at right and E137 at its shortcut button stayed in it,
    // X: 4.3.124)
    if (s.opts.mutant !== 'no-animation-end' && !this.play_native?.effects
        && lab.state_names.get(lab.state()) === 'SS_MENU_LV/ID_ST_ANIMATION') {
      lab.call(SET_EVENT, { d0: 0, d1: 0 }, pack('<7I', ANIMATION_END, 0xFFFFFFFE, 0, 0, 0, 0, 0), null, 2000000);
      this.animation_ends++;
      s.settle('S-ANIMATION');
      if (lab.dispq_deliver?.length || this.acks.length || this.play_pending.length || this.dispsync.size) this.pump();
    }
    // H-REQ's request again after S-THROUGH's restart, where the application took IMG1 off meanwhile (play.mjs)
    if (s.through_resend?.()) this.log.push(['through', `the through image restarted with IMG1 off: H-REQ's TH request sent again on the ${s.device} (S-THROUGH)`]);
    if (s.peak_resend?.()) this.log.push(['through', `the peaking ${s.peak ? `on, ${JSON.stringify(s.peak)}` : 'off'}: H-REQ's TH request sent again on the ${s.device}`]);
    s.hdmi_view?.sync();                                                           // the HDMI output's own (hdmilv.mjs)
    // (camapp 3: the component's own TRA 588 opens the HDMI device, and the channel's line time is set at the end of
    // the DISPLAY run that opened it, play.mjs _dispq_run, before the GUI waits on its vsync in the same step)
    if (this.media && this.media.busy()) {                                         // S-MDACTRL / S-MEDIA (media.mjs)
      this.media.tick();
      for (const [k, d] of this.media.take_log()) this.log.push([`media ${k}`, d]);
      if (lab.dispq_deliver?.length || this.acks.length || this.play_pending.length || this.dispsync.size) this.pump();
    }
  }
  // camapp 3 (TRAACK_KEPT): the transaction handed to the exec natively; the exec's result recorded at its return
  // address, where no other hook sits, first in first out per address (two tasks' sends from one site that return in
  // the other order would swap their results; none seen)
  tra_through(id, r) {
    const lab = this.s.lab, ra = r.mdr >>> 0, rec = [id, where(r.mdr), null];
    this.tra_native.push(rec);
    if (this.tra_native.length > TRA_NATIVE_LOG) this.tra_native.shift();
    let ret = this.tra_returns.get(ra);
    if (ret === undefined && !lab.hooks.has(ra)) {
      ret = [];
      this.tra_returns.set(ra, ret);
      lab.hook_rt(ra, (h, rr) => { const x = ret.shift(); if (x) x[2] = rr.d0 >>> 0; lab.passthrough(rr); }, 'camapp 3 (TRA result)', true);
    }
    if (ret) ret.push(rec);
    lab.passthrough(r);
  }
  // the touch shutter's two transactions (TOUCH_SHOOT's comment): req the request, exec the exec's object (0: reached
  // by `calls`, where neither is sent, D). The hook's registers are the caller's to restore (tra's finish_after sets
  // them all)
  touch_request(id, req, exec) {
    const lab = this.s.lab, { area, gesture } = TOUCH_SHOOT, arg = (k) => lab.sim.u32(req + TRA_ARGS + 4 * k);
    if (id === area.tra && exec && this.s.opts.mutant !== 'no-movarea') {
      const object = lab.sim.u32(area.object), zoom = arg(0);
      if (!object) throw new FirmwareError(`S-MOVAREA: TRA ${id}: the through image capability (${h8(area.object)}) does not exist`);
      if (lab.sim.u32(exec + REPLY_AT)) throw new FirmwareError(`S-MOVAREA: TRA ${id}: the exec's object ${h8(exec)} holds a reply already`);
      if (lab.depth >= TASK_STACKS.length) throw new FirmwareError('S-MOVAREA: no free nested-run slot');
      const at = [TASK_CALLERS[lab.depth], TASK_STACKS[lab.depth]], buf = lab.alloc(new Uint8Array(4 * AREA_WORDS), 4);
      const ok = lab.call(area.fn, { d0: zoom, a0: object, a1: buf }, null, null, 5000000, null, at).d0 >>> 0;
      const words = unpack(`<${AREA_WORDS}i`, lab.sim.read(buf, 4 * AREA_WORDS));
      if (ok) {
        const reply = lab.call(area.alloc, { d0: 2 * AREA_WORDS, d1: 0, a0: 0 }, null, null, 50000, null, at).a0 >>> 0;
        if (!reply) throw new FirmwareError('S-MOVAREA: the firmware\'s allocator gave no block for the reply');
        lab.sim.write(reply, pack(`<${AREA_WORDS}h`, ...words));
        lab.sim.write(exec + REPLY_AT, pack('<I', reply));
        lab.sim.write(exec + REPLY_LEN_AT, pack('<H', 2 * AREA_WORDS));
        this.movarea_answers += 1;
      }
      this.log.push(['movarea', `TRA ${id} (zoom type ${zoom}): ${ok ? `the area ${words.join(', ')}` : 'getMovableArea answers 0: no reply'}`]);
    }
    if (id === gesture.tra) {
      const [what, kind] = [arg(0), arg(1)], shot = gesture.kind === null || kind === gesture.kind;
      this.log.push(['gesture', `TRA ${id}: gesture ${what}, ${kind}${shot ? '' : ': not the touch shutter\'s kind, no release (what the sequence does with it is not read)'}`]);
      if (shot && this.s.opts.mutant !== 'no-touch-release' && (what === GESTURE_TOUCH || what === GESTURE_LIFT)) this.touch_gestures.push(what);
    }
  }
  // S-RELSEQ: whether a touch release's S1 and S2 are down: the holds that read the session's keys ask it too
  finger_down() { return !!this.touch_held && this.s.opts.mutant !== 'no-touch-hold'; }
  // S-RELSEQ: the releases the touch shutter asked for (TOUCH_SHOOT's comment), each as the shutter keys' (key()): the
  // touch both stages down, its lift both up. (key() ticks inside a release: the gesture is taken off first)
  touch_release() {
    while (this.touch_gestures.length) {
      const down = this.touch_gestures.shift() === GESTURE_TOUCH, stages = ['s1', 's2'];
      if (!down && !this.touch_held) continue;                                       // a lift of no release of S-RELSEQ's
      this.touch_held = down;
      if (down) this.touch_releases += 1;
      this.log.push(['cbs', down ? 'the touch shutter: S-RELSEQ\'s release, S1 and S2 at once' : 'the touch shutter\'s end: S1 and S2 up']);
      this.key(down ? stages : [], false, down ? [] : stages);
      if (!down && (this.touch_recview ?? null) !== null) {
        const due = this.touch_recview;
        this.touch_recview = null;
        this.release_recview(Math.max(0, due - this.s.lab.lab_time()));
      }
    }
  }
  // S-DISPSYNC, the background draw (S-TRAACK's request ground.request, src/fw/facts-ui.mjs backgroundSync): the shooting
  // component would clear each panel's sync word with it, before its reply. EVF Adjust's panel asks for the TFT's word
  // after the draw and posts its own message again until it reads 0 (E118 0x50cb34e3), so the release at the step's end
  // never came there (X on E118, E120, E122, E125, E130, E137 and E140; docs/hle-gaps/4.9.md 4.9.13). The setter runs as
  // touch_request's calls do. That the display manager's wait state is 0 at the component's one look at it is I. The
  // mutant no-bgsync leaves it out
  background_sync({ sync_at, panels, words }, req) {
    const lab = this.s.lab;
    if (!req || lab.sim.u32(req + sync_at) !== 1 || !words.some((w) => lab.sim.u32(w) === 1)) return;
    if (lab.depth >= TASK_STACKS.length) throw new FirmwareError('S-DISPSYNC: no free nested-run slot for the background draw');
    const at = [TASK_CALLERS[lab.depth], TASK_STACKS[lab.depth]];
    for (const panel of panels) lab.call(this.dispsync_fns.sync_set, { d0: 0, d1: panel }, null, null, 2000, null, at);
    this.dispsync_cleared += 1;
    this.log.push(['dispsync', `sync words cleared with the background draw ${h8(req)}`]);
  }
  // S-TRAACK, a request for a display that is not open (control camapp 1 and 2): the camera's component opens it within
  // the request, so that what the GUI draws next goes to an open display; drawn before the open, the menu's planes were
  // never set up on the EVF (E144: black till the next key), and on E118 the draws filled the DISPLAY_CHANGE queue (X).
  // So the asking task itself sends the DISPLAY task its cmd 2 OPEN, H-DISPSEND's synchronous send, before the request
  // is consumed (its vt[1], del) and the exec returns 0: `call SYNC_SEND; mov req,a0; calls del; clr d0; ret`, in a
  // block of its own, since other tasks' hooks use the harness's return block while this one waits. With the lab's display
  // runs (OM_EMU_DISPLAY=lab) the send's stand-in runs the DISPLAY loop there and then (display.mjs _sync_send)
  open_output(r, want, del, req) {
    const lab = this.s.lab, d = DEVICE[want], ra = r.mdr >>> 0, long = lab.sim.read(ra - 7, 1)[0] === 0xDD;
    const [mask, size] = lab.sim.read(ra - 2, 2), [m2, n2] = lab.frame(SYNC_SEND);      // the exec's CALL: its registers and frame
    if (!long && lab.sim.read(ra - 5, 1)[0] !== 0xCD) throw new FirmwareError(`S-TRAACK: the output request's exec was not reached by CALL (mdr ${where(ra)})`);
    const at = this.open_code ??= lab.alloc(new Uint8Array(32), 4), param = lab.alloc(pack('<I', d.code), 16);
    if (K3) lab.vsc.set_line_ns(d.channel, lab.line_ns.get(want).line_ns);              // (as display.mjs open)
    lab.sim.write(at, Uint8Array.of(0xDD, ...pack('<I', (runtime(SYNC_SEND) - at) >>> 0), m2, n2, 0xFC, 0xDC, ...pack('<I', req),
      0xFC, 0xFF, ...pack('<I', (runtime(del) - at - 13) >>> 0), 0x00, 0xDF, mask, size));
    lab.device = want;
    this.opened_output = want;
    this.log.push(['outdev', `S-TRAACK: DISPLAY cmd 2 OPEN ${want} sent by the asking task`]);
    lab.sim.set_registers({ ...r, pc: at, fault: 0, d0: lab.display_task?.queue ?? lab._queue(DISPLAY_QUEUE), d1: 2, a0: param });
  }
  // S-OUTDEV: the component's event 224 built by its own constructor and made CapIod's current event, then its
  // dispatchEvent natively, as its OXF thread would (S-BOOTDONE's way); CapIod opens the device from there
  output_device([device, second, third]) {
    const lab = this.s.lab, iod = lab.call(IOD_INSTANCE, {}).a0 >>> 0, st = lab.sim.u32(iod + RX_STATE);
    if (st !== IOD_STATE_READY) throw new FirmwareError(`S-OUTDEV: CapIod ${h8(iod)} in state ${st}, not ${IOD_STATE_READY} (where it takes event 224)`);
    const ev = lab.alloc(new Uint8Array(IOD_EVENT_BYTES), 4);
    lab.call(IOD_EVENT_NEW, { a0: ev, d0: device, d1: second, a1: third }, null, null, 20000);
    const dispatch = lab.sim.u32(lab.sim.u32(iod) + 4 * RX_DISPATCH_SLOT), old = lab.sim.u32(iod + RX_EVENT);
    lab.sim.write(iod + RX_EVENT, pack('<I', ev));
    this.log.push(['outdev', `TRA ${TRA_OUTPUT_DEVICE}: event 224 {${device}, ${second}, ${third}} to CapIod ${h8(iod)}`]);
    this.outdev_prop = null;
    // the firmware's tasks keep their clock while the dispatch runs on the lab task: at an idle point with every task
    // waiting and one of them in a timed wait, lab time runs to the next event (as S-SHUTDOWN's call does, power.mjs),
    // up to OUTDEV_MS. E146's and E147's OXF thread (task 167 on E146) yields one tick (dly_tsk(0), 0x503e64d0) before a
    // deferred event its loop finds pending, which it does under --irq any; without a tick the idle found every task
    // blocked
    const lt = lab.lt, idlePrev = lt.on_idle, deadline = lab.lab_time() + OUTDEV_MS * 1e6;
    lt.on_idle = (x) => {
      const p = idlePrev ? idlePrev(x) : false;
      if (p !== false || !lab.nk.timed_waiters().some((t) => t !== lt.tid)) return p;
      if (lab.lab_time() >= deadline) throw new FirmwareError(`S-OUTDEV: CapIod's dispatch had not returned after ${OUTDEV_MS} ms of lab time; tasks ${JSON.stringify([...lab.task_states()])}`);
      lab.run_to_event(deadline);
      return 'again';
    };
    try { lab.calls(disasm(dispatch), { a0: iod }, undefined, undefined, 500000000); } finally {
      lab.sim.write(iod + RX_EVENT, pack('<I', old));
      lt.on_idle = idlePrev;
    }
    this.outdev_done.push([device, second, lab.sim.u32(iod + RX_STATE)]);
    // S-PROP follows the output-device property CapIod wrote (X: 16 for HDMI, 0x50bea474), so that the application's
    // reads of it at S-PROP's sites see the device the firmware opened, not the lab's last open
    if (this.outdev_prop !== null) {
      lab.props.set(lab.prop_device, this.outdev_prop);
      this.log.push(['outdev', `S-PROP: property ${lab.prop_device} = ${this.outdev_prop}, as CapIod wrote it`]);
    }
    this.outdev_prop = undefined;
    // the HDMI channel runs once the device is open (DisplayLab.hdmi_line: the firmware's format table's timing)
    const opened = lab.sim.u32(OPENED_WORD);
    if (opened & HDMI_MASK) this.log.push(['outdev', `HDMI open: mask ${h8(opened)}, ${JSON.stringify(lab.hdmi_line(opened & HDMI_MASK))}`]);
    this.s.settle('S-OUTDEV');
  }
  // S-CARD: whether the firmware's own DCF database holds the pictures: where REC's recorder records them (storage.mjs
  // record(): the build's recorder read, fact 'recorder') or REC_FILE records them natively (rec.mjs: the same
  // registration request), the registration counts each in the same session, and the
  // media API's image count (IMAGE_COUNT) and each picture's folder and number are the database's (S-CARD's image
  // count and list retired there); this.images keeps the lab's record of each capture
  dcf_db() { return !!this.s.storage?.f.recorder || !!this.s.storage?.rec; }
  // S-CARD: the pictures on the card (none while it is out of the slot or not mounted): with the DCF database its count
  // of type 1 in the first slot, read where the media API's getter reads it (fact dcf.counts: the table of 52 bytes a
  // slot, +4 + 4 * type), else S-CARD's list's. drive 1: the second slot's card (the table's second row), where the
  // lab models it
  card_images(drive = 0) {
    if (drive !== 0) return this.slot_mounted(drive) ? this.s.lab.sim.u32(DCF_COUNTS + DCF_COUNTS_SLOT * drive + 4 + 4 * IMAGE_TYPE) >>> 0 : 0;
    if (this.s.storage && !this.s.storage.mounted) return 0;
    return this.dcf_db() ? this.s.lab.sim.u32(DCF_COUNTS + 4 + 4 * IMAGE_TYPE) >>> 0 : this.images.length;
  }
  // S-CARD: whether a slot's card is mounted: the first slot's by S-CARD's and S-MEDIA's own requests; the second
  // slot's read back from the file layer's drive status (control camapp 3's media manager mounts it itself)
  slot_mounted(drive) { return drive === 0 ? this.s.storage.mounted : this.s.storage.refresh(drive).mounted; }
  // S-CARD: the slots a still goes to, by the firmware's own rule: the HLS record controller's card choice
  // (CmpSts_RecordController 0x50c73f16, docs/hle-gaps/4.8.md 4.8.12 and 4.8.14, D) reads the save mode (setting 1129) and
  // the save slot (1130) from the settings store; for the modes 0 (Standard) and 1 (Auto Switch) it names the card of
  // the save slot (its 1 + slot, which DevRec_Rec::recordMedia 0x50d8b0a1 makes REC's Media = slot, Media2 none; Auto
  // Switch's move of the save slot off a full card is the application's own (validateAutoCardSwitch, docs/hle-gaps/4.8.md 4.8.14), which
  // runs before the picture's end, so the save slot is read here as it leaves it). For
  // 2 to 5 (Dual Independent and Dual Same, each with the arrow down and up: the menu's names, X) it names both cards
  // where its own test 0x50c73fd5 passes for both (3: Media 0, Media2 1), else the one slot that passes, else none;
  // the lab takes a mounted card's slot as passing (I: the test reads the slot's remaining count, which a card that
  // is not full has) but for a locked card's, whose drive status has the bit the controller tests (0x50c73f4a and
  // 0x50c73f52: `btst 18` on each slot's media status, D). Returns {drives: [the drives, Media's first; none where no
  // slot has a mounted card], mode}. Dual
  // Independent (2, 3) names the cards as Dual Same does; whether REC_IMAGE then encodes once for both cards or once
  // for each follows the second slot's own image settings in the shot record, which TAKE's shot record fill writes
  // natively (H-TAKEFILLS, 0x503bbb6f) and rec.mjs record reads (docs/hle-gaps/4.8.md 4.8.20; the settings different,
  // two images, one on each card, 4.8.24). The arrow down (2, 4) with one slot empty names no card: the release is the
  // one without a card (media_counted), and the application asks REC for no file though the other slot has a card (X:
  // docs/hle-gaps/4.3.md 4.3.124). With the other slot's card locked its sequence refuses the release before TAKE
  // (0x50cabdb6, D), so a picture that comes here is an error
  record_cards() {
    const lab = this.s.lab, { mode, slot } = this.s.storage.f.slots.record, m = lab.get(mode), v = lab.get(slot);
    if (!(m >= 0 && m <= 5)) throw new FirmwareError(`S-CARD: the still save mode (setting ${mode}) is ${m}, not one of 0..5`);
    if (v !== 0 && v !== 1) throw new FirmwareError(`S-CARD: the still save slot (setting ${slot}) is ${v}, neither 0 nor 1`);
    if (m <= 1) return { drives: this.slot_mounted(v) ? [v] : [], mode: m };
    const drives = [0, 1].filter((d) => this.slot_mounted(d) && !(this.s.storage._slot(d).drive_status & STATUS_PROTECT));
    if ((m === 2 || m === 4) && drives.length === 1 && this.s.opts.mutant !== 'dual-one-card') {   // (the mutant: test_refusals.mjs)
      if (this.media_counted() === MEDIA_NOT_PRESENT) return { drives: [], mode: m };
      throw new FirmwareError(`S-CARD: the still save mode (setting ${mode}) is ${m}, ${m === 2 ? 'Dual Independent' : 'Dual Same'} with the arrow down, and only slot ${drives[0] + 1} has a card to write, the other's being locked or not mounted: the application's sequence refuses such a release itself (0x50cabdb6, 0x50cabe48), so no picture should have come (docs/hle-gaps/4.3.md 4.3.124)`);
    }
    return { drives, mode: m };
  }
  // The media state of the slot that counts for a release, as the application's shooting sequences take it (E143
  // 0x50aca597, D: settings 1129 and 1130, the words S-MEDIA and the media manager write): the save slot's in the modes
  // 0 and 1; with the arrow down (2, 4) the slot's that is not OK, the first before the second; with it up (3, 5) an OK
  // one's if there is one; NOT_PRESENT in any other mode. At NOT_PRESENT the release passes with no look at the
  // remaining count (0x50cabdd2, 0x50cabe45), and at its end the application asks REC for no file (0x50cac1e2 answers 1,
  // and 0x50caeb4f does not reach 0x50cae992): the camera exposes and writes nothing (docs/hle-gaps/4.3.md 4.3.124)
  media_counted() {
    const lab = this.s.lab, slots = this.s.storage?.f.slots, word = (n) => lab.sim.u32(cardStatusAddr(CARD_STATUS, n)) >>> 0;
    if (!slots) return word(0);
    const m = lab.get(slots.record.mode), v = lab.get(slots.record.slot), one = word(0), two = word(1);
    if (m === 0 || m === 1) return v === 0 ? one : v === 1 ? two : MEDIA_NOT_PRESENT;
    if (m === 2 || m === 4) return one !== MEDIA_OK ? one : two;
    if (m === 3 || m === 5) return one !== MEDIA_OK && two === MEDIA_OK ? two : one;
    return MEDIA_NOT_PRESENT;
  }
  // ... and the files of some DCF kinds up to 7 in the first slot, from the same table
  card_kinds(kinds) {
    if (!this.s.storage.mounted) return 0;
    return kinds.reduce((n, k) => n + (this.s.lab.sim.u32(DCF_COUNTS + 4 + 4 * k) >>> 0), 0);
  }
  // S-PLAYSEQ: the card's pictures in the order the play module gives them, {folder, number, index}: with the DCF
  // database its fnode of each index (storage.mjs fnode) that is a picture or a movie (S-MOVPLAY) by its kind, with that
  // index, which the firmware's erase, protect and share take. Else S-CARD's list. drive 1: the second slot's card
  card_list(drive = 0) {
    if (!this.dcf_db()) return this.images;
    if (!this.slot_mounted(drive)) return [];
    const n = this.s.lab.sim.u32(DCF_COUNTS + DCF_COUNTS_SLOT * drive) >>> 0, out = [], kinds = this.s.opts.mutant === 'play-counts-movies' ? PICTURE_KINDS : [...PICTURE_KINDS, MOVIE_TYPE];
    for (let index = 1; index <= n; index++) {
      const p = this.s.storage.fnode(index, 'S-CARD', drive);
      if (p === null) throw new FirmwareError(`S-PLAYSEQ: the DCF database counts ${n} files and has no fnode of index ${index}`);
      if (kinds.includes(p.kind)) out.push({ ...p, index });
    }
    return out;
  }
  // S-PLAYCOMP: the image shown: the lab's record of its capture where the session took it, else its folder and number
  shown() {
    const p = this.play_cur === null ? null : this.play_list[this.play_cur] ?? null;
    return p && (this.record_of(p) ?? p);
  }
  // S-CARD: the lab's record of a picture of play_list, which is the first slot's card's: the second card counts its
  // own numbers and can have a picture of the same one (docs/hle-gaps/4.8.md 4.8.12). A picture saved on both cards has
  // one record, under the first card's
  record_of(p) { return this.images.find((im) => im.drive === 0 && im.folder === p.folder && im.number === p.number); }
  // the records gone(record) names are dropped, and each one's view with the last record of its release: a developed
  // picture in it (Live ND's, a live exposure's, a multiple exposure's) is some 40 MB. Returns how many
  drop_records(gone) {
    const lost = this.images.filter(gone);
    this.images = this.images.filter((im) => !lost.includes(im));
    for (const { release } of lost) if (!this.images.some((im) => im.release === release)) this.views.delete(release);
    return lost.length;
  }
  // Under control camapp 3 the play module erases a picture itself (docs/hle-gaps/4.3.md 4.3.39) and nothing tells the
  // lab: before the next picture, which may take the same number, the records with a developed picture whose file is off
  // the card are dropped. release: the next picture's, whose view is kept
  drop_erased(release) {
    if (this.play_native) this.drop_records((im) => im.release !== release && this.views.get(im.release)?.picture && this.pictures.on_card(im) === false);
  }
  // S-CARD's media status of a slot (slot 0: first slot, CARD_STATUS; slot 1: second slot, CARD_STATUS - 8),
  // as S-MEDIA's change leaves it (media.mjs MEDIA_NOT_PRESENT's evidence; src/fw/facts.mjs mediaStatus)
  card_status(value, slot = 0) {
    const at = cardStatusAddr(CARD_STATUS, slot);
    this.s.lab.sim.write(at, pack('<I', value));
    return at;
  }
  // S-CARD, after a format from the menu (media.mjs S-MDACTRL, S-MDAEND) of the card in the slot of drive: its pictures
  // are gone, the other card's stay
  card_formatted(drive = 0) {
    this.log.push(['card', `formatted${drive ? ', the second card' : ''}: ${this.drop_records((im) => im.drive === drive)} image(s) gone`]);
    if (drive === 0) this.play_none();
  }
  // no image shown and none listed, until the next play start (play_list is the first card's)
  play_none() { this.play_list = []; this.play_cur = null; }
  // S-CARD: a file put on the first card in the place of another (play.mjs card_put; path from the card's root): the
  // record there was of the capture it held
  card_replaced(path) {
    const stem = (p) => /^(?:[A-Z]:)?\/?(.+)\.(?:JPG|ORF)$/i.exec((p ?? '').replaceAll('\\', '/'))?.[1].toUpperCase() ?? null, at = stem(path);
    if (at !== null) this.drop_records((im) => im.drive === 0 && stem(im.file?.path) === at);
  }
  // S-CARD, after an erase all from the menu (media.mjs S-MDACTRL; the DCF edit's ALL_DELETE ran natively): the
  // records of the pictures the database no longer lists are gone (a locked picture stays), and no image is shown
  card_erased(drive = 0) {
    const kept = this.card_list(drive), n = this.drop_records((im) => im.drive === drive && !kept.some((p) => p.folder === im.folder && p.number === im.number));
    this.log.push(['card', `erase all${drive ? ', the second card' : ''}: ${n} image(s) gone, ${kept.length} left on the card`]);
    if (drive === 0) this.play_none();
  }
  // S-PLAYSEQ: one play request finished as the play module would (an asynchronous request through its notify), or
  // the end of the play service
  play_finish(p) {
    const s = this.s, lab = s.lab;
    if (p.show) { this.play_show(); return; }
    if (p.edit) { this.play_edit_apply(p); return; }                                // H-PLAYEDIT
    if (this.playrec.finish(p)) return;                                            // H-PLAYREC
    if (p.end) {
      this.log.push(['play', 'endPlayService']);
      this.play_cur = this.play_index = this.play_calendar = this.movie_play = null; this.play_zoom = NO_ZOOM; this.play_frame = null; this.play_unshown = null;
      s.scene_playview?.(null);                                                     // S-PLAYVIEW
      this.pictures.cells.clear();
      return;
    }
    if (p.calendar) { this.calendar_view(); return; }
    if (p.id === PM.MOVIE_PLAY) { this.movie_start(p); return; }                   // S-MOVPLAY
    if (PM.CONTROLS[p.id] && this.movie_play) { this.movie_control(p); return; }
    if (p.id === PLAY_START) {
      this.play_list = this.card_list();
      this.play_cur = this.play_list.length ? this.play_list.length - 1 : null;
      this.play_pixel = s.panel_pixel();
      lab.call(SYNC_RESPONSE_GET, null, null, null, 2000000);                      // the response block, as its first reader makes it
    }
    if (p.erase) this.play_erase(p);                                              // H-OBJDEL
    if (p.erase && this.native_tra && this.s.opts.mutant !== 'erase-twice') { this.log.push(['play', `request ${p.id} finished by the play component`]); return; }
    if (p.grid && !this.native_tra) this.index_open(p.grid);
    if (p.days) this.calendar_open(p.days);
    if (p.id === PLAY_SINGLE_FRAME) this.play_index = null;
    if (p.id === PI.CLIPS_START) p.data = this.clips_open();
    this.log.push(['play', `request ${p.id} finished`]);
    if (!PLAY_ASYNC.has(p.id)) this.play_miss(p.id);
    if (p.id === PLAY_MOVE) lab.sim.write(MOVE_STATE, pack('<H', 0));             // S-PLAYCOMP: the move completes
    // the result: 4 bytes, but for moveCurrent, whose +12 (the page changed) its callback reads (0x50b6c748), its data
    const result = lab.alloc(p.data ?? new Uint8Array(4), 4), rsb = p.head ? (this.rsb_head ??= lab.alloc(p.head, 4)) : p.rsb;
    if (p.head) lab.sim.write(rsb, p.head);
    const post = PLAY_POSTS.has(p.id) && s.opts.mutant !== PLAY_POSTS.get(p.id) ? PI.CBS_FINISH_DRAW : 0;
    lab.sim.write(SP + 4, pack('<I', post));                                        // the notify's stack argument
    lab.calls(disasm(p.notify), { a0: result, a1: rsb, d0: p.id, d1: post ? PI.NOTIFY_POST : NOTIFY_DONE }, undefined, undefined, 50000000);
    s.settle(`S-PLAYSEQ ${p.id}`);
    if (p.grid || p.page) this.index_view();                                        // S-PLAYVIEW's cells
    if (p.days) this.calendar_view();
    if (p.box) this.play_box = { box: p.box, screen: this.play_view ?? p.box.slice(2) };   // (request 8's box is not always the display's: play_view)
    if (p.id === PLAY_SINGLE_FRAME || p.id === PLAY_MOVE || p.id === PLAY_JUMP || p.id === PLAY_UPDATE || p.zoomed) this.play_show();
  }
  // S-PLAYVIEW again (play.mjs playview_again): the QR code's page (S-QRPAGE), the calendar, the index view or the picture, whichever the GUI shows
  play_redraw() { if (this.qr_page) this.qr_show(); else if (this.play_calendar) this.calendar_view(); else if (this.play_index) this.index_view(); else this.play_show(); }
  // the camera's own Orientation, which turns the pictures (null: no turning). Not inside a run of the firmware's: it is
  // the attitude getter's answer
  play_turn() {
    const s = this.s;
    this.play_pose = s.lab.get(ROTATE_SETTING) === ROTATE_OFF ? null : s.acc?.rotate ? s.acc.rotation().exif : 1;
  }
  // S-PLAYVIEW: the picture shown, from its file (playpic.mjs), in the box of the last request, or the part of it the
  // enlarged view has; one it cannot show is the display's grey and named, in the step's log and the status
  // (play_unshown)
  play_show() {
    if (this.play_cur === null) return;
    const s = this.s, im = this.shown(), z = this.play_zoom;
    this.play_turn();
    const view = this.views.get(im.release) ?? false, p = this.pictures.shown(im, view, this.play_pose);
    const frame = !p.why || view ? p.frame : undefined;   // (a picture without a file and without a scene: nothing)
    im.size ??= p.size;                            // (a picture of another session: getStillInfo's size, its JPEG's)
    this.play_unshown = frame ? null : { path: p.path, why: p.why };
    if (p.why) this.log.push(['playview', `${p.path ?? 'the picture'}: ${p.why}: ${frame ? 'the lab\'s own frame of the capture' : 'nothing'} shown`]);
    this.play_quarters = p.quarters ?? 0;
    const img = this.zoom_image(), part = img && z.mag > 1 ? zoomWindow(this.zoom_view(), img.size, z, this.zoom_limit(z.mag), this.play_nav, this.play_view) : null;
    s.scene_playview?.(frame ? { frame } : false, this.play_box, part);
  }
  // S-PLAYSEQ's enlarged view: the steps a magnification has on each side of the centre, from the module's own table
  zoom_limit(mag) {
    const limit = zoomLimit((at, n) => this.s.lab.sim.read(at, n), fact('play.zoom_steps', ZOOM_STEPS_E143), mag);
    if (limit === null) throw new FirmwareError(`S-PLAYSEQ: the enlarged view at ${mag} times: no row of the module's step table holds it`);
    return limit;
  }
  // the display the enlarged view fills, once a picture is shown: the one in use now (X on E143's native module: 900 x 600,
  // and 800 x 600 of the picture at two times after the switch to the EVF, which sends no startSingleFrame), not the
  // picture's place in the request, which after the index view is INFO's detail view's 474 x 338
  get play_view() {
    if (this.play_place === null || this.s.opts.mutant === 'zoom-picture-place') return this.play_place;
    return this.s.lab.panel_view(this.s.lv?.device ?? this.s.device).size;
  }
  // the display in square pixels: the TGs' are not (I: that their modules reckon with it, as the picture at 1x does)
  zoom_view() { return squareView(this.play_view, this.play_pixel); }
  // the image the enlarged view is of: the one shown, with its size and the display's known, else null (the record
  // then stays as it was, and the GUI enlarges nothing). The size is the picture's as shown: a quarter turn changes its
  // sides (I: E143's module turns the picture before it enlarges it)
  zoom_image() {
    const img = this.shown();
    if (!img?.size || this.play_view === null || img.kind === MOVIE_TYPE) return null;   // (a movie is not enlarged)
    return this.play_quarters & 1 ? { ...img, size: [img.size[1], img.size[0]] } : img;
  }
  // a request that changes the enlarged view (req: its parameters, u16 by offset); true where it did
  zoom_request(id, u16, p = null) {
    const z = this.play_zoom, img = this.zoom_image();
    // (from the whole picture: at the zoom frame's place, where there is a frame)
    const to = (mag) => {
      const from = this.play_frame ?? z;
      this.play_zoom = mag > 1 ? zoomTo(from, this.zoom_limit(from.mag), mag, this.zoom_limit(mag)) : NO_ZOOM;
      this.play_frame = null;
    };
    if (id === PLAY_SINGLE_FRAME) { this.play_place = [u16(20), u16(22)]; this.play_zoom = NO_ZOOM; this.play_frame = null; return false; }
    if (!img) return false;
    if (id === PLAY_ZOOM) {
      // the module's first notification (kind 1) copies its result, 0 (X), into the waiting sender's buffer, which the
      // sender returns: a heap block no one clears, whose old words E122's GUI took for a failure (X)
      const { sim } = this.s.lab, wait = sim.u32(RSB_RESULT) >>> 0;
      if (wait) sim.write(sim.u32(wait + 8) >>> 0, pack('<I', 0));
      if (u16(30)) throw new FirmwareError(`S-PLAYSEQ: zoomImage ${u16(20)} times around the point ${u16(22)},${u16(24)}: how the module turns the view's point into its steps is not read whole (docs/hle-gaps/4.8.md 4.8.48)`);
      to(u16(20));
    } else if (id === PLAY_ZOOM_FAST) to(u16(46));
    else if (id === PLAY_SCROLL) {
      const direction = u16(18) || u16(16), moved = zoomMove(z, this.zoom_limit(z.mag), direction);
      if (direction === SCROLL_FACE) return this.scroll_face(p);
      if (moved === null) throw new FirmwareError(`S-PLAYSEQ: scrollImage ${direction}: not one of the directions read (docs/hle-gaps/4.8.md 4.8.48)`);
      this.play_zoom = moved;
    } else return false;
    this.log.push(['play', `${id === PLAY_SCROLL ? 'scrollImage' : id === PLAY_ZOOM ? 'zoomImage' : 'startFastZoom'}: ${this.play_zoom.mag} times, ${this.play_zoom.pos.join(',')} steps from the centre`]);
    return true;
  }
  // OK in the enlarged view asks for the next face (direction 5). In a picture without a face, as the lab's all are, the
  // module gives its first notification (kind 1) the result API_ERROR_FAIL ("scroll_image err NoFace"), which the
  // transaction returns to the sender, moves nothing and sends no other: the GUI leaves ID_ST_IMAGE_SCROLLING by it (X)
  scroll_face(p) {
    const { sim } = this.s.lab, wait = sim.u32(RSB_RESULT) >>> 0;
    if (wait) sim.write(sim.u32(wait + 8) >>> 0, pack('<I', PI.API_ERROR_FAIL));
    this.play_result = PI.API_ERROR_FAIL;
    this.play_pending.splice(this.play_pending.indexOf(p), 1);
    this.log.push(['play', 'scrollImage 5: no face in the picture']);
    return false;
  }
  // the enlarged view's synchronous requests (p.rsb: the request's object); false: another request
  zoom_answer(p) {
    const { sim } = this.s.lab, id = p.sync, img = this.zoom_image();
    if (!ZOOM_SYNC.has(id)) return false;
    const param = (o, n) => unpack(`<${n}H`, sim.read((sim.u32(p.rsb + SYNC_REQUEST_AT) >>> 0) + 16 + o, 2 * n)), magAt = () => param(30, 1)[0];
    if (id === SYNC_VIEW_AREA) {
      this.play_nav = param(16, 4);
      this.log.push(['play', `setEnlargeViewArea (sync ${id}): the navigator at ${this.play_nav.join(',')}`]);
      return true;
    }
    if (id === SYNC_ZOOM_FAST) {                                                  // drawn once the step has ended
      if (this.zoom_request(PLAY_ZOOM_FAST, magAt)) this.play_pending.push({ show: true });
      return true;
    }
    if (id === SYNC_MOVE_FRAME) return this.move_frame(param(0, 1)[0]);
    const res = sim.u32(SYNC_RESPONSE) >>> 0;
    if (id === SYNC_IS_ENLARGE) sim.write(res, pack('<I', 0));
    else if (!img) return false;
    else if (id === SYNC_ENLARGE_INFO) { sim.write(res, pack('<I', 0)); this.enlarge_record(res, img, 'play'); }
    else {
      // for another magnification than the view's the module gives the frame that would be enlarged, and keeps its
      // place apart from the view's: moveZoomFrame moves it and zoomImage takes it (X on E143's)
      const z = this.play_zoom, from = z.mag > 1 ? z : this.play_frame ?? z, mag = magAt(), limit = this.zoom_limit(mag);
      const frame = mag === from.mag ? from : zoomTo(from, this.zoom_limit(from.mag), mag, limit);
      if (z.mag === 1 && mag > 1) this.play_frame = frame;
      sim.write(res, zoomFrame(this.zoom_view(), img.size, frame, limit, this.play_view));
    }
    return true;
  }
  // moveZoomFrame (sync 343): the frame on the whole picture, one step. False where there is no frame, which leaves the
  // request unanswered: a drag of the enlarged part on the display (370 and 372 around it)
  move_frame(direction) {
    const f = this.play_frame, moved = f && zoomMove(f, this.zoom_limit(f.mag), direction);
    if (!moved) return false;
    this.play_frame = moved;
    this.log.push(['play', `moveZoomFrame: ${moved.mag} times, ${moved.pos.join(',')} steps from the centre`]);
    return true;
  }
  // getEnlargeInfo's record for the image shown, in the component's struct or the module's response, which one
  // converter reads (0x50b6f751)
  enlarge_record(at, img, kind) {
    const z = this.play_zoom, status = fact('play.enlarge_status', ENLARGE_STATUS_E143);
    for (const [o, bytes] of enlargeRecord(this.zoom_view(), img.size, z, this.zoom_limit(z.mag), status)) this.s.lab.sim.write(at + o, bytes);
    this.log.push([kind, `getEnlargeInfo: ${img.size.join('x')}, ${z.mag} times, ${z.pos.join(',')} steps from the centre`]);
  }
  // S-PLAYSEQ: an asynchronous play request at its RSB's execute (rsb; from: the execute's return address): taken to
  // be finished after the step, or refused (playRequestKind) before anything is taken
  play_execute(rsb, from) {
    const sim = this.s.lab.sim, req = sim.u32(rsb + RSB_REQUEST) >>> 0;
    if (!req) return;
    const pb = sim.read(req + 16, 2);
    const p = { rsb, id: sim.u32(req) >>> 0, notify: sim.u32(req + 4) >>> 0, param: pb[0] | (pb[1] << 8) };
    if (ZOOM_REQUESTS.has(p.id)) p.words = sim.read(req, 48);
    const kind = playRequestKind(p.id, this.erase_unnative());
    if (kind?.refuse) throw new FirmwareError(`S-PLAYSEQ: ${kind.refuse} (from ${where(from)})`);
    if (kind?.erase) p.erase = true;
    if (p.id === PLAY_SINGLE_FRAME || p.id === PLAY_UPDATE) p.box = unpack('<4H', sim.read(req + PLAY_BOX, 8));
    if (p.id === PI.CAL_START) {
      const [count] = unpack('<H', sim.read(req + PI.CAL_COUNT_AT, 2));
      if (count > PI.CAL_CELLS) throw new FirmwareError(`S-PLAYSEQ: the calendar's start has ${count} cells, more than its ${PI.CAL_CELLS}`);
      p.days = PI.readCells(sim.read(req + 16, 8 * PI.CAL_CELLS), count);
    }
    if (p.id === PI.INDEX_START || p.id === PI.INDEX_NUMBER) p.grid = PI.readGrid(sim.read(req + 16, PI.GRID_BYTES));
    // the transaction frees the RSB before the lab finishes the request (X). In blocks of the firmware heap's sizes
    // (play.mjs heapPools) an object of another size may take its block by then, the response block at a play start
    // for one (X): the notify gets a copy of the RSB's head as it is here, which is all it reads (up to +252, D)
    if (this.s.lab.heap_pools.length || p.id === PM.MOVIE_PLAY || p.id === MEMO_RECORD || PM.CONTROLS[p.id]) p.head = sim.read(rsb, RSB_HEAD);
    if (p.id === PM.MOVIE_PLAY) p.from = sim.u32(req + PM.POSITION_AT) >>> 0;
    // (camapp 3: the component finishes the request too, within the transaction, and the GUI asks on from there)
    if (this.native_tra && p.grid) this.index_open(p.grid);
    this.play_pending.push(p);
    this.play_exec = p;
    this.play_serve(true);
  }
  // S-PLAYSEQ: a synchronous play request where its id is set (from: the setter's return address; rsb: the sender's object)
  play_sync(id, from, rsb) {
    if (SYNC_ERASE.has(id)) {
      throw new FirmwareError(`S-PLAYSEQ: synchronous play request ${id} (${SYNC_ERASE.get(id)}) from ${where(from)} erases from the card; its component path is not read, and answering it would keep the file (docs/model-survey.md findings 110 and 137)`);
    }
    if (id === SYNC_PLAY_END) this.play_pending.push({ end: true });
    if (id === EDIT_ROTATE) {
      throw new FirmwareError(`H-PLAYEDIT: synchronous play request ${id} (the wizard's Rotate) from ${where(from)}: the file is written with the play module's own handle of the decoded picture, which the lab has only with that module native; not done, the picture keeps its Orientation`);
    }
    this.play_exec = { sync: id, rsb };
  }
  // S-PLAYSEQ: a synchronous request's first parameter, a u16 (SYNC_REQUEST_AT's block)
  sync_param(p) {
    const sim = this.s.lab.sim, q = p.rsb ? sim.u32(p.rsb + SYNC_REQUEST_AT) >>> 0 : 0, b = q ? sim.read(q + SYNC_PARAMS, 2) : null;
    if (!b || sim.u32(q) >>> 0 !== p.sync) throw new FirmwareError(`S-PLAYSEQ: synchronous play request ${p.sync}: no request block of that id at the sender's object`);
    return b[0] | b[1] << 8;
  }
  // H-PLAYEDIT: the wizard's requests on the picture shown (EDIT_SYNC's comment), answered while the transaction runs;
  // the change itself is made after the step (play_edit_apply), as eraseCurrent's is, since it needs FILECLBK's turn
  play_edit(p) {
    const lab = this.s.lab, res = lab.sim.u32(SYNC_RESPONSE) >>> 0, n = this.play_list.length;
    const pic = this.play_cur === null || !this.dcf_db() ? null : this.play_list[this.play_cur] ?? null;
    if (!res) throw new FirmwareError(`H-PLAYEDIT: synchronous play request ${p.sync} before the response block exists`);
    if (p.sync === EDIT_START) this.log.push(['play', `wizard start (sync ${p.sync}), kind ${this.sync_param(p)}`]);
    else if (p.sync === EDIT_CAN_MOVE) lab.sim.write(res + 8, pack('<II', n > 1 ? 1 : 0, 0));
    else if (EDIT_CAN.has(p.sync)) {
      const can = pic && !(p.sync === EDIT_CAN_SHARE && pic.kind === MOVIE_TYPE) ? 1 : 0;   // (460: a picture of the file types 1, 3 and 5)
      lab.sim.write(res, pack('<I', can));
      this.log.push(['play', `${EDIT_CAN.get(p.sync)} (sync ${p.sync}): ${can}`]);
    } else {
      const kind = this.sync_param(p), lock = p.sync === EDIT_PROTECT;
      if (kind > 2) throw new FirmwareError(`H-PLAYEDIT: synchronous play request ${p.sync}: kind ${kind}, not 0 to 2`);
      if (!pic) { lab.sim.write(res, pack('<II', 0, 0)); return; }
      const on = kind === 1 || (kind === 0 && !(lock ? pic.attr & ATTR_PROTECT : this.shared(pic)));
      lab.sim.write(res, lock ? pack('<II', on ? 1 : 0, on ? 1 : 0) : pack('<I', 1));
      if (lock) pic.attr = on ? pic.attr | ATTR_PROTECT : pic.attr & ~ATTR_PROTECT;
      this.play_pending.push({ edit: lock ? 'protect' : 'share', pic, on });
    }
  }
  // whether a picture is in the share order: its fnode's flags (+86), as the API's Get_ShareObject reads them: bits 12
  // and 13 with a state for each image size (E143 0x50400d33), else bit 8 (E130 0x502db20f), D
  shared(pic) {
    const b = this.s.lab.sim.read(pic.fnode + 86, 2);
    return ((b[0] | b[1] << 8) & (editFacts().share_size === null ? 0x100 : 0x3000)) !== 0;
  }
  // H-PLAYEDIT: the change by the picture file API's own call, made from the lab's task as the component's thread makes
  // it, and read back from the DCF database
  play_edit_apply({ edit, pic, on }) {
    const lab = this.s.lab, st = this.s.storage, f = editFacts(), index = pic.index;
    const name = `${pic.folder}-${String(pic.number).padStart(4, '0')}`;
    if (edit === 'protect') {
      const { status, ms } = st.api_request(() => lab.call(f.lock, { d0: ERASE_DRIVE, d1: index, a0: on ? 1 : 0 }, null, null, 20000000).d0 >>> 0,
        `${on ? 'lock' : 'unlock'} of ${name}`, 'H-PLAYEDIT');
      const attr = st.fnode(index, 'H-PLAYEDIT')?.attr;
      if (status !== 0 || attr === undefined || !!(attr & ATTR_PROTECT) !== on) throw new FirmwareError(`H-PLAYEDIT: the ${on ? 'lock' : 'unlock'} of ${name} (index ${index}): FILECLBK's status 0x${status.toString(16)}, the attribute then ${attr}`);
      pic.attr = attr;
      this.log.push(['edit', `${name} (index ${index}) ${on ? 'protected' : 'unprotected'} by the API's lock in ${ms} ms`]);
    } else {
      const size = f.share_size === null ? null : lab.get(f.share_size), state = !on ? 0 : size === null ? 1 : SHARE_BY_SIZE[size];
      if (state === undefined) throw new FirmwareError(`H-PLAYEDIT: the share order's image size (setting ${f.share_size}) is ${size}, not 0 to 2`);
      const rc = lab.call(f.share_set, { d0: ERASE_DRIVE, d1: index, a0: state }, null, null, 20000000).d0 & 0xFFFF;
      this.s.settle(`H-PLAYEDIT share order of ${name}`);
      const now = lab.call(f.share_get, { d0: ERASE_DRIVE, d1: index }, null, null, 2000000).d0 & 0xFFFF;
      // (the state read back may be another size's: 0x101 for a picture without the flag the 0x201 and 0x301 need, bit 1 of
      // the same flags, E143 0x50400d53, D)
      if (rc !== 0 || (now !== 0) !== on) throw new FirmwareError(`H-PLAYEDIT: the share order of ${name} (index ${index}): the API answered ${rc}, the state then 0x${now.toString(16)}, 0x${state.toString(16)} asked`);
      this.log.push(['edit', `${name} (index ${index}) share order 0x${state.toString(16)} by the API's share state change, 0x${now.toString(16)} read back`]);
    }
    this.edited += 1;
  }
  // H-OBJDEL: whether eraseCurrent runs natively: the build's erase calls read (fact 'erase') and the pictures in the
  // firmware's DCF database (dcf_db), whose index the calls take; erase_unnative: why not, or null
  erase_native() { return this.erase_unnative() === null; }
  erase_unnative() {
    if (eraseFacts() === null) return `the rule reads no picture file API's erase calls in ${MODEL}'s build (docs/model-survey.md finding 140)`;
    if (!this.dcf_db()) return `${MODEL}'s DCF database learns of the lab's pictures only at a mount, so its index is not the picture's (finding 140)`;
    return null;
  }
  erase_facts() { return eraseFacts(); }
  // H-OBJDEL under control camapp 3 with S-PLAYSEQ (docs/model-survey.md finding 216): the transaction reaches the
  // firmware's play component, which makes the object delete before the lab finishes the request (E122's call
  // 0x508c094b of 0x502d722e, D, X; so on E144, E130 and E137 too, whose Delete opens the dialog on No Picture, X), and
  // finishes the request by itself. A second delete by the same index would erase the next picture (X), or meet none
  // (status 0x5702, E122 0x5056535d). True where the picture shown is gone; another one gone stops
  erased_by_component(pic, name) {
    const left = this.card_list();
    const gone = this.play_list.filter((p) => !left.some((q) => q.folder === p.folder && q.number === p.number));
    if (gone.length > 1 || (gone.length === 1 && gone[0] !== pic)) throw new FirmwareError(`H-OBJDEL: the play component erased ${gone.map((p) => `${p.folder}-${String(p.number).padStart(4, '0')}`).join(', ')}, and ${name} is shown`);
    return gone.length === 1;
  }
  // S-PLAYSEQ's eraseCurrent with H-OBJDEL (ERASE_REQUESTS' comment has the component's path): the picture shown is
  // erased by the firmware's own calls in the component's order, each made from the lab's task as the component's
  // thread makes them. The attribute first: a protected picture is refused (the component answers 0xf000003a there;
  // how that reaches the GUI is not read, and E143's GUI asks isProtect before it sends the request). Then the
  // picture file API's object delete for the picture's index, the whole object: it posts FILECLBK the DCF edit's
  // object delete, which runs natively and replies to the API's queue, where the application's event task takes the
  // reply. The reply's status is FILECLBK's (0: erased); any other stops the session (the component's error path is
  // not read). Then, as the component after the reply (0x50bc09e6): the pictures are the database's again, and the
  // image shown keeps its index, or takes the last where it was past the count; none left: no image
  play_erase(p) {
    const s = this.s, lab = s.lab, st = s.storage, f = eraseFacts();
    if (this.play_cur === null || !this.play_list.length) throw new FirmwareError(`S-PLAYSEQ: play request ${p.id} (${ERASE_REQUESTS.get(p.id)}) with no picture shown`);
    const pic = this.play_list[this.play_cur], index = pic.index, n0 = this.play_list.length;
    const name = `${pic.folder}-${String(pic.number).padStart(4, '0')}`;
    const twice = this.s.opts.mutant === 'erase-twice', own = this.native_tra && !twice && this.erased_by_component(pic, name);
    const attr = own ? 0 : lab.call(f.attribute, { d0: ERASE_DRIVE, d1: index }, null, null, 2000000).d0 & 0xFF;
    if (attr & ATTR_PROTECT) {
      throw new FirmwareError(`S-PLAYSEQ: play request ${p.id} (${ERASE_REQUESTS.get(p.id)}) for the protected picture ${name} (attribute 0x${attr.toString(16)}): the component answers 0x${ERASE_PROTECTED.toString(16)} and erases nothing, which the lab does not deliver (docs/model-survey.md finding 139)`);
    }
    if (this.native_tra && !own && !twice) throw new FirmwareError(`H-OBJDEL: ${name} (index ${index}) is still on the card after the play component had play request ${p.id}: under control camapp 3 the erase is its own`);
    const { status, ms } = own ? { status: 0, ms: 0 } : st.api_request(() => lab.call(f.object_delete, { d0: ERASE_DRIVE, d1: index, a0: 0 }, null, null, 20000000).d0 >>> 0,
      `object delete of ${name}`, 'H-OBJDEL');
    if (status !== 0) throw new FirmwareError(`H-OBJDEL: the object delete of ${name} (index ${index}): FILECLBK's status 0x${status.toString(16)}; the component's error path is not read`);
    this.drop_records((im) => im === this.record_of(pic));
    this.play_list = this.card_list();
    const n = this.play_list.length;
    if (n !== n0 - 1) throw new FirmwareError(`H-OBJDEL: the DCF database has ${n} pictures after the object delete of ${name}, ${n0} before`);
    this.play_cur = n ? Math.min(this.play_cur, n - 1) : null;
    // S-PLAYVIEW: with none left the plane no longer holds the erased picture's frame, as at a play start with none (I)
    if (this.play_cur === null) { this.play_unshown = null; s.scene_playview?.(null); }
    this.erased += 1;
    this.log.push(['erase', `${name} (index ${index}, one of ${n0} pictures) erased by ${own ? 'the play component' : `the object delete in ${ms} ms`}: ${n} left, ${this.play_cur === null ? 'no image' : `image ${this.play_cur + 1}`} shown`]);
  }
  // S-PLAYSEQ: the play module's answer to a request while the transaction runs (in S-TRAACK's exec): a synchronous
  // request's response (the PlyComSyncRsb response block, *SYNC_RESPONSE), an asynchronous one's first notification
  // (kind 1: its data copied into the waiting result's buffer, *(*RSB_RESULT + 8), 0x50ad3d95), written as the notify
  // would write them. canMoveCurrent (sync 344, direction u16 at +0 of its parameters): +8 1 (it can: the images
  // wrap around, I), +16 0 (no page change); moveCurrent (9, direction u16 at +16 of the request: 3 left, 4 right):
  // the move result at +4 of the data (MOVE_RESULT, I), and the image shown moves. getNumber (sync 5), which
  // OlyHfwOpePlyCom::getNumber sends where it asks no play component (E143 with its mode word at 3, the E118 family
  // always, D; the addresses in docs/model-survey.md finding 52): +4 the image's index, +8 its file number, +10 its
  // folder (u16), as both read them back (D); the index counts from 1 as the component's getNumber does (I).
  // getStillInfo (sync 3), which PlyCom sends where it asks no component as getNumber: still_record. getHistogram (sync
  // 7): play_histogram; unanswered, the GUI drew whatever the last answer left in the block as bars (X: the E118
  // family's INFO after getNumber's index at +4).
  play_answer(p) {
    const misses = this.play_unanswered[p.sync];
    this.play_answers(p);
    this.play_serve(this.play_unanswered[p.sync] === misses);
  }
  play_answers(p) {
    const lab = this.s.lab, n = this.play_list.length;
    if (p.sync !== undefined && p.sync !== SYNC_PLAY_END) this.response_block();
    if (this.index_answer(p) || this.calendar_answer(p)) return;
    if (p.sync === undefined ? p.words && (p.zoomed = this.zoom_request(p.id, (o) => p.words[o] | p.words[o + 1] << 8, p)) : this.zoom_answer(p)) return;
    if (EDIT_SYNC.has(p.sync)) { this.play_edit(p); return; }                      // H-PLAYEDIT
    if (this.playrec.answer(p)) return;                                            // H-PLAYREC
    if (p.sync === SYNC_GET_NUMBER) {
      const res = lab.sim.u32(SYNC_RESPONSE) >>> 0, img = this.shown();
      if (!res) throw new FirmwareError('S-PLAYSEQ: getNumber before the response block exists');
      lab.sim.write(res + 4, pack('<IHH', img ? this.play_cur + 1 : 0, img ? img.number : 0, img ? img.folder : 0));
      this.log.push(['play', `getNumber: ${img ? `image ${this.play_cur + 1}, ${img.folder}-${String(img.number).padStart(4, '0')}` : 'no image'}`]);
    } else if (p.sync === SYNC_STILL_INFO) {
      const res = lab.sim.u32(SYNC_RESPONSE) >>> 0, img = this.shown();
      if (!res) throw new FirmwareError('S-PLAYSEQ: getStillInfo before the response block exists');
      if (this.s.opts.mutant !== 'still-leftover') lab.sim.write(res, new Uint8Array(STILL_BYTES));
      this.still_record(res, img, 'play');
    } else if (p.sync === SYNC_HISTOGRAM) {
      this.play_histogram(p.rsb);
    } else if (p.sync === SYNC_IMAGE_TYPE) {
      const res = lab.sim.u32(SYNC_RESPONSE) >>> 0, img = this.shown();
      if (!res) throw new FirmwareError('S-PLAYSEQ: getImageType before the response block exists');
      lab.sim.write(res, pack('<H', imageType(img)));
      this.log.push(['play', `getImageType: ${img ? imageType(img) : 'no image, 0'}`]);
    } else if (p.sync === PM.SYNC_MOVIE_INFO) {                                      // S-MOVPLAY
      this.movie_info();
    } else if (p.sync === PM.SYNC_MOVIE_END) {                                       // after the end, or MENU in a movie; no answer
      this.log.push(['play', `the movie operation's end (sync ${p.sync})${this.movie_play ? `: ${this.movie_play.path} stopped after ${this.movie_pictures} pictures` : ''}`]);
      if (this.movie_play) this.movie_hush(this.movie_play);
      this.movie_play = null;
    } else if (p.sync === PM.SYNC_VOLUME && this.movie_play?.player.m.sound?.runs) {   // setVolume of a sound that plays: no
      // answer. In the single view, or with a movie whose sound is not played, it is one the lab does nothing for (below)
      this.movie_volume(lab.sim.u32((lab.sim.u32(p.rsb + SYNC_REQUEST_AT) >>> 0) + SYNC_PARAMS) >>> 0);
    } else if (this.movie_play && (p.sync === PM.SYNC_MOVIE_PAUSE || p.sync === PM.SYNC_MOVIE_STOP)) {   // forceStopMovie
      this.log.push(['play', `forceStopMovie (sync ${p.sync}): ${this.movie_play.path}`]);
      this.movie_hush(this.movie_play);
      if (p.sync === PM.SYNC_MOVIE_STOP) this.movie_play = null; else this.movie_play.player.mode = 'pause';
    } else if (p.id === PM.MOVIE_PLAY || (PM.CONTROLS[p.id] && this.movie_play)) {   // the waiting sender's result: 0, as zoomImage's,
      const wait = lab.sim.u32(RSB_RESULT) >>> 0, error = PM.CONTROLS[p.id] ? this.movie_play.player.refused(p.id) : 0;
      if (wait) lab.sim.write(lab.sim.u32(wait + 8) >>> 0, pack('<I', error));
      if (error) {                                                                   // or a step's error, and nothing follows (X)
        this.play_pending.splice(this.play_pending.indexOf(p), 1);
        this.log.push(['play', `${PM.CONTROLS[p.id].name} (${p.id}): no picture there: ${h8(error)}`]);
      }
    } else if (p.sync === PI.SYNC_CLIPS_COUNT) {                                     // getShortMovieAlbumNum
      const res = lab.sim.u32(SYNC_RESPONSE) >>> 0, albums = this.albums();
      if (!res) throw new FirmwareError('S-PLAYSEQ: getShortMovieAlbumNum before the response block exists');
      lab.sim.write(res, pack('<H', albums));
      this.log.push(['play', `getShortMovieAlbumNum: ${albums}`]);
    } else if (p.sync === PI.SYNC_CLIPS_END) {                                       // endShortMovieView: no data
      this.log.push(['play', 'endShortMovieView']);
    } else if (SYNC_ZERO.has(p.sync)) {
      const res = lab.sim.u32(SYNC_RESPONSE) >>> 0;
      if (!res) throw new FirmwareError(`S-PLAYSEQ: ${SYNC_ZERO.get(p.sync)} before the response block exists`);
      // isProtect: the attribute of the picture shown, bit 0, as S-PLAYCOMP's isProtect answers it (finding 155)
      const v = p.sync === SYNC_IS_PROTECT && this.play_cur !== null ? (this.play_list[this.play_cur]?.attr ?? 0) & ATTR_PROTECT : 0;
      lab.sim.write(res, pack('<I', v));
      this.log.push(['play', `${SYNC_ZERO.get(p.sync)} (sync ${p.sync}): ${v}`]);
    } else if (p.sync === SYNC_CAN_MOVE) {
      const res = lab.sim.u32(SYNC_RESPONSE) >>> 0;
      if (!res) throw new FirmwareError('S-PLAYSEQ: canMoveCurrent before the response block exists');
      lab.sim.write(res + 8, pack('<III', n > 1 ? 1 : 0, 0, 0));
    } else if (p.sync === SYNC_CAN_JUMP) {
      this.play_can_jump(p);
    } else if (p.id === PLAY_JUMP && this.play_cur !== null && n) {
      this.play_jump(p);
    } else if (p.id === PLAY_MOVE && this.play_cur !== null && n) {
      const step = p.param === MOVE_RIGHT ? 1 : p.param === MOVE_LEFT ? -1 : 0;
      this.play_cur = (this.play_cur + step + n) % n;
      const wait = lab.sim.u32(RSB_RESULT) >>> 0;
      if (wait) lab.sim.write((lab.sim.u32(wait + 8) >>> 0) + 4, pack('<I', MOVE_RESULT));
      this.log.push(['play', `moveCurrent ${p.param}: image ${this.play_cur + 1} of ${n}`]);
    } else if (p.sync !== undefined && p.sync !== SYNC_PLAY_END) {                 // its response left as it is
      this.log.push(['play', `sync request ${p.sync}: not answered`]);
      this.play_miss(p.sync);
    }
  }
  // A synchronous request's response block, made where there is none: some senders free it after their wait
  // (setEnlargeViewArea's among them, by its object's destructor), and the notify makes it again by its getter before
  // it copies the answer (D on E133, docs/hle-gaps/4.8.md 4.8.52); so it is on a card without a picture, where
  // the GUI starts no play service, whose finish makes the first one (X, E145: DOWN on No Picture asks
  // getSelectPicNumber). endPlayService has no answer. The transaction's thread waits here, so the call has a stack of
  // its own
  response_block() {
    const { lab } = this.s, { depth } = lab;
    if (lab.sim.u32(SYNC_RESPONSE)) return;
    if (depth >= TASK_STACKS.length) throw new FirmwareError('S-PLAYSEQ: no free stack to make the response block on');
    lab.call(SYNC_RESPONSE_GET, null, null, null, 2000000, null, [TASK_CALLERS[depth], TASK_STACKS[depth]]);
  }
  // S-MOVPLAY (playmovie.mjs has the requests and the layouts): the record of the movie shown, from its file
  movie_info() {
    const lab = this.s.lab, res = lab.sim.u32(SYNC_RESPONSE) >>> 0, img = this.shown(), m = img?.kind === MOVIE_TYPE ? this.pictures.movie(img) : null;
    if (!res) throw new FirmwareError('S-MOVPLAY: getMovieInfo before the response block exists');
    this.movie_record ??= ruleOf(lab.image, 'movieInfoLayout', () => movieInfoLayout(lab.image));
    const record = m?.movie ? PM.movieRecord(m.movie, m.bytes.length, this.movie_record) : new Uint8Array(PM.RECORD_BYTES);
    lab.sim.write(res, record);
    this.log.push(['play', `getMovieInfo: ${!m ? 'no movie' : m.why ? `${m.path}: ${m.why}` : `${m.path}, ${m.movie.size.join('x')}, ${m.movie.frames} pictures, ${m.movie.seconds.toFixed(1)} s`}`]);
  }
  // PlyMov::play (101): the movie shown, from its first picture; what it shows and says as its time comes is movie_run's
  movie_start(p) {
    const lab = this.s.lab, img = this.shown();
    if (img?.kind !== MOVIE_TYPE) throw new FirmwareError(`S-MOVPLAY: PlyMov::play (${p.id}) with ${img ? `${img.path ?? 'a picture'}, no movie,` : 'no image'} shown`);
    if (p.from) throw new FirmwareError(`S-MOVPLAY: PlyMov::play (${p.id}) from the position ${p.from}: only a play from the start is modelled (docs/model-survey.md finding 206)`);
    const m = this.pictures.movie(img);
    if (m.why) throw new FirmwareError(`S-MOVPLAY: ${m.path}: ${m.why}: not a movie the lab plays`);
    this.movie_play = { player: new PM.MoviePlayer(m.bytes, m.movie, { byte: (this.movie_record ??= ruleOf(lab.image, 'movieInfoLayout', () => movieInfoLayout(lab.image))).byte }), path: m.path, notify: p.notify, id: p.id, rsb: lab.alloc(p.head, 4) };
    const { sound } = m.movie, heard = !sound ? '' : sound.runs ? `, the sound ${sound.channels} x ${8 * sound.bytes} bits at ${sound.rate} Hz` : `, ${sound.why}: not played`;
    this.log.push(['play', `play ${m.path}: ${m.movie.frames} pictures of ${m.movie.size.join('x')} at ${m.movie.scale}/${m.movie.delta}${heard} (S-MOVPLAY)`]);
    if (sound?.runs) this.movie_volume(lab.get(PM.MOVIE_VOLUME));
    this.movie_run();
  }
  // a request on the movie that plays or stands (playmovie.mjs CONTROLS): its own notify ends it, kind 2
  movie_control(p) {
    const v = this.movie_play, lab = this.s.lab;
    this.log.push(['play', `${PM.CONTROLS[p.id].name} (${p.id})${p.param ? `, speed ${p.param}` : ''}: picture ${v.player.shown}`]);
    this.movie_steps(v, (now) => v.player.control(p.id, p.param, now), p);
    this.movie_run();
    if (this.movie_play === v) this.log.push(['play', `${v.player.mode} at picture ${v.player.shown}`]);
  }
  // setVolume in a movie whose sound plays, and at its start the volume's setting: the sound's gain from there on, against
  // the one at the most (A-MOVSOUND: the DAC's and the speaker amplifier's codes of the body's own driver settings)
  movie_volume(volume) {
    const v = this.movie_play;
    if (volume > PM.VOLUME_MOST) throw new FirmwareError(`S-MOVPLAY: a volume of ${volume}, more than ${PM.VOLUME_MOST}`);
    this.movie_hush(v);
    v.volume = { volume, gain: null };
    this.log.push(['play', `the movie's volume ${volume}`]);
  }
  // before the volume or the play goes: the sound up to now
  movie_hush(v) { if (v.volume?.gain != null) for (const { sound } of v.player.hear(this.s.lab.lab_time(), true)) this.movie_sound(v, sound); }
  // the gain of the volume in force, read where the lab may call the firmware
  movie_gain(v) {
    if (v.volume.gain !== null) return v.volume.gain;
    const lab = this.s.lab, read = (id, row) => { const c = lab.call(SETTINGS_READ, { d0: id, d1: row, a0: 0 }, null, null, 2000000).d0 & 0xFF; this.s.settle('S-MOVPLAY'); return c; };
    const row = Math.floor(v.volume.volume / 10), dac = read(MOVIE_LEVELS[0].id, row);
    v.volume.gain = dac === 0 ? 0 : 10 ** (MOVIE_LEVELS.reduce((db, { id, step }) => db + step * (read(id, row) - read(id, PM.VOLUME_MOST / 10)), 0) / 20);
    return v.volume.gain;
  }
  // ... at each tick: what is due
  movie_run() { const v = this.movie_play; if (v) this.movie_steps(v, (now) => v.player.run(now)); }
  // The player's steps: the last of the pictures on the live view's plane, the sound to the host, and the states through play's
  // notify, kind 3 and at the end kind 2, or kind 2 of the request p that they answer
  movie_steps(v, run, p = null) {
    const s = this.s, lab = s.lab;
    let steps, show = null;
    try { steps = run(lab.lab_time()); } catch (e) {
      if (!(e instanceof PM.MovieError)) throw e;
      throw new FirmwareError(`S-MOVPLAY: ${v.path}: ${e.message}`);
    }
    this.movie_pictures = v.player.shown;
    for (const step of steps) if (step.show) show = step.show;
    if (show) s.scene_playview?.({ frame: show });
    for (const { sound } of steps) if (sound) this.movie_sound(v, sound);
    for (const step of steps) {
      if (!step.state || this.movie_play !== v) continue;                          // (the service's end in a notify's settle)
      if (step.end) { this.movie_play = null; this.movies_played += 1; this.log.push(['play', `${v.path}: played to its end, ${v.player.shown} pictures`]); }
      const to = step.own ? { notify: p.notify, id: p.id, rsb: this.rsb_head ??= lab.alloc(p.head, 4) } : v;
      if (step.own) lab.sim.write(to.rsb, p.head);
      v.state ??= lab.alloc(step.state, 4); lab.sim.write(v.state, step.state);
      lab.sim.write(SP + 4, pack('<I', step.cbs));                                 // the notify's stack argument
      lab.calls(disasm(to.notify), { a0: v.state, a1: to.rsb, d0: to.id, d1: step.end || step.own ? NOTIFY_DONE : PI.NOTIFY_POST }, undefined, undefined, 50000000);
      s.settle(`S-MOVPLAY ${step.cbs}`);
      this.pump();
    }
  }
  // the samples whose time has come, at the volume in force, to the host's sound where it plays any
  movie_sound(v, sound) {
    const out = this.s.audio, { rate, channels } = v.player.m.sound, gain = this.movie_gain(v), most = rate * AUDIO_MAX_S;
    this.movie_heard += sound.count;
    if (!out) return;
    for (let k = 0; k < sound.count; k += most) {
      const count = Math.min(most, sound.count - k);
      out.emit({ t_lab_ns: sound.t + Math.round(k * 1e9 / rate), rate, channels, samples: v.player.samples({ from: sound.from + k, count }, gain), source: 'S-MOVPLAY' });
    }
  }
  play_miss(what) { this.play_unanswered[what] = (this.play_unanswered[what] ?? 0) + 1; }
  // the first request or wrapper after a send is what it carried; one met later in its work, with no send of its own,
  // changes nothing
  play_serve(ok) { const n = this.s.lab.rpc_log.length; if (this.play_served && !this.play_served.has(n)) this.play_served.set(n, ok); }
  // My Clips (playindex.mjs CLIPS_START): the card's albums, and the view's result, the module's own on a card with none.
  // With an album the module would draw the view and answer its requests, which the lab does not model: refused
  albums() { return this.s.storage?.albums() ?? 0; }
  clips_open() {
    const n = this.albums();
    if (n) throw new FirmwareError(`S-PLAYSEQ: startShortMovieView (${PI.CLIPS_START}) with ${n} short-movie album(s) in the cards' ${PI.ALBUM_FILE}: the view of an album is not modelled (docs/hle-gaps/4.8.md 4.8.52)`);
    return pack('<I', PI.API_ERROR_FAIL);
  }
  // S-PLAYSEQ's index view (playindex.mjs has the requests' layouts, D, and the page's moves, X): the page opened with
  // the grid of the GUI's request, at the image shown
  index_open(grid) {
    const n = this.play_list.length;
    this.play_index = new PI.IndexPage(grid);
    if (this.play_cur !== null) this.play_index.open(n, this.play_cur);
    this.log.push(['play', `index view: ${grid.rows} x ${grid.cols} cells, image ${this.play_cur === null ? '-' : this.play_cur + 1} of ${n}, the page from ${this.play_index.first + 1}`]);
  }
  // The view's requests answered as the module answers them: canMoveCurrent (335), moveCurrent (31: its data in the
  // waiting result, as play_answer's 9), moveCurrentDirect (374), getCurrentInfo (28), getIndexInfo (386). True where it
  // answered. Throws on a move the module was not seen to make (one 335 refuses; a touch on a cell with no picture)
  index_answer(p) {
    const id = p.sync ?? p.id, ix = this.play_index, n = this.play_list.length;
    if (!(p.sync !== undefined ? [PI.SYNC_CURRENT, PI.SYNC_CAN, PI.SYNC_DIRECT, PI.SYNC_INFO] : [PI.INDEX_MOVE]).includes(id) || ix === null || this.play_cur === null) return false;
    const sim = this.s.lab.sim, u32 = (a) => sim.u32(a) >>> 0, res = u32(SYNC_RESPONSE), at = ix.position(this.play_cur);
    if (p.sync !== undefined && !res) throw new FirmwareError(`S-PLAYSEQ: the index view's request ${id} before the response block exists`);
    const param = p.sync === undefined ? p.param : u32(u32(p.rsb + SYNC_REQUEST_AT) + 16) & 0xFFFF;   // u16
    if (id === PI.SYNC_CURRENT) sim.write(res + 8, pack('<IIHH', 1, 1, at, at));
    else if (id === PI.SYNC_INFO) sim.write(res, PI.indexInfo(ix, ix.images(n).map((i, k) => this.index_cell(i, ix.cells[k])), indexRecord()));
    else if (id === PI.SYNC_DIRECT) {
      const to = ix.at(n, param);
      if (to === null) throw new FirmwareError(`S-PLAYSEQ: moveCurrentDirect to the index view's position ${param}, which holds no picture (${n} pictures, the page from ${ix.first + 1})`);
      this.play_cur = to;
      sim.write(res, pack('<I', 0));
    } else {
      const to = ix.move(n, this.play_cur, param), paged = to !== null && to.first !== ix.first ? 1 : 0;
      if (id === PI.SYNC_CAN) { sim.write(res + 8, pack('<II', to ? 1 : 0, paged)); return true; }
      if (to === null) throw new FirmwareError(`S-PLAYSEQ: the index view's moveCurrent ${param} from image ${this.play_cur + 1} of ${n}, which canMoveCurrent refuses`);
      this.play_cur = to.image; ix.first = to.first; p.page = paged === 1;
      p.data = pack('<IHHII', 0, ix.position(to.image), 0, MOVE_RESULT, paged);
      const wait = u32(RSB_RESULT);
      if (wait) sim.write(u32(wait + 8), p.data);
      this.log.push(['play', `index view: moveCurrent ${param}: image ${to.image + 1} of ${n}, position ${ix.position(to.image)}${paged ? `, the page from ${ix.first + 1}` : ''}`]);
    }
    return true;
  }
  // The calendar (playindex.mjs CalendarPage): opened at the image shown, by the dates of the pictures' files (their
  // directory entries'; S-CARD's clock without the DCF database). The end with a day chosen (410 with 1) shows its first
  // picture, which the GUI's next view request starts at (X)
  calendar_open(cells) {
    const dates = this.play_list.map((p) => p.date ?? p.clock?.date.slice(0, 3) ?? null);
    if (!dates.some(PI.realDay)) throw new FirmwareError(`S-PLAYSEQ: the calendar over ${dates.length} pictures none of whose files has a date in its directory entry: what the play module shows then is not read`);
    this.play_calendar = Object.assign(new PI.CalendarPage(dates, this.play_cur ?? 0), { cells });
    this.log.push(['play', `calendar: ${cells.length} cells, ${this.play_calendar.date(this.play_calendar.position).join('-')}`]);
  }
  calendar_answer({ sync: id, rsb }) {
    const cal = this.play_calendar;
    if (cal === null || ![PI.SYNC_CAL_RANGE, PI.SYNC_CAL_CURSOR, PI.SYNC_CAL_PRESENCE, PI.SYNC_CAL_MOVE, PI.SYNC_CAL_END].includes(id)) return false;
    const sim = this.s.lab.sim, u32 = (a) => sim.u32(a) >>> 0, res = u32(SYNC_RESPONSE), prm = u32(rsb + SYNC_REQUEST_AT) + 16;
    if (!res) throw new FirmwareError(`S-PLAYSEQ: the calendar's request ${id} before the response block exists`);
    const u16 = (at) => u32(prm + at) & 0xFFFF, day = ([y, m, d]) => pack('<HBB', y, m, d);
    if (id === PI.SYNC_CAL_RANGE) {
      sim.write(res + 8, day(cal.date(cal.start))); sim.write(res + 16, day(cal.date(0)));
      sim.write(res + 20, pack('<HH', cal.start, cal.end));
    } else if (id === PI.SYNC_CAL_CURSOR) sim.write(res + 24, pack('<H', cal.position));
    else if (id === PI.SYNC_CAL_PRESENCE) sim.write(res + 28, pack('<I', cal.image(u16(PI.CAL.presence)) === null ? 0 : 1));
    else if (id === PI.SYNC_CAL_MOVE) {
      const turned = cal.move(u16(PI.CAL.control), u16(PI.CAL.position));
      sim.write(res + 26, pack('<H', cal.position)); sim.write(res + 32, pack('<I', turned ? 1 : 0));
      if (turned) this.play_pending.push({ calendar: true });
      this.log.push(['play', `calendar: moveCursor ${u16(PI.CAL.control)}: ${cal.date(cal.position).join('-')}`]);
    } else {
      const to = u16(0) === 1 ? cal.image(cal.position) : null;
      if (u16(0) === 1 && to === null) throw new FirmwareError(`S-PLAYSEQ: the calendar's end chooses ${cal.date(cal.position).join('-')}, a day with no picture`);
      if (to !== null) this.play_cur = to;
      this.play_calendar = null;
      this.log.push(['play', `calendar: end${to === null ? '' : `, image ${to + 1} of ${this.play_list.length}`}`]);
    }
    return true;
  }
  // S-PLAYVIEW's calendar: in each day's cell its first picture (I: which of a day's pictures the module draws)
  calendar_view() {
    const cal = this.play_calendar;
    if (!cal) return;
    this.play_turn();
    this.s.scene_playindex?.(cal.cells.map((c, k) => ({ ...c, ...this.index_cell(cal.image(k), c) })).filter((c) => c.size));
  }
  // the picture of a cell (its index in play_list; null: none) as getIndexInfo gives it, its type, attribute and size, and
  // its frame for the cell, from its file as play_show's
  index_cell(i, { w, h }) {
    if (i === null) return null;
    const p = this.play_list[i], im = this.record_of(p) ?? p;
    const cell = this.pictures.cell(im, this.views.get(im.release) ?? false, this.play_pose, [w, h], this.play_pixel);
    im.size ??= cell.size;
    return { type: imageType(im), protect: (p.attr ?? 0) & ATTR_PROTECT, size: im.size ?? [0, 0], frame: cell.frame, why: cell.why };
  }
  // S-PLAYVIEW's index view: the page's pictures in the cells of the GUI's own request (play.mjs scene_playindex)
  index_view() {
    const ix = this.play_index;
    if (!ix) return;
    this.play_turn();
    this.s.scene_playindex?.(ix.images(this.play_list.length).map((i, k) => ({ ...ix.cells[k], ...this.index_cell(i, ix.cells[k]) })).filter((c) => c.size));
  }
  // S-PLAYSEQ: canMoveNFrameJump and moveNFrameJump (PLAY_JUMP's comment), as the component works them out
  play_can_jump(p) {
    const lab = this.s.lab, res = lab.sim.u32(SYNC_RESPONSE) >>> 0, n = this.play_list.length, dir = this.sync_param(p);
    if (!res) throw new FirmwareError('S-PLAYSEQ: canMoveNFrameJump before the response block exists');
    if (dir !== JUMP_ON && dir !== JUMP_BACK) throw new FirmwareError(`S-PLAYSEQ: canMoveNFrameJump with the direction ${dir}, neither 1 nor 2`);
    const at = (this.play_cur ?? -1) + 1, single = n > 1 && (dir === JUMP_ON ? at >= n - 1 : at <= 2);
    lab.sim.write(res, pack('<I', n > 1 ? 0 : JUMP_NONE));
    lab.sim.write(res + JUMP_FLAG, pack('<I', single ? 1 : 0));
    this.log.push(['play', `canMoveNFrameJump ${dir}: ${n > 1 ? `image ${at} of ${n}, ${single ? 'a single move' : 'a jump'}` : 'fewer than two images'}`]);
  }
  play_jump(p) {
    const lab = this.s.lab, n = this.play_list.length, at = this.play_cur + 1;
    if (p.param !== JUMP_ON && p.param !== JUMP_BACK) throw new FirmwareError(`S-PLAYSEQ: moveNFrameJump with the direction ${p.param}, neither 1 nor 2`);
    this.play_cur = (p.param === JUMP_ON ? Math.min(at + JUMP_STEP, n) : Math.max(at - JUMP_STEP, 1)) - 1;
    const wait = lab.sim.u32(RSB_RESULT) >>> 0;
    if (wait) lab.sim.write((lab.sim.u32(wait + 8) >>> 0) + 4, pack('<I', MOVE_RESULT));
    this.log.push(['play', `moveNFrameJump ${p.param}: image ${at} to ${this.play_cur + 1} of ${n}`]);
  }
  // S-PLAYSEQ's getHistogram (sync 7): the series of the picture shown (playhist.mjs), as many bins as the request asks,
  // Y's with its flag 1 and, with 32 bins, R's, G's and B's; the rest of the block 0, and all of it with no picture
  play_histogram(rsb) {
    const sim = this.s.lab.sim, res = sim.u32(SYNC_RESPONSE) >>> 0, img = this.shown();
    if (!res) throw new FirmwareError('S-PLAYSEQ: getHistogram before the response block exists');
    const ask = histogram_request(sim, rsb, SYNC_HISTOGRAM);
    const series = this.playhist.series(img, img ? this.views.get(img.release) ?? false : false, ask, this.play_pose);
    HISTOGRAM.flags.forEach((at, k) => sim.write(res + at, Uint8Array.of(series?.[k] ? 1 : 0)));
    HISTOGRAM.bins.forEach((at, k) => {
      const b = new Uint8Array(HISTOGRAM.bin_bytes);
      if (series?.[k]) b.set(pack(`<${ask.bins}I`, ...series[k]));
      sim.write(res + at, b);
    });
    this.log.push(['play', `getHistogram: ${series ? `${ask.bins} bins, sums ${series.map((b) => b.reduce((x, y) => x + y, 0))}` : img ? 'no picture shown, 0' : 'no image, 0'}`]);
  }
  // S-CARD: S-SCENE's view of the capture (its scene, time and exposure) at the S2 down of a release of S-RELSEQ's (on
  // S-TAKEPIC's native route takepic_start takes it)
  card_view(view) {
    if (this.view_release === null) return;        // an S2 that released nothing (playback)
    this.views.set(this.view_release, view);
    this.view_release = null;
  }
  // S-PLAYCOMP: one of OlyHfwOpePlyCom's calls into the play component, for the image shown
  play_component(name, h, r) {
    const misses = this.play_unanswered[name];
    this.play_components(name, h, r);
    this.play_serve(this.play_unanswered[name] === misses);
  }
  play_components(name, h, r) {
    const lab = this.s.lab, img = this.shown();
    const put = (at, fmt, ...v) => lab.sim.write(at >>> 0, pack(fmt, ...v));
    if (name === 'getNumber') {                    // a1 index, d0 file number, d1 folder (0x50acf1a8 -> 0x50c4680f)
      put(r.a1, '<I', img ? this.play_cur + 1 : 0); put(r.d0, '<I', img ? img.number : 0); put(r.d1, '<I', img ? img.folder : 0);
    } else if (name === 'getStillInfo' && img) {   // a1 the struct (the component's vt+240)
      this.still_record(r.a1 >>> 0, img, 'playcomp');
    } else if (name === 'getEnlargeInfo' && this.zoom_image()) {   // a1 the struct
      this.enlarge_record(r.a1 >>> 0, img, 'playcomp');
    } else if (name === 'get_img_type') {
      this.log.push(['playcomp', `get_img_type: ${img ? imageType(img) : 'no image, 0'}`]);
      h.finish(r, { d0: imageType(img) });
      return;
    } else if (name === 'isProtect') {             // the component's own test: the picture's attribute, bit 0 (0x50c3a742)
      const attr = this.play_cur === null ? 0 : this.play_list[this.play_cur]?.attr ?? 0;
      h.finish(r, { d0: attr & ATTR_PROTECT });
      return;
    } else if (!['isRecording', 'getStillInfo'].includes(name)) {
      this.log.push(['playcomp', `${name} from ${where(r.mdr)}: not modelled, 0`]);
      this.play_miss(name);
    }
    h.finish(r, { d0: 0 });
  }
  // S-PLAYCOMP / S-PLAYSEQ: the still information of the image shown (img; null: none, all 0) at info, in the
  // converter's layout (STILL, fact play.still), from the picture's own record (S-CARD's, kept at its capture): the
  // date the camera's clock gave (S-CARD's clock(): the firmware's own read, each build's default while the clock is
  // not set, X), the size of its file's JPEG (S-RECFILE's, the frame the lab encodes), its exposure time (S-SCENE's at
  // the capture; the release's, DEFAULT_SHUTTER_S, without it), with S-SCENE's capture its f-number, bias and ISO (each
  // as its file's Exif has it, the firmware's own conversion, which the native play module gives the GUI, X:
  // docs/hle-gaps/4.3.md 4.3.59; the capture's own number where the file has none), and the lens's focal length at the
  // capture in tenths of a mm (S-CARD's lens_focal: S-LENS's zoom step, the native lens's or a built-in lens's
  // getter's, since 2026-11-16; 0 before on E145, E129 and E132). A field the image does not have is 0: the date where
  // the read is not placed, the size of a picture with no file (no file system), the focal length with no lens, the
  // f-number, bias and ISO without S-SCENE's capture; the focal length and ISO are left out where the rule reads no
  // layout (fact play.still null, logged). Written alike in the component's struct
  // (S-PLAYCOMP: E143's, E146's, E147's and the E144 family's PlyCom; before 2026-11-02 the size 5184 x 3888 and the
  // exposure alone, no date or focal length, X) and in the play module's response block (S-PLAYSEQ: the E118
  // family's), which every synchronous answer shares (getNumber's +4..+11, canMoveCurrent's +8..+19): each field
  // whole. kind: the log's key. (The ISO was E143's u32 +100 on every body before 2026-10-31, a field the E144
  // family's converters read as another, X: finding 58.)
  still_record(info, img, kind) {
    // (the size where nothing has shown the picture yet: INFO's detail view asks before the request that shows it)
    if (img && !img.size) img.size = this.pictures.file(img).size;
    const lab = this.s.lab, layout = fact('play.still', STILL_E143) ?? null;
    const put = (at, fmt, ...v) => lab.sim.write(at >>> 0, pack(fmt, ...v));
    const cap = img ? this.views.get(img.release)?.capture ?? null : null, t = cap ? cap.shutter_s : DEFAULT_SHUTTER_S, x = cap && this.pictures.exposure(img);
    const date = img?.clock?.date ?? [0, 0, 0, 0, 0, 0], size = img?.size ?? [0, 0];
    put(info + STILL.date, '<HBBBBBB', ...date, 0);
    put(info + STILL.size, '<HH', ...size);
    put(info + STILL.exp_time, '<II', ...(!img ? [0, 0] : x?.time ?? exposureTime(t)));
    put(info + STILL.f_number, '<II', ...(cap ? x?.f_number ?? [Math.round(cap.aperture * 10), 10] : [0, 0]));
    put(info + STILL.exp_bias, '<iI', ...(cap ? x?.bias ?? [Math.round(cap.ev_offset * 10), 10] : [0, 0]));
    if (layout === null) this.log.push([kind, 'still information: the build\'s converter is of a form the rule does not read (fact play.still null): no focal length or ISO']);
    else {
      put(info + layout.focal.at, layout.focal.size === 2 ? '<H' : '<I', img?.focal_mm ? Math.round(img.focal_mm * 10) : 0);
      put(info + layout.iso.at, layout.iso.size === 2 ? '<H' : '<I', cap ? x?.iso ?? Math.round(cap.iso) : 0);   // (S-EXPOSE's is 3.125 x 2^Sv: rarely whole)
    }
    this.log.push([kind, `getStillInfo: ${img ? `image ${this.play_cur + 1}, ${date.join('-')} (clock status ${img.clock?.status ?? '-'}), ${size.join('x')}, ${img.focal_mm ?? '-'} mm` : 'no image'}`]);
  }
  // S-RELSEQ
  // S-CPU3: ring [3][0]'s entries (function, argument) taken off in order and the bank-3 doorbell acknowledged, each
  // by its function: DISP_FRAME's remote call (0x5002587a) adds its bits for one turn of DISP_FRAME after the drain
  // (S-DISPFRAME), MDET's post (src/fw/models.mjs mdet.post.fn) runs CPU 3's side at once (S-MDETDL, mdet.mjs); any
  // other function is an error. nested: the drain runs inside a harness call (the MDET poster's return path), where
  // DISP_FRAME's turn, a harness call of its own, would reuse that call's stack: its bits wait for the next drain
  drain_cpu3(nested = false) {
    if (this.s.cpu3) return;                                                       // --cpu3 native: core 3 takes them
    const lab = this.s.lab, intc = lab.nk.intc;
    if (intc === null || (!intc.ipi_pending(CPU3) && !this.df_bits)) return;   // nothing posted, nothing left
    const [wp, rp, ring, bit] = lab.ipi_desc(CPU3, 0);
    const mdetFn = this.mdet ? runtime(this.mdet.f.post.fn) : null;
    let bits = this.df_bits;
    this.df_bits = 0;
    while (intc.ipi_pending(CPU3)) {
      // the entries posted so far taken off and the doorbell acknowledged, then each served (an MDET post's service
      // may post more: the next round takes those)
      const w = lab.sim.read(wp, 1)[0], entries = [];
      for (let k = lab.sim.read(rp, 1)[0]; k !== w; k = (k + 1) % 32) entries.push([k, lab.sim.u32(ring + 8 * k), lab.sim.u32(ring + 8 * k + 4)]);
      lab.sim.write(rp, Uint8Array.of(w));
      intc.ipi_request(CPU3, 0, bit);
      for (const [k, fn, arg] of entries) {
        if (fn === runtime(CPU3_REMOTE_CALL)) {
          this.log.push(['cpu3', `remote call argument ${h8(arg)}`]);
          bits |= arg & 0xFF;
        } else if (PLAY_FACE && fn === runtime(PLAY_FACE.fn) && lab.sim.read(arg, 1)[0] === PLAY_FACE_KIND) {
          this.play_face(arg);                                                      // S-PLAYFACE (fn is MDET's: before it)
        } else if (fn === mdetFn) {
          this.log.push(['cpu3', `MDET post ${h8(arg)}`]);
          this.mdet.serve(arg);                                                     // S-MDETDL
        } else if (this.mdet?.event_fn(fn)) {
          this.log.push(['cpu3', `MDET event ${h8(fn)} ${h8(arg)}`]);
          this.mdet.serve(arg, this.mdet.event_fn(fn));                             // S-MDETDL
        } else {
          throw new FirmwareError(`S-CPU3: ring [3][0] entry ${k}: function ${h8(fn)}, not DISP_FRAME's ${h8(runtime(CPU3_REMOTE_CALL))}${mdetFn === null ? '' : ` or MDET's ${h8(mdetFn)}`}`);
        }
      }
    }
    if (bits && nested) this.df_bits = bits;
    else if (bits) this.dispframe_turn(bits);                                      // S-DISPFRAME
  }
  // S-PLAYFACE (above): MDET's kind 9, the play module's face detection, answered as CPU 3's MDET_DL_REQ ends it, with
  // no detection run: the slot's mark cleared (as fn does once it has queued the request) and bit 0x80 of CPU 0's flag
  // set (A-PLAYFACE-1, I: no face is found; no detection runs for it, so the results the play module reads next are what
  // MDET left)
  play_face(slot) {
    const lab = this.s.lab, [lo, hi] = lab.sim.read(PLAY_FACE.flag, 2), flag = lo | (hi << 8);
    lab.sim.write(slot, Uint8Array.of(0));
    const [rc] = lab.nk.svc('set_flg', { d0: flag, d1: PLAY_FACE.bit }, null, 200000);
    if (rc !== K.E_OK) throw new FirmwareError(`S-PLAYFACE: set_flg(${flag}, ${h8(PLAY_FACE.bit)}) = ${rc}`);
    this.play_faces = (this.play_faces ?? 0) + 1;
    this.log.push(['cpu3', `S-PLAYFACE: MDET's face detection (kind 9, slot ${h8(slot)}) answered on flag ${flag} bit ${h8(PLAY_FACE.bit)}, no detection run`]);
  }
  // S-BOOTDONE: the reactives of BOOT_OBJECTS on the HLS heap (vtable word at their start)
  boot_objects() {
    const lab = this.s.lab;
    if (isUnmapped(HLS_HEAP)) {
      if (!REACTIVES) throw new FirmwareError(`S-BOOTDONE: neither the HLS heap (0x62a00000) nor the fact 'reactives' has a place on ${MODEL} (bin/port.mjs)`);
      return BOOT_OBJECTS.flatMap((b, k) => {
        const { at, ptr, offset } = REACTIVES[k], c = ptr === undefined ? null : lab.sim.u32(ptr) >>> 0, o = c === null ? at : c + offset;
        return c !== 0 && lab.sim.u32(o) >>> 0 === b[1] ? [[b, o]] : [];                // (not made yet: no object)
      });
    }
    const heap = lab.sim.read(HLS_HEAP, HLS_HEAP_END - HLS_HEAP);
    const dv = new DataView(heap.buffer, heap.byteOffset, heap.byteLength), out = [];
    const want = new Map(BOOT_OBJECTS.map((b) => [b[1], b]));
    for (let o = 0; o + 4 <= heap.length; o += 4) { const b = want.get(dv.getUint32(o, true)); if (b) out.push([b, HLS_HEAP + o]); }
    return out;
  }
  // One event (an object of the event class's vtable with its id at +4) made the reactive's current event and
  // dispatched (its dispatchEvent), as its OXF thread would; then a settle.
  dispatch(obj, dispatch_fn, [vt, id]) {
    const lab = this.s.lab;
    const ev = lab.alloc(new Uint8Array(64), 4);
    lab.sim.write(ev, pack('<IH', vt, id));
    const old = lab.sim.u32(obj + RX_EVENT);
    lab.sim.write(obj + RX_EVENT, pack('<I', ev));
    lab.calls(dispatch_fn, { a0: obj }, undefined, undefined, 200000000);
    lab.sim.write(obj + RX_EVENT, pack('<I', old));
    this.s.settle(`S-BOOTDONE ${id}`);
  }
  boot_done() {
    const lab = this.s.lab;
    if (!this.components || this.native_tra || this.boot_finished) return;      // camapp 3: the firmware's own 415 / 420
    for (let n = 0; n < 8; n++) {
      let did = false;
      for (const [[name, , disp], o] of this.boot_objects()) {
        const st = lab.sim.u32(o + RX_STATE);
        if (st === 3) { this.dispatch(o, disp, EV_BOOT_DONE); this.log.push(['boot', `${name} ${h8(o)}: 415 -> state ${lab.sim.u32(o + RX_STATE)}`]); did = true; }
        else if (st === 11 && name === 'Cab_CameraBase' && !this.shoot_mode) {
          this.shoot_mode = true;
          this.dispatch(o, disp, EV_SHOOT_MODE); this.log.push(['boot', `${name} ${h8(o)}: 420 -> state ${lab.sim.u32(o + RX_STATE)}`]); did = true;
        }
      }
      if (!did) break;
    }
    const cat = this.boot_objects().find(([[name], o]) => name === 'CtgStl_StillImageShooting' && lab.sim.u32(o + RX_STATE) !== 3);
    if (cat) this.boot_finished = true;
  }
  find_reactive() {
    if (this.reactive !== null) return this.reactive;
    const lab = this.s.lab;
    for (const [lo, hi] of [[HEAP, HEAP_END], ...lab.heap_own_used()]) {
      const heap = lab.sim.read(lo, hi - lo), dv = new DataView(heap.buffer, heap.byteOffset, heap.byteLength);
      for (let o = 0; o + 4 <= heap.length; o += 4) {
        if (dv.getUint32(o, true) === SHOOT_REACTIVE_VT) return (this.reactive = lo + o);
      }
    }
    throw new FirmwareError(`S-RELSEQ: the HLS shooting reactive (vtable ${h8(SHOOT_REACTIVE_VT)}) is not on the heap`);
  }
  post(name, param = 0) { this.post_all([[name, param]]); }
  // S-RVSTANDBY's word: the rec view component's view state from START_RECVIEW to END_RECVIEW, else its standby (where
  // the HLS components run it is theirs)
  recview_state(on) {
    const rv = this.components ? null : fact('recview', RECVIEW_E143);
    if (rv) this.s.lab.sim.write(rv.word, pack('<I', on && this.s.opts.mutant !== 'no-rvview' ? RECVIEW_VIEW : rv.standby));
  }
  // S-RELSEQ's callbacks [name, param], posted one after another before one settle: the callbacks due at one lab time
  // reach the application's queue together, as the modules' notifications would while it runs. E145's application
  // defers the GUI's event 19 while its release runs, its state table answering it by posting it to itself again,
  // until END_SHOOTING_PICTURE ends the state; posted only after END_EXPOSE's settle, that callback never came and
  // the deferral spun (docs/model-survey.md finding 22)
  // picture: false where END_SHOOTING_PICTURE ends a release that took none (timer_end)
  post_all(list, picture = true) {
    const s = this.s, lab = s.lab;
    for (const [name, param] of list) {
      this.log.push(['cbs', `${name}(${param})`]);
      if (name === 'START_RECVIEW' || name === 'END_RECVIEW') this.recview_state(name === 'START_RECVIEW');
      if (Object.hasOwn(MOVIE_PHASE, name)) this.movie_phase = MOVIE_PHASE[name];
      if (name === 'END_SHOOTING_PICTURE') this.native_shot_started = false;
      this.posting_cbs = true;
      try { lab.call(SHOOT_POST, { a0: this.find_reactive(), d0: CBS[name] ?? this.live?.cbs[name], d1: param }, null, null, 50000000); }
      finally { this.posting_cbs = false; }
    }
    s.settle(`S-RELSEQ ${list.map(([name]) => name).join(', ')}`);
    this.pump();
    for (const [name] of list) {
      if (name === 'START_RECVIEW' || name === 'END_RECVIEW') {
        this.in_recview = name === 'START_RECVIEW';
        s.scene_recview?.(this.in_recview);                                          // S-RECVIEW
      }
      if (name === 'END_SHOOTING_PICTURE' && picture) this.release_picture();
    }
  }
  // S-CARD / S-RECFILE: the lab's picture of the current release, at S-RELSEQ's END_SHOOTING_PICTURE or, on
  // S-TAKEPIC's native route, at the capture's end (takepic_capture)
  // release: the picture's release (a series' reply comes when a later capture may have counted another)
  record_picture(release = this.release) {
    const s = this.s;
    this.drop_erased(release);
    // S-CARD: the cards the picture goes to, by the firmware's save settings (the first slot's where the lab models
    // one slot)
    const to = s.storage?.f.slots ? this.record_cards() : { drives: [0], mode: 0 };
    const to_pc = s.storage?.rec?.to_host ? s.storage.rec.destination() === TO_PC : false;   // (S-PTPHOST: needs no card)
    if (to_pc && !to.drives.length) to.drives = [0];
    if (s.storage && !to_pc && !(to.drives.length && this.slot_mounted(to.drives[0]))) {   // S-CARD: no card mounted
      this.log.push(['card', s.storage.f.slots ? `no card mounted in the slot the save settings name (mode ${to.mode}): no image, no file` : 'no card mounted: no image, no file']);
      return;
    }
    // the camera's clock and the lens's focal length at the capture (S-PLAYSEQ's still information)
    const img = { folder: CARD_FOLDER, number: this.images.length + 1, release, clock: this.clock(), focal_mm: this.lens_focal(), drive: to.drives[0] };
    this.images.push(img);
    if (s.storage) {                                                               // S-RECFILE (storage.mjs)
      const view = this.views.get(img.release) ?? null, held = this.takepic_picture;
      // the Digital Tele-converter as TAKE recorded it for the shot (docs/hle-gaps/4.2.md 4.2.12)
      if (view && held !== null) s.view_tele(view, s.storage.rec?.zoom_ratio(held.id) ?? null);
      // (S-SCENEWB: its colour; none for a handheld High Res Shot, whose frames were drawn without, rec.mjs hand_levels)
      if (held !== null && !view?.picture) s.storage.rec?.light_wb(held.id, held.hand ? null : view);
      if (held === null && view?.scene.light && !s.scene_light?.old) throw new FirmwareError("S-SCENEWB: a picture outside S-TAKEPIC's route, whose shot the lab allocates as it records it: its white balance comes too late for its colour");
      const frame = s.picture_frame(view), n0 = s.storage.files.length;
      const dht = this.play_native ? { dht: this.play_native.dht } : {}, rec = s.storage.rec;
      // (--jpeg full, rec.mjs full_stream: the picture's rows at the size the image library asks for, and
      // how coarsely they are drawn, H-JPEGHALF)
      const drawn = drawnScale(view, [...this.views.values()].map((v) => v.t));
      const detail = rec && s.jpeg_full ? { frame, ...dht, ...drawn, rows: (size) => s.picture_rows(view, size, drawn.scale) } : null;
      if (detail) rec.detail = detail;
      this.picture_view = view;
      try { img.file = s.storage.write_picture(jpegOfFrame(frame, dht), to.drives, to.mode); }   // A-JPEGDHT-1
      finally { this.picture_view = null; if (detail) rec.detail = null; }
      if (img.file === null) {                                                    // REC_FILE holds it for the PC (host_run)
        this.images.pop();
        delete img.file;
        const { hosts } = s.storage.rec, p = { img: { ...img, size: detail?.size ?? [frame[0], frame[1]] }, device: hosts.at(-1).device, status: null, ack: null };
        this.host_pictures.push(p);
        this.host_shots.set(held?.id ?? 0, p);
        this.log.push(['card', `the picture of release ${release} waits in REC_FILE for the PC (RecordDevice ${p.device}${hosts.length > 1 ? `, behind ${hosts.length - 1}` : ''})`]);
        return;
      }
      if (!img.file) {                                                             // a focus stack without a picture (rec.mjs stackRefusal)
        this.images.pop();
        this.log.push(['card', `no picture of release ${release}: REC made no file`]);
        return;
      }
      img.folder = img.file.folder; img.number = img.file.number;                 // its DCF name's numbers
      img.size = img.file.pixels ?? detail?.size ?? [frame[0], frame[1]];           // the JPEG's own size
      // a bracketed shot's other frames (docs/hle-gaps/4.3.md 4.3.70): a picture each, by its DCF number on the first
      // one's card (RAW + JPEG's two files are one)
      for (const file of s.storage.files.slice(n0)) {
        if (file.path[0] !== img.file.path[0] || this.images.at(-1).number === file.number) continue;
        this.images.push({ ...img, file, folder: file.folder, number: file.number });
      }
    }
    for (const im of this.images.slice(this.images.indexOf(img))) {
      this.log.push(['card', `image ${im.folder}-${String(im.number).padStart(4, '0')} saved`]);
      if (im.file) this.log.push(['card', `file ${im.file.path}, ${im.file.size} bytes`]);
    }
  }
  // REC_FILE's end with a picture for the PC (docs/hle-gaps/4.10.md 4.10.14; rec.mjs host_done): the card's file, where
  // it made one, then REC's reply to the application's still record request, whose status is REC_FILE's (0; 1 with no
  // host's answer in 60 s): its packet's ObjResponse, Number and Packet are that request's queue, token and parameter
  host_run() {
    const s = this.s;
    for (let done; (done = s.storage?.rec?.host_done());) {
      const p = this.host_pictures.shift(), { img } = p, { status, files: [file] } = done;
      p.status = status;
      this.log.push(['card', `the picture of release ${img.release} for the PC: REC_FILE ended with the status ${status}`]);
      if (file) {
        s.storage.rec_files([file]);
        this.images.push({ ...img, file, folder: file.folder, number: file.number });
        this.log.push(['card', `file ${file.path}, ${file.size} bytes`]);
      }
      if (p.ack) this.acks.push(p.ack);
    }
  }
  // the next release counted, and its scene kept for its picture; camera: the exposure its capture was asked with
  // ({shutter_s, aperture, iso}; take.mjs still_request), where one is read. With a flash on the shoe its light goes in.
  // at: the lab ns the exposure starts, where that is past (a series' frame, due at its own time), else now
  expose_release(camera = null, at = undefined) {
    this.release += 1;
    // S-CARD: the scene this release exposes, taken here and not at the S2 press, which comes before the release has its
    // number, by a self-timer long before, or not at all (a touch release). Its noise is the release's own: the count of
    // rendered frames follows the composites taken, and a --replay takes fewer
    const view = this.s.scene_capture?.(this.release, camera, at, this.take?.shoe?.mainflash() ?? null) ?? null;
    if (view) this.views.set(this.release, view);
  }
  // S-TAKEPIC's native route: the capture of the held take-picture request starts (the release counted, S-RECVIEW
  // keyed to the sequence's, the mechanism's count, the shutter's sound); it ends after the exposure time, as
  // S-RELSEQ's END_SHOOTING_PICTURE did (I: TAKE's capture is not modelled)
  // at: its start, lab ns, where that is past (takepic_run_tick)
  takepic_start(why, shot = this.takepic_held, at = null) {
    const sc = this.s.scene, live = sc !== null && sc.liveview, now = at ?? this.s.lab.lab_time(), run = this.takepic_run;
    // (each frame of a series has its own exposure, in its own record: the plan is the first's)
    const rq = shot?.native ? this.take.still_capture_open() : null;
    if (rq) this.take.series_lens(rq, shot);                                       // Focus BKT, Focus Stacking: the lens first
    // (after that drive, as cam.c's sequence asks for the state after the lens's request: a series' frame gets its own
    // focus; without a native still request it is taken before H-TAKEFILLS' lens fill, rec.mjs)
    if (shot?.native) this.lens_snapshot();
    this.expose_release(rq?.exposure, at ?? undefined);
    this.log.push(['cbs', why]);
    if (shot) shot.captured = true;
    this.takepic_due_shot = shot;
    this.takepic_route = true;                                                     // S-RECVIEW keyed to the sequence's
    const quiet = run?.keep !== undefined;                                         // (Pro Capture's shutter is electronic: frame_open)
    if (!quiet) this.s.mec?.step();                                                // H-MECCOUNT: the mechanism counts it
    // an exposure held open (BULB, TIME; docs/hle-gaps/4.3.md 4.3.76): to TAKE_MAIN's stop, at most its bulb limit
    // (stopped already where S2 went up before StlTake: TAKE_MAIN makes the stop right after the request, 0x503b23be..)
    const t = rq?.open ? (rq.stop ? 0 : rq.open.limit_ms / 1000)
      : run && run.bulb !== null ? (run.ended ? 0 : run.bulb / 1000)               // (a body before the OM-1)
      : rq?.dark || rq?.comp ? rq.exposure.shutter_s                             // (a long time of M or S; a composite's)
        : live ? this.views.get(this.release).capture.shutter_s : DEFAULT_SHUTTER_S;
    if (!quiet) this.shutter_sound?.open(now, !!shot?.native);                     // S-SHUTTERSND: the exposure starts
    this.takepic_due = now + t * 1e9;
    this.takepic_from = now;                                                       // the frame's start (the exposure's, the dark's)
    this.takepic_steps = rq?.open ? 1 : null;                                      // the running time's next step
    if (run) {
      run.due = Math.max(now + run.ms * 1e6, this.takepic_due);                     // the next frame's start
      this.takepic_event(TAKE_EXPOSURE.start);
      run.live?.open(now);
    }
  }
  // S-TAKEPIC at StlTake: TAKE_MAIN's stop of an exposure held open, or of a dark frame (take.mjs still_open_stop): its
  // end is due now
  takepic_open_stop(what) {
    const now = this.s.lab.lab_time();
    if (this.takepic_run?.live?.exposed) return;                                   // (its dark frame goes on)
    if (this.takepic_due === null) return;                                         // (not started: takepic_start reads it)
    this.log.push(['cbs', `TAKE_MAIN's stop of the exposure (${what}): it ends after ${((now - this.takepic_from) / 1e9).toFixed(3)} s`]);
    this.takepic_due = Math.min(this.takepic_due, now);
  }
  // S-TAKEPIC at StlTake: the running time of an exposure held open or of a dark frame, at each STILL.step_ms of it, and the
  // frames of LIVE COMP's series at their own times, in the order they come
  takepic_step(now) {
    const end = Math.min(now, this.takepic_due - 1), after = (ms) => this.takepic_from + ms * 1e6 > end;
    while (this.takepic_steps !== null) {
      const step = this.takepic_steps * STILL_STEP_MS, frame = this.take.comp_next(), t = Math.min(step, frame ?? step);
      if (after(t)) break;
      if (t === step) { this.takepic_steps++; this.take.still_step(t); }
      if (t === frame) this.take.comp_frame();
      this.pump();
    }
  }
  // S-TAKEPIC's native route: the capture's end, due takepic_due: the shutter closes (S-SHUTTERSND), the lab's picture
  // of the application's shot is recorded (H-SHOTALLOC takes the held request's shot), then TAKE_MAIN's reply and
  // S-TAKECMPL's event. With no card mounted no shot is taken for a picture and the request stays held (logged)
  takepic_capture(due) {
    this.takepic_due = null;
    this.takepic_steps = null;
    const dark = (!!this.takepic_due_shot?.native && !!this.take.still_capture_open()?.exposed) || !!this.takepic_run?.live?.exposed;
    if (!dark && this.takepic_run?.keep === undefined) this.shutter_sound?.close(due);   // (a dark frame: the shutter is closed)
    if (this.takepic_due_shot?.native) return this.takepic_still_end(due);
    if (this.takepic_run?.stop !== TAKE_ABORT && this.takepic_run?.live?.dark_frame(due)) return;
    this.log.push(['cbs', 'the capture\'s end (S-TAKEPIC\'s native route): the picture, then TAKE_MAIN\'s reply']);
    const run = this.takepic_run, aborted = run?.stop === TAKE_ABORT;
    if (run?.list.length && !run.more) throw new FirmwareError(`S-TAKEPIC: ${run.list.length} requests for a next frame (TAKE_EXEC ${TAKE_NEXT}) behind a single picture's: what asks for them is not modelled on ${MODEL}`);
    if (this.takepic_held?.burst) return this.takepic_burst_end(aborted);
    if (run?.live?.prepares && !aborted) return this.takepic_prepared(run);
    if (run?.live?.exposed) run.live.prepared();                                   // (its dark frame is over)
    else if (run) this.takepic_event(TAKE_EXPOSURE.done);
    if (run?.more && !run.first) { run.first = true; this.takepic_event(TAKE_EXPOSURE.first); }
    if (run && !run.more) this.takepic_event(TAKE_EXPOSURE.over);
    if (aborted) this.takepic_held.used = true;                                     // (its reply says so: no picture)
    else if (run && run.bulb !== null) {                                           // the time it was open, as bulb_end
      const view = this.views.get(this.release);
      this.held_ms = Math.floor(((run.live?.exposed || due) - this.takepic_from) / 1e6);
      if (view) view.capture.shutter_s = this.held_ms / 1000;
      try { this.record_picture(); } finally { this.held_ms = null; }
    } else this.release_picture();
    if (this.takepic_held && !this.takepic_held.used && !this.takepic_cardless(this.takepic_held)) this.log.push(['takerdy', `the take-picture request of token ${h8(this.takepic_held.w[1])} stays held: no picture was recorded`]);
    this.takepic_reply();
  }
  // LIVE COMP's first press there is over: E143's events (X), then the reply of a shot without a picture
  takepic_prepared(run) {
    run.live.prepared();
    this.takepic_event(TAKE_EXPOSURE.over);
    this.takepic_event(TAKE_EXPOSURE.done);
    this.takepic_held.used = true;
    this.takepic_reply();
  }
  // S-TAKEPIC at StlTake (the still states): the capture's end: StlTake's capture events (take.mjs
  // still_capture_end), on which TAKE_MAIN makes its fills of the shot's record (takepic, the lens fill, the third fill
  // and its EXIF set) and replies to the take-picture request (takepic_still_reply)
  // With a dark frame (long-exposure noise reduction) the exposure's end starts it, and its own end, as long after,
  // is the capture's (docs/hle-gaps/4.3.md 4.3.76)
  takepic_still_end(due) {
    const rq = this.take.still_capture_open(), held = due - this.takepic_from, hand = this.takepic_hand;
    if (hand && !hand.levels) {                                                    // (read here: the frames are drawn in the middle of ISEQ_PROC's run)
      hand.levels = this.s.storage.rec.hand_levels(hand.id);
      hand.size = this.s.storage.rec.picture_size();
    }
    this.log.push(['cbs', `the ${rq?.dark ? (rq.exposed ? 'dark frame\'s end' : 'exposure\'s end, its dark frame next') : 'capture\'s end'} (S-TAKEPIC at StlTake): the capture request's events`]);
    if (this.takepic_live && !rq.exposed) this.takepic_live.end = due;
    if (oneTouch(this.s) && !lightRefusal(this.s)) {                              // H-IMGPRECON (scenelight.mjs): asked next
      this.takepic_due_shot.onetouch = true;
      (this.s.scene_light ??= new SceneLight(this.s)).precon();
    }
    const seconds = held / 1e9, view = this.views.get(this.release);
    // (BULB's: the time it was open; none in LIVE TIME's and LIVE COMP's, whose frames are S-LIVEEXP's own and whose dark
    // frame S-DARKSUB answers for)
    const live = !!(rq?.live || rq?.comp?.series);
    if (view?.scene.hot_pixels && !rq?.exposed) view.hot_s = live ? 0 : seconds;
    if (rq?.dark && !live && this.takepic_dark_wanted(view, rq.sv)) { // the two frames, their black levels
      if (rq.exposed) this.takepic_dark_fill(seconds, rq.sv);
      this.take.black_sums(rq.q);
    }
    if (this.take.still_capture_end(Math.round(held / 1e6))) {
      this.takepic_from = due;
      this.takepic_due = due + (rq.comp ? rq.comp.frame_ms * 1e6 : held);          // (LIVE COMP's: the composite time, I)
      this.takepic_steps = 1;
    }
    this.pump();
  }
  // TAKE_MAIN's reply to a command 12 whose frame it did not take: no picture, the reply as it was posted. A series that
  // ended before its number of frames (Focus BKT at the far end of the lens's range, docs/hle-gaps/4.4.md 4.4.15), or a
  // sequential's release: the application asks for its next frames ahead, and at the end StlEnd2 replies to those not
  // taken with the status (0x503b406e..0x503b4094, the list 0x62a4b390; docs/hle-gaps/4.6.md 4.6.29)
  takepic_not_taken(held, q, words) {
    this.takepic_series.splice(this.takepic_series.indexOf(held), 1);
    this.takepic_replies += 1;
    this.log.push(['takerdy', `the shot ${held.id} of command ${held.w[2]} token ${h8(words[1])} was not taken: TAKE_MAIN ended the series before it (status ${words[0]}), no picture (S-TAKEPIC)`]);
    this.take.reply(q, words);
  }
  // S-TAKEPIC at StlTake: TAKE_MAIN's reply to the noted take-picture request (q its queue, words {status, token, word}
  // as TAKE's reply function 0x50399c4f posts them), taken off by take.mjs: the lab's picture of the shot from the
  // record TAKE_MAIN filled (H-SHOTALLOC takes the shot; rec.mjs exif_param reads the record as TAKE's fills left it),
  // then the reply as TAKE_MAIN posted it (I: the picture's place between TAKE's fills and its reply). In a release
  // without a card (media_counted) there is no picture and the reply goes out all the same: TAKE knows nothing of the
  // card, and the application asks REC for nothing (X, docs/hle-gaps/4.3.md 4.3.124). The shot is then none of
  // S-TAKEFREE's. With no picture for another cause the reply stays held
  // Each frame of a series has its own reply, by the token its command 11 or 12 carried (TAKE's token 69, 0x503b6e00)
  takepic_still_reply(q, words) {
    const held = this.takepic_open(q, words[1]);
    if (held?.series && !held.captured && held !== this.takepic_held && words[0] === TAKE_NOT_TAKEN) return this.takepic_not_taken(held, q, words);
    if (!held || (held.series && !held.captured)) throw new FirmwareError(`S-TAKEPIC: TAKE_MAIN's reply {${words.map(h8).join(', ')}} to queue ${q} with ${held ? `the shot ${held.id} not captured` : 'no open take-picture request of the still states'}`);
    // (Focus BKT, Focus Stacking: each further frame has its own focus, taken by the lens before its capture, take.mjs
    // series_lens; docs/hle-gaps/4.3.md 4.3.74, 4.4.md 4.4.15)
    if (held.focus && !held.lens_moved) throw new FirmwareError(`S-TAKEPIC: Focus BKT or Focus Stacking: the picture of the series' next frame, the shot ${held.id}: the lens did not move since the frame before, and a frame of the same focus is not recorded for it (docs/hle-gaps/4.4.md 4.4.15)`);
    // (a handheld High Res Shot whose merged frame is made: a still like another from here on, whose file REC develops from it)
    if (held.highres && this.takepic_hand?.merged) held.hand = this.takepic_hand;
    else if (held.highres) throw this.takepic_highres_refused(`TAKE_MAIN's reply to the take-picture request of token ${h8(words[1])}`);
    held.replied = true;
    if (held.prepares) {                                                           // (take.mjs STILL.comp)
      this.log.push(['cbs', `TAKE_MAIN's reply to the take-picture request of token ${h8(words[1])}: LIVE COMP's preparation, no picture (S-TAKEPIC)`]);
      this.takepic_held = null;
      this.takepic_replies += 1;
      this.take.reply(q, words);
      return;
    }
    // (LIVE COMP stopped before a second frame: nothing was merged, and TAKE_MAIN replies so itself, 0x503abf18)
    if (this.takepic_live?.id === held.id && words[0] === TAKE_NOT_TAKEN) {
      this.log.push(['takerdy', `the shot ${held.id} of token ${h8(words[1])}: LIVE COMP was stopped before a second frame (status ${words[0]}), no picture (S-TAKEPIC)`]);
      this.takepic_live = null;
      this.s.scene_liveexp(null);
      this.takepic_held = null;
      this.takepic_replies += 1;
      this.take.reply(q, words);
      return;
    }
    this.log.push(['cbs', `TAKE_MAIN's reply to the take-picture request of token ${h8(words[1])}: the lab's picture first (S-TAKEPIC)`]);
    if (this.takepic_live_picture(held)) this.s.storage.rec.raw_keep = held.id;     // (its Bayer buffer holds the shot)
    let own = false;
    try { own = this.takepic_file(held); } finally { if (this.s.storage?.rec) this.s.storage.rec.raw_keep = null; }
    if (!held.used) this.takepic_cardless(held);
    if (!held.used) { this.log.push(['takerdy', `the shot ${held.id} has no picture: TAKE_MAIN's reply stays held`]); return; }
    if (held === this.takepic_held) this.takepic_held = null;
    else this.takepic_series.splice(this.takepic_series.indexOf(held), 1);
    this.takepic_replies += 1;
    if (held.hand) { this.takepic_hand = null; this.takepic_merges += 1; }
    if (!this.takepic_merge.has(held.id)) {
      if (own && !held.bare) this.takepic_shots?.add(held.id);                                   // S-TAKEFREE's shot
      this.takepic_releases?.set(held.id, held.release ?? this.release);            // S-RECVIEW's
    }
    this.take.reply(q, words);
  }
  // a shot of a release without a card (media_counted), whose reply needs no picture: marked used, and bare. Its rec
  // view is asked for all the same (X, setting 19 on), so its release stays known by the shot (S-RECVIEW). Not a
  // handheld High Res Shot's or a focus stack's: with their replies the application asks REC for the merged file
  // though no slot has a card (X), and what REC answers then is not read, so those replies stay held
  takepic_cardless(held) {
    if (!this.s.storage || this.media_counted() !== MEDIA_NOT_PRESENT || this.s.opts.mutant === 'cardless-held') return false;   // (the mutant: test_refusals.mjs)
    if (held.hand || this.s.storage.rec?.shot_kind(held.id) === KIND_STACK) return false;
    this.log.push(['takerdy', `the shot ${held.id}: a release without a card, no picture; the application asks REC for no file (S-TAKEPIC)`]);
    if (this.cardless_view !== null) this.views.delete(this.cardless_view);        // (no record drops it: kept for its rec view, until the next)
    this.cardless_view = held.release ?? this.release;
    held.used = held.bare = true;
    return true;
  }
  // the shot held (its release captured) taken: true with its own picture recorded now, false where the application asks
  // REC for its files later: an HDR merge's frame, an ART bracket's shot, a multiple exposure's frame
  takepic_file(held) {
    const rec = this.s.storage?.rec, release = held.release ?? this.release;
    // HDR1's and HDR2's frames are the merge's sources, not pictures (rec.mjs merge_frame): the application asks REC
    // for no file of one (X: no REC_EXEC_MAIN 16 a frame, as a bracketing series' frames each have; nor of a High Res
    // Shot's on a tripod), so none is
    // recorded here but one for all at the merge's request (takepic_merge_picture)
    const multi = rec?.multi_frame(held.id) ?? null, art = rec?.art_modes(held.id).length ?? 0;
    const kind = held.series ? rec?.merge_frame(held.id) : 0;
    if (kind) {
      this.log.push(['takerdy', `the shot ${held.id} is a frame of ${kind === KIND_TRIPOD ? 'a High Res Shot on a tripod' : 'an HDR merge'} (the record's kind ${kind}): no picture of its own (S-TAKEPIC)`]);
      const view = kind === KIND_TRIPOD ? this.views.get(release) ?? null : null;
      if (view) this.s.view_tele(view, rec.zoom_ratio(held.id));
      rec.light_wb(held.id, view);
      const bare = SC.rawView(view);                                               // (the noise is the Bayer frame's)
      this.takepic_tripod_n = held === this.takepic_held ? 0 : this.takepic_tripod_n + 1;   // (command 11's shot is the first frame)
      this.takepic_merge.set(held.id, { release: held.release, ...(kind === KIND_TRIPOD && { raw: rec.tripod_raw(held.id, bare.view, this.takepic_tripod_n, bare.noise) }) });
    } else if (held.onetouch) {                                                    // (its rec view has its colour)
      this.log.push(['takerdy', `the shot ${held.id} is a one-touch white balance measurement (TAKE's flags): no file, the application asks REC for none (S-TAKEPIC)`]);
      rec?.light_wb(held.id, this.views.get(release) ?? null);
    } else if (art) {                                                              // the ART bracket: its files when asked for
      this.log.push(['takerdy', `the shot ${held.id} has an ART bracket of ${art} modes in its record: its files at the application's request`]);
      this.takepic_hot(held, release);                                             // (each file is developed from the shot's Bayer frame)
      this.multi_shots.set(held.id, { release, gain: null, keep: rec.raw_keep === held.id });
      rec.raw_keep = null;
    } else if (multi) {                                                            // a file when asked for; its Bayer frame now
      this.log.push(['takerdy', `the shot ${held.id} is a frame of a multiple exposure of ${multi.frames} (its record): no picture at the reply (S-TAKEPIC)`]);
      const view = this.views.get(release) ?? null;
      if (view) this.s.view_tele(view, rec.zoom_ratio(held.id));                   // (record_picture's, before the frame is made)
      rec.light_wb(held.id, view);
      const bare = SC.rawView(view);
      this.multi_shots.set(held.id, { release, gain: sourceGain(multi), raw: rec.multi_raw(held.id, this.s.picture_frame(bare.view), bare.noise) });
    } else {
      this.takepic_hot(held, release);
      this.takepic_picture = held;
      try { this.record_picture(release); } finally { this.takepic_picture = null; if (rec?.raw_keep === held.id) rec.raw_keep = null; }
      return true;
    }
    held.used = true;
    return false;
  }
  at(delay_ns, name, param = 0) { this.timed.push([this.s.lab.lab_time() + delay_ns, name, param]); this.timed.sort((a, b) => a[0] - b[0]); }
  // S-RELSEQ's release: START_SHOOTING_PICTURE, the drive's self timer and the exposure. Every release under control
  // camapp 1 starts here (S2; a touch release, which has no key, as well)
  release_start() {
    const bracketed = this.aebkt !== null;
    this.aebkt_sync();
    this.release_refused();
    const series = this.release_series(), timer = this.release_timer(), bulb = this.release_bulb(timer);
    // S1 kept since the last series: E143's sequence goes on in the same START_SHOOTING_PICTURE (X)
    const again = !!this.series?.shut;
    // (E148's High Res Shot is a setting beside the drive, so a self timer can be on with it, and others may have a
    // drive with both. When its eight frames start then is not read)
    if (series?.high && timer !== null) throw new FirmwareError(`S-RELSEQ: High Res Shot (MODE_PIXSHIFT_SR) after the self timer (the drive's setting ${this.drive_ids.drive} at ${this.s.lab.get(this.drive_ids.drive)}) is not modelled`);
    const several = this.several_with(series, bulb);
    if (several) throw new FirmwareError(`S-RELSEQ: ${several} is not modelled`);
    if (bulb && (series || this.aebkt)) throw new FirmwareError(`S-RELSEQ: ${bulb.what} in ${series?.high ? 'a High Res Shot' : series ? 'a sequential drive' : 'an AE bracket'} is not modelled`);
    if (series?.keep && this.aebkt) throw new FirmwareError('S-RELSEQ: Pro Capture (MODE_ZERO_TIME_LAG) in an AE bracket is not modelled');
    const pre = series?.keep ? this.procap : null;                                 // the frames kept since S1
    this.procap = null;
    this.merge_open();
    if (bracketed || this.aebkt) this.expose(true);
    if (timer === null && this.touch_held && this.s.opts.mutant !== 'touch-no-view') this.expose_release();   // no S2 press gives a tap its scene
    else if (series?.high) this.expose_release();                                  // (its frames may end before the press's scene is taken)
    else if (timer === null && !pre) {                                             // (Pro Capture's frames have their own)
      this.release += 1;
      this.view_release = this.release;
    }
    // (a single picture ends it; where END_EXPOSE waits for S1, DEFERS_TO_END, the series before ends here)
    if (this.series && !again) this.post_all(['START_THROUGH_IMAGE_PROCESS', 'END_EXPOSE', 'END_SHOOTING_PICTURE'].map((name) => [name, 0]), false);
    if (!series || !again) this.series = null;
    if (again) this.log.push(['cbs', 'S2 again with S1 kept: the series goes on in its START_SHOOTING_PICTURE']);
    else if (relseq_skip_native(this.native_cbs_step, this.native_shot_started, 'START_SHOOTING_PICTURE')) {
      this.log.push(['cbs', 'START_SHOOTING_PICTURE skipped: posted natively by the shooting sequence']);
    } else this.post('START_SHOOTING_PICTURE');
    if (timer !== null) {
      this.timer = timer;
      this.post('START_SELF_TIMER');
      this.timer_start(timer.ms);
      return;
    }
    if (relseq_skip_native(this.native_cbs_step, this.native_shot_started, 'START_EXPOSE')) {
      this.log.push(['cbs', 'START_EXPOSE skipped: posted natively by the shooting sequence']);
    } else this.post('START_EXPOSE');
    if (bulb) {
      this.s.mec?.step();                                                          // H-MECCOUNT
      this.shutter_sound?.open(this.s.lab.lab_time());                             // S-SHUTTERSND
      this.bulb = this.s.lab.lab_time();
      if (bulb.kind !== 'BULB') (this.live ??= new LiveShot(this)).start(bulb.kind, bulb.plan);
    } else if (series) this.series_start(series, pre);
    else this.release_expose();
    this.tick();
  }
  open_exposure() { return openExposure((id) => this.s.lab.get(id)); }
  // the release's exposure where the shutter keys end it and no shutter time does, {kind, what} (drive.mjs
  // openExposure), else null: BULB's is open as long as S2 is down, LIVE TIME's and LIVE COMP's between two presses
  // (liveshot.mjs). None is modelled after the self timer, nor with no S2 (the application asks for no release at a tap
  // in BULB, X on E143, E144 and E130)
  release_bulb(timer) {
    const open = this.s.opts.mutant === 'bulb-default' ? null : this.open_exposure();
    if (!open) return null;
    if (open.kind !== 'BULB' && this.s.opts.mutant === 'no-livetime') throw new FirmwareError(`S-RELSEQ: ${open.what} is not modelled`);
    if (timer !== null) throw new FirmwareError(`S-RELSEQ: ${open.what} after the self timer is not modelled: what ends it is not read`);
    // (under control camapp 3 E145's application asks for LIVE COMP's series by itself once the first press has
    // prepared it, with no key down, X; docs/model-survey.md finding 214)
    if (!this.s.pressed.has('s2') && !(open.kind === 'LIVE COMP' && this.takepic_run)) throw new FirmwareError(`S-RELSEQ: ${open.what} without S2 held is not modelled`);
    return open;
  }
  // S2 goes up at BULB, or down again at LIVE TIME: the exposure ends, as long as it was open, and the release with it.
  // (E143's sequence posts END_EXPOSE after a dark frame of the same length, docs/hle-gaps/4.3.md 4.3.76; S-RELSEQ
  // takes none)
  bulb_end() {
    const ms = Math.floor((this.s.lab.lab_time() - this.bulb) / 1e6), view = this.views.get(this.release);
    if (this.live?.open) this.live.finish();
    this.bulb = null;
    if (view) view.capture.shutter_s = ms / 1000;
    this.held_ms = ms;
    this.at(0, 'END_EXPOSE');
    this.at(0, 'END_SHOOTING_PICTURE');
    this.release_recview(0);
    try { this.tick(); } finally { this.held_ms = null; }
  }
  // The settings whose further pictures nothing makes here stop the session by name in place of a single picture: the
  // other brackets, on in their own setting or, on the bodies with the bracket menu's switch, in the menu's row (I:
  // what moves a row's value into the setting is not read), focus stacking, a multiple exposure, and a MODE_AUTOBKT
  // that is no AE bracket. The white-balance and ISO ones are REC_IMAGE's to make where its own task runs (rec.mjs
  // image). REFUSED_AS (drive.mjs): what the message calls a setting
  release_refused() {
    if (this.s.opts.mutant === 'series-single') return;
    const lab = this.s.lab, ids = this.drive_ids ??= driveIdsOf(lab.image), { menu, auto } = ids.bracket;
    const rec = !!this.s.storage?.rec?.image, on = menu !== null && lab.get(menu) === 1;
    for (const [name, id, row] of ids.others) {
      const v = lab.get(id), what = (name === HDR_BRACKET && ids.bracket.hdr?.merges.get(v)) || REFUSED_AS[name];
      if ((name === HDR_BRACKET && this.hdr_set()) || (name === FOCUS_BRACKET && this.focus_set())) continue;   // S-AEBKT's; series_run's
      if ((name === MULTI_FRAMES && this.multi_set()) || (name === ART_BRACKET && this.art_set())) continue;   // release_picture's
      // (the ART bracket's own setting counts with the bracket's switch on, as the BKT sign does, X)
      if (v !== 0 && !(rec && REC_BRACKETS.includes(name)) && !(name === ART_BRACKET && menu !== null && !on)) {
        throw new FirmwareError(what ? `S-RELSEQ: ${what} (${name}, setting ${id}, at ${v}) is not modelled` : `S-RELSEQ: ${name} (setting ${id}) at ${v}: its pictures are not modelled`);
      }
      if (v === 0 && on && row !== null && lab.get(row) !== 0) throw new FirmwareError(`S-RELSEQ: ${name} in the bracket menu (setting ${row}) at ${lab.get(row)}: its pictures are not modelled`);
    }
    // (last: the ART and HDR brackets, which it holds as well, have stopped by their own names)
    const now = auto === null ? 0 : lab.get(auto);
    if (now === 0 || this.aebkt_set() !== null || this.focus_set()) return;
    // (an AE bracket's value with the switch off: S-AEBKT's own write of an earlier session, which S-NVRAM kept; the
    // application leaves 0 there, X)
    if (!on && ids.bracket.frames.has(now)) this.aebkt_group(null);
    // (HDR at the dial's AP is here alone: X, E130, E133, E140 and E142, HDR1)
    else throw new FirmwareError(`S-RELSEQ: ${ids.bracket.hdr?.merges.get(now) ?? 'a bracket'} (MODE_AUTOBKT, setting ${auto}, at ${now}) is not modelled`);
  }
  // S-AEBKT: the AE bracket the settings ask for, {count, step (EV x 256)}, or null: MODE_BRACKET_AE's, or where that
  // is 0 with the switch on the one the application itself has put in MODE_AUTOBKT (the mode dial at AP, then AE
  // Bracketing: X, E130, E133, E140 and E142), whose values below HDR's are MODE_BRACKET_AE's with the kind 1 (D, both
  // groups' records). One the lab wrote there from MODE_BRACKET_AE (aebkt.lent) ends with it
  aebkt_set() {
    const h = this.hdr_set();
    if (h || this.focus_set()) return h;                                           // (Focus BKT puts the AE bracket out, X)
    const lab = this.s.lab, ids = this.drive_ids ??= driveIdsOf(lab.image), { ae, menu, auto, frames } = ids.bracket, v = lab.get(ae);
    if (menu !== null && lab.get(menu) !== 1) return null;
    if (v === 0) {
      // (0 has a record too, of no frames: with the switch on and no AE bracket there is none. Taken for one, its
      // group's kind 1 with 0 frames read as MODE_AUTOBKT 29 and stopped the next release: X, E144)
      const b = auto === null || this.aebkt?.lent ? null : frames.get(lab.get(auto)) ?? null;
      return b?.count ? b : null;
    }
    if (!frames.has(v)) throw new FirmwareError(`S-AEBKT: MODE_BRACKET_AE (setting ${ae}) ${v} has no record in its descriptor`);
    return frames.get(v);
  }
  // The HDR bracketing the settings ask for, {count, step, hdr: true}, or null: MODE_BRACKET_HDR's, where there is a
  // MODE_AUTOBKT only once the application has put it there itself (X: it does as the setting is written, with the
  // drive at a sequential, on E118, E120, E122, E125, E134, E137, E139 and E144; not on E130, E133, E140 and E142,
  // whose HDR is at the dial's AP and is HDR1 alone, in MODE_AUTOBKT with MODE_BRACKET_HDR at 0, nor on E129, E132 and
  // E145, where under camapp 3 S2 then asks for one picture). No switch: HDR counts with the bracket menu's off (X)
  hdr_set() {
    const lab = this.s.lab, { auto, hdr = null } = (this.drive_ids ??= driveIdsOf(lab.image)).bracket;
    if (hdr === null) return null;
    const v = lab.get(hdr.id), now = auto === null ? v : lab.get(auto), merged = this.several_here() ? hdr.merged : null;
    // HDR1 and HDR2 before the OM-1 as well (merge_taken), HDR1 of the dial's AP by MODE_AUTOBKT alone
    if (v === 0) return merged?.get(now) ?? null;
    return now === v ? hdr.frames.get(v) ?? merged?.get(v) ?? null : null;
  }
  // Several frames for one picture, or several files of one frame, on the bodies before the OM-1, whose REC_IMAGE takes
  // the packet of such a picture natively (rec.mjs old_several; docs/model-survey.md finding 219): HDR1 and HDR2,
  // Multiple Exposure and the ART bracket. Under control camapp 3 the application itself asks REC for the picture, with
  // the requests E143's makes (X: Modes 4108; 4098 and 4097; 4106), and takepic_merge_picture and multi_record answer
  // them; under camapp 1, where nothing asks, S-RELSEQ has it recorded with the last frame
  several_here() { return !!this.s.storage?.rec?.whole && this.s.opts.mutant !== 'series-single'; }
  several_id(name) { return (this.drive_ids ??= driveIdsOf(this.s.lab.image)).others.find(([n]) => n === name)?.[1] ?? null; }
  // Multiple Exposure's number of frames once the application has it on, or 0 (E129, E132 and E145 leave it off)
  multi_set() {
    const id = this.several_here() ? this.several_id(MULTI_FRAMES) : null, n = id === null ? 0 : this.s.lab.get(id);
    return n >= 2 && n <= COMBINE.max && this.s.lab.get(this.drive_ids.multi_on) === 1 && !this.multi_unasked() ? n : 0;
  }
  // Multiple Exposure's setting counts at the dial's AP alone on E130 and E133: outside it the application asks for a
  // still of each shot (X: E130, Mode 4097 in A; the pair's requests at AP)
  multi_unasked() { return MULTI_AT_AP.includes(MODEL) && this.s.lab.get(MODE_EXPOSE) !== EXPOSE_MULTI; }
  // whether the ART bracket is on, with the bracket menu's switch where the body has one (X: without it Mode 4097)
  art_set() {
    const id = this.several_here() ? this.several_id(ART_BRACKET) : null, { menu } = this.drive_ids?.bracket ?? {};
    return id !== null && this.s.lab.get(id) !== 0 && (menu === null || this.s.lab.get(menu) === 1);
  }
  // what goes with none of the three here, or null; series, bulb: the release's
  several_with(series, bulb) {
    const multi = this.multi_set(), art = this.art_set(), merge = this.aebkt?.merge ?? null, what = multi ? REFUSED_AS[MULTI_FRAMES] : merge ?? (art ? REFUSED_AS[ART_BRACKET] : null);
    if (what === null) return null;
    const rows = REC_BRACKETS.filter((n) => { const id = this.several_id(n); return id !== null && this.s.lab.get(id) !== 0; });
    const other = (multi || merge) && art ? REFUSED_AS[ART_BRACKET] : multi && this.aebkt ? merge ?? 'an AE or HDR bracket' : art && this.aebkt?.hdr ? 'an HDR bracketing'
      : series && !merge ? 'a sequential drive' : bulb ? bulb.what : rows[0] ?? null;
    return other && `${what} with ${other}`;
  }
  // the recorder told what the picture of the release is (rec.mjs old_several), null for a still
  record_several(what, release = this.release) {
    const { rec } = this.s.storage;
    rec.several = what;
    if (what?.what === 'art') rec.picture_mode = ART_MODE;
    try { this.record_picture(release); } finally { rec.several = rec.picture_mode = null; }
  }
  shot_tv() { return this.shot_property(SHOT_TV) << 16 >> 16; }
  shot_property(id) { return this.s.lab.call(this.s.storage.rec.image.settings, { d0: id, d1: 0, a0: 0 }, null, null, 2000000).d0 & 0xFFFF; }
  // a frame of HDR1 or HDR2 is taken: no picture of its own (the application asks for none, X). S-RELSEQ's last one has
  // the merge recorded
  merge_taken() {
    const held = this.takepic_held, { merge, count, at } = this.aebkt, frame = { release: this.release, tv: this.shot_tv() };
    this.log.push(['aebkt', `${merge}: the frame ${at + 1} of ${count}, the release ${this.release}: no picture of its own`]);
    if (held) { held.used = true; this.takepic_merge.set(held.id, frame); } else this.merge_from.push(frame);
    const end = this.aebkt_next();
    if (!held && end) {
      const frames = this.merge_from.splice(0);
      this.merge_view(frames.map((f) => f.release));
      this.merge_record(frames);
    }
    return end;
  }
  // The plan of the next frame of HDR1 or HDR2, by the firmware's own calculation run once more: it adds the frame's
  // step, and holds the result to the shutter's times, where the bracket is under way and TAKE exposes (src/fw/
  // facts-bracket.mjs mergeBracket; D). TAKE_MAIN sets both there and the lab does not run it, so they are written for
  // this one call. Before the release and after the last frame the plan is a single picture's, as on the camera, where
  // the end of the bracket clears its byte (E144 0x50441657, D)
  merge_plan() {
    const b = this.aebkt, lab = this.s.lab, sim = lab.sim;
    if (!b?.merge || !b.open) return;
    b.base = this.shot_tv();
    const { flag, mode, mode_ref } = ruleOf(lab.image, 'mergeBracket', () => mergeBracket(lab.image));
    const set = [...(flag === null ? [] : [[flag, 1]]), [mode ?? sim.u32(mode_ref), MERGE_PHASE]].map(([at, v]) => [at, v, sim.read(at, 1).slice()]);
    for (const [at, v] of set) sim.write(at, Uint8Array.of(v));
    try { lab.call(EXPOSE_CALC, { d0: 0 }, null, null, 20000000); } finally { for (const [at, , was] of set) sim.write(at, was); }
  }
  // the release's first frame of a merge, and the end of one before its last frame (I: from its first frame again)
  merge_open() { if (this.aebkt?.merge) this.aebkt.open = true; }
  merge_close() {
    const b = this.aebkt;
    if (!b?.merge || !b.open) return;
    Object.assign(b, { open: false, at: 0 });
    this.aebkt_write(this.aebkt_place(b), 0);
    this.expose(true);
  }
  // The merge's file. Its exposure is the plan's before the frames' steps: TAKE's fill gives the merge's
  // record the plan as the bracket started, and REC_IMAGE the file from it (rec.mjs old_several, D), so the plan's Tv,
  // which the shot's record takes, is put there for the time of the record
  merge_record(frames) {
    const tv = this.shot_tv(), last = frames.at(-1).release;
    this.log.push(['aebkt', `the merge of the releases ${frames.map((f) => f.release).join(', ')} (A-HDRMERGE-1), Tv ${frames.map((f) => f.tv).join(', ')}`]);
    this.aebkt_write(SHOT_TV, this.aebkt?.base ?? tv);
    try { this.record_several({ what: 'hdr', frames: frames.length }, last); } finally { this.aebkt_write(SHOT_TV, tv); }
    this.merges_recorded += 1;
  }
  // a frame of a multiple exposure of n is taken. Under control camapp 3 it waits for the application's requests
  // (multi_request); S-RELSEQ counts the releases, and the last has the sum recorded
  multi_taken(n) {
    const held = this.takepic_held, auto = this.s.lab.get(this.drive_ids.multi_auto), frame = { release: this.release, gain: sourceGain({ frames: n, auto }) };
    if (held) { held.used = true; this.multi_shots.set(held.id, frame); return; }
    this.multi_open.push(Object.assign(frame, { plan: SHOT_PLAN.map((id) => this.shot_property(id)) }));
    this.log.push(['cbs', `a multiple exposure: the frame ${this.multi_open.length} of ${n}, the release ${this.release}, no picture of its own`]);
    if (this.multi_open.length < n) return;
    const frames = this.multi_open.splice(0);
    this.multi_add(frames);
    this.record_several({ what: 'multi', frames: n });
  }
  // A multiple exposure left before its last frame: one file of the frames so far, as the application itself asks for one
  // under control camapp 3 (X, E144 and E148: MENU in the shooting screen, PLAY and a turn of the mode dial, each with
  // Mode 4097 for the one frame of two; the setting written to 0 and back alone changes nothing there, and MENU then
  // asks for the file)
  multi_end(why) {
    const frames = (this.multi_open ?? []).splice(0), k = frames.length;
    if (!k) return;
    this.log.push(['cbs', `the multiple exposure ends after ${k} of ${this.multi_n} frames (${why}): a file of what it has`]);
    if (k > 1) this.multi_add(frames);
    // (the shot's record is filled as the picture is recorded: what a turned dial has changed since is put back for it)
    const last = frames.at(-1), was = [[MULTI_SET, this.multi_n], [MULTI_ON, 1], ...SHOT_PLAN.map((id, i) => [id, last.plan[i]])].map(([id, v]) => [id, v, this.shot_property(id)]).filter(([, v, now]) => v !== now);
    for (const [id, v] of was) this.aebkt_write(id, v);
    try { this.record_several({ what: 'multi', frames: k }, last.release); } finally { for (const [id, , now] of was) this.aebkt_write(id, now); }
  }
  // frames taken and no release under way: no callback to come but the rec view's end, no series, no timer
  multi_idle() { return !!this.multi_open?.length && !this.series && this.timer === null && !this.timed.some(([, name]) => !AFTER_RELEASE.includes(name)); }
  // ... at the keys that leave the shooting screen, before the application has them: PLAY's own list then holds the file
  multi_key(cid, action) {
    if (action !== 'down' || !this.shooting || !this.multi_idle()) return;
    if (cid === 'play' || (cid === 'menu' && this.s.lab.state() === STATE_SHOOTING)) this.multi_end(cid.toUpperCase());
  }
  // ... and where the application has put the setting out itself (the mode dial) or left the shooting service another way
  multi_tick() {
    if (this.multi_idle() && (!this.shooting || this.multi_set() !== this.multi_n)) this.multi_end(this.shooting ? 'its setting is off' : 'the shooting service has ended');
  }
  // A-OLDSUM-1: the frames' sum in the place of the last one's view
  multi_add(frames) {
    const views = frames.map((f) => this.views.get(f.release) ?? null), last = views.findLast((v) => v);
    this.log.push(['cbs', `the releases ${frames.map((f) => f.release).join(', ')} added with the gains ${frames.map((f) => f.gain).join(', ')} (2048: 1.0; A-OLDSUM-1)`]);
    if (last) this.views.set(frames.at(-1).release, { ...last, picture: sumPictures(views.map((v) => this.s.picture_frame(v)), frames.map((f) => f.gain)) });
  }
  // S-AEBKT: the bracket as the settings have it now, in the properties the plan reads, where it changed: from its
  // first frame (I: what puts the place back when the bracket is changed is not read). One left in the middle goes on
  // there at the next S2 (X, E143: three short presses take the three frames)
  aebkt_sync() {
    if (['series-single', 'no-aebkt'].includes(this.s.opts.mutant)) return;
    const now = this.aebkt_set(), was = this.aebkt, { auto, frames } = this.drive_ids.bracket;
    if (!now && !was) return;
    if (now && was && now.count === was.count && now.step === was.step && now.merge === was.merge) return;
    this.merge_from = [];
    const had = auto === null ? null : frames.get(this.s.lab.get(auto)) ?? null;
    this.aebkt = now && { ...now, at: 0, lent: !now.hdr && (!!was?.lent || (auto !== null && !(had && had.count === now.count && had.step === now.step))) };
    // (a MODE_AUTOBKT the application has put at another bracket since, HDR's, is left)
    if (auto !== null && (now ? !now.hdr : had)) this.aebkt_group(now);
    this.aebkt_write(this.aebkt_place(now ?? was), 0);
    this.log.push(['aebkt', now ? `${now.merge ?? (now.hdr ? 'HDR bracketing' : 'AE bracket')}: ${now.count} frames, ${now.step}/256 EV` : 'no AE bracket']);
  }
  // Focus BKT's number of shots, or 0: with the lens on the mount native, on S-RELSEQ's release or (docs/model-survey.md
  // finding 215) on the one whose requests S-TAKEPIC keeps, where the application
  // has taken the switch (the number in MODE_BRACKET_MF and the drive at a sequential, with the bracket menu's switch
  // on: X, E144; E148 has no such switch and leaves MODE_BRACKET_MF at 0). A charge time before each frame is TAKE's to
  // wait and stops by name, as does what is not taken, or S-LENS, which has no focus group (release_refused)
  focus_set() {
    const lab = this.s.lab, { focus = null, bracket } = this.drive_ids ??= driveIdsOf(lab.image);
    if (!this.s.lens || (this.takepic_on && !this.takepic_lists()) || !focus || focus.onoff === null || lab.get(focus.onoff) !== 1) return 0;
    if (focus.charge !== null && lab.get(focus.charge) !== 0) return 0;
    return lab.get(bracket.auto === null ? focus.shots : focus.taken);
  }
  // MODE_AUTOBKT's group at the bracket b, or at none (null)
  aebkt_group(b) {
    this.aebkt_write(AEBKT_AUTO.kind, b ? AEBKT_EXPOSE : 0);
    this.aebkt_write(AEBKT_AUTO.count, b ? b.count : 0);
    this.aebkt_write(AEBKT_AUTO.step, b ? b.step : 0);
  }
  // the property of the bracket b's next frame's place
  aebkt_place(b) { return (this.drive_ids.bracket.auto !== null ? AEBKT_AUTO : b.hdr ? AEBKT_HDR : AEBKT_AE).at; }
  aebkt_write(id, v) { this.s.lab.call(PROP_SET, { d0: id, d1: 0, a0: 0, a1: v & 0xFFFF }, null, null, 2000000); }
  // S-AEBKT: a picture is taken: the bracket's next frame, as TAKE counts it, and the plan for it; true at the end of
  // the bracket, where the place is back at 0
  aebkt_next() {
    const b = this.aebkt;
    if (!b) return false;
    b.at = (b.at + 1) % b.count;
    this.aebkt_frames += 1;
    this.aebkt_write(this.aebkt_place(b), b.at);
    if (b.at === 0) b.open = false;
    this.expose(true);
    return b.at === 0;
  }
  // a picture of S-RELSEQ's recorded, and the AE bracket's next frame
  release_picture() {
    if (this.aebkt?.merge) return this.merge_taken();
    const n = this.multi_set(), held = this.takepic_held;
    if (n !== this.multi_n) { this.multi_end('its setting has changed'); this.multi_n = n; }
    if (n) this.multi_taken(n);
    else if (!this.art_set()) this.record_picture();
    else if (held) { held.used = true; this.multi_shots.set(held.id, { release: this.release, gain: null }); }   // (its files at the application's request)
    else this.record_several({ what: 'art' });
    return this.aebkt_next();
  }
  // The sequential drive in use, { ms, left }, or null: the interval 10000 / its speed setting in ms, the arithmetic
  // of TAKE's own wait (E144 0x502a52dd..0x502a52ed: 10000 / the speed, less the time gone since the last frame; X,
  // E143: 100 ms at MODE_CONTINUE_TAKE_SPEED_LOW 100, 500 ms at 20), and the frame limiter's count where it is on
  release_series() {
    if (this.s.opts.mutant === 'series-single') return null;
    const lab = this.s.lab, ids = this.drive_ids ??= driveIdsOf(lab.image), drive = lab.get(ids.drive), rec = ids.records.get(drive);
    // (E148's High Res Shot is no drive: MODE_PIXSHIFT_SR_MENU puts MODE_PIXSHIFT_SR at 1 with the drive at 0 or 30, X)
    if (!rec?.take) {
      const high = ids.highres !== null && lab.get(ids.highres) === 1;
      const series = high ? null : this.aebkt?.merge ?? (this.aebkt?.hdr ? 'an HDR bracketing' : this.focus_set() ? 'Focus BKT' : null);
      if (high) return this.release_highres(ids, `setting ${ids.highres} at 1`);
      // HDR1 and HDR2 on E148, whose application puts the drive at 30, a single picture, for them (X), and asks for the
      // four frames all the same (X, control camapp 3): with no sequential in its settings TAKE's speed is 0
      // (0x502a3a21, D) and its wait none (0x502a501f..0x502a5034, D), so each frame starts at the end of the one
      // before. A self timer's drive is no single picture and stops by name
      if (this.aebkt?.merge && rec?.drive === DRIVE_NORMAL) return { ms: 0, left: Infinity, whole: true };
      if (series) throw new FirmwareError(`S-RELSEQ: ${series} with the drive (setting ${ids.drive}) at ${drive}, no sequential, is not modelled`);
      return null;
    }
    if (rec.highres) return this.release_highres(ids, `the drive's setting ${ids.drive} at ${drive}`);
    // (E148 again: the setting stays at 1 in a sequential drive, X, at drive 11; what the camera takes then is not read)
    if (ids.highres !== null && lab.get(ids.highres) === 1) throw new FirmwareError(`S-RELSEQ: High Res Shot (MODE_PIXSHIFT_SR) (setting ${ids.highres} at 1) in a sequential drive (setting ${ids.drive} at ${drive}) is not modelled`);
    const no = ![CONTINUE_LOW, CONTINUE_HIGH].includes(rec.cont) ? `MODE_CONTINUE_TAKE ${rec.cont}` : null;
    if (no !== null) throw new FirmwareError(`S-RELSEQ: ${no} (the drive's setting ${ids.drive} at ${drive}) is not modelled`);
    const row = rec.cont === CONTINUE_LOW ? 'low' : 'high', own = rec.procap ? ids.procap[row] : null;
    const id = own ? own.speed : ids.speed[row][rec.silent], limit = own ? own.limit : ids.limit[row][rec.silent];
    const speed = id === null ? 0 : lab.get(id), left = limit !== null && lab.get(limit[0]) === 1 ? lab.get(limit[1]) : Infinity;
    if (!(speed > 0 && left > 0)) throw new FirmwareError(`S-RELSEQ: the sequential drive (setting ${ids.drive} at ${drive}): speed ${speed} (setting ${id}), frame limit ${left}: no rate`);
    const shots = this.focus_set();
    if (!own) return { ms: 10000 / speed, left: shots ? Math.min(left, shots) : left, whole: !!this.aebkt?.hdr || shots > 0, ...(shots ? { focus: true } : {}) };
    if (shots) throw new FirmwareError(`S-RELSEQ: ${this.procap_name(ids, drive)} in a Focus BKT is not modelled`);
    if (own.buffer === null) throw new FirmwareError(`S-RELSEQ: ${this.procap_name(ids, drive)}: no setting of its pre-shutter frames`);
    return { ms: 10000 / speed, left, keep: Math.min(lab.get(own.buffer) + 1, left) };
  }
  // High Res Shot on a tripod under control camapp 1 (docs/model-survey.md finding 218): eight frames, one after
  // another however short the press, for one file (high_frame). The application asks for as many under control camapp 3
  // (X, finding 209). That a frame starts where the one before ends is I: the body IS's move and the readout between
  // two are not read
  release_highres(ids, where) {
    const lab = this.s.lab, hand = ids.handheld !== null && lab.get(ids.handheld) === 1, what = `High Res Shot (MODE_PIXSHIFT_SR) (${where})`;
    const no = (why) => { throw new FirmwareError(`S-RELSEQ: ${what} is not modelled${why}`); }, rec = this.s.storage?.rec;
    if (this.takepic_on || ON_LAB_MODEL) no('');
    // (its merge is ISEQ's: ISEQ_PMAI, ISEQ_PPRO and four more, one of them the interface to a second processor by its
    // name, "iseq_pixshift_sr_asic_if" (D, I), which the lab does not run)
    if (hand) no(` in its handheld form (setting ${ids.handheld} at 1; at 0 it is the tripod's): nothing merges its frames`);
    if (this.aebkt || this.focus_set()) no(` in ${this.aebkt ? 'an AE bracket' : 'Focus BKT'}`);
    // (REC_IMAGE's own brackets, which release_refused lets through: what it makes of one in Mode 4108 is not read)
    const bkt = ids.others.find(([name, id]) => REC_BRACKETS.includes(name) && lab.get(id) !== 0);
    if (bkt) no(` with ${bkt[0]} (setting ${bkt[1]}) at ${lab.get(bkt[1])}`);
    const why = rec ? rec.hires_no() : 'no card model (S-CARD) to write its file';
    if (why !== null) no(`: ${why}`);
    return { ms: 0, left: JOB8.frames, whole: true, high: [] };
  }
  // a frame of it has ended: its scene is kept, and after the last one the file is recorded (rec.mjs hires_shot), as
  // the first frame's picture
  high_frame(high) {
    high.push(this.release);
    if (high.length < JOB8.frames) return;
    this.release_tripod = { views: high.map((r) => SC.rawView(this.views.get(r) ?? null)) };
    this.log.push(['cbs', `High Res Shot: ${high.length} frames for one file`]);
    try { this.record_picture(high[0]); } finally { this.release_tripod = null; for (const r of high.slice(1)) this.views.delete(r); }
  }
  procap_name(ids, drive) { return `Pro Capture (MODE_ZERO_TIME_LAG) (the drive's setting ${ids.drive} at ${drive})`; }
  // S-RELSEQ's Pro Capture (docs/model-survey.md finding 209): from S1 on a frame is exposed each interval and
  // TAKE_PROXY keeps the last ones, at most the pre-shutter frames and one more, or the frame limiter's count (E144
  // 0x50297d87, E145 0x50278e2a: the oldest goes while as many are kept, then the new one is added; D); S2 has the
  // kept ones recorded, the oldest first (E144 0x50297ea6, E145 0x50278f39; D), then those that end after it
  // (series_run); S1 up without S2 gives them up (E144 0x50297e66, E145 0x50278ef6; D). The shots free, the third bound
  // there, are not counted here. That the frames start with S1's END_FOCUS, and with no focus as well, is I
  procap_start(from = 0) {
    this.procap = null;
    const lab = this.s.lab, ids = this.drive_ids ??= driveIdsOf(lab.image);
    if (!ids.records.get(lab.get(ids.drive))?.procap || this.s.opts.mutant === 'procap-no-pre') return;
    const series = this.release_series();
    if (!series) return;
    this.procap = { ...series, due: Math.max(from, lab.lab_time()), end: null, open: null, kept: [] };
    this.log.push(['cbs', `S1 down in Pro Capture: a frame each ${series.ms.toFixed(1)} ms, the last ${series.keep} kept for S2`]);
    this.procap_run();
  }
  procap_run() {
    const now = this.s.lab.lab_time();
    for (let q = this.procap ?? null; q !== null;) {
      if (q.end !== null) {                                                        // a frame ends: kept, the oldest given up
        if (q.end > now) return;
        while (q.kept.length >= q.keep) this.procap_drop(q.kept.shift());
        q.kept.push(q.open);
        q.open = q.end = null;
      } else {
        if (q.due > now) return;
        this.expose_release(null, q.due);
        this.procap_frames += 1;
        q.open = this.release;
        this.series_frame(q);
      }
    }
  }
  procap_drop(release) { this.views.delete(release); this.procap_dropped += 1; }
  // S1 up, or the shooting service's end, with no S2: no picture
  procap_end() {
    const q = this.procap ?? null;
    if (q === null) return;
    this.procap = null;
    for (const r of [...q.kept, ...(q.open === null ? [] : [q.open])]) this.procap_drop(r);
    this.log.push(['cbs', 'Pro Capture ends without S2: the frames kept are given up']);
  }
  // S-RELSEQ's sequential drive, in E143's order (X, its own sequence): one START_EXPOSE, a frame each interval while
  // S2 is down, to the frame limiter's count or the end of the AE bracket, no callback between two (E143's END_RECORD and
  // RECORD_DONE_FIRSTIMAGE are REC's, which S-RELSEQ posts at no release); when S2 is up and the frame under way has
  // ended, START_THROUGH_IMAGE_PROCESS and END_EXPOSE; END_SHOOTING_PICTURE and the rec view when S1 is up as well.
  // whole: an HDR bracketing's frames are all taken, however short the press (X, E143: S2 held 120 ms)
  // pre: Pro Capture's frames since S1 (procap_start): the kept ones are recorded now, the one under way at its end
  series_start({ ms, left, keep, whole = false, focus = false, high = null }, pre = null) {
    const now = this.s.lab.lab_time();
    this.series = { ms, left, due: now, end: null, up: this.s.pressed.has('s2') || this.finger_down() ? null : now, shut: false, whole, focus: null, ...(keep && { keep }), ...(high && { high }) };
    if (focus) (this.series.focus = new FocusSeries(this.s, this.plan.av)).first();
    if (!pre) { this.series_frame(); return; }
    this.log.push(['cbs', `S2 in Pro Capture: ${pre.kept.length} frames kept since S1`]);
    for (const r of pre.kept) this.record_picture(r);
    const q = Object.assign(this.series, { due: pre.due, left: left - pre.kept.length });
    if (pre.open === null) return;
    if (q.left > 0) { q.end = pre.end; q.left -= 1; } else this.procap_drop(pre.open);
  }
  // a frame's exposure starts at its due time: the next one is due an interval later, or at its end
  series_frame(q = this.series) {
    q.end = q.due + this.frame_open(q.due, !!(q.keep || q.high)) * 1e9;
    q.due = Math.max(q.due + q.ms * 1e6, q.end);
    q.left -= 1;
  }
  // (a touch release's finger holds S1 and S2 as the keys do: finger_down)
  series_run() {
    const s = this.s, lab = s.lab, s1 = () => s.pressed.has('s1') || this.finger_down();
    for (let q = this.series ?? null; q !== null; q = this.series) {
      if (q.end !== null) {                                                        // the frame exposed ends, its picture
        if (q.end > lab.lab_time()) return;
        if (!q.keep && !q.high) this.shutter_sound?.close(q.end);                 // S-SHUTTERSND
        q.end = null;
        this.delivered += 1;
        if (q.high) this.high_frame(q.high);
        else if (this.release_picture()) q.left = 0;
      } else if (!q.shut && q.left > 0 && (q.up === null || q.whole || q.due < q.up)) {       // the next frame
        if (q.due > lab.lab_time()) return;
        if (q.focus?.next()) q.left = 1;                                           // (at the range's end the last one)
        this.expose_release(null, q.due);
        this.series_frame();
      } else if (q.focus) {                                                        // Focus BKT's last frame is taken
        this.focus_end(q.focus);
        q.focus = null;
      } else if (!q.shut) {                                                        // S2 up, or held on after the last one
        if (q.up === null) return;
        // Pro Capture with S1 kept after the series: frames again for the next S2 (X: E143's own sequence;
        // docs/model-survey.md finding 209)
        if (q.keep && s.pressed.has('s1') && !this.procap) this.procap_start(q.due);
        if (this.defers_to_end() && s1()) return;
        q.shut = true;
        this.delivered += 1;
        this.post_all(s1() ? [['START_THROUGH_IMAGE_PROCESS', 0], ['END_EXPOSE', 0]]
          : [['START_THROUGH_IMAGE_PROCESS', 0], ['END_EXPOSE', 0], ['END_SHOOTING_PICTURE', 0]], false);
        if (!s1()) this.series_end();
      } else {
        if (s1()) return;
        this.delivered += 1;
        this.post_all([['END_SHOOTING_PICTURE', 0]], false);
        this.series_end();
      }
    }
  }
  focus_end(f) {
    this.log.push(['lens', `Focus BKT: ${f.positions.length} frames, the focus at ${f.positions.join(', ')} (the plan's step ${f.step})`]);
    f.back();
  }
  defers_to_end() { return DEFERS_TO_END.includes(MODEL); }
  // the series is over: the rec view, whose end restarts the through image (at MODE_RECVIEW 0 it runs already)
  series_end() {
    this.series = null;
    if (this.s.lab.get(MODE_RECVIEW) !== 0) this.release_recview(0);
  }
  // The self timer of the drive in use, or null: 12 s, 2 s, or the custom one's three settings (src/lab/drive.mjs)
  release_timer() {
    if (this.s.opts.mutant === 'no-selftimer') return null;
    const lab = this.s.lab, ids = this.drive_ids ??= driveIdsOf(lab.image), value = lab.get(ids.drive), rec = ids.records.get(value);
    if (!rec) throw new FirmwareError(`S-RELSEQ: the drive (setting ${ids.drive}) ${value} has no record in its descriptor`);
    if (rec.drive === DRIVE_NORMAL) return null;
    if (rec.drive === DRIVE_SELF) return { left: 1, ms: 1000 * rec.seconds, interval: 0, t0: 0, due: 0 };
    if (rec.drive !== DRIVE_CUSTOM) throw new FirmwareError(`S-RELSEQ: MODE_DRIVE ${rec.drive} (the drive's setting ${ids.drive} at ${value}) is not modelled`);
    const [left, interval, seconds] = [0, 1, 2].map((k) => lab.get(ids.custom + k));
    return { left, ms: 1000 * seconds, interval: 100 * interval, t0: 0, due: 0 };
  }
  // the timer's run of ms: START_EXPOSE and END_SELF_TIMER at its end (E143's order, X)
  timer_start(ms) {
    const t = this.timer;
    t.ms = ms;
    t.t0 = this.s.lab.lab_time();
    t.due = t.t0 + ms * 1e6;
    this.timer_count();
    this.at(ms * 1e6, 'START_EXPOSE');
    this.at(ms * 1e6, 'END_SELF_TIMER');
  }
  // The time left, the halfword getSelfTimerCount answers the GUI's 200 ms polls with (fact 'release'): the timer's
  // length less the whole seconds gone, and 0 with none (X: E143's own word goes 2000, 1000, 0 and 12000 .. 1000, 0)
  timer_count() {
    const t = this.timer, gone = t === null ? 0 : Math.floor((this.s.lab.lab_time() - t.t0) / 1e9);
    this.s.lab.sim.write(RELEASE.self_timer, pack('<H', t === null ? 0 : Math.max(0, t.ms - 1000 * gone)));
  }
  // the timer has run out and START_EXPOSE is posted: a release of its own, with the scene as it is now
  timer_expose() {
    this.timer.left -= 1;
    this.expose_release();
    this.release_expose(this.timer.left === 0);
    if (this.timer.left === 0) this.timer = null;
    else this.timer.due = Infinity;
    this.s.lab.sim.write(RELEASE.self_timer, pack('<H', 0));
  }
  // The application's abort of the timer (MENU or OK, by its own function, fact 'release'): the release ends with no
  // picture, on END_SHOOTING_PICTURE alone (X, E143's own sequence); one that comes while a custom timer's frame is
  // exposed ends it after that frame (I)
  timer_end() {
    this.timer_abort = false;
    const t = this.timer;
    if (t === null) return;
    this.timer = null;
    if (t.due === Infinity) {
      for (const x of this.timed) if (x[1] === 'START_SELF_TIMER') x[1] = 'END_SHOOTING_PICTURE';
      return;
    }
    this.timed = this.timed.filter(([, name]) => name !== 'START_EXPOSE' && name !== 'END_SELF_TIMER');
    this.timer_count();
    this.log.push(['cbs', 'the application aborted the self timer: the release ends with no picture']);
    this.post_all([['END_SHOOTING_PICTURE', 0]], false);
  }
  // the exposure under way: its end after the shutter time in use, with it the release's, then the rec view; or, with
  // frames of a custom self timer to come, the through image and the next timer (E143's callbacks between two frames,
  // X)
  release_expose(last = true) {
    const t = this.frame_open(this.s.lab.lab_time());
    if (!last) {
      for (const name of ['START_THROUGH_IMAGE_PROCESS', 'END_EXPOSE', 'START_SELF_TIMER']) this.at(t * 1e9, name);
      return;
    }
    this.at(t * 1e9, 'END_EXPOSE');
    this.at(t * 1e9, 'END_SHOOTING_PICTURE');
    this.release_recview(t * 1e9);
  }
  // a frame's exposure starts at the lab time ns: its shutter time (s). electronic: Pro Capture's and High Res Shot's,
  // whose records all have the electronic shutter (MODE_ELECTRIC_SHUTTER_ONOFF 1, X on the nine bodies): no count, no
  // click
  frame_open(ns, electronic = false) {
    const sc = this.s.scene, live = sc !== null && sc.liveview;
    if (!electronic) {
      this.s.mec?.step();                                                          // H-MECCOUNT: the mechanism counts it
      this.shutter_sound?.open(ns);                                                // S-SHUTTERSND: the exposure starts
    }
    return live ? SC.exposureOf(sc).shutter_s : DEFAULT_SHUTTER_S;
  }
  // The rec view after a release's end, delay ns from now, as MODE_RECVIEW has it (docs/hle-gaps/4.3.md 4.3.83): its
  // time in 0.1 s, none at 0 (X: E143's own sequence, 1002 ms at 10 and no rec view callback at 0), then the through
  // image's restart, which comes in each case (several GUIs leave the shot on it alone, S-RELSEQ above). At
  // MODE_RECVIEW_AUTO the sequence asks for the playback, which ends the view (REQUEST_PLAY, X on E143). A value of no
  // menu is an error. A touch release's waits for the finger's lift, as E143's own does (X, 4.3.84): the application
  // takes a lift in the rec view as its end (cancelRecview) and tells no gesture (X on E144 and E130)
  release_recview(delay) {
    const v = this.s.opts.mutant === 'recview-500ms' ? RECVIEW_500MS : this.s.lab.get(MODE_RECVIEW);
    if (v === 1 || v > RECVIEW_AUTO || (v > 200 && v < RECVIEW_AUTO)) throw new FirmwareError(`S-RELSEQ: MODE_RECVIEW (setting ${MODE_RECVIEW}) ${v}: no time of the rec view`);
    if (v === 0) { this.at(delay, 'START_THROUGH_IMAGE_PROCESS'); return; }
    if (this.finger_down()) { this.touch_recview = this.s.lab.lab_time() + delay; return; }
    this.at(delay, 'START_RECVIEW');
    if (v === RECVIEW_AUTO) { this.recview_play = true; return; }                      // (tick posts it)
    this.at(delay + v * RECVIEW_UNIT_MS * 1e6, 'END_RECVIEW');
    this.at(delay + v * RECVIEW_UNIT_MS * 1e6, 'START_THROUGH_IMAGE_PROCESS');
  }
  // The rec view ended before its time, in E143's own order (X): 'S1', which goes on to its AF, the through image
  // first; 'key', the application's cancelRecview, the view's end first; 'service', the shooting service's end (PLAY,
  // and the playback REQUEST_PLAY opens), the view's end alone
  recview_end(by) {
    this.recview_cancel = null;
    if (!this.in_recview) return;
    this.recview_play = false;
    this.timed = this.timed.filter(([, name]) => name !== 'END_RECVIEW' && name !== 'START_THROUGH_IMAGE_PROCESS');
    const ends = { S1: ['START_THROUGH_IMAGE_PROCESS', 'END_RECVIEW'], key: ['END_RECVIEW', 'START_THROUGH_IMAGE_PROCESS'], service: ['END_RECVIEW'] }[by];
    this.post_all(ends.map((name) => [name, 0]));
  }
  // S-RELSEQ retired (docs/hle-gaps/4.1.md 4.1.21): on S-TAKEPIC's native route (control camapp 3 with S-TAKERDY and
  // S-TAKEPIC) the native sequence posts every callback of a release itself, from TAKE's and REC's events (S-AFRESULT,
  // S-TAKERDY, S-TAKEPIC, S-TAKECMPL, S-TAKEFREE), and S-RELSEQ posts none: not at S1, not at S2, no movie
  relseq_retired() { return !!this.takepic_on; }
  // S-SEQSTANDBY: S-RELSEQ's release sequence at rest (STANDBY_GATE_RETURN's comment)
  standby() { return !this.s.pressed.has('s1') && !this.s.pressed.has('s2') && !this.finger_down() && !this.timed.length && (this.takepic_due ?? null) === null && this.recording === null && (this.series ?? null) === null; }
  // S-SEQSTANDBY at endShootingService's gate: no release under way (SHOOTING_END_GATE's comment)
  end_rest() {
    return !this.s.pressed.has('s1') && !this.s.pressed.has('s2') && !this.finger_down() && this.recording === null && (this.timer ?? null) === null && (this.bulb ?? null) === null && (this.series ?? null) === null
      && !this.timed.some(([, name]) => name === 'END_SHOOTING_PICTURE');
  }
  // HALF_AF: whether S1 runs an AF, by the sequence parts' own test of the focus mode with the body's ids (halfAfIds:
  // every body of ports.mjs; without them always), or by their AF lock mode (lock_saf: the bodies before E148)
  half_af(ids = halfAfIds()) {
    if (!ids) return true;
    const lab = this.s.lab, prop = (id) => lab.call(PROP_GET, { d0: id }, null, null, 20000).d0 & 0xFFFF, focus = prop(ids.prop);
    if (ids.lock_saf !== undefined) {
      const star = focus === FOCUS_SAF && ids.star !== undefined && ids.star.includes(lab.get(ids.store));
      const mode = star ? LOCK_MODES.star[lab.get(ids.lock_star)] ?? 0 : focus === FOCUS_SAF ? LOCK_MODES.saf[lab.get(ids.lock_saf)] ?? 0
        : focus === FOCUS_CAF ? LOCK_MODES.caf[lab.get(ids.lock_caf)] ?? 0 : focus === FOCUS_MF ? LOCK_MF : 0;
      if (LOCK_OTHER_BUTTON.includes(mode)) return ids.half !== undefined && prop(ids.half) === 1;
      return mode !== LOCK_MF;
    }
    if (focus === FOCUS_SAF) return ids.star.includes(lab.get(ids.store)) ? lab.get(ids.star_start) === 0 : lab.get(ids.saf) === 1;
    return focus === FOCUS_CAF && lab.get(ids.caf) === 1;
  }
  // S-AFRESULT's native route (docs/hle-gaps/4.1.md 4.1.18): TAKE_FOCUS's AF result was published, in the key's step or
  // later under the S1 held (af_native), and the sequence posts START_FOCUS and END_FOCUS itself; S-RELSEQ none
  s1_result(afr) {
    this.af_lock('ready');                                                           // S-AFLOCK (not under camapp 3)
    if (afr.ok) this.af_lock('focus');
    this.log.push(['cbs', 'S1 on S-AFRESULT\'s native route: no S-RELSEQ focus callbacks (the sequence posts its own)']);
    this.osd_native = afr.osd === true;                                              // the firmware's own frame, to S1 up
    if (!this.osd_native) { if (afr.ok) this.af_upload(INDICATOR_FOCUS, [AF_FRAME]); else this.af_upload(INDICATOR_NO_FOCUS, []); }   // S-AFOSD
  }
  // After the session's key step: the release sequence for the shutter stages that went down in it, and a recording
  // started or ended by the application's RECORDING_MOVIE.
  // shooting: whether the shooting service ran as the key went down (S1 in playback ends it and starts the service).
  key(downs, rec_down = false, ups = [], shooting = this.shooting) {
    this.keys_refused = [];                        // for S-SCENE's part of the press (play.mjs scene_key)
    this.takepic_auto_wait();
    const s1_up = ups.includes('s1');
    if (s1_up) this.af_lock('release');            // S-AFLOCK: also when S1 goes up in playback
    if (s1_up) this.afstate_focus = false;         // S-AFRESULT's AF state: the result ends with the half press
    if (s1_up) this.procap_end();
    if (this.live?.open) { this.keys_refused = downs; this.live.key(downs); downs = []; }
    else if (ups.includes('s2') && (this.bulb ?? null) !== null) this.bulb_end();
    const series = this.series ?? null;
    if (series !== null && series.up === null && ups.includes('s2')) series.up = this.s.lab.lab_time();
    // (S2 still down, or the frame under way ends first)
    if (series !== null && !series.shut && downs.length && (series.up === null || series.whole || series.end !== null)) {
      this.log.push(['cbs', `${downs.join(', ')} down in a sequential drive's release: no focus, no release`]);
      this.keys_refused = downs;
      downs = [];
    }
    if (!shooting) {                               // playback: the modules see no release
      if (downs.length) this.log.push(['cbs', `${downs.join(', ')} down without the shooting service: no release`]);
      this.keys_refused = this.keys_refused.concat(downs.filter((k) => k === 's2'));   // (S1 brings the live view back)
      downs = []; ups = [];
    }
    if (downs.length && (this.timer ?? null) !== null) {   // S-RELSEQ's self timer runs on under S1 and S2 (X, E143)
      this.log.push(['cbs', `${downs.join(', ')} down while the self timer runs: no focus, no release`]);
      this.keys_refused = downs;
      downs = [];
    }
    if (downs.length && this.in_recview && !this.relseq_retired()) this.recview_end('S1');
    const afr = this.afresult_step;
    this.afresult_step = null;
    // whether the S1 runs an AF: on S-TAKEPIC's native route whether S-AFRESULT published TAKE_FOCUS's result in the
    // step (the sequence's own focus-mode test, af_result), elsewhere HALF_AF's
    if (downs.includes('s1')) this.s1_af = this.relseq_retired() ? afr !== null : this.half_af();
    if (downs.includes('s1')) this.s1_waits = this.relseq_retired() && !this.s1_af && this.native_cbs_step.has(CBS.START_FOCUS);
    if (downs.includes('s1') && this.s1_af && afr !== null) {
      this.s1_result(afr);
    } else if (downs.includes('s1') && this.relseq_retired()) {
      // S-TAKEPIC's native route with no AF result in the key's step (docs/hle-gaps/4.1.md 4.1.21): the sequence asked
      // no AF (its focus-mode test, no START_FOCUS) or made no take request (its S1 guard refused, or its through
      // image had not started, 4.1.7), so no module has a focus to notify and the sequence posts what its own state
      // gives; S-RELSEQ, retired on this route, posts nothing (S-AFLOCK is not installed under camapp 3)
      this.log.push(['cbs', `S1 on S-TAKEPIC's native route with no AF result in the step (${this.native_cbs_step.has(CBS.START_FOCUS) ? 'no take-ready' : 'no START_FOCUS from the sequence'}): no S-RELSEQ callbacks (retired)`]);
    } else if (downs.includes('s1') && !this.s1_af) {                                // HALF_AF: READY ends with no AF
      this.af_lock('ready');
      this.af_lock('finish');
      this.log.push(['cbs', 'S1 with no half-press AF (the focus mode): no START_FOCUS, no END_FOCUS']);
    } else if (downs.includes('s1')) {
      this.af_lock('ready');                                                         // S-AFLOCK: the sequence's READY
      if (relseq_skip_native(this.native_cbs_step, this.native_shot_started, 'START_FOCUS')) {
        this.log.push(['cbs', 'START_FOCUS skipped: posted natively by the shooting sequence']);
      } else this.post('START_FOCUS');
      const ok = this.focus_ok();
      if (ok) this.af_lock('focus');                                                 // S-AFLOCK: the AF lock
      this.post('END_FOCUS', ok ? 1 : 0);
      if (ok && this.af_stage === 'focus') this.af_lock_post(1);                      // S-AFLOCK: the AF lock's callback
      if (ok) this.af_upload(INDICATOR_FOCUS, [AF_FRAME]); else this.af_upload(INDICATOR_NO_FOCUS, []);   // S-AFOSD
    }
    if (downs.includes('s1') && !this.relseq_retired()) this.procap_start();
    if (ups.includes('s1') && this.s1_af !== false && !this.osd_native) this.af_upload(0, []);   // none after an S1 with no AF
    if (s1_up) { this.s1_af = null; this.s1_waits = false; this.osd_native = false; }
    if (downs.includes('s2') && this.takepic_held?.native) {
      // the still states (take.mjs, 4.1.33): TAKE_MAIN took the request; the capture starts at StlTake's request
      this.log.push(['cbs', 'S2 on the native route\'s still states: no S-RELSEQ callbacks; S-TAKEPIC\'s capture starts at StlTake\'s capture request']);
    } else if (downs.includes('s2') && this.takepic_held && !this.takepic_held.used && this.takepic_due === null) {
      // S-TAKEPIC's native route (docs/hle-gaps/4.1.md 4.1.17): the application sent the take-picture request in the
      // key's step and S-TAKEPIC holds it; the sequence posts its own callbacks (START_EXPOSE at S2, END_EXPOSE on
      // 790, the record's and END_SHOOTING_PICTURE at its standby), S-RELSEQ none
      this.takepic_start('S2 on S-TAKEPIC\'s native route: no S-RELSEQ callbacks (the sequence posts its own)');
      this.tick();
    } else if (downs.includes('s2') && this.takepic_run?.burst) {
      this.log.push(['cbs', 'S2 on S-TAKEPIC\'s native route, a series by one request (command 18): its frames start with the tick']);
    } else if (downs.includes('s2') && this.relseq_retired()) {
      // S-TAKEPIC's native route with no take-picture request held for this S2 (docs/hle-gaps/4.1.md 4.1.21): the
      // sequence sent TAKE no take-picture request in the step (or the last S2's capture is still due), so nothing is
      // exposed and no module notifies a release; S-RELSEQ, retired on this route, posts nothing and the lab records
      // no picture
      // High Res Shot in effect with its handheld setting on, before the OM-1: the application asks for nothing at S2
      // (X on E139, E144 and E148; why is not read), where with it off it asks for its eight frames
      const hr = this.takepic_lists() ? (this.drive_ids ??= driveIdsOf(this.s.lab.image)).highres : null;
      if (hr !== null && this.takepic_due === null && this.s.lab.get(hr) === 1) {
        throw new FirmwareError(`S-TAKEPIC: S2: High Res Shot (MODE_PIXSHIFT_SR) (setting ${hr} at 1): the application asked for no picture; it is not modelled under control camapp 3 on ${MODEL}`);
      }
      // LIVE COMP prepared, and the application asks for no series at S2 (X on E118, E120 and E129; why is not read)
      if (this.take_live?.kind === 'LIVE COMP' && this.take_live.prepares && !this.takepic_run && this.takepic_due === null && this.open_exposure()?.kind === 'LIVE COMP') {
        throw new FirmwareError(`S-TAKEPIC: S2: LIVE COMP: the application asked for no series after its preparation; it is not modelled under control camapp 3 on ${MODEL}`);
      }
      this.log.push(['cbs', `S2 on S-TAKEPIC's native route without a take-picture request${this.takepic_due !== null ? ' (the last capture still due)' : ''}: no release, no S-RELSEQ callbacks (retired)`]);
    } else if (downs.includes('s2')) {
      this.release_start();
    }
    this.native_cbs_step.clear();
    for (const f of this.funcs) this.log.push(['func', `function direct ${f}`]);
    if (this.relseq_retired() && this.funcs.includes(FUNC_RECORDING_MOVIE)) {
      // RECORDING_MOVIE on S-TAKEPIC's native route (docs/hle-gaps/4.1.md 4.1.21, 4.1.27): the application's
      // own function direct, run natively beside the components' movie route (REC at the dial's Movie: MovieOn, the
      // sequence's movie phases, 4.3.45). The movie key handler of the movie standby's table (0x51068c1c, reached
      // from the key dispatch 0x5107e5ed) starts it when the key's events reach the application before the
      // components' event 0x0300001b moves its table on; with the tasks' interrupts taken inside them (H-TASKPSW)
      // they do (X). S-RELSEQ, retired on this route, posts nothing and keeps no recording time
      this.log.push(['cbs', `RECORDING_MOVIE (function ${FUNC_RECORDING_MOVIE}) on S-TAKEPIC's native route: the components' movie route records, no S-RELSEQ callbacks (retired)`]);
      this.funcs = [];
      return;
    }
    if (this.recording !== null && (rec_down || this.funcs.includes(FUNC_RECORDING_MOVIE))) {
      this.recording_end();                        // the movie key ends a recording (the application leaves it below)
      for (const n of MOVIE_STOP) this.post(n);
    } else if (this.funcs.includes(FUNC_RECORDING_MOVIE)) {
      for (const n of this.s.dial_at_movie() && this.s.opts.mutant !== 'no-moviestart' ? MOVIE_START_DIAL : MOVIE_START) this.post(n);
      this.recording = this.s.lab.lab_time();
      this.movsecond_start();
      this.at(1e9, 'UPDATE_SHOOTING_TIME', 1);
    }
    this.funcs = [];
  }
  // a movie is being recorded: S-RELSEQ's, or on S-TAKEPIC's native route the movie module's (S-MOVFRAMES)
  filming() { return this.recording !== null || (this.movframes !== null && this.movframes.stopped === null); }
  // S-RELSEQ's recording is over: its time on the card, no further second
  recording_end() {
    this.card_used_ms += Math.floor((this.s.lab.lab_time() - this.recording) / 1e6);
    this.movsecond_run();
    this.movsecond_stop();
    this.recording = null;
    this.timed = this.timed.filter(([, n]) => n !== 'UPDATE_SHOOTING_TIME');
  }
  // S-RELSEQ, A-RELSEQ-1: the power lever's off ends a recording, after the lever's step (play.mjs switch_input; the
  // mutant no-leverstop does not: the lab until 4.3.96)
  lever_off() {
    if (this.recording === null || this.relseq_retired() || this.s.opts.mutant === 'no-leverstop') return;
    this.recording_end();
    this.movie_phase = MOVIE_PHASE.STOP_SHOOTING_MOVIE;
    this.lever_stops += 1;
    this.log.push(['cbs', `the power lever's off ends the recording: ${MOVIE_STOP.join(', ')} in ${LEVER_STOP_NS / 1e6} ms (A-RELSEQ-1)`]);
    for (const n of MOVIE_STOP) this.at(LEVER_STOP_NS, n);
  }
  // whether a recording's frames are TAKE_MOV's own (--lv-frames on with --mvr native; docs/hle-gaps/4.2.md 4.2.23):
  // the movie module then counts them and runs the time code itself, and S-MOVFRAMES writes neither. Not where MVR_MAIN
  // did not take the recording (E147's REC at P)
  own_frames() { const v = this.s.cpu2?.mvrec; return !!this.take?.thr_frames && !!v && !v.declined; }
  // whether MVR's own tasks (--mvr native, avm) are at a recording's start: its command 21 puts the time left to 0 and has
  // it computed again (0x50447d14, then the query 0x5044871c), which stores it only while the copy's recording byte is 0;
  // with the byte set before that the recorder's next step reads 0 and gives the recording up with the error 40198
  // (0x50468c1f; X). MVR sets the byte itself afterwards (0x50460915, 0x504651ae)
  recorder_starts() {
    const v = this.s.cpu2?.mvrec, m = this.movframes;
    return !!v && !v.declined && m.stopped === null && v.main_state() < v.standby + 2 && this.s.opts.mutant !== 'early-recbyte';
  }
  // the movie module's own mode, its rate code and what a second of it counts (MOVFRAMES_E143's comment)
  movie_speed(M = movFrames()) {
    const sim = this.s.lab.sim, mode = sim.read(sim.u32(M.mode_ptr) >>> 0, 1)[0];
    const of = (words) => words.find(([m]) => m === mode);
    const u16 = (p) => { const b = sim.read(sim.u32(p) >>> 0, 2); return b[0] | b[1] << 8; };
    if (!of(M.rates) || !of(M.kinds)) throw new FirmwareError(`S-MOVFRAMES: the movie module's mode ${mode} is none of ${M.rates.map(([m]) => m)} (its rate getter, E143's 0x5044d53e, answers 0)`);
    const code = sim.read(sim.u32(of(M.rates)[1]) >>> 0, 1)[0];
    // (rec: the request's +14; kind_form 'speed', E147: kinds' word is that, the kind a table's by it and the rate code)
    const kv = u16(of(M.kinds)[1]), rec = M.speed.words ? u16(of(M.speed.words)[1]) : kv;
    return { mode, code, rec, ...movieSpeedOf(M, code, rec, M.speed.words ? kv : undefined) };
  }
  // the size code of a movie mode's setting, as TAKE_MOV reads it for each frame (0x506db0a3, D)
  movie_size(mode) { return this.movie_setting(MOVSECOND_SETTINGS.size, mode); }
  // a byte of the settings, by its kind and element
  movie_setting(id, element = 0) { return this.s.lab.call(SETTINGS_READ, { d0: id, d1: element, a0: 0 }, null, null, 2000000).d0 & 0xFF; }
  // S-MOVFRAMES: the frames counted by now, or by the stop
  movie_frames() { const m = this.movframes; return Math.floor(((m.stopped ?? this.s.lab.lab_time()) - m.t0) / 1e9 * m.fps); }
  // S-MOVLEFT (MOVLEFT_E143's comment): whether it stands in, and the seconds due by now. At the standard movie they are
  // the audio record's callback's. At a kind other than 100 or a recorded rate MVR's start gives the audio record's mode
  // byte 3 (0x50431268..0x50431284, E147 0x5043af4c..0x5043af61, D), so the callback keeps out: up to the rate file_to
  // the movie file's step (0x5045a933, E147 0x5045da23) takes one off at each whole second of the clip's frames, by the
  // callback's own instructions (the rule movieLeft compares them), so the callback runs for it (the lab's mode byte is
  // 0, MVR's start not run); above file_to neither does, the query's variant takes the clip's seconds off
  movleft() { return !!this.movframes && movLeft() !== null && this.s.opts.mutant !== 'no-movleft'; }
  movleft_due() {
    const m = this.movframes, L = movLeft();
    if (m.kind === 100 && m.rec === 0) return Math.floor((this.s.lab.lab_time() - m.t0) / 1e9);
    return m.rec <= L.file_to ? clipSeconds(m.code, this.movie_frames()) : 0;
  }
  // On the bodies of the fact movie_second (movSecond's comment) the recording is S-RELSEQ's, from its
  // START_SHOOTING_MOVIE on: its start puts the recorded time to 0, as the firmware's one reset does (E144 0x503249a9,
  // its store 0x50324a2d, D; the movie module's, which does not run), and sets the recording byte, its end clears it,
  // as the recorder's handlers do, and each whole second runs the callback
  movsecond_start() {
    const T = movSecond(), off = ['no-movframes', 'no-movleft'].includes(this.s.opts.mutant);
    this.movsecond = T && this.s.storage && !off ? { ...T, t0: this.recording, seconds: 0 } : null;
    if (!this.movsecond) return;
    this.movframes = this.movsecond_rate();
    this.s.lab.sim.write(T.time, pack('<I', 0));
    this.s.lab.sim.write(T.rec, pack('<B', T.run));
    this.movleft_byte = true;
    if (this.movframes) this.movfile_start(this.movframes.mode, this.movframes.drop);
  }
  movsecond_stop() {
    const m = this.movframes;
    if (!this.movsecond) return;
    if (m) { m.stopped = this.s.lab.lab_time(); this.movtc_run(); this.movfile_stop(); }   // the time code's end while the byte is set: at 0 its update reads the setting, not the count
    this.s.lab.sim.write(this.movsecond.rec, pack('<B', 0));
  }
  // The recording's rate on those bodies, as S-MOVFRAMES keeps one ({code, kind, rec, fps, t0, ..}), by the movie mode's
  // settings. The code 24 is 23.976 pictures a second but where the fact movie_second_rate has it as 24.00 (true24); it
  // is kept as the table's code then, 23. Null for a slow or quick movie: its pictures and its time are counted another
  // way (E144 0x50326a41, 0x50326aa6), which was not read to its end, so it gets no time code and no file here
  movsecond_rate() {
    const R = movSecondRate(), S = MOVSECOND_SETTINGS, lab = this.s.lab;
    const setting = (id, d1 = 0) => { const v = lab.call(SETTINGS_READ, { d0: id, d1, a0: 0 }, null, null, 2000000).d0 & 0xFFFF; this.s.settle('S-MOVLEFT'); return v; };
    const mode = setting(S.mode), rate = setting(S.rate, mode) & 0xFF, size = setting(S.size, mode) & 0xFF, speed = setting(R.speed.setting, mode);
    const code = rate === 24 && R.true24 !== 'always' && !(R.true24 === 'c4k' && size === 9) ? 23 : rate, fps = MOVFRAMES_E143.fps[code];
    if (!fps) throw new FirmwareError(`S-MOVLEFT: the movie mode ${mode}'s rate code ${rate} is none of 24, 25, 30, 50 and 60`);
    if (speed !== R.speed.normal) { this.log.push(['movie', `movie mode ${mode} is a slow or quick movie (setting ${R.speed.setting} is ${speed}): no time code and no file`]); return null; }
    this.log.push(['movie', `the recording's pictures counted at rate code ${code} (mode ${mode}, size code ${size})`]);
    return { code, kind: 100, rec: 0, fps, mode, drop: setting(S.drop) & 0xFF, t0: this.recording, stopped: null, seconds: 0 };
  }
  movsecond_run() {
    const m = this.movsecond, lab = this.s.lab;
    while (m && this.recording === m.t0 && m.t0 + (m.seconds + 1) * 1e9 <= lab.lab_time()) {
      m.seconds += 1;
      this.movleft_seconds += 1;
      lab.calls(m.fn, {}, undefined, undefined, 5000000);
      this.s.settle('S-MOVLEFT');
      this.pump();
    }
  }
  // the raw count as it is, for the first frame MVR takes itself (mvrec.mjs), or null where there is no time code
  movtc_first() {
    const T = movTimecode(), m = this.movframes;
    return !T || !m || m.rec > T.to ? null : { first: this.s.lab.sim.u32(T.raw) >>> 0 };
  }
  // S-MOVFRAMES, and on the bodies of movie_second S-MOVLEFT with the pictures by lab time (movsecond_rate): the
  // recording's time code (movTimecode's comment), by the movie module's own functions: its start with
  // the first run after the recording's, then the raw count of the frames so far and the display's update wherever it has
  // moved, at the stop the end with the last frame's count (the first frame's is the start's, a frame's is read before
  // it is counted: 0x50449c38). The update puts the raw count to 0 at 24 hours: the count goes on from there
  movtc_run() {
    const m = this.movframes, T = movTimecode(), lab = this.s.lab;
    if (this.own_frames()) { if (m) m.tc = this.s.cpu2.mvrec.tc; return; }
    if (!m || !T || m.rec > T.to || m.tc?.ended || this.s.opts.mutant === 'no-movtimecode') return;
    const call = (fn, d0) => { lab.call(fn, { d0 }, null, null, 5000000); this.s.settle(this.movsecond ? 'S-MOVLEFT (time code)' : 'S-MOVFRAMES (time code)'); this.pump(); };
    const raw = () => lab.sim.u32(T.raw) >>> 0, frames = this.movie_frames(), tc = m.tc ?? { base: 0, first: 0, at: null, ended: false };
    if (!m.tc) { m.tc = tc; call(T.begin, m.rec); tc.base = tc.first = raw(); }
    const last = Math.max(0, frames - 1), at = tc.base + (m.code >= 50 ? last >> 1 : last);
    if (at !== tc.at) {
      lab.sim.write(T.raw, pack('<I', at));
      call(T.update, 1);
      tc.base += raw() - at; tc.at = raw();
    }
    if (m.stopped !== null) { tc.ended = true; call(T.end, tc.at); }
  }
  movleft_run() {
    this.movsecond_run();
    this.movtc_run();
    const m = this.movframes, lab = this.s.lab, L = movLeft();
    while (this.movleft() && m.stopped === null && m.seconds < this.movleft_due()) {
      m.seconds += 1;
      if (L.words.some((a) => lab.sim.u32(a) === 0)) continue;
      this.movleft_seconds += 1;
      lab.calls(L.second, { a0: L.record }, undefined, undefined, 5000000);
      this.s.settle('S-MOVLEFT');
      this.pump();
    }
  }
  // S-SNDLEVEL: the ends of the readouts asked for before this tick
  sound_level() {
    const due = this.s.opts.mutant === 'no-sndlevel' ? 0 : this.sound_due;
    this.sound_due = 0;
    for (let i = 0; i < due; i++) {
      this.sound_answers += 1;
      this.delivered += 1;
      this.log.push(['sound', 'the level readout\'s end']);
      this.s.lab.call(SOUND_LEVEL.end, null, null, null, 5000000);
      this.s.settle('S-SNDLEVEL');
      this.pump();
    }
  }
  // S-MOVFILE: a recording starts (at S-MOVFRAMES' start, inside the firmware's own code: only reads here). Its picture
  // is S-SCENE's of now (null: black), its time code the raw count the movie module's own start gave the first frame
  // (movtc_run), its sound every slot the audio port's RX finishes from now to the stop. The time code's store as it is
  // now is the display's last (in Free Run up to a poll old): it serves the mutant no-movtimecode alone
  // (on the bodies of movie_second it starts with S-RELSEQ's recording, drop the drop frame setting's byte)
  movfile_start(mode, drop = null) {
    const F = movFileFacts(), sim = this.s.lab.sim, port = sim.m.devices.audio, now = this.s.lab.lab_time();
    this.movfile = null;
    if (!F || !this.s.storage || this.s.opts.mutant === 'no-movfile') return;
    const sc = this.s.scene, tc = F.tc === null ? { seconds: 0, frame: 0, drop } : { seconds: sim.u32(F.tc.store) >>> 0, frame: sim.read(F.tc.store + 4, 1)[0], drop: sim.read(sim.u32(F.tc.drop) >>> 0, 1)[0] };
    const v = { F, mode, tc, sound: null, stopped: false, view: sc?.liveview ? this.movfile_view(now / 1e9) : null, looks: [], key: null };
    if (v.view) v.key = liveKey(this.s, sc);
    this.movfile = v;
    if (!port) return;
    port.rxTap = (t0, at, bytes, f) => {
      const s = v.sound ??= { rate: f.rate, channels: f.channels, bytes: f.bytes, runs: [], length: 0 };   // (length: the runs' bytes)
      if (s.rate !== f.rate || s.channels !== f.channels || s.bytes !== f.bytes) throw new FirmwareError(`S-MOVFILE: the audio port's RX format changes from ${s.rate} Hz x ${s.channels} x ${s.bytes} to ${f.rate} Hz x ${f.channels} x ${f.bytes} in a recording`);
      // a recording outside Movie has RX for the time a headphone is plugged in, from about 0.1 s after its start (X)
      this.movfile_fill(port, s, t0);
      if (bytes.some((b) => b !== 0)) s.runs.push(bytes);
      else if (typeof s.runs.at(-1) === 'number') s.runs[s.runs.length - 1] += bytes.length;                                    // a silence is kept as its length
      else s.runs.push(bytes.length);
      s.length += bytes.length;
    };
  }
  // the view of a recording's picture as the scene is now, a moving one where it was at the time t (s)
  movfile_view(t) {
    const sc = this.s.scene, { open, ...camera } = sc.exposure.camera ?? {}, exposure = { ...sc.exposure, ...(sc.exposure.camera && { camera }) };   // (open: the live view's aperture before the recording)
    const light = liveLight(this.s);
    return { scene: structuredClone({ ...sc, exposure, captures: [], clips: [] }), t, frame_no: sc.frame_no + 1, ...(light && { light }) };
  }
  // S-MOVFILE: the picture has changed since the recording's last look at it, its light or its exposure (film_light): a
  // view more, kept with its chunk. Of those between two chunks of the file, the first of which shows it, the last. The
  // scene's movement is none (movfile.mjs: no motion is recorded). The mutant movfile-oneview keeps the first view alone
  // (test/test_aesmooth.mjs's control)
  movfile_look() {
    const v = this.movfile, sc = this.s.scene, m = this.movframes;
    if (!v?.view || v.stopped || !sc?.liveview || !m || this.s.opts.mutant === 'movfile-oneview') return;
    const key = liveKey(this.s, sc);
    if (key === v.key) return;
    v.key = key;
    const chunk = Math.ceil((this.s.lab.lab_time() - m.t0) / 1e9 * m.fps / CHUNK_PICTURES[m.code]);
    if (v.looks.at(-1)?.chunk === chunk) v.looks.pop();
    v.looks.push({ chunk, view: this.movfile_view(v.view.t) });
  }
  movfile_stop() {
    if (!this.movfile) return;
    const v = this.movfile, port = this.s.lab.sim.m.devices.audio;
    v.stopped = true;
    if (!port) return;
    port.rxTap = null;
    if (v.sound && port.recording === null) this.movfile_fill(port, v.sound, this.s.lab.lab_time());   // RX ended before the recording
  }
  // S-MOVFILE: the recording's sound for a time RX did not run (movfile_unheard's comment): from the end of the track s
  // so far, which keeps the picture's time in whole samples, to t. A gap below 1 ms is the slots' rounding, no pause
  movfile_fill(port, s, t) {
    const t0 = this.movframes.t0, frame = s.channels * s.bytes, have = s.length / frame;
    const want = Math.round((t - t0) / 1e9 * s.rate);
    if (this.s.opts.mutant === 'movsound-unplaced' || want - have < s.rate / 1000) return;
    for (const r of this.movfile_input(port, s, t0, have, want)) { s.runs.push(r); s.length += typeof r === 'number' ? r : r.length; }
  }
  // the sound input's source as it is now, or silence, as the samples from to to of a track that starts at t0. port: the
  // audio port, whose gains are not applied, or movsound's {sound, gained} on the bodies of movie_second
  movfile_input(port, f, t0, from, to) {
    const frame = f.channels * f.bytes, part = f.rate / 10, runs = [];
    if (!port?.sound) return [(to - from) * frame];
    for (let i = from; i < to; i += part) { const b = new Uint8Array(Math.min(part, to - i) * frame); port.sound.fill(b, t0 + i / f.rate * 1e9, f, port.gained ?? false); runs.push(b); }
    return runs;
  }
  // S-MOVFILE: the sound of a recording during which the port's RX did not run. At REC outside Movie the only reader the
  // lab runs is UI_OUT's monitor for a plugged-in headphone (0x5014fabd); on the camera the movie module asks AUD_MAIN
  // for the recorder's own sound (0x5043143f, 0x50431218), which waits for the AVM recorder: so the sound input's source
  // as it is at the stop, or silence, over the whole recording, in the format of MODE_AUDIO_QUALITY (4.5.8)
  movfile_unheard(port, m, quality) {
    const f = quality === 1 ? { rate: 96000, channels: 2, bytes: 3 } : { rate: 48000, channels: 2, bytes: 2 };
    return { ...f, runs: this.movfile_input(port, f, m.t0, 0, Math.round((m.stopped - m.t0) / 1e9 * f.rate)) };
  }
  // S-MOVFILE on the bodies of movie_second, whose audio driver does not run or, with --audio on, is not asked to record
  // in a movie (X: the port's RX does not start): the sound input as movfile_input takes it,
  // with the gain the recording level gives the built-in microphone there (A-SOUNDIN-3: the PGA's codes at the level
  // against those at level 0), or none with a plug in the microphone jack (A-SOUNDIN-1). The settings are read as they
  // are at the stop. Null, a silence: no input came, or the movie module asks for the recorder's sound muted (mute_flg)
  movsound() {
    const s = this.s, lab = s.lab, sound = s.sound_in;
    if (!sound?.source || !movSound(lab.image)) return null;
    const read = (id, d1 = 0) => { const v = lab.call(SETTINGS_READ, { d0: id, d1, a0: 0 }, null, null, 2000000).d0 & 0xFFFF; s.settle('S-MOVFILE'); return v; };
    const gate = read(MOVSOUND.gate);
    if (gate !== 1) { this.log.push(['movfile', `S-MOVFILE: MODE_MOVIE_RECORD_SOUND is ${gate}: the sound is silence`]); return null; }
    this.movsound_gain = null;
    if (!s.jack_in(MIC_JACK)) {
      const level = read(MOVSOUND.level) << 16 >> 16;
      if (level < -10 || level > 10) throw new FirmwareError(`S-MOVFILE: the recording level ${level} is not -10 to 10`);
      this.movsound_gain = MOVSOUND.codes.map((id) => MOVSOUND.step * (read(id, level + 10) - read(id, 10)));
      this.movsounds += 1;
    }
    return { sound, gained: { gain: () => this.movsound_gain } };
  }
  // S-MOVFILE: the stopped recording's file, once the firmware's code of the stop has returned and FILECLBK waits
  movfile_run() {
    const v = this.movfile, m = this.movframes, s = this.s, lab = s.lab, st = s.storage;
    if (!v?.stopped || !st.idle()) return;
    this.movfile = null;
    const F = v.F, say = (what) => this.log.push(['movfile', `S-MOVFILE: ${what}`]);
    if (s.cpu2?.mvrec?.filmed(m.t0)) { say('no file of the lab\'s: the recorder\'s own tasks write one (--mvr avm)'); return; }
    let frames = Math.floor((m.stopped - m.t0) / 1e9 * m.fps);
    const [, whole, few] = F.least === null ? [m.code, 1, 1] : F.least.find(([c]) => c === m.code), least = m.rec >= FEW_RATE ? few : whole;
    if (frames < least) { say(`${frames} frames, fewer than the ${least} the movie recorder keeps at rate code ${m.code}: no file`); return; }
    const setting = (id, d1 = 0) => { const r = lab.call(SETTINGS_READ, { d0: id, d1, a0: 0 }, null, null, 2000000).d0 & 0xFF; s.settle('S-MOVFILE'); return r; };
    const drive = st.f.slots ? setting(F.settings.slot) : 0, code = setting(F.settings.size, v.mode), size = MOV_SIZES[code];
    if (drive > 1) throw new FirmwareError(`S-MOVFILE: the movie's slot setting is ${drive}, neither 0 nor 1`);
    if (!size) throw new FirmwareError(`S-MOVFILE: the picture size code ${code} of movie mode ${v.mode} is none of ${Object.keys(MOV_SIZES)}`);
    if (!this.slot_mounted(drive)) { say(`no card mounted in slot ${drive + 1}: no file`); return; }
    if (v.tc.drop !== 1 && v.tc.drop !== 2) throw new FirmwareError(`S-MOVFILE: the drop frame setting's byte is ${v.tc.drop}, neither 1 nor 2`);
    // (the bodies of movie_second first: with --audio on they have a port too, whose RX does not run in a movie)
    const port = lab.sim.m.devices.audio;
    let track = m.kind !== 100 ? null : v.sound ?? (this.movsecond ? this.movfile_unheard(this.movsound(), m, F.quality === null ? 0 : setting(F.quality))
      : port ? this.movfile_unheard(port, m, setting(AUDIO_QUALITY)) : null);
    // MODE_MOVIE_RECORD_SOUND (setting 102, property 35729), which the module reads for the recorder's sound (0x50431288),
    // is 1 here on E143, E146 and E147 (movsound reads it on the others): the settings' own rule (record 0x505c09f8, D)
    // sets it at REC outside Movie, and at Movie where the
    // recording's rate is the playback's, the only kind with a track here; X, test/test_movfile.mjs
    // whole chunks of pictures on the bodies whose recorder has least frames (E143, E146, E147; movfile.mjs
    // wholeChunks), and the sound no longer than they are. The others' chunks are not read (?)
    if (F.least !== null && frames !== wholeChunks(m.code, frames)) {
      frames = wholeChunks(m.code, frames);
      const [scale, delta] = MOV_RATES[m.code];
      if (track) track = { ...track, runs: headOf(track.runs, Math.ceil(frames * delta / scale * track.rate) * track.channels * track.bytes) };
    }
    // the body's type code (camera state 25937, X: S0095 on E143), as the firmware's own readers take it, a byte a call
    // (D: 0x5044c451..0x5044c481). Movie Edit takes no movie with another in the first 8 bytes of the name (0x50c3816b)
    const type = String.fromCharCode(...Array.from({ length: 8 }, (_, i) => setting(TYPE_CODE, i))).replace(/\0+$/, '');
    if (type && !/^[A-Z][0-9A-Z]{3,7}$/.test(type)) throw new FirmwareError(`S-MOVFILE: the body's type code reads ${JSON.stringify(type)}`);
    let mov = null;
    const make = () => {
      const frame = s.picture_frame(v.view, size), small = (to) => { const f = shrunk(frame, to); return { size: to, jpeg: jpegOfFrame(f, this.play_native ? { dht: this.play_native.dht } : {}) }; };   // A-JPEGDHT-1: the player's view parses the thumbnail as a still's (0x50429055)
      // (the raw count is the time code track's sample: whole frames from 0, 0x50449d24; 0 at a recorded rate that has no
      // time code, 0x5044efa6 above T.to)
      const T = movTimecode(), first = m.tc ? m.tc.first : T && m.rec > T.to ? 0 : null;
      // (the sound only of a movie at its own speed, I: a slow or a quick one's would not last as long as its picture)
      // (the picture of the file's chunk k: the last view until then. The chunks are asked for in their order, so only the
      // last frame is kept, 16 MB at 3840 x 2160)
      let had = { view: v.view, frame };
      const shown = v.looks.length === 0 ? null : (k) => {
        const view = v.looks.findLast((l) => l.chunk <= k)?.view ?? v.view;
        if (view !== had.view) had = { view, frame: s.picture_frame(view, size) };
        return had.frame;
      };
      mov = movFile({ code: m.code, frames, frame, shown, sound: track, tc: { ...v.tc, first, drop: MOV_DROP(v.tc.drop, m.code) }, clock: this.clock().date, model: `${type ? type.padEnd(8, '\0') : ''}om-emu ${MODEL}`, thumb: small(MOV_THUMB), screen: small(MOV_SCREEN),
        vendor: ruleOf(lab.image, 'movieVendor', () => movieVendor(lab.image)) });
      return mov;
    };
    let file = null;
    try { file = st.write_movie(F, drive, make); } catch (e) {
      if (!(e instanceof MovLimit)) throw e;
      say(`the recording is longer than the file can hold (${e.message}): no file`);
    }
    if (!file) return;
    this.movfiles += 1;
    const { video, sound } = mov;
    say(`${file.path}, ${file.size} bytes: ${video.frames} frames of ${size.join(' x ')} at ${video.scale}/${video.delta}, ${sound ? `${sound.samples} samples at ${sound.rate} Hz` : 'no sound'}, time code from ${mov.start}`);
  }
  // After lab time passed (an idle slice, a step): the replies, and every timed post that is due; then, on a body whose
  // chains sleep (src/lab/play.mjs chain_sleeps: E146, E147), H-CHAINREST through the chains those started.
  // S-MOVAFRUN: the subject's AF has run on a frame, for TAKE_FOCUS's wait
  movafrun_run() {
    const { lab } = this.s, tid = this.take?.focus_tid, { nk } = lab;
    if (this.movafrun_at === null || lab.lab_time() - this.movafrun_at < MOVZOOM_FRAME_NS) return;
    this.movafrun_at = null;
    const id = unpack('<h', lab.sim.read(this.object_af.flag, 2))[0], [state, kind, , on] = unpack('<HHHh', lab.sim.read(nk.tcb(tid) + K.TCB_STATE, 8));
    if ((state & 0xF) !== 4 || kind !== FLAG_WAIT || on !== id) return;                             // (a run's end that came by itself)
    const [rc] = nk.svc('set_flg', { d0: id, d1: OBJECT_AF_BIT }, null, 200000);
    if (rc !== K.E_OK) throw new FirmwareError(`S-MOVAFRUN: set_flg(${id}, ${h8(OBJECT_AF_BIT)}) = ${rc}`);
    this.movafrun_waits += 1;
    this.s.settle('S-MOVAFRUN');
  }
  tick() {
    this.s.cpu2?.mvrec?.film(this.movframes);      // (--mvr avm: the recording's frames)
    this.takepic_auto_wait();                      // (S2 with S1: after the AF)
    this.movafrun_run();
    // (before the replies: they run on for 450 ms when the power lever stopped the recording, and 110 ms later the
    // application has unmounted the card, X)
    this.movfile_run();
    const d0 = this.delivered;
    this.pump();
    this.sleeper?.tick();
    this.plan_follow();                                                            // S-EXPOSE on a setting screen
    this.ae_loop();                                                                // S-AELOOP
    this.film_light();
    this.smooth_run();                                                             // S-AESMOOTH
    this.s.scene_light?.live?.tick();                                              // A-WBMOV-1
    this.movfile_look();                                                           // S-MOVFILE
    this.movleft_run();
    this.movie_run();
    this.playrec.tick();                                                           // H-PLAYREC
    this.play_native?.tick();                                                      // H-EVENTRING
    const t = this.s.lab.lab_time();
    for (const [event, due] of [...this.long_timers].sort((a, b) => a[1] - b[1])) {
      if (due > t) continue;
      this.long_timers.delete(event);
      if (!this.sleeper && (event === SLEEP_EVENT || event === DEEP_OFF_EVENT)) { this.kept_awake += 1; continue; }   // H-AWAKE
      this.delivered += 1;
      this.log.push(['timer', `long timer ${h8(event)} ran out`]);
      this.s.lab.call(MODULE_EVENT_PUBLISH, { d0: event, d1: 0 }, null, null, 50000000);
      this.s.settle('S-LONGTIMER');
      this.pump();
    }
    if (this.timer_abort) this.timer_end();
    this.live?.tick();
    if (this.recview_cancel) this.recview_end(this.recview_cancel);
    // MODE_RECVIEW_AUTO: the playback asked for in the rec view, with no shutter key or finger down (E143's rec view
    // starts only as S2 goes up, X; before that the application refuses the shooting service's end, X on E129, E140 and
    // E142)
    if (this.recview_play && this.in_recview && !this.s.pressed.has('s1') && !this.s.pressed.has('s2') && !this.finger_down()) {
      this.recview_play = false;
      this.post('REQUEST_PLAY');
    }
    this.sound_level();
    this.s.fwupdate?.tick();                                                       // H-FWUPSTART
    if (this.wifi_native) this.wifi_native.tick(); else this.wifi_tick();
    this.qr_tick();                                                                // S-QRPAGE
    this.boot_done();
    this.drain_cpu3();
    // S-TAKEPIC's native route: a take-picture request held outside a shutter key's step, whose capture has not
    // started (a touch release: the sequence's own S1 and S2, the take API's controls 0x20 and 0x40 and then
    // takePicture's command 11, with no key down; docs/hle-gaps/4.3.md 4.3.40). The key step's own (S2) starts in
    // key(), which runs before the step's tick
    const held = this.takepic_held;
    if (held && !held.native && !held.used && !held.captured && this.takepic_due === null) {
      this.takepic_start('a take-picture request held with no S2 in its step (a touch release) on S-TAKEPIC\'s native route: its capture starts');
    }
    this.touch_release();                                                          // S-RELSEQ: the touch shutter's
    this.take?.dark_tick();                                                        // S-TAKEPIC: a High Res Shot's dark frame
    this.take?.uhs_tick();                                                         // S-UHSCAP: a burst's next frame
    this.take?.thr_tick();                                                         // S-THRSRC: the through image's
    const now = this.s.lab.lab_time();
    if (this.takepic_due !== null && this.takepic_steps !== null) this.takepic_step(now);
    if (this.takepic_due !== null) this.takepic_run?.live?.tick(Math.min(now, this.takepic_due - 1));
    if (this.takepic_due !== null && this.takepic_due <= now) this.takepic_capture(this.takepic_due);   // S-TAKEPIC
    this.takepic_run_tick(now);                                                    // and the series' next frames
    if (this.recview_due !== null) {                                               // S-RECVIEW on the native route
      const on = this.recview_due;
      this.recview_due = null;
      if (!on) this.takepic_route = false;
      if (on !== this.recview_native) {
        this.recview_native = on;
        if (on) this.recview_native_holds += 1;
        this.log.push(['cbs', `the sequence's ${on ? 'REQUEST_DISPLAY_RECVIEW' : 'END_RECVIEW'}: S-RECVIEW ${on ? 'holds the capture\'s frame' : 'ends'} (S-TAKEPIC's native route)`]);
        this.s.scene_recview?.(on);
      }
    }
    if (this.timer !== null && now < this.timer.due) this.timer_count();
    if (this.procap) { if (this.shooting) this.procap_run(); else this.procap_end(); }
    this.multi_tick();
    this.series_run();
    while (this.timed.length && this.timed[0][0] <= now) {
      const due = this.timed[0][0], batch = [];
      while (this.timed.length && this.timed[0][0] === due) batch.push(this.timed.shift());
      this.delivered += batch.length;
      if (this.shutter_sound && batch.some(([, name]) => name === 'END_EXPOSE')) this.shutter_sound.close(due);   // S-SHUTTERSND: it ends
      this.post_all(batch.map(([, name, param]) => [name, param]));
      if (this.timer !== null) {                                                   // S-RELSEQ's self timer
        if (batch.some(([, name]) => name === 'START_EXPOSE')) this.timer_expose();
        else if (batch.some(([, name]) => name === 'START_SELF_TIMER')) {          // a frame of a custom one is taken
          this.release_picture();
          this.timer_start(this.timer.interval);
        }
      }
      for (const [, name, param] of batch) if (name === 'UPDATE_SHOOTING_TIME' && this.recording !== null) this.at(1e9, name, param + 1);
    }
    if (this.mdet) this.mdet.tick();                                                // S-TAKEMDET, S-TAKEFRAME's subject bit
    else this.subject?.tick();                                                      // S-SUBJECT
    this.s.cpu3?.face?.tick();                                                      // S-TAKEFACE
    // H-CHAINREST after the tick's deliveries (play.mjs chain_rest): each reply or post above ran its chain in a settle,
    // at one lab time. On E143 a chain of the application's that a reply starts runs to its end in that settle (the
    // next request's reply comes in the same pump); on E146 and E147 the touch driver's wake sleeps 1 ms inside it (the
    // GUI's or an event task's draw: the panel's open, a gesture mask's set), so the settle ended with the task asleep
    // and the chain's next request, and its reply, waited for the next tick: one hop of the chain per idle slice or step
    // (X: under control camapp 3 with CPUs 2 and 3 native, TAKE's power-on through start after the start's step took
    // about ten 100 ms slices on E146, one on E143; in one 6 s slice the shooting screen's last draw came at the next
    // slice). So lab time runs on through those sleeps here as after the start's step, with the replies delivered
    // after each 1 ms; where the rest ran, a DISPLAY vsync wait it ended in is settled on as a settle's would be
    // (K-DISPVSYNC's rule (1), docs/hle-gaps/4.1.md 4.1.39)
    if (this.delivered !== d0) {
      const chain = this.s.chain_rest('tick');
      if (chain.slices) this.s.vsync_rest('tick: H-CHAINREST');
    }
  }
  // the static tasks with the application's event task entry
  event_tids() { return [...this.s.lab.nk.tasks()].filter(([, [e]]) => e === CA_EVENT_TASK).map(([t]) => t); }
  take_log() { const out = this.log; this.log = []; if (this.take) for (const [k, d] of this.take.take_log()) out.push([`take ${k}`, d]); return out; }
  status() {
    return { started: this.started, recview_pending: this.timed.some(([, n]) => n === 'END_RECVIEW'), pending: this.timed.map(([, n]) => n),
      recording_s: this.recording === null ? null : +((this.s.lab.lab_time() - this.recording) / 1e9).toFixed(1),
      card_used_s: +(this.card_used_ms / 1000).toFixed(1), card_images: this.card_images(),
      ...(this.play_unshown ? { play_unshown: this.play_unshown } : {}), ...(this.movie_play || this.movies_played ? { movie_play: { playing: this.movie_play?.path ?? null, pictures: this.movie_pictures, played: this.movies_played, mode: this.movie_play?.player.mode ?? null, sound: this.movie_heard } } : {}),
      components: this.native_tra ? (this.boot_finished ||= this.boot_objects().some(([[name], o]) => name === 'CtgStl_StillImageShooting' && this.s.lab.sim.u32(o + RX_STATE) !== 3)) : this.boot_finished,
      ...(this.native_tra ? { native_tra: true } : {}),
      reactive: this.reactive === null ? null : h8(this.reactive),
      // the subject frames shown: from MDET's own table where MDET_DL runs (source 'mdet'), else S-SUBJECT's
      ...(this.mdet?.used ? { subject: this.mdet.frames_status(), mdet: this.mdet.status() } : this.subject?.used ? { subject: this.subject.status() } : {}) };
  }
}
