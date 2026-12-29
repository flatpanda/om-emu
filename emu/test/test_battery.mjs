// The body's battery as the camera sees it, and the USB power (src/lab/battery.mjs, S-USBCHARGER of
// src/lab/scpudev.mjs, A-OSDBLINK-1 of src/dev/vsccompose.mjs; docs/hle-gaps/4.10.md 4.10.19):
//   batteryUnits    (no firmware) the option's forms and the ones refused; a pack that drains by lab time, not while
//                   the USB supply feeds the camera, and not below 0; the sub-CPU's model: the supply's message 0x13 at
//                   the application's PD command 3 and its zeros at the unplug, the charging once the camera is off with
//                   the cable in; the pack settled as the supply starts and stops; controls: no adapter, no
//                   battery that answered, no cable: nothing
//   batterySession  (firmware; the body of OM_EMU_MODEL: E143, E146 or E147) --battery 60: the shooting screen shows
//                   the battery's white sign and its percent; at 5 percent the orange one, which blinks (without A-OSDBLINK-1, the
//                   control, it is never shown); at 0 the camera warns over the whole screen and about 10 s later
//                   powers itself off by its own shutDown(1, 5) to the sub-CPU's 0x85, and says so. The control, a
//                   session without the option: no percent (E147 shows a full sign alone), no check after the start's
//   packSession     (likewise) the pack's temperature (S-PACKTEMP): --battery 60 shows 59 at 2048, 57 at 2600 and 53 at
//                   3100 (E143's record; on every body three pictures) and stays at 53 back at 25 C: on the battery
//                   the camera raises no percent; the pack's record has its tenths of a kelvin, its voltage passes the use test (byte 24). The control, the
//                   voltage channel at 0 as until 2026-12-28: the same picture, byte 24 at 0
//   chargerSession  (likewise) --usb charger with a pack that drains: at the plug the main CPU takes the supply, the
//                   sign is the USB one, and the pack holds its percent; at the unplug the battery's sign is back and
//                   it drains again; the lever's off with the cable in leaves the camera on, as its settings item 8130
//                   has it, and with another value there it switches off and charges. A pack that is empty while the
//                   cable is in: the warning, the cable pulled out on it, the camera's own power-off. The control,
//                   --usb cable: no 0x13
//   refusalSession  (likewise, and E144, a body whose power manager does not run) --battery where nothing would check it
//                   is refused by name before the start, by openSession and by the Player: on E144 every form, on the
//                   others a percent under control camapp 1 and 2 or with OM_POWER_LATER=off; the control, the forms
//                   that are taken
//   node emu/test/test_battery.mjs [--units]     (OM_EMU_MODEL=E147 for the OM-3; exit 1 on a failure)
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const throws = (fn) => { try { fn(); return false; } catch { return true; } };

