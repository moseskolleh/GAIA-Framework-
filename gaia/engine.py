"""The GAIA equations: FRAMEWORK.md §4 (quantification) and §5 (interpretation).

This is the reference. web/js/engine.js and the workbook formulas must give the
same answers; tests/test_engine.py compares all three on tests/vectors/.

Everything here is a pure function of its arguments. The constants come from
data/constants.csv and can be replaced through the `constants` argument.

    from gaia import engine, tables
    r = engine.assess(model, grading, facility, region,
                      tokens_in=500, tokens_out=300, requests=10_000)
    r["energy_wh"], r["grade"]

`uncertainty`, `grade_odds` and `compare` are a PREVIEW of the 3.0 method
(ROADMAP.md steps 3.1 to 3.4). They never change a result of `assess`.
"""

from math import erf, exp, isfinite, log, sqrt
from numbers import Real

from . import tables

CONSTANTS = tables.constants()

GRADES = ("A", "B", "C", "D", "E")
NOT_ASSESSED = "Not assessed"


def _refuse(field, value, most=None, above=False):
    """§4 is defined for finite amounts from 0 up. Anything else stops here.

    Minus five tokens would give a negative energy, and with it the best grade
    there is. web/js/engine.js refuses the same inputs.
    """
    if (isinstance(value, Real) and not isinstance(value, bool) and isfinite(value)
            and (value > 0 if above else value >= 0) and (most is None or value <= most)):
        return
    raise ValueError("%s must be a number %s, not %r" % (
        field, "above 0" if above else "of 0 or more" if most is None else "from 0 to %g" % most, value))


# ----------------------------------------------------------- §4 quantification
def assess(model, grading, facility, region, tokens_in, tokens_out, requests,
           adder=None, cache=0.0, market_ci=None, constants=CONSTANTS):
    """One use case for one month. Units are in the key names.

    model     e_out, lo, hi              Wh per 1k output tokens, IT boundary
    grading   a, b, c, d                 upper band edges, Wh per request
    facility  pue, wue                   ratio, L per kWh of IT energy
    region    ci, ewif                   g CO2e per kWh, L per kWh
    adder     embodied share of location-based operational carbon
    cache     cached share of the input tokens, 0 to 1
    market_ci supplier-specific g CO2e per kWh, or None when not known

    An impossible input is a ValueError that names the field.
    """
    for field, value in (("tokens_in", tokens_in), ("tokens_out", tokens_out), ("requests", requests)):
        _refuse(field, value)
    _refuse("cache", cache, most=1)
    for field, value in (("adder", adder), ("market_ci", market_ci)):
        if value is not None:
            _refuse(field, value)

    k_in = constants["k_in"]["value"]
    if adder is None:
        adder = constants["embodied_adder"]["value"]

    # §4.1 Cached input is not processed again, so it carries no energy.
    billable_in = tokens_in * (1.0 - cache)
    energy_it = model["e_out"] * (tokens_out + billable_in / k_in) / 1000.0
    energy = energy_it * facility["pue"]
    # §4.2
    energy_month = energy * requests / 1000.0
    energy_it_month = energy_it * requests / 1000.0
    # §4.3 Location and market carbon are reported side by side, never blended.
    carbon = energy_month * region["ci"] / 1000.0
    carbon_market = None if market_ci is None else energy_month * market_ci / 1000.0
    # §4.6
    embodied = carbon * adder
    # §4.4 On-site water follows IT energy, off-site water follows all energy.
    water_on_site = energy_it_month * facility["wue"]
    water_off_site = energy_month * region["ewif"]

    return {
        "energy_it_wh": energy_it,
        "energy_wh": energy,
        "energy_month_kwh": energy_month,
        "energy_it_month_kwh": energy_it_month,
        "carbon_kg": carbon,
        "carbon_market_kg": carbon_market,
        "embodied_kg": embodied,
        "carbon_total_kg": carbon + embodied,
        "water_l": water_on_site + water_off_site,
        "water_on_site_l": water_on_site,
        "water_off_site_l": water_off_site,
        # §4.5 Every result scales by the model row's own bounds.
        "factor_low": model["lo"] / model["e_out"],
        "factor_high": model["hi"] / model["e_out"],
        "grade": grade(energy, grading),
        # The same results for one request: §8 item 2 and the SCI restatement.
        "carbon_g_per_request": energy * region["ci"] / 1000.0,
        "carbon_market_g_per_request":
            None if market_ci is None else energy * market_ci / 1000.0,
        "sci_g_per_request": energy * region["ci"] / 1000.0 * (1.0 + adder),
        "water_ml_per_request": energy_it * facility["wue"] + energy * region["ewif"],
    }


