// The scripted session's tokens for the inputs besides keys (host/session.mjs: touch:, scene:, usb:, hdmi: with
// --hdmi on and shot:hdmi:, card:in:2:size=; emu/README.md "Scripted sessions"), and the ports the pages show
// (src/lab/player.mjs ports, src/lab/playapi.mjs /api/ports, web/ui.mjs portRows):
//   sessTokenUnits    (firmware-free) each token's step and Player inputs, the malformed ones refused with the token's
//                     forms, the Card panel's USB and second-slot rows on the ports documents (a port, none, no session)
//   sessTokenSession  (firmware) on the body of OM_EMU_MODEL (E143 by default; bin/test.mjs runs E147 in a process of
//                     its own), through openSession: what the body or the scene does not have refused before the boot; a
//                     moving scene drawn (two frames, S-SCENE in use and in the shot's source); a tap on the touch mode
//                     icon (test_touch.mjs TOUCH_ICON) reaching HFW as PRESS and CLICK at its pixel and changing the
//                     frame, a drag as SLIDEs; the USB cable in and out; the HDMI cable in, the output's picture 1920 x
//                     1080 with the GUI on it, refused before the plug and after the unplug; the second slot's new card
//                     in and out where the body has the slot (E143), refused with its reason where not (E147); each
//                     port as the ports input tells it. shot:hdmi: changes nothing: the script without it gives every
//                     other step the same lab time and frame (control: the script 50 ms longer does not). --replay of
//                     the session's log ends on its last frame (control: the log without its touches does not)
//   node emu/test/test_sesstokens.mjs [--units] [--session]
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { parseToken, stepInputs, openSession, TokenError, PRESS_MS, DRAG_MS, WAIT_SLICE_MS } from '../host/session.mjs';
import { portRows } from '../web/ui.mjs';

const J = JSON.stringify;
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const thrown = (f) => { try { f(); return null; } catch (e) { return e; } };

