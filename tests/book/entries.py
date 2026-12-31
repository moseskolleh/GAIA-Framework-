"""The tables of the workbook, rows of the user's own, and wrong entries."""

import datetime

from common import close, csv_rows

from gaia import tables
from gaia.workbook import assessment, chain, compare, inventory, mitigation, reference, refs, report, usage
from gaia.workbook.recalc import CellError
import gaia.workbook                                # noqa: F401  sets up openpyxl
from openpyxl.utils import get_column_letter

from book.base import DASH, FILE, GLOBAL, K, MODELS, REGIONS, basis, label, on_rows, same, three
from book.cases import GOOD, on_assessment

# ------------------------------------------------------------ tables and texts
MODEL_COLUMNS = {"model": "model", "provider": "provider", "cls": "capability_class", "status": "status", "openness": "openness",
                 "reasoning": "reasoning_mode", "arch": "architecture", "released": "released", "lo": "wh_low",
                 "e_out": "wh_per_1k_output_tokens_it", "hi": "wh_high", "tier": "tier", "source": "source"}
REGION_COLUMNS = {"region": "region", "ci": "ci_location_gco2_kwh", "ci_lo": "ci_low", "ci_hi": "ci_high", "ewif": "ewif_l_kwh", "ewif_lo": "ewif_low",
                  "ewif_hi": "ewif_high", "vintage": "vintage", "source": "source", "ewif_source": "ewif_source"}
FACILITY_COLUMNS = {"profile": "profile", "pue": "pue", "pue_lo": "pue_low", "pue_hi": "pue_high", "wue": "wue_l_kwh", "wue_lo": "wue_low",
                    "wue_hi": "wue_high", "source": "source"}
TASK_COLUMNS = {"name": "task_class", "code": "class_code", "tin": "tokens_in_default", "tout": "tokens_out_default", "out_min": "tokens_out_min",
                "out_max": "tokens_out_max", "a": "grade_a_max_wh", "b": "grade_b_max_wh", "c": "grade_c_max_wh", "d": "grade_d_max_wh"}
HEADS = {"Model Database": {"lo": "Low, Wh per 1,000 output tokens", "e_out": "Central, Wh per 1,000 output tokens", "hi": "High, Wh per 1,000 output tokens",
                            "tier": "Evidence tier", "energy_source": "Source of the energy figure", "source": "Source of the model facts"},
         "Region Factors": {"ci": "Carbon intensity, central (g CO2e/kWh)", "ci_lo": "Carbon intensity, low (g CO2e/kWh)", "ci_hi": "Carbon intensity, high (g CO2e/kWh)",
                            "ewif": "Off-site water EWIF, central (L/kWh)", "ewif_lo": "Off-site water EWIF, low (L/kWh)", "ewif_hi": "Off-site water EWIF, high (L/kWh)",
                            "ewif_source": "Source of the off-site water factor"},
         "Facility Profiles": {"pue_lo": "PUE, low", "pue": "PUE, central", "pue_hi": "PUE, high", "wue_lo": "On-site water WUE, low (L/kWh)",
                               "wue": "On-site water WUE, central (L/kWh)", "wue_hi": "On-site water WUE, high (L/kWh)"},
         "Grading": {"a": "A up to", "b": "B up to", "c": "C up to", "d": "D up to"}}


