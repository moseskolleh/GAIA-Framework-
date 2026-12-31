#!/usr/bin/env python3
"""The implementations of the GAIA equations have to agree.

    python3 tests/test_engine.py            the Python reference and the JavaScript engine
    python3 tests/test_engine.py --excel    the same, and then the formulas of the workbook

GAIA has one set of equations (FRAMEWORK.md §4 and §5) and ships it three times:
gaia/engine.py, web/js/engine.js and the formulas of GAIA_Assessment_Tool.xlsx.
A user who gets another answer from the spreadsheet than from the page has been
given two different frameworks.

Agreement alone would let all of them share one mistake, so three cases are
worked out by hand below, and tests/vectors/ holds the answers of the release.
"""

import argparse
import itertools
import math
import os
import random
import statistics
import traceback

from common import IMPOSSIBLE, IMPOSSIBLE_UNITS, PAGE, WORKBOOK, Checks, csv_rows, node
from gaia import engine, tables
import make_vectors

TOL = 1e-9          # relative. Both engines do the same steps in double precision
ODDS = 1e-12        # absolute, for shares and probabilities: their scale is 1
LEAST = 300000      # a full run makes about 409,000 checks
LEAST_WORKBOOK = 1000

QUANTITIES = ("energy", "carbon", "carbon_total", "water")
UNITS = ("request", "million_output_tokens", "user_month", "outcome")
FLAGS = ("F0", "F1", "F2+", "Not assessed")


# ------------------------------------------------------------ worked by hand
BY_HAND = [
    # 0.3 × (300 + 500/10) / 1000 = 0.105 Wh in the server, × 1.2 = 0.126 Wh.
    ("the default of both tools", {
        "model": {"e_out": 0.3, "lo": 0.1, "hi": 0.9},
        "grading": {"a": 0.3, "b": 1.0, "c": 3.0, "d": 10.0},
        "facility": {"pue": 1.2, "wue": 1.0}, "region": {"ci": 473, "ewif": 2.0},
        "tokens_in": 500, "tokens_out": 300, "requests": 10000,
        "adder": 0.25, "cache": 0.0, "market_ci": None,
    }, {
        "energy_it_wh": 0.105, "energy_wh": 0.126,
        "energy_month_kwh": 1.26, "energy_it_month_kwh": 1.05,
        "carbon_kg": 0.59598, "carbon_market_kg": None,             # 1.26 × 473 / 1000
        "embodied_kg": 0.148995, "carbon_total_kg": 0.744975,       # a quarter on top
        "water_on_site_l": 1.05, "water_off_site_l": 2.52, "water_l": 3.57,
        "factor_low": 1 / 3, "factor_high": 3.0, "grade": "A",
        "carbon_g_per_request": 0.059598, "carbon_market_g_per_request": None,
        "sci_g_per_request": 0.0744975, "water_ml_per_request": 0.357,
    }),
    # 60% of the input is cached: 1.2 × (4000 + 800/10) / 1000 = 4.896 Wh, × 1.54.
    ("a cached reasoning workload with a contract for clean power", {
        "model": {"e_out": 1.2, "lo": 0.4, "hi": 3.6},
        "grading": {"a": 3.0, "b": 10.0, "c": 30.0, "d": 100.0},
        "facility": {"pue": 1.54, "wue": 1.8}, "region": {"ci": 40, "ewif": 2.4},
        "tokens_in": 2000, "tokens_out": 4000, "requests": 50000,
        "adder": 0.4, "cache": 0.6, "market_ci": 12,
    }, {
        "energy_it_wh": 4.896, "energy_wh": 7.53984,
        "energy_month_kwh": 376.992, "energy_it_month_kwh": 244.8,
        "carbon_kg": 15.07968, "carbon_market_kg": 4.523904,
        "embodied_kg": 6.031872, "carbon_total_kg": 21.111552,
        "water_on_site_l": 440.64, "water_off_site_l": 904.7808, "water_l": 1345.4208,
        "factor_low": 1 / 3, "factor_high": 3.0, "grade": "B",
        "carbon_g_per_request": 0.3015936, "carbon_market_g_per_request": 0.09047808,
        "sci_g_per_request": 0.42223104, "water_ml_per_request": 26.908416,
    }),
    # 5 × (8000 + 2000/10) / 1000 = 41 Wh, × 1.8 = 73.8 Wh, above the last band.
    ("a heavy workload in an old building on a coal grid", {
        "model": {"e_out": 5.0, "lo": 2.5, "hi": 10.0},
        "grading": {"a": 1.0, "b": 3.0, "c": 10.0, "d": 30.0},
        "facility": {"pue": 1.8, "wue": 1.8}, "region": {"ci": 708, "ewif": 2.6},
        "tokens_in": 2000, "tokens_out": 8000, "requests": 100,
        "adder": 0.25, "cache": 0.0, "market_ci": None,
    }, {
        "energy_it_wh": 41.0, "energy_wh": 73.8,
        "energy_month_kwh": 7.38, "energy_it_month_kwh": 4.1,
        "carbon_kg": 5.22504, "carbon_market_kg": None,
        "embodied_kg": 1.30626, "carbon_total_kg": 6.5313,
        "water_on_site_l": 7.38, "water_off_site_l": 19.188, "water_l": 26.568,
        "factor_low": 0.5, "factor_high": 2.0, "grade": "E",
        "carbon_g_per_request": 52.2504, "carbon_market_g_per_request": None,
        "sci_g_per_request": 65.313, "water_ml_per_request": 265.68,
    }),
]


