"""Generate the data tables of the JS port of atx's fenykl DSP emulator from his Python modules.

Run: PYTHONPATH=$OM_FENYKL/py python3 tools/fenykl/gen_tables.py emu/src/dev/fenykl/tables.mjs
The tables are derived from fenykl (MIT, Copyright (c) 2026 Josef Gajdusek). Only data is
exported; the rules' code is ported by hand in fenykl-*.mjs.
"""

import json
import sys

from fenykl.dsp import fields as F
from fenykl.dsp import machine as M
from fenykl.dsp import rules as R
from fenykl.dsp import semantics as S
from fenykl.dsp import stream as ST
from fenykl.dsp import timing as T


def runs(xs):
    out = []
    for x in xs:
        if out and out[-1][1] == x - 1:
            out[-1][1] = x
        else:
            out.append([x, x])
    return out


def conf(c):
    return None if c is None else int(c)


def comp(c):
    parts = []
    for p in c.parts:
        if isinstance(p, F.Bits):
            parts.append([p.field.id, p.lo, p.width])
        else:
            parts.append([p.id, 0, p.width])
    return {"name": c.name, "parts": parts, "signed": c.signed, "conf": conf(c.confidence)}


def rng(r):
    return None if r is None else list(r)


out = {}
out["fields"] = [
    {"id": f.id, "name": f.name, "lo": f.lo, "hi": f.hi, "idle": f.idle, "conf": conf(f.confidence)}
    for f in F.FIELDS
]
ops = {}
for v in range(128):
    o = F.op(v)
    fmt = o.format
    ops[v] = {
        "name": o.name,
        "conf": conf(o.confidence),
        "format": None
        if fmt is None
        else {"rb": fmt.family.rb, "immBits": fmt.imm_bits, "signed": fmt.signed, "family": fmt.family.name},
    }
