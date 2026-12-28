// The allocator of the ISC's shared pool (0x63fe0000, 128 KiB in blocks of 4 KiB; docs/a53-spec.md 9.1), which both
// ends work on in place: the MN's library (E143 0x50aa56b6..0x50aa5a61, D; the addresses below) and the A53's
// iscdrv.ko. S-A53ISC allocates isc_cgi's buffer with it (src/lab/a53node.mjs), and so does the oracle's MN peer
// (tools/a53-oracle/iscpeer.mjs). The caller holds the pool's lock.
//   +0 u16 shift, +2 u16 blocks, +4 u16 the bytes of one bitmap
//   +8 a link {u16 previous, u16 next} for each block: the list of the free runs, through block 0 in a circle; a block
//      outside it links to itself
//   then two bitmaps: the blocks allocated, and the runs of one block
// A run of more than one block, free or allocated, has its length in the previous-links of its second and its last
// block (0x50aa5743); one of a single block its bit in the second bitmap. An attach checks an allocated run by them
// (0x50aa57fc). The free runs stand in the order of their lengths, the shortest first (0x50aa57ca), so the first that
// is long enough (0x50aa5789) is the best fit.
//   new Memblock(m, base)   m: getU16, setU16, getU32, setU32 on the pool's addresses
export class Memblock {
  constructor(mem, base) { this.m = mem; this.base = base; }
  get shift() { return this.m.getU16(this.base); }
  get nblocks() { return this.m.getU16(this.base + 2); }
  get _bitmap() { return ((this.nblocks + 31) >> 5) << 2; }
  // the blocks the header takes, which are never given out (the builder 0x50aa63c5)
  get reserved() { return (this._bitmap + this.nblocks * 4 + 2 * this._bitmap + (1 << this.shift) - 1 + 8) >> this.shift; }
  _link(i) { return this.base + 8 + i * 4; }
  _lo(i) { return this.m.getU16(this._link(i)); }
  _hi(i) { return this.m.getU16(this._link(i) + 2); }
  _setLo(i, v) { this.m.setU16(this._link(i), v); }
  _setHi(i, v) { this.m.setU16(this._link(i) + 2, v); }
  _bm1() { return this.base + 8 + this.nblocks * 4; }
  _bm2() { return this._bm1() + this._bitmap; }
  _bmTest(bm, i) { return (this.m.getU32(bm + (i >> 5) * 4) >>> (i & 31)) & 1; }
  _bmPut(bm, i, on) {
    const a = bm + (i >> 5) * 4, v = this.m.getU32(a), bit = 1 << (i & 31);
    this.m.setU32(a, (on ? v | bit : v & ~bit) >>> 0);
  }
  // the length of the run that starts at block i (0x50aa5723)
  _runLen(i) { return this._bmTest(this._bm2(), i) ? 1 : this._lo(i + 1); }
  _markRun(start, len) {
    for (let b = start; b < start + len; b++) this._bmPut(this._bm2(), b, false);
    if (len === 1) this._bmPut(this._bm2(), start, true);
    else { this._setLo(start + 1, len); this._setLo(start + len - 1, len); }
  }
  _listInsert(i) {
    const len = this._runLen(i);
    let next = this._hi(0);
    while (next !== 0 && this._runLen(next) < len) next = this._hi(next);
    const prev = this._lo(next);
    this._setLo(i, prev); this._setHi(i, next);
    this._setHi(prev, i); this._setLo(next, i);
  }
  _listRemove(i) {
    const prev = this._lo(i), next = this._hi(i);
    this._setHi(prev, next); this._setLo(next, prev);
    this._setLo(i, i); this._setHi(i, i);
  }
  // a fresh pool of `size` bytes, all of it free but the header's blocks (0x50aa63c5): the header's size in blocks
  init(size, shift = 12) {
    const n = size >> shift, bm = ((n + 31) >> 5) << 2, meta = (bm + n * 4 + 2 * bm + (1 << shift) - 1 + 8) >> shift;
    for (let o = 0; o < (meta << shift); o += 4) this.m.setU32(this.base + o, 0);
    this.m.setU16(this.base, shift); this.m.setU16(this.base + 2, n); this.m.setU16(this.base + 4, bm);
    for (let i = 0; i < n; i++) { this._setLo(i, i); this._setHi(i, i); }
    this._markRun(meta, n - meta);
    this._listInsert(meta);
    return meta;
  }
  // the free run an allocation of `need` blocks would take, or 0 (0x50aa5789)
  find(need) {
    let i = this._hi(0);
    while (i !== 0 && this._runLen(i) < need) i = this._hi(i);
    return i;
  }
  blocksOf(size) { return (size + (1 << this.shift) - 1) >> this.shift; }
  // {block, nblocks}, or null without room (0x50aa58af)
  alloc(size) {
    const need = this.blocksOf(size), i = need > 0 ? this.find(need) : 0;
    if (i === 0) return null;
    const rest = this._runLen(i) - need;
    this._listRemove(i);
    if (rest > 0) { this._markRun(i + need, rest); this._listInsert(i + need); }
    this._markRun(i, need);
    for (let b = i; b < i + need; b++) this._bmPut(this._bm1(), b, true);
    return { block: i, nblocks: need };
  }
  // an allocated run given back, joined with the free runs beside it (0x50aa596b); false for a run that is not
  // allocated with that length
  free(block, nblocks) {
    if (block < this.reserved || block >= this.nblocks || this._runLen(block) !== nblocks) return false;
    for (let b = block; b < block + nblocks; b++) if (!this._bmTest(this._bm1(), b)) return false;
    for (let b = block; b < block + nblocks; b++) this._bmPut(this._bm1(), b, false);
    let start = block, len = nblocks;
    if (block > this.reserved && !this._bmTest(this._bm1(), block - 1)) {
      const before = this._bmTest(this._bm2(), block - 1) ? 1 : this._lo(block - 1);
      start = block - before; len += before;
      this._listRemove(start);
    }
    const after = block + nblocks;
    if (after < this.nblocks && !this._bmTest(this._bm1(), after)) { len += this._runLen(after); this._listRemove(after); }
    this._setLo(start, start); this._setHi(start, start);
    this._markRun(start, len);
    this._listInsert(start);
    return true;
  }
  // the free runs in the list's order: [[block, length]]
  runs() {
    const out = [];
    for (let i = this._hi(0); i !== 0 && out.length <= this.nblocks; i = this._hi(i)) out.push([i, this._runLen(i)]);
    return out;
  }
}
