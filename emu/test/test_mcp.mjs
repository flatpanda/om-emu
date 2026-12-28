// The MCP server (bin/mcp.mjs, its camera host/mcpworker.mjs; docs/mcp.md):
//   mcpUnits    (firmware-free) the server as a child, no camera started: the handshake, the tool list, what it refuses
//               and how, the end of stdin, a client that no longer reads; the arguments' check; every tool named in
//               docs/mcp.md and no other; startGate:
//               bin/session.mjs's options against om_start's arguments, with its controls
//   mcpSession  (firmware, E143) a camera through the server: the boot's picture, a menu and its texts, a failed expect
//               and a refused control with the next call going on, a lab error with nothing but restart after it, a
//               second om_start, om_stop; settings, memory and om_port (on E147 too: an address left in place, a moved
//               one, one with no place and one the lab does not name); the VSC register-write
//               trace of a key's screen; a breakpoint held over several calls (registers, single
//               steps, a refused key), let go with the same picture as a run without it, om_stop at one; om_setting's
//               write refused while one is armed, held by om_step's SET: at the setter; a start with a
//               lens and the HDMI port, the HDMI output's picture, a picture taken and looked at on the card, an empty
//               slot; a card file changed under a camera, told by the next om_start, its failure and the server's end; a
//               picture that cannot be had; nvram "default" on a patched build and on the stock one, each its own file; a client that
//               ends during a step, whose card is written; the control: openSession
//               without goOn refuses the step after a failure
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TOOLS, SESSION_ONLY, argError } from '../bin/mcp.mjs';
import { SPEC } from '../bin/session.mjs';

const SERVER = fileURLToPath(new URL('../bin/mcp.mjs', import.meta.url)), J = JSON.stringify;

// the bytes of a PNG the hosts write (host/server.mjs pngRgba: one IDAT after the IHDR, rows of filter 0, RGB)
const idat = (png) => zlib.inflateSync(png.subarray(41, 41 + png.readUInt32BE(33)));

// the server as a child: request() sends one and waits for its answer, tool() a tools/call, end() closes stdin
function server(env = {}) {
  const p = spawn(process.execPath, [SERVER], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, OM_EMU_MODEL: 'E143', ...env } });
  const waiting = new Map(), unasked = [];
  let err = '', n = 0;
  p.stderr.on('data', (d) => { err += d; });
  readline.createInterface({ input: p.stdout }).on('line', (l) => {
    let m = null;
    try { m = JSON.parse(l); } catch { /* not the protocol's: kept below */ }
    if (m && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } else unasked.push(l);
  });
  const exit = new Promise((resolve) => p.on('close', (code) => { waiting.forEach((r) => r({ exited: code, err })); resolve(code); }));
  const raw = (id, text) => new Promise((resolve) => { waiting.set(id, resolve); p.stdin.write(`${text}\n`); });
  const request = (method, params) => { const id = ++n; return raw(id, J({ jsonrpc: '2.0', id, method, params })); };
  const tool = async (name, args) => {
    const m = await request('tools/call', { name, arguments: args }), c = m.result?.content ?? [];
    let doc = null;
    try { doc = JSON.parse(c[0].text); } catch { /* a refusal is plain text */ }
    return { bad: m.result?.isError === true, text: c[0]?.text ?? J(m), doc, png: c[1]?.type === 'image' ? Buffer.from(c[1].data, 'base64') : null };
  };
  return { raw, request, tool, unasked, exit, write: (t) => p.stdin.write(t), end: () => { p.stdin.end(); return exit; },
    // the client gone: it reads nothing more, and with all, its end of stdin closes too, as a process that ends does
    gone: (all = true) => { p.stdout.destroy(); if (all) { p.stderr.destroy(); p.stdin.end(); } }, stderr: () => err };
}

