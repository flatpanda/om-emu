#!/usr/bin/env node
// An MCP (Model Context Protocol) server for driving a camera one call at a time: an MCP client, such as an AI coding
// tool, boots a model, runs session tokens, looks at the display and decides what to do next, on one session that stays
// up between the calls (docs/mcp.md). JSON-RPC 2.0, one message a line, on stdin and stdout; no dependencies.
//   node emu/bin/mcp.mjs        (OM_EMU_MODEL: om_start's default model, else E143)
// The camera runs in a worker (host/mcpworker.mjs) on host/session.mjs openSession(), so a token here is one of
// bin/session.mjs. A tool that fails answers with isError and its reason, never with a JSON-RPC error.
import readline from 'node:readline';
import { Worker } from 'node:worker_threads';
import { newFlags, postInput } from '../host/portqueue.mjs';
import { MODELS } from '../src/fw/models.mjs';
import { lensKeyOf, lensLines } from '../src/lab/lenses.mjs';
import { mainUrl } from '../host/ismain.mjs';

const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];      // the protocol versions this server's subset is the same in
const WORKER_URL = new URL('../host/mcpworker.mjs', import.meta.url);
const EXIT_MS = 10000;                 // how long a closing server waits for a step in hand and the card and settings files

const str = (description, more = {}) => ({ type: 'string', description, ...more }), int = (description) => ({ type: 'integer', minimum: 0, description });
const bool = (description) => ({ type: 'boolean', description }), list = (description) => ({ type: 'array', items: { type: 'string' }, minItems: 1, description });
const tool = (name, description, properties = {}, required = []) => ({ name, description, inputSchema: { type: 'object', properties, required, additionalProperties: false } });
// om_start's arguments are bin/session.mjs's options by the same names (- as _), handed to openSession as they are
// (host/mcpworker.mjs). An option of bin/session.mjs has its argument here or its reason in SESSION_ONLY below
// (test/test_mcp.mjs startGate)
export const TOOLS = [
  tool('om_start', 'Boot a camera and keep it running for the next calls. A camera already running is closed first; closed in the answer says what went wrong with it, such as a card file that could not be written.', {
    model: str('The body\'s code, such as E143 (OM-1) or E118 (E-M5 Mark II). Default: OM_EMU_MODEL, else E143.'),
    patch: list('Patch overlay files to boot with. Not with main.'),
    main: str('A modified main block, or a .BIN with one, to boot instead of the stock one. Not with patch.'),
    nvram: str('Settings kept between runs: "off" (the default: a blank camera), "default" (the player\'s file for the model; with patch or main, the patched build\'s own) or a file.'),
    card: str('An SD card image, written back in place. Default: a blank card in memory.'),
    card_put: list('Files to put on the card image before the boot, each DOS/PATH=LOCAL_FILE.'),
    card_dir: list('Folders whose files go on the card image before the boot, at the same paths, such as a mod\'s release folder. Needs card.'),
    mod_code: list('RAM ranges 0xLO-0xHI a modification loads its own code into from the card: its tasks may start there.'),
    no_card: bool('Start with the first slot empty; the token card:in puts the card in.'),
    card_locked: bool('Start with the lock switch of the card set (E143, E146, E147): needs card with a card the firmware formatted, or no_card. The tokens card:lock and card:unlock move it while the card is out.'),
    lens: str('The lens on the mount: a key such as "olympus-12-100-4", or a part only one has. "none": the default 12-40mm, its focal length and aperture free. Not on a body with a built-in lens.'),
    hdmi: str('"on" gives the camera its HDMI port (E143, E146, E147), which hdmi:plug, shot:hdmi: and om_screenshot\'s output "hdmi" need.', { enum: ['off', 'on'] }),
    usb: str('What the token usb:plug plugs in: "cable" (the default), or "host", a USB host behind the cable: the camera shows its USB select screen (E143, E146, E147); "storage", a computer that takes the card as a drive (the tokens usb:put, usb:eject and so on; E143, E144, E146, E147, E148); "charger", a USB PD power adapter, which supplies the camera while it is on and charges its battery when it goes off (E143, E146, E147).', { enum: ['cable', 'host', 'storage', 'charger'] }),
    battery: str('The body\'s battery: a percent 0 to 100, or "60:5", 60 percent and 5 less each minute of lab time. The camera then checks it by itself: it shows the sign, warns and switches itself off when it is empty (E143, E146, E147). The token battery:N sets it later. Default: a full battery, checked at the start only.'),
    heat: str('The camera watches its temperature as it does on its own (E143, E146, E147): the degrees Celsius at its sensor, "40:5" for 5 more each minute, or "raw=693", the sensor\'s reading. About 693 shows the Heat mark, 685 the message and then a power-off. The token heat:VALUE sets it later. Default: it does not watch.'),
    pack_temp: str('The battery pack\'s temperature in the same forms (E143, E146, E147), 25 by default. Needs battery, usb "charger" or heat, without which nothing measures the pack: with battery a cold pack shows a lower percent, with heat a hot one gives the warning. The token pack-temp:VALUE sets it later.'),
    device: str('The display in use at the start.', { enum: ['tft', 'evf'] }),
    rotate: str('Whether the camera follows its orientation (the token tilt:). auto: where the body can.', { enum: ['auto', 'off', 'on'] }),
    sleep: str('"on" lets the camera sleep after its sleep time without a key, until a key (E143, E146, E147) or any input (E144, E148) wakes it. Default: off, it stays awake.', { enum: ['off', 'on'] }),
    loader: str('"native": the camera\'s second processor loads the boot\'s code sections from the flash itself, as on the camera (E143, E146, E147); the start takes longer. Default: stand-in, the lab puts them in place.', { enum: ['stand-in', 'native'] }),
    jpeg: str('"full": a picture\'s file has all its detail at the size and quality the camera is set to, for judging focus or noise in it; a shot then takes some seconds longer. Default: blocks, a file of 1600 x 1200 in coarse blocks.', { enum: ['blocks', 'full'] }),
    on_reset: str('What happens when the firmware restarts the camera itself: "fail" (the default) fails the step, "restart" starts the camera again within it.', { enum: ['fail', 'restart'] }),
    held: list('Keys held down at power-on, by their ids, such as ["menu"].'),
    creative_dial: int('The creative dial\'s position at the start.'),
    lang: str('The camera\'s language code. Default: en.'),
    loaded: str('The loaded-ranges mode (S-STALERAM).', { enum: ['auto', 'on', 'off'] }),
    strict: str('The strict mode.', { enum: ['off', 'on', 'cache'] }),
    sec_ready: bool('Check a patched build\'s section order.'),
    cpu_faults: str('What a CPU strictness fault does: lenient (the default) goes on and counts it, strict stops, report also adds the firmware\'s own report.', { enum: ['strict', 'lenient', 'report'] }),
    nand: str('"bin" reads the whole NAND from the model\'s .BIN, for a resource the unpacked extract leaves out.', { enum: ['extract', 'bin'] }),
    mask_report: bool('Add to each step the longest stretches the firmware ran with interrupts masked.'),
    image_requests: bool('Add to each step the requests of the firmware\'s image library: kind, stage, first source. Refused on E118, E120 and E122, whose library has another form.'),
    settle_ms: int('Lab time after each press, dial or switch, in ms. Default 600.'),
    wait_ms: int('Lab time to run after the boot, in ms. Default 1500.'),
    out: str('A directory for the session logs; relative FILE paths in tokens are under it.'),
    screenshot: bool('Also return the display as a picture; screenshot_error in the answer: why there is none.'),
  }),
  tool('om_step', 'Run session tokens in order on the running camera, stopping at the first that fails; the next call goes on from there. '
    + 'Tokens: KEY (press), KEY:down, KEY:up, hold:KEY:MS, main_dial:+1, sub_dial:-2, switch:ID=V, wait:MS, power:off, restart, setting:NAME, read:ADDR:LEN, '
    + 'expect:gui~TEXT, card-ls, card-photo:FILE (a JPEG of yours put on the running camera\'s card, for playback) and the others of bin/session.mjs. om_keys lists the KEY, dial and switch ids.', {
    tokens: list('The tokens, such as ["info", "main_dial:+1", "wait:500"].'),
    screenshot: bool('Also return the display as a picture after the last token; screenshot_error in the answer: why there is none.'),
  }, ['tokens']),
  tool('om_screenshot', 'The camera\'s display as a PNG picture, or the HDMI output\'s, or a picture file on the card.', {
    output: str('Which picture: the camera\'s display (the default) or the HDMI output, once hdmi:plug has run in a camera started with hdmi "on".', { enum: ['display', 'hdmi'] }),
    card: str('A JPEG on the card to look at instead, by its path, such as "DCIM/100OMSYS/P1010001.JPG" (* and ? in the name: the last match). Scaled down to at most 1600 pixels a side.'),
    file: str('Also keep the picture in this .png file.'),
  }),
  tool('om_status', 'The running camera: model, GUI state, panels, the texts drawn since the GUI state last changed, errors, stand-ins in use.'),
  tool('om_keys', 'The keys, dials and switches of the running model, by the ids that tokens use.'),
  tool('om_setting', 'Read a setting of the camera, change it, or find settings by name.', {
    setting: str('A setting\'s id or the firmware\'s name for it, such as "44" or "MODE_MOVIE".'),
    value: { type: 'integer', description: 'The value to write. Written through the firmware\'s own setter, without the checks of its menus.' },
    bank: int('Read what this bank of the custom modes keeps for the setting instead, whatever the mode dial\'s position; the stored word, not the getter\'s value. E143, E146, E139: 5 to 8 are what C1 to C4 on the dial recall, 1 to 4 what the menu\'s Recall reads, 0 the settings of P, A, S and M while C1 to C4 is up. E147: 1 to 5 are C1 to C5, 6 to 10 the movie ones.'),
    row: int('With bank: its row, 0 (the default) or 1, where A, S and M keep their own aperture and shutter speed.'),
    query: str('Part of a name, instead of setting: lists the settings that match, with their values.'),
  }),
  tool('om_mem', 'Read or write the camera\'s memory by run-time address.', {
    address: str('The address, such as "0xa32de590".'), length: int('Bytes to read. Default 64, at most 65536.'),
    hex: str('Bytes to write instead, such as "01 00 ff".'),
  }, ['address']),
  tool('om_debug', 'The debugger: registers, single steps, stack, tasks. Breakpoints are om_step tokens: break:PC or break:mem:ADDR:LEN:w arms one, and the step that meets it returns with status.paused; '
    + 'the firmware stays held between calls while you look with om_debug, om_mem and om_screenshot, until om_step resume. break:off disarms. '
    + 'Ops: regs; reg {name}; setReg {name, value}; setRegs {regs}; step {n} (at a stop); stack {words}; tasks; state; disasm {addr, n}; trace {vsc: FILE, filter: {vsc: {changed: true, channels: [N], regs: [NAME or offset]}}} (the stores to the display controller\'s registers; also exec, mmio, irq; {off: true} ends them and completes the files); standins {limit}; cpu2; stderr; stats.', {
    op: str('The op.'), args: { type: 'object', description: 'The op\'s fields, such as {"n": 4} for step.' },
  }, ['op']),
  tool('om_port', 'Translate OM-1 (E143) firmware addresses that om-emu uses to the running model.', { addresses: list('E143 addresses, such as ["0x502d00f1"].') }, ['addresses']),
  tool('om_stop', 'Close the camera and write its card and settings files.'),
];
// bin/session.mjs's options that om_start does not have, and why
export const SESSION_ONLY = {
  '--card-get': 'om_step\'s token card-get: copies a file off the card at any time',
  '--script': 'om_step takes the tokens',
  '--osd-errors': 'a refused picture fails its step and names it, and the camera goes on with the next call',
  '--frame-errors': 'a refused composite is named in its step and marks the older picture stale, and the camera goes on with the next call',
  '--a15': 'chooses between the firmware\'s own code and a stand-in of the lab: a start has the body\'s default',
  '--cpu2': 'as --a15',
  '--camapp': 'as --a15',
  '--play-native': 'as --a15',
  '--wifi': 'as --a15',
  '--ble': 'needs --wifi native',
  '--lv-frames': 'as --a15',
  '--af': 'as --a15',
  '--dml': 'chooses what stands for the detection engine: a start has the scene\'s own subjects',
  '--speaker-drc': 'changes the sound alone, which no tool gives',
  '--irq': 'one choice only',
  '--time': 'the lab\'s clock, which only a comparison of the lab with itself changes',
  '--insn-ns': 'as --time',
};
const INSTRUCTIONS = 'An emulator of Olympus / OM System cameras. Call om_start once, then om_step to press buttons and om_screenshot to look; the camera stays up between '
  + 'calls. Look before pressing direction keys: a press acts on the screen that is up. om_keys lists the controls. End with om_stop, which writes the card and settings files.';

