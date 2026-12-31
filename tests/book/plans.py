"""Scenario Compare, the Usage Log and Mitigation."""

import collections
import csv
import datetime
import json
import math
import os
import random
import subprocess

from common import HERE

from openpyxl.utils import get_column_letter

from gaia import engine, tables
from gaia.workbook import compare, mitigation, report, usage

from book.base import (
    DASH, FACILITIES, FILE, GLOBAL, MODELS, REGIONS, SCOPES, TASKS, agree, assess, basis, bounds, change, draw, either, figures, half_up, label,
    on_rows, rows_of, same, three, tokens_of)
from book.cases import LIMITS, on_assessment

# ---------------------------------------------------------- Scenario Compare
COMPARE_HEADS = {
    "energy": "Energy per request", "carbon": "Carbon per request, location-based", "carbon_market": "Carbon per request, market-based",
    "water": "Water per request", "sci": "Carbon with embodied, per request (SCI)", "e_month": "Energy per month",
    "c_month": "Carbon per month, location-based", "m_month": "Carbon per month, market-based", "embodied": "Embodied carbon per month",
    "w_month": "Water per month", "grade": "Energy grade", "d_energy": "Energy per request", "d_carbon": "Carbon per request, location-based",
    "d_water": "Water per request", "d_e_month": "Energy per month", "d_c_month": "Carbon per month, location-based",
    "d_w_month": "Water per month", "status": "Status", "model_name": "Model", "region_name": "Region", "facility_name": "Data centre"}
RESULT_OF = {"energy": "energy_wh", "carbon": "carbon_g_per_request", "carbon_market": "carbon_market_g_per_request", "water": "water_ml_per_request",
             "sci": "sci_g_per_request", "e_month": "energy_month_kwh", "c_month": "carbon_kg", "m_month": "carbon_market_kg",
             "embodied": "embodied_kg", "w_month": "water_l"}
OTHER = "The two figures rest on different evidence."
PLACEHOLDERS = {True: "Both models rest on the same class placeholder", False: "Both figures are class placeholders."}
HOST = "The new model has open weights"


