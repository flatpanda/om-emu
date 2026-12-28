// No test may depend on what the park looks like (S-SCENE's start scene, the preset static, whose sky the presets
// moving and race share): it may be drawn anew at any time. A test that needs a known picture names a fixed one: the presets
// chart, grey and window, or a scene of testscene.mjs; so does one that needs what stands at an AF point, or
// how far away.
//   parkUnits (pure)  the units of the scene and of its subjects pass with other drawings in the park's place
//                     (testscene.mjs swapPark), which change its frame and its light (the control), and the park is
//                     whole again after them; and no test names the preset static, but test_scene.mjs, which compares
//                     two renderers' frames of it, and test_park.mjs, whose subject is the park
// The sessions have no gate of their own: run one with NODE_OPTIONS="--import $PWD/emu/test/otherpark.mjs".
//   node emu/test/test_parkfree.mjs
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as SC from '../src/lab/scene.mjs';
import { otherPark } from './testscene.mjs';
import { sceneUnits, renderUnits } from './test_scene.mjs';
import { subjectUnits } from './test_subject.mjs';

const OWN = new Set(['test_scene.mjs', 'test_park.mjs', 'test_parkfree.mjs']), NAMED = /preset\\?['"`]?\s*[=:]\s*\\?['"`]?static\b/;

export function parkUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const park = SC.defaultScene();
  const look = () => [SC.renderFrame(park, 162, 108, 1, 3, 1)[2].map((r) => Buffer.from(r).toString('hex')).join(''),
    String(SC.sceneLight(park, 1, 0.75, { cols: 6, rows: 6, field: [1, 1], spot: [0.1, 0.1] }).cells)];
  const own = look(), other = otherPark(look), after = look();
  ok(own.every((v, i) => v !== other[i]), `the control: the other park has another frame and light: ${own.map((v, i) => v !== other[i])}`);
  ok(otherPark(() => SC.focusAt(park)) === Math.min(...park.layers.map((l) => l.depth_m)), 'the control: the other park has its nearest layer at the start\'s AF point');
  ok(own.every((v, i) => v === after[i]), `the park is itself again: ${own.map((v, i) => v === after[i])}`);
  for (const [name, units] of [['test_scene.mjs, sceneUnits', sceneUnits], ['test_scene.mjs, renderUnits', renderUnits], ['test_subject.mjs, subjectUnits', subjectUnits]]) {
    const r = otherPark(units);
    ok(r.checks > 0 && !r.bad.length, `${name}, with another park: ${r.bad.length} of ${r.checks} fail: ${r.bad.slice(0, 3).join('; ').slice(0, 600)}`);
  }
  const dir = fileURLToPath(new URL('.', import.meta.url));
  const names = fs.readdirSync(dir).filter((f) => /\.mjs$/.test(f) && !OWN.has(f) && NAMED.test(fs.readFileSync(dir + f, 'utf8')));
  ok(!names.length, `tests that name the park (preset static), for which a fixed scene is there: ${names.join(', ')}`);
  ok(["preset: 'static'", 'scene:preset=static', '{"preset":"static"}', '{\\"preset\\":\\"static\\"}', "preset = 'static'"].every((x) => NAMED.test(x)) && !["preset: 'chart'", 'the preset static to moving'].some((x) => NAMED.test(x)), 'the control: every form of the name is seen');
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = parkUnits();
  console.log(`no test depends on the park: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
