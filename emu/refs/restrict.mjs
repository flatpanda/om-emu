// canExecute's restriction table (docs/om1-menu-spec.md section 19), the independent reference for a menu row's state
// s: 0x50b01314 -> 0x50b7ae3f of the row's item, evaluated from the settings store (raw property values) and the camera
// state CAMERA_STATE lists. It reads the E143 v1.9 main block through refs/settings.mjs and never lab memory. A state
// input that is not given, a condition or a handler that is not decoded is refused (RestrictionRefusal) when the
// evaluation reaches it, never taken as "not restricted".
//
// The query (D):
//   0x50b7aeae  the item's row in the 637-row table 0x60e4bdcc {u16 item, u32 conditions (u8 list), u8 count}: the
//               conditions run in list order (functions 0x60e4ad9c), the first that answers non-zero restricts
//               (0x50b7e4b8). An item without a row takes the store's rule of its own id (0x50b7e5b5).
//   0x50b7ae3f  an unrestricted item of the 15 exclusive modes 0x6035ea44 also needs every mode that is on and that
//               its column of 0x6035ebb4 names to be unrestricted itself (0x50b7ae66)
//   condition 0 0x50b7e680: the store's rule of the item, or of the setting 0x60e4e0f0 maps the item to
//   the rule    0x503c4be9(id, 2, 3200) -> 0x503d217f: 332 records of 20 bytes at 0x605e1004 {u16 id, u16 source, u32
//               cases, u16 count, two functions}, a case {u32 terms, u16 count, u32 map, u16 count}; the first case
//               whose terms {u16 property, s16 value, u32 fn} all hold decides: restricted (256) when its map sends
//               every value to one value (0x503d2711..0x503d2743); no case, no restriction
//   children    conditions 64..82 and 123 restrict a parent item when every child's row restricts, asked from the
//               last child on (0x50b7e5f7)
import { ValueError } from './errors.mjs';
import { GROUP_TYPE, RT, SettingsError } from './settings.mjs';

export class RestrictionRefusal extends ValueError {}
const refuse = (m) => new RestrictionRefusal(m);
const hex = (v) => (v >>> 0).toString(16).padStart(8, '0');
const s16 = (v) => (v << 16) >> 16;

export const ROWS = 0x60E4BDCC, N_ROWS = 637, RULES = 0x605E1004, N_RULES = 332, RULE_HANDLERS = 0x605C9990;
export const SETTING_OF = 0x60E4E0F0, N_SETTING_OF = 10, STATUS_LISTS = 0x60E4EAFC;
export const MODES = 0x6035EA44, N_MODES = 15, MODE_OFF = 0x6035EA80, N_MODE_OFF = 17, MODE_PEERS = 0x6035EBB4, NO_PEER = 0xFFFF;
export const STATUS = { NO_MOUNT: 0, NOT_PRESENT: 0x1001, ERROR: 0x2001, PROTECT: 0x3000, DATA_PROTECT: 0x3001, OK: 0xF000 };
const MOVIE = 44, MODE_CAMERA = 26, SHOOTING_MODE = 24, SHUTTER = 4, DISPLAY = 4513;