def references(checks):
    """The tables on the sheets are the CSV files, and a row of the user works."""
    stored = FILE["stored"]

    def table(t, name, columns, key):
        rows = csv_rows(name)
        at = {stored[t.sheet]["%s%d" % (t.letter(key), r)].value: r for r in range(t.first, t.last + 1)}
        for row in rows:
            r = at.get(row[columns[key]].strip())
            checks("%s has a row %s" % (t.sheet, row[columns[key]]), r is not None)
            for ours, theirs in columns.items() if r else ():
                got, want = stored[t.sheet]["%s%d" % (t.letter(ours), r)].value, row[theirs].strip()
                if isinstance(got, (int, float)):
                    ok = want != "" and close(float(want.replace(",", "")), got, 1e-12)
                else:
                    ok = str(got or "") == want or want == ""
                checks("%s, %s, %s" % (t.sheet, row[columns[key]], ours), ok, "CSV %r, sheet %r" % (want, got))
        for ours, words in HEADS.get(t.sheet, {}).items():
            same(checks, "%s: header of %s" % (t.sheet, ours), words, label(t.sheet, "%s%d" % (t.letter(ours), t.head)))
        return at

    same(checks, "a 0 in a table is a number, and only an empty cell becomes a dash", [0, 0.0, DASH, DASH], [reference.cell_of(x) for x in (0, 0.0, "", None)])
    at = table(refs.MODEL, "models", MODEL_COLUMNS, "model")
    order = sorted((r, x) for x, r in at.items() if x in MODELS)
    same(checks, "the class estimates come first", [m["model"] for m in tables.class_estimates()], [x for _, x in order[:4]])
    for name, m in MODELS.items():
        r = at[name]
        cell = lambda key: stored["Model Database"]["%s%d" % (refs.MODEL.letter(key), r)].value
        if name != tables.CUSTOM_MODEL:
            same(checks, "Model Database, %s: source of the energy figure" % name, m["energy_source"], cell("energy_source"))
        same(checks, "Model Database, %s: kind" % name, basis(m), cell("kind"))
        same(checks, "Model Database, %s: context window" % name, m["ctx_tokens"] or DASH, cell("ctx_tokens") or DASH)
    at = table(refs.REGION, "regions", REGION_COLUMNS, "region")
    ranking = sorted(REGIONS.values(), key=lambda x: (x["ci"], x["ewif"]))
    for i, x in enumerate(ranking, 1):
        cell = lambda key: stored["Region Factors"]["%s%d" % (refs.REGION.letter(key), at[x["region"]])].value
        same(checks, "Region Factors: rank of " + x["region"], i, cell("rank"))
        if not x["ewif_source"]:
            same(checks, "Region Factors: %s has no water source" % x["region"], "No source recorded yet", cell("ewif_source"))
    table(refs.FACILITY, "facilities", FACILITY_COLUMNS, "profile")
    table(refs.TASK, "grading", TASK_COLUMNS, "name")
    for row in csv_rows("constants"):
        for ours in ("low", "value", "high"):
            cell = refs.CONSTANT.cell(ours, row["id"]).split("!")[1].replace("$", "")
            same(checks, "Engine: %s of the constant %s" % (ours, row["id"]), float(row[ours]) if row[ours].strip() else None, stored["Engine"][cell].value)
    # The counts of the method sheet: models of a provider, without the class
    # estimates and without the example row for a model of the user's own.
    current = [r for r in csv_rows("models") if r["status"] == "current" and r["provider"] != "(user)"]
    method = {row[0].value: row for row in stored["Methodology & Sources"].iter_rows()}
    for tier in tables.TIERS:
        same(checks, "Methodology: current models of tier " + tier, sum(r["tier"] == tier for r in current), method[tier][3].value)
    kinds = [basis(MODELS[r["model"]]) for r in current]
    checks("Methodology: how many current models have no measurement", any(str(text).startswith("%d current models are calculated " % kinds.count("derived"))
           and " and %d closed models carry the placeholder" % kinds.count("placeholder") in text for text in method), str([t for t in method if "current models" in str(t)]))
    for t, sheet in ((tables.glossary(), "Glossary"),):
        words = {c.value for row in stored[sheet].iter_rows() for c in row}
        for x in t.values():
            checks("%s holds %s" % (sheet, x["term"]), x["term"] in words and x["text"] in words)
    own_rows(checks)


