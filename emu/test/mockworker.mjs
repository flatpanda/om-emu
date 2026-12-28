// Stands in for web/worker.mjs behind the real web/index.html (test_pagectl.mjs): no firmware and no lab. It answers the
// page's requests as the Worker does, posts each boot's file name and patch as progress 'mock-boot', and keeps the state
// the page's panels show: a boot of a file named bad.BIN fails, a scene input changes the layers (src/lab/scene.mjs), a
// tilt past 45 degrees is refused, and a restart starts level and without a scene. A start posts one white frame. The
// eye sensor changes the display the eye asks for alone, as in a menu that stays on the monitor. The address's mock= has
// it otherwise, a list: outdated (the cached firmware asked for again), cached (a firmware in the cache), pictures (two
// files on a card that is in memory only), kept (the same on a card this browser keeps). A quit takes 700 ms, as last
// saves do.
import { defaultScene, applySceneChange, sceneReport } from '../src/lab/scene.mjs';

const MOCK = (new URLSearchParams(location.search).get('mock') ?? '').split(',');
const post = (m) => postMessage(m), enc = new TextEncoder();
const CONTROLS = [{ id: 'eye', name: 'eye sensor', kind: 'display', status: 'wired', key: 'N', gui: [null, null, null], gui_names: [] },
  { id: 'menu', name: 'MENU', kind: 'key', status: 'wired', key: 'M', gui: [null, null, null], gui_names: [] }, { id: 'power', name: 'Power', kind: 'power', status: 'wired', key: 'O', gui: [null, null, null], gui_names: [] }];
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
  if (m.type === 'cache-info') post({ type: 'progress', stage: 'cache', manifest: MOCK.includes('cached') ? { bin: { name: 'FW.BIN', size: 1 } } : null, opfs: null, ...(MOCK.includes('outdated') ? { outdated: 'why the file is asked for' } : {}) });
  else if (m.type === 'boot') {
    post({ type: 'progress', stage: 'mock-boot', file: m.file?.name ?? null, patch: m.args?.patch ?? null, card: m.args?.card_file ? [m.args.card_file.name, m.args.card_file.size] : null, args: Object.fromEntries(Object.entries(m.args ?? {}).filter(([, v]) => typeof v === 'string')) });
    if (m.file?.name === 'bad.BIN') post({ type: 'boot-failed', message: 'refused by the mock Worker' });
    else { status(); post({ type: 'frame', seq: 1, device: 'tft', lab_ns: 0, sha16: '', w: 900, h: 600, rgba: new Uint8Array(900 * 600 * 4).fill(255) }); }
  } else if (m.type === 'quit') setTimeout(() => post({ type: 'stopped' }), 700);
  else if (m.type === 'req') {
    const p = m.path.split('?')[0];
    const doc = p === '/api/controls' ? CONTROLS : p === '/api/screens' ? { stand_ins: {} } : p === '/api/session' ? { host: 'browser', lens: 'native', hdmi: 'off', rotate: 'on', card: MOCK.includes('kept') ? 'this browser' : null }
      : p === '/api/card' && (MOCK.includes('pictures') || MOCK.includes('kept')) ? { files: [{ path: 'DCIM', dir: true }, { path: 'DCIM/A.JPG', size: 1 }, { path: 'DCIM/B.JPG', size: 1 }] }
      : p === '/api/ports' ? { session: true, usb: { cable: 'out' }, card2: { refused: 'one slot' }, lock: [null, 'one slot'], settings: null, position: { state: 'off' } }
      : p === '/api/input' ? { seq: 1, result: { error: input(JSON.parse(m.body)) } } : {};
    post({ type: 'res', id: m.id, status: 200, headers: [['Content-Type', 'application/json']], body: enc.encode(JSON.stringify(doc)) });
  }
};
