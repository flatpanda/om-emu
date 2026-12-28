# What your camera can tell us

om-emu runs the camera's own firmware on a computer. Where the firmware does not say how the lens, the sensor or a
chip behaves, om-emu assumes something and gives the assumption a name. Many of these you can settle with your camera,
its menus, a phone and a computer. You need no other tools and no knowledge of firmware.

Pick any request. Each stands alone, and the first ones help most. With an hour and an OM-1, OM-1 Mark II or OM-3, do
requests 1 to 5 and 20. Below, "the three" means these three bodies, and "any body" also an older OM-D or PEN.

## Your camera stays safe

- Everything here is a normal use of the camera. Do not install firmware or mods for it, and do not open anything.
- You need no reset and no formatting. Note a setting before you change it, and set it back afterwards.
- Keep the sun out of the picture. It can damage the sensor and your eyes.

## Never send

An issue on GitHub is public, and so is every file you attach to it. Leave these out:

| What | Where it hides |
|---|---|
| serial numbers of the camera, lens, teleconverter, flash or battery | in every picture; in a settings file; on the Battery Status page; in a computer's USB report |
| your name | in a picture's Artist, Copyright and comment; in a settings file |
| where you were | in a picture's GPS part, if a phone was connected or the camera has GPS; in every photograph and film your phone takes, unless its camera may not use the location |
| faces, number plates, letters, screens with names, the view from your window | in the picture and in the smaller copies inside the same file |
| speech | in films and sound recordings |
| firmware, a settings file, a copy of a memory card | deleted pictures can be read back from a card's copy |
| Wi-Fi names, passwords, QR codes | on the camera's connection pages |

Please send no film files (.MOV) made by the camera: we have not checked where they keep a serial number.

A RAW file's noise can identify a camera as a fingerprint does. If you mind that, say so, and we will ask for measured
numbers instead.

## How to answer

Open an issue at https://github.com/flatpanda/om-emu/issues with the request's number in its title. If the files are too
large to attach, link to them.

**Always tell us** the model, the firmware version, the lens, and each setting that is not the default.

