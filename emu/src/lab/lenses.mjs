// The lenses the lab can put on the mount: S-LENS writes one into the lens driver's record (camapp.mjs lens_mount),
// S-LENSMCU answers the driver's frames as one (lensmcu.mjs), and S-SCENE's thin lens keeps to its focal range and its
// widest aperture at each focal length (scene.mjs mountLens). Pure JS (no node imports): it runs in the browser Worker
// as well as in node. The lens option (env.lens_model, node's OM_EMU_LENS_MODEL, the page's ?lens_model=) picks one by
// its key. Without it the lab mounts the M.Zuiko 12-40mm F2.8 PRO, as it always has, and S-SCENE's thin lens is not
// tied to it: the scene's focal length and aperture stay free (play.mjs lens_asked).
//
// The catalogue is the main Micro Four Thirds lenses with electrical contacts and a LensType ID: Olympus / OM System,
// Panasonic / Leica, Sigma and Tamron (a manual lens, which tells the body nothing, has no place here; neither has the
// Lumix 12.5mm F12 3D, whose two images the scene does not model). A lens updated without a change to its focal
// lengths and apertures (a new coating, sealing, a stabiliser, a restyle) is one entry, its versions in the name
// ("I, II"), with the ID exiftool gives the version named first.
//
// A lens, as the table below gives it (lens()):
// - key: brand, focal range and widest f-numbers ('olympus-12-40-2.8'), what the lens option takes;
// - brand: the group the pages list it under; name: its full name with the brand, what the pages show;
// - record: what S-LENS writes as the record's L_NAME[] (at most 31 characters and its end): the lens model's name in
//   the style of the EXIF LensModel each brand's lenses report (I: no lens's own L_NAME[] is read); the 12-40's is the
//   name the lab wrote before the catalogue;
// - id: the record's L_ID[] (6 bytes), exiftool Olympus.pm's LensType "make model submodel" (hex) as
//   [make, 0, model, submodel, 0, 0]: the 12-40's "0 19 10" is the lens table entry 0x1019 (E143's 0x506ea4f3);
//   make 0 Olympus / OM System, 1 Sigma, 2 Panasonic / Leica, 5 Tamron;
// - points: the widest f-number the source gives, [focal mm, N] at one focal length or [from mm, to mm, N] over a
//   range (a prime's or a constant-aperture zoom's whole range is one);
// - narrow: the narrowest f-number, the same at every focal length (the specification's);
// - source: where the points come from: Imaging Resource's (SLRgear's) review table of the widest aperture per focal
//   length, Camera Labs' review, a user's own lens (the Lumix 12-60 F3.5-5.6 and the M.Zuiko 150-600: the camera's
//   widest f-number at every focal length where it changes), or the maker's specification, which gives only the two
//   ends;
// - steps: the zoom steps' focal lengths where they are given and not derived: the 12-40's, the default lens, are those
//   the lab had before the catalogue, so that a session without a lens option is the same (25 mm, S-SCENE's default, is
//   one);
// - power: whether the zoom is a motor's, run by a lever on the lens (POWER_ZOOMS, below the table), which S-ZOOMDRV
//   stands for (zoomdrv.mjs).
// From these: zoom, the zoom steps' focal lengths in mm (L_ZMENCdiv steps, at most 32: every focal length a point
// names, the ends, and between them steps about 15 % apart; a prime has one); wide, the widest f-number at each step;
// est, whether that value is estimated: a step a point covers has the source's value, est false; a step between two
// points has the value interpolated geometrically between them (log N linear in log f), est true, which the pages
// mark as estimated. How many zoom steps a lens reports, and the widest f-number between the points, are I.

// APEX x 256, the unit the driver keeps apertures in (Av = 2 log2 N; F2.8 761, F22 2283, the unit 0x5057379f
// converts), and back
export const apexOf = (n) => Math.round(512 * Math.log2(n));
export const fnumberOf = (av) => 2 ** (av / 512);

export const MAX_ZOOM_STEPS = 32;          // the characteristics block's n (lensmcu.mjs id 64)
export const RECORD_NAME_CHARS = 31;       // L_NAME[32] with its end
const STEP_RATIO = 1.15, NEAR_RATIO = 1.05;

const OLY = 'Olympus / OM System', PANA = 'Panasonic / Leica', SIGMA = 'Sigma', TAMRON = 'Tamron';
const IR = 'Imaging Resource review', SPEC = 'maker specification';