// The inputs that are camera state, not settings: [tag of what the entry says, what it is].
export const CAMERA_STATE = {
  properties: ['D', 'Map of property id -> raw value (0x503ee3bf) for the ids outside the settings: 3000..9999 and 15000 up (the rows of tabs 1..7 read 3008, 3031, 3034, 4513, 15205, 15209, 15258, 15261, 15262, 15265, 15272, 15276, 15280, 15281, 15286), and 10021, whose data object is in none of the image\'s lists. 4513 is the output device; what writes the others is not read here. The ids of COMPUTED are no properties: the terms below'],
  term_3255: ['D', "0x5040f75d's answer (0x503d21c9)"],
  term_3271: ['D', "0x504159af's answer (0x503d21bf)"],
  term_3326: ['D', "0x503c77f4's answer, the halfword (0x62a568d4) (0x503d22bb)"],
  term_3393: ['D', '1 where 0x50413862 answers 2, else 0 (0x503d21d3)'],
  term_3397: ['D', '1 where 0x5040f79d answers 1, else 0 (0x503d21e8)'],
  term_3407: ['D', '1 where 0x50414b6a answers 3, else 0 (0x503d21fc)'],
  busy: ['D', 'the word (0x6035e8a0) (0x50ab3e20), condition 1; what sets it is not read'],
  play_word: ['D', 'the word (0x6035e9d4) (0x50ab5683): 1 picks the play medium by 1129 / 1130 / 1132 (0x50b80b4e), else 1135; non-zero opens condition 100\'s chain; what sets it is not read'],
  media_status: ['D', '[slot 1, slot 2]: the HLS media status words (0x60360bec), (0x60360be4), or the override (0x60360bf0) for both while it is not 0xffff (0x50aca556)'],
  mount_state: ['D', '[slot 1, slot 2]: the mount state words (0x60360bfc), (0x60360c08) (0x50aca51d); 0 and 8 do not restrict'],
  media_bits: ['D', "[slot 1, slot 2]: api_media's word of the slot (0x508965c4); bit 0 of both restricts conditions 3, 8 and 60, bit 14 condition 14"],
  image_total: ['D', '[slot 1, slot 2]: the image count 0x503fdc1d(slot)'],
  image_count: ['D', '[slot 1, slot 2]: Maps of type -> the image count 0x503feea4(slot, type)'],
  play_open: ['D', "0x503fd58b(medium, 1)'s answer for the play medium (2824 restricts condition 15); meaning not read"],
  api_5041342a: ['D', "0x5041342a's word, condition 29 (bits 1..4)"],
  api_503efc6d: ['D', "0x503efc6d's answer, condition 57 (0 restricts)"],
  api_50424ff1: ['D', "0x50424ff1's answer, condition 121 (10)"],
  api_5041fdff: ['D', "0x5041fdff's answer, condition 50 (1025)"],
  date_5041d661: ['D', "the status word +8 of 0x5041d661's 10-byte record, condition 45 (non-zero restricts)"],
  date_5041fb85: ['D', "the status word +8 of the date 0x5041fb85 fills (section 18), condition 135 (non-zero restricts)"],
};
// Rule terms 0x503d217f takes from camera functions (0x503d23ff..0x503d2457), never from the property read: their ids
// have no property slot (0x503ee4f0), so 0x503ee3bf answers 0 for them whatever the term is.
const COMPUTED = new Map([3255, 3271, 3326, 3393, 3397, 3407].map((id) => [id, `term_${id}`]));
export const isStateProperty = (id) => (id >= 3000 && id < 10000) || id >= 15000;

// The settings store as raw property values: the blank-store defaults of `settings` (refs/settings.mjs) under
// `changes`, a Map of id -> getter value as the setting write 0x503c49b4 takes them: its raw is the value's entry in
// the descriptor's list, a group's its members' (group_set). What a write changes beside its own id is not modelled:
// name every changed setting.
export class RawStore {
  constructor(settings, changes = new Map()) {
    this.settings = settings;
    this.raws = new Map();
    for (const [sid, value] of changes) {
      if (isStateProperty(sid)) throw refuse(`${sid}: camera state, not a setting (CAMERA_STATE properties)`);
      const d = settings.descriptor(sid);
      if (d !== null && d.type === GROUP_TYPE) {
        const g = settings.group(sid);
        if (g.values === null || !g.values.includes(value >>> 0)) throw refuse(`${sid} = ${value}: not a value of the group`);
        settings.group_set(sid, value).forEach((v, k) => this.raws.set(g.members[k], v));
      } else if (d === null) this.raws.set(sid, value >>> 0);
      else {
        if (settings.key_selector(sid)) throw refuse(`${sid}: key-selected setting: its write is not modelled`);
        const list = settings.allowed(sid), table = settings.value_table(sid);
        const i = table === null ? list.indexOf(value) : table.indexOf(value >>> 0);
        if (i < 0) throw refuse(`${sid} = ${value}: not a value of the setting`);
        this.raws.set(sid, settings.stored(sid, list[i]));
      }
    }
  }
  raw(sid) { return this.raws.has(sid) ? this.raws.get(sid) : this.settings.raw_default(sid)[0]; }
}

