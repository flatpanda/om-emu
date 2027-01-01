#!/usr/bin/env node
// The firmware-free tier of bin/test.mjs: the tests that need no firmware image and nothing under emu/out/, so they run
// on any checkout with node (npm run test:fast, a few seconds; npm run test:pure adds --facts). The recorded ISA vectors
// (test/fixtures/isa_vectors.json) on both engines, the core's two tiers in lockstep and its length tables
// (test_core.mjs), the pure sha256, the router's request bodies, the browser player's driver, result box and page
// after a stop, the players' Card panel and session options (the card's reader, the card routes on a headless
// Player, the browser's S-NVRAM host and its OPFS directories per build, the page's creative_dial), the scene stand-in's model, the decode-cache checks, the command-line parser of the checks and tools
// (test_args.mjs), the worker purity rule (and no py-prefixed module or name), the firmware rules of
// src/fw/facts.mjs (test_facts.mjs: firmware-optional, opt-in via --facts or npm run test:facts because scanning
// unpacked/ takes ~2 min locally) and
// the firmware map's units (test_fwmap.mjs: the machine's coverage option off and on, fwmap's decoder against the
// interpreter's transfer forms, the coverage union, the block aggregation), the SCPU's clock, ports and link
// (test_scpu.mjs) and its events and alarms before the OM-1 (test_scpuold.mjs, a child per board), the HDMI port's device
// and sink (test_hdmi.mjs), the kind-3 VSC's COMPOSE on E122's and E118's boards (a
// child per board, test_vsc3.mjs), kind 2's IMG planes on E137's board (test_vsc2img.mjs), both kinds' highlight unit
// (test_hilight2.mjs hilight2Units, A-HILIGHT-3), its peaking unit (test_peaking2.mjs peaking2Units, A-PEAK-2), its
// AF frame's plane (test_afplane2.mjs afPlane2Units, A-AFPLANE-2) and
// OSD level (test_evflevel2.mjs evfLevel2Units, A-EVFLEVEL-2), the accelerometer stand-in's sample
// (test_acc.mjs), the SD card model (SDHC and SDXC) and the FAT and exFAT readers (test_storage.mjs), the host's
// writer of the card's FAT32 and exFAT volumes read back by those readers, and bin/card.mjs on a card the test makes
// (test_cardfs.mjs cardfsUnits, cardCliTests), the header put before a plain JPEG for playback (test_playphoto.mjs),
// the index view's and the calendar's pages and answers in playback (test_playold.mjs playIndexUnits), the sweep of
// playback's keys' judge (test_playsweep.mjs playSweepUnits),
// S-SUBJECT's subject boxes and transform (test_subject.mjs), the DML engine's register file (test_mdet.mjs dmlUnits,
// S-DML), its network (test_dmlnet.mjs dmlNetUnits, --dml net), the PDT / TRC unit's register file (test_pdt.mjs pdtUnits, S-PDT),
// the A53's ISC node-4 service against the oracle's recorded exchanges (test_a53isc.mjs a53iscUnits, S-A53ISC),
// the station on the camera's Wi-Fi without a camera (test_wifipeer.mjs wifipeerUnits, S-WIFIPEER),
// the remote and the phone on its Bluetooth without a camera (test_blepeer.mjs blepeerUnits, S-BLEPEER),
// the EMS1 engine's register file (test_ems1.mjs ems1Units, S-EMS1), a handheld High Res Shot's merge (test_hireshand.mjs
// handUnits), its and the tripod's frame of 14 bits (test_hiresraw.mjs hiresRawUnits),
// the IS controller's six GIO pins and their interrupt group, the controller's
// side of the link (test_ismcu.mjs isPinsUnits, isMcuUnits), its driver's record in a picture (test_isnote.mjs), a boot's own
// devices (test_boot.mjs bootUnits),
// the dial encoder block's registers and IRQ 318 (test_encoder.mjs encoderUnits, A-ENC-1),
// the other cores' reset entries in synthetic heads (test_corestart.mjs coreStartUnits, src/fw/facts-cores.mjs coreStarts),
// CPU 1's start up to its command loop in a synthetic block (test_cpu1boot.mjs cpu1BootUnits, src/fw/facts-cores.mjs cpu1Boot),
// the OSD engine's picture runs across a row end (test_osdwrap.mjs osdWrapUnits, A-BMPWRAP),
// the imgpro unit's register file and fills (test_imgpro.mjs imgproUnits, S-IMGPRO) and the older boards' layout of it
// (imgproOldUnits),
// the RAW codec's register file (test_raw.mjs cicUnits, S-CIC; the older boards', test_cic_old.mjs cicOldUnits),
// its stream (test_ciccodec.mjs), its independent reader and the scene in a RAW frame (test_orfscene.mjs orfUnits),
// the camera's suspend: the DRAM controller's words, the A/D converter's scan, the rules (test_suspend.mjs suspendUnits),
// the pipeline block, its codec and domain switch on the older boards (test_imgpipeold.mjs imgpipeOldUnits, imgpipeOldPrograms),
// its encode (test_imgencold.mjs, S-IMGENCOLD) and its colour program (test_imgcolold.mjs),
// the serial NOR flash's read DMA (test_snor.mjs snorUnits, S-SNOR) and the fetch guard of the sections still to load
// (stagedUnits),
// the image engine's register file (test_dspeng.mjs dspengUnits, S-DSPENG), the mean of Live ND's frames and its job's
// window (test_livend.mjs ndUnits, S-NDSUM), Live GND's filter and its jobs' windows
// (test_livegnd.mjs gndUnits, S-GNDSUM), the merge of LIVE COMP's and its job's (test_livecomp.mjs compUnits), the
// lab's hot pixels (test_darkframe.mjs dfUnits, A-HOTPIX-1), the scene's light (test_scenelight.mjs slUnits), the debug
// UART's (test_uart.mjs uartUnits), the face detector's engines and the scene's person (test_face.mjs faceUnits, personUnits),
// unit 11's register file (test_imgpro11.mjs imgpro11Units, S-IMGPRO11),
// the local tone correction unit's register file (test_imgsat.mjs imgsatUnits, S-IMGSAT),
// the image engine's emulator on the words fenykl's own Python ran (test_fenykl.mjs fenyklWordUnits)
// and its device's slots, stop and interrupt line (fenyklDevice),
// unit 12's register file and the pipeline block's still mode (test_imgpro11.mjs stillUnits, S-IMGPRO12, S-PIPESTILL),
// the still's measuring pass on that block (stillEncodeUnits, S-STILLMEAS, S-STILLENC), the library's request as data
// (requestUnits, src/dev/imgreq.mjs), a still computed from its Bayer frame (test_imgdev.mjs imgdevUnits, chainUnits),
// the pipeline's three register forms (test_pipeform.mjs pipeformUnits), a still on the older block (test_imgdevold.mjs
// imgdevOldUnits),
// the lab's baseline JPEG decoder and the pipeline block's register file (test_imgpipe.mjs jpegUnits, imgpipeUnits,
// S-IMGPIPE), the IMG edge guard's frames over a decode (decodedFitUnits), its raw programs (test_imgraw.mjs imgrawUnits),
// S-MODPOST's rule, the guard's report of it and the object-name table's rule (test_modpost.mjs modpostUnits),
// S-WIFIMNGR's answers and its stop by name (test_wifistuck.mjs wifiUnits), the QR code's page (qrUnits, S-QRPAGE),
// S-TAKERDY's rule (test_take_ready.mjs takeReadyUnits), the touch shutter's release (test_touchshot.mjs
// touchshotUnits),
// the Setup menu's cursor-memory rule (test_menurow.mjs menuRowUnits),
// the page-6 clock's date and the swprintf conversions of its handlers (test_menupage6.mjs menuPage6Units),
// the boot's firmware version step's rule and a container tail's check (test_fwversion.mjs fwversionUnits),
// the boot loader's side of a firmware update (test_fwupdate.mjs fwupdateUnits),
// S-DISPQ's queue discipline (test_dispq.mjs dispqUnits), K-DISPTASK's option (test_disptask.mjs disptaskUnits),
// S-HEAP's fill option's forms (test_heapfill.mjs heapFillUnits),
// S-RELSEQ's S1 rule by the focus mode and S-SEQSTANDBY's rest test (test_fnlever.mjs fnLeverUnits),
// S-RELSEQ's release by the camera's settings (test_relseq.mjs relseqUnits), its LIVE TIME and LIVE COMP
// (test_liveshot.mjs liveshotUnits), its sequential drive and AE bracket (test_seq_old.mjs seqOldUnits), its HDR
// bracketing (test_hdrbkt_old.mjs hdrOldUnits), Focus BKT (test_focusbkt_old.mjs focusOldUnits, with
// src/fw/facts-focus.mjs), Pro Capture (test_procapold.mjs procapOldUnits) and High Res Shot (test_hiresold.mjs
// hiresOldUnits),
// S-TAKEPIC's list of a series' requests (test_takeseries.mjs takeSeriesUnits), S-IMGLIB's reading of a fill's request
// (test_takeold.mjs imageLibraryUnits),
// H-DEFERHOLD's rule (test_firstshot.mjs firstshotUnits),
// the camera front end's control plane as cam.c's second init programs it, with the clock enables of the sensor's
// power-on (test_camfe.mjs camFeUnits, S-CAMFE), and its frame, link, register DMA, exposure units and the mechanism
// unit's pulse channels (camFeFrameUnits),
// the lens serial controller, the deferred-call triggers and S-LENSMCU's replies (test_lens.mjs, test_lenssnap.mjs), its focus
// group, optics and drives (test_focusbkt.mjs focusLensUnit, lensOpticsUnit),
// the scene: tokens' check before the boot (test_scenetokens.mjs) and a touch's pixel (test_touchpixel.mjs),
// the lens models on the mount, S-SCENE's mount and S-LENSMCU's apertures per zoom step (test_lensmodel.mjs),
// the page's lens part: the focal length slider, the lens line, the aperture menu and a lens change
// (test_lenspage.mjs), the zoom motor of a power zoom (test_zoom.mjs), a session saved as a file (test_sessionlog.mjs),
// a picture of the user's own as the scene (test_scenephoto.mjs), the park of the scene (test_park.mjs),
// PER_SIO's served IIC transfers and the TG-5's charger (test_sio.mjs), the TG bodies' sensor chips (test_tgsensors.mjs),
// the debug API's argument checks, halt,
// trace filters and live-route units (test_live.mjs liveUnits: a machine on a blank image), the call op's argument
// checks and the exec trace's registers (test_call.mjs callUnits) and the session tool's call token's mid-function
// forms (callTokenUnits), the machine's second core
// on a blank image (test_cpu2.mjs coresUnits; its stopping watchpoints: coresWatchUnits), the third (test_cpu3.mjs cores3Units), core 1 beside them (test_cpu1.mjs cores1Units), a core's own page at 0x47000000 (test_corepage.mjs), machine-owned time (test_mtime.mjs), its trace rules and edge
// cases (test_debug.mjs traceRuleUnits: halfword device accesses, code on the lab stub, the bus window, code-fetch
// faults, a watch hit in an interrupt entry), its VSC register-write trace (test_vsctrace.mjs vscTraceUnits), the watch of the stretches with interrupts masked (test_maskwin.mjs
// maskUnits) and the publication
// audit's rules on a throwaway repository (test_pubaudit.mjs), and the SCPU's Cortex-M4 core: its decoder, executor and
// exception model on hand-written vectors and the QEMU-recorded differential vectors (test_m4.mjs), and the SCPU's STM32L4
// peripheral models one by one against the reference manual's register semantics (test_stm32l4.mjs stm32Units), and
// the bridge that puts the SCPU's own firmware behind the link (test_scpum4.mjs scpuM4Units: its clock, the frame log
// rebuilt from the wire, the byte mover), the lab's audio output and the synthesized shutter sound (test_audio.mjs
// audioUnits: the events' checks, the queue and rings, publish_audio, the /api/audio route on the router and the
// browser page, the clicks, S-SHUTTERSND's events), the audio hardware's units (test_audiohw.mjs audioHwUnits: the
// audio port's registers, slots and interrupt, the sound IC's register file, the sink), the published site's files
// and the browser player's download command (test_site.mjs), the patch overlays' rules on synthetic blocks (both
// shapes of patches, digest-anchored runs, --main's runs), the lab's patch rules and audit, H-PATCHTASK's guard, the
// patched build's state file and the --replay check of a patched session (test_patch.mjs patchUnits), the boot's
// section loader on a synthetic block (the rules, the reader of what the boot loads, the machine's unloaded ranges:
// test_sections.mjs sectionsUnits), the NAND the resource tables are read from
// (test_resnand.mjs resnandUnits: the container's blocks at their load addresses, the browser's extract, the sound
// area's builder, S-RESNAND's layer), MDET's learning data's bus range and read (test_learndata.mjs learnUnits), what the
// browser player keeps of it (test_subjweb.mjs subjwebUnits),
// S-NVRAM's choice, document, file, record and replay (test_nvram.mjs nvramUnits), and
// the scripted session's token grammar, its Player inputs, the expects on fakes and bin/session.mjs's usage errors
// (test_session.mjs sessionUnits), the firmware's setting names' rule and lookups (test_setnames.mjs setnamesUnits), the settings text's lines (test_setbackup.mjs settextUnits),
// a camera owner's files: what may be sent of them (test_evidence.mjs) and the comparisons (test_ownerfiles.mjs), its traces and stops: the tokens, the machine's exec probes on a blank image,
// the live route's hit log and bin/session.mjs's usage errors for them (test_trace.mjs traceUnits), its stack captures,
// dumps, the machine's CPU context and its new options (test_tools.mjs toolsUnits), the LOOKS.BIN reader with a film's
// values (test_looks.mjs looksUnits), the look hooks' expectations from their source's tables (test_lookhooks.mjs
// lookhooksUnits), the look code's readers and the halation pass's definition (test_lookcode.mjs lookcodeUnits), and
// the caduceus-om3 release pins' checks on made-up folders (test_caduceus.mjs caduceusUnits), and the session's
// card:out / card:in tokens (test_nocard.mjs nocardUnits), the MCP server's protocol (test_mcp.mjs mcpUnits), play's WAIT:ms in slices (test_waitslice.mjs waitSliceUnits), and the still's stage builders' read-set bookkeeping and
// pins (test_stages.mjs stagesUnits, A-STAGEJOB). An update file packed and read back (test_fwcheck.mjs fwcheckUnits).
// The tools in tools/ and bin/fw-survey.mjs on made-up files, replies and stand-in programs, the A53 oracle's scripts
// without a QEMU (test_fwtools.mjs; python3 and a local port for some, else not run).
// The settings of a photo without taking it, on a synthetic image (test_photosettings.mjs photoSettingsUnits).
// bin/test.mjs runs all of these too, with everything else (and checks that every unit imported here is called there).
// Also here and there, the small units: the memory map's rules at addRegion (test_mem.mjs memUnits).
// The GIO key pins' groups on made-up pins (test_giokeys.mjs gioGroupUnits), and the touch INT's pin 110 in pin 108's
// group as the machine builds it with touchInt (gioTouchIntUnits, A-TPINT).
// What a firmware file is, --main's patches from a .BIN container and the gate's reasons, on made-up bodies
// (test_identify.mjs identifyUnits).
// E-M1-Miii mods.json packs, --main's resource block and a container whose only change is its version field, on
// made-up blocks (test_mods.mjs modsUnits).
// The Stand-ins tab's rows: one for every label a session can report in use (test_standins.mjs standinsUnits).
// What a picture is, said at the picture: the sentences and the two pages' use of them (test_sources.mjs sourcesUnits).
// The lab's call on a synthetic block of hand-written functions (test_slice.mjs sliceUnits).
// Continuous AF's pretend subject: its track, optics and spans, and the lock-on rule's refusals (test_caf.mjs cafUnits).
// The interrupt routes of the IRQs several cores attach, their lookup and the INTC-call rule on hand-written bytes
// (test_irqroute.mjs irqRouteUnits).
// The CPU's strictness faults as named assumptions in both modes, and modelcheck's rule for a run's hits
// (test_cpufaults.mjs cpuFaultUnits, heldFaultUnits).
// The pictures C3D has the GPU draw, by the lab's painter on made sprites (test_c3d.mjs c3dDrawUnits, profileUnits,
// S-C3DDRAW).
// The strict mode's risky operations on a synthetic block (test_strict_ops.mjs strictOpsUnits).
// The gate of src/fw/ports.mjs: an E143 address of src/ the port has not seen on a body, by name (test_portgate.mjs
// portGateUnits).
// No test leaves a body out without a NOT RUN line in the ledger's form (test_ledger.mjs skipLines), and what a child
// that failed says is printed whole (childUnits, lossLines).
// The choice of the blocks a change needs, on a made-up suite and the committed record (test_changed.mjs).
//   node emu/bin/test-pure.mjs [--facts | --no-facts]
import { vectors } from '../test/test_vectors.mjs';
import { coreTests } from '../test/test_core.mjs';
import { wcoreTests } from '../test/test_wcore.mjs';
import { stopTests } from '../test/test_stops.mjs';
import { ruleStoreUnits } from '../test/test_rulestore.mjs';
import { cpuFaultUnits, heldFaultUnits } from '../test/test_cpufaults.mjs';
import { purity } from '../test/test_pure.mjs';
import { cache } from '../test/test_regress.mjs';
import { shaTests, bodyTests, driverTests, resultBoxTests, pageTests, cardTests, setnamesBinTests } from '../test/test_web.mjs';
import { sceneUnits, renderUnits } from '../test/test_scene.mjs';
import { parkUnits } from '../test/test_parkfree.mjs';
import { noiseUnits } from '../test/test_scenenoise.mjs';
import { orfUnits } from '../test/test_orfscene.mjs';
import { multiUnits } from '../test/test_multiexp.mjs';
import { starUnits } from '../test/test_afmodes.mjs';
import { sceneStartUnits } from '../test/test_iauto.mjs';
import { imgrawUnits } from '../test/test_imgraw.mjs';
import { artUnits } from '../test/test_artbkt.mjs';
import { zoomArithmetic } from '../test/test_playzoom1.mjs';
import { lvLoupeUnits } from '../test/test_lvloupe.mjs';
import { scenePhotoUnits } from '../test/test_scenephoto.mjs';
import { parkDrawingUnits } from '../test/test_park.mjs';
import { drawingUnits } from '../test/test_drawings.mjs';
import { composeUnits, movedUnits } from '../test/test_composefast.mjs';
import { recviewUnits } from '../test/test_recview.mjs';
import { factsTests } from '../test/test_facts.mjs';
import { argsTests } from '../test/test_args.mjs';
import { memUnits } from '../test/test_mem.mjs';
import { gioGroupUnits, gioTouchIntUnits } from '../test/test_giokeys.mjs';
import { identifyUnits } from '../test/test_identify.mjs';
import { modsUnits } from '../test/test_mods.mjs';
import { standinsUnits } from '../test/test_standins.mjs';
import { c3dDrawUnits, profileUnits } from '../test/test_c3d.mjs';
import { sourcesUnits } from '../test/test_sources.mjs';
import { h264Units } from '../test/test_h264.mjs';
import { movfileUnits } from '../test/test_movfile.mjs';
import { sliceUnits } from '../test/test_slice.mjs';
import { cafUnits } from '../test/test_caf.mjs';
import { fwmapUnits } from '../test/test_fwmap.mjs';
import { scpuUnits } from '../test/test_scpu.mjs';
import { scpuOldUnits } from '../test/test_scpuold.mjs';
import { verdictUnits, waitUnits } from '../test/test_verdicts.mjs';
import { hdmiUnits } from '../test/test_hdmi.mjs';
import { vsc3Units } from '../test/test_vsc3.mjs';
import { vsc2ImgUnits } from '../test/test_vsc2img.mjs';
import { osdPlaneUnits } from '../test/test_osdplane.mjs';
import { batteryUnits } from '../test/test_battery.mjs';
import { heatUnits } from '../test/test_heat.mjs';
import { hilight2Units } from '../test/test_hilight2.mjs';
import { peaking2Units } from '../test/test_peaking2.mjs';
import { afPlane2Units } from '../test/test_afplane2.mjs';
import { evfLevel2Units } from '../test/test_evflevel2.mjs';
import { evfSelectUnits } from '../test/test_evfselect.mjs';
import { shownFrameUnits } from '../test/test_shownframe.mjs';
import { accUnits } from '../test/test_acc.mjs';
import { storageUnits } from '../test/test_storage.mjs';
import { subjectUnits } from '../test/test_subject.mjs';
import { sceneSubjectUnits } from '../test/test_scenesubjects.mjs';
import { dmlUnits } from '../test/test_mdet.mjs';
import { dmlNetUnits } from '../test/test_dmlnet.mjs';
import { c3dUnits, c3dBoardUnits, c3dStartUnits } from '../test/test_c3dcore.mjs';
import { pdtUnits } from '../test/test_pdt.mjs';
import { a53iscUnits } from '../test/test_a53isc.mjs';
import { ems1Units } from '../test/test_ems1.mjs';
import { trackUnits } from '../test/test_trackframe.mjs';
import { handUnits } from '../test/test_hireshand.mjs';
import { homographyUnits } from '../test/test_homography.mjs';
import { hiresRawUnits } from '../test/test_hiresraw.mjs';
import { encoderUnits } from '../test/test_encoder.mjs';
import { isMcuUnits, isPinsUnits } from '../test/test_ismcu.mjs';
import { isnoteUnits } from '../test/test_isnote.mjs';
import { bootUnits } from '../test/test_boot.mjs';
import { coreStartUnits } from '../test/test_corestart.mjs';
import { cpu1BootUnits } from '../test/test_cpu1boot.mjs';
import { osdWrapUnits } from '../test/test_osdwrap.mjs';
import { imgproUnits, imgproOldUnits } from '../test/test_imgpro.mjs';
import { cicUnits } from '../test/test_raw.mjs';
import { cicOldUnits } from '../test/test_cic_old.mjs';
import { suspendUnits } from '../test/test_suspend.mjs';
import { ciccodecUnits } from '../test/test_ciccodec.mjs';
import { imgcolOldUnits } from '../test/test_imgcolold.mjs';
import { imgencOldUnits } from '../test/test_imgencold.mjs';
import { imgpipeOldUnits, imgpipeOldPrograms } from '../test/test_imgpipeold.mjs';
import { snorUnits, stagedUnits } from '../test/test_snor.mjs';
import { dspengUnits } from '../test/test_dspeng.mjs';
import { ndUnits } from '../test/test_livend.mjs';
import { ndLiveUnits } from '../test/test_ndlive.mjs';
import { gndUnits } from '../test/test_livegnd.mjs';
import { compUnits } from '../test/test_livecomp.mjs';
import { ndspUnits } from '../test/test_ndsp.mjs';
import { dfUnits } from '../test/test_darkframe.mjs';
import { slUnits } from '../test/test_scenelight.mjs';
import { uartUnits } from '../test/test_uart.mjs';
import { faceUnits, personUnits } from '../test/test_face.mjs';
import { imgpro11Units, requestUnits, stillEncodeUnits, stillUnits } from '../test/test_imgpro11.mjs';
import { kindRules, rawNoiseUnits, requestKinds } from '../test/test_imgkinds.mjs';
import { imgsatUnits } from '../test/test_imgsat.mjs';
import { fenyklDevice, fenyklWordUnits } from '../test/test_fenykl.mjs';
import { jpegUnits, imgpipeUnits, decodedFitUnits } from '../test/test_imgpipe.mjs';
import { touchshotUnits } from '../test/test_touchshot.mjs';
import { modpostUnits } from '../test/test_modpost.mjs';
import { wifiUnits, qrUnits } from '../test/test_wifistuck.mjs';
import { wifimgrUnits } from '../test/test_wifimgr.mjs';
import { wifipeerUnits } from '../test/test_wifipeer.mjs';
import { blepeerUnits } from '../test/test_blepeer.mjs';
import { takeReadyUnits } from '../test/test_take_ready.mjs';
import { menuRowUnits } from '../test/test_menurow.mjs';
import { menuPage6Units } from '../test/test_menupage6.mjs';
import { fwversionUnits } from '../test/test_fwversion.mjs';
import { fwupdateUnits } from '../test/test_fwupdate.mjs';
import { dispqUnits } from '../test/test_dispq.mjs';
import { disptaskUnits } from '../test/test_disptask.mjs';
import { heapFillUnits } from '../test/test_heapfill.mjs';
import { fnLeverUnits } from '../test/test_fnlever.mjs';
import { relseqUnits } from '../test/test_relseq.mjs';
import { liveshotUnits } from '../test/test_liveshot.mjs';
import { firstshotUnits } from '../test/test_firstshot.mjs';
import { seqOldUnits } from '../test/test_seq_old.mjs';
import { hdrOldUnits } from '../test/test_hdrbkt_old.mjs';
import { severalOldUnits } from '../test/test_several_old.mjs';
import { focusOldUnits } from '../test/test_focusbkt_old.mjs';
import { procapOldUnits } from '../test/test_procapold.mjs';
import { hiresOldUnits } from '../test/test_hiresold.mjs';
import { takeSeriesUnits } from '../test/test_takeseries.mjs';
import { imageLibraryUnits } from '../test/test_takeold.mjs';
import { camFeUnits, camFeFrameUnits } from '../test/test_camfe.mjs';
import { lensUnits } from '../test/test_lens.mjs';
import { focusLensUnit, lensOpticsUnit } from '../test/test_focusbkt.mjs';
import { lenssnapUnits } from '../test/test_lenssnap.mjs';
import { lensmodelUnits } from '../test/test_lensmodel.mjs';
import { lenspageUnits } from '../test/test_lenspage.mjs';
import { zoomUnits } from '../test/test_zoom.mjs';
import { sessionlogUnits } from '../test/test_sessionlog.mjs';
import { busUnits, sioUnits } from '../test/test_sio.mjs';
import { sensorUnits } from '../test/test_tgsensors.mjs';
import { liveUnits } from '../test/test_live.mjs';
import { callUnits, callTokenUnits } from '../test/test_call.mjs';
import { coresUnits, coresWatchUnits } from '../test/test_cpu2.mjs';
import { corePageUnits } from '../test/test_corepage.mjs';
import { mtimeUnits } from '../test/test_mtime.mjs';
import { cores3Units } from '../test/test_cpu3.mjs';
import { cores1Units } from '../test/test_cpu1.mjs';
import { traceRuleUnits } from '../test/test_debug.mjs';
import { vscTraceUnits } from '../test/test_vsctrace.mjs';
import { pubauditTests } from '../test/test_pubaudit.mjs';
import { m4Units, m4Vectors } from '../test/test_m4.mjs';
import { stm32Units } from '../test/test_stm32l4.mjs';
import { scpuM4Units } from '../test/test_scpum4.mjs';
import { siteTests } from '../test/test_site.mjs';
import { audioUnits } from '../test/test_audio.mjs';
import { audioHwUnits } from '../test/test_audiohw.mjs';
import { audioOldUnits } from '../test/test_audioold.mjs';
import { soundIcUnits, soundGainUnits } from '../test/test_soundic.mjs';
import { patchUnits } from '../test/test_patch.mjs';
import { sectionsUnits } from '../test/test_sections.mjs';
import { resnandUnits } from '../test/test_resnand.mjs';
import { learnUnits } from '../test/test_learndata.mjs';
import { nandctlUnits } from '../test/test_nandctl.mjs';
import { nvramUnits } from '../test/test_nvram.mjs';
import { cardkeepUnits } from '../test/test_cardkeep.mjs';
import { cardfsUnits, cardCliTests } from '../test/test_cardfs.mjs';
import { photoUnits } from '../test/test_playphoto.mjs';
import { playIndexUnits } from '../test/test_playold.mjs';
import { playSweepUnits } from '../test/test_playsweep.mjs';
import { photoputUnits, addphotoUnits, cardmoveUnits } from '../test/test_photoput.mjs';
import { movieFileUnits, moviePlayerUnits, movieControlUnits } from '../test/test_playoldmovie.mjs';
import { movieUnits, vdecUnits, vdecJobUnits, vdecPictureUnits } from '../test/test_playmovie.mjs';
import { mvravmUnits } from '../test/test_mvravm.mjs';
import { moviemodesUnits } from '../test/test_moviemodes.mjs';
import { sessionUnits } from '../test/test_session.mjs';
import { setnamesUnits } from '../test/test_setnames.mjs';
import { settextUnits } from '../test/test_setbackup.mjs';
import { noteUnits, settingUnits } from '../test/test_evidence.mjs';
import { pairUnits, editUnits, levelUnits, turnUnits } from '../test/test_ownerfiles.mjs';
import { mcpUnits } from '../test/test_mcp.mjs';
import { walkUnits } from '../test/test_walk.mjs';
import { walkFoundUnits } from '../test/test_walkfound.mjs';
import { childUnits, lossLines, skipLines } from '../test/test_ledger.mjs';
import { pathspaceUnits } from '../test/test_pathspace.mjs';
import { camrecordUnits } from '../test/test_camrecord.mjs';
import { traceUnits } from '../test/test_trace.mjs';
import { toolsUnits } from '../test/test_tools.mjs';
import { looksUnits } from '../test/test_looks.mjs';
import { lookhooksUnits } from '../test/test_lookhooks.mjs';
import { lookcodeUnits } from '../test/test_lookcode.mjs';
import { caduceusUnits } from '../test/test_caduceus.mjs';
import { nocardUnits } from '../test/test_nocard.mjs';
import { refusalUnits } from '../test/test_refusals.mjs';
import { wpcardUnits } from '../test/test_wpcard.mjs';
import { waitSliceUnits } from '../test/test_waitslice.mjs';
import { stagesUnits } from '../test/test_stages.mjs';
import { photoSettingsUnits } from '../test/test_photosettings.mjs';
import { fwcheckUnits } from '../test/test_fwcheck.mjs';
import { fwtoolsUnits } from '../test/test_fwtools.mjs';
import { replayPhaseTests } from '../test/test_replay_phase.mjs';
import { memprobeTests, memBoundTests } from '../test/test_memprobe.mjs';
import { vscRebaseUnits } from '../test/test_vsc_rebase.mjs';
import { sessionLangUnits } from '../test/test_session_lang.mjs';
import { pacingUnits } from '../test/test_pacing.mjs';
import { httpLatencyUnits } from '../test/test_latency.mjs';
import { checksTimeUnits } from '../test/test_checks_time.mjs';
import { gateToolsUnits, suiteCallsUnits } from '../test/test_gatetools.mjs';
import { memSnapshotUnits } from '../test/test_mem_snapshot.mjs';
import { webSelftestUnits } from '../test/test_web_selftest.mjs';
import { webkeysUnits } from '../test/test_webkeys.mjs';
import { mobileUnits } from '../test/test_mobileweb.mjs';
import { subjwebUnits } from '../test/test_subjweb.mjs';
import { hdmipageUnits } from '../test/test_hdmipage.mjs';
import { startUnits } from '../test/test_playapi_start.mjs';
import { pagectlUnits } from '../test/test_pagectl.mjs';
import { weboptsUnits } from '../test/test_webopts.mjs';
import { slot2StatusUnits } from '../test/test_slot2_status.mjs';
import { panelDoneUnits } from '../test/test_paneldone.mjs';
import { maskUnits } from '../test/test_maskwin.mjs';
import { debugInspectUnits } from '../test/test_debug_inspect.mjs';
import { cycleUnits } from '../test/test_cycles.mjs';
import { portGateUnits } from '../test/test_portgate.mjs';
import { itemUnits, recordUnits, changedUnits } from '../test/test_changed.mjs';
import { magnifyUnits } from '../test/test_magnify.mjs';
import { sessionCliUnits } from '../test/test_session_cli.mjs';
import { sessTokenUnits } from '../test/test_sesstokens.mjs';
import { shoeFlashUnits, flashLightUnits } from '../test/test_shoeflash.mjs';
import { stbUnitUnits } from '../test/test_stbunit.mjs';
import { positionUnits } from '../test/test_position.mjs';
import { livehistUnits } from '../test/test_livehist.mjs';
import { playHistUnits } from '../test/test_playinfo.mjs';
import { usbModeUnits } from '../test/test_usbselect.mjs';
import { sceneTokenUnits } from '../test/test_scenetokens.mjs';
import { touchPixelUnits } from '../test/test_touchpixel.mjs';
import { playFileUnits } from '../test/test_playfile.mjs';
import { usbDevUnits } from '../test/test_usbdev.mjs';
import { ptpHostUnits } from '../test/test_ptphost.mjs';
import { tetherUnits } from '../test/test_tether.mjs';
import { eyeUnits, pollUnits } from '../test/test_eyedrv.mjs';
import { previewUnits } from '../test/test_preview.mjs';
import { ptpPictureUnits } from '../test/test_ptppicture.mjs';
import { queueUnits } from '../test/test_tetherqueue.mjs';
import { fcsUnits } from '../test/test_fcsnative.mjs';
import { sleepRuleUnits, optionUnits } from '../test/test_pwrlater.mjs';
import { jpegFullUnits } from '../test/test_jpegfull.mjs';
import { focusDspUnit } from '../test/test_focusdsp.mjs';
import { chainUnits, imgdevUnits } from '../test/test_imgdev.mjs';
import { pipeformUnits } from '../test/test_pipeform.mjs';
import { imgdevOldUnits } from '../test/test_imgdevold.mjs';
import { usbStoreUnits } from '../test/test_usbstore.mjs';
import { debugCpu2Units } from '../test/test_debug_cpu2.mjs';
import { coreInspectUnits } from '../test/test_coreinspect.mjs';
import { budgetUnits, coreWatchUnits } from '../test/test_runcontrol.mjs';
import { webArgsUnits } from '../test/test_web_args.mjs';
import { irqRouteUnits } from '../test/test_irqroute.mjs';
import { strictOpsUnits } from '../test/test_strict_ops.mjs';
import { notRun, verdict } from '../test/testrun.mjs';

