#!/usr/bin/env python3
"""The principles of FRAMEWORK.md as properties that hold for any input.

    python3 tests/test_properties.py

1. 10,000 random use cases, half of them built from the rows in data/, go
   through the reference engine. The seed is fixed, so a failure comes back.
2. The JavaScript engine answers the same use cases. What holds for one engine
   then holds for the page.
3. Input that makes no sense is refused.
4. A Monte Carlo run checks the closed form of the uncertainty preview
   (ROADMAP.md step 3.8), with the tolerances recorded below.
"""

import concurrent.futures
import math
import os
import random

from common import IMPOSSIBLE, IMPOSSIBLE_UNITS, Checks, close, node
from gaia import engine, tables

RUNS = 10000
TOL = 1e-9          # relative, for two ways to the same number
LEAST = 400000      # a full run makes about 560,000 checks

TOTALS = ("energy_month_kwh", "energy_it_month_kwh", "carbon_kg", "carbon_market_kg", "embodied_kg",
          "carbon_total_kg", "water_l", "water_on_site_l", "water_off_site_l")
RATES = ("energy_it_wh", "energy_wh", "carbon_g_per_request", "carbon_market_g_per_request",
         "sci_g_per_request", "water_ml_per_request", "factor_low", "factor_high", "grade")
QUANTITIES = ("energy", "carbon", "carbon_total", "water")
AMOUNTS = ("energy_wh", "energy_it_wh", "carbon_g_per_request", "sci_g_per_request", "water_ml_per_request")


# ----------------------------------------------------------- random use cases
def spread_around(rng, x, most):
    return x / rng.uniform(1, most), x, x * rng.uniform(1, most)


def random_rows(rng):
    """One row of each table, drawn wider than anything the tables hold."""
    lo, e, hi = spread_around(rng, 10 ** rng.uniform(-3, 2), 5)
    a = 10 ** rng.uniform(-3, 1)
    b = a * rng.uniform(1.01, 6)
    c = b * rng.uniform(1.01, 6)
    pue = rng.uniform(1.05, 2.5)
    wue_lo, wue, wue_hi = spread_around(rng, 10 ** rng.uniform(-2, 0.7), 4)
    ci_lo, ci, ci_hi = spread_around(rng, 10 ** rng.uniform(0.5, 3), 4)
    ew_lo, ew, ew_hi = spread_around(rng, 10 ** rng.uniform(-1, 1), 4)
    return {
        "model": {"model": "m%d" % rng.randrange(10 ** 9), "e_out": e, "lo": lo, "hi": hi,
                  "reasoning": rng.choice(("always", "no")), "ctx_tokens": rng.choice((None, 8000)),
                  "anchored": rng.random() < 0.5},
        "grading": {"code": rng.choice("LSHR"), "a": a, "b": b, "c": c, "d": c * rng.uniform(1.01, 6),
                    "out_min": 100, "out_max": rng.choice((None, 500))},
        "facility": {"profile": "f%d" % rng.randrange(10 ** 9), "pue": pue, "pue_lo": rng.uniform(1, pue),
                     "pue_hi": pue * rng.uniform(1, 2), "wue": wue, "wue_lo": wue_lo, "wue_hi": wue_hi},
        "region": {"region": "r%d" % rng.randrange(10 ** 9), "ci": ci, "ci_lo": ci_lo, "ci_hi": ci_hi,
                   "ewif": ew, "ewif_lo": ew_lo, "ewif_hi": ew_hi},
    }


def use_cases():
    rng = random.Random(20261225)
    known = {"model": tables.models() + tables.class_estimates(), "grading": tables.grading(),
             "facility": tables.facilities(), "region": tables.regions()}
    drop = ("basis", "source", "energy_source", "notes", "license", "desc")
    for i in range(RUNS):
        rows = random_rows(rng)
        if i % 2:
            rows = {kind: {k: v for k, v in rng.choice(table).items() if k not in drop}
                    for kind, table in known.items()}
        yield dict(
            rows,
            tokens_in=rng.choice((0, rng.randrange(1, 1000), rng.randrange(1000, 400000))),
            tokens_out=rng.choice((1, rng.randrange(1, 1000), rng.randrange(1000, 60000))),
            requests=rng.choice((1, rng.randrange(1, 10 ** rng.randrange(2, 9)))),
            cache=rng.choice((0.0, 1.0, rng.random(), rng.random())),
            adder=rng.choice((None, 0.0, rng.random())),
            market_ci=rng.choice((None, 0.0, rng.uniform(0, 900))))


