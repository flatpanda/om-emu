# Camera records

A camera record is one JSON file that says what a real camera did: times, positions, settings, what the screen showed.
It has the same form for every body and every mod, so a test on one camera can be compared with the lab later, and
repeated on another body. The records are in `emu/refs/camera/`, one file each, named by its `id`. The code is
`emu/refs/camrecord.mjs`; it reads no firmware.

```json
{
 "format": "camera-record-1",
 "id": "e148-example",
 "on": "camera",
 "body": "E148",
 "firmware": "1.1",
 "build": null,
 "date": "2026-12-24",
 "source": "where the raw log, photo or report is",
 "setup": {"lens": "12-45mm F4 at 12 mm", "card": "formatted in the camera"},
 "observations": [
  {"name": "s1_to_af_lock", "kind": "number", "unit": "ms", "values": [212, 198, null], "resolution": 16,
   "note": "the third press did not lock"},
  {"name": "screen_after_menu", "kind": "text", "values": ["Shooting menu 1", "Shooting menu 1", "Shooting menu 1"]}
 ]
}
```

(The values above are made up.)

- `build` is `null` for stock firmware, else `{name, sha256}` with the sha256 of the file that was flashed.
- `values` has one entry for each run, in order. A run that gave nothing is `null`, not left out.
- `resolution` is the step the instrument counts in: 1 for a millisecond log, 33 for a 30 fps video.
- `line` and `after` (on a number) are regular expressions. The value is the time of the run's first log line that
  matches `line`, counted from the line that matches `after`, or from the log's own zero without it.
- A field the format does not have is refused. Do not put a serial number, a person's name or a place in a text.
- Record what was seen. What it means belongs in a spec, which can cite the record's `id`.

## Checking and comparing

```sh
node emu/bin/camrecord.mjs check emu/refs/camera/*.json
node emu/bin/session.mjs ... --card-get OMKIT/LOG/CORE.LOG=CORE.LOG      # the same build in the lab
node emu/bin/camrecord.mjs compare emu/refs/camera/e148-omkit-camera-1.json CORE.LOG --tolerance ms=50
```

`compare` finds the record's log lines in an OMKit `CORE.LOG` written in the lab. For anything else, write the lab's
measurements as a record with `"on": "emulator"` and the same observation names, and give that file instead. The two
must be of the same body, firmware and build. A log names only the core's version, so `compare` prints the log's banner
beside the record's build: check that they agree.

A number matches when every lab value lies in the camera's own range, widened by both resolutions and by the tolerance
you give. There is no default tolerance: how close is close enough depends on the question. An observation the lab did
not measure is `missing`, and the comparison fails. A wide camera range makes a weak test, and so do few runs: record at
least three.

A match shows that the lab agreed with that camera in that test. It does not show that the lab is right elsewhere, or
that a mod is safe to flash.

## Records

| Record | What it holds |
|---|---|
| `e148-omkit-camera-1` | OM-5 II, OMKit core 1.46, three power-ons: when the core starts, when it is ready, how long after the power lever the card goes off. Its first line varies from 1.6 to 6.2 s |

It has not been compared with a lab run yet.
