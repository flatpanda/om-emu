// Facts of a build read from its firmware by a rule, as pure functions of the bytes (no model state: this module
// imports nothing from model.mjs, so bin/port.mjs and the tests can run each rule on any body). readFacts runs them
// all for one body: bin/port.mjs writes its result as src/fw/ports.mjs FACTS[code], and test/test_facts.mjs checks the
// rules against values found without them. readPlacedFacts runs the rules that also need an E143 function's place in
// the build (the port's), which bin/port.mjs adds to FACTS[code].
// The rules themselves are in facts-*.mjs beside this file, by subject; a new subject gets a file of its own. This file
// re-exports them all.
import { hex8 as h8 } from '../util/hex.mjs';
import {
  AE_INIT_E143, AE_INTERP, AE_PLAN_E143, AF_UPLOAD_E143, API_METHODS_E143, API_OBJECT_E143, API_SEND_RETURN_E143,
  BROKER_E143, COMPONENT_GETTER_E143, DB_INIT_E143, DB_SAVE_RETURN_E143, DIAL_INIT_E143, DIAL_TABLE_PTR_E143,
  DISPLAY_LOOP_E143, DISPLAY_REPLIES_E143, DISPLAY_SYNC_SEND_E143, DISPLAY_TASK_INIT_E143, ENLARGE_CONVERT_E143,
  ERRLOG_E143, FACE_COLOUR_SET_E143, FLASH_SAVE_E143, FONT_ATTRS_E143, FRAME_MODE_SET_E143, FRAME_PERIOD_E143,
  FUNC_DIRECT_E143, GPI_TEXT_CALLBACK_E143, GUICALLER_E143, GUI_DEVICES_E143, GUI_SCREEN_RECORD_E143, GUI_TAKE_E143,
  GUI_TASK_E143, GUI_TOUCH_SET_E143, HANDLER_TABLE_E143, HW_TIMER_INIT_E143, HW_TIMER_PTR_E143, ICON_AUX_E143,
  ICON_RETURN_E143, ICON_TABLE_E143, INIT_TASK_E143, IPI_DESC_E143, IPI_POST_E143, IPI_REGS_E143, KCB0_E143,
  K_CFLUSH_E143, K_CRT_134D_E143, K_CRT_CALL_E143, LENS_APERTURE_E143, LENS_COMMAND_QUEUE_E143, LENS_DRIVER_E143,
  LENS_FOCAL_NOW_E143, LENS_RECORD_E143, LENS_STATE_E143, LEVEL_FUNC_E143, LEVEL_POST_RETURN_E143,
  MEDIA_STATUS_E143, MENU_TABLES_E143, MODULE9_OUTLINE_E143, MODULE9_PAIR_E143, MODULE_EVENT_POST_E143, MOUNT_STATE_E143, MUTEX_E143, NAND_WRITE_E143,
  OLYEVWT_E143, OLYQERD_E143, OLYQEWR_E143, OLYTAST_E143, OLYTAWU_E143, PALETTE_RESEND_E143, PC_PD_NAME,
  PLAY_ISSUE_E143, PROP_DEVICE_SITES_E143, REACTIVE_VT_E143, REGISTRY_INIT_E143, RESEND_RETURN_E143,
  SETTING_GET_E143, SETTING_SET_E143, SET_CONNECT_E143, SHOOTING_E143, SHOTS_QUERY_E143, STATE_LOG_E143,
  STATE_TABLE_E143, STORE_SAVE_E143, SYNC_SEND_E143, TAKE_FRAME_E143, THROUGH_E143, TOUCH_E143, TOUCH_INIT_E143,
  TOUCH_TASK_E143, TOUCH_TASK_ID_E143, TP_FLAG_E143, TP_MASK_E143, TP_MASK_WORD_E143, TP_OPEN_E143, TSND_DTQ_E143,
  UI_INJECT_E143, UI_IN_E143, UI_IN_FLAG_E143, UI_IN_POST_E143, UI_IN_SINK_E143, WUP_TSK_E143, dramSize,
} from './facts-const.mjs';
import {
  accelerometerPin, aeLoop, aeMeter, aeMeterOld, aeResult, aeSmooth, animationEnd, appSaves, builtinFocal, cardDetect, compassPin,
  dbSave,
  dialSelect, dialStore, encoderInit, exifShot, faceColourSet, iicWaits, lensAperture, lensDriver, lensFocus,
  lensLock, lensMount,
  lensStatic, lensWords, lensZoomTable, nvramStores, powerSleep, pressureSensor, railControl, releaseCalls,
  shootingEnd, shootingService, shotsQuery, taWu, touchArgs, touchDriver, touchI2c, touchIntPin, touchIntWait,
  touchMask, touchOpen, touchQueue, touchRegList, touchStart, tsndSites, uiOutStart,
} from './facts-controls.mjs';
import {
  LANG_LOADER, MODULE_STATE_GET, OUTLINE_SECOND, PAIR_SECOND, aeInit, aeRows, apiTargets, brokerInit,
  componentWrappers, connectStateAt, crtClockRead, enlargeStatus, evfCode, frameModeSet, framePeriod, framePlane,
  funcDirect, funcMovie, guiCanvas, guiTouch, hwTimer, indexRecord, langSetting, lvBank, mdetFacts, mmBank0,
  editPool, effectTasks, eventRing, imgRows, mmDramSize, moduleReaders, movieSecond, movieSecondFile, movieSecondRate, movieSecondTimecode, pixelMapping,
  playDecode, playDht, playEdits, playSpans, playTasks, propDevice, reactive,
  shootHistogram, soundLevel, stillConverter, stillFields, switchReaders, throughApi, touchShoot, twoReads,
  usbPowerOff, viewBank, zoomSteps,
} from './facts-play.mjs';
import {
  afResult, dualSlot, halfAf, movieFile, movieFrames, movieLeft, movieTimecode, movieZoom, recFile,
  recFileFrame, recFileInline, recFileQueue, recImage, recImageQueue, recRequest, servMain, takeComplete, takeExposure,
  takeFills, takeFree, takeProtocol, takeRequests, takeShot, wifiManager,
} from './facts-rec.mjs';
import { takeProtocolOld } from './facts-takeask.mjs';
import {
  accelerometer, aePlan, fileSystem, objectNameId, recorder, resetHead, sectionLoader,
} from './facts-scan.mjs';
import { lensPort } from './facts-lens.mjs';
import {
  adDriver, bootState, cardProtect, cardSlots, dcfCounts, deferredCalls, mediaHls, mediaStatus, mmInit, mountState,
  movieRate, pictureEdit, pictureErase, sectionOrder, sioDriver,
} from './facts-system.mjs';
import {
  apiMethods, apiObject, cbsIds, coreByte, ctorTables, displayChangeEntry, displayChangeTask, displayInit2nd,
  displayLoop, displayQueue, displayReceive, displayReplies, displaySends, displayStart, displaySync,
  displayTaskInit, errlogEntry, fontAttrs, frameWait, guiCaller, guiDevices, guiTake, guiTask, handlerTables,
  hdmiCalib, iconStores, initTask, ipiTables, kernelCpus, kernelMutex, levelFunc, listMenu, menuMemory, menuState, menuTables,
  modeDial, picSizes, portExpander, powerCut, powerLater, powerOff, powerTask, propStore, recViewStandby, resLoader,
  resendReturn, scpuBackup, scpuWatchdog, settingSet, sleepFill, stateLog, stateTableBound, strobeCharge,
  timerReloadLessOne, timerSleep, uiInForward, uiInTask, uiInject, vectorPage, vscLevels,
} from './facts-ui.mjs';
export * from './facts-const.mjs';
export * from './facts-scan.mjs';
export * from './facts-ui.mjs';
export * from './facts-controls.mjs';
export * from './facts-system.mjs';
export * from './facts-rec.mjs';
export * from './facts-moviemode.mjs';
export * from './facts-wbmov.mjs';
export * from './facts-takeask.mjs';
export * from './facts-play.mjs';
export * from './facts-sensor.mjs';
export * from './facts-focus.mjs';
export * from './facts-update.mjs';
export * from './facts-lens.mjs';
export * from './facts-cores.mjs';
export * from './facts-c3d.mjs';
export * from './facts-imglib.mjs';
export * from './facts-photo.mjs';