# ----------------------------------------------------------------- properties
def assess(case, **change):
    return engine.assess(**{**case, **change})


def not_more(a, b):
    """a <= b, with room for the last bit of a double."""
    return a <= b * (1 + 1e-12)


def properties(checks, case, other, rng):
    """`other` is another use case, for the rows that get swapped in."""
    r = assess(case)

    def hold(name, ok):
        checks(name, ok, "" if ok else "%s with %r" % (r, case))

    def same(name, a, b, keys):
        hold(name, all(a[k] == b[k] for k in keys))

    # More work never costs less, and cached input never costs more.
    more_out = assess(case, tokens_out=case["tokens_out"] + rng.randrange(1, 5000))
    more_in = assess(case, tokens_in=case["tokens_in"] + rng.randrange(1, 5000))
    cached = assess(case, cache=case["cache"] + (1 - case["cache"]) * rng.random())
    all_cached, no_input = assess(case, cache=1.0), assess(case, tokens_in=0)
    for key in AMOUNTS:
        hold("more output tokens never mean less " + key, r[key] <= more_out[key])
        hold("more input tokens never mean less " + key, not_more(r[key], more_in[key]))
        hold("a higher cached share never means more " + key, not_more(cached[key], r[key]))
        hold("fully cached input costs the same as no input: " + key, close(all_cached[key], no_input[key], TOL))
    hold("more output tokens do cost energy", more_out["energy_wh"] > r["energy_wh"])

    # P2: the bounds bracket every result.
    hold("the bounds bracket the central value", 0 < r["factor_low"] <= 1 <= r["factor_high"])

    # P3: what varies independently stays separate.
    region = assess(case, region=other["region"])
    same("P3: the region never changes the energy, the on-site water or the grade", r, region,
         ("energy_it_wh", "energy_wh", "energy_month_kwh", "energy_it_month_kwh", "water_on_site_l",
          "factor_low", "factor_high", "grade"))
    facility = assess(case, facility=other["facility"])
    same("P3: the facility never changes the energy of the servers", r, facility,
         ("energy_it_wh", "energy_it_month_kwh", "factor_low", "factor_high"))
    for x, what in ((r, "this model"), (assess(case, model=other["model"]), "another model")):
        hold("P3: carbon intensity and water intensity do not depend on the model (%s)" % what,
             close(x["carbon_g_per_request"] * 1000 / x["energy_wh"], case["region"]["ci"], TOL)
             and close(x["water_off_site_l"] / x["energy_month_kwh"], case["region"]["ewif"], TOL)
             and close(x["water_on_site_l"] / x["energy_it_month_kwh"], case["facility"]["wue"], TOL)
             and close(x["energy_wh"] / x["energy_it_wh"], case["facility"]["pue"], TOL))

    # P4: totals follow the volume, rates and the grade do not.
    times = rng.choice((2, 3, 10, 1000))
    scaled = assess(case, requests=case["requests"] * times)
    same("P4: rates and grade do not depend on the volume", r, scaled, RATES)
    hold("P4: totals are proportional to the number of requests",
         all(close(None if r[k] is None else r[k] * times, scaled[k], TOL) for k in TOTALS))

    # P6: the market figure stands beside the location figure and changes nothing.
    market = assess(case, market_ci=case["region"]["ci"])
    same("P6: a market factor changes no other result", r, market,
         [k for k in r if not k.startswith("carbon_market")])
    hold("P6: with the grid's own factor both carbon figures are equal",
         market["carbon_market_kg"] == market["carbon_kg"]
         and market["carbon_market_g_per_request"] == market["carbon_g_per_request"])
    hold("P6: no market figure without a market factor",
         (r["carbon_market_kg"] is None) == (case["market_ci"] is None) == (r["carbon_market_g_per_request"] is None))
    same("the embodied share changes embodied carbon and the sums with it only", r, assess(case, adder=0.77),
         [k for k in r if k not in ("embodied_kg", "carbon_total_kg", "sci_g_per_request")])

    parts_add_up(hold, case, r, rng)
    grades(hold, case, r, rng)
    preview(hold, case, other, r)