// [key, brand, name, record, [make, model], points, narrow, source, steps?]
const TABLE = [
  // Olympus / OM System zooms
  ['olympus-7-14-2.8', OLY, 'Olympus M.Zuiko Digital ED 7-14mm F2.8 PRO', 'OLYMPUS M.7-14mm F2.8', [0, 0x23], [[7, 14, 2.8]], 22, SPEC],
  ['olympus-8-25-4', OLY, 'Olympus M.Zuiko Digital ED 8-25mm F4.0 PRO', 'OLYMPUS M.8-25mm F4.0', [0, 0x36], [[8, 25, 4]], 22, SPEC],
  ['olympus-9-18-4-5.6', OLY, 'Olympus M.Zuiko Digital ED 9-18mm F4.0-5.6', 'OLYMPUS M.9-18mm F4.0-5.6', [0, 0x04], [[9, 4], [11, 4.4], [14, 4.9], [18, 5.6]], 22, IR],
  ['olympus-12-40-2.8', OLY, 'Olympus M.Zuiko Digital ED 12-40mm F2.8 PRO (I, II)', '12-40mm F2.8 PRO', [0, 0x19], [[12, 40, 2.8]], 22, SPEC, [12, 14, 17, 20, 25, 30, 35, 40]],
  ['olympus-12-45-4', OLY, 'Olympus M.Zuiko Digital ED 12-45mm F4.0 PRO', 'OLYMPUS M.12-45mm F4.0', [0, 0x34], [[12, 45, 4]], 22, SPEC],
  ['olympus-12-50-3.5-6.3', OLY, 'Olympus M.Zuiko Digital ED 12-50mm F3.5-6.3 EZ', 'OLYMPUS M.12-50mm F3.5-6.3', [0, 0x10], [[12, 3.5], [25, 5.1], [50, 6.3]], 22, IR],
  ['olympus-12-100-4', OLY, 'Olympus M.Zuiko Digital ED 12-100mm F4.0 IS PRO', 'OLYMPUS M.12-100mm F4.0', [0, 0x26], [[12, 100, 4]], 22, SPEC],
  ['olympus-12-200-3.5-6.3', OLY, 'Olympus M.Zuiko Digital ED 12-200mm F3.5-6.3', 'OLYMPUS M.12-200mm F3.5-6.3', [0, 0x32], [[12, 3.5], [25, 4.7], [42, 5.4], [70, 6.1], [100, 6.2], [200, 6.3]], 22, IR],
  ['olympus-14-42-3.5-5.6', OLY, 'Olympus M.Zuiko Digital ED 14-42mm F3.5-5.6', 'OLYMPUS M.14-42mm F3.5-5.6', [0, 0x01], [[14, 3.5], [18, 3.9], [25, 4.4], [35, 5.2], [42, 5.6]], 22, IR],
  ['olympus-14-42-3.5-5.6-ii', OLY, 'Olympus M.Zuiko Digital 14-42mm F3.5-5.6 (II, II R)', 'OLYMPUS M.14-42mm F3.5-5.6 II', [0, 0x09], [[14, 3.5], [18, 3.9], [25, 4.4], [35, 5.2], [42, 5.6]], 22, IR],
  ['olympus-14-42-3.5-5.6-ez', OLY, 'Olympus M.Zuiko Digital ED 14-42mm F3.5-5.6 EZ', 'OLYMPUS M.14-42mm F3.5-5.6 EZ', [0, 0x21], [[14, 3.5], [28, 5], [42, 5.6]], 22, IR],
  ['olympus-14-150-4-5.6', OLY, 'Olympus M.Zuiko Digital ED 14-150mm F4.0-5.6 (I, II)', 'OLYMPUS M.14-150mm F4.0-5.6', [0, 0x03], [[14, 4], [25, 4.7], [45, 5.4], [70, 5.4], [100, 150, 5.6]], 22, IR],
  ['olympus-40-150-2.8', OLY, 'Olympus M.Zuiko Digital ED 40-150mm F2.8 PRO', 'OLYMPUS M.40-150mm F2.8', [0, 0x20], [[40, 150, 2.8]], 22, SPEC],
  ['olympus-40-150-4', OLY, 'OM System M.Zuiko Digital ED 40-150mm F4.0 PRO', 'OM SYSTEM M.40-150mm F4.0', [0, 0x37], [[40, 150, 4]], 22, SPEC],
  ['olympus-40-150-4-5.6', OLY, 'Olympus M.Zuiko Digital ED 40-150mm F4.0-5.6 (R, first version)', 'OLYMPUS M.40-150mm F4.0-5.6 R', [0, 0x14], [[40, 4], [49, 4.2], [70, 4.6], [100, 5], [150, 5.6]], 22, IR],
  ['olympus-50-200-2.8', OLY, 'OM System M.Zuiko Digital ED 50-200mm F2.8 IS PRO', 'OM SYSTEM M.50-200mm F2.8', [0, 0x41], [[50, 200, 2.8]], 22, SPEC],
  ['olympus-75-300-4.8-6.7', OLY, 'Olympus M.Zuiko Digital ED 75-300mm F4.8-6.7 (II, first version)', 'OLYMPUS M.75-300mm F4.8-6.7 II', [0, 0x18], [[75, 4.8], [100, 5.1], [150, 5.6], [200, 6.1], [300, 6.7]], 22, IR],
  ['olympus-100-400-5-6.3', OLY, 'Olympus M.Zuiko Digital ED 100-400mm F5.0-6.3 IS (I, II)', 'OLYMPUS M.100-400mm F5.0-6.3', [0, 0x35], [[100, 5], [400, 6.3]], 22, SPEC],
  ['olympus-150-400-4.5', OLY, 'Olympus M.Zuiko Digital ED 150-400mm F4.5 TC1.25x IS PRO', 'OLYMPUS M.150-400mm F4.5', [0, 0x33], [[150, 400, 4.5]], 22, SPEC],
  // (a user's own lens, as the Lumix 12-60 F3.5-5.6's below)
  ['olympus-150-600-5-6.3', OLY, 'OM System M.Zuiko Digital ED 150-600mm F5.0-6.3 IS', 'OM SYSTEM M.150-600mm F5.0-6.3', [0, 0x40],
    [[150, 157, 5], [158, 172, 5.2], [173, 184, 5.3], [185, 199, 5.4], [200, 219, 5.5], [220, 239, 5.6], [240, 273, 5.7], [274, 299, 5.8],
      [300, 341, 5.9], [342, 372, 6], [373, 428, 6.1], [429, 472, 6.2], [473, 600, 6.3]], 22, 'measured on a user\'s lens'],
  // Olympus / OM System primes
  ['olympus-8-1.8-fisheye', OLY, 'Olympus M.Zuiko Digital ED 8mm F1.8 Fisheye PRO', 'OLYMPUS M.8mm F1.8', [0, 0x25], [[8, 1.8]], 22, SPEC],
  ['olympus-12-2', OLY, 'Olympus M.Zuiko Digital ED 12mm F2.0', 'OLYMPUS M.12mm F2.0', [0, 0x07], [[12, 2]], 22, SPEC],
  ['olympus-17-1.2', OLY, 'Olympus M.Zuiko Digital ED 17mm F1.2 PRO', 'OLYMPUS M.17mm F1.2', [0, 0x29], [[17, 1.2]], 16, SPEC],
  ['olympus-17-1.8', OLY, 'Olympus M.Zuiko Digital 17mm F1.8', 'OLYMPUS M.17mm F1.8', [0, 0x16], [[17, 1.8]], 22, SPEC],
  ['olympus-17-2.8', OLY, 'Olympus M.Zuiko Digital 17mm F2.8', 'OLYMPUS M.17mm F2.8', [0, 0x02], [[17, 2.8]], 22, SPEC],
  ['olympus-20-1.4', OLY, 'OM System M.Zuiko Digital ED 20mm F1.4 PRO', 'OM SYSTEM M.20mm F1.4', [0, 0x38], [[20, 1.4]], 16, SPEC],
  ['olympus-25-1.2', OLY, 'Olympus M.Zuiko Digital ED 25mm F1.2 PRO', 'OLYMPUS M.25mm F1.2', [0, 0x28], [[25, 1.2]], 16, SPEC],
  ['olympus-25-1.8', OLY, 'Olympus M.Zuiko Digital 25mm F1.8', 'OLYMPUS M.25mm F1.8', [0, 0x22], [[25, 1.8]], 22, SPEC],
  ['olympus-30-3.5-macro', OLY, 'Olympus M.Zuiko Digital ED 30mm F3.5 Macro', 'OLYMPUS M.30mm F3.5 Macro', [0, 0x27], [[30, 3.5]], 22, SPEC],
  ['olympus-45-1.2', OLY, 'Olympus M.Zuiko Digital ED 45mm F1.2 PRO', 'OLYMPUS M.45mm F1.2', [0, 0x30], [[45, 1.2]], 16, SPEC],
  ['olympus-45-1.8', OLY, 'Olympus M.Zuiko Digital 45mm F1.8', 'OLYMPUS M.45mm F1.8', [0, 0x11], [[45, 1.8]], 22, SPEC],
  ['olympus-60-2.8-macro', OLY, 'Olympus M.Zuiko Digital ED 60mm F2.8 Macro', 'OLYMPUS M.60mm F2.8 Macro', [0, 0x12], [[60, 2.8]], 22, SPEC],
  ['olympus-75-1.8', OLY, 'Olympus M.Zuiko Digital ED 75mm F1.8', 'OLYMPUS M.75mm F1.8', [0, 0x15], [[75, 1.8]], 22, SPEC],
  ['olympus-90-3.5-macro', OLY, 'OM System M.Zuiko Digital ED 90mm F3.5 Macro IS PRO', 'OM SYSTEM M.90mm F3.5 Macro', [0, 0x39], [[90, 3.5]], 22, SPEC],
  ['olympus-300-4', OLY, 'Olympus M.Zuiko Digital ED 300mm F4.0 IS PRO', 'OLYMPUS M.300mm F4.0', [0, 0x24], [[300, 4]], 22, SPEC],
  // Panasonic / Leica zooms
  ['panasonic-7-14-4', PANA, 'Panasonic Lumix G Vario 7-14mm F4.0 Asph.', 'LUMIX G VARIO 7-14/F4.0', [2, 0x04], [[7, 14, 4]], 22, SPEC],
  ['leica-8-18-2.8-4', PANA, 'Panasonic Leica DG Vario-Elmarit 8-18mm F2.8-4.0 Asph.', 'LEICA DG 8-18/F2.8-4.0', [2, 0x35], [[8, 2.8], [12, 3.4], [18, 4]], 22, 'Camera Labs review (12 mm), maker specification (ends)'],
  ['leica-10-25-1.7', PANA, 'Panasonic Leica DG Vario-Summilux 10-25mm F1.7 Asph.', 'LEICA DG 10-25/F1.7', [2, 0x38], [[10, 25, 1.7]], 16, SPEC],
  ['panasonic-12-32-3.5-5.6', PANA, 'Panasonic Lumix G Vario 12-32mm F3.5-5.6 Asph. Mega OIS', 'LUMIX G VARIO 12-32/F3.5-5.6', [2, 0x20], [[12, 3.5], [32, 5.6]], 22, SPEC],
  ['panasonic-12-35-2.8', PANA, 'Panasonic Lumix G X Vario 12-35mm F2.8 Asph. Power OIS (I, II)', 'LUMIX G X VARIO 12-35/F2.8', [2, 0x15], [[12, 35, 2.8]], 22, SPEC],
  ['leica-12-60-2.8-4', PANA, 'Panasonic Leica DG Vario-Elmarit 12-60mm F2.8-4.0 Asph. Power OIS', 'LEICA DG 12-60/F2.8-4.0', [2, 0x30], [[12, 2.8], [60, 4]], 22, SPEC],
  // (a user's own lens, the widest f-number the camera shows at each focal length: each value from its focal length to
  // the next one's)
  ['panasonic-12-60-3.5-5.6', PANA, 'Panasonic Lumix G Vario 12-60mm F3.5-5.6 Asph. Power OIS', 'LUMIX G VARIO 12-60/F3.5-5.6', [2, 0x28],
    [[12, 12, 3.5], [13, 14, 3.6], [15, 16, 3.7], [17, 17, 3.8], [18, 19, 3.9], [20, 21, 4.1], [22, 22, 4.2], [23, 24, 4.3], [25, 27, 4.5],
      [28, 29, 4.7], [30, 31, 4.9], [32, 32, 5], [33, 34, 5.1], [35, 35, 5.2], [36, 37, 5.3], [38, 39, 5.4], [40, 42, 5.5], [43, 60, 5.6]], 22,
    'measured on a user\'s lens'],
  ['panasonic-14-42-3.5-5.6', PANA, 'Panasonic Lumix G Vario 14-42mm F3.5-5.6 Asph. Mega OIS', 'LUMIX G VARIO 14-42/F3.5-5.6', [2, 0x07], [[14, 3.5], [18, 4.1], [25, 4.6], [36, 5.3], [42, 5.6]], 22, IR],
  ['panasonic-14-42-3.5-5.6-ii', PANA, 'Panasonic Lumix G Vario 14-42mm F3.5-5.6 II Asph. Mega OIS', 'LUMIX G VARIO 14-42/F3.5-5.6II', [2, 0x18], [[14, 3.5], [18, 4], [25, 5.3], [36, 5.5], [42, 5.6]], 22, IR],
  ['panasonic-14-42-3.5-5.6-pz', PANA, 'Panasonic Lumix G X Vario PZ 14-42mm F3.5-5.6 Asph. Power OIS', 'LUMIX G X PZ 14-42/F3.5-5.6', [2, 0x14], [[14, 3.5], [25, 4.9], [42, 5.6]], 22, IR],
  ['panasonic-14-45-3.5-5.6', PANA, 'Panasonic Lumix G Vario 14-45mm F3.5-5.6 Asph. Mega OIS', 'LUMIX G VARIO 14-45/F3.5-5.6', [2, 0x01], [[14, 17, 3.5], [18, 24, 4], [25, 34, 4.9], [35, 44, 5.5], [45, 5.6]], 22, IR],
  ['panasonic-14-140-3.5-5.6', PANA, 'Panasonic Lumix G Vario 14-140mm F3.5-5.6 Asph. Power OIS (I, II)', 'LUMIX G VARIO 14-140/F3.5-5.6', [2, 0x19], [[14, 18, 3.5], [19, 25, 3.7], [26, 33, 4.2], [34, 45, 4.5], [46, 68, 4.9], [69, 96, 5.4], [97, 140, 5.6]], 22, IR],
  ['panasonic-14-140-4-5.8', PANA, 'Panasonic Lumix G Vario HD 14-140mm F4.0-5.8 Asph. Mega OIS', 'LUMIX G VARIO 14-140/F4.0-5.8', [2, 0x03], [[14, 17, 4], [18, 24, 4.3], [25, 31, 4.7], [32, 47, 5], [48, 69, 5.5], [70, 140, 5.8]], 22, IR],
  ['panasonic-35-100-2.8', PANA, 'Panasonic Lumix G X Vario 35-100mm F2.8 Power OIS (I, II)', 'LUMIX G X VARIO 35-100/F2.8', [2, 0x17], [[35, 100, 2.8]], 22, SPEC],
  ['panasonic-35-100-4-5.6', PANA, 'Panasonic Lumix G Vario 35-100mm F4.0-5.6 Asph. Mega OIS', 'LUMIX G VARIO 35-100/F4.0-5.6', [2, 0x23], [[35, 4], [50, 4.9], [70, 5.5], [100, 5.6]], 22, IR],
  ['panasonic-45-150-4-5.6', PANA, 'Panasonic Lumix G Vario 45-150mm F4.0-5.6 Asph. Mega OIS', 'LUMIX G VARIO 45-150/F4.0-5.6', [2, 0x16], [[45, 4], [150, 5.6]], 22, SPEC],
  ['panasonic-45-175-4-5.6-pz', PANA, 'Panasonic Lumix G X Vario PZ 45-175mm F4.0-5.6 Asph. Power OIS', 'LUMIX G X PZ 45-175/F4.0-5.6', [2, 0x13], [[45, 4], [175, 5.6]], 22, SPEC],
  ['panasonic-45-200-4-5.6', PANA, 'Panasonic Lumix G Vario 45-200mm F4.0-5.6 Mega OIS (I, II)', 'LUMIX G VARIO 45-200/F4.0-5.6', [2, 0x02], [[45, 60, 4], [61, 71, 4.1], [72, 102, 4.3], [103, 146, 4.7], [148, 199, 5.2], [200, 5.6]], 22, IR],
  ['leica-50-200-2.8-4', PANA, 'Panasonic Leica DG Vario-Elmarit 50-200mm F2.8-4.0 Asph. Power OIS', 'LEICA DG 50-200/F2.8-4.0', [2, 0x37], [[50, 2.8], [200, 4]], 22, SPEC],
  ['panasonic-100-300-4-5.6', PANA, 'Panasonic Lumix G Vario 100-300mm F4.0-5.6 Mega OIS (I, II)', 'LUMIX G VARIO 100-300/F4.0-5.6', [2, 0x09], [[100, 4], [300, 5.6]], 22, SPEC],
  ['leica-100-400-4-6.3', PANA, 'Panasonic Leica DG Vario-Elmar 100-400mm F4.0-6.3 Asph. Power OIS (I, II)', 'LEICA DG 100-400/F4.0-6.3', [2, 0x27], [[100, 4], [200, 5.1], [300, 5.7], [400, 6.3]], 22, IR],
  ['leica-25-50-1.7', PANA, 'Panasonic Leica DG Vario-Summilux 25-50mm F1.7 Asph.', 'LEICA DG 25-50/F1.7', [2, 0x40], [[25, 50, 1.7]], 16, SPEC],
  // Panasonic / Leica primes
  ['panasonic-8-3.5-fisheye', PANA, 'Panasonic Lumix G Fisheye 8mm F3.5', 'LUMIX G FISHEYE 8/F3.5', [2, 0x08], [[8, 3.5]], 22, SPEC],
  ['leica-9-1.7', PANA, 'Panasonic Leica DG Summilux 9mm F1.7 Asph.', 'LEICA DG SUMMILUX 9/F1.7', [2, 0x41], [[9, 1.7]], 16, SPEC],
  ['leica-12-1.4', PANA, 'Panasonic Leica DG Summilux 12mm F1.4 Asph.', 'LEICA DG SUMMILUX 12/F1.4', [2, 0x29], [[12, 1.4]], 16, SPEC],
  ['panasonic-14-2.5', PANA, 'Panasonic Lumix G 14mm F2.5 Asph. (I, II)', 'LUMIX G 14/F2.5', [2, 0x10], [[14, 2.5]], 22, SPEC],
  ['leica-15-1.7', PANA, 'Panasonic Leica DG Summilux 15mm F1.7 Asph.', 'LEICA DG SUMMILUX 15/F1.7', [2, 0x22], [[15, 1.7]], 16, SPEC],
  ['panasonic-20-1.7', PANA, 'Panasonic Lumix G 20mm F1.7 Asph. (I, II)', 'LUMIX G 20/F1.7', [2, 0x05], [[20, 1.7]], 16, SPEC],
  ['leica-25-1.4', PANA, 'Panasonic Leica DG Summilux 25mm F1.4 Asph. (I, II)', 'LEICA DG SUMMILUX 25/F1.4', [2, 0x12], [[25, 1.4]], 16, SPEC],
  ['panasonic-25-1.7', PANA, 'Panasonic Lumix G 25mm F1.7 Asph.', 'LUMIX G 25/F1.7', [2, 0x26], [[25, 1.7]], 22, SPEC],
  ['panasonic-30-2.8-macro', PANA, 'Panasonic Lumix G Macro 30mm F2.8 Asph. Mega OIS', 'LUMIX G MACRO 30/F2.8', [2, 0x24], [[30, 2.8]], 22, SPEC],
  ['leica-42.5-1.2', PANA, 'Panasonic Leica DG Nocticron 42.5mm F1.2 Asph. Power OIS', 'LEICA DG NOCTICRON 42.5/F1.2', [2, 0x21], [[42.5, 1.2]], 16, SPEC],
  ['panasonic-42.5-1.7', PANA, 'Panasonic Lumix G 42.5mm F1.7 Asph. Power OIS', 'LUMIX G 42.5/F1.7', [2, 0x25], [[42.5, 1.7]], 22, SPEC],
  ['leica-45-2.8-macro', PANA, 'Panasonic Leica DG Macro-Elmarit 45mm F2.8 Asph. Mega OIS', 'LEICA DG MACRO-ELMARIT 45/F2.8', [2, 0x06], [[45, 2.8]], 22, SPEC],
  ['leica-200-2.8', PANA, 'Panasonic Leica DG Elmarit 200mm F2.8 Power OIS', 'LEICA DG ELMARIT 200/F2.8', [2, 0x36], [[200, 2.8]], 22, SPEC],
  // Sigma
  ['sigma-16-1.4', SIGMA, 'Sigma 16mm F1.4 DC DN | Contemporary', '16mm F1.4 DC DN | C', [1, 0x07], [[16, 1.4]], 16, SPEC],
  ['sigma-19-2.8', SIGMA, 'Sigma 19mm F2.8 DN | Art (EX DN)', '19mm F2.8 DN | A', [1, 0x04], [[19, 2.8]], 22, SPEC],
  ['sigma-30-1.4', SIGMA, 'Sigma 30mm F1.4 DC DN | Contemporary', '30mm F1.4 DC DN | C', [1, 0x06], [[30, 1.4]], 16, SPEC],
  ['sigma-30-2.8', SIGMA, 'Sigma 30mm F2.8 DN | Art (EX DN)', '30mm F2.8 DN | A', [1, 0x03], [[30, 2.8]], 22, SPEC],
  ['sigma-60-2.8', SIGMA, 'Sigma 60mm F2.8 DN | Art', '60mm F2.8 DN | A', [1, 0x05], [[60, 2.8]], 22, SPEC],
  // Tamron
  ['tamron-14-150-3.5-5.8', TAMRON, 'Tamron 14-150mm F3.5-5.8 Di III (C001)', '14-150mm F/3.5-5.8 Di III', [5, 0x01], [[14, 3.5], [150, 5.8]], 22, SPEC],
];

