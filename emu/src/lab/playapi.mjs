// The play HTTP API without HTTP: handle(req) answers one request,
// so the browser player's Worker (web/worker.mjs, over postMessage) and the node server (host/) (over HTTP) share one
// router. req = {method, path (with the query, as the request line has it), headers ({name: value}, any case), body (string or
// Uint8Array, POST)}; the answer is {status, headers: [[name, value], ...], body (Uint8Array)}, or a promise of it for
// the routes that wait (/api/status and /api/frame long polls, /api/input?sync=1). Answers are JSON.stringify's text;
// a request body is UTF-8 JSON (a leading byte order mark skipped), and a body that is not answers 400 {error: 'json'}.
// Numbers are JSON's: 10.0 and 10 are the same number, and an integer past 2^53 arrives rounded to a double.
// The player is the Player itself (the browser's Worker) or a host's proxy of it with the same fields (the node host's
// host/proxy.mjs: status_doc, log, frame, frame_seq, audio, stop, submit, enqueue, wait_result, wall).
// Per-host behaviour:
// - /api/frame answers the composite as raw RGBA (opts.frameRgba(w, h, raw) -> Uint8Array; Content-Type
//   application/octet-stream, plus X-Frame-Width and X-Frame-Height) for the browser, which draws it into a canvas;
//   with opts.framePng(w, h, raw, sha16) -> PNG bytes (the node server) it answers image/png. The
//   204 case and X-Frame-Seq, X-Device, X-Lab-Ns and X-Frame-Sha are kept in both.
// - The Host, token and Origin checks run only with opts.check (the node server: {token, port, noHost}; noHost is the
//   no-host-check mutant); in the Worker there is no network, and the page is the only client.
// - A method other than GET and POST answers 405 {error: 'method'} (Allow: GET, POST); node's own HTTP parser answers
//   malformed requests before the router (declared).
// - GET / serves opts.page (bytes, with __POSTER__ replaced) when given, else 404.
// - /api/pagetest hands the body to opts.onPagetest instead of writing <out>/pagetest.json (an error it throws escapes
//   the handler).
// - /api/lens: GET answers the lens asked for (the session's lens model, '' for none: the 12-40, the scene's zoom
//   free), whether the body has a lens mount and the lenses of src/lab/lenses.mjs; POST {lens} changes the lens through
//   the host (opts.onLens(key), which restarts the server with it, or without one for ''): 400 for a key the catalogue
//   does not have, the document again for the lens on the mount, 409 on a body with a built-in lens or with the host's
//   reason, 501 when the host cannot restart (no opts.onLens: the browser's Worker, whose start options pick the lens),
//   else {lens, switching: true}, the session stopping as for /api/quit.
// - /api/start: the start options a restart changes (node: host/startopts.mjs). GET answers opts.startDoc(): {started (this
//   start of the server: another one after a restart), options, refused (why none can be changed now, or null)};
//   POST {KEY: value, ...} through opts.onStart(body): 400 {error, reason} for a value no option takes, 409 with the host's
//   reason, 501 without the hook (the browser's Worker, whose page has its start options; a node without
//   process.execve), GET's document again when nothing changes, else {started, switching: true}, the session stopping as
//   for /api/quit.
// - /api/model: GET answers the run's model and the models
//   (src/fw/modeldoc.mjs modelDoc); POST {model} switches the host to another model: 400 for a code MODELS does not
//   have, the document again for the run's own, 501 when the host cannot switch (no opts.onSwitch: the browser's
//   Worker, whose page reloads with ?model= instead), 409 with the host's reason when it refuses (opts.onSwitch(code)
//   returns or resolves to one), else {model, switching: true}, and the session stops as /api/quit stops it (the host then starts the
//   chosen model's).
// - POST /api/debug (--debug-api, else 403 as /api/token): the live debug route (src/debug/live.mjs). The body is one
//   request of the debug API's JSON-lines protocol, queued as {type: 'debug', ...}; the answer is its response object
//   ({id, ok, ...}) once it ran, or after ?timeout=S (default 300) {ok: false, error: {type: 'Timeout'}}; an input the
//   Player refused before the route (no session) answers {ok: false, error: {type: 'Refused', message}}.
// - GET /api/session: what the session was started with that the page cannot change: the host's opt-ins
//   (opts.session: {host, lens (the lens option: 'native', 'stand-in', or 'option': player.mjs lensShown), lens_model
//   and lens_name (the lens asked for, src/lab/lenses.mjs: its key and name, or null), nvram (where S-NVRAM keeps the
//   camera's state: a file, the browser's OPFS or a --replay's log; or null), card (where the card is kept between
//   sessions, or null: in memory), card_size (a new
//   card's capacity in GiB, or null: the default 8 GiB SDHC card; above 32 an SDXC card, src/lab/sdcard.mjs), and
//   with a patch overlay patch (its summary, src/fw/patch.mjs)}), the HDMI port's option, whether the debug API is on,
//   and whether /api/card/image answers.
// - GET /api/card, /api/card/file?path=P, /api/card/image?path=P&max=N: the card's files (the players' Card panel),
//   each a {type: 'cardfiles'} input on the queue (src/lab/player.mjs card_files: read between ticks by the host's
//   env.cardView, web/cardfiles.mjs), answered once it ran (?timeout=S, default 60; none: 504). /api/card answers the
//   card's document ({slot, volume, files, truncated}, or {slot, error} for a volume the reader refuses); /file a
//   file's bytes (image/jpeg for a .JPG or .JPEG name, else application/octet-stream; Content-Disposition attachment);
//   /image a JPEG decoded by opts.cardImage(bytes, max) (web/cardfiles.mjs jpegRgba; 501 without it), as PNG with
//   opts.imagePng(w, h, rgba) (the node server) or as raw RGBA with X-Image-Width and X-Image-Height (the browser),
//   X-Image-Size the picture's own width x height; 422 for a file the decoder refuses. P is percent-decoded; max is
//   the drawn picture's larger side, 0 (default) for its own size. 409 for the Player's refusal (no reader, no card on
//   this body), 404 {error, slot} for a file the volume does not give.
// - GET /api/card/save: the whole card as a saved card's file (.omsd: bin/card.mjs, --card, the browser player's Card
//   file option), in parts: {id, size, part} of a copy made of the card at rest, then /api/card/save?id=I&at=N its bytes
//   from N, `part` of them at most (application/octet-stream), the last of which ends the copy. 409 {error, busy: true}
//   while the camera writes to the card (ask again), 404 for a copy that is gone.
// - POST /api/card/file {files: [{path, base64, date}, ...]}: files put on the running camera's card, a {type: 'cardput'}
//   input (src/lab/player.mjs card_put: the card out of the slot, written, in again). path: a DOS path, or none for the
//   next DCF name in DCIM; date ('YYYY:MM:DD HH:MM:SS'), or none, dates the entry. It never writes over a file. The
//   answer, once it ran (?timeout=S, default 300; none: 504), is {files: [{path, size, sha256, replaced}], inserted
//   (false: the card was out and stays out), playback (whether PLAY draws a picture in this session: a body whose play
//   module does not run in the lab shows its number alone)}; 409 {error} for a refusal: nothing was put (a blank or full card, a name
//   that is taken, a body with no card switch in the lab, no session).
// - GET /api/session-log: the session so far as one file for --replay (src/lab/player.mjs session_log,
//   src/lab/sessionfile.mjs: what is in it), a {type: 'sessionlog'} input on the queue, answered once it ran
//   (?timeout=S, default 60; none: 504; 409 once the session has stopped).
// - GET /api/ports: the USB cable, the second card slot, the cards' lock switches, the settings file and the position, or
//   the reason the body has none in the lab (the Card panel's rows): a {type: 'ports'} input (src/lab/player.mjs
//   ports), answered as /api/card is.
// - GET /api/settings-text: every section of the camera's settings as the firmware's own text (src/lab/player.mjs
//   settings_file, H-SETTEXT; the bodies with res_nand): {text (bytes, one a character), sections}. POST
//   /api/settings-text {text} gives one back: {result, not_taken: the camera's lines on what it left out, other_camera?, sections}. 409
//   {error} for a refusal: nothing was loaded (?timeout=S, default 300; none: 504).
// - GET /api/hdmi-frame?after=SHA: the HDMI output's picture as it stands when the input runs, 1920 x 1080 (a session
//   with --hdmi on, the cable in and the output open): a {type: 'hdmiframe'} input (src/lab/player.mjs hdmi_picture;
//   ?timeout=S as /api/card), so no lab time passes for it and the session log does not hold it. PNG or raw RGBA as
//   /api/frame, with X-Lab-Ns and X-Frame-Sha (the composite's sha, as X-Frame-Sha is there) and, as RGBA,
//   X-Image-Width and X-Image-Height; 204 with the two when the picture is still the one of the sha given; 409 with the
//   reason when there is none.
// - GET /api/audio?after=N: the sound the Player published after its event N (src/lab/audio.mjs audioDoc: {seq,
//   dropped, events}, each event's samples as base64 of little-endian 16-bit words), a long poll as /api/status is:
//   it answers once an event after N is there (or at once when N is not the newest seq, a page of an earlier
//   server), else after 25 s with no events; after=-1 answers at once with the newest seq and no events (where a page
//   starts, so that it plays only what comes after it). The player gives an AudioRing as audio (the Player's, or the
//   node host's proxy's copy); the browser's page answers this route itself (web/page.mjs).
// The host calls notify() after every published status, frame and sound and when the Player stops,
// and onFrame(w, h, raw, meta) from the Player's env.onFrame, which keeps the newest composite for /api/frame, and
// onHdmiFrame(w, h, raw, meta) from its env.onHdmiFrame, kept until the /api/hdmi-frame request it is for has answered.
// Worker-safe.
import { LENSES } from './lenses.mjs';
import { controlsDoc, screensDoc, STAND_INS, BODY_CONTROLS } from './playui.mjs';
import { CAMAPP_STAND_INS, LENS_MOUNT } from './camapp.mjs';
import { jsonType } from './player.mjs';
import { CONTROLS, apply_uiin_layout, noHolderRows, rotateOn } from './play.mjs';
import { decimalInt, decimalNumber } from '../util/parse.mjs';
import { base64Bytes } from '../util/bytes.mjs';
import { MODEL, MODEL_INFO, ON_LAB_MODEL } from '../fw/model.mjs';
import { MODELS } from '../fw/models.mjs';
import { modelDoc } from '../fw/modeldoc.mjs';
import { audioDoc } from './audio.mjs';