export async function batteryUnits() {
  const t = tester(), { ok } = t;
  const { Battery, batteryOf } = await import('../src/lab/battery.mjs');
  const { ScpuDev, ScpuMemory, PD_SUPPLY } = await import('../src/lab/scpudev.mjs');
  const { MODELS } = await import('../src/fw/models.mjs');
  const J = JSON.stringify;
  for (const [text, want] of [[null, [100, 0, true, false]], ['60', [60, 0, true, true]], ['60:2.5', [60, 2.5, true, true]], ['silent', [null, 0, true, false]], ['empty', [null, 0, false, false]]]) {
    const b = batteryOf(text);
    ok(J([b.percent, b.rate, b.volts, b.given]) === J(want), `--battery ${text}: ${J(b)}`);
  }
  for (const text of ['101', '-1', '5.5', '60:', 'full', '']) ok(throws(() => batteryOf(text)), `--battery ${J(text)} is refused`);
  const b = new Battery('60:6'), S = 1e9;
  ok(b.now(50 * S) === 60, 'no drain before its clock starts');
  b.at = 100 * S;
  ok(b.now(110 * S) === 59 && b.now(160 * S) === 54, `6 percent a minute: ${b.percent}`);
  ok(b.now(400 * S, true) === 54 && b.now(410 * S) === 53, `none while the USB supply feeds the camera: ${b.percent}`);
  ok(b.now(1e6 * S) === 0, 'and none below 0');
  b.set(8, 1e6 * S);
  ok(b.now((1e6 + 10) * S) === 7, `set to 8, it drains from there: ${b.percent}`);
  const still = new Battery('60'); still.at = 0;
  ok(still.now(1e6 * S) === 60, 'control: without a rate it does not drain');
  // the sub-CPU's model
  for (const model of ['E143', 'E147']) {
    const make = (adapter, inserted = 1, cable = 1) => {
      const dev = new ScpuDev(new ScpuMemory(() => 0), { words: [], quiet: [], image: MODELS[model].scpu_lle.sha256, battery: 60 });
      dev.adapter = adapter;
      dev.sources[0].inserted = inserted; dev.sources[0].second = 0;
      dev.port('PC13', cable ? 0 : 1);
      dev.inbox.length = 0;
      dev.pdSupply([PD_SUPPLY, 0, 0, 1]);
      return dev;
    };
    const sent = (dev) => dev.inbox.filter((m) => m.cmd === 0x13).map((m) => Buffer.from(m.data).toString('hex')).join();
    const dev = make({ mv: 9000, ma: 3000 });
    ok(dev.supply && sent(dev) === '00012823b80b', `${model}: the supply starts with 0x13 {0, 1, 9000 mV, 3000 mA}: ${sent(dev)}`);
    dev.inbox.length = 0;
    dev.port('PC13', 1);
    ok(!dev.supply && sent(dev) === '000000000000', `${model}: the unplug stops it with zeros: ${sent(dev)}`);
    // a pack of 60 percent a minute, asked only by the supply's changes: 10 s before it, 10 s on it, 10 s after it
    for (const [end, stop] of [['the unplug', (d) => d.port('PC13', 1)], ['the camera off, charging', (d) => { d.power = 'steady'; d.sysctrl(6); }]]) {
      const pack = new Battery('90:60'), t = { ns: 0 };
      let last = null;
      pack.at = 0;
      const d = make(null);
      d.adapter = { mv: 9000, ma: 3000 };
      d.batteryNow = () => (last = pack.now(t.ns, d.supply));
      t.ns = 10 * S; d.pdSupply([PD_SUPPLY, 0, 0, 1]);
      t.ns = 20 * S; stop(d);
      const on = last;
      t.ns = 30 * S; d.batteryNow();
      ok(on === 80 && last === 70 && !d.supply, `${model}: drained before the supply and after ${end}, not on it: ${on}, ${last}`);
    }
    ok(!make(null).supply && sent(make(null)) === '', `${model}, control: a cable without an adapter starts nothing`);
    ok(!make({ mv: 9000, ma: 3000 }, 0).supply, `${model}, control: no battery that answered, no supply`);
    const bare = make({ mv: 9000, ma: 3000 }, 1, 0);
    ok(!bare.supply && sent(bare) === '', `${model}, control: an adapter's request with no cable in starts nothing: ${sent(bare)}`);
    // the camera switched off (the MN's system-control message 6)
    const off = (d) => { d.sysctrl(6); return [d.power, d.charging, d.supply].join(); };
    for (const [what, d, want] of [['on the charger it charges, the supply over', make({ mv: 9000, ma: 3000 }), 'bkground,true,false'], ['control, a cable without an adapter', make(null), 'bkground,false,false'],
      ['control, no battery that answered', make({ mv: 9000, ma: 3000 }, 0), 'bkground,false,false'], ['control, no cable', bare, 'standby,false,false']]) {
      const got = off(d);
      ok(got === want, `${model}, switched off, ${what}: ${got}, want ${want}`);
    }
  }
  return { checks: t.checks, bad: t.bad, skipped: [] };
}

