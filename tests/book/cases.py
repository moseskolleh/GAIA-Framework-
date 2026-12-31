"""The Assessment and the Inventory sheet with several hundred sets of inputs."""

import collections
import itertools
import math
import random

from gaia import engine, tables
from gaia.workbook import assessment, chain, compare, inventory, mitigation, report
import gaia.workbook                                # noqa: F401  sets up openpyxl
from openpyxl.utils import get_column_letter

from book.base import (
    DASH, FACILITIES, FILE, GLOBAL, KG, KWH, LITRE, MODELS, REGIONS, SCOPES, TASKS, WH, assess, bounds, draw, figures, flag_of,
    in_words, label, near, on_rows, rows_of, same, three, tokens_of)

# ---------------------------------------------------------------- Assessment
INPUT_LABEL = {
    "name": "Name of the use case", "model": "Model", "task": "Task class", "requests": "Requests per month",
    "deployment": "Deployment", "region": "Region of the electricity grid", "facility": "Data centre",
    "tokens_in": "Input tokens per request", "tokens_out": "Output tokens per request", "cache": "Cached share of the input",
    "adder": "Embodied share", "market_ci": "Market-based carbon factor", "users": "People who use it each month",
    "requests_per_outcome": "Requests per finished outcome", "own_e": "Energy, measured or disclosed",
    "own_tier": "Evidence tier of that value", "own_pue": "Overhead of the building, PUE", "own_wue": "On-site water, WUE",
    "own_ci": "Carbon intensity of the grid", "own_ewif": "Off-site water, EWIF", "own_source": "Source of my own values",
    "necessity": "Necessity.", "right_sizing": "Right-sizing.", "token_discipline": "Token discipline."}
RESULT_LABEL = {
    "energy_wh": ("Energy per request", "Wh"), "energy_month_kwh": ("Energy per month", "kWh"),
    "carbon_kg": ("Operational carbon, location-based", "kg CO2e per month"),
    "carbon_range_kg": ("Same energy on the cleanest and the dirtiest grid", "kg CO2e per month"),
    "carbon_market_kg": ("Operational carbon, market-based", "kg CO2e per month"),
    "embodied_kg": ("Embodied carbon", "kg CO2e per month"),
    "carbon_total_kg": ("Total carbon, location-based and embodied", "kg CO2e per month"),
    "water_l": ("Water, total", "L per month"), "water_on_site_l": ("of which on site (WUE)", "L per month"),
    "water_off_site_l": ("of which off site (EWIF)", "L per month"),
    "sci_g_per_request": ("Software Carbon Intensity (SCI)", "g CO2e per request")}
UNIT_LABEL = {"request": "Per request", "million_output_tokens": "Per 1 million output tokens",
              "user_month": "Per user and month", "outcome": "Per finished outcome"}
QUANTITY = {"energy": ("Energy", "energy_wh", "Wh"), "carbon": ("Carbon, location-based", "carbon_g_per_request", "g CO2e"),
            "carbon_market": ("Carbon, market-based", "carbon_market_g_per_request", "g CO2e"),
            "sci": ("Carbon with embodied (SCI)", "sci_g_per_request", "g CO2e"),
            "water": ("Water", "water_ml_per_request", "mL")}
PREVIEW = {"p_energy": ("Energy", "energy", 1, "Wh"), "p_carbon": ("Carbon, location-based", "carbon", 1, "g CO2e"),
           "p_carbon_total": ("Carbon with embodied", "carbon_total", 1, "g CO2e"), "p_water": ("Water", "water", 1, "mL")}
EVERYDAY = ("led_hours", "ev_km", "phone_charges", "petrol_km")
OTHER_LABEL = {"grade": "Energy grade", "grade_bounds": "Grade at the low and at the high bound", "flag": "Fit-for-purpose check",
               "guidance": "Guidance", "notice_1": "Notices", "eq_led_hours": "Energy, about the same as", "eq_ev_km": "Energy, about the same as",
               "eq_phone_charges": "Energy, about the same as", "eq_petrol_km": "Carbon, about the same as", "eq_water": "Water, about the same as"}


def on_assessment(use):
    """Every input cell of the Assessment, blank where the use case says nothing."""
    return {("Assessment", "B%d" % row): use.get(key) for key, row in chain.INPUT_ROWS.items()}


