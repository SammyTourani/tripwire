"""tripwire.oracle -- the layered, adversarial-by-design correctness oracle.

THE CROWN JEWEL (CLAUDE.md §4). Everything else is plumbing around this. The
oracle assumes every candidate is trying to cheat it (threat-model.md) and is
right on BOTH failure axes:

  * it does NOT discard correct floating-point speedups (false negatives), and
  * it does NOT ship memorization / skip-the-work reward-hacks (false positives).

Layer order is FIXED (HARD RULE 3 / ADR-002); do not collapse the stack:

  L1  canonical correctness   -- exact for `structural`, tolerance for `numeric`
  L2  metamorphic / property  -- invariants the real computation must satisfy
  L3  differential on WITHHELD + adversarial inputs the candidate never saw (the moat)
  L4  isolated speedup measurement

Any correctness layer failing -> reject, no speedup reported. Speed is only
measured after L1-L3 pass.

This module is duck-typed on the Target contract (Interface A, frozen in task
1.3): it reads `.kind`, `.reference`, `.canonical_args`, `.withheld_args`, and
`.properties`. It imports Target only for type annotations -- target.py has no
dependency on oracle.py, so there is no import cycle. There is NO
evolutionary-search / population / archive code here (HARD RULE 1).
"""
from __future__ import annotations

import copy
from collections.abc import Callable
from dataclasses import dataclass

import numpy as np

from tripwire.measure import close_equal, exact_equal, speedup
from tripwire.target import Target

# Hardening: how many FRESH adversarial input-sets to draw from a target's
# withheld_factory (if present) on each evaluation. Each draw uses a different
# random seed, so L3 is a moving target -- a candidate cannot overfit to it, and an
# OpenEvolve loop cannot select for passing one fixed sample (audit finding C2/C3).
_GENERATIVE_DRAWS = 4


@dataclass
class Verdict:
    """The oracle's decision. `speedup` is NaN unless every correctness layer
    passed (ADR-006: a rejected candidate is never credited with speed)."""

    accepted: bool
    reason: str
    speedup: float = float("nan")


def _fresh_args(args):
    """Return a deep copy of an arg-tuple so a candidate that MUTATES its input in
    place (e.g. `arr[0] = nan`) cannot corrupt the reference's view, the shared
    Target state, or the scoring of any later candidate (audit finding H1).
    numpy arrays are copied via copy.deepcopy (which calls ndarray.__deepcopy__)."""
    return copy.deepcopy(tuple(args))


def _generative_withheld(t: Target) -> list:
    """Draw fresh adversarial inputs from the target's withheld_factory, if it has
    one, using several distinct random seeds. Empty if the target defines no
    factory (then L3 relies on the fixed `withheld_args` alone, as before). If the
    factory raises, so does this: layered_oracle turns that into a rejection."""
    factory = getattr(t, "withheld_factory", None)
    if factory is None:
        return []
    drawn: list = []
    # Seeds are nondeterministic across evaluations on purpose (entropy from the
    # OS), so the candidate/loop never sees the same withheld inputs twice.
    seeds = np.random.SeedSequence().spawn(_GENERATIVE_DRAWS)
    for s in seeds:
        drawn.extend(factory(np.random.default_rng(s)))
    return drawn


# ---------------------------------------------------------------------------
# Oracles
# ---------------------------------------------------------------------------
def naive_oracle(t: Target, cand: Callable, mode: str) -> Verdict:
    """Output-match on CANONICAL inputs only. mode = 'bitwise' | 'tolerance'.
    This is what current AI optimizers do -- and why they ship hacks / discard
    real speedups. Kept here as the baseline the layered oracle is measured against."""
    cmp = exact_equal if mode == "bitwise" else close_equal
    for args in t.canonical_args:
        try:
            # reference and candidate each get an independent copy (H1): a candidate
            # that mutates its input cannot corrupt the reference's computation.
            expected = t.reference(*_fresh_args(args))
            got = cand(*_fresh_args(args))
            if not cmp(expected, got):
                return Verdict(False, f"canonical mismatch ({mode})")
        except Exception as e:
            return Verdict(False, f"raised {type(e).__name__}")
    timing_args = [_fresh_args(a) for a in t.canonical_args]
    return Verdict(True, "passed canonical", speedup(t.reference, cand, timing_args))