def scenarios(checks, part):
    r, own, shared = random.Random(300 + part), compare.OWN, compare.SHARED
    for key, words in COMPARE_HEADS.items():
        same(checks, "Compare: label of %s" % key, words, label("Scenario Compare", "A%d" % compare.ROW[key]))
    # Two sentences that readers had asked for. The first is short, because its cell is narrow.
    model, get = tables.DEFAULTS["model"], lambda run, o, key: run["Scenario Compare", compare.cell(o, key)]
    run = FILE["model"].run(on_assessment(dict(draw(r, "Nobody 1"), task="Standard")))
    same(checks, "Compare: a wrong Assessment", ["Correct the Assessment first. Its row 6 says what is wrong."] * 4, [get(run, o, "status") for o in compare.OPTIONS])
    for requests in (0, 7):
        run = FILE["model"].run({**on_assessment(dict(draw(r, model), requests=requests)), ("Scenario Compare", "%s%d" % (compare.COLUMNS[2][0], compare.OWN["o_tokens_out"])): 1})
        same(checks, "Compare: the changes per request and per month are the same with %d requests" % requests, requests > 0, agree(get(run, 2, "d_energy"), get(run, 2, "d_e_month")))
    note = label("Scenario Compare", "%s%d" % (compare.NOTE, compare.ROW["d_e_month"]))
    checks("Compare: the note on the change per month says when it differs", "same number of requests, and more than 0" in note, note)
    names, pick = list(MODELS), r.choice
    for n in range(45):
        use = dict(draw(r, pick(names), more=("own",) if n % 2 else ()), requests=pick((1, 900, 1e6)))
        if use.get("own_pue") is None and n % 3 == 0:
            use["region"] = GLOBAL
        changes = on_assessment(use)
        common = {"task": pick((None, None, "Light", "Heavy")), "tokens_in": pick((None, 0, 5000)), "tokens_out": pick((None, 40, 3000)), "requests": pick((None, 7))}
        changes.update({("Scenario Compare", "B%d" % shared[k]): v for k, v in common.items()})
        base = dict(use)
        base["tokens_in"], base["tokens_out"] = tokens_of(use, TASKS[use["task"]])
        base.update({k: v for k, v in common.items() if v is not None})
        options, first = [], None
        for o in compare.OPTIONS:
            entry = {"title": "Option", "model": pick((None, pick(names), pick(names))) if o > 1 or n % 4 == 0 else None,
                     "region": pick((None, pick(list(REGIONS)), GLOBAL)) if o > 1 else None, "facility": pick((None, pick(list(FACILITIES)))) if o > 1 else None,
                     "cache": pick((None, 0, 0.6)), "market_ci": pick((None, 0, 250)), "o_task": pick((None, None, None, "Standard")),
                     "o_tokens_in": pick((None, None, 10)), "o_tokens_out": pick((None, None, 77)), "o_requests": pick((None, None, 5))}
            if o == 4 and n % 5 == 0:
                entry = dict.fromkeys(own)
            changes.update({("Scenario Compare", compare.COLUMNS[o][0] + str(own[k])): v for k, v in entry.items()})
            if not any(v is not None for v in entry.values()) and o > 1:
                options.append(None)
                continue
            case = dict(first or base)
            if o > 1:
                case.update({k: base[k] for k in ("task", "tokens_in", "tokens_out", "requests")}, market_ci=None)
            # A row of the table replaces the own values that stood for it.
            for key, values in (("model", ("own_e", "own_tier")), ("region", ("own_ci", "own_ewif")), ("facility", ("own_pue", "own_wue"))):
                if entry[key] is not None:
                    case.update({key: entry[key]}, **dict.fromkeys(values))
            case.update({k: entry[k] for k in ("cache", "market_ci") if entry[k] is not None})
            case.update({k[2:]: entry[k] for k in ("o_task", "o_tokens_in", "o_tokens_out", "o_requests") if entry[k] is not None})
            first = first or case
            options.append(case)
        run = FILE["model"].run(changes)
        check_options(checks, "comparison %d of part %d" % (n, part), options, run)


def check_options(checks, name, options, run):
    get = lambda o, key, side="": run["Scenario Compare", compare.cell(o, key, side)]
    one = None
    for o, case in enumerate(options, 1):
        here = "%s, option %d" % (name, o)
        if case is None:
            same(checks, here + " is not used", ["Not used", "", ""], [get(o, "status"), get(o, "energy"), get(o, "grade")])
            continue
        m, g, _, region = rows_of(case)
        res = assess(case)
        same(checks, here + ": status", "OK", get(o, "status"))
        for key, source in RESULT_OF.items():
            three(checks, "%s: %s" % (here, key), bounds(res[source], res), run, "Scenario Compare", [compare.cell(o, key, s) for s in ("low", "", "high")])
        letters = [engine.grade(res["energy_wh"] * x, g) for x in (res["factor_low"], 1, res["factor_high"])]
        same(checks, here + ": grades", letters, [get(o, "grade", s) for s in ("low", "", "high")])
        note = run["Scenario Compare", "B%d" % compare.ROW["note_%d" % o]]
        this = {"m": m, "res": res, "open": [region["region"] == GLOBAL and case.get(x) is None for x in ("own_ci", "own_ewif")],
                "same": (case["model"], case.get("own_e")), "names": engine.notices(m, g, case["tokens_in"], case["tokens_out"])}
        if o == 1:
            one = this
            checks(here + ": note about the placeholder", ("class placeholder" in note) == m["anchored"], note)
            continue
        alike = this["same"] == one["same"]
        sized = alike or m["kind"] == one["m"]["kind"]
        place, wet = (x == y for x, y in zip(this["open"], one["open"]))
        for key, source, ok in (("d_energy", "energy", sized), ("d_carbon", "carbon", sized and place), ("d_water", "water", sized and wet),
                                ("d_e_month", "e_month", sized), ("d_c_month", "c_month", sized and place), ("d_w_month", "w_month", sized and wet)):
            either(checks, "%s: %s" % (here, key), change(res[RESULT_OF[source]], one["res"][RESULT_OF[source]], ok), get(o, key))
        ranges = [(x["res"]["energy_wh"] * x["res"]["factor_low"], x["res"]["energy_wh"] * x["res"]["factor_high"]) for x in (this, one)]
        meet = ranges[0][0] <= ranges[1][1] and ranges[1][0] <= ranges[0][1]
        words = "Same model" if alike else "Yes" if meet else "No"
        checks(here + ": do the ranges overlap", get(o, "overlap").startswith(words), get(o, "overlap"))
        both = not alike and m["kind"] == one["m"]["kind"] == "placeholder"
        equal = both and m["e_out"] == one["m"]["e_out"]
        for words, wanted in ((OTHER, not sized), (PLACEHOLDERS[True], equal), (PLACEHOLDERS[False], both and not equal),
                              (HOST, not alike and m["openness"] == "open" and one["m"]["openness"] != "open"),
                              ("One of the two regions is not known", not place and not wet), ("One of the two grids is not known", not place and wet),
                              ("One of the two off-site water factors is not known", place and not wet),
                              ("Option 1 has the value 0", any(one["res"][RESULT_OF[x]] == 0 < res[RESULT_OF[x]] for x in ("carbon", "water", "e_month")))):
            checks("%s: note “%s”" % (here, words[:40]), (words in note) == wanted, note)


