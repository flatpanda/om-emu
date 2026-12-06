# fenykl: the image engine emulator's sources

`emu/src/dev/fenykl/` is a JavaScript port of the image engine emulator in atx's
[fenykl](https://github.com/atx/fenykl) (master branch, MIT, Copyright (c) 2026 Josef Gajdusek,
notice in `emu/src/dev/fenykl/LICENSE-fenykl`). The rules, the datapath, the stream engine, the job stepper and the
timing are his. The port follows his Python line for line, so a fix belongs in fenykl first and then here.

The tools below need a fenykl checkout (`$OM_FENYKL`, outside the tree, see `BLOBS.md`) and Python 3.12 or later.
None of them is needed to run the emulator or its tests.

| File | What it does |
|---|---|
| `gen_tables.py` | Writes `emu/src/dev/fenykl/tables.mjs`, every data table the port reads (fields, ops, rule tiers, measured shapes), from his modules. Regenerate after a fenykl update and never edit the output by hand. |
| `fixture.py` | Writes `emu/test/fixtures/fenykl_words.json`, random words run through his `Machine.execute`, which `emu/test/test_fenykl.mjs` replays on the port. |
| `rec_plugin.py` | A pytest plugin that records every emulator call his own test suite makes, with the state before and after. |
| `fuzz.py` | Random words through his `Machine.execute`, recorded by `rec_plugin.py`. |
| `replay.mjs` | Replays a `rec_plugin.py` recording on the port and reports every call whose result or state differs. |

```bash
export OM_FENYKL=~/src/fenykl          # git clone https://github.com/atx/fenykl
# the tables, after a fenykl update
PYTHONPATH=$OM_FENYKL/py python3 tools/fenykl/gen_tables.py emu/src/dev/fenykl/tables.mjs
# the test fixture (200 runs, seed 11)
PYTHONPATH=$OM_FENYKL/py:$OM_FENYKL/tests python3 tools/fenykl/fixture.py 200 11 emu/test/fixtures/fenykl_words.json
# the whole differential: his test suite, then random words
(cd $OM_FENYKL && FK_LOG=/tmp/fk-suite.jsonl FK_OUT=/tmp/fk-cases.jsonl PYTHONPATH=py:$OLDPWD/tools/fenykl \
  python3 -m pytest -q -p rec_plugin tests -k dsp)
node tools/fenykl/replay.mjs /tmp/fk-suite.jsonl
FK_LOG=/tmp/fk-fuzz.jsonl PYTHONPATH=$OM_FENYKL/py:$OM_FENYKL/tests:tools/fenykl python3 tools/fenykl/fuzz.py 2000 1
node tools/fenykl/replay.mjs /tmp/fk-fuzz.jsonl
```

At `c67bb61` every call of his test suite (7,748: 2,149 words, 139 job steps, 5,460 stream engine calls) and
31,657 random words give the same result and state on the port. Master at `3d676fc`, where the emulator is unchanged,
matches on all 7,753 calls of its suite.
