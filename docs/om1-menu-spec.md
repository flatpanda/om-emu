> Status (2026-10): implemented by `emu/src/lab/menu.mjs` (lab), `emu/src/lab/menudata.mjs` (offline decoder),
> `emu/refs/menuref.mjs` (independent reference, with the navigation rules `Nav`), `emu/src/lab/nav.mjs` (navigation,
> M6) and checked by `emu/checks/check_menu.mjs` and `emu/checks/check_nav.mjs`. Consolidated from analysis reports that
> are not part of this repository (menu layout data, page paint, kernel, event path) and what the M5/M6
> implementations read from the code (marked "M5"/"M6"). The settings store is in `docs/om1-settings-spec.md`.

# OM-1 menu pages: data, GUI path and the M5 reference

Firmware = E143 v1.9 main block. Code addresses are disassembly notation (body offset + 0x50000000);
data addresses run-time (body offset + 0x60021020). Tags: **X** executed in the lab, **D** read from the
code at the cited address, **V** holds for every record of the table (`check()` in `emu/src/lab/menudata.mjs`, run by check_menu group 0), **I**
inference (the check tests it), **?** unknown.

## 1. How a page is built and painted (X, D)

- GUI task: the creator `0x5108bc37` runs Genifa event init `0x510c2826` and creates GUI_TASK (entry
  `0x5115ba0c` -> WinMain `0x510c2830`) and the Genifa timer task (`0x510c1d01`) through OSAL
  `0x50b01412` -> acre_Task `0x5002ca1f` (kernel spec 5.5). WinMain builds pools, loads the language
  (`0x51257bfb`), inits Genifa, the GuiCaller (`0x5115b1f6`), the application window (`0x5109ff2b(2880)`,
  ctor `0x510e80a2`) and loops in `0x510c2a1b` (GetEvent `0x510ba415`); it idles in state 0x0102
  SS_COMMON/ID_ST_POWER_ON. State names come from the firmware's table `0x61596fb8` (`0x5124b459`).
- Event: `GuiCallerImp::sendEvent` `0x5115b286` maps its index through `0x614b5a14` (8-byte entries, u16
  at +4); index 0x87 is the only one giving message 0x9624. In POWER_ON, 0x9624 runs `0x51205308`
  (`mov 2817,d0` at `0x51205325`: state 0x0b01 MENU_ENTRY); `SsMenu_Menu_Entry` `0x5120cb17` builds the
  tab-menu viewer; after the paint the GUI posts 0x9624 itself from `0x5124f588` and ends in 0x0b02
  SS_MENU/ID_ST_MENU. The MENU button's press is UI_IN's code `0x02000089`, the event EV_PRESS_MENU_KEY (X,
  hle-gaps/4.7.md 4.7.31).
- The viewer (`Menu_ListMenu_Tab_Menu_Viewer`, code `0x511bd000..0x511bf900`) fills a 2428-byte buffer at
  viewer+4476 and publishes it as Genifa variable 226 (`0x51090ea1(buf, 226, 2428)` at `0x511be1bc`), then
  shows panel 329 (`mov 329` at `0x511be17b`, ShowPanelEx `0x5124f726`). Panel 329 (id 0x603f, object
  `0x510e35ca`, 150 child slots, build loop `0x5110bcf8`, descriptors `0x6036bb44[1..149]`) copies the
  variable into its widgets (`0x5110c025`, section 8).
- Paint (message 0x1002): per GUI layer a FILL of the panel, then the widgets (text widget `0x510a54a1` ->
  DrawText `0x510ab0f9`; image widget `0x5109e1ef` -> `0x510aeae0`/`0x510ae838` -> device op `0x510bc208`
  -> gpiDrawBitmap), partly visible cells through the kind-3 offscreen record (COPY, draw, COPY back).
  The firmware brackets with exec_start/exec_end (`0x510bd855`, `0x510bd8e4`), flips the front/back byte
  `0x603672f0` (`0x510bcab8`), calls gpiUpdateDisplay and copies front to back. A second 0x1002 repaints
  the tab band (gc clip (130,0)-(769,61)) into the back buffer and copies it to the front.
- Palettes: palette kind 8 (MENU_SETUP; `0x51241fd5(8)` from `0x5110c025`) -> `0x5124fdb9` parks palettes
  86/87/85 for GUI layers 0/1/2 in `0x60367300` (`0x510bcc16`); the flip's `0x510bd8e4` applies them and
  gpiUpdateDisplay uploads them (X).
- Requests the menu entry makes to camera-side servers (answered by S-RPC): `0x50af8487` from the camera
  API vt+40 call at `0x5120cc98` ("setIgnoreFinderStyle"), and `0x50ac734c` + `0x50af8487` from
  chgBackGround `0x512500c1` (reqDrawJpeg `0x510ca1e1`, background JPEG 607, IMG plane stays empty) (X).
- A synchronous send (S-SEND): `0x50045462` = `movhu (0x600431d8),d0; mov 10,d1; mov 0,a0; call
  0x5002e39d`, called from `0x50420b82` (chain `0x5120cb17` -> `0x5120ce5d` -> `0x50db52d4` -> `0x50b023ef`
  -> `0x50abadb2` -> `0x50420b63`), in state 0x0b01 outside any display run; queue id 10 at run time. The
  caller does not read d0: `0x50420b89` is `mov 2,d1` and `0x50420b8b` `mov d2,d0` overwrites it.
  `0x5002e39d` is synchronous: it creates a reply queue (`0x5002c866`), OlyQeWr (`0x5002c151`) {reply
  queue, tid, cmd = d1, param = a0}, then OlyQeRd (`0x5002c067`) with timeout -1 on the reply queue. The
  receiver waits on the flag `(0x60042f86)` with pattern 7 (`0x50043d2a`), then `btst 2` at `0x50043d44` tests bit 1
  (mask 2) of the word at (24,sp), and reads the queue at
  `0x50043d8b` (dispatch `0x50043f55`). It is PWR_MAIN (task 10), which takes the send in play where H-PWRSTART
  started it (H-PWRSEND, since 2026-11-22; X on E143, hle-gaps/4.7.md 4.7.13); the menu and nav labs do not run it and
  drop the send. Cmd 10's case `0x50043fd6` hands {0x100, 35} to the task's handler `0x5004408f` (D); what that
  does is unknown (?). Any other non-DISPLAY synchronous send raises.