# ------------------------------------------------------------------ Usage Log
USAGE_HEADS = {"month": "Month", "name": "Use case", "model": "Model", "tokens_in": "Input tokens in the month", "tokens_out": "Output tokens in the month",
               "cached": "Of the input tokens: from the cache", "requests": "Requests in the month", "region": "Region", "facility": "Facility",
               "market_ci": "Market-based factor (g CO2e/kWh)", "e_low": "Energy, low (kWh)", "e_mid": "Energy, central (kWh)", "e_high": "Energy, high (kWh)",
               "c_low": "Carbon, location-based, low (kg CO2e)", "c_mid": "Carbon, location-based, central (kg CO2e)", "c_high": "Carbon, location-based, high (kg CO2e)",
               "c_market": "Carbon, market-based (kg CO2e)", "embodied": "Embodied carbon (kg CO2e)", "water": "Water (L)",
               "energy": "Energy per request (Wh)", "tier": "Evidence tier", "pue": "PUE used", "ci": "CI used (g CO2e/kWh)", "ewif": "EWIF used (L/kWh)"}
MONTH_HEADS = {"month": "Month", "rows": "Rows counted", "requests": "Requests", "e_low": "Energy, low (kWh)", "e_mid": "Energy, central (kWh)",
               "e_high": "Energy, high (kWh)", "c_low": "Carbon, location-based, low (kg CO2e)", "c_mid": "Carbon, location-based, central (kg CO2e)",
               "c_high": "Carbon, location-based, high (kg CO2e)", "water": "Water (L)", "energy": "Energy per request (Wh)"}
BAD_USAGE = [
    ({"month": None}, "Enter the month as a date"), ({"month": "January"}, "Enter the month as a date"), ({"model": "Nobody 1"}, "“Nobody 1” is not"),
    ({"tokens_in": None}, "Enter the input tokens"), ({"tokens_out": 0}, "Enter the output tokens"), ({"cached": 6000}, "more cached tokens than input"),
    ({"cached": -1}, "Enter the cached"), ({"requests": 0}, "Enter the requests"), ({"region": "Atlantis"}, "“Atlantis” is not"),
    ({"facility": None}, "Choose a facility"), ({"market_ci": -3}, "Enter g CO2e per kWh")]


