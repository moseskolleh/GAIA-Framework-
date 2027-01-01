"""The framework's own rules, applied to data/ before anything is published.

gaia/tables.py has already refused what cannot be read: a missing file or
column, an empty cell, a number that is none, a row that is there twice. Here
the values are held against each other and against FRAMEWORK.md.

Both builders call `load`, which refuses to go on while `problems` returns
anything, so a broken table can never reach a user of either tool. `warnings`
lists what is allowed but should not be forgotten, such as ageing factors.
"""

import datetime
import re
import sys
from math import ceil, floor, log10

from . import tables

EPS = 1e-6
STALE_WARN, STALE_STOP = 18, 36         # months, ROADMAP.md step 1.1

GRADES, FLAGS = "ABCDE", ("F0", "F1", "F2+", "Not assessed")
TASK_CODES = ("L", "S", "H", "R")       # the engines and saved links know the classes by these

# Cells that the tools read as one word of a list: (table, name of the row, [(key, column, words)]).
CHOICES = (
    ("models", "model", (
        ("tier", "tier", tables.TIERS), ("cls", "capability_class", tables.CLASSES),
        ("openness", "openness", ("open", "closed")),
        ("arch", "architecture", ("dense", "MoE", "hybrid", "undisclosed")), ("status", "status", ("current", "legacy")),
        ("reasoning", "reasoning_mode", ("always", "optional", "mixed", "no")))),
    ("mitigation", "id", (
        ("who", "who_controls", ("User", "User/Provider", "Provider")),
        ("acts_on", "acts_on", ("energy", "carbon", "embodied", "uncertainty")),
        ("evidence_type", "evidence_type",
         ("measured", "modelled", "manufacturer", "not quantified", "no saving")))),
    ("equivalents", "id", (
        ("quantity", "quantity", ("Energy", "Carbon", "Water")),
        ("per_unit", "per_unit", ("1 kWh", "1 kg CO2e", "1 L", "1000 L")))),
    ("grading", "name", (("code", "class_code", TASK_CODES),)),
)

# Constants that a basis repeats, written as S=..., eta=... and u=...
REPEATED = (("serving_stack_s", r"\bS ?= ?"), ("eta_hw", r"\beta ?= ?"), ("utilisation_u", r"\bu ?= ?"))
FIGURE = r"(\d+(?:\.\d+)?(?:e\d+)?)"
# "0.24 Wh ... Converted at an assumed ~350 output tokens"
CONVERTED = re.compile(FIGURE + r" Wh\b.*?\bconverted at an assumed ~?" + FIGURE + r" output tokens", re.I | re.S)


def physics_rate(active_billions, constants):
    """§4.5 Tier-4 model: Wh per 1k output tokens at the IT boundary."""
    joules_per_token = 2.0 * active_billions * 1e9 / (
        constants["eta_hw"]["value"] * constants["utilisation_u"]["value"])
    return 1000.0 * joules_per_token / 3600.0 * constants["serving_stack_s"]["value"]


def declared_active(basis):
    """The A in a row's 'T4-physics(A=...)' marker, or None."""
    m = re.search(r"T4-physics\(A=(\d+(?:\.\d+)?)\)", basis)
    return float(m.group(1)) if m else None


def figures(x, mode=round, n=2):
    """x at n significant figures, rounded (round), down (floor) or up (ceil)."""
    place = 10.0 ** (n - 1 - floor(log10(x)))
    return mode(round(x * place, 9)) / place


def newest(today=None):
    """The last day that a date in the tables may name: that of this version, or of today when that is
    later, so that a new model does not have to wait for a release. A day more is for the time zones."""
    return max(tables.VERSION_DATE, ((today or datetime.date.today()) + datetime.timedelta(1)).isoformat())


