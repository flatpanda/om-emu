// A touch's place, from the page to the panel (web/ui.mjs panelPixel, src/fw/modeldoc.mjs panel, src/lab/play.mjs touch):
//   touchPixelUnits    (firmware-free) the page gives a pointer's place in the pixels of the body's own monitor, at any size
//                      of the canvas: the middle and the corners on 900 x 600 and on 720 x 480 (E144, where the page sent
//                      E143's pixels until 2026-12-24, a tap at 40, 333 as 50, 416), whole pixels, a drag past the edge
//                      held at the edge; the model document names each body's panel as src/fw/models.mjs has it
//   touchPixelSession  (firmware, E143) a touch off the panel, below 0 or between pixels, given to the session as an input
//                      (host/session.mjs input, which no token check goes before), is refused with the panel's range, down,
//                      move and up alike: no sample, no gesture. The controls: the last pixel, 899,599, is taken and HFW
//                      has its press there, and so is a tap after the refused ones
//   node emu/test/test_touchpixel.mjs [--units]
import { panelPixel } from '../web/ui.mjs';
import { modelDoc } from '../src/fw/modeldoc.mjs';
import { MODELS } from '../src/fw/models.mjs';

const J = JSON.stringify;
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

export function touchPixelUnits() {
  const t = tester(), { ok } = t;
  for (const [model, icon] of [['E143', [35, 465]], ['E144', [40, 333]]]) {
    const panel = modelDoc(model).panel, [w, h] = panel ?? [];
    for (const [cw, ch] of [[900, 600], [390, 260], [1200, 800]]) {
      const r = { left: 17, top: 5, width: cw, height: ch }, at = (fx, fy) => panelPixel(r, { clientX: r.left + fx * cw, clientY: r.top + fy * ch }, panel);
      const got = [at(0, 0), at(0.5, 0.5), at(1, 1), at(-0.4, 1.7), at((icon[0] + 0.1) / w, (icon[1] - 0.1) / h)];
      const want = [[0, 0], [w / 2, h / 2], [w - 1, h - 1], [0, h - 1], icon].map(([x, y]) => ({ x, y }));
      ok(J(got) === J(want), `${model}, a canvas of ${cw} x ${ch}: ${J(got)}, want ${J(want)}`);
    }
  }
  const docs = Object.keys(MODELS).filter((m) => J(modelDoc(m).panel) !== J(MODELS[m].panels?.tft ?? null));
  ok(!docs.length && J(modelDoc('E144').panel) === '[720,480]' && J(modelDoc('E143').panel) === '[900,600]', `the model document's panel is the body's: not so on ${J(docs)}`);
  return t;
}

export async function touchPixelSession() {
  const t = tester(), { ok } = t;
  const { openSession } = await import('../host/session.mjs');
  const s = await openSession({ model: 'E143', nvram: 'off', say: () => {} });
  try {
    for (const x of ['wait:1500', 's1', 'wait:500']) s.step(x);
    const lab = s.player.session.lab, sent = (action, x, y) => { const n = lab.gestures.length, was = lab.tp_touch; s.input({ type: 'touch', action, x, y }); return { error: s.player.input_error, sample: lab.tp_touch === was ? null : [lab.tp_touch.x, lab.tp_touch.y], gestures: lab.gestures.slice(n).map((g) => [g.name, g.x, g.y]) }; };
    for (const action of ['down', 'move', 'up']) {
      for (const [x, y, re] of [[5000, 5000, /5000,5000 is off E143's panel \(0\.\.899, 0\.\.599\)$/], [900, 10, /900,10 is off/], [10, 600, /10,600 is off/], [-1, 10, /-1,10 is off/], [10, -1, /10,-1 is off/], [10.5, 10, /touch x: 10\.5 is not an integer$/]]) {
        const r = sent(action, x, y);
        ok(re.test(r.error ?? '') && r.sample === null && !r.gestures.length, `${action} at ${x},${y} is refused: ${J(r)}`);
      }
    }
    const edge = sent('down', 899, 599), up = sent('up', 899, 599);
    ok(edge.error === null && J(edge.sample) === '[899,599]' && up.error === null && J([...edge.gestures, ...up.gestures][0]) === '["PRESS",899,599]', `the last pixel is taken: ${J([edge, up])}`);
    s.step('wait:1000');
    const tap = s.step('touch:300,200');
    ok(tap.ok && tap.gestures?.[0]?.name === 'PRESS' && tap.gestures[0].x === 300, `a tap after them: ${J(tap.gestures)} ${tap.error ?? ''}`);
  } catch (e) { ok(false, `the session stopped: ${String(e?.message ?? e).slice(0, 400)}`); } finally { s.close(); }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = touchPixelUnits(), s = process.argv.includes('--units') ? tester() : await touchPixelSession();
  console.log(`a touch's pixel: units ${u.checks - u.bad.length}/${u.checks}; in play (E143) ${s.checks - s.bad.length}/${s.checks}`);
  [...u.bad, ...s.bad].forEach((x) => console.log('  ', x));
  process.exit(u.bad.length + s.bad.length ? 1 : 0);
}