// What the rules that read code relative to an E143 function read from one body (src/fw/ports.mjs FACTS[code], with
// readFacts'; bin/port.mjs): img its run-time image, at(address) the build's address of an E143 one (the port's
// placement; null: not placed). Returns {app: {module9_readers, module9_switch, module9_outline, module9_pair}},
// {connect_state: {at}}, {gui_touch: {screen, table, setting}} (guiTouch, none where a place is missing), {state_log: {regs}}, {gui_states: {parents}}, {dispq: {sends, loop, start, replies, resend}},
// {play: {wrappers, still, index}}, {text: {lang_setting}}, {ae: {init, regions, table, rows (the row form's only)}}, {frame_period: {tft,
// evf}}, {rtos: {init_task, ta_wu, tsnd_sites}}, {store: {db_save, app_saves}}, {nvram: {write_op,
// post, cflush_return, mirrors, b, replace_info, restore_saves, damage_check}}, {hw_timer: {ptr} or {table}}, {crt:
// {clock_read}}, {touch_args: {write_len, read_len, read_addr}}, {dial: {select, select_end, table_ptr, table0, init}}, {ui_in: {task,
// forward}}, {touch_start: {init, id_word}}, {ui_out_start: {init, task}}, {pressure}, {touch_mask: {word}},
// {touch_regs}, {frame_mode: {set}}, {frame_plane: {mode, uploads}}, {prop: {device, evf_code}} and
// {lens_driver: {module_init, cache_init, task_vars, tasks, exec_queue, flags, cache_area}}, {lens_lock} (null where the
// lens state is not placed or has no lock), {reactives: {camera, still}} (none where a vtable is not placed) and {rec_file: {exif, init,
// task, packet, jpeg, contexts, clock_set}}, {movie_frames, movie_zoom, movie_left, movie_timecode} (with rec_file), {api: {table, count, queues, pc_pd}} (no api part where the API sender's
// return is not placed; no connect_state part where SetConnectState is not placed; no state_log part where
// the GUI state log is not placed or has not one call; no gui_states part where the state table is not placed or
// stateTableBound reads no bound; no still where the getStillInfo converter is not found, still null where
// stillFields reads no copy; no app, text or
// frame_period part where MODULE_STATE_GET, the language loader or both vtotal functions are not placed, no play
// wrappers where the component getter is not, no ae part where AE_INTERP is not and aeRows finds no run; no sends where OlyQeWr is not, no loop or
// start where CPU 0's kcb or OlyQeRd is not, no replies without the loop and OlyQeWr, no resend where the palette
// request, the display's synchronous send or the kernel's is not, no dispq part without any;
// no init_task or ta_wu where CPU 0's kcb or wup_tsk is not, no
// tsnd_sites where tsnd_dtq is not; no store part where the flash save is not, no db_save where the DB init is not; no
// nvram part where one of the registry bootstrap, the store save, the NAND write and the DB init is not; no hw_timer
// part where the hardware-timer init is not, no crt part where the clock read's call is not; no touch_args
// part where touchArgs reads neither length; no dial part where the dial table pointer is not or dialStore reads none,
// as where readFacts' dialSelect reads the select; no touch_start part where CPU 0's kcb, the touch task or OlyTaSt is
// not or touchStart finds no start; no touch_mask part where the touch mask set is not placed or the build has no
// touch-panel driver (touchDriver: the TG-5s' and E145's maps place it on other code); touch_regs null where the
// touch I2C write or read is not placed, the build has no touch-panel driver or touchRegList reads none (every body
// but E118); no ui_in task where CPU 0's
// kcb or UI_IN's flag word is not, no forward where
// UI_IN's post or sink word is not; no frame_mode part where the TAKE frame-mode request is not placed or is not a
// clamp; no frame_plane part where neither it nor the port
// places the frame display mode set, or the set is not the clamp form; no prop part where a property read site is not;
// no lens_driver part where CPU 0's kcb, OlyTaSt, OlyQeRd or LENS_COMMAND's queue word is not or the boot starts no
// lens task; no rec_file part where CPU 0's kcb is not or none of recFile, recFileQueue, recFileInline and recFileFrame
// reads one; no exif_shot part where there is none either, or its exif has the EXIF set). Throws where both AE forms are
// found.
export function readPlacedFacts({ img, at }) {
  const facts = {}, getter = at(MODULE_STATE_GET), loader = at(LANG_LOADER), interp = at(AE_INTERP), component = at(COMPONENT_GETTER_E143);
  const qewr = at(OLYQEWR_E143), qerd = at(OLYQERD_E143), kcb = at(KCB0_E143), wup = at(WUP_TSK_E143), tsnd = at(TSND_DTQ_E143);
  const dbInit = at(DB_INIT_E143), flashSave = at(FLASH_SAVE_E143);
  const tpWrite = at(TOUCH_E143.i2c_write), tpRead = at(TOUCH_E143.i2c_read), hwInit = at(HW_TIMER_INIT_E143), crtCall = at(K_CRT_CALL_E143);
  const dialPtr = at(DIAL_TABLE_PTR_E143), uiFlag = at(UI_IN_FLAG_E143), tpTask = at(TOUCH_TASK_E143), taSt = at(OLYTAST_E143);
  const takeFrame = at(TAKE_FRAME_E143), propSites = PROP_DEVICE_SITES_E143.map(at), stateLogFn = at(STATE_LOG_E143);
  if (getter !== null) {
    const readers = moduleReaders(img, getter), outline = twoReads(img, readers, OUTLINE_SECOND), pair = twoReads(img, readers, PAIR_SECOND);
    facts.app = { module9_readers: readers, module9_switch: switchReaders(img, readers), ...(outline !== undefined && { module9_outline: outline }),
      ...(pair !== undefined && { module9_pair: pair }) };
  }
  const settingGet = at(SETTING_GET_E143), write = settingGet !== null ? settingSet(img, settingGet) : undefined;
  if (write !== undefined) facts.setting_set = write;
  const setConnect = at(SET_CONNECT_E143);
  if (setConnect !== null) facts.connect_state = { at: connectStateAt(img, setConnect) };
  const touchSet = [GUI_TOUCH_SET_E143, GUI_SCREEN_RECORD_E143].map(at);
  if (!touchSet.includes(null)) facts.gui_touch = guiTouch(img, ...touchSet);
  const stateRegs = stateLogFn !== null ? stateLog(img, stateLogFn) : undefined;
  if (stateRegs !== undefined) facts.state_log = { regs: stateRegs };
  const stateTable = at(STATE_TABLE_E143), parents = stateTable !== null ? stateTableBound(img, stateTable) : undefined;
  const menuSt = parents !== undefined ? menuState(img, stateTable, parents) : undefined;
  if (parents !== undefined) facts.gui_states = { parents, ...(menuSt !== undefined && { menu: menuSt }) };
  const iconRet = at(ICON_RETURN_E143), icons = iconRet !== null ? iconStores(img, iconRet) : undefined;
  if (icons !== undefined) facts.icons = icons;
  const api = iconRet !== null ? apiObject(img, iconRet) : undefined;
  if (api !== undefined) facts.api_object = api;
  const textCb = at(GPI_TEXT_CALLBACK_E143), devices = textCb !== null ? guiDevices(img, textCb) : undefined;
  if (devices !== undefined) facts.gui_devices = devices;
  const loop = kcb !== null && qerd !== null ? displayLoop(img, kcb, qerd) : null;
  const resend = [PALETTE_RESEND_E143, DISPLAY_SYNC_SEND_E143, SYNC_SEND_E143].map(at);
  const dispq = { ...(qewr !== null && { sends: displaySends(img, qewr) }), ...(loop !== null && { loop, receive: displayReceive(img, loop, qerd), start: displayStart(img, loop, qerd) }),
    ...(loop !== null && qewr !== null && { replies: displayReplies(img, loop, qewr) }),
    ...(!resend.includes(null) && { resend: resendReturn(img, ...resend) }) };
  if (Object.keys(dispq).length) facts.dispq = dispq;
  // (no wrappers where the getter is not placed: then bin/port.mjs places none of E143's, placedRulePlaces)
  const convert = stillConverter(img, at), still = convert !== null ? stillFields(img, convert) : null;
  const enlarge = at(ENLARGE_CONVERT_E143);
  facts.play = { wrappers: component !== null ? componentWrappers(img, component) : [], ...(convert !== null && { still: still && { convert, ...still } }), index: { record: indexRecord(img) },
    zoom_steps: zoomSteps(img), ...(enlarge !== null && { enlarge_status: enlargeStatus(img, enlarge) }) };
  if (loader !== null) facts.text = { lang_setting: langSetting(img, loader) };
  const rows = aeRows(img);
  if (interp !== null && rows) throw new Error(`readPlacedFacts: the AE interpolation is placed at ${h8(interp)} and aeRows finds a row form at ${h8(rows.init)}`);
  if (interp !== null || rows) facts.ae = rows ?? aeInit(img, interp);
  const period = {};
  for (const [dev, { vtotal }] of Object.entries(FRAME_PERIOD_E143)) {
    const fn = at(vtotal);
    if (fn !== null) period[dev] = framePeriod(img, fn);
  }
  if (Object.keys(period).length) facts.frame_period = period;
  if (hwInit !== null) facts.hw_timer = hwTimer(img, hwInit);
  if (crtCall !== null) facts.crt = { clock_read: crtClockRead(img, crtCall) };
  const levelRet = at(LEVEL_POST_RETURN_E143), ipiPost = at(IPI_POST_E143);
  if (levelRet !== null && ipiPost !== null) facts.xcpu = { level_func: levelFunc(img, levelRet, ipiPost) };
  const rtos = { ...(kcb !== null && { init_task: initTask(img, kcb) }), ...(wup !== null && { ta_wu: taWu(img, wup) }), ...(tsnd !== null && { tsnd_sites: tsndSites(img, tsnd) }) };
  if (Object.keys(rtos).length) facts.rtos = rtos;
  if (flashSave !== null) facts.store = { ...(dbInit !== null && { db_save: dbSave(img, dbInit, flashSave) }), app_saves: appSaves(img, flashSave) };
  const boot = at(REGISTRY_INIT_E143), save = at(STORE_SAVE_E143), nandWrite = at(NAND_WRITE_E143);
  if (![boot, save, nandWrite, dbInit].includes(null) && facts.store?.db_save !== undefined) {
    facts.nvram = nvramStores(img, { boot, save, write: nandWrite, cflush: at(K_CFLUSH_E143), dbInit, dbSave: facts.store.db_save });
  }
  const touchLen = touchArgs(img, tpWrite, tpRead);
  if (Object.keys(touchLen).length) facts.touch_args = touchLen;
  const dial = dialPtr !== null ? dialStore(img, dialPtr) : undefined;
  if (dial !== undefined) facts.dial = dial;
  const uiPost = at(UI_IN_POST_E143), uiSink = at(UI_IN_SINK_E143);
  const inject = uiInject(img);
  const uiIn = { ...(inject !== undefined && { inject }), ...(kcb !== null && uiFlag !== null && { task: uiInTask(img, kcb, uiFlag) }), ...(uiPost !== null && uiSink !== null && { forward: uiInForward(img, uiPost, uiSink) }) };
  if (Object.keys(uiIn).length) facts.ui_in = uiIn;
  if (kcb !== null) {
    const off = flashSave !== null ? powerOff(img, flashSave) : undefined;
    facts.power = { task: powerTask(img, kcb), ...(flashSave !== null && { off }), ...(off && { later: powerLater(img, off.pwr.init), sleep: powerSleep(img, kcb, flashSave) }) };
    const expander = portExpander(img, kcb);
    if (expander !== null) facts.port_expander = expander;
  }
  const pixmap = pixelMapping(img);
  if (pixmap !== undefined) facts.pixel_map = pixmap;
  const acc = kcb !== null ? accelerometer(img, kcb) ?? accelerometerPin(img, kcb) : undefined;
  if (acc !== undefined) facts.acc = acc;
  const tpStart = kcb !== null && tpTask !== null && taSt !== null ? touchStart(img, kcb, tpTask, taSt) : undefined;
  if (tpStart !== undefined) facts.touch_start = tpStart;
  const uiOut = kcb !== null && taSt !== null ? uiOutStart(img, kcb, taSt) : undefined;
  if (uiOut !== undefined) facts.ui_out_start = uiOut;
  const syncSend = at(SYNC_SEND_E143), pressure = kcb !== null && taSt !== null && syncSend !== null ? pressureSensor(img, kcb, taSt, syncSend) : undefined;
  if (pressure !== undefined) facts.pressure = pressure;
  const hasTouch = touchDriver(img);
  const tpMask = hasTouch ? at(TP_MASK_E143) : null;
  if (tpMask !== null) facts.touch_mask = { word: touchMask(img, tpMask) };
  facts.touch_regs = (tpWrite !== null && tpRead !== null && hasTouch ? touchRegList(img, tpWrite, tpRead) : undefined) ?? null;
  const evWt = at(OLYEVWT_E143);
  if (tpTask !== null && evWt !== null && qerd !== null) facts.touch_task = touchQueue(img, tpTask, evWt, qerd);
  const modeSet = takeFrame !== null ? frameModeSet(img, takeFrame) : undefined;
  if (modeSet !== undefined) facts.frame_mode = { set: modeSet };
  const planeSet = modeSet ?? at(FRAME_MODE_SET_E143), plane = planeSet !== null ? framePlane(img, planeSet) : undefined;
  if (plane !== undefined) facts.frame_plane = plane;
  if (!propSites.includes(null)) {
    const device = propDevice(img, propSites), evf = evfCode(img, device);
    facts.prop = { device, ...(evf !== undefined && { evf_code: evf }) };
  }
  const focalNow = at(LENS_FOCAL_NOW_E143), zoomTable = focalNow !== null ? lensZoomTable(img, focalNow) : undefined;
  const lensRecord = at(LENS_RECORD_E143);
  if (zoomTable !== undefined && lensRecord !== null) facts.lens_record = { zoom_table: zoomTable, static: lensStatic(img, lensRecord) };
  const lensQueue = at(LENS_COMMAND_QUEUE_E143), lensState = at(LENS_STATE_E143);
  const lock = lensState !== null ? lensLock(img, lensState) : null;
  const lens = kcb !== null && taSt !== null && qerd !== null && lensQueue !== null ? lensDriver(img, { kcb, taSt, qerd, commandQueue: lensQueue, lock }) : undefined;
  if (lens !== undefined) facts.lens_driver = lens;
  facts.lens_lock = lock;
  const reactiveVts = Object.entries(REACTIVE_VT_E143).map(([k, v]) => [k, at(v)]);
  if (reactiveVts.every(([, v]) => v !== null)) facts.reactives = Object.fromEntries(reactiveVts.map(([k, v]) => [k, reactive(img, v, k)]));
  const rails = lens !== undefined ? railControl(img, kcb) : undefined;
  if (rails !== undefined) facts.rail_control = rails;
  const recF = kcb !== null ? recFile(img, kcb) : undefined, rec = recF ?? (kcb !== null ? recFileQueue(img, kcb) ?? recFileInline(img, kcb) : undefined);
  if (rec !== undefined) facts.rec_file = rec;
  // the E118 family's REC version (recFileFrame: REC_FILE on its queue alone, the file context in the record's frame)
  const recFrame = rec === undefined && kcb !== null ? recFileFrame(img, kcb) : undefined;
  if (recFrame !== undefined) facts.rec_file = recFrame;
  // the exposure and the focal length of a still's Exif as S-EXIFPRM converts them, on the bodies whose EXIF set the
  // lab does not run (rec_file's exif without a set); null where exifShot reads none: the template's values stay
  if (facts.rec_file !== undefined && facts.rec_file.exif.set === undefined) facts.exif_shot = exifShot(img) ?? null;
  // REC_IMAGE's parts where REC is recFile's version (REC_FILE on its flag, which REC's shared init binds); the
  // versions with REC_FILE on its queue alone (recFileQueue's, recFileInline's and recFileFrame's) have their own rule;
  // null where neither reads the task (S-RECIMAGE)
  if (recF !== undefined) facts.rec_image = recImage(img, kcb, recF);
  else if (facts.rec_file !== undefined) facts.rec_image = recImageQueue(img, kcb, facts.rec_file) ?? null;
  // Dual Independent's second image (SlotNo, the double-slot buffer, the slots' settings and file types), on the same
  if (recF !== undefined) facts.dual_slot = dualSlot(img, recF);
  // TAKE's requests as S-MODPOST and S-TAKERDY take them, on the same bodies (E143, E146, E147)
  if (recF !== undefined) facts.take_requests = takeRequests(img, at, qewr);
  // TAKE's take-complete event as S-TAKECMPL posts it, on the same bodies
  if (recF !== undefined) facts.take_complete = takeComplete(img, at);
  // TAKE_FOCUS's AF result as S-AFRESULT publishes it, and REC_IMAGE's take-free event as S-TAKEFREE publishes it, on
  // the same bodies
  if (recF !== undefined) facts.af_result = afResult(img, at);
  // whether S1 runs an AF (the ids of the sequence parts' focus-mode test, or of their AF lock mode) as HALF_AF asks it,
  // on every body (finding 200)
  facts.half_af = halfAf(img, at);
  if (recF !== undefined) facts.take_free = takeFree(img, at);
  // REC_MAIN's receive of a request as S-RECREQ runs it for an HDR merge, on the same bodies
  if (recF !== undefined) facts.rec_request = recRequest(img, at);
  // the movie module's copy as S-MOVFRAMES writes it, on the same bodies
  if (recF !== undefined) facts.movie_frames = movieFrames(img, at);
  // TAKE_FUNC's wait for a frame in the movie mode as S-MOVZOOM ends it, on the same bodies
  if (recF !== undefined) facts.movie_zoom = movieZoom(img);
  // the movie's time left counted down as S-MOVLEFT runs it, on the same bodies
  if (recF !== undefined) facts.movie_left = movieLeft(img, at, facts.movie_frames);
  if (recF !== undefined) facts.movie_timecode = movieTimecode(img, at);
  // the movie recorder's file as S-MOVFILE makes it, on the same bodies
  if (recF !== undefined) facts.movie_file = movieFile(img, at);
  // TAKE's exposure for a still's record as S-EXIFPRM gives it, on the same bodies
  if (recF !== undefined) facts.take_exposure = takeExposure(img, at);
  // TAKE's shot for a still as H-SHOTALLOC allocates it, on the same bodies
  if (recF !== undefined) facts.take_shot = takeShot(img);
  // the play module's tasks, and whether PLAY_DECODE is one of them
  const playStarts = playTasks(img), decodes = playStarts?.some(([, name]) => name === 'PLAY_DECODE') ?? false;
  // the five parts of TAKE's protocol on the bodies before the OM-1, where all of them read (the older REC versions)
  if (recF === undefined && facts.rec_file !== undefined) {
    let { skip, ...parts } = takeProtocol(img, at, qewr);
    if (skip !== undefined) ({ skip, ...parts } = takeProtocolOld(img, at, qewr, at(MODULE_EVENT_POST_E143)));   // (E118, E120, E122)
    if (skip === undefined) {
      Object.assign(facts, parts);
      const view = viewBank(img);                                                  // (the rec view its shot then has)
      if (view !== undefined) facts.view_bank = view;
      if (decodes) {                                                               // (not on the E118 family: finding 213)
        const spans = playSpans(img);                                              // (the banks playback decodes into)
        if (spans !== undefined) facts.play_spans = spans;
        const edits = editPool(img);                                               // (and its work buffers, off the DRAM)
        if (edits !== undefined) facts.edit_pool = edits;
        const edited = playEdits(img);                                             // (and where an edit's pictures go)
        if (edited !== undefined) facts.play_edits = edited;
        const rows = imgRows(img);                                                 // (and the through image's scaler, off)
        if (rows !== undefined) facts.play_rows = rows;
        const effects = effectTasks(img);                                          // (and the slideshow's fade)
        if (effects !== undefined) facts.play_effects = effects;
        const ring = eventRing(img);                                               // (and the application's event ring)
        if (ring !== undefined) facts.event_ring = ring;
      }
      const serv = servMain(img);                                                  // (the service its events then need)
      if (serv !== undefined) facts.serv_main = serv;
    }
  }
  // TAKE's own fills of a still's shot as H-TAKEFILLS runs them, on the same bodies
  if (recF !== undefined) facts.take_fills = takeFills(img, at, recF.exif);
  // the play module's start on every body, its view decode at the image library where PLAY_DECODE asks for it (finding
  // 193: not on the E118 family, where the port has E143's issue at the library's synchronous resize, of 19 callers), and
  // the header maker's Huffman tables
  const playIssue = decodes ? at(PLAY_ISSUE_E143) : null;
  facts.play.dht = playDht(img);
  if (playStarts !== undefined) facts.play.tasks = playStarts;
  if (playIssue !== null) facts.play.decode = playDecode(img, playIssue);
  // CPU 3's MDET and the subject frames, on the same bodies
  if (recF !== undefined) Object.assign(facts, mdetFacts(img, at));
  const apiReturn = at(API_SEND_RETURN_E143);
  if (apiReturn !== null) facts.api = { ...apiTargets(img, apiReturn), pc_pd: objectNameId(img, PC_PD_NAME) };
  return facts;
}