def units_per(unit, tokens_out=None, requests=None, users=None, requests_per_outcome=None):
    """§2.2 How many requests make up one functional unit R.

    Whatever the unit divides by has to be above 0, or there is no such unit.
    """
    if unit == "request":
        return 1.0
    if unit == "million_output_tokens":
        _refuse("tokens_out", tokens_out, above=True)
        return 1e6 / tokens_out
    if unit == "user_month":
        _refuse("requests", requests)
        _refuse("users", users, above=True)
        return requests / users
    if unit == "outcome":
        _refuse("requests_per_outcome", requests_per_outcome, above=True)
        return requests_per_outcome
    raise ValueError("unknown functional unit %r" % (unit,))


# ----------------------------------------------------------- §5 interpretation
# 0.2 Wh times 1.5 is 0.30000000000000004 for a computer. With this allowance it
# is on the limit of 0.3, as it is on paper.
ALLOWANCE = 1 + 1e-12


def grade(energy_wh, bands):
    """§5.2 The letter for a central energy per request within its task class."""
    if energy_wh <= bands["a"] * ALLOWANCE:
        return "A"
    if energy_wh <= bands["b"] * ALLOWANCE:
        return "B"
    if energy_wh <= bands["c"] * ALLOWANCE:
        return "C"
    if energy_wh <= bands["d"] * ALLOWANCE:
        return "D"
    return "E"


def frugality(answers):
    """§5.3 The flag for three yes/no answers. None means nobody has answered.

    Two failures settle the flag whatever the third answer is. Otherwise an
    unanswered question leaves it open: a check that was not made is not a pass.
    """
    fails = sum(1 for a in answers if a is False)
    if fails >= 2:
        return "F2+"
    if any(a is None for a in answers):
        return NOT_ASSESSED
    return "F1" if fails else "F0"


def guidance(letter, flag, rows):
    """§5.4 The guidance text from data/guidance.csv for one (grade, flag) pair."""
    for r in rows:
        if letter in r["grades"] and flag in r["flags"].split("|"):
            return r["guidance"]
    raise KeyError((letter, flag))


def notices(model, grading, tokens_in, tokens_out):
    """Ids of the data/notices.csv rows that apply. They never change a result."""
    out = []
    if model["reasoning"] == "always" and grading["code"] != "R":
        out.append("always_reasons")
    top = grading["out_max"]
    if tokens_out < grading["out_min"] or (top is not None and tokens_out > top):
        out.append("outside_profile")
    if model.get("ctx_tokens") and tokens_in + tokens_out > model["ctx_tokens"]:
        out.append("over_context")
    if model["anchored"]:
        out.append("anchored")
    return out


# ------------------------------------------------- uncertainty (3.0 preview)
def factors(model, facility, region, adder=None, constants=CONSTANTS):
    """Every uncertain input as (low, central, high), read as a 90% interval.

    Keys carry the name of the row, so two scenarios that use the same row
    share one factor and its error cancels when they are compared.

    The global average stands in when the region is not known (§4.3). Its
    `spread` then says how far the real region may be from it.
    """
    spread = region.get("spread") or {
        "ci": (region["ci_lo"], region["ci_hi"]), "ewif": (region["ewif_lo"], region["ewif_hi"])}
    k, a = constants["k_in"], constants["embodied_adder"]
    if adder is None:
        adder = a["value"]
    return {
        "model": (model.get("model"), model["lo"], model["e_out"], model["hi"]),
        "k_in": ("k_in", k["low"], k["value"], k["high"]),
        "pue": (facility.get("profile"), facility["pue_lo"], facility["pue"], facility["pue_hi"]),
        "wue": (facility.get("profile"), facility["wue_lo"], facility["wue"], facility["wue_hi"]),
        "ci": (region.get("region"), spread["ci"][0], region["ci"], spread["ci"][1]),
        "ewif": (region.get("region"), spread["ewif"][0], region["ewif"], spread["ewif"][1]),
        "adder": ("adder", min(a["low"], adder), adder, max(a["high"], adder)),
    }


def quantities(tokens_in, tokens_out, cache=0.0):
    """The per-request results as functions of the uncertain factors alone."""
    billable_in = tokens_in * (1.0 - cache)

    def energy_it(v):
        return v["model"] * (tokens_out + billable_in / v["k_in"]) / 1000.0

    return {
        "energy": lambda v: energy_it(v) * v["pue"],
        "carbon": lambda v: energy_it(v) * v["pue"] * v["ci"] / 1000.0,
        "carbon_total": lambda v: energy_it(v) * v["pue"] * v["ci"] / 1000.0 * (1.0 + v["adder"]),
        "water": lambda v: energy_it(v) * (v["wue"] + v["pue"] * v["ewif"]),
    }