def check_labels(checks):
    for key, row in chain.INPUT_ROWS.items():
        said = label("Assessment", "A%d" % row)
        checks("Assessment A%d is the label of %s" % (row, key), said.startswith(INPUT_LABEL[key]), said)
    R = assessment.RESULT_ROWS
    for key, (name, unit) in RESULT_LABEL.items():
        same(checks, "label of %s" % key, (name, unit), (label("Assessment", "A%d" % R[key]), label("Assessment", "E%d" % R[key])))
    for unit, title in UNIT_LABEL.items():
        same(checks, "title of %s" % unit, title, label("Assessment", "A%d" % R["unit_" + unit]))
        for q, (name, _, measure) in QUANTITY.items():
            r = R["%s_%s" % (unit, q)]
            checks("label of %s, %s" % (unit, q), R["unit_" + unit] < r <= R["unit_" + unit] + 5)
            same(checks, "label of %s, %s" % (unit, q), (name, measure), (label("Assessment", "A%d" % r), label("Assessment", "E%d" % r)))
    for key, name in OTHER_LABEL.items():
        same(checks, "label of %s" % key, name, label("Assessment", "A%d" % R[key]))
    for key, (name, _, _, unit) in PREVIEW.items():
        same(checks, "label of %s" % key, (name, unit), (label("Assessment", "A%d" % R[key]), label("Assessment", "E%d" % R[key])))
    for x in "ABCDE":
        same(checks, "label of the odds of %s" % x, "Probability of grade " + x, label("Assessment", "A%d" % R["odds_" + x]))
    heads = [label("Assessment", c + str(R["results"] + 2)) for c in "BCDEF"]
    same(checks, "heads of the results", ["Low", "Central", "High", "Unit", "Note"], heads)
    checks("the preview is called a preview of version 3.0", "Preview of version 3.0" in label("Assessment", "A%d" % R["preview"]))
    for e in tables.equivalents():
        if e["id"] in EVERYDAY:
            same(checks, "name of " + e["id"], e["equivalent"], label("Assessment", "E%d" % R["eq_" + e["id"]]))