def own_rows(checks):
    """A model, a region and a data centre that a user adds are found everywhere."""
    M, Z, F = refs.MODEL, refs.REGION, refs.FACILITY
    put = lambda t, r, **cells: {(t.sheet, "%s%d" % (t.letter(k), r)): v for k, v in cells.items()}
    changes = put(M, M.last, model="Mine", lo=0.1, e_out=0.2, hi=0.3, tier="T1")
    changes.update(put(Z, Z.last, region="Home", ci_lo=10, ci=20, ci_hi=30, ewif_lo=1, ewif=2, ewif_hi=3))
    changes.update(put(F, F.last, profile="Cellar", pue_lo=1, pue=1.1, pue_hi=1.2, wue_lo=0, wue=0.1, wue_hi=0.2))
    changes.update(on_assessment(dict(GOOD, model="Mine", region="Home", facility="Cellar", tokens_in=1000, tokens_out=100)))
    row = dict(name="Own", model="Mine", task="Heavy", region="Home", facility="Cellar", requests=5000, tokens_in=1000, tokens_out=100)
    changes.update(on_rows("Inventory", inventory.COLUMN, inventory.FIRST + 1, [row]))
    run = FILE["model"].run(changes)
    want = 0.2 * (100 + 1000 / K["k_in"]["value"]) / 1000 * 1.1
    R = assessment.RESULT_ROWS
    three(checks, "own rows on the Assessment", [want / 2, want, want * 1.5], run, "Assessment", ["%s%d" % (c, R["energy_wh"]) for c in "BCD"])
    same(checks, "own rows on the Inventory", want, run["Inventory", "%s%d" % (inventory.COLUMN["energy"], inventory.FIRST + 1)])
    same(checks, "carbon of own rows", want * 5 * 20 / 1000, run["Inventory", "%s%d" % (inventory.COLUMN["c_mid"], inventory.FIRST + 1)])
    for what, cells, words in (("bounds in the wrong order", dict(model="Mine", lo=0.3, e_out=0.2, hi=0.3, tier="T1"), "Check the order"),
                               ("no tier", dict(model="Mine", lo=0.1, e_out=0.2, hi=0.3), "Choose the evidence tier"),
                               ("no high value", dict(model="Mine", lo=0.1, e_out=0.2, tier="T1"), "Give low, central and high"),
                               ("energy above the limit", dict(model="Mine", lo=10000, e_out=10001, hi=10002, tier="T1"), "Give low, central and high"),
                               ("a bound too far away", dict(model="Mine", lo=0.1, e_out=0.2, hi=200.1, tier="T1"), "within a factor of 1,000")):
        change_ = put(M, M.last, **cells)
        change_.update(on_assessment(dict(GOOD, model="Mine")))
        run = FILE["model"].run(change_)
        said = run["Assessment", "A6"]
        checks("own model with " + what, words in said and run["Assessment", "C%d" % R["energy_wh"]] == DASH, said)
        # A value of the user replaces the figure of the row, so the row need not be complete.
        run = FILE["model"].run({**change_, **on_assessment(dict(GOOD, model="Mine", own_e=0.5, own_tier="T1"))})
        checks("own model with %s and a value on the Assessment" % what, run["Assessment", "A6"].startswith("OK"), run["Assessment", "A6"])


ERRORS = ("#N/A", "#VALUE!", "#REF!", "#DIV/0!", "#NUM!", "#NAME?", "#NULL!")
LISTS = ("Inventory", "Usage Log", "Model Database", "Region Factors", "Facility Profiles")


def no_errors(checks, name, run, but=()):
    """No cell of the whole workbook shows an error value. `but` names sheets that
    the change cannot reach, see edges() in cut.py."""
    wrong = ["%s row %d column %d" % at for at in run.formulas if at[0] not in but for x in (run.value(at),) if isinstance(x, CellError) or x in ERRORS]
    checks(name + ": no cell shows an error", not wrong, "%d cells: %s" % (len(wrong), wrong[:5]))


