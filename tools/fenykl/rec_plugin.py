"""pytest plugin: record every fenykl Boot.run (state before, inputs, results, state after) for the JS port's
differential test (tools/fenykl/README.md). Use, in a fenykl checkout: FK_OUT=cases.jsonl FK_LOG=log.jsonl
PYTHONPATH=py:<this dir> python3 -m pytest -p rec_plugin tests -k dsp
"""

import json
import os
import traceback

from fenykl.dsp import emu as E
from fenykl.dsp.machine import Sv, Vec, Kept
from fenykl.dsp.semantics import Given

OUT = open(os.environ.get("FK_OUT", "cases.jsonl"), "w")
CURRENT = {"test": ""}
BACKING = {}


def pytest_runtest_setup(item):
    CURRENT["test"] = item.nodeid


def rle(arr):
    out = []
    prev, n = None, 0
    for x in arr:
        if x == prev:
            n += 1
            continue
        if n:
            out += [prev, n]
        prev, n = x, 1
    if n:
        out += [prev, n]
    return out


def ser_bytes(b):
    return {k: rle(getattr(b, k)) for k in ("data", "known", "taint", "src", "off")}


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


def ser_carry(c):
    if c is None:
        return None
    return {
        "mem": [[k, ser_val(v)] for k, v in c.lane_memory.items()],
        "regs": {n: [ser_val(v) for v in regs] for n, regs in c.registers.items()},
    }


def ser_boot(b):
    backing = []
    for base, data, src in b.dram.backing:
        key = f"{len(data)}:{hash(bytes(data[:4096]))}:{hash(bytes(data[-4096:]))}"
        if key not in BACKING:
            BACKING[key] = True
            OUT.write(json.dumps({"backing": key, "hex": bytes(data).hex()}) + "\n")
        backing.append([base, key, src])
    return {
        "sources": [[s.name, s.fact] for s in b.sources],
        "local": ser_bytes(b.local.bytes),
        "pages": [[n, ser_bytes(p.bytes)] for n, p in sorted(b.dram.pages.items())],
        "backing": backing,
        "carry": ser_carry(b.carry),
    }


def ser_branching(br):
    if br is None:
        return None
    if isinstance(br, Given):
        d = {str(k): (list(v) if not isinstance(v, bool) else v) for k, v in br.decisions.items()}
        return {"given": d, "conf": int(br.confidence), "fact": br.fact}
    return {"other": type(br).__name__}


def ser_machine(m):
    names = ("G", "A", "B", "R", *m.f, *m.lanes, "U", "O")
    return {
        "regs": {n: [ser_val(v) for v in m._file(n)] for n in names},
        "mem": [[k, ser_val(v)] for k, v in sorted(m.memory.items())],
        "lanesLost": m.lanes_lost,
        "cap": int(m.cap),
        "streamOff": m.stream.off if m.stream is not None else "",
        "events": [[e.t, e.kind, list(e.regs), e.at] for e in m.stream.events] if m.stream is not None else [],
    }


def ser_flow(f):
    return {
        "stop": f.stop.value,
        "why": f.why,
        "steps": [
            [s.index, s.op, s.slot, s.taken, s.note, s.unknown, None if s.confidence is None else int(s.confidence), s.target]
            for s in f.steps
        ],
    }


_orig_run = E.Boot.run
_orig_machine = E.Machine
LAST = {}


class RecMachine(_orig_machine):
    def __init__(self, *a, **k):
        super().__init__(*a, **k)
        LAST["machine"] = self