// what is wrong with a call's arguments by the tool's own schema, or null
export function argError(schema, args) {
  if (args === null || typeof args !== 'object' || Array.isArray(args)) return 'the arguments are not an object';
  for (const k of schema.required) if (args[k] === undefined) return `${k} is missing`;
  for (const [k, v] of Object.entries(args)) {
    const p = Object.hasOwn(schema.properties, k) ? schema.properties[k] : null;
    if (!p) return `no argument ${JSON.stringify(k)} (${Object.keys(schema.properties).join(', ') || 'it takes none'})`;
    if (p.type === 'array' ? !(Array.isArray(v) && v.length && v.every((x) => typeof x === 'string' && x)) : p.type === 'integer' ? !(Number.isSafeInteger(v) && v >= (p.minimum ?? -Infinity)) : p.type === 'object' ? v === null || typeof v !== 'object' || Array.isArray(v) : typeof v !== p.type) {
      return `${k} is not ${p.type === 'array' ? 'a list of non-empty strings' : p.type === 'integer' ? `a whole number${p.minimum === undefined ? '' : ` from ${p.minimum}`}` : `${p.type === 'object' ? 'an' : 'a'} ${p.type}`}: ${JSON.stringify(v)}`;
    }
    if (p.enum && !p.enum.includes(v)) return `${k} is one of ${p.enum.join(', ')}, not ${JSON.stringify(v)}`;
  }
  return null;
}

