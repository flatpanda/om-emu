// Firmware-free unit tests for browser player URL/session option parsing (web/args.mjs) and session info formatting
// (web/ui.mjs formatSessionText):
//   - defaults for cpu2, camapp and play_native ('auto')
//   - valid values for cpu2 (auto|stand-in|native), camapp (auto|1|2|3), play_native (auto|on|off)
//   - these choices and defaults are those of the options in host/playcli.mjs and bin/session.mjs
//   - rejection (ValueError) of invalid values (empty string, out-of-range, wrong type, unknown text)
//   - session text includes cpu2 / camapp / play_native when non-default and omits them when default
//   - irq (play's --irq): any, the default and the only choice, as in host/playcli.mjs; the session text names none
//   node emu/test/test_web_args.mjs
import fs from 'node:fs';
import { playerArgs } from '../web/args.mjs';
import { formatSessionText } from '../web/ui.mjs';
import { ValueError } from '../src/lab/errors.mjs';

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const thrown = (f) => { try { f(); return null; } catch (e) { return e; } };

export function webArgsUnits() {
  const t = tester(), { ok } = t;

  // 1. Defaults when omitted
  for (const [label, q] of [['no arg', undefined], ['empty object', {}], ['null', null]]) {
    const a = playerArgs(q);
    ok(a.cpu2 === 'auto' && a.camapp === 'auto' && a.play_native === 'auto',
      `defaults (${label}): cpu2=${JSON.stringify(a.cpu2)}, camapp=${JSON.stringify(a.camapp)}, play_native=${JSON.stringify(a.play_native)}`);
  }

  // 2. Valid choices for cpu2, camapp, play_native
  const cli = ['../host/playcli.mjs', '../bin/session.mjs'].map((f) => [f.slice(3), fs.readFileSync(new URL(f, import.meta.url), 'utf8')]);
  for (const [key, opt, choices] of [['cpu2', '--cpu2', ['auto', 'stand-in', 'native']], ['camapp', '--camapp', ['auto', '1', '2', '3']], ['play_native', '--play-native', ['auto', 'on', 'off']]]) {
    for (const v of choices) ok(playerArgs({ [key]: v })[key] === v, `${key}=${v}: got ${JSON.stringify(playerArgs({ [key]: v })[key])}`);
    for (const [f, src] of cli) {
      const m = new RegExp(`\\{ opt: '${opt}', type: 'str', choices: \\[([^\\]]*)\\], default: '([^']*)' \\}`).exec(src), theirs = m?.[1].split(',').map((x) => x.trim().slice(1, -1));
      ok(JSON.stringify(theirs) === JSON.stringify(choices) && m[2] === playerArgs({})[key], `${f}'s ${opt}: choices ${theirs}, default ${m?.[2]}; the page's ${choices}, ${playerArgs({})[key]}`);
    }
  }

  for (const [k, off, on] of [['lv_frames', 'auto', 'on'], ['wifi', 'stand-in', 'native'], ['loader', 'stand-in', 'native']]) {
    ok(playerArgs({})[k] === off && playerArgs({ [k]: off })[k] === off && playerArgs({ [k]: on })[k] === on, `${k}: ${off} by default, ${on} asked for`);
  }
  // what subject detection finds: no default here, the Worker chooses (test_subjweb.mjs)
  ok(!('dml' in playerArgs({})) && ['auto', 'net', 'scene'].every((v) => playerArgs({ dml: v }).dml === v), 'dml: auto, net and scene, absent when the page does not say');
  for (const v of ['cable', 'host', 'charger']) {
    const a = playerArgs({ usb: v });
    ok(a.usb === v && playerArgs({}).usb === 'cable', `usb=${v}: got ${JSON.stringify(a.usb)}`);
  }

  // Combined valid options alongside existing options
  {
    const a = playerArgs({ cpu2: 'native', camapp: '3', play_native: 'on', hdmi: 'on', creative_dial: '2' });
    ok(a.cpu2 === 'native' && a.camapp === '3' && a.play_native === 'on' && a.hdmi === 'on' && a.creative_dial === 2,
      `combined options: ${JSON.stringify({ cpu2: a.cpu2, camapp: a.camapp, play_native: a.play_native, hdmi: a.hdmi, creative_dial: a.creative_dial })}`);
  }

  // the lens and what is kept are the Worker's own (env), checked here and not among the lab's options
  {
    const a = playerArgs({ lens: 'stand-in', nvram: true, card: true, debug_api: true, no_bgdraw: false });
    ok(playerArgs({ lens: 'native' }) && !['lens', 'nvram', 'card'].some((k) => k in a) && a.debug_api === true && a.no_bgdraw === false, `lens, nvram, card and the flags: ${JSON.stringify(a)}`);
  }

  // 3. Invalid values are rejected with ValueError
  for (const [k, badVals] of [
    ['cpu2', ['', 'on', 'off', 'standin', 'AUTO', 0, null, true]],
    ['camapp', ['', '0', '4', 'native', '1a', 1, 2, null, false]],
    ['play_native', ['', '1', '0', 'true', 'false', 'native', 'ON', 1, null, true]],
    ['usb', ['', 'on', 'off', 'HOST', 'storage', 1, null, true]],
    ['lv_frames', ['', 'native', true]], ['wifi', ['', 'on', true]], ['loader', ['', 'on', true]],
    ['lens', ['', 'standin', 'stand_in', 'off', 'NATIVE', 1, null, true]],
    ['nvram', ['', 'off', 'on', '1', 1, null]],          // (the page gives true for 1 and leaves 0 out: web/index.html)
    ['card', ['', 'off', 'on', '1', 1, null]],
    ['debug_api', ['', 'on', 'yes', 1, null]],
    ['no_bgdraw', ['', 'on', 'yes', 1, null]],
  ]) {
    for (const v of badVals) {
      const e = thrown(() => playerArgs({ [k]: v }));
      ok(e instanceof ValueError && e.message.includes(k),
        `${k}=${JSON.stringify(v)} refused with ValueError: ${e ? `${e.name}: ${e.message}` : 'accepted'}`);
    }
  }

  // 4. formatSessionText reflects non-default cpu2 / camapp / play_native and omits defaults
  const base = { host: 'browser', lens: 'native', nvram: null, card: null, card_size: null, hdmi: 'off', rotate: 'on' };
  const defText = formatSessionText({ ...base, cpu2: 'auto', camapp: 'auto', play_native: 'auto' }, {}, 'HOW');
  ok(!defText.includes('cpu2') && !defText.includes('camapp') && !defText.includes('play_native'),
    `default sessionText omits cpu2/camapp/play_native: ${defText}`);
  const undefText = formatSessionText(base, {}, 'HOW');
  ok(undefText === defText, `sessionText with absent cpu2/camapp/play_native matches default`);
  const customText = formatSessionText({ ...base, cpu2: 'stand-in', camapp: '3', play_native: 'on' }, {}, 'HOW');
  ok(customText.includes('cpu2 stand-in') && customText.includes('camapp 3') && customText.includes('play_native on'),
    `non-default sessionText includes cpu2/camapp/play_native: ${customText}`);

  // and what more the session was started with (the start options of 2026-12-28)
  const more = { usb: ['charger', 'a charger'], battery: ['60:5', 'the battery at 60 % at the start, 5 % less a minute'], lv_frames: ['on', '--lv-frames on'], wifi: ['native', '--wifi native'], loader: ['native', '--loader native'], dml: ['auto', '--dml auto'], c3d: ['model', '--c3d model'] };
  for (const [k, [v, words]] of Object.entries(more)) ok(formatSessionText({ ...base, [k]: v }, {}, 'HOW').includes(words) && !defText.includes(words), `sessionText with ${k} ${v}: ${formatSessionText({ ...base, [k]: v }, {}, 'HOW')}`);

  // 5. irq: any, the default and the only choice (tb, the TB-layout look model, removed 2026-12-14), refused
  // otherwise; its choices and default those of play's --irq
  {
    ok(playerArgs({}).irq === 'any' && playerArgs({ irq: 'any' }).irq === 'any', `irq default and choice: ${JSON.stringify(playerArgs({}).irq)}`);
    for (const v of ['tb', '', 'TB', 'idle', 1, null]) {
      const e = thrown(() => playerArgs({ irq: v }));
      ok(e instanceof ValueError && e.message.includes('irq'), `irq=${JSON.stringify(v)} refused with ValueError: ${e ? e.message : 'accepted'}`);
    }
    for (const f of ['../host/playcli.mjs', '../bin/session.mjs']) {
      const src = fs.readFileSync(new URL(f, import.meta.url), 'utf8');
      ok(/\{ opt: '--irq', type: 'str', choices: \['any'\], default: 'any' \}/.test(src), `${f}'s --irq: choice any and default any, as web/args.mjs`);
    }
    ok(!formatSessionText({ ...base, irq: 'any' }, {}, 'HOW').includes('irq'), 'sessionText names no irq');
  }

  // 6. time (play's --time): lab or machine, refused otherwise; the default that of play's and session's --time
  {
    const defaults = ['../host/playcli.mjs', '../bin/session.mjs'].map((f) => {
      const m = /\{ opt: '--time', type: 'str', choices: \['lab', 'machine'\], default: '(lab|machine)' \}/.exec(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
      return m ? m[1] : null;
    });
    ok(defaults[0] !== null && defaults.every((d) => d === playerArgs({}).time), `time default: web ${playerArgs({}).time}, playcli and session ${JSON.stringify(defaults)}`);
    ok(playerArgs({ time: 'machine' }).time === 'machine' && playerArgs({ time: 'lab' }).time === 'lab', 'time choices lab and machine');
    for (const v of ['', 'Machine', 'wall', 1, null]) {
      const e = thrown(() => playerArgs({ time: v }));
      ok(e instanceof ValueError && e.message.includes('time'), `time=${JSON.stringify(v)} refused with ValueError: ${e ? e.message : 'accepted'}`);
    }
    ok(!formatSessionText({ ...base, time: 'machine' }, {}, 'HOW').includes('time ') && formatSessionText({ ...base, time: 'lab' }, {}, 'HOW').includes('time lab'),
      'sessionText names time lab only (machine the default since 2026-12-03)');
  }

  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = webArgsUnits();
  console.log(`web args units: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
