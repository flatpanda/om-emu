// The resource tables from the NAND (src/fw/nand.mjs; src/lab/resnand.mjs H-RESINIT, S-RESNAND; docs/hle-gaps/4.5.md 4.5):
//   resnandUnits    without firmware: the NAND view of a container (each block at its head's load address as head +
//                   descrambled body + tail; reads across the head, an unaligned body tail and the tail; a range
//                   outside every block or across two answered null; overlapping blocks refused), the resource body
//                   from the lab's copy (withBody; past it refused), the index rules (nandIndex: the head's version,
//                   the entries up to an empty or erased one), the extract a browser keeps (the heads and tails, the
//                   index areas, a sub-block's index, the small records; a large record refused, but for one keep names
//                   by its sub-block and entry in the large-data block and all of the images block's; its bytes and
//                   back; an older extract's name and digest not taken),
//                   the sound area builder in the TG-7's format with synthesized (lab-made) WAVE files read back by the
//                   firmware's index rules (the OE head at 0x4e420000 with the area's length and flags 0x0103, entry 0
//                   at +1024, 512-aligned entries padded with zeros, the container's checksum, each WAVE's format) and
//                   its refusals, and S-RESNAND's layer on a stub session (the sound area erased, the host's image,
//                   writes and erases kept inside the guard window and refused past it, reads past the window or the
//                   image served erased up to the RAM log and passed down from there, an access across the area's
//                   bounds refused, a container read served, anything else passed down)
//   resnandSession  (firmware: E143, E146, E147, E134, E139, E144, E148) play sessions with env.nand (the provisioned extract): the loader's
//                   tables as src/fw/facts.mjs resTables reads them (E143's the constants resnand.mjs keeps),
//                   H-RESINIT's table pointers and the resource API's answers natively (E143: res_size(0, 0) =
//                   0xe2800, res_size(3, 0) = 0x2800, res_size(0x8000, 0) = 0x167fc00, res_version 0x01000000; E146's
//                   and E147's in BODY); the lens data lookup's record of type 0x8002 read, not 0 bytes at 0; the
//                   erased sound area's res_size(2, 0) = 0xffffffff, version 0xffff0000, USTART_L's sound 0 load taking its error path once, its one
//                   0x1f000003 log, and a later load answered from the descriptor it left without a log); the
//                   provisioned extract the one labNand makes from the .BIN with every record of the images block, and
//                   the whole container giving the same session; with a lab-made sound area (env.soundArea) res_size(2, i), USTART_L's sound 0 load at
//                   0xa4000000, res_read(2, 1)'s descriptor {0xa4000000, size + 1024} with the WAVE at the pointer,
//                   and the firmware's own type-2 write (0x501a98c8: an erase and two writes inside the guard window)
//                   read back by res_read; an area larger than the guard window (a 2 s sound 1) read by res_read past
//                   the image's end, erased there
//   node emu/test/test_resnand.mjs [--session]
import { walk, sum32, PERM } from '../src/fw/olyfw.mjs';
import * as N from '../src/fw/nand.mjs';
import { ResNand, ResNandError, SPRITE_SUB } from '../src/lab/resnand.mjs';
import { MODELS, nandPath } from '../src/fw/models.mjs';
import { checkNand } from '../src/fw/labfw.mjs';

const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const throwsAs = (fn, cls, re = null) => { try { fn(); return false; } catch (e) { return e instanceof cls && (!re || re.test(e.message)); } };
const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');

// a stored OE block: head, the body scrambled per aligned 16 bytes (flags != 0), tail with the checksum
function stored(flags, body, load, ver = 0x0100) {
  const head = (cks) => {
    const h = new Uint8Array(32), dv = new DataView(h.buffer);
    h[0] = 0x4F; h[1] = 0x45; h[2] = 0x14; h[3] = 0x30;
    dv.setUint32(8, load, true); dv.setUint32(12, body.length, true); dv.setUint16(16, ver, true); dv.setUint16(20, flags, true); dv.setUint32(28, cks, true);
    return h;
  };
  const out = new Uint8Array(64 + body.length), s = out.subarray(32, 32 + body.length), n = body.length - (body.length % 16);
  if (flags) { for (let g = 0; g < n; g += 16) for (let k = 0; k < 16; k++) s[g + PERM[k]] = body[g + k] ^ 0xff; s.set(body.subarray(n), n); } else s.set(body);
  out.set(head(0), 0);
  out.set(head((-(sum32(head(0)) * 2 + sum32(body))) >>> 0), 32 + body.length);
  return out;
}
const cat = (...parts) => { const o = new Uint8Array(parts.reduce((t, p) => t + p.length, 0)); let k = 0; for (const p of parts) { o.set(p, k); k += p.length; } return o; };
let seed = 7;
const noise = (n) => Uint8Array.from({ length: n }, () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed >>> 24; });
// an index area: a head (load, length), entries [address, size], then fill to length
function indexed(load, entries, length, records) {
  const b = new Uint8Array(length - 64), dv = new DataView(b.buffer);
  entries.forEach(([a, z], i) => { dv.setUint32(16 * i, a, true); dv.setUint32(16 * i + 4, z, true); });
  for (const [a, bytes] of records) b.set(bytes, a - load - 32);
  return b;
}
// a lab-made tone: frames of a sine at hz, stereo PCM16
const tone = (hz, ms, rate = 48000) => {
  const n = Math.round(rate * ms / 1000), s = new Int16Array(2 * n);
  for (let i = 0; i < n; i++) s[2 * i] = s[2 * i + 1] = Math.round(8000 * Math.sin(2 * Math.PI * hz * i / rate));
  return N.pcmWav(s, { rate, channels: 2 });
};

