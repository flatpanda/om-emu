// The live view comes back after the menu's close and after a shot, under play's default control where that is camapp 3
// (E143, E146, E147: src/lab/play.mjs _s_bgdraw and through_resend, docs/hle-gaps/4.2.md 4.2.11). A play session on the
// process's model with a moving scene, on the TFT and on the EVF, counts the distinct composites (the frames the page
// gets, not registers) of one lab second:
//   after the live view's attach, MENU in (at most one, the menu: a covered scene publishes no frame, play.mjs
//   scene_covered), MENU out (IMG2, the menu's background plane, off), a short S2 without a rec view (MODE_RECVIEW's
//   default 0), one with it (5: the rec view's own IMG2 comes and goes), MENU in and out again, and on E143's TFT PLAY
//   in and out: a moving picture each time but in the menu, with DMAEN's IMG1 bit on and its IMG2 bit off, and S-BGDRAW
//   not listed.
// On a body with the kind-2 VSC (E144's family, docs/hle-gaps/4.2.md 4.2.26) the same with --camapp 3, PLAY on each
// display, and IMG1's area as through_resend's guard reads it (play.mjs lv_area): the request's, and another one seen.
// Controls, on E143's and E144's TFT: the mutant bgdraw-stand-in (the GUI's background draw answered by the lab, as before) leaves
// IMG2 over the picture after the menu's close, one composite; the mutant through-no-resend has the picture after the
// menu and, IMG1 off since the shot's paint black, one composite after the shot.
//   node emu/test/test_lvmenu.mjs              (OM_EMU_MODEL=E146, E147, or E144, E139, E148 .. for those bodies)
const IMG1 = 0x20, IMG2 = 0x10, MOVING = 10;

export async function lvmenuSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  const { DEVICE } = await import('../src/lab/display.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  const old = BOARD.vsc.kind !== 1;
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const RECVIEW = settingNames(MODEL).id('MODE_RECVIEW');

  const run = (device, mutant, body) => {
    const name = `${MODEL} ${device}${mutant ? `, mutant ${mutant}` : ''}`;
    let shas = [];
    try {
      const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'auto', out: '<out>', no_wait_on_error: true, device, x_mutant: mutant, ...(old ? { camapp: 3, nvram: 'off' } : {}) },
        { ...env, onFrame: (w, h, raw, meta) => shas.push(meta.sha16) });
      pl.open_session();
      const s = pl.session;
      const idle = (ms) => {
        for (let t = 0; t < ms; t += 50) { const m = pl.marks(); s.idle_slice(s.lab.lab_time() + 50e6); pl.after_lab_time(m); }
      };
      const go = (inp) => {
        pl.apply({ ...inp, seq: ++pl.input_seq, t_wall: pl.wall() });
        if (pl.phase === 'error') throw pl.error;
        if (pl.input_error) throw new Error(pl.input_error);
      };
      const press = (id, settle) => { go({ type: 'key', id, action: 'down' }); idle(150); go({ type: 'key', id, action: 'up' }); idle(settle); };
      // one lab second: the distinct composites, and the channel's committed DMAEN at its end
      const second = () => {
        shas = [];
        idle(1000);
        // (kind 2: the enable word 0x030, whose bits have the same planes)
        const en = old ? s.lab.sim.m.devices.vsc.ch[DEVICE[device].channel].m[0x030 / 4] >>> 0 : s.lab.vsc.bank(DEVICE[device].channel, true).get('DMAEN');
        return { n: new Set(shas).size, en };
      };
      const show = (r) => `${r.n} composites in a lab second, DMAEN 0x${r.en?.toString(16)}`;
      const moves = (what) => { const r = second(); ok(r.n >= MOVING && (r.en & IMG1) && !(r.en & IMG2), `${name}, ${what}: the live view moves: ${show(r)}`); };
      const still = (what, bits) => { const r = second(); ok(r.n === 1 && (r.en & (IMG1 | IMG2)) === bits, `${name}, ${what}: ${show(r)}`); };
      idle(500);
      go({ type: 'scene', change: { preset: 'moving', liveview: true } });
      idle(300);
      moves('live view on');
      body({ pl, s, press, moves, still, second, show, name });
    } catch (e) { ok(false, `${name}: ${e.message.split('\n')[0]}`); }
  };
  const menu = ({ press, second, show, name }) => {
    press('menu', old ? 1900 : 900);                                                 // (E144 paints its menu's last frame after 900 ms)
    const r = second();
    ok(r.n <= 1 && (r.en & IMG2), `${name}, MENU in: the menu over its background plane: ${show(r)}`);
    press('menu', 900);
  };
  // a shot with the setting MODE_RECVIEW at `value`: one picture is taken; with the setting on, S-RECVIEW's hold comes
  // on, and is over at the end
  const shot = ({ press, s, name }, value) => {
    const recview = s.scene_recview, seen = [], before = s.camapp.images.length;
    if (value || old) s.step(`SET:${RECVIEW}=${value}`);             // (on some kind-2 bodies it is on in the blank store)
    s.scene_recview = function (on) { const r = recview.call(this, on); seen.push(s.recview_hold); return r; };
    press('s2', 1500);
    s.scene_recview = recview;
    ok(s.camapp.images.length === before + 1, `${name}: S2 takes one picture: ${s.camapp.images.length - before}`);
    ok(seen.includes(true) === !!value && !s.recview_hold,
      `${name}: the shot's rec view ${value ? 'came and is over' : 'is off'}: S-RECVIEW's hold ${seen.join(', ') || 'never set'}`);
  };

  // kind 2: IMG1's area words are the request's, and through_resend's guard sees another area
  const area = ({ s, name }) => {
    const { w } = s.lab.sim.m.devices.vsc.ch[DEVICE[s.device].channel], [a1, , a3] = s.lv.area, [width, height] = s.lv.geometry.size, kept = s.lv_area_kept(), was = w[0x0AC / 4];
    w[0x0AC / 4] = was - 8;
    const other = s.lv_area_kept();
    w[0x0AC / 4] = was;
    ok(s.lv.area.length === 3 && (a1 & 0xFFFF) === width && a3 === height && kept && !other, `${name}: IMG1's area ${s.lv.area.map((x) => x.toString(16))} for ${width} x ${height}, kept ${kept}, another one ${other}`);
  };

  for (const device of ['tft', 'evf']) {
    if (device === 'evf' && !MODEL_INFO.panels.evf) continue;
    run(device, null, (t) => {
      if (old) area(t);
      menu(t); t.moves('after MENU in and out');
      shot(t, 0); t.moves('after S2');
      shot(t, 5); t.moves('after S2 and its rec view');
      menu(t); t.moves('after MENU in and out again');
      if (old || (MODEL === 'E143' && device === 'tft')) { t.press('play', 1500); t.press('play', 1500); t.moves('after PLAY in and out'); }
      ok(!t.pl.stand_ins_in_use().includes('S-BGDRAW'), `${t.name}: S-BGDRAW is not listed`);
    });
  }
  if (MODEL === 'E143' || MODEL === 'E144') {
    run('tft', 'bgdraw-stand-in', (t) => {
      menu(t); t.still('after MENU in and out: the background plane stays over the picture (control)', IMG1 | IMG2);
      ok(t.pl.stand_ins_in_use().includes('S-BGDRAW'), `${t.name}: S-BGDRAW is listed`);
    });
    run('tft', 'through-no-resend', (t) => {
      menu(t); t.moves('after MENU in and out');
      shot(t, 0); t.still('after S2: IMG1 stays off (control)', 0);
    });
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await lvmenuSession();
  console.log(`live view after the menu and a shot: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