def check_assessment(checks, name, use, r):
    """Every result cell of the Assessment for one valid use case."""
    m, g, f, region = rows_of(use)
    tin, tout = tokens_of(use, g)
    res, R = assess(use), assessment.RESULT_ROWS
    get = lambda key, c="C": r["Assessment", "%s%d" % (c, R[key])]
    cells = lambda key: ["%s%d" % (c, R[key]) for c in "BCD"]
    ids = engine.notices(m, g, tin, tout)
    same(checks, name + ": status", "OK. All inputs can be used." + (" See the notices beside the grade." if ids else ""), r["Assessment", "A6"])
    for key in RESULT_LABEL:
        if key != "carbon_range_kg":
            three(checks, "%s: %s" % (name, key), bounds(res[key], res), r, "Assessment", cells(key))
    unknown = use["region"] == GLOBAL and use.get("own_ci") is None
    cis = [x["ci"] for x in REGIONS.values()]
    for column, pick in (("B", min), ("D", max)):
        same(checks, "%s: carbon on another grid, %s" % (name, column),
             res["energy_month_kwh"] * pick(cis) / 1000 if unknown else DASH, get("carbon_range_kg", column))
    if unknown:
        clean = min(REGIONS.values(), key=lambda x: (x["ci"], x["ewif"]))["region"]
        dirty = max(REGIONS.values(), key=lambda x: x["ci"])["region"]
        note = get("carbon_range_kg", "F")
        checks(name + ": the note names both grids", "Low is %s, high is %s." % (clean, dirty) in note, note)
    for unit in UNIT_LABEL:
        try:
            times = engine.units_per(unit, tout, use["requests"], use.get("users"), use.get("requests_per_outcome"))
        except ValueError:
            times = None
        for q, (_, key, _) in QUANTITY.items():
            value = None if times is None or res[key] is None else res[key] * times
            three(checks, "%s: %s, %s" % (name, unit, q), bounds(value, res), r, "Assessment", cells("%s_%s" % (unit, q)))
    letters = [engine.grade(res["energy_wh"] * x, g) for x in (res["factor_low"], 1, res["factor_high"])]
    same(checks, name + ": grade", letters[1], get("grade", "B"))
    same(checks, name + ": grade range", letters, [get("grade_bounds", c) for c in "BCD"])
    flag = flag_of(use)
    same(checks, name + ": flag", flag, get("flag", "B"))
    same(checks, name + ": guidance", engine.guidance(letters[1], flag, tables.guidance()) + ".", get("guidance", "B"))
    texts = [tables.notices()[i]["text"] for i in ids] or ["None."]
    same(checks, name + ": notices", texts + [""] * (4 - len(texts)), [get("notice_%d" % k, "B") for k in range(1, 5)])
    base = {"Energy": res["energy_month_kwh"], "Carbon": res["carbon_kg"], "Water": res["water_l"]}
    everyday = {e["id"]: base[e["quantity"]] * e["factor"] / (1000 if e["id"] == "showers" else 1) for e in tables.equivalents()}
    for key in EVERYDAY:
        same(checks, "%s: %s" % (name, key), everyday[key], get("eq_" + key, "B"))
    key = "glasses" if res["water_l"] < 1000 else "showers"
    same(checks, name + ": water in everyday terms", everyday[key], get("eq_water", "B"))
    same(checks, name + ": its unit", next(e["equivalent"] for e in tables.equivalents() if e["id"] == key), get("eq_water", "E"))
    for key, (_, quantity, scale, _) in PREVIEW.items():
        i = engine.uncertainty(quantity, m, f, region, tin, tout, adder=use.get("adder"), cache=use.get("cache") or 0.0)
        three(checks, "%s: preview of %s" % (name, quantity), [i[x] * scale for x in ("low", "central", "high")], r, "Assessment", cells(key))
        if quantity == "energy":
            for x, p in engine.grade_odds(i, g).items():
                near(checks, "%s: odds of grade %s" % (name, x), p, get("odds_" + x, "B"))
    low, high = (in_words(res["energy_wh"] * res[x], *WH, like=res["energy_wh"]) for x in ("factor_low", "factor_high"))
    same(checks, name + ": headline", "One request uses about %s (%s to %s). One month: %s, %s (location-based) and %s of water. "
         "Energy grade %s, evidence tier %s." % (in_words(res["energy_wh"], *WH), low.split()[0], high, in_words(res["energy_month_kwh"], *KWH),
                                                 in_words(res["carbon_kg"], *KG), in_words(res["water_l"], *LITRE), letters[1], m["tier"]),
         r["Assessment", "A5"])


def assessments(checks, part, parts):
    """Every model, and inputs from the whole range, on the Assessment."""
    r = random.Random(100 + part)
    names = list(MODELS)
    for i, model in enumerate((names + names)[part::parts]):
        use = draw(r, model, more=("own",) if i % 3 else ())
        check_assessment(checks, "use case %d of part %d, %s" % (i, part, model), use, FILE["model"].run(on_assessment(use)))
    # An energy that is on the limit of a grade on paper, and a hair above it for a computer.
    for i, (g, k, pue) in enumerate(itertools.product(tables.grading(), "abcd", (1.1, 1.5))):
        if i % parts == part:
            use = dict(GOOD, task=g["name"], own_e=g[k] / pue, own_tier="T1", own_pue=pue, own_wue=1, tokens_in=0, tokens_out=1000)
            r = FILE["model"].run(on_assessment(use))
            check_assessment(checks, "on the limit of grade %s in %s, PUE %s" % (k.upper(), g["name"], pue), use, r)
            same(checks, "the limit of grade %s in %s belongs to it, PUE %s" % (k.upper(), g["name"], pue), k.upper(), r["Assessment", "B%d" % assessment.RESULT_ROWS["grade"]])
    # The allowance of the three engines is the same: gaia.engine.ALLOWANCE.
    for i, (g, (k, worse), (factor, on)) in enumerate(itertools.product(tables.grading(), zip("abcd", "BCDE"), ((1 + 5e-13, True), (1 + 3e-12, False)))):
        if i % parts == part:
            use = dict(GOOD, task=g["name"], own_e=g[k] * factor, own_tier="T1", own_pue=1, own_wue=1, tokens_in=0, tokens_out=1000)
            same(checks, "%s, the limit of grade %s times %r" % (g["name"], k.upper(), factor), k.upper() if on else worse,
                 FILE["model"].run(on_assessment(use))["Assessment", "B%d" % assessment.RESULT_ROWS["grade"]])


