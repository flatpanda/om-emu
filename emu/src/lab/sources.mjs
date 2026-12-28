// What a picture the lab shows is, said at the picture, in words, where the lab already knows it: the frame on the
// page's screen and in a scripted session's shot (host/session.mjs: the shot record's source), and a picture the lab
// took in the Card panel. Provenance only: every sentence restates what the stand-ins' rows already say
// (src/lab/playui.mjs STAND_INS S-SCENE, S-RECVIEW, S-PLAYVIEW, S-RECFILE, S-JPEGENC, S-RAWFRAME, S-ORFSCENE, S-CIC, H-TAKEFILLS,
// S-EXIFPRM); nothing here changes what is drawn. The two pages (web/play.html, web/index.html) say these through
// web/ui.mjs showSources, which imports the two functions below.
// - a frame is the lab's: the VSC model's composite of the planes the firmware programmed for the shown device, never a
//   capture of a panel. Once a scene input has turned S-SCENE's live view on in the session (the player's scene_used,
//   which stays: S-SCENE among the stand-ins in use), what its image plane holds is S-SCENE's: the drawn scene, a
//   picture of the user's own where one was put before the lens (scenephoto.mjs) (the live view; the frame S-RECVIEW
//   holds for the rec view), or black (the live view turned off again, the through image stopped under S-THROUGH:
//   src/lab/play.mjs scene_blank, scene_frame). Before that it holds no live-view image. In playback it holds the file
//   of the picture shown, decoded (S-PLAYVIEW, or the native play module).
// - a picture taken in the session has the lab's pixels (S-SCENE's frame at the capture, black without the live view: with
//   --jpeg full, the players' default, at the picture's own size with all its detail, src/lab/jpegfull.mjs; with blocks
//   each 8 x 8 block its mean, src/lab/jpeg.mjs), under the firmware's own file header where its recorder runs
//   (S-JPEGENC) and as the lab's whole file elsewhere (S-RECFILE, no EXIF). The header's Exif is said by the route that
//   ran (src/lab/rec.mjs exif_param; the recorder's stand-ins are listed once they ran): TAKE_MAIN's own fills of the
//   shot's record on TAKE's native still route (neither H-TAKEFILLS nor S-EXIFPRM), the same fills run by the lab
//   (H-TAKEFILLS, S-EXIFPRM checking them) on the stand-in route where a rule reads them, S-EXIFPRM's inputs elsewhere.
//   Once the session has taken a RAW picture (S-CIC listed) an .ORF is said beside a .JPG, each by its file type: the
//   list holds what ran, not which picture is meant, and an .ORF's own embedded JPEGs list S-JPEGENC too. An .ORF is
//   the firmware's header, the lab's JPEG only as its preview and thumbnail, and as the image data the scene as a Bayer
//   frame (S-ORFSCENE, once one was written; docs/hle-gaps/4.3.md 4.3.114) or, without the live view, S-RAWFRAME's
//   pattern (black for a multiple exposure, Live ND, Live GND and a live exposure, which are made of black frames
//   then), coded as the camera's RAW codec does (src/lab/rec.mjs image_native; docs/hle-gaps/4.8.md 4.8.36, 4.3.md
//   4.3.91).
//   Where the body makes no .ORF a RAW + JPEG picture's JPEG is recorded alone (S-NOORF), which a sentence after
//   the picture's says from then on. A High Res Shot's RAW files hold frames of their own: a sentence
//   after the .ORF's says what they hold, where S-CIC is listed with a stand-in of such a shot (HIGH_RES: a tripod's
//   composition, a handheld one's merge, and the places of a tripod's frames, all that RAW alone lists there;
//   docs/hle-gaps/4.3.md 4.3.103, 4.3.118).
//   Before the session's first picture there is nothing to say.
// - once playback's JPEG Edit, Shadow Adj, has run (S-SATMAP listed, which the player keeps over a power cycle) both say
//   that the lab copies the picture where the camera corrects its tones: its preview is a frame, the file it saves lies
//   on the card, and neither shows by itself that nothing was done to it. Said after what is said without it, and
//   alone in the Card panel where the session has taken no picture (the source may come from elsewhere).
// Worker-safe: no import.
const FRAME = (dev) => `the lab's ${dev} frame: the VSC model's composite of the planes the firmware programmed, not a capture of a panel`;
const SCENE_ON = 'S-SCENE\'s live view has been on in this session: what the image plane holds (the live view, and the frame held for the rec view) is S-SCENE\'s, its drawn scene (the user\'s own picture where one was put before the lens) or black (its live view off or stopped), not a sensor image and not the camera\'s development; in playback it holds the picture shown, decoded from its file on the card';
const SCENE_OFF = 'S-SCENE\'s live view has not been on in this session: it holds no live-view image, in playback the picture shown, decoded from its file on the card';
const PIXELS = 'S-SCENE\'s frame at the capture with each 8 x 8 block its mean (black without the live view), not the camera\'s development';
const PIXELS_FULL = 'S-SCENE\'s frame at the capture, drawn at the picture\'s own size (black without the live view), not the camera\'s development';   // (--jpeg full)
const ELSEWHERE = 'A file put on the card from elsewhere is what it was.';
const header = (exif) => `A picture taken in this session is the firmware's own file header (${exif}) followed by the lab's JPEG (S-JPEGENC): ${PIXELS}. ${ELSEWHERE}`;
const PATTERN = 'S-RAWFRAME\'s pattern, not a sensor image', SCENE = 'the lab\'s drawn scene as a Bayer frame (S-ORFSCENE; where the live view was off S-RAWFRAME\'s pattern, or black for a picture made of frames of the lab\'s, as a multiple exposure is), not a sensor image';
const rawHeader = (exif, holds) => `An .ORF taken in this session is the firmware's own file header (${exif}) followed by ${holds}, compressed by the lab's coder (S-CIC); the lab's JPEG (S-JPEGENC) is only its preview and thumbnail. A .JPG taken in this session is the firmware's own file header (its Exif filled the same way) followed by the lab's JPEG: ${PIXELS}. ${ELSEWHERE}`;
const EXIF = {
  take: 'its Exif from the shot\'s record as the firmware\'s own TAKE_MAIN filled it',
  fills: 'its Exif from the shot\'s record, filled by TAKE\'s own code run by the lab: H-TAKEFILLS',
  exifprm: 'its Exif filled from S-EXIFPRM\'s inputs',
};
const SHADOW = 'JPEG Edit\'s Shadow Adj ran in this session, and THE LAB DOES NOT APPLY ITS TONE CORRECTION (S-SATMAP): its preview and the file it saves have their source\'s tones unchanged, not the camera\'s';
const HIGH_RES = ['S-HIRESCOMP', 'S-HANDCOMP', 'A-HIRESCOMP-3'];
export const SOURCES = {
  shadow: SHADOW,
  frame: {
    tft: { off: `${FRAME('TFT')}; ${SCENE_OFF}`, on: `${FRAME('TFT')}; ${SCENE_ON}` },
    evf: { off: `${FRAME('EVF')}; ${SCENE_OFF}`, on: `${FRAME('EVF')}; ${SCENE_ON}` },
    hdmi: { off: `${FRAME('HDMI output\'s')}; ${SCENE_OFF}`, on: `${FRAME('HDMI output\'s')}; ${SCENE_ON}` },
  },
  picture: {
    take: header(EXIF.take), fills: header(EXIF.fills), exifprm: header(EXIF.exifprm),
    file: `A picture taken in this session is S-RECFILE's file, a JPEG the lab encodes, with no EXIF: ${PIXELS}. ${ELSEWHERE}`,
  },
  raw: { take: rawHeader(EXIF.take, PATTERN), fills: rawHeader(EXIF.fills, PATTERN), exifprm: rawHeader(EXIF.exifprm, PATTERN) },
  raw_scene: { take: rawHeader(EXIF.take, SCENE), fills: rawHeader(EXIF.fills, SCENE), exifprm: rawHeader(EXIF.exifprm, SCENE) },
  highres: 'A High Res Shot\'s RAW files hold the lab\'s scene (black without the live view): the .ORI the first of the shot\'s frames (at RAW alone the only file), the .ORF the lab\'s composition of a tripod\'s eight frames (S-HIRESCOMP) or its mean of a handheld shot\'s (S-HANDCOMP), not the camera\'s.',
  developed: 'With OM_EMU_REC_WB=develop a .JPG\'s picture is computed from the scene\'s Bayer frame with the numbers the firmware gave its image units, without their noise reduction and sharpness (S-IMGDEV).',
  no_orf: 'The lab makes no .ORF on this body: a RAW + JPEG picture is its JPEG alone (S-NOORF).',
};
// The frame of a device ('tft' or 'evf', or 'hdmi', the HDMI output's channel, which takes S-SCENE's live view too:
// src/lab/hdmilv.mjs); scene: S-SCENE is among the session's stand-ins in use; shadow: S-SATMAP is
export function frameSource(device, scene, shadow = false) {
  if (!Object.hasOwn(SOURCES.frame, device ?? '')) throw new RangeError(`frameSource: device ${JSON.stringify(device)}: tft, evf or hdmi`);
  return SOURCES.frame[device][scene ? 'on' : 'off'] + (shadow ? `. ${SHADOW}` : '');
}
// A picture the session took, by the stand-ins in use (the status's stand_ins): '' where neither the recorder's
// encode nor S-RECFILE is listed (no picture yet, or a body without the card's file system) and Shadow Adj has not run.
// jpeg: the option --jpeg (the status's jpeg); S-RECFILE's file has the blocks at either
export function pictureSource(standIns, jpeg = 'blocks') {
  const used = new Set(standIns ?? []);
  if (used.delete('S-SATMAP')) return [pictureSource(used, jpeg), `${SHADOW}.`].filter(Boolean).join(' ');
  const without = (used.has('S-CIC') && HIGH_RES.some((n) => used.has(n)) ? ` ${SOURCES.highres}` : '') + (used.has('S-IMGDEV') ? ` ${SOURCES.developed}` : '') + (used.has('S-NOORF') ? ` ${SOURCES.no_orf}` : '');
  if (used.has('S-JPEGENC')) return SOURCES[!used.has('S-CIC') ? 'picture' : used.has('S-ORFSCENE') ? 'raw_scene' : 'raw'][used.has('H-TAKEFILLS') ? 'fills' : used.has('S-EXIFPRM') ? 'exifprm' : 'take'].replace(PIXELS, jpeg === 'full' ? PIXELS_FULL : PIXELS) + without;
  return used.has('S-RECFILE') ? SOURCES.picture.file : '';
}
