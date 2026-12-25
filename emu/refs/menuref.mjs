// The independent reference for a Setup Menu page (what the firmware should draw, predicted from
// data) and for navigation (Nav), used by check_menu and check_nav after their lab sessions ended. It reads firmware
// data only: the menu tables through src/lab/menudata.mjs, the resource block through src/lab/resources.mjs, glyphs
// through refs/font.mjs and bitmaps through refs/osdfmt.mjs; never lab memory. Those two modules are
// injected (new Reference({lang,
// layout, image, block, M, R})), so refs/ still imports only refs/. The rules, their tags and evidence are
// INPUTS and NAV_RULES, below.
import * as FT from './font.mjs';
import * as F from './osdfmt.mjs';
import { ValueError, KeyError, IndexError } from './errors.mjs';

export const PANEL_W = 900, PANEL_H = 600;
export const PAGE_BARS = new Map([[0, [0x613A0CC8, 0x613A0DC8]], [1, [0x613A0D48, 0x613A0E48]]]);
export const STRIDE = 1664, ROWS = 1200, SETUP_TAB_ID = 7;
export const LUT_LIMIT = new Map([[0, 256], [1, 256], [2, 64]]);
export const INPUTS = {
  clear: ['X', 'paint-pass FILL colour per GUI layer 127 / 255 / 31; the source of these values is not traced'],
  row_state_s: ['D', "s = 0x511bdb2c(model, 0, r) -> 0x511b5689: the page's level-0 object (class 0x614dbaac) vt+12 = 0x51170321, its u16 state[r] (+76; 1 for r past the +72 rows). The Setup pages' builder 0x51170a91 (page kinds 88..94 and 207..243 in 0x614dacf8) stores state[r] = 0 where canExecute (0x50b012a0 slot 0 vt+0 = 0x50b01314 -> 0x50b7ae3f) of the row's item answers 1, else 1 (0x51170bd5..0x51170c04); the item is entry r of the kind's row list in 0x614da31c (variant 0 except on kind 88), unless the table 0x614db058 replaces it (no Setup item is there). canExecute's answers follow from the store and the camera state (refs/restrict.mjs, spec section 19; row_states); the camera state is the input"],
  row_state_defaults: ['X', 'canExecute answers 0 (s = 1) for items 1131 (video Card Slot Settings, page 1) and 2031 (Bluetooth, page 4) with the blank-store defaults and 1 for every other Setup item (RESTRICTED_DEFAULTS; the query per row read at 0x51170be3 in the lab, pages 1-6; refs/restrict.mjs computes the same two); with M5\'s empty store 1 for every Setup item'],
  cursor_row: ['D', "the page's level-0 object is built (kind-6 factory 0x5117027b -> 0x51170a4f) with +68 = m = v + 1, v the cursor memory as the store's 32-bit word (0x511bdfea); the builder ends (0x51170c47..0x51170c72): m = 0 -> the first row (+88), m = 1 -> the last row (+90), else r = (m - 2) & 0xffff, r if r < rows, else the first row; +92 = 1 (0x51170a62) makes every row count for +88/+90 (0x51170c1b..0x51170c34), so first = 0 and last = rows - 1 (cursor_row). Lab (X): page 2 (3 rows) v 0 -> row 2 and v 5 -> row 0, page 1 v 7 -> row 0, rows from 0"],
  paint_order: ['I', 'per GUI layer (descriptor +16 - 1): FILL of the panel, then the visible children in index order'],
  text_box: ['I', "text widget DrawText box = (0, 0, w-1, h-1), gc+12/+14 = -(x, y) of the layout's rect"],
  second_pass: ['I', 'the second paint (message 0x1002, tab band clip (130,0)-(769,61)) repaints the band with the same content: the displayed buffers equal the first pass'],
  type0: ['I', 'a value with no matching item leaves the record as its caller set it, taken as zeroed (type 0; 0x51188203 writes nothing for a missing key; the viewer calls 0x3ffe19f6(variable 226, 0, 2428) at 0x511be0ed before it writes the rows, a clear by its arguments, the callee not read). The renderer part is read from code: type < 1 jumps to 0x51242204 with a3 = 0 and (40,sp) = 0 (0x51241ffd..08), no colour is set and 0x51242285..9c hides both widgets'],
  child29: ['I', 'variable 226 +8 = 0: the scroll-position child 29 is hidden'],
  containers: ['I', 'containers 8..20, 135..149 (class 0x0105, not decoded) draw nothing'],
  menu_mode: ['I', 'menu mode 0x51167269(0x51167085()) is not 1, 3 or 4 (the normal tab menu)'],
  scpu_seconds: ['X', "the clock row (handler 0x511bf7a2, page 6 row 1) shows the date the API's vt+0 (0x50b402c3 -> 0x50b57259 -> 0x50b57337, property 1468 = 0) returns: on a status other than 0 it zeroes the date (0x50b40387..) and the row shows the dashes; the date comes from the sub-CPU counter (0x98e000e8, seconds since 1970) and is accepted for 2000..2099 only (0x5012b9ab, settings spec section 8, D). The counter at the handler's call is the input: 0 as the DB init leaves it (D, X: the lab draws the dashes), or S-SCPU-CLOCK's epoch, which the firmware shows as that UTC date (X: check_nav N4; the conversion 0x5005a59e is not read here)"],
  fw_version: ['X', "the Firmware Version row (handler 0x511bf8d2, page 6 row 5) shows L\"%X.%X\" of bits 12..15 and 8..11 of the low half of the version object's word +104 (0x50affb80 vt+16 = 0x50b0017a -> 0x50b7a9bf case 1 -> 0x5042035d), which is data object kind 0xc082 index 0 (0x5042047f..0x50420496, D): its template 0 in the list 0x600ba464 (copied to 0x628cc700 at 0x50040f1b, D), as the lab reads it (X: \"0.0\"). On the camera the boot writes it from bytes 16..17 of the 32 bytes read from flash 0x51ffffe0 (0x50024626..0x50024643, 0x5012a7dc, 0x501e9983..0x501e99a0, D), the main block's tail with its BCD version 0x1900 on E143 v1.9, so \"1.9\" (I: that the flash holds the block's tail there; the boot reads the address of the block's tail on all 19 bodies, D); a play session stores the tail's field of the user's .BIN so (S-FWVERSION), the checks' menu labs leave the template"],
  bt_state: ['X', "the Bluetooth row's value (handler 0x511bf765) is key 1 when the Bluetooth manager's state word (object (0x60362b64) +356, read by 0x50ac3c24) is 1, 2 or 3 and key 0 otherwise (D); the word is 0 as its constructor leaves it (0x50bd670f, D) and the lab's manager is in that state (X: \"Stopped\"); what sets it on the camera is not traced"],
};
export const CLEAR = new Map([[0, 127], [1, 255], [2, 31]]);
export const F_LEVEL = 1, S_ROW = 0;
// INPUTS row_state_defaults: the Setup items canExecute restricts with the blank-store defaults (X)
export const RESTRICTED_DEFAULTS = new Set([1131, 2031]);
// the builder's row lists (0x51170afb: {u16 kind, u16 count, lists {u16 variant, u16 count, u16 *items}}, 37 kinds) and
// the item replacement table (0x51170ba3: {u16 item, fn}, ended by item 3200)
export const ROW_LISTS = 0x614DA31C, ROW_LIST_KINDS = 37, ITEM_REMAP = 0x614DB058, ITEM_REMAP_END = 3200;
// INPUTS cursor_row: the row the builder 0x51170a91 sets for cursor memory v on a page of `rows` rows (0x51170c47..72)
export function cursor_row(v, rows) {
  if (!Number.isInteger(rows) || rows < 1 || rows > 0xFFFF) throw new ValueError(`cursor_row: ${rows} rows`);
  if (!Number.isInteger(v) || v < -0x80000000 || v > 0xFFFFFFFF) throw new ValueError(`cursor memory ${v}: not a 32-bit store word`);
  const m = (v + 1) >>> 0;                  // +68 (0x511bdfea: value + 2 - 1)
  if (m === 0) return 0;                    // +88: the first row
  if (m === 1) return rows - 1;             // +90: the last row
  const r = (m - 2) & 0xFFFF;               // movhu to +74, exthu
  return r < rows ? r : 0;
}
// The items of a Setup page's rows as the builder 0x51170a91 reads them: the variant-0 list of kind page id + 4
// (0x51170af0..0x51170b45), none in the replacement table (0x51170ba3..0x51170bd4).
export function row_items(img, pageId) {
  const kind = pageId + 4;
  if (kind === 88) throw new ValueError('kind 88: the builder picks variant 11 by settings 1325 and 44 (0x51170aad..0x51170aeb): not modelled');
  const remap = new Set();
  for (let a = ITEM_REMAP; ; a += 8) { const id = img.u16(a); if (id === ITEM_REMAP_END) break; remap.add(id); if (remap.size > 256) throw new ValueError('item replacement table: no end'); }
  for (let k = 0; k < ROW_LIST_KINDS; k++) {
    const a = ROW_LISTS + 8 * k;
    if (img.u16(a) !== kind) continue;
    const n = img.u16(a + 2), p = img.u32(a + 4);
    for (let j = 0; j < n; j++) {
      if (img.u16(p + 8 * j) !== 0) continue;
      const c = img.u16(p + 8 * j + 2), q = img.u32(p + 8 * j + 4);
      const items = range(0, c).map((i) => img.u16(q + 2 * i));
      const swapped = items.filter((x) => remap.has(x));
      if (swapped.length) throw new ValueError(`page 0x${pageId.toString(16)}: items ${swapped.join(', ')} are in the replacement table 0x614db058: not modelled`);
      return items;
    }
    throw new ValueError(`page 0x${pageId.toString(16)}: no variant-0 row list`);
  }
  throw new ValueError(`page 0x${pageId.toString(16)}: kind ${kind} not in the row lists`);
}
// The rows of page `page` (1-based) of tab `tab` (1..7) with their state s: [{ item, s, by }], by = [item, condition] of
// the restriction (null where canExecute answers 1). restrictions: a Restrictions of refs/restrict.mjs, which refuses a
// row whose answer hangs on an input it does not have.
export function row_states(img, M, tab, page, restrictions) {
  const t = M.tab_entry(img, tab), pageId = t.pages.at(page - 1);
  if (!(page >= 1) || pageId === undefined) throw new ValueError(`tab ${tab}: no page ${page}`);
  return row_items(img, pageId).map((item) => { const by = restrictions.restricted_by(item); return { item, s: by === null ? S_ROW : 1, by }; });
}
export const CARD_SLOT = 0x511BF488, SAVE_FOLDER = 0x511BF4F4, DPI = 0x511BF55D;
// Handler 0x511bf596 (Monitor Adjust 5339, EVF Adjust 3416; menu spec section 16): it leaves the value record zeroed
// (the viewer's clear of variable 226 at 0x511be0ed: INPUTS type0) and writes the row's glyph strings and icon flags
// of variable 226: per mode the flag (store id, set when it reads 1; none: 0) and the three store ids looked up in the
// three 15-item tables.
export const ADJUST = 0x511BF596, BLUETOOTH = 0x511BF765, BT_STATE = 0;
export const ADJUST_MODES = new Map([[5339, { flag: null, ids: [31, 263, 2114] }], [3416, { flag: 587, ids: [449, 448, 2115] }]]);
export const ADJUST_TABLES = [0x6152B470, 0x6152B554, 0x6152B638], ADJUST_FORMATS = [[0x6152DA36, '%s'], [0x6152DA3C, '%s,%s']];
export const ADJUST_ZERO_GLYPH = 130;          // the character stored before the first value when it is 0 (0x511bf6e0)
// Page 6's handlers (menu spec section 18). 0x511bf7a2 (Date/Time Settings, mode 5120) writes no value record and puts
// the date and the time into variable 226 +1644+20r and +1784+18r (glyph strings 69+r and 76+r); 0x511bf8d2 (Firmware
// Version, mode 3269) writes a type-5 record. The formats (L"..." at these addresses) per date format store(20) 0 / 1 /
// other: [date, the date's dashes]; the time and its dashes; the version.
export const CLOCK = 0x511BF7A2, FW_VERSION = 0x511BF8D2, SCPU_SECONDS = 0, FW_VERSION_WORD = 0;
export const CLOCK_DATE_FORMATS = [[0x6152DA82, "'%02d.%02d.%02d", 0x6152DA48, "'--.--.--"], [0x6152DAC0, "%02d.%02d.'%02d", 0x6152DA6E, "--.--.'--"]];
export const CLOCK_TIME_FORMATS = [0x6152DAA2, '%02d:%02d:%02d', 0x6152DA5C, '--:--:--'], FW_VERSION_FORMAT = [0x6152DB0C, '%X.%X'];
export const CLOCK_FORMAT_SETTING = 20, CLOCK_YEARS = [2000, 2099];
// INPUTS scpu_seconds: the date the API returns for the sub-CPU counter t (UTC, X: check_nav N4), or null where the
// firmware's check 0x5012b9ab refuses it (a year outside 2000..2099), which the API answers with a zeroed date
export function scpu_date(t) {
  if (!Number.isInteger(t) || t < 0 || t > 0xFFFFFFFF) throw new ValueError(`sub-CPU counter ${t}: not a u32`);
  const d = new Date(t * 1000);
  const year = d.getUTCFullYear();
  if (year < CLOCK_YEARS[0] || year > CLOCK_YEARS[1]) return null;
  return { year, month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds() };
}
// the swprintf 0x510c1dfe for the conversions these formats use: %02d (zero-padded to 2) and %X (upper-case hex)
export function wsprintf(fmt, ...args) {
  let k = 0;
  const out = fmt.replace(/%(02d|X|[^%])/g, (_, c) => {
    if (k >= args.length) throw new ValueError(`${JSON.stringify(fmt)}: more conversions than arguments`);
    const v = args[k++];
    if (!Number.isInteger(v) || v < 0) throw new ValueError(`${JSON.stringify(fmt)}: argument ${v} not modelled (a non-negative integer)`);
    if (c === '02d') return String(v).padStart(2, '0');
    if (c === 'X') return (v >>> 0).toString(16).toUpperCase();
    throw new ValueError(`${JSON.stringify(fmt)}: conversion %${c} not modelled`);
  });
  if (k !== args.length) throw new ValueError(`${JSON.stringify(fmt)}: ${args.length} arguments for ${k} conversions`);
  return out;
}
// Glyph sets of class 0x8013 (0x510bb030): (0x60370b18)[set] -> 256 x {u16 char, u16 image id}, the first match wins.
export const GLYPH_SETS = 0x60370B18, GLYPH_CLASS = 0x8013;
const range = (a, b) => Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i);
// The alignment byte +148 of panel 329's glyph strings (panel vtable method 0x5110bdf4, at 0x5110bf93..e3: setter
// 0x5109bd0d): 69..82 and 125..131 right (2), 90..96 and 104..110 centred (1); any other: the constructor's 0
// (left), not traced further.
export const GLYPH_ALIGN = new Map([...range(69, 83), ...range(125, 132)].map((c) => [c, 2]).concat([...range(90, 97), ...range(104, 111)].map((c) => [c, 1])));
// The viewer's per-row codes by row style (0x511be6c0..0x511be711): [image LUT code at +1925/+1927, glyph set at
// +1910/+1994/+2282].
export const ROW_CODES = new Map([[1, [9, 94]], [7, [15, 95]], [8, [16, 96]]]);
const h8 = (v) => (v >>> 0).toString(16).padStart(8, '0');
const bytesHex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
// printf's %d (with a width) of an int
const pd = (fmt, v) => fmt.replace(/%(\d*)d/, (_, w) => String(v).padStart(w ? +w : 0, ' '));