// What the rules read from one body (src/fw/ports.mjs FACTS[code], written by bin/port.mjs): img is its main block
// expanded in place (src/fw/expand.mjs with preload []), family its board family's facts (src/fw/board.mjs: reset_head,
// sram, sram_size, vsc), resLoad its resource block's load address (src/lab/resources.mjs loadAddress). Returns {board:
// {core_byte, library, preload, vector_page, dram_size}} for a family whose reset head copies with the flash-copy
// routine (only vector_page and dram_size for reset_head null, the E143 family's; and vsc: {levels} on a kind-3 VSC's), {res: {font_limit, string_limit}},
// {menu: {list_menu, tab_memory, page_memory, take, caller, task}}, {kernel: {cpus, handlers}}, {errlog: {entry}}, {scpu: {backup, watchdog}}, {display:
// {change_task, change_entry, queue_word, queue_id, task_init, frame_wait, timer_sleep, sync, face_colour}}, {timer:
// {reload_less_one}}, {dial: {select, select_end, table_ptr, table0}}, {touch_panel: {driver}}, {lens: {mount, focal, flags, aperture, focus}}, {ae_plan: {bv, tv, sv, av}}, {ae_result: {writer, spot, esp, ..}}, {ae_meter: {job, state, record, ..}} (E143, E146 and E147 alone), {ae_meter_old: {loop, job, kind, record, ..}} (the other 16), {ae_loop: {state, lock}} (eight bodies), {ae_smooth: {filter, state, ctx, ..}} (E143, E146 and E147), {gui_events: {animation_end}}, {iic:
// {waits}}, {touch: {i2c_write, i2c_read}}, {touch_api: {open}}, {touch_int: {wait, poll, word}},
// {board: {tp_int}, touch_pin: {callback, gio_slots}}, {board: {compass_int}, compass: {init, callback, gio_slots,
// id_word, ready, matrix, turn, acc_init}}, {board: {acc_int}} (with acc_init), {shooting: {start, end, auto_through}}, {release: {cancel_recview, self_timer}}, {func_direct:
// {run, id}}, {movie_second: {fn, time, rec, run}}, {movie_second_rate: {true24, speed}},
// {movie_second_timecode: {begin, update, end, raw}},
// {movie_second_file: {open, block, drive, fill, remove, kind, quality}} (none on E143, E146 and E147), {touch_shoot: {exec, area: {tra, fn, object, alloc}, gesture: {tra, kind}}}, {sound_level: {request, end}}, {broker: {init}}, {card: {shots_query, detect, movie_rate, protect}}, {boot: {key, stage}}, {sections: {loader, switch, table, copied, ends, head}} (null where its rule reads none), {dpc: {init}} (with board.dpc), {sio: {tx_start, rx_start, done, dispatch, restart, channels}}, {storage: {init, tasks, fileclbk, nand, command, album_init, status, cflush, names}}, {power_off: {usb_disconnect}}, {gui: {stride, height,
// banks, kind3}}, {recview: {word, standby}}, {cbs: {NAME: code}}, {mode_dial: {table, names}}, {prop_store: {init,
// objects}}, {mm_init} and {ctors: [[table, count]]} (no memories, take, GUI task, handlers, task init, timer sleep, face colour, timer,
// dial, touch, touch_api, shooting, func_direct, boot, dpc, sio, power_off, cbs or prop_store part where its rule reads
// none; sync and recview null where their rules read none (none of the 18); touch_int null where its rule reads
// none, E145, E146 and E147 (E143 too, which has no entry in FACTS); board.tp_int and touch_pin where touchIntPin reads
// them (the E144 and E118 families' bodies with a touch panel), none elsewhere; the frame wait null where its rule
// reads none, E120's, which S-FRAMEWAIT then
// leaves out,
// src/lab/menu.mjs; mm_init null where its rule reads none, every body but the E118 family's). Throws for a reset_head with no rule here, and where a rule throws.
export function readFacts({ img, family, resLoad }) {
  const facts = {};
  if (family.reset_head === 'flash-copy') {
    const { library, preload } = resetHead(img);
    facts.board = { core_byte: coreByte(img, family.sram, family.sram_size), library, preload };
  } else if (family.reset_head !== null) throw new Error(`readFacts: board reset_head ${JSON.stringify(family.reset_head)} has no rule here`);
  facts.board = { ...facts.board, vector_page: vectorPage(img) };
  if (family.vsc.kind === 3) facts.board.vsc = { levels: vscLevels(img, family.vsc.base) };
  const { font, string } = resLoader(img, resLoad);
  facts.res = { font_limit: font.limit, string_limit: string.limit };
  const take = guiTake(img);
  const caller = guiCaller(img, take), task = guiTask(img);
  const lists = listMenu(img);
  facts.menu = { list_menu: lists, ...menuMemory(img), ...(lists && menuTables(img)), ...(take !== undefined && { take, caller }), ...(task !== undefined && { task }) };
  const cpus = kernelCpus(img), handlers = handlerTables(img, cpus), ipi = ipiTables(img, cpus);
  facts.kernel = { cpus, ...(handlers !== undefined && { handlers }), ...(ipi !== undefined && { ipi }) };
  facts.mutex = kernelMutex(img);
  facts.errlog = { entry: errlogEntry(img) };
  facts.api_methods = apiMethods(img);
  const attrs = fontAttrs(img);
  if (attrs !== undefined) facts.font_attrs = attrs;
  facts.scpu = { backup: scpuBackup(img), watchdog: scpuWatchdog(img) };
  const cut = powerCut(img, facts.board.library ?? null), fill = sleepFill(img);
  if (cut !== null) facts.power_cut = cut;
  if (fill !== null) facts.sleep = fill;
  const frame = frameWait(img), sleep = timerSleep(img), sync = displaySync(img);
  const taskInit = displayTaskInit(img), faceColour = faceColourSet(img), through = throughApi(img);
  facts.display = {
    change_task: displayChangeTask(img), change_entry: displayChangeEntry(img), ...displayQueue(img),
    ...(taskInit !== undefined && { task_init: taskInit }),
    init_2nd: displayInit2nd(img),
    frame_wait: frame ?? null, ...(sleep !== undefined && { timer_sleep: sleep }),
    sync: sync ?? null, ...(faceColour !== undefined && { face_colour: faceColour }), through: through ?? null,
  };
  const lessOne = timerReloadLessOne(img);
  if (lessOne !== undefined) facts.timer = { reload_less_one: lessOne };
  const dial = dialSelect(img);
  if (dial !== undefined) facts.dial = dial;
  facts.touch_panel = { driver: touchDriver(img) };
  facts.lens = { mount: lensMount(img), focal: builtinFocal(img), flags: lensWords(img), aperture: lensAperture(img), focus: lensFocus(img) };
  facts.ae_plan = aePlan(img);
  facts.ae_result = aeResult(img);
  const meter = aeMeter(img);
  if (meter !== undefined) facts.ae_meter = meter;
  const old = meter === undefined ? aeMeterOld(img) : undefined;
  if (old !== undefined) facts.ae_meter_old = old;
  const loop = aeLoop(img);
  if (loop !== undefined) facts.ae_loop = loop;
  const smooth = aeSmooth(img, loop);
  if (smooth !== undefined) facts.ae_smooth = smooth;
  facts.gui_events = { animation_end: animationEnd(img) };
  facts.iic = { waits: iicWaits(img) };
  const touch = touchI2c(img);
  if (touch !== undefined) facts.touch = touch;
  const tpOpen = touchOpen(img);
  if (tpOpen !== undefined) facts.touch_api = { open: tpOpen };
  const shooting = shootingService(img);
  if (shooting !== undefined) facts.shooting = shooting;
  const shootEnd = shootingEnd(img);
  if (shootEnd !== undefined) facts.shooting_end = shootEnd;
  const release = releaseCalls(img);
  if (release !== undefined) facts.release = release;
  const direct = funcDirect(img);
  if (direct !== undefined) facts.func_direct = direct;
  const movie = funcMovie(img);
  if (movie !== undefined) facts.func_movie = movie;
  const second = movieSecond(img);
  if (second !== undefined) {
    facts.movie_second = second;
    facts.movie_second_rate = movieSecondRate(img);
    const timecode = movieSecondTimecode(img, second);
    if (timecode !== undefined) facts.movie_second_timecode = timecode;
    facts.movie_second_file = movieSecondFile(img);
  }
  const touchShot = touchShoot(img);
  if (touchShot !== undefined) facts.touch_shoot = touchShot;
  const sound = soundLevel(img);
  if (sound !== undefined) facts.sound_level = sound;
  facts.broker = { init: brokerInit(img) };
  facts.card = { shots_query: shotsQuery(img), detect: cardDetect(img), movie_rate: movieRate(img) };
  facts.boot = bootState(img);
  facts.sections = sectionLoader(img);
  facts.section_tiers = sectionOrder(img, facts.boot.stage, facts.sections)?.tiers ?? null;
  facts.mm_init = mmInit(img);
  const wifi = wifiManager(img);                             // S-WIFIMNGR's reads
  if (wifi !== undefined) facts.wifi_manager = wifi;
  const dpc = deferredCalls(img);
  if (dpc !== undefined) { facts.board.dpc = { triggers: dpc.triggers, irqs: dpc.irqs }; facts.dpc = { init: dpc.init }; }
  facts.encoder = encoderInit(img);
  if (facts.encoder.refused === undefined) facts.board.encoder = { base: facts.encoder.base, irq: facts.encoder.irq };
  const adc = adDriver(img);
  if (adc !== undefined) facts.adc = adc;
  const sio = sioDriver(img);
  if (sio !== undefined) facts.sio = sio;
  const storage = fileSystem(img);
  if (storage !== undefined) facts.storage = storage;
  // the second card slot (cardSlots), on a body whose card driver has two drives (E143's detect form, or UI_IN's)
  const slots = storage !== undefined ? cardSlots(img, storage.command, { drives: facts.card.detect.drives, shots: facts.card.shots_query }) : undefined;
  if (slots !== undefined) facts.card.slots = slots;
  const protect = cardProtect(img);                                  // the card's lock switch, where the rule reads its pin
  if (protect !== undefined) facts.card.protect = protect;
  const media = mediaHls(img, storage);
  if (media !== undefined) facts.media = media;
  facts.recorder = recorder(img);
  facts.dcf = { counts: dcfCounts(img) };
  facts.erase = pictureErase(img);
  facts.picture_edit = pictureEdit(img);
  facts.media_status = mediaStatus(img);
  facts.mount_state = mountState(img);
  const usbOff = usbPowerOff(img);
  if (usbOff !== undefined) facts.power_off = { usb_disconnect: usbOff };
  facts.gui = guiCanvas(img);
  if (family.dram_rule !== 'mm-bank0' && family.dram_rule !== 'gui') throw new Error(`readFacts: board dram_rule ${JSON.stringify(family.dram_rule)} has no rule here`);
  facts.board.dram_size = family.dram_rule === 'mm-bank0' ? mmDramSize(mmBank0(img), facts.gui) : dramSize(facts.gui);
  facts.board.lv_bank = lvBank(img);
  const recview = recViewStandby(img);
  facts.recview = recview ?? null;
  facts.touch_int = touchIntWait(img) ?? null;
  const tpPin = touchIntPin(img, facts.board?.preload ?? []);
  if (tpPin !== undefined) { facts.board.tp_int = tpPin.board; facts.touch_pin = { callback: tpPin.callback, gio_slots: tpPin.gio_slots }; }
  const lensBoard = lensPort(img, facts.board?.preload ?? []);          // the lens mount's controller and detect pin
  if (lensBoard !== undefined) facts.board.lens = lensBoard;
  const compass = compassPin(img, facts.board?.preload ?? []);
  if (compass !== undefined) { const { board, acc_board, ...rest } = compass; facts.board.compass_int = board; if (acc_board) facts.board.acc_int = acc_board; facts.compass = rest; }
  const cbs = cbsIds(img);
  if (cbs !== undefined) facts.cbs = cbs;
  facts.mode_dial = modeDial(img);
  const propStoreInit = propStore(img);
  if (propStoreInit !== undefined) facts.prop_store = propStoreInit;
  facts.ctors = ctorTables(img);
  facts.hdmi = { calib: hdmiCalib(img) };
  facts.strobe_charge = strobeCharge(img);
  facts.pic_sizes = picSizes(img);
  facts.shoot_hist = shootHistogram(img);
  return facts;
}