// the focal lengths and widest f-numbers the points give, as edges: a range's two ends, a point's one
const edgesOf = (points) => points.flatMap((p) => (p.length === 3 ? [[p[0], p[2]], [p[1], p[2]]] : [p])).sort((a, b) => a[0] - b[0]);
// the zoom steps: the edges' focal lengths and, between the ends, whole millimetres about STEP_RATIO apart (one within
// NEAR_RATIO of an edge left out: the edge stands for it). Over MAX_ZOOM_STEPS, the steps between inside a range the
// points cover give way first, the widest f-number there being known without them (a fine table, the Lumix 12-60's):
// as many as fit are kept, those farthest from the other steps first
function stepsOf(points, edges) {
  const lo = edges[0][0], hi = edges.at(-1)[0], set = new Set(edges.map((e) => e[0])), fill = [];
  for (let f = lo * STEP_RATIO; f < hi; f *= STEP_RATIO) {
    const r = Math.round(f);
    if (!set.has(r) && !edges.some(([e]) => Math.max(e, r) / Math.min(e, r) < NEAR_RATIO)) fill.push(r);
  }
  if (set.size + fill.length <= MAX_ZOOM_STEPS) return [...set, ...fill].sort((a, b) => a - b);
  const inRange = (f) => points.some((p) => p.length === 3 && p[0] < f && f < p[1]);
  const steps = [...set, ...fill.filter((f) => !inRange(f))], spare = fill.filter(inRange);
  while (steps.length < MAX_ZOOM_STEPS && spare.length) {
    const gap = (f) => Math.min(...steps.map((g) => Math.abs(g - f)));
    spare.sort((a, b) => gap(b) - gap(a));
    steps.push(spare.shift());
  }
  return steps.sort((a, b) => a - b);
}
// the widest f-number at focal f: [N, estimated]; a point or a range covering f gives its own, otherwise the
// geometric interpolation between the edges around f
function wideAt(points, edges, f) {
  for (const p of points) if (p.length === 3 ? p[0] <= f && f <= p[1] : p[0] === f) return [p.at(-1), false];
  const b = edges.findIndex((e) => e[0] > f), [fa, na] = edges[b - 1], [fb, nb] = edges[b];
  const n = na * (nb / na) ** (Math.log(f / fa) / Math.log(fb / fa));
  return [Math.round(n * 100) / 100, true];
}
// the power zooms: the 12-50's and the Lumix PZ lenses' lever, the 14-42 EZ's ring, which only commands its motor (the
// makers' specifications)
const POWER_ZOOMS = new Set(['olympus-12-50-3.5-6.3', 'olympus-14-42-3.5-5.6-ez', 'panasonic-14-42-3.5-5.6-pz', 'panasonic-45-175-4-5.6-pz']);