out["ops"] = ops
out["imm"] = {str(k): comp(v) for k, v in F.IMM_WIDTHS.items()}
out["target"] = comp(F.TARGET)
out["xImm"] = {u: comp(c) for u, c in F.X_IMMEDIATES.items()}
out["sImm"] = {u: comp(c) for u, c in F.S_IMMEDIATES.items()}
out["heads"] = {u: list(v) for u, v in F.HEADS.items()}
out["headIds"] = M.HEAD_IDS
out["mUnits"] = list(F.M_UNITS)
out["opSemantics"] = {
    c: {
        "conf": conf(s.confidence),
        "rule": None if s.rule is None else {"text": s.rule.text, "form": s.rule.form, "reads": s.rule.reads},
    }
    for c, s in S.OP_SEMANTICS.items()
}
out["xRules"] = {
    u: {h: {"conf": conf(r.confidence), "value": r.value is not None, "reads": r.reads} for h, r in t.items()}
    for u, t in S.X_RULES.items()
}
out["laneRules"] = {
    u: {
        h: {
            "conf": conf(r.confidence),
            "value": r.value is not None,
            "open": r.value is S._open,
            "reads": r.reads,
        }
        for h, r in t.items()
    }
    for u, t in S.LANE_RULES.items()
}
out["sRules"] = {
    u: {
        h: {
            "conf": conf(r.confidence),
            "lag": r.lag,
            "held": r.held,
            "value": r.value is not None,
            "reads": "" if r.value is None else r.value.reads,
        }
        for h, r in t.items()
    }
    for u, t in S.S_RULES.items()
}
out["s2HighHalves"] = {h: conf(r[1]) for h, r in F.S2_HIGH_HALVES.items()}
out["laneLag"] = {u: {h: [lag, conf(t)] for h, (lag, t) in d.items()} for u, d in F.LANE_LAG.items()}
out["laneSources"] = {e: {v: [s, conf(t)] for v, (s, t) in d.items()} for e, d in F.LANE_SOURCES.items()}
out["prSources"] = F.PR_SOURCES
out["prFiles"] = F.PR_FILES
out["prEnables"] = S.PR_ENABLES
out["pbFiles"] = F.PB_FILES
out["pbSources"] = F.PB_SOURCES
out["ports"] = F.PORTS
out["lanePortFile"] = M.LANE_PORT_FILE
out["storeSources"] = {v: [s, conf(t)] for v, (s, t) in F.STORE_SOURCES.items()}
out["uTakes"] = {h: rng(r) for h, r in F.U_TAKES.items()}
out["uNothing"] = list(F.U_NOTHING)
out["x0LaneMemory"] = {h: conf(t) for h, (_, t) in F.X0_LANE_MEMORY.items()}
out["x0LaneLoads"] = list(F.X0_LANE_LOADS)
out["x0LaneByRegister"] = list(F.X0_LANE_BY_REGISTER)
out["transferHeads"] = list(F.TRANSFER_HEADS)
out["names"] = {
    "ALU_BUS": F.ALU_BUS,
    "LANE_LOAD": F.LANE_LOAD,
    "S0_RESULT": F.S0_RESULT,
    "S1_RESULT": F.S1_RESULT,
    "S2_LOW": F.S2_LOW,
    "S2_RESULT": F.S2_RESULT,
    "S2_HIGH": F.S2_HIGH,
    "S3_RESULT": F.S3_RESULT,
}
out["laneUnit"] = M.LANE_UNIT
out["consts"] = {
    "STREAM_SELECT": F.STREAM_SELECT,
    "DIVIDE_HEAD": F.DIVIDE_HEAD,
    "DIVIDE_LAG": F.DIVIDE_LAG,
    "LANE_LOAD_LAG": F.LANE_LOAD_LAG,
    "LANE_VECTORS": F.LANE_VECTORS,
    "VECTOR_BYTES": F.VECTOR_BYTES,
    "STREAM_CHANNELS": F.STREAM_CHANNELS,
    "STREAM_BLOCK": F.STREAM_BLOCK,
    "STREAM_CHANNEL_SHIFT": F.STREAM_CHANNEL_SHIFT,
    "STREAM_LOAD": F.STREAM_LOAD,
    "STREAM_NOTHING_MOVES": F.STREAM_NOTHING_MOVES,
    "STREAM_STORE": F.STREAM_STORE,
    "STREAM_LANE_MEMORY": F.STREAM_LANE_MEMORY,
    "STREAM_LOCAL_MEMORY": F.STREAM_LOCAL_MEMORY,
    "IDLE_OP": F.IDLE_OP,
    "DELAY_SLOTS": F.DELAY_SLOTS,
    "MULTIPLY_LAG": S.MULTIPLY_LAG,
    "LOCAL_LOAD_LAG": S.LOCAL_LOAD_LAG,
    "LOCAL_BYTES": S.LOCAL_BYTES,
}
out["localLoads"] = {c: list(v) for c, v in S.LOCAL_LOADS.items()}
out["localLoadsRb"] = {c: list(v) for c, v in S.LOCAL_LOADS_RB.items()}
out["localStores"] = S.LOCAL_STORES
out["localStoresRb"] = S.LOCAL_STORES_RB
out["latchMeasured"] = {u: sorted(v) for u, v in R.LATCH_MEASURED.items()}