// a session and its last published frame; count(test, x, y, w, h): the frame's pixels (y, cb, cr) in a box that pass
async function open(opts) {
  const { openSession } = await import('../host/session.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const s = await openSession({ model: MODEL, nvram: 'off', out: null, ...opts, say: () => {} });
  let last = null;
  const env = s.player.env, prev = env.onFrame;
  env.onFrame = (w, h, raw, meta) => { last = { w, h, raw: raw.slice() }; prev?.(w, h, raw, meta); };
  const step = (tok) => { const r = s.step(tok); if (!r.ok) throw new Error(`${tok}: ${r.error}`); return r; };
  const count = (test, x0, y0, w, h) => {
    const px = new DataView(last.raw.buffer, last.raw.byteOffset, last.raw.byteLength), n = last.raw.byteLength / last.h / last.w;
    let k = 0;
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { const at = (y * last.w + x) * n; if (test(px.getUint8(at), px.getUint8(at + 1), px.getUint8(at + 2))) k++; }
    return k;
  };
  return { s, step, count, lab: () => s.player.session?.lab, frames: () => s.player.session.lab.scpu_dev.frames };
}
const WHITE = (y, cb, cr) => y > 180 && Math.abs(cb - 128) < 16 && Math.abs(cr - 128) < 16, ORANGE = (y, cb, cr) => y > 80 && cb < 90 && cr > 170;
// the sign's corner, the percent below it, and the warning's middle
const SIGN = [0, 0, 48, 24], PERCENT = [0, 25, 48, 20], WARNING = [300, 100, 300, 200];

export async function batterySession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const c = await open({});
  c.step('wait:1500');
  const n = c.frames().length;
  c.step('wait:3000');
  const none = c.count(WHITE, ...PERCENT), again = c.frames().slice(n).filter((f) => f.cmd === '0x11').length;
  ok(none === 0 && again === 0, `${MODEL}, control: without --battery no percent, no check after the start's: ${none} pixels, ${again} checks`);
  c.s.close();
  const x = await open({ battery: '60' });
  x.step('wait:1500');
  const white = x.count(WHITE, ...SIGN);
  ok(white > 100 && x.count(WHITE, ...PERCENT) > 40 && x.count(ORANGE, ...SIGN) === 0, `${MODEL}: at 60 percent the white sign with its percent: ${white}, ${x.count(WHITE, ...PERCENT)} pixels`);
  x.step('battery:5'); x.step('wait:3000');
  const turns = () => Array.from({ length: 12 }, () => { x.step('wait:150'); return x.count(ORANGE, ...SIGN) > 20; });
  const on = turns();
  ok(on.includes(true) && on.includes(false), `${MODEL}: at 5 percent the orange sign blinks: ${on.map(Number).join('')}`);
  ok(x.s.player.stand_ins_in_use().includes('A-OSDBLINK-1'), `${MODEL}: A-OSDBLINK-1 reported`);
  x.lab().assume('A-OSDBLINK-1', false, [0, 1, 2]);
  const off = turns();
  ok(!off.includes(true), `${MODEL}, control: without A-OSDBLINK-1 it is never shown: ${off.map(Number).join('')}`);
  x.lab().assume('A-OSDBLINK-1', true, [0, 1, 2]);
  x.step('battery:0'); x.step('wait:3000');
  const warn = x.count(ORANGE, ...WARNING), dev = x.lab().scpu_dev;
  ok(warn > 1000 && x.count(WHITE, ...SIGN) === 0, `${MODEL}: at 0 percent the warning over the screen: ${warn} orange pixels`);
  let rec = null;
  for (let k = 0; k < 20 && x.s.player.phase !== 'off'; k++) rec = x.step('wait:1000');
  const calls = x.s.player.own_off;
  ok(x.s.player.phase === 'off' && calls?.reason === 'NOBATTERY' && calls.text.includes('its battery is empty'), `${MODEL}: the camera switches itself off: ${x.s.player.phase}, ${JSON.stringify(calls)}, ${rec?.token}`);
  ok(dev.frames.at(-1).cmd === '0x85' && dev.frames.at(-1).data === '010000', `${MODEL}: to the sub-CPU's 0x85: ${JSON.stringify(dev.frames.at(-1))}`);
  x.s.close();
  return { checks: t.checks, bad: t.bad, skipped: [] };
}