export async function resnandUnits() {
  const bad = [];
  let checks = 0;
  const ok = (c, what) => { checks++; if (!c) bad.push(what); };
  // a container: code (outside the NAND window), a scrambled block with an unaligned body (1000 bytes), a plain one
  const A = 0x41000000, B = 0x42000000;
  const bodyA = noise(1000), bodyB = noise(512);
  const bin = cat(stored(0x0100, noise(64), 0x50000000), stored(0x0106, bodyA, A), stored(0, bodyB, B));
  const read = (off, len) => bin.slice(off, off + len);
  const { blocks } = await walk(read, bin.length);
  const src = N.nandSource(read, blocks);
  ok(src.areas.length === 2 && src.areas[0].load === A && src.areas[0].size === 1064 && src.areas[1].load === B, `the areas in the NAND window: ${JSON.stringify(src.areas)}`);
  const offA = 64 + 64;
  ok(same(src.read(A, 32), bin.subarray(offA, offA + 32)), 'a block\'s head at its load address, as stored');
  ok(same(src.read(A + 32, 1000), bodyA), 'its body descrambled');
  ok(same(src.read(A + 32 + 990, 10), bodyA.subarray(990)), 'an unaligned tail of the body as stored (unscrambled)');
  ok(same(src.read(A + 20, 40), cat(bin.subarray(offA + 20, offA + 32), bodyA.subarray(0, 28))) && same(src.read(A + 32 + 7, 13), bodyA.subarray(7, 20)), 'reads across the head and the body, and inside a scramble group');
  ok(same(src.read(A + 1000, 64), cat(bodyA.subarray(968), bin.subarray(offA + 1032, offA + 1064))), 'a read across the body\'s end into the tail');
  ok(same(src.read(B + 32, 512), bodyB), 'a plain block (flags 0) as stored');
  ok(src.read(A + 1060, 8) === null && src.read(0x50000000, 4) === null && src.read(A - 4, 8) === null, 'a range past a block, outside the window or across a load address: null');
  ok(throwsAs(() => N.nandAreas([{ typ: 'OE', load: A, len: 100, off: 0, flags: 1 }, { typ: 'OE', load: A + 100, len: 100, off: 0, flags: 1 }]), N.NandError, /overlap/), 'overlapping blocks are refused');
  // the resource body from the lab's own copy (a prefix of it), the head and tail from the container
  const copy = bodyA.slice(0, 600).fill(0x11, 0, 4), wb = N.withBody(src, A, copy);
  ok(same(wb.read(A, 40), cat(bin.subarray(offA, offA + 32), copy.subarray(0, 8))) && same(wb.read(A + 32 + 590, 10), copy.subarray(590)), 'withBody: the body from the lab\'s copy, the head from the container');
  ok(throwsAs(() => wb.read(A + 32 + 590, 20), N.NandError, /past the 600 bytes/) && same(wb.read(B + 32, 4), bodyB.subarray(0, 4)), 'withBody: a read past the copy refused; another block untouched');
  ok(throwsAs(() => N.withBody(src, A + 1, copy), N.NandError), 'withBody: a load no block has is refused');
  // the index rules
  const ix = N.nandIndex(cat(src.read(A, 32), new Uint8Array([0, 4, 0, 0x41, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), new Uint8Array(16).fill(0xff), new Uint8Array([1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])));
  ok(ix.typ === 'OE' && ix.load === A && ix.version === 0x01000000 && ix.flags === 0x0106 && ix.entries.length === 1 && ix.entries[0].address === 0x41000400 && ix.entries[0].size === 0x200,
    `nandIndex: the head's load and version << 16 (res_version), the entries up to an erased one: ${JSON.stringify(ix)}`);
  // the extract: a block whose index names a sub-block (an OE head of its own), a small record and a big one
  const L = 0x45000000, size = 0x40000, sub = L + 0x400, rec = L + 0x10000, big = L + 0x20000;
  const subBody = indexed(sub, [[sub + 0x400, 0x100], [sub + 0x500, 0x20000]], 0x8000, [[sub + 0x400, noise(0x100)]]);
  const subBlock = stored(0, subBody, sub).subarray(0, 0x8000 - 32);                // its head, index and data, no tail
  const top = indexed(L, [[sub, 0x8000], [rec, 0x300], [big, 0x18000]], size, [[sub, subBlock], [rec, noise(0x300)], [big, noise(0x18000)]]);
  const bin2 = stored(0x0106, top, L), read2 = (off, len) => bin2.slice(off, off + len), src2 = N.nandSource(read2, (await walk(read2, bin2.length)).blocks);
  ok(same(src2.read(sub, 4), [0x4F, 0x45, 0x14, 0x30]), 'the sub-block\'s OE head at its own address');
  return (async () => {
    const x = await N.nandExtract(src2.areas, src2.read);
    const back = N.extractSource(N.decodeExtract(N.encodeExtract(x)));
    const kept = (a, n) => { try { return same(back.read(a, n), src2.read(a, n)); } catch { return false; } };
    ok(kept(L, 0x400) && kept(L + size - 32, 32), 'the extract: the head with the index area (up to entry 0\'s data) and the tail');
    ok(kept(sub, 0x400) && kept(sub + 0x400, 0x100) && kept(rec, 0x300), 'the extract: a sub-block\'s index area and its small record, the top index\'s small record');
    ok(throwsAs(() => back.read(big, 16), N.NandError, /not in this host's extract/) && throwsAs(() => back.read(sub + 0x500, 16), N.NandError), `the extract: a record above ${N.RECORD_MAX} bytes is not kept, its read refused`);
    ok(back.read(0x50000000, 4) === null && x.spans.every(([a, b], i) => i === 0 || a >= x.spans[i - 1][0] + x.spans[i - 1][1].length), 'the extract: outside its areas null; its spans in order, not overlapping');
    // a large record kept by its place in the large-data block's index (KEPT_RESOURCES: sub-block 0, entry 0), not by
    // its size or address; control: the same block under other flags keeps none
    const sub3 = L + 0x400, r0 = sub3 + 0x400, r1 = r0 + 0x11000, body3 = indexed(sub3, [[r0, 0x11000], [r1, 0x12000]], 0x30000, [[r0, noise(0x11000)], [r1, noise(0x12000)]]);
    const top3 = indexed(L, [[sub3, 0x30000]], size, [[sub3, stored(0, body3, sub3).subarray(0, 0x30000 - 32)]]);
    for (const [flags, want] of [[0x0106, [true, false]], [0x0101, [false, false]]]) {
      const bin3 = stored(flags, top3, L), read3 = (off, len) => bin3.slice(off, off + len), src3 = N.nandSource(read3, (await walk(read3, bin3.length)).blocks);
      const x3 = N.extractSource(N.decodeExtract(N.encodeExtract(await N.nandExtract(src3.areas, src3.read))));
      const has = [[r0, 0x11000], [r1, 0x12000]].map(([a, n]) => { try { return same(x3.read(a, n), src3.read(a, n)); } catch (e) { if (!(e instanceof N.NandError)) throw e; return false; } });
      ok(same(has, want), `the extract of a block of flags 0x${flags.toString(16)}: its sub-block 0's large records 0 and 1 kept: ${has}, want ${want}`);
    }
    // the images block (IMAGES_FLAGS): the same top index keeps its large record too; the control is src2 above, the
    // same block under the large-data block's flags
    {
      const binI = stored(N.IMAGES_FLAGS, top, L), readI = (off, len) => binI.slice(off, off + len), srcI = N.nandSource(readI, (await walk(readI, binI.length)).blocks);
      const xI = N.extractSource(N.decodeExtract(N.encodeExtract(await N.nandExtract(srcI.areas, srcI.read))));
      ok(same(xI.read(big, 0x18000), srcI.read(big, 0x18000)) && same(xI.read(rec, 0x300), srcI.read(rec, 0x300)), `the extract of the images block (flags 0x${N.IMAGES_FLAGS.toString(16)}): its record above ${N.RECORD_MAX} bytes kept`);
    }
    // a read over two spans that join (the index area and the first small record right after it) answered as one; one
    // that runs on into what is not kept refused
    ok(kept(sub, 0x500) && x.spans.some(([a]) => a === sub + 0x400) && throwsAs(() => back.read(sub, 0x501), N.NandError, /not in this host's extract/), 'the extract: a read over two adjoining spans served, one past them refused');
    // the main code block in the NAND's window (CODE_FLAGS; E134, E139, E144, E148): no index, so its head and tail only
    {
      const binC = stored(N.CODE_FLAGS, noise(0x800), L), readC = (off, len) => binC.slice(off, off + len), srcC = N.nandSource(readC, (await walk(readC, binC.length)).blocks);
      const xC = await N.nandExtract(srcC.areas, srcC.read);
      ok(xC.spans.length === 2 && xC.spans.every(([, b]) => b.length === 32), `the extract of the code block (flags 0x${N.CODE_FLAGS.toString(16)}): its head and tail only: ${xC.spans.map(([a, b]) => `${h8(a)}+${b.length}`)}`);
    }
    const xs = await N.nandExtract(src2.areas, src2.read, { skip: [L] });
    ok(xs.spans.length === 2 && xs.spans.every(([, b]) => b.length === 32), 'the extract of a skipped block: its head and tail only');
    ok(throwsAs(() => N.decodeExtract(new Uint8Array(12)), N.NandError, /not a NAND extract/), 'the extract: other bytes refused');
    // an extract made before it kept the images: the file has another name (nandPath), so it counts as missing and is made
    // again, and its digest is refused by name (E143's of 2026-12-23, .nand2.bin)
    const paths = Object.values(MODELS).filter((m) => m.res_nand).map(nandPath);
    ok(paths.length === 7 && paths.every((p) => p.endsWith('.BIN.nand5.bin')), `the extracts' names: ${paths}`);
    ok(throwsAs(() => checkNand('d1bb5199e8621fc3dcbfd8393519393f75c4f7cbd723e7a493c9858d5cda6fa5'), Error, /the NAND extract is not/), 'an older extract\'s digest is refused');
    ok(throwsAs(() => checkNand('68729adf'.padEnd(64, '0')), Error, /the NAND extract is not/), 'the extract without the setting names (.nand4.bin) is refused too');
    // the setting names' sub-index from the image's own type map (subIndexOf): res_size's load of it, a map of 15
    // bytes; refused with no load in the function or two, with 0xff in the map and for a type the map does not have
    {
      const base = 0x60021020, rom = new Uint8Array(0x400), size = 0x50000100;
      const load = [0xaa, 15, 0xc2, 0x18, 0x1c, 0xf1, 0xe0, 0xfc, 0xd0, 0x20, 0x12, 0x02, 0x60, 0xf0, 0x40];
      rom.set(load, 0x15f);                                                          // the map at base + 0x200
      rom.set([0, 1, 0xff, 2, 0xff, 5, 6, 0xff, 0xff, 3, 4, 9, 7, 0xff, 0xff], 0x200);
      const k = N.keptResources(rom, base, size);
      ok(N.subIndexOf(rom, base, size, 0x8006) === 5 && k.length === N.KEPT_RESOURCES.length + 1 && JSON.stringify(k.at(-1)) === JSON.stringify({ type: 0x800d, id: 0, sub: 7 }), `keptResources: the setting names at the map's sub-index: ${JSON.stringify(k.at(-1))}`);
      ok(throwsAs(() => N.subIndexOf(rom, base, size, 0x8003), N.NandError, /names no sub-index/) && throwsAs(() => N.subIndexOf(rom, base, size, 0x8010), N.NandError, /0x8001/) &&
        throwsAs(() => N.keptResources(rom, base, size + 0x60), N.NandError, /: 0 loads/), 'subIndexOf: 0xff in the map, a type past it, no load of the map there: refused');
      ok(JSON.stringify(N.keptResources(rom, base, size, false)) === JSON.stringify([N.KEPT_RESOURCES[0], k.at(-1)]), 'keptResources without the sprites: the grain and the names');
      const two = rom.slice(); two.set(load, 0x180);
      ok(throwsAs(() => N.subIndexOf(two, base, size, 0x8006), N.NandError, /: 2 loads/), 'subIndexOf: two loads: refused');
    }
    soundUnits(ok);
    resnandLayer(ok);
    return { checks, bad };
  })();
}

function soundUnits(ok) {
  const LOAD = 0x4E420000;
  const w0 = tone(2000, 90), w1 = tone(1000, 350), w2 = tone(500, 20);
  const img = N.soundArea([{ id: 1, wav: w1 }, { id: 0, wav: w0 }, { id: 2, wav: w2 }]);
  const dv = new DataView(img.buffer);
  ok(img[0] === 0x4F && img[1] === 0x45 && dv.getUint32(8, true) === LOAD && dv.getUint32(12, true) === img.length - 64 && dv.getUint16(20, true) === 0x0103 && dv.getUint16(16, true) === 0x0100,
    `soundArea: the OE head (load 0x4e420000, the body's length, flags 0x0103, version 0x0100): ${[...img.subarray(0, 24)]}`);
  ok(sum32(img) === 0 && img.length % 512 === 0, `soundArea: the container's checksum over head, body and tail is 0, the image 512-aligned (${img.length} bytes)`);
  const p = N.parseSoundArea(img);
  const want = [w0, w1, w2];
  ok(p.sounds.length === 3 && p.sounds[0].address === LOAD + 1024 && p.sounds.every((s, i) => s.address % 512 === 0 && s.size % 512 === 0 && s.size >= want[i].length && (i === 0 || s.address === p.sounds[i - 1].address + p.sounds[i - 1].size)),
    `soundArea: entry 0 at load + 1024, each entry 512-aligned and padded, in id order: ${JSON.stringify(p.sounds.map(({ address, size }) => [h8(address), size]))}`);
  ok(p.sounds.every((s, i) => same(s.bytes.subarray(0, want[i].length), want[i]) && s.bytes.subarray(want[i].length).every((b) => b === 0)), 'soundArea: each entry\'s bytes the WAVE file, then zeros');
  ok(p.sounds.every((s) => s.wav.format === 1 && s.wav.channels === 2 && s.wav.rate === 48000 && s.wav.bits === 16) && p.sounds[1].wav.data.length === 4 * 16800, `the WAVE files read back: PCM, 2 channels, 48 kHz, 16 bits: ${JSON.stringify(p.sounds.map((s) => s.wav))}`);
  ok(p.version === 0x01000000 && p.entries.length === 3 && N.nandIndex(img.subarray(0, 1024)).entries.length === 3, 'the index read as res_version and res_size read it: version 0x0100 << 16, three entries, the fourth empty');
  ok(N.parseSoundArea(N.soundArea([{ id: 0, wav: w0 }], { length: 0x40000 })).len === 0x40000 - 64, 'soundArea: a given length (the guard window\'s 256 KiB)');
  ok(throwsAs(() => N.soundArea([{ id: 1, wav: w0 }]), N.NandError, /ids/) && throwsAs(() => N.soundArea([{ id: 0, wav: w0 }, { id: 0, wav: w1 }]), N.NandError, /ids/), 'soundArea: ids not 0..n-1 refused');
  ok(throwsAs(() => N.soundArea([]), N.NandError) && throwsAs(() => N.soundArea(Array.from({ length: 63 }, (_, id) => ({ id, wav: w2 }))), N.NandError, /1 to 62/), 'soundArea: no sounds, or more than the 62 entries of the 1024-byte index, refused');
  ok(throwsAs(() => N.soundArea([{ id: 0, wav: new Uint8Array(64) }]), N.NandError, /RIFF/) && throwsAs(() => N.soundArea([{ id: 0, wav: w0 }], { length: 1024 }), N.NandError, /need/), 'soundArea: a file that is not WAVE, or a length too small, refused');
  ok(throwsAs(() => N.parseSoundArea(img, LOAD + 0x1000), N.NandError, /head/), 'parseSoundArea: a head at another load address refused');
}

// S-RESNAND's layer on a stub session: memory a Map, the hook's finish recorded
function resnandLayer(ok) {
  const info = MODELS.E143.res_nand, mem = new Map(), log = [];
  const sim = { write: (a, b) => { for (let i = 0; i < b.length; i++) mem.set(a + i, b[i]); }, read: (a, n) => Uint8Array.from({ length: n }, (_, i) => mem.get(a + i) ?? 0) };
  const nand = { areas: [{ load: 0x41000000, size: 0x100, len: 0xc0, off: 0, flags: 0, ver: 0x100 }], read: (a, n) => (a >= 0x41000000 && a + n <= 0x41000100 ? new Uint8Array(n).fill(0x5a) : null) };
  const mk = (image = null) => new ResNand({ lab: { sim }, env: {} }, info, nand, image);
  const h = { finish: (r, out) => log.push(['finish', out.d0]) };
  const prev = () => log.push(['prev']);
  const acc = (r, op, at, n, mem0 = 0xA0000000) => r._nand(h, { a0: mem0, a1: at, d0: n, d1: op, mdr: 0x60000000 }, prev);
  let r = mk();
  const { read: R, write: W } = r.f, E = info.erase, S = info.sound.load;     // the running body's operations
  acc(r, R, S, 1024);
  ok(sim.read(0xA0000000, 1024).every((b) => b === 0xff) && log.at(-1)[0] === 'finish', 'S-RESNAND: the sound area reads erased');
  sim.write(0xA1000000, Uint8Array.of(1, 2, 3, 4));
  acc(r, W, S + 0x400, 4, 0xA1000000);
  acc(r, R, S + 0x3fe, 8);
  ok(same(sim.read(0xA0000000, 8), [0xff, 0xff, 1, 2, 3, 4, 0xff, 0xff]) && r.writes === 1, 'S-RESNAND: a write inside the guard window kept for the session');
  acc(r, E, S + 0x400, 2);
  acc(r, R, S + 0x400, 4);
  ok(same(sim.read(0xA0000000, 4), [0xff, 0xff, 3, 4]) && r.erases === 1, 'S-RESNAND: an erase inside the window reads erased again');
  ok(throwsAs(() => acc(r, 0x10400, S, 4), ResNandError), 'S-RESNAND: another operation in the area refused');
  let n1 = log.length;
  acc(r, R, info.sound.guard[1] - 4, 8);
  ok(sim.read(0xA0000000, 8).every((b) => b === 0xff) && log.at(-1)[0] === 'finish', 'S-RESNAND: without an image, a read across the guard window\'s end reads erased');
  ok(throwsAs(() => acc(r, W, info.sound.guard[1], 4), ResNandError, /writes and erases inside/), 'S-RESNAND: a write past the guard window refused');
  acc(r, R, info.sound.end, 4);
  ok(JSON.stringify(log.slice(n1 + 1)) === JSON.stringify([['prev']]), `S-RESNAND: a read at the RAM log's address passed down: ${JSON.stringify(log.slice(n1))}`);
  n1 = log.length;
  ok(throwsAs(() => acc(r, R, info.sound.end - 4, 8), ResNandError, /crosses/) && throwsAs(() => acc(r, R, S - 4, 8), ResNandError, /crosses/) &&
    throwsAs(() => acc(r, W, S - 512, 1024), ResNandError, /crosses/) && log.length === n1, 'S-RESNAND: an access across the area\'s start or the RAM log\'s address refused, not passed down');
  const img = N.soundArea([{ id: 0, wav: tone(1000, 2000) }]);
  r = mk(img);
  acc(r, R, S, 64);
  const tail = img.length - 32;
  acc(r, R, S + tail, 32, 0xA2000000);
  ok(same(sim.read(0xA0000000, 64), img.subarray(0, 64)) && same(sim.read(0xA2000000, 32), img.subarray(tail)) && img.length > 0x40000,
    `S-RESNAND: the host's image served (${img.length} bytes, past the guard window too)`);
  ok(throwsAs(() => acc(r, W, info.sound.guard[1], 4), ResNandError, /writes and erases inside/), 'S-RESNAND: a write into the image past the guard window refused');
  n1 = log.length;
  acc(r, R, S + tail, 1056);
  ok(log.at(-1)[0] === 'finish' && same(sim.read(0xA0000000, 32), img.subarray(tail)) && sim.read(0xA0000000 + 32, 1024).every((b) => b === 0xff),
    'S-RESNAND: a read across the image\'s end (the last entry\'s size + 1024 bytes, as res_read of type 2 reads) served, erased past it');
  ok(throwsAs(() => mk(new Uint8Array(info.sound.end - S + 1)), ResNandError, /RAM log/), 'S-RESNAND: an image past the RAM log refused');
  const n0 = log.length;
  acc(r, R, 0x41000010, 16);
  acc(r, R, 0x41000100, 16);
  acc(r, W, 0x41000010, 16);
  ok(sim.read(0xA0000000, 16).every((b) => b === 0x5a) && JSON.stringify(log.slice(n0)) === JSON.stringify([['finish', 0], ['prev'], ['prev']]), `S-RESNAND: a container read served, a read outside it and a write passed down: ${JSON.stringify(log.slice(n0))}`);
  // the older bodies' two reads (4.7.69): the type 17's of no bytes, and the type 18's 1024 bytes by the resource
  // reader's operation 0x101, erased, or the file system's bytes where it lies in that area. The file system's own
  // operation, a write, a read past them, and either on a body without them go down
  r = mk();
  const U = 0x40600000, down = (...a) => { const k = log.length; acc(r, ...a); return log[k][0] === 'prev'; };
  r.f = { ...r.f, read: 0x102, write: 0, area: [U + 0x100000, 0x1000] }; r.read_ops = [0x100, 0x101, 0x102];
  ok(down(0x101, U, 1024) && down(0x101, 0x45a40000, 0), 'S-RESNAND: a body without the types 17 and 18: their reads passed down');
  r.layout = { none: { nand: 0x45a40000 }, user: { nand: U, len: 1024 } };
  sim.write(0xA0000000, new Uint8Array(1024));
  ok(!down(0x101, 0x45a40000, 0) && !down(0x101, U, 1024) && sim.read(0xA0000000, 1024).every((b) => b === 0xff), 'S-RESNAND: the type 17\'s read of no bytes answered, the type 18\'s area erased');
  ok(down(0x102, U, 1024) && down(0, U, 1024) && down(0x101, U, 1028) && down(0x101, U + 1024, 4), 'S-RESNAND: the file system\'s operation, a write and a read past the 1024 bytes passed down');
  r.layout.user.nand = U + 0x100000; r.s.storage = { nand: Uint8Array.from({ length: 0x1000 }, (_, i) => i & 0x7f) };
  ok(!down(0x101, U + 0x100000, 1024) && same(sim.read(0xA0000000, 1024), r.s.storage.nand.subarray(0, 1024)), 'S-RESNAND: the type 18\'s area in the file system\'s: its bytes');
}

// per body: res_version (E143 0x501a971e; E146's 0x501ae4e3 and E147's 0x501b64d7 the same instructions, D), the
// type-2 write (E143 0x501a98c8; E146 0x501ae68d, E147 0x501b6681, the same entry, D); what the tables answer for
// res_size(0, 0), (0, 37), (3, 0), (0x8000, 0), (0x8002, 0) and res_version(0, 1, 3, 0x8000) (X: the heads' versions,
// E147's images block's 0x1000), and the lens data lookup's read of S-LENSMCU's lens record [NAND address, bytes] (X:
// the same record on the three); names: the setting names' reader (D, the same instructions); images: the images
// block's records above RECORD_MAX (X); records: its records, 611 where not given; sub: the names' sub-index; items: how
// many sprites (type 0x8006) the body has; mapAt: where in res_size the type map's address is (D). user: the type 18's
// area on the four older bodies (docs/hle-gaps/4.7.md 4.7.69), and what its 1024 bytes are there
const BODY = {
  E143: { version: 0x501A971E, write: 0x501A98C8, sizes: [0xE2800, 0x1D7400, 0x2800, 0x167FC00, 0x800], versions: [0x01000000, 0x01000000, 0x01000000, 0x01000000], lens: [0x4709DE00, 13824], names: 0x503F8C56, images: 7, sub: 8, items: 1 },
  E146: { version: 0x501AE4E3, write: 0x501AE68D, sizes: [0xE7000, 0x1DD600, 0x2800, 0x167FC00, 0x800], versions: [0x01000000, 0x01000000, 0x01000000, 0x01000000], lens: [0x4709DE00, 13824], names: 0x503F4E1D, images: 4, sub: 7, items: 2 },
  E147: { version: 0x501B64D7, write: 0x501B6681, sizes: [0x11AE00, 0x193A00, 0x2800, 0x167FC00, 0x800], versions: [0x01000000, 0x01000000, 0x10000000, 0x01000000], lens: [0x4709DE00, 13824], names: 0x50402BC9, images: 7, sub: 7, items: 15 },
  E134: { version: 0x50151D64, sizes: [0x5B8400, 0x5D400, 0x4600, 0xEFFC00, 0x800], versions: [0x01000000, 0x01000000, 0x10000000, 0x01000000], lens: null, names: 0x502F4854, images: 3, records: 606, sub: 8, items: 1, mapAt: 0xA7, user: 0x40620000 },
  E139: { version: 0x501594B2, sizes: [0xC9E00, 0x5C800, 0x2600, 0xEFFC00, 0x800], versions: [0x01000000, 0x01000000, 0x10000000, 0x01000000], lens: null, names: 0x502D834C, images: 3, records: 606, sub: 8, items: 1, mapAt: 0x80, user: 0x40660000 },
  E144: { version: 0x501580B4, sizes: [0xD7C00, 0x16E400, 0x2600, 0xEFFC00, 0x800], versions: [0x01000000, 0x01000000, 0x10000000, 0x01000000], lens: [0x43EFDE00, 13824], names: 0x502DACD6, images: 14, records: 664, sub: 8, items: 3, mapAt: 0x80, user: 0x40600000 },
  E148: { version: 0x50158998, sizes: [0xBAC00, 0x107C00, 0x1A00, 0xAFFC00, 0x800], versions: [0x01000000, 0x01000000, 0x01000000, 0x01000000], lens: [0x4399DE00, 13824], names: 0x502DE5E0, images: 49, records: 711, sub: 8, items: 3, mapAt: 0x80, user: 0x40600000 },
};
export async function resnandSession() {
  const bad = [];
  let checks = 0;
  const ok = (c, what) => { checks++; if (!c) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL_INFO } = await import('../src/fw/model.mjs');
  const { TABLES, SUB_TABLES, SUB_COUNT, SOUND_DESCRIPTOR, SOUND_LAST, layoutTables } = await import('../src/lab/resnand.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!MODEL_INFO.res_nand || !BODY[MODEL]) return { checks: 1, bad: [`the session tests run on a body with MODELS res_nand and a BODY row (${Object.keys(BODY)})`] };
  const info = MODEL_INFO.res_nand, body = BODY[MODEL];
  // --audio off: the sound area erased or the test's image (S-SOUNDRES's lab-made one, with the audio hardware, is
  // test_audio.mjs afBeepSession's)
  const open = (extra) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, audio: 'off' },
      { rom: loadImage(), resBlock: loadBlock(), createHash, wallClock: () => performance.now() / 1000, ...extra });
    pl.open_session();
    return pl;
  };
  const api = (lab) => ({
    size: (t, i) => lab.call(info.size, { d0: t, d1: i }, null, null, 20000).d0 >>> 0,
    version: (t) => lab.call(body.version, { d0: t }, null, null, 2000).d0 >>> 0,
    read: (t, i, n) => { const st = new Uint8Array(4); new DataView(st.buffer).setUint32(0, n, true); lab.call(info.read, { d0: t, d1: i, a0: info.slot, a1: 0 }, st, null, 2000000); return [lab.sim.u32(SOUND_DESCRIPTOR), lab.sim.u32(SOUND_DESCRIPTOR + 4)]; },
  });
  // the NAND extract provisioning keeps in unpacked/<code>
  let pl = open({ nand: loadNand() });
  let s = pl.session, lab = s.lab;
  const LAY = s.resnand.layout, L = layoutTables(LAY), TAB = L.tables;
  const tables = (lab) => [...Object.values(TAB).flat(), ...Array.from({ length: L.count }, (_, i) => L.sub[1] + 4 * i)].map((a) => lab.sim.u32(a));
  // the rule's tables: E143's the constants (D); E146's and E147's eleven sub-indexes (D, their loaders)
  ok(MODEL === 'E143' ? JSON.stringify([TAB, L.sub, L.count]) === JSON.stringify([TABLES, SUB_TABLES, SUB_COUNT]) : L.count === 11,
    `resTables at the loader ${h8(info.loader)}: ${JSON.stringify(TAB)}, sub-tables ${h8(L.sub[1])} x ${L.count}`);
  const used = pl.stand_ins_in_use(), bring = s.steps.find((x) => x.resnand)?.resnand;
  ok(used.includes('H-RESINIT') && used.includes('S-RESNAND'), `the stand-ins in use name H-RESINIT and S-RESNAND: ${used.filter((x) => /RES/.test(x))}`);
  // the pointers the loader set: each table 32 bytes past its buffer (D); E143's (X, round 1: 0xa32db180 = 0xa3220830
  // ...)
  ok(Object.values(TAB).every(([b, t]) => lab.sim.u32(b) !== 0 && lab.sim.u32(t) === lab.sim.u32(b) + 32) &&
    (MODEL !== 'E143' || (lab.sim.u32(0xA32DB17C) === 0xA3220810 && lab.sim.u32(0xA32DB180) === 0xA3220830 && lab.sim.u32(0xA32DB19C) === 0xA3220C40 && lab.sim.u32(0xA32DB1BC) === 0xA3223C50 && lab.sim.u32(0xA32DB32C) === 0xA32299C0)),
    `H-RESINIT's tables: ${JSON.stringify(bring?.tables)}`);
  const reads = (bring?.log ?? []).filter(([k]) => k === 'nand' || k === 'sound'), nLoader = 4 + L.count;
  ok(reads.length >= nLoader && reads[0][1].startsWith(`read 1024 bytes at ${h8(info.sound.load)}`) && reads[0][0] === 'sound' && reads.slice(1, nLoader).every(([k]) => k === 'nand') &&
    reads.some(([, t]) => t.startsWith(`read 2048 bytes at ${h8(LAY.resource.nand)}`)) && reads.some(([, t]) => t.startsWith(`read 1024 bytes at ${h8(LAY.large.nand)}`)) &&
    (MODEL !== 'E143' || (LAY.resource.nand === 0x41EC0000 && LAY.large.nand === 0x458C0000)),
    `the loader's ${nLoader} reads served, the sound index first, the rest from the extract: ${reads.length} (${reads.slice(0, 3).map(([, t]) => t.split(' from')[0])})`);
  // the older bodies' two more reads: the type 17's of no bytes, and the type 18's area, which no update carries: read
  // erased (on E139 as the file system's area), so the loader puts the ROM's default at its buffer: it tests the seven
  // bytes at +1017 against the default's own (D), LENSDAT (X)
  const extra = (bring?.log ?? []).filter(([k]) => k === 'none' || k === 'user').map(([k, t]) => `${k} ${t.split(' from')[0]}`), ub = LAY.user && lab.sim.u32(LAY.user.buffer);
  ok(JSON.stringify(extra) === JSON.stringify(body.user ? [`none read 0 bytes at ${h8(LAY.none.nand)}`, `user read 1024 bytes at ${h8(body.user)}`] : []) && !!body.user === !!LAY.user, `the reads past E143's: ${extra}`);
  if (ub) ok(String.fromCharCode(...lab.sim.read(ub + 1017, 7)) === 'LENSDAT' && !same(s.resnand.user_bytes(body.user, 1024), lab.sim.read(ub, 1024)), `the type 18's buffer ${h8(ub)}: the ROM's default, not the area's bytes: ${lab.sim.read(ub + 1017, 7)}`);
  const A = api(lab);
  const sz = [[0, 0], [0, 37], [3, 0], [0x8000, 0], [0x8002, 0], [2, 0]].map(([t, i]) => A.size(t, i));
  ok(same(sz, [...body.sizes, 0xFFFFFFFF]), `res_size(0, 0), (0, 37), (3, 0), (0x8000, 0), (0x8002, 0), (2, 0): ${sz.map(h8)}`);
  const vs = [0, 1, 3, 0x8000, 2].map((t) => A.version(t));
  ok(same(vs, [...body.versions, 0xFFFF0000]), `res_version(0, 1, 3, 0x8000, 2): ${vs.map(h8)}`);
  // the large record the extract keeps (src/fw/nand.mjs KEPT_RESOURCES): the firmware's own type map names its
  // sub-index (the byte table res_size's `add <map>,a0; movbu (a0),d0` reads, D), its res_size
  // answers the grain's 1536 x 1536 bytes, and the record is in the extract; the next record of the same index is not
  const mapAt = body.mapAt ?? 0x68, map = lab.sim.u32(info.size + mapAt), kr = N.KEPT_RESOURCES[0], xsrc = loadNand();
  const subIx = N.nandIndex(lab.sim.read(lab.sim.u32(L.sub[1] + 4 * kr.sub) - 32, 1024)), [e0k, e1k] = [subIx.entries[kr.id], subIx.entries[kr.id + 1]];
  ok(same(lab.sim.read(info.size + mapAt - 2, 2), [0xfc, 0xd0]) && lab.sim.read(map + (kr.type & 0xff) - 1, 1)[0] === kr.sub && A.size(kr.type, kr.id) === 1536 * 1536 && e0k.size === 1536 * 1536,
    `the kept resource (0x${kr.type.toString(16)}, ${kr.id}): the firmware's map at ${h8(map)} gives sub-index ${lab.sim.read(map + (kr.type & 0xff) - 1, 1)[0]}, res_size ${A.size(kr.type, kr.id)}`);
  ok(xsrc.read(e0k.address, e0k.size).length === e0k.size && e1k.size > N.RECORD_MAX && throwsAs(() => xsrc.read(e1k.address, 16), N.NandError, /not in this host's extract/),
    `the extract holds it (${h8(e0k.address)}, ${e0k.size} bytes) and not the index's next record (${h8(e1k.address)}, ${e1k.size})`);
  // and C3D's sprites (type 0x8006; docs/hle-gaps/4.2.md 4.2.19): the map gives resnand.mjs's sub-index, and each kept
  // one the body has is the size res_size answers and in the extract; an item past the last is none
  const spr = N.KEPT_RESOURCES.filter((k) => k.type === 0x8006), items = N.nandIndex(lab.sim.read(lab.sim.u32(L.sub[1] + 4 * SPRITE_SUB) - 32, 1024)).entries;
  const wrong = spr.filter(({ id }) => info.sprites !== false && id < items.length && !(items[id].size === A.size(0x8006, id) && s.resnand.sprites(id)?.length === items[id].size && same(s.resnand.sprites(id).subarray(0, 64), xsrc.read(items[id].address, 64))));
  ok(lab.sim.read(map + 5, 1)[0] === SPRITE_SUB && spr.every((k) => k.sub === SPRITE_SUB) && items.length === body.items && !wrong.length && s.resnand.sprites(items.length) === null,
    `C3D's sprites: the map gives sub-index ${lab.sim.read(map + 5, 1)[0]}, ${items.length} items of ${items.map((x) => x.size)} bytes, not as asked: ${wrong.map((k) => k.id)}`);
  // the setting names (type 0x800d; docs/hle-gaps/4.7.md 4.7.67): the record is the size res_size answers and in the
  // extract, and the firmware's reader returns with the first name 16 bytes into its buffer (the a0 of its res_read)
  const nk = N.keptResources(loadImage(), MODEL_INFO.image_base, info.size).at(-1), nrec = N.nandIndex(lab.sim.read(lab.sim.u32(L.sub[1] + 4 * nk.sub) - 32, 1024)).entries[0];
  ok(nk.sub === body.sub && lab.sim.read(map + 0xc, 1)[0] === nk.sub && nrec.size === A.size(0x800d, 0) && nrec.size > N.RECORD_MAX && xsrc.read(nrec.address, nrec.size).length === nrec.size,
    `the setting names: sub-index ${nk.sub}, ${nrec?.size} bytes in the extract, res_size ${A.size(0x800d, 0)}`);
  const nbuf = lab.sim.u32(body.names + 0x7f), text = (a) => { let t = ''; for (let c; t.length < 64 && (c = lab.sim.read(a + t.length, 1)[0]) > 0;) t += String.fromCharCode(c); return t; };
  const before = text(nbuf + 16);
  lab.call(body.names, {}, null, null, 20000000);
  ok(before === '' && text(nbuf + 16) === 'MODE_DRIVE' && (MODEL !== 'E143' || nbuf === 0xB58C6780), `the names' reader ${h8(body.names)}: the first name at ${h8(nbuf + 16)} is "${text(nbuf + 16)}", before it "${before}"`);
  const soundStep = lab.steps.find((x) => /H-RESINIT sound 0/.test(x.name ?? ''));
  ok(JSON.stringify(bring?.sound0) === JSON.stringify([h8(0), h8(0)]) && lab.kernel.errors.filter(([c]) => c === 0x1F000003).length === 1 && JSON.stringify(soundStep?.errlog?.map(([c]) => c)) === JSON.stringify([h8(0x1F000003)]),
    `the erased area: USTART_L's sound 0 load takes its error path, descriptor ${JSON.stringify(bring?.sound0)}, its step's log ${JSON.stringify(soundStep?.errlog ?? null)}`);
  ok(lab.sim.u32(SOUND_LAST) === lab.sim.u32(TAB[2][1]), `the erased area: res_read's last entry ${h8(lab.sim.u32(SOUND_LAST))} is the table's entry 0, as the firmware leaves it`);
  const lensRead = body.lens && reads.find(([, t]) => t.startsWith(`read ${body.lens[1]} bytes at ${h8(body.lens[0])} `));
  if (body.lens) ok(!!lensRead && (s.steps.find((x) => x.lens)?.lens?.log ?? []).every(([k, t]) => k !== 'nand' || !/read 0 bytes/.test(t)), `the lens data lookup reads its record (type 0x8002) instead of 0 bytes: ${lensRead?.[1] ?? reads.slice(nLoader).map(([, t]) => t).join('; ')}`);
  const t0 = tables(lab);
  // a later sound 0 load into the slot (the UI_OUT handler's) answers the descriptor the bring-up's left, without a
  // read or a log (0x501a9333..47)
  const e0 = lab.kernel.errors.length, d0 = A.read(2, 0, (0xFFFFFFFF + 1024) >>> 0);
  ok(d0[0] === 0 && d0[1] === 0 && lab.kernel.errors.length === e0, `a later sound 0 load on the erased area: descriptor {${d0.map(h8)}}, logs ${lab.kernel.errors.slice(e0).map(([c]) => h8(c))}`);
  pl.close_session();
  // the extract labNand makes from the .BIN (the browser's) is the provisioned one; the whole container, read where the
  // firmware asks, gives the same tables and reads
  {
    const { labFirmware, labNand } = await import('../src/fw/labfw.mjs');
    const { walk } = await import('../src/fw/olyfw.mjs');
    const { binPin } = await import('../host/blobs.mjs');
    const fs = await import('node:fs'), path = await import('node:path');
    const { REPO, NAND } = await import('../checks/lib/env.mjs');
    const pin = binPin(MODEL_INFO), file = [path.join(REPO, pin.rel), process.env.OM_FW_DIR && path.join(process.env.OM_FW_DIR, MODEL_INFO.bin)].find((f) => f && fs.existsSync(f));
    if (!file) ok(false, `the .BIN (${pin.rel} or $OM_FW_DIR) for the extract's checks`);
    else {
      const fd = fs.openSync(file, 'r'), size = fs.fstatSync(fd).size;
      const read = (off, len) => { const b = new Uint8Array(len); fs.readSync(fd, b, 0, len, off); return b; };
      const fw = await labFirmware(read, size, createHash), x = await labNand(read, fw.blocks, createHash, fw.res_load, fw.rom);
      ok(x.sha256 === info.extract_sha256 && same(x.bytes, new Uint8Array(fs.readFileSync(NAND))), `labNand's extract of the .BIN is MODELS res_nand.extract_sha256 and the provisioned file: ${x.sha256.slice(0, 16)}`);
      pl = open({ nand: N.nandSource(read, (await walk(read, size)).blocks) });
      const t1 = tables(pl.session.lab), b1 = pl.session.steps.find((y) => y.resnand)?.resnand;
      ok(same(t1, t0) && JSON.stringify(b1?.log) === JSON.stringify(bring?.log), 'the whole container: the same tables and the same reads');
      const whole = N.nandSource(read, (await walk(read, size)).blocks);
      ok(same(xsrc.read(e0k.address, e0k.size), whole.read(e0k.address, e0k.size)), 'the kept record is the .BIN\'s');
      // the images block: every record its index names, the large ones too, is in the extract with the .BIN's bytes
      const im = whole.areas.filter((a) => a.flags === N.IMAGES_FLAGS), recs = im.length === 1 ? N.nandIndex(whole.read(im[0].load, im[0].size)).entries : [];
      const missing = recs.filter(({ address, size: n }) => { try { return !same(xsrc.read(address, n), whole.read(address, n)); } catch (e) { if (!(e instanceof N.NandError)) throw e; return true; } });
      ok(recs.length === (body.records ?? 611) && missing.length === 0 && recs.filter((r) => r.size > N.RECORD_MAX).length === body.images,
        `the images block's ${recs.length} records in the extract, ${recs.filter((r) => r.size > N.RECORD_MAX).length} above ${N.RECORD_MAX} bytes (want ${body.images}): ${missing.length} missing or different (${missing.slice(0, 3).map((r) => h8(r.address))})`);
      pl.close_session();
      fs.closeSync(fd);
    }
  }
  // a lab-made sound area
  const LOAD = { load: info.sound.load };
  const w0 = tone(2000, 100), w1 = tone(1000, 300), img = N.soundArea([{ id: 0, wav: w0 }, { id: 1, wav: w1 }], LOAD), p = N.parseSoundArea(img, info.sound.load);
  pl = open({ nand: loadNand(), soundArea: img });
  s = pl.session; lab = s.lab;
  const B = api(lab), st = s.steps.find((x) => x.resnand)?.resnand;
  ok(B.size(2, 0) === p.sounds[0].size && B.size(2, 1) === p.sounds[1].size && B.version(2) === 0x01000000, `with the area: res_size(2, 0), (2, 1) the entries' sizes, res_version(2) 0x01000000: ${h8(B.size(2, 0))} ${h8(B.size(2, 1))} ${h8(B.version(2))}`);
  ok(JSON.stringify(st?.sound0) === JSON.stringify([h8(info.slot), h8(p.sounds[0].size + 1024)]) && same(lab.sim.read(info.slot, 4), [0x52, 0x49, 0x46, 0x46]),
    `H-RESINIT's sound 0 (USTART_L's load) at 0xa4000000: ${JSON.stringify(st?.sound0)}`);
  const d = B.read(2, 1, p.sounds[1].size + 1024);
  ok(d[0] === info.slot && d[1] === p.sounds[1].size + 1024 && same(lab.sim.read(info.slot, w1.length), w1), `res_read(2, 1): descriptor {${d.map(h8)}}, the WAVE file at the pointer`);
  ok(!lab.kernel.errors.some(([c]) => c === 0x1F000003), 'no 0x1f000003 log with the area');
  // not on the older bodies, whose write flushes the cache in a call the lab does not answer (K-CFLUSH stops it, X); no
  // session writes a sound
  if (body.user) { pl.close_session(); return { checks, bad }; }
  // the firmware's type-2 write 0x501a98c8 (d0 type, d1 id, a0 data, a1 size; 0x501a9a1e): sound 0 rewritten with
  // another lab-made tone of its length, an erase up to entry 1 and the index and data writes kept in the guard
  // window, then read back by res_read (the write clears the last entry, 0x501a9ad4)
  const w0b = tone(3000, 100), src = info.slot + 0x100000, rn = s.resnand, k0 = [rn.writes, rn.erases];
  lab.sim.write(src, w0b);
  const e1 = lab.kernel.errors.length;
  lab.call(body.write, { d0: 2, d1: 0, a0: src, a1: w0b.length }, null, null, 2000000);
  ok(w0b.length === w0.length && rn.writes - k0[0] === 2 && rn.erases - k0[1] === 1 && lab.sim.u32(SOUND_LAST) === 0 && lab.kernel.errors.length === e1,
    `res_write(2, 0): ${rn.writes - k0[0]} writes, ${rn.erases - k0[1]} erases, last entry ${h8(lab.sim.u32(SOUND_LAST))}, logs ${lab.kernel.errors.slice(e1).map(([c]) => h8(c))}`);
  const d2 = B.read(2, 0, p.sounds[0].size + 1024);
  ok(d2[0] === info.slot && same(lab.sim.read(info.slot, w0b.length), w0b) && B.size(2, 0) === p.sounds[0].size, `res_read(2, 0) after the write: descriptor {${d2.map(h8)}}, the new WAVE file at the pointer, the index kept`);
  pl.close_session();
  // an area larger than the guard window (a short sound 0 and a 2 s sound 1): res_read(2, 1) reads the entry's size +
  // 1024 bytes, past the image's end, which S-RESNAND serves erased; read into UI_OUT's buffer for sounds above 512 KiB
  // (0xb5a0b780, 0x5014f7e0, D): at 0xa4000000 a sound of more than 0x3d000 bytes would run into the GUI's icons record
  // at 0xa403d000 (X: a 2 s tone as sound 0 stopped the application's start). E143, E146 and E147, whose buffer that is
  const wl = tone(1000, 2000), big = N.soundArea([{ id: 0, wav: w0 }, { id: 1, wav: wl }], LOAD), pb = N.parseSoundArea(big, info.sound.load), BIG_AT = 0xB5A0B780;
  pl = open({ nand: loadNand(), soundArea: big });
  lab = pl.session.lab;
  const n1 = pb.sounds[1].size + 1024, st1 = new Uint8Array(4);
  new DataView(st1.buffer).setUint32(0, n1, true);
  lab.call(info.read, { d0: 2, d1: 1, a0: BIG_AT, a1: 0 }, st1, null, 20000000);
  const db = [lab.sim.u32(SOUND_DESCRIPTOR), lab.sim.u32(SOUND_DESCRIPTOR + 4)];
  ok(pl.phase === 'running' && big.length > info.sound.guard[1] - info.sound.guard[0] && db[0] === BIG_AT && db[1] === n1 && same(lab.sim.read(BIG_AT, wl.length), wl) &&
    (() => { const past = big.length - (pb.sounds[1].address - info.sound.load); return past < n1 && lab.sim.read(BIG_AT + past, n1 - past).every((b) => b === 0xff); })(), `an area of ${big.length} bytes, past the guard window: res_read(2, 1) of ${n1} bytes runs past the image's end, served erased: {${db.map(h8)}}`);
  pl.close_session();
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = await resnandUnits();
  console.log(`resource tables' NAND units: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  let n = u.bad.length;
  if (process.argv.includes('--session')) {
    const r = await resnandSession();
    console.log(`the resource tables in play: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