# rules.py
fs = lambda s: [[u, h] for u, h in sorted(s)]
out["rules"] = {
    "LOAD_CHAIN_HEAD": R.LOAD_CHAIN_HEAD,
    "LOAD_CHAINS": [list(c) for c in R.LOAD_CHAINS],
    "DIVIDE_CHAINS": [list(c) for c in R.DIVIDE_CHAINS],
    "FIRST_PORT_WINS": [list(p) for p in R.FIRST_PORT_WINS],
    "WAIT_HEAD": R.WAIT_HEAD,
    "WAIT_NOTHING": sorted(R.WAIT_NOTHING),
    "ALONE_ZEROS": {u: [list(h), lag, read] for u, (h, lag, read) in R.ALONE_ZEROS.items()},
    "ALONE_ZERO_LANES": list(R.ALONE_ZERO_LANES),
    "ALONE_SELECTS": R.ALONE_SELECTS,
    "ALONE_PORTS": {u: list(p) for u, p in R.ALONE_PORTS.items()},
    "STORE_NOTHING": list(R.STORE_NOTHING),
    "S_OWN_OPEN": {u: sorted(v) for u, v in R.S_OWN_OPEN.items()},
    "M_OTHER_OPEN": {u: sorted(v) for u, v in R.M_OTHER_OPEN.items()},
    "M_LANE_ONLY": fs(R.M_LANE_ONLY),
    "M_TOGETHER": [[fs(k), [[a, u] for a, u in sorted(v)]] for k, v in R.M_TOGETHER.items()],
    "M_HELD_BESIDE_OWN": sorted([fs(a), fs(b)] for a, b in R.M_HELD_BESIDE_OWN),
    "S2_NEXT": sorted([fs(a), fs(b)] for a, b in R.S2_NEXT),
    "X0_BESIDE_KEPT": [[h, fs(s)] for h, s in R.X0_BESIDE_KEPT],
    "S_NEXT_VALUES": {u: sorted(v) for u, v in R.S_NEXT_VALUES.items()},
    "S_NEXT_NONE": {u: runs(sorted(v)) for u, v in R.S_NEXT_NONE.items()},  # [first, last] runs, as IDLE_PASSES
    "WEDGING_S0": R.WEDGING_S0,
    "WEDGING_S0_AT": R.WEDGING_S0_AT,
    "WEDGING_S0_WHY": R.WEDGING_S0_WHY,
    "SELECT_MEASURED": sorted(R.SELECT_MEASURED),
    "TIES_MET": list(R.TIES_MET),
}
out["timing"] = {
    "JOB": [T.JOB.us, conf(T.JOB.tier)],
    "REPEAT": [T.REPEAT.us, conf(T.REPEAT.tier)],
    "REPEAT_I": [T.REPEAT_I.us, conf(T.REPEAT_I.tier)],
    "FIRST": [T.FIRST.us, conf(T.FIRST.tier)],
    "UNRUN": [T.UNRUN.us, conf(T.UNRUN.tier)],
    "PASSES": [T.PASSES.start, T.PASSES.stop],
    "IDLE_PASSES": runs(sorted(T.IDLE_PASSES)),  # as [first, last] runs: a long list of numbers reads like a byte table
    "LINE": T.LINE,
    "QUEUE": T.QUEUE,
    "OVERLAP_TIER": conf(T.OVERLAP_TIER),
    "RATES": [
        [list(k), {"perKib": r.per_kib, "perCommand": r.per_command, "kib": list(r.kib), "tier": conf(r.tier), "r1": r.r1, "r4": r.r4}]
        for k, r in T.RATES.items()
    ],
}


def ran(r):
    return {"regs": list(r.regs), "kind": r.kind, "at": r.at}