export class Element {
  constructor(layer, kind, child, data) {
    this.layer = layer; this.kind = kind; this.child = child; this.data = { ...data };
  }
  // What an element shows as (src/util/show.mjs) and compares by: its data without the pixels, bytes as hex.
  toJSON() {
    const data = Object.fromEntries(Object.entries(this.data).filter(([k]) => k !== 'pixels').map(([k, x]) => [k, x instanceof Uint8Array ? bytesHex(x) : x]));
    return { kind: this.kind, layer: this.layer, child: this.child, data };
  }
}

// Firmware data for one language; page() builds the element list of a Setup page.
//   new Reference({ lang, layout = 1, image (main block bytes), block (resource block bytes), M (src/lab/menudata.mjs),
//   R (src/lab/resources.mjs) })
export class Reference {
  constructor({ lang, layout = 1, image, block, M, R }) {
    if (layout !== 0 && layout !== 1) throw new ValueError(`layout ${layout}: 0 (mode byte 0) or 1`);
    this.M = M;
    this.img = new M.Image(image);
    this.lang = lang;
    this.layout = layout;
    this.strings = new M.Strings([lang], image, block);
    this.colours = M.colours(this.img);
    const panel = M.panel329(this.img);
    this.panel = new Map(panel.children.map((w) => [w.index, w]));
    const [x, y, W, H] = panel.panel_rects[layout];
    this.W = W; this.H = H;
    if (x !== 0 || y !== 0) throw new ValueError(`panel 329 layout ${layout} rect (${panel.panel_rects[layout].join(', ')}): not at the origin`);
    this.handlers = M.custom_value_handlers(this.img);
    this.alias = M.mode_alias(this.img);
    this.groups = M.groups(this.img);
    this.block = block;
    const langs = new Map(R.languages(this.img.d, block).map((e) => [e.lang, e]));
    this.font = new FT.Font(R.raw_record(langs.get(lang).font_record, block));
    const [load, blob0] = R.blobs(block)[0];
    this.blob0 = blob0; this.load0 = load;
    this.icon_table = u32(this.blob0, 0);
    this.size = 62;
    this.bt_state = BT_STATE;
    this.scpu_seconds = SCPU_SECONDS;
    this.fw_version = FW_VERSION_WORD;
    const formats = [...CLOCK_DATE_FORMATS.flatMap(([a, f, b, g]) => [[a, f], [b, g]]), [CLOCK_TIME_FORMATS[0], CLOCK_TIME_FORMATS[1]], [CLOCK_TIME_FORMATS[2], CLOCK_TIME_FORMATS[3]], FW_VERSION_FORMAT];
    for (const [a, want] of formats) if (this.wstr(a) !== want) throw new ValueError(`page 6 handlers: format at 0x${h8(a)} reads ${JSON.stringify(this.wstr(a))}, not ${JSON.stringify(want)}`);
    for (const [a, want] of ADJUST_FORMATS) if (this.wstr(a) !== want) throw new ValueError(`handler 0x${h8(ADJUST)}: format at 0x${h8(a)} reads ${JSON.stringify(this.wstr(a))}, not ${JSON.stringify(want)}`);
    this.adjust_tables = ADJUST_TABLES.map((t) => range(0, 15).map((k) => ({ key: this.img.u32(t + 12 * k), ...M.descriptor(this.img, t + 12 * k + 4) })));
  }
  // a NUL-terminated u16 string of the image
  wstr(a) {
    let s = '';
    for (let c = this.img.u16(a); c; a += 2, c = this.img.u16(a)) s += String.fromCharCode(c);
    return s;
  }
  element(layer, kind, child, data) { return new Element(layer, kind, child, data); }
  // ---- data access
  icon(code) {
    const a = this.icon_table + 4 * (code - 0xA000) - this.load0;
    const entry = u32(this.blob0, a);
    const o = entry - this.load0;
    const w = u16(this.blob0, o), h = u16(this.blob0, o + 2), header = u32(this.blob0, o + 4), two = u32(this.blob0, o + 8);
    if (two !== 2) throw new ValueError(`icon ${code.toString(16).toUpperCase().padStart(4, '0')}: entry 0x${h8(entry)}`);
    return [w, h, header];
  }
  // 0x51241a9a via 0x51241ff9: THEME[t].text[STYLE[code].text slot].
  text_colour(theme, style) { return this.M.text_colour(this.colours, theme, style); }
  // The u8 table the GPI bitmap callback passes as gpiDrawBitmap (112).
  lut_bytes(lutId, layer, record) {
    const a = this.M.LUT_TABLE + 12 * lutId;
    const n = this.img.u32(a), ptr = this.img.u32(a + 8);
    if (!ptr) return null;
    if (!LUT_LIMIT.has(layer)) throw new KeyError(String(layer));
    const limit = LUT_LIMIT.get(layer);
    const cnt = Math.min(n, limit);
    // n bytes from ptr, read one by one: the first byte outside the image raises, so a garbage n (a u32) raises that
    // ValueError here instead of allocating n bytes first
    let o = 0;
    if (n > 0) {
      o = this.img.off(ptr);
      if (o + n > this.img.d.length) throw new ValueError(`address 0x${(ptr + this.img.d.length - o).toString(16).padStart(8, '0')} outside the image`);   // Image.off's, at the first address past the image
    }
    const mp = this.img.d.subarray(o, o + n);
    const typed = [14, 15, 16].includes(record.kind);
    const table = Uint8Array.from(range(0, 256));
    for (let i = 0; i < cnt; i++) table[i] = typed && mp[i] === record.word20 ? 0 : mp[i];
    const word = record.word20 & 0xFF;
    if (typed && cnt < limit && word >= cnt) table[word] = 0;
    if (limit < 256) throw new ValueError(`layer ${layer}: entries ${limit}..255 of the table are not written by the firmware (0x510bc5fd..0x510bc646): not modelled`);
    return table;
  }
  image(iid) {
    const info = this.M.image_info(iid, this.block);
    if (info === null || info.kind !== 14) throw new ValueError(`image ${iid}: ${info === null ? 'null' : infoRepr(info)}`);
    const data = this.M.blob_read(info.data, info.size + 4, this.block);
    const [w, h, fmt, pixels] = F.decode_bitmap(data);
    if (w !== info.w || h !== info.h) throw new ValueError(`image ${iid}: bitmap ${w}x${h}, record ${info.w}x${info.h}`);
    return { ...info, fmt, pixels };
  }
  // ---- the page model
  // Elements of Setup page `page` (1-based) with cursor-memory value `cursor` and store values (a mapping with get(id,
  // default)). Returns {page_id, elements, unverified, var, theme, cursor_row, s_rows}. restricted: the items whose
  // canExecute answers 0 (INPUTS row_state_s): a set (RESTRICTED_DEFAULTS with the blank-store defaults, none with M5's
  // empty store) or a Restrictions of refs/restrict.mjs, asked per row.
  page(page, cursor, store = null, tab = SETUP_TAB_ID, restricted = new Set()) {
    const M = this.M;
    if (tab !== SETUP_TAB_ID) throw new ValueError(`tab ${tab}: only the Setup tab (${SETUP_TAB_ID}) is modelled (its row states alone: row_states)`);
    store = store ?? { get: (sid, d = 0) => d };
    const t = M.tab_entry(this.img, tab);
    const tabIndex = t.index;
    const pageId = t.pages.at(page - 1);
    if (pageId === undefined) throw new IndexError('list index out of range');
    const count = t.pages.length;
    const theme = this.colours.tab_theme[tabIndex];
    const g = this.groups.get(pageId);
    const rowModes = g.labels.map((x) => x.key);
    const nRows = Math.min(rowModes.length, 7);
    const items = row_items(this.img, pageId);
    if (items.length !== rowModes.length || items.some((x, r) => x !== rowModes[r])) throw new ValueError(`page 0x${pageId.toString(16)}: row list ${items.join(', ')} is not the label order ${rowModes.join(', ')}`);
    const cursorRow = cursor_row(cursor, nRows);
    const sRows = new Set();
    const unverified = [];
    const f = F_LEVEL;
    const tabs = range(0, 8).map((i) => (i === tabIndex ? 1 : 3));
    const [numCode, titleStyle] = f === 1 ? [5, 6] : [6, 7];
    const rows = [];
    rowModes.slice(0, 7).forEach((mode, r) => {
      const label = g.labels.find((x) => x.key === mode);
      let style;
      if (f === 2) style = r === cursorRow ? 1 : 7;
      else {
        const s = restricted.has(items[r]) ? 1 : S_ROW;
        if (s) sRows.add(r);
        style = s === 0 ? 1 : r === cursorRow ? 8 : 7;
      }
      const [value, source] = this.value_record(g, mode, store);
      const adjust = source === `handler 0x${h8(ADJUST)}` ? this.adjust_row(mode, store) : null;
      const clock = source === `handler 0x${h8(CLOCK)}` ? this.clock_row(store) : null;
      rows.push({ mode, label, style, value, source, ...(adjust ? { adjust } : {}), ...(clock ? { clock } : {}) });
    });
    const bgs = range(0, 7).map((k) => (f === 2 ? (k === cursorRow ? [2, 11] : null) : k === cursorRow ? [1, 5] : [2, 11]));
    const v = { tabs, number: `${page}.`, number_code: numCode, title: { ...g.title, style: titleStyle }, bars: [count, page], rows, bgs, theme };
    const widgets = new Map();
    for (let k = 0; k < 8; k++) if (tabs[k]) widgets.set(21 + k, { kind: 'image', state: tabs[k] - 1 });
    widgets.set(30, { kind: 'text', text: v.number, colour: this.colours.themes[theme].text[numCode], edge: 0 });
    this.record_widgets(widgets, 31, 32, v.title, theme);
    const [bx, bd] = PAGE_BARS.get(this.layout);
    const barX = range(0, count).map((k) => this.img.s16(bx + 16 * (count - 1) + 2 * k));
    const barD = range(0, count).map((k) => this.img.s16(bd + 16 * (count - 1) + 2 * k));
    for (let k = 0; k < count; k++) {
      const selected = k + 1 === page;
      const code = selected ? 18 : 19;
      const lutId = this.colours.themes[theme].image_lut[code];
      widgets.set(33 + k, { kind: 'image', state: selected ? 0 : 1, lut_id: lutId, rect: [barX[k], null, barX[k] + barD[k], null] });
    }
    rows.forEach((row, r) => {
      this.record_widgets(widgets, 41 + r, 48 + r, { ...row.label, style: row.style }, theme);
      if (row.value !== null) this.record_widgets(widgets, 55 + r, 62 + r, { ...row.value, style: row.style }, theme);
      if (row.adjust) this.adjust_widgets(widgets, r, row, theme);
      if (row.clock) this.clock_widgets(widgets, r, row);
      if (row.source === 'handler') {
        const pad = this.font.header[10];
        for (const child of [55 + r, 62 + r, ...range(69, 132).filter((c) => this.row_of(c) === r)]) {
          const [x0, y0, x1, y1] = this.rect(child);
          unverified.push([child, [x0 - pad, y0, x1 + pad, y1], `row ${r} mode ${row.mode}: custom value handler 0x${h8(this.handlers.get(row.mode))} not decoded (R5)`]);
        }
      }
    });
    bgs.forEach((bg, k) => {
      if (bg) {
        const [state, code] = [bg[0] - 1, bg[1]];
        const w = { kind: 'image', state };
        if (code !== 11) w.lut_id = this.colours.themes[theme].rowbg_lut[code];
        widgets.set(1 + k, w);
      }
    });
    const elements = [];
    const children = [...widgets.keys()].sort((a, b) => a - b);
    for (let layer = 0; layer < 3; layer++) {
      elements.push(this.element(layer, 'fill', null, { x: 0, y: 0, w: this.W, h: this.H, colour: CLEAR.get(layer) }));
      for (const child of children) if (this.panel.get(child).h16 - 1 === layer) elements.push(...this.draw(child, widgets.get(child), layer));
    }
    return { page_id: pageId, elements, unverified, var: v, theme, cursor_row: cursorRow, s_rows: sRows };
  }
  // Value cell of a row: [record or null, source].
  value_record(g, mode, store) {
    if (!g.values.has(mode)) return [null, 'none'];
    const items = g.values.get(mode);
    let value;
    if (this.handlers.has(mode)) {
      const h = this.handlers.get(mode);
      if (h === CARD_SLOT) {
        const v1 = store.get(1129, 0);
        const sub = (v1 === 0 || v1 === 1) && store.get(1130, 0) ? items.slice(2) : items;
        const item = sub.find((x) => x.key === v1) ?? null;
        return [item ? { type: item.type, id: item.id, literal: item.literal } : { type: 0, id: 0, literal: null }, `handler 0x${h8(h)}`];
      }
      if (h === SAVE_FOLDER) {
        if (store.get(1400, 0) === 0) {
          const item = items.find((x) => x.key === 0) ?? null;
          if (item === null) throw new TypeError('SAVE_FOLDER: no item with key 0');
          return [{ type: item.type, id: item.id, literal: item.literal }, `handler 0x${h8(h)}`];
        }
        return [{ type: 5, id: 0, literal: pd('%3dOMSYS', store.get(1133, 0)) }, `handler 0x${h8(h)}`];
      }
      if (h === DPI) return [{ type: 5, id: 0, literal: pd('%ddpi', store.get(179, 0)) }, `handler 0x${h8(h)}`];
      // 0x511bf596 writes no value record: the viewer's clear of variable 226 (0x511be0ed, INPUTS type0) left it zeroed
      if (h === ADJUST) return [{ type: 0, id: 0, literal: null }, `handler 0x${h8(h)}`];
      // 0x511bf765: the Bluetooth API's vt+24 (0x50b4473a -> 0x50b60c1f) returns 0 and fills its word +0 from the
      // manager's state (0x50b60fc3 -> 0x50ac3c24: 1..3 kept, anything else 0); key = word != 0
      if (h === BLUETOOTH) {
        const key = [1, 2, 3].includes(this.bt_state) ? 1 : 0;
        const item = items.find((x) => x.key === key) ?? null;
        return [item ? { type: item.type, id: item.id, literal: item.literal } : { type: 0, id: 0, literal: null }, `handler 0x${h8(h)}`];
      }
      // 0x511bf7a2 writes no value record (its (4,sp) is not read): the viewer's clear left it zeroed (INPUTS type0)
      if (h === CLOCK) return [{ type: 0, id: 0, literal: null }, `handler 0x${h8(h)}`];
      // 0x511bf8d2: the version object's vt+16 (index 1) answers 0 and its u16 word (0x50b7a9f8..0x50b7aa03); the record
      // gets type 5 (0x511bf933) and at +12 L"%X.%X" of bits 12..15 and 8..11 (0x511bf90a..0x511bf92c; INPUTS fw_version)
      if (h === FW_VERSION) {
        const v = this.fw_version & 0xFFFF;
        return [{ type: 5, id: 0, literal: wsprintf(FW_VERSION_FORMAT[1], (v >> 12) & 15, (v >> 8) & 15) }, `handler 0x${h8(h)}`];
      }
      if (h !== this.M.ALIAS_HANDLER) return [null, 'handler'];
      const smode = this.alias.get(mode) ?? this.M.NO_ALIAS;
      if (smode === this.M.NO_ALIAS) return [{ type: 0, id: 0, literal: null }, 'alias none'];
      value = store.get(smode, 0);
    } else value = store.get(mode, 0);
    const item = items.find((x) => x.key === (value & 0xFFFFFFFF) >>> 0) ?? null;
    if (item === null) return [{ type: 0, id: 0, literal: null }, `value ${value}: no item`];
    return [{ type: item.type, id: item.id, literal: item.literal }, `value ${value}`];
  }
  // Handler 0x511bf596's per-row data of variable 226 (0x511bf596..0x511bf762): the flag byte +1917+r (EVF Adjust:
  // store 587 == 1; Monitor Adjust: 0), the bytes +1924+4r and +1926+4r = 1, the first string +1952+6r (3 u16) only
  // when the flag is 0: the first id's item literal by "%s", after the character 130 when the value is 0; the second
  // +2002+12r (6 u16): "%s,%s" of the other two ids' literals. A value no item has gives an empty literal (+12
  // cleared before the lookup 0x51188203, which writes nothing then).
  adjust_row(mode, store) {
    const spec = ADJUST_MODES.get(mode);
    if (!spec) throw new ValueError(`handler 0x${h8(ADJUST)}: mode ${mode} returns without writing (0x511bf5f3); not a Setup row`);
    const lit = (k) => { const v = store.get(spec.ids[k], 0); const it = this.adjust_tables[k].find((x) => x.key === (v >>> 0)); return [v, it ? it.literal : '']; };
    const flag = spec.flag !== null && store.get(spec.flag, 0) === 1 ? 1 : 0;
    let s1 = '';
    if (!flag) { const [v, l] = lit(0); s1 = (v === 0 ? String.fromCharCode(ADJUST_ZERO_GLYPH) : '') + l; }
    const s2 = `${lit(1)[1]},${lit(2)[1]}`;
    return { flag, s1, s2 };
  }
  // Handler 0x511bf7a2's strings (0x511bf7a2..0x511bf8c8): the API's date (INPUTS scpu_seconds; null: the zeroed date
  // of a refused one, year 0 at 0x511bf7d4) and store(20) (0x511bf7be..cf) pick the formats: year 0 -> the dashes of
  // format 0 (store 0) or 1 (else) and the time's dashes; else store 0: yy, month, day; 1: day, month, yy; else: month,
  // day, yy (yy = year % 100, 0x511bf82b..34), and hour, minute, second
  clock_row(store) {
    const date = scpu_date(this.scpu_seconds);
    const f = store.get(CLOCK_FORMAT_SETTING, 0);
    const [dfmt, ddash] = (f === 0 ? CLOCK_DATE_FORMATS[0] : CLOCK_DATE_FORMATS[1]).filter((_, i) => i % 2);
    if (date === null) return { date: ddash, time: CLOCK_TIME_FORMATS[3] };
    const yy = date.year % 100;
    const args = f === 0 ? [yy, date.month, date.day] : f === 1 ? [date.day, date.month, yy] : [date.month, date.day, yy];
    return { date: wsprintf(dfmt, ...args), time: wsprintf(CLOCK_TIME_FORMATS[1], date.hour, date.minute, date.second) };
  }
  // The panel apply 0x5110c797 for the clock row r: the glyph strings 69+r and 76+r get +1644+20r and +1784+18r
  // (0x5110c933..0x5110c967) with the glyph set +1910+r (0x5110c96d, 0x51241ced), the viewer's code for the row style
  clock_widgets(widgets, r, row) {
    if (!ROW_CODES.has(row.style)) throw new ValueError(`row style ${row.style}: the viewer writes the per-row codes for styles 1, 7 and 8 only`);
    const set = ROW_CODES.get(row.style)[1];
    widgets.set(69 + r, { kind: 'glyphs', text: row.clock.date, set });
    widgets.set(76 + r, { kind: 'glyphs', text: row.clock.time, set });
  }
  // The panel apply 0x5110c797 for the per-row children of an adjust row r: byte +1924+4r set shows child 83+r (flag
  // 0) or 111+r and 118+r (flag 1), each with THEME.image_lut[+1925+4r] (0x5124235f); +1926+4r shows 97+r with
  // +1927+4r; the strings go to the glyph strings 90+r (+1952) and 104+r (+2002) with glyph set +1994+r (0x51241ced).
  adjust_widgets(widgets, r, row, theme) {
    if (!ROW_CODES.has(row.style)) throw new ValueError(`row style ${row.style}: the viewer writes the per-row codes for styles 1, 7 and 8 only`);
    const [code, set] = ROW_CODES.get(row.style);
    const lut_id = this.colours.themes[theme].image_lut[code];
    const icons = row.adjust.flag ? [111 + r, 118 + r] : [83 + r];
    for (const c of [...icons, 97 + r]) widgets.set(c, { kind: 'image', state: 0, lut_id });
    widgets.set(90 + r, { kind: 'glyphs', text: row.adjust.s1, set });
    widgets.set(104 + r, { kind: 'glyphs', text: row.adjust.s2, set });
  }
  // The image id of a character in a glyph set (0x510bb030), or 0.
  glyph_image(set, ch) {
    const p = this.img.u32(GLYPH_SETS + 4 * set);
    if (!p) return 0;
    for (let i = 0; i < 256; i++) if (this.img.u16(p + 4 * i) === ch) return this.img.u16(p + 4 * i + 2);
    return 0;
  }
  // A class-0x8013 glyph string (0x5109b486..0x5109bd20): the text cut to the widget's length (+130 = descriptor +22,
  // 0x5109b70e), each character the image of its glyph set (0x5109bb92), laid out left to right from the rect's
  // left edge plus the alignment offset (0x5109ba50, GLYPH_ALIGN), each drawn at its rect's top (0x5109b623) with
  // the gc's LUT, none (X). A character without an image (the firmware draws a cross) is refused.
  glyph_string(child, wd, layer) {
    const desc = this.panel.get(child);
    if (desc.cls !== GLYPH_CLASS) throw new ValueError(`child ${child}: class 0x${desc.cls.toString(16)}, not a glyph string`);
    const max = this.img.u16(desc.desc + 22);
    const [x0, y0, x1, y1] = this.rect(child);
    const glyphs = Array.from(wd.text).slice(0, max).map((ch) => {
      const iid = this.glyph_image(wd.set, ch.charCodeAt(0));
      if (!iid) throw new ValueError(`child ${child}: character ${ch.charCodeAt(0)} has no image in glyph set ${wd.set} (the firmware draws a cross): not modelled`);
      return [iid, this.image(iid)];
    });
    // the offset by the alignment byte (0x5109bb38..62): 0 left, 1 (width - total) / 2 truncated toward 0, 2
    // width - total
    const free = x1 - x0 + 1 - glyphs.reduce((a, [, img]) => a + img.w, 0);
    const align = GLYPH_ALIGN.get(child) ?? 0;
    let x = x0 + (align === 1 ? Math.trunc(free / 2) : align === 2 ? free : 0);
    const out = [];
    for (const [iid, img] of glyphs) {
      const clip = [Math.max(x0, 0), Math.max(y0, 0), Math.min(x1, this.W - 1), Math.min(y1, this.H - 1)];
      // a glyph whose rect misses the widget's clip is skipped (0x510bb0e6 returns 0 at 0x5109b5e6), one that meets it
      // drawn whole, the draw clipped to the widget's rect
      if (x <= clip[2] && x + img.w - 1 >= clip[0] && y0 <= clip[3] && y0 + img.h - 1 >= clip[1]) {
        out.push(this.element(layer, 'image', child, { image: iid, data: img.data, w: img.w, h: img.h, x, y: y0, lut: null, lut_id: null, clip, pixels: img.pixels }));
      }
      x += img.w;
    }
    return out;
  }
  // 0x51241ff9: a record shows in the text widget (types 1, 2, 4, 5, 6, 9, 10, 11) or the image widget (3, 12).
  record_widgets(widgets, imageChild, textChild, rec, theme) {
    const t = rec.type, style = rec.style;
    if (t === 4 && rec.id === 0) throw new ValueError('type 4 with string id 0: 0x51241a80 hides the text widget without setting its text, then 0x5124229c shows it again (a3 = 1 from 0x512421c2), so it keeps the text it held before: not modelled');
    if ([1, 2, 4, 5, 6, 9, 10, 11].includes(t)) {
      widgets.set(textChild, { kind: 'text', text: this.M.render(rec, this.strings, this.lang), colour: this.text_colour(theme, style), edge: 0 });
    } else if (t === 3 || t === 12) {
      const code = t === 12 && style >= 1 && style <= 9 ? style + 9 : style;
      const slot = this.colours.style.at(code)[0];
      const lutId = this.colours.themes[theme].image_lut.at(slot);
      widgets.set(imageChild, { kind: 'image', image: rec.id, state: 0, lut_id: lutId === 0xFFFF ? null : lutId });
    }
  }
  row_of(child) { return Math.floor((this.panel.get(child).rects[this.layout][1] - 141) / 64); }
  // Inclusive rect [x0, y0, x1, y1] of a child in this layout.
  rect(child) {
    const [x, y, w, h] = this.panel.get(child).rects[this.layout];
    return [x, y, x + w - 1, y + h - 1];
  }
  draw(child, wd, layer) {
    if (wd.kind === 'glyphs') return this.glyph_string(child, wd, layer);
    const desc = this.panel.get(child);
    let [x0, y0, x1, y1] = this.rect(child);
    if (wd.kind === 'text') {
      const st = desc.style;
      return [this.element(layer, 'text', child, { text: wd.text, colour: wd.colour, edge: wd.edge, s4: st.s4, s8: st.s8, align: [st.halign, st.valign],
        margins: [...st.margins], box: [x0, y0, x1, y1], local: [0, 0, x1 - x0, y1 - y0], origin: [x0, y0] })];
    }
    if ('rect' in wd) { x0 = wd.rect[0]; x1 = wd.rect[2]; }
    const iid = wd.image || desc.states[wd.state].image;
    const img = this.image(iid);
    const lutId = 'lut_id' in wd ? wd.lut_id : desc.state_lut[wd.state];
    const lut = lutId !== null ? this.lut_bytes(lutId, layer, img) : null;
    const hAl = desc.h8 & 0x30000, vAl = desc.h8 & 0xC0000;
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    const x = hAl === 0 ? x0 : hAl === 0x10000 ? x0 + FT.div0(w - img.w, 2) : hAl === 0x20000 ? x1 + 1 - img.w : null;
    const y = vAl === 0 ? y0 : vAl === 0x40000 ? y0 + FT.div0(h - img.h, 2) : vAl === 0x80000 ? y1 + 1 - img.h : null;
    if (x === null || y === null) throw new ValueError(`child ${child}: alignment flags 0x${desc.h8.toString(16)}`);
    const clip = [Math.max(x0, 0), Math.max(y0, 0), Math.min(x1, this.W - 1), Math.min(y1, this.H - 1)];
    return [this.element(layer, 'image', child, { image: iid, data: img.data, w: img.w, h: img.h, x, y, lut, lut_id: lutId, clip, pixels: img.pixels })];
  }
  // ---- glyphs
  // BITMAPs of a text element: refs/font.mjs layout with step-7 alignment, mode 0, line height = size 62.
  glyphs(e) {
    const d = e.data;
    const [x0, y0, x1, y1] = d.box;
    if (d.margins.some((m) => m)) throw new ValueError('margins are 0 on every menu widget');
    const icon = (code) => this.icon(code);
    const [y, pens] = FT.align_box(this.font, icon, d.text, [x0, y0, x1, y1], d.align, this.size, 0);
    const clipRight = Math.min(x1, this.W - 1);
    const items = FT.layout(this.font, icon, d.text, pens.length ? pens[0] : x0, y, this.size, 0, this.size, { max_lines: pens.length, clip_right: clipRight, line_x: pens });
    for (const it of items) if (it.kind === 'icon') it.pixels = F.decode_bitmap(this.blob0.subarray(it.header - this.load0))[3];
    return items;
  }
}
const u16 = (b, o) => b[o] | b[o + 1] << 8;
const u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
const infoRepr = (i) => `{${Object.entries(i).map(([k, v]) => `'${k}': ${v}`).join(', ')}}`;