let camera = null, nextId = 1;
// a worker for one model: call(cmd, args) -> its answer; every call outstanding when it ends is rejected
function spawn(model) {
  const waiting = new Map();
  let gone = null;
  // the lab's own output is not the protocol's: the worker's stdout goes to this process's stderr
  const flags = newFlags();                     // a camera held at a breakpoint waits on them (host/portqueue.mjs)
  const w = new Worker(WORKER_URL, { workerData: { flags }, env: { ...process.env, OM_EMU_MODEL: model }, stdout: true });
  w.stdout.pipe(process.stderr, { end: false });
  const end = (why) => {
    gone ??= why;
    if (camera === me) camera = null;
    for (const p of waiting.values()) p.reject(gone);
    waiting.clear();
  };
  const me = {
    call: (cmd, args = {}) => new Promise((resolve, reject) => {
      if (gone) { reject(gone); return; }
      waiting.set(nextId, { resolve, reject });
      postInput(w, flags, { id: nextId++, cmd, args });
    }),
    end: () => w.terminate(),
  };
  return new Promise((resolve, reject) => {
    waiting.set('ready', { resolve: () => resolve(me), reject });
    w.on('message', (m) => {
      const key = m.ready ? 'ready' : m.id, p = waiting.get(key);
      waiting.delete(key);
      if (m.ready || m.ok) p?.resolve(m.result); else p?.reject(new Error(m.error));
    });
    w.on('error', (e) => end(e));
    w.on('exit', (code) => end(new Error(`the camera's worker ended (exit ${code}): call om_start again`)));
  });
}
async function stop() {
  const c = camera;
  if (!c) return { stopped: true };
  try { return await c.call('stop'); } finally { camera = null; await c.end(); }
}

