// An independent reader of a FAT volume on a block device, written from Microsoft's FAT specification (FAT: General
// Overview of On-Disk Format, version 1.03) and the MBR's partition table, for checking what the firmware wrote to the
// lab's card (src/lab/sdcard.mjs) and what the host's writer put there (src/lab/cardfs.mjs). It imports only refs/
// (test_pure.mjs) and reads through read(lba, count) -> bytes (512-byte sectors), so it shares no code with the
// firmware or the lab. FAT12 / FAT16 / FAT32 and long file names, and the volume's consistency (check); an exFAT
// volume is recognised and refused here (refs/exfat.mjs reads it; refs/volume.mjs picks the reader).
import { ValueError } from './errors.mjs';

const u16 = (b, o) => b[o] | b[o + 1] << 8;
const u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
const ascii = (b, o, n) => String.fromCharCode(...b.subarray(o, o + n));
// a name's case folded for a comparison, one character for one: a character's upper case counts only when it is one
// character, and never an ASCII one for a non-ASCII character (ECMAScript's case-insensitive match, which
// host/session.mjs's patterns use), so 'stra\u00dfe.txt' does not find STRASSE.TXT nor '\ufb01lm.bin' FILM.BIN
const fold = (s) => {
  let o = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i], u = c.toUpperCase();
    o += u.length === 1 && (c < '\x80' || u >= '\x80') ? u : c;
  }
  return o;
};

// The first partition of an MBR: {type, start, sectors}, or null when sector 0 is no MBR (no 0x55aa, or a boot
// sector with its own BPB at 0)
export function mbrPartition(sector0) {
  if (sector0[510] !== 0x55 || sector0[511] !== 0xaa) return null;
  if (u16(sector0, 11) === 512 && (sector0[0] === 0xeb || sector0[0] === 0xe9)) return null;   // a BPB, after a boot sector's jump
  const e = 446;
  const type = sector0[e + 4], start = u32(sector0, e + 8), sectors = u32(sector0, e + 12);
  return type === 0 ? null : { type, start, sectors, active: sector0[e] === 0x80 };
}