// Three 1664 x 1200 GUI-layer buffers drawn with the engine model's key rule (U1 mode refuse / skip / write).
export class Raster {
  constructor(ref, mode) {
    this.ref = ref; this.mode = mode;
    this.layers = new Map([0, 1, 2].map((n) => [n, new Uint8Array(STRIDE * ROWS)]));
    this.refused = []; this.hits = 0; this.kind3 = [];
  }
  fill(e) {
    const d = e.data, buf = this.layers.get(e.layer);
    for (let y = d.y; y < d.y + d.h; y++) buf.fill(d.colour, y * STRIDE + d.x, y * STRIDE + d.x + d.w);
  }
  blit(layer, x, y, w, h, pixels, table, clip, label) {
    const buf = this.layers.get(layer);
    const wa = [], wi = [], wv = [];
    for (let r = 0; r < h; r++) {
      const Y = y + r;
      if (!(clip[1] <= Y && Y <= clip[3])) continue;
      for (let c = 0; c < w; c++) {
        const X = x + c;
        if (clip[0] <= X && X <= clip[2]) {
          const i = pixels[r * w + c];
          wa.push(Y * STRIDE + X); wi.push(i); wv.push(table !== null ? table[i] : i);
        }
      }
    }
    const partial = wa.length !== w * h;
    let key = false;
    for (let k = 0; k < wa.length; k++) if ((wi[k] === 0 || wv[k] === 0) && buf[wa[k]] !== wv[k]) { key = true; break; }
    if (key) this.hits += 1;
    if (this.mode === 'refuse') {
      if (partial) this.kind3.push(label);
      if (key && !partial) { this.refused.push(label); return; }
      if (key && partial) return;
    }
    for (let k = 0; k < wa.length; k++) {
      if (this.mode === 'skip' && (wi[k] === 0 || wv[k] === 0)) continue;
      buf[wa[k]] = wv[k];
    }
  }
  run(elements) {
    for (const e of elements) {
      if (e.kind === 'fill') this.fill(e);
      else if (e.kind === 'image') {
        const d = e.data;
        this.blit(e.layer, d.x, d.y, d.w, d.h, d.pixels, d.lut, d.clip, ['image', e.child]);
      } else if (e.kind === 'text') {
        const lut = FT.text_lut(e.data.colour, e.data.edge);
        const box = e.data.box;
        const clip = [Math.max(box[0], 0), Math.max(box[1], 0), Math.min(box[2], this.ref.W - 1), Math.min(box[3], this.ref.H - 1)];
        this.ref.glyphs(e).forEach((it, n) => {
          const cell = [it.pen, it.line_y, it.pen + it.step - 1, it.line_y + this.ref.size - 1];
          const full = clip[0] <= cell[0] && clip[1] <= cell[1] && cell[2] <= clip[2] && cell[3] <= clip[3];
          const window = full ? [0, 0, STRIDE - 1, ROWS - 1] : [Math.max(cell[0], clip[0]), Math.max(cell[1], clip[1]), Math.min(cell[2], clip[2]), Math.min(cell[3], clip[3])];
          this.blit(e.layer, it.x, it.y, it.width, it.height, it.pixels, lut, window, ['text', e.child, n]);
        });
      }
    }
    return this;
  }
  // The layout's panel area of a layer (W x H bytes, row by row).
  window(layer) {
    const buf = this.layers.get(layer), W = this.ref.W, H = this.ref.H;
    const out = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) out.set(buf.subarray(y * STRIDE, y * STRIDE + W), y * W);
    return out;
  }
}