def day(text, today=None):
    """What is wrong with a date in models.csv, or None. A year or a month alone is precise enough."""
    try:
        if not re.fullmatch(r"\d{4}(-\d\d){0,2}", text, re.ASCII):
            raise ValueError
        datetime.date.fromisoformat(text + "-01" * (2 - text.count("-")))
    except ValueError:
        return "must be a date such as 2026, 2026-09 or 2026-09-03, not %r" % text
    return "%s lies in the future" % text if text > newest(today)[:len(text)] else None


def converted(basis):
    """Wh per 1k output tokens that a basis works out from a figure per query, or None.

    Only a basis that names both numbers and says that it converts one with the
    other is read. Every other wording would need a guess."""
    m = CONVERTED.search(basis)
    return 1000.0 * float(m.group(1)) / float(m.group(2)) if m and float(m.group(2)) else None


def _bracket(out, where, what, lo, mid, hi):
    if not lo <= mid <= hi:
        out.append("%s: %s bounds do not bracket the central value (%s, %s, %s)"
                   % (where, what, lo, mid, hi))


def problems(t):
    """Everything wrong with a set of tables, as readable sentences."""
    out = []
    for table, name, choices in CHOICES:
        for row in t[table]:
            for key, column, words in choices:
                if row[key] not in words:
                    out.append("%s.csv %r: %s must be one of %s, not %r"
                               % (table, row[name], column, ", ".join(words), row[key]))
    for check in (_constants, _models, _regions, _facilities, _grading, _others, _defaults):
        check(out, t)
    return out


def _constants(out, t):
    for key, k in t["constants"].items():
        where = "constants.csv %r" % key
        if (k["low"] is None) != (k["high"] is None):
            out.append("%s: give both bounds or neither" % where)
        elif k["low"] is not None:
            _bracket(out, where, "the", k["low"], k["value"], k["high"])


def _models(out, t):
    c = t["constants"]
    for m in t["models"]:
        where = "models.csv %r" % m["model"]
        _bracket(out, where, "energy", m["lo"], m["e_out"], m["hi"])
        if m["e_out"] <= 0 or m["lo"] <= 0:
            out.append("%s: energy must be above zero" % where)
            continue
        custom, active, total = tables.is_custom(m), m["params_active"], m["params_total"]
        for field in ("vintage", "released"):
            allowed = field == "released" and (m[field] == "—" or custom and not m[field])
            if day(m[field]) and not allowed:
                out.append("%s: %s %s" % (where, field, day(m[field])))
        if m["ctx_tokens"] is None and m["ctx"] != "—":
            out.append("%s: context_window must look like 128K or 1.05M, or be — when undisclosed, "
                       "not %r" % (where, m["ctx"]))
        if (active or 1) <= 0 or (total or 1) <= 0:
            out.append("%s: the numbers of parameters must be above zero" % where)
        if m["arch"] == "MoE" and active and total and not active < total:
            out.append("%s: a mixture of experts needs fewer active than total parameters" % where)
        elif active and total and active > total:
            out.append("%s: more parameters are active than the model has" % where)
        if m["tier"] in tables.TIERS and m["cls"] in tables.CLASSES:
            _evidence(out, where, m, c, custom)


