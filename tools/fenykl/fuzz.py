"""Random words through fenykl's Machine.execute, recorded by rec_plugin for the JS differential (README.md).
Usage: FK_LOG=fuzz.jsonl PYTHONPATH=py:tests:<this dir> python3 fuzz.py N SEED"""
import random
import sys

import rec_plugin as R
from fenykl.dsp.emu import Boot
from fenykl.dsp.machine import Machine
from fenykl.dsp.semantics import HEAD_READS
from fenykl.dsp.asm import VIEWS
from fenykl.dsp.stream import Engine
from fenykl.dsp.units import UNITS
from fenykl.dsp.word import IDLE, Word
from test_dsp_machine import _registers

N, SEED = int(sys.argv[1]), int(sys.argv[2])
rng = random.Random(SEED)
UNIT_LIST = list(HEAD_READS)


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


errors = 0
for n in range(N):
    unit = rng.choice(UNIT_LIST)
    R.CURRENT["test"] = f"fuzz[{SEED}:{n}:{unit}]"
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
    for t, w in enumerate(words):
        try:
            m.execute(t, w, t)
        except Exception:  # noqa: BLE001
            errors += 1
            break
R.LOG.close()
print("runs", N, "raised", errors)