// ---- navigation (M6)
export const NAV_RULES = {
  updown: ['X', 'DOWN/UP: row +1/-1 modulo the rows of the page (rows = min(labels, 7)); both wraps observed'],
  page: ['D', 'RIGHT and MAIN+1 (data -1): next page (0x511bd37c); at the tab\'s last page (tab table +2) the next tab (index + 1 modulo 8, the constant 8 of 0x511bd96f) page 1. LEFT and MAIN-1 (data +1): previous page (0x511bd256); at page 1 the previous tab (modulo 8), its last page. The main dial at an edge reads 2010 (Dial Settings, Loop in Menu Tab): non-zero (1, Yes) keeps the tab, its page 1 / last page (0x511bd2ec..0x511bd30d, 0x511bd41e..0x511bd43f); the keys never read it. The main dial handler 0x511bd4ad passes data < 0 to the next-page path, data >= 0 to the previous-page path'],
  tab: ['D', 'SUB-1 (data +1): tab index + 1 modulo 8; SUB+1 (data -1): tab index - 1 modulo 8; page 1 (0x511bd526: data < 0 previous, >= 0 next; 2010 is not read)'],
  entry_cursor: ['D', "the page actuator 0x511bde6b enters a page with row = cursor_row(its cursor memory (tab table +8 list), rows) (INPUTS cursor_row, D; memory - 1 for 1..rows) when 1878 (Menu Cursor Settings, Page Cursor Position) = 1 (Save), or on OPEN when 1879 (Menu Start Position) = 0 (Recently); otherwise row 0. With 1878 = 1 a page change first writes the page left's cursor memory = its row + 1 (My Menu: 2, as close) when it differs"],
  open: ['D', 'OPEN (0x87), the viewer\'s init 0x511bd0f9..0x511bd1c3 by 1879 (Menu Start Position): 0 (Recently) tab index = 1881 - 1, page = 1882; 2 (My Menu) My Menu, its first page with items (none: page 1); otherwise (1, Shooting Menu 1) tab index 0 page 1; then the actuator in mode 1 (entry_cursor). Writes 1446..1449 = 3200 (d1 0; X)'],
  close: ['X', "MENU on a page: closed (0x0104); writes, d1 0, only the memories that differ from the store: 1881 = tab id, 1882 = page (on My Menu the GUI's internal page, see mymenu), the page's cursor memory = row + 1 (order not predicted); on My Menu (no rows) the internal page's memory = 2 (1920 for page 1, 1924 for page 5), meaning unknown (variable 226 has no cursor slot there)"],
  ok: ['X', 'OK on a row opens its sub-screen: a separate panel (Card Formatting: 386) or a value popup (variable 226 f = 2); which one per row is pinned in the notes, not predicted'],
  unselectable: ['X', 'OK on a row with s != 0 shows "This item cannot be selected for the following reason." with a per-row reason (page 1 row 2: Camera Settings or Status; page 4 row 1: Initial Setting not performed); variable 226 does not change, so the reference refuses OK there'],
  back: ['X', 'MENU in a sub-screen or an unconfirmed popup: back to the page, same row'],
  help: ['X', "INFO on a page shows the cursor row's help (variable 226 +2421 = 1); INFO or DOWN closes it with the row unchanged"],
  noop: ['X', 'key OFF messages and INFO OFF change nothing'],
  mymenu: ['X', "(the page steps D: 0x51167973 finds the next / previous My Menu page with items, 5 = none, which is an edge; the lab's My Menu has no items, X) tab index 7 (My Menu, id 8) shows 1 page with no rows with the default store (variable 226 +129 = 1, cursor slot none), although its tab entry lists 5 pages. The GUI keeps an internal page that MENU writes to 1882: 1 when entered with SUB+1/SUB-1 (RIGHT/MAIN+1 from Setup page 6 is not observed; the page rule predicts 1), the tab entry's last page (5) when entered with LEFT/MAIN-1 from tab 1 page 1; OPEN with 1882 = 1 or 5 shows the same 1/1 page and keeps it. RIGHT/MAIN+1 and LEFT/MAIN-1 leave the tab from either internal page. Whether the shown page count follows My Menu content (empty by default) is undecided; 1882 = 2..4 is not observed. UP/DOWN, OK and INFO there are not observed and refused (they presuppose a cursor row)"],
  popup_ok: ['X', "OK in a value popup writes the popup's item through vt+4 (d1 0, also when unchanged), then the GUI awaits EVT_10MS_WIZARD_MENU (0x9ac6) from Genifa timer 522 and defers every event: not predicted beyond the write (B7; with lab time see popup_confirm)"],
  popup_confirm: ['X', 'with lab time (M9, check_nav N3T): when Genifa timer 522 posts EVT_10MS_WIZARD_MENU (0x9ac6) the popup closes: back to the page, same row, no further write (token B7)'],
};
export const MYMENU_TAB = 7, MYMENU_CLOSE_MEMORY = 2;
// the store ids the navigation handlers read (D, page / tab / entry_cursor / open above; their rows X: Dial Settings'
// Loop in Menu Tab writes 2010 = 1 for Yes, Menu Cursor Settings' Page Cursor Position 1878 = 0 Reset / 1 Save and Menu
// Start Position 1879 = 0 Recently, 1 Shooting Menu 1, 2 My Menu)
export const PAGE_CURSOR = 1878, START_POSITION = 1879, MAIN_LOOP = 2010;