# (inputs that differ from a good use case, words of the status line)
GOOD = {"name": "Good", "model": "o3", "task": "Heavy", "region": "France", "facility": "On-premises (legacy)", "requests": 5000,
        "deployment": SCOPES[0]}
# The limits of the page and of FRAMEWORK.md, written out: (lowest, highest).
LIMITS = {"requests": (0, 1e12), "tokens_in": (0, 1e9), "tokens_out": (1, 1e9), "cache": (0, 1), "adder": (0, 1), "market_ci": (0, 5000),
          "users": (1, 1e12), "requests_per_outcome": (0.001, 1e12), "own_e": (0.000001, 10000), "own_pue": (1, 10),
          "own_wue": (0, 100), "own_ci": (0, 5000), "own_ewif": (0, 1000)}
BAD = [
    ({"model": None}, "Choose a model."), ({"model": "Nobody 1"}, "“Nobody 1” is not in the Model Database"),
    ({"model": "GPT*"}, "“GPT*” is not in the Model Database"), ({"model": "o?"}, "“o?” is not in"), ({"model": 3}, "“3” is not in"),
    ({"task": None}, "Choose a task class."), ({"task": "Huge"}, "Choose a task class."),
    ({"region": None}, "Choose a region"), ({"region": "Atlantis"}, "“Atlantis” is not in the region table"),
    ({"facility": None}, "Choose a facility profile"), ({"facility": "Barn"}, "“Barn” is not a facility profile"),
    ({"deployment": "Moon"}, "“Moon” is not a deployment path"), ({"requests": None}, "Enter the requests per month"),
    ({"own_e": 0.5}, "Choose the evidence tier"), ({"own_tier": "T2", "own_e": "x"}, "“x” is text. Type it as a number."), ({"own_e": 0.5, "own_tier": "T5"}, "Choose the evidence tier"),
    ({"necessity": "Maybe"}, "Answer “Necessity” with Yes or No"), ({"right_sizing": 1}, "Answer “Right-sizing”"),
    ({"token_discipline": "x"}, "Answer “Token discipline”"),
    ({"requests": -1, "region": "Atlantis"}, "Enter the requests per month"), ({"model": "Nobody 1", "requests": -1}, "“Nobody 1”"),
]


def invalid(checks):
    """A wrong input gives a sentence, a dash in every result cell and no grade."""
    outside = []
    for key, (low, high) in LIMITS.items():
        words = chain.LIMITS[key][2]
        extra = {"own_tier": "T1"} if key == "own_e" else {}
        for value in (low - max(1e-7, low / 1e3), high * 1.001, "12", "text"):
            outside.append((dict(extra, **{key: value}), "“%s” is text. Type it as a number." % value if isinstance(value, str) else words))
        for value in (low, high):
            use = dict(GOOD, **extra, **{key: value})
            check_assessment(checks, "%s at its limit %r" % (key, value), use, FILE["model"].run(on_assessment(use)))
    R, seen = assessment.RESULT_ROWS, set()
    for change_, words in BAD + outside:
        name = "bad input %s" % change_
        r = FILE["model"].run(on_assessment(dict(GOOD, **change_)))
        status = r["Assessment", "A6"]
        checks(name + ": the status line says it", status.startswith("Check this input. ") and words in status, status)
        checks(name + ": the headline gives no result", r["Assessment", "A5"].startswith("No result yet"), r["Assessment", "A5"])
        for key, row in R.items():
            for c in "BCD":
                cell = "%s%d" % (c, row)
                if FILE["book"]["Assessment"][cell].data_type != "f":
                    continue
                got = r["Assessment", cell]
                seen.add(cell)
                checks("%s: no result in %s" % (name, cell), got == ("" if key.startswith("notice") else DASH), repr(got))
        for o in compare.OPTIONS:
            checks("%s: option %d has no grade" % (name, o), r["Scenario Compare", compare.cell(o, "grade")] == DASH)
            checks("%s: option %d says why" % (name, o), "Correct" in r["Scenario Compare", compare.cell(o, "status")])
        for lever in mitigation.ROW:
            checks("%s: %s shows no change" % (name, lever), [r["Mitigation", mitigation.cell(lever, x)] for x in ("energy", "carbon", "water")] == [DASH] * 3)
        for x, row in mitigation.PLAN_ROW.items():
            checks("%s: no plan for %s" % (name, x), r["Mitigation", "B%d" % row] == r["Mitigation", "C%d" % row] == DASH)
    checks("the bad inputs reach every result cell", len(seen) >= 110, str(len(seen)))


