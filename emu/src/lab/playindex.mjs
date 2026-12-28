// The play module's index view as S-PLAYSEQ stands it in (src/lab/camapp.mjs, where the play module does not run
// natively): the requests' ids and layouts and the way the page and the cursor move. Pure: no session, no firmware
// (docs/hle-gaps/4.8.md 4.8.47). Addresses are E143's, D; the requests' readers are the same code on the 19 bodies
// (the instructions after each id compared, only addresses differ, D).
//
// OlyHfwOpePlyIxp's requests:
//   26 startIndex (0x50b6c2a4, by touch 0x50b6c3ad), 29 changeIndexNumber (0x50b6b714): +16 u16 rows, +18 u16 columns,
//      +20 the cells, 8 bytes each: u16 x and y of the centre, u16 width and height (0x50ad3549 and 0x50ad35d6; X: E143's
//      first cell 126, 58, 144, 108 is drawn from x 54, row 4)
//   31 moveCurrent (0x50b6bc74): +16 u16 the direction (1 up, 2 down, 3 left, 4 right, X); its data +4 u16 the cursor's
//      position, +8 u32 the move's result (1), +12 u32 1 where the page changed
//   335 canMoveCurrent (0x50b6b49b): the direction at +0 of its parameters; +8 u32 1 where it can, +12 u32 as 31's
//   374 moveCurrentDirect (0x50b6bd6b; a touch on a cell): the position at +0 of its parameters; +0 u32 the result (0)
//   28 getCurrentInfo (0x50b6b898): +8 s8, +16 u16 the position, +18 u16; 1 and the position once the cells are drawn
//      (X; before that the module gives 0 and 0)
//   386 getIndexInfo (0x50b6b964): +4 u16 rows, +6 u16 columns, from +8 a record a cell (at most 100), which
//      0x50b6c618 converts one by one (0x50ad323b): RECORD below
// OlyHfwOpePlyCal's, the calendar (its callback 0x50b6ac6c posts CBS_FINISH_DRAW in class 80 on the plain kind 2, D):
//   316 start: +16 the 42 cells (7 days, 6 weeks), as above; +352 u16 their number
//   317 getDateRange (0x50b6a53f): +8 the month's first day and +16 the first cell's, {u16 year, u8 month, u8 day};
//      +20 and +22 u16 the positions of the month's first and last day
//   318 getCursorPosition: +24 u16; 319 getPresenceImage: the position at +338 of its parameters, +28 u32 1 where a
//      picture has that day's date
//   320 moveCursor: the control at +344 (0 up, 1 down, 2 left, 3 right, 4 the day with a picture nearest, 5 the position
//      at +340, a touch's, X), +26 u16 the position, +32 u32 1 where the month changed
//   410 end (0x50b6a3e4): 1 at +0 of its parameters where a day was chosen, 0 where the view is left by MENU (X)
// The rest of the two components' requests (27, 30, 32, 336, 375, 376, 462, 463, 464, 377, 378, 384) is not answered: the
// touch panel's swipes and the marking of several pictures, whose rules were not read
export const CAL_START = 316, SYNC_CAL_RANGE = 317, SYNC_CAL_CURSOR = 318, SYNC_CAL_PRESENCE = 319, SYNC_CAL_MOVE = 320, SYNC_CAL_END = 410;
export const CAL_CELLS = 42, CAL_COUNT_AT = 352, CAL = { presence: 338, position: 340, control: 344 };
export const CAL_UP = 0, CAL_DOWN = 1, CAL_LEFT = 2, CAL_RIGHT = 3, CAL_NEAREST = 4, CAL_POSITION = 5;
export const INDEX_START = 26, INDEX_NUMBER = 29, INDEX_MOVE = 31;
export const SYNC_CURRENT = 28, SYNC_CAN = 335, SYNC_DIRECT = 374, SYNC_INFO = 386;
// The end of request 26 as its callback takes it (0x50b6c6e3): not the kind 2 of the other requests (it returns at once
// for 26 with it, 0x50b6c73e..0x50b6c740) but kind 3 with the CBS id as the notify's stack argument, 298, 238 or 39,
// which it posts in class 24, CBC_PLAY_INDEX (0x50b6c6f1..0x50b6c729); the native module gives 39, CBS_FINISH_DRAW (X)
export const NOTIFY_POST = 3, CBS_FINISH_DRAW = 39;
export const UP = 1, DOWN = 2, LEFT = 3, RIGHT = 4;
// A cell's record: the offsets the converter reads and its dump names (0x50ad323b; the same on the 19 bodies, D). The
// record's size is the build's (fact play.index, src/fw/facts.mjs indexRecord); isRatingTag and isOlympus are read from
// the 76-byte record alone. For a picture the lab took E143's module gives the image type 1, isOriginal, isRatingTag and
// isOlympus 1 and the result 0, for a cell with no picture the result 0xf0000001 and zeros (X)
export const RECORD = { result: 4, drawn: 8, protect: 9, type: 12, original: 28, size: 32, rating_tag: 68, olympus: 72 };
// My Clips, the view behind the index view on the bodies with short movies (docs/hle-gaps/4.8.md 4.8.52, which has the
// addresses, E118's, D; the same code on E120, E122, E125, E130, E133 and E137). Request 483 startShortMovieView ends as
// 26 does, by kind 3 with CBS_FINISH_DRAW, in class 98 (CBC_SHORT_MOVIES), whose handler in the GUI takes that id
// alone. Its result's +0 is the status: 0 with the view drawn, API_ERROR_FAIL where the card has no album. After either
// the GUI asks 502 getShortMovieAlbumNum (+0 u16) and with none ends the view (484: a status alone, no data) and goes on
// to the view behind it, so the view's own requests (485 to 500) are asked with an album only
export const CLIPS_START = 483, SYNC_CLIPS_END = 484, SYNC_CLIPS_COUNT = 502, API_ERROR_FAIL = 0xF0000001;
// The album manager's file: the byte at 5 is the number of its short-movie albums, which the manager's list command
// answers. Where the card has no such file the manager's init makes one of none (D)
export const ALBUM_FILE = 'ALBM/ALBUM.BIN', ALBUM_COUNT_AT = 5;
export const RECORDS_AT = 8, CELLS_MAX = 100, NO_PICTURE = 0xF0000001, RECORD_RATED = 76;

