// The race of S-SCENE (scene.mjs PRESETS.race): two motorcycles with their riders and the track they are on, drawn by rule
// (scenedraw.mjs), before the park's landscape. Harness's own, no firmware evidence.
//
//   racer    8 m    the near one: red and white, number 27
//   chaser   14 m   the far one: blue and yellow, number 58
//   track    12 m   the ground under both, from the grass at the camera's feet to the barrier behind the track: kerbs, edge
//                   lines, asphalt with the rubber of the racing line, a mown verge, boards with lettering, tyres
//
// The eye is EYE m above level ground, as in the park: ground at the distance d shows on a layer's plane at z at
// Y = -EYE z / d. The track is one plane, 12 m away for the focus, whatever distance its parts show. A motorcycle's own
// middle is between its wheels, EYE m above the ground they stand on. Its shadow lies to the right and away from the sun.
import { area, oval, ring, rod, lettering, mottle, boundsOf, patternOf } from './scenedraw.mjs';
import { noise, lane, clamp01, smooth, hash, cover, left, EYE } from './scenepark.mjs';

// ---- a motorcycle seen from its right side, the ground at y = 0
const BLACK = [0.045, 0.045, 0.05], RUBBER = [0.05, 0.05, 0.053], STEEL = [0.46, 0.47, 0.49], ALLOY = [0.34, 0.35, 0.37], GOLD = [0.62, 0.42, 0.12], DARK = [0.022, 0.022, 0.026], SKIN = [0.16, 0.16, 0.17];
const arc = (cx, cy, r, from, to, n = 7) => Array.from({ length: n }, (_, i) => { const a = (from + (to - from) * i / (n - 1)) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
const leather = mottle(38, 0.1), carbon = (x, y, s) => 1 + (s < 0.006 ? 0.16 * Math.sign(Math.sin(520 * (x + y)) * Math.sin(520 * (x - y))) : 0);
function wheel(cx, cy, turn, rim, disc) {
  const out = [ring(cx, cy, 0.32, 0.216, { c: RUBBER, round: 0.05 }), ring(cx, cy, 0.279, 0.274, { c: [0.13, 0.13, 0.135], round: 0 }), ring(cx, cy, 0.247, 0.2435, { c: [0.12, 0.12, 0.125], round: 0 })];
  const at = (r, deg) => [cx + r * Math.cos(deg * Math.PI / 180), cy + r * Math.sin(deg * Math.PI / 180)];
  for (let k = 0; k < 5; k++) for (const side of [-1, 1]) { const a = turn + 72 * k; out.push(rod([[...at(0.03, a), 0.017], [...at(0.12, a + 3 * side), 0.0105], [...at(0.206, a + 15 * side), 0.0095]], { c: rim, gloss: 0.5 })); }
  out.push(ring(cx, cy, 0.222, 0.196, { c: rim, gloss: 0.6, round: 0.012 }));
  out.push(ring(cx, cy, disc, disc * 0.72, { c: STEEL, round: 0.004, gloss: 0.25 }));
  for (let k = 0; k < 20; k++) for (const r of [0.79, 0.92]) out.push(oval(...at(disc * r, 18 * k + (r > 0.8 ? 9 : 0)), 0.0042, 0.0042, { c: BLACK, round: 0 }));
  for (let k = 0; k < 6; k++) out.push(rod([[...at(0.03, 60 * k + 12), 0.009], [...at(disc * 0.75, 60 * k + 30), 0.007]], { c: BLACK }));
  out.push(oval(cx, cy, 0.043, 0.043, { c: ALLOY, gloss: 0.4 }), oval(cx, cy, 0.018, 0.018, { c: BLACK }));
  return out;
}
// p: the colours: main, second, trim, the leathers' (suit, panel), the helmet's (shell, band), its wheels, its number
function motorcycle({ main, second, trim, suit, panel, shell, band, rim, number, ink, z }) {
  const ground = (back) => EYE - EYE * z / (z + back), G = [ground(-0.3), ground(0.25), ground(0.45), ground(0.68)];
  const paint = { c: main, gloss: 0.85 }, cloth = { c: suit, tex: leather, gloss: 0.12 }, patch = { c: panel, tex: leather, gloss: 0.12 };
  const fairing = area([[0.845, 0.905], [0.8, 0.985], [0.665, 1.045, 1], [0.47, 1.05, 1], [0.385, 0.95, 1], [0.35, 0.84], [0.2, 0.74], [0.04, 0.66, 1], [-0.02, 0.5], [-0.1, 0.395], [-0.25, 0.335, 1], [-0.335, 0.25, 1], [-0.25, 0.165], [0.05, 0.125], [0.27, 0.15], [0.362, 0.25], [0.365, 0.4], [0.43, 0.585], [0.56, 0.7], [0.72, 0.775], [0.815, 0.835]], { ...paint, round: 0.055 });
  const tail = area([[-0.1, 0.79, 1], [-0.14, 0.865, 1], [-0.32, 0.875], [-0.46, 0.91], [-0.54, 0.99], [-0.62, 1.035], [-0.955, 1.09, 1], [-0.985, 1.05, 1], [-0.8, 0.965], [-0.58, 0.865], [-0.35, 0.785], [-0.15, 0.745, 1]], { ...paint, round: 0.035 });
  const tank = area([[0.42, 0.97], [0.3, 1.05], [0.12, 1.065], [-0.04, 0.99], [-0.155, 0.875], [-0.13, 0.8], [0.05, 0.765], [0.3, 0.79], [0.42, 0.87]], { ...paint, round: 0.09 });
  const back = area([[-0.475, 1.0], [-0.45, 1.15], [-0.31, 1.325], [-0.12, 1.45], [0.0, 1.475], [0.1, 1.44], [0.135, 1.34], [0.07, 1.2], [-0.05, 1.08], [-0.17, 0.96], [-0.36, 0.92]], cloth);
  const head = area([[0.066, 1.485], [0.092, 1.575], [0.18, 1.63], [0.28, 1.612], [0.342, 1.535], [0.366, 1.44], [0.345, 1.368], [0.265, 1.342], [0.17, 1.362], [0.095, 1.405]], { c: shell, gloss: 0.9, part: 'helmet' });
  const on = (s, c, more) => ({ c, gloss: s.gloss, like: s, part: s.part, ...more });
  return [
    // its shadow on the asphalt, darkest under the tyres
    area([[-0.98, G[0]], [0.9, G[0]], [1.3, 0.01], [1.85, G[1]], [1.7, G[2]], [1.15, G[3]], [0.5, G[2]], [-0.4, G[2]], [-1.02, 0.01]], { c: [0.02, 0.02, 0.025], round: 0, a: 0.52, soft: 0.035, off: true }),
    ...[-0.7, 0.7].map((x) => oval(x + 0.03, 0.002, 0.15, 0.022, { c: [0.01, 0.01, 0.012], round: 0, a: 0.6, soft: 0.02, off: true })),
    // the far side: arm, leg, fork
    rod([[0.02, 1.33, 0.07], [0.22, 1.13, 0.05], [0.47, 1.05, 0.035]], { ...cloth, k: 0.4 }), rod([[0.12, 0.8, 0.05], [-0.15, 0.5, 0.04], [0, 0.4, 0.03]], { c: BLACK }),
    ...wheel(-0.7, 0.32, 14, rim, 0.112), ...wheel(0.7, 0.32, 40, rim, 0.16),
    // the rear end: hugger, swinging arm, brake
    area([...arc(-0.7, 0.32, 0.352, 28, 118), ...arc(-0.7, 0.32, 0.333, 118, 28)].map((p, i) => (i % 7 ? p : [...p, 1])), { c: BLACK, gloss: 0.5, tex: carbon }),
    rod([[-0.1, 0.47, 0.06], [-0.4, 0.405, 0.04], [-0.7, 0.32, 0.036]], { c: ALLOY, gloss: 0.35 }), rod([[-0.36, 0.375, 0.009], [-0.62, 0.312, 0.008]], { c: DARK, round: 0 }),
    oval(-0.7, 0.32, 0.026, 0.026, { c: STEEL, gloss: 0.5 }), oval(-0.7, 0.32, 0.012, 0.012, { c: DARK, round: 0 }), area([[-0.625, 0.255, 1], [-0.575, 0.27, 1], [-0.56, 0.33], [-0.585, 0.365, 1], [-0.625, 0.35, 1], [-0.612, 0.3]], { c: GOLD, gloss: 0.4, round: 0.012 }),
    // the front end: fork, mudguard, brake
    rod([[0.475, 0.92, 0.024], [0.6, 0.6, 0.024]], { c: GOLD, gloss: 0.6 }), rod([[0.585, 0.64, 0.031], [0.7, 0.33, 0.029]], { c: BLACK, gloss: 0.5 }), rod([[0.594, 0.615, 0.034], [0.602, 0.594, 0.034]], { c: ALLOY, gloss: 0.5 }),
    area([...arc(0.7, 0.32, 0.362, 30, 158), ...arc(0.7, 0.32, 0.33, 158, 30)].map((p, i) => (i % 7 ? p : [...p, 1])), { ...paint, round: 0.03 }), area([[0.47, 0.6, 1], [0.56, 0.655], [0.69, 0.685, 1], [0.665, 0.6], [0.655, 0.5, 1], [0.625, 0.475, 1], [0.585, 0.54]], { ...paint, round: 0.015 }),
    area([[0.555, 0.275, 1], [0.602, 0.27, 1], [0.612, 0.345], [0.64, 0.42, 1], [0.6, 0.445, 1], [0.545, 0.36]], { c: GOLD, gloss: 0.5, round: 0.014 }), oval(0.592, 0.395, 0.013, 0.013, { c: STEEL }), oval(0.578, 0.32, 0.013, 0.013, { c: STEEL }),
    oval(0.7, 0.32, 0.034, 0.034, { c: ALLOY, gloss: 0.5 }), oval(0.7, 0.32, 0.016, 0.016, { c: DARK, round: 0 }),
    // the engine behind the fairing, the frame's beam
    rod([[-0.3, 0.76, 0.022], [-0.23, 0.6, 0.022], [-0.17, 0.46, 0.022]], { c: [0.5, 0.36, 0.05], tex: (x, y) => (Math.sin(230 * y) > 0 ? 1 : 0.3) }), rod([[-0.42, 0.82, 0.014], [-0.1, 0.62, 0.014]], { c: BLACK }),
    area([[-0.12, 0.8, 1], [0.2, 0.82], [0.38, 0.7], [0.32, 0.22], [-0.05, 0.2, 1], [-0.17, 0.36], [-0.2, 0.52], [-0.12, 0.62]], { c: [0.05, 0.05, 0.055], round: 0.05 }), oval(-0.02, 0.4, 0.07, 0.07, { c: [0.13, 0.13, 0.14], gloss: 0.3, round: 0.015 }),
    rod([[0.42, 0.9, 0.04], [0.12, 0.735, 0.052], [-0.15, 0.5, 0.05]], { c: ALLOY, gloss: 0.4, round: 0.025 }), oval(-0.14, 0.485, 0.018, 0.018, { c: DARK }),
    // seat, tail and tank
    area([[-0.12, 0.88], [-0.3, 0.862], [-0.46, 0.92], [-0.55, 1.01], [-0.5, 0.88], [-0.3, 0.83], [-0.12, 0.83]], { c: BLACK, tex: leather }), tail,
    area([[-0.1, 0.795, 1], [-0.38, 0.83], [-0.6, 0.93], [-0.94, 1.063, 1], [-0.975, 1.044, 1], [-0.8, 0.965], [-0.58, 0.865], [-0.35, 0.785], [-0.15, 0.744, 1]], on(tail, second)), area([[-0.935, 1.04, 1], [-0.982, 1.05, 1], [-0.957, 1.086, 1], [-0.925, 1.08, 1]], { c: [0.5, 0.02, 0.015], gloss: 0.9 }),
    tank, area([[0.4, 0.93], [0.2, 0.96], [0.02, 0.92], [-0.11, 0.845], [-0.1, 0.815], [0.04, 0.86], [0.2, 0.895], [0.4, 0.875]], on(tank, second)), oval(0.16, 1.052, 0.04, 0.014, { c: ALLOY, gloss: 0.5 }),
    // the exhaust
    rod([[-0.02, 0.24, 0.024], [-0.26, 0.285, 0.026], [-0.42, 0.395, 0.03]], { c: [0.36, 0.3, 0.24], gloss: 0.6 }), rod([[-0.45, 0.418, 0.045], [-0.52, 0.45, 0.056], [-0.8, 0.578, 0.056]], { c: [0.1, 0.1, 0.11], gloss: 0.6, tex: carbon }),
    oval(-0.535, 0.457, 0.013, 0.0585, { deg: -25, c: STEEL, gloss: 0.5, round: 0.01 }), oval(-0.76, 0.56, 0.01, 0.0585, { deg: -25, c: STEEL, gloss: 0.5, round: 0.01 }),
    area([[-0.79, 0.518, 1], [-0.835, 0.55, 1], [-0.865, 0.61, 1], [-0.845, 0.625, 1], [-0.77, 0.622, 1]], { c: STEEL, gloss: 0.6, round: 0.03 }), oval(-0.852, 0.582, 0.013, 0.034, { deg: 24, c: DARK, round: 0 }), rod([[-0.6, 0.55, 0.008], [-0.56, 0.7, 0.01]], { c: BLACK }),
    // the rider's body, bent forward over the tank, and the neck
    back, area([[-0.44, 1.02], [-0.42, 1.14], [-0.29, 1.29], [-0.13, 1.4], [-0.1, 1.37], [-0.25, 1.24], [-0.36, 1.11], [-0.38, 1.0]], on(back, panel, { tex: leather })), area([[-0.05, 1.462], [0.06, 1.455], [0.1, 1.38], [0.06, 1.3], [0.0, 1.38]], on(back, trim, { tex: leather })),
    area([[-0.46, 0.99], [-0.33, 0.965], [-0.18, 0.99], [-0.17, 1.005], [-0.33, 0.985], [-0.46, 1.01]], on(back, BLACK)), rod([[0.05, 1.4, 0.06], [0.16, 1.43, 0.055]], { c: BLACK }),
    // the near leg: thigh, shin, slider, boot on its peg
    rod([[-0.27, 0.44, 0.013], [-0.05, 0.425, 0.012]], { c: STEEL, gloss: 0.4 }),
    rod([[-0.2, 0.5, 0.05], [-0.17, 0.452, 0.043], [-0.06, 0.442, 0.035], [0.02, 0.425, 0.026]], { c: BLACK, gloss: 0.35 }), rod([[-0.03, 0.7, 0.066], [-0.12, 0.6, 0.06], [-0.2, 0.49, 0.048]], { c: BLACK, gloss: 0.3 }), rod([[-0.01, 0.66, 0.012], [-0.1, 0.55, 0.012]], { c: panel, gloss: 0.3 }),
    rod([[0.09, 0.865, 0.07], [0.02, 0.77, 0.07], [-0.06, 0.665, 0.064]], cloth), rod([[-0.33, 0.985, 0.115], [-0.13, 0.955, 0.1], [0.085, 0.872, 0.076]], cloth),
    area([[-0.3, 1.0], [-0.1, 0.985], [0.05, 0.925], [0.06, 0.9], [-0.1, 0.945], [-0.3, 0.955]], { ...patch, round: 0.02 }), area([[0.06, 0.945], [0.13, 0.925], [0.168, 0.86], [0.14, 0.79], [0.095, 0.77], [0.1, 0.86]], { c: trim, gloss: 0.4, round: 0.03 }),
    // the near arm, the glove on the bar
    rod([[0.42, 1.035, 0.013], [0.5, 1.02, 0.013]], { c: BLACK }), rod([[0.02, 1.345, 0.09], [0.13, 1.205, 0.071], [0.205, 1.1, 0.055]], cloth), rod([[0.205, 1.1, 0.056], [0.31, 1.06, 0.049], [0.4, 1.045, 0.038]], cloth),
    area([[-0.04, 1.42], [0.06, 1.43], [0.112, 1.35], [0.075, 1.3], [-0.02, 1.325]], { ...patch, round: 0.022 }), area([[0.165, 1.15], [0.23, 1.135], [0.25, 1.08], [0.2, 1.045], [0.155, 1.08]], { c: BLACK, gloss: 0.3, round: 0.018 }),
    // seams and folds of the leathers
    ...[[[-0.07, 1.32, 0.003], [-0.02, 1.285, 0.003], [0.03, 1.24, 0.003]], [[-0.33, 1.05, 0.0035], [-0.24, 1.06, 0.004], [-0.17, 1.03, 0.003]], [[-0.24, 0.93, 0.003], [-0.17, 0.985, 0.004], [-0.16, 1.045, 0.003]], [[0.02, 0.835, 0.0035], [0.07, 0.82, 0.004], [0.13, 0.83, 0.003]], [[0.15, 1.12, 0.003], [0.19, 1.07, 0.003]], [[-0.25, 1.13, 0.003], [-0.16, 1.11, 0.004], [-0.1, 1.06, 0.003]]].map((q) => rod(q, { c: DARK, round: 0, a: 0.55 })),
    rod([[0.375, 1.05, 0.045], [0.43, 1.045, 0.041], [0.465, 1.03, 0.033]], { c: BLACK, gloss: 0.2 }), rod([[0.385, 1.076, 0.012], [0.445, 1.066, 0.011]], { c: trim, gloss: 0.3 }),
    // the helmet
    area([[0.1, 1.592], [0.05, 1.575, 1], [0.062, 1.535, 1], [0.1, 1.53]], { c: band, gloss: 0.7, part: 'helmet' }), head,
    area([[0.07, 1.5], [0.1, 1.57], [0.17, 1.61], [0.25, 1.61], [0.24, 1.585], [0.17, 1.57], [0.125, 1.52], [0.12, 1.45], [0.08, 1.43]], on(head, band)), area([[0.36, 1.41], [0.29, 1.4], [0.2, 1.42], [0.13, 1.4], [0.18, 1.365], [0.265, 1.35], [0.34, 1.37]], on(head, trim)),
    area([[0.248, 1.572], [0.325, 1.557], [0.357, 1.49], [0.36, 1.445], [0.33, 1.427], [0.25, 1.44], [0.205, 1.475], [0.205, 1.53]], { c: BLACK, like: head, part: 'helmet' }),
    area([[0.255, 1.562], [0.32, 1.547], [0.35, 1.488], [0.353, 1.45], [0.328, 1.437], [0.255, 1.45], [0.216, 1.48], [0.216, 1.525]], { c: [0.03, 0.045, 0.075], gloss: 1.5, round: 0.05, part: 'helmet' }), oval(0.222, 1.505, 0.013, 0.013, { c: ALLOY, gloss: 0.4, part: 'helmet' }),
    area([[0.34, 1.41], [0.35, 1.392], [0.31, 1.385], [0.3, 1.4]], { c: DARK, round: 0, part: 'helmet' }),
    // the fairing, its lower half in the second colour, the number, the air outlets; the screen
    fairing, area([[0.363, 0.24], [0.367, 0.33], [0.366, 0.42], [0.25, 0.31], [0.02, 0.27], [-0.305, 0.285, 1], [-0.335, 0.25, 1], [-0.25, 0.165], [0.05, 0.125], [0.27, 0.15]], on(fairing, second)), area([[0.366, 0.4], [0.375, 0.45], [0.25, 0.345], [0.02, 0.3], [-0.275, 0.313, 1], [-0.305, 0.285, 1], [0.02, 0.27], [0.25, 0.305]], on(fairing, trim)),
    area([[0.8, 0.96], [0.68, 1.03], [0.5, 1.035], [0.43, 0.96], [0.5, 0.93], [0.64, 0.945]], on(fairing, second)), area([[0.82, 0.888], [0.75, 0.915], [0.65, 0.905], [0.69, 0.868], [0.77, 0.852]], { c: [0.05, 0.055, 0.07], gloss: 1.3, round: 0.03 }),
    ...[0, 1].map((k) => area([[0.36 + 0.04 * k, 0.775 + 0.055 * k], [0.5 + 0.03 * k, 0.81 + 0.055 * k, 1], [0.48 + 0.03 * k, 0.785 + 0.055 * k], [0.38 + 0.04 * k, 0.745 + 0.055 * k]], { c: DARK, round: 0 })),
    ...lettering(number, 0.06, 0.4, 0.165, { c: ink, like: fairing, wide: 0.1, slant: 0.25, gloss: 0.6 }), ...lettering(number, -0.71, 0.985, 0.045, { c: ink, like: tail, wide: 0.1, slant: 0.2 }),
    area([[0.672, 1.035, 1], [0.6, 1.15], [0.49, 1.232], [0.43, 1.225, 1], [0.455, 1.13], [0.47, 1.045, 1]], { c: [0.12, 0.13, 0.15], gloss: 1.1, a: 0.5, round: 0.08 }), rod([[0.47, 1.046, 0.005], [0.672, 1.038, 0.005]], { c: DARK, round: 0 }),
  ].map((s) => ({ ...s, tex: dimmed(s) }));
}
// what is near the ground sees less of the sky
const dimmed = ({ tex, off }) => (off ? null : (x, y, s) => (0.72 + 0.28 * smooth(0, 0.8, y)) * (tex === null ? 1 : tex(x, y, s)));

const BIKES = {
  racer: { z: 8, main: [0.62, 0.035, 0.025], second: [0.78, 0.78, 0.76], trim: [0.05, 0.06, 0.09], suit: [0.5, 0.032, 0.026], panel: [0.72, 0.72, 0.7], shell: [0.82, 0.82, 0.8], band: [0.6, 0.035, 0.03], rim: [0.07, 0.07, 0.075], number: '27', ink: [0.84, 0.84, 0.82] },
  chaser: { z: 14, main: [0.02, 0.13, 0.48], second: [0.82, 0.56, 0.03], trim: [0.78, 0.78, 0.76], suit: [0.035, 0.1, 0.34], panel: [0.8, 0.55, 0.04], shell: [0.84, 0.6, 0.03], band: [0.03, 0.12, 0.42], rim: [0.6, 0.4, 0.08], number: '58', ink: [0.85, 0.85, 0.83] },
};

// ---- the track. GROUND: where its bands end, by their distance from the camera (m)
const TZ = 12, FAR = 24, GROUND = { verge: FAR, kerb: 17.5, line: 16.6, road: 16.38, near: 6.95, nearKerb: 6.75, grass: 6.0 };
const onPlane = (d) => -EYE * TZ / d, BASE = onPlane(FAR), HIGH = 0.95 * TZ / FAR;      // the barrier's foot and height there
// the barrier: ROUND m of it, over and over: boards of 5 m under a rail, a stack of tyres before two of them
const ROUND = 15, BOARDS = [['LAKE RING', [0.8, 0.8, 0.78], [0.03, 0.09, 0.32]], ['OLD MILL', [0.5, 0.04, 0.03], [0.84, 0.83, 0.8]], ['LAKE RING', [0.03, 0.12, 0.4], [0.84, 0.83, 0.8]], ['LEMONADE', [0.8, 0.6, 0.05], [0.05, 0.2, 0.08]], ['OLD MILL', [0.8, 0.8, 0.78], [0.5, 0.04, 0.03]], ['400 m', [0.05, 0.22, 0.12], [0.84, 0.83, 0.8]]];
function barrier() {
  const w = ROUND / BOARDS.length, tyre = 0.15, worn = mottle(3, 0.12);
  const flat = (x0, y0, x1, y1, more) => area([[x0, y0, 1], [x1, y0, 1], [x1, y1, 1], [x0, y1, 1]], more);
  return [
    ...BOARDS.flatMap(([word, ground, ink], k) => { const h = 0.2, wide = (word.length - 1) * 0.92 * h + 0.67 * h; return [flat(k * w, 0, (k + 1) * w, HIGH, { c: ground, round: 0.012, tex: worn }), ...lettering(word, (k + 0.5) * w - wide / 2, 0.15, h, { c: ink, wide: 0.1 })]; }),
    ...BOARDS.map((_, k) => rod([[k * w, 0, 0.018], [k * w, HIGH + 0.02, 0.018]], { c: STEEL })), rod([[-0.1, HIGH, 0.02], [ROUND + 0.1, HIGH, 0.02]], { c: STEEL, gloss: 0.3 }),
    ...[2, 5].flatMap((k) => [2, 1, 0].flatMap((j) => Array.from({ length: 6 }, (_, i) => rod([[k * w + (i - 3) * tyre + 0.047, 0.05 + j * 0.095, 0.047], [k * w + (i - 2) * tyre - 0.047, 0.05 + j * 0.095, 0.047]], { c: j === 1 ? [0.66, 0.66, 0.64] : [0.045, 0.045, 0.05], tex: worn })))),
    flat(-0.1, -0.06, ROUND + 0.1, 0.02, { c: [0.02, 0.05, 0.01], round: 0, a: 0.5, soft: 0.05 }),
  ];
}
const wall = patternOf(barrier, [0, -0.09, ROUND, HIGH + 0.03], [0, 0], 0.05, 16384);
const TOP = BASE + HIGH + 0.06, px = new Float64Array(4);
const speck = (k, x, y, f) => (f >= 0.8 ? 0 : (lane(k, x, y) - 0.5) * left(f));
// one point of the track, x and Y on its plane, for pixels of s: into o as PATTERNS do
function track(x, Y, o, s = 0) {
  o[0] = o[1] = o[2] = o[3] = 0;
  if (Y > TOP) return;
  let front = 0, r = 0, g = 0, b = 0;
  if (Y > BASE - 0.09) {
    wall(((x % ROUND) + ROUND) % ROUND, Y - BASE, px, Math.min(s, 0.05));
    front = px[3];
    if (Y > BASE + s / 2) { o[0] = px[0]; o[1] = px[1]; o[2] = px[2]; o[3] = front; return; }
    r = px[0]; g = px[1]; b = px[2];
  }
  const under = cover(BASE - Y, s);
  let l0 = 0, l1 = 0, l2 = 0;
  const d = EYE * TZ / -Math.min(Y, BASE), m = d / TZ, gx = x * m, f = s * m, deep = s * d * d / (EYE * TZ), edge = (at) => cover(onPlane(at) - Y, s);
  const grass = (seed) => {
    // short grass: blades upright in the picture, of the size the distance gives; mown in stripes that run away from the camera
    const z = Math.log2(34 * m), oct = Math.floor(z), p = 2 ** oct, w = z - oct, blades = speck(0, x * p + 31.7 * oct, Y * p * 0.34 + seed, p * s) * (1 - w) + speck(1, x * 2 * p + 31.7 * oct + 31.7, Y * p * 0.68 + seed, 2 * p * s) * w;
    const mean = lane(4, gx * 0.8 + seed, d * 0.9) - 0.5, dry = smooth(0.45, 0.85, lane(5, gx / 3.4 + 9.7, d / 2.6)), stripe = 0.07 * smooth(-0.3, 0.3, Math.sin(gx * 2.1 + 0.6)), v = 1.02 + 0.75 * blades + 0.35 * mean + stripe;
    l0 = (0.14 + 0.12 * dry) * v; l1 = (0.27 + 0.05 * dry) * v; l2 = (0.05 + 0.03 * dry) * v;
  };
  const over = (r1, g1, b1, a) => { l0 += (r1 - l0) * a; l1 += (g1 - l1) * a; l2 += (b1 - l2) * a; };
  const far = d > 11;
  const road = far ? edge(GROUND.kerb) : 1 - edge(GROUND.grass);
  if (road < 1) grass(far ? 3.3 : 7.9);
  if (road > 0) {
    // the asphalt: stones, patches, the rubber along the racing line, joints across it; brighter where it is seen flatter
    const stones = 0.3 * speck(2, gx * 85, d * 30, Math.max(85 * f, 8 * deep)) + 0.22 * speck(3, gx * 24, d * 9, Math.max(24 * f, 3 * deep)), worn = 0.2 * (lane(6, gx * 0.45, d * 1.1) - 0.5) + 0.12 * (lane(7, gx * 1.9 + 7, d * 3.1) - 0.5);
    const streak = lane(8, gx * 0.11 + 3, d * 5.2), line = Math.exp(-((d - 12.2) ** 2) / 7) * 0.34 * smooth(0.25, 0.75, streak) + 0.18 * smooth(0.72, 0.8, lane(9, gx * 0.07 + 0.2 * d, d * 7));
    const k = Math.round(gx / 6.5), off = gx - 6.5 * k - 0.5 * (hash(k + 90) - 0.5) - 0.05 * (noise(d * 2.2, k + 0.5) - 0.5), joint = 0.45 * cover(0.022 - Math.abs(off), Math.max(f, 0.004));
    const v = (0.175 + 0.035 * smooth(7, 17, d)) * (1 + stones + worn) * (1 - line) * (1 - joint);
    over(v, v * 0.995, v * 1.01, road);
    // the edge lines and the kerbs: red and white blocks of a metre, a little rounded, worn by tyres
    const white = far ? Math.min(edge(GROUND.line), 1 - edge(GROUND.road)) : Math.min(edge(GROUND.nearKerb), 1 - edge(GROUND.near));
    if (white > 0) { const c = 0.74 * (1 + 0.35 * worn + 0.5 * stones); over(c, c, c * 0.97, white * (0.92 - 0.25 * smooth(0.6, 0.8, lane(10, gx * 3, d * 9)))); }
    const kerb = far ? 1 - edge(GROUND.line) : edge(GROUND.nearKerb);
    if (kerb > 0) {
      const [a, z] = far ? [GROUND.kerb, GROUND.line] : [GROUND.nearKerb, GROUND.grass], up = clamp01((d - z) / (a - z)), u = gx / 1.0, n = Math.floor(u), e = Math.min(u - n, 1 - u + n), red = n & 1, v = (0.72 + 0.4 * up) * (1 + 0.5 * worn + 0.5 * stones) * (1 - 0.3 * smooth(0.55, 0.8, lane(11, gx * 0.5, d * 6)));
      const t = red ? 1 - 0.5 * (1 - cover(e, f)) : 0.5 * (1 - cover(e, f)), scuff = 1 - 0.35 * cover(0.012 - e, Math.max(f, 0.004));
      over((0.72 - 0.18 * t) * v * scuff, (0.71 - 0.67 * t) * v * scuff, (0.68 - 0.645 * t) * v * scuff, kerb);
    }
  }
  // the barrier's foot over the grass
  const a = front, w = under;
  r = r * a + l0 * w * (1 - a); g = g * a + l1 * w * (1 - a); b = b * a + l2 * w * (1 - a);
  const full = a + w * (1 - a);
  if (full > 0) { o[0] = Math.min(1, r / full); o[1] = Math.min(1, g / full); o[2] = Math.min(1, b / full); o[3] = full > 0.998 ? 1 : full; }
}

const SHADE = [-1.08, -0.1, 2.0, 0.16];                 // where a motorcycle's shadow lies, besides itself
const bikes = Object.fromEntries(Object.entries(BIKES).map(([name, p]) => {
  const shapes = motorcycle(p), box = boundsOf(shapes), all = box.map((v, i) => (i < 2 ? Math.min(v, SHADE[i]) : Math.max(v, SHADE[i])));
  const moved = ([x0, y0, x1, y1]) => [x0, y0 - EYE, x1, y1 - EYE], pattern = patternOf(shapes, all, [0, EYE], 0.1);
  return [name, { pattern, extents: [moved(all).map((v, i) => v + (i < 2 ? -pattern.reach : pattern.reach))],
    subject: { subject: 'motorsports', group: 2, extent: moved(box), parts: { helmet: moved(boundsOf(shapes.filter((s) => s.part === 'helmet'))) } } }];
}));
const each = (of) => Object.fromEntries(Object.entries(bikes).map(([name, b]) => [name, b[of]]));
// for scene.mjs: PATTERNS, EXTENTS and SUBJECTS
export const RACE = { ...each('pattern'), track };
export const RACE_EXTENTS = { ...each('extents'), track: [[-Infinity, -Infinity, Infinity, TOP]] };
export const RACERS = each('subject');