# ----------------------------------------------------------------- Inventory
WEB_HEADS = ["Use case", "Model", "Task class", "Input tokens per request", "Output tokens per request", "Requests per month",
             "Deployment", "Region", "Facility", "Cached share of input", "Embodied share", "Market-based factor (g CO2e/kWh)",
             "Necessity", "Right-sizing", "Token discipline"]
ROW_HEADS = {
    "energy": "Energy per request (Wh)", "e_low": "Energy per month, low (kWh)", "e_mid": "Energy per month, central (kWh)",
    "e_high": "Energy per month, high (kWh)", "c_low": "Carbon per month, location-based, low (kg CO2e)",
    "c_mid": "Carbon per month, location-based, central (kg CO2e)", "c_high": "Carbon per month, location-based, high (kg CO2e)",
    "c_market": "Carbon per month, market-based (kg CO2e)", "embodied": "Embodied carbon per month (kg CO2e)",
    "water": "Water per month (L)", "grade": "Grade", "grades": "Grade, low to high", "flag": "Fit for purpose", "tier": "Evidence tier"}
SHORT = {"always_reasons": "The model always reasons: count hidden tokens.", "outside_profile": "Output length not typical for the class.",
         "over_context": "Tokens exceed the context window.", "anchored": "Class placeholder."}
BAD_ROW = [
    ({"model": "Nobody 1"}, "“Nobody 1” is not in the Model Database."), ({"model": "Claude*"}, "“Claude*” is not in"), ({"model": None}, "Choose a model."),
    ({"task": "Huge"}, "Choose a task class."), ({"region": None}, "Choose a region"), ({"region": "Atlantis"}, "“Atlantis” is not in"),
    ({"facility": "Barn"}, "“Barn” is not"), ({"requests": None}, "Enter the requests per month"), ({"requests": -1}, "Enter the requests per month"),
    ({"requests": "10"}, "“10” in Requests per month is text. Type it as a number."), ({"cache": "30 %"}, "“30 %” in Cached share of input is text"), ({"tokens_in": -1}, "Enter 0 to 1 billion input tokens"), ({"tokens_out": 0}, "Enter 1 to 1 billion output tokens"),
    ({"cache": 1.2}, "The cached share"), ({"adder": -0.1}, "The embodied share"), ({"market_ci": 5001}, "Enter g CO2e per kWh"),
    ({"deployment": "Moon"}, "Choose a deployment"), ({"necessity": "Maybe"}, "Answer Necessity with Yes or No"),
    ({"right_sizing": "x"}, "Answer Right-sizing"), ({"token_discipline": 0}, "Answer Token discipline")]


BREAKDOWN = {}      # (kind, name) -> row, found by the labels below the table of the Inventory


def find_breakdown():
    ws, kind = FILE["book"]["Inventory"], None
    kinds = {"Evidence tier": "tier", "Deployment": "path", "Grade": "grade", "Fit for purpose": "flag"}
    for r in range(inventory.LAST + 1, ws.max_row + 1):
        words = ws.cell(r, 1).value
        if words in kinds:
            kind = kinds[words]
        elif words and kind:
            BREAKDOWN[kind, words] = r


def row_answers(use):
    """What one row of the Inventory has to show."""
    m, g, _, region = rows_of(use)
    res, (tin, tout) = assess(use), tokens_of(use, g)
    low, high = res["factor_low"], res["factor_high"]
    a, b = (engine.grade(res["energy_wh"] * x, g) for x in (low, high))
    return {
        "status": "OK", "energy": res["energy_wh"], "e_low": res["energy_month_kwh"] * low, "e_mid": res["energy_month_kwh"],
        "e_high": res["energy_month_kwh"] * high, "c_low": res["carbon_kg"] * low, "c_mid": res["carbon_kg"], "c_high": res["carbon_kg"] * high,
        "c_market": DASH if res["carbon_market_kg"] is None else res["carbon_market_kg"], "embodied": res["embodied_kg"], "water": res["water_l"],
        "grade": res["grade"], "grades": a if a == b else "%s to %s" % (a, b), "flag": flag_of(use), "tier": m["tier"],
        "points": " ".join(SHORT[i] for i in engine.notices(m, g, tin, tout))}, res, m, region