// A request's grid from its bytes (from the request's +16)
export function readGrid(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), u16 = (at) => v.getUint16(at, true);
  const rows = u16(0), cols = u16(2), n = rows * cols;
  if (n < 1 || n > CELLS_MAX) throw new RangeError(`the play module's index view: ${rows} x ${cols} cells`);
  return { rows, cols, cells: readCells(bytes.subarray(4), n) };
}
// n cells: their rectangles
export function readCells(bytes, n) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return Array.from({ length: n }, (_, i) => {
    const [x, y, w, h] = [0, 2, 4, 6].map((k) => v.getUint16(8 * i + k, true));
    return { x: x - (w >> 1), y: y - (h >> 1), w, h };
  });
}
export const GRID_BYTES = 4 + 8 * CELLS_MAX;

// The page and the cursor over n pictures, image counted from 0 (X, E143's native module with 1, 3, 7, 30 and 63
// pictures in 5 x 5 cells, the picture's number and the position read after each key): a page is `rows` whole rows of
// pictures; the last page ends with the last row
export class IndexPage {
  constructor({ rows, cols, cells }) { this.rows = rows; this.cols = cols; this.cells = cells; this.first = 0; }
  get size() { return this.rows * this.cols; }
  last_first(n) { return Math.max(0, Math.ceil(n / this.cols) - this.rows) * this.cols; }
  // the view opened at an image: its row is the page's first, unless the last page comes before
  open(n, image) { this.first = Math.min(Math.floor(image / this.cols) * this.cols, this.last_first(n)); }
  position(image) { return image - this.first; }
  // the image at a position, or null
  at(n, position) { const i = this.first + position; return position < this.size && i < n ? i : null; }
  // the pictures' indexes on the page, null for an empty cell
  images(n) { return this.cells.map((_, k) => this.at(n, k)); }
  // Where a direction leads from an image: {image, first}, or null where it does not. Left and right go through all the
  // pictures and round; up and down keep the column: past the page's edge the page before or after, the cursor's position
  // kept, round from the first page to the last; with one page neither goes round. A cell with no picture gives the last
  move(n, image, direction) {
    const { size, cols, first } = this, last = this.last_first(n), pos = image - first;
    const before = () => (first === 0 ? last : Math.max(0, first - size)), after = () => (first === last ? 0 : Math.min(first + size, last));
    const to = (i, page) => ({ image: Math.min(i, n - 1), first: page });
    if (n < 2) return null;
    if (direction === LEFT) return image > first ? to(image - 1, first) : to((image - 1 + n) % n, before());
    if (direction === RIGHT) return pos + 1 < size && image + 1 < n ? to(image + 1, first) : to((image + 1) % n, after());
    if (direction === UP) return pos >= cols ? to(image - cols, first) : last === 0 ? null : to(before() + pos, before());
    if (direction !== DOWN) throw new RangeError(`the play module's index view: direction ${direction} (1 up, 2 down, 3 left, 4 right)`);
    if (pos + cols < size) return Math.floor((image + cols) / cols) <= Math.floor((n - 1) / cols) ? to(image + cols, first) : null;
    return last === 0 ? null : to(after() + pos, after());
  }
}

