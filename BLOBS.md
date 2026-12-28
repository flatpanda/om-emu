# Large blobs

Firmware images, descrambled blocks, patched candidates, third-party
references and the built objdump are not committed. `BLOBS.sha256` pins
the `.BIN`s, the ND128 images, the two `refs/` files and every unpacked
block of E142, E143, E144, E146, E147 and E148. Not in it: the other
bodies' blocks and the NAND extracts (`emu/src/fw/models.mjs` has the
digests of each body's main block, of the part of its resource block the
lab reads and of its extract), the 32-byte tails (checked against their
block's checksum), the objdump (a host build whose hash is not
reproducible), and the caduceus-om3 and fenykl checkouts (last two rows;
a test fixture pins caduceus-om3's release files). After restoring,
check with:

```bash
sha256sum --ignore-missing -c BLOBS.sha256
```

| Path | Source |
|---|---|
| `fw/OLY_E_14{0,2,3,4,5,6,7,8}_*.BIN` | Vendor updater API: `node emu/bin/fw-survey.mjs fetch E143` (or `tools/omfw_download.sh E143 fw`, which needs GNU grep) (E140 E-M10 IV, E142 E-P7, E143 OM-1, E144 OM-5, E145 TG-7, E146 OM-1 II, E147 OM-3, E148 OM-5 Mark II). The API only serves the latest version, so a newer release will not match the pinned hash. Each fetch also writes the API's reply next to the file as `<code>_reply.xml` (not committed: it carries the vendor's terms); the reply's download URL is a signed CDN path, `dl01.om-digitalsolutions.net/dslr/<model>/v<ver>/<file>`. |
| `fw/old/OLY_E_1{00..39}_*.BIN` | Same API, `fw-survey.mjs fetch` files codes below E140 under `fw/old/`: the 25 bodies E100–E139 the API serves (list in `docs/model-survey.md`), from E-PL5 to E-M1 III. |
| `unpacked/<code>/*.bin` | Generated: `node emu/bin/fetch-fw.mjs --model <code>` writes the two blocks the emulator reads (the main code block and the resource block), unpacked by `emu/src/fw/olyfw.mjs` and checked against `emu/src/fw/models.mjs`, and on E143, E146, E147, E134, E139, E144 and E148 `<bin>.nand5.bin`, the extract of the NAND blocks the play bring-up reads (`emu/src/fw/labfw.mjs` labNand, checked against its MODELS digest). On every body it also writes the main block's 32-byte tail, `<bin>.blk00000000.tail.bin` (the version the camera shows). It downloads the `.BIN` first when it is missing. For every block of a body: `cd unpacked/E143 && python3 ../../tools/olyfw.py ../../fw/OLY_E_143_1900_0000_0000.BIN --dump` (writes to the current directory). The container format is in `docs/firmware-container.md`. |
| `artifacts/nd128/*.bin`, `*.BIN` | Generated: `python3 tools/om1_nd128.py fw/OLY_E_143_1900_0000_0000.BIN`, which also reads the OM-1 Mark II's main block from `unpacked/E146/` (`node emu/bin/fetch-fw.mjs --model E146` writes it); hashes also in `artifacts/nd128/manifest.json`. |
| `refs/mn103_ida_module.zip` | https://web.archive.org/web/20120927114459id_/http://www.pentax-hack.info/firmware/pan/mn103.zip |
| `refs/mn103_isa_13250-040e.pdf` | https://web.archive.org/web/20160404092019id_/http://pentax-hack.info/firmware/pan/13250-040e.pdf |
| `tools/mn10300-objdump` | Built from GNU binutils 2.43 (`https://ftp.gnu.org/gnu/binutils/binutils-2.43.tar.xz`) with `configure --target=mn10300-elf --disable-nls --disable-werror`, then `make all-binutils`; copy `binutils/objdump`. Host build, so its hash is not reproducible. |
| `$OM_CADUCEUS` (a caduceus-om3 checkout, outside the tree) | Third party, Apache-2.0: `git clone --branch v0.40.3-beta4 https://github.com/androidfanman/caduceus-om3`, not `main`: a release with no pin in `emu/test/fixtures/caduceus-strict.json` fails the suite (`AGENTS.md` says which tag to take). `emu/test/test_caduceus.mjs` reads its `releases/` and never fetches; `emu/test/fixtures/caduceus-releases.json` pins each release's `patch.json` and card files by sha256, with the patch reader's digests and what the release's flow shows in the lab. A release whose files differ from their pins fails. A folder with no pin in that file is only reported; under `--strict`, as the suite runs the test, it also runs and needs its pin in `caduceus-strict.json`. None of its bytes is committed. |
| `$OM_FENYKL` (a fenykl checkout, outside the tree) | Third party, MIT: `git clone https://github.com/atx/fenykl` (master, where the port in `emu/src/dev/fenykl/` was checked at `3d676fc`). Only `tools/fenykl/` reads it, to regenerate the port's tables and test fixture and to run the whole differential (`tools/fenykl/README.md`). The emulator and its tests do not need it. |