def same_result(checks, name, want, got, tol=TOL):
    """Two results of assess(), key by key, with no key more and no key less."""
    if not isinstance(got, dict) or set(want) != set(got):
        checks(name + ": the same keys", False, "expected %s, got %s" % (sorted(want), got))
        return
    for key in want:
        checks.close("%s: %s" % (name, key), want[key], got[key], tol)


def by_hand(checks):
    k = {"k_in": {"value": 10}}
    answers = node(k, [["assess", given] for _, given, _ in BY_HAND])
    for (name, given, want), js in zip(BY_HAND, answers):
        same_result(checks, "by hand, Python, " + name, want, engine.assess(constants=k, **given))
        same_result(checks, "by hand, JavaScript, " + name, want, js)


def preview_by_hand(checks):
    """The uncertainty preview for a request without input tokens.

    Then only the model row and the PUE are uncertain in the energy, and the
    formula of ROADMAP.md step 3.1 fits on four lines."""
    model = {"model": "x", "e_out": 1.2, "lo": 0.4, "hi": 3.6}
    facility = {"profile": "y", "pue": 1.2, "pue_lo": 1.09, "pue_hi": 1.54,
                "wue": 1.0, "wue_lo": 0.2, "wue_hi": 1.8}
    region = {"region": "z", "ci": 40, "ci_lo": 20, "ci_hi": 60, "ewif": 2.4, "ewif_lo": 1.2, "ewif_hi": 3.6}
    bands = {"a": 0.3, "b": 1.0, "c": 3.0, "d": 10.0}
    ln, middle = math.log, 0.432                                # 1.2 × 300 / 1000 × 1.2
    below = math.hypot(ln(3), ln(1.2 / 1.09))
    above = math.hypot(ln(3), ln(1.54 / 1.2))
    share = ln(3) ** 2 / (ln(3) ** 2 + ln(1.54 / 1.2) ** 2)     # the wider side of each counts
    bell = statistics.NormalDist().cdf
    k = {"k_in": {"value": 10, "low": 5, "high": 20}, "z90": {"value": 1.645},
         "embodied_adder": {"value": 0.25, "low": 0.1, "high": 0.5}}
    under_a = bell(1.645 * ln(0.3 / middle) / below)            # 0.3 lies below the middle
    under_b = bell(1.645 * ln(1.0 / middle) / above)
    case = {"model": model, "facility": facility, "region": region, "tokens_in": 0, "tokens_out": 300}

    ours = engine.uncertainty("energy", model, facility, region, 0, 300, constants=k)
    carbon = engine.uncertainty("carbon", model, facility, region, 0, 300, constants=k)
    js = node(k, [["uncertainty", "energy", case], ["uncertainty", "carbon", case],
                  ["gradeOdds", ours, bands]])
    for who, energy, co2, odds in (("Python", ours, carbon, engine.grade_odds(ours, bands, k)),
                                   ("JavaScript", js[0], js[1], js[2])):
        name = "preview by hand, %s: " % who
        checks.close(name + "low", middle * math.exp(-below), energy["low"], TOL)
        checks.close(name + "central", middle, energy["central"], TOL)
        checks.close(name + "high", middle * math.exp(above), energy["high"], TOL)
        checks.close(name + "share of the model row", share, energy["budget"]["model"], TOL)
        checks.close(name + "carbon, high", 0.432 * 0.04 * math.exp(math.hypot(above, ln(1.5))), co2["high"], TOL)
        checks.close(name + "carbon, low", 0.432 * 0.04 * math.exp(-math.hypot(below, ln(2))), co2["low"], TOL)
        checks.close(name + "chance of A", under_a, odds["A"], TOL)
        checks.close(name + "chance of B", under_b - under_a, odds["B"], TOL)


