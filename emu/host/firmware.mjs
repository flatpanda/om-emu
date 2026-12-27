// The firmware of the run's model (src/fw/model.mjs MODEL) on disk: the main code block and the resource block the node
// tools read (src/fw/models.mjs romPath, resPath; checks/lib/env.mjs ORIGINAL, BLOCK, which check their digests when
// they load them), and on a body that gives res_nand the NAND extract the play bring-up reads its resource tables from
// (nandPath; src/fw/labfw.mjs labNand, the browser's; checks/lib/env.mjs loadNand). provision() makes them when one is
// missing (or, for fetch-fw, is not the model's): the .BIN is
// taken from --bin, else from its path in BLOBS.sha256 (fw/ or fw/old/), $OM_FW_DIR/<its name>, or $OM_BIN when that
// file has its name (the browser gates' variables), else downloaded from the vendor's updater API (src/fw/updater.mjs;
// it serves only each body's latest release, so one other than the release MODELS pins is refused), checked against
// its BLOBS.sha256 pin (a file that is not the pinned one is refused with what src/fw/identify.mjs finds it to be),
// unpacked with the JS unpacker (src/fw/olyfw.mjs labBlocks), and both blocks and the extract checked against MODELS
// (src/fw/labfw.mjs checkFirmware, labNand) before any is written. With them goes the main code block's container tail
// (tailPath, 32 bytes: the version the camera shows, checks/lib/env.mjs loadRomTail, which reads it from the .BIN where
// it is not kept, so blocks unpacked before it are not made again for it). Node only.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { romPath, resPath, nandPath, tailPath } from '../src/fw/models.mjs';
import { REPO, binPin, blocksPresent } from './blobs.mjs';
import { writeFileAtomic } from './atomic.mjs';
import { MODEL, MODEL_INFO } from '../src/fw/model.mjs';
import { labBlocks, blockName } from '../src/fw/olyfw.mjs';
import { resPrefix } from '../src/fw/resprefix.mjs';
import { checkFirmware, checkNand, labNand } from '../src/fw/labfw.mjs';
import { identifyBytes } from '../src/fw/identify.mjs';
import { ask, replyTag } from '../src/fw/updater.mjs';

const sha = (b) => createHash('sha256').update(b).digest('hex');