// what a camera's end (stop()) has to say when nobody asked for it: a failed step or save, a card kept elsewhere; or null
const notKept = (r) => (r.ok === false || r.card_notes ? { ok: r.ok, errors: r.errors, card: r.card, nvram: r.nvram, ...(r.card_notes ? { card_notes: r.card_notes } : {}) } : null);

async function run(name, args) {
  if (name === 'om_stop') return stop();
  if (name === 'om_start') {
    const model = args.model ?? (process.env.OM_EMU_MODEL || 'E143');
    if (!Object.hasOwn(MODELS, model)) throw new Error(`unknown model ${JSON.stringify(model)} (choose from ${Object.keys(MODELS).join(', ')})`);
    if (args.lens !== undefined) {               // before the running camera is closed
      try { lensKeyOf(args.lens); } catch (e) { throw new Error(`om_start: lens ${e.message.replace(' (--lens list shows them)', '')}. The lenses:\n${lensLines().join('\n')}`); }
    }
    const closed = notKept(await stop());
    try {
      camera = await spawn(model);
      return { ...await camera.call('start', args), ...(closed ? { closed } : {}) };
    } catch (e) {
      const also = [closed, notKept(await stop().catch(() => ({})))].filter(Boolean);      // (nothing, when the worker is gone)
      throw also.length ? new Error(`${e.message}\nclosed: ${JSON.stringify(also)}`) : e;
    }
  }
  if (!camera) {
    if (name === 'om_status') return { running: false };
    throw new Error('no camera is running: call om_start first');
  }
  return camera.call(name.slice('om_'.length), args);
}
const EMPTY_OUT = ['om_start', 'om_screenshot'];
// a tool's answer as MCP content: the JSON as text, a picture as an image after it
async function call({ name, arguments: given = {} }) {
  const t = TOOLS.find((x) => x.name === name);
  // an empty text is an argument not given, for the tools whose texts are all optional
  const args = EMPTY_OUT.includes(name) && given !== null && typeof given === 'object' && !Array.isArray(given) ? Object.fromEntries(Object.entries(given).filter(([, v]) => v !== '')) : given;
  try {
    const why = argError(t.inputSchema, args);
    if (why) throw new Error(`${name}: ${why}`);
    const { png, screenshot, ...res } = await run(name, args);
    const { png: shot = png, ...meta } = screenshot ?? {};
    return { content: [{ type: 'text', text: JSON.stringify(screenshot ? { ...res, screenshot: meta } : res) }, ...(shot ? [{ type: 'image', data: shot, mimeType: 'image/png' }] : [])],
      ...(res.ok === false && name !== 'om_stop' ? { isError: true } : {}) };
  } catch (e) { return { content: [{ type: 'text', text: e.message }], isError: true }; }
}