def _evidence(out, where, m, c, custom):
    """§4.5: the value, the bounds, the tier and the basis of a row have to tell one story."""
    e, declared = m["e_out"], declared_active(m["basis"])
    # A tier's band is a minimum width on each side. Rows may be wider.
    band = c["band_" + m["tier"].lower()]["value"]
    for side, ratio in (("low", e / m["lo"]), ("high", m["hi"] / e)):
        if ratio < band - EPS:
            out.append("%s: the %s bound is narrower than %s allows (needs ×/÷ %g, has %.3g)"
                       % (where, side, m["tier"], band, ratio))
    if m["tier"] == "T4":
        # A third and three times the value, rounded outwards.
        for side, stored, want in (("low", m["lo"], figures(e / band, floor)),
                                   ("high", m["hi"], figures(e * band, ceil))):
            if abs(stored - want) > EPS * want:
                out.append("%s: the %s bound of a T4 row is %g, the row stores %g" % (where, side, want, stored))
        if not (custom or m["anchored"] or declared):
            out.append("%s: the basis of a T4 row must say T4-physics(A=...) with the active parameters in "
                       "billions, or start with Class anchor (§4.5)" % where)
    if m["anchored"] and m["tier"] != "T4":
        out.append("%s: a class placeholder is T4 by definition" % where)
    if m["anchored"] and m["status"] == "current":
        allowed = [c["anchor_" + m["cls"].lower()]["value"]]
        if m["cls"] == "Frontier":
            allowed.append(c["anchor_frontier_fleet"]["value"])
        if e not in allowed:
            out.append("%s: a class anchor for %s must store %s, the row stores %s"
                       % (where, m["cls"], " or ".join("%g" % a for a in allowed), e))
    if declared:
        want = physics_rate(declared, c)
        # Stored at two significant figures. One unit in the second is rounding.
        unit = 10.0 ** (floor(log10(want)) - 1)
        if abs(e - figures(want)) > unit * (1 + EPS):
            out.append("%s: A=%s implies %.4g Wh per 1k tokens, the row stores %.4g" % (where, declared, want, e))
        if m["tier"] != "T4":
            out.append("%s: a physics-derived row is T4 by definition" % where)
        if m["params_active"] is not None and abs(m["params_active"] - declared) > EPS:
            out.append("%s: the basis says A=%s, params_active_b says %s" % (where, declared, m["params_active"]))
    for key, sign in REPEATED:
        for said in re.findall(sign + FIGURE, m["basis"]):
            if abs(float(said) / c[key]["value"] - 1) > EPS:
                out.append("%s: the basis says %s for %s, constants.csv says %g" % (where, said, key, c[key]["value"]))
    own = converted(m["basis"])
    if own and not 1 / band <= e / own <= band:
        # The boundary and the input tokens move the value, but not by more than the tier admits.
        out.append("%s: the basis converts to %.3g Wh per 1k tokens. The row stores %g, further off than the "
                   "×/÷ %g of %s" % (where, own, e, band, m["tier"]))


def _regions(out, t):
    for r in t["regions"]:
        where = "regions.csv %r" % r["region"]
        _bracket(out, where, "carbon intensity", r["ci_lo"], r["ci"], r["ci_hi"])
        _bracket(out, where, "EWIF", r["ewif_lo"], r["ewif"], r["ewif_hi"])
        if r["ci_lo"] <= 0 or r["ewif_lo"] < 0:
            out.append("%s: factors must be positive" % where)
        if age(r["vintage"]) is None:
            out.append("%s: the vintage must start with a year, not %r" % (where, r["vintage"]))
        elif r["vintage"][:4] > newest()[:4]:
            out.append("%s: vintage %s lies in the future" % (where, r["vintage"]))
        elif age(r["vintage"]) > STALE_STOP:
            out.append("%s: the factor is %d months old, and the limit is %d (ROADMAP.md step 1.1)"
                       % (where, age(r["vintage"]), STALE_STOP))


def _facilities(out, t):
    for f in t["facilities"]:
        where = "facilities.csv %r" % f["profile"]
        _bracket(out, where, "PUE", f["pue_lo"], f["pue"], f["pue_hi"])
        _bracket(out, where, "WUE", f["wue_lo"], f["wue"], f["wue_hi"])
        if f["pue_lo"] < 1.0:
            out.append("%s: a PUE below 1.0 is physically impossible" % where)
        if f["wue_lo"] < 0:
            out.append("%s: a WUE below 0 is physically impossible" % where)


def _grading(out, t):
    codes = [g["code"] for g in t["grading"]]
    for code in TASK_CODES:
        if codes.count(code) > 1:
            out.append("grading.csv: duplicate class code %r" % code)
        if code not in codes:
            out.append("grading.csv: the class code %r is missing" % code)
    for g in t["grading"]:
        where = "grading.csv %r" % g["name"]
        if not 0 < g["a"] < g["b"] < g["c"] < g["d"]:
            out.append("%s: the bands must increase from A to D" % where)
        if g["tin"] < 0 or g["tout"] <= 0:
            out.append("%s: the default token profile must be positive" % where)
        if not 0 <= g["out_min"] <= g["tout"] <= (g["out_max"] or float("inf")):
            out.append("%s: the default output lies outside the typical range" % where)


