// The settings text (src/debug/settext.mjs H-SETTEXT; docs/hle-gaps/4.7.md 4.7.67): the camera's settings saved as text
// and given back by the firmware's own code, through bin/session.mjs's tokens settings-save: and settings-load:
//   settextUnits    (no firmware) a text's sections and lines (src/fw/settext.mjs), what is refused before the camera's
//                   reader sees it, and what is said of another model's or version's
//   settextRule     (E143, E146, E147, E134, E139, E144, E148; OM_EMU_MODEL) the rule settingsText (facts.mjs) at the disassembly's places;
//                   refused without the request function, with two of them and with another names' load before a call
//   settextSession  (the same bodies) every section saved from a blank camera, then with a setting changed at P and in
//                   C1; that text restored in another blank camera, which then saves the same setting lines, reads both
//                   values and keeps them over the lever's off (S-NVRAM); a name the camera does not have named in its
//                   error text, the line beside it taken; the text with another model in its heads taken the same,
//                   with one line that says so; the refusals of a section, a text, a debug stop and the
//                   native NAND controller
//   node emu/test/test_setbackup.mjs [units|rule|session]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MODELS } from '../src/fw/models.mjs';
import { TEXT_KINDS, textLines, textSections, textRefusal, textCameras, otherCamera } from '../src/fw/settext.mjs';
import { partNamed } from './testrun.mjs';

const hx = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0'), J = JSON.stringify;
const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); }, get checks() { return checks; } }; };
const thrown = (f) => { try { f(); } catch (e) { return e.message; } return null; };
const MARK = 269, HOLD = 1, LIMIT = 200000000;
// Each body's addresses (D, its disassembly) and sections; banks: C1's; hold: C1's Save Settings; sections: what its
// writer calls them, in the order of all
const MY = [1, 2, 3, 4].flatMap((n) => [`Myset${n}`, `DialMyset${n}`]);
// titles: whether its custom modes have a title (a line 5). hold null: E134 has no Save Settings, so its C1
// is changed in the text
export const BODIES = {
  E143: { names: 0x503F8C56, backup: 0x503F8CEF, restore: 0x503F8F15, words: [0xA320C848, 0xA320C84C, 0xA320C868], buffer: 0xA5530000, errors: 0xB58AD780, request: 0x51896CCF, banks: [1, 5], hold: 1852, sections: ['Current', ...MY] },
  E146: { names: 0x503F4E1D, backup: 0x503F4EB6, restore: 0x503F50DC, words: [0xA32108AC, 0xA32108B0, 0xA32108CC], buffer: 0xA542B680, errors: 0xB4E53300, banks: [1, 5], hold: 1852, sections: ['Current', ...MY] },
  E147: { names: 0x50402BC9, backup: 0x50402C62, restore: 0x50402E88, words: [0xA320FF00, 0xA320FF04, 0xA320FF20], buffer: 0xA5525600, errors: 0xB5981700, banks: [1], hold: 1880,
    titles: true, sections: ['Current', ...[1, 2, 3, 4, 5].map((n) => `Myset${n}`), ...[1, 2, 3, 4, 5].map((n) => `MovieMyset${n}`)] },
  E134: { names: 0x502F4854, backup: 0x502F48ED, restore: 0x502F4B13, words: [0x6258DFB8, 0x6258DFBC, 0x6258DFD8], buffer: 0xB0000000, errors: 0xAE4CF740, banks: [1, 5], hold: null,
    sections: ['Current', ...MY] },
  E139: { names: 0x502D834C, backup: 0x502D83E5, restore: 0x502D860B, words: [0xA2636BA0, 0xA2636BA4, 0xA2636BC0], buffer: 0xB0000000, errors: 0xAE4CF740, banks: [1, 5], hold: 'MODE_AUTO_SET_MYSET1',
    sections: ['Current', ...MY] },
  E144: { names: 0x502DACD6, backup: 0x502DAD6F, restore: 0x502DAF95, words: [0xA25F6A64, 0xA25F6A68, 0xA25F6A84], buffer: 0xB0000000, errors: 0xAE687B40, banks: [1, 5], hold: 'MODE_AUTO_SET_MYSET1',
    sections: ['Current', ...MY] },
  E148: { names: 0x502DE5E0, backup: 0x502DE679, restore: 0x502DE89F, words: [0xA2645020, 0xA2645024, 0xA2645040], buffer: 0xB0000000, errors: 0xAE54A740, banks: [1, 5], hold: 'MODE_AUTO_SET_MYSET1',
    sections: ['Current', ...MY], titles: true },
};