def parts_add_up(hold, case, r, rng):
    n = case["requests"]
    hold("carbon plus embodied is the total", close(r["carbon_kg"] + r["embodied_kg"], r["carbon_total_kg"], TOL))
    hold("on-site plus off-site is all water", close(r["water_on_site_l"] + r["water_off_site_l"], r["water_l"], TOL))
    for rate, total in (("energy_wh", "energy_month_kwh"), ("energy_it_wh", "energy_it_month_kwh"),
                        ("carbon_g_per_request", "carbon_kg"), ("sci_g_per_request", "carbon_total_kg"),
                        ("water_ml_per_request", "water_l")):
        hold("%s times the requests is %s" % (rate, total), close(r[rate] * n / 1000, r[total], TOL))

    # §2.2: a rate per R times the number of R in a month is the month again.
    users, per_outcome = rng.randrange(1, 10 ** 5), rng.choice((0.25, 1, rng.uniform(0.01, 40)))
    count = {"request": n, "million_output_tokens": n * case["tokens_out"] / 1e6,
             "user_month": users, "outcome": n / per_outcome}
    for unit, how_many in count.items():
        requests = engine.units_per(unit, case["tokens_out"], n, users, per_outcome)
        hold("per %s and per month agree" % unit,
             close(r["energy_wh"] * requests * how_many / 1000, r["energy_month_kwh"], TOL))


def grades(hold, case, r, rng):
    bands = case["grading"]
    e = r["energy_wh"]
    less, more = e * rng.random(), e * rng.uniform(1, 50)
    hold("the grade never improves when the energy rises",
         engine.grade(less, bands) <= engine.grade(e, bands) <= engine.grade(more, bands))
    hold("the grade is the one of the central energy", r["grade"] == engine.grade(e, bands))
    ids = engine.notices(case["model"], bands, case["tokens_in"], case["tokens_out"])
    hold("notices are known and appear once", len(ids) == len(set(ids)) and set(ids) <= NOTICES)


NOTICES = set(tables.notices())


def preview(hold, case, other, r):
    """The 3.0 preview: intervals, odds and comparisons that stay consistent."""
    rows = {k: case[k] for k in ("model", "facility", "region", "tokens_in", "tokens_out", "adder", "cache")}
    central = {"energy": "energy_wh", "carbon": "carbon_g_per_request",
               "carbon_total": "sci_g_per_request", "water": "water_ml_per_request"}
    for q in QUANTITIES:
        i = engine.uncertainty(q, **rows)
        hold("the preview of %s keeps the central value" % q, close(i["central"], r[central[q]], TOL))
        hold("low <= central <= high for " + q, 0 < i["low"] <= i["central"] <= i["high"])
        hold("the complete interval of %s is no narrower than the model's" % q,
             not_more(i["low"], i["central"] * r["factor_low"])
             and not_more(i["central"] * r["factor_high"], i["high"]))
        shares = i["budget"].values()
        hold("the shares of the budget of %s add up to one" % q,
             min(shares) >= 0 and (abs(sum(shares) - 1) < 1e-9 or i["low"] == i["high"]))
        if q == "energy":
            hold("the grid has no share in the uncertainty of the energy (P3)",
                 i["budget"]["ci"] == i["budget"]["ewif"] == i["budget"]["wue"] == 0)
            odds = engine.grade_odds(i, case["grading"])
            hold("the chances of the grades add up to one",
                 abs(sum(odds.values()) - 1) < 1e-9 and min(odds.values()) >= 0)
            hold("the central value is as likely too high as too low",
                 abs(engine.probability_below(i["central"], i) - 0.5) < 1e-9)
    for q in ("energy", "water"):
        there, back = engine.compare(q, case, other), engine.compare(q, other, case)
        hold("a comparison read backwards is the inverse",
             close(there["ratio"] * back["ratio"], 1, TOL) and close(there["low"] * back["high"], 1, TOL)
             and abs(there["lower"] + back["lower"] - 1) < 1e-9)
        same = engine.compare(q, case, case)
        hold("a use case compared with itself is a tie",
             close(same["ratio"], 1, TOL) and same["lower"] == 0.5 and close(same["low"], same["high"], TOL))
    # The same rows on both sides are the same unknown, so their error cancels.
    longer = engine.compare("carbon", case, dict(case, tokens_out=case["tokens_out"] * 2, tokens_in=0, cache=0.0))
    plain = engine.compare("carbon", dict(case, tokens_in=0), dict(case, tokens_out=case["tokens_out"] * 2, tokens_in=0))
    hold("twice the output is twice the carbon, without any doubt",
         close(plain["ratio"], 2, TOL) and close(plain["low"], plain["high"], 1e-6) and plain["lower"] < 1e-9
         and longer["low"] <= longer["ratio"] <= longer["high"])