// a token the reference refuses to predict (a ValueError)
export class NavRefusal extends ValueError {}
const refuse = (m) => new NavRefusal(m);

// Predicted menu state per script token. store: a mapping with get(id) (defaults + inputs); writes go to an overlay.
//   new Nav(store, { image, M, restricted = RESTRICTED_DEFAULTS }) (restricted: INPUTS row_state_s; a set or a
//   Restrictions of refs/restrict.mjs)
export class Nav {
  constructor(store, { image, M, restricted = RESTRICTED_DEFAULTS }) {
    this.img = new M.Image(image);
    this.restricted = restricted;
    this.tabs = M.tabs(this.img);
    this.groups = M.groups(this.img);
    this.store = store;
    this.overlay = new Map();
    this.screen = 'closed'; this.tab = null; this.page = null; this.row = null;
  }
  get(sid) { return this.overlay.has(sid) ? this.overlay.get(sid) : this.store.get(sid); }
  rows(tab = null, page = null) {
    const t = this.tabs.at(tab === null ? this.tab : tab);
    const g = this.groups.get(t.pages.at((page === null ? this.page : page) - 1));
    return g && 'labels' in g ? Math.min(g.labels.length, 7) : 0;
  }
  pages(tab) { return tab === MYMENU_TAB ? 1 : this.tabs.at(tab).pages.length; }
  last_page(tab) { return this.tabs.at(tab).pages.length; }
  shown_page() { return this.tab === MYMENU_TAB ? 1 : this.page; }
  memory_id() { return this.tabs.at(this.tab).aux.at(this.page - 1); }
  // NAV_RULES entry_cursor: the actuator 0x511bde6b; open = true for OPEN's mode 1, false for a page change (mode 0)
  enter(tab, page, open = false) {
    this.tab = tab; this.page = page;
    const rows = this.rows();
    if (rows === 0) { this.row = null; return; }
    if (!(this.get(PAGE_CURSOR) === 1 || (open && this.get(START_POSITION) === 0))) { this.row = 0; return; }
    const mem = this.get(this.memory_id());
    if (!Number.isInteger(mem) || mem < -0x80000000 || mem > 0xFFFFFFFF) throw refuse(`cursor memory ${this.memory_id()} = ${mem ?? null}: not a 32-bit store word`);
    this.row = cursor_row(mem, rows);
  }
  state(writes = []) {
    const t = this.tab !== null ? this.tabs.at(this.tab) : null;
    return { screen: this.screen, tab_index: this.tab, tab_id: t && t.id, page: this.page !== null ? this.shown_page() : null, gui_page: this.page, row: this.row, writes: [...writes] };
  }
  // Apply one nav script token; returns the predicted state with the vt+4 writes [[id, value]].
  predict(token) {
    const c = token.indexOf(':');
    const name = c < 0 ? token : token.slice(0, c);
    const kind = (c < 0 ? '' : token.slice(c + 1)) || 'click';
    let writes = [];
    if (name === 'OPEN') {
      if (this.screen !== 'closed') throw refuse('OPEN with the menu open: not observed');
      // NAV_RULES open: the start by 1879 (0 recent, 2 My Menu, otherwise Shooting Menu 1)
      const start = this.get(START_POSITION);
      let tab = 0, p = 1;
      if (start === 0) {
        const tabId = this.get(1881);
        tab = this.tabs.findIndex((t) => t.id === tabId);
        if (tab < 0) throw refuse(`1881 = ${tabId}: no tab entry has this id`);
        p = this.get(1882);
        const ok = tab === MYMENU_TAB ? [1, this.last_page(tab)].includes(p) : Number.isInteger(p) && p >= 1 && p <= this.pages(tab);
        if (!ok) throw refuse(`1881/1882 = ${tabId}/${this.get(1882)}: no such tab/page (My Menu: 1 or ${this.last_page(MYMENU_TAB)} observed)`);
      } else if (start === 2) tab = MYMENU_TAB;              // My Menu's first page with items: none, page 1
      else if (start !== 1) throw refuse(`1879 = ${start ?? null}: outside the descriptor list 0..2`);
      this.screen = 'page';
      this.enter(tab, p, true);
      writes = [[1446, 3200], [1447, 3200], [1448, 3200], [1449, 3200]];
      return this.state(writes);
    }
    if (kind === 'off') return this.state();
    if (kind !== 'click' && kind !== 'on') throw refuse(`${token}: kind ${kind} not observed`);
    if (this.screen === 'closed') throw refuse(`${token} with the menu closed: not observed`);
    if (this.screen === 'help') {
      if (name === 'INFO' || name === 'DOWN') { this.screen = 'page'; return this.state(); }
      throw refuse(`${token} while the help is shown: not observed`);
    }
    if (name === 'B7') {
      if (this.screen !== 'popup') throw refuse(`B7 (EVT_10MS_WIZARD_MENU) on screen ${this.screen}: not observed`);
      this.screen = 'page';
      return this.state();
    }
    if (this.screen === 'sub' || this.screen === 'popup') {
      if (name === 'MENU') { this.screen = 'page'; return this.state(); }
      throw refuse(`${token} in a ${this.screen}: not predicted (pinned per script)`);
    }
    const mod = (a, m) => ((a % m) + m) % m;
    // NAV_RULES page / tab: a page change through the actuator, which with 1878 = 1 first writes the page left's
    // cursor memory (entry_cursor)
    const change = (tab, page) => {
      if (this.get(PAGE_CURSOR) === 1) {
        const v = this.row !== null ? this.row + 1 : (this.tab === MYMENU_TAB ? MYMENU_CLOSE_MEMORY : null);
        if (v === null) throw refuse(`${token} from tab index ${this.tab} page ${this.page} without rows with 1878 = 1: not observed`);
        if (this.get(this.memory_id()) !== v) { writes.push([this.memory_id(), v]); this.overlay.set(this.memory_id(), v); }
      }
      this.enter(tab, page);
    };
    // the page steps: My Menu's (0x51167973) find a page with items, the reference's My Menu has none, so every step
    // there is an edge; entering My Menu forwards gives page 1, backwards its tab entry's last page
    const last = (tab) => this.last_page(tab);
    const atLast = this.tab === MYMENU_TAB || this.page === last(this.tab), atFirst = this.tab === MYMENU_TAB || this.page === 1;
    const loop = name.startsWith('MAIN') && this.get(MAIN_LOOP) !== 0;
    if (name === 'DOWN' || name === 'UP') {
      if (this.row === null) throw refuse(`${token} on a page without rows: not observed`);
      this.row = mod(this.row + (name === 'DOWN' ? 1 : -1), this.rows());
    } else if (name === 'RIGHT' || name === 'MAIN+1') {
      if (!atLast) change(this.tab, this.page + 1); else change(loop ? this.tab : mod(this.tab + 1, 8), 1);
    } else if (name === 'LEFT' || name === 'MAIN-1') {
      if (!atFirst) change(this.tab, this.page - 1);
      else { const prev = loop ? this.tab : mod(this.tab - 1, 8); change(prev, last(prev)); }
    } else if (name === 'SUB-1' || name === 'SUB+1') {
      change(mod(this.tab + (name === 'SUB-1' ? 1 : -1), 8), 1);
    } else if (name === 'MENU') {
      const want = [[1881, this.tabs.at(this.tab).id], [1882, this.page]];
      if (this.row !== null) want.push([this.memory_id(), this.row + 1]);
      else if (this.tab === MYMENU_TAB) want.push([this.memory_id(), MYMENU_CLOSE_MEMORY]);
      else throw refuse(`MENU on tab index ${this.tab} page ${this.page} without rows: not observed`);
      writes = want.filter(([sid, v]) => this.get(sid) !== v);
      for (const [sid, v] of writes) this.overlay.set(sid, v);
      this.screen = 'closed'; this.tab = null; this.page = null; this.row = null;
    } else if ((name === 'OK' || name === 'INFO') && this.row === null) {
      throw refuse(`${token} on a page without rows: not observed`);
    } else if (name === 'OK') {
      const t = this.tabs.at(this.tab);
      if (t.id === SETUP_TAB_ID && this.restricted.has(row_items(this.img, t.pages.at(this.page - 1))[this.row])) {
        throw refuse(`OK on page ${this.page} row ${this.row} (s != 0): the firmware shows "This item cannot be selected" (X, NAV_RULES unselectable), which the nav reference does not classify`);
      }
      this.screen = 'ok';
    } else if (name === 'INFO') {
      this.screen = 'help';
    } else throw refuse(`${token}: no rule`);
    return this.state(writes);
  }
}