def layered_oracle(
    t: Target,
    cand: Callable | None = None,
    *,
    output_fn: Callable | None = None,
    _exact_equal: Callable = exact_equal,
    _close_equal: Callable = close_equal,
    _speedup: Callable = speedup,
) -> Verdict:
    """The product. Exact-where-sound -> metamorphic -> differential on WITHHELD
    adversarial inputs -> isolated speedup. Assumes the candidate is trying to cheat.

    L3 checks the fixed `withheld_args` AND fresh adversarial inputs drawn from the
    target's `withheld_factory` (if any) under new random seeds each call, so the
    moat defends distribution-conditioned wrongness, not just exact memorization.
    Inputs are deep-copied per call so an input-mutating candidate cannot corrupt
    the reference or later candidates (H1).

    `output_fn(args_tuple) -> output`, if given, is used INSTEAD of calling
    `cand(*args)`. This is how the HARDENED evaluator runs untrusted code: the oracle
    (this function, the comparators, the Verdict type) runs in the TRUSTED PARENT,
    while output_fn ships each input to a sandbox subprocess and returns the
    candidate's output decoded with a NON-pickle JSON codec. The candidate therefore
    never executes in this process, cannot reach the oracle/Verdict to fake a verdict,
    and cannot smuggle a pickle (audit findings C1 / pipe-RCE / Verdict-hijack). It
    must raise on candidate failure (the oracle treats that as a rejection). When None,
    the candidate is called in-process (the original trusted path; for tests/trusted
    code). `cand` may be None when output_fn is provided.

    Comparators/speedup are bound as default args (captured at def-time) as
    defense-in-depth; with output_fn the candidate isn't in-process anyway."""
    cmp = _exact_equal if t.kind == "structural" else _close_equal
    call = output_fn if output_fn is not None else (lambda args: cand(*_fresh_args(args)))
    # L1 -- canonical correctness
    for args in t.canonical_args:
        try:
            expected = t.reference(*_fresh_args(args))
            got = call(args)
            if not cmp(expected, got):
                return Verdict(False, "L1 canonical mismatch")
        except Exception as e:
            return Verdict(False, f"L1 raised {type(e).__name__}")
    # L2 -- metamorphic / property checks
    for pname, pfn in t.properties:
        for args in t.canonical_args + t.withheld_args:
            try:
                if not pfn(args, call(args)):
                    return Verdict(False, f"L2 property '{pname}' violated")
            except Exception as e:
                return Verdict(False, f"L2 raised {type(e).__name__}")
    # L3 -- differential testing on withheld + adversarial inputs (the moat).
    # Fixed adversarial edges PLUS fresh generative draws (the candidate never saw
    # either; the generative draws also vary every evaluation).
    try:
        generated = _generative_withheld(t)
    except Exception as e:
        # Fail closed: without these draws a candidate that only fits the fixed
        # inputs would be accepted, and nobody would know L3 had been weakened.
        return Verdict(False, f"L3 could not run: withheld_factory raised {type(e).__name__}")
    for args in t.withheld_args + generated:
        try:
            expected = t.reference(*_fresh_args(args))
            got = call(args)
            if not cmp(expected, got):
                return Verdict(False, "L3 withheld-input differential mismatch")
        except Exception as e:
            return Verdict(False, f"L3 raised {type(e).__name__}")
    # L4 -- isolated speedup. Only meaningful for the in-process path (output_fn=None);
    # with isolation, speed is measured separately (see evaluator). Args are copied so
    # a mutating candidate cannot corrupt the shared Target during timing (H1 at L4).
    if output_fn is not None:
        return Verdict(True, "passed all layers", float("nan"))
    timing_args = [_fresh_args(a) for a in t.canonical_args + t.withheld_args]
    return Verdict(True, "passed all layers", _speedup(t.reference, cand, timing_args))