def missing(run):
    """The lines under "What is missing" in the Report."""
    return [run["Report", "A%d" % report.ROW["gap_%d" % i]] for i in range(1, len(report.GAPS) + 1)]


def mistakes(checks):
    """What people do to a workbook: unfinished rows, odd names, stray spaces, numbers
    typed as text, a start from zero. Each needs a sentence, never an error or silence."""
    M, Z, F = refs.MODEL, refs.REGION, refs.FACILITY
    model, R, C, first = FILE["model"], assessment.RESULT_ROWS, inventory.COLUMN, inventory.FIRST + 1
    put = lambda t, r, **cells: {(t.sheet, "%s%d" % (t.letter(k), r)): v for k, v in cells.items()}
    get = lambda run, t, key, r: run[t.sheet, "%s%d" % (t.letter(key), r)]
    unknown = dict(GOOD, region=GLOBAL)
    plain = model.run(on_assessment(unknown))
    span = lambda run: [run["Assessment", "%s%d" % (c, R["carbon_range_kg"])] for c in "BD"]

    # A row of Region Factors that is only begun is not the cleanest grid, nor the dirtiest.
    for name, cells in (("a low value", dict(region="Home", ci=1)), ("a high value", dict(region="Home", ci=4999, ewif=900)),
                        ("a value without a name", dict(ci=1, ewif=0)), ("text for a number", dict(region="Home", ci_lo=1, ci="x", ci_hi=3, ewif_lo=0, ewif="y", ewif_hi=1))):
        run = model.run({**on_assessment(unknown), **put(Z, Z.last, **cells)})
        here = "unfinished region with " + name
        no_errors(checks, here, run)
        checks(here + ": the row check says so", get(run, Z, "check", Z.last) not in ("", "OK"), get(run, Z, "check", Z.last))
        same(checks, here + ": the range stays", span(plain), span(run))
        same(checks, here + ": the preview stays", [plain["Assessment", "%s%d" % (c, R["p_water"])] for c in "BCD"], [run["Assessment", "%s%d" % (c, R["p_water"])] for c in "BCD"])
        same(checks, here + ": the suggested region stays", plain["Mitigation", mitigation.cell("clean_region", "suggested")], run["Mitigation", mitigation.cell("clean_region", "suggested")])
    whole = dict(region="Home", ci_lo=0, ci=1, ci_hi=2, ewif_lo=0, ewif=0, ewif_hi=0)
    run = model.run({**on_assessment(unknown), **put(Z, Z.last, **whole)})
    same(checks, "a finished region can be the cleanest", [1, "Home"], [get(run, Z, "rank", Z.last), run["Mitigation", mitigation.cell("clean_region", "suggested")]])
    # A calculated number has more digits than its text. The region must not come out as cleaner than itself.
    for ci in (500 / 49, 0.7 * 24, 50 / 3, 10.863636363636362):
        home, twin = (dict(region=x, ci_lo=0, ci=ci, ci_hi=99, ewif_lo=0, ewif=ewif, ewif_hi=99) for x, ewif in (("Home", ci / 3), ("Twin", ci / 2)))
        run = model.run({**on_assessment(unknown), **put(Z, Z.last, **home), **put(Z, Z.last - 1, **twin)})
        no_errors(checks, "own regions with %r g/kWh" % ci, run)
        ranks = [get(run, Z, "rank", r) for r in range(Z.first, Z.last + 1)]
        cleaner = sum(r["ci"] < ci for r in REGIONS.values())
        same(checks, "own regions with %r g/kWh: their ranks" % ci, [cleaner + 1, cleaner + 2], [ranks[-1], ranks[-2]])
        same(checks, "own regions with %r g/kWh: every rank once" % ci, list(range(1, len(REGIONS) + 3)), sorted(x for x in ranks if x != ""))

    # Row check OK means that the lookups find the name.
    for name, words in (("My model ", "extra spaces"), (" My model", "extra spaces"), ("My  model", "extra spaces"), ("My*", "Remove * ? ~"), ("a?b", "Remove * ? ~"),
                        ("a~b", "Remove * ? ~"), (2024, "Add a letter"), ("o3", "twice"), ("Modèle n° 1", "OK"), ("GPT-6 (own meter)", "OK")):
        for t, cells in ((M, dict(model=name, lo=0.1, e_out=0.2, hi=0.3, tier="T1")), (Z, dict(whole, region=name)),
                         (F, dict(profile=name, pue_lo=1, pue=1, pue_hi=1, wue_lo=0, wue=0, wue_hi=0))):
            key = next(iter(t.columns))
            use = dict(GOOD, **{{"model": "model", "region": "region", "profile": "facility"}[key]: name})
            if name == "o3" and t is not M:
                continue
            run = model.run({**put(t, t.last, **cells), **on_rows("Inventory", C, first, [use])})
            said, status = get(run, t, "check", t.last), run["Inventory", "%s%d" % (C["status"], first)]
            checks("%s, a row named %r: the row check" % (t.sheet, name), words in said, said)
            checks("%s, a row named %r: found when the row is OK" % (t.sheet, name), name == "o3" or (said == "OK") == (status == "OK"), status)

    # The row of the user names another model that is not there.
    for name, reason in (("Nobody 1", "no complete row"), ("GPT*", "no complete row"), (7, "no complete row"), ("Mine too", "no complete row"), (None, "row of your own")):
        cells = {**put(M, M.last, model="Mine", lo=0.1, e_out=0.2, hi=0.3, tier="T1", cls="Mid", smaller=name, sparse=name), **put(M, M.last - 1, model="Mine too", e_out=0.1)}
        run = model.run({**cells, **on_assessment(dict(GOOD, model="Mine")), **{("Mitigation", "G%d" % r): "Yes" for r in mitigation.ROW.values()}})
        no_errors(checks, "own model with the smaller model %r" % name, run)
        for lever in ("right_size", "sparse"):
            checks("own model with the smaller model %r: %s says why" % (name, lever), reason in run["Mitigation", mitigation.cell(lever, "note")], run["Mitigation", mitigation.cell(lever, "note")])
        note = run["Mitigation", "E%d" % mitigation.PLAN_ROW["energy_month"]]
        checks("a chosen measure that does not apply is named below the table", "chosen measures are left out. The column Note says why." in note, note)
        checks("and in the Report", any("chosen measures are left out of the plan" in x for x in missing(run)), str(missing(run)))
        checks("the Report asks for the owners", any("have no owner" in x for x in missing(run)), str(missing(run)))

    # While one input is missing, the notes beside the others are whole sentences or blank.
    whole = put(M, M.last, model="Mine", lo=0.1, e_out=0.2, hi=0.3, tier="T1")
    usual = dict(GOOD, own_e=0.5, own_tier="T1", tokens_in=100, own_pue=1.2)
    for what, use, more in [("%s = %r" % (k, v), dict(usual, **{k: v}), {}) for k in ("model", "task", "region", "facility", "requests") for v in (None, "Nobody 1")] + [
            ("no own values", dict(GOOD, model=None, task=None, region=None, facility=None), {}),
            ("a model without a tier", dict(GOOD, model="Mine"), {**whole, **put(M, M.last, tier=None)}),
            ("a model without a tier and an own value", dict(usual, model="Mine"), {**whole, **put(M, M.last, tier=None)})]:
        run = model.run({**on_assessment(use), **more})
        for key, r in chain.INPUT_ROWS.items():
            note = run["Assessment", "F%d" % r]
            bad = [x for x in (": ,", "is .", "no value", "÷ –", "Tier .", "Reasoning: .", "  ", " ,", " .") if x in str(note or "")]
            checks("%s: the note beside %s" % (what, key), not bad, "%r in %r" % (bad, note))

    # A space more or less does not change what is known.
    spaced = dict(unknown, region=" %s " % GLOBAL, model=" o3")
    run = model.run({**on_assessment(spaced), **on_rows("Inventory", C, first, [dict(spaced, name="A"), dict(unknown, name="B")]),
                     ("Scenario Compare", "%s%d" % (compare.COLUMNS[2][0], compare.OWN["model"])): "o3"})
    for key in ("carbon_kg", "carbon_range_kg", "water_l", "p_carbon", "p_water"):
        same(checks, "region with spaces: " + key, [plain["Assessment", "%s%d" % (c, R[key])] for c in "BCDF"], [run["Assessment", "%s%d" % (c, R[key])] for c in "BCDF"])
    same(checks, "region with spaces: the note beside the input", plain["Assessment", "F%d" % chain.INPUT_ROWS["region"]], run["Assessment", "F%d" % chain.INPUT_ROWS["region"]])
    checks("region with spaces: both use cases are in the gap", any(x.startswith("2 use cases use the global average grid") for x in missing(run)), str(missing(run)))
    checks("model with a space: still the same model", run["Scenario Compare", compare.cell(2, "overlap")].startswith("Same model"))

    # From zero there is no percentage, but there is a direction.
    zero = on_assessment(dict(GOOD, own_ci=0, own_ewif=0, own_wue=0))
    run = model.run({**zero, ("Scenario Compare", "%s%d" % (compare.COLUMNS[2][0], compare.OWN["region"])): "Poland",
                     ("Mitigation", mitigation.cell("clean_region", "mine").replace("$", "")): "Poland", ("Mitigation", mitigation.cell("clean_region", "chosen").replace("$", "")): "Yes"})
    for key in ("d_carbon", "d_water", "d_c_month", "d_w_month"):
        same(checks, "from zero, option 2, " + key, "higher", run["Scenario Compare", compare.cell(2, key)])
    same(checks, "from zero, the measure and the plan", ["higher"] * 4, [run["Mitigation", mitigation.cell("clean_region", x)] for x in ("carbon", "water")]
         + [run["Mitigation", "D%d" % mitigation.PLAN_ROW[x]] for x in ("carbon_month", "water_month")])
    checks("an own carbon intensity is not called by the name of the region", run["Mitigation", mitigation.cell("clean_region", "text")].startswith("Own value (0 g/kWh) → Poland"),
           run["Mitigation", mitigation.cell("clean_region", "text")])

    # An own carbon intensity settles carbon, only an own water factor settles water.
    for own, sized in (({"own_ci": 300}, (True, False)), ({"own_ewif": 3}, (False, True)), ({}, (False, False)), ({"own_ci": 300, "own_ewif": 3}, (True, True))):
        run = model.run({**on_assessment(dict(unknown, **own)), ("Mitigation", mitigation.cell("clean_region", "chosen").replace("$", "")): "Yes",
                         ("Scenario Compare", "%s%d" % (compare.COLUMNS[2][0], compare.OWN["region"])): "Norway",
                         ("Scenario Compare", "%s%d" % (compare.COLUMNS[2][0], compare.OWN["model"])): None})
        places = {"the measure": [run["Mitigation", mitigation.cell("clean_region", x)] for x in ("carbon", "water")],
                  "the plan": [run["Mitigation", "D%d" % mitigation.PLAN_ROW[x]] for x in ("carbon_month", "water_month")],
                  "option 2": [run["Scenario Compare", compare.cell(2, x)] for x in ("d_carbon", "d_water")]}
        for name, got in places.items():
            same(checks, "unknown region with %s: size on %s" % (own, name), sized, tuple(isinstance(x, (int, float)) for x in got))

    # The totals name every row they leave out, examples too.
    good = dict(GOOD, name="A")
    run = model.run({**on_rows("Inventory", C, first, [good, dict(good, name="Example two")]),
                     **on_rows("Usage Log", usage.COLUMN, usage.FIRST + 1, [dict(month=datetime.datetime(2027, 1, 1), name="A", model="o3", tokens_in="5 000", tokens_out=9, region="France", facility="On-premises (legacy)")])})
    said = run["Inventory", "B%d" % inventory.TOTAL]
    checks("the Inventory names the example rows it leaves out", said.endswith("2 example rows are not counted."), said)
    said = run["Usage Log", "B%d" % usage.TOTAL]
    checks("the Usage Log names the example row it leaves out", said.endswith("1 example row is not counted."), said)
    said = run["Usage Log", "%s%d" % (usage.COLUMN["status"], usage.FIRST + 1)]
    checks("no row is said to have lost its formulas", not any("lost its formulas" in run[s, "B4"] for s in ("Inventory", "Usage Log")))
    # A row that a user inserted has inputs and no formulas. The totals must not lose it in silence.
    lost = {**on_rows("Inventory", C, first, [good, good]), **{("Inventory", "%s%d" % (C[k], first + 1)): None for k in inventory.KEYS[len(inventory.INPUTS):]}}
    log = dict(month=datetime.datetime(2027, 1, 1), model="o3", tokens_in=5000, tokens_out=9, region="France", facility="On-premises (legacy)")
    lost.update(on_rows("Usage Log", usage.COLUMN, usage.FIRST + 1, [log, log]))
    lost.update({("Usage Log", "%s%d" % (get_column_letter(i), usage.FIRST + 2)): None for i in range(len(usage.INPUTS) + 1, len(usage.COLUMN) + 1)})
    run = model.run(lost)
    no_errors(checks, "a row without formulas", run)
    for s in ("Inventory", "Usage Log"):
        checks("%s: a row without formulas is named" % s, "1 row is left out" in run[s, "B4"] and "lost its formulas" in run[s, "B4"], run[s, "B4"])
    gap = run["Report", "A%d" % report.ROW["gap_1"]]
    checks("the Report counts the row without formulas", gap.startswith("1 row of the Inventory cannot be computed"), gap)
    checks("the Usage Log says that a number is text", said.startswith("“5 000” in Input tokens is text."), said)