export function settextUnits() {
  const t = tester(), { ok } = t;
  const text = '1,CAM,1000,0001,Current,current\r\n4,\r\n2,A,1\r\n2,B,C\r\n3\r\n1,CAM,1000,0001,Myset1,current\r\n2,A,2\r\n3\r\n';
  ok(J(textSections(text)) === '[{"name":"Current","settings":2},{"name":"Myset1","settings":1}]' && textLines(text).length === 8, `the sections of a text: ${J(textSections(text))}`);
  ok(J(textSections('2,A,1\r\n')) === '[]', 'a setting line before any head is in no section');
  const names = ['Current', 'Myset1'], head = '1,CAM,1000,0001,Current,current\r\n';
  ok(textRefusal(text, names) === null && textRefusal(`${head}2,A,${'x'.repeat(250)}\r\n`, names) === null && textRefusal(`${head}5,T\r\n`, names, true) === null, 'a text the reader can take');
  for (const [bad, re] of [['', /empty/], [text.replaceAll('\r', ''), /CR LF/], [text.slice(0, -2), /CR LF/], [text.replace('\r\n', '\r'), /CR LF/], [`3\r\n2,A,${'x'.repeat(251)}\r\n`, /line 2 is over 256/], ['2,A,\u4e00\r\n', /past 0xff/],
    // the lines the reader ends at
    ['2,A,1\r\n', /line 1 .*before a section's head/], [`${head}3\r\n2,A,1\r\n`, /line 3 .*before a section's head/], [`${head}\r\n2,A,1\r\n`, /line 2 \(""\)/], [`${head}5,T\r\n`, /line 2 .*none of the text's lines/],
    [head.replace('Current', 'Myset2'), /no section "Myset2"/], [head.replace(',current', ''), /line 1 .*head is/], [head.replace(',current', ',now'), /line 1 .*head is/]]) {
    ok(re.test(textRefusal(bad, names) ?? ''), `refused: ${J(bad.slice(0, 40))}: ${textRefusal(bad, names)}`);
  }
  // another model or version is said, once; the same camera with another serial number is not
  ok(J(textCameras(text)) === '["CAM 1000"]' && otherCamera(text, text.replaceAll('0001', '0002')) === null && otherCamera('4,\r\n', text) === null, `the camera of a text: ${J(textCameras(text))}`);
  for (const [other, what] of [[text.replaceAll('CAM', 'CAN'), 'CAN 1000'], [text.replaceAll('1000', '1001'), 'CAM 1001'], [text.replace('CAM,1000,0001,Myset1', 'CAN,1002,0001,Myset1'), 'CAN 1002']]) {
    const said = otherCamera(other, text) ?? '';
    ok(said.startsWith(`the text is of ${what}, this camera is CAM 1000: loaded`), `another camera's text: ${said}`);
  }
  ok(new Set(Object.values(TEXT_KINDS)).size === 11 && Object.values(TEXT_KINDS).every((k) => (k & (k - 1)) === 0), 'each section a bit of its own');
  return t;
}

export async function settextRule() {
  const t = tester(), { ok } = t, { MODEL: M } = await import('../src/fw/model.mjs'), { settingsText } = await import('../src/fw/facts.mjs'), { loadImage } = await import('../checks/lib/env.mjs');
  const img = loadImage(), f = settingsText(img), want = BODIES[M];
  ok(J([f.names, f.backup, f.restore, [f.kind, f.mode, f.order], f.buffer[0], f.errors]) === J([want.names, want.backup, want.restore, want.words, want.buffer, [want.errors, 102400]]),
    `${M}: names ${hx(f.names)}, backup ${hx(f.backup)}, restore ${hx(f.restore)}, words ${[f.kind, f.mode, f.order].map(hx)}, buffer ${f.buffer.map(hx)}, errors ${f.errors.map(hx)}`);
  const has = Object.values(TEXT_KINDS).filter((k) => f.kinds.includes(k)).length;
  ok(f.kinds.length === (M === 'E147' ? 11 : 5) && has === f.kinds.length, `${M}: its kinds ${f.kinds.map(hx)}`);
  ok(J([...f.sections].sort()) === J([...want.sections].sort()), `${M}: the sections its reader knows: ${f.sections}`);
  ok(f.titles === !!want.titles, `${M}: its reader takes a title line: ${f.titles}`);
  // the buffer is memory of the lab's: inside the DRAM, or from the start of the board's own range for it, which the bus
  // takes between the DRAM and its window alone
  const { BOARD, boardKnows } = await import('../src/fw/board.mjs'), { busRanges } = await import('../src/dev/bus.mjs'), end = 0xA0000000 + BOARD.dram_size, own = boardKnows('text_buffer') ? BOARD.text_buffer : null;
  ok(own ? f.buffer[0] >= end && own[0] === f.buffer[0] && own[1] <= f.buffer[0] + f.buffer[1] : f.buffer[0] + f.buffer[1] <= end, `${M}: the buffer ${hx(f.buffer[0])} is the lab's: DRAM to ${hx(end)}, its own range ${own?.map(hx)}`);
  if (own) ok(busRanges(BOARD.dram_size, { text_buffer: own }).some(([lo, hi]) => lo === own[0] && hi === own[1]) && [[end - 0x1000, end + 0x1000], [own[0], 0xB8001000], [own[0] + 4, own[1]]].every((x) => /settings text buffer .* is not/.test(thrown(() => busRanges(BOARD.dram_size, { text_buffer: x })) ?? '')), `${M}, control: a range over the DRAM, into the window or of no whole pages refused`);
  if (M !== 'E143') return t;
  const o = want.request - 0x50000000, patched = (g) => { const c = Uint8Array.from(img); g(c); return thrown(() => settingsText(c)); };
  // the form starts within the request function's first case: its `mov BUFFER,d0` found from the function's place
  let at = o - 64;
  while (at < o + 64 && !(img[at] === 0xfc && img[at + 1] === 0xcc && img[at + 6] === 0x62)) at++;
  // the backup's call of the names' load: `call d16` or `call d32`
  let load = want.backup - 0x50000000;
  const rel = (p) => (img[p] === 0xcd ? (img[p + 1] | img[p + 2] << 8) << 16 >> 16 : img[p] === 0xdd ? img[p + 1] | img[p + 2] << 8 | img[p + 3] << 16 | img[p + 4] << 24 : NaN);
  while (load < want.restore - 0x50000000 && load + rel(load) !== want.names - 0x50000000) load++;
  const none = patched((c) => { c[at + 6] ^= 1; }), two = patched((c) => { c.set(img.subarray(at, at + 87), 0x100); }), call = patched((c) => { c[load + 1] ^= 1; });
  ok(/no request function/.test(none ?? '') && /2 request functions/.test(two ?? '') && /by two functions/.test(call ?? ''), `controls: refused with no request function, two, another call before it: ${none} | ${two} | ${call}`);
  return t;
}

export async function settextSession() {
  const t = tester(), { ok } = t, { MODEL: M } = await import('../src/fw/model.mjs'), { openSession } = await import('../host/session.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'om-settext-')), body = BODIES[M], at = (f) => path.join(dir, f), all = Object.keys(TEXT_KINDS).filter((k) => M === 'E147' || !/^c5|^m/.test(k));
  const text = (f) => fs.readFileSync(at(f), 'latin1'), rows = (f) => textLines(text(f)).filter((l) => l.startsWith('2,')), limit = (s) => s.player.session.lab.sim.m.insnLimit();
  const said = [], open = (nvram) => openSession({ model: M, nvram, out: dir, goOn: true, say: (x) => said.push(x) });
  let s = null;
  const run = (...xs) => { let r; for (const x of xs) { r = s.step(x); ok(r.ok, `${M}: ${x}: ${r.error}`); } return r; };
  const refused = (x, re) => { let why = null; try { const r = s.step(x); why = r.ok ? null : r.error; } catch (e) { why = e.message; } ok(re.test(why ?? ''), `${M}: ${x} refused: ${why}`); };
  try {
    s = await open('off');
    run('wait:1000');
    ok(!s.step('expect:standin:H-SETTEXT').ok, `${M}: control: H-SETTEXT is not in use before a text is asked for`);
    const saved = run('settings-save:all=blank.txt').settings_text;
    ok(J(saved.sections.map((x) => x.name)) === J(body.sections) && saved.sections.every((x) => x.settings > 700) && saved.bytes === text('blank.txt').length, `${M}: the sections: ${J(saved)}`);
    ok(limit(s) === LIMIT, `${M}: the machine's instruction limit is back: ${limit(s)}`);
    run('expect:standin:H-SETTEXT', 'settings-save:one.txt', `settings-save:${all.join(',')}=list.txt`);
    ok(J(textSections(text('one.txt')).map((x) => x.name)) === '["Current"]' && text('blank.txt').startsWith(text('one.txt')) && text('list.txt') === text('blank.txt'), `${M}: settings-save:FILE is the current settings; the sections named one by one are all's`);
    // 269 changed at P, and in C1 with its Save Settings at Hold: at P again, bank 0 holds the camera's own
    const { mode_dial_positions: dials } = s.player.session.status(), dial = (re) => `switch:mode_dial=${dials.findIndex((p) => re.test(p.name))}`;
    run(`SET:${MARK}=3`, dial(/^(C1|MY_MODE1)$/), 'wait:1000', `SET:${MARK}=4`, 'settings-save:four.txt', ...(body.hold === null ? [] : [`SET:${body.hold}=${HOLD}`]), dial(/^P$/), 'wait:1000', 'settings-save:all=a.txt');
    if (body.hold === null) {
      const line = (f) => textLines(text(f)).find((l) => l.startsWith('2,MODE_ASPECT_RATIO,'));
      let sec = '';
      fs.writeFileSync(at('a.txt'), textLines(text('a.txt')).map((l) => { if (l.startsWith('1,')) sec = l.split(',')[4]; return /^(Dial)?Myset1$/.test(sec) && l.startsWith('2,MODE_ASPECT_RATIO,') ? line('four.txt') : l; }).concat('').join('\r\n'));
    }
    const word = (b) => s.step(`setting:${MARK}:bank=${b}`).setting?.value, blank = rows('blank.txt'), a = rows('a.txt'), moved = a.filter((l, i) => l !== blank[i]).map((l) => l.split(',')[1]);
    ok(word(body.banks[0]) === (body.hold === null ? 1 : 4) && a.length === blank.length && moved.filter((n) => n === 'MODE_ASPECT_RATIO').length === 1 + body.banks.length, `${M}: control: the changed camera's text is another: ${J(moved.slice(0, 12))} of ${moved.length}`);
    refused('settings-load:none.txt', /cannot read it/);
    fs.writeFileSync(at('lf.txt'), text('a.txt').replaceAll('\r', ''));
    refused('settings-load:lf.txt', /CR LF/);
    fs.writeFileSync(at('gap.txt'), text('a.txt').replace('\r\n3\r\n', '\r\n\r\n3\r\n'));
    refused('settings-load:gap.txt', /would stop reading at line \d+ \(""\)/);
    if (M !== 'E147') refused('settings-save:c5=x.txt', /"c5" is no section of/);
    s.close();
    // another blank camera takes it
    s = await open(at('settings.nvram'));
    run('wait:1000', `expect:setting:${MARK}!=3`, 'settings-save:all=b0.txt');
    ok(rows('b0.txt').join() === blank.join(), `${M}: control: a blank camera again, before the restore`);
    const back = run('settings-load:a.txt').settings_text;
    ok(back.result === 'done' && back.not_taken.length === 0 && limit(s) === LIMIT && back.other_camera === undefined && !said.some((x) => /the text is of/.test(x)), `${M}: the restore, with no word on the camera: ${J(back)}`);
    run('settings-save:all=b.txt', `expect:setting:${MARK}=3`);
    const b = rows('b.txt'), differ = b.filter((l, i) => l !== a[i]);
    ok(b.length === a.length && differ.length === 0, `${M}: the same setting lines again: ${b.length} of ${a.length}, ${differ.length} differ: ${differ.slice(0, 5)}`);
    ok(body.banks.every((k) => word(k) === 4), `${M}: C1's banks hold the restored value: ${body.banks.map(word)}`);
    // a name the camera does not have, in C1's section: its line named, the one after it taken
    const c1 = textLines(text('a.txt')), k = c1.findIndex((l) => l.includes(',Myset1,')), own = c1.findIndex((l, i) => i > k && l.startsWith('2,MODE_ASPECT_RATIO,')), was = textLines(text('blank.txt')).find((l, i) => i > k && l.startsWith('2,MODE_ASPECT_RATIO,'));
    fs.writeFileSync(at('wrong.txt'), [c1[k], '2,MODE_NO_SUCH,1', was, '3', ''].join('\r\n'));
    const wrong = run('settings-load:wrong.txt').settings_text;
    ok(own > k && c1[own] !== was && wrong.not_taken.length === 1 && /Myset1/.test(wrong.not_taken[0]) && /MODE_NO_SUCH/.test(wrong.not_taken[0]) && wrong.result !== 'done', `${M}: the wrong line in the camera's error text: ${J(wrong)}`);
    ok(word(body.banks[0]) === 1 && (body.banks.length === 1 || word(body.banks[1]) === 4), `${M}: the line after it taken, in that section's bank alone: ${body.banks.map(word)}`);
    // the text as another camera's: loaded the same, with one line that says so
    const [, model, version] = textLines(text('a.txt'))[0].split(',');
    fs.writeFileSync(at('other.txt'), text('a.txt').replaceAll(`1,${model},${version},`, '1,OM-0,1000,'));
    const other = run('settings-load:other.txt').settings_text, lines = said.filter((x) => /the text is of/.test(x));
    ok(other.result === 'done' && word(body.banks[0]) === 4 && lines.length === 1 && lines[0].includes(`the text is of OM-0 1000, this camera is ${model} ${version}: loaded`) && lines[0].endsWith(other.other_camera), `${M}: another camera's text: ${J(lines)}, ${J(other)}`);
    if (body.titles) {
      // a custom mode's title comes back
      ok(textLines(text('blank.txt')).filter((l) => l.startsWith('5,')).length === textSections(text('blank.txt')).filter((x) => /^(Movie)?Myset/.test(x.name)).length, `${M}: a title line in each custom mode's section`);
      fs.writeFileSync(at('title.txt'), text('a.txt').replace('\r\n5,\r\n', '\r\n5,HELLO\r\n'));
      run('settings-load:title.txt', 'settings-save:c1=t.txt');
      ok(textLines(text('t.txt'))[1] === '5,HELLO', `${M}: the title loaded: ${textLines(text('t.txt'))[1]}`);
    }
    run('settings-load:a.txt', 'power:off', 'restart', 'wait:1000', `expect:setting:${MARK}=3`);
    ok(body.banks.every((k2) => word(k2) === 4), `${M}: kept over the lever's off: ${body.banks.map(word)}`);
    // between ticks only
    const held = s.run([`break:${hx((await import('../src/lab/menu.mjs')).GETTER)}`, 'wait:200', 'settings-save:held.txt']), last = held.at(-1);
    ok(held.some((r) => r.stopped) && !last.ok && /at a debug stop only/.test(last.error) && !fs.existsSync(at('held.txt')), `${M}: refused at a debug stop: ${J(held).slice(0, 600)}`);
    if (MODELS[M].board.family !== 'E143') {
      s.close(); s = null;
      process.env.OM_NAND_CTL = 'native';
      s = await open('off');
      const why = s.records[0]?.error;
      ok(/NAND driver is not modelled/.test(why ?? ''), `${M}: control: the NAND controller refused by name: ${why}`);
    }
    if (M === 'E143') {
      s.close();
      process.env.OM_NAND_CTL = 'native';
      s = await open('off');
      run('wait:200');
      ok(!!s.player.session.nand_ctl, 'E143: the NAND controller is native');
      refused('settings-save:native.txt', /not with the NAND flash controller native/);
    }
  } catch (e) {
    t.bad.push(`${M}: ${e.stack?.slice(0, 900)}`);
  } finally { delete process.env.OM_NAND_CTL; s?.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv[2] ?? 'all', model = process.env.OM_EMU_MODEL || 'E143';
  partNamed(which, ['all', 'units', 'rule', 'session']);
  let failed = 0;
  for (const [name, fn] of [['units', settextUnits], ['rule', settextRule], ['session', settextSession]]) {
    if (which !== 'all' && which !== name) continue;
    const r = await fn();
    console.log(`the settings text, ${model} ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
