// The models as the player pages show them, from src/fw/models.mjs MODELS (the one list of the models and their names):
// GET /api/model's document (src/lab/playapi.mjs: the play server's model) and the model picker of web/play.html and
// web/index.html. It imports MODELS only, not src/fw/model.mjs, so the browser page can still list the models when its
// ?model= names none (model.mjs throws then).
import { MODELS } from './models.mjs';

// 'OM-5 (E144) v1.2'
const modelLabel = (code) => `${MODELS[code].name} (${code}) v${MODELS[code].version}`;
// the picker's entries, in MODELS order
export const MODEL_LIST = Object.entries(MODELS).map(([c, m]) => ({ model: c, name: m.name, version: m.version, label: modelLabel(c) }));
// The bodies the pages offer control camapp 3 on (--camapp 3: TAKE's own sequence for a shot): not its default there
// (src/lab/camapp.mjs CAMAPP_DEFAULT), and its shots end (docs/model-survey.md findings 192, 198, 199, 216)
const OWN_STEPS = ['E118', 'E120', 'E122', 'E125', 'E129', 'E130', 'E132', 'E133', 'E134', 'E137', 'E139', 'E140', 'E142', 'E144', 'E145', 'E148'];
export const ownSteps = (m) => OWN_STEPS.some((c) => MODELS[c] === m);
// Whether a body (its MODELS entry) takes a start option switched on (--hdmi on, --usb host, --sleep on), as far as its
// entry says: its own refusal needs its firmware. The USB host's and the first sleep's are those with control camapp 3
// (src/lab/camapp.mjs CAMAPP_DEFAULT), which are those with a native power-off
export const TAKES = { hdmi: (m) => !!m.hdmi, usb: (m) => !!m.power_native, sleep: (m) => !!m.power_native || !!m.sleeps };
// The bodies whose C3D driver can run in the lab (src/lab/c3dnative.mjs c3dRefusal, --c3d model): Color Creator's wheel
const OWN_WHEEL = ['E137', 'E144', 'E148'];
export const ownWheel = (m) => OWN_WHEEL.some((c) => MODELS[c] === m);
// {model, name, version, bin, label, panel: the monitor's [width, height] in pixels, which a touch is given in, or
// null, own_steps: ownSteps, takes: {hdmi, usb, sleep} (TAKES), own_power: the power manager runs, and with it what the
// pages offer on the OM-1, the OM-1 Mark II and the OM-3 alone (a battery's level, a charger, a still's hot pixels, the
// start options under More of the camera's own code), models: MODEL_LIST}
export function modelDoc(code) {
  const m = MODELS[code];
  return { model: code, name: m.name, version: m.version, bin: m.bin, label: modelLabel(code), panel: m.panels?.tft ?? null, own_steps: ownSteps(m), takes: Object.fromEntries(Object.entries(TAKES).map(([k, f]) => [k, f(m)])), own_power: !!m.power_native, models: MODEL_LIST };
}
