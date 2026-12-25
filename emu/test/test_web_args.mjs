// Firmware-free unit tests for browser player URL/session option parsing (web/args.mjs) and session info formatting
// (web/ui.mjs formatSessionText):
//   - defaults for cpu2 ('auto'), camapp ('1'), play_native ('auto')
//   - valid values for cpu2 (auto|stand-in|native), camapp (1|2|3), play_native (auto|on|off) matching host/playcli.mjs
//   - rejection (ValueError) of invalid values (empty string, out-of-range, wrong type, unknown text)
//   - session text includes cpu2 / camapp / play_native when non-default and omits them when default
//   - irq (play's --irq): any by default, tb on request, the same choices and default as host/playcli.mjs, in the
//     session text only when tb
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
  for (const v of ['auto', 'stand-in', 'native']) {
    const a = playerArgs({ cpu2: v });
    ok(a.cpu2 === v, `cpu2=${v}: got ${JSON.stringify(a.cpu2)}`);
  }
  for (const v of ['auto', '1', '2', '3']) {
    const a = playerArgs({ camapp: v });
    ok(a.camapp === v, `camapp=${v}: got ${JSON.stringify(a.camapp)}`);
  }
  for (const v of ['auto', 'on', 'off']) {
    const a = playerArgs({ play_native: v });
    ok(a.play_native === v, `play_native=${v}: got ${JSON.stringify(a.play_native)}`);
  }

  for (const v of ['cable', 'host']) {
    const a = playerArgs({ usb: v });
    ok(a.usb === v && playerArgs({}).usb === 'cable', `usb=${v}: got ${JSON.stringify(a.usb)}`);
  }

  // Combined valid options alongside existing options
  {
    const a = playerArgs({ cpu2: 'native', camapp: '3', play_native: 'on', hdmi: 'on', creative_dial: '2' });
    ok(a.cpu2 === 'native' && a.camapp === '3' && a.play_native === 'on' && a.hdmi === 'on' && a.creative_dial === 2,
      `combined options: ${JSON.stringify({ cpu2: a.cpu2, camapp: a.camapp, play_native: a.play_native, hdmi: a.hdmi, creative_dial: a.creative_dial })}`);
  }

  // 3. Invalid values are rejected with ValueError
  for (const [k, badVals] of [
    ['cpu2', ['', 'on', 'off', 'standin', 'AUTO', 0, null, true]],
    ['camapp', ['', '0', '4', 'native', '1a', 1, 2, null, false]],
    ['play_native', ['', '1', '0', 'true', 'false', 'native', 'ON', 1, null, true]],
    ['usb', ['', 'on', 'off', 'HOST', 1, null, true]],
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