def zero_by_hand(checks):
    """Amounts, bounds and grids of exactly zero, where a ratio or a logarithm ends."""
    sure = {"model": "x", "e_out": 1.0, "lo": 1.0, "hi": 1.0}
    open_down = {"model": "y", "e_out": 1.0, "lo": 0.0, "hi": 2.0}
    facility = {"profile": "f", "pue": 1.0, "pue_lo": 1.0, "pue_hi": 1.0, "wue": 0.0, "wue_lo": 0.0, "wue_hi": 0.0}
    grid = lambda ci: {"region": "grid of %g" % ci, "ci": ci, "ci_lo": ci, "ci_hi": ci,
                       "ewif": 0.0, "ewif_lo": 0.0, "ewif_hi": 0.0}
    k = {"k_in": {"value": 10, "low": 10, "high": 10}, "z90": {"value": 1.645},
         "embodied_adder": {"value": 0.25, "low": 0.25, "high": 0.25}}
    case = lambda model, ci, t_out=1000: {"model": model, "facility": facility, "region": grid(ci),
                                          "tokens_in": 0, "tokens_out": t_out}
    interval = lambda x, below=0.0, above=0.0: {"central": x, "below": below, "above": above}
    none = {"ratio": None, "low": None, "high": None}
    wanted = [
        # 1.0 × 1,000 / 1,000 = 1 Wh, with nothing uncertain: no share of a spread of zero.
        ("nothing is uncertain", ["uncertainty", "energy", case(sure, 100)],
         {"central": 1.0, "low": 1.0, "high": 1.0, "below": 0.0, "above": 0.0, "budget": {"model": 0.0, "ci": 0.0}}),
        # A low bound of zero has no logarithm. Only the way up counts: 2 is once the double.
        ("a low bound of zero", ["uncertainty", "energy", case(open_down, 100)],
         {"central": 1.0, "low": 1.0, "high": 2.0, "below": 0.0, "above": math.log(2), "budget": {"model": 1.0, "ci": 0.0}}),
        ("a request without tokens", ["uncertainty", "energy", case(open_down, 100, 0)],
         {"central": 0.0, "low": 0.0, "high": 0.0, "budget": {}}),
        ("a limit above an amount of zero", ["probabilityBelow", 0.3, interval(0.0)], 1.0),
        ("a limit of zero", ["probabilityBelow", 0.0, interval(1.0, 1.0, 1.0)], 0.0),
        ("a limit below zero", ["probabilityBelow", -1.0, interval(1.0, 1.0, 1.0)], 0.0),
        ("a sure amount at the limit", ["probabilityBelow", 1.0, interval(1.0)], 1.0),
        ("a sure amount under the limit", ["probabilityBelow", 1.1, interval(1.0)], 1.0),
        ("a sure amount over the limit", ["probabilityBelow", 0.9, interval(1.0)], 0.0),
        # Zero is exact. Nothing is lower than it, and there is no ratio to it.
        ("from a dirty grid to a grid of zero", ["compare", "carbon", case(sure, 100), case(open_down, 0)],
         {"ratio": 0.0, "low": 0.0, "high": 0.0, "lower": 1.0}),
        ("from a grid of zero to a dirty grid", ["compare", "carbon", case(sure, 0), case(open_down, 100)], {**none, "lower": 0.0}),
        ("from a grid of zero to a grid of zero", ["compare", "carbon", case(sure, 0), case(open_down, 0)], {**none, "lower": None}),
        ("the energy on a grid of zero", ["compare", "energy", case(sure, 0), case(sure, 100, 500)],
         {"ratio": 0.5, "low": 0.5, "high": 0.5, "lower": 1.0}),
        ("the same thing twice", ["compare", "energy", case(open_down, 100), case(open_down, 100)],
         {"ratio": 1.0, "low": 1.0, "high": 1.0, "lower": 0.5}),
    ]
    python = {"uncertainty": lambda q, c: engine.uncertainty(q, c["model"], c["facility"], c["region"], c["tokens_in"], c["tokens_out"], constants=k),
              "probabilityBelow": lambda limit, given: engine.probability_below(limit, given, k),
              "compare": lambda q, base, other: engine.compare(q, base, other, k)}
    answers = node(k, [call for _, call, _ in wanted])
    for (name, call, want), js in zip(wanted, answers):
        for who, got in (("Python", python[call[0]](*call[1:])), ("JavaScript", js)):
            if isinstance(want, dict):                          # the keys that the case speaks of
                got = {key: got.get(key, "missing") for key in want}
                if want.get("budget"):
                    got["budget"] = {key: got["budget"].get(key) for key in want["budget"]}
            agree(checks, "at zero, %s, %s" % (who, name), want, got)


