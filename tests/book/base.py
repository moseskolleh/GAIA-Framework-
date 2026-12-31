"""What the sheets have to show, worked out with gaia/engine.py, and small helpers."""

import decimal
import math

from common import close

from gaia import engine, tables

LEAST = 150000
TOL = 1e-9          # relative. The stored values have 12 figures
DASH = "–"
SHEETS = ("Start Here", "Assessment", "Inventory", "Scenario Compare", "Usage Log", "Mitigation", "Report", "Engine",
          "Model Database", "Region Factors", "Facility Profiles", "Grading", "Methodology & Sources",
          "Framework Comparison", "SDG & Reporting Map", "Glossary", "Changelog")
ANSWERS = ("necessity", "right_sizing", "token_discipline")
YES = {"Yes": True, "No": False, None: None}

MODELS = {m["model"]: m for m in tables.class_estimates() + tables.models()}
REGIONS = {r["region"]: r for r in tables.regions()}
FACILITIES = {f["profile"]: f for f in tables.facilities()}
TASKS = {g["name"]: g for g in tables.grading()}
TASKS.update({g["code"]: g for g in tables.grading()})
SCOPES = [d["name"] for d in tables.DEPLOYMENTS]
GLOBAL = tables.DEFAULTS["region"]
K = engine.CONSTANTS
FILE = {}           # what the processes share: path, book, stored values, model


# ---------------------------------------------------------- expected answers
def basis(m):
    if m["anchored"]:
        return "placeholder"
    if m["derived"]:
        return "derived"
    return "own" if m["model"] == tables.CUSTOM_MODEL else "published"


def spread_of(r):
    """The range of a region for the preview. The default row stands for every other one."""
    if r["region"] != GLOBAL:
        return {"ci": (r["ci_lo"], r["ci_hi"]), "ewif": (r["ewif_lo"], r["ewif_hi"])}
    return {k: (min(x[k] for x in REGIONS.values()), max(x[k] for x in REGIONS.values())) for k in ("ci", "ewif")}


def rows_of(use):
    """(model, grading, facility, region) of a use case with its own values in them."""
    m, f = dict(MODELS[use["model"]]), dict(FACILITIES[use["facility"]])
    r = dict(REGIONS[use["region"]])
    r["spread"] = spread_of(r)
    m["kind"] = basis(m)
    if use.get("own_e") is not None:
        width = K["band_" + use["own_tier"].lower()]["value"]
        m.update(e_out=use["own_e"], lo=use["own_e"] / width, hi=use["own_e"] * width, tier=use["own_tier"],
                 anchored=False, kind="own")
    for key in ("pue", "wue"):
        if use.get("own_" + key) is not None:
            f.update({key + end: use["own_" + key] for end in ("", "_lo", "_hi")})
    for key in ("ci", "ewif"):
        if use.get("own_" + key) is not None:
            r[key] = use["own_" + key]
            r["spread"][key] = (r[key], r[key])
    return m, TASKS[use["task"]], f, r


def tokens_of(use, g):
    return [g[k] if use.get(name) is None else use[name] for k, name in (("tin", "tokens_in"), ("tout", "tokens_out"))]


def assess(use):
    m, g, f, r = rows_of(use)
    tin, tout = tokens_of(use, g)
    return engine.assess(m, g, f, r, tin, tout, use["requests"], adder=use.get("adder"),
                         cache=use.get("cache") or 0.0, market_ci=use.get("market_ci"))


def flag_of(use):
    return engine.frugality([YES[use.get(k)] for k in ANSWERS])


def half_up(x, places):
    return decimal.Decimal("%.15g" % x).quantize(decimal.Decimal(1).scaleb(-places), decimal.ROUND_HALF_UP)


def figures(x, digits=3):
    if x == 0:
        return "0"
    places = digits - 1 - math.floor(math.log10(abs(x)))
    return "{:,.{}f}".format(half_up(x, places), max(0, places))


def in_words(x, unit, steps, like=None):
    """A headline number: steps = [(from, factor, unit)], the largest first. A
    bound stands in the unit of the value it belongs to, `like`."""
    leader = x if like is None else like
    shown = float(figures(leader).replace(",", ""))
    for start, factor, name in steps:
        if shown >= start and leader > 0:
            return "%s %s" % (figures(x * factor), name)
    return "0 " + unit