// The camera state the image and the blank-store init leave where no camera component has run: the property templates
// and defaults, and the words above from the data section. `given` adds or replaces inputs; what has no image value
// (3008, 4513, media_bits, image_total, ...) stays unknown unless given.
export function blank_state(settings, given = {}) {
  const w = (a) => settings.u32(a);
  const over = w(0x60360BF0);
  const { properties: set = new Map(), ...rest } = given;
  const properties = { get: (id) => (set.has(id) ? set.get(id) : id >= 15000 ? settings.raw_default(id)[0] : settings.template(id)) };
  return { properties, busy: w(0x6035E8A0), play_word: w(0x6035E9D4), media_status: over === 0xFFFF ? [w(0x60360BEC), w(0x60360BE4)] : [over, over],
    mount_state: [w(0x60360BFC), w(0x60360C08)], ...rest };
}

// The camera state of the menu sessions of src/lab/menu.mjs (X: test/test_canexec.mjs reads each of these from the
// lab and compares): no camera component runs there, both slots are unmounted and hold no image. An observed input.
export const menu_state = (settings) => blank_state(settings, {
  properties: new Map([[4513, 1], ...[3008, 10021, 15265, 15272, 15276, 15280, 15281, 15286].map((id) => [id, 0])]),
  term_3255: 0, term_3271: 0, media_bits: [0x8600, 0x8600], image_total: [0, 0], image_count: [0, 1].map(() => new Map([[1, 0], [5, 0], [14, 0]])),
  api_5041342a: 0x21, api_503efc6d: 0, api_50424ff1: 3, api_5041fdff: 0 });

// Conditions whose two slots' answers come from function lists (0x50b7f1ec: four functions, the first non-zero answer):
// the first list, then 16 bytes further one list per answer of the first; two child items where it does not restrict.
const SLOT_FNS = new Map([[0x50B7F20F, 'protect'], [0x50B7F238, 'error'], [0x50B7F252, 'absent'], [0x50B7F26C, 'empty'], [0x50B7F284, 'no_stills']]);
const SLOT_CONDITIONS = new Map([[6, [0x60E4DCF0, 0x60E4DCE8]], [7, [0x60E4DF0C, 0x60E4DF04]], [9, [0x60E4DF74, 0x60E4DF6C]],
  [10, [0x60E4DE38, 0x60E4DE30]], [11, [0x60E4DEA0, 0x60E4DE98]], [12, [0x60E4DFDC, 0x60E4DFD4]]]);
// Parent items: [last child's address, children]
const CHILDREN = new Map([[64, [0x60E4E096, 4]], [65, [0x60E4E09C, 3]], [66, [0x60E4E0A2, 3]], [67, [0x60E4E0A8, 3]], [68, [0x60E4E0AE, 3]],
  [69, [0x60E4E0B2, 2]], [70, [0x60E4E0B8, 3]], [71, [0x60E4E0BC, 2]], [72, [0x60E4E0C0, 2]], [73, [0x60E4E0C4, 2]], [74, [0x60E4E0C8, 2]],
  [75, [0x60E4E0CE, 3]], [76, [0x60E4E0D6, 4]], [77, [0x60E4E0DC, 3]], [78, [0x60E4E0E0, 2]], [79, [0x60E4E0EC, 2]], [80, [0x60E4E0E4, 2]],
  [81, [0x60E4E0E8, 2]], [123, [0x60E4DCE6, 4]]]);
const BUTTONS_82 = [[0x60E4DE04, 3], [0x60E4DE0A, 19]];      // the property lists of condition 82 (1679 = 1, else)
const DRIVE_116 = [36, 37];
const MODES_118 = 0x60E4E234, N_MODES_118 = 16, MODES_118_YES = 0x50B7E792;