let runFacts = false;
for (const arg of process.argv.slice(2)) {
  if (arg === '--facts') runFacts = true;
  else if (arg === '--no-facts') runFacts = false;
  else if (arg === '-h' || arg === '--help') {
    console.log('usage: node emu/bin/test-pure.mjs [--facts | --no-facts]');
    process.exit(0);
  } else {
    console.error(`test-pure.mjs: unknown option: ${arg}`);
    console.error('usage: node emu/bin/test-pure.mjs [--facts | --no-facts]');
    process.exit(2);
  }
}

let bad = 0;
const report = (name, r, passed = r.checks - r.bad.length, total = r.checks) => {
  console.log(`${name}: ${passed}/${total}`);
  r.bad.slice(0, 20).forEach((x) => console.log('  ', x));
  if (Array.isArray(r.not_run)) r.not_run.forEach(([what, why]) => notRun(what, why));
  bad += r.bad.length;
};
for (const engine of ['port', 'cached']) {
  const r = vectors(engine);
  console.log(`isa vectors (${engine}): ${r.pass}/${r.total}`);
  for (const [f, l] of Object.entries(r.fails)) console.log('  ', f, l.length, l.slice(0, 3));
  bad += r.total - r.pass;
}
const co = coreTests();
console.log(`core: lockstep step() vs run(1) ${co.lockstep.cases - co.lockstep.bad.length}/${co.lockstep.cases} (${co.lockstep.faults} faulting), mutant 7 caught: ${co.mutant.bad.length ? 'yes' : 'NO'}; lengths over ${co.lengths.pairs} (op, p) pairs; udf07 ${co.bsch.checks - co.bsch.bad.length}/${co.bsch.checks}`);
co.bad.forEach((x) => console.log('  ', x));
bad += co.bad.length;
const wc = wcoreTests();
console.log(`the WebAssembly loop against step() (src/core/wcore.mjs): ${wc.cases + wc.runs - wc.bad.length}/${wc.cases + wc.runs}, ${wc.ran} handlers ran`);
[...wc.bad, ...wc.never.map((h) => `${h} never ran`)].slice(0, 20).forEach((x) => console.log('  ', x));
bad += wc.bad.length + wc.never.length;
report('the image rules\' kept answers (host/rulestore.mjs)', ruleStoreUnits());
report('the hooks\' stops changed by their differences (src/lab/hle.mjs, src/lab/sim.mjs)', stopTests());
report('CPU strictness faults as named assumptions, strict and lenient (src/core/cpufaults.mjs)', cpuFaultUnits());
report('modelcheck\'s rule for a run\'s assumption hits (checks/lib/heldfaults.mjs)', heldFaultUnits());
const ca = cache();
report('decode-cache checks', { checks: ca.checks, bad: ca.bad });
report('sha256', shaTests());
report('request bodies', bodyTests());
report('driver', await driverTests());
report('wait_result', await resultBoxTests());
report('page after a stop', await pageTests());
report('Card panel and session options (web/cardfiles.mjs, the card routes, web/nvram.mjs, web/opfs.mjs, web/args.mjs)', await cardTests());
report('the browser player\'s setting names from block 2 (web/setnames.mjs) on synthetic containers', await setnamesBinTests());
report('the published site\'s files and the player\'s download command (bin/site.mjs, src/fw/updater.mjs)', siteTests());
report('scene stand-in (S-SCENE)', sceneUnits());
report('Multiple Exposure\'s gains and its frames as Bayer frames (S-RAWSCENE)', multiUnits());
report('the starry sky AF\'s NAND area by rule (S-FSNAND)', starUnits());
report('iAUTO\'s start scene by rule (S-EXPOSE)', sceneStartUnits());
report('the pipeline block\'s raw programs: a Bayer frame levelled, two added, one less its dark frame (test_imgraw.mjs, A-IMGRAW-1, A-IMGRAW-2)', imgrawUnits());
report('the ART bracket\'s list of modes (src/lab/artbkt.mjs)', artUnits());
report('scene stand-in: renderFrame\'s bytes against its plain form (test/scene_ref.mjs)', renderUnits());
report('no test depends on what the park looks like (test_parkfree.mjs)', parkUnits());
report('scene stand-in: a sensor\'s noise, in the picture and in a Bayer frame (A-SCENENOISE-1)', noiseUnits());
report('the park of S-SCENE: its patterns\' extents, crowns, light and strips (src/lab/scenepark.mjs)', parkDrawingUnits());
report('the drawings made of shapes: extents, rows, parts, the race\'s layers (src/lab/scenedraw.mjs, scenerace.mjs)', drawingUnits());
report('the part of the sensor the live view shows: the renderer\'s window, the rule (A-LVZOOM)', await lvLoupeUnits());
report('a picture of the user\'s own as the scene (src/lab/scenephoto.mjs)', await scenePhotoUnits());
report('subject detection\'s network: a small one of the test\'s own through its layers, boxes and refusals (src/dev/dmlnet.mjs)', await dmlNetUnits());
report('the live view\'s plane in a composite against its old form (vsccompose.mjs imgRow, imgRows)', composeUnits());
report('the battery option, a pack that drains, the sub-CPU model\'s USB supply (test_battery.mjs)', await batteryUnits());
report('the temperatures of the camera and its pack: the options, the thermistor\'s table (test_heat.mjs)', await heatUnits());
report('the OSD planes in a composite against their old form on the boards of E143, E137, E122 and E118, the debugger\'s word read, the bus\'s watch (test_osdplane.mjs)', osdPlaneUnits());
report('the frames a moving scene publishes (Player.scene_moved, PlaySession.scene_covered)', movedUnits());
report('the rec view\'s picture: its reduction, its place, the request (S-RECVIEW)', await recviewUnits());
report('audio output and the shutter sound (src/lab/audio.mjs, S-SHUTTERSND)', await audioUnits());
report('audio port, sound IC and sink (src/dev/audio.mjs, S-WM8946, src/lab/audiohw.mjs)', audioHwUnits());
report('the older bodies\' audio port and SCA (src/dev/audiosca.mjs)', audioOldUnits());
report('the sound IC: the reset table by rule, its resets, mute and volumes (S-WM8946)', soundIcUnits());
report('the sound IC\'s gains, mono mix and mute on the port\'s sound (A-WM8946-3)', soundGainUnits());
report('patch overlays: file shapes, digest-anchored runs, --main, block references, old bytes, overlaps, ranges, digests, the hook rule, the audit, H-PATCHTASK, H-PATCHFLUSH, H-MODCODE, a patched replay (src/fw/patch.mjs, src/lab/patchaudit.mjs)', patchUnits());
report('the boot\'s section loader: the rules, what the boot loads, the unloaded ranges in the machine (src/fw/sections.mjs, S-STALERAM)', await sectionsUnits());
report('the resource tables\' NAND: blocks at their load addresses, the extract, the sound area builder, S-RESNAND (src/fw/nand.mjs)', await resnandUnits());
report('the learning data of MDET\'s kinds: its bus range, the record past the extract, its one read (src/dev/bus.mjs, src/lab/resnand.mjs)', learnUnits());
report('the NAND controller on its driver\'s sequences, the chip\'s content by page, the bad-block table (src/dev/nand.mjs, src/lab/nandctl.mjs)', nandctlUnits());
report('S-NVRAM: bin/play.mjs\'s choice, the document, the record and its replay (host/nvram.mjs, src/lab/nvramdoc.mjs)', await nvramUnits());
report('The kept card: when it is saved, bin/play.mjs\'s choice, the file and the OPFS store (src/lab/cardkeep.mjs, host/card.mjs, web/opfs.mjs)', await cardkeepUnits());
report('command-line parser', argsTests());
report('the memory map\'s rules at addRegion: offset alignment, the physical space, overlaps (src/core/mem.mjs)', await memUnits());
report('the GIO key pins\' groups: two pins in one group share its words and IRQ; mismatched groups refused (src/dev/gio.mjs)', await gioGroupUnits());
report('the touch INT\'s pin 110 in pin 108\'s group: high at reset, low raises IRQ 132 (src/dev/gio.mjs, A-TPINT)', await gioTouchIntUnits());
report('what a firmware file is: stock, another version, modified, unknown; --main on a .BIN container; the gate\'s reasons (src/fw/identify.mjs)', await identifyUnits());
report('E-M1-Miii mods.json packs on the run-time image, --main\'s resource block, a container whose only change is its version field (test_mods.mjs)', modsUnits());
report('the Stand-ins tab: a row for every label a session can report in use (src/lab/playapi.mjs standInRows)', await standinsUnits());
report('the pictures C3D has the GPU draw: the places, a line and a sprite on a surface, no picture without the sprite (src/lab/c3ddraw.mjs)', await c3dDrawUnits());
report('Profile Select\'s figure and filter wheel: their places by hand, a stroke\'s corners, the display\'s middle, what is not drawn (src/lab/c3ddraw.mjs)', await profileUnits());
report('what a picture is, said at the picture: the frame\'s and a taken picture\'s sentences, the pages\' use (src/lab/sources.mjs)', await sourcesUnits());
report('the movie file\'s intra pictures: coder and decoder, against ffmpeg\'s hashes (src/lab/h264enc.mjs, src/dev/h264.mjs)', h264Units());
report('a movie recording\'s file against an independent reader (src/lab/movfile.mjs, refs/mov.mjs; S-MOVFILE)', await movfileUnits());
report('the lab\'s call on a synthetic block: derived frames, arguments, nested calls, the saved registers, typed faults (src/lab/hle.mjs HLE.call)', await sliceUnits());
report('continuous AF\'s pretend subject: the track, the optics, the spans, the lock-on rule\'s refusals (src/lab/caf.mjs, src/fw/facts.mjs cafLockOn)', await cafUnits());
report('the scripted session: tokens, their Player inputs, the expects on fakes, bin/session.mjs\'s usage errors (host/session.mjs)', sessionUnits());
report('the firmware\'s setting names: the block-2 table found by its form, its refusals, the lookups by id and name (src/fw/setnames.mjs)', setnamesUnits());
report('the settings text: its sections and what the camera\'s reader would not read to its end (src/fw/settext.mjs)', settextUnits());
report('a camera\'s files: the maker note\'s numbers, and no serial number or name printed (refs/makernote.mjs, bin/evidence.mjs)', noteUnits());
report('a camera\'s settings text: its settings alone, no serial number or name (host/setevidence.mjs)', settingUnits());
report('an owner\'s pair of RAW files: noise and gain (test_ownerfiles.mjs)', pairUnits());
report('an owner\'s JPEG edit and its source: chroma, matrix, taps, curve, coding (test_ownerfiles.mjs)', editUnits());
report('the viewfinder\'s text level as brightness and as opacity (test_ownerfiles.mjs)', levelUnits());
report('a turned picture\'s chroma, three readings (test_ownerfiles.mjs)', turnUnits());
report('the scripted session\'s traces and stops: tokens, the machine\'s exec probes, the live route\'s hit log (src/core/interp.mjs setProbes, src/debug/live.mjs)', await traceUnits());
report('the scripted session\'s tools: stack captures, dumps, the machine\'s CPU context, the new options (test_tools.mjs)', await toolsUnits());
report('a Caduceus film below the pixels: the LOOKS.BIN reader and its refusals, a film\'s settings and hooked reads (test_looks.mjs)', looksUnits());
report('a Caduceus film\'s look hooks on their outputs: their source\'s tables, the hue and lightness records, the tone LUT, the split toning tables (test_lookhooks.mjs)', lookhooksUnits());
report('Caduceus look code by calls: a LOOKS.BIN of the test\'s, their source\'s readers, the halation pass\'s definition on drawn frames (test_lookcode.mjs)', lookcodeUnits());
report('caduceus-om3 release pins: a changed or missing file, an unpinned folder, an observation that differs (test_caduceus.mjs)', caduceusUnits());
report('the session\'s card tokens: card:out, card:in and the second slot\'s, the Player input each sends (test_nocard.mjs)', nocardUnits());
report('the stops at a key or a setting that are mended: which slot counts for a release, the cases (test_refusals.mjs)', await refusalUnits());
report('a card\'s lock switch: card:lock and card:unlock, the media status PROTECT, the holder\'s and the logs\' lock (test_wpcard.mjs)', await wpcardUnits());
report('play\'s WAIT:ms in 50 ms slices with the camera application\'s tick between them, on a fake lab, and the controls (test_waitslice.mjs)', waitSliceUnits());
report('the still\'s stage builders: read sets, pins, the three bodies\' tables and the pins that agree between them (test_stages.mjs, A-STAGEJOB)', stagesUnits());
report('the settings of a photo without taking it (host/photosettings.mjs, src/fw/facts-photo.mjs) on a synthetic image', await photoSettingsUnits());
report('an update file packed and read back, a head and tail that differ refused, the updater\'s validator found (test_fwcheck.mjs)', await fwcheckUnits());
report('tools/olyfw.py on a cut container, tools/omfw_download.sh on an HTTP error or a short file, the other tools\' exit codes and refusals, the A53 oracle\'s scripts without a QEMU (test_fwtools.mjs)', await fwtoolsUnits());
report('firmware map units (coverage option, decoder, union, blocks)', fwmapUnits());
report('SCPU clock, ports, link pins and the sub-CPU (S-SCPUDEV)', scpuUnits());
report('the SCPU\'s events and alarms before the OM-1: E122\'s, E144\'s and E139\'s boards', scpuOldUnits());
report('the firmware\'s reset request: its callers\' chain and the watchdog set\'s rule (test_verdicts.mjs)', await verdictUnits());
report('the camera application blocked for good: the watch of its tasks\' waits, the bound, the controls (test_verdicts.mjs)', await waitUnits());
report('HDMI port: transmitter, hot-plug pin, sink (S-HDMISINK)', hdmiUnits());
report('kind-3 VSC COMPOSE on E122\'s and E118\'s boards (planes, palette groups, order codes, scaler, levels, refusals, the line compare)', vsc3Units());
report('kind-2 IMG planes on E137\'s board (format 3 decode and blend, alpha off, the refusals: format 0, scaled, level, window, unwritten)', vsc2ImgUnits());
report('the kind-2 and kind-3 highlight unit on E144\'s and E122\'s boards (A-HILIGHT-3: off, on by hand, the blink, the refusals)', hilight2Units());
report('the kind-2 peaking unit on E144\'s board (A-PEAK-2: on by hand, the threshold\'s edge, the offset, off, the refusals)', peaking2Units());
report('the kind-2 AF frame\'s plane on E144\'s board (A-AFPLANE-2: by hand, erased, the counted errors, the refusals)', afPlane2Units());
report('the kind-2 and kind-3 OSD level on E144\'s and E122\'s boards (A-EVFLEVEL-2: by hand, full, the refusals)', evfLevel2Units());
report('the shown frame\'s boundary on E144\'s, E143\'s and E118\'s boards: the running bank\'s line time, and A15 read from the composite on kind 1 alone (test_shownframe.mjs)', shownFrameUnits());
report('accelerometer sample (S-ACCSAMPLE)', accUnits());
report('SD card and FAT / exFAT readers (S-SDCARD, refs/fat.mjs, refs/exfat.mjs)', storageUnits());
report('the host\'s card writer on FAT32 and exFAT, read back by refs/ (src/lab/cardfs.mjs)', cardfsUnits());
report('bin/card.mjs on a card the test makes: ls, put, get, mkdir, rm, refusals and usage errors', cardCliTests());
report('a plain JPEG for the camera\'s playback: its Exif header and thumbnail, refusals (web/photo.mjs)', photoUnits());
report('pictures put on the running card: the next DCF name, the input\'s checks, the saved session (src/lab/cardfs.mjs, src/lab/player.mjs)', await photoputUnits());
report('playback\'s index view and calendar: the grid, the answers, the page and cursor against the native module\'s (src/lab/playindex.mjs)', playIndexUnits());
report('the sweep of playback\'s keys: the judge of its steps and its known failures', playSweepUnits());
report('pictures put on the running card: what the pages convert, and how (web/addphotos.mjs)', await addphotoUnits());
report('the card as a file: the zip of its files, the copy read in parts (web/zip.mjs, src/lab/player.mjs)', await cardmoveUnits());
report('a movie file for the camera\'s playback, built by the test: its atoms and samples (test_playmovie.mjs)', movieUnits());
report('the movie decoder\'s register file (A-VDEC-1) and the NACH flush (A-NACH-1)', vdecUnits());
report('the movie decoder\'s header job on the lab\'s own stream (src/dev/vdec.mjs, h264.mjs; S-VDEC)', vdecJobUnits());
report('the movie decoder\'s pictures against an independent reader (src/dev/vdec.mjs, h264.mjs, refs/mov.mjs; S-VDEC)', vdecPictureUnits());
report('the movie encoder\'s stand-in: its stream and its jobs (src/dev/venc.mjs, h264enc.mjs; S-VENC)', mvravmUnits());
report('a movie frame\'s code by the movie mode, H.265 refused by the encoder, and its intra pictures (src/lab/mvrec.mjs, src/dev/venc.mjs)', moviemodesUnits());
report('subject frames: the scene\'s subject boxes, DISP_FRAME\'s transform taken back (S-SUBJECT)', subjectUnits());
report('the scene\'s own subjects: the drawings, their boxes and order, the marks in a picture (scenesubjects.mjs)', sceneSubjectUnits());
report('the DML engine\'s register file: images, output area, completion, refusals (S-DML)', dmlUnits());
report('the PDT / TRC unit\'s register file: resets, images, results, completions, refusals (S-PDT)', pdtUnits());
report('the DSP core of the image engine on bundles made in the test: the fields, the latencies, the loops, the transfers, refusals (src/dev/ndsp)', ndspUnits());
report('the C3D vector core on lists made in the test: fills, strokes, images, path queries, the copy, the interrupts, refusals (S-SMAPHF)', c3dUnits());
report('the C3D vector core on the machine of this model: its addresses, its interrupts, snapshots, the stop after a refusal, or another unit there (S-SMAPHF)', c3dBoardUnits());
report('the C3D driver\'s start and resource loader read from a synthetic block, a refusal per form, and --c3d model\'s refusals (H-C3DBOOT, S-C3DSHEET)', await c3dStartUnits());
report('the A53\'s ISC node-4 service against the oracle\'s recorded sccore, socket and CGI exchanges (S-A53ISC)', a53iscUnits());
report('the EMS1 engine\'s register file: tables, images, results, completions, refusals (S-EMS1)', ems1Units());
report('the tracking\'s results from the scene\'s subjects: TRC\'s words and particles, EMS1\'s motion (S-TRCRESULT, S-EMSMOTION)', trackUnits());
report('a handheld High Res Shot\'s alignment: the A53\'s planes, the block search, the luma (test_homography.mjs, S-HHHR)', await homographyUnits());
report('a handheld High Res Shot\'s merge: the DSP jobs\' records, the frames\' mean, the steps\' order (S-HANDCOMP)', await handUnits());
report('High Res Shot at 14 bits: the frame\'s packing, the codec, the records, the composed and merged values (A-RAWFRAME-2)', await hiresRawUnits());
report('the IS controller\'s six GIO pins: reset levels, directions, the group\'s interrupt on IRQ 131, refusals', isPinsUnits());
report('the IS controller on its link (S-ISMCU): chunks, RDY and RQ, replies, refusals by name', isMcuUnits());
report('the IS driver\'s record in a picture\'s maker note, tag 0x1600 (refs/isnote.mjs, bin/isnote.mjs)', isnoteUnits());
report('a boot from the reset vector: the engine\'s fill, the register files, PER_SIO, the A53\'s unpacker (test_boot.mjs)', bootUnits());
report('the dial encoder block: the driver\'s words, the counters\' turns, the pending bits and IRQ 318, refusals (A-ENC-1)', encoderUnits());
report('the other cores\' reset entries: the start-address stores of synthetic heads, the kernel\'s count, controls and refusals (coreStarts)', coreStartUnits());
report('CPU 1\'s start up to its command loop in a synthetic block: the places, and a refusal per form (cpu1Boot)', cpu1BootUnits());
report('the OSD engine\'s picture runs across a row end: drawn as one stream, counted, the refusals kept (A-BMPWRAP)', osdWrapUnits());
report('the imgpro unit\'s register file: the fills, their bytes and ends, refusals (S-IMGPRO)', imgproUnits());
report('the older boards\' imgpro unit: the fills and the linear copy by E144\'s words, refusals (S-IMGPRO)', imgproOldUnits());
report('the camera\'s suspend: the DRAM controller\'s words, the converter\'s scan, the rules (H-SUSPEND)', await suspendUnits());
report('the RAW codec\'s stream: strips by hand, round trips, refusals (S-CIC)', ciccodecUnits());
report('an .ORF\'s independent reader and the scene in a RAW frame (refs/orf.mjs, src/lab/hiresscene.mjs; S-ORFSCENE)', orfUnits());
report('the RAW codec\'s register file: a frame coded and decoded, the output limit, refusals (S-CIC)', cicUnits());
report('the RAW codec\'s register file on the older boards: E142\'s start, handler and end, refusals (S-CIC)', cicOldUnits());
report('the pipeline block, its codec and domain switch on the older boards: E144\'s decode, its bytes and end, refusals (S-IMGPIPEOLD)', imgpipeOldUnits());
report('the older pipeline block\'s other programs by the words five bodies\' drivers wrote (S-IMGPIPEOLD)', imgpipeOldPrograms());
report('the older pipeline block\'s encode: a picture alone, scaled in one go, the ends\' order, refusals (S-IMGENCOLD)', imgencOldUnits());
report('the older pipeline block\'s colour program: the chroma control, the matrix, refusals (src/dev/imgcolold.mjs)', imgcolOldUnits());
report('the serial NOR flash\'s read DMA: the driver\'s ten registers, the time, the bytes, IRQ 238, refusals (S-SNOR)', snorUnits());
report('the fetch guard of the sections still to load (--loader native, H-LOADPHASE)', stagedUnits());
report('the image engine\'s register file: an allowed run\'s end, an abort, refusals (S-DSPENG)', dspengUnits());
report('Live ND: the mean of its frames and the window of the DSP\'s job 9 (S-NDSUM)', ndUnits());
report('Live ND in the live view: which frames, their mean, the sums kept (A-NDLV-1)', ndLiveUnits());
report('Live GND: its filter, the frames behind it and the windows of the DSP\'s jobs 19 and 18 (S-GNDSUM)', gndUnits());
report('LIVE COMP: the merge of its frames and the window of the DSP\'s job 2 (S-LIVECOMP)', compUnits());
report('Noise Reduction\'s dark frame: the lab\'s hot pixels and their Bayer frames (A-HOTPIX-1)', dfUnits());
report('the scene\'s light: its option, the picture\'s cast, the sensor\'s signal (A-SCENELIGHT-1)', slUnits());
report('the debug UART: a core\'s characters as lines, the free count, refusals (A-UARTFREE)', uartUnits());
report('the face detector\'s engines: refusals, runs and records', faceUnits());
report('the face of the scene\'s person, for the face detector', personUnits());
report('unit 11\'s register file: the start pair, the end and its IRQ, refusals (S-IMGPRO11)', imgpro11Units());
report('the local tone correction unit\'s register file: two runs, no map written, refusals (S-IMGSAT)', imgsatUnits());
report('the image engine\'s emulator (src/dev/fenykl/) on fenykl\'s recorded words: notes and states as the Python\'s', fenyklWordUnits());
report('the image engine\'s device: its slots, the stop and the interrupt line (test_fenykl.mjs)', fenyklDevice());
report('unit 12\'s register file and the pipeline block\'s still mode: storage, the still\'s go kept, refusals (S-IMGPRO12, S-PIPESTILL)', stillUnits());
report('the still\'s measuring pass on the pipeline block: and the writing pass: the go, the ends, refusals (S-STILLMEAS, S-STILLENC)', stillEncodeUnits());
report('the image library\'s request as data: kinds 0, 3 and 21, refusals (src/dev/imgreq.mjs)', requestUnits());
report('the image library\'s requests by kind: their heads and the kinds 1, 2, 5, 6, 9, 11 and 18 (src/dev/imgreq.mjs)', requestKinds());
report('the noise reduction on a mosaic: the copy, the black levels, two passes, refusals (src/dev/rawnr.mjs S-RAWNR)', rawNoiseUnits());
report('the lab\'s baseline JPEG decoder against the independent one (src/lab/jpeg.mjs, refs/jpeg.mjs)', jpegUnits());
report('the pipeline block\'s and the JPEG codec\'s register file: a decode, its bytes and end, refusals (S-IMGPIPE)', imgpipeUnits());
report('the IMG edge guard\'s frames over a decode: the fill\'s frame around it, and the controls (display.mjs decoded_fit)', await decodedFitUnits());
report('S-MODPOST: the posts it takes, the guard\'s report, the object-name table (src/lab/camapp.mjs, src/fw/facts.mjs objectNameId)', await modpostUnits());
report('S-WIFIMNGR: the wireless manager\'s commands it answers, the stop by name at the others, the ends under S-TRAACK (src/lab/camapp.mjs wifi_rule, ble_rule)', await wifiUnits());
report('S-QRPAGE: what a background draw asks, the page and the code\'s place on it (src/lab/qrpage.mjs)', await qrUnits());
report('--wifi native: the A53\'s power words, the doorbells and the ISC\'s FIFO (src/dev/ca53.mjs, src/dev/intc.mjs, src/lab/a53node.mjs)', await wifimgrUnits());
report('a station on the camera\'s Wi-Fi: the ISC pool\'s allocator, the requests refused, the limits, the live view\'s datagrams (src/lab/memblock.mjs, src/lab/wifipeer.mjs)', wifipeerUnits());
report('a remote and a phone on the camera\'s Bluetooth: the start\'s data, each token\'s records, what is refused, the bond compared (src/lab/blepeer.mjs)', await blepeerUnits());
report('S-TAKERDY: the take requests it follows with TAKE\'s event or leaves unanswered (src/lab/camapp.mjs take_ready_rule)', await takeReadyUnits());
report('the Setup menu\'s cursor row for a cursor memory: the builder 0x51170a91\'s end (refs/menuref.mjs cursor_row)', menuRowUnits());
report('Setup page 6\'s clock date from the sub-CPU counter and its handlers\' swprintf conversions (refs/menuref.mjs scpu_date, wsprintf)', menuPage6Units());
report('the boot\'s firmware version step and the container\'s tail (src/fw/facts.mjs versionStore, src/fw/olyfw.mjs isTailOf)', fwversionUnits());
report('S-SCPUBOOT: the sub-CPU\'s boot loader answers a firmware update\'s connection and date read, and refuses its erase and write (src/lab/fwupdate.mjs)', fwupdateUnits());
report('S-DISPQ\'s queue: posts in an open DISPLAY run kept for the outermost run\'s end, in order (src/lab/dispq.mjs)', await dispqUnits());
report('K-DISPTASK\'s option: auto by default, task, lab, refusals (src/lab/disptask.mjs)', await disptaskUnits());
report('S-HEAP\'s fill option: off, a hex word, refusals (src/lab/play.mjs heapFill)', heapFillUnits());
report('the touch shutter under camapp 1: the fact on every body, S-RELSEQ\'s release from the application\'s gestures (src/lab/camapp.mjs)', await touchshotUnits());
report('S-RELSEQ\'s S1 by the focus mode (HALF_AF) and S-SEQSTANDBY\'s rest test (src/lab/camapp.mjs)', await fnLeverUnits());
report('S-RELSEQ\'s release by the settings: the rec view, the self timer (src/lab/camapp.mjs, src/lab/drive.mjs)', await relseqUnits());
report('S-RELSEQ\'s LIVE TIME and LIVE COMP before the OM-1: the settings, the presses, the updates, the limit (src/lab/liveshot.mjs)', await liveshotUnits());
report('H-DEFERHOLD: an event the application defers into itself, held and given back (src/lab/camapp.mjs DeferHold)', await firstshotUnits());
report('S-RELSEQ\'s sequential drive and AE bracket (src/lab/camapp.mjs, src/lab/drive.mjs)', await seqOldUnits());
report('S-RELSEQ\'s HDR bracketing (src/lab/camapp.mjs, src/lab/drive.mjs)', await hdrOldUnits());
report('several frames for a picture before the OM-1 (src/lab/camapp.mjs, src/lab/multiexp.mjs)', await severalOldUnits());
report('Focus BKT before the OM-1 (src/lab/focusbkt.mjs, src/lab/camapp.mjs, src/fw/facts-focus.mjs)', await focusOldUnits());
report('S-RELSEQ\'s Pro Capture before the OM-1 (src/lab/camapp.mjs procap_start)', await procapOldUnits());
report('High Res Shot before the OM-1: its composition, its refusals (S-HIRESCOMP, S-RELSEQ, test_hiresold.mjs)', await hiresOldUnits());
report('S-TAKEPIC\'s series, AE bracket and BULB before the OM-1 (src/lab/camapp.mjs)', await takeSeriesUnits());
report('S-IMGLIB\'s reading of a fill\'s request (src/lab/imglib.mjs)', await imageLibraryUnits());
report('the camera front end\'s control plane: the second init\'s program, A-CAMFE-1 / 2, SSG1\'s command unit (A-CAMFE-3 / 4), refusals (S-CAMFE)', camFeUnits());
report('the camera front end\'s frame, link, register DMA, exposure units and pulse channels (S-CAMFE, A-CAMFE-5 to 8, A-MECWAVE-1)', camFeFrameUnits());
report('the lens serial controller, deferred-call triggers and the lens (S-LENSMCU)', lensUnits());
report('the lens\'s focus group (S-LENSMCU, A-LENSMCU-4)', focusLensUnit());
report('the lens\'s optics, shading and drives\' replies (S-LENSMCU, A-LENSMCU-5)', lensOpticsUnit());
report('S-LENSMCU\'s answer to a capture\'s state frame (test_lenssnap.mjs)', lenssnapUnits());
report('the lens models: the catalogue, S-SCENE\'s mount, S-LENSMCU\'s apertures per step (src/lab/lenses.mjs)', await lensmodelUnits());
report('the page\'s lens part: the focal length slider, the lens line, the aperture menu, the scene carried across a lens change (web/ui.mjs)', lenspageUnits());
report('the zoom motor of a power zoom, S-ZOOMDRV (src/lab/zoomdrv.mjs)', await zoomUnits());
report('the session as a file: options, what it discloses, refusals, the route, the pages (src/lab/sessionfile.mjs)', await sessionlogUnits());
report('PER_SIO\'s served IIC transfers and the TG-5\'s charger (S-SIOIIC, S-CHARGER)', sioUnits());
report('the TG bodies\' sensor chips (S-PRESSCHIP, S-COMPASSCHIP, S-ACCCHIP)', sensorUnits());
report('two devices on one serial controller, by their addresses (S-SIOIIC)', busUnits());
report('debug API: argument checks, halt, trace filters, live route', await liveUnits());
report('debug API: the call op\'s argument checks, the exec trace\'s registers (src/debug/call.mjs)', callUnits());
report('the session tool\'s call token: entry=, stop=, frame=, mdr= and call:@FILE (host/session.mjs)', callTokenUnits());
report('the machine\'s second core: core numbers, local RAM, interleave, bank 2\'s request (src/core/cores.mjs)', await coresUnits());
report('a stopping watchpoint hit by any core: the order of the stops, the owed turns, idle and woken turns (src/core/cores.mjs)', await coresWatchUnits());
report('machine-owned time: the device event scheduler, the timer units on it, instructions moving the lab clock (src/dev/sched.mjs)', await mtimeUnits());
report('the machine\'s third core: core numbers, a turn each, bank 3\'s request, snapshot (src/core/cores.mjs, src/dev/intc.mjs)', await cores3Units());
report('the machine\'s core 1: core numbers, a turn each, bank 1\'s request (src/core/cores.mjs, src/dev/intc.mjs)', await cores1Units());
report('a core\'s own page at 0x47000000: data, code, snapshot, the default (src/core/cores.mjs)', await corePageUnits());
report('debug API: trace rules and edge cases (halfword device accesses, stub code, bus window, fetch faults, interrupt entry)', traceRuleUnits());
report('debug API: the VSC register-write trace: records, cores, filters, requests, --vsc-trace, controls (src/debug/debugger.mjs traceVsc)', await vscTraceUnits());
report('publication audit (throwaway repository, made-up firmware)', await pubauditTests());
report('Cortex-M4 core: decoder, executor, exceptions (hand-written)', m4Units());
{ const v = m4Vectors(); report(`Cortex-M4 core against QEMU's recorded vectors (${v.cases} cases)`, v); }
report('SCPU STM32L4 peripheral models (RCC, FLASH, GPIO / EXTI, U(S)ART, DMA, I2C, SPI, timers, RTC, ADC)', stm32Units());
report('the SCPU\'s own firmware behind the link: clock, frame log from the wire, byte mover', scpuM4Units());
report('replay across power cycle: Player phase transitions and Play.init wait predicate', replayPhaseTests());
report('host memory probe: main and worker isolate sampling (OM_HOST_MEM)', await memprobeTests());
report('host memory: both isolates\' external memory bounded over a long run, injected-leak controls (host/memprobe.mjs extGrowth, host/labposts.mjs)', await memBoundTests());
report('VSC channel LINE_NS rebase on running channel (F05)', vscRebaseUnits());
report('scripted session --lang option units (bin/session.mjs, host/session.mjs)', sessionLangUnits());
report('Player pacing and timing paths (BEHIND_NS re-anchor, 20 ms queue wait, --idle wall)', pacingUnits());
report('node host HTTP input-to-status latency, with injected-delay negative controls (host/server.mjs, host/proxy.mjs, host/portqueue.mjs)', await httpLatencyUnits());
report('checks.mjs portable /usr/bin/time RSS parsing and command selection (F40)', checksTimeUnits());
report('the gates\' own verdicts: nothing run, a crash, a mistyped name or a missing body is no pass (bin/checks.mjs, golden.mjs, modelcheck.mjs)', gateToolsUnits());
report('every exported test is called by the suite (test_gatetools.mjs)', suiteCallsUnits());
report('memSnapshot skipping unmutated read-only ROM pages (F25)', memSnapshotUnits());
report('web pages ?selftest=1 Card panel coverage (web/play.html, web/index.html)', await webSelftestUnits());
report('the pages\' keys: the focused control\'s or the camera\'s, where the focus came from, the buttons\' names (web/ui.mjs)', webkeysUnits());
report('the page on a phone: the finger\'s dial, the background, the messages, the card in pages and in parts, buffers given back (test_mobileweb.mjs)', await mobileUnits());
report('subject detection in the browser player: the learning data kept beside the firmware, a store cut, no room, another tab, the reads (test_subjweb.mjs)', await subjwebUnits());
report('playback\'s enlarged view: the stand-ins\' arithmetic against the native module\'s records (src/lab/playzoom.mjs)', zoomArithmetic());
report('the HDMI output\'s picture on the pages: its route, the node host\'s messages, when the page asks (test_hdmipage.mjs)', await hdmipageUnits());
report('the start options the node page changes: requests, refusals, restarts\' arguments (host/startopts.mjs)', await startUnits());
report('the page\'s mouse wheel as a dial (web/ui.mjs)', pagectlUnits());
report('the pages\' lock switch, settings file, position, metering and camapp 3: what each may do, the settings route (test_webopts.mjs)', await weboptsUnits());
report('second card slot HLS media status word under camapp 1 (units)', slot2StatusUnits());
report('S-PANELDONE gate flag-satisfaction checks (src/lab/menu.mjs)', panelDoneUnits());
report('masked stretches: the PSW hook on a blank image and the watch (src/core/maskwin.mjs)', maskUnits());
report('debug API non-mutating breakpoints and watchpoints inspection ops', debugInspectUnits());
report('static ES dependency cycle gate across emu/src (0 cycles)', cycleUnits());
report('the address tables\' gate: every E143 address of src/ ported on every body, A() refuses any other (src/fw/ports.mjs, src/fw/portlits.mjs)', portGateUnits());
report('the blocks a change needs: a module\'s items (test/changed.mjs)', itemUnits());
report('the blocks a change needs: the committed record (test/blockcode.json)', recordUnits());
report('the blocks a change needs: a made-up suite recorded and changed (bin/test-all.mjs --record, --changed)', await changedUnits());
report('E147 AEL/AFL (0x120b) control wiring, H-ADINIT on E143, E146 and E147, and envVar helper', magnifyUnits());
report('session CLI --cpu2 / --camapp / --play-native options (bin/session.mjs, host/session.mjs)', sessionCliUnits());
report('the session\'s touch:, scene:, usb:, hdmi: and second-slot tokens, the pages\' rows of the two ports (test_sesstokens.mjs)', sessTokenUnits());
report('the strobe\'s trigger unit: its registers, a light\'s end, a train, what it refuses (test_stbunit.mjs)', stbUnitUnits());
report('a flash on the hot shoe: its replies, its description, the flash: tokens (test_shoeflash.mjs)', shoeFlashUnits());
report('the flash\'s light on a scene of its own: the guide value, the inverse square law, the meter\'s cells (test_shoeflash.mjs)', flashLightUnits());
report('a phone\'s position: the packet and the refused inputs (src/lab/phonepos.mjs; test_position.mjs)', positionUnits());
report('the live view\'s histogram: its scale and bins (src/dev/vsccompose.mjs; test_livehist.mjs)', await livehistUnits());
report('playback\'s histogram: the picture in the box, the request (src/lab/playhist.mjs; test_playinfo.mjs)', await playHistUnits());
report('the scene: tokens before the boot, by the body\'s lens (test_scenetokens.mjs)', await sceneTokenUnits());
report('a touch\'s pixel on the page and the panel (test_touchpixel.mjs)', touchPixelUnits());
report('a movie\'s file read for playback, against an independent reader (src/lab/playmovie.mjs, refs/mov.mjs; S-MOVPLAY)', movieFileUnits());
report('a movie\'s clock and states against E143\'s native module\'s (src/lab/playmovie.mjs; test_playoldmovie.mjs)', moviePlayerUnits());
report('a movie\'s pause, steps, searches and sound (src/lab/playmovie.mjs; docs/hle-gaps/4.8.md 4.8.61; test_playoldmovie.mjs)', movieControlUnits());
report('playback\'s picture from its file: Orientation, frame, turns, reasons (src/lab/playpic.mjs; test_playfile.mjs)', playFileUnits());
report('USB Storage: the cable\'s switch and the session tokens (test_usbstore.mjs)', usbStoreUnits());
report('live debug API cpu2 inspection op (src/debug/live.mjs)', debugCpu2Units());
report('the native cores in the debug API: the core op, probes that name a core (src/debug/, src/core/cores.mjs)', await coreInspectUnits());
report('the USB mode\'s choice read by its form, --usb host\'s refusal (test_usbselect.mjs)', await usbModeUnits());
report('budgeted continues: a pause in a loop that visits at every pass, slices as one continue (src/machine.mjs)', budgetUnits());
report('stopping watchpoints that another core hits: the stop, the core named, the run after it (src/core/cores.mjs)', coreWatchUnits());
report('the USB device controller\'s model on the start\'s register order, the USB tasks\' start rows (test_usbdev.mjs)', await usbDevUnits());
report('the scripted PTP host\'s containers, DeviceInfo reader and transport (test_ptphost.mjs)', await ptpHostUnits());
report('the JPEG of a shot for a computer: its places in the image, its size, buffer and length (test_tether.mjs)', await tetherUnits());
report('where a picture goes under the PC\'s control, the live view\'s buffers for it (src/fw/facts-tether.mjs)', await ptpPictureUnits());
report('the eye sensor\'s driver found by its pin set-up, its chip\'s registers (src/fw/facts-eye.mjs, src/lab/eye.mjs)', await eyeUnits());
report('the eye sensor\'s driver that polls, its chip\'s thresholds and held interrupt (src/fw/facts-eye.mjs, src/lab/eye.mjs)', await pollUnits());
report('the lens\'s aperture drives and the live view\'s blur by them (src/lab/lensmcu.mjs stopTo, src/lab/scene.mjs)', previewUnits());
report('the phase AF\'s own task: its correlator, its maps\' numbers, the lens\'s drive in step (test_fcsnative.mjs)', await fcsUnits());
report('pictures for the PC behind one another: whose answer REC_FILE gives, their ends, the link\'s end (test_tetherqueue.mjs)', await queueUnits());
report('whose sleeps are the lab clock\'s in a lab call (src/lab/menu.mjs, test_pwrlater.mjs)', await sleepRuleUnits());
report('OM_POWER_LATER and OM_NO_STORAGE refuse a value that is not theirs (test_pwrlater.mjs)', await optionUnits());
report('a picture\'s file with all its detail: the encoder, its scale, the drawing by tiles (test_jpegfull.mjs)', await jpegFullUnits());
report('Focus Stacking\'s arithmetic: the DSP\'s jobs 3 to 7, the block search, the scale (test_focusdsp.mjs)', focusDspUnit());
report('a still computed from its Bayer frame: the route and each stage\'s arithmetic (test_imgdev.mjs, S-IMGDEV)', imgdevUnits());
report('the four units of a still together on a small frame, and what is refused (test_imgdev.mjs)', chainUnits());
report('the image pipeline\'s three register forms and the route its words describe (test_pipeform.mjs)', pipeformUnits());
report('a still computed from its frame on the older pipeline block, and what is refused (test_imgdevold.mjs)', imgdevOldUnits());
report('browser player cpu2 / camapp / play_native URL args and session text (web/args.mjs, web/ui.mjs)', webArgsUnits());
report('the C3D task\'s jump table of five commands a kind (src/lab/c3d.mjs c3dTableEnd)', evfSelectUnits());
report('the strict mode\'s risky operations: long interrupt holds, code over a cache line, range invalidates, kind tables (src/lab/strict.mjs)', await strictOpsUnits());
report('interrupt routes of the shared IRQs (src/fw/irqroute.mjs)', irqRouteUnits());
if (runFacts) {
  const fa = factsTests();
  report(`firmware facts (${fa.models} unpacked main blocks, the rules on ${fa.ran})`, fa);
  report('the image library\'s table of kinds on each body (src/fw/facts-imglib.mjs)', kindRules());
}
report('walks: kinds, signatures, the seeded choice, the shrinking, the table of known stops (host/walk.mjs, host/walkstops.mjs)', await walkUnits());
report('the touch controller\'s sleep and wake (src/lab/touchpanel.mjs, test_walkfound.mjs)', walkFoundUnits());
report('a body a test leaves out is named as NOT RUN (test/*.mjs, test_ledger.mjs)', skipLines());
report('what a child of bin/test.mjs that failed says, whole (test/testrun.mjs childLines, childSaid)', await childUnits());
report('no block of bin/test.mjs loses it, or starts children past OM_TEST_JOBS (test_ledger.mjs)', lossLines());
report('MCP server: the protocol, the tools\' arguments, docs/mcp.md (bin/mcp.mjs)', await mcpUnits());
report('a checkout with a space in its path: the tools find their files, no path by hand from a file URL', pathspaceUnits());
report('camera records: the format, the log reader, the comparison and its controls (refs/camrecord.mjs, bin/camrecord.mjs)', camrecordUnits());
const pu = purity();
report('purity', { checks: pu.files, bad: pu.bad });
process.exit(verdict(bad));