# ------------------------------------------------------------- golden vectors
def golden(checks):
    doc, k = make_vectors.load()
    tol, cases = doc["tolerance_relative"], doc["cases"]
    checks("vectors: a few hundred cases", len(cases) >= 200, str(len(cases)))
    checks("vectors: the tolerance is strict", tol <= 1e-9, repr(tol))
    kinds = {c["id"].rsplit("/", 1)[0] for c in cases} | {c["id"] for c in cases}
    for need in ("model/T1", "model/T2", "model/T3", "model/T4", "task", "facility", "region",
                 "cache/1", "edge/no tokens", "edge/no requests", "band/at a", "band/above d"):
        checks("vectors: they cover " + need, need in kinds)
    answers = node(k, [["assess", c["in"]] for c in cases])
    for c, js in zip(cases, answers):
        same_result(checks, "vector %s, Python" % c["id"], c["out"], engine.assess(constants=k, **c["in"]), tol)
        same_result(checks, "vector %s, JavaScript" % c["id"], c["out"], js, tol)


# ------------------------------------------- every row of the tables in use
ROW = {
    "model": ("model", "e_out", "lo", "hi", "reasoning", "ctx_tokens", "anchored"),
    "grading": ("code", "a", "b", "c", "d", "out_min", "out_max"),
    "facility": ("profile", "pue", "pue_lo", "pue_hi", "wue", "wue_lo", "wue_hi"),
    "region": ("region", "ci", "ci_lo", "ci_hi", "ewif", "ewif_lo", "ewif_hi", "spread"),
}


def design():
    """Each model row meets every region, and every pair of class and facility.

    The full product has about 50,000 combinations of the same few products.
    Here the regions and the pairs run side by side, and the start moves by one
    from model to model, so that over all models each region also meets each
    pair. Volumes are those of real use, from a thousand to ten million requests."""
    rng = random.Random(2026)
    regions, facilities, grades = tables.regions(), tables.facilities(), tables.grading()
    pairs = list(itertools.product(grades, facilities))
    for shift, model in enumerate(tables.models() + tables.class_estimates()):
        for i in range(max(len(regions), len(pairs))):
            grading, facility = pairs[i % len(pairs)]
            region = regions[(i + shift) % len(regions)]
            rows = {"model": model, "grading": grading, "facility": facility, "region": region}
            case = {kind: {key: row[key] for key in ROW[kind] if key in row} for kind, row in rows.items()}
            case.update(
                tokens_in=round(grading["tin"] * rng.choice((0, 0.2, 1, 5, 40))),
                tokens_out=max(1, round(grading["tout"] * rng.choice((0.1, 0.5, 1, 2, 8)))),
                requests=round(10 ** rng.uniform(3, 7)),
                cache=rng.choice((0.0, 0.0, 1.0, round(rng.random(), 3))),
                adder=rng.choice((None, round(rng.uniform(0.1, 0.5), 3))),
                market_ci=rng.choice((None, 0.0, 24.0, 350.0)),
                users=rng.randrange(1, 5000), requests_per_outcome=rng.choice((0.5, 1, 12)))
            yield case


