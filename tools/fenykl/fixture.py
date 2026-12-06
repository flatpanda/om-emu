"""Record emu/test/fixtures/fenykl_words.json: random instruction words run through fenykl's own Machine.execute
(the Python emulator the JS port in emu/src/dev/fenykl/ follows), for test/test_fenykl.mjs to replay on the port.

Run: PYTHONPATH=$OM_FENYKL/py:$OM_FENYKL/tests python3 tools/fenykl/fixture.py N SEED OUT.json

Each run: a few words (one unit's head first, other units beside it at random) on random registers, strict or
lenient, as fuzz.py makes them. The record holds the machine's registers and the boot's memory before the first word
(the serial forms of rec_plugin.py, the whole differential's recorder; the values by index into one pool) and, after each word, the note it returned
(or the exception it raised) and a digest of the registers, the memory and the lapses. fenykl is MIT, Copyright (c) 2026 Josef Gajdusek.
"""

import hashlib
import json
import random
import sys

from fenykl.dsp.asm import VIEWS
from fenykl.dsp.emu import Boot
from fenykl.dsp.machine import Kept, Machine, Sv, Vec
from fenykl.dsp.semantics import HEAD_READS
from fenykl.dsp.stream import Engine
from fenykl.dsp.units import UNITS
from fenykl.dsp.word import IDLE, Word
from test_dsp_machine import _registers

N, SEED, OUT = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
rng = random.Random(SEED)
UNIT_LIST = list(HEAD_READS)


REG_ORDER = ("G", "A", "B", "R", "F0", "F1", "F2", "F3", "L0", "L1", "L2", "L3", "U", "O")


def dump(x):
    return json.dumps(x, separators=(",", ":"))


def rle(arr):
    out, prev, n = [], None, 0
    for x in arr:
        if n and x == prev:
            n += 1
            continue
        if n:
            out += [prev, n]
        prev, n = x, 1
    if n:
        out += [prev, n]
    return out


def ser_val(x):
    if isinstance(x, Sv):
        return ["s", x.value, int(x.tier)]
    if isinstance(x, Vec):
        return ["v", list(x.lanes), int(x.tier)]
    if isinstance(x, Kept):
        return ["k", int(x.tier)]
    if isinstance(x, int):
        return ["i", x]
    return ["l", list(x)]


def regs_state(m):
    return [
        [[n, [ser_val(v) for v in m._file(n)]] for n in REG_ORDER],
        [[k, ser_val(v)] for k, v in sorted(m.memory.items())],
        [[u, ser_val(v)] for u, v in sorted(m.latched.items())],
        m.lanes_lost,
        int(m.cap),
    ]


def boot_state(b):
    return [
        [[s.name, s.fact] for s in b.sources],
        [rle(getattr(b.local.bytes, k)) for k in ("data", "known", "taint", "src")],
        [[n, [rle(getattr(p.bytes, k)) for k in ("data", "known", "taint", "src")]] for n, p in sorted(b.dram.pages.items())],
    ]


def digest(m, note):
    return hashlib.sha1(dump([regs_state(m), boot_state(m.boot), list(m.lapses), note]).encode()).hexdigest()[:16]


def unit_values(unit, head):
    view = VIEWS[unit]
    op_field = view.operands["op"]
    vals = {f.id: rng.choice((0, f.mask, rng.randrange(f.mask + 1))) for f in UNITS[unit].fields if f.id != op_field.id}
    if unit == "s3" and rng.randrange(2):
        vals |= {"f232_233": 1, "f141_144": rng.randrange(16)}
    vals[op_field.id] = head
    return vals


def random_word(main):
    heads = list(HEAD_READS[main])
    vals = unit_values(main, rng.choice(heads) if rng.randrange(8) else rng.randrange(VIEWS[main].operands["op"].mask + 1))
    for other in UNIT_LIST:
        if other != main and rng.randrange(4) == 0:
            vals |= unit_values(other, rng.choice(list(HEAD_READS[other])))
    try:
        return Word.from_fields(vals, base=IDLE)
    except Exception:  # noqa: BLE001
        return None


runs = []
while len(runs) < N:
    unit = rng.choice(UNIT_LIST)
    words = [w for w in (random_word(rng.choice(UNIT_LIST) if k else unit) for k in range(rng.randrange(1, 4))) if w]
    if not words:
        continue
    words += [IDLE] * rng.randrange(0, 5)
    regs = _registers(rng, unit, tuple(words))
    m = Machine(Boot(), stream=Engine())
    for name, v in regs.items():
        nested = name in ("f", "lanes")
        setattr(m, name, {k: list(x) for k, x in v.items()} if nested else (dict(v) if name in ("memory", "latched") else list(v)))
    m.strict = bool(rng.randrange(2))
    run = {"unit": unit, "strict": m.strict, "regs": regs_state(m), "boot": boot_state(m.boot), "words": [], "after": []}
    for t, w in enumerate(words):
        run["words"].append(w.to_bytes().hex())
        try:
            note = m.execute(t, w, t)
            run["after"].append([note, digest(m, note)])
        except Exception as e:  # noqa: BLE001
            run["after"].append([[type(e).__name__, str(e)], None])
            break
    runs.append(run)

# the register files', the lane memory's and the latches' values, each kept once in a pool and named by its index there (the random registers repeat
# a few thousand values, and the file stays text under a megabyte)
pool, index = [], {}


def pooled(v):
    key = dump(v)
    if key not in index:
        index[key] = len(pool)
        pool.append(v)
    return index[key]


for run in runs:
    regs = run["regs"]
    regs[0] = [[name, [pooled(v) for v in vals]] for name, vals in regs[0]]
    regs[1] = [[k, pooled(v)] for k, v in regs[1]]
    regs[2] = [[u, pooled(v)] for u, v in regs[2]]
with open(OUT, "w") as f:
    f.write(dump({"source": "fenykl master, tools/fenykl/fixture.py", "seed": SEED, "pool": pool, "runs": runs}) + "\n")
print("runs", len(runs), "words", sum(len(r["words"]) for r in runs))