const PACK_RECORD = 0x62963CA4, SHOWN = 34, USABLE = 24;    // E143's record of the two packs (0x50045b6b, 0x500467a6)
export async function packSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { PlaySession } = await import('../src/lab/play.mjs');
  const x = await open({ battery: '60' }), byte = (at) => x.lab().sim.read(PACK_RECORD + at, 1)[0];
  const shown = () => (MODEL === 'E143' ? byte(SHOWN) : null), pictures = [];
  for (const [token, want] of [[null, 59], ['pack-temp:raw=2600', 57], ['pack-temp:raw=3100', 53], ['pack-temp:25', 53]]) {
    if (token) x.step(token);
    pictures.push(x.step('wait:3000').frame);
    if (MODEL === 'E143') ok(shown() === want && byte(USABLE) === 1, `E143, ${token ?? 'at 25 C'}: 60 percent shown as ${shown()}, want ${want}; usable ${byte(USABLE)}`);
  }
  ok(new Set(pictures.slice(0, 3)).size === 3 && pictures[3] === pictures[2], `${MODEL}: a picture for each band, the last again at 25 C: ${pictures}`);
  const used = x.s.player.stand_ins_in_use();
  ok(x.lab().scpu_dev.batteryKelvin?.() === 2982 && used.includes('S-PACKTEMP') && used.includes('A-PACKTEMP-1') && !used.includes('H-CCDTEMP'), `${MODEL}: the record's 0.1 K ${x.lab().scpu_dev.batteryKelvin?.()}, ${used.filter((n) => /TEMP/.test(n))}`);
  x.s.close();
  const was = PlaySession.prototype.ad_value;
  PlaySession.prototype.ad_value = function (k) { const c = this.ad_channels?.get(k); return c >= 2 && c <= 5 ? 0 : was.call(this, k); };
  try {
    const o = await open({ battery: '60' }), frame = o.step('wait:3000').frame;
    ok(frame === pictures[0] && (MODEL !== 'E143' || o.lab().sim.read(PACK_RECORD + USABLE, 1)[0] === 0), `${MODEL}, control: with channels 2 to 5 at 0 the same picture (${frame}), the pack not usable by its voltage`);
    o.s.close();
  } finally { PlaySession.prototype.ad_value = was; }
  return { checks: t.checks, bad: t.bad, skipped: [] };
}

export async function chargerSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { STATE_WRITE } = await import('../src/lab/mec.mjs');
  const taken = (x, n) => x.frames().slice(n).filter((f) => f.cmd === '0x13').map((f) => f.data).join();
  const c = await open({ usb: 'cable', battery: '60' });
  const n0 = c.frames().length;
  c.step('usb:plug'); c.step('wait:1500');
  ok(taken(c, n0) === '' && c.count(WHITE, ...SIGN) > 100, `${MODEL}, control: a cable alone: no 0x13, the battery's sign stays`);
  c.s.close();
  const x = await open({ usb: 'charger', battery: '60:120' });
  const pct = () => x.s.player.session.battery_now();
  x.step('wait:2000');
  const before = pct(), battery = x.count(WHITE, ...SIGN);
  ok(before < 60 && before > 40, `${MODEL}: 120 percent a minute, 2 s and the start: ${before}`);
  const n = x.frames().length;
  const plug = x.step('usb:plug');
  ok(taken(x, n) === '02' && plug.usb?.power === 'supplies the camera', `${MODEL}: at the plug the main CPU takes the supply (0x13 {2}): ${taken(x, n)}, ${JSON.stringify(plug.usb)}`);
  x.step('wait:500');
  const held = pct(), usb = x.count(WHITE, ...SIGN);
  x.step('wait:2000');
  ok(pct() === held, `${MODEL}: the pack holds its percent on the supply: ${held}, ${pct()}`);
  ok(usb > 20 && usb !== battery && x.count(WHITE, ...PERCENT) === 0, `${MODEL}: the USB sign in the battery's place: ${usb} pixels, the battery's ${battery}`);
  ok(x.s.player.stand_ins_in_use().includes('S-USBCHARGER'), `${MODEL}: S-USBCHARGER reported`);
  x.step('power:off');
  ok(x.s.player.phase !== 'off', `${MODEL}: the lever's off with the cable in leaves the camera on (item 8130 0xa55a)`);
  x.s.input({ type: 'control', op: 'power', value: 1 });
  x.step('usb:unplug'); x.step('wait:2000');
  ok(pct() < held && x.count(WHITE, ...PERCENT) > 40, `${MODEL}: unplugged, the battery's sign is back and the pack drains: ${pct()}, ${x.count(WHITE, ...SIGN)} pixels`);
  const again = x.step('usb:plug'), dev = x.lab().scpu_dev;
  ok(again.usb?.power === 'supplies the camera' && dev.supply, `${MODEL}: a second plug supplies it again: ${JSON.stringify(again.usb)}`);
  x.step('wait:500');
  x.lab().call(STATE_WRITE, { d0: 8130, d1: 0, a1: 0, a0: 0 }, null, null, 200000);
  x.step('power:off');
  ok(x.s.player.phase === 'off' && dev.power === 'bkground' && dev.charging && !dev.supply, `${MODEL}: with another value in item 8130 it switches off and charges: ${x.s.player.phase}, ${dev.power}, charging ${dev.charging}`);
  x.s.close();
  // the pack runs empty on the supply, and the cable is pulled out on the warning's screen
  const e = await open({ usb: 'charger', battery: '50' });
  for (const tok of ['usb:plug', 'wait:1500', 'battery:0', 'wait:4000']) e.step(tok);
  const warned = e.lab().state(), out = e.s.step('usb:unplug');
  ok(warned === 0x0105 && out.ok, `${MODEL}: the unplug on the empty battery's warning (GUI 0x${warned.toString(16)}): ${out.error ?? 'ok'}`);
  for (let k = 0; out.ok && k < 15 && e.s.player.phase !== 'off'; k++) e.step('wait:1000');
  ok(e.s.player.phase === 'off' && e.s.player.own_off?.reason === 'NOBATTERY', `${MODEL}: and the camera then switches itself off: ${e.s.player.phase}, ${JSON.stringify(e.s.player.own_off)}`);
  e.s.close();
  return { checks: t.checks, bad: t.bad, skipped: [] };
}