function lens([key, brand, name, record, [make, model], points, narrow, source, steps]) {
  const edges = edgesOf(points), zoom = steps ?? stepsOf(points, edges), at = zoom.map((f) => wideAt(points, edges, f));
  if (zoom.length > MAX_ZOOM_STEPS) throw new RangeError(`the lens ${key}: ${zoom.length} zoom steps, at most ${MAX_ZOOM_STEPS}`);
  if (record.length > RECORD_NAME_CHARS) throw new RangeError(`the lens ${key}: its record name ${JSON.stringify(record)} has more than ${RECORD_NAME_CHARS} characters`);
  return Object.freeze({
    key, brand, name, record, id: Object.freeze([make, 0x00, model, 0x10, 0x00, 0x00]),
    zoom: Object.freeze(zoom), wide: Object.freeze(at.map((a) => a[0])), est: Object.freeze(at.map((a) => a[1])),
    narrow, source, estimated: at.some((a) => a[1]), power: POWER_ZOOMS.has(key),
  });
}

// The built-in lens of the bodies without a mount (the TG-5, its industrial version and the TG-7), described apart from
// the catalogue: no other body can have it, and no lens option takes it. The three have the same: 4.5-18 mm (25-100 mm in
// 35 mm terms), F2.0 to F4.9 (the maker's specification; between the ends estimated), the narrowest F18 at the tele end
// (F8 at the wide end, not kept), a 1/2.3-inch sensor of 6.17 x 4.55 mm. Its zoom steps are the firmware's own, one a
// zoom number from 1 on, and are not kept here: a session reads them from the user's firmware at its start (play.mjs
// builtinSteps, in the table its focal length getter reads: fact lens.focal, src/fw/facts.mjs builtinFocal) and
// builtinLens makes the lens of them, in hundredths of a mm. test/test_zoom.mjs asks the getter for them one by one.
export const BUILTIN_LENSES = Object.freeze({
  E129: Object.freeze(['builtin-tg-5', 'TG-5 4.5-18mm F2.0-4.9']),
  E132: Object.freeze(['builtin-tg-5-industrial', 'TG-5 4.5-18mm F2.0-4.9']),
  E145: Object.freeze(['builtin-tg-7', 'TG-7 4.5-18mm F2.0-4.9']),
});
export const BUILTIN_RANGE = Object.freeze([450, 1800]);        // hundredths of a mm (the maker's 4.5-18 mm)
export function builtinLens(model, focal) {
  const [key, name] = BUILTIN_LENSES[model], [wide, tele] = BUILTIN_RANGE;
  if (focal[0] !== wide || focal.at(-1) !== tele || focal.some((f, i) => i > 0 && !(f > focal[i - 1]))) throw new RangeError(`the lens ${key}: zoom steps ${focal.join(', ')}, want them rising from ${wide} to ${tele}`);
  return Object.freeze({ ...lens([key, 'Olympus / OM System', name, name, [0, 0], [[wide / 100, 2], [tele / 100, 4.9]], 18, 'maker specification', focal.map((f) => f / 100)]),
    power: true, builtin: true, sensor_mm: Object.freeze([6.17, 4.55]) });
}