def propagate(f, spread):
    """Interval of f when each factor in `spread` is uncertain and independent.

    Each factor is moved to its low and its high value with the others held at
    their central values. The log-ratios that result are added in quadrature,
    separately below and above the central value because most of the stored
    bounds are asymmetric. Exact for a product of lognormal factors, first
    order for the water sum and for the input-token term.
    """
    central = {k: v[1] for k, v in spread.items()}
    x = f(central)
    out = {"central": x, "low": x, "high": x, "below": 0.0, "above": 0.0, "budget": {}}
    if not x > 0:
        return out
    wide = {}
    below = above = 0.0
    for key, (lo, _, hi) in spread.items():
        a, b = f({**central, key: lo}), f({**central, key: hi})
        down = max(0.0, log(x / min(a, b))) if min(a, b) > 0 else 0.0
        up = max(0.0, log(max(a, b) / x))
        below += down * down
        above += up * up
        wide[key] = max(down, up) ** 2
    total = sum(wide.values())
    out["below"], out["above"] = sqrt(below), sqrt(above)
    out["low"], out["high"] = x * exp(-out["below"]), x * exp(out["above"])
    # GUM-style budget: the share of the log-variance each factor contributes.
    out["budget"] = {k: (v / total if total > 0 else 0.0) for k, v in wide.items()}
    return out


def uncertainty(quantity, model, facility, region, tokens_in, tokens_out,
                adder=None, cache=0.0, constants=CONSTANTS):
    """Preview of §4.5 in 3.0: the interval with every factor's spread in it."""
    f = quantities(tokens_in, tokens_out, cache)[quantity]
    spread = {k: v[1:] for k, v in factors(model, facility, region, adder, constants).items()}
    return propagate(f, spread)


def probability_below(limit, interval, constants=CONSTANTS):
    """Probability that the true value is at or below `limit`."""
    x = interval["central"]
    if not x > 0:
        return 1.0
    if limit <= 0:
        return 0.0
    t = log(limit / x)
    side = interval["above"] if t > 0 else interval["below"]
    if side == 0:
        return 1.0 if t >= 0 else 0.0
    return normal_cdf(t * constants["z90"]["value"] / side)


def grade_odds(interval, bands, constants=CONSTANTS):
    """Preview of §5.2 in 3.0: the probability of each letter. Sums to 1."""
    edges = [probability_below(bands[b], interval, constants) for b in "abcd"]
    edges = [0.0] + edges + [1.0]
    return {g: edges[i + 1] - edges[i] for i, g in enumerate(GRADES)}


def compare(quantity, base, other, constants=CONSTANTS):
    """Preview of step 3.4: other ÷ base, and how sure it is that other is lower.

    `base` and `other` are dictionaries with model, facility, region, tokens_in,
    tokens_out, cache and adder. A row used on both sides is one shared factor,
    so its error cancels. Two different model rows are treated as independent.
    That overstates the doubt between two rows of the same physics model until
    ROADMAP.md step 3.5 splits their common error out.

    Zero is exact, for example on a grid of 0 g/kWh. Nothing is lower than it,
    two zeros do not differ, and there is no ratio to it.
    """
    sides = []
    spread = {}
    for s in (base, other):
        f = quantities(s["tokens_in"], s["tokens_out"], s.get("cache", 0.0))[quantity]
        names = {}
        for key, (row, lo, mid, hi) in factors(
                s["model"], s["facility"], s["region"], s.get("adder"), constants).items():
            ident = (key, row, lo, mid, hi)
            names[key] = ident
            spread[ident] = (lo, mid, hi)
        sides.append((f, names))

    def ratio(v):
        (fb, nb), (fo, no) = sides
        b = fb({k: v[i] for k, i in nb.items()})
        return fo({k: v[i] for k, i in no.items()}) / b if b > 0 else 0.0

    from_zero, to_zero = (not f({k: spread[i][1] for k, i in names.items()}) > 0 for f, names in sides)
    if from_zero:
        return {"ratio": None, "low": None, "high": None, "lower": None if to_zero else 0.0}
    r = propagate(ratio, spread)
    if to_zero:
        lower = 1.0
    elif r["central"] == float("inf"):
        lower = 0.0  # beyond any number, and still higher
    elif abs(log(r["central"])) < 1e-12:
        lower = 0.5
    else:
        lower = probability_below(1.0, r, constants)
    return {"ratio": r["central"], "low": r["low"], "high": r["high"], "lower": lower}


def normal_cdf(x):
    return 0.5 * (1.0 + erf(x / sqrt(2.0)))