def usages(checks, part):
    r, C, first = random.Random(400 + part), usage.COLUMN, usage.FIRST + 1
    for key, words in USAGE_HEADS.items():
        same(checks, "Usage Log: header of %s" % key, words, label("Usage Log", "%s%d" % (C[key], usage.HEAD)))
    for key, words in MONTH_HEADS.items():
        same(checks, "Usage Log: header of %s per month" % key, words, label("Usage Log", "%s%d" % (usage.MONTH_COLUMN[key], usage.MONTH_FIRST - 1)))
    # tests/test_page_headings.js reads this sheet, saved as CSV, the way the web page does. So the example has to look like the sheet.
    with open(os.path.join(HERE, "fixtures", "workbook-usage-log.csv"), encoding="utf-8", newline="") as f:
        saved = list(csv.reader(f))
    shown = lambda row: [label("Usage Log", "%s%d" % (get_column_letter(i), row)) or "" for i in range(1, len(saved[0]) + 1)]
    same(checks, "the example of a saved Usage Log: its headings", shown(usage.HEAD), saved[usage.HEAD - 1])
    same(checks, "the example of a saved Usage Log: its first row is the example of the sheet", [usage.EXAMPLE, usage.EXAMPLE_STATUS], [saved[usage.HEAD][1], saved[usage.HEAD][10]])
    below = [row for row in saved if row[0] == "Month"][1]
    same(checks, "the example of a saved Usage Log: the headings of the months", shown(usage.MONTH_FIRST - 1), below)
    checks("the example of a saved Usage Log: the title of the months", [label("Usage Log", "A%d" % usage.SUMMARY)] in [[row[0]] for row in saved], str(saved[-6:]))
    names, pick = list(MODELS), r.choice
    logs = []
    for i in range(usage.ROWS - 1 - len(BAD_USAGE)):
        tin = pick((0, 5000, 7.5e6))
        logs.append({"month": datetime.datetime(2026 + i % (4 if part else 3), 1 + r.randrange(12), 1 + r.randrange(28)), "name": "Case", "model": pick(names),
                     "tokens_in": tin, "tokens_out": pick((1, 4000, 9e6)), "cached": pick((None, 0, tin / 4)), "requests": pick((None, 1, 250)),
                     "region": pick(list(REGIONS)), "facility": pick(list(FACILITIES)), "market_ci": pick((0, 80)) if part else pick((None, 80))})
    good = {"month": datetime.datetime(2027, 5, 3), "name": "x", "model": "o3", "tokens_in": 5000, "tokens_out": 900, "region": "France", "facility": "On-premises (legacy)"}
    bad = [dict(good, **x) for x, _ in BAD_USAGE]
    run = FILE["model"].run(on_rows("Usage Log", C, first, bad + logs))
    get = lambda key, row: run["Usage Log", "%s%d" % (C[key], row)]
    months, everything = collections.defaultdict(list), []
    for i, log in enumerate(logs, first + len(bad)):
        m, f, region = MODELS[log["model"]], FACILITIES[log["facility"]], REGIONS[log["region"]]
        res = engine.assess(m, TASKS["S"], f, region, log["tokens_in"], log["tokens_out"], 1, market_ci=log["market_ci"],
                            cache=(log["cached"] or 0) / log["tokens_in"] if log["tokens_in"] else 0.0)
        e, c, low, high = res["energy_month_kwh"], res["carbon_kg"], res["factor_low"], res["factor_high"]
        want = {"status": "OK", "e_low": e * low, "e_mid": e, "e_high": e * high, "c_low": c * low, "c_mid": c, "c_high": c * high,
                "c_market": DASH if log["market_ci"] is None else res["carbon_market_kg"], "embodied": res["embodied_kg"], "water": res["water_l"],
                "energy": e * 1000 / log["requests"] if log["requests"] else DASH, "tier": m["tier"], "pue": f["pue"], "wue": f["wue"],
                "ci": region["ci"], "ewif": region["ewif"], "e_out": m["e_out"], "vintage": region["vintage"]}
        for key, value in want.items():
            same(checks, "Usage Log, round %d, row %d, %s" % (part, i, key), str(value) if key == "vintage" else value, str(get(key, i)) if key == "vintage" else get(key, i))
        months[log["month"].year, log["month"].month].append((log, want))
        everything.append((log, want))
    for i, (_, words) in enumerate(BAD_USAGE, first):
        checks("Usage Log, wrong row %s" % BAD_USAGE[i - first][0], words in get("status", i), get("status", i))
        checks("Usage Log, wrong row %s: no result" % BAD_USAGE[i - first][0], [get(k, i) for k in ("e_mid", "c_mid", "water", "tier")] == [DASH] * 4)
    sums = lambda rows, key: math.fsum(w[key] for _, w in rows)

    def per_request(rows):
        known = [(log, w) for log, w in rows if log["requests"]]
        return sums(known, "e_mid") * 1000 / sum(log["requests"] for log, _ in known) if known else DASH

    for key in ("e_low", "e_mid", "e_high", "c_low", "c_mid", "c_high", "embodied", "water"):
        same(checks, "Usage Log, round %d: total of %s" % (part, key), sums(everything, key), get(key, usage.TOTAL))
    market = [w["c_market"] for _, w in everything]
    same(checks, "Usage Log, round %d: market-based total" % part, DASH if DASH in market else math.fsum(market), get("c_market", usage.TOTAL))
    same(checks, "Usage Log, round %d: energy per request" % part, per_request(everything), get("energy", usage.TOTAL))
    said = run["Usage Log", "B%d" % usage.TOTAL]
    checks("Usage Log: the total counts the rows", said.startswith("Total of %d rows. %d rows are left out" % (len(logs), len(bad))), said)
    order = sorted(months)
    for i in range(usage.MONTHS):
        at = lambda key: run["Usage Log", "%s%d" % (usage.MONTH_COLUMN[key], usage.MONTH_FIRST + i)]
        if i >= len(order):
            checks("Usage Log: line %d of the months stays empty" % i, all(at(k) == "" for k in MONTH_HEADS))
            continue
        rows = months[order[i]]
        here = "Usage Log, round %d, month %d-%02d" % ((part,) + order[i])
        same(checks, here, (datetime.date(*order[i], 1) - datetime.date(1899, 12, 30)).days, at("month"))
        same(checks, here + ": rows", len(rows), at("rows"))
        same(checks, here + ": requests", sum(log["requests"] or 0 for log, _ in rows) or DASH, at("requests"))
        same(checks, here + ": energy per request", per_request(rows), at("energy"))
        for key in ("e_low", "e_mid", "e_high", "c_low", "c_mid", "c_high", "water"):
            same(checks, "%s: %s" % (here, key), sums(rows, key), at(key))
        top = max(sums(x, "e_mid") for x in list(months.values()) if sorted(months).index((x[0][0]["month"].year, x[0][0]["month"].month)) < usage.MONTHS)
        same(checks, here + ": bar", "█" * int(half_up(24 * sums(rows, "e_mid") / top, 0)), at("bar"))
    last = run["Usage Log", "A%d" % (usage.MONTH_LAST + 1)]
    checks("Usage Log: too many months are named", ("more months than this table" in last) == (len(order) > usage.MONTHS), last)
    empty = FILE["model"].run()
    same(checks, "Usage Log: the example does not count", [0, 0, ""], [empty["Usage Log", x] for x in (C["e_mid"] + str(usage.TOTAL), C["water"] + str(usage.TOTAL), "A%d" % usage.MONTH_FIRST)])