# ------------------------------------------------------------ both engines
def same_in_javascript(checks, cases):
    theirs = node(engine.CONSTANTS, [["assess", c] for c in cases])
    checks("JavaScript answers every use case", len(theirs) == len(cases))
    for case, js in zip(cases, theirs):
        ours = assess(case)
        wrong = [k for k in ours if not close(ours[k], js.get(k), TOL)] if js.keys() == ours.keys() else ["the keys"]
        checks("JavaScript gives the same result", not wrong,
               "" if not wrong else "%s differ: %s against %s with %r" % (wrong, ours, js, case))


# ---------------------------------------------------------- senseless input
def refused(checks):
    """§4 is defined for counts from 0 up and shares from 0 to 1.

    Without a check, -5 output tokens give a negative energy, and a negative
    energy gives the best grade there is."""
    m = next(x for x in tables.models() if x["model"] == tables.DEFAULTS["model"])
    good = {"model": m, "grading": tables.grading()[1], "facility": tables.facilities()[0],
            "region": tables.regions()[0], "tokens_in": 500, "tokens_out": 300, "requests": 1000,
            "adder": 0.25, "cache": 0.2, "market_ci": 40.0}
    checks("the use case itself is fine", assess(good)["energy_wh"] > 0)
    for field, values in IMPOSSIBLE:
        for value in values:
            says(checks, "assess() refuses %s = %r" % (field, value), field, assess, good, **{field: value})
    for unit, given, field in IMPOSSIBLE_UNITS:
        says(checks, "units_per(%r, %r) is refused" % (unit, given), field, engine.units_per, unit, **given)
    for field in ("tokens_in", "tokens_out", "requests"):
        checks("assess() takes %s = 0" % field, assess(good, **{field: 0})["energy_wh"] >= 0)
    checks("assess() takes every edge of the shares", all(
        assess(good, cache=c, adder=a, market_ci=ci)["energy_wh"] > 0
        for c in (0, 1) for a in (None, 0, 3) for ci in (None, 0)))
    checks.raises("no guidance for a letter that does not exist", KeyError, engine.guidance, "F", "F0", tables.guidance())
    checks.raises("no guidance for a flag that does not exist", KeyError, engine.guidance, "A", "F3", tables.guidance())


def says(checks, name, field, call, *args, **kwargs):
    """The refusal has to name the field, or nobody can correct it."""
    said = ""
    try:
        call(*args, **kwargs)
    except Exception as err:
        said = str(err)
    checks.raises(name, ValueError, call, *args, **kwargs)
    checks(name + ", by name", field in said, said)


# ------------------------------------------------- Monte Carlo (step 3.8)
SAMPLES = 100000