def python_answers(case, before):
    """What the reference says about one case, in the order of js_calls()."""
    c = dict(case)
    users, per_outcome = c.pop("users"), c.pop("requests_per_outcome")
    rows = {key: c[key] for key in ("model", "facility", "region", "tokens_in", "tokens_out", "adder", "cache")}
    yield engine.assess(**c)
    yield engine.notices(c["model"], c["grading"], c["tokens_in"], c["tokens_out"])
    yield {key: list(value) for key, value in
           engine.factors(c["model"], c["facility"], c["region"], c["adder"]).items()}
    for q in QUANTITIES:
        yield engine.uncertainty(q, **rows)
    interval = engine.uncertainty("energy", **rows)
    yield engine.grade_odds(interval, c["grading"])
    yield engine.probability_below(c["grading"]["b"], interval)
    for q in QUANTITIES:
        yield engine.compare(q, before, case)
    for unit in UNITS:
        yield engine.units_per(unit, c["tokens_out"], c["requests"], users, per_outcome)


def js_calls(case, before, interval):
    return ([["assess", case], ["notices", case], ["factors", case]]
            + [["uncertainty", q, case] for q in QUANTITIES]
            + [["gradeOdds", interval, case["grading"]],
               ["probabilityBelow", case["grading"]["b"], interval]]
            + [["compare", q, before, case] for q in QUANTITIES]
            + [["unitsPer", unit, case] for unit in UNITS])


NAMES = (["assess", "notices", "factors"] + ["uncertainty of " + q for q in QUANTITIES]
         + ["grade odds", "probability below"] + ["compare " + q for q in QUANTITIES]
         + ["units per " + u for u in UNITS])
CHANCE = ("budget", "lower", "below", "above")      # dimensionless, compared on a scale of 1


def agree(checks, name, want, got, chance=False):
    """Any two answers, with a failure that names the value and not the case only."""
    if isinstance(want, dict):
        ok = isinstance(got, dict) and set(want) == set(got)
        checks(name + ": the same keys", ok, "expected %s, got %s" % (sorted(want), got))
        for key in want if ok else ():
            agree(checks, "%s.%s" % (name, key), want[key], got[key], chance or key in CHANCE)
    elif isinstance(want, (list, tuple)):
        ok = isinstance(got, list) and len(want) == len(got)
        checks(name + ": the same length", ok, "expected %r, got %r" % (want, got))
        for i, value in enumerate(want if ok else ()):
            agree(checks, "%s[%d]" % (name, i), value, got[i], chance)
    elif chance and isinstance(want, float) and isinstance(got, (int, float)):
        checks(name, abs(want - got) <= ODDS + TOL * abs(want), "expected %r, got %r" % (want, got))
    else:
        checks.close(name, want, got, TOL)


def every_row(checks):
    cases = list(design())
    calls, answers = [], []
    for i, case in enumerate(cases):
        before = cases[i - 1]
        ours = list(python_answers(case, before))
        answers.append(ours)
        calls += js_calls(case, before, ours[3])
    theirs = node(engine.CONSTANTS, calls)
    checks("every call has an answer", len(theirs) == len(calls) == len(cases) * len(NAMES))
    for i, (case, ours) in enumerate(zip(cases, answers)):
        name = "case %d (%s, %s, %s, %s)" % (i, case["model"]["model"], case["grading"]["code"],
                                            case["region"]["region"], case["facility"]["profile"])
        for j, what in enumerate(NAMES):
            agree(checks, "%s: %s" % (name, what), ours[j], theirs[i * len(NAMES) + j],
                  chance=what in ("grade odds", "probability below"))
    covered(checks, cases)