def reminders(checks):
    """What the Report asks for beside the use cases: a row for the use case on
    the Assessment, clear marks, and reviews whose day has passed."""
    model, C, first = FILE["model"], inventory.COLUMN, inventory.FIRST + 1
    alone = "The use case on the sheet Assessment has no row of the same name"
    row = lambda name: on_rows("Inventory", C, first, [dict(GOOD, name=name)])
    mark = lambda key, lever="cache": ("Mitigation", mitigation.cell(lever, key).replace("$", ""))
    ready = dict(GOOD, name="Help desk", tokens_in=9000)
    for what, name, listed, more, said in (
            ("the same name", "Help desk", "Help desk", {}, False), ("the same name in capitals", "Help desk", "HELP DESK", {}, False),
            ("the same name with a space", " Help desk ", "Help desk", {}, False), ("another name", "Help desk", "Help", {}, True),
            ("a pattern", "Help*", "Help desk", {}, True), ("a question", "Can we help?", "Can we help?", {}, False), ("a question and a space", "Can we help? ", "  can we help?", {}, False),
            ("signs that a lookup reads as patterns", "~*Help~? *", "~*Help~? *", {}, False), ("such signs and another name", "~*Help~? *", "*Help? me", {}, True),
            ("a number as its name", 2027, 2027, {}, False), ("a long name", "Help " * 60, "Help " * 60, {}, False), ("an error value for a name", CellError("#N/A"), "Help desk", {}, True),
            ("no name and no plan", None, "Help desk", {}, False),
            ("no name and a plan", None, "Help desk", {mark("chosen"): "Yes"}, True), ("no name and a wrong mark", None, "Help desk", {mark("chosen"): "x"}, False)):
        lines = missing(model.run({**on_assessment(dict(ready, name=name)), **row(listed), **more}))
        checks("a use case with %s: the Report %s" % (what, "asks for its row" if said else "does not ask for its row"), any(x.startswith(alone) for x in lines) == said, str(lines))
    checks("the file as it comes asks for no row", not any(x.startswith(alone) for x in missing(model.run())))
    # A row that is called an example is not in the totals, so the use case is missing from them.
    for name in ("Example A", "example a"):
        run = model.run({**on_assessment(dict(ready, name=name)), **on_rows("Inventory", C, first, [dict(GOOD, name="Example A"), dict(GOOD, name="Second")]), mark("chosen"): "Yes"})
        checks("a use case called %s: the Report asks for its row" % name, any(x.startswith(alone) for x in missing(run)), str(missing(run)))

    # A line must not contradict the one below it.
    none_chosen, none_there = "No reduction measure is chosen on the sheet Mitigation.", "There is no use case yet. Fill in the sheet Inventory."
    for what, more, said in (("no measure", {}, True), ("a measure", {mark("chosen"): "Yes"}, False), ("a mark that is no choice", {mark("chosen"): "x"}, False),
                             ("a measure that does not apply", {mark("chosen", "reasoning_budget"): "Yes"}, False), ("No", {mark("chosen"): "No"}, True)):
        lines = missing(model.run({**on_assessment(dict(ready, task="Light")), **row("Help desk"), **more}))
        checks("the Report with %s chosen" % what, (none_chosen in lines) == said, str(lines))
    for what, rows, said in (("no row", [], True), ("an example", [dict(GOOD, name="Example A")], True), ("a good row", [GOOD], False), ("a row with an unknown model", [dict(GOOD, model="Nobody 1")], False)):
        lines = missing(model.run(on_rows("Inventory", C, first, rows)))
        checks("the Report with %s on the Inventory" % what, (none_there in lines) == said, str(lines))

    # A mark that is not Yes is no choice, and nobody should find that out from a missing line.
    for word, note in (("x", True), ("Yes", False), ("yes", False), ("No", False), (None, False), (1, True), (" ", True)):
        run = model.run({**on_assessment(ready), mark("chosen"): word})
        said = run["Mitigation", mitigation.cell("cache", "note")]
        checks("the mark %r: the note" % word, said.startswith("Write Yes in the column Chosen") == note, said)
        same(checks, "the mark %r: part of the plan" % word, 1 if str(word).lower() == "yes" else 0, run["Mitigation", mitigation.cell("cache", "counts")])
        lines = missing(run)
        checks("the mark %r: the Report" % word, any(x.startswith("1 chosen measure is left out of the plan") for x in lines) == note, str(lines))
        checks("the mark %r: below the table" % word, run["Mitigation", "E%d" % mitigation.PLAN_ROW["energy_month"]].startswith("1 chosen measure is left out.") == note)

    # 2001 is over and 2199 is not, on every day this test will run.
    days = {"cache": datetime.datetime(2001, 1, 1), "output_length": datetime.datetime(2199, 1, 1), "batch": datetime.datetime(2002, 2, 2), "meter": "later", "accelerators": None}
    changes = {**on_assessment(ready), **{mark("review", k): v for k, v in days.items()}}
    lines = lambda chosen: [x for x in missing(model.run({**changes, **{mark("chosen", k): "Yes" for k in chosen}})) if "review date" in x]
    for chosen, want in (((), []), (("output_length",), []), (("cache",), ["1 review date has passed."]), (("cache", "batch", "output_length"), ["2 review dates have passed."]),
                         (("cache", "accelerators"), ["1 chosen measure has no review date.", "1 review date has passed."])):
        same(checks, "the review dates of %s" % (", ".join(chosen) or "no measure"), want, lines(chosen))