def run(self, program, *, regs=None, request=(), strict=True, branching=None, limit=E.STEP_LIMIT):
    case = {"test": CURRENT["test"]}
    try:
        case["pre"] = ser_boot(self)
        case["program"] = [w.to_bytes().hex() for w in program.words]
        case["regs"] = {f: {str(i): ser_val(v) for i, v in vals.items()} for f, vals in (regs or {}).items()}
        case["request"] = [[o, bytes(d).hex()] for o, d in request]
        case["strict"] = strict
        case["branching"] = ser_branching(branching)
        case["limit"] = limit
    except Exception as e:  # noqa: BLE001
        case["unrecordable"] = repr(e)
    LAST.clear()
    try:
        r = _orig_run(self, program, regs=regs, request=request, strict=strict, branching=branching, limit=limit)
    except Exception as e:  # noqa: BLE001
        case["exc"] = [type(e).__name__, str(e)]
        if isinstance(e, E.NoHalt):
            case["flow"] = ser_flow(e.flow)
        if "machine" in LAST:
            case["machine"] = ser_machine(LAST["machine"])
        case["post"] = ser_boot(self)
        OUT.write(json.dumps(case) + "\n")
        raise
    est = r.estimate
    case["flow"] = ser_flow(r.flow)
    case["lapses"] = list(r.lapses)
    case["estimate"] = {
        "us": est.us,
        "tier": None if est.tier is None else int(est.tier),
        "unknown": est.unknown,
        "parts": [[p.name, p.us, int(p.tier)] for p in est.parts],
    }
    case["machine"] = ser_machine(r.machine)
    case["post"] = ser_boot(self)
    OUT.write(json.dumps(case) + "\n")
    return r


E.Boot.run = run
E.Machine = RecMachine


def pytest_sessionfinish(session, exitstatus):
    OUT.close()


# ---------------------------------------------------------------- the word-level log (Machine.execute, Executor.step)
import hashlib
from fenykl.dsp import machine as MM

LOG = open(os.environ.get("FK_LOG", "log.jsonl"), "w")
IDS = {"m": 0, "b": 0}
LAST_REGS, LAST_BOOT = {}, {}
DEPTH = {"n": 0}
REG_ORDER = ("G", "A", "B", "R", "F0", "F1", "F2", "F3", "L0", "L1", "L2", "L3", "U", "O")


def dump(x):
    return json.dumps(x, separators=(",", ":"))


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


def h(x):
    return hashlib.sha1(dump(x).encode()).hexdigest()[:16]


def bid(b):
    if not hasattr(b, "_fk_id"):
        IDS["b"] += 1
        b._fk_id = IDS["b"]
    return b._fk_id


_m_init = MM.Machine.__init__


def m_init(self, boot, carry=None, stream=None, trace=False):
    _m_init(self, boot, carry, stream, trace)
    IDS["m"] += 1
    self._fk_id = IDS["m"]
    kind = None if stream is None else ("engine" if type(stream).__name__ == "Engine" else type(stream).__name__)
    if kind == "_Transfers" and "test_dsp_machine.py::test_head" in CURRENT["test"]:
        self._fk_skip = True
    LOG.write(dump({"ev": "m", "test": CURRENT["test"], "mid": self._fk_id, "bid": bid(boot), "stream": kind,
                    "eid": getattr(stream, "_fk_id", None),
                    "trace": trace, "carry": ser_carry(carry), "boot": boot_state(boot), "backing": len(boot.dram.backing)}) + "\n")
    LAST_BOOT[bid(boot)] = h(boot_state(boot))
    LAST_REGS[self._fk_id] = h(regs_state(self))


def sync(self):
    """Emit full states that changed outside the datapath since the last record."""
    b = self.boot
    rs = regs_state(self)
    if h(rs) != LAST_REGS.get(self._fk_id):
        LOG.write(dump({"ev": "regs", "mid": self._fk_id, "state": rs}) + "\n")
    bs = boot_state(b)
    if h(bs) != LAST_BOOT.get(bid(b)):
        LOG.write(dump({"ev": "boot", "bid": bid(b), "state": bs, "backing": len(b.dram.backing)}) + "\n")


def post(self, rec):
    rs, bs = regs_state(self), boot_state(self.boot)
    rec["regs"], rec["boot"] = rs, bs
    LAST_REGS[self._fk_id], LAST_BOOT[bid(self.boot)] = h(rs), h(bs)
    rec["lapses"] = list(self.lapses)
    LOG.write(dump(rec) + "\n")


_m_exec = MM.Machine.execute