const send = (m) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`);
let tools = Promise.resolve();         // the tool calls, one after another; everything else is answered at once
function handle(line) {
  let m;
  try { m = JSON.parse(line); } catch (e) { send({ id: null, error: { code: -32700, message: `not JSON: ${e.message}` } }); return; }
  if (m === null || typeof m !== 'object' || typeof m.method !== 'string') { send({ id: m?.id ?? null, error: { code: -32600, message: 'not a request' } }); return; }
  const { id, method, params } = m;
  if (id === undefined) return;                  // a notification
  if (method === 'initialize') {
    const v = params?.protocolVersion;
    send({ id, result: { protocolVersion: VERSIONS.includes(v) ? v : VERSIONS[0], capabilities: { tools: {} }, serverInfo: { name: 'om-emu', version: '1' }, instructions: INSTRUCTIONS } });
  } else if (method === 'ping') send({ id, result: {} });
  else if (method === 'tools/list') send({ id, result: { tools: TOOLS } });
  else if (method === 'tools/call') {
    if (!TOOLS.some((t) => t.name === params?.name)) send({ id, error: { code: -32602, message: `unknown tool ${JSON.stringify(params?.name)}` } });
    else tools = tools.then(async () => send({ id, result: await call(params) }));
  } else send({ id, error: { code: -32601, message: `no method ${method}` } });
}

if (import.meta.url === mainUrl()) {      // not when a test imports TOOLS
  let leaving = false;
  const leave = () => {
    if (leaving) return;
    leaving = true;
    setTimeout(() => process.exit(1), EXIT_MS).unref();
    tools.then(stop).then((r) => { const lost = notKept(r); if (lost) process.stderr.write(`mcp.mjs: closed: ${JSON.stringify(lost)}\n`); }, (e) => { process.stderr.write(`mcp.mjs: ${e.message}\n`); })
      .then(() => process.exit(0));
  };
  // a client that is gone: an answer to it fails (EPIPE), which must not end the process before the camera is closed
  process.stdout.on('error', leave);
  process.stderr.on('error', () => {});
  readline.createInterface({ input: process.stdin, crlfDelay: Infinity }).on('line', (l) => { if (l.trim()) handle(l); }).on('close', leave);
  process.on('SIGINT', leave);
  process.on('SIGTERM', leave);
}