// /api/screens' stand_ins, the page's Stand-ins tab: a row for every label a session can report in use
// (player.mjs stand_ins_in_use; test/test_standins.mjs checks it): playui.mjs STAND_INS, the camera application's
// rows (camapp.mjs CAMAPP_STAND_INS; no label is in both) and the model's own stand-ins by name (modelStandInRows).
// STAND_INS's rows come first, in its order: the rows the page showed stay where they were, and the others follow them.
export function standInRows(info = MODEL_INFO) {
  return { ...STAND_INS, ...CAMAPP_STAND_INS, ...modelStandInRows(info) };
}
// A MODELS entry's own stand-ins as rows (src/fw/models.mjs return_stubs: [function, d0, name, why]; call_skips: [call
// site or fact path, name, why]; src/lab/play.mjs installs them): the entry's own reason, with what the lab does there
export function modelStandInRows(info) {
  const at = (a) => (typeof a === 'string' ? `the call the fact ${a} names` : `0x${(a >>> 0).toString(16).padStart(8, '0')}`);
  const rows = {};
  for (const [fn, d0, name, why] of info.return_stubs ?? []) rows[name] = `(this model's own, src/fw/models.mjs return_stubs) the function ${at(fn)} is not run and returns ${d0}: ${why}`;
  for (const [site, name, why] of info.call_skips ?? []) rows[name] = `(this model's own, src/fw/models.mjs call_skips) ${at(site)} is stepped over: ${why}`;
  return rows;
}