def m_exec(self, index, word, t):
    if DEPTH["n"] or not hasattr(self, "_fk_id") or getattr(self, "_fk_skip", False):
        return _m_exec(self, index, word, t)
    sync(self)
    rec = {"ev": "x", "mid": self._fk_id, "i": index, "w": word.to_bytes().hex(), "t": t, "strict": self.strict,
           "ceiling": int(self.ceiling), "lapsesBefore": len(self.lapses)}
    try:
        rec["note"] = _m_exec(self, index, word, t)
    except Exception as e:  # noqa: BLE001
        rec["exc"] = [type(e).__name__, str(e)]
        post(self, rec)
        raise
    post(self, rec)
    return rec["note"]


_x_step = E.Executor.step


def x_step(self, job):
    m = self.datapath
    if DEPTH["n"] or not hasattr(m, "_fk_id") or not isinstance(m, MM.Machine):
        return _x_step(self, job)
    sync(m)
    rec = {"ev": "step", "mid": m._fk_id, "program": [w.to_bytes().hex() for w in job.program.words],
           "request": [[o, bytes(d).hex()] for o, d in job.local], "strict": self.strict,
           "branching": ser_branching(self.branching), "limit": self.limit}
    DEPTH["n"] += 1
    try:
        flow = _x_step(self, job)
    except Exception as e:  # noqa: BLE001
        rec["exc"] = [type(e).__name__, str(e)]
        DEPTH["n"] -= 1
        post(m, rec)
        raise
    DEPTH["n"] -= 1
    rec["flow"] = ser_flow(flow)
    post(m, rec)
    return flow


MM.Machine.__init__ = m_init
MM.Machine.execute = m_exec
E.Executor.step = x_step


# ---------------------------------------------------------------- the stream engine driven on its own (Engine.transfer, finish, lane_tier)
from fenykl.dsp import stream as SM

INSIDE = {"n": 0}
for _name, _cls, _meth in (("x", MM.Machine, "execute"), ("step", E.Executor, "step"), ("run", E.Boot, "run")):
    _f = getattr(_cls, _meth)

    def _wrap(*a, _f=_f, **k):
        INSIDE["n"] += 1
        try:
            return _f(*a, **k)
        finally:
            INSIDE["n"] -= 1

    setattr(_cls, _meth, _wrap)

_e_init = SM.Engine.__init__


def e_init(self, *a, **k):
    _e_init(self, *a, **k)
    IDS.setdefault("e", 0)
    IDS["e"] += 1
    self._fk_id = IDS["e"]
    if not INSIDE["n"]:
        LOG.write(dump({"ev": "e", "eid": self._fk_id, "test": CURRENT["test"]}) + "\n")


def eng_state(e):
    return [e.off, len(e.outstanding), int(e.cap), [[v.t, v.kind, list(v.regs), v.at] for v in e.events]]


def e_call(name):
    orig = getattr(SM.Engine, name)

    def call(self, *a):
        if INSIDE["n"] or not hasattr(self, "_fk_id"):
            return orig(self, *a)
        m = a[0] if a and isinstance(a[0], MM.Machine) else None
        if m is not None and hasattr(m, "_fk_id"):
            sync(m)
        args = list(a[1:] if m is not None else a)
        args = [ser_val(x) if isinstance(x, (Sv, Vec)) else x for x in args]
        rec = {"ev": "e." + name, "eid": self._fk_id, "mid": getattr(m, "_fk_id", None), "args": args, "strict": getattr(m, "strict", True)}
        INSIDE["n"] += 1
        try:
            r = orig(self, *a)
            rec["ret"] = None if r is None else int(r)
        except Exception as x:  # noqa: BLE001
            rec["exc"] = [type(x).__name__, str(x)]
            raise
        finally:
            INSIDE["n"] -= 1
            rec["eng"] = eng_state(self)
            if m is not None and hasattr(m, "_fk_id"):
                post(m, rec)
            else:
                LOG.write(dump(rec) + "\n")
        return r

    setattr(SM.Engine, name, call)


SM.Engine.__init__ = e_init
for _n in ("transfer", "finish", "lane_tier"):
    e_call(_n)