def _others(out, t):
    for e in t["equivalents"]:
        if e["factor"] <= 0:
            out.append("equivalents.csv %r: the factor must be positive" % e["id"])
    if [m["rank"] for m in t["mitigation"]] != list(range(1, len(t["mitigation"]) + 1)):
        out.append("mitigation.csv: ranks must run 1, 2, 3 … in file order")
    for g in t["guidance"]:
        odd = [x for x in g["grades"] if x not in GRADES] + [x for x in g["flags"].split("|") if x not in FLAGS]
        if odd:
            out.append("guidance.csv %r: no grade and no flag is called %s"
                       % (g["guidance"][:50], " or ".join(map(repr, odd))))
    # Every (grade, flag) pair must have exactly one line of guidance.
    for letter in GRADES:
        for flag in FLAGS:
            hits = [g for g in t["guidance"] if letter in g["grades"] and flag in g["flags"].split("|")]
            if len(hits) != 1:
                out.append("guidance.csv: %s with %s matches %d rows, not 1" % (letter, flag, len(hits)))


def _defaults(out, t):
    """Both tools open on these rows."""
    d = tables.DEFAULTS
    for value, table, key in ((d["model"], "models", "model"), (tables.CUSTOM_MODEL, "models", "model"),
                              (d["region"], "regions", "region"), (d["facility"], "facilities", "profile")):
        if value not in [row[key] for row in t[table]]:
            out.append("the default %r of gaia/tables.py is not in %s.csv" % (value, table))
    if any(m["model"] == d["model"] and m["status"] == "legacy" for m in t["models"]):
        out.append("the default %r is a legacy model in models.csv. Write the name of a current model into "
                   "DEFAULTS in gaia/tables.py, because both tools open with it" % d["model"])


def age(vintage, today=None):
    """Whole months from the end of a vintage year to the release, or None."""
    year = re.match(r"(20\d\d)", vintage)
    if not year:
        return None
    y, m, _ = (today or tables.VERSION_DATE).split("-")
    return max(0, (int(y) - int(year.group(1)) - 1) * 12 + int(m))


def warnings(t):
    """What a release may carry, but not in silence."""
    out, c = [], t["constants"]
    old = [r for r in t["regions"] if age(r["vintage"]) and age(r["vintage"]) > STALE_WARN]
    if old:
        out.append("%d of %d grid regions are more than %d months old. The oldest is dated %s."
                   % (len(old), len(t["regions"]), STALE_WARN, min(r["vintage"] for r in old)))
    dry = [r["region"] for r in t["regions"] if not r["ewif_source"]]
    if dry:
        out.append("%d of %d grid regions have no recorded source for the off-site water factor (P1): %s."
                   % (len(dry), len(t["regions"]), ", ".join(dry)))
    wide = [m["model"] for m in t["models"] if m["tier"] != "T4"
            and max(m["hi"] / m["e_out"], m["e_out"] / m["lo"])
            > 1.1 * c["band_" + m["tier"].lower()]["value"]]
    if wide:
        out.append("%d rows have wider bounds than their tier needs. Their basis should say why: %s."
                   % (len(wide), ", ".join(wide)))
    return out


def stop(who, found):
    raise SystemExit("%s: data validation failed\n%s"
                     % (who, "\n".join("  - " + p for p in found)))


def refuse(t, who):
    """Print the problems and stop, or return quietly."""
    found = problems(t)
    if found:
        stop(who, found)


def load(who):
    """Every table, checked. Stops the build with a readable list otherwise."""
    try:
        t = tables.everything()
    except tables.DataError as err:
        stop(who, err.found)
    refuse(t, who)
    for w in warnings(t):
        print("%s: note: %s" % (who, w), file=sys.stderr)
    return t
