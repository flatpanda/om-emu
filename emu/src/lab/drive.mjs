// The settings S-RELSEQ's release follows (camapp.mjs, control camapp 1; docs/hle-gaps/4.3.md 4.3.83). D, X.
// The rec view's time (19) has one id on every body (its name in the block of names of the bodies that have one:
// MODE_RECVIEW; src/fw/setnames.mjs), and its values are 0 none, 3 to 200 the time in 0.1 s (MODE_RECVIEW_0_3S ..
// _20S), 255 MODE_RECVIEW_AUTO (the playback opens)
export const MODE_RECVIEW = 19, RECVIEW_AUTO = 255, RECVIEW_UNIT_MS = 100;