async function download(pin, say) {
  const reply = await ask(MODEL);
  if (!reply) throw new Error(`the updater API serves no firmware for ${MODEL}`);
  const name = replyTag(reply, 'file_name'), size = Number(replyTag(reply, 'file_size'));
  if (name !== MODEL_INFO.bin) throw new Error(`the updater API now serves ${name}; MODELS pins ${MODEL_INFO.bin} (v${MODEL_INFO.version}), which it no longer serves (see BLOBS.md for other sources)`);
  say(`downloading ${name} (${Math.round(size / 2 ** 20)} MiB) into ${path.dirname(pin.rel)}/`);
  const d = await fetch(replyTag(reply, 'url').replaceAll('&amp;', '&'));
  if (!d.ok) throw new Error(`download failed: HTTP ${d.status}`);
  const data = new Uint8Array(await d.arrayBuffer());
  if (data.length !== size) throw new Error(`the download has ${data.length} bytes, the reply says ${size}`);
  const file = path.join(REPO, pin.rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeFileAtomic(file, data);
  return file;
}

// Makes the run's model's blocks and NAND extract if one is missing; prints nothing when they are there. 0, or 1 with
// the reason on stderr. verify: also check the digests of files that are there (and say so), and make them again when
// they are not the model's; make false: only report what is missing or wrong. bin: the .BIN to unpack instead of a
// local one. A lone missing NAND extract (a checkout provisioned before the extract, or before it kept what it keeps
// now: src/fw/models.mjs nandPath's name) is made with make false too, without verify, where the .BIN is on disk: the
// tools that never download then go on as before the change.
export async function provision(prog, { make = true, verify = false, bin = null } = {}) {
  const say = (s) => process.stderr.write(`${prog}: ${s}\n`);
  const rom = path.join(REPO, romPath(MODEL_INFO)), res = path.join(REPO, resPath(MODEL_INFO)), dir = path.dirname(romPath(MODEL_INFO));
  const nand = nandPath(MODEL_INFO) && path.join(REPO, nandPath(MODEL_INFO));
  const fetchFw = `node emu/bin/fetch-fw.mjs --model ${MODEL}`;
  const pin = binPin(MODEL_INFO), { OM_FW_DIR, OM_BIN } = process.env;
  const local = [pin && path.join(REPO, pin.rel), OM_FW_DIR && path.join(OM_FW_DIR, MODEL_INFO.bin), OM_BIN && path.basename(OM_BIN) === MODEL_INFO.bin && OM_BIN].find((f) => f && fs.existsSync(f));
  try {
    if (blocksPresent(MODEL_INFO)) {
      if (!verify) return 0;
      let wrong = null;
      try {
        checkFirmware(sha(fs.readFileSync(rom)), sha(resPrefix(new Uint8Array(fs.readFileSync(res)))));
        if (nand) checkNand(sha(fs.readFileSync(nand)));
      } catch (e) { wrong = e.message; }
      if (!wrong) { say(`${dir} holds ${MODEL}'s (${MODEL_INFO.name} v${MODEL_INFO.version}) blocks${nand ? ' and NAND extract' : ''} with their MODELS digests`); return 0; }
      say(`${dir}: ${wrong}`);
      if (!make) { say(`run ${fetchFw} to make them again`); return 1; }
    } else if (nand && !verify && local && [rom, res].every((f) => fs.existsSync(f))) say(`${dir} lacks the NAND extract this checkout reads (${path.basename(nand)})`);
    else if (!make) { say(`${dir} lacks ${MODEL}'s blocks${nand ? ' or NAND extract' : ''}: run ${fetchFw}`); return 1; }
    if (!pin) throw new Error(`BLOBS.sha256 pins no ${MODEL_INFO.bin}`);
    if (bin && !fs.existsSync(bin)) throw new Error(`no such file: ${bin}`);
    const file = bin ?? local ?? await download(pin, say);
    const whole = new Uint8Array(fs.readFileSync(file)), got = sha(whole);
    // a file that is not the pinned release: refused as before, and named by what it is (src/fw/identify.mjs)
    if (got !== pin.sha256) throw new Error(`${file}: sha256 ${got.slice(0, 16)}..., BLOBS.sha256 pins ${pin.sha256.slice(0, 16)}... for ${MODEL_INFO.bin} (not ${MODEL}'s v${MODEL_INFO.version} release): this file is ${identifyBytes(whole, createHash).reason}`);
    const rel = path.relative(REPO, file);
    say(`unpacking ${rel.startsWith('..') ? file : rel} into ${dir}/`);
    const size = whole.length;
    const read = (off, len) => whole.subarray(off, Math.min(size, off + len));
    const blocks = await labBlocks(read, size);
    let extract = null;
    for (const [blk, f] of [[blocks.rom, rom], [blocks.res, res]]) {
      if (blockName(MODEL_INFO.bin, blk.block) !== path.basename(f)) throw new Error(`${MODEL_INFO.bin}: block ${blockName(MODEL_INFO.bin, blk.block)}, src/fw/models.mjs names ${path.basename(f)}`);
    }
    checkFirmware(sha(blocks.rom.data), sha(resPrefix(blocks.res.data, { load: blocks.res.block.load })));
    if (nand) extract = (await labNand(read, blocks.blocks, createHash, blocks.res.block.load, blocks.rom.data)).bytes;
    // a file already there with these bytes is left as it is (another process may be reading it); one written goes in
    // whole, by a rename (host/atomic.mjs), so a reader never sees a part
    const put = (f, b) => { if (!fs.existsSync(f) || !Buffer.from(b.buffer, b.byteOffset, b.length).equals(fs.readFileSync(f))) writeFileAtomic(f, b); };
    fs.mkdirSync(path.dirname(rom), { recursive: true });
    put(rom, blocks.rom.data);
    put(res, blocks.res.data);
    put(path.join(REPO, tailPath(MODEL_INFO)), blocks.rom.tail);
    if (extract) put(nand, extract);
    say(`${dir} ready`);
    return 0;
  } catch (e) {
    say(e.message);
    return 1;
  }
}