export const LENSES = Object.freeze(Object.fromEntries(TABLE.map((row) => [row[0], lens(row)])));
export const DEFAULT_LENS = 'olympus-12-40-2.8';
// the brands in the catalogue's order, for the pages' groups
export const BRANDS = Object.freeze([...new Set(TABLE.map((row) => row[1]))]);

// the lens of a key; a key the catalogue does not hold is an error that lists the keys
export function lensOf(key = DEFAULT_LENS) {
  if (!Object.hasOwn(LENSES, key)) throw new RangeError(`the lens model ${JSON.stringify(key)}: one of ${Object.keys(LENSES).join(', ')}`);
  return LENSES[key];
}
// the key a command line's lens names: a key, or a part of one that a single key has ('12-50'); '' for 'none', no lens
// asked for. Anything else is an error that names the keys having it
export function lensKeyOf(text) {
  const t = text.toLowerCase();
  if (t === 'none') return '';
  if (Object.hasOwn(LENSES, t)) return t;
  const has = Object.keys(LENSES).filter((k) => t && k.includes(t));
  if (has.length === 1) return has[0];
  throw new RangeError(has.length ? `${text}: one of ${has.join(', ')}` : `${text}: no such lens (--lens list shows them)`);
}
// the catalogue as --lens list prints it: a line per brand, then its lenses, key and name
export const lensLines = () => BRANDS.flatMap((b) => [b, ...Object.values(LENSES).filter((L) => L.brand === b).map((L) => `  ${L.key.padEnd(28)} ${L.name}`)]);
// the zoom step nearest focal_mm (the first of two at the same distance)
export function stepOf(lens, focal_mm) {
  let z = 0;
  lens.zoom.forEach((fl, i) => { if (Math.abs(fl - focal_mm) < Math.abs(lens.zoom[z] - focal_mm)) z = i; });
  return z;
}
// whether the widest f-number changes with the focal length
export const varies = (lens) => lens.wide.some((n) => n !== lens.wide[0]);
// a step's apertures as the driver keeps them: [widest, narrowest] in APEX x 256
export const apertures = (lens, z) => [apexOf(lens.wide[z]), apexOf(lens.narrow)];
// a step's focal length as the driver keeps it, in whole mm (L_FLenc: the 42.5mm primes' 43, I)
export const focalOf = (lens, z) => Math.round(lens.zoom[z]);
