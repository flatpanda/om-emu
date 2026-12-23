// S-ZOOMDRV: the zoom motor. A power zoom lens (lenses.mjs power: the 12-50 EZ, the 14-42 EZ, the Lumix PZ 14-42 and
// PZ 45-175) has a lever that zooms while it is held; the scene input's zoom_drive is that lever: 1 toward the tele
// end, -1 toward the wide end, 0 let go. This module gives the focal length the motor has reached at a lab time.
// Nothing here is firmware evidence: the speed is assumed (A), one speed for every lens, ZOOM_SWEEP_NS from one end to
// the other with equal focal length ratios in equal times. The body's own command of a power zoom (its ZOOM task and
// speed setting) is not modelled (docs/hle-gaps/4.4.md 4.4.12). Pure JS (no node imports): it runs in the browser
// Worker as well as in node.
//
// The position is computed from the lab time the lever was pressed at and the focal length it was pressed at, never
// from the number of ticks, so a session and its --replay, whose idle slices differ, have the same focal lengths.

export const ZOOM_SWEEP_NS = 2000000000;   // end to end (A)
export const ZOOM_DIRS = [-1, 0, 1];

// { focal_mm, end }: where the motor is at now_ns on the lens m (a scene's mount: zoom, its steps), and whether it is
// at the end it runs to, where it stops. drive: { dir, from_ns, from_mm }. Whole mm, as the pages' slider
export function zoomDriveAt(m, drive, now_ns) {
  const lo = m.zoom[0], hi = m.zoom.at(-1), t = Math.max(0, now_ns - drive.from_ns) / ZOOM_SWEEP_NS;
  const mm = Math.round(drive.from_mm * (hi / lo) ** (drive.dir * t)), focal_mm = Math.min(hi, Math.max(lo, mm));
  return { focal_mm, end: focal_mm === (drive.dir > 0 ? hi : lo) };
}