export class FatVolume {
  // read(lba, count): bytes of count sectors; start: the volume's first sector
  constructor(read, start = 0) {
    this.read = read; this.start = start;
    const b = read(start, 1);
    if (ascii(b, 3, 8) === 'EXFAT   ') throw new ValueError('FatVolume: an exFAT volume (not read here)');
    if (b[510] !== 0x55 || b[511] !== 0xaa) throw new ValueError(`FatVolume: sector ${start} has no boot signature`);
    this.bps = u16(b, 11); this.spc = b[13]; this.reserved = u16(b, 14); this.nfats = b[16];
    this.rootEntries = u16(b, 17);
    this.total = u16(b, 19) || u32(b, 32);
    this.media = b[21];
    this.fatSize = u16(b, 22) || u32(b, 36);
    if (this.bps !== 512) throw new ValueError(`FatVolume: ${this.bps} bytes per sector`);
    const rootSectors = Math.ceil(this.rootEntries * 32 / this.bps);
    this.firstData = this.reserved + this.nfats * this.fatSize + rootSectors;
    this.clusters = Math.floor((this.total - this.firstData) / this.spc);
    this.type = this.clusters < 4085 ? 'FAT12' : this.clusters < 65525 ? 'FAT16' : 'FAT32';
    if (this.type === 'FAT32') {
      this.rootCluster = u32(b, 44); this.fsinfo = u16(b, 48); this.backup = u16(b, 50);
      // BPB_ExtFlags: bit 7 set, one FAT is active (bits 0..3) and the others are not kept
      const flags = u16(b, 40);
      this.mirrored = !(flags & 0x80); this.activeFat = this.mirrored ? 0 : flags & 0xf;
      if (this.activeFat >= this.nfats) throw new ValueError(`FatVolume: the BPB's active FAT ${this.activeFat} (mirroring off) of ${this.nfats} FATs`);
      this.label = ascii(b, 71, 11); this.fsType = ascii(b, 82, 8); this.serial = u32(b, 67);
    } else {
      this.rootCluster = 0; this.mirrored = true; this.activeFat = 0; this.label = ascii(b, 43, 11); this.fsType = ascii(b, 54, 8); this.serial = u32(b, 39);
    }
    this.boot = b;
  }
  sectorOf(cluster) { return this.start + this.firstData + (cluster - 2) * this.spc; }
  // the first sector of the FAT that is read (the active one; the first where all are kept)
  get fatStart() { return this.start + this.reserved + this.activeFat * this.fatSize; }
  // the FAT entry of a cluster
  next(cluster) {
    const fatStart = this.fatStart;
    if (this.type === 'FAT32') {
      const off = cluster * 4, s = this.read(fatStart + Math.floor(off / 512), 1);
      return u32(s, off % 512) & 0x0fffffff;
    }
    if (this.type === 'FAT16') {
      const off = cluster * 2, s = this.read(fatStart + Math.floor(off / 512), 1);
      return u16(s, off % 512);
    }
    const off = cluster + (cluster >> 1), s = this.read(fatStart + Math.floor(off / 512), 2);
    const v = u16(s, off % 512);
    return cluster & 1 ? v >> 4 : v & 0xfff;
  }
  eoc(v) { return this.type === 'FAT32' ? v >= 0x0ffffff8 : this.type === 'FAT16' ? v >= 0xfff8 : v >= 0xff8; }
  // the clusters of a chain from cluster (0: none, an empty file); one that leaves the volume before its end-of-chain
  // mark (a free entry, the bad-cluster mark, a number past the last cluster) or loops is refused
  chain(cluster) {
    const out = [], first = cluster;
    if (cluster === 0) return out;
    while (!this.eoc(cluster)) {
      if (cluster < 2 || cluster > this.clusters + 1) throw new ValueError(`FatVolume: the chain from cluster ${first} reaches ${cluster}, outside 2..${this.clusters + 1}`);
      if (out.length >= this.clusters) throw new ValueError(`FatVolume: the chain from cluster ${first} loops`);
      out.push(cluster);
      cluster = this.next(cluster);
    }
    return out;
  }
  // walk every cluster's FAT entry sequentially (one sector read per FAT sector on FAT16/FAT32, one read on FAT12)
  _scanFat(fn) {
    const fatStart = this.fatStart, end = this.clusters + 2;
    if (this.type === 'FAT32') {
      for (let s = 0, c = 0; c < end; s++, c += 128) {
        const b = this.read(fatStart + s, 1), lim = Math.min(128, end - c);
        for (let i = c === 0 ? 2 : 0; i < lim; i++) fn(c + i, u32(b, i * 4) & 0x0fffffff);
      }
      return;
    }
    if (this.type === 'FAT16') {
      for (let s = 0, c = 0; c < end; s++, c += 256) {
        const b = this.read(fatStart + s, 1), lim = Math.min(256, end - c);
        for (let i = c === 0 ? 2 : 0; i < lim; i++) fn(c + i, u16(b, i * 2));
      }
      return;
    }
    const b = this.read(fatStart, this.fatSize);
    for (let c = 2; c < end; c++) {
      const off = c + (c >> 1), v = u16(b, off);
      fn(c, c & 1 ? v >> 4 : v & 0xfff);
    }
  }
  // the free clusters by the FAT
  freeClusters() {
    let n = 0;
    this._scanFat((_, v) => { if (v === 0) n += 1; });
    return n;
  }
  // FAT32's FSInfo: {free, next} or null
  fsInfo() {
    if (this.type !== 'FAT32') return null;
    const b = this.read(this.start + this.fsinfo, 1);
    if (u32(b, 0) !== 0x41615252 || u32(b, 484) !== 0x61417272) return null;
    return { free: u32(b, 488), next: u32(b, 492) };
  }
  // the entries of a directory (cluster 0: the FAT12/16 root; a directory's entry, as refs/exfat.mjs takes it, by its
  // cluster): {name, short, attr, cluster, size, time, date}
  list(dir = this.rootCluster) {
    const cluster = dir !== null && typeof dir === 'object' ? dir.cluster : dir ?? this.rootCluster;
    let bytes;
    if (cluster === 0) {
      const n = Math.ceil(this.rootEntries * 32 / 512);
      bytes = this.read(this.start + this.reserved + this.nfats * this.fatSize, n);
    } else {
      const parts = this.chain(cluster).map((c) => this.read(this.sectorOf(c), this.spc));
      bytes = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
      let o = 0; for (const p of parts) { bytes.set(p, o); o += p.length; }
    }
    const out = [];
    let lfn = [];
    for (let o = 0; o + 32 <= bytes.length; o += 32) {
      const first = bytes[o];
      if (first === 0) break;
      if (first === 0xe5) { lfn = []; continue; }
      const attr = bytes[o + 11];
      if (attr === 0x0f) {
        const part = [];
        for (const [a, n] of [[1, 5], [14, 6], [28, 2]]) for (let i = 0; i < n; i++) part.push(u16(bytes, o + a + 2 * i));
        lfn.unshift(part);
        continue;
      }
      const base = ascii(bytes, o, 8).trimEnd(), ext = ascii(bytes, o + 8, 3).trimEnd();
      const short = ext ? `${base}.${ext}` : base;
      let name = short;
      if (lfn.length) {
        const chars = lfn.flat(); const end = chars.findIndex((c) => c === 0 || c === 0xffff);
        name = String.fromCharCode(...(end < 0 ? chars : chars.slice(0, end)));
      }
      lfn = [];
      if (attr & 0x08) continue;          // the volume label
      out.push({ name, short, attr, cluster: (u16(bytes, o + 20) << 16 | u16(bytes, o + 26)) >>> 0, size: u32(bytes, o + 28),
        time: u16(bytes, o + 22), date: u16(bytes, o + 24), dir: (attr & 0x10) !== 0 });
    }
    return out;
  }
  // the deleted entries of a directory (first byte 0xe5; the long-name entries left out): {tail: the short name's
  // other ten bytes as 'XXXXXXX.EXT' after the lost first letter, attr, cluster, size}
  deleted(dir = this.rootCluster) {
    const cluster = dir !== null && typeof dir === 'object' ? dir.cluster : dir ?? this.rootCluster;
    if (cluster === 0) throw new ValueError('FatVolume: deleted() of the FAT12/16 root is not read here');
    const out = [];
    for (const c of this.chain(cluster)) {
      const b = this.read(this.sectorOf(c), this.spc);
      for (let o = 0; o + 32 <= b.length; o += 32) {
        if (b[o] === 0) return out;
        if (b[o] !== 0xe5 || b[o + 11] === 0x0f) continue;
        const base = ascii(b, o + 1, 7).trimEnd(), ext = ascii(b, o + 8, 3).trimEnd();
        out.push({ tail: ext ? `${base}.${ext}` : base, attr: b[o + 11], cluster: (u16(b, o + 20) << 16 | u16(b, o + 26)) >>> 0, size: u32(b, o + 28) });
      }
    }
    return out;
  }
  // the entry at a path ('DCIM/100OMSYS/P1010001.JPG', '/' or '\' between the names, which holds neither; names compared
  // without case), or null. '.' and '..' are refused: a '..' that names the root holds cluster 0, not the root's
  find(path) {
    let cluster = this.rootCluster, entry = null;
    const parts = path.split(/[/\\]/).filter(Boolean);
    if (parts.some((p) => p === '.' || p === '..')) throw new ValueError(`'${path}': '.' and '..' are not taken in a path here`);
    for (let i = 0; i < parts.length; i++) {
      const want = fold(parts[i]);
      entry = this.list(cluster).find((e) => fold(e.name) === want || fold(e.short) === want) ?? null;
      if (!entry) return null;
      if (i < parts.length - 1 && !entry.dir) return null;
      cluster = entry.cluster;
    }
    return entry;
  }
  // The volume's consistency, as a list of problems (none: consistent), by the specification's rules (a writer that
  // breaks one is reported, not excused): every directory's and file's chain stays in the volume and ends in an
  // end-of-chain mark, a file's is as long as its size needs and a directory's at least one cluster, no cluster is
  // taken twice, the FAT marks no cluster in use that nothing takes (a lost cluster; bad ones 0x0ffffff7 aside), the
  // FAT's copies are the same (where the BPB has them all kept) and, on FAT32, FSInfo's free count (unless 0xffffffff,
  // unknown) is the FAT's
  check() {
    const problems = [], owner = new Map(), per = this.spc * 512, bad = this.type === 'FAT32' ? 0x0ffffff7 : this.type === 'FAT16' ? 0xfff7 : 0xff7;
    const walkChain = (what, c) => {
      const out = [];
      for (;;) {
        if (c < 2 || c > this.clusters + 1) { problems.push(`${what}: its chain reaches ${c === 0 ? 'a free entry' : `cluster ${c}`}, outside 2..${this.clusters + 1}`); break; }
        if (out.length > this.clusters) { problems.push(`${what}: its chain loops`); break; }
        if (owner.has(c)) problems.push(`cluster ${c} is ${owner.get(c)}'s and ${what}'s`);
        else owner.set(c, what);
        out.push(c);
        const n = this.next(c);
        if (this.eoc(n)) break;
        c = n;
      }
      return out;
    };
    const walk = (cluster, path) => {
      for (const e of this.list(cluster)) {
        if (e.name === '.' || e.name === '..') continue;
        const p = `${path}/${e.name}`;
        if (e.dir) {
          if (e.cluster === 0) { problems.push(`${p}: a directory without a cluster`); continue; }
          const before = problems.length;
          walkChain(p, e.cluster);
          if (problems.length === before) walk(e.cluster, p);
        } else {
          const need = Math.ceil(e.size / per), cs = e.cluster ? walkChain(p, e.cluster) : [];
          if (cs.length !== need) problems.push(`${p}: ${cs.length} clusters in its chain, ${need} for its ${e.size} bytes`);
        }
      }
    };
    if (this.type === 'FAT32') walkChain('the root directory', this.rootCluster);
    const rooted = !problems.length;         // (without the root's entries every cluster in use would read as lost)
    if (rooted) walk(this.rootCluster, '');
    const lost = [];
    let free = 0;
    this._scanFat((c, v) => { if (v === 0) free += 1; else if (v !== bad && !owner.has(c)) lost.push(c); });
    if (rooted && lost.length) problems.push(`${lost.length} cluster(s) in use in the FAT and taken by nothing (the first ${lost.slice(0, 8).join(', ')})`);
    const fatStart = this.start + this.reserved;
    for (let k = 1; this.mirrored && k < this.nfats; k++) {
      for (let s = 0; s < this.fatSize; s++) {
        const a = this.read(fatStart + s, 1), b = this.read(fatStart + k * this.fatSize + s, 1);
        if (a.some((v, i) => v !== b[i])) { problems.push(`FAT copy ${k + 1} differs from the first at its sector ${s}`); break; }
      }
    }
    const fsi = this.fsInfo();
    if (fsi && fsi.free !== 0xffffffff && fsi.free !== free) problems.push(`FSInfo's free count ${fsi.free}, the FAT's ${free}`);
    return problems;
  }
  // a file's bytes, by its entry
  data(entry) {
    if (entry.size === 0) return new Uint8Array(0);
    const out = new Uint8Array(entry.size), per = this.spc * 512;
    let o = 0;
    for (const c of this.chain(entry.cluster)) {
      if (o >= entry.size) break;
      const b = this.read(this.sectorOf(c), this.spc);
      out.set(b.subarray(0, Math.min(per, entry.size - o)), o);
      o += per;
    }
    if (o < entry.size) throw new ValueError(`FatVolume: ${entry.name}'s chain is ${o} bytes, its size ${entry.size}`);
    return out;
  }
}