**Text is better than a picture** where a request says "send text". Get [ExifTool](https://exiftool.org) and run this on
one line, with your files' names in place of FILES. It prints numbers and the names of the camera and lens, and nothing
that names you:

    exiftool -s -G1 -FileName -Model -ISO -ExposureTime -FNumber -FocalLength -LensModel -LensFirmwareVersion -FocusStepCount -FocusStepInfinity -FocusStepNear -FocusDistance -SensorTemperature -SensorCalibration -BlackLevel2 FILES

With node and a copy of this repository, `node emu/bin/evidence.mjs FILES` does the same for the OM-1 and later.

**When a request needs the file,** take it straight from the card. A picture saved again by an editor is of no use. This
writes copies without the serial numbers, the name and the place into a new folder, `clean`, and leaves your own files
and the picture itself alone:

    exiftool -SerialNumber=0 -InternalSerialNumber=0 -LensSerialNumber=0 -ExtenderSerialNumber=0 -FlashSerialNumber=0 -Artist= -Copyright= -UserComment= -gps:all= -o clean/ FILES

Then look at each copy before you send it:

    exiftool -a -G1 -s clean/FILE

If this still shows a serial number, your name or a place, do not send the file. We tried both commands with ExifTool
13.30 on .ORF and .ORI files of an OM-1 Mark II and a .JPG of an OM-3. Your body or version may differ, so do look.

**Photographs of a screen:** a dark room, no flash, the phone fixed and straight in front, its focus and exposure locked,
1/30 s or longer. **Films of a screen:** your phone's highest frame rate, with finger and screen both in view. Send the
phone's original file, taken with the location switched off.

**A good subject** is a printed page with a grey ramp, strong colours and fine lines: "the page" below. "The wall" is a
plain, evenly lit wall, far out of focus.

## The requests

### 1. A focus series

*Any body. 10 minutes. Send text.*

Put the camera on a table, with S-AF and one zoom position. Take one JPEG each of something at 0.5 m, 1 m, 2 m, 5 m and
very far away. Measure the distances from the sensor mark on the body. With a zoom, do it again at its other end and in
the middle.

If you have Focus Bracketing, take 5 shots with focus differential 5, starting at 1 m with the aperture wide open, and
again two stops down.

A Four Thirds lens with its adapter, or one of the first Micro Four Thirds lenses, reports its range in another way. If
you have one, do the first five with it too.

*Send:* the text for each lens, and your distances.

### 2. A sensitivity ladder

*Any body. 5 minutes. Send text.*

Lens cap on, mode M, 1/60 s, JPEG, the camera not hot from use. Take one picture at each full ISO step, from the lowest
(Low, 80 or 100) to the highest. The steps below 200 matter most.

*Send:* the text.

### 3. JPEG edits with their source

*The three. 15 minutes. Send files.*

Take three large JPEGs: the page in focus, a grey card out of focus, and a dark corner beside a bright lamp. In playback
choose JPEG Edit and save from each: Black & White; Sepia; Saturation, lowest and highest; Shadow Adj; each Resize size.
From the page also save a Trimming with the frame off the middle.

*Send:* the sources, the results, and a list of which is which.

### 4. The wall and the dark

*The three. 20 minutes. Send files or numbers.*

RAW, M, manual focus, tripod, noise reduction off. At ISO 200, 800, 3200 and 12800 take two pictures of the wall with the
meter at 0, and two with the lens cap on at the same time. Then take one of the wall five stops too bright, at ISO 200
and at ISO 3200.

*Send:* the 18 .ORF files.

### 5. Text in the viewfinder

*Any body with a viewfinder. 15 minutes. Send photographs.*

Switch the automatic viewfinder brightness off. Use mode M and a live view that shows the exposure. Hold the phone at the
eyepiece under a cloth, with its exposure locked for the whole request.

- Point the lens at a white sheet until the live view is just white, and photograph the white figures on it. Put the
  lens cap on and photograph again. Do both at viewfinder brightness 0, lowest and highest.
- Switch on face detection and point at a drawn or printed face that anyone may see, half before a white sheet and half
  before a black one, so that the frame around the face crosses both. Photograph the frame in the viewfinder, then on
  the monitor.

*Send:* the eight photographs, with the brightness of each.

### 6. The screens

*Any body. 15 minutes. Send photographs.*

Screen brightness 0, monitor flat on the back. Switch on and photograph the first screen before you touch anything. Point
at the page and photograph the live view. Press INFO and photograph each screen until the first is back. Half press and
photograph the focus frame. Press MENU and photograph the first page of each tab. Take a JPEG of the page.

Leave out pages with a serial number, a name, Wi-Fi or Bluetooth.

*Send:* the photographs and the JPEG.

### 7. One RAW, developed several ways

*The three. 15 minutes. Send files.*

RAW+JPEG, Picture Mode Natural, white balance on the sun, ISO 200, Gradation Normal, the page in even light. In playback
open the RAW, choose RAW Data Edit, and save it as shot. Then change one thing at a time: Monotone; Vivid; Flat;
sharpness lowest; sharpness highest; noise filter off.

*Send:* the .ORF, the camera's .JPG, the results, and the list.

### 8. The camera in slow motion

*Any body. 20 minutes. Send your phone's films, or counted frames.*

Film at 120 or 240 frames a second, each action three times: switch on until the first picture; MENU; hold the down key
in the menu for three seconds; PLAY; half press on a clear edge, hold two seconds, let go; full press until the picture
comes up; switch off.

*Send:* the films, or the number of frames between finger and screen, with the frame rate.

### 9. Histogram and highlight warning

*Any body; the film above all from an E-M5 Mark II, E-M10 Mark II or PEN-F. 10 minutes. Send files.*

Take a picture with a white and a black part. In playback press INFO up to the histogram page and photograph it. Press
INFO up to the blinking page and film it for ten seconds with your phone, the whole screen in view.

*Send:* the JPEG, the photograph, the film, and your highlight and shadow limits.

### 10. Noise reduction at low ISO

*The three. 10 minutes. Send files.*

Tripod, a dim steady lamp, the wall, RAW, M, 8 s, single shots with the **mechanical** shutter. (The silent one has a
noise reduction setting of its own.) At ISO 100 or 80: long exposure noise reduction off, then on. The same at ISO 200.

With it on, the camera must be busy about twice as long and say that noise reduction is in progress. If not, it did not
run.

*Send:* the four .ORF files, and how long the camera was busy after each.

### 11. High Res Shot

*The three. 15 minutes. Send files.*

Tripod, self-timer, RAW+JPEG, the page filling the frame, a lamp that does not flicker. Take one High Res Shot (Tripod).

*Send:* its .ORI, .ORF and .JPG.

### 12. Live ND

*The three. 15 minutes. Send files.*

Tripod, RAW, M, ISO 200, one aperture. Take the wall at 1/125 s without Live ND, twice, and with ND8 at 1/15 s, twice.
Take the wall with a burnt-out lamp in it, with ND8. Move a small lamp steadily across a dark room, with ND8.

*Send:* the .ORF files.

### 13. Live GND

*OM-1 Mark II and OM-3. 10 minutes. Send files or numbers.*

Tripod, RAW, M, the wall, one exposure for all, the filter's line level and in the middle. Take one picture without the
filter; GND2, GND4 and GND8 soft; GND8 medium and hard.

*Send:* the six .ORF files.

### 14. Focus Stacking

*The three. 10 minutes. Send files.*

Tripod, a ruler lying away from the camera with print beside it, the aperture wide open, focus on its middle. 8 shots,
focus differential 5.

*Send:* the merged picture and all its frames.

### 15. HDR

*The three. 15 minutes. Send files.*

Tripod, a lamp, a dark corner and the page; nothing moves. RAW+JPEG: HDR1, then HDR2. Then M at the same aperture and
ISO: six single pictures at -2, -1.5, -0.5, +0.5, +1.5 and +2 EV from the time the camera chose.

*Send:* all files.

### 16. Live Composite

*The three. 10 minutes. Send files.*

Tripod, a dark room with one dim steady lamp, 1/2 s, about ten frames, while a torch moves steadily across. Then one
ordinary RAW of the same room at 1/2 s.

*Send:* the files.

### 17. Peaking and the colour wheel

*Any body that has them. 10 minutes. Send photographs.*

MF, ISO 200, the page half in focus, Peaking red: Low, Normal, High. Photograph the screen for each, and take one JPEG.
Then set Picture Mode Color Creator over something grey and photograph the wheel at its start and at two other places.

*Send:* the photographs and the JPEG.

### 18. Which way is which

*Any body. 10 minutes. Send photographs or a few sentences.*

- Level gauge on: photograph it with the camera's left side lower (as you hold it), then with the lens about 30 degrees
  up. Take a JPEG in each position.
- Mode A, then mode M, with the dials' functions as delivered: turn the front dial, then the rear dial, one click
  clockwise as you see it from above. What changed, and did it rise?
- Single focus point: press LEFT with the monitor in its normal place, then with it facing forward. Which way did the
  point go?
- Let the camera sleep. Which buttons wake it?
- Plug in a USB cable to a computer and photograph the camera's screen. Switch off with the cable in. Does it go off?

*Send:* the answers, the photographs and the two JPEGs.

### 19. The camera's sounds

*Any body; the OM-1 first. 10 minutes. Send a recording.*

A quiet room, the phone 10 cm away, a recorder without noise suppression. Beep on: half press with focus, three times;
the self-timer at 12 s and 2 s; at the lowest and the highest beep volume.

*Send:* the recording, with no speech in it. We measure it and add no copy to the project.

### 20. When noise reduction starts by itself

*The three. 10 minutes. Send text.*

Lens cap on, M, single shots with the mechanical shutter, long exposure noise reduction on **Auto**, the camera not warm
from use. ISO 200: 3.2 s and 4 s. ISO 800: 1.6 s and 2 s. ISO 3200: 0.8 s and 1 s. For each, did the camera say that
noise reduction is in progress, or stay busy about twice the time?

*Send:* six times yes or no, and the text of the six pictures (it has the temperature).

### 21. A turned picture

*The three. 10 minutes. Send photographs and the file.*

Make a picture on the computer, or ask us for ours: a border one pixel wide in a strong colour, and strongly coloured
stripes and letters that touch each other. Photograph it sharp and filling the frame. In playback choose Rotate and press
UP once. Photograph the screen close up, the edges too. Press UP once more (upside down) and photograph again.

*Send:* the photographs and the JPEG.

## What happens with your answer

We compare it with what om-emu does. If they agree, the assumption becomes a fact with your camera's model, firmware and
lens as its source. If not, om-emu changes. Your files are not added to the project, only the numbers read from them. The
comparison is described in [hle-gaps/4.3.md](hle-gaps/4.3.md), section 4.3.120.

Thank you.
