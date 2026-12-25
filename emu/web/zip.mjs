// A zip file of stored (not compressed) files, for the Card panel's Download all: the camera's files are JPEGs and
// films, which do not shrink. Pure; the format is PKWARE's APPNOTE.TXT (4.3.7 the local header, 4.3.12 the central
// directory, 4.3.16 its end), without its 64-bit records: at most 65535 files and 4 GiB in all, else a RangeError.
//   const z = new ZipWriter(); z.add(name, bytes, 'YYYY-MM-DD HH:MM:SS'); new Blob(z.end())
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
const u16 = (v) => [v & 0xff, v >>> 8 & 0xff], u32 = (v) => [...u16(v), ...u16(v >>> 16)];
// the date and time as DOS keeps them (from 1980, two seconds apart); a text of another form is 1980-01-01
function dosTime(text) {
  const [y, mo, d, h, mi, s] = (/^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)$/.exec(text ?? '')?.slice(1) ?? [1980, 1, 1, 0, 0, 0]).map(Number);
  return [...u16(h << 11 | mi << 5 | s >> 1), ...u16((y - 1980) << 9 | mo << 5 | d)];
}
export class ZipWriter {
  constructor() { this.parts = []; this.central = []; this.at = 0; this.files = 0; this.dir = 0; }
  add(name, bytes, time = null) {
    const n = new TextEncoder().encode(name);
    if (!n.length || n.length > 0xffff || name.split('/').some((p) => p === '' || p === '.' || p === '..')) throw new RangeError(`zip: ${JSON.stringify(name)} is no file name`);
    if (this.files >= 0xffff || this.at + bytes.length + 2 * n.length + 100 + this.dir > 0xffffffff) throw new RangeError('zip: more than 65535 files or 4 GiB');
    // version 2.0, the names UTF-8 (bit 11), stored
    const head = [...u16(20), ...u16(0x800), ...u16(0), ...dosTime(time), ...u32(crc32(bytes)), ...u32(bytes.length), ...u32(bytes.length), ...u16(n.length), ...u16(0)];
    this.central.push(Uint8Array.from([0x50, 0x4b, 1, 2, ...u16(20), ...head, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(this.at), ...n]));
    this.push(Uint8Array.from([0x50, 0x4b, 3, 4, ...head, ...n])); this.push(bytes);
    this.files += 1; this.dir += 46 + n.length;
  }
  push(b) { this.parts.push(b); this.at += b.length; }
  // the file's parts, in order
  end() {
    const start = this.at;
    for (const c of this.central) this.push(c);
    this.push(Uint8Array.from([0x50, 0x4b, 5, 6, ...u16(0), ...u16(0), ...u16(this.files), ...u16(this.files), ...u32(this.at - start), ...u32(start), ...u16(0)]));
    return this.parts;
  }
}