def covered(checks, cases):
    """The design has to reach every row of the tables, counted from the files."""
    seen = {kind: {c[kind][ROW[kind][0]] for c in cases} for kind in ROW}
    for table, column, kind in (("models", "model", "model"), ("grading", "class_code", "grading"),
                                ("facilities", "profile", "facility"), ("regions", "region", "region")):
        missing = {r[column].strip() for r in csv_rows(table)} - seen[kind]
        checks("the design uses every row of %s.csv" % table, not missing, ", ".join(sorted(missing)))
    current = {r["model"].strip() for r in csv_rows("models") if r["status"] == "current"}
    for kind in ("grading", "facility", "region"):
        met = {}
        for c in cases:
            met.setdefault(c["model"]["model"], set()).add(c[kind][ROW[kind][0]])
        short = [m for m in current if met.get(m) != seen[kind]]
        checks("every current model meets every row of " + kind, not short, ", ".join(short[:3]))


# ------------------------------------------------------- impossible inputs
def as_json(value):
    """A number that JSON cannot hold, in the form that run_engine.js reads."""
    return {"number": str(value).replace("inf", "Infinity").replace("nan", "NaN")} \
        if isinstance(value, float) and not math.isfinite(value) else value


def both_refuse(checks):
    """What one engine refuses, the other one may not answer.

    test_properties.py checks the reference. Here the page has to agree with it,
    with a message that names the same field."""
    good = dict(BY_HAND[1][1])
    cases = [("assess", field, {**good, field: value}, value) for field, values in IMPOSSIBLE for value in values]
    calls = [["assess", {**given, field: as_json(value)}] for _, field, given, value in cases]
    units = [["unitsPer", unit, {k: as_json(v) for k, v in given.items()}] for unit, given, _ in IMPOSSIBLE_UNITS]
    answers = node(engine.CONSTANTS, calls + units + [["assess", good]])
    checks("JavaScript answers the case behind the impossible ones", answers[-1].get("grade") == "B", str(answers[-1]))
    wanted = [("assess() with %s = %r" % (field, value), field) for _, field, _, value in cases]
    wanted += [("unitsPer(%r, %r)" % (unit, given), field) for unit, given, field in IMPOSSIBLE_UNITS]
    for (name, field), js in zip(wanted, answers):
        threw = js.get("threw") if isinstance(js, dict) else None
        checks("JavaScript refuses " + name, threw is not None, "it answers %.120s" % (js,))
        checks("JavaScript names the field for " + name, threw is None or field in threw, str(threw))
    # The words say what would be right, and they are the same in both engines.
    python = {"assess": lambda given: engine.assess(**given), "unitsPer": lambda unit, given: engine.units_per(unit, **given)}
    for call, words in ((["assess", {**good, "tokens_in": -1}], "tokens_in must be a number of 0 or more, not -1"),
                        (["assess", {**good, "cache": 2}], "cache must be a number from 0 to 1, not 2"),
                        (["unitsPer", "user_month", {"tokens_out": 1, "requests": 10, "users": 0}], "users must be a number above 0, not 0")):
        try:
            said = "it answers %.80r" % (python[call[0]](*call[1:]),)
        except ValueError as err:
            said = str(err)
        checks("Python says: " + words, said == words, said)
        said = node(engine.CONSTANTS, [call])[0].get("threw")
        checks("JavaScript says: " + words, said == words, str(said))