export class Restrictions {
  // settings: refs/settings.mjs Settings of the main block; store: { raw(id) } (RawStore); state: CAMERA_STATE's names
  constructor(settings, { store = new RawStore(settings), state = {} } = {}) {
    for (const k of Object.keys(state)) if (!(k in CAMERA_STATE)) throw refuse(`camera state ${k}: not an input (${Object.keys(CAMERA_STATE).join(', ')})`);
    this.S = settings;
    this.store = store;
    this.state = state;
    this.reads = new Set();                    // the property ids read, for a comparison with a lab's store
    this.setting_of = new Map(Array.from({ length: N_SETTING_OF }, (_, i) => [this.u16(SETTING_OF + 4 * i), this.u16(SETTING_OF + 4 * i + 2)]));
    this.rows = new Map();
    for (let i = 0; i < N_ROWS; i++) {
      const a = ROWS + 12 * i, id = this.u16(a), p = this.u32(a + 4);
      if (!this.rows.has(id)) this.rows.set(id, Array.from({ length: this.u8(a + 8) }, (_, k) => this.u8(p + k)));
    }
    this.rules = new Map();
    for (let i = 0; i < N_RULES; i++) { const a = RULES + 20 * i; if (!this.rules.has(this.u16(a))) this.rules.set(this.u16(a), a); }
    this.handlers = new Set();
    for (let a = RULE_HANDLERS; this.u16(a) !== 3200; a += 8) this.handlers.add(this.u16(a));
  }
  u8(a) { return this.S.d[a - RT]; }
  u16(a) { return this.S.u16(a); }
  u32(a) { return this.S.u32(a); }
  // ---- inputs
  given(name) {
    const v = this.state[name];
    if (v === undefined || v === null) throw refuse(`camera state ${name} not given: ${CAMERA_STATE[name][1]}`);
    return v;
  }
  slot(name, slot) {
    const v = this.given(name)[slot];
    if (v === undefined || v === null) throw refuse(`camera state ${name} of slot ${slot + 1} not given: ${CAMERA_STATE[name][1]}`);
    return v;
  }
  // The ids `properties` must give: the state ids, and a mode whose data object is in none of the image's lists
  // (refs/settings.mjs OBJECT_LISTS: 10021).
  is_state(id) {
    if (isStateProperty(id)) return true;
    const m = this.S.slot(id), o = m && this.S.objects.get(m[0] >> 4);
    return !o || m[1] >= o.count;
  }
  // The property read 0x503ee3bf.
  raw(id) {
    this.reads.add(id);
    if (!this.is_state(id)) return this.store.raw(id) >>> 0;
    let v;
    try { v = this.given('properties').get(id); } catch (e) { if (!(e instanceof SettingsError)) throw e; }     // blank_state: no image value
    if (v === undefined || v === null) throw refuse(`camera state property ${id} not given`);
    return v >>> 0;
  }
  // The settings getter 0x503c5c26 on the raw values: a group by its members, a key-selected setting by the record of
  // its selector's value (0x503da8b8, 0x503dae04: the record whose +2 is the key; none: the raw value).
  get(id) {
    let d = this.S.descriptor(id);
    if (d === null) return this.raw(id);
    const ks = this.S.key_selector(id);
    const group = d.type === GROUP_TYPE;
    if (!ks) return group ? this.S.group_get(id, this.S.group(id).members.map((m) => this.raw(m)))[0] : this.S.get(id, this.raw(id));
    const key = this.raw(ks[1]), records = this.S.descriptors.get(id).filter((x) => x.key2 === key);
    if (records.length !== 1) throw refuse(`${id}: ${records.length} descriptor records of key ${key}`);
    [d] = records;
    if ((d.type === GROUP_TYPE) !== group || !d.table || !d.elem || d.bytes % d.elem) throw refuse(`${id}: descriptor record of key ${key}: not modelled`);
    const n = d.bytes / d.elem;
    if (group) {
      const want = this.S.members(id).map((m) => this.raw(m));
      let i = 0;                                 // the last record answers when no other is equal (Settings.group_get)
      while (i < n - 1 && !Array.from({ length: d.elem / 4 }, (_, k) => this.u32(d.data + d.elem * i + 4 * k)).every((w, k) => w === (want[k] ?? 0))) i++;
      return this.u32(d.table + 4 * i);
    }
    const wide = d.elem === 2, raw = this.raw(id) & (wide ? 0xFFFF : 0xFF);
    if (!wide && d.elem !== 1) throw refuse(`${id}: element size ${d.elem}: not modelled`);
    let i = Array.from({ length: n }, (_, k) => (wide ? this.u16(d.data + 2 * k) : this.u8(d.data + k))).indexOf(raw);
    if (i < 0) i = 0;
    return this.u32(d.table + 4 * i);
  }
  // ---- the store's rules
  // The value of a rule's term: a property, or one of the values 0x503d217f computes under ids no property has.
  term(id) {
    if (id === 3327) return (this.raw(DISPLAY) & 16) ? 1 : 0;                                      // 0x503d72ba
    if (id === 3438) return this.get(478) >= 1000 ? 1 : 0;                                         // 0x503d230f
    if (id === 3439) return this.high_speed();
    if (id === 3440) return this.live_composite();
    if ([3324, 3325, 3441, 3442, 3445].includes(id)) throw refuse(`rule term ${id}: computed by 0x503d217f, not decoded`);
    if (COMPUTED.has(id)) return this.given(COMPUTED.get(id));
    return this.raw(id);
  }
  // 0x503d754f: with neither 44 nor 15209 at 1, setting 1838 where 535 and 1304 are 1, else 1837 (535 0 or 1)
  high_speed() {
    if (this.get(MOVIE) === 1 || this.get(15209) === 1) return 0;
    const a = this.get(535);
    if (a === 1 && this.get(1304) === 1) return this.get(1838) & 0xFF;
    return a === 0 || a === 1 ? this.get(1837) & 0xFF : 0;
  }
  // 0x503d7609: 1 only where setting 1 is 2, 3 or 4 with 1069, 1070 or 1071 at 1; then a value list (0x503c7b13) decides
  live_composite() {
    if (this.get(MOVIE) === 1 || this.get(15209) === 1) return 0;
    const on = new Map([[2, 1069], [3, 1070], [4, 1071]]).get(this.get(1) & 0xFF);
    if (on === undefined || (this.get(on) & 0xFF) !== 1) return 0;
    throw refuse('rule term 3440: 0x503c7b13 (0x503d782c) not decoded');
  }
  // 0x503c4be9(id, 2, 3200): the case that restricts (from 0), or -1. 0x503d2711..43: an empty map restricts too.
  rule(id) {
    if (this.handlers.has(id)) throw refuse(`setting ${id}: its restriction handler (0x605c9990) is not decoded`);
    const a = this.rules.get(id);
    if (a === undefined) return -1;
    const cases = this.u32(a + 4), n = this.u16(a + 8);
    for (let i = 0; i < n; i++) {
      const c = cases + 16 * i, terms = this.u32(c), m = this.u16(c + 4);
      let holds = m > 0;
      for (let k = 0; k < m && holds; k++) {
        const t = terms + 8 * k;
        if (this.u32(t + 4)) throw refuse(`rule ${id}: term ${this.u16(t)} read by 0x${hex(this.u32(t + 4))}: not decoded`);
        holds = s16(this.term(this.u16(t))) === s16(this.u16(t + 2));
      }
      if (!holds) continue;
      const map = this.u32(c + 8), k = this.u16(c + 12), to = this.u16(map + 2);
      for (let j = 0; j < k; j++) if (this.u16(map + 4 * j + 2) !== to) return -1;
      return i;
    }
    return -1;
  }
  // ---- the media
  medium() {                                                                                        // 0x50b80b21
    if (this.given('play_word') !== 1) return this.get(1135);
    return this.get([2, 3].includes(this.get(1129)) ? 1132 : 1130);
  }
  status(slot) {                                                                                    // 0x50b80ba1
    if (slot !== 0 && slot !== 1) return STATUS.NOT_PRESENT;
    const v = this.slot('media_status', slot);
    return [0, 0x1000, 0x2000, 0x2001, 0x3000, 0x3001, 0xF000].includes(v) ? v : STATUS.NOT_PRESENT;
  }
  // 0x50b80d36: OK where list k has the status, else the status itself.
  listed(status, k) {
    for (let a = this.u32(STATUS_LISTS + 4 * k); this.u16(a) !== 0xFFFF; a += 2) if (this.u16(a) === status) return STATUS.OK;
    return status;
  }
  bit(slot, n) { return (this.slot('media_bits', slot) >>> n) & 1; }
  count(slot, type) {
    const v = this.slot('image_count', slot).get(type);
    if (v === undefined) throw refuse(`camera state image_count of slot ${slot + 1}, type ${type} not given`);
    return v;
  }
  stills(slot) { return this.count(slot, 1) + this.count(slot, 5) - this.count(slot, 14); }
  // 0x50b7f1ec: the first non-zero answer of the four functions at a.
  slot_answer(a, slot) {
    for (let i = 0; i < 4; i++) {
      const p = this.u32(a + 4 * i);
      if (!p) continue;
      const f = SLOT_FNS.get(p - RT + 0x50000000);
      if (!f) throw refuse(`slot function 0x${hex(p)}: not decoded`);
      const s = f === 'empty' || f === 'no_stills' ? null : this.status(slot);
      const v = f === 'protect' ? +(s === STATUS.PROTECT || s === STATUS.DATA_PROTECT) : f === 'error' ? (s === STATUS.ERROR ? 2 : 0)
        : f === 'absent' ? (s === STATUS.NOT_PRESENT ? 3 : 0) : f === 'empty' ? (this.slot('image_total', slot) === 0 ? 4 : 0) : this.stills(slot) === 0 ? 4 : 0;
      if (v) return v;
    }
    return 0;
  }
  slots(cond) {
    const [t, kids] = SLOT_CONDITIONS.get(cond);
    const a = this.slot_answer(t, 0), b = this.slot_answer(t + 16 + 16 * a, 1);
    // 0x50b7f143..94 (condition 6) and 0x50b7f8ae..dd (the others)
    const yes = cond === 6 ? a === 2 || a === 3 || (a === 0 ? b === 2 || b === 3 : a === 1 ? b >= 1 && b <= 3 : b >= 2 && b <= 4) : a !== 0 && b !== 0;
    return yes || this.every([this.u16(kids), this.u16(kids + 2)], (x) => this.child(x));                          // 0x50b7f1c9
  }
  // ---- the conditions (0x60e4ad9c)
  // The first of `list` that `test` holds for, or null. The conditions only read, so one that restricts settles the
  // answer whatever an unknown one before it would say; the refusal stands where none does.
  first(list, test) {
    let unknown = null;
    for (const x of list) {
      try { if (test(x)) return x; } catch (e) { if (!(e instanceof RestrictionRefusal)) throw e; unknown ??= e; }
    }
    if (unknown) throw unknown;
    return null;
  }
  every(list, test) { return this.first(list, (x) => !test(x)) === null; }
  // 0x50b7e5f7: a child's row; no row restricts nothing.
  child(id) { return this.first(this.rows.get(id) ?? [], (c) => this.condition(c, id)) !== null; }
  condition(c, id) {
    const raw = (sid) => this.raw(sid);
    if (CHILDREN.has(c)) {
      const [last, n] = CHILDREN.get(c);
      return this.every(Array.from({ length: n }, (_, i) => this.u16(last - 2 * i)), (x) => this.child(x));
    }
    if (SLOT_CONDITIONS.has(c)) return this.slots(c);
    switch (c) {
      case 0: return this.rule(this.setting_of.get(id) ?? id) >= 0;                                 // 0x50b7e680
      case 1: return s16(this.given('busy')) !== 0;                                                // 0x50b7e897, 0x50b80cd0
      case 2: return [STATUS.PROTECT, STATUS.DATA_PROTECT].includes(this.listed(this.status(this.medium()), 2));
      case 3: case 60: return this.bit(0, 0) === 1 && this.bit(1, 0) === 1;                         // 0x50b7ea6b, 0x50b7f4b3
      case 4: return this.status(this.medium()) === STATUS.ERROR;                                   // 0x50b7eaa4
      case 5: return [0, 1].some((s) => ![0, 8].includes(this.slot('mount_state', s)));            // 0x50b7e8b7
      case 8: {                                                                                     // 0x50b7e8e5
        const p = [0, 1].map((s) => this.status(s) === STATUS.PROTECT);
        return (p[0] || this.bit(0, 0) === 1) && (p[1] || this.bit(1, 0) === 1);
      }
      case 14:                                                                                      // 0x50b7f431
        if (this.bit(0, 0) && this.bit(1, 0) && raw(MOVIE) === 1) return true;
        return [0, 1].some((s) => !this.bit(s, 0) && this.bit(s, 14));
      case 15: return this.given('play_open') === 2824;                                             // 0x50b800f7
      case 16: return this.stills(this.medium()) === 0;                                             // 0x50b7ee1b
      case 22: return s16(raw(SHUTTER)) === -32768;                                                 // 0x50b7e799
      case 23: return raw(41) === 0 && ![3, 4, 5, 6, 34].includes(raw(MODE_CAMERA));               // 0x50b7ffe8
      case 24: return raw(MOVIE) === 1;                                                             // 0x50b7e840
      case 25: return raw(SHOOTING_MODE) === 77;                                                    // 0x50b7e6c5
      case 26: return raw(SHOOTING_MODE) === 89;                                                    // 0x50b7e6df
      case 27: return raw(597) === 2;                                                               // 0x50b7ef8f
      case 28: return raw(597) === 1;                                                               // 0x50b7efaa
      case 29: return (this.given('api_5041342a') & 30) !== 0;                                      // 0x50b7efdd
      case 30: return [30, 31].includes(this.get(471));                                             // 0x50b7f04a
      case 31: return this.get(477) !== 0;                                                          // 0x50b7f030
      case 33: return raw(266) !== 0;                                                               // 0x50b7e80c
      case 34: return raw(681) === 1;                                                               // 0x50b7e7f1
      case 35: return raw(754) === 1 && raw(770) === 1;                                             // 0x50b7fb6a
      case 36: return raw(754) === 1 && raw(770) === 2;                                             // 0x50b7f53e
      case 37: return this.get(1679) === 1;                                                         // 0x50b7f5bd
      case 38: return raw(453) === 3;                                                               // 0x50b7f398
      case 41: return [2, 3, 4, 5].includes(raw(1129) & 0xFFFF);                                    // 0x50b7fb93
      case 42: return [0, 1].includes(raw(1129) & 0xFFFF);                                          // 0x50b7fbb9
      case 45: return (this.given('date_5041d661') & 0xFFFF) !== 0;                                 // 0x50b7ecf9
      case 46: return raw(2030) === 1;                                                              // 0x50b7f83d
      case 47: return this.get(15265) === 1;                                                        // 0x50b7f5a2
      case 48: return raw(3008) === 2;                                                              // 0x50b7ed2b
      case 49: return (raw(DISPLAY) & 16) !== 0;                                                    // 0x50b7ed46, 0x50ab651a
      case 50: return (this.given('api_5041fdff') & 0xFFFF) === 1025;                               // 0x50b7f5d8
      case 53: case 54: return this.status(c - 53) === STATUS.PROTECT;                              // 0x50b800c2, 0x50b800dc
      case 55: case 56: return this.status(c - 55) === STATUS.ERROR;                                // 0x50b7eace, 0x50b7eae8
      case 57: return (this.given('api_503efc6d') & 0xFF) === 0;                                    // 0x50b7efc5
      case 61: case 62: return this.stills(c - 61) === 0;                                           // 0x50b7ee66, 0x50b7ee97
      case 82: {                                                                                    // 0x50b7f3da
        const [a, n] = BUTTONS_82[this.get(1679) === 1 ? 0 : 1];
        for (let i = 0; i < n; i++) if (raw(this.u16(a + 2 * i)) !== 0) return false;
        return true;
      }
      case 83: return raw(1035) === 0;                                                              // 0x50b7effc
      case 84: return raw(1036) === 0;                                                              // 0x50b7f016
      case 100:                                                                                     // 0x50b80cdb
        if (this.given('play_word') === 0) return false;
        break;
      case 111: return raw(SHUTTER) === 32767;                                                      // 0x50b7e7b6
      case 112: return (raw(SHUTTER) & 0xFFFF) === 32769;                                           // 0x50b7e7d2
      case 113: return this.get(1444) === 1 && [32768, 32767, 32769].includes(raw(SHUTTER) & 0xFFFF);   // 0x50b7f4f2
      case 114: return this.scene_51();                                                             // 0x50b7f4d9
      case 115: return raw(279) === 3 && this.scene_51();                                           // 0x50b7e724
      case 116: return raw(109) === 0 && DRIVE_116.includes(raw(MODE_CAMERA));                      // 0x50b7e6f9
      case 117: return false;                                                                       // 0x50b7ef77: 0x5041d174 answers 1
      case 118: {                                                                                   // 0x50b7e74b
        const v = raw(SHOOTING_MODE) - 77;
        for (let i = 0; i < N_MODES_118; i++) {
          const a = MODES_118 + 8 * i;
          if (v >= 1 && v <= 106 && this.u32(a) === v) return this.u32(a + 4) - RT + 0x50000000 === MODES_118_YES;
        }
        return false;
      }
      case 119: return raw(268) !== 0;                                                              // 0x50b7e826
      case 120: return ![3, 4, 5, 6].includes(raw(SHOOTING_MODE));                                  // 0x50b7e85a
      case 121: return (this.given('api_50424ff1') & 0xFFFF) === 10 && raw(1325) === 1;             // 0x50b7f3b3
      case 122: return this.listed(this.status(this.medium()), 3) !== STATUS.OK;                    // 0x50b7e96b
      case 126: return this.listed(this.status(this.medium()), 6) !== STATUS.OK;                    // 0x50b7ea25
      case 129: return this.slot('image_total', this.get(1135)) === 0;                              // 0x50b7eb03
      case 130: case 131: return this.slot('image_total', c - 130) === 0;                           // 0x50b7f798, 0x50b7f7b5
      case 133: return raw(770) === 1 && this.condition(1, id);                                     // 0x50b7f089
      case 134: return this.get(3265) === 36 && this.condition(1, id);                              // 0x50b7f583
      case 135: return (this.given('date_5041fb85') & 0xFFFF) !== 0;                                // 0x50b7f567
      case 137: return raw(109) === 2 && raw(322) === 255;                                          // 0x50b804b3
      case 138: return raw(109) === 2 && raw(322) !== 255;                                          // 0x50b804dd
      case 139: return raw(SHOOTING_MODE) === 7;                                                    // 0x50b80507
      case 140: return s16(raw(109)) === 1 && raw(277) === 1 && raw(614) === 1 && raw(603) === 1;   // 0x50b80521
      case 141: return raw(380) !== 0;                                                              // 0x50b80566
      case 142: return raw(SHOOTING_MODE) === 14;                                                   // 0x50b80580
      case 143: return raw(SHOOTING_MODE) === 115;                                                  // 0x50b8059a
      case 144: return [8, 29, 47].includes(raw(SHOOTING_MODE));                                    // 0x50b805b4
      case 146: return raw(SHOOTING_MODE) === 143;                                                  // 0x50b805f0
      case 148: return false;                                                                       // 0x50b80626
      case 149:                                                                                     // 0x50b8062a
        return s16(raw(109)) === 1 && raw(277) === 0 && ![8, 14, 29, 47, 55, 66, 115, 143].includes(raw(SHOOTING_MODE)) && raw(380) === 0;
      case 156: return [185, 186, 187].includes(raw(SHOOTING_MODE));                                // 0x50b80774
      case 153: return (raw(DISPLAY) & 16) !== 0 && raw(304) === 1;                                 // 0x50b8070c
    }
    throw refuse(`item ${id}: condition ${c} (0x${hex(this.u32(0x60E4AD9C + 4 * c) - RT + 0x50000000)}) not decoded`);
  }
  // 0x503c506f() = 51: 41 outside 1..8 (0x503c5071..), 44 = 0, and 109 = 1 with 277 != 0, or the mode table's 52..; of
  // its answers only 51 matters here, and only 0x503c50dc gives it
  scene_51() {
    const v = this.raw(41);
    if (v >= 1 && v <= 8) return false;
    return this.raw(MOVIE) === 0 && this.raw(109) === 1 && this.raw(277) !== 0;
  }
  // ---- the query
  // 0x50b7aeae: null, or [item, condition] that restricts it (condition null: the rule of an item without a row).
  restriction(id) {
    if ([5093, 5100, 5101].includes(id)) throw refuse(`item ${id}: evaluated per medium (0x50b7aec5..0x50b7af16): not modelled`);
    const row = this.rows.get(id);
    if (row === undefined) return this.rule(id) >= 0 ? [id, null] : null;
    const c = this.first(row, (x) => this.condition(x, id));
    return c === null ? null : [id, c];
  }
  // canExecute (0x50b7ae3f): null where it answers 1, else [item, condition] of the restriction that made it 0.
  restricted_by(id) {
    const own = this.restriction(id);
    if (own) return own;
    const col = Array.from({ length: N_MODES }, (_, i) => this.u32(MODES + 4 * i)).indexOf(id);
    if (col < 0) return null;
    const peers = Array.from({ length: N_MODES }, (_, i) => this.u32(MODE_PEERS + 60 * i + 4 * col)).filter((x) => x !== NO_PEER);
    const p = this.first(peers, (x) => this.mode_on(x) && this.restriction(x) !== null);
    return p === null ? null : this.restriction(p);
  }
  // 0x50ab6dbd: the mode's setting differs from its off value; a mode outside the list counts as on.
  mode_on(id) {
    for (let i = 0; i < N_MODE_OFF; i++) if (this.u32(MODE_OFF + 12 * i) === id) return this.get(id) !== this.u32(MODE_OFF + 12 * i + 4);
    return true;
  }
  // The row state's question (0x51170be3), so an instance serves as the `restricted` set of refs/menuref.mjs.
  has(id) { return this.restricted_by(id) !== null; }
}