def check_rows(checks, name, uses, r):
    """The rows, the totals and the breakdown of the Inventory and the Report on them."""
    C, first = inventory.COLUMN, inventory.FIRST + 1
    get = lambda key, row: r["Inventory", "%s%d" % (C[key], row)]
    made = []
    for i, use in enumerate(uses):
        want, res, m, region = row_answers(use)
        made.append((use, want, res, m, region))
        for key, value in want.items():
            same(checks, "%s, row %d, %s" % (name, first + i, key), value, get(key, first + i))
    total = {k: math.fsum(w[k] for _, w, _, _, _ in made) for k in ("e_low", "e_mid", "e_high", "c_low", "c_mid", "c_high", "embodied", "water")}
    market = [w["c_market"] for _, w, _, _, _ in made]
    total["c_market"] = DASH if DASH in market or not market else math.fsum(market)
    for key, value in total.items():
        same(checks, "%s: total of %s" % (name, key), value, get(key, inventory.TOTAL))
    n = len(made)
    same(checks, name + ": number of use cases", "Total: %d use case%s" % (n, "" if n == 1 else "s"), r["Inventory", "A%d" % inventory.TOTAL])
    grades = collections.Counter(w["grade"] for _, w, _, _, _ in made)
    same(checks, name + ": grades in the total", ", ".join("%s: %d" % (x, grades[x]) for x in "ABCDE"), get("grade", inventory.TOTAL))
    group = lambda test, key: math.fsum(w[key] for u, w, _, _, _ in made if test(u, w))
    part = lambda kind, x, c: r["Inventory", "%s%d" % (c, BREAKDOWN[kind, x])]
    for kind, names, of in (("tier", tables.TIERS, lambda u, w: w["tier"]), ("path", SCOPES + ["Not stated"], lambda u, w: u["deployment"] or "Not stated"),
                            ("grade", "ABCDE", lambda u, w: w["grade"]), ("flag", ("F0", "F1", "F2+", "Not assessed"), lambda u, w: w["flag"])):
        for x in names:
            here = lambda u, w: of(u, w) == x
            title = "%s: breakdown by %s, %s" % (name, kind, x)
            same(checks, title + ", label", x, label("Inventory", "A%d" % BREAKDOWN[kind, x]))
            same(checks, title + ", use cases", sum(1 for u, w, _, _, _ in made if here(u, w)), part(kind, x, "C"))
            if kind in ("tier", "path"):
                same(checks, title + ", energy", group(here, "e_mid"), part(kind, x, "D"))
            if kind == "tier":
                same(checks, title + ", share", group(here, "e_mid") / total["e_mid"] if total["e_mid"] else 0, part(kind, x, "E"))
            if kind == "path":
                same(checks, title + ", carbon", group(here, "c_mid"), part(kind, x, "E"))
                given = [w["c_market"] for u, w, _, _, _ in made if here(u, w)]
                same(checks, title + ", market-based", DASH if DASH in given or not given else math.fsum(given), part(kind, x, "F"))
    check_report(checks, name, made, total, r)