# ------------------------------------------------- the rules of section 5
def rules(checks):
    """Flags, guidance and band edges: small enough to try every combination."""
    flags = list(itertools.product((True, False, None), repeat=3))
    wanted = []
    for answers in flags:
        no, open_ = answers.count(False), answers.count(None)
        wanted.append("F2+" if no >= 2 else "Not assessed" if open_ else "F1" if no else "F0")
    for answers, want, js in zip(flags, wanted, node(engine.CONSTANTS, [["frugality", list(a)] for a in flags])):
        checks("flag for %s, Python" % (answers,), engine.frugality(answers) == want, engine.frugality(answers))
        checks("flag for %s, JavaScript" % (answers,), js == want, str(js))

    rows = tables.guidance()
    pairs = list(itertools.product("ABCDE", FLAGS))
    for (letter, flag), js in zip(pairs, node(engine.CONSTANTS, [["guidance", x, f, rows] for x, f in pairs])):
        want = [r["guidance"].strip() for r in csv_rows("guidance")
                if letter in r["grades"] and flag in [f.strip() for f in r["flags"].split("|")]]
        checks("guidance for %s and %s: one row" % (letter, flag), len(want) == 1, str(want))
        checks("guidance for %s and %s, Python" % (letter, flag), [engine.guidance(letter, flag, rows)] == want)
        checks("guidance for %s and %s, JavaScript" % (letter, flag), [js] == want, str(js))

    # A band edge belongs to the better letter, and a hair above it does not. The last
    # digits of a computer are no hair: 0.2 times 1.5 is 0.30000000000000004 and still 0.3.
    for g in tables.grading():
        steps = [(g[k] * f, letter) for k, better, worse in zip("abcd", "ABCD", "BCDE")
                 for f, letter in ((1, better), (1 + 1e-9, worse), (1 - 1e-9, better), (1 + 1e-15, better), (1 + 4e-15, better), (1 + 5e-13, better), (1 + 3e-12, worse))]
        steps += [(0, "A")]
        steps += [(g[k] / pue * pue, letter) for k, letter in zip("abcd", "ABCD") for pue in (1.1, 1.2, 1.3, 1.5, 1.7)]
        for (x, want), js in zip(steps, node(engine.CONSTANTS, [["grade", x, g] for x, _ in steps])):
            checks("%s: %r Wh is %s, Python" % (g["name"], x, want), engine.grade(x, g) == want)
            checks("%s: %r Wh is %s, JavaScript" % (g["name"], x, want), js == want, str(js))

    points = [x / 8 for x in range(-80, 81)]
    bell = statistics.NormalDist().cdf
    for x, js in zip(points, node(engine.CONSTANTS, [["normalCdf", x] for x in points])):
        checks("normal distribution at %g, Python" % x, abs(engine.normal_cdf(x) - bell(x)) <= ODDS)
        checks("normal distribution at %g, JavaScript" % x, abs(js - bell(x)) <= ODDS, repr(js))


# --------------------------------------------------------------- the workbook
def workbook(checks):
    """tests/test_workbook.py on the committed file.

    Whatever is missing here is a failure. A check that was skipped looks to
    everybody else like a check that passed."""
    for path in (WORKBOOK, PAGE):
        checks("%s exists" % os.path.basename(path), os.path.exists(path),
               "build it with: make build")
    try:
        import formulas                                             # noqa: F401
    except Exception as err:
        checks("the package 'formulas' can be loaded", False,
               "%s. Install it with: pip install -r requirements-dev.txt" % err)
        return
    before, why = checks.count, ""
    try:
        import test_workbook
        test_workbook.run(checks)
    except (Exception, SystemExit) as err:
        why = "%s\n%s" % (err, traceback.format_exc(limit=-3))
    made = checks.count - before
    checks("tests/test_workbook.py runs to its end", not why, why)
    checks("the workbook test makes at least %d checks" % LEAST_WORKBOOK, made >= LEAST_WORKBOOK,
           "only %d were made" % made)


def main():
    args = argparse.ArgumentParser(description="Compare the implementations of the GAIA equations.")
    args.add_argument("--excel", action="store_true", help="also evaluate the formulas of the workbook")
    args = args.parse_args()
    checks = Checks()
    by_hand(checks)
    preview_by_hand(checks)
    zero_by_hand(checks)
    golden(checks)
    every_row(checks)
    both_refuse(checks)
    rules(checks)
    checks.at_least(LEAST)
    if args.excel:
        workbook(checks)
    return checks.report("engines")


if __name__ == "__main__":
    raise SystemExit(main())