out["stream"] = {
    "BYTE_ROW_BESIDE": ran(ST.BYTE_ROW_BESIDE),
    "HALF_ROWS_BESIDE": [ran(r) for r in ST.HALF_ROWS_BESIDE],
    "KIND_AS": ST.KIND_AS,
    "KIND_SHAPES": {k: [[list(s), conf(t), f] for s, (t, f) in d.items()] for k, d in ST.KIND_SHAPES.items()},
    "LOCAL_FILLS": [ran(r) for r in ST.LOCAL_FILLS],
    "LOCAL_FILL_TO": [ST.LOCAL_FILL_TO.start, ST.LOCAL_FILL_TO.stop],
    "DEPTH": ST.DEPTH,
    "MOST_BYTES": ST.MOST_BYTES,
    "REGISTER_KEY_RUN": list(ST.REGISTER_KEY_RUN),
    "ONE_VECTOR": list(ST.ONE_VECTOR),
    "KEY_RUN_LOAD": ran(ST.KEY_RUN_LOAD),
    "BLOCK_KEY_RUN": list(ST.BLOCK_KEY_RUN),
    "BLOCK_KEY_LOAD_TO": ST.BLOCK_KEY_LOAD_TO,
    "KEY_WAITS_RUN": list(ST.KEY_WAITS_RUN),
    "LOAD_FORMATS": ST.LOAD_FORMATS,
    "PACKED_LOADS": {k: ran(r) for k, r in ST.PACKED_LOADS.items()},
    "LOAD_SKIP_SHAPE": list(ST.LOAD_SKIP_SHAPE),
    "LOAD_SKIPS_RUN": [ran(r) for r in ST.LOAD_SKIPS_RUN],
    "LANE_UNITS": {k: conf(t) for k, t in ST.LANE_UNITS.items()},
    "ZERO_FORMATS": list(ST.ZERO_FORMATS),
    "ZERO_LOADS": [[ran(r), n] for r, n in ST.ZERO_LOADS.items()],
    "ZERO_STORES": [ran(r) for r in ST.ZERO_STORES],
    "LANE_LOAD_ROWS": sorted(ST.LANE_LOAD_ROWS),
    "LANE_STORE_ROWS": list(ST.LANE_STORE_ROWS),
    "STORE_PITCH_OFF16": ST.STORE_PITCH_OFF16,
    "ROW_SHAPE": list(ST.ROW_SHAPE),
    "LOAD_ROWS_ANY": list(ST.LOAD_ROWS_ANY),
    "STORE_ROWS_ANY": list(ST.STORE_ROWS_ANY),
    "HALF_VECTOR_PITCH": ran(ST.HALF_VECTOR_PITCH),
    "HALF_VECTOR_ROWS": ran(ST.HALF_VECTOR_ROWS),
    "SAME_VECTOR_ROWS": ran(ST.SAME_VECTOR_ROWS),
    "WRAPS": [[ran(r), list(v)] for r, v in ST.WRAPS.items()],
    "STORE_SAME_ROWS": ran(ST.STORE_SAME_ROWS),
    "NO_MEMORY": list(ST.NO_MEMORY),
    "NO_MEMORY_STORE": list(ST.NO_MEMORY_STORE),
    "NO_MEMORY_RAN": [ran(r) for r in ST.NO_MEMORY_RAN],
    "LOCAL_LOAD_NEVER_ENDS": list(ST.LOCAL_LOAD_NEVER_ENDS),
    "ROWS_LOAD_BESIDE": ran(ST.ROWS_LOAD_BESIDE),
    "LOCAL_LOAD_BESIDE": ran(ST.LOCAL_LOAD_BESIDE),
    "LANE_BESIDE": [ran(r) for r in ST.LANE_BESIDE],
    "QUEUE_SHAPES": [ran(r) for r in ST.QUEUE_SHAPES],
    "LANE_STORE_ZEROS": [ran(r) for r in ST.LANE_STORE_ZEROS],
    "LOCAL_FLOORED": [ran(r) for r in ST.LOCAL_FLOORED],
    "LOCAL_WIDTHS": ST.LOCAL_WIDTHS,
    "LOCAL_LOADS": [[list(k), conf(t)] for k, t in ST.LOCAL_LOADS.items()],
    "LOCAL_LOAD_WIDENED": ran(ST.LOCAL_LOAD_WIDENED),
    "LOCAL_STORES": [[list(k), conf(t)] for k, t in ST.LOCAL_STORES.items()],
    "STORE_FORMATS": {k: [b, conf(t)] for k, (b, t) in ST.STORE_FORMATS.items()},
}
# Sanity: the KIND_SHAPES order matters (first match wins); dict order is kept.
HEAD = """// Data tables of the fenykl DSP emulator, generated from atx's Python modules (fenykl, master branch,
// MIT, Copyright (c) 2026 Josef Gajdusek) by gen_tables.py: each field, op, rule tier and measured shape as
// his code holds it. Do not edit by hand; regenerate.
export default """
with open(sys.argv[1], "w") as f:
    f.write(HEAD + json.dumps(out, separators=(",", ":")) + ";\n")
print("ok", len(json.dumps(out)))