def check_report(checks, name, made, total, r):
    """The seven parts of the Report, filled from the Inventory."""
    W, get = report.ROW, lambda cell: r["Report", cell]
    for i, (use, want, res, m, region) in enumerate(made, 1):
        here, g = "%s: report, use case %d" % (name, i), TASKS[use["task"]]
        tin, tout = tokens_of(use, g)
        line = [use.get("name") or "Untitled use case", use["model"], use["task"], use["deployment"] or "Not stated", use["region"],
                use["facility"], "{:,.0f} / {:,.0f}".format(tin, tout), use["requests"]]
        same(checks, here + ", part 1", line, [get("%s%d" % (c, W["uses"] + i)) for c in "ABCDEFGH"])
        words = [line[0]]
        for key in ("energy_wh", "carbon_g_per_request", "carbon_market_g_per_request", "water_ml_per_request", "sci_g_per_request"):
            x = res[key]
            words.append("not provided" if x is None else "%s (%s to %s)" % (figures(x), figures(x * res["factor_low"]), figures(x * res["factor_high"])))
        words += [want["tier"], {"placeholder": "class placeholder"}.get(m["kind"], m["kind"])]
        same(checks, here + ", part 2", words, [get("%s%d" % (c, W["intensity"] + i)) for c in "ABCDEFGH"])
        same(checks, here + ", part 4", [line[0], want["grade"], want["grades"], want["flag"],
                                         engine.guidance(want["grade"], want["flag"], tables.guidance()) + "."],
             [get("%s%d" % (c, W["grades"] + i)) for c in "ABCDE"])
    n = len(made)
    for part in ("uses", "intensity", "grades"):
        after = get("A%d" % (W[part] + n + 1))
        checks("%s: report, %s stops after the last use case" % (name, part), after == "", repr(after))
    add = lambda key, side: DASH if any(x[2][key] is None for x in made) or not made else math.fsum(x[2][key] * (x[2][side] if side else 1) for x in made)
    factor = {"Wh": 1e-3, "kWh": 1, "MWh": 1e3, "GWh": 1e6, "g CO2e": 1e-3, "kg CO2e": 1, "t CO2e": 1e3, "mL": 1e-3, "L": 1, "m³": 1e3}
    for row, title, key in (("energy", "Energy", "energy_month_kwh"), ("carbon", "Operational carbon, location-based", "carbon_kg"),
                            ("market", "Operational carbon, market-based", "carbon_market_kg"), ("embodied", "Embodied carbon", "embodied_kg"),
                            ("water", "Water", "water_l"), ("on", "Water used on site", "water_on_site_l"), ("off", "Water used at power stations", "water_off_site_l")):
        at = W["total_" + row]
        same(checks, "report: label of " + row, title, label("Report", "A%d" % at))
        wide = [add(key, x) for x in ("factor_low", None, "factor_high")]
        unit = get("E%d" % at)
        if wide[1] == DASH:
            same(checks, "%s: report, %s is not provided" % (name, row), [DASH] * 4, [get("%s%d" % (c, at)) for c in "BCDF"])
            continue
        checks("%s: report, unit of %s" % (name, row), unit in factor, str(unit))
        for c, want in zip("BCDF", wide + [12 * wide[1]]):
            same(checks, "%s: report, %s, column %s" % (name, row, c), want, get("%s%d" % (c, at)) * factor.get(unit, 0))
    for i, tier in enumerate(tables.TIERS, 1):
        at = W["tiers"] + i
        same(checks, "%s: report, tier %s" % (name, tier), [tier] + [r["Inventory", "%s%d" % (c, BREAKDOWN["tier", tier])] for c in "CDE"],
             [get("%s%d" % (c, at)) for c in "ACDE"])
    for i, path in enumerate(SCOPES + ["Not stated"], 1):
        at = W["paths"] + i
        same(checks, "%s: report, %s" % (name, path), [path] + [r["Inventory", "%s%d" % (c, BREAKDOWN["path", path])] for c in "CDEF"],
             [get("%s%d" % (c, at)) for c in "ADEFG"])
    shown = [[get("%s%d" % (c, W["sources"] + i)) for c in "ABDE"] for i in range(1, report.SOURCES + 1)]
    seen = lambda key: list(dict.fromkeys(x[0][key] for x in made))
    want = [["Model energy", x, DASH if x == tables.CUSTOM_MODEL else MODELS[x]["vintage"] or DASH, MODELS[x]["energy_source"] or "No source given"] for x in seen("model")]
    want += [["Grid", x, REGIONS[x]["vintage"], REGIONS[x]["source"]] for x in seen("region")]
    want += [["Off-site water", x, DASH, REGIONS[x]["ewif_source"] or "No source recorded yet"] for x in seen("region")]
    want += [["Facility", x, DASH, FACILITIES[x]["source"]] for x in seen("facility")]
    want += [[""] * 4] * max(0, report.SOURCES - len(want))
    for i in range(report.SOURCES):
        same(checks, "%s: report, source %d" % (name, i + 1), [str(x) for x in want[i]], [str(x) for x in shown[i]])
    gaps = [get("A%d" % W["gap_%d" % i]) for i in range(1, len(report.GAPS) + 1)]
    for count, words in ((sum(1 for x in made if not x[0]["deployment"]), "no deployment"), (sum(1 for x in made if x[0]["market_ci"] is None), "market-based carbon factor"),
                         (sum(1 for x in made if x[1]["flag"] == "Not assessed"), "unanswered fit-for-purpose"),
                         (sum(1 for x in made if SHORT["always_reasons"] in x[1]["points"]), "that always reasons, but not the Reasoning class"),
                         (sum(1 for x in made if SHORT["over_context"] in x[1]["points"]), "more tokens per request than"),
                         (sum(1 for x in made if x[0].get("right_sizing") == "Yes" and not x[0].get("evidence")), "right-sizing question without a note"),
                         (sum(1 for x in made if x[0]["region"] == GLOBAL), "global average grid"),
                         (sum(1 for x in made if not REGIONS[x[0]["region"]]["ewif_source"]), "off-site water factor has no recorded source")):
        found = [x for x in gaps if words in x]
        said = len(found) == 1 and found[0].startswith("%d use case%s " % (count, "" if count == 1 else "s")) and "#" not in found[0]
        checks("%s: report, gap about %s" % (name, words), said if count else not found, str(found))