export async function refusalSession() {
  const t = tester(), { ok } = t;
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const { openSession } = await import('../host/session.mjs');
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const runs = !!MODEL_INFO.power_native;
  // the refusal's text, or null: openSession's (OPENED where it started) and the Player's
  const opened = async (o) => { try { (await openSession({ model: MODEL, nvram: 'off', out: null, ...o, say: () => {} })).close(); return 'OPENED'; } catch (e) { return e.message; } };
  const made = (battery, args = {}, env = {}) => { try { new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', out: '<out>', no_wait_on_error: true, ...args }, { rom: loadImage(), battery, ...env }).new_session(); return null; } catch (e) { return e.message; } };
  if (!runs) {
    for (const v of ['0', '3:60', '100', 'silent', 'empty']) {
      const a = await opened({ battery: v }), b = made(v);
      ok([a, b].every((x) => x?.startsWith(`--battery ${v}: ${MODEL}'s power manager does not run`)), `${MODEL}: --battery ${v}: ${a} / ${b}`);
    }
  } else {
    for (const camapp of ['1', '2']) {
      const a = await opened({ battery: '60', camapp }), b = made('60', { camapp });
      ok([a, b].every((x) => /^--battery 60: a percent needs control camapp 3/.test(x ?? '')), `${MODEL}: --battery 60 --camapp ${camapp}: ${a} / ${b}`);
      ok(made('silent', { camapp }) === null, `${MODEL}, control: silent is taken under --camapp ${camapp}, for the start's check`);
    }
    const b = made('60', {}, { power_later: 'off' });
    ok(/^--battery 60: .*OM_POWER_LATER=off/.test(b ?? ''), `${MODEL}: with OM_POWER_LATER=off: ${b}`);
    ok(made('60') === null, `${MODEL}, control: --battery 60 is taken: ${made('60')}`);
  }
  ok(made(null) === null, `${MODEL}, control: no --battery, no refusal: ${made(null)}`);
  return { checks: t.checks, bad: t.bad, skipped: [] };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const parts = [['units', batteryUnits], ...(process.argv.includes('--units') ? [] : [['the refusals', refusalSession], ...(process.env.OM_EMU_MODEL === 'E144' ? [] : [['the battery', batterySession], ['the pack\'s temperature', packSession], ['the charger', chargerSession]])])];
  let bad = 0;
  for (const [name, fn] of parts) {
    const r = await fn();
    console.log(`the battery and the USB power, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((l) => console.log('  ', l));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
