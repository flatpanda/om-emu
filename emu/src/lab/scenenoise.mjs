// A-SCENENOISE-1: the noise of the lab's sensor, in S-SCENE's frames (scene.mjs develop) and in the Bayer frames made
// of them (rawscene.mjs, A-RAWSCENE-1). A model of the lab's own, plain sensor arithmetic with round numbers: nothing of
// it is firmware evidence and nothing was measured on a camera. Light is in the renderer's unit, 0 to 1, 1 the full scale.
//   shot noise    a photosite at full scale holds FULL / ISO electrons, 25000 at ISO 200, and counts them as a Poisson
//                 source does: the variance is the number. In light: light x ISO / FULL
//   read noise    READ electrons a photosite at every sensitivity: in light READ x ISO / FULL, the same in the shadows
//                 and in the highlights, so it shows in the shadows
//   the colours   the white balance multiplies red and blue, and their noise with them: a site has light / gain, so the
//                 variance after the gain g is g x the shot noise's and g^2 x the read noise's. WHITE has the gains of
//                 a developed frame, near what the firmware's white-balance step gives the lab's frames (264, 128 and
//                 225 over 128, X, docs/hle-gaps/4.3.md 4.3.89); a Bayer frame takes its record's own
//   the grain     each colour of each pixel by itself, normally distributed (NORMAL, one draw a pixel for the three)
//   the blotches  what demosaicing and chroma filtering leave: a slow noise of the colour alone, BLOTCH times as strong
//                 as the grain of red and of blue, one for each, some 8 pixels across, added to the grain; green takes
//                 what keeps a grey's luminance (BT.601's weights) as it was. As strong a part at every ISO: at ISO 200
//                 it is below one code
// The same seed gives the same noise. A Bayer frame has the grain alone: nothing has filtered it yet.
const FULL = 5e6, READ = 2.5;
export const WHITE = [2, 1, 1.75], BLOTCH = 0.5;
export const GREEN_OF_RED = 0.299 / 0.587, GREEN_OF_BLUE = 0.114 / 0.587;

// the variance of a photosite's light v at an ISO: shot x v + read
export const siteNoise = (iso) => ({ shot: iso / FULL, read: (READ * iso / FULL) ** 2 });

// 1024 values with the normal distribution's quantiles (Tukey's lambda form of them), mean 0 and variance 1, in whole
// 4096ths, so that sums of them by whole weights are exact in any order
export const NORMAL = (() => {
  const N = 1024, q = Array.from({ length: N / 2 }, (_, i) => { const p = (i + 0.5) / N; return (1 - p) ** 0.135 - p ** 0.135; });
  const sd = Math.sqrt(q.reduce((s, v) => s + v * v, 0) / (N / 2)), t = new Float64Array(N);
  q.forEach((v, i) => { t[N - 1 - i] = Math.round(4096 * v / sd) / 4096; t[i] = -t[N - 1 - i]; });
  return t;
})();

// The noise on the light's square root, where a sensor's is the same everywhere: with s = sqrt(v + floor) + root x n, n
// of variance V, s^2 - lift has the mean v and the variance (shot x v + read) x V, and 2 root^4 V^2 more (small), if
// root^2 is a quarter of the shot noise's factor, floor the read noise's variance over that factor and lift = floor +
// root^2 V. For each colour of a developed frame at an ISO (null: no noise) {root, floor, lift}, V with the blotches'
export function rootNoise(iso) {
  if (iso === null) return WHITE.map(() => ({ root: 0, floor: 0, lift: 0 }));
  const { shot, read } = siteNoise(iso), root = WHITE.map((g) => Math.sqrt(g * shot) / 2), slow = BLOTCH ** 2;
  const green = root[1] ** 2 + slow * ((GREEN_OF_RED * root[0]) ** 2 + (GREEN_OF_BLUE * root[2]) ** 2);
  const spread = [root[0] ** 2 * (1 + slow), green, root[2] ** 2 * (1 + slow)];
  return WHITE.map((g, c) => ({ root: root[c], floor: g * read / shot, lift: g * read / shot + spread[c] }));
}

// The blotches of a w x h picture on the roots, by rootNoise's three: { next(y), lines: red's, green's and blue's }:
// next fills the lines for the rows y and y + 1 (y even), an entry for two pixels. A lattice of one node every 4 pixels,
// its values the weights 1 2 1 each way over NORMAL's (a node of its own round the edge), half way between two nodes
// their mean. So the variance is 9/64 at a node, and by the neighbours' correlation of 2/3 a mean of (11/12)^2 of that
// over all: UNIT brings it to 1
export const UNIT = 8 / 3 * 12 / 11;
export function blotches(w, h, seed, [{ root: red }, , { root: blue }]) {
  const cols = (w - 1 >> 2) + 2, rows = (h - 1 >> 2) + 2, cw = cols + 2, n = cw * (rows + 2);
  const white = [new Float64Array(n), new Float64Array(n)], kr = red * (BLOTCH * UNIT / 64), kb = blue * (BLOTCH * UNIT / 64);
  let s = (seed * 2246822507) | 0 || 1;                                            // xorshift32, one draw a node
  for (let i = 0; i < n; i++) {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    white[0][i] = NORMAL[s & 1023]; white[1][i] = NORMAL[s >>> 10 & 1023];
  }
  const [u, v] = white.map((p) => {
    const across = new Float64Array(n), out = new Float64Array(cols * rows);
    for (let i = 1; i < n - 1; i++) across[i] = p[i - 1] + 2 * p[i] + p[i + 1];
    for (let y = 0, o = 0; y < rows; y++) for (let x = 0, i = cw * (y + 1) + 1; x < cols; x++, i++) out[o++] = across[i - cw] + 2 * across[i] + across[i + cw];
    return out;
  });
  const lines = [0, 1, 2].map(() => new Float64Array(2 * cols)), [lr, lg, lb] = lines;
  const next = (y) => {
    const at = (y >> 2) * cols, below = y & 2 ? at + cols : at;
    for (let x = 0; x < cols - 1; x++) {
      const i = at + x, j = below + x, a = u[i] + u[j], b = v[i] + v[j];           // (twice the value)
      const r0 = 2 * a * kr, b0 = 2 * b * kb, r1 = (a + u[i + 1] + u[j + 1]) * kr, b1 = (b + v[i + 1] + v[j + 1]) * kb;
      lr[2 * x] = r0; lb[2 * x] = b0; lg[2 * x] = -(GREEN_OF_RED * r0 + GREEN_OF_BLUE * b0);
      lr[2 * x + 1] = r1; lb[2 * x + 1] = b1; lg[2 * x + 1] = -(GREEN_OF_RED * r1 + GREEN_OF_BLUE * b1);
    }
  };
  return { next, lines };
}