# How far the closed form may lie from the sampled percentiles. The sampler
# draws each factor from a lognormal distribution with its own width below and
# above the central value. The closed form is exact when both sides are equal
# and nothing is added. Over 400 random combinations of table rows the largest
# errors were: a bound 9% off with a known region and 17% with the global
# average, whose range runs from 1/16 to 1.5 times the central value; a chance
# 0.05 off for the grade, 0.08 for a comparison, 0.12 with the global average.
#
# An embodied share that a person enters far above its usual range leaves room
# only below it. The largest error of a bound was then 25%.
BOUND, BOUND_UNKNOWN, BOUND_SHARE = 0.10, 0.20, 0.25
CHANCE, CHANCE_UNKNOWN = 0.08, 0.13


# The inputs of the scenarios are written out (low, central, high) and are those of
# version 2.3.0. The comparison is about the mathematics, so a newer factor table
# has no say in it.
ENERGY = {"Mid": (0.1, 0.3, 0.9), "Small": (0.04, 0.12, 0.36), "own meter": (0.21 / 1.15, 0.21, 0.21 * 1.15)}
PUE_WUE = {"unknown": (1.09, 1.2, 1.54, 0.2, 1.0, 1.8), "cloud": (1.1, 1.15, 1.3, 0.4, 1.0, 1.8),
           "best cloud": (1.06, 1.09, 1.15, 0.1, 0.25, 0.5), "colocation": (1.35, 1.54, 1.8, 0.5, 1.8, 2.5),
           "old": (1.5, 1.8, 2.5, 0.5, 1.8, 3.0)}
CI_EWIF = {"France": (20, 40, 60, 1.2, 2.4, 3.6), "Germany": (300, 344, 390, 0.8, 1.6, 2.4),
           "Poland": (560, 620, 680, 0.8, 1.6, 2.4), "Brazil": (70, 96, 130, 1.2, 2.5, 4.0),
           "Norway": (15, 30, 45, 0.5, 1.1, 1.7), "Sweden": (15, 30, 45, 0.6, 1.2, 1.8),
           "Singapore": (420, 470, 520, 0.9, 1.7, 2.6), tables.DEFAULTS["region"]: (425, 473, 520, 1.0, 2.0, 4.0)}


def scenarios():
    m = {k: dict(zip(("model", "lo", "e_out", "hi"), (k,) + v)) for k, v in ENERGY.items()}
    f = {k: dict(zip(("profile", "pue_lo", "pue", "pue_hi", "wue_lo", "wue", "wue_hi"), (k,) + v))
         for k, v in PUE_WUE.items()}
    r = {k: dict(zip(("region", "ci_lo", "ci", "ci_hi", "ewif_lo", "ewif", "ewif_hi"), (k,) + v))
         for k, v in CI_EWIF.items()}
    anywhere, unknown, start = r[tables.DEFAULTS["region"]], f["unknown"], m["Mid"]
    anywhere["spread"] = {"ci": (30, 708), "ewif": (1.1, 2.6)}
    metered = m["own meter"]        # its narrow band leaves the other factors in charge

    def one(model, facility, region, tokens_in, tokens_out, cache=0.0, adder=None):
        return {"model": model, "facility": facility, "region": region, "tokens_in": tokens_in,
                "tokens_out": tokens_out, "cache": cache, "adder": adder}

    base = one(start, unknown, anywhere, 500, 300)
    yield "default", base, dict(base, region=r["France"])
    known = one(start, unknown, r["Germany"], 500, 300)
    yield "known region", known, dict(known, tokens_out=280)
    share = one(start, f["colocation"], r["Germany"], 500, 300, adder=1.0)
    yield "embodied share of 100%", share, dict(share, tokens_out=280)
    long_input = one(start, f["cloud"], r["Poland"], 100000, 500)
    yield "long input", long_input, dict(long_input, model=m["Small"], tokens_out=5000)
    yield "own meter", one(metered, f["old"], r["Brazil"], 2000, 1000, 0.3), \
        one(metered, f["best cloud"], r["Brazil"], 2000, 1500, 0.3)
    dry = one(metered, f["colocation"], r["Norway"], 0, 1000)
    yield "water of two parts", dry, dict(dry, region=r["Sweden"])
    yield "own meter, unknown region", one(metered, f["colocation"], anywhere, 100000, 5000), \
        one(metered, f["colocation"], r["Singapore"], 100000, 5000)