# ----------------------------------------------------------------- Mitigation
PAGE_RULES = r"""
const page = require(process.argv[1]);
const cases = JSON.parse(require("fs").readFileSync(0, "utf-8"));
const answers = cases.map(c => {
  const u = Object.assign(page.blankUseCase(), c.use);
  if (c.estimate) Object.assign(u, { model: "own", own_model: page.classEstimate(c.estimate) });
  const plain = page.leversFor(page.evaluate(u));
  const typed = page.leversFor(page.evaluate(Object.assign({}, u, { plan: c.typed })));
  const rows = plain.map((l, i) => l.id in c.typed ? typed[i] : l), plan = {};
  rows.forEach(l => { if (c.chosen.includes(l.id) && !l.why) plan[l.id] = l.value === undefined ? true : l.value; });
  const after = page.evaluate(page.withPlan(u, plan));
  return { levers: rows.map((l, i) => ({ id: l.id, suggested: plain[i].value, value: l.value, why: l.why, comparable: l.comparable,
      change: l.change, note: l.note, text: l.text, narrows: l.narrows })),
    now: page.evaluate(u).result, after: after.result, plan: Object.keys(plan) };
});
process.stdout.write(JSON.stringify({ limits: page.LIMITS, answers }));
"""
# What the Report says about the proof behind a measure, by the word in the table.
PROOF = {"measured": "Measured effect", "modelled": "Modelled effect", "not quantified": "Direction only", "no saving": "Better evidence, no saving",
         "manufacturer": "Manufacturer figure"}
