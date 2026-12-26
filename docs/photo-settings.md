# The settings of a photo, without taking it

`photo` in a script for `emu/bin/session.mjs` reports the settings a photo taken at that moment would be made with:
picture mode, the profile's twelve colour steps, monochrome filter, grain and shading, tone curve, art filter and the
rest. Nothing is exposed and no picture is made.

    node emu/bin/session.mjs --model E148 wait:1500 ok main_dial:+1 photo:steps expect:photo:color_tone=3

The firmware does the reading. `emu/host/photosettings.mjs` runs three of its functions through the debug API's `call`
op, in scratch memory that is put back:

1. TAKE's fill of the shot's record, from after its first call, which looks the record up by the shot's number. It
   reads the settings store and applies the camera's own rules (picture mode 6 is looked up in a second setting, a
   setting that does not apply is left at its neutral value).
2. `rec_ImgPro_CreateParam`, which turns that record into the image library's request.
3. With `photo:steps`, the library's `create` up to the point where it builds the effects' resources, and then its
   `delete`. What it planned is the job's work list.

A patched build's own code runs in all three, so a hook in them shows in the report.

## The report

| Field | What it is |
|---|---|
| `settings` | `{name: value}`, under the names the firmware prints the record's fields with, without their `mode_` |
| `unwritten` | the names the fill did not write. They have no value in the report |
| `later` | the names a shot sets after the fill (measured white balance and lens length). They have no value in the report either |
| `request` | `mode`, the library's picture-mode key; `format`, the halfword before it; `flags`, the effect flags word. `null` where it is not read |
| `steps` | with `photo:steps`, the work list: each step's function, in the disassembly notation, or its run-time address where it lies outside the image (a patch's own step). `null` where it is not read |
| `why` | the reason for each `null` |

`expect:photo:NAME=V` and `!=V` check one value: a name of `settings`, or `request.mode`, `request.format`,
`request.flags`.

## What it does not say

- What the shot decides after the fill: exposure, ISO, the measured white balance, a bracket's frame.
- What the picture looks like. The steps are named, not run.
- **A-PHOTOPKT**: the request is made for a packet that is zero but for the record and a still's mode, 0x1001. Request
  words that come from other packet fields are not reported.
- `photo:steps` takes memory for a job and frees it, on the running session. `photo` alone does not.

## How the code is found

`emu/src/fw/facts-photo.mjs` finds every function and offset by rule in the user's own image, from its shape and the
firmware's own field names. A part that is missing, or found twice, is refused with the reason. What each body gives
(X, one booted session each, 2026-12-24):

| Bodies | `settings` | `request` and `steps` |
|---|---|---|
| E125, E134, E137, E139, E140, E142, E144, E148 | yes | yes |
| E122, E129, E130, E132, E133, E143, E146, E147 | yes | no: the packet has another shape |
| E118, E120, E145 | no | no |

On the OM-5 II (E148,
firmware 1.1; notation addresses, D):

| Part | Address |
|---|---|
| the field names' prints | 0x516322e3, 0x51632864 |
| TAKE's fill, frame [0xf0, 20]; run from | 0x502a7119; 0x502a7120 |
| `rec_ImgPro_CreateParam` | 0x503fd8bc |
| the library's `create`, `delete` | 0x50368567, 0x5036899f |
| the planner's selector; the function `create` is stopped at | 0x503694d0; 0x50369564 |

The play module fills a similar record for its RAW development (0x614d06ee at run time). It is not the capture's.

## Evidence

- X: the units (`node emu/test/test_photosettings.mjs`) on a synthetic image.
- X, E147: at the creative dial's MONO, COLOR and ART, a shot's own record, filled by TAKE during S2, held the same value
  in 51 of the 54 fields. The other three are `later`.
- X, E148: the picture modes picked in the Super Control Panel each came back as the reported mode and the request's
  mode. Natural and the art filters gave different work lists. S2 does not reach TAKE's fill on E148 in the lab, so its
  report was not compared with a shot there.
- `node emu/test/test_photosettings.mjs --session` (`OM_EMU_MODEL=E148` or `E147`) repeats both.
- Nothing here was compared with a camera.