// What is wrong between bin/session.mjs's options (spec), om_start's arguments (props) and the options om_start leaves
// out (only: SESSION_ONLY), as text: an option in neither, or in both; choices that differ; a row of only, or an
// argument, that no option has; an option openSession does not read (src: host/session.mjs's text). An option added to
// bin/session.mjs needs one line in bin/mcp.mjs: om_start's argument, or its reason in SESSION_ONLY.
const OWN_ARGS = ['model', 'wait_ms', 'screenshot'], ARG_OF = { settle: 'settle_ms' };      // om_start's own; settle's unit in its name
export function startGate(spec, props, only, src) {
  const bad = [], opts = spec.filter((x) => !x.positional), args = new Set(OWN_ARGS);
  for (const { opt, choices } of opts) {
    const name = opt.slice(2).replaceAll('-', '_'), arg = ARG_OF[name] ?? name, there = Object.hasOwn(props, arg), left = Object.hasOwn(only, opt);
    args.add(arg);
    if (there === left) bad.push(there ? `${opt} is om_start's ${arg} and in SESSION_ONLY` : `${opt} is not in om_start (bin/mcp.mjs): give it an argument ${arg}, or its reason in SESSION_ONLY`);
    if (there && J([...(choices ?? [])].sort()) !== J([...(props[arg].enum ?? [])].sort())) bad.push(`${opt}: ${J(choices)}, om_start's ${arg}: ${J(props[arg].enum)}`);
    if (there && !new RegExp(`\\bo\\.${name.replace(/_(.)/g, (_, c) => c.toUpperCase())}\\b`).test(src)) bad.push(`${opt}: openSession has no such option`);
  }
  for (const opt of Object.keys(only)) if (!opts.some((x) => x.opt === opt)) bad.push(`SESSION_ONLY's ${opt} is no option of bin/session.mjs`);
  for (const arg of Object.keys(props)) if (!args.has(arg)) bad.push(`om_start's ${arg} is no option of bin/session.mjs`);
  return bad;
}

