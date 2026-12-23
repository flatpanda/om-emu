// Interval Shooting in a play session (docs/hle-gaps/4.7.md 4.7.56): the SCPU interface's alarm channel B (src/dev/
// scpu.mjs) and the native handler of its IRQ 321 take the pictures. The menu turns it on (the camera's defaults: a
// picture a second, 100 of them), one S2 starts it, and no key is pressed after that.
//   intervalSession  the alarm IRQ attached by the SCPU init's own code (H-SCPUIRQ); three pictures or more on the
//                    card, one to a second (within a step), each after an alarm; the control: with IRQ 321's level
//                    register cleared (masked) after them the alarm stands and no picture follows for 2.5 s; unmasked,
//                    the alarm is taken and the pictures go on; MENU ends it: the channel stops, the setting is off
//                    and no picture follows for 2.5 s
//   node emu/test/test_interval.mjs      (OM_EMU_MODEL=E146 node emu/test/test_interval.mjs: another body)
const ON = 'wait:1500 menu wait:400 sub_dial:-1 sub_dial:-1 sub_dial:-1 wait:300 main_dial:+1 down ok ok down ok menu wait:400 menu wait:500';
const SLICE = 100, S = 1e9;

export async function intervalSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { openSession } = await import('../host/session.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  const { irq } = BOARD.scpu.timers;
  const s = await openSession({});
  try {
    const step = (t) => { const r = s.step(t); if (!r.ok) throw new Error(`${t}: ${r.error}`); return r; };
    const { scpu, intc } = s.player.session.lab.sim.m.devices, b = scpu.alarms[1];
    const pictures = () => step('card-ls').card.filter((f) => /\.JPG$/.test(f.path)).length;
    // the lab times (s) new pictures were first seen at while ms of lab time pass
    const run = (ms) => {
      const seen = [];
      let n = pictures();
      for (let t = 0; t < ms; t += SLICE) {
        const at = step(`wait:${SLICE}`).lab_ns / S, k = pictures();
        for (; n < k; n++) seen.push(at);
      }
      return seen;
    };
    const level = intc.level[0][irq];
    ok(level === 1 << 5, `IRQ ${irq}'s level register after the bring-up: 0x${level.toString(16)}, want level 5`);
    for (const t of ON.split(' ')) step(t);
    ok(step('setting:477').setting.value === 1, 'the menu turned Interval Shooting on');
    step('s1');
    ok(b.fired === 0 && pictures() === 0, `before S2: ${b.fired} alarms, ${pictures()} pictures`);
    step('s2');
    const seen = run(4000), gaps = seen.slice(1).map((t, i) => t - seen[i]);
    ok(seen.length >= 3, `without a key press, 4 s: pictures at ${seen.map((t) => t.toFixed(2)).join(' ')} s, want 3 or more`);
    ok(gaps.every((g) => Math.abs(g - 1) < 0.25), `the gaps between them: ${gaps.map((g) => g.toFixed(2)).join(' ')} s, want 1`);
    ok(b.fired >= seen.length, `${b.fired} alarms for ${seen.length} pictures`);
    // the control: the interrupt masked
    intc.bankWrite(0, 4 * irq, 0, 4, false);
    run(500);                                       // (a picture under way when the mask went up)
    const masked = run(2500);
    ok(masked.length === 0 && b.done === 1 && intc.line[irq] === 1, `control, IRQ ${irq} masked: ${masked.length} pictures in 2.5 s, the done word ${b.done}, the line ${intc.line[irq]}`);
    intc.bankWrite(0, 4 * irq, level, 4, false);
    const again = run(2500);
    ok(again.length >= 2, `unmasked: ${again.length} pictures in 2.5 s, want 2 or more`);
    step('menu');
    ok(step('setting:477').setting.value === 0 && b.due === null && b.ctl === 0, `MENU ends it: the setting ${step('setting:477').setting.value}, the channel's control word ${b.ctl}`);
    const after = run(2500);
    ok(after.length === 0 && step('wait:50').gui === 'SS_COMMON/ID_ST_CA_REQ_DISP', `after MENU: ${after.length} pictures in 2.5 s, on ${step('wait:50').gui}`);
  } catch (e) { checks++; bad.push(e.message.slice(0, 800)); } finally { s.close?.(); }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await intervalSession();
  console.log(`Interval Shooting in play: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