export function sessTokenUnits() {
  const t = tester(), { ok } = t;
  const inp = (x) => J(stepInputs(parseToken(x), 10)), W = (ms) => ({ type: 'wait', ms }), at = (action, x, y) => ({ type: 'touch', action, x, y });
  for (const [x, want] of [
    ['touch:35,465', [at('down', 35, 465), W(PRESS_MS), at('up', 35, 465), W(10)]],
    ['touch:35,465:1200', [at('down', 35, 465), W(1200), at('up', 35, 465), W(10)]],
    ['touch:0,0-100,50:100', [at('down', 0, 0), W(50), at('move', 50, 25), W(50), at('move', 100, 50), at('up', 100, 50), W(10)]],
    ['touch:down:1,2', [at('down', 1, 2)]], ['touch:move:3,4', [at('move', 3, 4)]], ['touch:up:5,6', [at('up', 5, 6)]],
    ['scene:on', [{ type: 'scene', change: { liveview: true } }]], ['scene:off', [{ type: 'scene', change: { liveview: false } }]],
    ['scene:preset=moving,liveview=1,ev=-2.5', [{ type: 'scene', change: { preset: 'moving', liveview: true, ev: -2.5 } }]],
    ['scene:zoom_drive=-1', [{ type: 'scene', change: { zoom_drive: -1 } }]],
    ['scene:shutter_s=1/125,af_point=0.25/0.5', [{ type: 'scene', change: { shutter_s: 1 / 125, af_point: [0.25, 0.5] } }]],
    ['sound:off', [{ type: 'sound', source: null }]], ['sound:tone=1000,level=-12', [{ type: 'sound', source: { tone: 1000, level: -12 } }]],
    ['sound:tone=440/1000,level=-6.5/off', [{ type: 'sound', source: { tone: [440, 1000], level: [-6.5, null] } }]], ['sound:level=-30', [{ type: 'sound', source: { level: -30 } }]],
    ['scene:layer.1.depth_m=3,layer.1.speed=-2', [{ type: 'scene', change: { layer: { index: 1, depth_m: 3, speed: -2 } } }]],
    ['position:lat=35.5,lon=-139.25', [{ type: 'position', lat: 35.5, lon: -139.25 }]], ['position:lon=0,lat=-90', [{ type: 'position', lat: -90, lon: 0 }]],
    ['position:search', [{ type: 'position', state: 'search' }]], ['position:off', [{ type: 'position', state: 'off' }]],
    ['battery:15', [{ type: 'battery', percent: 15 }]],
    ['heat:60', [{ type: 'heat', what: 'camera', value: '60' }]], ['heat:raw=693', [{ type: 'heat', what: 'camera', value: 'raw=693' }]], ['pack-temp:-5:2.5', [{ type: 'heat', what: 'pack', value: '-5:2.5' }]],
    ['usb:plug', [{ type: 'usb', action: 'plug' }]], ['usb:unplug', [{ type: 'usb', action: 'unplug' }]],
    ['hdmi:plug', [{ type: 'hdmi', action: 'plug' }]], ['hdmi:unplug', [{ type: 'hdmi', action: 'unplug' }]],
    ['hdmi:plug:720p60', [{ type: 'hdmi', action: 'plug', sink: '720p60' }]],
    ['card:in:2:size=64', [{ type: 'card', action: 'insert', slot: 2, size: 64 }]],
  ]) ok(inp(x) === J(want), `${x}: ${inp(x)}, want ${J(want)}`);
  const drag = stepInputs(parseToken('touch:0,0-7,0'), 10), moved = drag.filter((x) => x.type === 'wait').slice(0, -1).reduce((n, x) => n + x.ms, 0);
  ok(moved === DRAG_MS && drag.filter((x) => x.action === 'move').length === DRAG_MS / WAIT_SLICE_MS, `a drag takes ${DRAG_MS} ms by default, a move each ${WAIT_SLICE_MS}: ${moved} ms, ${J(drag)}`);
  ok(J(parseToken('shot:hdmi:h.png')) === '{"text":"shot:hdmi:h.png","kind":"shot","file":"h.png","hdmi":true}' && !('hdmi' in parseToken('shot:h.png')), 'shot:hdmi:FILE is the output\'s picture, shot:FILE the shown display\'s');
  for (const [x, re] of [['touch', /touch:X,Y/], ['touch:5', /touch:X,Y/], ['touch:-1,5', /touch:X,Y/], ['touch:down:1,2:50', /touch:X,Y/], ['touch:1.5,2', /touch:X,Y/],
    ['sound', /sound:off/], ['sound:on', /is not tone= or level=/], ['sound:tone=off', /tone "off" is not a number/], ['sound:tone=1,level=-3', /20\.\.20000 Hz/], ['sound:level=3', /-96\.\.0 dB/], ['sound:tone=440,tone=441', /given twice/],
    ['battery', /battery:PERCENT/], ['battery:101', /battery:PERCENT/], ['heat', /degrees Celsius/], ['heat:126', /degrees Celsius/], ['heat:raw=4096', /degrees Celsius/], ['pack-temp:warm', /degrees Celsius/], ['position', /position:lat=DEG/], ['position:lat=1', /position:lat=DEG/], ['position:lat=1,lat=2', /position:lat=DEG/], ['position:on', /position:search/],
    ['scene', /scene:on/], ['scene:moving', /is not KEY=VALUE/], ['scene:liveview=2', /not 1 or 0/], ['scene:ev=1,ev=2', /given twice/], ['scene:af_point=1', /not X\/Y/], ['scene:layer=1', /KEY=VALUE/],
    ['scene:layer.0.speed=1,layer.1.speed=1', /in one token/], ['usb:in', /usb:plug or usb:unplug/], ['usb', /usb:plug/], ['hdmi:on', /hdmi:plug or hdmi:unplug/], ['hdmi:plug:4k', /SINK one of 1080p60, 720p60/], ['hdmi:unplug:dvi', /hdmi:plug or hdmi:unplug/],
    ['card:in:2:size=x', /card:in:2:size=GIB/], ['card:in:size=8', /card:in:2:size=GIB/], ['card:out:2:size=8', /card:in:2:size=GIB/]]) {
    const e = thrown(() => parseToken(x));
    ok(e instanceof TokenError && re.test(e.message), `${x} is refused with its forms: ${e?.message ?? 'taken'}`);
  }
  // the pages' rows
  const port = (usb, card2, session = true) => portRows({ session, usb, card2 }, true);
  const a = port({ cable: 'out' }, { present: false, kind: null, sectors: null, file: null });
  ok(a.usb.plug && !a.usb.unplug && /cable out/.test(a.usb.text) && a.card2.insert && !a.card2.remove && a.card2.size && /empty/.test(a.card2.text), `the cable out, the slot empty: ${J(a)}`);
  const b = port({ cable: 'in' }, { present: true, kind: 'SDXC', sectors: 64 * 2097152, file: null });
  ok(!b.usb.plug && b.usb.unplug && /cable in/.test(b.usb.text) && !b.card2.insert && b.card2.remove && !b.card2.size && /in the slot.*64 GiB SDXC/.test(b.card2.text), `the cable in, a card in: ${J(b)}`);
  // the USB row with a host behind the cable (--usb host), and what it says without one
  const hostRow = (usb) => port(usb, { refused: 'one slot' }).usb, end = 'the connection stops here';
  ok(/USB screen/.test(hostRow({ cable: 'out', host: 'on', choice: null, end: null }).text) && hostRow({ cable: 'out', host: 'on', choice: null, end: null }).plug
    && /MTP chosen.*stops here/.test(hostRow({ cable: 'in', host: 'on', choice: 'MTP', end }).text) && !/no host/.test(hostRow({ cable: 'in', host: 'on', choice: 'MTP', end }).text), `the USB row with a host: ${J(hostRow({ cable: 'in', host: 'on', choice: 'MTP', end }))}`);
  ok(/no host answers.*\?usb=host/.test(portRows({ session: true, usb: { cable: 'in' }, card2: { refused: 'one slot' } }, true, 'start with ?usb=host').usb.text), 'without a host the row says how to get one');
  const c = port({ cable: 'in' }, { present: false, kind: 'SDHC', sectors: 8 * 2097152, file: null });
  ok(c.card2.insert && !c.card2.remove && !c.card2.size && /out of the slot/.test(c.card2.text), `the card out: Put in puts the same card back, no size: ${J(c.card2)}`);
  const d = port({ refused: 'no port' }, { refused: 'one slot' });
  ok(!d.usb.plug && !d.usb.unplug && d.usb.text === 'no port' && !d.card2.insert && !d.card2.remove && !d.card2.size && d.card2.text === 'one slot', `a body with neither says why: ${J(d)}`);
  const off = port({ cable: null }, { present: false, kind: null, sectors: null, file: null }, false), busy = portRows({ session: true, usb: { cable: 'out' }, card2: { present: false, kind: null, sectors: null, file: null } }, false);
  ok(!off.usb.plug && !off.usb.unplug && !off.card2.insert && /no session/.test(off.usb.text) && !busy.usb.plug && !busy.card2.insert, `no session, or one that does not run: nothing to press: ${J([off, busy])}`);
  ok([null, { error: 'gone' }].every((x) => { const r = portRows(x, true); return !r.usb.plug && !r.card2.insert; }) && /gone/.test(portRows({ error: 'gone' }, true).usb.text), 'the ports not read (yet): nothing to press, the error said');
  return t;
}

