// The AF modes past S-AF at the camera's own controls (docs/hle-gaps/4.4.md 4.4.19), E143, E146 and E147, no ROM check
// beyond the session's own:
//   starUnits       (firmware-free) storage.mjs starNand, the NAND area the AF library loads for the starry sky AF: a
//                   made-up load of the form gives its two getters' address and size, in both call forms; an image
//                   without one gives none, a getter of another form none, two loads are refused
//   afModesSession  AF Mode in the Super Control Panel, turned back from S-AF to its last choice, the starry sky AF:
//                   the library reads its area once, erased (S-FSNAND), and the session goes on: a half press runs no
//                   AF (its start is another key's), S2 takes a picture. What the library writes there is read back.
//                   Then AF Mode at C-AF: a half press runs one AF (FCS_IP's 0x1200) and then follows the subject
//                   (0x1202) while S1 stays down (take.mjs S-FCSREQ); S1's release ends it; at S2 the library's stop
//                   ends it and a picture is taken, after which it follows again until S1's release; and again. The
//                   controls: without the area the choice stops the session by name; with the following's end never
//                   given (the mutant caf-noend) S2 takes no picture, TAKE_FOCUS waiting for it
// Run alone: node emu/test/test_afmodes.mjs [units|session] (OM_EMU_MODEL for another body; exit 1 on a failure).
import { fileURLToPath } from 'node:url';
import { starNand } from '../src/lab/storage.mjs';
import { partNamed } from './testrun.mjs';

const MODE_FOCUS = 'MODE_FOCUS', C_AF = 1, STARRY_SKY = 11, AREA = 131072, CONTINUOUS = 0x1200, FOLLOW = 0x1202;
const PANEL = ['ok', 'wait:300', 'down'], LEAVE = ['wait:500', 'ok', 'wait:500'];

export function starUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`starNand: ${what}`); };
  const word = (v) => [v & 255, v >> 8 & 255, v >> 16 & 255, v >>> 24];
  // a load at o whose getters lie at o + 0x80 and + 0xa0, called in the 32-bit form or the 16-bit one
  const put = (b, o, wide, ret = 0xDE) => {
    const call = (at, to) => (wide ? [0xDD, ...word(to - at), 0, 0] : [0xCD, (to - at) & 255, (to - at) >> 8 & 255, 0, 0]);
    const code = [0xFC, 0xA8, ...word(0xA0001000), 0xA0, 0, 0xC9, 0x30];
    code.push(...call(o + code.length, o + 0x80), 0xF1, 0xE2);
    code.push(...call(o + code.length, o + 0xA0), 0x99, 0xFC, 0xA0, ...word(0xA0002000), 0xFC, 0xCD, 0, 2, 1, 0);
    b.set(code, o);
    b.set([0xFC, 0xCC, ...word(0x12340000), ret, 0, 0], o + 0x80);
    b.set([0xFC, 0xCC, ...word(0x8000), 0xDE, 0, 0], o + 0xA0);
    return b;
  };
  const image = () => new Uint8Array(0x800).fill(0xCB);
  for (const wide of [true, false]) ok(JSON.stringify(starNand(put(image(), 0x101, wide))) === JSON.stringify({ at: 0x12340000, size: 0x8000 }), `the ${wide ? 32 : 16}-bit calls: ${JSON.stringify(starNand(put(image(), 0x101, wide)))}`);
  ok(starNand(image()) === null && starNand(put(image(), 0x101, true, 0xDF)) === null, 'no load, or a getter of another form: none');
  let two = null;
  try { starNand(put(put(image(), 0x101, true), 0x401, false)); } catch (e) { two = e; }
  ok(/2 loads of the starry sky AF's NAND area/.test(two?.message ?? ''), `two loads: ${two}`);
  return { checks, bad };
}

