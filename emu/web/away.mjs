// The camera while a phone's browser is behind another app or tab (web/worker.mjs, asked by web/index.html where the
// pointer is a finger). A phone stops a hidden page when it likes, or drops it, and gives no notice; so lab time stops
// soon after the page is hidden, and goes on when it is shown again, unless the user had stopped it. Not at once: a
// kept card written to is saved first (src/lab/cardkeep.mjs saves it at rest, which the camera must reach by itself),
// for AWAY_MS at most, so what is dropped is on the card kept in the browser. H: AWAY_MS, POLL_MS.
export const AWAY_MS = 10000, POLL_MS = 100;

// paused(): whether lab time stands; dirty(): whether the card holds what is not kept yet; control(op): 'pause' or
// 'resume' to the player; soon(): the card's save is due at its next rest; now, setTimer, clearTimer: a clock
export function createAway({ paused, dirty, control, soon = () => {}, now = () => performance.now(), setTimer = setTimeout, clearTimer = clearTimeout }) {
  let timer = null, own = false;
  const look = (t0) => {
    timer = null;
    if (paused()) return;
    if (dirty() && now() - t0 < AWAY_MS) { timer = setTimer(() => look(t0), POLL_MS); return; }
    own = true;
    control('pause');
  };
  return {
    hidden() { if (timer !== null || own) return; if (dirty()) soon(); look(now()); },
    shown() {
      if (timer !== null) { clearTimer(timer); timer = null; }
      if (own) { own = false; control('resume'); }
    },
    get waiting() { return timer !== null; },
  };
}