export async function sessTokenSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { TOUCH_ICON } = await import('./test_touch.mjs');
  const tmp = path.join(process.env.HOME, `.cache/om-emu-tmp/test-sesstokens-${process.pid}`);
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  const slot2 = MODEL !== 'E147', [ix, iy] = TOUCH_ICON[MODEL];
  const refusal = async (tokens, more = {}) => { try { (await openSession({ tokens, say: () => {}, ...more })).close(); return null; } catch (e) { return e; } };
  try {
    // refused before the boot (openSession throws)
    for (const [tokens, re, more] of [[['scene:nope=1'], /unknown field "nope"/], [['scene:zoom_drive=2'], /zoom_drive 2/], [['scene:preset=nope'], /preset "nope": one of/], [['scene:preset=moving', 'scene:layer.9.speed=1'], /layer index 9/],
      [['scene:ev=99'], /ev 99/], [['touch:5000,1'], /is off .*'s panel/], [['touch:1,1-1,5000'], /is off .*'s panel/], [['hdmi:plug'], /no HDMI port without --hdmi on/], [['shot:hdmi:a.png'], /no HDMI port without --hdmi on/],
      [['card:in:2:size=1'], slot2 ? /not an SDHC or SDXC capacity/ : /one card slot/], ...(slot2 ? [] : [[['card:in:2'], /one card slot/]]), [[], /--hdmi maybe: off or on/, { hdmi: 'maybe' }]]) {
      const e = await refusal(tokens, more);
      ok(e instanceof TokenError && re.test(e.message), `${tokens.join(' ')} ${J(more ?? {})} is a usage error before the boot: ${e?.message ?? 'taken'}`);
    }
    // the session (goOn: the refused steps do not end it)
    const flow = ['wait:1500', 'scene:preset=moving,ev=11', 'scene:on', 'wait:300', 'shot:live.png', 'scene:off', 'wait:200', `touch:${ix},${iy}`, 'touch:300,300-600,300', 'usb:plug', 'wait:200', 'usb:unplug',
      ...(slot2 ? ['card:in:2:size=64', 'card:out:2', 'card:in:2'] : []), 'hdmi:plug', 'wait:300', 'shot:hdmi:h.png', 'hdmi:unplug', 'wait:300'];
    const portsOf = (s) => s.input({ type: 'ports' }).ports;
    const run = async (tokens, more = {}) => {
      const s = await openSession({ hdmi: 'on', goOn: true, say: () => {}, ...more }), recs = tokens.map((x) => { const r = s.step(x); return { ...r, ports: portsOf(s) }; });
      return { recs, sum: s.close() };
    };
    const { recs, sum } = await run(['usb:unplug', 'shot:hdmi:early.png', ...flow, 'shot:hdmi:late.png'], { out: tmp });
    const step = (x) => recs.find((r) => r.token === x) ?? {}, before = (x) => recs[recs.findIndex((r) => r.token === x) - 1] ?? {};
    ok(recs.slice(2, -1).every((r) => r.ok), `every step of the flow passed: ${J(recs.slice(2, -1).filter((r) => !r.ok).map((r) => [r.token, r.error]))}`);
    ok(/the cable is out already/.test(step('usb:unplug').error ?? '') && /the cable is out$/.test(step('shot:hdmi:early.png').error ?? '') && /the cable is out$/.test(step('shot:hdmi:late.png').error ?? ''),
      `refused with their reasons: ${J(['usb:unplug', 'shot:hdmi:early.png', 'shot:hdmi:late.png'].map((x) => step(x).error))}`);
    const live = step('shot:live.png');
    ok(J(step('scene:on').scene) === '{"liveview":true,"preset":"moving"}' && step('scene:on').frame !== before('scene:on').frame && step('scene:on').frame !== live.frame && /S-SCENE's live view has been on/.test(live.source) && sum.stand_ins.includes('S-SCENE'),
      `the scene drawn and moving: frames ${before('scene:on').frame} -> ${step('scene:on').frame} -> ${live.frame}; ${live.source}; ${J(step('scene:on').scene)}`);
    const tap = step(`touch:${ix},${iy}`), drag = step('touch:300,300-600,300');
    ok(J(tap.gestures) === J([{ name: 'PRESS', x: ix, y: iy }, { name: 'CLICK', x: ix, y: iy }]) && tap.frame !== before(tap.token).frame, `the tap: ${J(tap.gestures)}, frame ${before(tap.token).frame} -> ${tap.frame}`);
    ok(drag.gestures?.[0]?.name === 'PRESS' && drag.gestures.filter((g) => g.name === 'SLIDE').length >= 3 && drag.gestures.at(-1).x === 600, `the drag: ${J(drag.gestures)}`);
    const usb2 = recs.filter((r) => r.token === 'usb:unplug')[1];
    ok(J(step('usb:plug').usb) === '{"cable":"in"}' && step('usb:plug').ports.usb.cable === 'in' && J(usb2?.usb) === '{"cable":"out"}' && usb2.ports.usb.cable === 'out' && before('usb:plug').ports.usb.cable === 'out' && sum.stand_ins.includes('S-USBCABLE'),
      `the USB cable: ${J([before('usb:plug').ports.usb, step('usb:plug').usb, step('usb:plug').ports.usb, usb2?.usb, usb2?.ports.usb])}`);
    if (slot2) {
      const [i, o, i2] = ['card:in:2:size=64', 'card:out:2', 'card:in:2'].map(step);
      ok(before(i.token).ports.card2.kind === null && J(i.slot) === '{"slot":2,"present":true}' && i.ports.card2.present && i.ports.card2.kind === 'SDXC' && i.ports.card2.sectors === 64 * 2097152 && J(o.slot) === '{"slot":2,"present":false}' && !o.ports.card2.present && o.ports.card2.sectors === 64 * 2097152 && i2.ports.card2.present,
        `the second slot: ${J([before(i.token).ports.card2, i.ports.card2, o.ports.card2, i2.ports.card2])}`);
    } else ok(/one card slot/.test(recs[0].ports.card2.refused ?? ''), `no second slot, with the reason: ${J(recs[0].ports.card2)}`);
    const h = step('shot:hdmi:h.png'), head = fs.readFileSync(path.join(tmp, 'h.png')).subarray(16, 24);
    ok(J(h.size) === '[1920,1080]' && head.readUInt32BE(0) === 1920 && head.readUInt32BE(4) === 1080 && h.device === 'hdmi' && h.lab_ns === before(h.token).lab_ns && step('hdmi:plug').hdmi?.cable === 'in' && step('hdmi:unplug').hdmi?.cable === 'out',
      `the HDMI output's picture: ${J([h.size, h.device, h.lab_ns, before(h.token).lab_ns, step('hdmi:plug').hdmi])}`);
    ok(fs.statSync(path.join(tmp, 'h.png')).size > 10000, `the picture holds more than a blank frame: ${fs.statSync(path.join(tmp, 'h.png')).size} bytes`);
    // the looks (the refused steps, shot:hdmi:, the ports inputs above) leave the run as it is: the flow alone, with none
    const plain = async (tokens) => {
      const s = await openSession({ hdmi: 'on', lvFrames: 'off', out: path.join(tmp, 'plain'), say: () => {} }), rows = tokens.map((x) => s.step(x)).map((r) => [r.token, r.lab_ns, r.frame]);
      s.close();
      return J(rows);
    };
    const looked = J(recs.filter((r, k) => k >= 2 && !r.token.startsWith('shot:hdmi:')).map((r) => [r.token, r.lab_ns, r.frame])), without = flow.filter((x) => !x.startsWith('shot:hdmi:'));
    const p = await plain(without);
    ok(p === looked, `the flow without shot:hdmi: gives the same lab times and frames: ${p}\n      ${looked}`);
    const lvOf = (f) => JSON.parse(fs.readFileSync(path.join(tmp, f), 'utf8')).args.lv_frames;
    ok(lvOf('session-1.json') === 'auto' && lvOf('plain/session-1.json') === 'off', `each log names its --lv-frames, off too: ${lvOf('session-1.json')}, ${lvOf('plain/session-1.json')}`);
    const longer = await plain(['wait:1550', ...without.slice(1, 4)]);
    ok(J(JSON.parse(longer).map((r) => r[1])) !== J(JSON.parse(p).slice(0, 4).map((r) => r[1])), `control: 50 ms longer is told apart: ${longer}`);
    // --replay of the log
    const { Player } = await import('../src/lab/player.mjs');
    const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
    const { loadImage, loadBlock, loadNand } = await import('../bin/run.mjs');
    const replay = (doc) => {
      const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', hdmi: 'on', out: '<out>', no_wait_on_error: true, lv_frames: 'auto', replay: 'log.json' },
        { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, readReplay: () => J(doc) });
      pl.submit({ type: 'control', op: 'quit' });
      pl.run();
      return { frame: pl.frame?.[3] ?? null, error: pl.error?.message ?? null };
    };
    const doc = JSON.parse(fs.readFileSync(path.join(tmp, 'session-1.json'), 'utf8')), last = recs.at(-1).frame;
    const r1 = replay(doc), r2 = replay({ ...doc, inputs: doc.inputs.filter((e) => e.input.type !== 'touch') });
    ok(r1.error === null && r1.frame === last, `--replay of the log ends on the session's last frame ${last}: ${J(r1)}`);
    ok(r2.error === null && r2.frame !== null && r2.frame !== last, `control: the log without its touches does not: ${J(r2)}`);
  } catch (e) { ok(false, `${MODEL}: ${e.stack?.slice(0, 900) ?? e}`); } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !argv.includes('--units') && !argv.includes('--session');
  let n = 0;
  for (const [flag, name, f] of [['--units', 'units', sessTokenUnits], ['--session', `session (${process.env.OM_EMU_MODEL ?? 'E143'})`, sessTokenSession]]) {
    if (!all && !argv.includes(flag)) continue;
    const r = await f();
    console.log(`touch:, scene:, usb:, hdmi: and second-slot tokens, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