export async function afModesSession() {
  const { openSession } = await import('../host/session.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  const open = async (prepare = () => {}) => {
    const s = await openSession({ settle: 600 }), p = s.player.session;
    prepare(p);
    const steps = (list) => { for (const t of list) { const r = s.step(t); if (!r.ok) return `${t}: ${r.error}`; } return null; };
    // `list` run: its error, the pictures it took, the AFs' results, the C-AF's followings that ended and whether one runs
    const run = (list) => { const n = p.camapp.card_images(), k = p.camapp.take.fcs_results.length, f = p.camapp.take.fcs_follows.length, error = steps(list); return { error, pictures: p.camapp.card_images() - n, afs: p.camapp.take.fcs_results.slice(k), followed: p.camapp.take.fcs_follows.slice(f), runs: p.camapp.take.fcs_loop !== null }; };
    return { s, p, steps, run, mode: () => s.step(`setting:${MODE_FOCUS}`).setting?.value };
  };
  const text = (o) => JSON.stringify({ ...o, afs: o.afs.map((a) => [`0x${a.command.toString(16)}`, a.status, a.ended]) });
  const SHOT = ['s2:down', 'wait:700', 's2:up', 's1:up', 'wait:1200'], CHART = ['scene:on', 'scene:preset=chart', 'wait:500'];
  let x = null;
  try {
    x = await open();
    let { p, steps, run, mode } = x;
    ok(steps(CHART) === null && mode() === 0, `the start: ${MODE_FOCUS} ${mode()}`);
    // the starry sky AF
    p.storage.log.length = 0;
    const star = [], nand = p.storage._nand.bind(p.storage);
    p.storage._nand = (h, r, prev) => { const n = p.storage.log.length, v = nand(h, r, prev); star.push(...p.storage.log.slice(n).filter(([k, d]) => k === 'nand' && /starry sky/.test(d)).map(([, d]) => d)); return v; };
    const chosen = steps([...PANEL, 'main_dial:-1', ...LEAVE]), area = p.storage.star_nand;
    ok(chosen === null && mode() === STARRY_SKY, `AF Mode's last choice: ${chosen ?? 'no stop'}, ${MODE_FOCUS} ${mode()}, not ${STARRY_SKY}`);
    ok(area?.bytes.length === AREA && star.length === 1 && new RegExp(`^read ${AREA} bytes`).test(star[0]), `the area read once, whole: ${JSON.stringify(star)}, ${area?.bytes.length} bytes`);
    const press = run(['s1:down', 'wait:700', 's1:up', 'wait:500']), shot = run(['s1:down', 'wait:500', ...SHOT]);
    ok(press.error === null && press.pictures === 0 && !press.afs.length && !press.runs, `starry sky AF, a half press: ${text(press)}`);
    ok(shot.error === null && shot.pictures === 1, `starry sky AF, S2: ${text(shot)}, not one picture`);
    // the access's write and a read back, through the image's access
    const { A } = await import('../src/fw/model.mjs'), access = A(0x500022C2), lab = p.lab, buf = lab.alloc(Uint8Array.of(1, 2, 3, 4), 4), back = lab.alloc(new Uint8Array(4), 4);
    if (area) {
      const { read, write } = p.storage.f.nand;
      lab.call(access, { d0: 4, d1: write, a0: buf, a1: area.at + 8 }, null, null, 2000000);
      lab.call(access, { d0: 4, d1: read, a0: back, a1: area.at + 8 }, null, null, 2000000);
      ok([...lab.sim.read(back, 4)].join() === '1,2,3,4' && area.bytes[7] === 0xFF && area.bytes[12] === 0xFF, `written and read back: ${[...lab.sim.read(back, 4)]}`);
    }
    // C-AF: on past S-AF
    // (the panel opens on the item it was left on)
    let caf = steps(['ok', 'wait:500']);
    for (let k = 0; k < 4 && caf === null && mode() !== C_AF; k++) caf = steps(['main_dial:+1', 'wait:500']);
    caf ??= steps(LEAVE);
    ok(caf === null && mode() === C_AF, `AF Mode at C-AF: ${caf ?? 'no stop'}, ${MODE_FOCUS} ${mode()}, not ${C_AF}`);
    const one = (o) => o.error === null && o.pictures === 0 && o.afs.length === 1 && o.afs[0].command === CONTINUOUS && o.afs[0].status === 0 && o.afs[0].ended && !o.followed.length;
    // the followings that ended, by the stop flags that ended them: 0 the abort's (S1's release), 3 the stop's (S2)
    const left = (o, ...flags) => o.error === null && !o.afs.length && !o.runs && o.followed.every((f) => f.command === FOLLOW && f.ended && f.flags.length === 1) && o.followed.map((f) => f.flags[0] - abort).join() === flags.join();
    const down = run(['s1:down', 'wait:700']), up = run(['s1:up', 'wait:500']), abort = up.followed[0]?.flags[0];
    ok(one(down) && down.runs && left(up, 0) && up.pictures === 0, `C-AF, a half press: down ${text(down)}, up ${text(up)}`);
    for (const what of ['S2', 'S2 again']) {
      const o = run(['s1:down', 'wait:500']), b = run(SHOT);                         // (after the picture it follows again, to S1's release)
      ok(one(o) && o.runs && left(b, 3, 0) && b.pictures === 1, `C-AF, ${what}: ${text(o)}, then ${text(b)}, not one picture and two followings`);
    }
    // the control: the following replied to at once, without its end
    p.opts.mutant = 'caf-noend';
    const c = run(['s1:down', 'wait:500']), d = run(SHOT);
    ok(one(c) && !c.runs && d.error === null && d.pictures === 0, `the mutant caf-noend: ${text(c)}, then S2 ${text(d)}, not none`);
    x.s.close();
    x = await open((q) => { q.storage.star_nand = null; });
    const stop = x.steps([...PANEL, 'main_dial:-1', 'wait:1000']);
    ok(/S-FSNAND: NAND access 0x10200 of 131072 bytes at flash 0x[0-9a-f]{8} .*only the file system's area/.test(stop ?? ''), `control: without the area: ${stop}`);
  } catch (e) { ok(false, `threw ${e.stack ?? e}`); } finally { x?.s.close(); }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.env.OM_EMU_CARD ??= 'off';
  const parts = { units: ['the starry sky AF\'s NAND area by rule', starUnits], session: ['the starry sky AF and C-AF', afModesSession] };
  partNamed(process.argv[2], Object.keys(parts));
  let failed = 0;
  for (const [k, [name, run]] of Object.entries(parts)) {
    if (process.argv[2] && process.argv[2] !== k) continue;
    const r = await run();
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