SETS = {"right_size": "model", "reasoning_budget": "tokens", "clean_region": "region", "output_length": "tokens", "cache": "share", "sparse": "model"}


KINDS = collections.Counter()       # the notes beside the plans, by their last sentence


def levers(checks):
    """The rules of web/js/levers.js and the sheet Mitigation, for every model."""
    r = random.Random(500)
    pick, uses = r.choice, []
    estimates = {m["model"]: m["cls"] for m in tables.class_estimates()}
    names = [x for x in MODELS if x != tables.CUSTOM_MODEL]
    for i, model in enumerate(names * 2):
        use = draw(r, model)
        use.update(requests=pick((0, 1, 10000)), cache=pick((0, 0.35, 0.8)), adder=0.25, task=TASKS[use["task"]]["name"], deployment=pick(SCOPES))
        use["tokens_in"], use["tokens_out"] = tokens_of(use, TASKS[use["task"]])
        use["region"] = GLOBAL if i % 4 == 0 else use["region"]
        typed = {}
        if i >= len(names):
            some = {"right_size": pick(names), "sparse": pick(names), "clean_region": pick(list(REGIONS)), "cache": pick((0, 0.5, 1)),
                    "output_length": pick((1, 333, 5000)), "reasoning_budget": pick((1, 1500))}
            # The page knows a class estimate only as an entry of the user, not as a target.
            typed = {k: v for k, v in some.items() if r.random() < 0.5 and v not in estimates}
        chosen = [x for x in mitigation.ROW if r.random() < (0.5 if i % 7 else 0.15)]
        if i % 6 and "right_size" in chosen and "sparse" in chosen:
            chosen.remove("sparse")
        chosen = {0: ["meter", "disclosure"], 1: ["batch"], 2: []}.get(i % 23, chosen)            # chance gives these too seldom
        uses.append((use, typed, chosen))
    sent = []
    for use, typed, chosen in uses:
        page = {k: use[k] for k in ("region", "facility", "requests", "tokens_in", "tokens_out", "cache", "adder", "market_ci")}
        page.update(task=TASKS[use["task"]]["code"], deployment=tables.DEPLOYMENTS[SCOPES.index(use["deployment"])]["id"], model=use["model"])
        sent.append({"use": page, "typed": typed, "chosen": chosen, "estimate": estimates.get(use["model"])})
    done = subprocess.run(["node", "-e", PAGE_RULES, os.path.join(HERE, "page_logic.js")], input=json.dumps(sent), capture_output=True, text=True, timeout=120)
    checks("the rules of the web page can be run", done.returncode == 0, done.stderr[-600:])
    if done.returncode:
        return
    told = json.loads(done.stdout)
    for field, low, high, _, _ in told["limits"]:
        same(checks, "the page and the workbook allow the same " + field, (low, high), LIMITS.get(field))
    for lever, row in mitigation.ROW.items():
        same(checks, "Mitigation: label of " + lever, next("%d. %s" % (x["rank"], x["short"]) for x in tables.mitigation() if x["id"] == lever), label("Mitigation", "A%d" % row))
    joint = 0
    KINDS.clear()
    for i, ((use, typed, chosen), page) in enumerate(zip(uses, told["answers"])):
        changes = on_assessment(use)
        changes.update({("Mitigation", mitigation.cell(k, "mine").replace("$", "")): v for k, v in typed.items()})
        changes.update({("Mitigation", mitigation.cell(k, "chosen").replace("$", "")): "Yes" if k in chosen else None for k in mitigation.ROW})
        joint += check_levers(checks, "levers %d, %s" % (i, use["model"]), use, typed, page, FILE["model"].run(changes))
    checks("a use case without requests still shows what its measures do together", joint >= 10, str(joint))
    checks("the plans show every note", len(KINDS) == 6, str(KINDS))


