// REC_FILE natively on E143, E146 and E147, on the E144 family's E144, E148, E139, E134, E137, E142, E140 and
// E125 and on E145 (its loop inlining the start and the finish), on E130, E133, E129 and E132, whose REC is the
// version before the family's (E132 recording through rec_file_destination_record), and on the E118 family's E122,
// E118 and E120 (src/fw/models.mjs rec_native; docs/hle-gaps/4.8.md 4.8.10, docs/model-survey.md findings 131 to 136,
// 156): S2's picture file recorded by REC_FILE's own task from the packet REC_IMAGE posts it, with the file's header
// made by REC_IMAGE's own header maker. Addresses and offsets are E143's (D unless tagged); each body's are the ones
// the rule reads (fact 'rec_file', src/fw/facts.mjs recFile, on the E144 family recFileQueue, on E130, E133, E129
// and E132 recFileInline, on the E118 family recFileFrame). A body without rec_native keeps S-RECFILE
// (src/lab/storage.mjs); none of the 19 since 2026-11-16.
//
// REC's packet (316 bytes): its fields by the firmware's own names, from the packet dump 0x50541561 (D). REC_MAIN
// builds it (0x50539e89..0x50539f0e clear it), REC_IMAGE posts it to REC_FILE's queue REC_EXEC_FILE 69 (0x6004324e)
// with 0x5053990f after its image (0x50542359; for the modes 4100, 4103, 4105 and 4115 at once, 0x50541f16): of the six
// references to the queue's id, three are REC_FILE's own (its init 0x5053f189, its receive and its exit), two
// REC_IMAGE's and one the object-name list's, so nothing else posts to it (D). REC_FILE (task 27, 0x5053f1a4) waits on
// flag 265 (0x60043182) for the pattern 3: 2 the queue (its receive 0x5054dd40, 316 bytes, then the handler 0x5053f354,
// which returns to 0x5053f20d), 1 REC's packet ring (its receive 0x5054ebc8(1), then the same handler, returning to
// 0x5053f249). The queue post after the image is not a normal JPEG's (E143, hle-gaps/4.3a.md 4.3.3, D): REC_IMAGE's
// 0x505422f1 posts there only where 0x5054ca14 gives 0 (Mode 4097 with the record's +38006 not 0 and 0x5054bf6c not 0,
// which needs the record's +38764 to be 22); a normal JPEG goes into the ring (0x5054eaf0, 120 slots of 316 bytes at
// 0xa3323a38) and REC_FILE's flag is set across the cores (0x5054de46, by REC's bind table 0xa332ce5c, entry 7:
// REC_FILE's flag, pattern 1, core 0, then cpu_conn 0x50035afd). E146 and E147 (D): the packet is 276 bytes with other
// offsets (their dump's), and REC_IMAGE keeps the image's address and size not in it but in an image record of 52
// bytes that the packet's +180 points at, which REC_IMAGE's task keeps on its stack and inits itself; REC_FILE is
// task 27 and REC_IMAGE task 28 there too, and a normal JPEG takes the same ring (docs/hle-gaps/4.3a.md 4.3.5).
// The E144 family's REC version (D on E144, docs/model-survey.md findings 118 to 123): the packet is 300 bytes, every
// field in it; REC_FILE (task 31 on E144) waits on its queue alone, with no event flag, and REC_IMAGE's
// rec_make_image_finish posts a still's packet to that queue (S-RECIMAGE's post is that route there); the EXIF init
// flushes no cache and rec_jpeg_exec clears no header area through the image engine (no K-CFLUSH answer, no fill stood
// in); the clock read is the rule's. REC_IMAGE's task runs natively, as on every body before the OM-1 since 2026-12-26
// (fact 'rec_image' by its second form, recImageQueue; image_queue; docs/model-survey.md findings 177, 186 and 196).
// The REC version before the family's (E130, E133, E129 and E132; D on E130, docs/model-survey.md findings 131 to
// 136 and 156, the addresses at src/fw/facts.mjs recFileInline): the packet is 284 bytes with other offsets
// (REC_MAIN fills it from the request it dumps field by field; the names here are E143's for the same uses, I);
// REC_FILE (task 30) waits on its queue alone and inlines its start and finish; its record step is rec_make_file,
// which keeps its file context (84 bytes) on its own stack and records through the whole-file recorder's builders, so
// the lab reads the file's fnode and stamp at the registration's entry (fact rec_file.context, contexts null); it
// reads no Media2 and no RecordDevice (null: not written; on E132, whose record step is rec_file_destination_record,
// RecordDevice is read and written, bit 0 the card, as on the family); REC_IMAGE's task posts a still's packet to
// REC_FILE's queue (S-RECIMAGE's post is the camera's route) with Free set from rec_bracket_update's result, 1 for the frame that ends a shot, and
// REC_FILE then answers the requester's ObjResponse queue with the status (also where Dst is 0): S-RECIMAGE sets
// Free and takes the reply (fact rec_file.reply), as S-RECREQ does on E143; the EXIF init flushes no cache,
// rec_jpeg_exec clears no header area, and the header maker divides by no crop area (it makes the area from
// ImgAspect and the image size's code: crop []). REC_IMAGE's task runs natively, as on E144 (image_queue;
// docs/model-survey.md findings 186 and 196), and S-RECREQ takes the reply of each frame
// The E118 family's REC version (E122, E118, E120; D on E122, docs/model-survey.md findings 143 to 146; every address
// and offset the rule's, src/fw/facts.mjs recFileFrame, with E122's as its evidence: this file names none of them,
// src/lab's literals being E143's, bin/port.mjs): the packet is 216 bytes (280 on E118 and E120) with no dump, its
// fields read from the code that uses them; REC_FILE (task 33) keeps it on its stack and waits on its queue
// REC_EXEC_FILE alone, to which REC_IMAGE's task posts a still's packet with REC's post; it calls rec_make_file (E118
// through rec_file_destination_record, by RecordDevice bit 0), whose rec_file_record keeps the file context in its
// own frame and makes the DCF steps itself: the open (code 0x32), the reservation, a call of the file system's
// allocation in REC_FILE's own task, the chain write, a message {REC_POST_FILE, , 0x54, block} to the file module
// with the reply read from the queue REC_POST_FILE, which FILECLBK's reply answers natively, the directory entry
// (0x66) and the registration (0x33); then the buffer freed to REC's pool, the shot's DCF checkout (no pending entry:
// REC's checkout warning, E143's) and, unless the packet's Free is 0 and its Dst is not, REC's reply {Status, +16,
// +20} to the packet's ObjResponse. The EXIF init flushes no cache, rec_jpeg_exec takes the file's buffer from REC's
// pool, clears no header area and sets BuffAddr1 / BuffSize1 itself, and the header maker divides by none of the
// block's zeros (no crop area, no zoom ratio set)
//
//   H-EXIFINIT  the EXIF module's init (0x504298bd, the start function's call at 0x501e9a7c, not run by the lab)
//               natively before the first picture (with TAKE_MAIN's still states natively, at the application's start:
//               exif_init, take.mjs bring_up): the EXIF parameter template (0x62a6c358, 92252 bytes; 0x5042aca2:
//               the versions 0231 / 0100, R98, and Make and Model from the settings store, ids 11073 and 25329, through
//               0x5042ceb5), then the cache flush K-CFLUSH 0x5004e68a (called from 0x504298ef), answered
//   H-RECINIT   REC's module init (0x50539665, the start function's call at 0x501e9806) natively before the first
//               picture: its queues bound to its tasks' flags (REC_FILE's at 0x5053f189), REC's memory pools
//               (0x5054b00d)
//   H-RECFILE   REC_FILE (task 27) started with act_tsk, as the start function starts REC's tasks after the init (I:
//               which call starts it is not read); it then waits on its flag (the E144 family's on its queue)
//   H-RECPRECON (where the rule reads the EXIF set, exif.set: E143, E146, E147) IMG_PRECON's module init (0x502a49b3,
//               USTART2's stage's call at 0x501e8ec0, which the lab's start does not run) natively before the first
//               picture, unless H-EXPINIT ran it (src/lab/take.mjs, --take probe with --cpu2 native) or H-PRECONTASK
//               (src/lab/suspend.mjs, the option sleep on): its two queues
//               bound to its flag (0x5002c285), its 13 settings from id 50674 on reset to their defaults (0x50041dbc;
//               X: the values the lab's store holds already), properties copied from the settings store (0x5004188b)
//               and the white-balance preset table 0xa31f1bd0 (0x5039950e), whose rows the EXIF set's gains read
//               (docs/hle-gaps/4.3a.md 4.3.11)
//   H-SHOTALLOC (where the rule reads it, fact 'take_shot', src/fw/facts.mjs takeShot: E143, E146, E147;
//               docs/hle-gaps/4.3a.md 4.3.13) the picture's shot in TAKE's shot table, as the camera application takes it
//               before its take-picture request and gives it back afterwards: CapBuf_TakeBuff's call of api_rec's
//               take-buffer allocation (API 0x20019), natively before S-EXIFPRM, which has TAKE's own allocation
//               pick a free id and take the shot's buffers from MM by the kind the settings give (X on the three:
//               id 1, the entry's flags 0x7d: the Bayer and thumbnail handles, the shot's record with its handle, and
//               the five other buffers, no error logged); and its call of api_rec's free (API 0x2001a) natively once
//               REC_FILE's reply is taken and both REC tasks wait again (I: when the application frees it is not
//               read), which leaves the entry free and MM's handles for the next shot (X: 20 shots, the same id and
//               handles each). The id is the packet's HandleTarget and its record, by TAKE's own lookup, the block
//               S-EXIFPRM fills, as REC_MAIN's still handler sets pExifParam from HandleTarget (D). The buffers hold
//               no sensor image: nothing in the lab writes the Bayer, thumbnail or other buffers, so a reader of
//               their pixels gets what MM's memory holds (the lab's DRAM, zero unless something else wrote there).
//               TAKE's lock of the entry for the take (its +26, TAKE_MAIN's on taking the request) is not set: TAKE_MAIN
//               does not run. Since 2026-11-22 the Bayer buffer can hold S-RAWFRAME's pattern (below)
//   S-RAWFRAME  (with H-SHOTALLOC's shot, where the body's bytes have the form rawframe.mjs reads: E143, E146, E147; src/lab/rawframe.mjs;
//               docs/hle-gaps/4.3.md 4.3.14) the shot's Bayer buffer, which the sensor's DRAM capture fills on the
//               camera, filled with a lab pattern right after the allocation: its handle by TAKE's Bayer lookup and
//               its address by MM's, natively as rec_ImgProCtrl_Src_Bayer asks them, its geometry the one that
//               reader gives a normal still (12 bits, stride 5360, 5208 x 3912) and the frame's 33,549,312 bytes
//               inside MM's block of the handle (A-RAWFRAME-1: the packing). No other buffer of the shot is written.
//               In use only where that block is memory of the lab's (rec.raw_skip says why not): MM's bank 0 starts at
//               0xb8000000, inside the E143 family's 512 MiB of DRAM since 2026-11-23 (src/fw/board.mjs dram_size;
//               before, 384 MiB, it was not in use by default; docs/hle-gaps/4.3.md 4.3.17)
//   S-ORFSCENE  (with S-RAWFRAME and H-RECWB, a RAW or RAW + JPEG still taken with the live view on; docs/hle-gaps/4.3.md
//               4.3.114) that pattern replaced by the scene of the capture as the sensor would leave it (A-RAWSCENE-1),
//               behind the white-balance step, with the levels REC_PREPRO's end leaves in the record (orf_scene)
//   S-RAWTHUMB  (with S-RAWFRAME, by default, OM_EMU_REC_WB=off the opt-out, 4.3.57; E143, E146, E147 where the
//               forms rawframe.mjs thumbGeometry reads are found; docs/hle-gaps/4.3.md 4.3.18) the shot's thumbnail, which REC_PREPRO's
//               white-balance step reads: its handle by TAKE's thumbnail lookup and its address by MM's, natively, its
//               size the step's table row (128 x 62), four planes of a reduction of S-RAWFRAME's pattern (A-RAWTHUMB-1)
//   H-RECWB     (with S-RAWTHUMB) REC_PREPRO's white-balance step natively in REC_PREPRO's place, after TAKE's fills
//               and before REC_IMAGE's post: rec_precon_wb_exec (0x5054eeeb) on the shot's record, HandleTarget and Mode,
//               as rec_precon_exec calls it for a still; its gains (the record's +37810..) must not be 0, and with them
//               the image library's parameter set runs natively in REC_IMAGE's task (S-JPEGENC's skip of it dropped;
//               its status must be 0), which calls REC's white-balance callback into the maker notes' WB_RBLevels
//   H-TAKEFILLS (where the rule reads them, fact 'take_fills', src/fw/facts.mjs takeFills: E143, E146, E147, with
//               H-SHOTALLOC's shot; docs/hle-gaps/4.3a.md 4.3.13) TAKE's own fills of the shot natively, before the rest of
//               S-EXIFPRM, in the still states' order on TAKE's context (0x62a4a358) and a take-picture packet of the
//               lab's (+0 the shot's id, +8 the flags 0 of api_rec's takePicture for a single still, +60 the exposure
//               record): RdyStart's mode bytes (0x503c28c7 on the packet), RdyFcsTake's copy (0x503c4509), Standby's
//               entry (0x503b09dd) with the copy and no packet, which copies them into the context and clears the
//               frame count (its tail, which takes the packet into the still states, 0x503b0de6, is not run: I, the
//               entry's own no-packet path); StlRdy1's exposure record from TAKE's ring (0x503baeb6; TAKE_MAIN's init
//               of the slots' indices does not run, so each shot takes slot 0) filled (S-EXIFPRM's fill); the packet
//               word (0x62a4a350) set to the packet, as Standby's tail keeps it; since 2026-11-22 StlRdy1's request to
//               the strobe sequence (0x503b8126(context, packet), StlRdy1's function's last call at 0x503b139d: the
//               exposure request at the context's +3144 built, the strobe sequence's still decision 0x501bc976 asked,
//               its status kept at +3140, which must be 0, and its answer copied back: Sv into the context's +3346,
//               which takepic copies into +38174; the request's +204 and the context's +3352, which takepic copies
//               into +6720 and +38160; docs/hle-gaps/4.3a.md 4.3.13 item 1c), after H-STBPROP; StlRdy2's shot-record fill (0x503bba51:
//               the template's copy, the settings fields, the shutter range); StlTake's capture fill (0x503bcaa2: the
//               camera's clock read into +37800 among its fields), the key (0x503baa2d), the frame count's step
//               (0x503b23e3) and the fill after the key (0x503bc4fe); since 2026-11-17 then takepic (0x503bcd51, as
//               StlTake's registered function 0x503b2e5d calls it: d0 0, the context, the packet word's packet), with
//               S-AFMKNT in place of its AF maker-note fill; StlTake's reply 37's lens fill (0x503bd137: the lens
//               step 0x5011fcf4 on S-LENSMCU's lens, the focal length +38792); and the third fill (0x503bd1fa, from a
//               function object of TAKE's, 0x503b7e2c), which ends in the EXIF set (0x5042992d at 0x503bd48e). The
//               calls' d0, another mode's shot id, is read only where the context's mode byte (+3122; E146 and E147
//               +3324) is 4, which a single still's mode bytes do not give (refused). Each must log no error. The
//               ring slot is freed after the EXIF set (0x503baf23, StlEnd's)
//               On the E118 family (E118, E120, E122; since 2026-12-27, docs/model-survey.md finding 211) the fills are
//               that family's (src/fw/facts-takeold.mjs takeFillsOld; take_fills_old below), and S-EXIFPRM, which
//               writes the record first, keeps of its own the ISO, the file type and a bulb shot's time; the strobe
//               sequence's fill of the flash's fields is not run, on these three and on the 13, and leaves them 0
//               On the 13 bodies after it (finding 221) too, by src/fw/facts-takemid.mjs takeFillsMid, with Standby's
//               entry for the context's modes before the builder, the frame count's step, and on E144, E148, E139, E142
//               and E140 the AE module's row for the release marked for the last fills, whose AF maker-note fill logs
//               without it (D, E144 0x50410f16; TAKE_EXPOSE's task, which marks it, does not run). S-AFMKNT there gives
//               the full frame only where that fill, run natively, leaves a crop area with no size
//   H-STBPROP   (where the rule reads the strobe parts: fact 'take_fills' strobe.props; at the play bring-up where
//               the session runs TAKE's tasks, src/lab/play.mjs stb_props_bring_up, docs/hle-gaps/4.3.md 4.3.48, else
//               with H-TAKEFILLS) the strobe module's fill of its property table's pointers (0x501c20b0(0): the table
//               0x60350410, 122 rows {id, size, pointer}, each pointer fetched from the property store, 0x500417b0),
//               the call the strobe module's boot init makes at 0x501c225c (boot mark 1_H, 0x501c2238, which the lab
//               does not run; the rest of it writes the pin block 0x9b800000, which the lab stub refuses, X),
//               natively once per session, before the first strobe request. Without it the module's property read
//               (0x501c20e0, the still decision's call at 0x501bca10) finds a row's pointer 0, fetches it and logs
//               0x24000615 (0x501c2209..0x501c2220; X, twice in the first request). docs/hle-gaps/4.3a.md 4.3.13
//   S-AFMKNT    (with H-TAKEFILLS; on TAKE's native route the fill runs natively, take.mjs, docs/hle-gaps/4.3.md 4.3.94)
//               takepic's AF maker-note fill (0x509b08f0, one caller: takepic's 0x503bceee), the AF module's: its first call (0x508c9bfe) writes the record's crop areas +40858 and +40866 from the AF
//               point (0x509b01ec, which reads TAKE_FOCUS's context, the pointer 0xa33d9560 that TAKE_FOCUS's
//               interface init sets), the AF result's fields (+4962.., +40876.., +40916.., +14642.., +38512.. from the
//               AF library's state 0xa33b25c8..0xa33b262a) and calls, through the word 0xa33b262c that TAKE_FOCUS's
//               release-take start sets (0x509a847a -> 0x508ca329: the AF library's 0x508caa31), the copy of the AF
//               library's debug record (36472 bytes from a buffer of its table 0xa33ba98c into +41052). None of that
//               state exists in the lab: TAKE_FOCUS's inits and the AF library's init (0x508bede6, which logs
//               0x1c005002 in the lab) do not run in a session with H-TAKEFILLS, FCS on CPU 1 not at all; natively it
//               reads TAKE_FOCUS's context through a null pointer and its callback faults or, with the word set,
//               logs 0x0f807001 for the missing buffer (X, E143 probes). The stand-in answers the call: the two crop
//               areas the full frame {0, 0, 1, 1} (I, S-EXIFPRM's before it; the areas are checked against the
//               rule's rec_file crop), the AF fields left as the template's. docs/hle-gaps/4.3a.md 4.3.13
//   S-EXIFPRM   (with H-TAKEFILLS: nothing of the shot's record since 2026-11-17: takepic's copy, the EXIF set and,
//               through S-AFMKNT, the crop areas are TAKE's own fills'; exif_param checks the settings fields and
//               takepic's copy against the exposure record)
//   S-EXIFPRM   the shot's EXIF parameter block (pExifParam, the packet's +28; on the camera TAKE's per-shot record,
//               0x503afc3e(HandleTarget), 92252 bytes; with H-SHOTALLOC that record, else a block of the lab's), as
//               TAKE's takepic hands it to REC, whose shooting values
//               takepic fills and the lab does not run: the template copied by TAKE's own copy (0x504298f9, TAKE's
//               call 0x503bba70); the camera's clock read natively (0x5012b7cd) into the capture's time record at
//               +37800 (I: TAKE's; the EXIF set formats the dates from there, 0x5042c16e); the crop areas +40858 (JPEG)
//               and +40866 (RAW), whose zero the header maker would divide by and which neither the EXIF set (D: no
//               access in 0x5042b50d..0x5042cd6f; X: 0 after it) nor REC writes, {0, 0, 1, 1} (I: the full frame, by
//               0x5054a031..0x5054a0ad's arithmetic (x + 1) * width / xden - 1); the fields REC_IMAGE reads that
//               TAKE's fill takes from the settings store (below); then, where the rule reads it (exif.set: E143, E146,
//               E147), the EXIF set natively (0x5042992d, takepic's call at 0x503bd48e with a0 the block;
//               hle-gaps/4.3a.md 4.3.11): the dates (0x5042c16a..0x5042c196: 0x5012bd20 with the format 0x4200 into
//               DateTimeOriginal +4089, copied to CreateDate +4109 and DateTime +1364), the digital zoom ratio +4228
//               (EXIF 0xa404; X: 0/100, which the header maker 0x504287f1 divides by its denominator), the maker
//               notes' white-balance gains from H-RECPRECON's table (TAKE's arithmetic block 0x5039821c, 18 calls,
//               X; with the table's zeros it divides by zero at 0x50398ca5, X) and the shooting values from takepic's
//               fields (0x503bcdac..0x503bcee1: Tv +38164 and Av +38178 from its exposure record, Sv +38174 from
//               TAKE's state); before it, where the rule reads them (fact 'take_exposure', src/fw/facts.mjs
//               takeExposure: E143, E146, E147; docs/hle-gaps/4.3a.md 4.3.13), TAKE's exposure as its still states make
//               it: StlRdy1's exposure record (96 bytes, a slot of TAKE's ring on the camera, here a record of the
//               lab's) filled natively by its fill (with the still's flags on E143; E146 and E147 a fill of the
//               record alone) from the settings store (Tv 41002, 41034, Av 41018, 41082), where the exposure plan
//               publishes them (S-EXPOSE's take_expose_calculate; X: the plan's Tv and Av), the shot-record fill's
//               copy of TAKE_EXPOSE's shutter range (into +38166 and +38168, to which the set clamps Tv) natively,
//               and takepic's copy of the record's +6, +8, +10, +56, +58 and +60 into +38164, +38172, +38178,
//               +38170, +38176 and +38180 (the copy alone, not takepic). The fill's own stores do not reach +56, +58
//               or +60 (D), so those copy the lab record's 0; what the camera's ring slot holds there is not read
//               (?: docs/hle-gaps/4.3a.md 4.3.13). So on E143 ExposureTime is the plan's
//               shutter as the set gives it (1/250 s for S-SCENE's default scene, X); E146 and E147 start at a GUI
//               state where S-EXPOSE does not plan, so a shot before S1 has left it finds the settings 0 (1 s), a
//               later one the plan's (X). Sv +38174 (TAKE's state) stays 0, so ISO is 25 (REC_IMAGE's; with H-TAKEFILLS's strobe
//               request since 2026-11-22 the strobe decision's Sv, ISO 200, X), and FNumber
//               0/10 (the lens flag +37982 bit 12 is takepic's lens step's, not run; 0x5042c460); focal length, the
//               lens and the image size the template's.
//               Where the rule reads no EXIF set (the E144 family, recFileInline's and the E118 family's versions) it
//               does not run, and S-EXIFPRM formats the dates natively as it does and sets the zoom ratio 1/1 (I: no
//               digital zoom). There four shooting values are made since 2026-12-23 (exif_values; fact 'exif_shot',
//               src/fw/facts.mjs exifShot, D for the functions and offsets; docs/model-survey.md finding 175):
//               ExposureTime and FNumber by the set's own two conversions of Tv and Av, settings 41002 and 41018,
//               which TAKE's exposure record takes and S-EXPOSE's plan publishes, between the limits TAKE's
//               shot-record fill takes (TAKE_EXPOSE's shutter range; settings 49418 and 50026, or on a built-in lens
//               the set's two getters) at the step of setting 35818; ISO by the converter of rec_bracket_after_trig
//               (without the frame's step) on the plan's Sv, setting 50522 (I: on the camera TAKE's state gives the
//               Sv); FocalLength by the getter TAKE's lens step or, on a built-in lens, the set stores it from; where
//               PER_ROTATE runs (E144, E148, E139, E137, E142 and E140) Orientation from its getter's code, which
//               takepic stores and of which the set keeps 6, 3 and 8, else 1 (D; X, the shot of a camera on its side).
//               The file says what the shooting screen shows (X: the 16 bodies, each at two brightnesses). TAKE's own
//               fills then run on the 16 (H-TAKEFILLS), with the strobe sequence's for a shot without a flash, and give the
//               rest of the set's values, but for the white balance gains (H-RECWB's step, not run: the template's;
//               docs/model-survey.md finding 221). Also the record's fields REC_IMAGE
//               reads (below) that TAKE's fill takes from the settings store, each read natively with the
//               settings read 0x500417da as TAKE's fill reads it (D): the bracket's +38074,
//               +38076, +38078, +38080 (ids 35217, 38737, 38769, 38785, halfwords) and +38086 (id 40401, a byte), from
//               0x503bbd26..0x503bbd98, from which rec_bracket_entry (0x5053b1dc) takes the last frame's index
//               (0x5053b33f..0x5053b375; with them 0 it is 65535 and REC_IMAGE loops, X), and the aspect +38122 (id
//               12417, a byte, 0x503bc035..0x503bc044), which rec_bracket_update makes the packet's ImgAspect
//               (0x5053b45d..0x5053b469); on E146 and E147 at the offsets the rule reads (+37726.., the aspect +37774);
//               and the three fields rec_ImgPro_CreateParam's format word is made from (since 2026-11-14), the
//               picture mode +38037 (id 38017, or 40209 where it gives 6, as TAKE's fill reads them), the code +38008
//               (49169) and the art parameter +38772 (17601; E146 and E147 +37689, +37660, +38224), so that the
//               image library's create takes the constructor the picture mode selects, as on the camera: on E147 at
//               the creative dial's COLOR, MONO and ART positions not the still constructor (docs/hle-gaps/4.3a.md 4.3.12)
//   REC_IMAGE's own task makes the packet's file buffer and header and hands it to REC_FILE natively, from the packet
//   REC_PREPRO's task posts it (H-RECIMAGE, S-RECREQ; hle-gaps/4.3a.md 4.3.3; on E146 and E147 since 2026-11-10, at
//   the addresses the rule reads, fact 'rec_image', src/fw/facts.mjs recImage, docs/hle-gaps/4.3a.md 4.3.5, where the post
//   to REC_IMAGE's queue is REC_RAWNR's, the task REC_PREPRO posts a normal still to there, D):
//   H-RECSHARED REC's shared objects' init (0x5054dbe8: the packet rings' heads 0xa33235fc and slots 0xa3323a38, the
//               flag bind table 0xa332ce5c with REC_FILE's flag at entry 7, its done byte 0xa332ce59), natively before
//               the first picture: on the camera REC_MAIN_CPU2's task (0x5053d5dc) runs it at its start on CPU 2
//               (0x5053d5e4; also 0x5054ede9), which the lab does not run. Without it REC_IMAGE's set of REC_FILE's
//               flag finds no entry and REC_FILE never takes the packet (X)
//   H-RECIMGPRO the image library's IRQ attach (0x5048c3a0), its request ids' bitmap clear (0x5048ba3a) and the imgpro
//               unit's init (0x5050a6b2) natively before the first picture where the application's start did not run
//               them (camapp 3's H-IMGPROINIT does): REC's header clear asks the unit for a fill (below), whose end
//               comes as IRQ 300 (docs/hle-gaps/4.3a.md 4.3.1)
//   H-RECIMAGE  REC_IMAGE (static task 28, 0x50541c45) started with act_tsk after REC_FILE (I: which call starts it is
//               not read); it waits on its queue REC_EXEC_IMAGE 70 (its id at 0x60043250; its receive 0x505398bf, 316
//               bytes) and handles each packet in its own task: rec_bracket_entry and _update (0x5053b1dc, 0x5053b39c:
//               FileType, ImgAspect, Free), rec_make_image_pre (0x50541db7), rec_make_image (0x50541e55) by Mode to
//               rec_make_image_exec (0x5054208e) and rec_jpeg_exec (0x505497e5: the buffer from REC's pool 3, the
//               header clear, whose aligned middle the imgpro unit fills (0x5048ee61, kind 14 mode 4, S-IMGPRO), the
//               encode (S-JPEGENC), rec_jpeg_make_header, BuffAddr1 / BuffSize1), rec_make_image_finish (0x50541ec5) to
//               0x505422f1, which hands the packet to REC_FILE through REC's ring (above), and pAlive's word cleared
//               (0x50541d5f), for each frame until rec_bracket_finish (0x5053b761) finds the last done
//   H-RECRAWNR  (E146 and E147, with OM_EMU_REC_WB=run or develop) REC_RAWNR (static task 32, E146 0x5052fedd, E147
//               0x5053f112) started with act_tsk before the first still (Mode 4097), whose packet S-RECREQ then posts
//               to its queue as REC_PREPRO does (E146 0x5052d3d4, D), not to REC_IMAGE's. It decides by itself
//               (0x5052acc1), takes a buffer of MM's, runs the noise reduction over the shot's Bayer frame (S-RAWNR),
//               puts the frame's address and its new black levels into the packet (+176, +254..+260) and posts that on
//               to REC_IMAGE; the development reads the cleaned frame (docs/hle-gaps/4.3.md 4.3.126)
//   H-RECSOUND  REC_MAIN (static task 29, 0x505396d1) and REC_SOUND (31, 0x50553023) started with act_tsk at the first
//               sound memo request, after REC_FILE and REC_IMAGE (above; started here if no picture was taken). On the
//               camera both start in the boot (REC_SOUND at 0x501e98ca, D). The memo's request is the application's
//               own: command 25 with a packet of Mode 0x4001 (record, 0x5041b6f6) or 0x4002 (save, 0x5041040e) to
//               REC_EXEC_MAIN, which S-MODACK answered with nobody recording, so the application waited in
//               0x50c14884 for a progress word (0x62a8c830) only REC_SOUND writes (0x505530ef). REC_MAIN hands the
//               packet to REC_SOUND's queue (0x50539b59), which records through AUD_MAIN (0x505535a6), writes the .WAV
//               through the file module and replies to the application, all natively; the abort (command 26,
//               0x50410568, a synchronous send) goes to REC_MAIN too. The still's requests to that queue (S-TAKEPIC,
//               S-RECREQ) are not changed. docs/hle-gaps/4.5.md 4.5.7
//   S-RECREQ    the request REC_IMAGE takes, where TAKE, api_rec, REC_MAIN and REC_PREPRO do not run: the packet as
//               REC_MAIN builds it (the fields below, every other 0 as its clear leaves it; ImgAspect left to
//               REC_IMAGE; Command 16, the still's command, since 2026-11-14) with pAlive (+0) a word of the lab's,
//               set to 1, posted to REC_IMAGE's queue with REC's post
//               0x5053990f as REC_PREPRO's task posts it after rec_precon_exec (0x5054edcf: the only post to that queue
//               on CPU 0, D); and the requester's side of REC_FILE's completion: with the packet's Free set
//               (REC_IMAGE's rec_bracket_update sets it, X) REC_FILE replies {Status, Number, Packet} to the
//               ObjResponse queue (0x5053984b from its handler, 0x5053f3bb), which no requester owns in the lab
//               (ObjResponse 0): the reply is taken there and answered as sent. Lab time runs until the reply and until
//               REC_IMAGE and REC_FILE wait on their inputs again. (S-RECIMAGE on E146 and E147 retired 2026-11-10:
//               REC_IMAGE runs natively there, its rec_jpeg_exec in its own task; docs/hle-gaps/4.3a.md 4.3.5)
//               An HDR merge's packet (HDR1, HDR2; docs/hle-gaps/4.3.md 4.3.79) is REC_MAIN's own, built natively from
//               the application's request (request_packet); so is a High Res Shot's on a tripod (4.3.93, 4.3.97)
//   A-HDRMERGE-1  the merged picture's pixels: the lab's arithmetic on its four captures (scene.mjs mergeFrame); at
//               RAW + JPEG the .JPG's alone, the .ORF is the second shot's (4.3.109)
//   A-OLDSUM-1  before the OM-1 a multiple exposure's pixels: its frames' drawn pictures added in linear light
//               (multiexp.mjs sumPictures; old_several; docs/model-survey.md finding 219)
//   S-FOCUSDEV, A-FOCUSDEV-1, A-FOCUSBEST-1, H-FOCUSDRAW, S-FOCUSVEC, S-FOCUSDSP, H-FOCUSMDET  a Focus Stacking's merged
//               picture: the image library's kind 5 runs natively, what it asks of the units is the lab's (focusrun.mjs;
//               docs/hle-gaps/4.3.md 4.3.123); its packet is REC_MAIN's own as well
//   S-RAWNR, A-RAWNR-1, A-RAWNR-2  the image library's noise reduction on a Bayer frame, asked for by itself (kind 18,
//               unit 11; src/dev/rawnr.mjs, rawnoise.mjs; docs/hle-gaps/4.3.md 4.3.121): natively but for the filter
//   S-HIRESCOMP, A-HIRESCOMP-1, A-HIRESCOMP-3  the DSP's composition of a High Res Shot's eight frames on a tripod, each at its
//               place of the sensor, and the noise reduction over its result on E146 and E147 (hirescomp.mjs, hiresscene.mjs,
//               hiresfile.mjs; at 14 bits the frame's packing is A-RAWFRAME-2, ciccodec.mjs; tripod_raw, tripod_job,
//               tripod_file); before the OM-1 under control camapp 1 the image
//               library's whole run for them (hires_shot, hires_compose; docs/model-survey.md finding 218)
//   S-RECIMAGE  (on no body since 2026-12-26: H-RECIMAGE and S-RECREQ run REC_IMAGE's task on the 16 bodies before the
//               OM-1, image_queue; kept for a build whose task the rule does not read, and for the tests' control)
//               REC_IMAGE's part where its task does not run:
//               the packet as REC_IMAGE hands a single-slot JPEG to REC_FILE (the fields below), REC_IMAGE's
//               rec_jpeg_exec run natively on it, which allocates the file's buffer from REC's pool 3 (0x5054bb12),
//               clears the header area, has the image made (S-JPEGENC), builds the header with rec_jpeg_make_header
//               (0x50549bf1: the EXIF parameters, SOI, APP1 Exif by the EXIF module's serializer 0x50429935 with its
//               Olympus maker notes and IFD1's thumbnail slot, APP1 XMP; HeaderSize 41984) and sets BuffAddr1 /
//               BuffSize1 to Addr / Size (0x50549a00); then REC_IMAGE's post 0x5053990f natively, and lab time runs
//               until REC_FILE has handled the packet (its handler's return, 0x5053f20d). On the E144 family that post
//               to REC_FILE's queue is the route rec_make_image_finish takes for a still (docs/model-survey.md finding
//               119); on E143 a normal JPEG goes through REC's ring (above, hle-gaps/4.3a.md 4.3.3). Where the body
//               keeps the image in an image record (E146 and E147, not the E144 family) the record first: REC_IMAGE's
//               own init of it on a record the lab allocates. On the E118 family the packet is REC_IMAGE's for a
//               still as far as REC_FILE and rec_jpeg_exec read it (Mode 4097, HandleTarget 1, pExifParam, Media 0,
//               FileType 1 as a halfword, the extension table's `JPG`; ImgAspect the shot's aspect; on E118
//               RecordDevice 1, the card; NoRecord, Free and Dst 0, I: what REC_IMAGE's rec_bracket_update gives Free
//               is not read), and with Free 0 and Dst 0 REC_FILE replies to the packet's ObjResponse, which no
//               requester owns in the lab (ObjResponse 0): the reply is taken at REC's reply and answered as sent, as
//               S-RECREQ takes E143's
//   H-PICSIZE   the lab's picture has the firmware's own size for a picture of 1600 x 1200 at the shot's aspect, not
//               the request's 5184 x 3888 (RecFile.picture_size; docs/hle-gaps/4.3.md 4.3.69)
//   S-JPEGENC   the image pipeline's work inside rec_jpeg_exec, where the lab has no image pipeline: the JPEG encode
//               writes the lab's JPEG stream (src/lab/jpeg.mjs, without its JFIF APP0: SOI, DQT, SOF0, DHT, SOS, the
//               data, EOI) at Addr + HeaderSize and sets Size (+192; on E146 and E147 the image record's +12) to
//               HeaderSize + the stream's length (I: the file's size, as REC_FILE writes BuffSize1 bytes from
//               BuffAddr1); the header maker, which runs after the encode (0x505498ab, then 0x505498c3), ends its XMP
//               segment 2 bytes past HeaderSize and writes them (X: 0a 00), over the stream's SOI (I: the camera's
//               encoder, too, writes a whole JPEG there). rec_jpeg_make_image (0x50549b42) runs in turn
//               rec_ImgPro_CreateParam (0x50542363), the image library's create (0x50491699), rec_ImgPro_ImageParam
//               (0x50542528), the run (0x50542407: 0x50492758, 0x504929e9), rec_ImgPro_Jpeg_Result (0x50542ce1) and the
//               release (0x5054322e) (D). Where REC_IMAGE runs natively (E143; E146 and E147 at the points the rule
//               reads, fact 'rec_image' encode, since 2026-11-11) all run natively but three steps from the first
//               the lab cannot run (docs/hle-gaps/4.3a.md 4.3.4, 4.3.9): ImageParam's call of the library's parameter set
//               (0x50542c97 to 0x50491c9f) is skipped with the status 0, the run returns 0, and Jpeg_Result's part from
//               its PlayPic test to the 51200-byte copy's Size sets Size; at Jpeg_Result's entry S-JPEGENC writes the
//               run's results where the library's destination records keep them (since 2026-12-14, 4.3.58): the stream
//               and its length (the primary's), and the lab's thumbnail (thumbStream: the stream reduced to the
//               thumbnail record's 160 x 120) at that record's address in the header area and its length, so that
//               Jpeg_Result's own tail writes IFD1's ThumbnailLength and ExifImageWidth / Height (the primary record's
//               5184 x 3888, the request's, not the stream's, H-PICSIZE) into the EXIF record (jpegResultTail reads
//               the part on each body). The set divides the request's white balance R and B gains by the smaller of its two
//               G gains (0x505099e0 from 0x50509ac9), which ImageParam copies from the shot record's +37810.. and
//               REC_PREPRO's rec_precon_wb_exec fills on the camera: 0 here (X, D; with H-RECWB, the default, the
//               step's gains, and the set runs natively: docs/hle-gaps/4.3.md 4.3.18; with OM_EMU_REC_WB=run, a probe,
//               the run natively too, H-WINDOW and S-IMGPRO11 for its first unit, to its end: 4.3.92). ImageParam's
//               body natively asks
//               TAKE's shot table for its four sources' buffers (rec_ImgProCtrl_Src_Bayer, _Thumb, _ThumbICam1,
//               _ThumbICam2, by HandleTarget): with H-SHOTALLOC's shot each finds its handle and MM its buffer, and
//               nothing is logged from the post to the parameter set's call (X; the record's errlog); with no shot
//               allocated (until 2026-11-14) each logged 0x25000402 and gave
//               handle 0, for which MM's handle-to-address 0x50534dd1 logged 0x08010004 (X). Natively Jpeg_Result sets Size to
//               HeaderSize + the library's primary size and then copies 51200 bytes from the record's +41052 after
//               the primary with a kind 13 request to the imgpro unit, Size grown by as much (D); the lab makes
//               neither (with the lab's PlayPic 1 it would add the preview's length too, and set PreviewImageValid,
//               its start and length, X, D: the part S-JPEGENC stands in). What the run would do
//               (docs/hle-gaps/4.3a.md 4.3.9): it builds one request of the image library's kind 0 (D), whose pipeline
//               unit at 0x9c200000 starts the JPEG codec at 0x99900000 / 0x99901000, which takes no buffer address of
//               its own (D), so the primary is made in the development's pass from the shot's Bayer source (I); the
//               lab does not develop (the source holds S-RAWFRAME's pattern), so the run stays stood in, with the
//               lab's stream. On the
//               16 bodies before the OM-1, in REC_IMAGE's own task (or in S-RECIMAGE's call), the same points but
//               for Jpeg_Result, which runs whole (encode_points; jpegPoints reads them on each body): the run's place
//               writes the stream, the thumbnail, their lengths and the picture's own width and height, not the
//               request's, where the library's destination records keep them (docs/model-survey.md findings 178 and
//               197), and Jpeg_Result's PlayPic test takes the arm without a view. A shot of the lab's own is
//               not in TAKE's table (HandleTarget 1), so two of ImageParam's sources find no buffer, each with a log of
//               0x25000402 and one of 0x08010004 (X). (Until 2026-12-26 rec_jpeg_make_image as a whole there; until 2026-11-10 on E146 and
//               E147 also the header clear's fill, which runs natively on the imgpro unit now that REC_IMAGE's
//               task does, 4.3.5; until 2026-11-11 on E146 and E147 rec_jpeg_make_image as a whole)
//
// REC_FILE then runs natively in its task: rec_file_destination_record (0x50540345) by RecordDevice bit 0 to
// rec_make_file (0x5053f294) and rec_file_record (0x5053fec0): the DCF open of the next number (0x5054a894), the
// cluster reservation (0x5054a9e3), the chain write (0x5054aa51), the directory entry (0x5054acea) and the registration
// (0x5054ae50), each a FILECLBK request; then the buffer freed to its pool (0x5054bbfd), the shot's DCF checkout
// (0x50540784 -> 0x5087e0de: no pending entry, 0xd01, REC's warning 0x1e001001: the media check-in, api 0x5040f2ec from
// the HLS side, does not run), and the release of the resources REC_MAIN would have taken (0x50540cac: 0x500044f2 with
// 101..104 refused, warnings 0x1e01500d). With Free (+302) 0 REC_FILE sends no completion: with it set it replies
// {Status, Number, Packet} to the ObjResponse queue (+32, 0x5053984b) and posts the HandleTarget's events (0x50025095,
// 0x5054059e..0x505405ae), which only a requester (TAKE through api_rec, which does not run) would take: REC_IMAGE
// sets Free, so S-RECREQ takes the reply (the events' 0x50025095 returns at once unless 0xa31f1d26 is 119, D).
import { FirmwareError, runtime, disasm, where } from './hle.mjs';
import { pack, unpack } from '../util/bytes.mjs';
import { K_CFLUSH } from './menu.mjs';
import { MM_ADDRESS, TASK_CALLERS, TASK_STACKS } from './display.mjs';
import { strictCacheFlush } from '../core/mem.mjs';
import { MODEL, MODEL_INFO, fact, A, isUnmapped } from '../fw/model.mjs';
import { FACTS } from '../fw/ports.mjs';
import { REC_FILE_E143, REC_IMAGE_E143, TAKE_EXPOSURE_E143, TAKE_SHOT_E143, TAKE_FILLS_E143, DUAL_SLOT_E143, REC_REQUEST_E143,
  PIC_SIZES_E143, valueAt } from '../fw/facts-const.mjs';
import { FocusRun, STILL_FRAME, SHOWN } from './focusrun.mjs';
import { dspJob8, stackRefusal, windowFlushes, stageShifts, mmAddr64 } from '../fw/facts-system.mjs';
import { exifTimeAt } from '../fw/facts-controls.mjs';
import { rawNoise } from '../fw/facts-imglib.mjs';
import { imageBase } from '../fw/facts-scan.mjs';
import { recTaskIds, recTaskQueue, viewJpeg } from '../fw/facts-rec.mjs';
import { takeFillsOld } from '../fw/facts-takeold.mjs';
import { mergedExposure, severalFields } from '../fw/facts-bracket.mjs';
import { takeFillsMid } from '../fw/facts-takemid.mjs';
import { strobeExif } from '../fw/facts-strobefill.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { hiresRecord, hiresPool, windowHalves } from '../fw/facts-hires.mjs';
import { JOB8, OLD_SHAPE, frameBytes, jobRecord, compose, passRecord } from './hirescomp.mjs';
import { ShiftedFrames } from './hiresscene.mjs';
import { rawView } from './scene.mjs';
import { hiresFile } from './hiresfile.mjs';
import { geometry as rawGeometry, rawFrame, thumbGeometry, rawThumb, bayerAt, handleAddress, viewParts } from './rawframe.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { insnLength } from '../core/cpu.mjs';
import { decodeJpeg, jpegOfFrame } from './jpeg.mjs';
import { ImgDev } from '../dev/imgdev.mjs';
import { ImgDevOld } from '../dev/imgdevold.mjs';
import { coefficients, underLimit } from './jpegfull.mjs';
import { frameRows } from './stillrows.mjs';
import { stillLevels, stillTables, stillRate } from '../fw/facts-jpeg.mjs';
import { gainFields, sumFields, SATURATION_STEPS, FROM_FILE } from './multiexp.mjs';
import { FRAME, mergedBytes } from './hireshand.mjs';
import { COMMON_BLACK, sceneRaw, meanRaw, meanBlack, siteWords, gainedRaw, blackRaw, rawPicture, placeOf, levelled, resized } from './rawscene.mjs';
import { GND_COMP, filterGain } from './gndsum.mjs';
import { addHot } from './hotpix.mjs';
import { WB_ONE, RAW_MAX } from '../dev/imgraw.mjs';
import { PACK12, PACK14, rowBytes } from '../dev/ciccodec.mjs';
import { ART_MODE, artList, artModes } from './artbkt.mjs';
import { findForm, unit11Window, openWindow, watchNoise } from './rawnoise.mjs';

class RecError extends FirmwareError {}
const DEPTH14 = 10;            // the RAW codec's depth code of a 14-bit frame (src/dev/cic.mjs DEPTHS)

// REC_FILE natively on a body that gives rec_native (src/fw/models.mjs), at the addresses and layouts the rule reads
// (fact 'rec_file', src/fw/facts.mjs recFile, with their evidence): E143's REC_FILE_E143 there, the EXIF init
// 0x504298bd with its cache flush's return 0x504298f6 (H-EXIFINIT), the template 0x62a6c358 (0x504298c6) and TAKE's
// copy of it to a shot 0x504298f9, REC's init 0x50539665 (H-RECINIT), REC_FILE 0x5053f1a4 with its flag 0x60043182,
// its queue 0x6004324e and its handler's return 0x5053f20d, REC_IMAGE's post of a packet (a0) to a queue (d0)
// 0x5053990f, rec_jpeg_make_image 0x50549b42 (where recImage reads S-JPEGENC's points), the clock read 0x5012b7cd
// (fact 'recorder'), the date
// format 0x5012bd20 and the string copy 0x50003843, REC_FILE's file contexts (92 bytes) for Media 0 and Media 1
// 0x62a8c4e4 and 0x62a8c540 (picked by Media's value, 0x5053ff29; not Media's and Media2's, as said before
// 2026-11-11). The bodies' differences (E146 and E147: the packet of 276 bytes with other offsets, the
// image's address and size in REC_IMAGE's image record, another EXIF parameter block's size and offsets past its
// tags; the E144 family, by recFileQueue: the packet of 300 bytes, REC_FILE's queue with no flag, no cache flush and
// no fill (cflush and fill null), one file context or two, the clock read clock_read; E130, E133, E129 and E132, by
// recFileInline: the packet of 284 bytes, no Media2 or RecordDevice (E132 RecordDevice), the context on
// rec_make_file's stack, REC_FILE's reply) are the rule's values; docs/hle-gaps/4.8.md 4.8.10
export const REC_NATIVE = MODEL_INFO.rec_native === true;
// REC_IMAGE's task natively (H-RECSHARED, H-RECIMGPRO, H-RECIMAGE, S-RECREQ; docs/hle-gaps/4.3a.md 4.3.3, 4.3.5), wherever
// REC_FILE runs natively in recFile's REC version (E143, E146, E147; the other bodies' form is below), at the
// addresses the rule reads (fact 'rec_image', src/fw/facts.mjs recImage, with their evidence; E143's REC_IMAGE_E143
// there, the values given here by hand before the rule):
//   task      REC_IMAGE: static task 28, its entry, the word that holds its queue's id (REC_EXEC_IMAGE 70; read by its
//             receive 0x50541c4e, by REC_PREPRO's post 0x5054edda and by the object-name list, which only names it)
//   shared    REC's shared objects' init (REC_MAIN_CPU2's start, 0x5053d5e4) and its done byte (0x5054dd19)
//   imgpro    the image library's IRQ attach, its id bitmap's clear and the imgpro unit's init (camapp.mjs
//             H-IMGPROINIT's three), run by H-RECIMGPRO where the application's start did not run them
//   reply     REC's reply to a packet's ObjResponse (a0 the packet, d0 the status) and REC_FILE's call of it at its
//             handler's end (the return 0x5053f3c0, after its completion 0x5054051e and with Free set, 0x5053f3a5)
//   alive     pAlive's offset in the packet (the dump's first field), which REC_IMAGE clears after its image
//             (0x50541d5f)
//   settings  the settings read (d0 the id, a0 0 the store, d1 0), TAKE's at each of the reads below
//   take      TAKE's fill of the shot's record from the settings store: [setting id, record offset, bytes] as it reads
//             each (0x503bbd26..0x503bbd98 the bracket, 0x503bc035..0x503bc044 the aspect)
//   encode    S-JPEGENC's points inside rec_jpeg_make_image (docs/hle-gaps/4.3a.md 4.3.4, 4.3.9; E143's were given here by
//             hand, REC_ENCODE_E143, until 2026-11-11, while E146 and E147 kept rec_jpeg_make_image as a whole):
//             rec_ImgPro_ImageParam's call
//             set_call (a call d32, 7 bytes) of the image library's parameter set (set), which divides the request's
//             white balance gains; the run; rec_ImgPro_Jpeg_Result (result), which sets Size; and, run natively and
//             observed, the release and the create's handle, at id in the image (the packet's ImgProID[0], the dump's
//             +36; on E146 and E147 the image record's +0; checked against the handle ImageParam hands the set in
//             d0); packet: ImageParam's frame slot of its a0, the packet (0x50542528), at the set's call
//   iso       REC_IMAGE's ISO converter (d0 an Sv, answering the nominal ISO the file carries), which
//             rec_bracket_after_trig calls before it writes the record's ISO (docs/hle-gaps/4.3.md 4.3.56; the lab
//             does not call it, test_exifsrc.mjs and test_storage.mjs check the file's ISO against it)
// On the 16 bodies before the OM-1 (recFileQueue, recFileInline, recFileFrame: by the rule's second form,
// recImageQueue; docs/model-survey.md findings 177, 186 and 196) shared, imgpro and encode are null: REC_FILE waits on
// its queue alone, the header clear asks no image engine, and S-JPEGENC's points are jpegPoints';
// reply is REC_FILE's task's own call (with dst, the packet's Dst, on E130, E133, E129, E132 and the E118 family: with
// Dst 0 REC_FILE answers every frame's packet), and sv the shot record's Sv, from which REC_IMAGE makes the file's ISO.
// Null where neither form reads the task (none of the 19 bodies; S-RECIMAGE)
const recImageFacts = () => fact('rec_image', REC_IMAGE_E143) ?? null;
// the shot's EXIF parameter block (S-EXIFPRM): the fields the lab writes are the rule's (exif: E143's the EXIF module's
// tag table at body 0x6058e0, {u16 tag, u16 type, u32 bytes, u32 offset}, gives DateTime 0x0132 +1364, DateTimeOriginal
// 0x9003 +4089, CreateDate 0x9004 +4109, DigitalZoomRatio 0xa404 +4228)
// the packet's fields (the dump 0x50541561's names: fact rec_file packet) and what S-RECREQ gives them; every other
// field 0, as REC_MAIN's clear leaves it (0x50539e89..0x50539f0e); ImgAspect REC_IMAGE sets from the record's aspect
// (S-RECIMAGE's below)
const STILL = 4097;          // Mode: REC_MAIN's still (0x5053a349); REC_IMAGE makes its image
const NO_MEDIA = 0xFFFF;     // Media2: no second slot (0x5053dd14)
// Dual Independent's second image at the offsets the rule reads (fact 'dual_slot', src/fw/facts.mjs dualSlot, with
// their evidence; docs/hle-gaps/4.8.md 4.8.24, 4.8.28): SlotNo (E143 the packet's +313; E146 and E147 the image
// record's +49, slot.record the packet's word that points at it) and BuffAddrDoubleSlot / BuffSizeDoubleSlot (+168,
// +172; E146 +156, +160), where rec_jpeg_exec stores the image's Addr and Size for SlotNo 1 when the double-slot test
// answers; the shot record's first- and second-slot image settings (one, two) and the two slots' file types (types,
// which REC_IMAGE copies to ExifFileType and ExifFileTypeDoubleSlot)
const dualFacts = () => fact('dual_slot', DUAL_SLOT_E143);
// a slot's file type for a JPEG quality: TAKE's fill writes 0 there for a quality other than RAW (4) and TIFF (3) where
// MODE_RAW is not 1 (D: E143 0x503bbb62, E146 0x503bc48f)
const TYPE_JPEG = 0, TYPE_TIFF = 1, TYPE_RAW = 2, TYPE_RAWJPEG = 5;
const TYPE_NAMES = { [TYPE_JPEG]: 'JPEG', [TYPE_TIFF]: 'TIFF', [TYPE_RAW]: 'RAW', [TYPE_RAWJPEG]: 'RAW + JPEG' };
// RAW and RAW + JPEG (docs/hle-gaps/4.8.md 4.8.36, 4.8.39), E143's, each address taken through A(): for a shot whose file type
// is 2 or 5 REC_IMAGE's frame runs rec_raw_exec (FileType 3; for 5 as the second frame, after the JPEG's): the header
// area (rec_raw_make_header's size: S53140 + 166912 and two table sizes) and 33549312 bytes for the strip, the RAW
// codec started on the Bayer buffer, the image library's request for the embedded pictures, rec_ImgPro_Orf_Result in
// Jpeg_Result's place, the codec's end, the header.
//   cic_init    the codec's module init (its unit off, IRQ 280 attached on CPUs 0..3), called at a boot stage the lab
//               does not run (0x501ea010): H-CICINIT
//   orf_result  rec_ImgPro_Orf_Result (a0 the packet), whose reading of the destination records orfResult() takes from
//               each body's code: E143's, E146's 0x5052015b and E147's 0x5052f24a
const RECRAW_E143 = { cic_init: 0x51017051, orf_result: 0x50542E9E };
const CARD = 1;              // RecordDevice bit 0: the card (0x50540392, 0x50540418)
export const PC = 4;         // bit 2: the PC (0x5054095d), here alone
const BOTH = CARD | PC;      // the card's file, then the PC, then the file's registration (0x5053fec0)
const DEVICES = { 0: CARD, 2: PC, 3: BOTH };       // by the destination's setting, as JudgeSeqAtt reads it (0x50c8e20c)
const TO_PC = 1;             // the transfer's kind for a picture that goes to the PC alone (0x5055202e; 2 with the card's)
const JPEG = 1;              // FileType: the extension and DCF kind tables' index 1 (0x5053fee3; JPG, kind 1)
const SHOT = 1;              // HandleTarget: TAKE's shot id (I: the lab's one shot; 0x5053a41e accepts 1..117) where
                             // H-SHOTALLOC does not allocate one (the bodies without REC_IMAGE natively)
// Command: the requester's command, which REC_MAIN copies from its message (docs/hle-gaps/4.3a.md 4.3.4) and dispatches on:
// its still handler, the one that sets Mode 4097 (0x5053a349), is Command 16's case for the request's Mode 4113, and
// its receive refuses a command below 16 (D on E143, E146 and E147). rec_ImgPro_CreateParam's extension sizes its
// first buffer by it (16: 240 MiB); with the clear's 0 that size is 0, for which MM's bank allocation asks more blocks
// than the bank has and retries without end (X on E147 at COLOR; docs/hle-gaps/4.3a.md 4.3.12)
const STILL_COMMAND = 16;
const JFIF_APP0 = 0xE0;
// REC_FILE's file context and its DCF block (src/lab/storage.mjs REC for the fnode's and dnode's fields): the same on
// E146 and E147 (D: rec_file_record stores the context's +78 and +52 as E143's does; X: their files' fnodes and
// folders read back through them match the card) and on the E144 family's eight (D on E144 and E142, the same stores;
// X, the same read back; docs/model-survey.md finding 120)
const CTX = { dcf: 8, fnode: 36, status: 84 }, DCF_STAMP = 16;
// (the E118 family's file, read at FILECLBK's reply) the DCF block's fnode (the open's back at +24, as E143's, D:
// src/fw/facts.mjs recFileFrame's record), FILECLBK's message {reply queue, word, code, block} (STORAGE_LIB there)
// and its reply of a message put back on its queue (src/lab/storage.mjs REQUEUE)
const DCF_ENTRY = { drive: 6, name: 16, size: 24, cluster: 40 }, DCF_FNODE = 24, MSG = { code: 8, block: 12 }, REQUEUE = 0xFFF0;
const SLICE_MS = 5, LIMIT_MS = 20000, WAI = 4;
// MM's still allocation asking the same request of a pool whose free count has not moved for this much lab time is a
// stall (H: a harness limit as LIMIT_MS is, in no stand-in's name; mmRetry below, docs/hle-gaps/4.3.md 4.3.66). A shot
// that completes never sleeps there (X, E143). The step's event storm guard would end the wait at about 7.5 s (4.3.54)
const MM_STALL_MS = 2000;
// The wait of REC_IMAGE for an image buffer behind pictures for the PC (H, a limit as that one): MM's other allocator
// (E143 0x50536126, from REC_IMAGE at 0x5054985a..0x50549865) sleeps in 0x5053643b until one is freed, and only the
// PC's own operations free one, which come in later steps. Three frames of a sequential are taken and made in 0.7 s there (X)
const HOST_STALL_MS = 2000;
// the take-picture request's packet as H-TAKEFILLS hands it TAKE's fills: the bytes TAKE_MAIN keeps of it (its +0..+63;
// I: the fills read +0, +8 and +60, D) and the exposure record's word, which StlRdy1's entry keeps at +60 (0x503b12e0)
// (TAKE_PACKET_OLD: the E118 family's packet in take_fills_old, 0 past the fields it sets)
const TAKE_PACKET = 64, TAKE_PACKET_RECORD = 60, TAKE_PACKET_OLD = 256;
// a shot table entry's flag for the shot's record (TAKE's allocation 0x503afff1, docs/hle-gaps/4.3a.md 4.3.13; D)
const SHOT_RECORD_FLAG = 4;
// the white-balance step CPU 2's REC_MAIN_CPU2 runs for the first frame of a series TAKE asks REC about (REC_EXEC_MAIN 19,
// Mode 8200 with the readout word 2, S-TAKEREQ) and the word it passes as the Mode (4.3.100, D): as REC_PREPRO's, but
// it is given the thumbnail buffer's address for the shot's id, and at its end the gains go to ISEQ_MAIN too
const SERIES_WB = { exec: 0x50538536, mode: 1 };
// the properties TAKE's shot-record fill reads for several frames before the OM-1 (src/fw/facts-bracket.mjs): the HDR
// kind (1 HDR1, 2 HDR2, 3 a bracketing), Multiple Exposure's frames, Auto Gain and whether one is on
const HDR_KIND = 59665, MULTI_SET = 6209, MULTI_AUTO = 6225, MULTI_ON = 10401;
const KIND_MERGE = 11;                 // the shot record's kind byte of an HDR merge's frame (merge_frame)
export const KIND_TRIPOD = 20;         // and of a High Res Shot's on a tripod (docs/hle-gaps/4.3.md 4.3.93)
export const KIND_STACK = 19;          // and of a Focus Stacking's frame (docs/hle-gaps/4.3.md 4.3.105)
const MERGE_MODE = 4108;    // the Mode of a record request for one file of several shots

// the crop areas' {x, y, xden, yden} as the full frame (I, by REC's arithmetic (x + 1) * width / xden - 1): S-EXIFPRM's,
// and S-AFMKNT's in the AF maker-note fill's place, which writes them on the camera (docs/hle-gaps/4.3a.md 4.3.13)
const AF_AREA = [0, 0, 1, 1];
// S-EXIFPRM's shooting values where the EXIF set does not run (exif_values): the settings the exposure plan publishes
// (the property ids 0xa02a, 0xa03a and 0xc55a of src/fw/facts.mjs aePlan), and the Tv of a bulb shot, for which the set
// stores the measured time instead (its `cmp -32768,d0` before the store src/fw/facts.mjs exifShot reads)
const SHOT_TV = 41002, SHOT_AV = 41018, SHOT_SV = 50522, TV_BULB = -32768;
// HeaderSize: rec_jpeg_make_header's (0x5054a5b9), and the header area rec_jpeg_exec reserves before the encode: its
// buffer's size estimate adds it (0x5054a7b3) and its clear covers it (0x5054986f); the encoder's stream follows it
// (I). E143's here; each body's is the rule's (jpeg.header: 41984 on E146 and E147 too)
export const HEADER = REC_FILE_E143.jpeg.header;
// IMG_PRECON's module init (H-RECPRECON), E143's, at its place in the build (bin/port.mjs; src/lab/take.mjs's H-EXPINIT
// runs the same function)
const PRECON_INIT = 0x502A49B3;
// H-RECWB (by default, OM_EMU_REC_WB=off the opt-out; docs/hle-gaps/4.3.md 4.3.18, 4.3.57), E143's, each taken through A() and its bytes checked:
// rec_precon_wb_exec (REC's trace id 39; a0 the shot's record, d0 HandleTarget, d1 Mode), which rec_precon_exec calls
// for a still whose record's +7626 is 0 (0x5054f784, D) and which calls the white-balance step 0x5053823f with the
// record, HandleTarget and (Mode & 0xf000) == 0x2000 (0x5054ef09..0x5054ef19, D); the step's write of its block into the
// record (`mov (8,sp),a3; add GAINS,a2; mov -18,d1`, 0x50538948: 18 halfwords at GAINS, the record's +37810.., of which
// ImageParam hands the parameter set +37810, +37816, +37812 and +37814, docs/hle-gaps/4.3a.md 4.3.4)
const RECWB_E143 = { exec: 0x5054EEEB, call: 0x5054EF19, step: 0x5053823F, gains: 0x50538948 };
const RECWB_GAINS_FORM = [0x5f, 0x08, 0xfc, 0xd2, null, null, null, null, 0x85, 0xee], RECWB_GAINS = 4, RECWB_BLOCK = 18;
// S-PIPESTILL's resizer programs (docs/hle-gaps/4.3.md 4.3.23, 4.3.25): the copy 0x50482e38(n) (E143) writes the
// program of n 2 (`cmp 2,d0; bne`) or of any other n to 0x9c220000 + n << 16 (`asl 16,d2; add 0x9c220000,d2`), each
// by a counted loop `mov SRC,a0; setlb; mov (a0),d0; inc d1; mov d0,(a1); inc4 a1; inc4 a0; cmp N,d1; lcs`: N2 an
// 8-bit immediate (`a5 N2`), N1 a 16-bit one (`fa c9 N1`). Read once in the main block by its form (D): E143
// 0x50482e38 with 5026 and 32, E146 0x50474dee and E147 0x50483671 with 5029 and 32
const RESIZER_HEAD = [0x82, 0xf8, 0xc2, 0x10, 0xfc, 0xc2, 0x00, 0x00, 0x22, 0x9c, 0xf1, 0xe9, 0xa0, 0x02, 0xc9, 0x14, 0x04, 0xfc, 0xdc];
const RESIZER_FORM = [...RESIZER_HEAD, null, null, null, null, 0xdb, 0x70, 0x44, 0x61, 0x51, 0x50, 0xa5, null, 0xd4, 0xca, 0x14,
  0x04, 0xfc, 0xdc, null, null, null, null, 0xdb, 0x70, 0x44, 0x61, 0x51, 0x50, 0xfa, 0xc9, null, null, 0xd4, 0xde];
const RESIZER_N2 = 30, RESIZER_N1 = 49;
// {at: the copy in the disassembly notation, words: {1: N1, 2: N2}} or {skip: the reason}
export function resizerCopy(img) {
  const at = findForm(img, RESIZER_HEAD).filter((p) => RESIZER_FORM.every((v, i) => v === null || img[p + i] === v));
  if (at.length !== 1) return { skip: `the resizers' program copy (0x9c220000 + n << 16) found ${at.length} times in the main block, want 1` };
  const p = at[0];
  return { at: (0x50000000 + p) >>> 0, words: { 1: img[p + RESIZER_N1] | img[p + RESIZER_N1 + 1] << 8, 2: img[p + RESIZER_N2] } };
}
// MM's still allocation (E143 0x50535978, docs/hle-gaps/4.3.md 4.3.54, 4.3.66; D), which has no answer for "no room":
// it picks the pool by MM's mode word (MM_POOL: `movhu (MODE),d1; movhu (MODE),d3; movhu d1,(copy)`, the table's entry
// 0 for mode 1, else 1; E143 0x50535a15, E146 0x50512bf5, E147 0x50521d79), asks it (MM_ASK: the pool the entry a3
// points at, the request's bytes (32,sp), its flags d2, and the call of the pool's take) and without an answer sleeps
// (`clr d0; call`, E143 0x50535aef) and asks again. The take (MM_TAKE) wants ceil(bytes / block) blocks, the bytes 64
// or 128 more with flag 4 or 8, the block's size at the pool's +8, and gives none where they are more than its free
// count +80 (u16; the pool's block count is +16). The return has the frame's size (`ret [d2,d3,a2,a3],80`), so the
// caller's return address is at (80,sp). The forms' null bytes are operands and branch displacements. Returns {mode: the
// mode word, sleep: the call's address in the disassembly notation}, or {skip: why} where the code has another form:
// only the stall's name is lost then
const MM_POOL = [0xfc, 0xad, null, null, null, null, 0xfc, 0xaf, null, null, null, null, 0xfc, 0x87, null, null,
  null, null, 0x04, 0xaf, 0x01, 0xc8, 0x04, 0x85, 0x01, 0x1d, 0x55, 0xf1, 0xe7, 0xfc, 0xd3];
const MM_ASK = [0x73, 0x59, 0x2c, 0xf1, 0xe0, 0x46, 0x04, 0x59, 0x30, 0x46, 0x08, 0x58, 0x20, 0x89, 0x5d, 0x24, 0xcd,
  null, null, 0xf0, 0x34, 0xf1, 0xe2, 0x58, 0x38, 0xac, 0xc9, 0x09, 0x58, 0x34, 0xac, 0xc9, 0x04, 0x8f, 0x01, 0x1f,
  0xaf, 0x00, 0xc8, 0x0a, 0x00, 0xdd, null, null, null, null, 0x80, 0x08, 0xaf, 0x00, 0xc8, 0x05, 0xcc, null, 0xff];
const MM_ASK_CALL = 16, MM_ASK_SLEEP = 41, MM_SPAN = 0x200, MM_RET = [0x58, 0x38, 0xdf, 0xf0, 0x50];
const MM_TAKE = [0x47, 0x18, 0x46, 0x10, 0x43, 0x0c, 0x82, 0x00, 0x42, 0x20, 0xf1, 0xd0, 0x28, 0x0c, 0x42, 0x1c,
  0xf1, 0xe0, 0x70, 0xcd, null, null, 0xc0, 0x0c, 0x58, 0x10, 0x0c, 0xf8, 0xec, 0x04, 0xc8, 0x06, 0x2a, 0x40, 0xca,
  0x0b, 0xf8, 0xec, 0x08, 0xc8, null, 0xfa, 0xc2, 0x80, 0x00, 0x5c, 0x0c, 0x85, 0x01, 0xf8, 0x00, 0x08, 0xf1, 0x06,
  0x04, 0xf2, 0xf6, 0xf2, 0x72, 0xf1, 0xd0, 0x28, 0x50, 0x42, 0x14, 0xf1, 0xe0, 0xf0, 0x60, 0x48, 0x1e, 0xa2, 0xc3,
  null, 0x8f, 0x01];
const MM_WRAP = [0xdf, 0x00, 0x04];
const MM_FRAME = { bytes: 32, ret: 80 }, MM_BLOCK = 8, MM_COUNT = 16, MM_FREE = 80;
export function mmRetry(img) {
  const at = (p, pat) => p >= 0 && p + pat.length <= img.length && pat.every((v, k) => v === null || img[p + k] === v);
  const find = (pat, from, to) => { const out = []; for (let p = img.indexOf(pat[0], from); p >= 0 && p < to; p = img.indexOf(pat[0], p + 1)) if (at(p, pat)) out.push(p); return out; };
  const word = (p) => (img[p] | img[p + 1] << 8 | img[p + 2] << 16 | img[p + 3] << 24) >>> 0;
  const pools = find(MM_POOL, 0, img.length);
  if (pools.length !== 1) return { skip: `${pools.length} picks of a still pool by MM's mode word, want 1` };
  const [p] = pools, asks = find(MM_ASK, p, p + MM_SPAN);
  if (asks.length !== 1 || word(p + 2) !== word(p + 8)) return { skip: `the pool's pick at ${h8(0x50000000 + p)} is followed by ${asks.length} asks with a retry sleep, want 1` };
  const c = asks[0] + MM_ASK_CALL, take = c + ((img[c + 1] | img[c + 2] << 8) << 16 >> 16);
  if (!at(take, MM_TAKE)) return { skip: `the pool's take ${h8(0x50000000 + take)} has another form` };
  if (find(MM_RET, asks[0], asks[0] + MM_SPAN).length !== 1) return { skip: `the allocation at ${h8(0x50000000 + p)} does not return from a frame of ${MM_FRAME.ret} bytes` };
  return { mode: word(p + 2), sleep: (0x50000000 + asks[0] + MM_ASK_SLEEP) >>> 0 };
}
// The shot's aspect where REC_IMAGE does not run natively (S-RECIMAGE; docs/model-survey.md finding 178),
// read from the body's code: TAKE's shot-record fill copies the setting 12417 (MODE_ASPECT_RATIO's value: 1 4:3, 2 3:2,
// 3 16:9, 4 1:1, 9 3:4) to the record's byte the packet's ImgAspect is made from, in one form on the 16 (D): `mov
// 12417,d0; mov 0,a0; clr d1; call SETTINGS; mov d2,a0 (or d3); movbu d0,(AT,a0); mov 37297,d0`, the next setting's
// read. Returns {id, at: AT, settings: the disassembly address of the read it calls, which on E144 and E148 is the one
// for the id's type, its low 4 bits}, or {skip: why} where the image has not this form exactly once (E143, E146 and
// E147 have another: recImageFacts' take)
const ASPECT_ID = 12417, ASPECT_FORM = [0x2C, ASPECT_ID & 0xFF, ASPECT_ID >> 8, 0x90, 0x00, 0x04, 0xDD, null, null, null, null, null,
  null, 0xF1, null, 0xFA, 0x50, null, null, 0xFC, 0xCC, 0xB1, 0x91, 0x00, 0x00];
const ASPECT_CALL = 6, ASPECT_MOV = 14, ASPECT_AT = 17;
export function aspectFill(img) {
  const hits = [];
  for (let p = img.indexOf(ASPECT_FORM[0]); p >= 0; p = img.indexOf(ASPECT_FORM[0], p + 1)) {
    if (ASPECT_FORM.every((v, k) => v === null || img[p + k] === v) && (img[p + ASPECT_MOV] === 0xE8 || img[p + ASPECT_MOV] === 0xEC)) hits.push(p);
  }
  if (hits.length !== 1) return { skip: `${hits.length} copies of the setting ${ASPECT_ID} to the shot's record in TAKE's form, want 1` };
  const [p] = hits, c = p + ASPECT_CALL, rel = img[c + 1] | img[c + 2] << 8 | img[c + 3] << 16 | img[c + 4] << 24;
  return { id: ASPECT_ID, at: img[p + ASPECT_AT] | img[p + ASPECT_AT + 1] << 8, settings: (0x50000000 + c + rel) >>> 0 };
}
// The shot's file type on the same 16 bodies (finding 178), read from TAKE's shot-record fill (D): `mov 33089,d0; mov
// 0,a0; clr d1; call Q` (MODE_QUALITY's value, kept in the record), then its tests `cmp 4,d0; bne; mov AT,R; add; mov
// 2,d0` (RAW), at the branch `cmp 3,d0; bne; mov AT,R; add; mov 1,d0` (TIFF), at the next `mov 33329,d0; mov 0,a0; clr
// d1; call M; [extbu d0;] cmp 1,d0; bne; mov AT,R; add; mov 5,d0` (MODE_RAW 1: RAW + JPEG), at the last `mov AT,R; add;
// clr d0` (JPEG); R is d2, on the E118 family a0. AT is the record's halfword the type goes to, the same in the four.
// Behind them the fill copies the type to a second halfword, the last store before the setting 33449's read: `movhu
// d0,(COPY,a0); mov 33449,d0` (E144 0x502a7456: AT + 4, with the second card's type of a body with two slots at AT + 2;
// E122 0x502325c3: AT + 2). Returns {at: AT, copy: COPY, quality: {id, fn: Q}, raw: {id, fn: M}, type(q, m): the type as
// the tests give it}, or {skip: why} where the image has not this form exactly once
const QUALITY_ID = 33089, RAW_ID = 33329, TYPE_SPAN = 0x80, SETTING_READ = 16;
const COPY_SPAN = 0x180, COPY_FORM = [0xFA, 0x70, null, null, 0xFC, 0xCC, 0xA9, 0x82, 0x00, 0x00];
export function typeFill(img) {
  const at = (p, pat) => pat.every((v, k) => v === null || img[p + k] === v), u16 = (p) => img[p] | img[p + 1] << 8;
  const read = (p, id) => (at(p, [0xFC, 0xCC, id & 0xFF, id >> 8, 0x00, 0x00, 0x90, 0x00, 0x04, 0xDD])
    ? (0x50000000 + p + 9 + (u16(p + 10) | u16(p + 12) << 16)) >>> 0 : null);
  // `mov AT,R; add; mov N,d0` (n null: `clr d0`): AT, or null
  const put = (p, n) => {
    const e = img[p] === 0x2E ? p + 4 : img[p] === 0x24 && img[p + 3] === 0xF1 ? p + 5 : -1;
    return e > 0 && at(e, n === null ? [0x00] : [0x80, n]) ? u16(p + 1) : null;
  };
  const hits = [];
  for (let p = img.indexOf(0xFC); p >= 0; p = img.indexOf(0xFC, p + 1)) {
    const Q = read(p, QUALITY_ID);
    if (Q === null) continue;
    for (let q = p + SETTING_READ; q < p + TYPE_SPAN; q++) {
      if (!at(q, [0xA0, 0x04, 0xC9])) continue;
      const tiff = q + 2 + img[q + 3], raw = tiff + 2 + img[tiff + 3], M = read(raw, RAW_ID);
      const c = raw + SETTING_READ + (img[raw + SETTING_READ] === 0x14 ? 1 : 0), jpeg = c + 2 + img[c + 3];
      if (!at(tiff, [0xA0, 0x03, 0xC9]) || M === null || !at(c, [0xA0, 0x01, 0xC9])) continue;
      const to = [put(q + 4, TYPE_RAW), put(tiff + 4, TYPE_TIFF), put(c + 4, TYPE_RAWJPEG), put(jpeg, null)];
      if (to[0] !== null && to.every((v) => v === to[0])) hits.push({ from: p, at: to[0], quality: { id: QUALITY_ID, fn: Q }, raw: { id: RAW_ID, fn: M } });
    }
  }
  if (hits.length !== 1) return { skip: `${hits.length} makings of the shot's file type from the settings ${QUALITY_ID} and ${RAW_ID} in TAKE's form, want 1` };
  const { from, ...hit } = hits[0], copies = [];
  for (let p = from; p < from + COPY_SPAN; p++) if (at(p, COPY_FORM)) copies.push(u16(p + 2));
  if (copies.length !== 1) return { skip: `${copies.length} copies of the shot's file type behind its making ${h8(0x50000000 + from)}, want 1` };
  return { ...hit, copy: copies[0], type: (q, m) => (q === 4 ? TYPE_RAW : q === 3 ? TYPE_TIFF : m === 1 ? TYPE_RAWJPEG : TYPE_JPEG) };
}
// S-JPEGENC's part of rec_ImgPro_Jpeg_Result (docs/hle-gaps/4.3.md 4.3.58), read from the body's code (D, E143
// 0x50542ce1, E146 0x5051ff9a, E147 0x5052f089): the function opens `mov a0,(P,sp)` (packet: P, the packet's frame
// slot); its second call is the library's handle-to-context getter, `mov d0,a0; add C,a0; retf` (ctx: C, 52 on E143,
// 60 on E146 and E147); `add B,a2` once (base: B, the destination records' offset in the context, 6688, 7444), each
// record's index scaled by `udfu01 S,d0` (size: S, 56, 68); the instruction after the base's add reads the primary's
// index from the image, `add I,d0` on the packet (E143, I 303) or `movbu (I,a1),d0` on the image record (E146, E147,
// I 41) (prim: I), and the last `mov (L,An),Dm` before the PlayPic test is the primary's length (len: L, 36, 48). The
// PlayPic test `cmp 0,d0; beq` (start) chooses between two layouts, each with an `add 42111,Dn` (the header and the
// primary rounded up to 128), which meet before the 51200-byte copy (`mov 51200,d0; call`, a kind 13 request) and
// its `add 51200,d0` to Size and the store (resume: the instruction after that store). After it: the thumbnail's
// index by the first `movbu` (thumb: 305 on the packet, 43 on the image record), its length by `mov (L,An),d0` (the
// same L) into the EXIF record (tags.thumb: 4380, IFD1's 0x202), then the test of 0x5054bf6c's answer and, on its
// zero arm, the primary's `movhu (W,An)` and `movhu (W+2,An)` into the record's tags.width and tags.height (3948,
// 3952: Exif 0xa002, 0xa003; w W: 12, 20, h W + 2; the other arm writes the width and height 0x5054f8c3 and
// 0x5054f8d7 give). zero: the data registers that test compares with and the skipped
// part clears (E146, E147: `cmp d3,d0` after `clr d1; mov d1,d3` in the copy's set-up; E143 compares with 0: none).
// Returns the parts in the disassembly notation; throws where a part is not in its form
const JR_SPAN = 0x400, JR_GROW_SPAN = 6;
const JR_COPY = [0xfc, 0xcc, 0x00, 0xc8, 0x00, 0x00], JR_GROW = [0xfc, 0xc0, 0x00, 0xc8, 0x00, 0x00];
export function jpegResultTail(img, result) {
  const no = (why) => { throw new RecError(`S-JPEGENC: rec_ImgPro_Jpeg_Result ${h8(result)}: ${why}`); };
  const o0 = (result - 0x50000000) >>> 0, at = (p, pat) => pat.every((v, k) => v === null || img[p + k] === v);
  const D = (p) => (0x50000000 + p) >>> 0, u16 = (p) => img[p] | img[p + 1] << 8;
  if (img[o0] !== 0x43) no('does not open with its packet\'s store');
  const packet = img[o0 + 1], ins = [];
  // the linear walk to the return after the copy
  let copy = -1;
  for (let p = o0; p < o0 + JR_SPAN; p += insnLength(img[p], img[p + 1])) {
    ins.push(p);
    if (at(p, JR_COPY) && img[p + 6] === 0xdd) { if (copy >= 0) no('two 51200-byte copies'); copy = ins.length - 1; }
    if (copy >= 0 && (img[p] === 0xdf || img[p] === 0xde)) break;
  }
  if (copy < 0 || !(img[ins.at(-1)] === 0xdf || img[ins.at(-1)] === 0xde)) no('no 51200-byte copy (mov 51200,d0; call) and return after it');
  const calls = ins.filter((p) => img[p] === 0xdd || img[p] === 0xcd);
  const callTo = (p) => (img[p] === 0xdd ? p + (img[p + 1] | img[p + 2] << 8 | img[p + 3] << 16 | img[p + 4] << 24) : p + ((img[p + 1] | img[p + 2] << 8) << 16 >> 16)) >>> 0;
  const g = calls.length > 1 ? callTo(calls[1]) : -1;
  if (g < 0 || !at(g, [0xf1, 0xe0, 0x20, null, 0xde, 0x00, 0x00])) no('its second call is not the getter mov d0,a0; add C,a0; retf');
  const ctx = img[g + 3];
  const bases = ins.filter((p) => at(p, [0xfa, 0xd2]));
  if (bases.length !== 1) no(`${bases.length} adds of an offset to a2, want one`);
  const base = u16(bases[0] + 2), bi = ins.indexOf(bases[0]);
  const sizes = new Set(ins.filter((p) => at(p, [0xf9, 0x14])).map((p) => img[p + 2]));
  if (sizes.size !== 1) no(`the records' index scaled by ${sizes.size} sizes, want one`);
  const [size] = sizes, pi = ins[bi + 1];
  const prim = at(pi, [0xfa, 0xc0]) ? u16(pi + 2) : at(pi, [0xf8, 0x41]) ? img[pi + 2] : no(`the primary's index at ${h8(D(pi))} is not add I,d0 or movbu (I,a1),d0`);
  const si = ins.findIndex((p, k) => k > bi && at(p, [0xa0, 0x00]) && img[ins[k + 1]] === 0xc8);
  if (si < 0) no('no PlayPic test (cmp 0,d0; beq) after the base');
  const start = ins[si], q = ins[si + 1], target = q + (img[q + 1] << 24 >> 24);
  const lens = ins.slice(bi, si).filter((p) => img[p] === 0xf8 && img[p + 1] < 0x10);
  if (!lens.length) no('no load of the primary\'s length before the PlayPic test');
  const len = img[lens.at(-1) + 2];
  const rounds = (from, to) => ins.some((p) => p > from && p < to && img[p] === 0xfc && (img[p + 1] & 0xfc) === 0xc0 && at(p + 2, [0x7f, 0xa4, 0x00, 0x00]));
  if (!(target > start && target < ins[copy]) || !rounds(start, target) || !rounds(target - 1, ins[copy])) no('the PlayPic test\'s two arms do not each round the header and the primary (add 42111) before the copy');
  const gi = ins.findIndex((p, k) => k > copy + 1 && k <= copy + 1 + JR_GROW_SPAN && at(p, JR_GROW));
  const st = ins[gi + 1];
  if (gi < 0 || !((img[st] & 0xf0) === 0x60 || (img[st] === 0xf8 && (img[st + 1] & 0xf0) === 0x10))) no('the copy is not followed by add 51200,d0 and its store');
  const resume = ins[gi + 2], tail = ins.slice(gi + 2);
  const ti = tail.find((p) => at(p, [0xfa, 0x40]) || at(p, [0xf8, 0x41]));
  const stores = tail.filter((p) => img[p] === 0xfa && (img[p + 1] & 0xf0) === 0x10), s0 = stores[0];
  // (the thumbnail's length, the width on each arm of the test, the height where they meet)
  if (ti === undefined || stores.length !== 4 || u16(stores[1] + 2) !== u16(stores[2] + 2)) no(`the tail has ${ti === undefined ? 'no' : 'a'} thumbnail index and ${stores.length} stores into the EXIF record, want four (the width's twice)`);
  const thumb = img[ti] === 0xfa ? u16(ti + 2) : img[ti + 2];
  const tlen = tail.filter((p) => p < s0 && img[p] === 0xf8 && img[p + 1] < 0x10).at(-1);
  if (tlen === undefined || img[tlen + 2] !== len) no(`the thumbnail's length is not read at the primary's +${len}`);
  const geo = tail.filter((p) => p > s0 && img[p] === 0xf8 && (img[p + 1] & 0xf0) === 0x60).slice(-2);
  if (geo.length !== 2 || img[geo[1] + 2] !== img[geo[0] + 2] + 2) no('the primary\'s width and height are not two halfwords (movhu (W,An), (W + 2,An))');
  // the test of 0x5054bf6c's answer: its call, `exthu d0`, then `cmp 0,d0` or `cmp d3,d0` (d3 cleared in the skipped part)
  const xi = tail.findIndex((p, k) => k > 0 && img[p] === 0x1c && (img[tail[k - 1]] === 0xdd || img[tail[k - 1]] === 0xcd)), x = tail[xi + 1];
  let zero = null;
  if (xi >= 0 && at(x, [0xa0, 0x00])) zero = [];
  else if (xi >= 0 && img[x] === 0xac && ins.some((p, k) => k > si && k < gi && img[p] === 0x04 && img[ins[k + 1]] === 0x87)) zero = ['d3'];
  if (zero === null) no('the tail\'s test is neither cmp 0,d0 nor cmp d3,d0 with d3 cleared before the copy');
  return { packet, start: D(start), resume: D(resume), ctx, base, size, prim, thumb, len, w: img[geo[0] + 2], h: img[geo[1] + 2], zero,
    tags: { thumb: u16(stores[0] + 2), width: u16(stores[2] + 2), height: u16(stores[3] + 2) } };
}
// What Jpeg_Result writes on the bodies recImage does not read (encode_points; docs/model-survey.md finding 178), read
// from the body's code (D, one form on the 16):
// - rec_ImgPro_Jpeg_Result is the last but one of make_image's calls (the release is the last). After its `add
//   41984,Dn` (the header and the primary: no preview) come its stores to displacements of a halfword: the packet's
//   Size, three preview fields, the thumbnail's length (tags.thumb, IFD1's 0x202), the width (tags.width, Exif 0xa002;
//   twice where a second arm writes it), the height (tags.height, 0xa003, the width's + 4), the last two from the
//   primary record's halfwords +12 and +14
// jpeg: the facts' jpeg entry (rec_file). Returns {result, tags}, or {skip: why}
const MAKE_SPAN = 0x200, PRIMARY_W = 12;
export function jpegResultFields(img, jpeg) {
  const at = (p, pat) => pat.every((v, k) => v === null || img[p + k] === v), u16 = (p) => img[p] | img[p + 1] << 8;
  const no = (why) => ({ skip: why }), ret = (p) => img[p] === 0xDF || img[p] === 0xDE;
  const walk = (o, n) => { const ins = []; for (let p = o; p < o + n; p += insnLength(img[p], img[p + 1])) ins.push(p); return ins; };
  const make = walk((jpeg.make_image - 0x50000000) >>> 0, MAKE_SPAN), end = make.findIndex(ret);
  const calls = make.slice(0, Math.max(end, 0)).filter((p) => img[p] === 0xDD || img[p] === 0xCD);
  if (calls.length < 2) return no(`rec_jpeg_make_image ${h8(jpeg.make_image)} has ${calls.length} calls before its return`);
  const c = calls.at(-2), o0 = c + (img[c] === 0xDD ? u16(c + 1) | u16(c + 3) << 16 : u16(c + 1) << 16 >> 16), result = (0x50000000 + o0) >>> 0;
  const ins = walk(o0, JR_SPAN), a = ins.findIndex((p) => at(p, [0xFC]) && (img[p + 1] & 0xFC) === 0xC0 && u16(p + 2) === jpeg.header && u16(p + 4) === 0);
  const stop = ins.findIndex((p, k) => k > a && ret(p));
  if (a < 0 || stop < 0) return no(`rec_ImgPro_Jpeg_Result ${h8(result)} has no add ${jpeg.header} and return after it`);
  const tail = ins.slice(a, stop), stores = tail.filter((p) => img[p] === 0xFA && (img[p + 1] & 0xF0) === 0x10), to = stores.map((p) => u16(p + 2));
  const geo = tail.filter((p) => p > stores[4] && img[p] === 0xF8 && (img[p + 1] & 0xF0) === 0x60).map((p) => img[p + 2]);
  const [width, height] = to.slice(-2);
  if (!(to.length === 7 || (to.length === 8 && to[5] === width)) || to[0] !== jpeg.image.size || height !== width + 4 || geo.join() !== `${PRIMARY_W},${PRIMARY_W + 2}`) {
    return no(`rec_ImgPro_Jpeg_Result ${h8(result)} stores ${to.join(', ')} after its add ${jpeg.header}, the geometry read at ${geo.join(', ')}`);
  }
  return { result, tags: { thumb: to[4], width, height } };
}
// S-JPEGENC's points on the same bodies (docs/model-survey.md finding 197), read from the body's code (D, one form each
// on the 16; the addresses E142's):
// - rec_jpeg_make_image keeps the image library's create's answer, the handle, in the packet right after the call: `mov
//   d0,(ID,a3)` (id: 36; 0x503cbc93), an offset of a byte or of a halfword. Its next call is rec_ImgPro_ImageParam,
//   whose status it stores and tests where the library's own error joins, `movhu d0,(N,sp); bra L; .. L: movhu (N,sp),d0;
//   cmp 0,d0; bne; mov a3,a0; call RUN` (run: 0x503cbcd2, the wrapper 0x503c6198); the last call is the release
//   (0x503cbcf5)
// - Jpeg_Result's second call is the library's handle-to-context getter, `mov d0,a0; add C,a0; retf` (ctx: C, 36;
//   0x50333cdb), and the function right after its 7 bytes the library's parameter set (set: 0x50333ce2). ImageParam
//   opens `mov a0,(P,sp)` (packet: P) and calls the set once, `mov (a0),d0; call; mov d0,d2; mov d2,d1; exthu d1; cmp
//   0,d1; beq` (set_call: 0x503c687e)
// - Jpeg_Result adds the destination records' place to the context, `add B,a2` (base: B, 4720), one record of 56 bytes
//   each (`udfu01 56,d0`), and reads the primary's index at the packet's +I (prim: 287), then PlayPic (play.at:
//   285, a byte; a halfword on E130's version and the E118 family's) before `cmp 0,d0; beq` (play.test: 0x503c6930),
//   which goes to the arm without a view (play.none: 0x503c6984); on the other arm the view's index (view: 288), and
//   where they have met the thumbnail's (thumb: 289); the primary's and the thumbnail's length at the record's +L (len:
//   36, 28 on the E118 family)
// - ImageParam before the set makes the primary's effective area from a crop area {x, y, xden, yden} of the shot's
//   record on ten of the 16 (area: its offset, null on the others): `add AREA,a0; movhu (a0),d0; movhu (4,a0),d1; [add
//   N,a1;] inc d0; udf00 WIDTH,d0; ext d0; div d1,d0` (E129 0x503aa346, E130 0x503da570, E132 0x503ae018, E133
//   0x503ceab7, E145 0x503d1643, E140 0x503d359a, E142 0x503c6729, E118 0x504f810c, E120 0x504d1c6f, E122 0x50511448).
//   TAKE's AF fill writes the four halfwords (E129 0x502758f3, E130 0x502a5378, E120 0x5021735d). On E140 and E142 it
//   is the area the header maker divides by too (fact rec_file's exif.crop); the others' header makers divide by none
// result: Jpeg_Result (jpegResultFields'). Returns {set_call, set, run, release, id, packet, ctx, base, size, prim, view,
// thumb, play, len, area}, or {skip: why}
const AREA_READ = [0xF0, 0x60, 0xF8, 0x64, 0x04], AREA_ADD = [0xFA, 0xD1, null, null], AREA_DIV = [0x40, 0xFB, 0x00, null, null, 0xF2, 0xD0, 0xF2, 0x64];
const PARAM_SPAN = 0x900, RECORD_SIZE = 56, SET_TEST = [0x82, 0x89, 0x1D, 0xA5, 0x00, 0xC8];
export function jpegPoints(img, jpeg, result) {
  const at = (p, pat) => pat.every((v, k) => v === null || img[p + k] === v), u16 = (p) => img[p] | img[p + 1] << 8, D = (p) => (0x50000000 + p) >>> 0;
  const no = (why) => ({ skip: why }), isCall = (p) => img[p] === 0xDD || img[p] === 0xCD, ret = (p) => img[p] === 0xDF || img[p] === 0xDE;
  const to = (p) => (p + (img[p] === 0xDD ? u16(p + 1) | u16(p + 3) << 16 : u16(p + 1) << 16 >> 16)) >>> 0;
  const walk = (o, n) => { const ins = []; for (let p = o; p < o + n; p += insnLength(img[p], img[p + 1])) ins.push(p); return ins; };
  // rec_jpeg_make_image
  const m0 = (jpeg.make_image - 0x50000000) >>> 0, all = walk(m0, MAKE_SPAN), mk = all.slice(0, all.findIndex(ret)), who = `rec_jpeg_make_image ${h8(jpeg.make_image)}`;
  const keeps = mk.filter((p, k) => k > 0 && isCall(mk[k - 1]) && (at(p, [0xF8, 0x13]) || at(p, [0xFA, 0x13])));
  if (keeps.length !== 1) return no(`${who} keeps ${keeps.length} calls' answers in the packet right after them, want the create's`);
  const id = img[keeps[0]] === 0xF8 ? img[keeps[0] + 2] : u16(keeps[0] + 2), ii = mk.findIndex((p) => p > keeps[0] && isCall(p)), st = mk[ii + 1], bra = mk[ii + 2];
  if (ii < 0 || !at(st, [0xF8, 0x93, null, 0xCA])) return no(`${who} does not store ImageParam's status and branch`);
  const join = mk.indexOf(bra + (img[bra + 1] << 24 >> 24)), run = mk[join + 4];
  if (join < 0 || !at(mk[join], [0xF8, 0xBC, img[st + 2], 0xA0, 0x00, 0xC9, null, 0x9C]) || !isCall(run)) return no(`${who} does not test ImageParam's status and call the run where its branch ends`);
  const calls = mk.filter(isCall);
  if (D(to(calls.at(-2))) !== result || calls.at(-2) <= run) return no(`${who} does not call the run before rec_ImgPro_Jpeg_Result ${h8(result)} and the release after it`);
  // rec_ImgPro_Jpeg_Result
  const jr = walk((result - 0x50000000) >>> 0, JR_SPAN), rwho = `rec_ImgPro_Jpeg_Result ${h8(result)}`, get = to(jr.filter(isCall)[1]);
  if (!at(get, [0xF1, 0xE0, 0x20, null, 0xDE, 0x00, 0x00])) return no(`${rwho}'s second call is not the getter mov d0,a0; add C,a0; retf`);
  const body = jr.slice(jr.findIndex(ret) + 1), end = body.slice(0, body.findIndex(ret)), find = (f, from = 0) => end.findIndex((p, k) => k >= from && f(p));
  const sizes = new Set(end.filter((p) => at(p, [0xF9, 0x14])).map((p) => img[p + 2]));
  const first = find((p) => at(p, [0xF9, 0x14])), test = find((p) => at(p, [0xA0, 0x00, 0xC8])), sum = find((p) => img[p] === 0xFC && (img[p + 1] & 0xFC) === 0xC0 && u16(p + 2) === jpeg.header && u16(p + 4) === 0);
  const bases = end.slice(0, Math.max(test, 0)).filter((p) => at(p, [0xFA, 0xD2]));
  if (bases.length !== 1 || [...sizes].join() !== String(RECORD_SIZE) || first < 0 || test < first || sum < test) return no(`${rwho}: ${bases.length} adds to a2 before its PlayPic test, records of ${[...sizes].join(', ')} bytes, or the test and its add ${jpeg.header} are not in turn`);
  // an index's offset in the packet: mov I,a0 or a3; add I,d0 or a3
  const indexIn = (a, b) => end.slice(a, b).map((p) => (img[p] === 0x24 || img[p] === 0x27 ? u16(p + 1) : img[p] === 0x90 || img[p] === 0x9F ? img[p + 1] : at(p, [0xFA, 0xC0]) || at(p, [0xFA, 0xD3]) ? u16(p + 2) : null)).filter((v) => v !== null);
  const prim = indexIn(0, first), view = indexIn(test, sum), byte = (p) => at(p, [0xFA, 0x40]), half = (p) => at(p, [0xFA, 0x60]);
  const play = end.slice(first, test).filter((p) => byte(p) || half(p)), th = end[find(byte, sum)], lens = [end.slice(first, test), end.slice(end.indexOf(th))].map((q) => q.filter((p) => img[p] === 0xF8 && img[p + 1] < 0x10).map((p) => img[p + 2]));
  if (prim.length !== 1 || view.length !== 1 || play.length !== 1 || th === undefined || !lens[0].length || lens[0].at(-1) !== lens[1][0]) return no(`${rwho}: the primary's index at ${prim.join(', ') || 'no place'}, the view's at ${view.join(', ') || 'no place'}, ${play.length} loads of PlayPic, the lengths at ${lens.map((l) => l.join(', ')).join(' and ')}`);
  // rec_ImgPro_ImageParam's call of the set
  const p0 = to(mk[ii]), set = get + 7, sets = walk(p0, PARAM_SPAN).filter((p) => img[p] === 0xDD && to(p) === set);
  if (img[p0] !== 0x43 || sets.length !== 1 || img[sets[0] - 1] !== 0x70 || !at(sets[0] + 7, SET_TEST)) return no(`rec_ImgPro_ImageParam ${h8(D(p0))} does not open with its packet's store, or calls the function after the getter ${h8(D(get))} ${sets.length} times in the set's form, want once`);
  // its area: the offset a halfword or a word (E132)
  const areas = walk(p0, sets[0] - p0).filter((p) => img[p + 1] === 0xD0 && (img[p] === 0xFA || img[p] === 0xFC)).filter((p) => {
    const r = p + (img[p] === 0xFA ? 4 : 6), d = r + AREA_READ.length;
    return at(r, AREA_READ) && at(at(d, AREA_ADD) ? d + AREA_ADD.length : d, AREA_DIV);
  }).map((p) => (img[p] === 0xFA ? u16(p + 2) : (u16(p + 2) | u16(p + 4) << 16) >>> 0));
  if (areas.length > 1) return no(`rec_ImgPro_ImageParam ${h8(D(p0))} divides by ${areas.length} areas of the shot's record, +${areas.join(', +')}, want one at most`);
  return { set_call: D(sets[0]), set: D(set), run: D(to(run)), release: D(to(calls.at(-1))), id, packet: img[p0 + 1], ctx: img[get + 3], base: u16(bases[0] + 2), size: RECORD_SIZE,
    prim: prim[0], view: view[0], thumb: u16(th + 2), play: { at: u16(play[0] + 2), test: D(end[test]), none: D(end[test] + 2 + (img[end[test] + 3] << 24 >> 24)) }, len: lens[0].at(-1), area: areas[0] ?? null };
}
// A baseline JPEG's [width, height], from its SOF0
export function streamSize(b) {
  for (let p = 2; p + 9 <= b.length && b[p] === 0xFF; p += 2 + (b[p + 2] << 8 | b[p + 3])) if (b[p + 1] === 0xC0) return [b[p + 7] << 8 | b[p + 8], b[p + 5] << 8 | b[p + 6]];
  throw new RangeError('streamSize: no SOF0');
}
// S-JPEGENC's part of rec_ImgPro_Orf_Result (docs/hle-gaps/4.8.md 4.8.36, 4.8.39), read from the body's code (D, E143
// 0x50542e9e, E146 0x5052015b, E147 0x5052f24a): the destination records are Jpeg_Result's (context + base + size n,
// the length at +len; raw_facts checks that): the one `add B,a2` before the 51200-byte copy (base: B, 6688, 7444),
// each index scaled by `udfu01 S,d0` (size: S, 56, 68). The instruction before that add reads the preview's index
// (prev): `movbu (a3),d0` after `add I,a3` on the packet (E143, I 304), or `movbu (I,a1),d0` on the image record
// (E146, E147, I 42), whose pointer is the packet's word at W, `add W,a3` (record: W, 180; null on the packet). The
// first `mov (L,a1),d0` after it is the preview's length (len: L, 36, 48). Then PreviewImageStart, `mov V,d0; mov
// d0,(T,a0)` (preview: V, 52224; E143 0x50542f29), and the setting that is the preview's room, `mov R,d0; mov 0,a0;
// call` with the last `mov C,d1` before it (room: R, 53140; room_ctx: C, 55; the copy of the thumbnail's 63488 bytes
// follows the room, 0x505513dc..0x505513fd). After the 51200-byte copy (`mov 51200,d0; call`, with a `mov d1,d3`
// between on E146 and E147) the thumbnail's index (thumb): `movbu (I,a0),d0` on the packet (305), `movbu (I,a1),d0` on
// the record (43). Returns the parts, or {skip: why} where one is not in its form
export function orfResult(img, fn) {
  const o0 = (fn - 0x50000000) >>> 0, at = (p, pat) => pat.every((v, k) => v === null || img[p + k] === v);
  const u16 = (p) => img[p] | img[p + 1] << 8, u32 = (p) => (u16(p) | u16(p + 2) << 16) >>> 0;
  const no = (why) => ({ skip: `rec_ImgPro_Orf_Result ${h8(fn)}: ${why}` }), ins = [];
  for (let p = o0; p < o0 + JR_SPAN; p += insnLength(img[p], img[p + 1])) ins.push(p);
  const copy = ins.findIndex((p, k) => at(p, JR_COPY) && [1, 2].some((n) => img[ins[k + n]] === 0xdd)), head = ins.slice(0, Math.max(copy, 0));
  if (copy < 0) return no('no 51200-byte copy (mov 51200,d0; call within two)');
  const bases = head.filter((p) => at(p, [0xfa, 0xd2]));
  if (bases.length !== 1) return no(`${bases.length} adds of an offset to a2 before the copy, want one`);
  const base = u16(bases[0] + 2), bi = ins.indexOf(bases[0]), pi = ins[bi - 1], a3 = head.slice(0, bi).filter((p) => at(p, [0xfa, 0xd3]));
  const rec = at(pi, [0xf8, 0x41]);
  if (a3.length !== 1 || !(rec || at(pi, [0xf0, 0x43]))) return no('the preview\'s index is neither movbu (a3),d0 after one add I,a3 nor movbu (I,a1),d0');
  const prev = rec ? img[pi + 2] : u16(a3[0] + 2), record = rec ? u16(a3[0] + 2) : null;
  const ln = head.find((p) => p > pi && at(p, [0xf8, 0x01]));
  if (ln === undefined) return no('no load of the preview\'s length (mov (L,a1),d0)');
  const starts = head.filter((p, k) => k > bi && at(p, [0xfc, 0xcc]) && at(ins[k + 1], [0xfa, 0x10]));
  if (starts.length !== 1) return no(`${starts.length} constants stored in the EXIF record, want PreviewImageStart alone`);
  const ri = ins.findIndex((p, k) => k > bi && k < copy && at(p, [0xfc, 0xcc]) && at(ins[k + 1], [0x90, 0x00]) && img[ins[k + 2]] === 0xdd);
  const d1 = head.filter((p) => p < ins[ri] && img[p] === 0x85).at(-1);
  if (ri < 0 || d1 === undefined) return no('no read of the preview\'s room (mov R,d0; mov 0,a0; call)');
  const ti = ins.findIndex((p, k) => k > copy && at(p, rec ? [0xf8, 0x41] : [0xfa, 0x40]));
  if (ti < 0) return no('no thumbnail index after the copy');
  const sizes = new Set(ins.filter((p) => p < ins[ti] + 16 && at(p, [0xf9, 0x14])).map((p) => img[p + 2]));
  if (sizes.size !== 1) return no(`the records' index scaled by ${sizes.size} sizes, want one`);
  return { prev, thumb: rec ? img[ins[ti] + 2] : u16(ins[ti] + 2), record, base, size: [...sizes][0], len: img[ln + 2], preview: u32(starts[0] + 2), room: u32(ins[ri] + 2), room_ctx: img[d1 + 1] };
}
// The RAW codec driver's run of a caller's record, which playback's decoder starts (docs/hle-gaps/4.3.md 4.3.91), by its
// form behind the module's init (D, E143, E146 and E147): `mov a0,a2; mov MSG,d0; call MUTEX,[d2],8; cmp 0,d0; bne`
// opens it and the encoder's start, which goes on with `mov 0,d0` words, the run with `mov a2,a0; call START`. Returns
// the address, or {skip: why}
const CICRUN_SPAN = 0x180, CICRUN = [0x92, 0xfc, 0xcc, null, null, null, null, 0xcd, null, null, 0x80, 0x08, 0xa0, 0x00, 0xc9, null, 0x98, 0xcd];
export function cicRun(img, init) {
  const o = (init - 0x50000000) >>> 0, at = [];
  for (let p = o; p < o + CICRUN_SPAN; p++) if (CICRUN.every((v, k) => v === null || img[p + k] === v)) at.push(p);
  return at.length === 1 ? (at[0] + 0x50000000) >>> 0 : { skip: `${at.length} runs of a caller's record behind the RAW codec's init ${h8(init)}, want one` };
}
// the stream's picture reduced to w x h (nearest pixels), its rows in the image format 3074's bytes
function reducedRows(stream, w, h) {
  const d = decodeJpeg(stream), [Y, Cb, Cr] = d.components, W = d.width, H = d.height, rows = [];
  for (let y = 0; y < h; y++) {
    const sy = Math.min(H - 1, Math.floor(((y + 0.5) * H) / h)), row = new Uint8Array(2 * w);
    for (let x = 0; x < w; x++) {
      const sx = Math.min(W - 1, Math.floor(((x + 0.5) * W) / w)), C = x & 1 ? Cr : Cb;
      row[2 * x] = Y.samples[sy * Y.width + sx];
      row[2 * x + 1] = C.samples[sy * C.width + Math.min(C.width - 1, sx >> 1)];
    }
    rows.push(row);
  }
  return rows;
}
// S-JPEGENC's thumbnail (docs/hle-gaps/4.3.md 4.3.58): the lab's stream reduced to w x h (each sample the stream's
// nearest, its chroma column's; I: the camera's reduction is the pipeline's, not read) and encoded as the stream is
// (src/lab/jpeg.mjs, the stream's one DHT segment where it has one, A-JPEGDHT-1), without its JFIF APP0
export function thumbStream(stream, w, h) { return streamLike(stream, [w, h, reducedRows(stream, w, h)]); }
// the levels {black, white, wb} of 12-bit values in the values of the frame form's depth (hirescomp.mjs compose)
const scaled = ({ black, white, wb }, { bits }) => ({ black: black << bits - 12, white: ((white + 1) << bits - 12) - 1, wb });
// a frame encoded as the lab's stream is: with its one DHT segment where it has one, without a JFIF APP0
function streamLike(stream, frame) {
  const dht = dhtOf(stream);
  return encoderStream(jpegOfFrame(frame, dht ? { dht } : {}));
}
// the stream's DHT segment where it has one alone, else null
function dhtOf(stream) {
  const dhts = [];
  for (let p = 2; p + 4 <= stream.length && stream[p] === 0xff && stream[p + 1] !== 0xda; p += 2 + (stream[p + 2] << 8 | stream[p + 3])) {
    if (stream[p + 1] === 0xc4) dhts.push(stream.subarray(p, p + 2 + (stream[p + 2] << 8 | stream[p + 3])));
  }
  return dhts.length === 1 ? dhts[0] : null;
}
// the bytes of the kind 18 request on the bodies whose REC runs it over a composed frame (facts-imglib.mjs rawNoise)
const COMPOSED_REQUEST = 296;
// H-RECSOUND's tasks: [the entry, the name], each a static task found by its entry (E143's 29 and 31; D)
const REC_SOUND_TASKS = [[A(0x505396D1), 'REC_MAIN'], [A(0x50553023), 'REC_SOUND']];

// the rule's facts for this model (E143's given at REC_FILE_E143); throws on a body without them
const recFacts = () => fact('rec_file', REC_FILE_E143);

// H-PICSIZE (docs/hle-gaps/4.3.md 4.3.69): the size of the picture the lab records: the firmware's own for a picture of
// its 1600 x 1200 size at the shot's aspect (fact 'pic_sizes', src/fw/facts.mjs picSizes: {u32 aspect, u16 width, u16
// height}, ended by 128). A size of that table is what playback's edits look a picture up by (E143 0x50be6345, D), and
// its sides are whole MCUs (16 x 8), as the colour edits' check wants them (0x518a6ae1). The aspect: where REC_IMAGE
// runs natively the setting TAKE's fill copies to the shot's record (recImageFacts take, the entry ASPECT_FILL;
// MODE_ASPECT_RATIO), elsewhere the same setting by TAKE's own copy of it (aspectFill). An aspect without a size (10,
// 17:9) is refused
const ASPECT_FILL = 5, SIZES_END = 128;

export class RecFile {
  // storage: src/lab/storage.mjs Storage (its session, its fnode and name layouts, the recorder's clock read)
  constructor(storage) {
    this.st = storage; this.s = storage.s; this.lab = storage.lab;
    this.R = recFacts();
    // the camera's clock read (S-EXIFPRM): the rule's where it reads one (recFileQueue, the E144 family's), else the
    // recorder's, the same function (fact 'recorder': E143's 0x5012b7cd, D)
    this.clock_read = this.R.clock_read ?? storage.f.recorder?.time;
    if (this.clock_read === undefined) throw new RecError('S-EXIFPRM: neither the rule (rec_file.clock_read) nor the recorder (fact \'recorder\') gives the camera\'s clock read');
    this.handled = null;           // the last packet's status at REC_FILE's handler return
    this.context = null;           // the last file's {fnode, dcf, stamp} where rec_make_file keeps its context on its
                                   // stack (recFileInline's version)
    this.reply = null;             // REC_FILE's reply to the last packet's requester, taken (recFileInline's version)
    this.pictures = 0;
    this.to_host = null;           // where a picture goes under the PC's control (facts-tether.mjs hostRecord), set with
                                   // a PTP host (play.mjs ptp_host_install)
    this.hosts = [];               // the pictures for the PC in REC_FILE's order: it holds the first, the others wait in its queue
    this.awaited = [];             // image_native's runs whose reply from REC_FILE is to come (reply_hook)
    this.detail = null;            // --jpeg full: the next picture's {frame, rows, dht} (camapp.mjs record_picture; full_stream); full: the streams made so
    this.full = [];
    this.series_scale = { from: null, by: new Map() };   // the scales the pictures of the series that began at `from` ended with, by their records
    this.ran = new Set();          // the stand-ins of REC_STAND_INS that ran (recStandIns)
    this.started = false;
    this.exif_make = null;         // H-EXIFINIT run: the template's Make (exif_init)
    // REC_IMAGE natively where a rule reads its task (fact 'rec_image', null elsewhere: S-RECIMAGE); whole: the
    // versions before the OM-1's, whose shot's record is the lab's block (takeShot and takeExposure read no part of
    // TAKE there), with S-JPEGENC at jpegPoints' points (image_queue)
    this.image = recImageFacts();
    this.whole = this.image !== null && this.image.encode === null;
    this.imgpro_init = false;      // H-RECIMGPRO run (the application's start had not run the image library's init)
    this.precon_init = false;      // H-RECPRECON run (H-EXPINIT had not run IMG_PRECON's init)
    this.exif_sets = 0;            // the EXIF set's native runs (S-EXIFPRM, where the rule reads it)
    this.take_fill_runs = 0;       // H-TAKEFILLS' runs
    this.exif_shot = null;         // the last picture's shooting values where the EXIF set does not run (exif_values)
    this.exif_params = 0;          // S-EXIFPRM's runs (exif_param off TAKE's native still route, where it fills or
                                   // checks the record; on that route it only reads the record TAKE_MAIN filled)
    this.stb_props = false;        // H-STBPROP run (the strobe module's property table filled)
    // TAKE's exposure for the shot's record (S-EXIFPRM, where the EXIF set runs natively: fact 'take_exposure',
    // src/fw/facts.mjs takeExposure)
    this.exposure = this.image && this.exif_set() ? fact('take_exposure', TAKE_EXPOSURE_E143) : null;
    // TAKE's shot for the picture (H-SHOTALLOC, on the same bodies: fact 'take_shot', src/fw/facts.mjs takeShot)
    this.shot = this.image && !this.whole ? fact('take_shot', TAKE_SHOT_E143) : null;
    // the application's shot of a take-picture request on a body before the OM-1 (app_shot: S-TAKEPIC under control
    // camapp 3; docs/model-survey.md finding 192); under camapp 1 the picture's record stays the lab's block there
    this.old_shot = this.exif_set() ? null : valueAt(FACTS[MODEL] ?? {}, 'take_shot') ?? null;
    // TAKE's own fills of the shot (H-TAKEFILLS, where the exposure and the shot are read: fact 'take_fills',
    // src/fw/facts.mjs takeFills)
    this.fills = this.exposure && this.shot ? fact('take_fills', TAKE_FILLS_E143) : null;
    this.fill_types = !!this.fills;                   // the body's record can hold any file type (record's refusal), also where a test takes the fills out
    // the same on the 16 before the OM-1 (takeFillsOld's reading or takeFillsMid's, {skip} on the other bodies:
    // old_fills, at the first picture), and the lab's record before them, which the image library's create is shown
    // (encode_points)
    this.fills_old = undefined; this.before = null;
    this.kind_at = null;           // merge_frame's rule (thumbGeometry's reading)
    this.request_packets = 0;      // the packets REC_MAIN's own function built (request_packet)
    this.aspect_at = undefined;    // aspectFill's reading (aspect(): at first use, where S-RECIMAGE stays)
    this.type_at = undefined;      // typeFill's (file_type(): the same)
    this.view_at = undefined;      // viewJpeg's (view_jpeg: at the first request)
    this.result_at = undefined;    // jpegResultFields' (encode_points: at first use)
    this.points_at = undefined;    // jpegPoints' (the same)
    this.result = null;            // the last picture's results as encode_points supplied them: {w, h, asked, view, thumb: {at, len, w, h}}
    this.raw = undefined;          // S-RAWFRAME's geometry with H-SHOTALLOC's shot (raw_geometry(): read at first use)
    // H-RECWB with S-RAWTHUMB, and the parameter set natively (with S-RAWFRAME: wb_geometry()) (the session's
    // env.rec_wb, else OM_EMU_REC_WB: 'on' by default since 2026-12-14, 'off' the opt-out, src/lab/play.mjs rec_wb)
    this.wb_on = !!this.image && !this.whole && !!this.s.rec_wb?.();
    this.wb = undefined; this.wb_skip = null;
    this.wb_runs = 0;
    this.stacks = []; this.stack_run = null;   // the focus stacks' merges {shots, jobs, searches, requests, lost, status}; the one that runs
    this.images = [];              // each picture's REC_IMAGE run {task, encoded, reply, alive, fills, take, shot, raw: S-RAWFRAME's fill}
    // the E118 family's REC version (recFileFrame): REC_FILE's file context is rec_file_record's frame's, so each
    // picture's file is read from the registration's block at FILECLBK's reply, and REC_FILE's reply is taken (the
    // rule's record steps; recFileInline's version has no file context either, but its registration's, context)
    this.frame = this.R.record !== undefined;
    this.several = null;           // the picture next recorded is of several frames (before the OM-1: old_several)
    this.raw_keep = null;          // the shot whose Bayer buffer holds a frame of its own (camapp.mjs multi_record)
    this.raw_sum = false;          // with it: that frame is a sum of multi_sum's (camapp.mjs multi_record; a shot's number comes again)
    this.raw_pictures = 0;         // the pictures with an .ORF (S-CIC)
    this.cic_ready = false;        // the RAW codec's init has run (H-CICINIT)
    this.records = [];             // (the family) each picture's REC_FILE run {requests, allocs, reply, file}
    this.sound_tids = [];          // H-RECSOUND: REC_MAIN's and REC_SOUND's task ids once started
    this.edit_tids = [];           // the ones H-RECEDIT started (rawedit.mjs)
    this.rawnr = undefined;        // H-RECRAWNR: REC_RAWNR's {tid, queue: the word with its queue's id}, null on a body without it
  }
  get header() { return this.R.jpeg.header; }
  // whether H-RECIMGPRO runs (or ran) at the first picture: where camapp 3's H-IMGPROINIT did not run at the start
  imgpro_by_rec() { return !!this.image?.imgpro && !this.s.camapp?.imgpro_inited; }
  // whether the EXIF set runs natively (the rule reads it), and whether H-RECPRECON runs (or ran) at the first picture:
  // there, where neither H-EXPINIT nor H-PRECONTASK (suspend.mjs) ran IMG_PRECON's init
  exif_set() { return this.R.exif.set !== undefined; }
  precon_by_rec() { return this.exif_set() && this.s.camapp?.take?.exp_tid == null && this.s.sleep?.suspend?.precon_tid == null; }
  // H-EXIFINIT (once): the EXIF module's init natively, its template's Make returned. At the first picture's bring-up,
  // or earlier where TAKE_MAIN's still states run natively (take.mjs bring_up, take_still): there StlRdy2's shot-record
  // fill copies the template into the shot's record before the picture (0x504298f9), and a template the init had not
  // yet filled left the session's first file with an empty Make and Model (X, 2026-12-05: P1010001.JPG Make '', its
  // second shot 'OM Digital Solutions')
  exif_init() {
    if (this.exif_make !== null) return this.exif_make;
    const lab = this.lab, X = this.R.exif;
    if (X.cflush !== null) lab.wrap(K_CFLUSH, (prev) => (h, r) => disasm(r.mdr) === X.cflush ? (strictCacheFlush(), h.finish(r)) : prev(h, r), 'K-CFLUSH');
    lab.call(X.init, null, null, null, 2000000);
    const make = this.text(X.template + X.tags.make, 24);
    if (!make) throw new RecError(`H-EXIFINIT: the EXIF template ${h8(X.template)} has no Make after the init`);
    this.ran.add('H-EXIFINIT');
    return (this.exif_make = make);
  }
  // H-EXIFINIT, H-RECINIT, H-RECFILE (with REC_IMAGE natively also H-RECSHARED, H-RECIMGPRO, H-RECIMAGE; with the EXIF
  // set natively also H-RECPRECON), at the first picture (I: in the lab nothing reads REC's or the EXIF module's state
  // before it, as TAKE, REC_MAIN and REC_PREPRO do not run; at the bring-up they would shift every later session's
  // instruction counts for no change the firmware sees)
  bring_up() {
    this.started = true;
    const lab = this.lab, R = this.R, I = this.image, make = this.exif_init();
    // (on the E118 family TAKE's own fills run the set: takeFillsOld's precon)
    const old = !this.exif_set() && fact('exif_shot', null) ? this.old_fills() : null;
    if (this.precon_by_rec() || old?.precon) {
      const init = old ? old.precon : A(PRECON_INIT), rc = lab.call(init, null, null, null, 2000000).d0 & 0xFFFF;
      if (rc !== 0) throw new RecError(`H-RECPRECON: IMG_PRECON's init ${h8(init)} returned ${rc}`);
      this.s.settle('H-RECPRECON');
      this.precon_init = true;
      this.ran.add('H-RECPRECON');
    }
    // (E129, E132 and E145: the table's builder alone, where IMG_PRECON's init does not call it)
    if (old?.preset) {
      lab.call(old.preset, null, null, null, 2000000);
      this.s.settle('H-RECPRECON');
      this.precon_init = true;
      this.ran.add('H-RECPRECON');
    }
    // (there too the camera driver's block pools, which its first init makes and the lab does not run: Standby's builder
    // takes two blocks where it plans a series, facts-takemid.mjs pools)
    if (old?.pools) {
      lab.call(old.pools, null, null, null, 2000000);
      this.s.settle("H-TAKEFILLS: the camera driver's pools");
    }
    // (the AF module's init of its focus point tables, which the start function calls and the lab does not run: the
    // first of the shot's last fills reads them; facts-takeold.mjs pointsInit, H-TAKEFILLS)
    if (old?.points) {
      lab.call(old.points, null, null, null, 2000000);
      this.s.settle('H-TAKEFILLS: the focus points');
    }
    // REC's init returns 0, or 8191 after its error log where a part of it fails (D on E143 and E144; X: 0 on both)
    const ri = lab.call(R.init, null, null, null, 2000000).d0 | 0;
    if (ri !== 0) throw new RecError(`H-RECINIT: REC's init ${h8(R.init)} returned ${ri}`);
    this.s.settle('H-RECINIT');
    this.ran.add('H-RECINIT');
    if (I?.shared) {
      lab.call(I.shared.init, null, null, null, 2000000);
      if (lab.sim.read(I.shared.done, 1)[0] !== 1) throw new RecError(`H-RECSHARED: REC's shared init ${h8(I.shared.init)} left its done byte ${h8(I.shared.done)} unset`);
      this.ran.add('H-RECSHARED');
      if (this.imgpro_by_rec()) {
        const unit = lab.sim.m.devices.imgpro;
        if (!unit) throw new RecError('H-RECIMGPRO: the board has no imgpro unit (src/fw/board.mjs imgpro)');
        for (const fn of I.imgpro) lab.call(fn, null, null, null, 200000);
        if (unit.powered || unit.runs) throw new RecError(`H-RECIMGPRO: the unit's init left it ${unit.powered ? 'powered' : 'with a run'}`);
        this.imgpro_init = true;
        this.ran.add('H-RECIMGPRO');
      }
    }
    lab.lt.allow.add(R.task.entry);
    const [rc] = lab.nk.svc('act_tsk', { d0: R.task.id });
    if (rc !== 0) throw new RecError(`H-RECFILE: act_tsk(${R.task.id}) = ${rc}`);
    this.s.settle('H-RECFILE');
    if (!this.waiting()) throw new RecError(`H-RECFILE: REC_FILE (task ${R.task.id}) is not waiting on its input after its start`);
    this.ran.add('H-RECFILE');
    if (I) {
      lab.lt.allow.add(I.task.entry);
      const [rc2] = lab.nk.svc('act_tsk', { d0: I.task.id });
      if (rc2 !== 0) throw new RecError(`H-RECIMAGE: act_tsk(${I.task.id}) = ${rc2}`);
      this.s.settle('H-RECIMAGE');
      if (!this.waiting(I.task.id)) throw new RecError(`H-RECIMAGE: REC_IMAGE (task ${I.task.id}) is not waiting on its queue after its start`);
      this.ran.add('H-RECIMAGE');
    }
    this.st.log.push(['rec', `EXIF template Make '${make}', REC_FILE (task ${R.task.id})${I ? ` and REC_IMAGE (task ${I.task.id})` : ''} waiting`]);
  }
  // H-RECRAWNR (the header): REC_RAWNR started once, before the first still it takes; null on a body that has no such
  // task
  rawnr_task() {
    if (this.rawnr !== undefined) return this.rawnr;
    const lab = this.lab, T = ruleOf(lab.image, 'recTaskIds', () => recTaskIds(lab.image)), tid = T.rawnr;
    if (T.skip) throw new RecError(`H-RECRAWNR: ${T.skip}`);
    if (tid === null) return (this.rawnr = null);
    const entry = lab.nk.tasks().get(tid)?.[0], queue = entry === undefined ? null : recTaskQueue(lab.image, entry);
    if (queue === null) throw new RecError(`H-RECRAWNR: REC_RAWNR (task ${tid}, entry ${entry === undefined ? 'none' : h8(entry)}) does not open with its queue's read as REC_IMAGE does`);
    if (!this.edit_tids.includes(tid)) {                                             // (else H-RECEDIT started it)
      lab.lt.allow.add(entry);
      const [rc] = lab.nk.svc('act_tsk', { d0: tid });
      if (rc !== 0) throw new RecError(`H-RECRAWNR: act_tsk(${tid}) = ${rc}`);
      this.s.settle('H-RECRAWNR');
    }
    if (!this.waiting(tid)) throw new RecError(`H-RECRAWNR: REC_RAWNR (task ${tid}) is not waiting on its queue after its start`);
    this.ran.add('H-RECRAWNR');
    return (this.rawnr = { tid, queue });
  }
  // H-RECSOUND (the header): REC_MAIN and REC_SOUND started, at the first sound memo request
  sound_bring_up() {
    if (!this.started) this.bring_up();
    const lab = this.lab;
    for (const [entry, name] of REC_SOUND_TASKS) {
      const ids = [...lab.nk.tasks()].filter(([, [e]]) => e === entry).map(([t]) => t), tid = ids[0];
      if (ids.length !== 1) throw new RecError(`H-RECSOUND: ${name}'s entry ${h8(entry)} is the entry of ${ids.length} tasks (${ids.join(', ')})`);
      if (this.edit_tids.includes(tid)) { this.sound_tids.push(tid); continue; }   // H-RECEDIT started it (rawedit.mjs)
      lab.lt.allow.add(entry);
      const [rc] = lab.nk.svc('act_tsk', { d0: tid });
      if (rc !== 0) throw new RecError(`H-RECSOUND: act_tsk(${tid}) for ${name} = ${rc}`);
      this.s.settle(`H-RECSOUND ${name}`);
      if (!this.waiting(tid)) throw new RecError(`H-RECSOUND: ${name} (task ${tid}) is not waiting on its input after its start`);
      this.sound_tids.push(tid);
    }
    this.ran.add('H-RECSOUND');
    this.st.log.push(['rec', `H-RECSOUND: REC_MAIN and REC_SOUND (tasks ${this.sound_tids.join(', ')}) waiting`]);
  }
  text(a, n) { return String.fromCharCode(...this.lab.sim.read(a, n)).replace(/\0[\s\S]*$/, '').trimEnd(); }
  // Where the next picture goes (docs/hle-gaps/4.10.md 4.10.14): the card, or under the PC's shooting control what its
  // setting says, as JudgeSeqAtt reads both for the still request's RecordDevice. Read only with a PTP host installed
  // (to_host: hostRecord's facts), without which nothing can turn the control on. The mutant pcrec-card is a test's control
  destination() {
    const H = this.to_host, lab = this.lab;
    if (!H || lab.mutant === 'pcrec-card' || !H.control.values.includes(lab.get(H.control.id))) return CARD;
    const v = lab.get(H.setting), device = DEVICES[v];
    if (device === undefined) throw new RecError(`S-RECREQ: the PC control's destination, setting ${H.setting}, is ${v}: 0, 2 and 3 are read`);
    return device;
  }
  // the picture REC_FILE holds for the PC, or null
  get host() { return this.hosts[0] ?? null; }
  // The first picture whose bytes wait for the PC (image_native left it there), once REC_FILE has replied and both tasks
  // wait again, or REC_FILE has gone on to the picture behind it: {device, status, files}, else null. Asked at each step
  // (camapp.mjs host_run)
  host_done() {
    const p = this.host;
    if (!p?.run.reply || (this.hosts.length === 1 && !(this.waiting() && this.waiting(this.image.task.id)))) return null;
    this.hosts.shift();
    return p.finish();
  }
  // S-RECREQ: REC_FILE's reply at its handler's end, taken as the requester would take it, for the run whose shot its
  // packet names: more than one is awaited where pictures for the PC queue (docs/hle-gaps/4.10.md 4.10.16). In place
  // while a run is awaited
  reply_hook() {
    const { lab, R } = this, { sim } = lab, P = R.packet.fields, I = this.image, u32 = (p, f) => sim.u32(p + P[f]) >>> 0;
    if (this.awaited.length > 1) return;
    lab.hook(I.reply.fn, (h, r) => {
      // (a focus stack with too many frames left out: REC_IMAGE's own answer, no file)
      const lost = !!this.stack_run && disasm(r.mdr) === ruleOf(lab.image, 'stackRefusal reply', () => stackRefusal(lab.image, I.reply.fn));
      if (disasm(r.mdr) !== I.reply.from && !lost) throw new RecError(`S-RECREQ: REC's reply ${h8(I.reply.fn)} from ${where(r.mdr)}: only REC_FILE's (return ${h8(I.reply.from)}) is taken`);
      const p = r.a0 >>> 0, shot = u32(p, 'HandleTarget'), run = this.awaited.find((q) => q.shot === shot);
      if (!run) throw new RecError(`S-RECREQ: REC_FILE's reply for the shot ${shot}, of which none is awaited (${this.awaited.map((q) => q.shot).join(', ') || 'none'})`);
      this.awaited.splice(this.awaited.indexOf(run), 1);
      run.reply = { status: r.d0 & 0xFFFF, header: u32(p, 'HeaderSize'), addr: u32(p, 'BuffAddr1'), size: u32(p, 'BuffSize1'), aspect: sim.read(p + P.ImgAspect, 1)[0], free: sim.read(p + P.Free, 1)[0],
        ...(run.second && { addr2: sim.u32(p + run.second.addr) >>> 0, size2: sim.u32(p + run.second.size) >>> 0 }) };
      if (lost) run.lost = true;
      run.replied?.();
      if (!this.awaited.length) lab.hooks.delete(runtime(I.reply.fn));
      h.finish(r, { d0: 1 });
    }, 'S-RECREQ');
  }
  // a task waiting without a timeout (REC_FILE by default)
  waiting(t = this.R.task.id) {
    const lab = this.lab;
    return (lab.nk.state(t) & 0xF) === WAI && !lab.nk.timed_waiters().includes(t);
  }
  // the error logs since e0 without the card's own queries' (MODEL_INFO.card_fs.errlog): the movie time query is a poll of
  // another task, which a call of the lab's here may let run (E147's ISO bracket, X)
  logged(e0) { return this.lab.kernel.errors.slice(e0).filter(([c]) => !(MODEL_INFO.card_fs?.errlog ?? []).some(([own]) => own === c >>> 0)); }
  // H-SHOTALLOC: the picture's shot, allocated as the application's CapBuf_TakeBuff allocates it (api_rec's take-buffer
  // allocation natively: TAKE's own allocation by the settings' kind); its record by TAKE's own lookup. Returns {id,
  // record, flags, entry} (the entry's 32 bytes as the allocation left them), or null where no rule reads it
  // With S-TAKEPIC (camapp.mjs) the shot is the application's own, the one its take-picture request names (CapBuf_TakeBuff
  // allocated it natively): taken, not allocated, and marked app (its free is the application's)
  // On a body before the OM-1 only that shot is taken (old_shot): its record is the block S-EXIFPRM writes
  shot_alloc() {
    const app = this.shot || this.old_shot ? this.s.camapp?.takepic_shot?.() ?? null : null;
    const T = this.shot ?? (app !== null ? this.old_shot : null);
    if (!T) return null;
    const lab = this.lab, sim = lab.sim, e0 = lab.kernel.errors.length;
    if (app === null) this.ran.add('H-SHOTALLOC');
    const id = app ?? lab.call(T.alloc, null, null, null, 2000000).d0 & 0xFFFF;
    const logs = () => this.logged(e0).map(([c]) => h8(c)).join(' ') || 'none';
    if (id < 1 || id >= T.record.ids) throw new RecError(`H-SHOTALLOC: ${app !== null ? 'the take-picture request names' : `api_rec's take-buffer allocation ${h8(T.alloc)} gave`} the id ${id}, no shot of TAKE's table (its error logs: ${logs()})`);
    const entry = sim.read(T.record.table + T.record.entry * id, T.record.entry), flags = entry[0] | entry[1] << 8;
    if (app !== null && !(flags & SHOT_RECORD_FLAG)) throw new RecError(`S-TAKEPIC: the application's shot ${id} has the flags 0x${flags.toString(16)}, no record (flag ${SHOT_RECORD_FLAG})`);
    const record = lab.call(T.record.fn, { d0: id }, null, null, 2000000).a0 >>> 0;
    if (!record || this.logged(e0).length) throw new RecError(`H-SHOTALLOC: TAKE's lookup ${h8(T.record.fn)} gives the shot ${id} the record ${h8(record)} (error logs: ${logs()})`);
    return { id, record, flags, entry, ...(app !== null && { app: true }) };
  }
  // whether TAKE filled the shot id's record as a frame of an HDR merge (HDR1, HDR2; docs/hle-gaps/4.3.md 4.3.73): its
  // kind byte (+38764 on E143, the offset the white-balance step reads it at) is 11, which the shot-record fill writes
  // where the record's +38118 is neither 0 nor 3 (0x503bc713..0x503bc723); a bracketing series' frames have a still's 0
  // (X). Or of a High Res Shot on a tripod: 20 (X, 4.3.93). Returns the kind, 0 for another shot and where no rule reads
  // the record or the byte
  merge_frame(id) {
    const kind = this.shot_kind(id);
    return [KIND_MERGE, KIND_TRIPOD].includes(kind) ? kind : 0;
  }
  // the kind byte of the shot id's record itself (a Focus Stacking's frame: KIND_STACK, whose frames have files of their
  // own), 0 where no rule reads the record or the byte
  shot_kind(id) {
    if (!this.shot) return 0;
    const lab = this.lab, T = (this.kind_at ??= thumbGeometry(lab.sim));
    if (T.skip) return 0;
    const record = lab.call(this.shot.record.fn, { d0: id }, null, null, 2000000).a0 >>> 0;
    return record ? lab.sim.read(record + T.mode, 1)[0] : 0;
  }
  // the shot id's part in a multiple exposure as TAKE's fill left it in its record: {frames: the frames set (2 and more
  // with the mode on), auto: 1 with Auto Gain}, at the offsets REC's combine step reads (multiexp.mjs gainFields,
  // docs/hle-gaps/4.3.md 4.3.80); null where the mode is off or no rule reads the record
  multi_frame(id) {
    if (!this.shot) return null;
    const lab = this.lab, F = (this.multi_at ??= gainFields(lab.image));
    if (F.skip) return null;
    const record = lab.call(this.shot.record.fn, { d0: id }, null, null, 2000000).a0 >>> 0;
    const frames = record ? lab.sim.read(record + F.frames, 1)[0] : 0;
    return frames >= 2 ? { frames, auto: lab.sim.read(record + F.auto, 1)[0] } : null;
  }
  // whether the shot id holds Multiple Exposure's Overlay (setting 268; docs/hle-gaps/4.3.md 4.3.109, 4.8.md 4.8.60): a
  // record the play module filled for a RAW file, by the bit REC itself goes by (multiexp.mjs FROM_FILE)
  overlay_frame(id) {
    if (!this.shot) return false;
    const lab = this.lab, F = (this.sum_at ??= sumFields(lab.sim)), M = (this.multi_at ??= gainFields(lab.image));
    if (F.skip || M.skip) return false;
    const record = lab.call(this.shot.record.fn, { d0: id }, null, null, 2000000).a0 >>> 0;
    return record !== 0 && lab.sim.read(record + M.frames, 1)[0] >= 2 && (lab.sim.read(record + F.source, 1)[0] & FROM_FILE) !== 0;
  }
  // why the frame the play module decoded to the Bayer buffer at `address` is not a single picture's, null where it is:
  // the codec's newest run there had buffer rows of another length (a High Res Shot's .ORF, 4.3.103). A file that is not
  // compressed has no run
  other_frame(address) {
    const G = this.raw_geometry(), run = this.lab.sim.m.devices.cic?.log.findLast((r) => r.op === 'decode' && r.dst === address), columns = run ? run.blocks[0] * 2 * (run.depth === DEPTH14 ? PACK14 : PACK12).pixels : G.stride;
    return columns === G.stride ? null : `the RAW file's frame has rows of ${columns} pixels in its buffer, a single picture's ${G.stride}: a High Res Shot's file is not developed`;
  }
  // Overlay's frame as a source of multi_sum: the RAW file's, which the play module decoded into the shot's Bayer buffer;
  // its levels come with REC_PREPRO's step on the packet (multi_prepare)
  overlay_raw(id) { return { id, file: true, wb: null, black: null, white: null, address: bayerAt(this.lab, { id }, this.raw_geometry()).address }; }
  // the record's fields REC levels and adds by (multiexp.mjs sumFields)
  sum_fields() { return (this.sum_at ??= sumFields(this.lab.sim)); }
  // REC_PREPRO's step on the packet pk of a combination with an Overlay source (raws: multi_sum's), natively in that task's
  // place: the white balance of each source, a RAW file's from the file, and the clip level of each frame of the still
  // read-out (record +38520 = 29, 0x5054f801..0x5054f842, D: the shots, not the file's frame, which keeps the file's own,
  // the tag 0x0805 of its ImageProcessing block, D: the EXIF table's row 0x606274c4). Completes the file's levels in raws.
  // A file without a clip level, as one the lab wrote before it gave its stills their levels, has the full scale of 12
  // bits (A-RAWSCENE-1): REC would level its whole frame to black. The frame has nothing for unit 11 to correct
  multi_prepare(pk, raws, who) {
    const lab = this.lab, sim = lab.sim, F = this.sum_at, e0 = lab.kernel.errors.length, u16 = (a, n) => unpack(`<${n}H`, sim.read(a, 2 * n));
    this.with_saturation(F, () => lab.call(F.prepare, { a0: pk }, null, null, 50000000));
    const logs = this.logged(e0).map(([c]) => h8(c));
    for (const raw of raws) {
      const record = lab.call(this.shot.record.fn, { d0: raw.id }, null, null, 2000000).a0 >>> 0, wb = u16(record + F.gain, 4);
      if (!raw.file) {
        if (wb.join() !== raw.wb.join()) logs.push(`the shot ${raw.id}'s gains ${wb.join(' ')}, its frame made by ${raw.wb.join(' ')}`);
        continue;
      }
      const blacks = u16(record + F.black, 4), other = this.other_frame(raw.address);
      if (other) logs.push(other);
      let [white] = u16(record + F.clip, 1);
      if (!white) { sim.write(record + F.clip, pack('<H', white = RAW_MAX)); this.ran.add('A-RAWSCENE-1'); }
      if (wb.includes(0) || blacks.some((v) => v !== blacks[0]) || white * 4 <= blacks[0] || white > RAW_MAX) logs.push(`the RAW file's gains ${wb.join(' ')}, black levels ${blacks.join(' ')} and clip level ${white}`);
      sim.write(record + F.corrected, Uint8Array.of(1));
      Object.assign(raw, { wb, black: blacks[0] / 4, white });
    }
    if (logs.length) throw new RecError(`${who}: REC_PREPRO's step ${h8(F.prepare)} on it left ${logs.join('; ')} (docs/hle-gaps/4.8.md 4.8.60)`);
  }
  // REC_PREPRO's same step on the packet pk of the still made of a sum (Mode 4097, the target's record x, S-IMGDEV):
  // the record's frame count +7626 tells it that the frame is a sum, whose sources the combine step has brought to one
  // white balance, so with the camera's own it sets the four gains to 128, 1.0 (0x5054f116..0x5054f14f,
  // 0x5054f464..0x5054f48d, 0x5054f599..0x5054f5f5, D), and by a ratio with another setting. Without it the development
  // would apply the gains a second time. The black levels, which it takes from the sensor's own sums, stay the lab's
  // declared ones (record_levels)
  sum_prepare(pk, x, wb) {
    const lab = this.lab, sim = lab.sim, F = this.sum_fields(), no = (why) => { throw new RecError(`S-IMGDEV: a multiple exposure's sum: ${why} (docs/hle-gaps/4.3.md 4.3.126)`); };
    if (F.skip) no(F.skip);
    const e0 = lab.kernel.errors.length, black = sim.read(x + F.black, 8).slice();
    lab.call(F.prepare, { a0: pk }, null, null, 50000000);
    sim.write(x + F.black, black);
    const gains = unpack(`<${RECWB_BLOCK}H`, sim.read(x + F.gain, 2 * RECWB_BLOCK)), logs = this.logged(e0).map(([c]) => h8(c));
    if (logs.length || gains.slice(0, 4).includes(0)) no(`REC_PREPRO's step ${h8(F.prepare)} left the gains ${gains.slice(0, 4).join(' ')} (error logs: ${logs.join(' ') || 'none'})`);
    wb.gains = gains;
  }
  // A-RAWSCENE-1: fn run with the sensor driver's saturation table, the full scale where the driver has none
  with_saturation(F, fn) {
    const lab = this.lab, sim = lab.sim, none = sim.u32(F.saturation) === 0;
    if (none) sim.write(F.saturation, pack('<I', lab.alloc(new Uint8Array(new Uint16Array(SATURATION_STEPS).fill(RAW_MAX).buffer), 4)));
    fn();
    if (none) sim.write(F.saturation, new Uint8Array(4));
  }
  // the ART bracket's picture modes in the shot id's record (artbkt.mjs, docs/hle-gaps/4.3.md 4.3.80), none where the
  // bracket is off or no rule reads the record
  art_modes(id) {
    if (!this.shot || !this.image) return [];
    const lab = this.lab, F = (this.art_at ??= artList(lab.image));
    if (F.skip) return [];
    const record = lab.call(this.shot.record.fn, { d0: id }, null, null, 2000000).a0 >>> 0;
    return record ? artModes((a, n) => lab.sim.read(a, n), record + F.list, F) : [];
  }
  // S-RAWSCENE: the shot id as a multiple exposure's frame (docs/hle-gaps/4.3.md 4.3.89), at TAKE_MAIN's reply for it: its
  // record's gains from REC_PREPRO's white-balance step natively (H-RECWB over S-RAWTHUMB, as record() runs them for a
  // picture: REC_PREPRO does not run), the scene's frame [w, h, rows] in its Bayer buffer by them (rawscene.mjs,
  // A-RAWSCENE-1), and the fields the combine step reads which TAKE's fills left 0 (X): the sensor's black, the common one
  // (the four at +37912 on E143), the clip level by REC's own function (0x5054ee7a, which REC_PREPRO runs on
  // each source of a Mode 4098 request, 0x5054f7fc..0x5054f838) over the sensor driver's saturation table (multiexp.mjs
  // SUM_E143), which holds the full scale of 12 bits for the call where the driver has none. The flag that the frame is
  // cleaned already stays TAKE's 0, so REC has the noise reduction run over it before the sum (S-RAWNR). Returns {id, wb: the sites' gains, black, white: in the frame's 12-bit pixels, address}
  // noise: the photosites' (scene.mjs rawView: the frame is then drawn without), or null; so for tripod_raw and nd_sum
  multi_raw(id, frame, noise = null) {
    const no = (why) => { throw new RecError(`S-RAWSCENE: the shot ${id}, a frame of a multiple exposure: ${why}: its Bayer frame is not made, and REC has nothing to add (docs/hle-gaps/4.3.md 4.3.89)`); };
    const { shot, G, wb, black, white } = this.raw_levels(id, no);
    const raw = rawFrame(this.lab, shot, G, sceneRaw(frame, G, { black, white, wb }, noise), this.lab.sim.m.devices.bus);
    if (raw.outside) no(`its Bayer buffer ${h8(raw.address)} lies outside the lab's DRAM and the board's raw_bank`);
    for (const n of ['S-RAWSCENE', 'A-RAWSCENE-1', 'A-RAWFRAME-1']) this.ran.add(n);
    return { id, wb, black, white, address: raw.address };
  }
  // the levels of the shot id's Bayer frame, for multi_raw and nd_frame: the white-balance step (series: SERIES_WB's),
  // the black levels and the clip level in its record. no(why) throws
  raw_levels(id, no, series = null, full = null) {
    const lab = this.lab, sim = lab.sim;
    if (!this.started) this.bring_up();
    const G = this.raw_geometry(), F = (this.sum_at ??= sumFields(sim)), W = this.wb_geometry();
    if (!G) no(this.raw_skip);
    if (F.skip) no(F.skip);
    if (!W) no(this.wb_skip ?? 'its white balance is off (OM_EMU_REC_WB=off)');
    if (F.gain !== W.gains) no(`the combine step reads the gains at +${F.gain}, the white-balance step writes them at +${W.gains}`);
    const record = lab.call(this.shot.record.fn, { d0: id }, null, null, 2000000).a0 >>> 0, shot = { id, record };
    const thumb = rawThumb(lab, shot, G, W.thumb);
    for (const n of ['S-RAWTHUMB', 'A-RAWTHUMB-1']) this.ran.add(n);
    const wb = (series ? this.wb_step(shot, series.mode, A(series.exec), thumb.address) : this.wb_step(shot)).gains.slice(0, 4);
    return { shot, G, F, record, wb, ...this.record_levels(record, F, no, full) };
  }
  // the levels REC_PREPRO's end leaves in a record behind the white-balance step, {black, white} in the frame's 12-bit
  // pixels: the four black levels, which TAKE's fill takes from the sensor's own sums (0x503bd6eb..0x503bd6f5, D) and
  // the lab declares, then the clip level by REC's function, which it runs for a still too (0x5054f8b7, E146 0x5052decf,
  // E147 0x5053d0dd, D)
  record_levels(record, F, no, full = null) {
    const lab = this.lab, sim = lab.sim, e0 = lab.kernel.errors.length, black = COMMON_BLACK / 4;
    sim.write(record + F.black, pack('<HHHH', COMMON_BLACK, COMMON_BLACK, COMMON_BLACK, COMMON_BLACK));
    const none = sim.u32(F.saturation) === 0;                                          // A-RAWSCENE-1: no calibration, full scale
    if (none && full !== null) return { black, white: full };
    this.with_saturation(F, () => lab.call(F.level, { a0: record }, null, null, 2000000));
    const c = sim.read(record + F.clip, 2), white = c[0] | c[1] << 8;
    if (this.logged(e0).length || white <= black || white > 4095) no(`its clip level by ${h8(F.level)} is ${white} (error logs: ${this.logged(e0).map(([x]) => h8(x)).join(' ') || 'none'})`);
    return { black, white };
  }
  // S-ORFSCENE (docs/hle-gaps/4.3.md 4.3.114): the still being recorded has a RAW file, so its Bayer buffer gets the scene
  // of its capture in the pattern's place: the whole sensor's, drawn at half its resolution each way (hiresscene.mjs, at
  // the unmoved place; a quarter of the full drawing's time; S-IMGDEV's, whole: a scene that moves at half), each site with
  // its own noise, by the gains the white-balance step left in its record and the levels above, which the file's header
  // then names too. The Digital Tele-converter's window has no part in it: it is the development's (I). Returns the levels
  // {black, white, wb}; null where the capture had no live view, or without H-RECWB: the pattern stays
  orf_scene(shot, wb, scale = this.s.rec_wb_develop?.() ? undefined : 2) {
    const view = this.s.camapp?.raw_view() ?? null;
    if (!view || view.picture || !wb) return null;
    const no = (why) => { throw new RecError(`S-ORFSCENE: the shot ${shot.id}: ${why}: its RAW frame is not made (docs/hle-gaps/4.3.md 4.3.114)`); };
    const G = this.raw, F = (this.sum_at ??= sumFields(this.lab.sim));
    if (F.skip) no(F.skip);
    if (F.gain !== this.wb.gains) no(`the combine step reads the gains at +${F.gain}, the white-balance step writes them at +${this.wb.gains}`);
    const levels = { wb: wb.gains.slice(0, 4), ...this.record_levels(shot.record, F, no) }, bare = rawView({ ...view, window: null });
    rawFrame(this.lab, shot, G, this.sensor_frame(bare.view, G, levels, [0, 0], bare.noise, scale), this.lab.sim.m.devices.bus);
    this.ran.add('A-RAWSCENE-1');
    return levels;
  }
  // a view's packed Bayer frame at the sensor's size, the sensor at the stage's place `shift`, drawn at 1 / scale of its
  // resolution (hiresscene.mjs; by default whole, a scene that moves at half)
  sensor_frame(view, G, levels, shift, noise, scale, wh = this.picture_size()) {
    const { qw, qh } = placeOf(G, ...wh), high = 2 * qh, src = this.s.lv_frame();
    return (this.sensor_light ??= new ShiftedFrames()).frame(view, { full: Math.max(2 * qw, 2 * Math.round(high * src[0] / src[1] / 2)), high }, G, levels, shift, noise, scale);
  }
  // the shot id's white balance under its scene's light, before its picture is drawn (scenelight.mjs): the view keeps the
  // gains the step finds, and REC's own run of the step finds them again (its cache by the shot's key)
  light_wb(id, view) {
    const record = this.light_know(id, view);
    if (record === null) return;
    const G = this.raw_geometry(), { thumb } = this.wb_geometry(), shot = { id, record };
    rawThumb(this.lab, shot, G, thumb);
    this.wb_step(shot);
  }
  // the view known as the shot's (light_wb; a Live ND's first frame, whose step raw_levels runs): its record, null
  // where its scene has no light. view null: the shot's step runs as without one (scenelight.mjs know)
  light_know(id, view) {
    const light = this.s.scene_light;
    if (!light || light.old) return null;
    if (!this.started) this.bring_up();
    const record = this.lab.call(this.shot.record.fn, { d0: id }, null, null, 2000000).a0 >>> 0;
    return light.know(record, view) ? record : null;
  }
  // the stand-ins of a thumbnail SceneLight filled: of the scene's light, or without a scene S-RAWTHUMB's
  light_ran(one, lit) {
    if (one) this.ran.add('H-IMGPRECON');
    if (!lit) { this.ran.add('S-RAWTHUMB'); this.ran.add('A-RAWTHUMB-1'); return; }
    this.ran.add('S-SCENEWB'); this.ran.add('A-SCENELIGHT-1'); this.ran.add('A-SCENELIGHT-2');
  }
  // S-NDSUM (docs/hle-gaps/4.3.md 4.3.100): the shot id as a frame of Live ND, before TAKE_MAIN hands it to ISEQ_MAIN,
  // which takes its black levels then. first: the series' first frame, null for it. TAKE_MAIN asks REC for the white
  // balance of that one alone (REC_EXEC_MAIN 19, Mode 8200, S-TAKEREQ), and CPU 2's step for it (SERIES_WB) hands the gains
  // to ISEQ_MAIN, which divides by them; the lab runs that step here (raw_levels). A further frame's record gets the first
  // one's levels. Returns {id, address, high: its Bayer buffer's, which may lie outside the lab's DRAM and is not written,
  // wb, black, white}
  // of: whose frame it is (take.mjs LIVE_ND, LIVE_GND: S-GNDSUM's, 4.3.106)
  nd_frame(id, first, of) {
    const no = (why) => { throw new RecError(`${of.sum}: the shot ${id}, a frame of ${of.name}: ${why}: the frames have no levels to be added by (${of.where})`); };
    const { wb, black, white } = first ?? this.raw_levels(id, no, SERIES_WB), G = this.raw_geometry(), F = this.sum_at, lab = this.lab;
    if (first) {
      const record = lab.call(this.shot.record.fn, { d0: id }, null, null, 2000000).a0 >>> 0;
      lab.sim.write(record + F.black, pack('<HHHH', COMMON_BLACK, COMMON_BLACK, COMMON_BLACK, COMMON_BLACK));
      lab.sim.write(record + F.clip, pack('<H', white));
    }
    this.wide ??= ruleOf(lab.image, 'mmAddr64', () => mmAddr64(lab.image)) ?? {};
    if (this.wide.addr64 && (this.wide.bayer !== G.bayer || this.wide.mm_addr !== G.mm_addr)) no(`MM's 64-bit lookup ${h8(this.wide.addr64)} goes with the lookups ${h8(this.wide.bayer)} and ${h8(this.wide.mm_addr)}, not ${h8(G.bayer)} and ${h8(G.mm_addr)}`);
    const { address, high } = bayerAt(lab, { id }, G, this.wide.addr64 ?? null);
    return { id, address, high, wb, black, white };
  }
  // S-NDSUM's output: the target's packed Bayer frame of the job (dspeng.mjs ndWindow's), the mean of its frames by the
  // window's black and clip levels (docs/hle-gaps/4.3.md 4.3.119); frames
  // nd_frame's, picture(k) the k-th's picture, or picture null for dark frames, whose mean is the black level (4.3.108);
  // hot: {seconds, iso} of a frame where the scene has hot pixels (A-HOTPIX-1), whose mean is a frame's own
  nd_sum(job, frames, picture, noise = null, hot = null) {
    const G = this.raw_geometry(), { wb, black, white } = frames[0], no = (why) => { throw new RecError(`S-NDSUM: DSP job 9: ${why} (docs/hle-gaps/4.3.md 4.3.100)`); };
    const unknown = job.frames.filter((f, k) => f.address !== frames[k]?.address || f.high !== frames[k].high);
    const list = (v) => v.map((f) => (f.high ? `${h8(f.high)}:` : '') + h8(f.address)).join(', ');
    if (unknown.length || job.count !== frames.length) no(`it sums ${job.count} frames at ${list(job.frames)}, the lab took ${frames.length} at ${list(frames)}`);
    if (job.line !== G.stride / 10 * 16 || job.width !== G.width || job.height !== G.height || job.target.black.some((v) => v !== (black << 16 | black))) no(`its frames are ${job.width} x ${job.height}, a line ${job.line} bytes, the black level ${job.target.black.map(h8).join(' ')}: not ${G.width} x ${G.height}, ${G.stride / 10 * 16} and ${black}`);
    const levels = { black, white, wb }, n = frames.length, by = { blacks: job.frames.map((f) => siteWords(f.black)), clips: siteWords(job.clip), target: siteWords(job.target.black) };
    const out = addHot(picture ? meanRaw(n, picture, G, levels, noise, by) : blackRaw(G, levels, noise, n, meanBlack(n, levels, by)), G, hot);
    if (hot) this.ran.add('A-HOTPIX-1');
    for (const n of ['S-NDSUM', 'A-NDSUM-1', 'A-RAWSCENE-1', 'A-RAWFRAME-1']) this.ran.add(n);
    return out;
  }
  // one frame of the series as the sensor's capture leaves it, packed (H-DSPMODEL, dspmodel.mjs): the scene's, or without a
  // picture a dark one
  nd_raw({ wb, black, white }, picture, noise, hot) {
    const G = this.raw_geometry(), levels = { black, white, wb };
    return addHot(picture ? sceneRaw(picture, G, levels, noise) : blackRaw(G, levels, noise), G, hot);
  }
  // --dsp model: the program of the DSP's job runs (dspmodel.mjs), for a picture the card keeps after the session
  dsp_ran() {
    for (const n of ['H-DSPMODEL', 'A-NDSP-1', 'A-NDSPDMA-1']) this.ran.add(n);
  }
  // S-GNDSUM's output, which the library's noise reduction then takes twice (S-RAWNR; docs/hle-gaps/4.3.md 4.3.106): the
  // composed Bayer frame of job 19 (gndsum.mjs compWindow's), the sum
  // of its frames behind the filter; frames, picture(k), noise and hot as nd_sum's: each frame has the hot pixels' light, so
  // the sum has it as many times, by the filter's gain at the site
  gnd_sum(job, frames, picture, noise = null, hot = null) {
    const G = this.raw_geometry(), { wb, black, white } = frames[0], no = (why) => { throw new RecError(`S-GNDSUM: DSP job ${GND_COMP}: ${why} (docs/hle-gaps/4.3.md 4.3.106)`); };
    const at = (v) => v.map((f) => h8(f.address)).join(', ');
    if (job.count !== frames.length || frames.some((f, k) => f.high || f.address !== job.frames[k].address)) no(`it composes ${job.count} frames at ${at(job.frames)}, the lab took ${frames.length} at ${at(frames)}`);
    if (job.pitch !== G.stride || job.width !== G.width || job.rows[1] !== G.height || job.black !== 4 * black) no(`its frames are ${job.width} x ${job.rows[1]} at the pitch ${job.pitch}, the target's black level ${job.black}: not ${G.width} x ${G.height}, ${G.stride} and ${4 * black}`);
    const g = filterGain(job.filter), n = frames.length, out = addHot(gainedRaw(n, picture, G, { black, white, wb }, g, noise,
      { blacks: job.frames.map((f) => f.black), clips: job.clip, target: new Array(4).fill(job.black) }), G, hot, (x, y) => n * g(x, y));
    if (hot) this.ran.add('A-HOTPIX-1');
    this.gnd_noise0 = this.lab.sim.m.devices.imgpro11?.noise_runs ?? 0;              // (its passes named as each ends: gnd_cleaned)
    for (const n of ['S-GNDSUM', 'A-GNDSUM-1', 'A-RAWSCENE-1', 'A-RAWFRAME-1']) this.ran.add(n);
    return out;
  }
  // a pass of the noise reduction over that frame has ended (dspeng.mjs gnd_hooks)
  gnd_cleaned() { this.noise_ran(this.gnd_noise0); }
  // the picture of the shot id's Bayer buffer, which the job wrote (address its target; null: the image library did,
  // the exposure less its dark frame), by the frames' levels
  nd_picture(id, address, { wb, black, white }, of) {
    const G = this.raw_geometry(), raw = rawFrame(this.lab, { id }, G, null, this.lab.sim.m.devices.bus), at = raw.address;
    if (address !== null && at !== address) throw new RecError(`${of.sum}: the picture's shot ${id} has its Bayer buffer at ${h8(at)}, the DSP wrote ${h8(address)} (${of.where})`);
    return rawPicture(this.raw_bytes(raw), G, this.picture_size(), { black, white, wb });
  }
  // the bytes of a Bayer frame rawFrame gave, over the bus where its block goes past the CPU's view of the DRAM
  raw_bytes({ address, size, bus, outside }) {
    if (!bus && !outside) return this.lab.sim.read(address, size);
    if (outside) throw new RecError(`the Bayer buffer ${h8(address)} lies outside the lab's DRAM and the board's raw_bank`);
    const out = new Uint8Array(size);
    this.lab.sim.m.devices.bus.read(address, out, 0, size);
    return out;
  }
  // S-LIVECOMP ran: a merge of the DSP's was given (camapp.mjs takepic_live_merged)
  live_merged() {
    for (const n of ['S-LIVECOMP', 'A-LIVECOMP-2']) this.ran.add(n);
  }
  // S-LIVEEXP (docs/hle-gaps/4.3.md 4.3.107; camapp.mjs takepic_live_*): LIVE TIME's and LIVE COMP's Bayer frames. The levels
  // of the exposure's frames, at its start: {wb, black, white, size: the picture's}. TAKE fills the shot's record later
  // than it copies LIVE TIME's first readout, so the clip level is not REC's for the sensitivity but the full scale, which
  // A-RAWSCENE-1 gives at every sensitivity
  live_levels(id) {
    const no = (why) => { throw new RecError(`S-LIVEEXP: the shot ${id}, a live exposure: ${why}: its frames have no levels (docs/hle-gaps/4.3.md 4.3.107)`); };
    this.light_know(id, null);                                                     // (before TAKE's fills the step leaves gains of 1: no colour)
    const { wb, black, white } = this.raw_levels(id, no, null, RAW_MAX);
    return { wb, black, white, size: this.picture_size() };
  }
  // the picture [w, h, rows] in the frame buffer of the Bayer handle, with no call of the firmware (TAKE_MAIN runs); noise: its
  // sites' (rawscene.mjs sceneRaw). Returns the buffer's address
  live_fill(handle, frame, levels, noise = null) {
    const G = this.raw_geometry(), sim = this.lab.sim, bus = sim.m.devices.bus, address = handleAddress(sim, handle, G), raw = sceneRaw(frame, G, levels, noise), parts = viewParts(address, raw.length);
    if (!parts.every(([a, n]) => bus.span(a, n))) throw new RecError(`S-LIVEEXP: the frame buffer 0x${handle.toString(16)} at ${h8(address)} is not in the bus's memory`);
    for (const [a, n, at] of parts) bus.write(a, raw, at, n);
    for (const n of ['S-LIVEEXP', 'A-LIVEEXP-1', 'A-RAWSCENE-1', 'A-RAWFRAME-1']) this.ran.add(n);
    return address;
  }
  // the picture of the shot id's Bayer buffer as TAKE_MAIN left it, by the frames' levels
  live_picture(id, levels) {
    const G = this.raw_geometry(), bus = this.lab.sim.m.devices.bus, { address } = bayerAt(this.lab, { id }, G), raw = new Uint8Array(G.stride / 10 * 16 * G.height);
    for (const [a, n, at] of viewParts(address, raw.length)) { const b = new Uint8Array(n); bus.read(a, b); raw.set(b, at); }
    return rawPicture(raw, G, levels.size, levels);
  }
  // A still with the scene's hot pixels (A-HOTPIX-1; docs/hle-gaps/4.3.md 4.3.108) or a dark frame below ISO 200
  // (4.3.120): the scene's frame [w, h, rows] as the shot id's Bayer frame (S-RAWSCENE's way) with what the exposure
  // hot = {seconds, iso} left in it, or null for no hot pixels, in the shot's
  // own buffer. dark: TAKE's lookups {light, dark} of the shot's two others for a shot with a dark frame: the exposure
  // goes into the one and the dark frame, the black level with the same hot pixels, into the other, for the image
  // library to take it off into the shot's own. That is before TAKE's fills of the record, so by levels with no white
  // balance. noise: the sites' (rawscene.mjs sceneRaw); the dark frame has its own
  still_raw(id, frame, hot, noise, dark = null) {
    const { shot, G, ...levels } = dark ? { shot: { id }, G: this.raw_geometry(), black: COMMON_BLACK / 4, white: RAW_MAX, wb: [1, 1, 1, 1].map((k) => k * WB_ONE) } : this.raw_levels(id, this.still_no(id));
    if (!G) this.still_no(id)(this.raw_skip);
    this.still_put(id, G, addHot(sceneRaw(frame, G, levels, noise && { ...noise, balanced: !!dark }), G, hot), dark?.light);
    if (dark) this.still_put(id, G, addHot(blackRaw(G, levels, noise && { iso: noise.iso, seed: noise.seed + 0.5, balanced: true }), G, hot), dark.dark);
    for (const n of ['S-RAWSCENE', 'A-RAWSCENE-1', 'A-RAWFRAME-1', ...(hot ? ['A-HOTPIX-1'] : [])]) this.ran.add(n);
    return levels;
  }
  // whether raw_levels has what it reads a still's levels by (not with OM_EMU_REC_WB=off, nor on a body without the forms)
  still_ready() {
    const G = this.raw_geometry(), W = this.wb_geometry(), F = (this.sum_at ??= sumFields(this.lab.sim));
    return !!G && !!W && !F.skip && F.gain === W.gains;
  }
  still_no(id) { return (why) => { throw new RecError(`S-RAWSCENE: the shot ${id}, a still with hot pixels or a dark frame: ${why}: its Bayer frame is not made (docs/hle-gaps/4.3.md 4.3.108, 4.3.120)`); }; }
  // the frame in the buffer TAKE's lookup `bayer` gives for the shot, by default its own
  still_put(id, G, data, bayer = G.bayer) {
    const raw = rawFrame(this.lab, { id }, { ...G, bayer }, data, this.lab.sim.m.devices.bus);
    if (raw.outside) this.still_no(id)(`its Bayer buffer ${h8(raw.address)} lies outside the lab's DRAM and the board's raw_bank`);
    return raw;
  }
  // the picture of that frame in the shot id's own buffer, once TAKE has filled the record. taken: the levels the
  // library took the dark frame off by: the frame is then brought to the record's, which REC and a RAW file read it by
  still_picture(id, taken = null) {
    const { G, black, white, wb } = this.raw_levels(id, this.still_no(id)), levels = { black, white, wb };
    if (taken) this.still_put(id, G, levelled(this.raw_bytes(this.still_put(id, G, null)), G, taken, levels));
    return this.nd_picture(id, null, levels);
  }
  // REC's combination of a multiple exposure's frames natively (docs/hle-gaps/4.3.md 4.3.89): the request w (REC_EXEC_MAIN 16,
  // Mode 4098) to the target shot id, over the frames multi_raw filled (raws its results). REC_MAIN's own function builds
  // REC's packet from it with the message handed over at its receive (S-RECREQ; fact 'rec_request'), the packet goes to
  // REC_IMAGE's queue as REC_PREPRO posts one, and REC_IMAGE's task runs the combine step 0x5054ccb5 to its reply, which is
  // taken: first the noise reduction of each frame, on unit 11 (S-RAWNR), into a buffer of MM's; the levelled frames and
  // their sum are the pipeline block's (src/dev/imgraw.mjs, A-IMGRAW-1). S-SUMSTAT: the
  // two steps after the sum (0x5053c999, 0x5053ced5: the thumbnail and the display's statistics of the sum) return at once,
  // as the units they start are not modelled for a Bayer frame. Returns the sum's picture [w, h, rows] at the size the lab
  // records (rawscene.mjs rawPicture), its white the least of the frames' clip levels, as the step's end keeps it (0x5054d3d0)
  // While REC_FILE holds a picture for the PC it is refused: REC has no record of the target shot then (its error log
  // 0x25000402, X on E143 and E146; why is ?), and the reply taken here is the one the held picture waits for (reply_hook)
  multi_sum(w, id, raws) {
    const bare = raws.findIndex((raw) => !raw);
    if (bare >= 0) throw new RecError(`REC's combination of ${raws.length} frames in the shot ${id}: its frame ${bare + 1} has no Bayer frame in the lab, as a shot with an ART bracket in its record has none: the camera's menu switches Multiple Exposure off when the ART bracket is switched on, and the bracket off when Multiple Exposure is (docs/hle-gaps/4.3.md 4.3.109), so no picture is written`);
    if (this.hosts.length) throw new RecError(`REC's combination of ${raws.length} frames in the shot ${id} while REC_FILE holds ${this.hosts.length} for the PC: not read (docs/hle-gaps/4.10.md 4.10.16)`);
    const lab = this.lab, sim = lab.sim, R = this.R, I = this.image, P = R.packet.fields, F = this.sum_at, G = this.raw_geometry(), Q = fact('rec_request', REC_REQUEST_E143), who = `REC's combination of ${raws.length} frames in the shot ${id}`;
    const pk = lab.alloc(new Uint8Array(R.packet.size), 4), alive = lab.alloc(pack('<I', 1), 4), pipe = sim.m.devices.imgpipe, n0 = pipe.raw_runs, e0 = lab.kernel.errors.length;
    const u32 = (a) => sim.u32(a >>> 0) >>> 0, hooked = [], noise0 = sim.m.devices.imgpro11?.noise_runs ?? 0;
    if (sim.m.devices.imgpro11) openWindow(lab);
    const hook = (a, fn, name) => { lab.hook(a, fn, name); hooked.push(a); };
    const run = { given: 0, reply: null, task: null, stats: 0 };
    try {
      hook(Q.receive, (h, q) => {
        if (disasm(q.mdr) !== Q.back) { lab.passthrough(q); return; }
        run.given += 1;
        sim.write(q.a0 >>> 0, pack('<IIII', ...w.map((v) => v >>> 0)));
        h.finish(q, { d0: 0 });
      }, 'S-RECREQ');
      const built = lab.call(Q.build, { d0: 0, a0: pk }, null, null, 2000000).d0 | 0;
      if (built !== 1 || run.given !== 1 || u32(pk + P.HandleTarget) !== raws[0].id || this.logged(e0).length) throw new RecError(`S-RECREQ: REC_MAIN's ${h8(Q.build)} for ${who}: the result ${built}, ${run.given} receives, HandleTarget ${u32(pk + P.HandleTarget)}, want the first frame's shot ${raws[0].id}`);
      sim.write(pk + I.alive, pack('<I', alive));
      if (raws.some((raw) => raw.file)) this.multi_prepare(pk, raws, who);
      for (const a of [F.thumb, F.stats]) hook(a, (h, r) => { run.stats += 1; this.ran.add('S-SUMSTAT'); h.finish(r, { d0: 0 }); }, 'S-SUMSTAT');
      hook(I.reply.fn, (h, r) => {
        if (run.reply !== null) throw new RecError(`S-RECREQ: a second reply for ${who}, from ${where(r.mdr)}`);
        run.reply = r.d0 & 0xFFFF; run.task = lab.lt.current() === lab.nk.tcb(I.task.id);
        h.finish(r, { d0: 1 });
      }, 'S-RECREQ');
      const q = sim.read(I.task.queue, 2), posted = lab.call(R.packet.post, { a0: pk, d0: q[0] | q[1] << 8 }, null, null, 2000000).d0;
      this.ran.add('S-RECREQ');
      if (posted !== 1) throw new RecError(`S-RECREQ: the post ${h8(R.packet.post)} of ${who} returned ${posted | 0}`);
      for (const t0 = lab.lab_time(); ;) {
        this.s.settle(who);
        if (run.reply !== null && this.waiting(I.task.id)) break;
        if (lab.lab_time() - t0 > LIMIT_MS * 1e6) throw new RecError(`${who}: no reply from REC_IMAGE after ${LIMIT_MS} ms of lab time (its state 0x${lab.nk.state(I.task.id).toString(16)}, ${pipe.raw_runs - n0} raw programs run)`);
        lab.elapse(SLICE_MS, who);
      }
    } finally { for (const a of hooked) lab.hooks.delete(runtime(a)); }
    const runs = pipe.raw_runs - n0, sums = pipe.log.filter((x) => x.raw).slice(-runs).filter((x) => x.kind === 11), logs = this.logged(e0).map(([c]) => h8(c));
    if (run.reply !== 0 || !run.task || logs.length) throw new RecError(`${who}: REC_IMAGE replied 0x${run.reply.toString(16)} (error logs: ${logs.join(' ') || 'none'})`);
    // the target's buffer, which the last sum wrote (one frame alone is a copy of it, not levelled)
    const sum = rawFrame(lab, { id }, G, null, sim.m.devices.bus), at = sum.address, one = raws.length === 1;
    if (runs < 0 || (!one && (sums.length !== raws.length - 1 || sums.at(-1).dst !== at))) throw new RecError(`${who}: ${sums.length} sums, the last at ${h8(sums.at(-1)?.dst ?? 0)}, want ${raws.length - 1} into its Bayer buffer ${h8(at)}`);
    this.sums = (this.sums ?? 0) + 1;
    this.noise_ran(noise0);
    this.last_sum = { id, address: at, runs: pipe.log.filter((x) => x.raw).slice(-runs), wb: raws.map((x) => x.wb), stats: run.stats, noise: this.noise_log(noise0) };
    return rawPicture(this.raw_bytes(sum), G, this.picture_size(), { black: COMMON_BLACK / 4, white: Math.min(...raws.map((x) => x.white)), wb: one ? raws[0].wb : [WB_ONE, WB_ONE, WB_ONE, WB_ONE] });
  }
  // S-RAWSCENE: the shot id as a frame of a High Res Shot on a tripod (docs/hle-gaps/4.3.md 4.3.97), at TAKE_MAIN's reply for
  // it, as multi_raw has it but for what only the combine step reads: the gains by rec_precon_wb_exec with the Mode REC is
  // asked with, the four black levels, which kind 6 gives the DSP (0x504a63cd, D), and the scene of the capture's view
  // (null: black) over the full scale, with the sites' noise, at the sensor's resolution and moved as the body IS moves
  // the sensor for the shot's `index`-th frame, 0 to 7 (hiresscene.mjs, A-HIRESCOMP-3). From the fifth on the frame's
  // block lies past the CPU's view of the DRAM, in the board's raw_bank: the DSP reads it by its bus address. Returns
  // {id, index, wb, black, white, address, size}
  tripod_raw(id, view, index, noise = null) {
    const lab = this.lab, sim = lab.sim, no = (why) => { throw new RecError(`S-RAWSCENE: the shot ${id}, a frame of a High Res Shot: ${why}: its Bayer frame is not made, and REC has nothing to compose (docs/hle-gaps/4.3.md 4.3.97)`); };
    if (!this.started) this.bring_up();
    const G = this.raw_geometry(), F = (this.sum_at ??= sumFields(sim)), W = this.wb_geometry();
    if (!G) no(this.raw_skip);
    if (F.skip) no(F.skip);
    if (!W) no(this.wb_skip ?? 'its white balance is off (OM_EMU_REC_WB=off)');
    const shot = { id, record: lab.call(this.shot.record.fn, { d0: id }, null, null, 2000000).a0 >>> 0 };
    rawThumb(lab, shot, G, W.thumb);
    for (const n of ['S-RAWTHUMB', 'A-RAWTHUMB-1']) this.ran.add(n);
    const wb = this.wb_step(shot, MERGE_MODE).gains.slice(0, 4), black = COMMON_BLACK / 4, white = RAW_MAX;
    sim.write(shot.record + F.black, pack('<HHHH', COMMON_BLACK, COMMON_BLACK, COMMON_BLACK, COMMON_BLACK));
    const shift = this.tripod_shifts()?.[index];
    if (!shift) no(this.stage_shifts ? `the place of the frame ${index} of its series` : 'no rule finds how the body IS moves the sensor (facts-system.mjs stageShifts)');
    if (index === 0) this.sensor_light?.drop();                                    // (a series before that was not finished)
    const bytes = view && !view.picture ? this.sensor_frame(view, G, { black, white, wb }, shift, noise && { ...noise, seed: noise.seed + index / JOB8.frames })
      : sceneRaw(this.s.black_frame(this.picture_size()), G, { black, white, wb });
    if (index === JOB8.frames - 1) this.sensor_light?.drop();
    const raw = rawFrame(lab, shot, G, bytes, sim.m.devices.bus);
    if (raw.outside) no(`its Bayer buffer ${h8(raw.address)} lies outside the lab's DRAM and the board's raw_bank`);
    for (const n of ['S-RAWSCENE', 'A-RAWSCENE-1', 'A-RAWFRAME-1', 'A-HIRESCOMP-3']) this.ran.add(n);
    return { id, index, wb, black, white, address: raw.address, size: raw.size };
  }
  // the stage's places for the eight frames, or null; the mutant hires-noshift (a test's control): it does not move
  tripod_shifts() {
    if (this.stage_shifts === undefined) this.stage_shifts = ruleOf(this.lab.image, 'stageShifts', () => stageShifts(this.lab.image) ?? null);
    return this.s.opts.mutant === 'hires-noshift' ? this.stage_shifts?.map(() => [0, 0]) : this.stage_shifts;
  }
  // Whether the lab records a High Res Shot's file of these raws (tripod_raw's): null, or why not
  tripod_no(raws) {
    if (raws.length !== JOB8.frames || raws.some((r) => !r)) return `${raws.filter(Boolean).length} of its ${JOB8.frames} frames have a Bayer frame`;
    if (raws.some((r, k) => r.index !== k)) return `its frames are in the order ${raws.map((r) => r.index).join(', ')}, not that of the captures`;
    if (!this.image) return 'REC_IMAGE does not run natively';
    if (this.job8 === undefined) this.job8 = ruleOf(this.lab.image, 'dspJob8', () => dspJob8(this.lab.image)) ?? null;
    this.pass_read();
    if (this.flushes_read() === null) return 'no rule finds the functions that move the bus window';
    if (!this.s.cpu1?.dsp?.unit) return 'the DSP service does not run (CPU 1 is not native, or the board has no image engine)';
    return this.job8 === null ? 'no rule finds DSP job 8' : null;
  }
  // the library's noise reduction, which REC has run over a High Res Shot's composed frame where its request is the longer
  // one (E146, E147); null on E143, which has the function and asks for it for Multiple Exposure alone
  pass_read() {
    if (this.job8_pass === undefined) { const N = ruleOf(this.lab.image, 'rawNoise', () => rawNoise(this.lab.image)); this.job8_pass = N?.bytes === COMPOSED_REQUEST ? N.at : null; }
    return this.job8_pass;
  }
  // the stand-ins of unit 11's runs by itself since `from`, its count (src/dev/imgpro11.mjs noise_runs)
  noise_ran(from) {
    if ((this.lab.sim.m.devices.imgpro11?.noise_runs ?? 0) <= from) return;
    for (const n of ['S-RAWNR', 'A-RAWNR-1', 'S-IMGPRO11', 'A-IMGPRO11-1', 'H-WINDOW']) this.ran.add(n);
    if (this.noise_log(from).some((q) => q.pass)) this.ran.add('A-RAWNR-2');
  }
  // those runs, the newest of them (rawnr.mjs noiseRun's records)
  noise_log(from) {
    const unit = this.lab.sim.m.devices.imgpro11, n = (unit?.noise_runs ?? 0) - from;
    return n > 0 ? unit.log.filter((q) => q.noise).slice(-n).map((q) => q.noise) : [];
  }
  // where REC flushes the cache as it moves the bus window (facts-system.mjs windowFlushes), null where no rule finds it
  flushes_read() { return this.window_flushes === undefined ? (this.window_flushes = ruleOf(this.lab.image, 'windowFlushes', () => windowFlushes(this.lab.image)) ?? null) : this.window_flushes; }
  // S-HIRESCOMP (hirescomp.mjs; docs/hle-gaps/4.3.md 4.3.97) for the packet S-RECREQ posts for raws' shots: DSP job 8 in
  // Live ND's form (dspeng.mjs job): the DSP driver's function of it, asked by the image library's kind 6 in REC_IMAGE's
  // task, runs and the DSP service with it, its record is checked at the entry, and the engine's run writes the composed
  // frame (A-HIRESCOMP-1); the service then calls the job's completion with the status. How long the camera's DSP takes is
  // not known (A-DSPENG-1; its driver allows 4 s). Where REC has the noise reduction run over the composed frame (E146,
  // E147), composed_pass watches it (S-RAWNR). Returns {hooked: the hooks' addresses, state: {asked,
  // ended: the completion's calls, job, pass, single: the .ORI's own pass, frame: where the frame that is developed lies}}
  tripod_job(raws, type) {
    const lab = this.lab, sim = lab.sim, bus = sim.m.devices.bus, u32 = (a) => sim.u32(a >>> 0) >>> 0, fail = this.s.opts.mutant === 'hirescomp-fail';
    const who = `S-HIRESCOMP: the composition of the ${raws.length} frames ${raws.map((x) => x.id).join(', ')}`, state = { asked: 0, ended: 0, job: null, pass: null, single: null, made: null, frame: 0, form: null };
    const read = (at, n) => { const b = new Uint8Array(n); bus.read(at, b); return b; }, write = (at, b) => bus.write(at, b), hooked = [];
    const asked = (h, r) => {
      const a = r.a0 >>> 0, J = jobRecord(u32, a, MODEL !== 'E143');
      const why = state.asked ? 'a second request' : J.skip ?? (J.sources.some((v, k) => v !== raws[k].address) ? `the frames at ${J.sources.map(h8).join(', ')}, not the shots' at ${raws.map((x) => h8(x.address)).join(', ')}` : null)
        ?? (bus.span(J.to, frameBytes(J.frame)) ? null : `the composed frame at ${h8(J.to)} lies outside the lab's memory`);
      if (why !== null) throw new RecError(`${who}: DSP job 8 (${h8(this.job8.at)}) with the record ${h8(a)}: ${why} (docs/hle-gaps/4.3.md 4.3.97)`);
      state.asked += 1;
      state.job = { ...J, record: a, in_task: lab.lt.current() === lab.nk.tcb(this.image.task.id), status: null, channels: [],
        levels: Array.from(sim.read(J.params, 140)) };
      state.made = state.frame = J.to; state.form = J.frame;
      for (const n of ['S-HIRESCOMP', 'A-HIRESCOMP-1']) this.ran.add(n);
      if (J.frame.bits === 14) this.ran.add('A-RAWFRAME-2');
      hooked.push(disasm(J.done));
      lab.observe(disasm(J.done), (l, q) => { if (q.a0 >>> 0 === J.arg) { state.ended += 1; state.job.status = q.d0 & 0xFFFF; } }, 'obs-rec-composed');
      return false;
    };
    const output = (c) => {
      if (state.ended) throw new RecError(`${who}: the image engine runs job 8 again after its completion: whose frames is not known`);
      if (state.job.channels.length === 0) compose(state.job, this.tripod_shifts(), read, write);
      state.job.channels.push(c);
      return null;
    };
    // (the test's control, the mutant hirescomp-fail: a run that never ends leaves no frame, and the driver's limit ends the job)
    hooked.push(...this.s.cpu1.dsp.job(8, this.job8, 'S-HIRESCOMP, the composition of a High Res Shot', { asked, output, ends: !fail }));
    hooked.push(...this.composed_pass(who, state, () => state.ended === 1, raws[0].address, type === TYPE_RAW));
    return { hooked, state };
  }
  // The library's noise reduction over the composed frame, where REC asks for it (E146, E147; docs/hle-gaps/4.3.md 4.3.121):
  // it runs natively on S-RAWNR and is watched. The frame lies at state.made in the form state.form; then state.pass is its
  // record and state.frame its output. ready(): whether the frame is made. first: the shot's first frame, over which it is
  // asked for the .ORI (4.3.103; state.single), behind the composed one's but for alone, the .ORI alone (4.3.118). Returns
  // the hook's address, or none
  composed_pass(who, state, ready, first, alone) {
    const { sim } = this.lab, bus = sim.m.devices.bus;
    if (this.job8_pass === null) return [];
    const asked = (a) => {
      const P = passRecord((at) => sim.u32(at >>> 0) >>> 0, a, state.form ?? undefined), from = P.single ? first : state.made;
      const why = P.skip ?? ((P.single ? !state.pass === !alone || state.single : state.pass || alone) ? `a request out of its order, for ${P.single ? 'one frame' : 'the composed frame'}` : null)
        ?? (P.from !== from || !(P.single || ready()) ? `the frame at ${h8(P.from)}, not the ${P.single ? "first shot's" : 'composed one'} at ${h8(from)}` : null)
        ?? (bus.span(P.to, P.bytes) && Math.abs(P.to - P.from) >= P.bytes ? null : `its output at ${h8(P.to)} lies over the frame or outside the lab's memory`);
      if (why !== null) throw new RecError(`${who}: the image library's pass over a frame (${h8(this.job8_pass)}) with the record ${h8(a)}: ${why} (docs/hle-gaps/4.3.md 4.3.97, 4.3.103)`);
      return P;
    };
    watchNoise(this.lab, this.job8_pass, 'S-HIRESCOMP', { asked, ended: (P) => { if (P.single) state.single = P; else { state.pass = P; state.frame = P.to; } } });
    return [this.job8_pass];
  }
  // the composed frame of tripod_job's state developed to a w x h file with all its detail (hiresfile.mjs), with the
  // tables of the lab's stream `like`: {stream, small: a picture an eighth of its size}
  tripod_file({ frame, form }, size, levels, like) {
    const bus = this.lab.sim.m.devices.bus, n = rowBytes(form), b = new Uint8Array(n);
    return hiresFile((y) => { bus.read((frame + y * n) >>> 0, b); return b; }, form, size, scaled(levels, form), dhtOf(like));
  }
  // Why the frames of a handheld High Res Shot cannot be made here (hireshand.mjs; docs/hle-gaps/4.3.md 4.3.104), or null
  hand_no() {
    const G = this.raw_geometry();
    if (!this.image) return 'REC_IMAGE does not run natively';
    this.pass_read();
    if (this.flushes_read() === null) return 'no rule finds the functions that move the bus window';
    if (!G || !this.wb_geometry()) return this.raw_skip ?? this.wb_skip ?? 'the white-balance step does not run (OM_EMU_REC_WB=off)';
    return ['stride', 'width', 'height'].every((k) => G[k] === FRAME[k]) && G.crop.join() === FRAME.crop.join() ? null : `the frames are ${G.width} x ${G.height}`;
  }
  // High Res Shot on a tripod on the bodies before the OM-1 under control camapp 1 (docs/model-survey.md finding 218):
  // what its file takes beside a still's, {shot, facts, series}, of series, S-RELSEQ's eight frames ({views: the
  // captures' {view, noise} without the view's own noise, scene.mjs rawView; view null: black}). TAKE's shot by
  // api_rec's own allocation (H-SHOTALLOC), one for the eight: the packet names it eight times, since MM has five Bayer
  // blocks in the mode the lab leaves it in (X, E144; which mode the camera puts it in for the eight is not read). MM's
  // pool of the two buffers is on the bus from the first such picture on.
  // hires_no: why there is none, or null
  hires_no() {
    if (!this.started) this.bring_up();
    if (!this.whole) return 'REC_IMAGE does not run natively';
    if (!this.old_shot) return 'no rule reads TAKE\'s shot (fact take_shot)';
    if (this.flushes_read() === null) return 'no rule finds the functions that move the bus window';
    if (!this.tripod_shifts()) return 'no rule finds how the body IS moves the sensor (facts-system.mjs stageShifts)';
    const image = this.lab.image;
    this.hires_at ??= ruleOf(image, 'hiresRecord', () => { try { return { ...hiresRecord(image), pool: hiresPool(image), halves: windowHalves(image) }; } catch (e) { return { skip: e.message }; } });
    return this.hires_at.skip ?? null;
  }
  hires_shot(series) {
    const lab = this.lab, sim = lab.sim, T = this.old_shot, no = (why) => { throw new RecError(`S-HIRESCOMP: a High Res Shot's file: ${why} (docs/model-survey.md finding 218)`); }, why = this.hires_no();
    if (why !== null) no(why);
    if (series.views.length !== JOB8.frames) no(`${series.views.length} frames of ${JOB8.frames}`);
    sim.m.devices.bus.back(this.hires_at.pool, 'High Res pool');
    if (this.hires_at.halves) sim.m.devices.bus.halves();
    const e0 = lab.kernel.errors.length, id = lab.call(T.alloc, null, null, null, 2000000).d0 & 0xFFFF;
    const record = id >= 1 && id < T.record.ids ? lab.call(T.record.fn, { d0: id }, null, null, 2000000).a0 >>> 0 : 0;
    if (!record || this.logged(e0).length) no(`api_rec's allocation ${h8(T.alloc)} gave the shot ${id}, its record ${h8(record)} (error logs: ${this.logged(e0).map(([c]) => h8(c)).join(' ') || 'none'})`);
    this.ran.add('H-SHOTALLOC');
    // (the size and the shifts are asked here: the composition runs while the lab's task waits, whose stack a call
    // would take)
    return { shot: { id, record }, facts: this.hires_at, series, size: this.picture_size(), shifts: this.tripod_shifts() };
  }
  // what TAKE's fill of the shot's record has for the drive: the kind and the settings' quality, size and compression,
  // as it reads them; and the packet's shots, as REC_MAIN has them of the application's request
  hires_fields({ shot, facts: F }, pk) {
    const lab = this.lab, sim = lab.sim, read = (id, n) => lab.call(this.image.settings, { d0: id, d1: n, a0: 0 }, null, null, 2000000).d0 & 0xFF;
    const quality = read(F.quality.id, 0);
    sim.write(shot.record + F.kind.at, Uint8Array.of(F.kind.tripod));
    for (const [{ at }, v] of [[F.quality, quality], [F.size, read(F.size.id, quality)], [F.compression, read(F.compression.id, quality)]]) sim.write(shot.record + at, pack('<H', v));
    // (the image library's create takes them from the record it is shown, encode_points: these are in it, also where TAKE's
    // own fills gave the same. Without them it asks for a still's size)
    const B = this.before;
    if (B?.x === shot.record) for (const [at, n] of [[F.kind.at, 1], [F.quality.at, 2], [F.size.at, 2], [F.compression.at, 2]]) B.bytes.set(sim.read(shot.record + at, n), at);
    for (let k = 0; k < JOB8.frames; k++) sim.write(pk + F.shots + 4 * k, pack('<I', shot.id));
    sim.write(pk + F.count, pack('<H', JOB8.frames));
  }
  // S-HIRESCOMP there: the image library's request for the composition, whose record names the eight frames and the
  // composed one, is not run: the lab makes the frames (S-RAWSCENE, A-HIRESCOMP-3) and composes them (A-HIRESCOMP-1) in
  // memory of its own, and gives the development what it needs of them. The frames' levels are the lab's: gains of 1,
  // the OM-1's black level and full scale. at: the packet; request: the library's context
  hires_compose(high, at, request) {
    const lab = this.lab, sim = lab.sim, u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; }, { frame: G, composed: C } = OLD_SHAPE;
    const shape = (a) => [u16(a + 10), u16(a + 12), u16(a + 14)].join(' x '), want = (S) => [S.stride, S.width, S.height].join(' x '), E = this.points_at;
    const frames = Array.from({ length: JOB8.frames }, (_, k) => shape(request + k * high.facts.entry)), to = request + E.base + E.size * sim.read(at + E.prim, 1)[0], addr = sim.u32(to) >>> 0;
    if (frames.some((s) => s !== want(G)) || shape(to) !== want(C)) throw new RecError(`S-HIRESCOMP: the composition of the frames ${frames.join(', ')} (pitch, width, height) into ${shape(to)}: only ${want(G)} and ${want(C)} are read (docs/model-survey.md finding 218)`);
    if (!sim.m.devices.bus.span(addr, frameBytes(C))) throw new RecError(`S-HIRESCOMP: the composed frame at ${h8(addr)} lies outside MM's pool ${high.facts.pool.map(h8).join('..')}`);
    const levels = { black: COMMON_BLACK / 4, white: RAW_MAX, wb: [WB_ONE, WB_ONE, WB_ONE, WB_ONE] }, light = new ShiftedFrames(), { size, shifts } = high;
    const P = placeOf(G, ...size), rows = 2 * P.qh, src = this.s.lv_frame(), step = frameBytes(G), row = C.stride / 10 * 16;
    const full = { full: Math.max(2 * P.qw, 2 * Math.round(rows * src[0] / src[1] / 2)), high: rows };
    const raws = high.series.views.map(({ view, noise }, k) => (view && !view.picture ? light.frame(view, full, G, levels, shifts[k], noise && { ...noise, seed: noise.seed + k / JOB8.frames })
      : sceneRaw(this.s.black_frame(size), G, levels)));
    light.drop();
    const made = new Uint8Array(frameBytes(C));
    compose({ sources: raws.map((_, k) => k * step), to: 0 }, shifts, (a, n) => { const o = a % step; return raws[(a - o) / step].subarray(o, o + n); }, (a, b) => made.set(b, a), OLD_SHAPE);
    for (const n of ['S-HIRESCOMP', 'S-RAWSCENE', 'A-RAWSCENE-1', 'A-HIRESCOMP-1', 'A-HIRESCOMP-3']) this.ran.add(n);
    high.job = { to: addr, frames: JOB8.frames, drawn: light.drawn };
    high.develop = (w, h, like) => hiresFile((y) => made.subarray(y * row, (y + 1) * row), C, [w, h], levels, dhtOf(like));
  }
  // the levels of its frames, at the first one's capture: the gains by REC's step for it (REC_EXEC_MAIN 19, Mode 8200), as
  // Live ND's, the common black level in the shot's record, and the full scale, as the tripod mode's (tripod_raw)
  hand_levels(id) {
    const lab = this.lab, F = (this.sum_at ??= sumFields(lab.sim)), record = lab.call(this.shot.record.fn, { d0: id }, null, null, 2000000).a0 >>> 0, shot = { id, record };
    if (F.skip) throw new RecError(`S-HANDCOMP: the shot ${id}, a handheld High Res Shot: ${F.skip}: its frames have no black level (docs/hle-gaps/4.3.md 4.3.104)`);
    this.light_know(id, null);                                                     // (as live_levels)
    const thumb = rawThumb(lab, shot, this.raw_geometry(), this.wb.thumb);
    for (const n of ['S-RAWTHUMB', 'A-RAWTHUMB-1']) this.ran.add(n);
    const wb = this.wb_step(shot, SERIES_WB.mode, A(SERIES_WB.exec), thumb.address).gains.slice(0, 4);
    lab.sim.write(record + F.black, pack('<HHHH', COMMON_BLACK, COMMON_BLACK, COMMON_BLACK, COMMON_BLACK));
    return { wb, black: COMMON_BLACK / 4, white: RAW_MAX };
  }
  // the stand-ins of a step of its merge, which has run (hireshand.mjs, camapp.mjs hand_open)
  hand_ran(step) {
    if (step === 'luma') for (const n of ['S-HANDLUMA', 'A-HANDLUMA-1', 'A-RAWSCENE-1', 'A-RAWFRAME-1']) this.ran.add(n);
    else if (step === 'init') this.ran.add('H-EMS1INIT');
    else if (step === 'blocks') for (const n of ['S-HANDVEC', 'A-EMS1-2', 'A-EMS1-4', 'A-EMS1-5']) this.ran.add(n);
    else if (step === 'ask') for (const n of ['S-HHHR', 'A-HHHR-1']) this.ran.add(n);
    else for (const n of ['S-HANDCOMP', 'A-HANDCOMP-1']) this.ran.add(n);
  }
  // a frame of it: the picture [w, h, rows] as its packed Bayer frame, with the
  // frame's own noise (A-SCENENOISE-1)
  hand_frame(picture, levels, noise = null) { return sceneRaw(picture, this.raw_geometry(), levels, noise); }
  // the merged frame of H (HandMerge) developed as a w x h picture [w, h, rows]: A-RAWSCENE-1's steps turned round, at a quarter
  // of the size each way: the file's 8 x 8 blocks are their means (jpeg.mjs jpegOfFrame), so nothing finer would be left of
  // it. The Digital Tele-converter is the development's, a part of the frame's middle (the frames were drawn before TAKE's
  // EXIF set wrote its ratio)
  hand_picture(H, [w, h]) {
    const bus = this.lab.sim.m.devices.bus, n = rowBytes(H.form), line = (y) => { const b = new Uint8Array(n); bus.read((H.frame + y * n) >>> 0, b); return b; };
    const zoom = Math.max(100, H.zoom ?? 100), crop = H.form.crop.map((v) => 4 * Math.round(v * 25 / zoom));
    return resized(rawPicture(line, { ...H.form, crop }, [2 * Math.round(w / 8), Math.round(h / 4)], scaled(H.levels, H.form)), [w, h]);
  }
  // the Digital Tele-converter's ratio the shot id was taken with, as TAKE's EXIF set left it in the shot's record
  // (DigitalZoomRatio, numerator and denominator), in percent; null where no rule reads the record or the tag
  zoom_ratio(id) {
    const at = this.R.exif?.tags?.zoom ?? null;
    if (!this.shot || at === null) return null;
    const record = this.lab.call(this.shot.record.fn, { d0: id }, null, null, 2000000).a0 >>> 0;
    if (!record) return null;
    const num = this.lab.sim.u32(record + at) >>> 0, den = this.lab.sim.u32(record + at + 4) >>> 0;
    if (!den) throw new RecError(`the shot ${id}'s DigitalZoomRatio is ${num} / 0`);
    return 100 * num / den;
  }
  // S-RECVIEW's JPEG of the shot id for a computer (viewJpeg; docs/hle-gaps/4.10.md 4.10.13), into MM's buffer `handle`, its
  // length into the shot's record. frame(size): the shot's picture at that size. Coded as the lab's files are
  // (S-JPEGENC's stream), whatever compression the record names
  view_jpeg(id, handle, frame) {
    const { lab } = this, { sim } = lab, bus = sim.m.devices.bus, F = (this.view_at ??= viewJpeg(lab.image)), name = `S-RECVIEW: the JPEG of the shot ${id}, handle 0x${handle.toString(16)}`;
    if (F.skip) throw new RecError(`${name}: ${F.skip}`);
    const u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; }, call = (fn, d0) => lab.call(fn, { d0 }, null, null, 2000000);
    const record = call(F.look, id).a0 >>> 0;
    if (!record) throw new RecError(`${name}: TAKE has no record of the shot`);
    const index = u16(record + F.index), aspect = sim.read(record + F.own, 1)[0] ? sim.read(record + F.aspect, 1)[0] : 1;
    const inside = aspect >= 1 && aspect <= F.rows && 2 * index < F.row;
    const size = [F.wide, F.high].map((t) => (inside ? u16(t + F.row * (aspect - 1) + 2 * index) : 0));
    if (!size.every(Boolean)) throw new RecError(`${name}: REC's tables have no size for the aspect ${aspect} and the index ${index}`);
    const stream = encoderStream(jpegOfFrame(frame(size))), room = call(F.room, 0).d0 >>> 0, address = call(MM_ADDRESS, handle).d0 >>> 0;
    if (stream.length > room) throw new RecError(`${name}: ${stream.length} bytes, more than the buffer's ${room}`);
    if (!address || !bus.span(address, room)) throw new RecError(`${name}: MM gives no buffer of ${room} bytes (${h8(address)})`);
    bus.write(address, stream);
    sim.write(record + F.size, pack('<I', stream.length));
    return { address, size, length: stream.length };
  }
  // H-CICINIT, before the session's first run of the RAW codec: true where it ran now. nested: from a hook in a task's
  // run (the caller restores the registers)
  cic_start(nested = false) {
    if (this.cic_ready) return false;
    if (this.raw_facts().skip) throw new RecError(`H-CICINIT: the RAW codec's init is not read on this body: ${this.recraw.skip}`);
    const lab = this.lab;
    if (nested && lab.depth >= TASK_STACKS.length) throw new RecError('H-CICINIT: no free nested-run slot');
    lab.call(this.recraw.cic_init, null, null, null, 2000000, null, nested ? [TASK_CALLERS[lab.depth], TASK_STACKS[lab.depth]] : null);
    this.cic_ready = true;
    this.ran.add('H-CICINIT');
    return true;
  }
  // The decoder's run of a RAW file's strip, which the play module asks the driver for (playmod.mjs)
  cic_decode() {
    this.cic_start(true);
    for (const n of ['S-CIC', 'A-CIC-1']) this.ran.add(n);
  }
  // RAW and RAW + JPEG on this body (RECRAW_E143): {cic_init, orf_result, orf: orfResult's reading}, or {skip: the
  // reason}
  raw_facts() {
    if (this.recraw === undefined) {
      const why = (skip) => { this.recraw = { skip }; return this.recraw; };
      const none = Object.entries(RECRAW_E143).find(([, a]) => isUnmapped(A(a)));
      if (!this.image) return why('REC_IMAGE does not run natively');
      if (this.whole) return why("the shot's record is the lab's block here");
      if (none) return why(`the port places no ${none[0]} (E143 ${h8(none[1])})`);
      const F = Object.fromEntries(Object.entries(RECRAW_E143).map(([k, a]) => [k, A(a)])), O = orfResult(this.lab.image, F.orf_result);
      if (O.skip) return why(O.skip);
      // (the records are Jpeg_Result's, through the same image: supplyOrf reads them with its context and offsets)
      const T = this.jpeg_tail(), rec = this.R.jpeg.image.record?.at ?? null;
      if (O.base !== T.base || O.size !== T.size || O.len !== T.len || O.record !== rec) return why(`rec_ImgPro_Orf_Result ${h8(F.orf_result)} reads its records at ${O.base} + ${O.size} n, the length at +${O.len}, through ${O.record}, Jpeg_Result at ${T.base} + ${T.size} n, +${T.len}, through ${rec}`);
      if (!this.lab.sim.m.devices.cic) return why('the board has no RAW codec (src/fw/board.mjs cic)');
      this.recraw = { ...F, orf: O };
    }
    return this.recraw;
  }
  // S-RAWFRAME (src/lab/rawframe.mjs): the Bayer buffer's geometry by the firmware's own reader where H-SHOTALLOC
  // allocates the shot and the body's bytes have the form rawframe.mjs reads, else null (raw_skip the reason)
  raw_geometry() {
    if (this.raw === undefined) {
      const G = this.shot ? rawGeometry(this.lab.sim) : { skip: 'no shot of TAKE\'s (H-SHOTALLOC not in use)' };
      this.raw = G.skip ? null : G; this.raw_skip = G.skip ?? null;
      if (G.again) { this.raw = undefined; return null; }     // (before MM's init: asked again later)
    }
    return this.raw;
  }
  // H-RECWB's and S-RAWTHUMB's reading where OM_EMU_REC_WB is not off, S-RAWFRAME in use and the body's bytes have the forms
  // they read, else null (wb_skip the reason)
  // needed: asked for with OM_EMU_REC_WB=off too, for a focus stack, whose picture the library makes of the shots' gains
  wb_geometry(needed = false) {
    if (!this.wb_on && !needed) return null;
    if (this.wb === undefined) {
      const why = (skip) => { this.wb = null; this.wb_skip = skip; return null; };
      if (!this.raw_geometry()) return this.raw === undefined ? null : why(`S-RAWFRAME is not in use (${this.raw_skip})`);
      const T = thumbGeometry(this.lab.sim);
      if (T.skip) return why(T.skip);
      const none = Object.entries(RECWB_E143).find(([, a]) => isUnmapped(A(a)));
      if (none) return why(`the port places no ${none[0]} (E143 ${h8(none[1])}) on this body`);
      const W = Object.fromEntries(Object.entries(RECWB_E143).map(([k, a]) => [k, A(a)]));
      const c = this.lab.sim.read(runtime(W.call), 7), g = this.lab.sim.read(runtime(W.gains), RECWB_GAINS_FORM.length);
      if (c[0] !== 0xDD || ((W.call + (c[1] | c[2] << 8 | c[3] << 16 | c[4] << 24)) >>> 0) !== W.step) return why(`${h8(W.call)} is not rec_precon_wb_exec's call of the white-balance step ${h8(W.step)}`);
      if (!RECWB_GAINS_FORM.every((v, i) => v === null || g[i] === v)) return why(`the white-balance step's write of its block ${h8(W.gains)} has another form on this body`);
      this.wb = { ...W, gains: (g[RECWB_GAINS] | g[RECWB_GAINS + 1] << 8 | g[RECWB_GAINS + 2] << 16 | g[RECWB_GAINS + 3] << 24) >>> 0, thumb: T };
    }
    return this.wb;
  }
  // H-WINDOW's and S-IMGPRO11's reading (unit11Window) where OM_EMU_REC_WB is 'run', else null (unit11_skip the
  // reason): the image library's run then runs natively after the parameter set, to its end (a probe,
  // docs/hle-gaps/4.3.md 4.3.20, 4.3.92)
  // S-JPEGENC's part of Jpeg_Result in this body's code (jpegResultTail), read once
  jpeg_tail() {
    return (this.jpeg_result ??= jpegResultTail(this.lab.image, this.image.encode.result));
  }
  // MM's retry sleep in this body's code (mmRetry), read once
  mm_retry() { return (this.mm ??= mmRetry(this.lab.image)); }
  // The request MM's allocation is asking again, at its retry sleep (the registers r there)
  mm_request(r) {
    const { sim, lt } = this.lab, u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
    const pool = sim.u32(r.a3 >>> 0) >>> 0, block = sim.u32(pool + MM_BLOCK) >>> 0, bytes = sim.u32((r.sp >>> 0) + MM_FRAME.bytes) >>> 0;
    // (the caller, past the wrapper that only passes its d1 on: E143 0x505358e7, `call; ret [],4`, D)
    let from = sim.u32((r.sp >>> 0) + MM_FRAME.ret) >>> 0;
    if (sim.read(from, MM_WRAP.length).every((v, k) => v === MM_WRAP[k])) from = sim.u32((r.sp >>> 0) + MM_FRAME.ret + MM_WRAP[2]) >>> 0;
    const more = r.d2 & 4 ? 64 : r.d2 & 8 ? 128 : 0;
    return { task: lt.current(), bytes, pool, block, need: Math.floor((bytes + more - 1) / block) + 1 & 0xFFFF, free: u16(pool + MM_FREE), count: u16(pool + MM_COUNT),
      mode: u16(this.mm_retry().mode), from };
  }
  run_window() {
    if (this.unit11 === undefined) {
      const W0 = this.wb_on && this.s.rec_wb_run?.() ? unit11Window(this.lab.image) : { skip: `OM_EMU_REC_WB not 'run'` };
      // (with S-PIPESTILL's resizer programs as the body's copy writes them, 4.3.25)
      const C = W0.skip ? null : resizerCopy(this.lab.image), W = C?.skip ? { skip: C.skip } : W0.skip ? W0 : { ...W0, resizers: C };
      this.unit11 = W.skip ? null : W; this.unit11_skip = W.skip ?? null;
    }
    return this.unit11;
  }
  // H-RECWB: REC_PREPRO's white-balance step natively on the shot, in REC_PREPRO's place (after TAKE's fills and the
  // EXIF set, before REC_IMAGE's post), as rec_precon_exec calls it for a still: rec_precon_wb_exec(record, HandleTarget,
  // Mode). Requires no error log and the four gains ImageParam hands the parameter set not 0 (the set divides by the
  // smaller G gain). Returns {gains: the record's 18 halfwords at GAINS}
  // exec, given: the step and its d0, for a series' first frame CPU 2's (SERIES_WB)
  wb_step(shot, mode = STILL, exec = this.wb.exec, given = shot.id) {
    const W = this.wb, lab = this.lab, sim = lab.sim, e0 = lab.kernel.errors.length;
    lab.call(exec, { a0: shot.record, d0: given, d1: mode }, null, null, 50000000);
    const b = sim.read(shot.record + W.gains, 2 * RECWB_BLOCK), gains = Array.from({ length: RECWB_BLOCK }, (_, i) => b[2 * i] | b[2 * i + 1] << 8);
    const logs = this.logged(e0).map(([c]) => h8(c));
    if (logs.length || gains.slice(0, 4).some((v) => v === 0)) throw new RecError(`H-RECWB: rec_precon_wb_exec ${h8(exec)} left the record's +${W.gains}.. ${gains.slice(0, 4).join(' ')} (error logs: ${logs.join(' ') || 'none'})`);
    this.wb_runs += 1;
    this.ran.add('H-RECWB');
    this.s.scene_light?.found(shot.record, gains);
    return { gains };
  }
  // H-SHOTALLOC's end: the application's free of the shot (api_rec's free natively), after which TAKE's entry is free
  shot_free(shot) {
    const T = this.shot ?? this.old_shot, lab = this.lab;
    lab.call(T.free, { d0: shot.id }, null, null, 2000000);
    const b = lab.sim.read(T.record.table + T.record.entry * shot.id, 2), flags = b[0] | b[1] << 8;
    if (flags !== 0) throw new RecError(`H-SHOTALLOC: api_rec's free ${h8(T.free)} left the shot ${shot.id}'s flags 0x${flags.toString(16)}`);
  }
  // H-TAKEFILLS: TAKE's own fills of the shot natively, in the still states' order, on TAKE's context and the
  // take-picture request's packet (a block of the lab's: +0 the shot's id, +8 the flags 0 of api_rec's takePicture
  // for a single still, +60 the exposure record, as TAKE_MAIN keeps them): RdyStart's builder of the mode bytes from
  // the packet, RdyFcsTake's copy of them, Standby's entry with them and no packet (its context part; the tail that
  // takes the packet into the still states is not run); StlRdy1's exposure record taken from TAKE's ring and filled,
  // the packet word set to the packet (Standby's tail's keep) and StlRdy1's request to the strobe sequence (after
  // H-STBPROP, once; its status must be 0; docs/hle-gaps/4.3a.md 4.3.13 item 1c); StlRdy2's shot-record fill (the
  // template's copy, the settings fields, the shutter range); StlTake's capture fill (the camera's clock read into the record among them), the shot's key, its step of the
  // frame count and its fill after the key; takepic with S-AFMKNT for its AF maker-note fill, the lens fill and the
  // third fill with the EXIF set (docs/hle-gaps/4.3a.md 4.3.13). Each call must log nothing. Returns {record}, the exposure
  // record (freed into the ring by exif_param at its end, as StlEnd frees it)
  take_fills(shot) {
    const lab = this.lab, sim = lab.sim, F = this.fills, T = this.exposure, e0 = lab.kernel.errors.length;
    const run = (what, fn, regs, calls = false) => {
      const r = calls ? lab.calls(fn, regs, undefined, undefined, 2000000) : lab.call(fn, regs, null, null, 2000000);
      if (this.logged(e0).length) throw new RecError(`H-TAKEFILLS: ${what} ${h8(fn)} logged ${this.logged(e0).map(([c]) => h8(c)).join(' ')}`);
      return r;
    };
    const u8 = (a) => sim.read(a, 1)[0];
    const pk = lab.alloc(new Uint8Array(TAKE_PACKET), 4);
    sim.write(pk, pack('<I', shot.id));
    run("RdyStart's mode bytes", F.mode.build, { a0: pk, a1: F.mode.bytes });
    run("RdyFcsTake's copy of them", F.mode.copy, {});
    const hand = lab.alloc(new Uint8Array(8), 4);
    sim.write(hand, pack('<II', 0, F.mode.record));
    run("Standby's entry", F.mode.standby, { d1: hand }, true);
    const record = run("the exposure ring's getter", F.ring.get, {}).a0 >>> 0;
    if (!record) throw new RecError(`H-TAKEFILLS: the exposure ring's getter ${h8(F.ring.get)} gave no slot`);
    run("StlRdy1's exposure fill", T.record.fill, { a0: record, ...(T.record.flags !== null && { d0: T.record.flags }) });
    sim.write(pk + TAKE_PACKET_RECORD, pack('<I', record));
    sim.write(F.packet, pack('<I', pk));
    // StlRdy1's request to the strobe sequence, as its function ends (d0 the context, a1 the packet word's packet),
    // after H-STBPROP's fill of the strobe module's property table (once, as its boot init fills it; a session that
    // runs TAKE's tasks has filled it at its play bring-up, src/lab/play.mjs stb_props_bring_up)
    const S = F.strobe;
    if (this.s.stb_props) this.stb_props = true;
    if (!this.stb_props) {
      run("H-STBPROP: the strobe module's property table fill", S.props.fill, { d0: 0 });
      const empty = []; for (let k = 0; k < S.props.count; k++) if (!sim.u32(S.props.table + 8 * k + 4)) empty.push(k);
      if (empty.length) throw new RecError(`H-STBPROP: the fill ${h8(S.props.fill)} left ${empty.length} rows of the table ${h8(S.props.table)} without a pointer (rows ${empty.slice(0, 8).join(', ')})`);
      this.stb_props = true;
      this.ran.add('H-STBPROP');
    }
    run("StlRdy1's request to the strobe sequence", S.request, { a0: F.context, a1: pk });
    const sb = sim.read(F.context + S.status, 2), status = sb[0] | sb[1] << 8;
    if (status !== 0) throw new RecError(`H-TAKEFILLS: the strobe sequence's decision ${h8(S.decision)} answered StlRdy1's request with the status ${status} (TAKE's context +${S.status})`);
    const [b1, b2] = F.record.modes;
    run("StlRdy2's shot-record fill", F.record.fn, { d0: shot.id, a0: u8(b1), d1: u8(b2) });
    run("StlTake's capture fill", F.take.capture, { d0: shot.id, a0: F.context });
    run("StlTake's key", F.take.key, { d0: shot.id, a0: F.context });
    const c = sim.read(F.take.count, 2);
    sim.write(F.take.count, pack('<H', ((c[0] | c[1] << 8) + 1) & 0xFFFF));
    run("StlTake's fill after the key", F.take.after, { d0: shot.id, a0: F.context });
    // StlTake's registered function's takepic (d0 0, as it calls it), with S-AFMKNT in place of its AF maker-note
    // fill; StlTake's reply 37's lens fill; the function object's third fill, which ends in the EXIF set. A mode byte 4
    // (another mode's shot, whose id the calls' d0 would hold) is not read
    const P = F.pic, X = this.R.exif;
    if (u8(F.context + P.mode) === 4) throw new RecError(`H-TAKEFILLS: TAKE's context's mode byte +${P.mode} is 4, a mode whose shot the fills take from d0 (not read)`);
    if (P.crop.join() !== X.crop.join()) throw new RecError(`S-AFMKNT: the AF maker-note fill's areas +${P.crop.join(', +')} are not the EXIF block's crop areas +${X.crop.join(', +')} (fact rec_file)`);
    let afs = 0;
    lab.hook(P.af, (h, r) => {
      if ((r.a0 >>> 0) !== shot.record) throw new RecError(`S-AFMKNT: the AF maker-note fill ${h8(P.af)} called on ${h8(r.a0)}, not the shot's record ${h8(shot.record)}`);
      for (const at of P.crop) sim.write(shot.record + at, pack('<HHHH', ...AF_AREA));
      afs += 1;
      this.ran.add('S-AFMKNT');
      h.finish(r);
    }, 'S-AFMKNT');
    try { run('takepic', P.fn, { d0: 0, a0: F.context, a1: pk }); } finally { lab.hooks.delete(runtime(P.af)); }
    if (afs !== 1) throw new RecError(`S-AFMKNT: takepic ${h8(P.fn)} called the AF maker-note fill ${afs} times, want once`);
    this.s.camapp?.lens_snapshot();                          // the lens at the capture, which this fill reads (camapp.mjs)
    run("StlTake's lens fill", P.lens, { d0: 0, a0: F.context, a1: pk });
    run("TAKE's third fill and its EXIF set", P.third, { d0: 0, a0: F.context, a1: pk });
    this.exif_sets += 1;
    this.take_fill_runs += 1;
    this.ran.add('H-TAKEFILLS');
    return { record };
  }
  // TAKE's own fills on the bodies before the OM-1 (src/fw/facts-takeold.mjs, facts-takemid.mjs), where S-EXIFPRM
  // filled the record x until 2026-12-27 and left the lens, the metering and most of the maker notes the template's zeros (docs/model-survey.md
  // finding 211). TAKE's states do not run there, so the record is lent to TAKE's table as the shot of a free id (or is
  // the application's shot, S-TAKEPIC) and the packet word points at a packet of the lab's, both put back at the end;
  // then in the states' order: (on the 13 bodies after the family, src/fw/facts-takemid.mjs, finding 221: Standby's
  // entry with no packet, for the context's mode bytes;) Standby's builder of the context's modes; StlRdy2's (there
  // StlRdy1's) slot of the exposure ring and its fill from the settings store, its request to the strobe sequence and
  // its shot-record fill (the template's copy, so the block starts again from it); StlTake's capture fill, key and fill
  // after it; the strobe sequence's fill for a shot without a flash; the last three, which end in the EXIF set; StlEnd's
  // free of the slot. Each call must log nothing. Kept
  // from before them (exif_param): a bulb shot's time, which the set makes from a measured time the lab gives S-EXIFPRM
  // alone, and the ISO, which these fills leave 0 (X): REC_IMAGE makes it from the Sv they give the record
  // (rec_bracket_after_trig), S-EXIFPRM by the same converter; and the file type with the copy TAKE's fill makes of it
  // (typeFill), both a JPEG's 0, for RAW + JPEG's picture is its JPEG alone here (S-NOORF): with the copy 5 REC makes two
  // frames of it (X)
  own_fills() { return this.fills ?? this.old_fills(); }        // TAKE's own fills of the shot, by either rule, or null
  old_fills() {
    if (this.exif_set()) return null;
    const img = this.lab.image, { base } = imageBase(img), { copy } = this.R.exif;
    if (!this.fills_old) {
      this.fills_old = ruleOf(img, `takeFillsOld:${base}:${copy}`, () => takeFillsOld(img, { base, copy }));
      // the 13 bodies after that family (facts-takemid.mjs, finding 221); the lookup is H-SHOTALLOC's
      if (this.fills_old.skip && this.old_shot) {
        const mid = ruleOf(img, `takeFillsMid:${base}:${copy}`, () => takeFillsMid(img, { base, copy }));
        if (!mid.skip) this.fills_old = { ...mid, lookup: this.old_shot.record };
      }
      const F = this.fills_old;
      if (!F.skip) this.fills_old = { ...F, strobe_exif: ruleOf(img, `strobeExif:${F.strobe}`, () => strobeExif(img, F.strobe)) };
    }
    return this.fills_old.skip ? null : this.fills_old;
  }
  take_fills_old(x, shot, F) {
    // (the lens's state at the capture before the rest: the driver's copy lets a waiting task run, whose logs are not the
    // fills', X, E144 after a setting changed)
    this.s.camapp?.lens_snapshot();
    this.s.camapp?.lens_widest(F.modes ? F.widest : undefined);
    const lab = this.lab, sim = lab.sim, L = F.lookup, e0 = lab.kernel.errors.length;
    const u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
    const run = (what, fn, regs, calls = false) => {
      const r = calls ? lab.calls(fn, regs, undefined, undefined, 5000000) : lab.call(fn, regs, null, null, 5000000);
      if (this.logged(e0).length) throw new RecError(`H-TAKEFILLS: ${what} ${h8(fn)} logged ${this.logged(e0).map(([c]) => h8(c)).join(' ')}`);
      return r;
    };
    let id = shot?.id ?? null, lent = null;
    if (id === null) {
      id = 1; while (id < L.ids && u16(L.table + L.entry * id) !== 0) id += 1;
      if (id >= L.ids) throw new RecError(`H-TAKEFILLS: no free shot in TAKE's table ${h8(L.table)} to lend the lab's record to`);
      lent = [L.table + L.entry * id, sim.read(L.table + L.entry * id, L.entry).slice()];
      sim.write(lent[0], pack('<H', L.flag)); sim.write(lent[0] + L.at, pack('<I', x));
    }
    const word = sim.u32(F.packet) >>> 0;
    let slot = 0;
    try {
      const at = run("TAKE's lookup", L.fn, { d0: id }).a0 >>> 0;
      if (at !== x) throw new RecError(`H-TAKEFILLS: TAKE's lookup ${h8(L.fn)} gives the shot ${id} the record ${h8(at)}, not ${h8(x)}`);
      const pk = lab.alloc(new Uint8Array(TAKE_PACKET_OLD), 4);
      sim.write(pk, pack('<I', id));
      sim.write(pk + F.kind.at, pack('<I', F.kind.value));
      sim.write(F.packet, pack('<I', pk));
      const both = { d0: 0, a0: F.context, a1: pk }, own = { d0: id, a0: F.context };
      if (F.modes) {
        // Standby's entry with no packet, for the context's modes (from the record RdyStart and RdyFcsTake make of the
        // packet, where it takes one)
        const M = F.modes, hand = M.build === null ? 0 : lab.alloc(pack('<II', 0, M.record), 4);
        if (M.build !== null) { run("RdyStart's mode bytes", M.build, { a0: pk, a1: M.bytes }); run("RdyFcsTake's copy of them", M.copy, {}); }
        run("Standby's entry", M.standby, { d1: hand }, true);
        sim.write(F.packet, pack('<I', pk));
      }
      run("Standby's builder", F.build, both);
      slot = run("the exposure ring's getter", F.ring.get, {}).a0 >>> 0;
      if (!slot) throw new RecError(`H-TAKEFILLS: the exposure ring's getter ${h8(F.ring.get)} gave no slot`);
      sim.write(pk + TAKE_PACKET_RECORD, pack('<I', slot));
      const d1 = F.ring.setting === null ? 0 : run("the slot's setting", fact('exif_shot').settings, { d0: F.ring.setting, d1: 0, a0: 0 }).d0;
      run('the exposure fill', F.ring.fill, { a0: slot, d0: F.ring.flags, d1 });
      run('the request to the strobe sequence', F.strobe, both);
      run("StlRdy2's shot-record fill", F.record, { d0: id });
      run("StlTake's capture fill", F.take.capture, both);
      run("StlTake's key", F.take.key, own);
      if (F.take.count) sim.write(F.take.count, pack('<H', (u16(F.take.count) + 1) & 0xFFFF));
      run("StlTake's fill after the key", F.take.after, own);
      // the strobe sequence's own fill for a shot without a flash (src/fw/facts-strobefill.mjs), from the request it was
      // handed: STB_SEQ runs it at the exposure, so after the template's copy and before the last fills. No flash can be
      // on the shoe of these bodies here (S-SHOEFLASH) and no tube is modelled, so its select is 0
      const E = F.strobe_exif;
      if (E) {
        const q = F.context + E.at, held = sim.u32(q + E.record) >>> 0;
        if (held !== x) throw new RecError(`H-TAKEFILLS: the strobe sequence's request ${h8(q)} names the record ${h8(held)}, not ${h8(x)}`);
        run("the strobe sequence's fill without a flash", E.fn, E.mode === null ? { a0: q } : { d0: 0, d1: E.mode, a0: q, a1: 0 });
      }
      // (the strobe module's flag that its exposure ran for the shot, which STB_SEQ's sets on the camera: set for the
      // first fill's question whether the flash fired, whose answer here is the same either way, D, and which else
      // logs)
      const fired = F.fired ? sim.read(F.fired, 1).slice() : null;
      if (fired) sim.write(F.fired, Uint8Array.of(1));
      // (the AE module's calculation for the release, whose row the AE task marks on the camera and which does not run
      // here: the row the fill takes without the mark, and else logs; the values are the same)
      const calc = F.exposed ? F.exposed.table + 4 * sim.read(F.exposed.index, 1)[0] : null, mark = calc && sim.read(calc, 4).slice();
      if (calc) sim.write(calc, Uint8Array.of(mark[0] | 1));
      // (d0: where the context's mode is one whose shot is not the packet's, these read the id at d0, E139 0x502a2c4d:
      // the lab has one shot, the packet's; X: setting 1680 at 1, no record without it)
      const last = { ...both, d0: F.modes ? pk : 0 };
      try { F.pic.forEach((fn, k) => run(`the shot's last fills, ${k + 1} of ${F.pic.length},`, fn, last)); } finally { if (fired) sim.write(F.fired, fired); if (calc) sim.write(calc, mark); }
    } finally {
      if (slot) lab.call(F.ring.free, { a0: slot }, null, null, 2000000);
      if (lent) sim.write(...lent);
      sim.write(F.packet, pack('<I', word));
    }
    this.take_fill_runs += 1;
    this.ran.add('H-TAKEFILLS');
  }
  // S-EXIFPRM where the EXIF set does not run: ExposureTime, FNumber, ISO and FocalLength into the block x, by the
  // firmware's own conversions on the values TAKE's fills take (fact 'exif_shot', src/fw/facts.mjs exifShot; a body
  // the rule does not read has the fact null and keeps the template's)
  exif_values(x) {
    const E = fact('exif_shot', null) ?? null;
    this.exif_shot = null;
    if (E === null) return;
    const lab = this.lab, sim = lab.sim, s16 = (v) => (v << 16) >> 16, call = (fn, regs = null, stack = null) => lab.call(fn, regs, stack, null, 2000000);
    const setting = (id) => s16(call(E.settings, { d0: id, d1: 0, a0: 0 }).d0);
    // Tv and Av as TAKE's exposure record takes them, the limits and the step as its shot-record fill does; Sv the
    // plan's (I: on the camera TAKE's state gives it, src/fw/facts.mjs exifShot)
    const tv = setting(SHOT_TV), av = setting(SHOT_AV), sv = setting(SHOT_SV), step = setting(E.step);
    const b = lab.alloc(new Uint8Array(4), 4);
    call(E.range, { a0: b, a1: b + 2 });
    const h = sim.read(b, 4), range = [s16(h[0] | h[1] << 8), s16(h[2] | h[3] << 8)], L = E.av.limits;
    const limits = Array.isArray(L) ? L.map(setting) : [L.open, L.shown].map((fn) => s16(call(fn).d0));
    const convert = (c, v, [d1, a1]) => { call(c.fn, { a0: x + c.at, d0: v, d1, a1 }, pack('<i', step)); return [sim.u32(x + c.at) >>> 0, sim.u32(x + c.at + 4) >>> 0]; };
    // (the time of a shot held open is the record's measured one in ms, n/10 over 100 as the EXIF set stores it, E143
    // 0x5042c3a6 (D): S-RELSEQ's (camapp.mjs bulb_end), else the lab does not make it and the template's 0/100 stays)
    const held = this.s.camapp?.held_ms ?? null, measured = held !== null || tv === TV_BULB;
    if (held !== null) sim.write(x + E.tv.at, pack('<II', Math.floor(held / 10), 100));
    const time = measured ? [Math.floor((held ?? 0) / 10), 100] : convert(E.tv, tv, range), fnumber = convert(E.av, av, limits), iso = call(E.iso.fn, { d0: sv }).d0 & 0xFFFF;
    if (!time[1] || !fnumber[1]) throw new RecError(`S-EXIFPRM: the conversions of Tv ${tv} and Av ${av} (${h8(E.tv.fn)}, ${h8(E.av.fn)}) left a denominator 0: ${time.join('/')}, ${fnumber.join('/')}`);
    sim.write(x + E.iso.at, pack('<H', iso));
    // (REC_IMAGE natively before the OM-1: rec_bracket_after_trig writes the ISO again, from the record's Sv and the
    // frame's step)
    if (this.whole) sim.write(x + this.image.sv, pack('<h', sv));
    const focal = [call(E.focal.getter).d0 >>> 0, E.focal.den];
    sim.write(x + E.focal.at, pack('<II', ...focal));
    // the camera's attitude: PER_ROTATE's getter's code into the record, as takepic stores it, and of it what the EXIF
    // set keeps; without PER_ROTATE the template's 1
    const T = E.orientation, acc = this.s.acc, turned = T && acc?.rotate ? acc.rotation().exif : null;
    if (turned !== null) {
      if (acc.f.rotate.get !== T.getter) throw new RecError(`S-EXIFPRM: the record's orientation is ${h8(T.getter)}'s, PER_ROTATE's getter is ${h8(acc.f.rotate.get)}`);
      sim.write(x + T.field, pack('<H', turned));
      sim.write(x + T.at, pack('<H', [6, 3, 8].includes(turned) ? turned : 1));
    }
    this.exif_shot = { tv, av, sv, step, range, limits, time, measured, fnumber, iso, focal, turned };
  }
  // S-EXIFPRM: the shot's EXIF parameter block (the shot's record where H-SHOTALLOC allocated one, else a block of the
  // lab's); returns its address and the capture's clock record
  exif_param(shot = null) {
    const lab = this.lab, sim = lab.sim, X = this.R.exif, D = X.date, x = shot ? shot.record : lab.alloc(new Uint8Array(X.size), 64);
    this.before = null;
    // TAKE's still states natively (take.mjs, docs/hle-gaps/4.1.md 4.1.33; the application's shot): TAKE_MAIN made its
    // fills of the record itself before its reply, where S-TAKEPIC records the picture (the AF fill's crop areas among
    // them), so neither H-TAKEFILLS nor the template: the record is read as TAKE left it
    const native = !!(shot?.app && this.s.camapp?.take?.still);
    if (!native) { this.exif_params += 1; this.ran.add('S-EXIFPRM'); }
    const fills = !native && this.fills && shot ? this.take_fills(shot) : null;
    if (!fills && !native) {
      lab.call(X.copy, { a0: x }, null, null, 2000000);
      lab.call(this.clock_read, { a0: x + X.time }, null, null, 2000000);
    }
    if (!fills && !native) for (const at of X.crop) sim.write(x + at, pack('<HHHH', ...AF_AREA));
    // the fields REC_IMAGE reads that TAKE's fill takes from the settings store, read as it reads them (where REC_IMAGE
    // runs natively); the EXIF set reads the aspect too (0x5042c356)
    // (an entry [id, at, n, when, other]: other's value instead where id gives when, the picture mode's fill)
    const take = {};
    const read = (id, n) => lab.call(this.image.settings, { d0: id, d1: 0, a0: 0 }, null, null, 2000000).d0 & (n === 1 ? 0xFF : 0xFFFF);
    // (with H-TAKEFILLS the shot-record fill wrote them: the record must hold what the settings give)
    for (const [id, at, n, when, other] of this.image?.take ?? []) {
      let v = read(id, n);
      take[id] = v;
      if (other !== undefined && v === when) take[other] = v = read(other, n);
      if (!fills && !native) sim.write(x + at, n === 1 ? Uint8Array.of(v) : pack('<H', v));
      else {
        const b = sim.read(x + at, n), got = n === 1 ? b[0] : b[0] | b[1] << 8;
        if (got !== v) throw new RecError(`${native ? 'S-TAKEPIC: TAKE_MAIN\'s' : 'H-TAKEFILLS: the'} shot-record fill ${h8(this.fills?.record.fn ?? 0)} left the record's +${at} ${got}, the setting ${id} reads ${v}`);
      }
    }
    // TAKE's exposure, in the order of TAKE's still states: StlRdy1's exposure record (a record of the lab's in place
    // of a slot of TAKE's ring) filled natively from the settings store, where the exposure plan published it; the
    // shot-record fill's copy of TAKE_EXPOSE's shutter range; takepic's copy of the record into the block (the rule's
    // offsets). The record's values are kept for the picture's record
    const exposure = {};
    if (this.exposure && native) {
      // (TAKE_MAIN's takepic made the copy from its own exposure record: the block's fields are read)
      for (const [from, to] of this.exposure.copy) { const v = sim.read(x + to, 2); exposure[from] = ((v[0] | v[1] << 8) << 16) >> 16; }
    } else if (this.exposure) {
      const T = this.exposure, r = fills ? fills.record : lab.alloc(new Uint8Array(T.record.size), 4);
      if (!fills) {
        lab.call(T.record.fill, { a0: r, ...(T.record.flags !== null && { d0: T.record.flags }) }, null, null, 2000000);
        lab.call(T.range.fn, { a0: x + T.range.low, a1: x + T.range.high }, null, null, 2000000);
      }
      for (const [from, to] of T.copy) {
        const v = sim.read(r + from, 2);
        // (with H-TAKEFILLS takepic made the copy: the block must hold the record's field)
        if (!fills) sim.write(x + to, v);
        else if (sim.read(x + to, 2).some((b, k) => b !== v[k])) throw new RecError(`H-TAKEFILLS: takepic ${h8(this.fills.pic.fn)} left the block's +${to} ${h8(sim.read(x + to, 2)[0] | sim.read(x + to, 2)[1] << 8)}, the exposure record's +${from} holds ${h8(v[0] | v[1] << 8)}`);
        exposure[from] = ((v[0] | v[1] << 8) << 16) >> 16;
      }
    }
    if (fills || native) {
      // the EXIF set ran in TAKE's third fill (take_fills; natively, TAKE_MAIN's)
    } else if (this.exif_set()) {
      // the EXIF set natively, as takepic calls it once its fill is made: the dates, the zoom ratio, the gains
      lab.call(X.set, { a0: x }, null, null, 2000000);
      this.exif_sets += 1;
    } else {
      lab.call(D.format, { a0: x + D.original, a1: x + X.time, d0: D.code }, null, null, 2000000);
      for (const to of [D.created, D.modified]) lab.call(D.copy, { a0: x + to, a1: x + D.original }, null, null, 2000000);
      if (X.tags.zoom !== null) sim.write(x + X.tags.zoom, pack('<II', 1, 1));
      this.exif_values(x);
      // (without the four values no record of TAKE's to compare: the template stays, as before)
      const O = this.exif_shot && this.old_fills();
      if (O) {
        this.type_at ??= typeFill(lab.image);
        if (this.type_at.skip) throw new RecError(`S-NOORF: the shot's file type is not read on this body: ${this.type_at.skip}`);
        const E = fact('exif_shot'), keep = [[E.iso.at, 2], [this.type_at.at, 2], [this.type_at.copy, 2], ...(this.exif_shot.measured ? [[E.tv.at, 8]] : [])];
        this.before = { x, bytes: sim.read(x, X.size).slice() };
        this.take_fills_old(x, shot, O);
        // S-AFMKNT: an area of the header makers' that the AF maker-note fill leaves with no size (E144's and E148's of
        // the JPEG, six bodies' of the RAW file, X: made from the AF task's state, which does not run) is the full frame,
        // as on E143
        for (const at of X.crop) if (sim.read(x + at + 4, 4).some((_, k, b) => k % 2 === 0 && !(b[k] | b[k + 1]))) { sim.write(x + at, pack('<HHHH', ...AF_AREA)); this.ran.add('S-AFMKNT'); }
        for (const [at, n] of keep) sim.write(x + at, this.before.bytes.subarray(at, at + n));
        for (const [id, at, n] of this.image?.take ?? []) {
          const b = sim.read(x + at, n), got = n === 1 ? b[0] : b[0] | b[1] << 8;
          // (a task that the fills' calls let run may have changed the setting since it was read above: read again)
          if (id in take && got !== take[id] && got !== (take[id] = read(id, n))) throw new RecError(`H-TAKEFILLS: the shot-record fill ${h8(O.record)} left the record's +${at} ${got}, the setting ${id} reads ${take[id]}`);
        }
        this.before.after = sim.read(x, X.size).slice();
      }
    }
    // (a shot S-RELSEQ held open under control camapp 1, whose time TAKE did not measure: the set made 0/100 or 0/0 of
    // the record's 0. The set's own form for a measured time, as exif_values has it)
    const held = this.s.camapp?.held_ms ?? null;
    if (held !== null && !native && this.exif_set() && this.s.opts.mutant !== 'no-heldtime') {
      sim.write(x + ruleOf(lab.image, 'exifTimeAt', () => exifTimeAt(lab.image)), pack('<II', Math.floor(held / 10), 100));
    }
    // StlEnd's free of the exposure record's ring slot (H-TAKEFILLS)
    if (fills) lab.call(this.fills.ring.free, { a0: fills.record }, null, null, 2000000);
    const t = sim.read(x + X.time, 10);
    return { x, clock: { date: [t[0] | t[1] << 8, t[2], t[3], t[4], t[5], t[6]], status: t[8] | t[9] << 8 }, date: this.text(x + D.original, 20), take, exposure };
  }
  // The shot's aspect: the setting TAKE's fill copies to the shot's record, read as it reads it (REC_IMAGE natively:
  // the rule's entry; S-RECIMAGE: aspectFill's)
  aspect() {
    const I = this.image;
    if (!I && this.aspect_at === undefined) {
      this.aspect_at = aspectFill(this.lab.image);
      if (this.aspect_at.skip) throw new RecError(`S-RECIMAGE: the shot's aspect is not read on this body: ${this.aspect_at.skip}`);
    }
    const [id, settings] = I ? [I.take[ASPECT_FILL][0], I.settings] : [this.aspect_at.id, this.aspect_at.settings];
    return this.lab.call(settings, { d0: id, d1: 0, a0: 0 }, null, null, 2000000).d0 & 0xFF;
  }
  // The shot's file type where TAKE's own fill does not write it: the settings the fill makes it from, read as it
  // reads them
  file_type() {
    this.type_at ??= typeFill(this.lab.image);
    const T = this.type_at;
    if (T.skip) throw new RecError(`S-NOORF: the shot's file type is not read on this body: ${T.skip}`);
    const read = ({ id, fn }) => this.lab.call(fn, { d0: id, d1: 0, a0: 0 }, null, null, 2000000).d0 & 0xFF;
    return T.type(read(T.quality), read(T.raw));
  }
  // S-JPEGENC with --jpeg full (docs/hle-gaps/4.3.md 4.3.113): the stream for the destination record at `at`, whose
  // length word lies at +len, as the image library asks its codec for it: the record's size [w, h], the tables the
  // codec's driver keeps for a still times the record's scale, and the scale changed by the library's own rule until the
  // length suits the record's limit (jpegfull.mjs). rows([w, h]): the picture at that size; scale: how coarsely it is
  // drawn; series: tried first at the scale the last picture of the same series (from) with the same record ended with
  // (H-JPEGHALF): another quality or size has a scale of its own. The DCT of a picture is kept for the next record of its
  // size (a bracketed shot's frames, the second slot's image)
  full_stream(at, len, [w, h], rows, what = 'picture') {
    const lab = this.lab, F = (this.still_at ??= { ...ruleOf(lab.image, 'stillTables', () => stillTables(lab.image)), rate: ruleOf(lab.image, 'stillRate', () => stillRate(lab.image)) });
    const b = lab.sim.read(at + len - 4, 24), byte = (o) => b[4 + o], u16 = (o) => byte(o) | byte(o + 1) << 8;
    const rate = { limit: (u16(-4) | u16(-2) << 16) >>> 0, scale: u16(F.rate.scale), bounds: F.rate.bounds.map(u16), powers: F.rate.powers.map(byte) };
    if (!w || !h || !rate.limit) throw new RecError(`S-JPEGENC: the destination record ${h8(at)} asks for ${w} x ${h} with a limit of ${rate.limit} bytes`);
    const D = this.detail, key = `${w} ${h}`, own = what === 'picture', C = own && D.kept?.key === key ? D.kept.C : coefficients([w, h], rows([w, h]));
    if (own) Object.assign(D, { kept: { key, C }, size: [w, h] });
    if (own && (!D.series || this.series_scale.from !== D.from)) this.series_scale = { from: D.series ? D.from : null, by: new Map() };
    const by = own && D.series ? this.series_scale.by : null, record = JSON.stringify([w, h, rate]), first = by?.get(record) ?? null;
    const got = underLimit(C, { quant: F.quant, dht: D.dht ?? F.dht }, rate, first);
    if (got === null) throw new RecError(`S-JPEGENC: the ${what} of ${w} x ${h} does not come under ${rate.limit} bytes in 20 tries (the library's error 40544)`);
    this.ran.add('A-JPEGQ-1');
    if (own && (D.scale > 1 || D.series)) this.ran.add('H-JPEGHALF');
    by?.set(record, got.scale);
    this.full.push({ what, w, h, ...rate, first, last: got.scale, passes: got.passes, bytes: got.stream.length, ...(own && { drawn: D.scale }) });
    return got.stream;
  }
  // H-PICSIZE: [width, height] of the picture the next record is given, or of one at the aspect given
  picture_size(aspect = this.aspect()) {
    const lab = this.lab;
    for (let at = runtime(fact('pic_sizes', PIC_SIZES_E143)), a; (a = lab.sim.u32(at) >>> 0) !== SIZES_END; at += 8) {
      if (a !== aspect) continue;
      const wh = lab.sim.u32(at + 4) >>> 0;
      this.ran.add('H-PICSIZE');
      return [wh & 0xFFFF, wh >>> 16];
    }
    throw new RecError(`H-PICSIZE: the image aspect ${aspect} has no size in the firmware's list`);
  }
  // The picture's file from the lab's JPEG (a JFIF file, src/lab/jpeg.mjs): S-EXIFPRM, then S-RECREQ and REC_IMAGE
  // natively with S-JPEGENC (where no rule reads its task: S-RECIMAGE), then REC_FILE natively. media: the packet's
  // Media, the drive REC_FILE records on (0, or 1 for the second slot's card: DevRec_Rec's apiRecInfo.slot[0], which REC_MAIN
  // copies there, docs/hle-gaps/4.8.md 4.8.12). media2 and mode: the packet's Media2 and RecordMediaMode (apiRecInfo's
  // slot[1] and the save mode, setting 1129, which REC_MAIN copies there too): with both cards in a double-slot mode
  // Media 0, Media2 1, and REC_FILE's double-slot record writes the file on both (docs/hle-gaps/4.8.md 4.8.14); else Media2
  // none. Returns the files' records {path, size, folder, number, cluster, stamp, clock, header, date}, Media's first
  record(jpeg, media = 0, media2 = NO_MEDIA, mode = 0) {
    const lab = this.lab, sim = lab.sim, R = this.R, P = R.packet.fields, who = this.image ? 'S-RECREQ' : 'S-RECIMAGE';
    // where TAKE's own fill does not write the shot's record the lab makes no .ORF and no .TIF: a picture that is one
    // alone is refused, RAW + JPEG's JPEG is recorded without its .ORF (S-NOORF; docs/model-survey.md finding 178)
    const lone = this.fill_types ? TYPE_JPEG : this.file_type();
    if (lone === TYPE_RAW || lone === TYPE_TIFF) throw new RecError(`${who}: a picture of the file type ${lone} (${TYPE_NAMES[lone]}) is not made on this body; choose a JPEG quality, or RAW + JPEG for its JPEG alone (docs/model-survey.md finding 178)`);
    if (!this.started) this.bring_up();
    if (!this.host && !this.waiting()) throw new RecError(`${who}: REC_FILE (task ${R.task.id}) is not waiting on its input`);
    if (this.image && !this.waiting(this.image.task.id)) throw new RecError(`${who}: REC_IMAGE (task ${this.image.task.id}) is not waiting on its queue`);
    const stream = encoderStream(jpeg);
    // (a High Res Shot's on a tripod before the OM-1: S-RELSEQ's eight frames, hires_shot)
    const eight = this.shot ? null : this.s.camapp?.release_tripod ?? null, high = eight && this.hires_shot(eight);
    const shot = high ? high.shot : this.shot_alloc();
    // S-RAWFRAME: the shot's Bayer buffer filled with the lab's pattern, before S-EXIFPRM and REC_PREPRO's place (a
    // multiple exposure's keeps its own: the sum, or a frame alone, docs/hle-gaps/4.3.md 4.3.89)
    // (a High Res Shot's on a tripod: the eight frames of its shots, tripod_raw; the shot is the first)
    const tripod = shot?.app ? this.s.camapp.takepic_tripod?.() ?? null : null;
    // (Focus Stacking's merge: its shots' ids, whose Bayer frames their own files left; the shot is the first)
    const stack = shot?.app ? this.s.camapp.takepic_stack?.() ?? null : null;
    // (a handheld one's: the frame its merge made, which REC takes from the bus in the place of the shot's own, 4.3.104)
    const hand = shot?.app ? this.s.camapp.takepic_hand_picture?.() ?? null : null;
    const highres = tripod !== null || hand !== null;
    const own_raw = !!shot && (this.raw_keep === shot.id || tripod !== null || stack !== null);
    const raw = hand ? { address: hand.merged, size: mergedBytes(hand.form), bus: true } : shot && this.raw_geometry() ? rawFrame(lab, shot, this.raw, own_raw ? null : undefined, sim.m.devices.bus) : null;
    if (raw && !raw.outside && !own_raw && !hand) for (const n of ['S-RAWFRAME', 'A-RAWFRAME-1']) this.ran.add(n);
    // S-RAWTHUMB: the shot's thumbnail, a reduction of S-RAWFRAME's pattern, for REC_PREPRO's white-balance step
    const wb = raw && this.wb_geometry(stack !== null) ? { thumb: rawThumb(lab, shot, this.raw, this.wb.thumb) } : null;
    if (wb) for (const n of ['S-RAWTHUMB', 'A-RAWTHUMB-1']) this.ran.add(n);
    const { x, clock, date, take, exposure } = this.exif_param(shot);
    // H-RECWB: REC_PREPRO's white-balance step in its place, after TAKE's fills and before REC_IMAGE
    // (for every shot of a High Res Shot's or a focus stack's packet, 0x5054f743..0x5054f775, D: the composition reads the
    // frames' gains)
    if (wb) for (const id of (stack ?? tripod?.map((t) => t.id) ?? []).slice(1)) this.wb_step({ id, record: lab.call(this.shot.record.fn, { d0: id }, null, null, 2000000).a0 >>> 0 }, MERGE_MODE);
    if (wb) Object.assign(wb, this.wb_step(shot, tripod || stack ? MERGE_MODE : STILL));
    // Dual Independent (RecordMediaMode 2, 3): REC_IMAGE's double-slot test (0x5053dd22, D, docs/hle-gaps/4.8.md 4.8.14)
    // makes a second image for the second slot where the shot record's second-slot image settings (+38000, +38016,
    // +38020; TAKE's shot record fill writes them for 2 and 3, 0x503bbb6f..0x503bbc23) differ from the first slot's
    // (+37998, +38014, +38018, which REC_IMAGE's task copies to REC's 0xa33232a2..a6 at 0x5053ddfa); with them alike
    // it is one image recorded on both cards, as Dual Same. Different, REC_IMAGE's task runs the image twice, the
    // second time with SlotNo 1 into BuffAddrDoubleSlot (docs/hle-gaps/4.8.md 4.8.24): image_native's second encode.
    // The double-slot test also wants neither file RAW (ExifFileType +288, ExifFileTypeDoubleSlot +290, which
    // REC_IMAGE copies from the shot record's +37896 and +37898); RAW on two cards is not read, so a slot whose file
    // type is not JPEG (0) stops there. The addresses here are E143's; each body's offsets are the rule's (dual_slot)
    let second = false, slots = null;
    if ((mode === 2 || mode === 3) && media2 !== NO_MEDIA) {
      if (!shot || !this.fills) throw new RecError(`${who}: Dual Independent (RecordMediaMode ${mode}) on a body whose shot record TAKE's own fill does not write (H-TAKEFILLS, H-SHOTALLOC): the second slot's image settings are not made`);
      const DS = dualFacts(), h = (o) => { const b = sim.read(x + o, 2); return b[0] | b[1] << 8; }, one = DS.one.map(h), two = DS.two.map(h);
      const types = DS.types.map(h);
      this.dual_settings = { one, two, types };
      second = one.some((v, i) => v !== two[i]);
      slots = types;
      if (second && !highres && types.some((t) => t !== TYPE_JPEG)) throw new RecError(`${who}: Dual Independent (RecordMediaMode ${mode}) with the slots' file types ${types.join(', ')} (the shot record's +${DS.types.join(', +')}; ${TYPE_JPEG} JPEG): RAW or TIFF on two cards is not read (docs/hle-gaps/4.8.md 4.8.24)`);
    }
    // the shot's file type, which TAKE's fill wrote from MODE_QUALITY and MODE_RAW: RAW and RAW + JPEG (4.8.36) on
    // one slot alone, either (a High Res Shot on both too, below), over S-RAWFRAME's frame or the scene's (S-ORFSCENE);
    // TIFF is not read
    let type = TYPE_JPEG;
    if (this.fills && shot) { const b = sim.read(x + dualFacts().types[0], 2); type = b[0] | b[1] << 8; }
    // (a focus stack's merge is a JPEG alone at RAW + JPEG and RAW too: REC_IMAGE leaves the RAW out, 0x5053dfb8, D)
    if (stack) type = TYPE_JPEG;
    // a High Res Shot on two cards (docs/hle-gaps/4.3.md 4.3.118): each slot's file type is its own with Dual Independent,
    // the first's for both else (0x5053defc..0x5053df18, D), and with RAW on either the frames are RAW + JPEG's
    // (0x5053df54..0x5053df92, D). REC_FILE's list has the pairs of JPEG and RAW + JPEG (0x5053e1a1..0x5053e202, D); RAW
    // alone in a pair is its own error (0x5053e1d3, 0x5053e205, 0x5053e21b, D), after which it has no files to write
    if (highres && media2 !== NO_MEDIA) {
      slots ??= [type, type];
      if (slots.some((t) => t !== TYPE_JPEG && t !== TYPE_RAWJPEG)) throw new RecError(`${who}: a High Res Shot of the file types ${slots.join(' and ')} for two cards: REC_FILE's list of files has none for RAW alone there and logs an error of its own (0x5053e21b, 0x5053e1d3, 0x5053e205; docs/hle-gaps/4.3.md 4.3.118)`);
      if (slots.includes(TYPE_RAWJPEG)) type = TYPE_RAWJPEG;
    } else slots = null;
    if (type !== TYPE_JPEG) {
      const no = (why) => { throw new RecError(`${who}: a picture of the file type ${type} (${TYPE_NAMES[type] ?? '?'}): ${why} (docs/hle-gaps/4.8.md 4.8.36)`); };
      if (type !== TYPE_RAW && type !== TYPE_RAWJPEG) no('not read');
      if (media2 !== NO_MEDIA && !highres) no(`Media ${media}, Media2 ${media2}: only one slot alone is read`);
      if (this.raw_facts().skip) no(`not read on this body: ${this.recraw.skip}`);
      if (!raw) no(`S-RAWFRAME is not in use (${this.raw_skip}): no frame to record`);
      if (raw.outside) no(`the shot's Bayer buffer ${h8(raw.address)} lies outside the lab's DRAM and the board's raw_bank: no frame written`);
      // (a frame of its own is the scene's too: a multiple exposure's, Live ND's, one with hot pixels; a High Res Shot's,
      // on a tripod or handheld, have the scene already and their own sentence, sources.mjs)
      if (!highres && (own_raw || (raw.levels = this.orf_scene(shot, wb)))) this.ran.add('S-ORFSCENE');
      if (this.cic_start()) this.s.settle('H-CICINIT');
      this.raw_pictures += 1;
    }
    // S-IMGDEV (OM_EMU_REC_WB=develop, docs/hle-gaps/4.3.md 4.3.122): the picture the library's run makes is computed from
    // this frame, which therefore needs the scene and its levels for a JPEG too. Not a merge's or a composition's, whose
    // frames the lab merges (A-HDRMERGE-1, S-HIRESCOMP, S-HANDCOMP, S-FOCUSDEV), nor a shot without a live view, nor
    // one whose buffer holds a frame of its own (raw_keep: Live ND, LIVE TIME, LIVE COMP, hot pixels), drawn at the
    // live view's detail; but for the sum REC made itself of a multiple exposure's frames (multi_sum), whose
    // development leaves unit 11 out on every body and reads the sum as it is (4.3.126), at that detail too
    this.develop = null; this.old_view = null;
    let summed = false;
    if (this.s.rec_wb_develop?.() && this.whole) this.old_view = this.develop_view(high);
    else if (this.s.rec_wb_develop?.()) {
      const native = this.image && !this.whole && this.run_window(), one = raw && !raw.outside && wb && !tripod && !stack && !hand && !this.s.camapp?.takepic_request?.(), sum = own_raw && this.raw_keep === shot.id && this.raw_sum, lone = native && one && (!own_raw || sum);
      if (lone && !sum && type === TYPE_JPEG && (raw.levels = this.orf_scene(shot, wb))) this.ran.add('S-ORFSCENE');
      if (lone && type === TYPE_RAW) this.st.log.push(['rec', `S-IMGDEV: the shot ${shot.id} has a RAW file alone: its preview is the lab's (A-STILLENC-1)`]);
      else if (lone && (sum || raw.levels)) { this.develop = new ImgDev(sim.m.devices.bus); summed = sum; }
      else this.st.log.push(['rec', `S-IMGDEV: the picture of the shot ${shot?.id ?? '?'} is the lab's: ${!native ? 'the image library\'s run is not native on this body' : !one ? 'not a still of one Bayer frame' : own_raw ? 'its Bayer frame is not the option\'s (Live ND, LIVE TIME, LIVE COMP or hot pixels)' : 'no live view at its capture'}`]);
    }
    const device = this.destination();
    if (this.host && device === CARD) throw new RecError(`${who}: a picture for the card while REC_FILE holds ${this.hosts.length} for the PC: only another for the PC behind them is read (docs/hle-gaps/4.10.md 4.10.16)`);
    // (RAW + JPEG on the card too: two files for the one reply, whose first the lab does not follow past the wait)
    if (device !== CARD && (media2 !== NO_MEDIA || (device === BOTH && type === TYPE_RAWJPEG))) throw new RecError(`${who}: a picture for the PC (RecordDevice ${device}) of the file type ${type} (${TYPE_NAMES[type] ?? '?'}), Media2 ${media2}: one card alone is read there, and RAW + JPEG for the PC alone (docs/hle-gaps/4.10.md 4.10.16)`);
    // (the record's own type stays the template's 0, the JPEG frame's: the header maker reads it and knows 0, 1 and 2
    // alone, D; with the shot's 5 there it logs and faults, X)
    if (lone === TYPE_RAWJPEG) {
      this.ran.add('S-NOORF');
      this.st.log.push(['rec', 'S-NOORF: a RAW + JPEG picture: its JPEG is recorded, its .ORF is not made on this body']);
    }
    if (hand && device !== CARD) throw new RecError(`${who}: a High Res Shot's picture for the PC (RecordDevice ${device}) not read (docs/hle-gaps/4.10.md 4.10.14)`);
    if (hand) hand.zoom = this.zoom_ratio(shot.id);
    if (hand?.form.bits === 14) this.ran.add('A-RAWFRAME-2');
    const pk = lab.alloc(new Uint8Array(R.packet.size), 4);
    const put = (field, fmt, v) => sim.write(pk + P[field], pack(fmt, v));
    put('pExifParam', '<I', x); put('HandleTarget', '<I', shot ? shot.id : SHOT); put('Mode', '<H', high ? MERGE_MODE : this.picture_mode ?? STILL); put('Media', '<H', media);
    if (high) this.hires_fields(high, pk);
    // (image_queue's bodies: the rules read no Command in the packet, and it stays 0)
    if (this.image && P.Command !== undefined) put('Command', '<I', STILL_COMMAND);
    // (RecordMediaMode: the fact's where the version's dump names it or its double-slot test reads it; a mode other than 0 on a version without it, or
    // a second Media there, is refused)
    if (P.RecordMediaMode !== undefined) put('RecordMediaMode', '<B', mode);
    else if (mode !== 0 || media2 !== NO_MEDIA) throw new RecError(`${who}: RecordMediaMode ${mode}, Media2 ${media2}: this body's packet (fact rec_file) has no RecordMediaMode`);
    if (this.frame) {       // the E118 family's packet: FileType a halfword, no second slot; RecordDevice on E118 only
      put('FileType', '<H', JPEG);
      if (P.RecordDevice !== undefined) put('RecordDevice', '<H', CARD);
    } else {
      // (null: the version's record path reads no such field, src/fw/facts.mjs recFileInline)
      if (P.Media2 !== null) put('Media2', '<H', media2);
      if (P.RecordDevice !== null) put('RecordDevice', '<H', device);
      put('FileType', '<B', JPEG);
    }
    // (an HDR merge, a focus stack: REC_MAIN's own packet of the application's request, over the fields above)
    const request = shot?.app ? this.s.camapp.takepic_request?.() ?? null : null;
    if (this.several) this.old_several(x, pk, this.several);
    else if (request) {
      // (an HDR merge at RAW + JPEG is two frames, the merge's JPEG and the .ORF of the second shot, 0x5053b2f4..0x5053b30e;
      // RAW alone is not to be had with it: the camera's quality list has it grey, X)
      if (!tripod && !hand && type !== TYPE_JPEG && type !== TYPE_RAWJPEG) throw new RecError(`${who}: an HDR merge of the file type ${type} (${TYPE_NAMES[type] ?? '?'}): the camera's menu offers a JPEG quality or RAW + JPEG with it (docs/hle-gaps/4.3.md 4.3.109)`);
      this.request_packet(pk, request, shot, media, media2, mode);
      if (!tripod && !stack) this.ran.add('A-HDRMERGE-1');
    }
    // (RAW alone: REC_IMAGE would make JPEGs over an .ORF's destination records, X; the camera's menu does not offer it)
    if (this.picture_mode === ART_MODE && (second || (type !== TYPE_JPEG && type !== TYPE_RAWJPEG))) throw new RecError(`${who}: the ART bracket with the file type ${type} (${TYPE_NAMES[type] ?? '?'})${second ? ' and a second image for the second slot' : ''}: only a JPEG quality and RAW + JPEG on one card are read (docs/hle-gaps/4.3.md 4.3.80, 4.3.109)`);
    // (the .ORF of an HDR merge holds the second shot alone, so its preview is that shot's picture, not the merge: the
    // update clears the merge's kind, +6140 of the record, for the RAW frame, 0x5053b57e..0x5053b582, 0x5053b63c)
    const one = request && type === TYPE_RAWJPEG ? this.s.camapp.takepic_one_jpeg() : null, preview = one ? encoderStream(one) : stream;
    const frames = !this.image ? 1 : this.picture_mode === ART_MODE ? artModes((a, n) => sim.read(a, n), x + this.art_at.list, this.art_at).length : this.frames(x);
    if (device !== CARD && (frames > 1 || request)) throw new RecError(`${who}: ${tripod ? "a High Res Shot's picture" : stack ? "a focus stack's picture" : request ? "an HDR merge's picture" : `a bracketed shot's ${frames} pictures`} for the PC (RecordDevice ${device}) not read (docs/hle-gaps/4.10.md 4.10.14)`);
    if (summed) this.sum_prepare(pk, x, wb);
    const { header, size, size2 = size, lost = false } = this.whole ? this.image_queue(pk, stream, take, frames, high, media2 === NO_MEDIA ? 1 : 2) : this.image ? this.image_native(pk, stream, take, exposure, shot, second, !!wb, type, frames, device, tripod, hand, stack, preview) ?? {} : this.image_lab(pk, stream);
    if (lost) return [];                                                            // (a focus stack without a picture)
    if (raw) this.images[this.images.length - 1].raw = raw;
    if (wb) this.images[this.images.length - 1].wb = wb;
    // (for the PC: the session goes on, since only the host's own operations end REC_FILE's wait; the file, where the
    // card gets one too, is registered after them, 0x50540060 before 0x50540084)
    if (device !== CARD) {
      // (the file from REC_FILE's context at its reply: a picture behind this one fills the context again)
      const held = this.hosts.at(-1), { finish } = held;
      let made = null;
      if (device === BOTH) held.run.replied = () => {
        const ctx = R.contexts[media];
        made = this.dcf_file(sim.u32(ctx + CTX.fnode) >>> 0, sim.u32(ctx + CTX.dcf) >>> 0, `its context ${h8(ctx)}`, media);
      };
      held.finish = () => {
        const { header: h, size: n, status } = finish(), files = [];
        if (shot && !shot.app) this.shot_free(shot);
        if (device === BOTH) {
          const file = { ...made, clock, header: h, date };
          if (file.size !== n) throw new RecError(`REC_FILE: the fnode's size ${file.size}, the packet's ${n}`);
          files.push(file);
        }
        this.pictures += 1;
        return { device, status, files };
      };
      return null;
    }
    if (shot && !shot.app) this.shot_free(shot);         // (S-TAKEPIC: the application frees its own shot; on E143
                                                         // after S-TAKEFREE's event, docs/hle-gaps/4.1.md 4.1.19)
    // (RAW, RAW + JPEG: the files REC_FILE registered, each read there: two packets go through the one context)
    if (type !== TYPE_JPEG) {
      const { files, encodes, results } = this.images.at(-1);
      // (a High Res Shot's three: made .ORF, .JPG, .ORI, written .ORI, .ORF, .JPG (4.3.103), so each by its extension, and the
      // .JPG first as an ordinary shot has it; its size is the one REC gave the library)
      // (two cards: each slot's files by its own type, the second slot's JPEG the second image where one was made)
      const want = highres ? [[media, 'jpeg'], ...(slots ? [[media2, second ? 'jpeg2' : 'jpeg']] : [])].flatMap(([drive, jpeg], k) => [[jpeg, '.JPG'], ['orf', '.ORF'], ['ori', '.ORI']]
        .filter(([, x]) => (slots?.[k] ?? type) !== (x === '.JPG' ? TYPE_RAW : TYPE_JPEG) && !(x === '.ORF' && type === TYPE_RAW)).map(([kind, x]) => ({ drive, kind, x }))) : null;
      const made = want ? want.map(({ kind }) => encodes.find((e) => e.kind === kind)) : encodes;
      const named = want ? want.map(({ drive, x }) => files.find((f) => f.drive === drive && f.path.endsWith(x))) : files;
      if (files.length !== made.length || named.some((f, i) => f?.size !== made[i]?.size)) throw new RecError(`REC_FILE: the files ${JSON.stringify(files)} for the images ${JSON.stringify(encodes)}`);
      this.pictures += 1;
      if (want) want.forEach(({ kind }, i) => { const { prim } = results[encodes.indexOf(made[i])]; if (prim) named[i].pixels = [prim.w, prim.h]; });
      return named.map((f, i) => ({ ...f, clock, header: made[i].header, date }));
    }
    // (a bracketed shot: each frame's file on each drive, as registered, in the frames' order; the second drive's is
    // the frame's second image where the slots' settings differ)
    if (frames > 1) {
      const { files, encodes } = this.images.at(-1), drives = media2 === NO_MEDIA ? [media] : [media, media2], per = second ? 2 : 1;
      const want = Array.from({ length: frames * drives.length }, (_, i) => {
        const f = Math.floor(i / drives.length), k = i % drives.length;
        return [drives[k], encodes[f * per + (second ? k : 0)].size];
      });
      if (JSON.stringify(files.map((f) => [f.drive, f.size])) !== JSON.stringify(want)) throw new RecError(`REC_FILE: the bracketed shot's files ${JSON.stringify(files)}, want [drive, size] ${JSON.stringify(want)}`);
      this.pictures += 1;
      return files.map((f) => ({ ...f, clock, header, date }));
    }
    // the file, from REC_FILE's context of the packet's Media (rec_file_record picks it by Media's value, the second
    // for 1: 0x5053ff29..0x5053ff37, D; its fnode and DCF block, storage.mjs REC's layouts); where rec_make_file keeps
    // the context on its stack (recFileInline: contexts null), from the fnode and the stamp it held at the
    // registration (image_lab); on the E118 family from the registration's block as FILECLBK replied to it
    // (frame_watch). Those two forms record on the first slot alone in the lab
    if ((this.frame || R.contexts === null) && media !== 0) throw new RecError(`REC_FILE: Media ${media} on a body whose REC version the lab records on the first slot alone`);
    // (REC_IMAGE natively there and on the E118 family: the file as FILECLBK answered its registration, image_queue)
    const queued = this.whole && R.contexts === null ? this.images.at(-1).files[0] : null;
    const kept = !this.frame && !queued && R.contexts === null ? this.context : null;
    if (!this.frame && !queued && R.contexts === null && !kept) throw new RecError('REC_FILE: its record step did not reach the registration');
    // the double-slot record fills the context of each drive (rec_file_record_DoubleSlot 0x5053f97d: Media's context
    // and the other, 0x5053fa3b..0x5053fa55, D) and records the same buffer on both where the second slot's own
    // (BuffAddrDoubleSlot) is 0, as a single encode leaves it (0x5053e40f..0x5053e421, D); after a second image the
    // second drive's file is that image's (BuffSizeDoubleSlot)
    const drives = media2 === NO_MEDIA ? [media] : [media, media2];
    const files = drives.map((d, k) => {
      const ctx = this.frame || queued || kept ? null : R.contexts[d];
      if (!this.frame && !queued && !kept && ctx === undefined) throw new RecError(`REC_FILE: no file context of Media ${d} is read on this body (fact rec_file contexts)`);
      const file = {
        ...(queued ? queued : this.frame ? this.records.at(-1).file
          : kept ? { ...this.dcf_file(kept.fnode, kept.dcf, 'its context at the registration'), stamp: kept.stamp }
            : this.dcf_file(sim.u32(ctx + CTX.fnode) >>> 0, sim.u32(ctx + CTX.dcf) >>> 0, `its context ${h8(ctx)}`, d)),
        clock, header, date,
      };
      const want = k ? size2 : size;
      if (file.size !== want) throw new RecError(`REC_FILE: the fnode's size ${file.size} on drive ${d}, the packet's ${want}${k ? ' (BuffSizeDoubleSlot)' : ''}`);
      return file;
    });
    this.pictures += 1;
    // (a High Res Shot's file has the size REC gave the library, not the lab's picture's)
    if (high) for (const f of files) f.pixels = [this.result.w, this.result.h];
    if (tripod || hand) { const { results } = this.images.at(-1); files.forEach((f, k) => { const { prim } = results[k && second ? 1 : 0]; f.pixels = [prim.w, prim.h]; }); }
    return files;
  }
  // Before the OM-1 (docs/model-survey.md finding 219): what a picture of several frames has in the shot's record x and
  // in REC's packet pk, on both routes (camapp.mjs record_several). what: 'hdr', the one picture of HDR1's or HDR2's
  // frames; 'multi', a multiple exposure's; 'art', an ART bracket's shot, a file a picture mode. TAKE's fills of these
  // fields are read by their form (src/fw/facts-bracket.mjs); where H-TAKEFILLS has run them (findings 211 and 221: all
  // 16) they are checked here, else written from the same settings, the ART bracket's list by TAKE's own function. The
  // packet of a merge has the Mode and the number of frames REC_MAIN copies from the application's request, whose block
  // the lab does not hand on here; REC_IMAGE's update makes the maker notes' merge of them (E144 0x503f2ce1..0x503f2d0e, D)
  old_several(x, pk, { what, frames = 0 }) {
    const lab = this.lab, sim = lab.sim, F = ruleOf(lab.image, 'severalFields', () => severalFields(lab.image)), P = this.R.packet.fields, own = this.before?.x === x;
    const read = (id) => lab.call(this.image.settings, { d0: id, d1: 0, a0: 0 }, null, null, 2000000).d0 & 0xFFFF;
    const put = (at, n, v, name) => {
      if (!own) { sim.write(x + at, n === 1 ? Uint8Array.of(v) : pack('<H', v)); return; }
      const b = sim.read(x + at, n), got = n === 1 ? b[0] : b[0] | b[1] << 8;
      if (got !== v) throw new RecError(`H-TAKEFILLS: the shot-record fill left the record's ${name} (+${at}) ${got}, want ${v}`);
    };
    const bytes = own ? null : sim.read(x, this.R.exif.size).slice();
    if (what === 'hdr') {
      put(F.hdr, 2, read(HDR_KIND), 'HDR kind'); put(F.kind, 1, KIND_MERGE, 'kind');
      sim.write(pk + P.Mode, pack('<H', MERGE_MODE)); sim.write(pk + F.count, pack('<H', frames));
      // (the plan's Tv, Av and Sv as the bracket started, their limits and step, from which REC_IMAGE makes the file's.
      // TAKE's own fill leaves the first three 0x7eee, no value: it copies what the AE module kept as the bracket
      // started, and that task does not run; the rest as here. X on seven of the 13; the E118 family has no such fields)
      const M = ruleOf(lab.image, 'mergedExposure', () => mergedExposure(lab.image)), E = this.exif_shot;
      if (M) for (const [at, v] of [[M.tv, E.tv], [M.av, E.av], [M.sv, E.sv], [M.tv_range[0], E.range[0]], [M.tv_range[1], E.range[1]], [M.av_range[0], E.limits[0]], [M.av_range[1], E.limits[1]], [M.step, E.step]]) sim.write(x + at, pack('<h', v));
      for (let k = 0; k < frames; k++) sim.write(pk + F.shots + 4 * k, sim.read(pk + P.HandleTarget, 4).slice());
      this.ran.add('A-HDRMERGE-1');
    } else if (what === 'multi') {
      put(F.frames, 1, read(MULTI_SET), 'frames of a multiple exposure'); put(F.auto, 1, read(MULTI_AUTO), 'Auto Gain');
      // (the maker note's MultipleExposureMode: the EXIF set's own, run by H-TAKEFILLS)
      if (!own && read(MULTI_ON) === 1) sim.write(x + F.mode, Uint8Array.of(sim.read(x + F.mode, 1)[0] | 2));
      if (frames > 1) this.ran.add('A-OLDSUM-1');
    } else {
      if (!own) lab.call(F.fill, { a0: x }, null, null, 5000000);
      this.art_at = { list: F.list, size: F.size };
      const modes = artModes((a, n) => sim.read(a, n), x + F.list, F);
      if (!modes.length) throw new RecError(`S-RECREQ: the ART bracket: TAKE's fill left no picture mode in the record's list (+${F.list})`);
      // (the list in the packet begins with the second picture: the first is the shot's own, E118
      // 0x504f31d2..0x504f31f3)
      if (F.modes !== null) sim.write(pk + F.modes, pack(`<${'H'.repeat(modes.length)}`, ...modes.slice(1), 0));
      this.art_modes_last = modes;
    }
    // (the image library's create is shown the record without them: encode_points)
    this.before = { x, bytes: own ? this.before.bytes : bytes, after: sim.read(x, this.R.exif.size).slice() };
  }
  // the Exif maker's lookup of the shot of a merge whose record it reads (0x503f92c3 on E144, D): the lab's packet
  // names its one shot for all of them. Under control camapp 1 no entry of TAKE's table is that shot's, so the lookup's
  // answer is S-RECREQ's: the record x. Returns the addresses hooked
  merge_lookup(pk, x) {
    const lab = this.lab, F = ruleOf(lab.image, 'severalFields', () => severalFields(lab.image)), id = lab.sim.u32(pk + this.R.packet.fields.HandleTarget) >>> 0;
    if (this.old_shot && this.s.camapp?.takepic_shot?.()) return [];
    lab.hook(F.lookup, (h, r) => { if (r.d0 >>> 0 !== id) lab.passthrough(r); else h.finish(r, { a0: x }); }, 'S-RECREQ');
    return [F.lookup];
  }
  // S-RECREQ for an HDR merge (docs/hle-gaps/4.3.md 4.3.79): the packet pk as REC_MAIN itself builds it from the
  // application's record request w ({reply queue, token, 16, parameter block}): its function run natively (fact
  // rec_request) with the message handed over at its receive, as REC_EXEC_MAIN's queue would give it. It copies the
  // block (the Mode, the frames' shots to +56.., their count, the progress callback, Media) and, for Mode 4108 with a
  // frame of kind 11, takes HandleTarget and pExifParam from the second shot (0x5053a003..0x5053a030). FileType, which
  // it does not write, stays S-RECREQ's. The packet must name the shot and the cards the lab records
  request_packet(pk, w, shot, media, media2, mode) {
    const lab = this.lab, sim = lab.sim, F = fact('rec_request', REC_REQUEST_E143), P = this.R.packet.fields, e0 = lab.kernel.errors.length;
    let given = 0, r;
    lab.hook(F.receive, (h, q) => {
      if (disasm(q.mdr) !== F.back) { lab.passthrough(q); return; }
      if (given++ || q.d1 !== 16) throw new RecError(`S-RECREQ: REC_MAIN's receive ${h8(F.receive)} asked ${given} times, for ${q.d1} bytes (want once, 16)`);
      sim.write(q.a0 >>> 0, pack('<IIII', ...w.map((v) => v >>> 0)));
      h.finish(q, { d0: 0 });
    }, 'S-RECREQ');
    try { r = lab.call(F.build, { d0: 0, a0: pk }, null, null, 2000000); } finally { lab.hooks.delete(runtime(F.receive)); }
    const u32 = (k) => sim.u32(pk + P[k]) >>> 0, u16 = (k) => { const b = sim.read(pk + P[k], 2); return b[0] | b[1] << 8; };
    const got = [r.d0 | 0, given, u32('HandleTarget'), u32('pExifParam'), u32('Command'), u16('Media'), u16('Media2'), sim.read(pk + P.RecordMediaMode, 1)[0]];
    const want = [1, 1, shot.id, shot.record, STILL_COMMAND, media, media2, mode], logs = this.logged(e0).map(([c]) => h8(c));
    if (got.some((v, i) => v !== want[i]) || logs.length) throw new RecError(`S-RECREQ: REC_MAIN's ${h8(F.build)} built a packet of [result, receives, HandleTarget, pExifParam, Command, Media, Media2, RecordMediaMode] ${got.map(h8).join(' ')}, want ${want.map(h8).join(' ')} (error logs: ${logs.join(' ') || 'none'})`);
    this.request_packets += 1;
  }
  // A recorded file by its fnode fn and its DCF block blk (storage.mjs REC's layouts) on the slot of Media media (the
  // file layer's letter 'C' + media): {path, size, folder, number, cluster, stamp}
  dcf_file(fn, blk, what, media = 0) {
    const sim = this.lab.sim, F = this.st.rec_layout(), dn = fn ? sim.u32(fn + F.f.dnode) >>> 0 : 0;
    if (!fn || !dn) throw new RecError(`REC_FILE: ${what} holds fnode ${h8(fn)}, folder ${h8(dn)}`);
    const w16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; }, names = this.st.f.names;
    return {
      path: `${String.fromCharCode(names.drive.charCodeAt(0) + media)}:\\DCIM\\${this.text(dn + F.d.name, 11)}\\${this.text(fn + F.f.name, 8)}.${this.text(fn + F.f.ext, 4)}`,
      size: sim.u32(fn + F.f.size) >>> 0, folder: w16(dn + F.d.number), number: w16(fn + F.f.number),
      cluster: sim.u32(fn + F.f.cluster) >>> 0, stamp: sim.u32(blk + DCF_STAMP) >>> 0,
    };
  }
  // (the E118 family) REC_FILE's run on a packet, watched: its requests to the file module, [code, status]
  // as FILECLBK replies to each (the message {reply queue, word, code, block}, fact storage's fileclbk.reply; a reply
  // of 0xfff0, the message put back, is not one), the file from the registration's block; its own cluster allocation
  // {drive, bytes, mode}; and its reply to the packet's ObjResponse, taken (S-RECIMAGE's packet; REC_IMAGE's own, files
  // given: image_queue takes the replies). A bracketed shot is a packet a frame, each its own run from its DCF open on.
  // files: each registered file is pushed there as well. Returns {runs, done}
  frame_watch(files = null) {
    const lab = this.lab, sim = lab.sim, R = this.R, st = this.st, C = st.f.rec.codes, P = R.packet.fields;
    const runs = [], next = () => { runs.push({ requests: [], allocs: [], reply: null, file: null }); return runs.at(-1); }, hooked = [st.f.fileclbk.reply, R.record.alloc];
    let run = next();
    const u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
    lab.observe(st.f.fileclbk.reply, (l, r) => {
      const msg = r.a0 >>> 0, code = sim.u32(msg + MSG.code) >>> 0, status = r.d0 & 0xFFFF;
      if (status === REQUEUE) return;
      if (code === C.open && run.requests.some(([c]) => c === C.open)) run = next();
      run.requests.push([code, status]);
      if (code !== C.register || status !== 0) return;
      const blk = sim.u32(msg + MSG.block) >>> 0;
      run.file = this.dcf_file(sim.u32(blk + DCF_FNODE) >>> 0, blk, `the registration's block ${h8(blk)}`);
      files?.push({ ...run.file, drive: 0 });                          // (dcf_file's media: the first slot, record's refusal)
    }, 'obs-rec-fileclbk');
    lab.observe(R.record.alloc, (l, r) => { run.allocs.push({ drive: r.d0 & 0xFFFF, bytes: r.d1 >>> 0, mode: sim.u32(r.a1 >>> 0) >>> 0 }); }, 'obs-rec-alloc');
    if (!files) hooked.push(R.reply.fn);
    if (!files) lab.hook(R.reply.fn, (h, r) => {
      if (disasm(r.mdr) !== R.reply.from) throw new RecError(`S-RECIMAGE: REC's reply ${h8(R.reply.fn)} from ${where(r.mdr)}: only REC_FILE's (return ${h8(R.reply.from)}) is taken`);
      const p = r.a0 >>> 0;
      run.reply = { status: r.d0 & 0xFFFF, free: u16(p + P.Free), dst: u16(p + P.Dst) };
      h.finish(r, { d0: 1 });
    }, 'S-RECIMAGE');
    return { runs, done: () => { for (const a of hooked) lab.hooks.delete(runtime(a)); } };
  }
  // (the E118 family) what REC_FILE did with a packet: its four requests in order, each answered 0, one allocation
  // of the file's bytes, the file registered, the reply with the status 0
  frame_check(run, size) {
    const C = this.st.f.rec.codes, want = [C.open, C.write, C.entry, C.register], rec = run.requests.filter(([c]) => [...want, C.cancel].includes(c));
    this.records.push(run);
    if (JSON.stringify(rec) !== JSON.stringify(want.map((c) => [c, 0])) || run.allocs.length !== 1 || run.allocs[0].bytes !== size || !run.file || run.reply?.status !== 0) {
      throw new RecError(`REC_FILE: its requests ${JSON.stringify(run.requests.map(([c, v]) => [`0x${c.toString(16)}`, `0x${v.toString(16)}`]))} (want the open, the chain write, the entry and the registration, each answered 0), its allocations ${JSON.stringify(run.allocs)} (want one of ${size} bytes), the file ${JSON.stringify(run.file)}, its reply ${JSON.stringify(run.reply)}`);
    }
  }
  // The frames REC_IMAGE makes of the shot whose record is x (docs/hle-gaps/4.3.md 4.3.70), as rec_bracket_entry
  // counts them (0x5053b321..0x5053b382, D; the offsets are fact rec_image's take, whose first five entries are the
  // bracket test's fields in this order): 1 where the two white-balance brackets (A-B +38074, G-M +38076) are off and
  // the ISO bracket's count (+38086) is 1, else the product of the A-B count (+38078), the G-M count (+38080) and the
  // ISO count. RAW + JPEG makes two images of each (its multiplier). A product of 0 is the last index 65535 there
  frames(x) {
    const [ab, gm, abs, gms, isos] = this.image.take.map(([, at, n]) => { const b = this.lab.sim.read(x + at, n); return n === 1 ? b[0] : b[0] | b[1] << 8; });
    if (ab === 0 && gm === 0 && isos === 1) return 1;
    const n = abs * gms * isos;
    if (n === 0) throw new RecError(`S-RECREQ: the shot record's bracket fields (A-B ${ab}, G-M ${gm}; the counts ${abs}, ${gms}, ISO ${isos}) give 0 frames, which REC_IMAGE would take as 65536 (docs/hle-gaps/4.3.md 4.3.70)`);
    return n;
  }
  // The files REC_FILE registers, pushed to `files` as FILECLBK replies (the caller deletes the hook at
  // fileclbk.reply). single: each object is one file, taken from the registration's fnode alone (image_queue: +40 of
  // E139's entry block is not the first cluster, X)
  watch_files(files, single = false) {
    const lab = this.lab, sim = lab.sim, u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
    // a directory entry's block (0x5054acea: +6 its drive (X), +16 its name, 8 + 3 characters, +24 the size, +40 the
    // first cluster), and the one registration of the DCF object (0x5054ae50), whose fnode holds the folder, the number
    // and the stamp of them all: RAW + JPEG is one object of two files, each frame of a bracketed shot an object of its
    // own. On two cards both entries come before both registrations (X), so an entry goes to the registration of its
    // drive
    const C = this.st.f.rec.codes, entries = [];
    lab.observe(this.st.f.fileclbk.reply, (l, r) => {
      const msg = r.a0 >>> 0, code = sim.u32(msg + MSG.code) >>> 0, blk = sim.u32(msg + MSG.block) >>> 0;
      if ((r.d0 & 0xFFFF) !== 0) return;
      if (code === C.entry) entries.push({ drive: u16(blk + DCF_ENTRY.drive), name: this.text(sim.u32(blk + DCF_ENTRY.name) >>> 0, 11), size: sim.u32(blk + DCF_ENTRY.size) >>> 0, cluster: sim.u32(blk + DCF_ENTRY.cluster) >>> 0 });
      if (code !== C.register) return;
      const drive = u16(blk + this.st.rec_layout().drive), f = { ...this.dcf_file(sim.u32(blk + DCF_FNODE) >>> 0, blk, `the registration's block ${h8(blk)}`, drive), drive };
      if (single) { files.push(f); return; }
      for (const e of entries.filter((x) => x.drive === drive)) files.push({ ...f, path: `${f.path.slice(0, f.path.lastIndexOf('\\') + 1)}${e.name.slice(0, 8)}.${e.name.slice(8)}`, size: e.size, cluster: e.cluster });
      entries.splice(0, entries.length, ...entries.filter((x) => x.drive !== drive));
    }, 'obs-rec-fileclbk');
  }
  // S-JPEGENC at rec_jpeg_make_image's inner points on the bodies recImage does not read (jpegPoints; docs/model-survey.md
  // finding 197): CreateParam, the image library's create, ImageParam up to its call of the parameter set,
  // recview_resize, rec_ImgPro_Jpeg_Result and the release run natively. The set is skipped with the status 0. In the
  // run's place, with its answer 0, the results go where the library's destination records say (record + 0 the address):
  // the lab's stream to the primary's, its reduction to the thumbnail's, each one's length into its record, and into the
  // primary's the width and height of the lab's picture (the record has the request's; I, as before, finding 178).
  // The packet asks for a view behind the primary too (PlayPic 1, which the firmware sets; a record of its own, 1024 x
  // 768 at 4:3, its address left 0 for the encoder to place, X): the lab makes none, as on E143 (4.3.58), so
  // Jpeg_Result's PlayPic test takes the arm for 0, whatever the packet says (view: what it said). Jpeg_Result makes
  // Size and the shot's record's fields from the results, which the release's entry compares. x: the shot's record, by
  // which the packet is known; done(packet, addr, size) at each release. Returns the addresses hooked
  encode_points(x, stream, done, high = null) {
    const lab = this.lab, sim = lab.sim, J = this.R.jpeg, M = J.image, own = this.R.packet.fields.pExifParam, F = this.result_at ??= jpegResultFields(lab.image, J);
    if (F.skip) throw new RecError(`S-JPEGENC: the Exif size and the thumbnail are not read on this body: ${F.skip}`);
    const E = this.points_at ??= jpegPoints(lab.image, J, F.result);
    if (E.skip) throw new RecError(`S-JPEGENC: the encoder's points are not read on this body: ${E.skip}`);
    // (S-EXIFPRM's crop area where ImageParam alone reads it: exif_param writes the header makers'. TAKE's own fills on
    // the E118 family write it, the selected focus point's place of 320 x 240, E120 0x5021735d)
    const B = this.before?.x === x ? this.before : null;
    if (E.area !== null && !B && !this.R.exif.crop.includes(E.area)) sim.write(x + E.area, pack('<HHHH', ...AF_AREA));
    const u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; }, u32 = (a) => sim.u32(a) >>> 0;
    const ours = (at, what) => { if (u32(at + own) !== x) throw new RecError(`S-JPEGENC: ${what} on a packet ${h8(at)} that is not the lab's (its record ${h8(u32(at + own))}, want ${h8(x)})`); };
    let handle = null, got = null, own_record = null, thumbnail = null;
    const bus = sim.m.devices.bus, store = (a, b) => (high ? bus.write(a, b) : sim.write(a, b));   // (the pool lies past the DRAM)
    // With TAKE's own fills on the 16 bodies before the OM-1 (take_fills_old) the record has the picture mode, by which
    // the library's create makes another constructor's request, whose memory the lab does not bring up (status 0x9ecf, X,
    // docs/model-survey.md finding 211): from make_image's entry to the parameter set's call it is shown the record
    // with the bytes the fills changed as they were before them (what was written since stays), with the still
    // constructor as until then, and TAKE's record is put back there with what the code between wrote. The library's
    // request only: the set and the run are stood in for on these bodies. ImageParam divides by the area's size there, so
    // the area is TAKE's in both
    const art = this.several?.what === 'art';
    let shown = null, first = null;
    if (B) lab.observe(J.make_image, () => {
      own_record = sim.read(x, B.bytes.length).slice();
      shown = own_record.map((v, k) => (v === B.after[k] && !(E.area !== null && k >= E.area && k < E.area + 8) ? B.bytes[k] : v));
      // (an ART bracket's later pictures: the first one's, before REC_IMAGE wrote the filters' own fields for them)
      if (art) shown = first ??= shown;
      sim.write(x, shown);
    }, 'obs-rec-create');
    const back = () => { if (own_record) { sim.write(x, sim.read(x, shown.length).map((v, k) => (v === shown[k] ? own_record[k] : v))); own_record = null; } };
    if (this.old_view) return [...(B ? [J.make_image] : []), ...this.encode_old(x, done, back)];
    lab.hook(E.set_call, (h, r) => {
      ours(u32(r.sp + E.packet), "ImageParam's call of the parameter set");
      back();
      handle = r.d0 >>> 0;
      h.skip_call({ ...r, d0: 0 });
    }, 'S-JPEGENC');
    lab.hook(E.run, (h, r) => {
      const at = r.a0 >>> 0, addr = u32(at + M.addr), id = u32(at + E.id), recs = (id + E.ctx + E.base) >>> 0;
      ours(at, 'the run');
      if (!id || id !== handle) throw new RecError(`S-JPEGENC: the run on the create's handle ${h8(id)}, the parameter set on ${handle === null ? 'none' : h8(handle)}`);
      if (high && !high.job) { this.hires_compose(high, at, (id + E.ctx) >>> 0); h.finish(r, { d0: 0 }); return; }
      const rec = (k) => { const a = (recs + E.size * sim.read(at + k, 1)[0]) >>> 0; return { at: a, addr: u32(a), w: u16(a + PRIMARY_W), h: u16(a + PRIMARY_W + 2) }; };
      const p = rec(E.prim), t = rec(E.thumb), D = high ? null : this.detail;
      if (D) stream = this.full_stream(p.at, E.len, [p.w, p.h], D.rows);
      if (high) {                                                      // (its size is the one REC gives the library, by the record's)
        const file = high.develop(p.w, p.h, stream);
        stream = file.stream; thumbnail = streamLike(stream, resized(file.small, [t.w, t.h]));
        if (!bus.span(p.addr, stream.length)) throw new RecError(`S-JPEGENC: a High Res Shot's stream of ${stream.length} bytes has no room at ${h8(p.addr)}`);
      }
      const [w, hh] = streamSize(stream), thumb = thumbnail ?? (!(t.w && t.h) ? null : D ? this.full_stream(t.at, E.len, [t.w, t.h], (size) => frameRows(D.frame, size), 'thumbnail') : thumbStream(stream, t.w, t.h));
      if (p.addr !== addr + J.header) throw new RecError(`S-JPEGENC: the primary's destination record ${h8(p.at)} gives the address ${h8(p.addr)}, not Addr ${h8(addr)} + HeaderSize ${J.header}`);
      if (!thumb || t.addr < addr || t.addr + thumb.length > addr + J.header) throw new RecError(`S-JPEGENC: the thumbnail's destination record ${h8(t.at)} gives ${t.w} x ${t.h} at ${h8(t.addr)}, ${thumb ? `whose ${thumb.length} bytes do not lie` : 'not a picture'} in the header area ${h8(addr)} + ${J.header}`);
      store(p.addr, stream);                                           // (the header maker runs after the encode)
      store(t.addr, thumb);
      for (const [d, n] of [[p, stream.length], [t, thumb.length]]) sim.write(d.at + E.len, pack('<I', n));
      sim.write(p.at + PRIMARY_W, pack('<H', w)); sim.write(p.at + PRIMARY_W + 2, pack('<H', hh));
      got = { w, h: hh, asked: [p.w, p.h], view: null, thumb: { at: t.addr - addr, len: thumb.length, w: t.w, h: t.h } };
      this.ran.add('S-JPEGENC');
      h.finish(r, { d0: 0 });
    }, 'S-JPEGENC');
    lab.hook(E.play.test, (h, r) => {
      if (got) got.view = r.d0 & 0xFFFF;
      sim.set_registers({ ...r, d0: 0, pc: runtime(E.play.none), fault: 0 });
    }, 'S-JPEGENC');
    lab.observe(E.release, (l, r) => {
      const at = r.a0 >>> 0, addr = u32(at + M.addr), size = u32(at + M.size), left = ['thumb', 'width', 'height'].map((f) => u32(x + F.tags[f]));
      ours(at, 'the release');
      if (high?.job && !high.job.released) { high.job.released = true; handle = null; return; }   // (the composition's: no result)
      if (!got) throw new RecError(`S-JPEGENC: rec_jpeg_make_image ${h8(J.make_image)} released its request before the run`);
      if (size !== J.header + stream.length || left.join() !== [got.thumb.len, got.w, got.h].join()) throw new RecError(`S-JPEGENC: rec_ImgPro_Jpeg_Result ${h8(F.result)} left Size ${size} and the thumbnail's length, the width and the height ${left.join(', ')}, want ${J.header + stream.length} and ${got.thumb.len}, ${got.w}, ${got.h}`);
      this.result = got; got = handle = null;
      done(at, addr, size);
    }, 'obs-rec-release');
    return [...(B ? [J.make_image] : []), E.set_call, E.run, E.play.test, E.release];
  }
  // S-IMGDEV on the bodies before the OM-1 (OM_EMU_REC_WB=develop; docs/model-survey.md finding 224): the view whose light
  // the still's Bayer frame has, or null with the reason in the log, where the lab's picture is recorded
  develop_view(high) {
    const FULL_ASPECT = 1;                            // (4:3, the setting's value: test_aspect_old.mjs SIZES)
    const pipe = this.lab.sim.m.devices.imgpipeold, view = this.s.camapp?.raw_view() ?? null, F = (this.levels_at ??= ruleOf(this.lab.image, 'stillLevels', () => stillLevels(this.lab.image)));
    const why = !pipe ? 'the board has no pipeline block the lab models' : high || this.several ? 'not a still of one Bayer frame' : !view || view.picture ? 'no live view at its capture' : this.aspect() !== FULL_ASPECT ? 'an aspect ratio other than 4:3, whose part of the frame is not read' : F.skip ?? null;
    if (why === null) return view;
    this.st.log.push(['rec', `S-IMGDEV: the picture is the lab's: ${why}`]);
    return null;
  }
  // ... and the library's own run of it: encode_points' place, with the parameter set, the run and Jpeg_Result native. The
  // shot's record gets the levels that its fills left 0 on these bodies (A-OLDLEVELS-1), the pipeline block's goes are
  // read by imgdevold.mjs, whose Bayer frame is the view's by the same levels, and the results are the library's
  encode_old(x, done, back) {
    const OLD_GAINS = [264, 128, 128, 225];           // (A-OLDLEVELS-1: what E143's own step finds for the lab's light, X)
    const lab = this.lab, sim = lab.sim, J = this.R.jpeg, M = J.image, own = this.R.packet.fields.pExifParam, F = this.result_at, E = this.points_at, L = this.levels_at;
    const pipe = sim.m.devices.imgpipeold, view = this.old_view, bare = rawView({ ...view, window: null }), u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; }, u32 = (a) => sim.u32(a) >>> 0;
    const ours = (at, what) => { if (u32(at + own) !== x) throw new RecError(`S-IMGDEV: ${what} on a packet ${h8(at)} that is not the lab's (its record ${h8(u32(at + own))}, want ${h8(x)})`); };
    const levels = { black: COMMON_BLACK / 4, white: 4095, wb: OLD_GAINS }, wh = this.picture_size();
    // (the library reads them at the create, before the set)
    for (let k = 0; k < 4; k++) { sim.write(x + L.black + 2 * k, pack('<H', COMMON_BLACK)); sim.write(x + L.gains + 2 * k, pack('<H', levels.wb[k])); }
    sim.write(x + L.clip, pack('<H', levels.white));
    this.ran.add('A-OLDLEVELS-1');
    let recs = null;
    lab.observe(E.set_call, (l, r) => {
      ours(u32(r.sp + E.packet), "ImageParam's call of the parameter set");
      back();
      recs = ((r.d0 >>> 0) + E.ctx + E.base) >>> 0;
    }, 'obs-rec-set');
    lab.observe(E.run, (l, r) => {
      ours(r.a0 >>> 0, 'the run');
      this.develop = pipe.still = new ImgDevOld(pipe, (G) => { this.ran.add('S-ORFSCENE'); this.ran.add('A-RAWSCENE-1'); return this.sensor_frame(bare.view, G, levels, [0, 0], bare.noise, undefined, wh); });
    }, 'obs-rec-run');
    lab.observe(E.release, (l, r) => {
      const at = r.a0 >>> 0, D = this.develop, addr = u32(at + M.addr), size = u32(at + M.size), rec = (k) => { const a = (recs + E.size * sim.read(at + k, 1)[0]) >>> 0; return { at: a, addr: u32(a), w: u16(a + PRIMARY_W), h: u16(a + PRIMARY_W + 2), len: u32(a + E.len) }; };
      ours(at, 'the release');
      pipe.still = null; pipe.fresh();
      if (D?.refused) throw new RecError(`S-IMGDEV: the picture is not computed (docs/model-survey.md finding 224; without OM_EMU_REC_WB=develop the lab's is recorded): ${D.refused}`);
      const p = rec(E.prim), t = rec(E.thumb), made = D?.streams.filter((s) => s.what === 'primary').at(-1);
      if (!made || made.at !== p.addr || made.bytes !== p.len || made.w !== p.w || made.h !== p.h) throw new RecError(`S-IMGDEV: the primary's destination record ${h8(p.at)} has ${p.len} bytes of ${p.w} x ${p.h} at ${h8(p.addr)}, the block wrote ${made ? `${made.bytes} of ${made.w} x ${made.h} at ${h8(made.at)}` : 'none'}`);
      this.result = { w: p.w, h: p.h, asked: [p.w, p.h], view: u16(at + E.play.at) & 0xff, thumb: { at: t.addr - addr, len: t.len, w: t.w, h: t.h }, developed: D.computed, repeats: D.repeats, passes: D.passes };
      for (const n of ['S-IMGDEV', 'A-DEMOSAIC-1', 'A-IMGDEV-1', 'A-IMGDEV-2', 'A-IMGDEV-3', ...(D.overs ? ['A-IMGDEV-5'] : []), ...D.ran]) this.ran.add(n);
      D.picture = null;                                 // (about 130 MB: not read later)
      done(at, addr, size);
    }, 'obs-rec-release');
    return [E.set_call, E.run, E.release];
  }
  // S-RECREQ's post of the packet pk to REC_IMAGE's queue (REC_PREPRO's post; on E146 and E147 REC_RAWNR's, or with
  // H-RECRAWNR REC_PREPRO's to that task's queue, which posts it on),
  // REC_IMAGE's task natively with S-JPEGENC's encode (the lab's stream), REC_FILE natively, S-RECREQ's reply taken;
  // lab time runs until the reply and both tasks wait again. Returns {header, size} as REC_FILE's packet has them at
  // its reply. two: Dual Independent with the slots' settings different (record): REC_IMAGE's task makes the image a
  // second time for the second slot (docs/hle-gaps/4.8.md 4.8.24: its switch sets SlotNo 1 and puts the second slot's
  // settings in the shot record's first-slot fields, then the image's make and mode step run again), so S-JPEGENC
  // encodes twice, the second time with SlotNo 1, and REC_FILE's packet has the second image at BuffAddrDoubleSlot /
  // BuffSizeDoubleSlot (returned as size2). set: the image library's parameter set natively (after H-RECWB's gains, the
  // divisor it needs), its status required 0; else skipped with the status 0 (S-JPEGENC)
  // type: the shot's file type; RAW: one frame, the .ORF (rec_raw_exec); RAW + JPEG: two, the JPEG's, then the .ORF's,
  // each its own packet to REC_FILE (docs/hle-gaps/4.8.md 4.8.36). For the .ORF S-JPEGENC writes the lab's stream as
  // the preview and its reduction as the thumbnail at rec_ImgPro_Orf_Result's entry, which then runs natively; the
  // strip is S-CIC's coded frame, or the firmware's uncompressed copy of it where that is longer than the limit
  // preview: the .ORF's preview where it is not the lab's stream (an HDR merge's second shot, 4.3.109)
  // frames: a bracketed shot's count (frames()): the loop makes each frame from the one exposure, with its own file
  // (each RAW + JPEG frame a JPEG, then an .ORF; each Dual Independent frame both slots' images, SlotNo 0 then 1:
  // 0x5053dfd2 puts the first slot's settings back at each frame's start), and REC_FILE replies once, for the last
  // device: RecordDevice; for the PC REC_FILE waits for the host's operations, up to 60 s (0x518852aa) or, with the
  // card, with no limit (0x50552565), so the picture is left there (hosts) and null returned: host_done ends it. A
  // picture behind another one for the PC is left once REC_IMAGE has made it and posted it to REC_FILE's queue
  // tripod: a High Res Shot's frames (tripod_raw's results), or null: REC_IMAGE runs the library twice (docs/hle-gaps/4.3.md
  // 4.3.97), kind 6 first, natively with S-HIRESCOMP for the DSP, then kind 7, the development, which S-JPEGENC stands in for
  // as a still's; its stream is made at Jpeg_Result's entry from the composed frame in REC's buffer, at the size of the
  // primary's record. RAW + JPEG (docs/hle-gaps/4.3.md 4.3.103; handheld too, 4.3.118): three frames of the loop
  // (0x5053b317), the .ORF of the composed frame right after kind 6 (0x505500a3), the JPEG, then the .ORI, the first
  // frame's own .ORF (rec_raw_exec 0x5054fba1); one packet to REC_FILE after the third, which writes .ORI, .ORF and
  // .JPG (0x505400b4) as one DCF object.
  // RAW alone: one frame, the .ORI, and nothing composed (rec_raw_exec 0x5054fc16..0x5054fc2f, 4.3.118).
  // hand: a handheld High Res Shot's merge, or null: a still's one run of the library, over the merged frame
  // (docs/hle-gaps/4.3.md 4.3.104), whose stream is made from that frame before it (its .ORI is of the shot's own
  // buffer, the first frame, 0x505501f8..0x5055020a). stack: a focus stack's shots, or null: the library's own run (its kind
  // 5) makes the picture, with what it asks of the units answered by focusrun.mjs (S-FOCUSDEV, 4.3.123)
  image_native(pk, stream, take, exposure, shot, two = false, set = false, type = TYPE_JPEG, frames = 1, device = CARD, tripod = null, hand = null, stack = null, preview = stream) {
    const lab = this.lab, sim = lab.sim, R = this.R, J = R.jpeg, P = R.packet.fields, I = this.image, who = 'S-RECREQ';
    const highres = tripod !== null || hand !== null, composes = tripod !== null && type !== TYPE_RAW;
    const imgpro = lab.sim.m.devices.imgpro, runs0 = imgpro?.runs ?? 0, first = stream;
    const alive = lab.alloc(new Uint8Array(4), 4);
    sim.write(alive, pack('<I', 1));
    sim.write(pk + I.alive, pack('<I', alive));
    const u32 = (p, f) => sim.u32(p + P[f]) >>> 0;
    // S-JPEGENC, in REC_IMAGE's task, for this packet only (the header maker runs after it): the lab's stream at the
    // image's address and its Size, which are the packet's, or where the body keeps them in REC_IMAGE's image record
    // (E146, E147), the record's the packet points at. Inside rec_jpeg_make_image, at the rule's points: ImageParam's
    // call of the library's parameter set skipped with the status 0, the run returning 0 and Jpeg_Result writing the
    // stream and Size, the rest of rec_jpeg_make_image natively
    const E = I.encode, M = J.image, DS = two ? dualFacts() : null;
    // SlotNo: the packet's, or where the body keeps it in REC_IMAGE's image record (E146, E147), the record's
    const slotNo = (at) => sim.read((DS.slot.record === null ? at : sim.u32(at + DS.slot.record) >>> 0) + DS.slot.at, 1)[0];
    const c = sim.read(runtime(E.set_call), 7);
    if (c[0] !== 0xDD || ((E.set_call + (c[1] | c[2] << 8 | c[3] << 16 | c[4] << 24)) >>> 0) !== E.set) throw new RecError(`S-JPEGENC: ${h8(E.set_call)} is not ImageParam's call of the parameter set ${h8(E.set)}`);
    const run = { task: null, encoded: 0, set: 0, set_status: [], run: 0, run_status: [], window: 0, backs: [], id: 0, handle: 0, released: 0, addr: null, reply: null, errlog: null, encodes: [], results: [],
      shot: u32(pk, 'HandleTarget'), second: DS, replied: null };
    // (RAW + JPEG: the second frame's packet names REC's own copy of the shot's record, 0x505422bc..d0, so the shot's
    // id)
    const own = type === TYPE_RAWJPEG ? 'HandleTarget' : 'pExifParam';
    const ours = (at, what) => { if (u32(at, own) !== u32(pk, own)) throw new RecError(`S-JPEGENC: ${what} on a packet ${h8(at)} that is not S-RECREQ's`); };
    // the image: the packet, or REC_IMAGE's image record the packet points at
    const image = (at) => (M.record ? sim.u32(at + M.record.at) >>> 0 : at);
    // S-JPEGENC's results where Jpeg_Result reads them (docs/hle-gaps/4.3.md 4.3.58; the part the rule reads,
    // jpegResultTail): at its entry, the lab's stream at the primary's address (Addr + HeaderSize, checked) and its
    // length in the primary's destination record, the lab's thumbnail of the record's size at the thumbnail's address
    // (inside the header area, checked) and its length in its record; Jpeg_Result then runs natively but for the part
    // from the PlayPic test to the 51200-byte copy's Size, in which Size is set to HeaderSize + the stream's length (no
    // preview, no copy), and its tail writes the EXIF record's thumbnail length, width and height from the records
    const T = this.jpeg_tail(), u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
    let thumbnail = null;
    // (--jpeg full: a High Res Shot's own file has all its detail already, 4.3.102)
    const D = tripod || hand ? null : this.detail;
    // (a High Res Shot's buffers and a focus stack's are the pool's, which the CPU sees through the bus window alone)
    const big = [tripod, hand, stack].some(Boolean), load = (a, n) => { if (!big) return sim.read(a, n); const b = new Uint8Array(n); sim.m.devices.bus.read(a, b); return b; };
    const store = big ? (a, b) => sim.m.devices.bus.write(a, b) : (a, b) => sim.write(a, b);
    const develop_hand = (at) => {
      if (this.job8_pass !== null && !hand.pass) throw new RecError(`S-JPEGENC: a handheld High Res Shot's development before the library's pass over its merged frame (${h8(this.job8_pass)})`);
      const img = image(at), prim = (sim.u32(img + E.id) + T.ctx + T.base + T.size * sim.read(img + T.prim, 1)[0]) >>> 0;
      stream = streamLike(stream, this.hand_picture(hand, [u16(prim + T.w), u16(prim + T.h)]));
    };
    // the lengths in the records p, the lab's stream `want`, and t, a thumbnail between lo and hi: what the codec wrote
    const written_streams = (what, p, t, want, lo, hi, whose = "lab's") => {
      const [pn, tn] = [p, t].map((q) => sim.u32(q.at + T.len) >>> 0), got = pn === want.length ? load(p.addr, pn) : [], small = tn && t.addr + tn <= hi ? load(t.addr, tn) : [];
      if (t.addr < lo || !(got.length && want.every((v, i) => got[i] === v)) || small[0] !== 0xff || small[1] !== 0xd8 || small[tn - 2] !== 0xff || small[tn - 1] !== 0xd9) throw new RecError(`S-STILLENC: after the run ${what} record ${h8(p.at)} gives ${pn} bytes at ${h8(p.addr)} (the ${whose} stream has ${want.length}), the thumbnail's ${h8(t.at)} ${tn} at ${h8(t.addr)}: not the streams the codec wrote`);
      return [pn, tn];
    };
    const supply = (at) => {
      const img = image(at), addr = sim.u32(img + M.addr) >>> 0, recs = (sim.u32(img + E.id) + T.ctx + T.base) >>> 0;
      const rec = (k) => (recs + T.size * sim.read(img + k, 1)[0]) >>> 0, prim = rec(T.prim), th = rec(T.thumb);
      const p = { at: prim, addr: sim.u32(prim) >>> 0, w: u16(prim + T.w), h: u16(prim + T.h) }, t = { at: th, addr: sim.u32(th) >>> 0, w: u16(th + T.w), h: u16(th + T.h) };
      if (p.addr !== addr + J.header) throw new RecError(`S-JPEGENC: the primary's destination record ${h8(prim)} gives the address ${h8(p.addr)}, not Addr ${h8(addr)} + HeaderSize ${J.header}`);
      if (merge) {                                                                 // (S-FOCUSDEV's, as natively below)
        written_streams("the primary's", p, t, merge.stream, addr, addr + J.header);
        run.results.push({ prim: { ...p, len: merge.stream.length }, thumb: { ...t, len: sim.u32(th + T.len) >>> 0 } });
        return;
      }
      if (native) {
        // the run went through: the library's own copy put the lengths into the records (0x5049480d..0x50494876) and the
        // codec wrote the streams (S-STILLENC); nothing is written here, only checked
        if (develop) stream = develop.stream ?? new Uint8Array(0);                    // (the one computed)
        const [pn, tn] = written_streams("the primary's", p, t, stream, addr, addr + J.header, develop ? 'computed' : "lab's");
        if (develop) {
          if (D) D.size = [p.w, p.h];
          this.ran.add('S-IMGDEV'); if (develop.picture?.passes) this.ran.add('A-IMGDEV-6');
          for (const n of ['A-DEMOSAIC-1', 'A-YCNR-1', 'A-IMGDEV-1', 'A-IMGDEV-2', 'A-IMGDEV-3', 'A-IMGDEV-4']) this.ran.add(n);
        }
        run.results.push({ prim: { ...p, len: pn }, thumb: { ...t, len: tn }, native: true, ...(develop && { developed: develop.computed, repeats: develop.repeats }) });
        return;
      }
      if (tripod) {
        const J = dsp.state.job;
        if (J === null || dsp.state.ended !== 1 || (J.status === 0 && this.job8_pass !== null && !dsp.state.pass)) throw new RecError(`S-JPEGENC: a High Res Shot's development before its composition was made (${JSON.stringify(dsp.state)})`);
        const file = this.tripod_file(dsp.state, [p.w, p.h], tripod[0], stream), bus = sim.m.devices.bus, over = (a) => p.addr < a + frameBytes(dsp.state.form) && p.addr + file.stream.length > a;
        if (!bus.span(p.addr, file.stream.length) || over(dsp.state.job.to) || over(dsp.state.frame)) throw new RecError(`S-JPEGENC: a High Res Shot's stream of ${file.stream.length} bytes has no room at ${h8(p.addr)}`);
        stream = file.stream; thumbnail = streamLike(stream, resized(file.small, [t.w, t.h]));
      }
      if (D) {                                                                       // (each image its own: Dual Independent, a bracket)
        stream = this.full_stream(prim, T.len, [p.w, p.h], D.rows);
        thumbnail = t.w && t.h ? this.full_stream(th, T.len, [t.w, t.h], (size) => frameRows(D.frame, size), 'thumbnail') : null;
      }
      thumbnail ??= t.w && t.h ? thumbStream(stream, t.w, t.h) : null;
      if (!thumbnail || t.addr < addr || t.addr + thumbnail.length > addr + J.header) throw new RecError(`S-JPEGENC: the thumbnail's destination record ${h8(th)} gives ${t.w} x ${t.h} at ${h8(t.addr)}, ${thumbnail ? `whose ${thumbnail.length} bytes do not lie` : 'not a picture'} in the header area ${h8(addr)} + ${J.header}`);
      store(addr + J.header, stream);
      sim.write(prim + T.len, pack('<I', stream.length));
      store(t.addr, thumbnail);
      sim.write(th + T.len, pack('<I', thumbnail.length));
      run.results.push({ prim: { ...p, len: stream.length }, thumb: { ...t, len: thumbnail.length } });
    };
    const encode = (at) => {
      const img = image(at), addr = sim.u32(img + M.addr) >>> 0;
      sim.write(img + M.size, pack('<I', J.header + stream.length));
      run.encoded += 1; run.addr = addr;
      this.ran.add('S-JPEGENC');
      run.task = lab.lt.current() === lab.nk.tcb(I.task.id) ? I.task.id : null;
      // (each encode's SlotNo: read only where a second image is made)
      run.encodes.push({ addr, size: J.header + stream.length, slot: two ? slotNo(at) : null, task: run.task });
    };
    // rec_ImgPro_Orf_Result's preview and thumbnail
    const shotKinds = type === TYPE_RAWJPEG ? (highres ? ['orf', 'jpeg', 'ori'] : ['jpeg', 'orf']) : type === TYPE_RAW ? [highres ? 'ori' : 'orf'] : ['jpeg'], orf = type === TYPE_JPEG ? null : this.recraw;
    // (the ART bracket: the .ORF behind the first mode's JPEG, a JPEG for each other mode, 0x5053b471..0x5053b4c8)
    const kinds = Array.from({ length: frames }, (_, k) => k && this.picture_mode === ART_MODE ? ['jpeg'] : shotKinds).flat().flatMap((k) => k === 'jpeg' && two ? [k, 'jpeg2'] : [k]), listed = orf || frames > 1, isJpeg = () => kinds[run.encodes.length]?.startsWith('jpeg');
    const cic = orf ? sim.m.devices.cic : null, cic0 = cic?.runs ?? 0, files = [];
    const room = orf ? lab.call(I.settings, { d0: orf.orf.room, d1: orf.orf.room_ctx, a0: 0 }, null, null, 2000000).d0 >>> 0 : 0;
    // the .ORF's preview and thumbnail records, and the preview (made once: the codec is given it before the run, natively)
    const orfView = (at) => {
      const composed = highres && kinds[run.encodes.length] === 'orf';
      const img = image(at), addr = sim.u32(img + M.addr) >>> 0, recs = (sim.u32(img + E.id) + T.ctx + T.base) >>> 0;
      const rec = (k) => { const a = (recs + T.size * sim.read(img + k, 1)[0]) >>> 0; return { at: a, addr: sim.u32(a) >>> 0, w: u16(a + T.w), h: u16(a + T.h) }; };
      const v = rec(orf.orf.prev), t = rec(orf.orf.thumb);
      if (orfView.made?.encode === run.encodes.length) return { addr, v, t, view: orfView.made.view };
      // (a High Res Shot's .ORF: the composed picture at the record's size; its .ORI, a frame's own, as a still's)
      const view = D && !native && preview === first ? this.full_stream(v.at, T.len, [v.w, v.h], D.rows, 'preview') : composed ? streamLike(preview, hand ? this.hand_picture(hand, [v.w, v.h]) : resized(this.tripod_file(dsp.state, [v.w, v.h], tripod[0], preview).small, [v.w, v.h])) : preview;
      orfView.made = { encode: run.encodes.length, view };
      return { addr, v, t, view };
    };
    const supplyOrf = (at) => {
      const kind = kinds[run.encodes.length], O = orf.orf, { addr, v, t, view } = orfView(at);
      if (v.addr !== addr + O.preview || view.length > room) throw new RecError(`S-JPEGENC: the .ORF's preview record ${h8(v.at)} gives the address ${h8(v.addr)}, want Addr ${h8(addr)} + ${O.preview}; the preview's ${view.length} bytes, its room ${room}`);
      const done = () => {
        run.encoded += 1;
        run.task = lab.lt.current() === lab.nk.tcb(I.task.id) ? I.task.id : null;
        run.encodes.push({ kind, addr, slot: null, task: run.task });
      };
      if (native) {
        // (as in supply; the file is made of the codec's streams, but for the preview's picture A-STILLENC-1)
        const [vn, tn] = written_streams("the .ORF's preview's", v, t, view, addr, v.addr);
        run.results.push({ preview: { ...v, len: vn }, thumb: { ...t, len: tn }, native: true });
        this.ran.add('S-JPEGENC');
        done();
        return;
      }
      const small = !(t.w && t.h) ? null : D && preview === first ? this.full_stream(t.at, T.len, [t.w, t.h], (size) => frameRows(D.frame, size), 'thumbnail') : thumbStream(view, t.w, t.h);
      if (!small || t.addr < addr || t.addr + small.length > v.addr) throw new RecError(`S-JPEGENC: the .ORF's thumbnail record ${h8(t.at)} gives ${t.w} x ${t.h} at ${h8(t.addr)}, not a picture before the preview ${h8(v.addr)}`);
      for (const [q, b] of [[v, view], [t, small]]) { store(q.addr, b); sim.write(q.at + T.len, pack('<I', b.length)); }
      run.results.push({ preview: { ...v, len: view.length }, thumb: { ...t, len: small.length } });
      this.ran.add('S-JPEGENC');
      done();
    };
    const hooked = [E.set_call, E.run, E.result, T.start, E.release, ...(set ? [E.set_call + 7] : []), ...(orf ? [orf.orf_result] : []), ...(listed ? [this.st.f.fileclbk.reply] : [])];
    if (orf) {
      lab.hook(orf.orf_result, (h, r) => { const at = r.a0 >>> 0; ours(at, 'rec_ImgPro_Orf_Result'); supplyOrf(at); lab.passthrough(r); }, 'S-JPEGENC');
    }
    if (listed) {
      this.watch_files(files);
    }
    // the firmware's error logs from the post to the parameter set's call (ImageParam's sources, docs/hle-gaps/4.3a.md
    // 4.3.4): [code, caller] each; and the handle ImageParam hands the set (d0, loaded from the image right before the
    // call, the rule's form), which the run's read at the rule's id must match
    const e0 = lab.kernel.errors.length;
    lab.hook(E.set_call, (h, r) => {
      ours(sim.u32(r.sp + E.packet) >>> 0, "ImageParam's call of the parameter set");
      run.set += 1; run.handle = r.d0 >>> 0;
      run.errlog = lab.kernel.errors.slice(e0).map(([c, , , w]) => [h8(c), /disasm (0x[0-9a-f]+)/.exec(w)?.[1] ?? w]);
      if (set) lab.passthrough(r);
      else h.skip_call({ ...r, d0: 0 });
    }, set ? 'obs-rec-set' : 'S-JPEGENC');
    // (natively: the set's status where ImageParam takes it back, the instruction after the call)
    if (set) lab.observe(E.set_call + 7, (l, r) => { run.set_status.push(r.d0 & 0xFFFF); }, 'obs-rec-set-status');
    // S-HIRESCOMP, and the first of a High Res Shot's two runs of the library
    // S-FOCUSDEV: what the library's own run of a focus stack asks of the units (focusrun.mjs)
    // (the size is asked here: the run's hooks stand inside another call of the lab's)
    const pixels = stack ? this.picture_size() : null, merge = this.stack_run = stack ? this.focus_run(stack, (frame, size) => {
      const view = this.s.camapp.picture_view, small = frame[0] > SHOWN ? resized(frame, [SHOWN, 2 * Math.round(SHOWN / 2 * frame[1] / frame[0])]) : frame;
      if (view) view.picture = small;                                              // (what the camera shows of it from here on)
      if (D) D.frame = small;
      return stream = D ? this.full_stream(run.prim, T.len, size, (to) => frameRows(frame, to)) : streamLike(first, resized(frame, pixels));
    }) : null;
    if (merge) hooked.push(...merge.start());
    const dsp = tripod ? this.tripod_job(tripod, type) : null, passes = composes ? 2 : 1;
    if (hand) hooked.push(...this.composed_pass(`S-HANDCOMP: the merged frame of the shot ${hand.id}`, hand, () => true, hand.frames[0].address, type === TYPE_RAW));
    // (REC's writers of the header map the buffer into the bus window natively, src/dev/bus.mjs; their two cache flushes
    // there, facts-system.mjs windowFlushes)
    if (stack && this.flushes_read() === null) throw new RecError("S-FOCUSDEV: no rule finds the functions that move the bus window, through which REC writes the merged file (docs/hle-gaps/4.3.md 4.3.105)");
    const flush = big ? lab.wrap(K_CFLUSH, (prev) => (h, r) => this.window_flushes.includes(disasm(r.mdr)) ? (strictCacheFlush(), h.finish(r)) : prev(h, r), 'K-CFLUSH') : null;
    // the run: S-JPEGENC's (returning 0), or natively where H-RECWB's set runs and H-WINDOW's forms are read
    // (S-IMGPRO11 for its first pixel unit; its status taken where the run returns, docs/hle-gaps/4.3.md 4.3.20; the
    // pipeline block's still program kept as storage, S-PIPESTILL, and unit 12, S-IMGPRO12: 4.3.23)
    // (a focus stack's is native too, but for its units: S-FOCUSDEV)
    const native = set && !tripod && !stack ? this.run_window() : null, unit11 = sim.m.devices.imgpro11, u11runs0 = unit11?.runs ?? 0;
    const noise0 = unit11?.noise_runs ?? 0, win0 = native ? openWindow(lab).calls : 0;
    const unit12 = sim.m.devices.imgpro12, u12runs0 = unit12?.runs ?? 0, pipe = sim.m.devices.imgpipe, still0 = pipe?.still_n ?? 0, measures0 = pipe?.still_measures ?? 0, overs0 = pipe?.still_overs ?? 0, encodes0 = pipe?.still_encodes ?? 0;
    const develop = native && !hand ? this.develop : null;
    // (a still alone: the packets of the merges, Mode 4108, whose frames the lab merges, and of the ART bracket go to
    // REC_IMAGE as before)
    const mode = sim.read(pk + P.Mode, 2), rawnr = native && (mode[0] | mode[1] << 8) === STILL ? this.rawnr_task() : null;
    if (native) {
      if (!unit11) throw new RecError('S-IMGPRO11: the board has no unit 11 (src/fw/board.mjs imgpro11)');
      if (!unit12 || !pipe) throw new RecError('S-IMGPRO12, S-PIPESTILL: the board has no unit 12 or no pipeline block (src/fw/board.mjs imgpro12, imgpipe)');
      pipe.still_programs(native.resizers.words);
      pipe.still = true;
      pipe.still_stream = stream;     // (its length is what a measuring pass reports: A-STILLMEAS-1)
      pipe.still_picture = (w, h) => { const out = new Uint8Array(2 * w * h); reducedRows(pipe.still_stream, w, h).forEach((row, y) => out.set(row, y * 2 * w)); return out; };
      lab.observe(E.run, (l, r) => {
        const at = r.a0 >>> 0; ours(at, 'the run'); run.run += 1; run.id = sim.u32(image(at) + E.id) >>> 0;
        if (hand && isJpeg()) develop_hand(at);
        // (an .ORF's: its preview, as supplyOrf has it, the lab's with S-IMGDEV too: A-STILLENC-1)
        const raw = !isJpeg();
        pipe.still_stream = raw ? orfView(at).view : stream;
        for (const u of [pipe, unit11, unit12]) u.develop = raw ? null : develop;
        const back = r.mdr >>> 0;
        run.backs.push(back);
        lab.hook_rt(back, (h, rr) => { run.run_status.push(rr.d0 & 0xFFFF); lab.hooks.delete(back); lab.passthrough(rr); }, 'obs-rec-run-status', true);
      }, 'obs-rec-run');
    } else lab.hook(E.run, (h, r) => {
      const at = r.a0 >>> 0;
      ours(at, 'the run'); run.run += 1;
      if (composes && run.run === 1) { lab.passthrough(r); return; }
      if (stack) { run.id = sim.u32(image(at) + E.id) >>> 0; run.prim = (run.id + T.ctx + T.base + T.size * sim.read(image(at) + T.prim, 1)[0]) >>> 0; lab.passthrough(r); return; }
      if (hand && isJpeg()) develop_hand(at);
      run.id = sim.u32(image(at) + E.id) >>> 0; h.finish(r, { d0: 0 });
    }, 'S-JPEGENC');
    // MM's retry sleep: the request asked again and since when, by the same asker with the pool's free count unmoved
    const mm = this.mm_retry();
    let stall = null;
    if (!mm.skip) {
      hooked.push(mm.sleep);
      lab.observe(mm.sleep, (l, r) => {
        const q = this.mm_request(r), t = lab.lab_time(), same = stall && ['task', 'bytes', 'pool', 'free', 'from'].every((k) => stall[k] === q[k]);
        stall = { ...q, since: same ? stall.since : t, last: t, times: same ? stall.times + 1 : 1 };
      }, 'obs-rec-mm-retry');
    }
    lab.observe(E.release, (l, r) => { ours(r.a0 >>> 0, 'the release'); run.released += 1; }, 'obs-rec-release');
    lab.hook(E.result, (h, r) => { const at = r.a0 >>> 0; ours(at, 'rec_ImgPro_Jpeg_Result'); supply(at); lab.passthrough(r); }, native ? 'obs-rec-result' : 'S-JPEGENC');
    lab.hook(T.start, (h, r) => {
      const at = sim.u32(r.sp + T.packet) >>> 0;
      ours(at, "rec_ImgPro_Jpeg_Result's PlayPic test");
      encode(at);
      sim.set_registers({ ...r, ...Object.fromEntries(T.zero.map((d) => [d, 0])), pc: runtime(T.resume), fault: 0 });
    }, 'S-JPEGENC');
    // the wait for the PC: in the transfer of kind 1, or at the receive after the card's own steps
    // (behind: REC_FILE has another picture before this one)
    let held = false;
    const behind = this.hosts.length > 0, images = kinds.length + passes - 1;
    const H = device === CARD ? null : this.to_host;
    if (H) {
      hooked.push(H.transfer, H.wait);
      lab.observe(H.transfer, (l, r) => { if ((r.d1 & 0xFFFF) === TO_PC) held = true; }, 'obs-rec-to-host');
      lab.observe(H.wait, () => { held = true; }, 'obs-rec-host-wait');
    }
    if (this.awaited.some((q) => q.shot === run.shot)) throw new RecError(`${who}: the shot ${run.shot} again, whose picture REC_FILE has not answered`);
    this.awaited.push(run);
    this.reply_hook();
    let left = false;
    try {
      const q = sim.read(rawnr?.queue ?? I.task.queue, 2), r = lab.call(R.packet.post, { a0: pk, d0: q[0] | q[1] << 8 }, null, null, 2000000);
      this.ran.add('S-RECREQ');
      if (r.d0 !== 1) throw new RecError(`${who}: the post ${h8(R.packet.post)} to ${rawnr ? 'REC_RAWNR' : 'REC_IMAGE'}'s queue returned ${r.d0 | 0}`);
      const t0 = lab.lab_time();
      for (;;) {
        this.s.settle(`${who} REC_IMAGE`);
        if (run.reply && this.waiting() && this.waiting(I.task.id) && (!rawnr || this.waiting(rawnr.tid))) break;
        if ((held || behind) && !run.reply && run.released === images && (lab.nk.state(R.task.id) & 0xF) === WAI && this.waiting(I.task.id)) { left = true; break; }
        if (behind && run.released < images && lab.lab_time() - t0 > HOST_STALL_MS * 1e6) throw new RecError(`${who}: REC_IMAGE (task ${I.task.id}, state 0x${lab.nk.state(I.task.id).toString(16)}) has not made the picture of the shot ${run.shot} in ${HOST_STALL_MS} ms with ${this.hosts.length} before it for the PC: it waits for an image buffer, which the PC's fetch of one frees; a picture left half made is not modelled (docs/hle-gaps/4.10.md 4.10.16)`);
        // (last: still asking, not a request answered since)
        if (stall && stall.last - stall.since > MM_STALL_MS * 1e6 && lab.lab_time() - stall.last <= 2 * SLICE_MS * 1e6) {
          const q = stall, id = q.task === lab.nk.tcb(I.task.id) ? `REC_IMAGE (task ${I.task.id})` : `the task of TCB ${h8(q.task)}`;
          throw new RecError(`${who}: MM's still allocation retries for ${id}: ${h8(q.bytes)} bytes, ${q.need} blocks of 0x${q.block.toString(16)}, asked by ${where(q.from)} of the pool ${h8(q.pool)}, which has ${q.free} of its ${q.count} free (MM's mode ${q.mode}), ${q.times} times in ${MM_STALL_MS} ms of lab time with none freed (docs/hle-gaps/4.3.md 4.3.66)`);
        }
        if (lab.lab_time() - t0 > LIMIT_MS * 1e6) throw new RecError(`${who}: no reply from REC_FILE after ${LIMIT_MS} ms of lab time (REC_IMAGE state 0x${lab.nk.state(I.task.id).toString(16)}, encoded ${run.encoded})`);
        lab.elapse(SLICE_MS, `${who} REC_IMAGE`);
      }
    } catch (e) {
      if (develop?.refused) throw new RecError(`S-IMGDEV: the shot ${run.shot}'s picture is not computed (docs/hle-gaps/4.3.md 4.3.122; OM_EMU_REC_WB=run records the lab's): ${develop.refused}`, { cause: e });
      // (the units' own model ends here, with the lab's picture as with a computed one)
      if (develop?.wall) throw new RecError(`S-IMGDEV: the shot ${run.shot}'s picture is not computed (docs/hle-gaps/4.3.md 4.3.122): the image units' model does not go this far, with OM_EMU_REC_WB=run neither; without the option the lab's is recorded: ${develop.wall}`, { cause: e });
      throw e;
    } finally {
      merge?.stop();
      if (!left && this.awaited.includes(run)) {                                     // (left: host_done's)
        this.awaited.splice(this.awaited.indexOf(run), 1);
        if (!this.awaited.length) hooked.push(I.reply.fn);
      }
      for (const a of [...hooked, ...(dsp?.hooked ?? [])]) lab.hooks.delete(runtime(a));
      for (const b of run.backs) lab.hooks.delete(b);
      if (flush) lab.hooks.set(runtime(K_CFLUSH), flush);
      if (native) { pipe.still = false; pipe.still_stream = pipe.still_picture = null; for (const u of [pipe, unit11, unit12]) u.develop = null; }
      this.develop = null;                                                         // (the picture, its DCT: not read later)
      this.stack_run = null;
    }
    if (merge) this.stacks.push({ shots: stack, jobs: merge.jobs, searches: merge.searches, requests: merge.requests.length, lost: !!run.lost, status: run.reply?.status });
    if (run.lost) return { lost: true };
    if (native && openWindow(lab).calls > win0) { run.window = openWindow(lab).calls - win0; this.ran.add('H-WINDOW'); }
    if (unit11 && unit11.runs > u11runs0) this.ran.add('S-IMGPRO11');
    this.noise_ran(noise0);
    if (unit12 && unit12.runs > u12runs0) this.ran.add('S-IMGPRO12');
    if (this.ran.has('S-IMGPRO11') || this.ran.has('S-IMGPRO12')) this.ran.add('A-IMGPRO11-1');
    if (native && pipe.still_n > still0) this.ran.add('S-PIPESTILL');
    if (native && pipe.still_measures > measures0) for (const n of ['S-STILLMEAS', 'A-STILLMEAS-2']) this.ran.add(n);
    if (native && pipe.still_measures > measures0 && (!develop || orf)) this.ran.add('A-STILLMEAS-1');
    if (native && pipe.still_encodes > encodes0) this.ran.add('S-STILLENC');
    if (native && pipe.still_encodes > encodes0 && (!develop || orf)) this.ran.add('A-STILLENC-1');
    if (native && pipe.still_overs > overs0) this.ran.add('A-IMGDEV-5');
    if (cic && cic.runs > cic0) for (const n of ['S-CIC', 'A-CIC-1', 'A-CIC-2']) this.ran.add(n);
    const fills = (imgpro?.log ?? []).filter((f) => f.n > runs0);
    // S-JPEGENC's steps
    const steps = { set: run.set, ...(set && { set_status: run.set_status }), run: run.run, ...(native && { run_status: run.run_status, window: run.window, unit11: (unit11?.runs ?? 0) - u11runs0, still: pipe.still_n - still0, measures: pipe.still_measures - measures0, encodes: pipe.still_encodes - encodes0, unit12: unit12.runs - u12runs0 }), result: run.encoded, id: run.id, handle: run.handle, released: run.released };
    const record = { task: run.task, encoded: run.encoded, steps, results: run.results, errlog: run.errlog, reply: run.reply, alive: null, fills: fills.map((f) => ({ mode: f.mode, dst: f.dst, bytes: f.bytes, rows: f.rows, value: f.value })), take, exposure,
      shot: shot && { id: shot.id, record: shot.record, flags: shot.flags, entry: shot.entry } };
    this.images.push(record);
    record.encodes = run.encodes; record.frames = frames;
    if (listed) record.files = files;
    if (dsp) record.composition = dsp.state;
    const codec = orf ? cic.log.filter((c) => c.n > cic0) : null;
    if (orf && codec.length !== cic.runs - cic0) throw new RecError(`${who}: the RAW codec ran ${cic.runs - cic0} times for the shot, and its log keeps the last ${codec.length} alone: the .ORF files' sizes are not known`);
    const finish = () => this.image_check(record, run, { alive, two, set, frames, passes, orf, kinds, codec, device });
    if (!H) return finish();
    this.hosts.push({ device, run, record, finish });
    return null;
  }
  // a focus stack's run of the library: its frames' Bayer addresses, by which the library names them, and their captures
  focus_run(shots, encode) {
    const { lab, s } = this, [w, h] = s.lv_frame(), views = s.camapp.picture_view?.stack ?? null;
    const record = (id) => lab.call(this.shot.record.fn, { d0: id }, null, null, 2000000).a0 >>> 0;
    return new FocusRun(this, { shots, addresses: shots.map((id) => bayerAt(lab, { id, record: record(id) }, this.raw).address), views, wide: STILL_FRAME[1] * w / h, full: !!this.detail, encode, like: streamLike,
      size: ([sw, sh]) => (this.detail ? [sw, sh] : [SHOWN, 2 * Math.round(SHOWN / 2 * sh / sw)]) });
  }
  // image_native's checks at REC_FILE's reply (passes: the library's runs an image, two for a High Res Shot)
  image_check(record, run, { alive, two, set, frames, passes, orf, kinds, codec, device }) {
    const J = this.R.jpeg, I = this.image, who = 'S-RECREQ', y = record.reply = run.reply, steps = record.steps;
    record.alive = this.lab.sim.u32(alive) >>> 0;
    // one encode a frame, or two with SlotNo 0 then 1 (the second image's Addr and Size the packet's BuffAddrDoubleSlot
    // and BuffSizeDoubleSlot at REC_FILE's reply), each in REC_IMAGE's task; the reply is the last frame's, and each size
    // its own encode's (--jpeg full: the slots' qualities give streams of two lengths)
    if (orf) return this.image_orf(record, run, kinds, set, codec, passes, device);
    const per = two ? 2 : 1, n = per * frames, calls = n + passes - 1, [e1, e2] = run.encodes.slice(-per);
    const second = !two || (run.encodes.length === n && run.encodes.every((e, i) => e.slot === i % 2) && y.addr2 === e2.addr && y.size2 === e2.size && e2.addr !== e1.addr);
    if (run.encoded !== n || run.results.length !== n || run.set !== calls || (set && (run.set_status.length !== calls || run.set_status.some((v) => v !== 0))) || run.run !== calls || !run.id || run.id !== run.handle || run.released !== calls || run.encodes.some((e) => e.task !== I.task.id) || (y.status !== 0 && device === CARD) || y.header !== J.header || y.addr !== e1?.addr || y.size !== e1.size || !second || record.alive !== 0) {
      throw new RecError(`${who}: REC_IMAGE encoded ${run.encoded} times (want ${n})${run.task === I.task.id ? ' in its task' : ''} (S-JPEGENC's steps ${JSON.stringify(steps)}, the encodes ${JSON.stringify(run.encodes)}), REC_FILE replied status 0x${y.status.toString(16)}, HeaderSize ${y.header}, BuffAddr1 ${h8(y.addr)}, BuffSize1 ${y.size}${two ? `, BuffAddrDoubleSlot ${h8(y.addr2)}, BuffSizeDoubleSlot ${y.size2}` : ''} (each encode's size is its stream's behind the header), pAlive ${record.alive}`);
    }
    return { header: y.header, size: y.size, ...(two && { size2: y.size2 }), status: y.status };
  }
  // image_native's end for RAW and RAW + JPEG: each frame encoded in its order in REC_IMAGE's task, one codec run an
  // .ORF on the shot's Bayer buffer into its strip, and REC_FILE's one reply (Free, the last frame's) for the .ORF: its
  // header area up to the strip and the strip's bytes, the coded length, or the limit where the codec reached it (the
  // uncompressed frame). A High Res Shot's on a tripod (passes 2): the library runs once more, for the composition. The
  // reply for a High Res Shot is for the composed .ORF, not the last frame's .ORI, and at RAW alone names no first
  // buffer: the .ORI's address and size are in the packet's +160 and +164 alone (0x5054fc16..0x5054fc2f, D). Returns
  // {header, size} of the .ORF
  image_orf(record, run, kinds, set, codec, passes, device = CARD) {
    const n = kinds.length, calls = n + passes - 1, y = run.reply, J = this.R.jpeg, I = this.image, who = 'S-RECREQ';
    const orfs = run.encodes.filter((e) => e.kind), ori = kinds.join() === 'ori', told = kinds[0] === 'orf' ? run.encodes[0] : run.encodes.at(-1);
    record.codec = codec;
    run.encodes.forEach((e, i) => { if (!e.kind) { e.kind = kinds[i]; e.header = J.header; } });
    // (Dual Independent's second JPEG: made with SlotNo 1, and the packet's own second buffer at the reply)
    const e2 = run.encodes.find((e) => e.kind === 'jpeg2'), second = !e2 || (run.encodes.every((e) => e.slot === null || e.slot === Number(e === e2)) && y.addr2 === e2.addr && y.size2 === e2.size);
    orfs.forEach((e, i) => { const c = codec[i]; if (c) { e.header = c.dst - e.addr; e.size = e.header + (c.length ?? c.limit); } });
    if (run.encodes.map((e) => e.kind).join() !== kinds.join() || run.encodes.some((e) => e.task !== I.task.id) || run.results.length !== n || run.set !== calls || (set && (run.set_status.length !== calls || run.set_status.some((v) => v !== 0)))
      || run.run !== calls || run.released !== calls || codec.length !== orfs.length || (y.status !== 0 && device === CARD) || y.addr !== (ori ? 0 : told.addr) || y.header !== told.header || y.size !== (ori ? 0 : told.size) || !second || record.alive !== 0) {
      throw new RecError(`${who}: REC_IMAGE made the images ${JSON.stringify(run.encodes)} (want ${kinds.join(', ')}; S-JPEGENC's steps ${JSON.stringify(record.steps)}), the RAW codec's runs ${JSON.stringify(codec)}, REC_FILE's reply ${JSON.stringify(y)}, pAlive ${record.alive}`);
    }
    return { header: y.header, size: y.size, status: y.status };
  }
  // S-RECREQ's post to REC_IMAGE's queue on the bodies before the OM-1 (docs/model-survey.md findings 177, 186 and 196;
  // the addresses at src/fw/facts.mjs recImageQueue):
  // REC_IMAGE's task natively for each frame, rec_bracket_entry and _update (the frame's ISO and white-balance step in
  // the shot's record, FileType, ImgAspect, Free), rec_make_image_pre, rec_make_image to rec_jpeg_exec with S-JPEGENC
  // at its inner points (encode_points), as image_lab has it, and rec_make_image_finish's post to REC_FILE's queue; REC_FILE
  // natively, whose reply for the last frame (Free set) is taken; on E129, E132, E130, E133 and the E118 family it
  // replies for each frame, as the lab's Dst is 0. On the E118 family what REC_FILE did with each frame's packet is
  // checked as for S-RECIMAGE's (frame_watch, frame_check). drives: 2 where Media2 is given with a double-slot save mode
  // (E139, E134 and E125: REC_FILE registers each frame on both cards, X; docs/hle-gaps/4.3.md 4.3.124). Returns {header, size} as REC_FILE's packet has them at its reply
  image_queue(pk, stream, take, frames, high = null, drives = 1) {
    const lab = this.lab, sim = lab.sim, R = this.R, J = R.jpeg, P = R.packet.fields, I = this.image, who = 'S-RECREQ';
    const alive = lab.alloc(new Uint8Array(4), 4), u32 = (p, f) => sim.u32(p + P[f]) >>> 0;
    sim.write(alive, pack('<I', 1));
    sim.write(pk + I.alive, pack('<I', alive));
    const run = { encodes: [], replies: [] }, files = [], u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
    if (!this.exif_shot) throw new RecError(`${who}: no Sv in the shot's record, from which REC_IMAGE makes the ISO (S-EXIFPRM: fact exif_shot is null)`);
    const iso = fact('exif_shot', null).iso.at;
    const x = u32(pk, 'pExifParam'), points = this.encode_points(x, stream, (at, addr, size) => {
      run.encodes.push({ addr, size, slot: null, task: lab.lt.current() === lab.nk.tcb(I.task.id) ? I.task.id : null, iso: u16(x + iso) });
    }, high);
    lab.hook(I.reply.fn, (h, r) => {
      if (disasm(r.mdr) !== I.reply.from) throw new RecError(`${who}: REC's reply ${h8(I.reply.fn)} from ${where(r.mdr)}: only REC_FILE's (return ${h8(I.reply.from)}) is taken`);
      const p = r.a0 >>> 0;
      run.replies.push({ status: r.d0 & 0xFFFF, header: u32(p, 'HeaderSize'), addr: u32(p, 'BuffAddr1'), size: u32(p, 'BuffSize1'), aspect: sim.read(p + P.ImgAspect, 1)[0], free: sim.read(p + P.Free, 1)[0], ...(this.frame && { dst: u16(p + P.Dst) }) });
      h.finish(r, { d0: 1 });
    }, 'S-RECREQ');
    const hooked = [...points, I.reply.fn, this.st.f.fileclbk.reply, ...(this.several?.what === 'hdr' ? this.merge_lookup(pk, x) : [])];
    let watch = null;
    // (a High Res Shot's buffer lies past the DRAM: REC's writes of its header and REC_FILE's reads map it into the bus
    // window)
    const flush = high ? lab.wrap(K_CFLUSH, (prev) => (h, r) => this.window_flushes.includes(disasm(r.mdr)) ? (strictCacheFlush(), h.finish(r)) : prev(h, r), 'K-CFLUSH') : null;
    try {
      if (this.frame) watch = this.frame_watch(files); else this.watch_files(files, true);
      const r = lab.call(R.packet.post, { a0: pk, d0: u16(I.task.queue) }, null, null, 2000000);
      this.ran.add('S-RECREQ');
      if (r.d0 !== 1) throw new RecError(`${who}: the post ${h8(R.packet.post)} to REC_IMAGE's queue returned ${r.d0 | 0}`);
      for (const t0 = lab.lab_time(); ;) {
        this.s.settle(`${who} REC_IMAGE`);
        if (run.replies.length && this.waiting() && this.waiting(I.task.id)) break;
        if (lab.lab_time() - t0 > LIMIT_MS * 1e6) throw new RecError(`${who}: no reply from REC_FILE after ${LIMIT_MS} ms of lab time (REC_IMAGE state 0x${lab.nk.state(I.task.id).toString(16)}, encoded ${run.encodes.length})`);
        lab.elapse(SLICE_MS, `${who} REC_IMAGE`);
      }
    } finally { for (const a of hooked) lab.hooks.delete(runtime(a)); watch?.done(); if (flush) lab.hooks.set(runtime(K_CFLUSH), flush); if (this.old_view) lab.sim.m.devices.imgpipeold.still = this.develop = null; }
    // (a loop that tests Dst too answers a packet whose Dst is 0 whatever its Free: one reply a frame)
    const answers = I.reply.dst !== undefined && u16(pk + I.reply.dst) === 0 ? frames : 1;
    // (a High Res Shot's stream is made at its run, S-IMGDEV's too)
    const image = high || this.old_view ? run.encodes.at(-1)?.size ?? 0 : J.header + stream.length;
    const y = run.replies.at(-1), last = run.encodes.at(-1), record = { task: last?.task ?? null, encoded: run.encodes.length, encodes: run.encodes, reply: y, replies: run.replies.length, alive: sim.u32(alive) >>> 0, take, frames, files, ...(high && { high: high.job }) };
    this.images.push(record);
    if (run.encodes.length !== frames || run.encodes.some((e) => e.task !== I.task.id) || files.length !== frames * drives || run.replies.length !== answers || run.replies.some((v, i) => v.status !== 0 || v.free !== (i === answers - 1 ? 1 : 0)) || y.header !== J.header || y.addr !== last.addr || y.size !== last.size || record.alive !== 0) {
      throw new RecError(`${who}: REC_IMAGE made the images ${JSON.stringify(run.encodes)} (want ${frames} in its task ${I.task.id}), REC_FILE registered ${files.length} files (want ${frames * drives}) and replied ${JSON.stringify(run.replies)} (HeaderSize ${J.header}), pAlive ${record.alive}`);
    }
    if (watch) {
      if (watch.runs.length !== frames) throw new RecError(`${who}: REC_FILE opened ${watch.runs.length} files for ${frames} frames`);
      watch.runs.forEach((v, i) => this.frame_check(Object.assign(v, { reply: run.replies[i] }), run.encodes[i].size));
    }
    return { header: y.header, size: y.size };
  }
  // Where no rule reads REC_IMAGE's task (none of the bodies since 2026-12-26: a test takes the fact away): S-RECIMAGE
  // (rec_jpeg_exec in the lab's call on the packet pk, S-JPEGENC's encode and the fill where the body has one),
  // REC_IMAGE's post to REC_FILE's queue, then lab time until REC_FILE's handler returns. Returns {header, size} from
  // the packet
  image_lab(pk, stream) {
    const lab = this.lab, sim = lab.sim, R = this.R, J = R.jpeg, I = J.image, P = R.packet.fields, who = 'S-RECIMAGE';
    this.ran.add('S-RECIMAGE');
    // (the aspect as TAKE's fill leaves it in the shot's record, and the packet's from it)
    const aspect = this.aspect();
    sim.write((sim.u32(pk + P.pExifParam) >>> 0) + this.aspect_at.at, Uint8Array.of(aspect));
    sim.write(pk + P.ImgAspect, Uint8Array.of(aspect));
    // REC_IMAGE's image record where the body keeps the image's address and size there (E146 and E147, which run
    // REC_IMAGE natively; none on the E144 family): REC_IMAGE's own init of it, which clears it and points the packet
    // at it
    if (I.record) lab.call(I.record.init, { a0: pk, a1: lab.alloc(new Uint8Array(I.record.bytes), 4) }, null, null, 2000000);
    const image = () => (I.record ? sim.u32(pk + I.record.at) >>> 0 : pk);
    // S-JPEGENC: the encode at its inner points, and the header area's fill, for this run of rec_jpeg_exec only
    let encoded = 0, made = J.header + stream.length;
    const points = this.encode_points(sim.u32(pk + P.pExifParam) >>> 0, stream, (at, a, n) => { encoded += 1; made = n; });
    if (J.fill !== null) lab.hook(J.fill, (h, r) => {
      if (disasm(r.mdr) !== J.fill_return) throw new RecError(`S-JPEGENC: the image engine's fill ${h8(J.fill)} from ${where(r.mdr)}: only REC's header clear (return ${h8(J.fill_return)}) is stood in`);
      sim.write(r.a0 >>> 0, new Uint8Array(r.d0 >>> 0).fill(r.d1 & 0xFF));
      h.finish(r, { d0: 0 });
    }, 'S-JPEGENC');
    try { lab.call(J.exec, { a0: pk }, null, null, 2000000); } finally {
      for (const a of points) lab.hooks.delete(runtime(a));
      if (J.fill !== null) lab.hooks.delete(runtime(J.fill));
    }
    const u32 = (f) => sim.u32(pk + P[f]) >>> 0, u16 = (f) => { const b = sim.read(pk + P[f], 2); return b[0] | b[1] << 8; };
    const header = u32('HeaderSize'), addr = sim.u32(image() + I.addr) >>> 0, size = u32('BuffSize1');
    if (encoded !== 1 || u16('Status') !== 0 || header !== J.header || u32('BuffAddr1') !== addr || size !== made) {
      throw new RecError(`${who}: rec_jpeg_exec left Status 0x${u16('Status').toString(16)}, HeaderSize ${header}, Addr ${h8(addr)}, BuffAddr1 ${h8(u32('BuffAddr1'))}, BuffSize1 ${size} (the image ${made} bytes, encoded ${encoded} times)`);
    }
    // REC_IMAGE's post, then REC_FILE's handling, observed at its handler's return
    this.handled = null; this.context = null; this.reply = null;
    lab.observe(R.task.handled, (l, r) => { this.handled = r.d0 & 0xFFFF; }, 'obs-rec-file');
    const hooked = [R.task.handled];
    // the version before the E144 family's (recFileInline): Free as REC_IMAGE's task sets it for the frame that ends a
    // shot (I: the lab's one frame), with which REC_FILE answers the requester's ObjResponse queue (as it does with
    // Dst 0, which the lab leaves, so the reply does not test Free, X): no requester owns one in the lab, so the reply
    // is taken at REC_FILE's call of it and answered as sent; and the file's context, on rec_make_file's stack, read
    // at the registration's entry (a0), where it holds the fnode and the DCF block (the E118 family: frame_watch)
    if (R.reply && !this.frame) {
      sim.write(pk + P.Free, Uint8Array.of(1));
      lab.hook(R.reply.fn, (h, r) => {
        if (disasm(r.mdr) !== R.reply.from) throw new RecError(`${who}: REC's reply ${h8(R.reply.fn)} from ${where(r.mdr)}: only REC_FILE's (return ${h8(R.reply.from)}) is taken`);
        this.reply = { status: r.d0 & 0xFFFF, shot: sim.u32((r.a0 >>> 0) + P.pExifParam) >>> 0 };   // (a0: REC_FILE's copy of the packet)
        h.finish(r, { d0: 1 });
      }, 'S-RECIMAGE');
      hooked.push(R.reply.fn);
    }
    if (R.contexts === null && !this.frame) {
      const C = R.context;
      lab.observe(C.at, (l, r) => {
        // (the whole-file recorder calls the same registration: only REC_FILE's task records in the lab)
        if (lab.lt.current() !== lab.nk.tcb(R.task.id)) throw new RecError(`${who}: the registration ${h8(C.at)} outside REC_FILE's task (${R.task.id}), from ${where(r.mdr)}`);
        const c = r.a0 >>> 0, dcf = sim.u32(c + C.dcf) >>> 0;
        this.context = { fnode: sim.u32(c + C.fnode) >>> 0, dcf, stamp: sim.u32(dcf + DCF_STAMP) >>> 0 };
      }, 'obs-rec-register');
      hooked.push(C.at);
    }
    const watch = this.frame ? this.frame_watch() : null;
    try {
      const q = sim.read(R.task.queue, 2), r = lab.call(R.packet.post, { a0: pk, d0: q[0] | q[1] << 8 }, null, null, 2000000);
      if (r.d0 !== 1) throw new RecError(`${who}: the post ${h8(R.packet.post)} to REC_FILE's queue returned ${r.d0 | 0}`);
      const t0 = lab.lab_time();
      for (;;) {
        this.s.settle(`${who} REC_FILE`);
        if (this.handled !== null && this.waiting()) break;
        if (lab.lab_time() - t0 > LIMIT_MS * 1e6) throw new RecError(`${who}: REC_FILE has not handled the packet after ${LIMIT_MS} ms of lab time`);
        lab.elapse(SLICE_MS, `${who} REC_FILE`);
      }
    } finally { for (const a of hooked) lab.hooks.delete(runtime(a)); watch?.done(); }
    if (this.handled !== 0) throw new RecError(`REC_FILE: the packet's status 0x${this.handled.toString(16)}`);
    if (R.reply && !this.frame && (this.reply?.status !== 0 || this.reply.shot !== u32('pExifParam'))) throw new RecError(`${who}: REC_FILE's reply ${JSON.stringify(this.reply)}, want status 0 for the packet of the shot ${h8(u32('pExifParam'))}`);
    if (watch) this.frame_check(watch.runs.at(-1), size);
    return { header, size };
  }
}
// The stand-ins a RecFile can use, in the order the list gives them. Each is added to rec.ran by its own code as it
// runs, on both of TAKE's still routes, and listed from then on: before the first picture H-EXIFINIT alone, and
// that only where the application's start ran it (take.mjs bring_up, take_still). On TAKE's native route the shot and
// its fills are the application's and TAKE_MAIN's, so H-SHOTALLOC, H-TAKEFILLS and S-EXIFPRM are not in the list
// (docs/hle-gaps/4.3.md 4.3.55, 4.3.67)
export const REC_STAND_INS = ['H-PICSIZE', 'H-EXIFINIT', 'H-RECPRECON', 'H-RECINIT', 'H-RECSHARED', 'H-RECIMGPRO', 'H-RECFILE', 'H-RECIMAGE', 'H-RECRAWNR', 'H-RECSOUND', 'H-SHOTALLOC', 'S-RAWFRAME', 'A-RAWFRAME-1',
  'S-RAWTHUMB', 'A-RAWTHUMB-1', 'H-RECWB', 'H-WINDOW', 'S-IMGPRO11', 'S-PIPESTILL', 'S-IMGPRO12', 'A-IMGPRO11-1', 'S-RAWNR', 'A-RAWNR-1', 'A-RAWNR-2', 'S-STILLMEAS', 'A-STILLMEAS-1', 'A-STILLMEAS-2', 'S-STILLENC', 'A-STILLENC-1', 'S-IMGDEV', 'A-DEMOSAIC-1', 'A-YCNR-1', 'A-IMGDEV-1', 'A-IMGDEV-2', 'A-IMGDEV-3', 'A-IMGDEV-4', 'A-IMGDEV-5', 'A-IMGDEV-6', 'A-STAGE8-1', 'A-NOISECHAIN-1', 'A-LENSDATA-1', 'A-JPEGJOIN-1', 'A-OLDFRAME-1', 'A-OLDENDS-1', 'A-OLDLEVELS-1', 'H-TAKEFILLS', 'H-STBPROP', 'S-AFMKNT', 'S-EXIFPRM', 'S-RECREQ', 'A-HDRMERGE-1', 'A-OLDSUM-1', 'S-FOCUSDEV', 'A-FOCUSDEV-1', 'A-FOCUSBEST-1', 'H-FOCUSDRAW', 'S-FOCUSVEC', 'S-FOCUSDSP', 'H-FOCUSMDET', 'A-EMS1-2', 'A-EMS1-3', 'A-EMS1-4', 'S-RECIMAGE', 'S-NOORF', 'S-JPEGENC', 'A-JPEGQ-1', 'H-JPEGHALF',
  'H-CICINIT', 'S-CIC', 'A-CIC-1', 'A-CIC-2', 'S-ORFSCENE', 'S-RAWSCENE', 'A-RAWSCENE-1', 'S-SUMSTAT', 'H-RECEDIT', 'S-RAWDEV', 'A-RAWDEV-1', 'S-HIRESCOMP', 'A-HIRESCOMP-1', 'A-HIRESCOMP-3', 'A-RAWFRAME-2', 'S-HANDLUMA', 'H-EMS1INIT', 'S-HANDVEC', 'S-HHHR', 'A-HHHR-1', 'A-HANDLUMA-1', 'A-EMS1-5', 'S-HANDCOMP', 'A-HANDCOMP-1',
  'H-DSPMODEL', 'A-NDSP-1', 'A-NDSPDMA-1',
  'S-NDSUM', 'A-NDSUM-1',
  'S-GNDSUM', 'A-GNDSUM-1', 'S-LIVECOMP', 'A-LIVECOMP-1', 'A-LIVECOMP-2', 'S-LIVEEXP', 'A-LIVEEXP-1', 'A-HOTPIX-1',
  'S-SCENEWB', 'A-SCENELIGHT-1', 'A-SCENELIGHT-2', 'H-IMGPRECON'];
// The ones that ran (src/lab/player.mjs's list); before: those of the player's earlier sessions, whose pictures the
// card still holds (a power cycle)
export function recStandIns(rec, before = new Set()) {
  return REC_STAND_INS.filter((n) => rec.ran.has(n) || before.has(n));
}
// The lab's JPEG as the encoder's stream: without the JFIF APP0 that follows its SOI (the file's APPn segments are the
// header's)
export function encoderStream(jpeg) {
  if (jpeg[0] !== 0xFF || jpeg[1] !== 0xD8) throw new RangeError('encoderStream: no SOI');
  if (jpeg[2] !== 0xFF || jpeg[3] !== JFIF_APP0) return jpeg;
  const end = 4 + (jpeg[4] << 8 | jpeg[5]);
  const out = new Uint8Array(jpeg.length - (end - 2));
  out.set(jpeg.subarray(0, 2)); out.set(jpeg.subarray(end), 2);
  return out;
}