export async function mcpUnits() {
  const bad = [];
  let checks = 0;
  const ok = (c, what) => { checks++; if (!c) bad.push(what); };
  const s = server();
  const init = await s.request('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 't', version: '0' } });
  ok(init.result?.protocolVersion === '2024-11-05' && init.result.serverInfo.name === 'om-emu' && init.result.capabilities.tools, `initialize: ${J(init)}`);
  const other = await s.request('initialize', { protocolVersion: '1999-01-01' });
  ok(other.result?.protocolVersion === '2025-06-18', `initialize, an unknown version: the newest of the server's: ${J(other.result?.protocolVersion)}`);
  s.write(`${J({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
  ok(J((await s.request('ping')).result) === '{}', 'ping');
  const list = await s.request('tools/list');
  ok(J(list.result?.tools) === J(TOOLS) && TOOLS.every((t) => t.description && t.inputSchema.type === 'object'), 'tools/list');
  ok((await s.request('no/such')).error?.code === -32601, 'an unknown method: -32601');
  ok((await s.request('tools/call', { name: 'om_nope' })).error?.code === -32602, 'an unknown tool: -32602');
  ok((await s.raw(null, '{"jsonrpc":')).error?.code === -32700, 'a line that is not JSON: -32700');
  ok((await s.raw(null, '7')).error?.code === -32600, 'not a request: -32600');
  const st = await s.tool('om_status');
  ok(!st.bad && st.doc?.running === false, `om_status with no camera: ${st.text}`);
  for (const [name, args] of [['om_step', { tokens: ['menu'] }], ['om_screenshot', {}], ['om_keys', {}], ['om_setting', { setting: '44' }], ['om_mem', { address: '0' }], ['om_port', { addresses: ['0x502d00f1'] }], ['om_debug', { op: 'regs' }]]) {
    const r = await s.tool(name, args);
    ok(r.bad && /call om_start first/.test(r.text), `${name} with no camera: ${r.text}`);
  }
  const stop = await s.tool('om_stop');
  ok(!stop.bad && stop.doc?.stopped === true, `om_stop with no camera: ${stop.text}`);
  const model = await s.tool('om_start', { model: 'E999' });
  ok(model.bad && /unknown model "E999"/.test(model.text), `an unknown model: ${model.text}`);
  const lens = await s.tool('om_start', { lens: 'no-such-lens' });
  ok(lens.bad && /^om_start: lens no-such-lens: no such lens\. The lenses:\n[^]*olympus-12-100-4 /.test(lens.text), `an unknown lens, refused with the list and no camera started: ${lens.text.slice(0, 200)}`);
  const none = await s.tool('om_start', { model: 'E999', lens: '', device: '', nvram: '' }), blank = await s.tool('om_start', { model: '', lens: 'no-such-lens' });
  ok(none.bad && /unknown model "E999"/.test(none.text) && blank.bad && /^om_start: lens no-such-lens/.test(blank.text), `empty texts are arguments not given: ${none.text.slice(0, 200)} ${blank.text.slice(0, 200)}`);
  const empty = await s.tool('om_screenshot', { card: '', output: '' });
  ok(empty.bad && /call om_start first/.test(empty.text), `om_screenshot with empty texts: ${empty.text}`);
  const wrong = await s.tool('om_step', { token: 'menu' });
  ok(wrong.bad && /tokens is missing/.test(wrong.text), `a refused argument: ${wrong.text}`);
  ok(await s.end() === 0 && s.unasked.length === 0, `the end of stdin: exit 0, nothing unasked for on stdout: ${J(s.unasked)} ${s.stderr()}`);

  // stdout closed at the client's end alone: the next answer fails, and the server ends as at the end of stdin
  const g = server();
  await g.request('ping');
  g.gone(false);
  g.request('ping');
  const code = await g.exit;
  ok(code === 0 && !/EPIPE/.test(g.stderr()), `a client that no longer reads: exit ${code} ${g.stderr().slice(0, 300)}`);

  const of = (name) => TOOLS.find((t) => t.name === name).inputSchema;
  for (const [name, args, want] of [
    ['om_step', { tokens: ['menu'], screenshot: true }, null], ['om_start', {}, null], ['om_start', { settle_ms: 0, device: 'evf' }, null],
    ['om_step', [], /not an object/], ['om_step', null, /not an object/], ['om_step', { tokens: [] }, /tokens is not a list/], ['om_step', { tokens: 'menu' }, /tokens is not a list/],
    ['om_step', { tokens: ['menu', 1] }, /tokens is not a list/], ['om_start', { modle: 'E143' }, /no argument "modle"/], ['om_start', { settle_ms: -1 }, /whole number/],
    ['om_start', { wait_ms: '5' }, /whole number/], ['om_setting', { setting: '44', value: -1 }, null], ['om_setting', { setting: '44', value: 1.5 }, /not a whole number: /], ['om_mem', {}, /address is missing/],
    ['om_debug', { op: 'step', args: { n: 2 } }, null], ['om_debug', { op: 'step', args: [2] }, /args is not an object/], ['om_start', { device: 'lcd' }, /one of tft, evf/], ['om_start', { hdmi: 'on', lens: 'none', no_card: true, held: ['menu'], creative_dial: 0, nand: 'extract' }, null],
    ['om_start', { hdmi: 'yes' }, /one of off, on/], ['om_screenshot', { output: 'evf' }, /one of display, hdmi/], ['om_start', { screenshot: 'yes' }, /not a boolean/], ['om_status', { a: 1 }, /takes none/],
  ]) {
    const e = argError(of(name), args);
    ok(want ? want.test(e ?? '') : e === null, `argError ${name} ${J(args)}: ${e}`);
  }
  const props = of('om_start').properties, src = fs.readFileSync(fileURLToPath(new URL('../host/session.mjs', import.meta.url)), 'utf8'), gate = (spec, p = props, only = SESSION_ONLY) => startGate(spec, p, only, src);
  ok(gate(SPEC).length === 0, `om_start has bin/session.mjs's options: ${gate(SPEC).join('; ')}`);
  for (const [what, found, want] of [
    ['an option added to bin/session.mjs alone', gate([...SPEC, { opt: '--new-one', type: 'str' }]), /^--new-one is not in om_start/],
    ['an argument taken out of om_start', gate(SPEC, (({ hdmi: _, ...rest }) => rest)(props)), /^--hdmi is not in om_start/],
    ['a choice added to an option alone', gate(SPEC.map((x) => (x.opt === '--rotate' ? { ...x, choices: [...x.choices, 'half'] } : x))), /^--rotate: /],
    ['an argument no option has', gate(SPEC, { ...props, zoom: {} }), /^om_start's zoom is no option/],
    ['a reason left for an option that is gone', gate(SPEC.filter((x) => x.opt !== '--irq')), /^SESSION_ONLY's --irq is no option/],
    ['an option openSession does not read', gate([...SPEC, { opt: '--new-one' }], { ...props, new_one: {} }), /^--new-one: openSession has no such option/],
  ]) ok(found.length === 1 && want.test(found[0]), `control: ${what}: ${J(found)}`);
  const doc = fs.readFileSync(fileURLToPath(new URL('../../docs/mcp.md', import.meta.url)), 'utf8');
  const named = [...new Set(doc.match(/\bom_[a-z]+\b/g))].sort(), have = TOOLS.map((t) => t.name).sort();
  ok(J(named) === J(have), `docs/mcp.md names the server's tools: ${J(named)}, the server ${J(have)}`);
  return { checks, bad };
}

export async function mcpSession() {
  const bad = [];
  let checks = 0;
  const ok = (c, what) => { checks++; if (!c) bad.push(what); };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'om-mcp-')), isPng = (b) => b?.subarray(1, 4).toString() === 'PNG';
  // a callee that jumps into a range the boot does not load ends the lab (test_session.mjs's patch)
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { sectionsFact } = await import('../src/lab/sim.mjs');
  const { bootLoads } = await import('../src/fw/sections.mjs');
  const { MODEL_INFO } = await import('../src/fw/model.mjs');
  const main = loadImage(), base = MODEL_INFO.image_base, gap = bootLoads(main, base, sectionsFact()).gaps[0].lo + 0x10;
  const SITE = 0x60F28F00, FN = 0x60F28F40, le = (v) => [v & 0xff, v >>> 8 & 0xff, v >>> 16 & 0xff, v >>> 24 & 0xff], b64 = (b) => Buffer.from(b).toString('base64');
  const pt = (at, bytes) => ({ block: 0, offset: at - base, old: b64(main.subarray(at - base, at - base + bytes.length)), new: b64(bytes) });
  const patch = path.join(tmp, 'callee.json'), call = `call:0x${FN.toString(16)}`;
  fs.writeFileSync(patch, J([pt(SITE, [0xdd, ...le(FN - SITE), 0, 0]), pt(FN, [0xfc, 0xdc, ...le(gap), 0xf0, 0xf4])]));

  // f on a server of its own, which then ends cleanly
  const withServer = async (f, env) => {
    const s = server(env);
    try { await f(s); } catch (e) { bad.push(`${e.stack} ${s.stderr()}`); }
    const code = await s.end();
    ok(code === 0 && s.unasked.length === 0, `the server's end: exit ${code}, stdout ${J(s.unasked).slice(0, 300)}`);
  };
  let menuFrame = null;                          // the menu's picture in a run with no breakpoint
  const flow = withServer(async (s) => {
    const a = await s.tool('om_start', { screenshot: true });
    ok(!a.bad && a.doc?.status.model === 'E143' && a.doc.status.phase === 'running' && isPng(a.png), `om_start: ${a.text.slice(0, 600)}`);
    const k = await s.tool('om_keys'), ids = (k.doc?.keys ?? []).map((c) => c.id);
    ok(['s1', 'menu', 'ok'].every((id) => ids.includes(id)) && !ids.includes('bkt') && k.doc.dials.some((d) => d.id === 'main_dial'), `om_keys: ${k.text.slice(0, 300)}`);

    // the failed step: what ran, what did not, no picture; the camera as it was, and the next call goes on
    const f = await s.tool('om_step', { tokens: ['menu', 'expect:gui~NOPE', 'down'], screenshot: true });
    ok(f.bad && f.doc?.ok === false && f.doc.steps.length === 2 && f.doc.steps[0].ok && J(f.doc.not_run) === '["down"]' && /expect failed/.test(f.doc.error) && !f.png, `a failed expect: ${f.text.slice(0, 600)}`);
    menuFrame = f.doc?.steps[0].frame ?? null;
    ok(f.doc?.status.stopped === false && /MENU/.test(f.doc.status.gui) && f.doc.status.drawn_text.length > 3, `the menu is up, its texts read: ${J(f.doc?.status)}`);
    const g = await s.tool('om_step', { tokens: ['down', 'expect:gui~MENU'], screenshot: true });
    ok(!g.bad && g.doc?.steps.length === 2 && isPng(g.png) && g.doc.status.frame !== f.doc?.status.frame, `the call after it goes on: ${g.text.slice(0, 600)}`);
    const u = await s.tool('om_step', { tokens: ['menu', 'nokey', 'ok'] });
    ok(u.bad && u.doc?.steps.length === 1 && J(u.doc.not_run) === '["ok"]' && /no control "nokey"/.test(u.doc.error), `a control the body lacks: ${u.text.slice(0, 400)}`);
    const t = await s.tool('om_step', { tokens: ['menu', 'wiat:5'] });
    ok(t.bad && t.doc === null && /not a token/.test(t.text), `a mistyped token: ${t.text.slice(0, 200)}`);
    const v = await s.tool('om_status');
    ok(!/MENU/.test(v.doc?.gui) && v.doc.errors.length === 1 && v.doc.stand_ins.length > 0, `om_status: the mistyped call ran nothing, the one failure listed: ${v.text.slice(0, 400)}`);
    const file = path.join(tmp, 'x.png'), p = await s.tool('om_screenshot', { file });
    ok(!p.bad && isPng(p.png) && p.png.equals(fs.readFileSync(file)), `om_screenshot to a file: ${p.text.slice(0, 300)}`);

    // settings, memory and ports (on E143 an address is its own)
    const m0 = await s.tool('om_setting', { setting: 'MODE_SLEEP' }), want = m0.doc?.value === 60 ? 180 : 60;
    const m1 = await s.tool('om_setting', { setting: String(m0.doc?.id), value: want }), m2 = await s.tool('om_setting', { query: 'mode_sleep' });
    ok(m0.doc?.name === 'MODE_SLEEP' && m1.doc?.before === m0.doc.value && m1.doc.value === want && m2.doc?.settings.some((x) => x.id === m0.doc.id && x.value === want), `om_setting: ${m0.text} ${m1.text} ${m2.text.slice(0, 300)}`);
    const b5 = await s.tool('om_setting', { setting: '269', bank: 5 }), b1 = await s.tool('om_setting', { setting: 'MODE_ASPECT_RATIO', bank: 1, row: 1 });
    ok(b5.text === '{"id":269,"name":"MODE_ASPECT_RATIO","bank":5,"row":0,"value":1,"hex":"0x00000001"}' && b1.doc?.bank === 1 && b1.doc.row === 1 && b1.doc.value === 1, `om_setting, a custom mode's bank: ${b5.text} ${b1.text}`);
    for (const [args, why] of [[{ setting: 'MODE_NOPE' }, /MODE_NOPE/], [{}, /one of them/], [{ setting: '44', query: 'x' }, /one of them/], [{ setting: '269', bank: 9 }, /the banks 0\.\.8/], [{ setting: '269', row: 1 }, /goes with "bank"/],
      [{ setting: '269', bank: 1, value: 3 }, /not a bank/], [{ query: 'ASPECT', bank: 1 }, /not with query/]]) {
      const r = await s.tool('om_setting', args);
      ok(r.bad && why.test(r.text), `om_setting ${J(args)}: ${r.text.slice(0, 200)}`);
    }
    const at = '0x60f28f00', w0 = await s.tool('om_mem', { address: at, length: 4 }), w1 = await s.tool('om_mem', { address: at, hex: '01 02 a3 04' }), w2 = await s.tool('om_mem', { address: at, length: 6 });
    ok(w0.doc?.hex === 'ffffffff' && w1.doc?.hex === '0102a304' && w2.doc?.hex === '0102a304ffff', `om_mem: ${w0.text} ${w1.text} ${w2.text}`);
    const wb = await s.tool('om_mem', { address: 'here' }), po = await s.tool('om_port', { addresses: ['0x502d00f1'] });
    ok(wb.bad && /address: a number/.test(wb.text) && po.doc?.addresses[0].address === '0x502d00f1', `om_mem, a bad address; om_port on E143: ${wb.text} ${po.text}`);

    // the VSC register-write trace through om_debug: its lines in the file once it is off
    const log = path.join(tmp, 'vsc.log'), t0 = await s.tool('om_debug', { op: 'trace', args: { vsc: log, filter: { vsc: { changed: true } } } });
    const t1 = await s.tool('om_step', { tokens: ['menu'] }), t2 = await s.tool('om_debug', { op: 'trace', args: { off: true } }), lines = fs.readFileSync(log, 'utf8').trimEnd().split('\n');
    // (a line's word, what the register holds where that is another, and what it held: a store that changes nothing is
    // left out)
    const re = /^vsc core [0-3] of 0,1,2,3 ch [0-3] \+0x[0-9a-f]{4} (?:\w+|\(no name\)) = ([0-9a-f]{8}) was ([0-9a-f]{8}) (?:holds ([0-9a-f]{8}) )?pc [0-9a-f]{8} insns \d+$/;
    const odd = lines.filter((l) => { const x = re.exec(l); return !x || (x[3] ?? x[1]) === x[2]; });
    ok(!t0.bad && !t1.bad && !t2.bad && lines.length > 0 && !odd.length,
      `om_debug trace {vsc}, changed registers alone: ${lines.length} lines, ${lines[0]}, ${odd.length} others, ${odd[0]}; ${t0.text.slice(0, 200)} ${t1.text.slice(0, 200)}`);

    // a second om_start closes the first camera
    const b = await s.tool('om_start', { wait_ms: 0 });
    ok(!b.bad && b.doc?.status.errors.length === 0 && !b.png, `a second om_start: ${b.text.slice(0, 600)}`);
    const z = await s.tool('om_stop'), w = await s.tool('om_status');
    ok(!z.bad && z.doc?.stopped && z.doc.ok === true && w.doc?.running === false, `om_stop: ${z.text.slice(0, 400)} ${w.text.slice(0, 100)}`);
  });
  const stopped = withServer(async (s) => {
    const b = await s.tool('om_start', { patch: [patch], wait_ms: 500 });
    ok(!b.bad && b.doc?.status.patch, `om_start, patched: ${b.text.slice(0, 600)}`);
    const e = await s.tool('om_step', { tokens: [call] });
    ok(e.bad && e.doc?.status.stopped === true && /a restart token starts it again/.test(e.doc.error), `a host error inside a call: ${e.text.slice(0, 900)}`);
    const n = await s.tool('om_step', { tokens: ['wait:100'] });
    ok(n.bad && /the run failed at step/.test(n.doc?.error), `a step on the stopped camera: ${n.text.slice(0, 400)}`);
    const r = await s.tool('om_step', { tokens: ['restart', 'wait:1500', 'menu', 'expect:gui~MENU'] });
    ok(!r.bad && r.doc?.status.stopped === false && r.doc.status.errors.length === 2, `restart after it: ${r.text.slice(0, 900)}`);
  });
  const ported = withServer(async (s) => {
    await s.tool('om_start', { model: 'E147', wait_ms: 0 });
    const po = await s.tool('om_port', { addresses: ['0x5000f879', '0x510bb079', '0xa3193780', '0x51234567'] }), a = po.doc?.addresses ?? [];
    ok(po.doc?.model === 'E147' && a[0]?.address === '0x5000f879' && !a[0].why && a[1]?.address === '0x510d4686' && a[2]?.address === null && /no place found/.test(a[2].why) &&
      a[3]?.address === null && /not an address the lab ports/.test(a[3].why), `om_port on E147: ${po.text}`);
  });
  let heldFrame = null;
  const debug = withServer(async (s) => {
    const PC = '0x510a568c';                     // where the menus' caller of DrawText gets it back (X: mdr at DrawText)
    await s.tool('om_start');
    const e = await s.tool('om_debug', { op: 'step' }), y = await s.tool('om_debug', { op: 'cont' });
    ok(e.bad && /only at a debug stop/.test(e.text) && y.bad && /om_step's token resume/.test(y.text), `om_debug step with nothing held, cont: ${e.text} ${y.text}`);
    const b = await s.tool('om_step', { tokens: [`break:${PC}`, 'menu', 'down'] });
    ok(!b.bad && b.doc?.status.paused?.pc === PC && b.doc.steps.at(-1).stopped?.kind === 'break' && J(b.doc.not_run) === '["down"]', `a breakpoint met: ${b.text.slice(0, 900)}`);
    const r0 = await s.tool('om_debug', { op: 'regs' }), r1 = await s.tool('om_debug', { op: 'step', args: { n: 2 } }), v = await s.tool('om_status');
    ok(r0.doc?.pc === PC && r1.doc?.pc !== PC && Number(r1.doc.regs.insns) === Number(r0.doc.regs.insns) + 2 && v.doc?.paused.pc === r1.doc.pc && v.doc.lab_ns - b.doc.status.lab_ns < 1000, `registers and two steps, held: ${r0.text} ${r1.text} ${J(v.doc?.paused)}`);
    const m = await s.tool('om_mem', { address: r0.doc?.regs.sp, length: 4 }), k = await s.tool('om_debug', { op: 'stack', args: { words: 1 } }), p = await s.tool('om_screenshot');
    ok(/^[0-9a-f]{8}$/.test(m.doc?.hex) && k.doc?.stack.length === 1 && isPng(p.png), `memory, the stack and the picture at the stop: ${m.text} ${k.text}`);
    const w = await s.tool('om_step', { tokens: ['down', 'ok'] }), q = await s.tool('om_step', { tokens: ['oops:'] });
    ok(w.bad && /at a debug stop only/.test(w.doc?.error) && w.doc.status.paused && q.bad && /not a token/.test(q.text), `a key and a mistyped token at the stop: ${w.text.slice(0, 300)} ${q.text.slice(0, 100)}`);
    const n = await s.tool('om_step', { tokens: ['resume', 'down'] });
    ok(!n.bad && n.doc?.status.paused?.pc === PC && n.doc.steps.at(-1).token === 'resume' && J(n.doc.not_run) === '["down"]', `resume to the next stop: ${n.text.slice(0, 600)}`);
    const g = await s.tool('om_step', { tokens: ['break:off', 'resume', 'expect:gui~MENU', 'down'] });
    heldFrame = g.doc?.steps[1]?.frame ?? null;
    ok(!g.bad && g.doc?.steps.length === 4 && !g.doc.status.paused, `break:off, resume and on: ${g.text.slice(0, 600)}`);
    // a breakpoint on the setter (E143's API_SET): om_setting has no tokens to go on with there
    const SETTER = '0x50ac4afe', was = await s.tool('om_setting', { setting: 'MODE_SLEEP' }), to = was.doc?.value === 60 ? 180 : 60;
    await s.tool('om_step', { tokens: ['menu', `break:${SETTER}`] });       // (out of the menu)
    const no = await s.tool('om_setting', { setting: 'MODE_SLEEP', value: to }), still = await s.tool('om_setting', { setting: 'MODE_SLEEP' });
    ok(no.bad && /a breakpoint is armed, and only om_step can be held at one/.test(no.text) && still.doc?.value === was.doc?.value, `om_setting with a breakpoint armed: ${no.text} ${still.text}`);
    const at = await s.tool('om_step', { tokens: [`SET:MODE_SLEEP=${to}`] }), on = await s.tool('om_step', { tokens: ['break:off', 'resume'] });
    ok(at.doc?.status.paused?.pc === SETTER && on.doc?.steps.at(-1).setting?.value === to, `the same by om_step, held at the setter, and what resume's record has: ${at.text.slice(0, 300)} ${on.text.slice(0, 600)}`);
    const h = await s.tool('om_step', { tokens: [`break:${PC}`, 'menu', 'menu'] }), z = await s.tool('om_stop'), o = await s.tool('om_status');
    ok(h.doc?.status.paused && !z.bad && z.doc?.stopped && o.doc?.running === false, `om_stop with the firmware held: ${h.text.slice(0, 300)} ${z.text.slice(0, 300)}`);
  });
  // the start options: a lens and the HDMI port, its picture; a picture taken and looked at by its path on the card
  const options = withServer(async (s) => {
    const a = await s.tool('om_start', { lens: '12-100', hdmi: 'on', rotate: 'off', cpu_faults: 'strict', no_card: true });
    ok(!a.bad && a.doc?.notes.some((x) => /^lens: the .*12-100mm.* \(--lens olympus-12-100-4\)$/.test(x)) && a.doc.notes.some((x) => /the slot empty at the start/.test(x)), `om_start with a lens, HDMI and no card: ${a.text.slice(0, 900)}`);
    const early = await s.tool('om_screenshot', { output: 'hdmi' });
    ok(early.bad && !early.png, `control: the HDMI output's picture before the cable is in: ${early.text.slice(0, 200)}`);
    const h = await s.tool('om_step', { tokens: ['restart', 'wait:1500', 'card:in', 'wait:2000', 'hdmi:plug', 'wait:2000'] }), p = await s.tool('om_screenshot', { output: 'hdmi' });
    ok(!h.bad && !p.bad && isPng(p.png) && J([p.png.readUInt32BE(16), p.png.readUInt32BE(20)]) === '[1920,1080]' && p.doc?.device === 'hdmi', `the HDMI output's picture: ${h.text.slice(0, 400)} ${p.text.slice(0, 300)}`);
    const u = await s.tool('om_step', { tokens: ['hdmi:unplug', 'wait:1000', 'scene:preset=chart,liveview=1', 'wait:500', 's2', 'wait:1500', 'card-ls'] }), ls = u.doc?.steps.at(-1)?.card ?? [], jpg = ls.filter((f) => /\.JPG$/.test(f.path)).at(-1)?.path;
    const file = path.join(tmp, 'card.png'), c = await s.tool('om_screenshot', { card: jpg ?? 'none', file });
    ok(!c.bad && isPng(c.png) && c.png.equals(fs.readFileSync(file)) && c.doc?.card === jpg && Math.max(...c.doc.size) === Math.min(1600, Math.max(...c.doc.picture)), `a picture on the card: ${u.text.slice(0, 600)} ${c.text.slice(0, 300)}`);
    const px = c.png ? idat(c.png) : [], mean = px.length ? px.reduce((x, y) => x + y, 0) / px.length : 0;
    ok(mean > 40 && new Set(px).size > 64, `the scene is in it, not a black frame: mean ${mean.toFixed(1)}, ${new Set(px).size} values`);
    const both = await s.tool('om_screenshot', { card: jpg ?? 'none', output: 'hdmi' });
    ok(both.bad && /one of them/.test(both.text), `output and card together: ${both.text}`);
    const none = await s.tool('om_screenshot', { card: 'DCIM/NOPE.JPG' });
    ok(none.bad && /no DCIM\/NOPE\.JPG on the card/.test(none.text), `a file the card lacks: ${none.text}`);
    const fixed = await s.tool('om_start', { model: 'E145', lens: '12-100' }), after = await s.tool('om_status');
    ok(fixed.bad && /E145 has a built-in lens: no lens to change/.test(fixed.text) && after.doc?.running === false, `a lens on a body with a built-in one: ${fixed.text.slice(0, 300)}`);
  });
  // nvram "default" is the player's own choice of file: the patched build's own, never the stock one's
  const home = path.join(tmp, 'home'), kept = () => { try { return fs.readdirSync(path.join(home, '.om-emu')).filter((f) => !f.endsWith('.lock')).sort(); } catch { return []; } };
  const defaults = withServer(async (s) => {
    const a = await s.tool('om_start', { patch: [patch], nvram: 'default', wait_ms: 0 }), z = await s.tool('om_stop');
    ok(!a.bad && kept().length === 1 && /^nvram-E143-[0-9a-f]{8}\.json$/.test(kept()[0]) && z.doc?.nvram === path.join(home, '.om-emu', kept()[0]), `nvram default, patched: ${J(kept())} ${a.text.slice(0, 400)} ${z.text.slice(0, 200)}`);
    const b = await s.tool('om_start', { nvram: 'default', wait_ms: 0 });
    ok(!b.bad && J(b.doc?.status.nvram?.loaded) === '[]' && kept().includes('nvram-E143.json') && kept().length === 2, `control: nvram default, stock, starts blank in its own: ${J(kept())} ${b.text.slice(0, 400)}`);
  }, { HOME: home });
  // a second om_start says what became of the first camera's card: its file changed meanwhile, the card kept beside it;
  // so does a start that fails, and the end of the client on stderr
  const closed = withServer(async (s) => {
    const card = path.join(tmp, 'mine.omsd'), other = path.join(tmp, 'mine-2.omsd'), changed = () => fs.writeFileSync(card, `not ${card}`);
    await s.tool('om_start', { card, wait_ms: 0 });
    changed();
    const b = await s.tool('om_start', { card: '', nvram: '', lens: '', wait_ms: 0 });
    ok(!b.bad && b.doc?.closed?.card === other && /mine-2\.omsd/.test(b.doc.closed.card_notes?.join()) && fs.existsSync(other), `a second om_start, the first's card diverted: ${b.text.slice(0, 900)}`);
    const c = await s.tool('om_start', { wait_ms: 0 });
    ok(!c.bad && c.doc && !('closed' in c.doc), `control: a camera with nothing to say: ${c.text.slice(0, 300)}`);
    const card3 = path.join(tmp, 'three.omsd');
    await s.tool('om_start', { card: card3, wait_ms: 0 });
    fs.writeFileSync(card3, 'changed');
    const d = await s.tool('om_start', { nvram: tmp, held: ['no-such-key'] });
    ok(d.bad && /\nclosed: .*three-2\.omsd/.test(d.text), `a start that fails after it: ${d.text.slice(0, 900)}`);
    const card4 = path.join(tmp, 'four.omsd');
    await s.tool('om_start', { card: card4, wait_ms: 0 });
    fs.writeFileSync(card4, 'changed');
    await s.end();
    ok(/mcp\.mjs: closed: .*four-2\.omsd/.test(s.stderr()), `the client gone, the card diverted: ${s.stderr().slice(-600)}`);
  });
  // a picture that cannot be had (no temporary directory) does not end the camera, nor take the steps' place
  const noPicture = withServer(async (s) => {
    const a = await s.tool('om_start', { screenshot: true, wait_ms: 0 }), v = await s.tool('om_status');
    ok(!a.bad && a.doc?.ok && /ENOENT/.test(a.doc.screenshot_error) && !a.png && v.doc?.running === true, `om_start without its picture: ${a.text.slice(0, 600)}`);
    const b = await s.tool('om_step', { tokens: ['wait:10'], screenshot: true });
    ok(!b.bad && b.doc?.steps.length === 1 && /ENOENT/.test(b.doc.screenshot_error) && b.doc.status.running, `om_step without its picture: ${b.text.slice(0, 600)}`);
  }, { TMPDIR: path.join(tmp, 'no-such-directory') });
  // the client's process ends during a step: that call's answer has no reader, and the card file is still written
  const left = (async () => {
    const card = path.join(tmp, 'left.omsd'), s = server(), b = await s.tool('om_start', { card, wait_ms: 0 });
    ok(!b.bad && !fs.existsSync(card), `om_start with a card file, not written yet: ${b.text.slice(0, 300)}`);
    let answered = false;
    s.tool('om_step', { tokens: ['wait:2000'] }).then(() => { answered = true; });
    await new Promise((r) => setTimeout(r, 200));
    const during = !answered;                     // (before gone(): the server's end answers the promise too)
    s.gone();
    const code = await s.exit;
    ok(during && code === 0 && fs.existsSync(card), `the client gone during a step${during ? '' : ' (the step was over already)'}: exit ${code}, the card file ${fs.existsSync(card) ? 'written' : 'missing'}`);
  })();
  await Promise.all([flow, stopped, ported, debug, options, defaults, closed, noPicture, left]);
  ok(menuFrame !== null && menuFrame === heldFrame, `the menu's picture after the stops is the unstopped run's: ${heldFrame}, ${menuFrame}`);

  // the control: without goOn the session takes no step after a failure (the scripting contract)
  const { openSession } = await import('../host/session.mjs');
  const c = await openSession({ model: 'E143' });
  c.step('expect:gui=NOPE');
  const after = c.step('wait:10');
  ok(after.ok === false && /the run failed at step 1/.test(after.error), `control: openSession without goOn: ${J(after)}`);
  c.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !argv.includes('--units') && !argv.includes('--session');
  let n = 0;
  for (const [opt, what, f] of [['--units', 'MCP server units', mcpUnits], ['--session', 'MCP server with a camera (E143)', mcpSession]]) {
    if (!all && !argv.includes(opt)) continue;
    const r = await f();
    console.log(`${what}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