// The E143 addresses the rules place in a body (bin/port.mjs rulePairs, src/fw/place.mjs placer): E143 address -> {to,
// how}. rulePlaces(facts), from readFacts' result: E143's touch-panel I2C functions at the traced ones (touchI2c, how
// 'touch-trace'); the shooting service's start and end at their traces' loads (shootingService, 'service-trace'); the
// GUI task's take after its receive loop (guiTake, 'take-loop') and its caller word after it (guiCaller,
// 'take-caller'); the GUI task's entry at its start trace's load (guiTask, 'task-trace'); the
// ListMenu pages' custom-value and mode alias tables at their look-up loops' (menuTables, 'table-loop'); the function direct start after its checks (funcDirect, 'direct-checks'); the event broker init by its opening and slot loop (brokerInit, 'broker-slots'); the
// error log by its test of the id's module (errlogEntry, 'module-test'); the interrupt handler tables at the attach's
// stores (handlerTables, 'attach-stores'); the inter-CPU post's descriptors and doorbell registers where the post
// indexes them (ipiTables, 'post-index'); the kernel's mutex lock and unlock by their openings (kernelMutex,
// 'mutex-opening'); the font attribute table's word at its allocation's store (fontAttrs, 'attr-store'); the
// menu's setting write and the GUI's paint question by the ids they send (apiMethods, 'api-id'); the
// remaining-shots query at the callee whose
// result the application's getAvailableShootCount stores (shotsQuery, 'shots-method'); the SD card's HLS media status
// word at the one its setter's medium 4 stores (mediaStatus, 'status-setter'), its mount state word at the one the
// mount state's setter stores for medium 4 (mountState, 'mount-setter'); the touch panel's open by its
// trace or its form (touchOpen, 'open-rule'); the display task init as the function that creates the DISPLAY queue
// (displayTaskInit, 'queue-init'); the face plane's colour setter at the one that loads its trace (faceColourSet,
// 'cpdata-trace'); the through-image API by its form and the display state at the record its driver indexes (throughApi,
// 'th-form'); the lens driver's attach and valid flags at lens 0's words where it keeps a word per lens
// (lensWords, 'lens-words'), its aperture derive at the function that copies the apertures (lensAperture,
// 'aperture-copy').
export function rulePlaces(facts) {
  return new Map([
    ...Object.entries(facts.touch ?? {}).map(([k, to]) => [TOUCH_E143[k], { to, how: 'touch-trace' }]),
    ...Object.entries(facts.shooting ?? {}).map(([k, to]) => [SHOOTING_E143[k], { to, how: 'service-trace' }]),
    ...(facts.menu.take !== undefined ? [[GUI_TAKE_E143, { to: facts.menu.take, how: 'take-loop' }]] : []),
    ...(facts.menu.caller !== undefined ? [[GUICALLER_E143, { to: facts.menu.caller, how: 'take-caller' }]] : []),
    ...(facts.menu.task !== undefined ? [[GUI_TASK_E143, { to: facts.menu.task, how: 'task-trace' }]] : []),
    ...['custom_values', 'mode_alias'].filter((k) => facts.menu[k]).map((k) => [MENU_TABLES_E143[k], { to: facts.menu[k].table, how: 'table-loop' }]),
    ...(facts.func_direct ? [[FUNC_DIRECT_E143, { to: facts.func_direct.run, how: 'direct-checks' }]] : []),
    [BROKER_E143, { to: facts.broker.init, how: 'broker-slots' }],
    [ERRLOG_E143, { to: facts.errlog.entry, how: 'module-test' }],
    ...(facts.kernel.handlers !== undefined ? [[HANDLER_TABLE_E143, { to: facts.kernel.handlers, how: 'attach-stores' }]] : []),
    ...(facts.kernel.ipi !== undefined ? [[IPI_DESC_E143, { to: facts.kernel.ipi.desc, how: 'post-index' }], [IPI_REGS_E143, { to: facts.kernel.ipi.regs, how: 'post-index' }]] : []),
    ...['loc', 'unl'].filter((k) => facts.mutex?.[k] != null).map((k) => [MUTEX_E143[k], { to: facts.mutex[k], how: 'mutex-opening' }]),
    ...(facts.font_attrs !== undefined ? [[FONT_ATTRS_E143, { to: facts.font_attrs, how: 'attr-store' }]] : []),
    ...Object.entries(facts.api_methods ?? {}).map(([k, to]) => [API_METHODS_E143[k], { to, how: 'api-id' }]),
    [SHOTS_QUERY_E143, { to: facts.card.shots_query, how: 'shots-method' }],
    [MEDIA_STATUS_E143, { to: facts.media_status, how: 'status-setter' }],
    [MOUNT_STATE_E143, { to: facts.mount_state, how: 'mount-setter' }],
    ...(facts.touch_api ? [[TP_OPEN_E143, { to: facts.touch_api.open, how: 'open-rule' }]] : []),
    ...(facts.display.task_init !== undefined ? [[DISPLAY_TASK_INIT_E143, { to: facts.display.task_init, how: 'queue-init' }]] : []),
    ...(facts.display.face_colour !== undefined ? [[FACE_COLOUR_SET_E143, { to: facts.display.face_colour, how: 'cpdata-trace' }]] : []),
    ...(facts.display.through ? ['api', 'state'].map((k) => [THROUGH_E143[k], { to: facts.display.through[k], how: 'th-form' }]) : []),
    ...(facts.lens.flags ? ['attach', 'valid'].map((k) => [LENS_DRIVER_E143.flags[k], { to: facts.lens.flags[k], how: 'lens-words' }]) : []),
    ...(facts.lens.aperture !== null ? [[LENS_APERTURE_E143, { to: facts.lens.aperture, how: 'aperture-copy' }]] : []),
  ]);
}
// placedRulePlaces(facts, e143, place), from readPlacedFacts' result (e143: E143's main block; place: the port's
// place(), E143 address -> {to} or null): E143's AE init at the one the interpolation's wrapper follows (aeInit, how
// 'ae-wrapper') or at the row form's (aeRows, 'ae-rows'), and there the exposure plan at the block its calculation
// copies it to (aePlanCommit, 'plan-commit'); E143's frame period words at the words the getters after the
// vtotal functions read (framePeriod, 'period-getter'); each of E143's play component wrappers (componentWrappers,
// 'component-method') at the wrapper here that calls the place of its method, or the same vtable slot; where its method
// is not placed, at the wrapper the map placed it on if no other took that one; else, or where two of E143's would
// share one, unplaced (E137's map put getSelectPicNumber on 0x507bc194, which gets another object, D); CPU 0's init
// task at its static task table's row of task 1 (initTask, 'task-table'); OlyTaWu at the wup_tsk caller with its
// opening (taWu, 'wup-opening'); the DISPLAY task loop at the static task that runs to the DISPLAY queue's receive
// (displayLoop, 'queue-receive'); the UI_IN task at the static task that runs to its flag word's load (uiInTask,
// 'flag-wait'); the touch init and the touch task's id word at the boot's start of the touch task (touchStart,
// 'task-start'); the touch task's flag word at the word its loop waits on (touchQueue, 'touch-wait'); the touch
// gesture mask's word at the mask set's store (touchMask, 'mask-store'); the DB init's
// flash save return at the one call of the flash save in the DB init (dbSave, 'db-save'); the hardware-timer table
// pointer at the word the hardware-timer init keeps it in, unplaced where the init indexes a fixed table (hwTimer,
// 'timer-init'); the C-runtime clock read at the target of the call at the place of E143's
// (crtClockRead, 'call-target'); the frame display mode set at the one the TAKE request's clamp calls (frameModeSet,
// 'take-clamp'); the AF upload at the frame plane's mode-3 upload, unplaced where the plane has none (framePlane,
// 'plane-mode'); the function the audio level's request posts to CPU 2 at that post's load (levelFunc, 'post-load');
// the dial init at the dial-table store's select where dialStore reads it (dialStore, 'dial-store'); the setting write
// at the wrapper after the getter's (settingSet, 'after-getter'); UI_IN's code entry at the first calling function after
// the mode dial's loop (uiInject, 'after-dial').
export function placedRulePlaces(facts, e143, place) {
  const out = new Map();
  if (facts.store?.db_save !== undefined) out.set(DB_SAVE_RETURN_E143, { to: facts.store.db_save, how: 'db-save' });
  if (facts.setting_set !== undefined) out.set(SETTING_SET_E143, { to: facts.setting_set, how: 'after-getter' });
  if (facts.rtos?.init_task !== undefined) out.set(INIT_TASK_E143, { to: facts.rtos.init_task, how: 'task-table' });
  if (facts.rtos?.ta_wu !== undefined) out.set(OLYTAWU_E143, { to: facts.rtos.ta_wu, how: 'wup-opening' });
  if (facts.dispq?.loop !== undefined) out.set(DISPLAY_LOOP_E143, { to: facts.dispq.loop, how: 'queue-receive' });
  for (const [k, to] of (facts.dispq?.replies ?? []).entries()) out.set(DISPLAY_REPLIES_E143[k], { to, how: 'reply-pair' });
  if (facts.dispq?.resend !== undefined) out.set(RESEND_RETURN_E143, { to: facts.dispq.resend, how: 'sync-send' });
  if (facts.app?.module9_outline !== undefined) out.set(MODULE9_OUTLINE_E143, { to: facts.app.module9_outline, how: 'module9-pair' });
  if (facts.app?.module9_pair !== undefined) out.set(MODULE9_PAIR_E143, { to: facts.app.module9_pair, how: 'module9-pair' });
  if (facts.ui_in?.task !== undefined) out.set(UI_IN_E143, { to: facts.ui_in.task, how: 'flag-wait' });
  if (facts.ui_in?.inject !== undefined) out.set(UI_INJECT_E143, { to: facts.ui_in.inject, how: 'after-dial' });
  if (facts.touch_start) {
    out.set(TOUCH_INIT_E143, { to: facts.touch_start.init, how: 'task-start' });
    out.set(TOUCH_TASK_ID_E143, { to: facts.touch_start.id_word, how: 'task-start' });
  }
  if (facts.touch_task) out.set(TP_FLAG_E143, { to: facts.touch_task.flag, how: 'touch-wait' });
  if (facts.touch_mask) out.set(TP_MASK_WORD_E143, { to: facts.touch_mask.word, how: 'mask-store' });
  if (facts.ae) out.set(AE_INIT_E143, { to: facts.ae.init, how: facts.ae.rows === undefined ? 'ae-wrapper' : 'ae-rows' });
  if (facts.ae?.plan !== undefined) out.set(AE_PLAN_E143, { to: facts.ae.plan, how: 'plan-commit' });
  for (const [dev, to] of Object.entries(facts.frame_period ?? {})) out.set(FRAME_PERIOD_E143[dev].word, { to, how: 'period-getter' });
  if (facts.xcpu) out.set(LEVEL_FUNC_E143, { to: facts.xcpu.level_func, how: 'post-load' });
  if (facts.hw_timer) out.set(HW_TIMER_PTR_E143, { to: facts.hw_timer.ptr ?? null, how: 'timer-init' });
  if (facts.crt) out.set(K_CRT_134D_E143, { to: facts.crt.clock_read, how: 'call-target' });
  if (facts.frame_mode) out.set(FRAME_MODE_SET_E143, { to: facts.frame_mode.set, how: 'take-clamp' });
  if (facts.frame_plane) out.set(AF_UPLOAD_E143, { to: facts.frame_plane.uploads[2], how: 'plane-mode' });
  if (facts.dial?.init !== undefined) out.set(DIAL_INIT_E143, { to: facts.dial.init, how: 'dial-store' });
  if (facts.icons) {
    out.set(ICON_TABLE_E143, { to: facts.icons.table, how: 'icon-store' });
    out.set(ICON_AUX_E143, { to: facts.icons.aux, how: 'icon-store' });
  }
  if (facts.api_object) out.set(API_OBJECT_E143, { to: facts.api_object.word, how: 'api-getter' });
  if (facts.gui_devices) out.set(GUI_DEVICES_E143, { to: facts.gui_devices.devices, how: 'device-loop' });
  if (facts.play) {
    const here = facts.play.wrappers, pairs = new Map();
    for (const w of componentWrappers(e143, COMPONENT_GETTER_E143)) {
      const m = w.method === undefined ? null : place(w.method)?.to ?? null;
      const hits = here.filter((x) => (w.method === undefined ? x.slot === w.slot : m !== null && x.method === m));
      pairs.set(w.entry, hits.length === 1 ? hits[0].entry : w.method !== undefined && m === null ? { map: place(w.entry)?.to ?? null } : null);
    }
    const taken = new Set([...pairs.values()].filter((t) => typeof t === 'number'));
    const to = new Map([...pairs].map(([v, t]) => [v, typeof t === 'number' || t === null ? t : here.some((x) => x.entry === t.map) && !taken.has(t.map) ? t.map : null]));
    const claims = [...to.values()].filter((t) => t !== null);
    for (const [v, t] of to) out.set(v, { to: claims.indexOf(t) === claims.lastIndexOf(t) ? t : null, how: 'component-method' });
  }
  return out;
}