def simulate(job):
    """[(name, closed form, sampled, tolerance, relative)] for one scenario."""
    name, base, other = job
    rng, z90 = random.Random(name), engine.CONSTANTS["z90"]["value"]
    logs, sides = {}, []
    for s in (base, other):
        factors = engine.factors(s["model"], s["facility"], s["region"], s["adder"])
        # A row used on both sides is one unknown, so it is drawn once.
        ids = {key: (key,) + value for key, value in factors.items()}
        for ident in ids.values():
            _, _, lo, mid, hi = ident
            logs[ident] = (math.log(mid), math.log(mid / lo) / z90, math.log(hi / mid) / z90)
        sides.append((ids, engine.quantities(s["tokens_in"], s["tokens_out"], s["cache"])))
    drawn = [{q: [] for q in QUANTITIES} for _ in sides]
    for _ in range(SAMPLES):
        world = {}
        for ident, (mid, down, up) in logs.items():
            z = rng.gauss(0, 1)
            world[ident] = math.exp(mid + z * (down if z < 0 else up))
        for (ids, fs), values in zip(sides, drawn):
            own = {key: world[ident] for key, ident in ids.items()}
            for q in QUANTITIES:
                values[q].append(fs[q](own))

    out = []
    regions = {s["region"]["region"] for s in (base, other)}
    bands = tables.grading()[1]
    for q in QUANTITIES:
        i = engine.uncertainty(q, **base)
        xs = sorted(drawn[0][q])
        wide = q != "energy" and base["region"]["region"] == tables.DEFAULTS["region"]
        allowed = BOUND_SHARE if q == "carbon_total" and base["adder"] else BOUND_UNKNOWN if wide else BOUND
        for end, at in (("low", 0.05), ("high", 0.95)):
            out.append(("%s: %s of %s" % (name, end, q), i[end], xs[int(at * SAMPLES)], allowed, True))
        if q == "energy":
            odds = engine.grade_odds(i, bands)
            for letter in engine.GRADES:
                share = sum(engine.grade(x, bands) == letter for x in xs) / SAMPLES
                out.append(("%s: chance of grade %s" % (name, letter), odds[letter], share, CHANCE, False))
        # A change of region leaves the energy as it is. Such a tie counts half.
        wins = sum((b < a) + (b == a) / 2 for a, b in zip(drawn[0][q], drawn[1][q])) / SAMPLES
        wide = q != "energy" and tables.DEFAULTS["region"] in regions and len(regions) > 1
        out.append(("%s: chance that the other option has less %s" % (name, q),
                    engine.compare(q, base, other)["lower"], wins, CHANCE_UNKNOWN if wide else CHANCE, False))
    return out


def monte_carlo(checks):
    jobs = list(scenarios())
    with concurrent.futures.ProcessPoolExecutor(os.cpu_count()) as pool:
        for rows in pool.map(simulate, jobs):
            for name, closed, sampled, tolerance, relative in rows:
                off = abs(closed / sampled - 1) if relative else abs(closed - sampled)
                checks("Monte Carlo, " + name, off <= tolerance,
                       "closed form %.4g, sampled %.4g, allowed %.2f" % (closed, sampled, tolerance))


def main():
    checks = Checks()
    cases, rng = list(use_cases()), random.Random(1)
    for i, case in enumerate(cases):
        properties(checks, case, cases[i - 1], rng)
    same_in_javascript(checks, cases)
    checks.at_least(LEAST)
    refused(checks)
    monte_carlo(checks)
    return checks.report("properties")


if __name__ == "__main__":
    raise SystemExit(main())
