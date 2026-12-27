// Stands in for web/worker.mjs behind the real web/index.html (test_pagectl.mjs): no firmware and no lab. It answers the
// page's requests as the Worker does, posts each boot's file name and patch as progress 'mock-boot', and keeps the state
// the page's panels show: a boot of a file named bad.BIN fails, a scene input changes the layers (src/lab/scene.mjs), a
// tilt past 45 degrees is refused, and a restart starts level and without a scene. The eye sensor changes the display
// the eye asks for alone, as in a menu that stays on the monitor.
import { defaultScene, applySceneChange, sceneReport } from '../src/lab/scene.mjs';

const post = (m) => postMessage(m), enc = new TextEncoder();
const CONTROLS = [{ id: 'eye', name: 'eye sensor', kind: 'display', status: 'wired', key: 'N', gui: [null, null, null], gui_names: [] }];
let seq = 0, scene = null, tilt = [0, 0], asked = 'tft';
const status = (more = {}) => post({ type: 'status', doc: { seq: ++seq, phase: 'running', device: 'tft', asked, stand_ins: [], mode_dial: 0, mode_dial_positions: [],
  ...(tilt.some((v) => v) ? { tilt } : {}), ...(scene ? { scene: { ...sceneReport(scene), liveview: scene.liveview, captures: [], clips: [] } } : {}), ...more } });
function input(b) {
  if (b.type === 'scene') { const { liveview = scene?.liveview ?? false, ...change } = b.change; scene = { ...applySceneChange(scene ?? defaultScene(), change), liveview }; }
  else if (b.type === 'tilt') { if (Math.max(Math.abs(b.roll), Math.abs(b.pitch)) > 45) return 'tilt refused'; tilt = [b.roll, b.pitch]; }
  else if (b.type === 'key' && b.id === 'eye' && b.action === 'down') asked = asked === 'evf' ? 'tft' : 'evf';
  else if (b.type === 'control' && b.op === 'restart') { scene = null; tilt = [0, 0]; status({ phase: 'starting' }); }
  else return null;
  status();
  return null;
}
onmessage = ({ data: m }) => {
  if (m.type === 'cache-info') post({ type: 'progress', stage: 'cache', manifest: null, opfs: null, ...(location.search.includes('mock=outdated') ? { outdated: 'why the file is asked for' } : {}) });
  else if (m.type === 'boot') {
    post({ type: 'progress', stage: 'mock-boot', file: m.file?.name ?? null, patch: m.args?.patch ?? null, card: m.args?.card_file ? [m.args.card_file.name, m.args.card_file.size] : null });
    if (m.file?.name === 'bad.BIN') post({ type: 'boot-failed', message: 'refused by the mock Worker' }); else status();
  } else if (m.type === 'req') {
    const p = m.path.split('?')[0];
    const doc = p === '/api/controls' ? CONTROLS : p === '/api/screens' ? { stand_ins: {} } : p === '/api/session' ? { host: 'browser', lens: 'native', hdmi: 'off', rotate: 'on' }
      : p === '/api/input' ? { seq: 1, result: { error: input(JSON.parse(m.body)) } } : {};
    post({ type: 'res', id: m.id, status: 200, headers: [['Content-Type', 'application/json']], body: enc.encode(JSON.stringify(doc)) });
  }
};