WH = ("Wh", [(1000, 1e-3, "kWh"), (0.01, 1, "Wh"), (0, 1e3, "mWh")])
KWH = ("kWh", [(1e9, 1e-9, "TWh"), (1e6, 1e-6, "GWh"), (1000, 1e-3, "MWh"), (0.1, 1, "kWh"), (0, 1e3, "Wh")])
KG = ("kg CO2e", [(1e9, 1e-9, "Mt CO2e"), (1000, 1e-3, "t CO2e"), (0.1, 1, "kg CO2e"), (0, 1e3, "g CO2e")])
LITRE = ("L", [(10000, 1e-3, "m³"), (0.1, 1, "L"), (0, 1e3, "mL")])


def change(new, old, sized=True):
    """What a cell for a relative change may show, for `either`. There can be two answers at a
    limit, such as a change of exactly 0.05%: there the last digit of a number decides."""
    if old == 0 and new > 0:
        return ["higher"]               # from zero there is no percentage
    x = new / old - 1 if old > 0 else 0.0
    return [_shown(x + step, sized) for step in ((0, -1e-13, 1e-13) if new else (0,))]


def _shown(x, sized):
    size = abs(x)
    if size < 0.0005:
        return "no change"
    if not sized:
        return "lower" if x < 0 else "higher"
    # It never says -100% while something is left.
    return math.copysign(math.trunc(size * 1000) / 1000, x) if 0.995 <= size < 1 else x


# --------------------------------------------------------------- small helpers
def agree(want, got, tol=TOL):
    """Numbers within the tolerance, everything else exactly."""
    return close(want, got, tol) if isinstance(want, (int, float)) and isinstance(got, (int, float)) else want == got


def same(checks, name, want, got, tol=TOL):
    checks(name, agree(want, got, tol), "expected %r, got %r" % (want, got))


def either(checks, name, wants, got):
    checks(name, any(agree(want, got) for want in wants), "expected %s, got %r" % (" or ".join(map(repr, dict.fromkeys(wants))), got))


def near(checks, name, want, got):
    checks(name, isinstance(got, (int, float)) and abs(want - got) <= 1e-9, "expected %r, got %r" % (want, got))


def three(checks, name, want, result, sheet, cells):
    for side, w, cell in zip(("low", "central", "high"), want, cells):
        same(checks, "%s, %s" % (name, side), w, result[sheet, cell])


def bounds(value, res):
    return (DASH,) * 3 if value is None else (value * res["factor_low"], value, value * res["factor_high"])


def label(sheet, cell):
    return FILE["book"][sheet][cell].value


def on_rows(sheet, columns, first, rows):
    """Changes that put `rows`, dictionaries of inputs, on a sheet."""
    return {(sheet, "%s%d" % (columns[k], first + i)): v for i, row in enumerate(rows) for k, v in row.items()}


def draw(r, model, more=()):
    """One use case with inputs from the whole allowed range."""
    pick = r.choice
    use = {"model": model, "task": pick(list(TASKS)), "region": pick(list(REGIONS)), "facility": pick(list(FACILITIES)),
           "requests": pick((0, 1, 777, 10000, 2.5e6, 1e12)), "deployment": pick(SCOPES + [None]),
           "tokens_in": pick((None, 0, 1, 850, 123456, 1e9)), "tokens_out": pick((None, 1, 90, 1234, 60000, 1e9)),
           "cache": pick((None, 0, 0.35, 0.8, 0.95, 1)), "adder": pick((None, None, 0, 0.1, 0.5, 1)),
           "market_ci": pick((None, 0, 12.5, 5000))}
    use.update({k: pick(("Yes", "Yes", "No", None)) for k in ANSWERS})
    if "own" in more:
        if r.random() < 0.4:
            use.update(own_e=pick((0.000001, 0.0123, 0.7, 10000)), own_tier=pick(tables.TIERS))
        for key, values in (("own_pue", (1, 1.33, 10)), ("own_wue", (0, 0.4, 100)), ("own_ci", (0, 95, 5000)), ("own_ewif", (0, 3.3, 1000))):
            use[key] = pick((None, None) + values)
        use.update(users=pick((None, 1, 40)), requests_per_outcome=pick((None, 0.001, 6)))
    return use