def check_levers(checks, name, use, typed, page, run):
    """Whether the use case has no requests and yet a change for all measures together."""
    get = lambda lever, key: run["Mitigation", mitigation.cell(lever, key)]
    shown, moves = {}, {}
    for l in page["levers"]:
        lever, kind = l["id"], SETS.get(l["id"])
        here = "%s, %s" % (name, lever)
        if kind:
            same(checks, here + ": suggestion", l.get("suggested") if l.get("suggested") is not None else DASH, get(lever, "suggested"))
        if l["why"]:
            checks(here + ": why not", bool(get(lever, "why")) and get(lever, "note") == get(lever, "why"), "page: %s, sheet: %s" % (l["why"], get(lever, "note")))
        elif not kind and l["narrows"]:
            words = "from a factor of %s to a factor of %s around the central value. This counts every factor, as part 9 of the Assessment does." % (
                figures(l["narrows"]["from"]), figures(l["narrows"]["to"]))
            checks(here + ": how far the interval narrows", words in get(lever, "note"), get(lever, "note"))
        for key in ("energy", "carbon", "water"):
            wants = [DASH]
            if l["change"] and not l["why"]:
                x, sized = l["change"][key], l["comparable"] or (kind == "model" and l["value"] == use["model"])
                wants = [0 if want == "no change" and kind in ("tokens", "share") else want for want in change(1 + x, 1, sized)]
            shown[lever, key] = get(lever, key)
            either(checks, "%s: change of %s" % (here, key), wants, shown[lever, key])
        if kind in ("model", "region") and l["change"] and not l["why"] and l["value"] != use["model"]:
            words = l["note"]
            same(checks, here + ": note", words.strip(), get(lever, "note").replace("Only one new model fits into a plan. Keep one of the two measures. ", "").strip())
        if kind in ("tokens", "share") and "changes nothing" in l["note"] + l["note"].replace("saves", "changes"):
            checks(here + ": says that it changes nothing", "nothing" in get(lever, "note"), get(lever, "note"))
        moves[lever] = l["comparable"] or (kind == "model" and l.get("value") == use["model"])
    plan, rows = page["plan"], mitigation.PLAN_ROW
    clash = "right_size" in plan and "sparse" in plan
    for key, source, moved in (("energy_month", "energy_month_kwh", "energy"), ("carbon_month", "carbon_kg", "carbon"),
                               ("water_month", "water_l", "water"), ("energy", "energy_wh", "energy"), ("carbon", "carbon_g_per_request", "carbon")):
        now, after = page["now"][source], page["after"][source]
        got = [run["Mitigation", "%s%d" % (c, rows[key])] for c in "BCD"]
        sized = all(moves[x] or shown[x, moved] == "no change" for x in plan if SETS.get(x) in ("model", "region"))
        same(checks, "%s: plan, %s now" % (name, key), now, got[0])
        same(checks, "%s: plan, %s with the levers" % (name, key), DASH if clash else after, got[1])
        either(checks, "%s: plan, change of %s" % (name, key), [DASH] if clash else change(after, now, sized), got[2])
    same(checks, name + ": plan, grades", [page["now"]["grade"], DASH if clash else page["after"]["grade"]], [run["Mitigation", "%s%d" % (c, rows["grade"])] for c in "BC"])
    W = report.ROW["levers"]
    counted = [x for x in mitigation.ROW if x in plan]
    left = sum(get(x, "chosen") == "Yes" for x in mitigation.ROW) - len(counted)
    want = [label("Mitigation", "A%d" % mitigation.ROW[x]) for x in counted] or [
        "None yet. See the column Note on the sheet Mitigation." if left else "None yet. Choose measures on the sheet Mitigation."]
    same(checks, name + ": commitments in the Report", want + [""] * (10 - len(want)), [run["Report", "A%d" % (W + i)] for i in range(1, 11)])
    steps = [words for x, words in (("meter", "meter the deployment"), ("disclosure", "ask the provider for a measured figure")) if x in plan]
    same(checks, name + ": the steps to better evidence", "Steps to better evidence: %s." % " and ".join(steps) if steps else "No step to better evidence is part of the plan." if left
         else "No step to better evidence has been chosen yet.", run["Report", "A%d" % report.ROW["steps"]])
    # The note beside the plan: what is left out, and what the two columns are.
    proof_of = {x["id"]: x["evidence_type"] for x in tables.mitigation()}
    known = all(moves[x] or shown[x, "carbon"] == "no change" for x in plan if SETS.get(x) in ("model", "region"))
    note = ("Two chosen measures change the model. Only one new model fits into a plan: keep one of the two." if clash
            else "No measure is part of the plan yet, so both columns are the same." if not counted
            else "The chosen measures bring better evidence and save no energy, so both columns are the same." if all(proof_of[x] == "no saving" for x in plan)
            else "The effect of the chosen measures is not calculated, so both columns are the same." if not set(plan) & set(SETS)
            else "The measures with a calculated effect are taken together, so this can be less than the sum of the single effects." + (
                "" if known else " The size of one of them is not known, so only the direction is shown."))
    note = ("" if not left else "1 chosen measure is left out. The column Note says why. " if left == 1 else "%d chosen measures are left out. The column Note says why. " % left) + note
    same(checks, name + ": the note beside the plan", note, run["Mitigation", "E%d" % rows["energy_month"]])
    KINDS[note.split(". ")[-1][:40]] += 1
    # Two figures of the same kind can still both be placeholders. Then nothing was measured.
    kind, proof = basis(MODELS[use["model"]]), {x["id"]: PROOF[x["evidence_type"]] for x in tables.mitigation()}
    for l in page["levers"]:
        if SETS.get(l["id"]) == "model" and l["id"] in plan and l["value"] != use["model"] and kind == basis(MODELS[l["value"]]) == "placeholder":
            proof[l["id"]] = "Two placeholders, no measurement"
    same(checks, name + ": the kind of evidence in the Report", [proof[x] for x in counted], [run["Report", "H%d" % (W + i)] for i in range(1, len(counted) + 1)])
    # One line for all measures together, because single effects do not add up.
    together = [run["Report", "%s%d" % (c, report.ROW["joint"])] for c in "ABDE"]
    if sum(1 for x in counted if x in SETS) < 2:
        same(checks, name + ": no line for all measures", [""] * 4, together)
    else:
        moved = run["Mitigation", "D%d" % rows["carbon"]]
        want = "not calculated" if clash else moved + ", size not known" if moved in ("lower", "higher") else moved
        same(checks, name + ": the line for all measures", ["All these measures together", want], [together[0], together[2]])
        checks(name + ": it says why the effects do not add up", "do not add up" in together[1], together[1])
        checks(name + ": it names two new models", ("Only one new model fits" in together[3]) == clash, together[3])
    texts = {l["id"]: l["text"] for l in page["levers"]}
    same(checks, name + ": settings in the Report", [texts[x] or DASH for x in counted], [run["Report", "B%d" % (W + i)] for i in range(1, len(counted) + 1)])
    return use["requests"] == 0 and together[2] not in ("", "no change", "not calculated")