// getIndexInfo's answer from +0: cells[k] {type, protect, size: [w, h]} or null; stride: the build's record
export function indexInfo({ rows, cols }, cells, stride) {
  const out = new Uint8Array(RECORDS_AT + stride * cells.length), v = new DataView(out.buffer);
  v.setUint16(4, rows, true); v.setUint16(6, cols, true);
  cells.forEach((c, k) => {
    const at = RECORDS_AT + stride * k;
    if (c === null) { v.setUint32(at + RECORD.result, NO_PICTURE, true); return; }
    out[at + RECORD.drawn] = 1;
    out[at + RECORD.protect] = c.protect;
    v.setUint16(at + RECORD.type, c.type, true);
    v.setUint32(at + RECORD.original, 1, true);
    v.setUint16(at + RECORD.size, c.size[0], true); v.setUint16(at + RECORD.size + 2, c.size[1], true);
    if (stride >= RECORD_RATED) { v.setUint32(at + RECORD.rating_tag, 1, true); v.setUint32(at + RECORD.olympus, 1, true); }
  });
  return out;
}

// The calendar over the pictures' dates ([year, month, day] or null, in the list's order), opened at an image (X, E143's
// native module with pictures of six days in four months): a month's page starts with the Sunday on or before its first
// day; only the months that hold a picture come, in turn and round. The cursor is the month's day by its cell. A date
// that is no day (a directory entry with the date 0, which FAT allows, or 31 February) counts as none: such a picture is
// on no page (I; what the module does with one is ?)
export const realDay = (t) => !!t && t[1] >= 1 && t[1] <= 12 && t[2] >= 1 && t[2] <= new Date(Date.UTC(t[0], t[1], 0)).getUTCDate();
export class CalendarPage {
  constructor(given, image) {
    const dates = this.dates = given.map((t) => (realDay(t) ? t : null));
    this.months = [...new Set(dates.filter(Boolean).map(([y, m]) => 12 * y + m - 1))].sort((a, b) => a - b);
    if (!this.months.length) throw new RangeError('the play module\'s calendar: no picture has a date');
    const at = dates[image] ?? dates.findLast(Boolean);
    this.month = 12 * at[0] + at[1] - 1;
    this.position = this.start + at[2] - 1;
  }
  day(position) { return new Date(Date.UTC(Math.floor(this.month / 12), this.month % 12, position - this.start + 1)); }
  get start() { return new Date(Date.UTC(Math.floor(this.month / 12), this.month % 12, 1)).getUTCDay(); }
  get end() { return this.start + new Date(Date.UTC(Math.floor(this.month / 12), this.month % 12 + 1, 0)).getUTCDate() - 1; }
  date(position) { const d = this.day(position); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]; }
  // the first picture of a cell's day (X: also where the image shown was a later one of the day), or null
  image(position) {
    const [y, m, d] = this.date(position), i = this.dates.findIndex((t) => t && t[0] === y && t[1] === m && t[2] === d);
    return i < 0 ? null : i;
  }
  // the month's cells that hold a picture
  pictured() { return Array.from({ length: this.end - this.start + 1 }, (_, k) => this.start + k).filter((p) => this.image(p) !== null); }
  turn(by) { this.month = this.months[(this.months.indexOf(this.month) + by + this.months.length) % this.months.length]; }
  // Moves the cursor; true where the month changed. Left and right go day by day, past the month's ends to the month
  // before's last day with a picture or the month after's first; up and down a week, past the ends to the last or first
  // week of the month before or after that has the weekday; `nearest` to the next day of the month with a picture, else
  // the last
  move(control, to) {
    const { month, start, end, position: p } = this;
    if (control === CAL_LEFT) { if (p > start) this.position = p - 1; else { this.turn(-1); this.position = this.pictured().at(-1); } }
    else if (control === CAL_RIGHT) { if (p < end) this.position = p + 1; else { this.turn(1); this.position = this.pictured()[0]; } }
    else if (control === CAL_UP) {
      if (p - 7 >= start) this.position = p - 7;
      else { this.turn(-1); this.position = this.end - (this.end - p % 7) % 7; }
    } else if (control === CAL_DOWN) {
      if (p + 7 <= end) this.position = p + 7;
      else { this.turn(1); this.position = p % 7 + (p % 7 < this.start ? 7 : 0); }
    } else if (control === CAL_NEAREST) { const days = this.pictured(); this.position = days.find((d) => d >= p) ?? days.at(-1); }
    else if (control === CAL_POSITION && to >= start && to <= end) this.position = to;
    else throw new RangeError(`the play module's calendar: control ${control}, position ${to} (0 up, 1 down, 2 left, 3 right, 4 nearest, 5 a position from ${start} to ${end})`);
    return this.month !== month;
  }
}