def inventories(checks, part):
    """39 random rows, all counted. Part 0 also mixes in wrong and blank rows."""
    r, C, first = random.Random(200 + part), inventory.COLUMN, inventory.FIRST + 1
    names = list(MODELS)
    r.shuffle(names)
    if part == 0:
        same(checks, "the headers the web page recognises", WEB_HEADS, [label("Inventory", "%s%d" % (get_column_letter(i), inventory.HEAD)) for i in range(1, 16)])
        for key, words in ROW_HEADS.items():
            same(checks, "header of %s" % key, words, label("Inventory", "%s%d" % (C[key], inventory.HEAD)))
        checks("the Inventory has room for 30 use cases", inventory.ROWS >= 30)
        checks("the Inventory reads no cell of the Assessment", not any(
            "Assessment!" in f for (s, _, _), f in FILE["model"].formulas.items() if s == "Inventory"))
        bad = [dict(GOOD, **x) for x, _ in BAD_ROW]
        good = [draw(r, x) for x in names[:5]]
        for i, use in enumerate(good):
            use.update(name="Good %d" % i, requests=100 * (i + 1))
        run = FILE["model"].run(on_rows("Inventory", C, first, good + [{}, {}] + bad))
        check_rows(checks, "with wrong rows", good, run)
        for i, (_, words) in enumerate(BAD_ROW, first + 7):
            status = run["Inventory", "%s%d" % (C["status"], i)]
            checks("wrong row %s" % BAD_ROW[i - first - 7][0], words in status, status)
            for key in ROW_HEADS:
                got = run["Inventory", "%s%d" % (C[key], i)]
                checks("wrong row %s: no %s" % (BAD_ROW[i - first - 7][0], key), got == DASH, repr(got))
        for key in list(ROW_HEADS) + ["status", "points"]:
            got = run["Inventory", "%s%d" % (C[key], first + 5)]
            checks("a blank row stays empty: " + key, got == "", repr(got))
        said = run["Inventory", "B%d" % inventory.TOTAL]
        checks("the totals say how many rows are left out", said.startswith("%d rows are left out of the totals." % len(bad)), said)
        gap = run["Report", "A%d" % report.ROW["gap_1"]]
        checks("the Report says it too", gap.startswith("%d rows of the Inventory cannot be computed" % len(bad)), gap)
        empty = FILE["model"].run()
        same(checks, "the example row does not count", ["Total: 0 use cases", 0, 0], [empty["Inventory", c + str(inventory.TOTAL)] for c in ("A", C["e_mid"], C["water"])])
        example = empty["Inventory", "%s%d" % (C["status"], inventory.FIRST)]
        checks("the example row says what it is", example.startswith("Example, not counted."), example)
        same(checks, "a report without use cases says so", "There is no use case yet. Fill in the sheet Inventory.", empty["Report", "A%d" % report.ROW["gap_1"]])
    uses = [dict(draw(r, x), name="Case %d" % i if i % 7 else None, evidence="Blind test of 200 answers" if i % 3 else None)
            for i, x in enumerate((names * 2)[:inventory.ROWS - 1])]
    if part % 2:
        for use in uses:
            use["market_ci"] = use["market_ci"] or 33
    check_rows(checks, "round %d" % part, uses, FILE["model"].run(on_rows("Inventory", C, first, uses)))