- Camera property 4513 (S-PROP): the GUI path reads it 29 times on page 1 through the gate `0x503eff27`
  (`mov 4513,d0; call 0x503ee3bf` at `0x503eff59`, whatever the gate's argument), 24 times from
  `0x50ab651a` (calls at `0x50ab6521`/`0x50ab652c`, mask 0x10 tested at `0x50ab6533`) and 5 times from the
  calls returning to `0x50ae883f`/`0x50ae8899`/`0x50ae8aad`. The lab answers the device the
  display was opened on (1 TFT, 8 EVF). With the empty store's 0 the page is drawn the same but
  gpiUpdateDisplay sends no DISPLAY cmd 4/17, so nothing reaches the VSC (X; `check_menu --mutants`
  gui-4513-native). Which branch the value selects is not traced.

## 2. Tabs (D)

`0x511bd96f`: 8 tabs; tab id = u16 `0x61527174[i]` (`0x511bda00`); 8 x 12-byte entries at `0x6152722c`
{u16 tab id, u16 page count, u16 *page ids, u16 *cursor-memory setting ids} (`0x511bd97e`, `0x511bda1f`).
Tab index 6 (id 7) holds the six Setup pages 0xea..0xef with cursor memories 1914..1919. The tab names
are drawn as icons (children 21..28).

## 3. Pages, records, descriptors (D, V)

Page header list `0x6152d6b8` -> 42 x 16-byte headers {u32 page id 0xcb..0xf4, 8-byte title descriptor,
page record}. Page record (28 bytes): {n, labels, helps, n2, value lists {u16 mode, u16 count, items},
n3, 2nd-layer lists} (`0x511beb26`, `0x511be725`, `0x511be964`). Items are {u32 key, descriptor},
searched by key (`0x51188203`). Descriptor {u16 type, u16 id, char *literal} (no literal = `0x615273e4`).
`0x51188203` fills a 108-byte record: +0 type, +2 image id (types 3/7/8/12), +4 string id (1/2/4/9/10/11),
+12 the literal widened (types 1/2/5..11); +6 (style) and +8 (edge flag) are set by the viewer. The
generic renderer `0x51241ff9` (jump table `0x615889b4`):

| type | content |
|---|---|
| 1 / 2 | literal + GetString(id) / GetString(id) + literal |
| 3 / 12 | image id; 12 remaps style 1..9 to 10..18 when +8 == 0 (`0x61588990`) |
| 4 | string id (`0x51241a80`); id 0 sets no text: `0x51241a80` hides the widget (`0x51241a89`), but the case ends at `0x512421c2` with a3 = 1 and the tail shows the text widget again (`0x51242293..9c`), so it keeps the text it held, in the style's text colour (`0x51242210..40`); no Setup descriptor has it, the reference refuses it |
| 5 / 6 | literal / literal with each '0' as L"@A08D@0" |
| 7, 8 | nothing |
| 9 / 10 / 11 | "@A028@" / "@A070@" / "@A061@" + literal + GetString(id) |

Row order: `0x51170afb` searches `0x614da31c`; for every page kind = page id + 4 holds one list equal to
the label order (V). At most 7 rows are visible; no Setup page has more.

## 4. Values (D)

For each row with a value list (`0x511be71f..0x511be773`) `0x511beb9a`: a mode in the 36-entry handler table
`0x6152d6c0` (E146 37 entries, E147 and E148 39; `menuTables` in `emu/src/fw/facts-ui.mjs`) is passed to its handler;
otherwise value = API vtable +12 (`0x50b4e86d` -> `0x50b7b618`, the settings store) and the first item whose key equals
it fills the record; no match leaves the record zeroed. Handlers read for M5:

| handler | modes | rule | evidence |
|---|---|---|---|
| `0x511bf0a6` | 14 modes (E146, E147 and E148 15) | store mode from `0x60373f64` {u16 menu, u16 store} (3200 = none), then as above | `0x511bf0bc` |
| `0x511bf488` | 5072 | v1 = store(1129); key v1; for v1 in {0, 1} and store(1130) != 0 the search skips the first two items | M5: `0x511bf491..0x511bf4ea` |
| `0x511bf4f4` | 1400 | store(1400) == 0: key 0; else type 5, swprintf(L"%3dOMSYS" `0x6152da18`, store(1133)) | M5: `0x511bf4fd..0x511bf558` |
| `0x511bf55d` | 179 | type 5, swprintf(L"%ddpi" `0x6152da2a`, store(179)) | M5: `0x511bf562..0x511bf591` |
| `0x511bf765` | 2031 | API `0x50b4436d` vt+24 fills a word from the Bluetooth manager's state; key = word != 0 | section 16 (D, X) |
| `0x511bf596` | 5339, 3416 | value record left zeroed; writes the per-row glyph strings and icon flags of children 83..124 | section 16 (D, X) |
| `0x511bf7a2` | 5120 (page 6) | value record left zeroed; the date and time strings of children 69+r and 76+r by store(20) and the API's date, dashes for a refused one | section 18 (D, X) |
| `0x511bf8d2` | 3269 (page 6) | type 5, L"%X.%X" of bits 12..15 and 8..11 of data object 0xc082 (lab: the .BIN's, "1.9", S-FWVERSION; 0, "0.0", without the .BIN) | section 18 (D, X) |

The store is RAM built at run time. Since M6 the lab builds it with the firmware's own blank-store init, so values are
the firmware defaults (settings spec sections 4 and 6); M5's empty store (value 0) remains as `check_menu
--store empty`.

## 5. Panel 329 widgets (D, V; M5 additions marked)

Widget descriptor (`0x5108cade`): +0 class, +2 id, +4 rects {s16 x, y, w, h} per layout (the app's +82
picks one; WinMain selects GUI display mode 1, layout 1 = the 900-wide rects, `0x510c29c8` ->
`0x510c2db4` -> `0x510a27d4`), +8 u32 -> widget +16, +16 u16 -> widget +30.

- M5: widget +16 holds the image alignment: `0x5109eb41` returns `& 0x30000` (horizontal: 0 left, 0x10000
  centre, 0x20000 right) and `& 0xC0000` (vertical: 0, 0x40000 centre, 0x80000 bottom). The image draw
  `0x5109e37e..0x5109e425` places the state image in the inclusive rect (x0, y0, x1, y1): x = x0, x0 +
  div0((x1 - x0 + 1) - w, 2) or x1 + 1 - w (signed division truncating toward zero), y likewise. Row
  backgrounds, tabs and page bars have 0x50009 (centre/centre), value images 0x60009 (right/centre),
  label and title images 0x40009.
- Descriptor +16 minus 1 is the GUI layer the widget is painted on (I, checked: 1 for the row
  backgrounds = OSD1, 2 for the rest = OSD2, 3 for some containers).
- 0x8010 text: +20 text id, +24..+47 DrawText style (colour, +4/+8 = 15, align, margins 0, edge), +48
  font 1. The DrawText box is (0, 0, w-1, h-1) with gc+12/+14 = -(x, y) (I, checked).
- 0x8003 image: +52 kind (2 = draw the state image), +53 state count, +56 states {u16 background (0xffff
  none), ..., u16 image id at +12}, +60 per-state LUT ids. The LUT id becomes gc+680 (`0x510bafbc`,
  `0x510b9b62`).
- 0x8013 glyph string: section 16. 0x0105: not decoded.

| children | content (layout 1) |
|---|---|
| 1..7 | row backgrounds (0, 141 + 64r, 900, 62), states 12365 / 12523 |
| 8..20, 135..149 | containers (0x0105) |
| 21..28 | tab icons (84 + 94k, 0, 74, 60), states 10210+k, 10218+k, 10226+k, 10234+k |
| 29 | scroll position, 10 states |
| 30, 31/32 | page number "N." (10, 60, 34, 62); title image/text (44, 60, 600, 62) |
| 33..40 | page bars (y 122, h 7), images 13305 (900x7), 13306 (900x5) |
| 41..47 / 48..54 | row label image / text (34, 141 + 64r, 510, 62) |
| 55..61 / 62..68 | row value image / text (586, 141 + 64r, 290, 62) |
| 69..131 | per-row glyph strings (0x8013) and icons (0x8003, images 1825, 1826, 10296); section 16 |
| 132..134 | help box (hidden unless My Menu is empty) |

## 6. Variable 226: what the viewer writes (D; M5 read the writers)

The level ("focus") of the cursor model, f = `0x511bddd6` -> model+92 object vt+4 = its u16 +84: page ids
203..239 are initialised by `0x51161dde`, which searches the table `0x614c3c54` (`add 0x614c3c54,a2` at
`0x51161e05`, 36-byte entries, 160 of them, bound at `0x51161e52`) and then stores 1 at +84 (`mov 1,d0;
movhu d0,(84,a3)` at `0x51161e57`) on both the found and the not-found path (M5). So f = 1 on entry,
whatever the page id.

| offset | written by | value on entry (f = 1, normal menu mode) |
|---|---|---|
| +0..+7 tabs | `0x511be2df..0x511be30a` | current tab 1, others 3 (f == 2: 2 and 4) |
| +10 page number | `0x511be3a9` L"%1d." (`0x6152d7e0`) | "N." |
| +16 number colour code | `0x511be3bf..d3` | 5 (f == 1) else 6 |
| +20 title record | `0x511be3d6..0x511be415` | the header descriptor, style 6 (f == 1) else 7, +8 = 0 |
| +128 / +129 | `0x511be42c` / `0x511be471` | page index + 1 / page count |
| +132 + 108r labels | `0x511be699` | label descriptor, +8 = 0 |
| +888 + 108r values | `0x511beb9a` | section 4 |
| row style (+6 of both) | `0x511be6ac..0x511be711` | f == 2: 1 on the cursor row, else 7; f != 2: 1 if s == 0, else 8 on the cursor row, 7 elsewhere; s = `0x511bdb2c(model, 0, r)` (section 17) |
| +1910 / +1994 / +2282 per-row codes | same | 94 / 95 / 96 with the styles 1 / 7 / 8 |
| +2289 + 2r row backgrounds {state+1, code} | `0x511be789..0x511be7cc`, all 7 slots | f == 2: {2, 11} on the cursor row, hidden elsewhere; else {1, 5} on the cursor row, {2, 11} elsewhere |
| +2303, +2412.. | `0x511be319..4d`, `0x511be8c9..` | My Menu empty flag 0; container flags 0 (X) |

The rows loop runs over `0x511bdcb7(model, 0)` rows; the background loop always over 7, which is why a
6-item page draws 7 backgrounds.

## 7. Panel apply (D, M5)

`0x5110c025`: theme = `0x613a0ca8[i]` of the first tab byte equal to 1 or 2 (Setup: 8), then
`0x5110c096` containers (child 20 always visible; 8..16 and 135..143 by +2412.., panel+3820 = 1 if any),
`0x5110c35d` tabs (byte 0 hides, else state = byte - 1), `0x5110c3f6` child 29 (+8), `0x5110c42b` child 30
(literal +10, colour `0x512423d0` = THEME.text[code] directly, edge 0) and the title record to 31/32,
`0x5110c480` page bars, `0x5110c6b9` labels to 41+r/48+r, `0x5110c797` values to 55+r/62+r and the per-row
data to 69.., `0x5110ce0e` row backgrounds, `0x5110ceab` help, `0x5110cef0` containers.

Page bars (`0x5110c480`): children 33..33+count-1 visible; the rect's x = `0x613a0d48[count-1][k]` and
x1 = x + `0x613a0e48[count-1][k]` (s16 tables, 16 bytes per row; `0x613a0cc8`/`0x613a0dc8` when the GUI
display mode byte `0x60368ba4` (`0x510c2f61`) is 0); the page's own bar gets state 0 and code 18 (21 when
panel+3820 = 1), the others state 1 and code 19 (22). Setup (6 pages): x 0, 151, ..., 755, x1 = x + 145.
`0x5124235f(widget, code)` sets the current state's LUT id to THEME.image_lut[code] (indexed by the code
itself).

Row backgrounds (`0x5110ce0e`, `0x512422f0`): state = byte - 1; code 11 keeps the state's LUT id, any other
code sets `(0x603751c8)[theme][code]` (Setup code 5 -> LUT 189).

## 8. Colours and LUTs (D)

`0x51241ff9` ends (`0x51242204..0x5124229c`) by turning the record style (< 24) into colours through the
theme `(0x60375200)`: text THEME[t].text[STYLE[code] text slot] (STYLE `0x61587fd0`, THEME `0x61587f58`);
edge THEME.edge only when record +8 == 1; image LUT id THEME.image_lut[STYLE[code] image slot]. Setup
(theme 8): text colours `[0xd, 0x10, -1, -1, -1, 0x13, 0x16, 0x19, 0x1c]`, so style 1 -> 13, title style 6
-> 19; type-12 value images style 1 -> 10 -> image slot 9 -> LUT 186.

The bitmap LUT the GPI callback passes to gpiDrawBitmap (M5, `0x510bc507..0x510bc680`): colour map
`0x6147f318 + 12 * id` = {u32 n, u32, u8 *map}; no map -> no LUT; otherwise a u8 table with entries
0..min(n, bound[layer]) - 1 from the map (bound `(0x613286d4)[layer]` = 256/256/64) and the rest of the
bound identity; for image records of type 14..16 map entries equal to the record's +20 word become 0
(`0x510bc612..3e`). The index table[word & 0xff] becomes 0 only when the map is shorter than the bound
(`0x510bc646..4b` skips it when count >= bound) and the index is at or past the count (`0x510bc666..75`
`extbu d0; cmp d1,d0; bcs`, d1 = count from `0x510bc5fb`). All 295 colour maps have n = 256, so on layers
0/1 the index rule never fires; maps with map[0] != 0 (12, e.g. 27, 53, 69) keep table[0] = map[0]. (The
u16 table at `(0x613286c8)` is built the same way, `0x510bc5c4..d7`, and not used by the draw path.)

## 9. DrawText alignment (M5, D)

Step 7 of DrawText, read at `0x510ab46d..0x510ab4b5` (vertical) and `0x510ab53d..0x510ab57f` (horizontal);
box after margins (x0, y0, x1, y1) inclusive, w = x1 - x0 + 1, h = y1 - y0 + 1, n lines, line height lh,
gap gc+676: vertical 0 / div0(h - (n*lh + (n-1)*gap), 2) / h - (n*lh + (n-1)*gap); horizontal per line 0 /
div0(w - width, 2) / w - width, div0 truncating toward zero. The line width is the measure pass's sum of
iterator +8 (+20/+22 are 0 on every path of `0x510bed1e`) over the units with a non-zero measure, times
the horizontal scale, plus the spacing between them (`0x510ab383..0x510ab45f`). n: every line break (LF
or CR LF) records a line, empty or not (`0x510ab396..0x510ab3ce`); at the end of the string the last line is
recorded only if its measure count d3 is non-zero (`0x510ab42f` `exth d3; cmp 0,d3; beq 0x510ab462`), so
text ending in a break has no trailing empty line and '' has n = 0; the loop stops once n reaches
allowed = ceil(h / lh) (`0x510ab423..2a`), always right after a break has cleared d3 (`0x510ab3b2`,
`0x510ab3c9`). An empty box (x0 > x1 or y0 > y1, `0x510ab1d3..ec`) returns at `0x510ab782` before step 7,
so h >= 1, allowed >= 1 for a positive lh, n <= allowed, and the 'n > allowed -> offset 0' test at
`0x510ab46a` cannot fire. n = 0 draws nothing (`0x510ab4ea..f0`). `emu/refs/font.mjs` returns no lines for an empty
box and refuses a line height <= 0. None of the 18 languages' strings ends in a break.
`align_box` in `emu/refs/font.mjs`.

## 10. The reference and its inputs (`emu/refs/menuref.mjs`)

The reference builds the element list of a page (FILLs, image draws, DrawText calls) from sections 2..9 and
rasters it with `emu/refs/font.mjs` and `emu/refs/osdfmt.mjs` under the engine's U1 key rule (refuse / skip / write). Inputs
not derived from code, each tested by `check_menu`:

| input | tag | value |
|---|---|---|
| paint-pass FILL colours | X | GUI layer 0/1/2: 127 / 255 / 31; source not traced |
| row state s | D | 1 where canExecute of the row's item answers 0, else 0 (section 17; `row_items`); canExecute's answers are computed from the store and a named camera state (section 19); for tabs other than Setup only the row states are predicted (`row_states`; tab 5 page 1, cursor 3, draws labels in colours 22/25, styles 7/8) |
| canExecute's answers | D, X | with the firmware defaults 0 for items 1131 (page 1 row 2, video Card Slot Settings) and 2031 (page 4 row 1, Bluetooth), rows from 0, 1 for every other Setup item (style 7, colour 22; style 8 under the cursor); with M5's empty store 1 for every item (`RESTRICTED_DEFAULTS`, which `refs/restrict.mjs` computes, section 19) |
| cursor row | D | `cursor_row(v, rows)` (section 17): v + 1 = 0 -> row 0; v = 0 -> the last row; else (v - 1) & 0xffff if below rows, else row 0; so v - 1 for 1..rows (X: page 2 (3 rows) 0 -> row 2 and 5 -> row 0, page 1 (6 rows) 7 -> row 0, rows from 0); a value that is not an integer is refused |
| paint order, layer | I | per layer: the FILL, then visible children in index order; layer = descriptor +16 - 1 |
| text box | I | (0, 0, w-1, h-1), origin = rect (x, y) |
| second pass | I | the band repaint leaves the displayed buffers equal to the first pass |
| zeroed record, child 29, containers, menu mode | I | draw nothing / hidden / draw nothing / normal tab menu; for the zeroed record only the zeroing is inferred (the viewer calls `0x3ffe19f6(variable 226, 0, 2428)` at `0x511be0ed` before it writes the rows, a clear by its arguments; the callee is not read): the renderer's type 0 is read from code (`0x51241ffd..08` -> `0x51242204` with a3 = 0 and (40,sp) = 0, both widgets hidden at `0x51242285..9c`) |
| Bluetooth state | X | the Bluetooth manager's state word is 0, so the Bluetooth row shows key 0 "Stopped" (section 16) |
| glyph cells | I | a fully visible cell's bitmap is drawn whole (also left of the pen by pad_l); a partly visible one only inside the cell rect clipped |

Layout (M8): `Reference(lang, layout=1)` builds layout 1 (rects[1], 900 x 600, bars `0x613a0d48`/`0x613a0e48`); `layout=0` builds the EVF layout of section 14 (rects[0], an 800 x 600 panel, bars `0x613a0cc8`/`0x613a0dc8`); `Raster.window` returns the layout's panel width. Layout-1 output is byte-identical to M7's.

Not predicted (unverified cells, masked with their area in `check_menu_notes.txt`): value cells and the per-row
children 69..131 of a row whose handler is not decoded. Since 2026-12-13 the rows of `0x511bf596` (page 3) and
`0x511bf765` (page 4) are predicted (section 16), since 2026-12-14 those of `0x511bf7a2` and `0x511bf8d2` (page 6,
section 18), so no Setup page has one. `check_menu_notes.txt` prints 0-based row indices ("row 1" = the 2nd row).

## 11. Verification (`emu/checks/check_menu.mjs`)

Default matrix (native store since M6): pages 1-6 en (U1 A), page 6 ja (A), page 1 ja/zh-CN (A), page 1 en/ja/zh-CN and page 5 en (B), page 1 en refuse, EVF page 1 en (A), EVF page 1 en in the EVF layout (A, A15; M8), seeded page 5, cursor 3 (page 1) and 7 (page 5), plus two G2 sessions (display only on K-native). `--quick` is one session (page 1 en, A) without G2; a group with no session of its kind prints [skip]. Groups: 0 offline (also: the reference's cursor rows for values outside 1..rows, and it refuses non-integer values and tabs other than Setup); 1 bring-up, S-SEND/S-PROP sites, a value for every native settings read, no unlisted hook outside display runs, and G2 (with a direct test of the S-SEND rule); 2 the first pass's DrawText, image and FILL calls equal the reference in order; 3 displayed buffers equal the raster under A and B; 4 the refused BITMAPs in the default model equal the prediction (direct draws; kind-3 path refusals are counted, not predicted); 5 composites equal `check_display.reference()`, the only VSC error is PAL_UNWRITTEN for OSD2 index 255 with the predicted count, U1 A/B differences pinned (page 1: en 0, ja 20, zh-CN 1; page 5 en 3 pixels); 6 EVF (without the B2 inputs: the TFT layout, same buffers as the TFT session; M8 adds `p1-en-evflayout-A`, S-TAKEOVER and H-CONNECT on the EVF, compared in groups 2/3/5 against `Reference(layout=0)` with the composite under A15, mode byte 0 at the menu); 7 seed; 8 cursor; 9 negative controls; 10 notes (default mode only; `--write-notes` is refused with other modes). `--full`: pages 1-6 x 3 languages x A/B. `--mutants`: a child killed on timeout must leave no process or temporary directory, then five broken harnesses (S-PERSIST page + 1, no CTORS, no engine interrupt in settle, S-PROP off, composite against the other device's reference) must be reported. Since 2026-12-14 page 6 masks no cell: the clock (`0x511bf7a2`) and firmware-version (`0x511bf8d2`) rows are predicted (section 18). The reference store is the settings reference's (`emu/refs/settings.mjs`) defaults overlaid with the session's S-PERSIST writes (language 3009, tab, page, cursor memory) and the seed. `--store empty` (`OM_MENU_STORE=empty`) runs M5's empty store on pages 1-5 only: page 6 checks the SCPU signature the native DB init writes (reg0 = 0xa8); without it the page takes the SCPU clock-set path (command 0x20041001 at `0x5004e35f`) and the CPU traps at `0x00008959` (which call jumps there is not traced). The notes are compared only in the default native run.

## 12. Open items

| id | item | state |
|---|---|---|
| B1 | page 6 reads MMIO `0x98e00000` at `0x5004e384` (tab actuator `0x511bde6b` -> `0x5115bb61` -> ... -> OSAL `0x50b01314` -> `0x50b7ae3f` ... `0x5012b7cd` -> `0x5005a59e`) | closed (M6): the SCPU interface `om1.scpu`, settings spec 3 |
| B2 | EVF shows the TFT layout (display mode 1) | done with two labelled inputs (M8, section 14: S-TAKEOVER, H-CONNECT); the composite rests on A15; the 0x9601 sender is found (section 14); the normal-boot route and a photo are open |
| B3 | U1: A and B composites differ on some pages | open (hardware) |
| B4 | background JPEG 607, finder-style request | open (no server task) |
| B5 | U16: OSD index 255 never uploaded | partly (M8): no v1.9 path uploads indices >= 128, and palettes 85/86/87 give tra 0 at entries 127 and 255 (text spec U16); 255 shows entry 127, transparent, under A-OSDBLINK-1 (hle-gaps/4.10.md 4.10.19); hardware not asked |
| B6 | values are the empty store's or a seed's | closed (M6): firmware defaults from the native store init |
| B7 | after a value-popup OK the GUI awaits EVT_10MS_WIZARD_MENU 0x9ac6 from Genifa timer 522 and re-posts every other event | done with lab time (M9): the event arrives at the predicted time and closes the popup (section 13.7, check_nav N3T) |
| R1 | image placement in the rect | read (section 5) |
| R2 | page bars | read (section 7) |
| R3 | tab states | read (section 6/7) |
| R4 | f read (1; 2 while a value popup is open, M6); s and the cursor rule read (section 17); canExecute's restriction table read and evaluated (section 19); the camera state it reads is an input | closed but for item 3265 |
| S-SEND | queue 10 cmd 10 from the menu entry dropped in the menu and nav labs (in play it goes to PWR_MAIN, H-PWRSEND); the receiver's effect | open |
| S-PROP | property 4513 for the GUI = the display device; the branch it selects | open (needed: without it nothing is shown) |
| R5 | handlers `0x511bf596`, `0x511bf765`, `0x511bf7a2`, `0x511bf8d2` | read (sections 16, 18) |
| R6 | children 69..131 (class 0x8013) | read for the adjust rows' children 83..124 (section 16) and the clock row's 69+r, 76+r (section 18); who writes 125..131 is not traced |
| R7 | DrawText alignment | read (section 9) |
| - | paint-pass FILL colours; container class 0x0105; the help box | open |

## 13. Navigation (M6)

### 13.1 Events

`GuiCallerImp::sendEvent` `0x5115b286` takes `{u32 index, u32 data, u32 kind, ...}` with index 1..334 (`0x5115b2a5`,
`0x5115b2af`), maps it through `0x614b5a14` (8-byte `{u32 index, u16 message, u16 0}`) and posts the message with
GESetEvent `0x510ba2c2(1, event)`, which drops a message already queued (`0x510ba39d..b7`) (D). The GUI's message
names are the 530-entry table `0x6159a3a4` read by the logger `0x5124b4c1` (D). The `EV_*` table at body `0xdb2130`
is a different numbering, used only by the name lookup `0x50abc864` (D). 30 indices map to 0x7fff, which has no
name; the nav harness (`NavLab`, `emu/src/lab/nav.mjs`) refuses them.

| keys (ON / LONG_ON / OFF) | index | message |
|---|---|---|
| UP / DOWN / LEFT / RIGHT | 8 / 11 / 14 / 17 (+1, +2) | 0x9004 / 0x9006 / 0x9008 / 0x900a (_ON) |
| OK / MENU | 20 / 23 (+1, +2) | 0x900c / 0x900e (_ON) |
| INFO ON / OFF | 37 / 38 | 0x9014 / 0x9015 |
| main dial / sub dial | 59 / 60 | 0x9032 EVT_ST_CHANGE_MAIN_DIAL / 0x9031 EVT_ST_CHANGE_SUB_DIAL |
| start / end menu | 0x87 / 0x88, 0x13f | 0x9624 / 0x9625 |

The camera side above sendEvent (UI_IN static task 84 posts codes `0x0203xxxx` to queue 6; the GUI-side receiver is
static task 58; the translation into GUI indices) is not traced here (the code to EV tables: input spec section 4). The
nav lab injects at sendEvent; in play the application, task 58, runs and maps the keys itself since 2026-10-15 (shutter
spec section 7 item 57).

### 13.2 Post, then settle

After bring-up the lab task calls `chg_pri(TSK_SELF, 50)` (`0x5000f9aa`), above every task the lab lets run (GUI 55,
Genifa timer 54, CHANGE 54, HLS_EYEFI 55, empty task 70). sendEvent then only posts (an observer on the GUI dispatch
`0x510c2a2e` raises if the GUI runs during the post); the GUI reacts in `settle()`. Budgets per event, 4 x the
measured maxima of the check scripts: 140 hook stops for the post (34 measured, the SET step's setter call), 40,000
for the settle (9,870, the first OPEN), 810 GESetEvent calls per step (202, an OPEN). A token is one event per settle;
a key click is ON then OFF (I).

### 13.3 Dials

The GUI reads a dial with `0x5014ba1c(id)`: `0x5014bb88` finds the id in the 4-entry table `(0xa32daab0)` and
`0x5014ba55..78` returns `(+10) - (+8)` of the slot's u16 counters at `0xa32daab4 + 16 * slot` and clears them (D).
The main dial message reads id 0x2031902 (slot 2), the sub dial 0x2031903 (slot 3) (X). The table comes from the
UI_IN init `0x5014b7c7`, which runs natively (settings spec 4); S-DIAL sets one counter word before each dial
event. The nav tokens are named after the counter words (`MAIN+n` = +8, `MAIN-n` = +10); the physical rotation is ?. The firmware's own writer of these words is `0x5014bae6(dial id, signed delta)` (a delta >= 0 adds to +8, a negative one to +10; input spec section 2); the player drove each detent through it and UI_IN's dial step (H-DIALSTEP), with the same GUI states and frames as S-DIAL (X). Since 2026-12-14 a detent is a turn of the dial's encoder channel, whose reader calls that writer natively (H-ENCINIT, hle-gaps/4.7.md 4.7.41); H-DIALSTEP is left as the control and as the path on E139, E134 and for E118's grip 1 sub dial (input spec section 8).

### 13.4 Writes

Menu writes go through API vt+4 `0x50b4f28b`, which reaches the user-setting manager's value path `0x50ab51a1` ->
`0x503c49b4` (value to raw, then the store setter `0x503c6511`), not the raw path `0x50ac4afe` -> `0x503c49f7` the
harness SET uses (settings spec 2, 5); every write seen has d1 = 0, a value in a1 and returns 0 (X).

### 13.5 Rules (`NAV_RULES` in `emu/refs/menuref.mjs`)

| rule | tag | behaviour |
|---|---|---|
| updown | X | DOWN/UP: row +1/-1 modulo the page's rows; both wraps |
| page | D | RIGHT and main dial + (counter +8): next page, at the last page the next tab's page 1; LEFT and main dial -: previous page, at page 1 the previous tab's last page; tabs wrap 8 <-> 1. At an edge the main dial (not the keys) keeps the tab when 2010 (Loop in Menu Tab) is non-zero (13.8) |
| tab | D | sub dial - (counter +10): tab index + 1 modulo 8; sub dial +: - 1; page 1 (13.8) |
| entry_cursor | D | OPEN enters its page with row = the page's cursor memory - 1; a page entered inside the menu (RIGHT, LEFT, main or sub dial) gets row 0, whatever its memory (e.g. 1914 = 6, 1919 = 4 read by the getter at that step) and wherever the cursor was on it earlier in the session. That is the defaults' case of the page actuator's rule: memory on OPEN only with 1879 = 0, on every page change with 1878 = 1, which also writes the page left's memory (13.8) |
| mymenu | X | tab 8 (My Menu) shows 1 page without rows under the defaults (variable 226 page 1 of 1), although its tab entry lists 5 pages. The GUI keeps an internal page that MENU writes to 1882: 1 when entered with the sub dial (RIGHT/main dial + from Setup page 6 is not observed; the page rule predicts 1), the tab entry's last page (5) when entered with LEFT/main dial - from tab 1 page 1; OPEN with 1882 = 1 or 5 shows the same 1/1 page and keeps it; RIGHT and LEFT leave the tab from either internal page. Whether the shown page count follows My Menu content (empty by default) is undecided; 1882 = 2..4 is not observed and the reference refuses it. With 1882 = 5 and 1924 = 2 put in by S-PERSIST (`check_nav` N6) OPEN shows 1/1 and MENU writes nothing. UP/DOWN, OK and INFO there are not observed and refused |
| open | D | 0x87: tab = 1881, page = 1882, row from memory, when 1879 (Menu Start Position) = 0; 1: tab 1 page 1; 2: My Menu (13.8); writes 1446..1449 = 3200 (X) |
| close | X | MENU on a page: state 0x0104 SS_COMMON/ID_ST_BLACK_SCREEN; writes only the memories that differ from the store: 1881 (tab id), 1882 (page), the page's cursor memory (row + 1); 1882 is the internal page on My Menu (see mymenu), and there (no rows, no cursor slot in variable 226) the internal page's memory = 2: 1920 for page 1, 1924 for page 5 (`LEFT MENU` from tab 1 page 1 writes 1881 = 8, 1882 = 5, 1924 = 2), meaning unknown; a second MENU with those stored writes nothing |
| ok | X | OK opens a sub-screen: a panel (Card Formatting 386 "Select Card to Set Up", still Card Slot Settings 339) or a value popup drawn by the viewer (variable 226 f = 2; Sleep, File Name, Auto Power Off) |
| unselectable | X | OK on a row with s != 0 shows a box "This item cannot be selected for the following reason." with a per-row reason over the page (page 1 row 2: "Camera Settings or Status"; page 4 row 1: "[phone icon] Initial Setting not performed"); MENU closes it. Variable 226 shows no change, so the nav harness (`screen_of` in `nav.mjs`) classifies the screen as 'page' and the Nav reference refuses OK on such rows (a Setup row whose item is in `RESTRICTED_DEFAULTS`, section 17) |
| back | X | MENU in a sub-screen or an unconfirmed popup: back to the page, same row |
| help | X | INFO on a page shows the cursor row's help box (variable 226 +2421 = 1); INFO again, or DOWN, closes it with the row unchanged |
| noop | X | OFF messages change nothing |
| popup_ok | X | OK in a popup writes the selected item (also when unchanged), then B7 |
| popup_confirm | X | with lab time (M9): when Genifa timer 522 posts 0x9ac6 the popup closes, back to the page, same row, no further write (token B7, check_nav N3T) |

The page, tab, entry_cursor and open rules are decoded in 13.8; the others stay as observed.

### 13.6 Store reads on the way

On OPEN the GUI reads 1881, 1882 and the page's cursor memory natively (X); a page entered inside the menu does
not use its memory (entry_cursor); the memories change only on MENU at the top level (close rule). The values the pages show are the store's (B6 closed).

### 13.7 B7: the popup confirmation waits for a Genifa timer

After OK in a value popup the GUI calls `0x5115c62a(1)`, sets its awaited event `(0x603710f8)` = 0x9ac6 EVT_10MS_WIZARD_MENU (`0x5115c64e`) and starts Genifa timer 522 for 100 units (`0x5124f980(522, 100)`, e.g. at `0x51162e23..33`) (D). While the awaited word is set, GuiCallerImp re-posts every other message (`0x5115c4fd..0x5115c5f6`, GESetEvent at `0x5115c5f6`), so a MENU after the confirmation loops (X: event storm, `check_nav` N3 pins it). The Genifa timer task `0x510c1d01` waits in OSAL `0x50b81c5c(-1)`; 1500 K-TICK ticks did not wake it (X), so its time source is not the kernel tick. The written value is in the store (the getter reads it back); without lab time the popup stays open.

M9 (lab time, `om1-intc-timer-spec.md` section 4): the time source is the 2 ms software tick (timer channel 21, IRQ 158), whose Genifa slot fires every 5th tick; its callback `0x50ab8fe6` posts a deferred call that task 16 runs (`0x510c1ccf`: Genifa ms clock + 10, wake the Genifa timer task, which runs the Genifa timers in `0x510bb7df`) (kernel spec 9.5, X). With `emu/bin/nav.mjs --time` the event arrives on the 10th Genifa tick after timer 522's start (clock + 100; the comparison in `0x510bb7df` is observed, not decoded), the GUI clears the awaited word, closes the popup (NAV_RULES `popup_confirm`, X) and the page shows the written value; MENU then follows the close rule (writes the page's cursor memory, 1918 = 5 in N3T, and closes). check_nav N3T predicts the event time from the lab state and checks it to the nanosecond (at T_pred - 1 the word is still 0x9ac6, at T_pred it is 0).

### 13.8 Decoded: the dial handlers, the page actuator, the page and tab edges (2026-12-13)

**Routing.** The GUI's message dispatch looks the message up in the 32-slot table `0x614b7964` {u32 message - 0x9003,
u32 case} (`0x5115bcf3..0x5115bd28`): 0x9032 (key 0x2f) goes to `0x5115c09c`, 0x9031 (0x2e) to `0x5115c0bf`, which call
the screen object's vt+88 / vt+92 with (message, data) only while the awaited word `(0x603710f8)` is 0 (B7; otherwise
they skip the call, `0x5115c0a4`, `0x5115c0c7`) (D). On the Setup menu the screen is the tab-menu viewer (vtable
`0x61527344`, X); its vt+88 / vt+92 are thunks `0x511bd4a2` / `0x511bd51b` that call the object's function words +72 /
+76: the main dial handler `0x511bd4ad` and the sub dial handler `0x511bd526` (X: return addresses `0x5115c0b3`,
`0x511bd4aa`, `0x5115c0d6`, `0x511bd523`). RIGHT and LEFT reach the next-page path `0x511bd37c` and the previous-page
path `0x511bd256` through the thunks `0x511bd371` / `0x511bd24b` (X). Before it passes every message to `(0x60375050)`
vt+4, the `0x0b02` state handler `0x5120cf55` calls API `0x50b465dd` vt+96 with (1, 0, 0) for the key ON messages
0x9004..0x900c, (0, 1, 0) for 0x9032 and (0, 0, 1) for 0x9031 (`0x5120d081..0x5120d0e7`, D); what that call does is ?.
Each dial detent arrives as one message with data -1 (a `MAIN+n` / `SUB+n` counter word +8) or +1 (+10) (X: `MAIN+2`
enters `0x511bd4ad` twice with data -1).

**Viewer fields.** +86 tab index, +88 page index (0-based), +92 the page's child screen, +96 the page's cursor-memory id
(D, the uses below). `0x511bd95a(level)` returns the constant 8 for level 2 (`0x511bd96f`) and the tab entry's page
count (u16 +2 of `0x6152722c + 12 * tab`) for level 3 (`0x511bd973..86`) (D): the tab count never depends on content,
and My Menu's page count is its tab entry's 5.

**Dial handlers.** Both first ask `0x511b5932` for the viewer's mode: 1 ends the event in `0x511b596c(0)`; 3 and 4 pass
it to the child (+92) vt+0 when there is one; otherwise, when the child's vt+4 returns 2, to the child as well (D; which
screens these modes are is ?; a dial on a page reaches the paths below, X). Then the main dial handler calls the
next-page path for data < 0 and the previous-page path for data >= 0 (`cmp d2,d3; bge` at `0x511bd4ff`; calls
`0x511bd506` / `0x511bd511`). The sub dial handler sets, for data < 0, tab = (tab == 0 ? 8 : tab) - 1, otherwise tab =
(tab == 7 ? 0 : tab + 1) (`0x511bd584..0x511bd5bb`), then page 0, on My Menu (tab 7) the page `0x51167973(-1, 1)`
returns when it is below 5 (`0x511bd5c4..e1`), and calls the actuator (0, 0) (D).

**Page and tab edges.** The next-page path `0x511bd37c` is at an edge when the page is the tab's last (level 3 - 1) or,
on My Menu, when `0x51167973(page, 1)` returns 5 (`0x511bd3e3..0x511bd417`). Not at an edge: page + 1, on My Menu the
page found. At an edge, for message 0x9032 alone, it reads 2010 (`0x511bd41e..3a`); when that is 0 the tab advances as
with the sub dial (8 -> 1 wraps), then page 0, on My Menu the page `0x51167973(-1, 1)` finds when below 5
(`0x511bd43f..0x511bd492`). The previous-page path `0x511bd256` mirrors it: an edge at page 0 or when My Menu's
`0x51167973(page, 0)` returns 5; at an edge with 2010 = 0 or from a key the previous tab (1 -> 8 wraps), and the page =
level 3 - 1 of the tab now current, on My Menu `0x51167973(5, 0)` when below 5 (`0x511bd2b7..0x511bd361`) (D). So with
2010 non-zero the main dial cycles within its tab, while RIGHT, LEFT and the sub dial do not read it. 2010 is Dial
Settings' "[main dial] Loop in Menu Tab" (X: OK there writes 2010 = 1 for Yes; its help reads "Switches the pages only
within the same menu tab when [main dial] is turned"), default 0 (No, refs/settings.mjs). X with `SET:2010=1` on E143:
from Setup page 6 main dial + gives page 1 and - page 6 again, RIGHT still My Menu, and on tab 6 page 1 main dial -
gives its page 5.

**My Menu's pages.** `0x51167973(start, forward)` returns the first page after start (forward 1: start + 1 .. 4) or
before it (0: start - 1 .. 0) with an item, 5 when there is none (`0x51167973..0x511679b8`); `0x5116794d` counts a
page's 7 item slots that are not -1; the item table hangs off the object `(0x6037125c)` that `0x51167085` makes (D). So
on an empty My Menu every page step is an edge: the tab is left from either internal page, entering it forwards (RIGHT,
main dial +, the sub dial) keeps page index 0 and backwards level 3 - 1 = 4, the internal pages 1 and 5 of the mymenu
rule (with 2010 = 1 the main dial gives 1 and 5 within the tab; X, MENU writes 1882 = 5 after main dial -). The lab's My
Menu has no items (X, every My Menu step above).

**Page actuator `0x511bde6b(mode, arg)`** ("tab actuator" in B1; it runs after every page or tab change). It reads 1878
(`0x511bde84`); when a child exists, +96 is not 3200 and 1878 = 1, it writes the page's cursor memory = `0x511bdaa3(0)`
+ 1 through vt+4 (d1 0) when the store differs (`0x511bde96..0x511bdedf`), then deletes the child (+92 = 0). It finds
the tab entry whose id is `0x61527174[tab]` and takes the page's id and its cursor-memory id (+96) from the entry's
lists (`0x511bdf07..0x511bdf6d`). The row argument: mode 2 passes arg; otherwise, when mode 1 and 1879 = 0, or when 1878
= 1, the page's stored cursor memory + 1, else 0 (`0x511bdf7b..0x511bdff0`). It then builds the child with
`0x5115bb61(6, {page id, row argument})` (`0x511bdffe`) (D); the child shows row m - 1 for argument m + 1 and row 0 for
0 (X; its reading is not decoded). The viewer's init (OPEN, `0x511bd0f9..0x511bd1c3`) reads 1879: 0 sets tab = 1881 - 1
and page = 1882 - 1; 2 sets tab 7 and page 0 or the page `0x51167973(-1, 1)` finds; any other value tab 0 page 0; then
the actuator (1, 0) (D; a branch taken when the viewer's +98 is 3 or more reads the record at +100 instead; it was not
reached, ?). Close is the viewer's message 0xaf00 at `0x511bd6ab`, which writes 1881, 1882 and the cursor memory
`0x511bdaa3(0)` + 1, each only when it differs (`0x511bd6c1..0x511bd7a4`; X: on MENU the viewer takes 0x900e, then
0xaf00, and the 1882 write returns to `0x511bd745`). The same `0x511bdaa3(0)` + 1 is My Menu's 2 of the close rule (I: X
gives 2 in both places; `0x511b562a`, which it calls, is not read).

1878 and 1879 are the Custom Menu's (tab 6) page 2 "Menu Cursor Settings" rows: Page Cursor Position, 0 Reset (default)
/ 1 Save, and Menu Start Position, 0 Recently (default) / 1 [camera] 1 / 2 My (X: the popups' writes and texts; Reset's
help reads "Does not save the cursor position for each page. When the page is changed, the cursor is positioned at the
top of the page."). X with `SET:1878=1`: Setup page 1 row 2, then RIGHT, writes 1914 = 3; page 2 row 1, then LEFT,
writes 1915 = 2 and enters page 1 at row 2; leaving My Menu writes 1920 = 2 (write return `0x511bdee1`). `SET:1879=1`
opens Shooting Menu 1 page 1 whatever 1881 and 1882 hold, `SET:1879=2` My Menu.

The reference (`Nav`, `NAV_RULES` page, tab, entry_cursor and open, now D) follows these rules with 1878, 1879 and 2010
from its store; check_nav's offline group pins them, and `emu/test/test_navrules.mjs` ("nav rules" in `bin/test.mjs`)
runs them against the lab on E143 with each setting set, checks the decode's anchors in the image, and has controls (a
reference blind to the session's setting disagrees with the lab).

**Open.** The rows' rule (UP/DOWN wrap) and the child's reading of the row argument are not decoded (`0x5115bb61`'s
kind-6 screen, `0x511b562a`); nor are the viewer's modes from `0x511b5932` and the +98 >= 3 start; what API `0x50b465dd`
vt+96 does with the key and dial notifications; the path from UI_IN's dial counters to the message data (13.3); My Menu
with items (the item table's source, and the 1/1 page count shown for the empty My Menu); the other bodies' handlers
(the rules are E143's, D and X there only).

## 14. EVF layout (B2, M8)

**Layout mode.** `SetLayoutMode` `0x510c2db4(mode)` accepts 0..3 and stores the byte `0x60368ba4` (D). Modes 0 and 1 pass themselves to vt+252 of the GUI object; modes 2 and 3 pass 1 (`0x510c2dc8..0x510c2dea`). So mode 1, which WinMain sets (`0x510c29c8`), draws layout 1 like modes 2/3. The page bars read `0x613a0cc8`/`0x613a0dc8` when the byte is 0 (`0x5110c5f7`, `0x5110c641`) and `0x613a0d48`/`0x613a0e48` otherwise (`0x5110c615`, `0x5110c667`). Panel 329 carries two rects per child (`rects` in `menudata.mjs`): rects[0] is an 800 x 600 layout, rects[1] the 900 x 600 one. The rule "mode byte 0 draws rects[0] and the 0x613a0cc8 bars" is D for the bars and executed for the rects (pages 1..6 below).

**Callers.** `CCommon::ChangeFinderStyle` `0x510c812d` (style 1/2 -> mode 2, style 3 -> mode 0); `CCommon::ConnectChangePlay` `0x510c412a`, reached from GUI message 0x9601 = sendEvent index 0x83 with data = lOutput; `0x510c857d`, which reads the OutputType table (run-time `0x6132c2cc`, read at `0x510c79d7` and `0x510c859c`). The lOutput jump table is at run-time `0x6132c04c` (read at `0x510c4319`; keys 0..8 and 0x8001..0x8007). M7's text gave `0x61329a4c` and `0x61329cc4`; nothing in the image refers to those. The {u32 key, u32 handler} table `0x6159ce14` is searched at `0x5124d483..a7` and `0x5124e3e8`; that it is the 0x9601 dispatch is the B2 investigation's reading, not re-walked here. CCommon (`(0x60368bac)`) +16 is the connect state.

**lOutput 7.** The handler `0x510c6c27` calls the camera API vt+20 (`0x50afcd3a`) with output 16; when that returns 0 it sets connect state 5 (`SetConnectState` at `0x510c6c71`, returning to `0x510c6c76`). getDisplayDeviceState maps the current output 8 (property 4513 of the EVF) to 5 (`0x50abd8e4..ea`). vt+20 reaches ChangeOutline, which reads the module-9 state twice (`0x50ab5780(9)` returning to `0x50abcfd7` and `0x50abcfe2`): with state 2 or 3 and a request that pairs with the current output (16 with 8, 8 with 16, 1 with 1, 2 with 4, 4 with 2; `0x50abcfed..0x50abd02c`) it returns 0 (`0x50abd03b`); otherwise it takes the RPC path (`0x50abd041` -> `0x50abd08e`), which in the lab ends at S-RPC with status `0xf0000001`, or, when `0x50abea2d()` is non-zero and module 9 is non-zero, sets module 9 to 4 (`0x50abd077`) and returns `0xf0000063`. State 2 is written only at `0x50ae0048` (API 70405, modes 1/2) and state 1 at `0x50ae0008`; the caller chain up to the boot take-over `0x501e6adb` is the B2 investigation's (D). The lab's module 9 is 1 after bring-up.

**Inputs (labelled, `MenuLab` with `evf_layout=True`, EVF only).** S-TAKEOVER: after GUI creation the lab calls `0x50ab6299(9, 2)` natively, the value API 70405 writes; from then on module 9 may be read only by ChangeOutline's two reads, any other reader raises (scope guard). Whether the camera is in that state at menu time is ?. H-CONNECT: `sendEvent(0x83, 7)` in POWER_ON, then settle. Why 7: it is the only lOutput that requests output 16, ChangeOutline pairs 16 with output 8, and its handler `0x510c6c27` sets connect state 5, which is getDisplayDeviceState(8) (D). M10B found the sender (next paragraph); the camera uses the device 6 row, lOutput 7 (X, hle-gaps/4.3a.md 4.3.10; its getOutputDisplay answers 6 itself at the monitor's normal position, hle-gaps/4.7.md 4.7.32).

**What then runs natively (executed, check_nav N7, check_menu G6).** ConnectChangePlay(7); its query 65803 answers 1, its gate word `(0x60375a9c)` is 0, and the branch after `0x510c4237` is skipped (below); vt+20(16) returns 0 without S-RPC; SetConnectState(5); setOutputType applies the finder-style setting 453 (default: style 2) -> `SetLayoutMode(2)`. At the menu entry (OPEN) the entry finds connect state 5 (`cmp 5` at `0x5120ccc9`) and calls `ChangeFinderStyle(3, 1)` at `0x5120ccd8` (returning to `0x5120ccdf`) -> `SetLayoutMode(0)`; the byte stays 0 after MENU and a second OPEN. Setting 453 is therefore not needed for the menu's layout. Query 65803 is on the path but does not decide the layout in the lab. Before the jump table ConnectChangePlay calls `0x510c91eb` (`0x510c4230`). That function first reads four values into its own locals: settings 304, 1265 and 288 through the getter `0x51287b45` (`mov 304/1265/288,d0`, a0 = sp+12/16/20, `0x510c91eb..0x510c920b`; the getter is the resource/settings API `0x50b4e3f0` vt+12 (text spec section 3) except for id 27, `0x51287b48..0x51287b8f`) and id 44 through `0x50b4e3f0()` vt+12 with a1 = sp+24 (`0x510c9212..0x510c9223`). Then it calls the camera API vt+56 = `0x50afcf14` (`calls (a1)` at `0x510c9232`; `mov 65803,d0` at `0x50afcf1a`), which takes none of those locals. It returns 1 only when the query returns 0, setting 304 is 0, and either id 44 is 1 with setting 1265 in {1, 3} or setting 288 is 17 or 18 (`0x510c9234..0x510c9258`). On 0 ConnectChangePlay takes `beq 0x510c4284` (`0x510c4237`). On 1 it has a second gate: it calls `0x51252c7b`, which returns the word `(0x60375a9c)`, and skips on 0 (`beq 0x510c4284` at `0x510c4242`); then it skips when its own (16,sp) is 1 or d3 is 1 (`0x510c4253..0x510c425b`); only past all of these does it call `0x510c9365(0)` and `0x510c9387` (not traced). The word `0x60375a9c` is set to 1 by six callers of the setter `0x51252c72` (`0x511625d8`, `0x51164ed9`, `0x5116e5dc`, `0x511768f8`, `0x511770c9`, `0x5117bcd6`; which events reach them is not traced) and cleared by ConnectChangePlay itself (`0x510c427d`, `0x510c4285`). `0x50afcf14` returns `0x50abdbb5()`, which is 1 when `0x50abaab7()` returns 0 (`0x50abdbb5..0x50abdbc1`); `0x50abaab7` returns 0 when `0x50424f9a(0x02020501)` is non-zero, or when `0x50424f9a(0x02020400)` is 0 and `(0x6035e9a0)` (`0x50ab4e0f`) is 0; what those properties mean is not traced. Executed (check_nav N7 asserts all of it): the query answers 1, the locals are [0, 2, 18, 0] (so the settings tests alone would pass), `0x510c91eb` returns 0, and `(0x60375a9c)` is 0 at `0x510c4235`. A one-off lab run that forced the query's answer to 0 at `0x510c9234` got `0x510c91eb` = 1, `0x51252c7b` = 0 and the skip anyway; the rest of the trace, the error log and the EVF composite were unchanged (byte-identical). So in the lab the EVF layout does not depend on the answer to 65803; on the camera the branch runs only when 65803 answers 0 and one of the six setters has run since the last ConnectChangePlay, and what it does then is not known. `0x50afcf14` is also called from other GUI code during the session (return addresses `0x51251c09`, `0x5125218f`, `0x5125125b`, `0x5120d58a`), not examined. Query 65826 (`0x50afd59c`) is not called in the executed trace. Further `ChangeFinderStyle(3, 1)` call sites after a `cmp 5` exist (a byte scan of the 23 direct calls finds 13 more, e.g. `0x51204dad`, `0x5120e28a`, `0x51238525`); whether each compares the connect state was not checked. DISPLAY cmd 28 runs `0x501daf7d`, which ORs bit 6 into CTRL3 (`0x41`), so the EVF-layout composite rests on A15 (vsc spec section 7). Registers against the same EVF menu without the inputs (N7C): only CTRL3 `1 -> 0x41` and OSDDMASPOS (unwritten -> 0) differ.

**The sender of 0x9601 (M10B, D).** The camera's CA side builds request 131 in `0x5105053c`: device 2 or 3 -> `mov 2,d2` (`0x5105055b`), device 6 -> `mov 7,d2` (`0x5105058a`); it stores 131 at (32,a3) and d2 (lOutput) at (36,a3) (`0x510505cf..0x510505d7`) and logs "CA->GUI CHG_OUT_LINE : TFT" (`0x612c92ba`) or "CA->GUI CHG_OUT_LINE : INTERNAL_EVF" (`0x612c930d`). It has two finder rows: device 5 -> `mov 3,d2` (`0x5105057a`, "CA->GUI CHG_OUT_LINE : EVF", `0x612c92f2`) and device 6 -> lOutput 7 ("INTERNAL_EVF"). lOutput 2 for the TFT is D. The camera passes device 6 for its finder on the eye sensor's event, by the call at `0x510504f8` (returning to `0x510504fd`; X, hle-gaps/4.3a.md 4.3.10, 4.7.md 4.7.32), so 7 is its own value; the handlers agree: lOutput 7 runs `0x510c6c27` (vt+20(16), SetConnectState(5), the state getDisplayDeviceState(8) maps to), while lOutput 3 runs `0x510c43db -> 0x510c6bb5` (vt+20(2), SetConnectState(3)) and then `SetLayoutMode(0)` at `0x510c43f3` (D). The jump table `0x6132c04c` sends lOutput 0 and 2 to the same handler (`0x610e537b` = code `0x510c435b`): {0, 2} -> `0x510c435b`, 1 -> `0x510c433c`, {3, 6} -> `0x510c43db`, 4 -> `0x510c43bf`, 5 -> `0x510c43a3`, 7 -> `0x510c4406`, 8 -> `0x510c438c`, `0x8001..` -> `0x510c445c` (run-time `0x610e5xxx` minus `0x10021020`). On EV_EYESENSOR_STATUS the application's event task (165) asks getOutputDisplay (from `0x5104f269`) and then calls `0x5105053c` (X, hle-gaps/4.3a.md 4.3.10); the way from EV_PRESS_EVFSW is not traced (the event has no producer in the lab).

**Live switches (M10B, play only; the nav token SWITCH and check_nav N7/N7C/N8 unchanged).** This paragraph and the table are the record of the switch as it was until 2026-10-15. Since then S-OUTSEQ is gone: the lab's switch sends no end or re-entry request, and the application ends and re-enters the screen itself (shutter spec section 7 items 53 and 57). Under control camapp 3 the switch is the firmware's own output change (`native_switch`, hle-gaps/4.3a.md 4.3.10). `PlaySession.live_switch` (`emu/src/lab/play.mjs`) ran, for a TFT <-> EVF switch from any screen play offers: the end request of the S-OUTSEQ rule (below), DISPLAY cmd 2 OPEN, H-RESEND, H-EYESTATE for the eye sensor (input spec section 8), H-CONNECT `sendEvent(131, 2 | 7)` and the re-entry request(s). S-TAKEOVER runs once at every play bring-up (TFT or EVF), with the module-9 scope guard for the whole session; only API 70405 on the boot take-over path writes state 2 (`0x501e6adb -> 0x50ab2309 -> 0x50adffda`, D) and no live switch writes it. Across every switch of the switch sweep module 9 is read only at `0x50abcfd7`, once per 131 (X). After 131 the B2 observers see ConnectChangePlay, vt+20 returning 0 with no RPC and SetConnectState 2 (TFT) or 5 (EVF) (X); then the layout byte is 1 on the TFT and on the EVF 0 in the menus and the initial-setup screens, 2 elsewhere (X, a post-condition of every switch). 131 alone repaints nothing in any state tried (X, two investigations); each screen needs a re-entry request (S-OUTSEQ's, a stand-in, then; the application's own now):

| GUI state (panel) | Class | End | After 131 | Evidence |
|---|---|---|---|---|
| `0x0108` (10) | shooting | | 125 | X, scenario `switch-shoot`: EVF windows equal an EVF start |
| `0x0108` (488) | bulb | | 177 | X |
| `0x0104` (6) | black | | 153 | X (with no re-entry the new channel's OSD planes stay unprogrammed: UNWRITTEN) |
| `0x0b02` | menu: Setup tabs, sub-screens, popups, help, Wi-Fi (386); not panel 430 (All WB±, refused then, below) | | 183 EVT_REFRESH_PANEL | X: the menu reference's layout 0 / 1; 122 EVT_ST_CHANGE_EVF gives the same windows |
| `0x0b03` (439 / 411 / 394) | initial setup | | 183, then the opener of the panel shown: 439 -> 241, 411 -> 242, 394 -> 243 (another panel refuses) | X (also when the screen was opened by a debug token) |
| `0x0417` / `0x0418` | direct WB / Picture Mode | 164 | 163:3 / 163:4 | X |
| `0x0414` | item bar (store 819 names the item) | 164 | 163:n, n from store 819 (below) | D table, X |
| `0x0407` (496) | WB dial-direct | 164 | 219 | X (store unchanged; re-opens like direct WB) |
| `0x0505` | playback | 134 | 133:1 | X |
| `0x0401` / `0x0403` / `0x0404` | Super Control Panel | 186 | 185:0 | X, scenario `switch-scp` (cursor 261/293 kept) |
| any other | refused then, not since 2026-10-15 | | | |
| any state while the GUI task is not at its message receive (below) | refused, now too | | | |

FUNC_DIRECT (`0x0407`) has more panels than 219's 496: ISO dial-direct (217) and OK on most Super Control Panel cells open panel 452, OK on AF Target Mode (item 85) panel 491 (X). Which request re-enters those was not known, so until S-OUTSEQ went (2026-10-15) a switch there was refused (X); so was a switch in `0x0409` and `0x0416` (section 15) and in Connection Setup, panel 444, which OK on Device Connection in the Wi-Fi menu opens: in `0x0c08` SS_EDIT/ID_ST_INTERNAL_WIFI_FROM_REC when the menu came from request 192 (X), in `0x0c06` SS_EDIT/ID_ST_INTERNAL_WIFI_FROM_MENU when it came from the Setup menu (tab 7 page 4 row 3, panel 386, OK on row 0 or 2; X); before this guard such a switch re-entered with 219 and silently landed on panel 496. The lab's switch (camapp 1 and 2) also checks after the re-entry that the GUI state and panel are the ones it started from (from `0x0401` SCP_PREPARE any SCP state), and stops with an error otherwise; under camapp 3 the screen is recorded, not judged (hle-gaps/4.3a.md 4.3.10).

**S2's rec view: the re-entry takes the shooting screen (2026-11-16).** From START_RECVIEW to END_RECVIEW (S-RELSEQ, 500 ms of lab time then, MODE_RECVIEW's time since 2026-12-24) the GUI stays in `0x0108` but on its rec view screen: `0x511f9fc1` sets its panel word `(0x60371628)` through `0x511fa2fb`, which picks 475, 477 or 481 by properties 24, 404, 266 and 27 (`0x511fa38d..0x511fa3c4`), then asks the camera API's vt+232 (`0x50b51744`, API 131398 = 0x20146, getRecViewState: `0x50adc88e` reads the rec view component's state word `(0x6035e9c8)` through `0x50ab5f53`), and when that does not answer 1 with a rec view it shows no panel, ShowPanelEx(0) at `0x511fa2e0` (D). The lab held that component in standby (S-RVSTANDBY), so the answer was no rec view and the panel 0 for the whole rec view; since 2026-12-24 its word is 4 during it, and E143 under camapp 1 shows panel 477 (X, `docs/hle-gaps/4.3.md` 4.3.83); END_RECVIEW then brings back panel 10 (X, E143's word read 477; the camera's component would answer a rec view and show 475 / 477 / 481, I). A switch there first stopped the session: the application's re-entry ends the screen (ShowPanelEx(0) at `0x512054a6`) and builds the shooting screen, panel 10 (`0x511eb186`), the same two calls as a switch from the shooting screen (X), and the check compared it with panel 0 (`SWITCH:evf: the re-entry landed on GUI state 0x0108 panel 10, not the screen the switch left (0x0108 panel 0)`; LV up to 0.5 s after S2's rec view began, on E143, E146 and E147, X). The application does not ask for the rec view again, so the screen the switch holds the re-entry to there is the shooting screen: from `0x0108` panel 0 while S-RELSEQ's rec view runs, `live_switch` expects `0x0108` panel 10 and marks the record `from_recview`; END_RECVIEW afterwards leaves panel 10 as it is, and S-RECVIEW keeps the capture's frame on the live-view plane to its end (X, `emu/test/test_dispswitch.mjs`; the mutant `recview-unheld` restores the old check as the control). Whether the camera's application keeps the rec view across a display change is not read (?).

**All WB± (`0x0b02` panel 430) refused a switch until 2026-10-15** (`OUTSEQ_REFUSED`, gone with S-OUTSEQ; play has no such refusal now, and a switch there has not been run since). The panel is the WB compensation screen with its G/M A/B grid, opened by Shooting Menu 1 page 2 row 3 and the same row on tab 4 page 2; it is the only one of the 222 first-level menu sub-screens swept (tabs 1-7, every row) whose switch fails. Executed order on 131 there: ConnectChangePlay(7), vt+20 returns 0, SetConnectState(5), SetLayoutMode(0), then two camera requests `0x50af8487` (caller `0x50af7d8d`) with no RPC origin, ShowPanelEx(329) (return `0x511be209`) closing the screen to the page, and two background-jpeg requests (origin `0x512504f1`) for the page (X). So the GUI closes the screen on 131 itself, as in `0x0b03`, but only after camera requests whose effect is not known (the lab answers every RPC with 0), and the 183 re-entry would refresh panel 329, not 430. Play refused the switch before any lab action (X, LV and the eye sensor); without the refusal the switch ended in a session error with H-CONNECT's RPC check.

**A GUI task that is not at its message receive refuses a switch** (`PlaySession.gui_busy`, any screen). At rest the GUI task waits in GetEvent's receive (return addresses `0x510ba41b`, `0x510be85d`, `0x50b81c7b`, `0x50b01b3d`, `0x50ac5b64` on its stack) with no timeout, so it is not in the kernel's timeout queue (X); a task in that queue is in dly_tsk or a finite wait (kernel spec section 2.2) and would not take 131. One screen gets there: Setup tab 7 page 6 row 3, Level Adjust (`0x0b02` panel 387), then 'Adjust' and OK. The GUI task calls `0x5004ad13` (from `0x5004a604`; debug string `0x60117b53` "acc-adj heap_head"), which sleeps with dly_tsk(20) (`0x5004adce`) until a sample counter has moved 12 times (`cmp 12,a3` at `0x5004add5`). `0x50049771` reads the counter through the pointer `(0x62963f58)`, which `0x50048cb9..bf` sets to `0x6034d9d4`; only `0x500491b5..be` in `0x5004910a` increments it, after packing sensor bytes `0x62963fc8..` and before setting flag `(0x60043114)` (D). Until 2026-10-23 the lab ran neither, so the pointer was 0, the loop read the word at address 0 and never ended (X: 143 dly_tsk calls from `0x5004add5` in 3 s of lab time; after the OK the GUI took no message, UP drew nothing). Since then the ACC module init runs at the play bring-up and a sample arrives with each of ACC_MAIN's 80 ms cycles (hle-gaps/4.7.md 4.7.3): the loop ends after about 1 s of lab time and the GUI returns to the shooting screen (X, check_level L4); a switch during that second is still refused. Under control camapp 3 the way back waits for TAKE_FUNC's replies to the application's commands 29 and 25, which the lab's stand-ins deliver at a step's end, and on E146 and E147 it ends in the touch driver's 1 ms wake sleep (`0x501eaacd` on E146), so L4 runs its 2 s in 50 ms waits as the player does (X, hle-gaps/4.1.md 4.1.36). That the sensor is the level gauge's accelerometer is I ("acc-adj", Level Adjust). Before the guard LV there ran the OPEN and 131, the GUI did not take the 131, and H-CONNECT's check put the session in an error state on the EVF; now LV and the eye sensor are refused and the session keeps running on the TFT (X; the gui-busy-unchecked mutant lets the switch run). The first-level sweep above did not include this second-level action; before 'Adjust', panel 387 switches like the other sub-screens, and OK on 'Reset' leaves for the shooting screen, which switches as usual (X).

`0x0414` SS_MENU_LV/ID_ST_MUTE_CONTROL_2ND panel 466 is one item bar for several items, and store 819 picks the item: 163:5 shows shutter speed (819 = 5), 163:6 aperture (4), 163:7 exposure compensation (3), 163:8 ISO (6), 163:9 Electronic Zoom (0), 163:11 Headphone Volume (1) (X, each from a fresh session). The 0x9715 handler writes store 819 for data 5..11 with 5, 4, 3, 6, 0, 2, 1 (`0x51206108..0x512061b5`, D); its inverse gave S-OUTSEQ (until 2026-10-15) the bar's re-entry for the item the store names: 819 = 5 -> 163:5, 4 -> 6, 3 -> 7, 6 -> 8, 0 -> 9, 1 -> 11; 2 needs data 10, which starts the firmware task `0x50ab83f4` (not modelled), so that switch was refused. OK on the Super Control Panel's ISO or Exp. Comp. cell writes 819 = 6 / 3 and opens the same bar, and the re-entry brought back that item (X: TFT windows byte-equal before and after LV, LV).

**EVF geometry (X, latched registers).** In the menus the three OSD planes are 800-wide layouts scaled 2x (RSZ2 `0x800`), as in N7. The shooting screen, the direct screens, playback and the Super Control Panel keep a 900 x 600 canvas: GUI layers 1 and 2 are scaled into the EVF by the VSC (OSD2/OSD3 RSZ1 `0x11`, RSZ2 `0x904`, RSZ4 `0x8e0`, AREA1 `0x32063c`, AREA2 `0x2d0438`: 1596 x 1080 output, every one of the 900 source columns sampled), layer 0 is 1600 x 1200 at 1:1. Before M10B the GUI was not told and kept the TFT programming, which the EVF showed as the top-left 800 x 600 doubled: the right 100 columns were cut off.

**What a re-entry loses** (S-OUTSEQ's requests, until 2026-10-15). A row whose re-entry opens the screen again starts it afresh. In `0x0b03` the GUI itself closes the screen on 131: ShowPanelEx(0) from `0x5120e0e4` (return `0x5120e0eb`), and 183 then leaves for `0x0104` (X), so the opener brings the screen back from scratch: a date typed but not confirmed shows `----.--.--` again and the language cursor is back on its first entry (X). In `0x0417` / `0x0418` 131, 183 and 122 repaint nothing (X); 164 then 163:3 / 163:4, and 164 then 219 for WB dial-direct (`0x0407` panel 496), open the screen again on the top item of its left column and the stored value: the strip scrolls as a fresh open does, and a left-column item selected before the switch is lost (Keep Warm Color and the WB compensation grid in direct WB and WB dial-direct, a Picture Mode parameter such as Sharpness), while values already written stay in the store (X: WB dial-direct with Keep Warm Color and Picture Mode with Sharpness). The time-zone setup, the item bar, playback, menu popups and the Super Control Panel cursor survive a round trip byte-identically (X, verifier sweep). Play marked the three lossy rows in the switch record (`reopens`). Since then the application chooses the screen: from the Super Control Panel it ends the panel with request 186 and goes to the shooting screen (camapp 3, D and X, hle-gaps/4.3.md 4.3.27); whether it keeps an entry on the lossy rows' screens is not read (?).

**Not settled.** Whether the branch `0x510c4244..0x510c4282` runs on the camera (query 65803 answering 0 and `(0x60375a9c)` set by one of its six setters) and what it does; the normal-boot route to connect state 5 (module 9 is 1 after the lab's boot, so the RPC path would ask a server the lab does not run); the EVF button's way to the sender `0x5105053c` (EV_PRESS_EVFSW has no producer in the lab; the eye sensor's is settled: device 6, lOutput 7, and the application picks the screen after the switch itself, hle-gaps/4.3a.md 4.3.10); what CTRL3 bit 6 does (A15); a photo of the camera's EVF menu.

## 15. Screens beyond the menu (M10)

The interactive play mode (`emu/bin/play.mjs`, `emu/src/lab/play.mjs`, input spec `docs/om1-input-spec.md`) reaches GUI screens other than the Setup Menu with sendEvent requests the camera application would send. The GUI's side of each one runs natively; until 2026-10-15 the application, task 58, did not run and the player sent these requests in its place (S-CAMSEQ, by rules that were inference); since then the application runs in every play session and sends its own (shutter spec section 7 item 57). Tags as in section 13: X executed, D read from code, I inference.

**Dispatch.** A request index maps through `0x614b5a14` like a key (section 13.1). Four indices map to `0xf001` EVT_REQ_REC_DISP_INFO (125, 169, 172, 176). From POWER_ON (`0x0102`) or the closed menu (`0x0104`), 125 enters `0x0108` SS_COMMON/ID_ST_CA_REQ_DISP and shows panel 10, the shooting / standby information screen (X). Entry 0 of the touch-pattern table `0x615a04e0` is `{panel 10, Genifa id 0x6003, pattern 1, 0x6127cfff}` (D): the shooting screen has GUI touch areas (input spec section 6).

**Paint gate and S-BGDRAW.** The GUI asks `0x50b3dcca` (reached by `calls (a2)`, vtable +12) before painting some panels; natively it returns a value that keeps the paint held on the shooting screen and in playback (0 engine commands, X; the chain `0x50ae5095` -> `0x50ab5683` = `(0x6035e9d4)`, written only at `0x50ab6053`, and `0x50ae55b9` loading `0xf0000058`, D). S-BGDRAW returns d0 = 0 to two of its four callers (return addresses `0x510c9a07`: shooting screen, direct WB / Picture Mode, dial-direct; `0x510c9cf5`: playback) and lets the other two run natively (`0x510ca74f` menu entry and Wi-Fi menu, `0x510c98f6` menu close and black screen), as every lab before M10, so the menu runs the paths the nav harness runs (X: states, menus and frames equal). Without S-BGDRAW the shooting screen never programs its OSD planes (composite UNWRITTEN, X). Under control camapp 3 `(0x6035e9d4)` is 1, the shooting component answers the draw and both callers run natively (`docs/hle-gaps/4.2.md` 4.2.11); S-BGDRAW stays there only with `--take stand-in`.

**Request data.** EVT_START_LV_CONTROL (163) takes a screen number in its data word: 3 direct WB (`0x0417` SS_MENU_LV/ID_ST_DIRECT_WB, panel 496), 4 direct Picture Mode (`0x0418`, panel 500), 5 the item bar on shutter speed (`0x0414` SS_MENU_LV/ID_ST_MUTE_CONTROL_2ND, panel 466; data 5..11 pick other items, section 14) (X); 2 and 14 fault or hang and 1 is FUNC_DIRECT with nothing drawn (screens investigation, X); 0 stopped at the unmodelled inter-CPU doorbell and opens the Super Control Panel since M10B (below). EVT_REQ_START_PLAY (133) with data 1 shows "No Picture" (`0x0505` SS_PLAY_SINGLE/ID_ST_NO_PICTURE, panel 324, X); choosing 1 among the values 1, 3, 7 that reach it is I; 5 and 6 fault.

**Reachable screens** (each from a fresh shooting screen unless noted; X for every row):

| Request (index:data) | GUI state | Panel | Drawn |
|---|---|---|---|
| 125 | `0x0108` | 10 | shooting / standby information |
| 135 | `0x0b02` | 329 | Setup Menu (sections 1-14) |
| 133:1 | `0x0505` | 324 | "No Picture" |
| 163:3, 163:4, 163:5 | `0x0417`, `0x0418`, `0x0414` | 496, 500, 466 | direct WB, direct Picture Mode, the item bar on shutter speed |
| 177 | `0x0108` | 488 | bulb timer box |
| 192 | `0x0b02` | 386 | Wi-Fi menu |
| 241, 242, 243, only from `0x0104` | `0x0b03` SS_MENU/ID_ST_INITIAL_SETTINGS | 439, 411, 394 | language, date, time-zone setup |
| 153 | `0x0104` | 6 | black screen |
| 219 | `0x0407` SS_MENU_LV/ID_ST_MENU_FUNC_DIRECT | 496 | WB dial-direct on the direct-WB panel (41 engine commands; arrows and dials redraw it, X) |
| 217 | `0x0407` SS_MENU_LV/ID_ST_MENU_FUNC_DIRECT | 452 | ISO dial-direct (10 engine commands: the cursor box and arrows, the item cells without labels; why is not traced); LEFT, RIGHT and the dials write ISO (store 1671) since H-AEINIT (below) |

From `0x0108` the initial-setup requests 241..243 do nothing (X); the player offered them only in `0x0104`, which S-CAMSEQ left at once, so they needed `--no-camseq` (both gone since 2026-10-15). **H-AEINIT (M10B fix).** Before it, LEFT, RIGHT or a main-dial detent in ISO dial-direct stopped the lab with fault 6 at `0x5056319c`, `div d1,d0` in the interpolation `0x50563138` (`(d0 - d3) * (a3 - a1) / (a2 - a1) + d3 + a0`, `a2 - a1` at `0x50563195..98`), and so did a dial step or a FUNC_DIRECT change on six Super Control Panel cells (Metering, Drive, ISO, Exposure Comp., Flash Mode, Flash Exposure Comp.). The store write reaches it through the callback chain `0x50563209 <- 0x505622d4 <- 0x505613c4` (return addresses, X). a1 and a2 come from the u16 table `0x62a91abe`, which only `0x50560b29` fills (D): it clears `0x62a919dc`, `0x62a91a2c`, `0x62a91a84`, `0x62a91aba`, sets `(0x62a91aba)` = `0x505631a5(1194)`, `(0x62a91abc)` = `0x500417da(6730, 0)`, writes the step table `0x62a91abe[i]` from `(0x62a91aba)` and `0x62a91af0[i]` = `0x500417da(6458, i)` for i 0..24, and calls `0x50562f1b`. Its only caller is `0x50572574` in `0x505724cc`, which `0x50553649` calls (`0x5055365b`), which the boot sequence calls at `0x501e90c4` (after its progress print "2_p"); the lab does not run that chain. Play runs `0x50560b29` natively at bring-up (pre-condition: the four regions still BSS 0; post-condition: the step table strictly increasing). Kinds 6730 and 6458 are F-store objects 420 and 403, image templates of 0 because the lab has no flash data, so the interpolation returns `(0x62a91abc)` = 0; what it computes on the camera is not decoded. With it every dial step on all 22 panel cells and LEFT / RIGHT / main dial in every FUNC_DIRECT dialog the cells open run without a fault (X, fix sweep; the no-aeinit mutant brings the fault back); UP, DOWN and INFO do nothing in ISO dial-direct. Not reachable: playback with images (no media model), the start-screen logo and version check (132, 137: state only, content ?), and the requests that fault or hang (163:2/14, 139, 143, 165, START_PLAY 5/6).

**Super Control Panel (M10B).** OK on the shooting screen is ignored by the GUI itself (no state change, no engine command, no call of `0x50aa9d43`, X). Indices 163 and 185 both map to 0x9715 EVT_START_LV_CONTROL and 164 and 186 to 0x9734 EVT_END_LV_CONTROL; the application's own sites use 185 / 186 (`0x5106e2da`, `0x51077be4`, ..., D). Stage 1 of 0x9715 (`0x51206068`) switches on the data word: 3, 12, 13 direct screens; 4 Picture Mode; 5..11 write store 819 (above) and open the item bar `0x0414` on the item 819 names (section 14); anything else falls to the default case, which enters `0x0401` SCP_PREPARE, and `0x5120faba` then picks `0x0403` ID_ST_MENU_DTL_SCP or `0x0404` ID_ST_MENU_RC_SCP from the Control Settings id that the mode redirect `0x51287c84 -> 0x51287d18` names (330 for P/A/S/M): 2 -> DTL, 3 -> RC (D/X; `SET:330=3` then OK reaches `0x0404`). Data 0 in that branch is the store-driven entry; which application site runs on OK and with which data is not read (?); until 2026-10-15 S-CAMSEQ Q4 sent 185:0 in its place (I), and since then the application opens the panel on OK itself. Data sweep (M10, X): 6, 7, 8, 9, 11 -> `0x0414`, 12, 13 -> `0x0417`, 10 -> the firmware task `0x50ab83f4` (not modelled), 15 / 16 -> `0x0403`. Entering the panel calls `0x50aa9d43`, which posts `0x50aaa173` to CPU 2 and waits for its reply; that path runs natively up to the missing CPU since M10B (input spec section 8: H-IPIINIT, A-IPI, S-CPU2; intc/timer spec section 2). Then the panel paints natively (panel 467, 83 engine commands on a fresh shooting screen). The cursor is store ids 261/293, item ids; the panel opens on 111 Picture Mode, and RIGHT, DOWN, LEFT, UP pressed in turn from there move it to 9 WB, 241 Face & Eye Detection, 289 AF Mode and back to 111 (X); UP alone from 111 gives 85 AF Target Mode (X); a dial step writes through vt+4 (X, cell sweep of 22 cells, TFT and EVF start alike): most cells write one store id with d1 = 1 (next) or 2 (previous), a positive main-dial detent and a negative sub-dial detent giving 1, but the id written is not always the cursor's item id (9 WB -> 1548, 24 Shooting Mode -> 3200, 6 ISO -> 1671, 85 AF Target Mode -> 163); Picture Mode (111) and Drive (3265) write d1 = 0 with the new value in a1 (111: main +1 -> a1 2, sub +1 -> 0; 3265: main +1 -> 30, sub +1 -> 24); cells 860 and 1098 each write the eight ids 1330, 1331, 1334-1337, 1340, 1341 with d1 1 / 2 and a1 10..12; Button Function (1378), Shutter Speed (1669), Aperture Value (1667) and Wi-Fi/Bluetooth (1684) write nothing. Six cells need H-AEINIT for that (above). On AF Target Mode (item 85, store 163, descriptor list `[0, 1, 2, 3, 5, 10, 6, 7, 8, 9]`) the main dial cycles 2, 3, 5, 10, 0, 1 in list order; 6..9 are skipped, why is not decoded (X). Shooting Mode (item 24 / 3200) refuses the write with `0xf0000016` and the store stays unchanged (X). OK on a cell opens its direct screen (WB -> `0x0417` panel 496, Picture Mode -> `0x0418` panel 500, ISO and Exposure Comp. -> `0x0414` panel 466 with store 819 set to that bar, AF Mode and ten other cells (289, 241, 16, 17, 3265, 1, 269, 157, 860, 1098, 695) -> `0x0407` FUNC_DIRECT panel 452, AF Target Mode -> `0x0407` panel 491, Button Function (1378) -> `0x0409` SS_MENU_LV/ID_ST_FUNC_DIRECT panel 351, where OK opens panel 392, the card cell (1129, its title line shows Standard) -> `0x0416` ID_ST_MENU_REC_MODE panel 339, "Card Slot Settings"; X, cell sweeps). OK on Wi-Fi/Bluetooth (1684) takes the GUI to `0x0104`, from which S-CAMSEQ Q1 brought it back to the shooting screen (since 2026-10-15 the next request is the application's own; which one it sends here is ?); on Shooting Mode (24), Shutter Speed (1669) and Aperture Value (1667) it does nothing (X). Until 2026-10-15 a display switch was refused on FUNC_DIRECT panels 452 and 491, in `0x0409` and in `0x0416` (no re-entry request known, section 14); outside the panel the same held for Connection Setup panel 444 ("Connection Setup 1/3"), which OK on Device Connection in the Wi-Fi menu opens: `0x0c08` SS_EDIT/ID_ST_INTERNAL_WIFI_FROM_REC from request 192's menu (X), `0x0c06` SS_EDIT/ID_ST_INTERNAL_WIFI_FROM_MENU from the Setup menu's (X), and for the menu's All WB± screen (`0x0b02` panel 430, section 14). Cell names are the panel's own title line with the cursor on the cell (X). MENU and S1 close to `0x0104` (X). The snapshot words are the audio sequencer's level (peak) data (CPU-2 task `0x200e`, aud_seq; intc/timer spec section 2) and are lab RAM that CPU 2 never wrote, so they read 0. The Live Control, live-guide and ART variants are reached since 2026-12-13 (settings spec section 11: the picker `0x5120faba`, the redirect `0x51287d18`, Movie's setting 1202 and the group 3398); not reached: SCN; a decode of each cell's value -> image / string mapping (no offline decoder; the writes, the descriptor order and the repaint from the store were checked instead, X); what the camera does after MENU in the panel.

**The menu close and UI_IN's switches.** With UI_IN running and group 4 pushed all ones (HDMI `0x0501`, CEC, lens and grip bits), MENU at the top level closes the menu by painting the black panel 6 (6 engine commands); with group 4 at the old state 0 of every lab before M10 nothing is painted and the nav harness's frames match (X, by bisection). The GUI's check is `0x50abaab7`: it asks `0x50424f9a` for HDMI `0x02020501` and for `0x02020400` (D); panel 6 comes with both bits at 1 and with neither alone (X, input spec section 3). The player's idle image keeps switches at 0.

**Hand-back to the camera: `0x0104` and the screen timeouts (PLAYFIX).** Names (D): the state-set table `0x61596fb8` (12-byte rows {u16 set, u32 name, u32 child table}) gives set 1 = SS_COMMON (child table `0x61595c48`, 8-byte rows {u16 id, u16, char *name}), whose entry 4 is ID_ST_BLACK_SCREEN, so `0x0104` = SS_COMMON/ID_ST_BLACK_SCREEN; the GUI message table `0x6159a3a4` holds `{0x9acf, "EVT_END_FUNC_MENU"}` at `0x6159ad54`. It is the state the GUI returns after handing control back to the camera application: it draws nothing new and takes no key until the camera's next request (X: in play before PLAYFIX, frames stopped and arrows and dials had no effect there; MENU opened the Setup Menu through S-CAMSEQ Q2; since 2026-10-15 the application, task 58, runs in play and takes the GUI on from `0x0104` itself, so what this section says of S-CAMSEQ and its Q1 is a record). The Super Control Panel's inactivity timer (D): the panel object starts Genifa timer 510 at `0x5118586c movhu (a0),d0; 0x5118586e mov 8000,d1; 0x51185871 call 0x5124f980` (GenifaStart; a0 = d3 from `0x5118586a`), then `mov 532,d0; mov 200,d1; call 0x5124f980` (`0x51185878..7e`, the 200 ms refresh); every key restarts it at `0x51185e8b mov 8000,d1; 0x51185e8e movhu (48,a0),d0; 0x51185e91 call 0x5124f980`. On expiry the dispatch posts EVT_END_FUNC_MENU, and the `0x0403` handler `0x512117f1` is `add -4,sp; mov 21,d0; mov 3,d1; call 0x5124f5b5 (PostEventToCA); mov 260,d0; ret`: the GUI tells the camera (21, 3) and returns state `0x0104`. Executed (X, repo tree): GenifaStart(510, 8000) at lab 0.269 s with the Genifa clock `0x603679d0` at 20 (return `0x51185878`); the dispatch kills 510 at lab 8.706 s with the clock at 8020 (return `0x510e8538`); `0x0104` by lab 8.719 s, 318 engine commands in the closing slice and none in the next 2 s; request 125 then gives `0x0108` panel 10. Other screens time out the same way (X, observer on `0x5124f5b5`, --idle off; D for the sites). The lab times are those of the PostEventToCA call in an in-process run in which each screen was opened at lab 0.286 s (the SCP by OK, the item bar by request 163:5, WB dial-direct by request 219):

| Screen | Genifa timer, ms (start site, return) | PostEventToCA at lab s | PostEventToCA (return) |
|---|---|---|---|
| Super Control Panel `0x0403` panel 467 | 510, 8000 (`0x51185871`, `0x51185878`) | 8.710 | (21, 3) (`0x512117ff`) |
| item bar `0x0414` panel 466 | 547, 8000 (`0x511d0c2a`, `0x511d0c31`; `mov 8000,d1` at `0x511d0c27`) | 8.710 | (21, 3) (`0x51213590`; sequence at `0x51213585..89`) |
| WB dial-direct `0x0407` panel 496 | 500, 8000 (`0x51184a34`, `0x51184a3b`; `mov 8000,d1` at `0x51184a31`) | 8.278 | (21, 3) (`0x51211070`; sequence at `0x51211065..69`) |

Screens opened from a Super Control Panel cell with OK also close about 8 s after they open, with (21, 3) and Q1 (S-CAMSEQ's, until 2026-10-15) back to `0x0108` (X, --idle off, 100 ms WAITs; their timers are not identified): direct Picture Mode `0x0418` panel 500 (cell 111; post sequence `0x512149c2..c6`, return `0x512149cd`), direct WB `0x0417` panel 496 (cell 9; `0x51214820 mov 3,d1; 0x51214822 mov d2,d0; call 0x5124f5b5`, return `0x5121482a`, d2 = 21 executed), FUNC_DIRECT `0x0407` panels 452 (cell 289, AF mode) and 491 (cell 85, AF target mode; both return `0x51211070`, the WB dial-direct site), and the item bar `0x0414` panel 466 (cell 6, 8.49 s); ISO dial-direct (request 217, `0x0407` panel 452) closes the same way. Not closed after 20 lab s of 1 s WAITs (X, TFT and EVF): direct WB and direct Picture Mode opened by requests 163:3 / 163:4, `0x0409` panel 351 and `0x0416` panel 339 opened from the panel, the bulb timer, the Wi-Fi menu, `0x0104` panel 6 and playback.

WB dial-direct draws nothing while idle and its Genifa clock keeps pace with lab time; the panel and the item bar refresh every 200 ms and lose about 5 % (X, PLAYFIX: the Genifa clock `0x603679d0`, +10 per Genifa tick at `0x510c1cd8`, advanced 920..990 per lab second on the panel, mean about 0.945, and 960..1000 on the shooting screen). Lost 2 ms software ticks account for all of it (X, PLAYFIX, 0.286..6.286 lab s on the panel in 100 ms WAITs, per lab second): the tick callback `0x50058ffc` ran 496, 484, 457, 475, 483, 458 times (500 expected); the 10 ms Genifa timer callback `0x50ab8fe6` (a0 = 10, created at `0x50ab8e31`) 100, 96, 92, 95, 96, 92 times; and the Genifa clock (`+10` at `0x510c1cd8`; every observed call returns to `0x50ab8fdc`) by 1000, 960, 920, 950, 960, 920. That is one 10 ms callback per 5 ticks and one +10 per callback (2853 ticks, 571 callbacks, 571 increments), so no Genifa wakeup is lost; the lab drops ticks while a display step runs (ROADMAP "Open follow-ups by milestone", M9). Correction: a first PLAYFIX measurement put the tick loss at about 2 % from the first 2 s after the panel opens (979 of about 1000), where the Genifa clock also ran at 0.98. Other PostEventToCA sites of the same shape (D): the panel's S1 handler `0x5120f831..42` is the same sequence (`(21, 3)`, return `0x5120f83f`, then `mov 260,d0`); MENU in the panel (`0x5120ea8a..98`) posts `(21, 8)` and also returns 260; MENU on the Setup top page posts `(20, 3)` (return `0x5120d5c7`, scp0104 investigation). A static scan finds 60 `mov 21,d0; mov p,d1; call 0x5124f5b5` sites (p = 3 at 46 sites, 5 at 2, 6 at 1, 8 at 4, 9 at 7, D), and the scan misses other shapes such as direct WB's `mov d2,d0`. 59 of them lie in `0x5120e3a8..0x51215433` (the GUI's state handlers; returns `0x5120e3b3..0x5121543e`). The other, `0x512060a7`, is in the EVT_START_LV_CONTROL handler `0x51206068`, on the branch taken when three tests pass (D): `(44,sp)` == 1 (`0x51206095..99`, word +12 of the record that the vtable +44 call of the object from `0x510848b5` fills at `sp+32`, `0x51206070..7f`), `(16,sp)` == 8 (`0x5120609b..9f`, the first word the vtable +12 call of the object from `0x50b4e3f0` writes to `sp+16` for d0 = 695, `0x51206081..93`) and data == 2 (`cmp 2,d0; bne` at `0x512060a3`) and is followed by `clr d0; jmp 0x51206319`: it posts (21, 3) without returning `0x0104`. Of the 46 p = 3 sites, 19 are followed directly by `mov 260,d0; ret` (D). So (21, 3) does not always come with `0x0104`; that it is the generic "screen ended, back to the camera" notification is I (its count and placement). PostEventToCA hands event 21 to `0x51084994`, whose table `0x61309100` maps it to code `0x4000013` for the CAM_APP queue (D, scp0104 investigation); its reader, task 58, runs in play since 2026-10-15 and answers by itself (shutter spec section 7 item 57), but the handler of `0x4000013` is not found (?). Until then the player answered (S-CAMSEQ, input spec section 8), and the rest of this paragraph is the record of its rule. It answered a `0x0104` entered in lab time between inputs with Q1 (request 125) only when an observer at `0x5124f5b5` saw (21, 3) since the last step that was not a WAIT; any other `0x0104` entered that way was an error. Input steps kept Q1 without that gate (MENU in the panel, `(21, 8)`, was answered by Q1 as before). The check also ran after the frame that follows lab work, whose run on to the frame boundary can cross an expiry, and when Q1 ran there the shooting screen's frame was published at once (fix1: before it, a WAIT that ended just before the panel's expiry returned in `0x0104`; without the second frame the status reads `0x0108` while `/api/frame` keeps the panel, PLAYFIX). The 8000 ms and the post sites were read from the image (X: without Q1 after lab time play stayed in `0x0104`); scenario `scp-timeout` waits through the panel's expiry, and scenario `scp-edge` is a WAIT whose frame's boundary run crosses the expiry and needed Q1's own frame; a replay of a wall-idle session whose Q1 comes from an internal camseq entry alone kept every later lab time (X).

## 16. The adjust rows and the Bluetooth row (2026-12-13)

Page 3's Monitor Adjust (mode 5339, the 2nd row) and EVF Adjust (mode 3416, the 3rd row) and page 4's Bluetooth
(mode 2031, the 2nd row) were the last unverified cells outside page 6 (R5, R6). Their handlers, the glyph-string
class 0x8013 and the panel apply's per-row children are read here (D) and drawn by the menu's own code in the lab,
the menu lab, the nav lab and a play session (X). `emu/refs/menuref.mjs` predicts all three rows since then.

**Handler `0x511bf596` (D).** Called from `0x511beb9a` with the mode, the row r, variable 226 (B) and the row's value
record. It writes no value record: the record stays as the viewer's clear at `0x511be0ed` left it (type 0, nothing
drawn in 55+r/62+r). Per mode it reads the store (`0x50b4e3f0` vt+12):

| mode | flag byte B+1917+r | three store ids |
|---|---|---|
| 5339 Monitor Adjust | 0 | 31, 263, 2114 |
| 3416 EVF Adjust | store 587 == 1 | 449, 448, 2115 |

Any other mode returns at once. Then (`0x511bf66b..0x511bf762`): bytes B+1924+4r and B+1926+4r = 1; when the flag is
0, the first id's value is looked up (`0x51188203`, 12-byte items {u32 key, descriptor}, keys compared as u32) in the
15 items at `0x6152b470` ("-7".."-1", "0", "+1".."+7" for -7..7) and its literal goes to B+1952+6r by L"%s"
(`0x6152da36`), after the character 130 when the value is 0; always, the other two values are looked up in
`0x6152b554` ("B7".."B1", "A0".."A7") and `0x6152b638` ("M7".."M1", "G0".."G7") and L"%s,%s" (`0x6152da3c`) of the
two literals goes to B+2002+12r. The handler clears each lookup's literal first, so a value no item has gives an
empty literal. The store defaults (settings spec) are 0 for all six ids and 1 for 587, so on entry Monitor Adjust
shows "<130>0" and "A0,G0", EVF Adjust only "A0,G0" with the flag set. The viewer writes the row codes beside them
(`0x511be6c0..0x511be711`): image LUT code 9 / 15 / 16 at B+1925+4r and B+1927+4r and glyph set 94 / 95 / 96 at
B+1910+r, B+1994+r and B+2282+r, by row style 1 / 7 / 8.

**Panel apply (`0x5110c797`, D).** For each row r: B[1924+4r] == 0 hides 83+r, 111+r and 118+r; else with the flag 0
it shows 83+r (image 1826), with the flag 1 it shows 111+r (1826) and 118+r (10296), each with the LUT
THEME.image_lut[B[1925+4r]] (`0x5124235f`). B[1926+4r] shows 97+r (image 1825) with B[1927+4r]. The strings go to
the glyph strings 90+r (B+1952+6r) and 104+r (B+2002+12r) with the glyph set B[1994+r] (`0x51241ced`); 69+r, 76+r
and 125+r get B+1644+20r, B+1784+18r and B+2086+28r, which this handler leaves empty.

**Class 0x8013, glyph string (D).** Factory `0x510e2718`: a 152-byte object, constructor `0x5109b486`, init
`0x5109b502` from the descriptor (+20 glyph set, 94 for all of panel 329's strings; +22 the length, e.g. 91+r: 2,
105+r: 5). The text setter `0x5109b70e` cuts the string to the length. `0x5109bb92` maps each character through the
glyph set (`0x510bb030`: the table `(0x60370b18)[set]`, 256 x {u16 character, u16 image}, the first match, none: 0);
`0x5109ba50` lays the glyphs out from the rect's left edge at their images' widths (a character without an image
takes half the widget's height) and then moves them all by the alignment byte +148 (`0x5109bb38..62`): 0 none, 1
(width - total) / 2 with a signed division, 2 width - total. Panel 329's vtable method `0x5110bdf4` sets it
(`0x5109bd0d`, `0x5110bf93..e3`): 69..82 and 125..131 right, 90..96 and 104..110 centred. The draw `0x5109b54a`
returns when the widget's rect misses the clip (`0x510bb0e6` at `0x5109b580`) and draws each glyph whose rect meets
it whole at the rect's top (`0x510bb0e6` at `0x5109b5de`, `0x510aeae0` at `0x5109b623`); a character without an
image is drawn as a cross (not modelled: the reference refuses it). The glyph draws carry no LUT (X).

**Handler `0x511bf765` (D).** It calls the Bluetooth API `0x50b4436d` (singleton `(0x62afedb4)`, vtable `0x60e37594`)
vt+24 = `0x50b4473a` -> `0x50b60c1f`, which returns 0 and fills its out word from `0x50ac3c24`: the Bluetooth
manager's state word +356 (singleton `(0x60362b64)`, 364 bytes, constructor `0x50bd66cc`) when it is 0..3, else 0.
The key is 1 when that word is non-zero, so mode 2031's items give "Running" (string 3932) for state 1..3 and
"Stopped" (3642) for 0. The constructor clears the word (`0x50bd670f`); no other store to +356 of that class was
found in `0x50bd0000..0x50be0000`. INPUTS `bt_state` = 0 (X: the lab draws "Stopped").

**Executed (X).** check_menu p3-en-A and p4-en-A: calls and buffers == the reference with no unverified cell on
those pages (row 1: 1826 at (667, 216) with LUT 186, glyphs 12667 and 12380 at 707 and 720, 1825 at 760, "A0,G0" at
800..860; row 2: 1825, "A0,G0", 1826 at 634 and 10296 at 674; page 4: "Stopped" in colour 22). Group 9's new
controls (brightness one item off, the EVF flag inverted, a glyph advance + 1, Bluetooth state 1) are each detected.
check_nav N9 opens page 3, SETs 31 = 65533, 263 = 65530, 2114 = 65529, 587 = 0, 449 = 2, 448 = 253 and 2115 = 7,
then MENU and OPEN: the getter reads the u16 words back sign-extended (31 -> -3) and 448's u8 253 as 253, which
no item has, and the lab draws "-3", "B6,M7" and "+2", ",G7" (",G7" centred at 816, "B6,M7" 77 px wide in a 76-px
rect at 800: (76 - 77) / 2 = 0), equal to the reference with the read-back values. `emu/test/test_menuadjust.mjs`
opens page 3 and 4 in an E143 play session (MENU, RIGHT, RIGHT, RIGHT): the 17 bitmaps in rows 1-2 and "Stopped"
equal the reference; with 31 or 587 changed or Bluetooth state 1 the reference does not match.

**Open.** What sets the Bluetooth manager's state word on the camera is not traced, so "Running" is only the
handler's reading of a non-zero word, never drawn in the lab. The row codes for styles 7 and 8 (LUT codes 15 and 16,
glyph sets 95 and 96) are read but not drawn, because both adjust rows have style 1 in every session tried. The
strings 69..82 and 125..131 (B+1644, B+1784, B+2086) belong to page 6's handlers `0x511bf7a2` and `0x511bf8d2`,
still unverified there, and the cross drawn for a character without an image is not modelled.

## 17. Row state s and the cursor memory (2026-12-13)

Both come from the page's level-0 object, which one builder fills; read from code (D) and checked against the lab's
menu (X, `emu/test/test_menurow.mjs`). Kinds below are the object's page ids, the group id of section 3 + 4 (Setup
pages 1-6: 238..243; the row order's `page id + 4`).

**The getter (D).** `0x511bdb2c(model, 0, r)` calls `0x511b5689(model, 0, r)`: model +44 points at 8-byte entries {u16
level, u16 step, object} (+48 their count); for level 0 it returns the object's vt+12 at index r + step x
`0x511b5768(...)` (a scroll term, not read; X: indices 0..5 on page 1). The object is of class
`0x614dbaac` (X): vt+4 `0x511702eb` = u16 +74 (the cursor row), vt+8 `0x511702f1` = u16 +72 (rows), vt+12
`0x51170321(i)` = u16 (+76)[i], or 1 when +72 = 0 or i > +72 - 1.

**The object (D, X).** The cursor path reads the page's cursor memory v with the API vt+12 into a 32-bit word cleared
first (`0x511bdfd5..0x511bdfe8`), passes {group id, m = v + 1} (`0x511bdfea..0x511bdffa`) to `0x5115bb61(6, ...)`,
whose kind 6 reaches the factory `0x5117027b` with {kind, m} (X: page 1, v = 3: {234, 4} at `0x511bdffe`, {238, 4}
at the factory). `0x51170a4f` sets the vtable, +92 = 1, +72 = 0, +76 / +80 / +84 = 0, +88 = +90 = 0xffff, +64 = kind,
+68 = m, +74 = 0, and `0x511703c7` calls the kind's builder from `0x614dacf8` (108 x {u16 kind, fn}; no entry:
`0x51170460`). Kinds 88..94 and 207..243, the Setup pages among them, have `0x51170a91`.

**The builder `0x51170a91` (D).**

| step | code | what |
|---|---|---|
| variant | `0x51170aad..0x51170aeb` | settings 1325 and 44 (API vt+12): variant 11 when both are 1 and the kind is 88, else 0 |
| rows | `0x51170af0..0x51170b45` | the kind's list of that variant in `0x614da31c` (37 x {u16 kind, u16 lists, {u16 variant, u16 n, u16 *items}}): +72 = n, +84 = a copy of the items |
| states | `0x51170b5c..0x51170b7b` | +76 = n u16; +80 (8 bytes per row) from `0x51171ffc` (not read) |
| item | `0x51170b99..0x51170bd4` | +84[i], replaced by its fn() where `0x614db058` ({u16 item, fn}, ended by 3200) names it: items 10, 860, 1098, 861, 1100, no Setup item |
| s | `0x51170bd5..0x51170c18` | canExecute: `0x50b012a0()`'s vt+0 (`0x50b01314`, X) of the item; 1 -> (+76)[i] = 0; else (+76)[i] = 1 and +80[i] = {1, item} |
| first / last | `0x51170bf0..0x51170c34` | +88 = the first row, +90 the last, of the rows with state 0 and, while +92 != 0, the rows with state 1 too |
| cursor | `0x51170c47..0x51170c72` | m = +68 (32 bits): 0 -> +74 = +88; 1 -> +74 = +90; else +74 = (m - 2) as u16, kept if below n, else +88 |

canExecute (`0x50b01314` -> `0x50b7ae3f`) evaluates the item's row of the restriction table and answers 1 where no
condition restricts (docs/model-survey.md finding 138; docs/hle-gaps/4.3a.md 4.3.7 has 1131's conditions). So, on a
Setup page (variant 0, no replaced item, +92 = 1, so +88 = 0 and +90 = rows - 1):

- s(r) = 1 when canExecute(items[r]) answers 0, else 0. The labels and values then take styles 7 / 8 (section 6).
- cursor row = `cursor_row(v, rows)`: v + 1 = 0 (v = -1 or 0xffffffff) -> 0; v = 0 -> rows - 1; v in 1..rows -> v - 1;
  otherwise (v - 1) & 0xffff where that is below rows (v = 65538 -> 1), else 0. The store's allowed list of the cursor
  memories is 1..7 (X: S-PERSIST refuses 65538), so the values outside 1..rows a session reaches are 0 (M5's empty
  store) and rows + 1..7.

**In the lab (X, `test_menurow.mjs` menuRowSession).** The builder queries each page's items in row order; with the
firmware defaults canExecute answers 0 for 1131 (page 1 row 2) and 2031 (page 4 row 1) and 1 for every other item of
pages 1-6; with M5's empty store 1 for every item (pages 1 and 2). The cursor rows: page 1, v = 7 -> 0 (+68 = 8);
page 2, v = 5 -> 0 (+68 = 6); page 2 with the empty store's 0 -> 2 (+68 = 1); page 4, v = 2 -> 1, the Bluetooth row in
style 8. Variable 226's cursor row and label styles equal the reference's on all eight sessions.

**The reference.** `emu/refs/menuref.mjs` reads the rows' items from `0x614da31c` (`row_items`; it refuses kind 88,
an item in `0x614db058` and a list that is not the label order), takes s from a set of items or a `Restrictions`
(section 19; `check_menu`'s native store; none with `--store empty`) and the cursor row from `cursor_row`; `Nav` enters
a page on OPEN by the same rule and refuses OK on a Setup row whose item is restricted. check_menu group 0 pins the
cursor rows of values 0, 4, 5, 7, -1 (and refuses 1.5 and null); `test_menurow.mjs` pins the rule's vectors (the units,
in `bin/test-pure.mjs` too) and the sessions, with two controls: without the restricted items the reference mispredicts
pages 1 and 4, and v - 1 is not the lab's row for 0, 5 and 7.

**Open.** canExecute's table is read in section 19. `0x511b5768`'s scroll term (pages over 7 rows; none on Setup), kind
88's variant 11 and `0x51171ffc` are not read. The paint pass's FILL colours 127 / 255 / 31 remain observed only
(section 10).

## 18. Page 6's clock and Firmware Version rows (2026-12-14)

Page 6 (Reset/Clock/Language/Others) had the last unverified cells (R5, R6): the 2nd row, Date/Time Settings (mode 5120,
handler `0x511bf7a2`), and the 6th, Firmware Version (mode 3269, handler `0x511bf8d2`). Both handlers are read here (D),
and the lab's menu draws their rows in a play session (X, `emu/test/test_menupage6.mjs`). `emu/refs/menuref.mjs`
predicts both rows since then, so check_menu masks no cell on page 6.

**Arguments (D).** `0x511beb9a` calls a handler with d0 = the mode, a0 = the viewer (variable 226 B = a0 + 4476), a1 =
the items, d1 = their count, (4,sp) = the value record and (8,sp) = the row r as u16 (`0x511bebf4..0x511bec06`).

**Handler `0x511bf7a2`, the clock (D).** It reads the value record nowhere. It calls the API (`0x50b401af`) vt+0
`0x50b402c3` with a date out {u16 year, u8 month, u8 day} at (24,sp) and a time out {u8 hour, minute, second} at
(28,sp), then the date format store(20) (vt+12, allowed 0, 1, 2, default 0). vt+0 calls `0x50b57259`, which takes
`0x50b57337` when property 1468 is 0 (its default; else `0x50b574e1`, not read): `0x5041fb85` fills a 10-byte date whose
u16 +8 is a status; status 0 copies the six fields out, any other zeroes the date (`0x50b40387..`). The date comes from
the sub-CPU counter, and `0x5012b9ab` accepts only 2000..2099 (settings spec section 8). The strings:

| year | store(20) | date to B+1644+20r | time to B+1784+18r |
|---|---|---|---|
| 0 | 0 | `'--.--.--` (`0x6152da48`) | `--:--:--` (`0x6152da5c`) |
| 0 | else | `--.--.'--` (`0x6152da6e`) | as above |
| else | 0 | `'%02d.%02d.%02d` (`0x6152da82`) of year % 100, month, day | `%02d:%02d:%02d` (`0x6152daa2`) of hour, minute, second |
| else | 1 | `%02d.%02d.'%02d` (`0x6152dac0`) of day, month, year % 100 | as above |
| else | 2 | the same format of month, day, year % 100 | as above |

(`0x511bf7d1..0x511bf8bb`; the swprintf is `0x510c1dfe` with the buffer in a0 and the format at (4,sp).) Then
GenifaStart(554, 200), the 200 ms refresh of the kernel spec. The panel apply gives the glyph strings 69+r and 76+r
these two strings (`0x5110c933..0x5110c967`) with the glyph set B[1910+r] (`0x5110c96d`, `0x51241ced`), the viewer's 94
/ 95 / 96 by row style; both are right-aligned (section 16).

**Handler `0x511bf8d2`, Firmware Version (D).** It calls the version object (`0x50affb80`, singleton `0x62afd2f0`,
vtable `0x60e0310c`) vt+16 = `0x50b0017a` with index 1 and a u16 out. That reaches `0x50b7a9bf`, a switch over 16
indices (table `0x60e49928`); case 1 fills a 252-byte block with `0x5042035d` and returns 0 with the low half of its
word +104 (`0x50b7a9f8..0x50b7aa03`). The handler passes the result, the word and line 2306 to a trace print ("value of
result =%d VerInfo = %d line =%d"), and when the result is 0 writes L"%X.%X" (`0x6152db0c`) of bits 12..15 and 8..11 to
the record +12 and type 5 (`0x511bf906..0x511bf935`): a text value in child 62+r. `0x5042035d` sets +104 to data object
kind 0xc082 index 0 (`0x500417da`) ORed with a u16 of the block header at `0x60021000` in the high half
(`0x5042047f..0x5042049e`). The object's template is 0 in the list `0x600ba464`, which the registry bootstrap copies to
`0x628cc700` (`0x50040f1b`) and registers (`0x500407c7`). That list is not one of the settings reference's lists
(`OBJECT_LISTS`); its other objects are not read here. The boot writes the object once (`0x501e9983..0x501e99a0`): from
bytes 16..17 of the 32 bytes `0x5012a7dc` copies from `0x61a92600`, which `0x50024626..0x50024643` reads from flash
`0x51ffffe0` with the flash driver `0x500022c2`. In the image those 32 bytes are 0xff, and no other code refers to
`0x61a92600`.

**Executed (X).** An E143 play session (MENU, then five RIGHTs) runs the clock handler four times while page 6 is drawn,
all within one second of the counter. With the firmware's own counter (0 after the DB init, 1970) the row shows
`'--.--.--` and `--:--:--`: 9 and 8 glyphs at y 216, x 655..863. After CLOCK:1791369000 (S-SCPU-CLOCK) it shows
`'26.10.07` and `10:30:04`, the counter at the handler being 1791369004 (x 637..860). Both equal the reference's image
elements for the counter read at the handler's entry, with the UTC date of N4. Firmware Version shows "1.9" in colour
13, the version field of the .BIN's main block tail (S-FWVERSION, hle-gaps/4.7.md 4.7.58). The test's controls: date
format 1, the counter a day on (or at the epoch, for the dashes) and the version word 0 ("0.0") each fail to match the
lab.

**The reference.** `value_record` gives the clock row a zeroed record and the version row the type-5 literal of
`fw_version` (INPUTS, 0). `clock_row` takes the date from `scpu_seconds` (INPUTS, 0) by `scpu_date` (UTC, null outside
2000..2099) and store(20), and `clock_widgets` sets 69+r and 76+r. The constructor refuses an image whose seven formats
differ. check_nav's captures pass the last CLOCK input's epoch as the counter (N4 pins its captures to that second;
without one it is 0, and any counter before 2000 gives the dashes).

**Open.** On the camera the version row reads the value the boot writes from the flash's last 32 bytes. That address is
the main block's tail's on all 19 bodies (X, hle-gaps/4.7.md 4.7.58); that the flash holds the tail there is I, and no
camera frame confirms "1.9". The checks' menu labs get no tail and show "0.0". The epoch-to-date
conversion `0x5005a59e` and the path for property 1468 != 0 (`0x50b574e1`, `0x5041d981`) are not read. The UTC rule is X
only: no time zone or world-time setting has been changed in a session. A date the API returns with year != 0 but month
or day 0 cannot come from `0x5012b9ab`'s check and is not modelled. Children 125..131 (B+2086+28r) are written by
neither handler and stay empty on page 6; who writes them is not traced.

## 19. canExecute's restriction table (2026-12-22)

Open until here: which rows of a menu page are grey was an input. Section 17 reads that the page builder stores s = 1
where canExecute answers 0 for the row's item, and took the two Setup items it answers 0 for (1131, 2031) as observed
(R4); other tabs were refused. The table is read here (D) and evaluated in `emu/refs/restrict.mjs`, and the firmware's
own canExecute answers as the evaluation does for 188 of the 189 rows of tabs 1..7 compared (X,
`emu/test/test_canexec.mjs`); it refuses the last, item 3265. E143 v1.9.

**The query (D).** `0x50b01314` calls `0x50b7ae3f`, which is code, not the table:

| step | code | what |
|---|---|---|
| own row | `0x50b7aeae`, `0x50b7e4b8` | the item's row in **`0x60e4bdcc`**, 637 x 12 bytes {u16 item, u32 list, u8 count}; the list is `count` condition numbers (u8), run in order through the functions `0x60e4ad9c`[n]; the first that answers non-zero restricts |
| no row | `0x50b7e5b5` | the store's rule of the item's own id |
| exclusive modes | `0x50b7ae66` | for an item of the 15 at `0x6035ea44` (477, 471, 266, 681, 1679, 1430, 770, 1320, 475, 90, 146, 140, 216, 404, 855) that is not restricted itself: every other mode its column of `0x6035ebb4` names and that is on (`0x50ab6dbd`: its setting differs from the off value in `0x6035ea80`) must be unrestricted too |

Items 5093, 5100 and 5101 are asked per medium (`0x50b7aec5..0x50b7af16`); no row of tabs 1..7 has them.

**The reasons (D).** A condition number is the reason. The kinds:

| conditions | what |
|---|---|
| 0 | the store's rule (`0x50b7e680`) of the item, or of the setting `0x60e4e0f0` maps it to (5226 -> 1320, 5227 -> 1679, 5228 -> 266, 5229 -> 477, 5230 -> 1430, 5235 -> 855, 5239 -> 1139, 5243 -> 577, 5339 -> 31, 5355 -> 773) |
| 22..28, 30..38, 41, 42, 46, 82..84, 111..120, 137..144, 146, 149, 156 | settings: the shooting mode 24, 26, 44 (1 = movie), 109, the shutter 4, 477, 471, 266, 681, 1679, 2030, 1129, ... |
| 1..5, 8, 14..16, 53..56, 60..62, 122, 126, 129..131 | the busy word, the two slots' media status, mount state, media bits and image counts |
| 45, 47..50, 57, 121, 135, 153 | other camera state (below) |
| 64..81, 123 | parents: restricted when every child item's row restricts, asked from the last child on (`0x50b7e5f7`); 6, 7 and 9..12 are the two-slot form of it, with two children |

**The store's rules (D).** `0x503c4be9(id, 2, 3200)` -> `0x503d217f`: 332 records of 20 bytes at `0x605e1004` {u16 id,
u16 source, u32 cases, u16 count, two functions}; a case is {u32 terms, u16 count, u32 map, u16 count}, a term {u16
property, s16 value, u32 fn}. The first case whose terms all hold decides, and restricts (256) when its map sends every
value to one value (`0x503d2711..0x503d2743`). Terms 3327, 3438, 3439 and 3440 are computed (`0x503d72ba`,
`0x503d230f`, `0x503d754f`, `0x503d7609`), and 3255, 3271, 3326, 3393, 3397 and 3407 are answers of camera functions
(`0x503d21bf..0x503d22bb`): the property read `0x503ee3bf` has no slot for these six and answers 0. 30 ids have a
handler of their own (`0x605c9990`); of the menu's rows only 3265 does.

**The Setup rows with the defaults.** 1131: 15261 = 0 and 15262 = 0, the slots' media flags (hle-gaps/4.3a.md 4.3.7).
2031: its rule `0x605e2760`, case 1 (from 0) of 4, 3031 = 0 and 3034 = 0. 3034 is 1 while a wireless shutter release is
paired: Start Pairing's end sets it, Delete Pairing clears it (X, hle-gaps/4.10.md 4.10.21). What writes 3031 is not
read.

**Camera state, not settings.** The evaluation takes it by name (`CAMERA_STATE`) and refuses, with the name, when an
answer hangs on one it was not given:

| name | what | menu lab (X) |
|---|---|---|
| properties | the ids 3000..9999 and 15000 up, and 10021; the rows read 3008, 3031, 3034, 4513, 15205, 15209, 15258, 15261, 15262, 15265, 15272, 15276, 15280, 15281, 15286 | 4513 = 1, the others 0 |
| term_3255, term_3271 | rule terms, no properties: the answers of `0x5040f75d`, `0x504159af` | 0, 0 |
| term_3393, term_3397, term_3407 | rule terms, no properties: 1 where `0x50413862` answers 2, `0x5040f79d` 1, `0x50414b6a` 3, else 0 | not read |
| term_3326 | rule term, no property: `0x503c77f4`'s answer, the halfword `0x62a568d4` | not read |
| busy | word `0x6035e8a0` (condition 1) | 0 |
| play_word | word `0x6035e9d4` | 0 |
| media_status | words `0x60360bec`, `0x60360be4`, or the override `0x60360bf0` | 0, 0 (NO_MOUNT) |
| mount_state | words `0x60360bfc`, `0x60360c08` | 0, 0 |
| media_bits | `0x508965c4(slot)` | 0x8600, 0x8600 |
| image_total, image_count | `0x503fdc1d(slot)`, `0x503feea4(slot, type)` | 0 |
| play_open | `0x503fd58b(medium, 1)` (condition 15) | not read |
| api_5041342a, api_503efc6d, api_50424ff1, api_5041fdff | those functions' answers (conditions 29, 57, 121, 50) | 0x21, 0, 3, 0 |
| date_5041d661, date_5041fb85 | date status words (conditions 45, 135) | not read |

The shooting mode and the drive (24, 26, 44, 109, 41, 4) are properties of the store with firmware defaults, so they
are given as settings, not state. A write's effect on other ids is not modelled: `RawStore` takes every changed id by
name. In the lab the setter also makes 759 = 1 with 471 = 30, and 266 = 1 and 1805 = 1 with 1430 = 1 or 425 = 0 (X).

**The reference.** `refs/restrict.mjs` `Restrictions` answers `restricted_by(item)` (the item and condition that
restrict, or null); `menu_state` is the menu lab's camera state above. `refs/menuref.mjs` has `row_states(img, M, tab,
page, restrictions)` for the pages of tabs 1..7, and `page()` and `Nav` take a `Restrictions` where they took a set.
`check_menu` computes the Setup rows' s from each session's store instead of `RESTRICTED_DEFAULTS`, which stays as the
pinned answer for the defaults. Elements and pixels are still predicted for the Setup tab only. Conditions only read,
so where a later condition restricts, the answer stands even if an earlier one is unknown; the reason named is then the
known one.

**In the lab (X, `test_canexec.mjs`).** One menu session calls `0x50b01314` for all 189 rows (tab 1 page 1 has none
listed: item 10 is in the replacement table `0x614db058`), with the raw value of every property the evaluation read
compared too. 188 rows agree in each of nine cases; 3265 is refused (the lab answers 1).

| case | restricted beside the defaults' |
|---|---|
| defaults | tab 1: 1417; tab 2: 5226, 5227, 5228, 5230, 5235; tab 3: 5239, 5243; tab 4: 1418; tab 5: 3237, 5256, 5078, 5283; tab 6: none; tab 7: 1131, 2031 |
| 2030 = 1 | 5342, 1684 |
| 681 = 1 | 2108, 241, 1682 |
| 44 = 1 | 22 more on tabs 1, 2, 3, 6 and 7 |
| 477 = 1 | 5238, 439, 81, 5355 |
| 471 = 30 | 111, 60, 143, 35, 180, 5224 |

The other three cases put a busy word 1, media status OK / PROTECT and mount state 3 in the lab's memory. Then seven
menu pages (7/1, 7/4, 2/1, 4/1, 3/3 with the defaults, 7/4 with 2030 = 1, 2/2 with 681 = 1): the answers the builder
gets at `0x51170be5` and the label styles 1 / 7 / 8 of variable 226 are the reference's. Controls: the evaluation
without the change mispredicts in each changed case, a changed rule value frees 1131, and seven state names, each
taken away, are refused by name.

**Golden.** Nothing under `emu/src` changed.

**Open.** Not in the evaluation, and refused by number when an answer needs them: 3265's rule handler (`0x503d124a`),
term 3440's value list (`0x503c7b13`), condition 100's chain with a play word, and conditions 13, 58, 59 and 132, which
rows of tabs 1..7 or their children have (1684's child 5347, 5078's children 5096 and 5097, 3237). Of the 157 conditions
50 more are not in it either, which no row of those tabs or its children has, but an exclusive mode's row may
(`0x50b7ae66`; 477's did until 137..149 and 156 were read). Tab 8 builds its rows with `0x51170f96` (kinds 244..248),
not read. What sets 3031 is not read (3034: hle-gaps/4.10.md 4.10.21), so 2031's grey row on a camera with a phone
paired stays open. The camera states with a card and pictures are compared only through the status and mount words
above, not with a mounted card.