const enc = new TextEncoder();
const utf8 = new TextDecoder('utf-8', { fatal: true });      // a leading byte order mark is skipped
// A request body's JSON value: bytes (the node server) as UTF-8, a string (the browser's Worker) as it is; an empty
// body is {}. undefined when the body is not UTF-8 or not JSON.
export function readBody(raw) {
  try {
    const text = typeof raw === 'string' ? raw : utf8.decode(raw);
    return JSON.parse(text || '{}');
  } catch (e) {
    if (e instanceof SyntaxError || e instanceof TypeError) return undefined;     // TypeError: not UTF-8
    throw e;
  }
}
const isDict = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Uint8Array) && !(v instanceof Map);
// the largest side /api/card/image draws (web/cardfiles.mjs IMAGE_MAX), and how long a card read waits by default (s)
const CARD_IMAGE_MAX = 4096, CARD_TIMEOUT_S = 60;
// a file name as a quoted-string of Content-Disposition: printable ASCII, without quotes and backslashes
const dispositionName = (name) => name.replace(/[^ -~]|["\\]/g, '_');

// A request path split at its first '?', and its query as an object (later keys win, a bare key maps to '').
// Values are taken as they are (no percent-decoding).
function parseQuery(p) {
  const i = p.indexOf('?');
  const path = i < 0 ? p : p.slice(0, i), q = i < 0 ? '' : p.slice(i + 1);
  const args = {};
  for (const x of q.split('&')) {
    if (!x) continue;
    const j = x.indexOf('=');
    if (j < 0) args[x] = ''; else args[x.slice(0, j)] = x.slice(j + 1);
  }
  return [path, args];
}
// The integer query argument k (absent or empty: 0), or null for one that is not a decimal integer.
function intArg(args, k) {
  const v = Object.hasOwn(args, k) ? args[k] : '';
  return v === '' ? 0 : decimalInt(v);
}

export class PlayApi {
  constructor(player, opts = {}) {
    this.player = player;
    this.opts = opts;
    this.tables = opts.tables;               // play.mjs Tables of the image (/api/controls)
    this.frameRgba = opts.frameRgba ?? null;
    this.waiters = [];                       // [predicate, resolve, timer]
    this.raw = null;                         // the newest composite: {w, h, raw, meta}
    this.hdmi = null;                        // the HDMI output's picture on its way to its request, likewise
    this.timeScale = opts.timeScale ?? 1;    // the long polls' 25 s (a test shortens it)
    this._controls = null;
  }
  // ---- host hooks
  onFrame(w, h, raw, meta) { this.raw = { w, h, raw, meta }; }
  onHdmiFrame(w, h, raw, meta) { this.hdmi = { w, h, raw, meta }; }
  notify() {
    const keep = [];
    for (const x of this.waiters) {
      if (x[0]()) { clearTimeout(x[2]); x[1](true); } else keep.push(x);
    }
    this.waiters = keep;
  }
  // A promise that resolves when pred() holds (checked at every notify) or after timeout s.
  waitFor(pred, timeout) {
    if (pred()) return Promise.resolve(true);
    return new Promise((resolve) => {
      const x = [pred, resolve, null];
      x[2] = setTimeout(() => { this.waiters = this.waiters.filter((y) => y !== x); resolve(false); }, timeout * 1000 * this.timeScale);
      this.waiters.push(x);
    });
  }
  // ---- responses
  send(status, body, ctype = 'application/json', headers = []) {
    let b;
    if (body instanceof Uint8Array) b = body;
    else if (typeof body === 'string') b = enc.encode(body);
    else b = enc.encode(JSON.stringify(body));
    return { status, headers: [['Content-Type', ctype], ['Content-Length', String(b.length)], ['Cache-Control', 'no-store'], ...headers], body: b };
  }
  // The Host, token and Origin checks, only when opts.check = {token, port}: a 403 answer, or null.
  allowed(req, path, args, api = true) {
    const ck = this.opts.check;
    if (!ck) return null;
    const hd = (k) => { for (const [n, v] of Object.entries(req.headers ?? {})) if (n.toLowerCase() === k) return v; return null; };
    const host = hd('host') ?? '';
    if (!ck.noHost && host !== `127.0.0.1:${ck.port}` && host !== `localhost:${ck.port}`) return this.send(403, { error: 'host' });
    let token = hd('x-token');
    if (token === null && req.method === 'GET' && req.path.startsWith('/api/frame?')) token = Object.hasOwn(args, 't') ? args.t : null;
    if (api && token !== ck.token) return this.send(403, { error: 'token' });
    const origin = hd('origin');
    if (req.method === 'POST' && origin !== null && origin !== `http://127.0.0.1:${ck.port}` && origin !== `http://localhost:${ck.port}`) return this.send(403, { error: 'origin' });
    return null;
  }
  // The answer a POST gets before its body is read (a 403), or null: the node server asks this on the headers, so a
  // refused body is never read (req without body).
  refused(req) {
    if (req.method !== 'POST') return null;
    const [path, args] = parseQuery(req.path);
    return this.allowed(req, path, args);
  }
  handle(req) {
    const [path, args] = parseQuery(req.path);
    if (req.method === 'GET') return this.get(req, path, args);
    if (req.method === 'POST') return this.post(req, path, args);
    return this.send(405, { error: 'method' }, 'application/json', [['Allow', 'GET, POST']]);
  }
  get(req, path, args) {
    const pl = this.player;
    if (path === '/') {
      const no = this.allowed(req, path, args, false);
      if (no) return no;
      if (!this.opts.page) return this.send(404, { error: 'not found' });
      if ((this.opts.check?.token ?? null) !== null && args.t !== this.opts.check.token) return this.send(403, 'token', 'text/plain');
      const t = this.opts.check?.token ?? '';
      return this.send(200, enc.encode(new TextDecoder().decode(this.opts.page).replaceAll('__POSTER__', `/api/frame?after=0&t=${t}`)), 'text/html; charset=utf-8');
    }
    if (this.opts.assets && Object.hasOwn(this.opts.assets, path)) {
      const no = this.allowed(req, path, args, false);
      if (no) return no;
      const [body, ctype] = this.opts.assets[path];
      return this.send(200, body, ctype);
    }
    const no = this.allowed(req, path, args);
    if (no) return no;
    if (path === '/api/controls') return this.send(200, this._controls ??= controlsDoc(this.tables, this.liveRows()));
    if (path === '/api/screens') return this.send(200, { ...screensDoc(), stand_ins: standInRows() });
    if (path === '/api/status') {
      const after = intArg(args, 'after');
      if (after === null) return this.send(400, { error: 'after' });
      return this.waitFor(() => pl.status_seq > after || pl.stop, 25).then(() => this.send(200, pl.status_doc));
    }
    if (path === '/api/frame') {
      const after = intArg(args, 'after');
      if (after === null) return this.send(400, { error: 'after' });
      return this.waitFor(() => (pl.frame_seq > after && pl.frame) || pl.stop, 25).then(() => this.frameResponse(after));
    }
    if (path === '/api/audio') {
      const after = intArg(args, 'after'), ring = pl.audio;
      if (after === null || after < -1) return this.send(400, { error: 'after' });
      if (after === -1) return this.send(200, { seq: ring.seq, dropped: 0, events: [] });
      return this.waitFor(() => ring.seq !== after || pl.stop, 25).then(() => this.send(200, audioDoc(ring, after)));
    }
    if (path === '/api/log') return this.send(200, { inputs: [...pl.log] });
    if (path === '/api/model') return this.send(200, modelDoc(MODEL));
    if (path === '/api/lens') return this.send(200, this.lensDoc());
    if (path === '/api/start') return this.opts.startDoc ? this.send(200, this.opts.startDoc()) : this.send(501, { error: 'start' });
    if (path === '/api/session') return this.send(200, this.sessionDoc());
    if (path === '/api/session-log') return this.sessionLog(args);
    if (path === '/api/ports') return this.ports(args);
    if (path === '/api/settings-text') return this.settingsText(args);
    if (path === '/api/hdmi-frame') return this.hdmiFrame(args);
    if (path === '/api/card/save') return this.saveCard(args);
    if (path === '/api/card' || path === '/api/card/file' || path === '/api/card/image') return this.card(path, args);
    return this.send(404, { error: 'not found' });
  }
  sessionDoc() {
    const a = this.player.a;
    return { host: null, lens: 'native', lens_model: null, lens_name: null, nvram: null, card: null, card_size: null, ...(this.opts.session ?? {}), hdmi: a.hdmi ?? 'off', ...((a.usb ?? 'cable') !== 'cable' ? { usb: a.usb } : {}), audio: a.audio ?? 'auto', rotate: rotateOn(a.rotate) ? 'on' : 'off', ...(a.sleep === 'on' ? { sleep: 'on' } : {}), debug_api: !!a.debug_api,
      ...Object.fromEntries(Object.entries({ lv_frames: 'off', wifi: 'stand-in', ble: 'none', loader: 'stand-in', c3d: 'stand-in', dml: 'scene' }).filter(([k, off]) => (a[k] ?? off) !== off).map(([k]) => [k, a[k]])),
      ...((a.creative_dial ?? null) !== null ? { creative_dial: a.creative_dial } : {}), card_image: !!this.opts.cardImage };
  }
  // /api/controls' live rows as the model's UI_IN tables wire them (plus per-body control labels/names from BODY_CONTROLS):
  // E143's rows are CONTROL_ROWS (playui.mjs); ported models update uiin, status and reason for every UI_IN control,
  // and a dial's slot (play.mjs apply_dial_rows).
  // The battery grip's keys are not wired where the IO expanders' tasks run (play.mjs noHolderRows).
  liveRows() {
    const image = this.tables?.image, body = BODY_CONTROLS[MODEL] ?? {};
    if (!image) return body;
    apply_uiin_layout(image);
    const rows = [], unheld = noHolderRows(image, { mutant: this.player.a.x_mutant }, this.player.env);
    for (const c of CONTROLS) {
      const over = Object.hasOwn(unheld, c.id) ? { ...body[c.id], status: 'not-wired', reason: unheld[c.id] } : body[c.id];
      if (c.posswitch) {
        rows.push([c.id, { uiin: c.uiin, positions: c.positions, labels: c.labels, status: c.status, reason: c.reason, ...over }]);
      } else if (c.bodykey || (!ON_LAB_MODEL && c.uiin !== undefined) || over) {
        rows.push([c.id, { uiin: c.uiin, ...(c.dial ? { dial: c.dial } : {}), status: c.status, reason: c.reason, ...over }]);
      }
    }
    return Object.fromEntries(rows);
  }
  // GET /api/session-log
  sessionLog(args) {
    const pl = this.player, timeout = Object.hasOwn(args, 'timeout') ? decimalNumber(args.timeout) : CARD_TIMEOUT_S;
    if (timeout === null) return this.send(400, { error: 'timeout' });
    const gone = () => this.send(409, { error: 'the session has stopped' });
    if (pl.stop) return gone();
    const seq = pl.submit({ type: 'sessionlog' });
    this.opts.onSubmit?.(seq);
    return pl.wait_result(seq, timeout).then((res) => {
      if (res === null) return pl.stop ? gone() : this.send(504, { error: `no answer in ${timeout} s` });
      return res.error !== null ? this.send(409, { error: res.error }) : this.send(200, res.log);
    });
  }
  // GET /api/ports (the header says what it answers)
  ports(args) {
    const pl = this.player, timeout = Object.hasOwn(args, 'timeout') ? decimalNumber(args.timeout) : CARD_TIMEOUT_S;
    if (timeout === null) return this.send(400, { error: 'timeout' });
    const seq = pl.submit({ type: 'ports' });
    this.opts.onSubmit?.(seq);
    return pl.wait_result(seq, timeout).then((res) => (res === null ? this.send(504, { error: `no answer in ${timeout} s` })
      : res.error !== null ? this.send(409, { error: res.error }) : this.send(200, res.ports)));
  }
  // GET and POST /api/settings-text (text: the POST's)
  settingsText(args, text = null) {
    const pl = this.player, timeout = Object.hasOwn(args, 'timeout') ? decimalNumber(args.timeout) : 300;
    if (timeout === null) return this.send(400, { error: 'timeout' });
    const seq = pl.submit({ type: 'settingstext', ...(text !== null ? { load: text } : {}) });
    this.opts.onSubmit?.(seq);
    return pl.wait_result(seq, timeout).then((res) => {
      if (res === null) return this.send(504, { error: `no answer in ${timeout} s` });
      if (res.error !== null) return this.send(409, { error: res.error.replace(/^ValueError: /, '') });
      const { steps: _, ...doc } = text === null ? res.settings : res.record.settings_text;
      return this.send(200, doc);
    });
  }
  // GET /api/hdmi-frame (the header says what it answers)
  hdmiFrame(args) {
    const pl = this.player, timeout = Object.hasOwn(args, 'timeout') ? decimalNumber(args.timeout) : CARD_TIMEOUT_S, after = args.after || null;
    if (timeout === null) return this.send(400, { error: 'timeout' });
    if (after !== null && !/^[0-9a-f]{16}$/.test(after)) return this.send(400, { error: 'after' });
    const seq = pl.submit({ type: 'hdmiframe', ...(after !== null ? { after } : {}) });
    this.opts.onSubmit?.(seq);
    return pl.wait_result(seq, timeout).then((res) => {
      if (res === null) return this.send(504, { error: `no answer in ${timeout} s` });
      if (res.error !== null) return this.send(409, { error: res.error });
      const { w, h, lab_ns, sha16, same } = res.hdmi, r = this.hdmi, about = [['X-Lab-Ns', String(lab_ns)], ['X-Frame-Sha', sha16]];
      if (same) return this.send(204, new Uint8Array(0), 'text/plain', about);
      if (r?.meta.seq !== seq) return this.send(409, { error: 'another request\'s picture took this one\'s place: ask again' });
      this.hdmi = null;
      if (this.opts.framePng) return this.send(200, this.opts.framePng(w, h, r.raw, sha16), 'image/png', about);
      return this.send(200, this.frameRgba(w, h, r.raw), 'application/octet-stream', [...about, ['X-Image-Width', String(w)], ['X-Image-Height', String(h)]]);
    });
  }
  // GET /api/card/save
  saveCard(args) {
    const pl = this.player, id = Object.hasOwn(args, 'id') ? intArg(args, 'id') : undefined, at = id === undefined ? 0 : intArg(args, 'at');
    if (id === null || at === null) return this.send(400, { error: 'id, at' });
    const seq = pl.submit(id === undefined ? { type: 'cardfiles', op: 'copy' } : { type: 'cardfiles', op: 'part', id, at });
    this.opts.onSubmit?.(seq);
    return pl.wait_result(seq, CARD_TIMEOUT_S).then((res) => {
      if (res === null) return this.send(504, { error: `no answer in ${CARD_TIMEOUT_S} s` });
      if (res.error !== null) return this.send(409, { error: res.error });
      const { busy, error, base64, ...c } = res.card;
      if (busy) return this.send(409, { error: busy, busy: true });
      if (error !== undefined) return this.send(404, { error });
      return id === undefined ? this.send(200, c) : this.send(200, base64Bytes(base64), 'application/octet-stream');
    });
  }
  // GET /api/card, /api/card/file and /api/card/image (the header says what each answers)
  card(path, args) {
    const pl = this.player;
    const timeout = Object.hasOwn(args, 'timeout') ? decimalNumber(args.timeout) : CARD_TIMEOUT_S;
    if (timeout === null) return this.send(400, { error: 'timeout' });
    let file = null, max = 0;
    if (path !== '/api/card') {
      try { file = decodeURIComponent(Object.hasOwn(args, 'path') ? args.path : ''); } catch (e) {
        if (!(e instanceof URIError)) throw e;
        return this.send(400, { error: 'path' });
      }
      if (!file) return this.send(400, { error: 'path' });
      if (path === '/api/card/image') {
        if (!this.opts.cardImage) return this.send(501, { error: 'image' });
        max = intArg(args, 'max');
        if (max === null || max < 0 || max > CARD_IMAGE_MAX) return this.send(400, { error: 'max' });
      }
    }
    const seq = pl.submit(file === null ? { type: 'cardfiles', op: 'list' } : { type: 'cardfiles', op: 'read', path: file });
    this.opts.onSubmit?.(seq);
    return pl.wait_result(seq, timeout).then((res) => {
      if (res === null) return this.send(504, { error: `no answer in ${timeout} s` });
      if (res.error !== null) return this.send(409, { error: res.error });
      const c = res.card;
      if (file === null) return this.send(200, c);
      if (c.error !== undefined) return this.send(404, { error: c.error, slot: c.slot });
      const bytes = base64Bytes(c.base64);
      if (bytes === null || bytes.length !== c.size) throw new Error(`playapi: the card read of ${file} answered base64 that is not its ${c.size} bytes`);
      if (path === '/api/card/file') {
        const type = /\.jpe?g$/i.test(c.name) ? 'image/jpeg' : 'application/octet-stream';
        return this.send(200, bytes, type, [['Content-Disposition', `attachment; filename="${dispositionName(c.name)}"`]]);
      }
      const img = this.opts.cardImage(bytes, max);
      if (img.error !== undefined) return this.send(422, { error: img.error });
      const size = ['X-Image-Size', `${img.width}x${img.height}`];
      if (this.opts.imagePng) return this.send(200, this.opts.imagePng(img.w, img.h, img.rgba), 'image/png', [size]);
      return this.send(200, img.rgba, 'application/octet-stream', [['X-Image-Width', String(img.w)], ['X-Image-Height', String(img.h)], size]);
    });
  }
  frameResponse(after) {
    const pl = this.player, fr = pl.frame, seq = pl.frame_seq;
    if (!fr || seq <= after) return this.send(204, new Uint8Array(0), 'text/plain', [['X-Frame-Seq', String(seq)]]);
    const [, dev, lab_ns, sha] = fr;
    const r = this.raw;
    if (!r || r.meta.seq !== seq || r.meta.sha16 !== sha) throw new Error(`playapi: frame ${seq} (${sha}) has no composite (the host did not pass env.onFrame to the router)`);
    if (this.opts.framePng) {
      return this.send(200, this.opts.framePng(r.w, r.h, r.raw, sha), 'image/png', [['X-Frame-Seq', String(seq)], ['X-Device', dev],
        ['X-Lab-Ns', String(lab_ns)], ['X-Frame-Sha', sha]]);
    }
    if (!this.frameRgba) throw new Error('playapi: no frameRgba converter');
    return this.send(200, this.frameRgba(r.w, r.h, r.raw), 'application/octet-stream', [['X-Frame-Seq', String(seq)], ['X-Device', dev],
      ['X-Lab-Ns', String(lab_ns)], ['X-Frame-Sha', sha], ['X-Frame-Width', String(r.w)], ['X-Frame-Height', String(r.h)]]);
  }
  post(req, path, args) {
    const pl = this.player;
    const no = this.allowed(req, path, args);
    if (no) return no;
    let body = readBody(req.body ?? '');
    if (body === undefined) return this.send(400, { error: 'json' });
    if (path === '/api/input' || path === '/api/token') {
      if (!isDict(body)) return this.send(400, { error: `an input is a JSON object, not ${jsonType(body)}` });
      // ?timeout=S: how long a ?sync=1 request waits for its result, in seconds (a decimal number; 0 or less: not at all)
      const timeout = Object.hasOwn(args, 'timeout') ? decimalNumber(args.timeout) : 300;
      if (timeout === null) return this.send(400, { error: 'timeout' });
      if (path === '/api/token') {
        if (!pl.a.debug_api) return this.send(403, { error: '--debug-api' });
        body = { type: 'token', token: Object.hasOwn(body, 'token') ? body.token : '' };
      }
      // a quit control stops the loop when it runs, in queue order
      const seq = pl.submit(body);
      this.opts.onSubmit?.(seq);
      if (args.sync === '1') return pl.wait_result(seq, timeout).then((res) => this.send(200, { seq, result: res }));
      return this.send(200, { seq });
    }
    if (path === '/api/card/file') {
      if (!isDict(body)) return this.send(400, { error: `files to put are a JSON object, not ${jsonType(body)}` });
      const timeout = Object.hasOwn(args, 'timeout') ? decimalNumber(args.timeout) : 300;
      if (timeout === null) return this.send(400, { error: 'timeout' });
      const seq = pl.submit({ type: 'cardput', files: Object.hasOwn(body, 'files') ? body.files : null });
      this.opts.onSubmit?.(seq);
      return pl.wait_result(seq, timeout).then((res) => (res === null ? this.send(504, { error: `no answer in ${timeout} s` })
        : res.error !== null ? this.send(409, { error: res.error.replace(/^ValueError: (cardput: )?/, '') }) : this.send(200, res.record.cardput)));
    }
    if (path === '/api/settings-text') {
      if (!isDict(body) || typeof body.text !== 'string') return this.send(400, { error: 'text: the settings file\'s text' });
      return this.settingsText(args, body.text);
    }
    if (path === '/api/debug') {
      // the live debug route (src/debug/live.mjs): the body is one JSON-lines request, queued as a debug input; the
      // answer is its response object once it ran (?timeout=S as for ?sync=1: a cont waits for the next stop)
      if (!pl.a.debug_api) return this.send(403, { error: '--debug-api' });
      if (!isDict(body)) return this.send(400, { error: `a debug request is a JSON object, not ${jsonType(body)}` });
      const timeout = Object.hasOwn(args, 'timeout') ? decimalNumber(args.timeout) : 300;
      if (timeout === null) return this.send(400, { error: 'timeout' });
      const id = Object.hasOwn(body, 'id') ? body.id : null;
      const seq = pl.submit({ ...body, type: 'debug' });
      this.opts.onSubmit?.(seq);
      return pl.wait_result(seq, timeout).then((res) => this.send(200, res === null
        ? { id, ok: false, error: { type: 'Timeout', message: `no answer in ${timeout} s (a cont answers at the next debug stop: send state, or halt)` } }
        : res.debug ?? { id, ok: false, error: { type: 'Refused', message: res.error ?? 'dropped' } }));
    }
    if (path === '/api/pagetest') {
      if (!pl.a.debug_api) return this.send(403, { error: '--debug-api' });
      this.opts.onPagetest?.(body);
      return this.send(200, { ok: true });
    }
    if (path === '/api/quit') {
      this.quit();
      return this.send(200, { ok: true });
    }
    if (path === '/api/model') {
      const code = isDict(body) ? body.model : undefined;
      if (typeof code !== 'string' || !Object.hasOwn(MODELS, code)) return this.send(400, { error: 'model' });
      if (code === MODEL) return this.send(200, modelDoc(MODEL));
      if (!this.opts.onSwitch) return this.send(501, { error: 'switch' });
      return Promise.resolve(this.opts.onSwitch(code)).then((why) => {
        if (why) return this.send(409, { error: 'switch', reason: why });
        this.quit();
        return this.send(200, { model: code, switching: true });
      });
    }
    if (path === '/api/lens') {
      const key = isDict(body) ? body.lens : undefined;
      if (typeof key !== 'string' || (key !== '' && !Object.hasOwn(LENSES, key))) return this.send(400, { error: 'lens' });
      const doc = this.lensDoc();
      if (key === doc.lens) return this.send(200, doc);
      if (!LENS_MOUNT) return this.send(409, { error: 'lens', reason: `${MODEL} has a built-in lens: no lens to change` });
      if (!this.opts.onLens) return this.send(501, { error: 'lens' });
      return Promise.resolve(this.opts.onLens(key)).then((why) => {
        if (why) return this.send(409, { error: 'lens', reason: why });
        this.quit();
        return this.send(200, { lens: key, switching: true });
      });
    }
    if (path === '/api/start') {
      if (!this.opts.onStart) return this.send(501, { error: 'start' });
      return Promise.resolve(this.opts.onStart(body)).then(({ bad, reason, same }) => {
        if (bad || reason) return this.send(bad ? 400 : 409, { error: 'start', reason: bad ?? reason });
        if (same) return this.send(200, this.opts.startDoc());
        this.quit();
        return this.send(200, { started: this.opts.startDoc().started, switching: true });
      });
    }
    return this.send(404, { error: 'not found' });
  }
  // GET /api/lens: the lens asked for (the session's lens model, src/lab/lenses.mjs, or ''), whether the body has a
  // lens mount, and the lenses a POST /api/lens may put there (the host restarts the server with it)
  lensDoc() {
    return { lens: this.opts.session?.lens_model ?? '', mount: LENS_MOUNT, lenses: Object.values(LENSES).map((L) => ({ key: L.key, brand: L.brand, name: L.name })) };
  }
  // queued, no stop here: the loop always runs it, after the inputs before it
  quit() {
    const pl = this.player;
    pl.enqueue({ type: 'control', op: 'quit', seq: 0, t_wall: pl.wall() });     // queued as it is: seq 0, no input seq
    this.opts.onSubmit?.(0);
  }
}
