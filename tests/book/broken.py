"""An error value in an input cell stays where it is, and the sheet names it.

People paste formulas and values from other files, and #N/A or #REF! comes along.
Excel hands such a value on through every formula that reads it, so one cell could
blank out the totals and the Report. Every input cell gets one here.
"""

import datetime
import random

from gaia.workbook import assessment, chain, compare, inventory, mitigation, refs, report, usage
from gaia.workbook.recalc import CellError
import gaia.workbook                                # noqa: F401  sets up openpyxl

from book.base import DASH, FILE, MODELS, draw, on_rows, same
from book.cases import GOOD, check_rows, on_assessment
from book.entries import LISTS, missing, no_errors

NA, DIV = CellError("#N/A"), CellError("#DIV/0!")
WORDS = "holds an error value such as #N/A. Type the value again."
READY = dict(GOOD, name="Help desk", tokens_in=9000, market_ci=80, cache=0.1)


def broken_rows(checks):
    """Rows of the Inventory, the Usage Log and the three tables."""
    model, C, first, r = FILE["model"], inventory.COLUMN, inventory.FIRST + 1, random.Random(600)
    # Some good rows, then one row for each input column with an error value in it.
    good = [dict(draw(r, x), name="Good") for x in list(MODELS)[5:8]]
    bad = [dict(READY, **{key: NA if i % 2 else DIV}) for i, key in enumerate(inventory.KEYS[:len(inventory.INPUTS)])] + [{"model": NA}, {"evidence": NA}]
    run = model.run(on_rows("Inventory", C, first, good + bad))
    no_errors(checks, "error values on the Inventory", run)
    check_rows(checks, "beside error values", good, run)
    for i in range(first + len(good), first + len(good) + len(bad)):
        status = run["Inventory", "%s%d" % (C["status"], i)]
        checks("Inventory, row %d: the Status names the error value" % i, status == "A cell of this row " + WORDS, status)
        same(checks, "Inventory, row %d: no result" % i, [DASH] * 5, [run["Inventory", "%s%d" % (C[x], i)] for x in ("energy", "c_mid", "water", "grade", "flag")])
    said = run["Inventory", "B%d" % inventory.TOTAL]
    checks("the Inventory counts the rows with error values", said.startswith("%d rows are left out of the totals." % len(bad)), said)
    checks("the Report counts them too", any(x.startswith("%d rows of the Inventory cannot be computed" % len(bad)) for x in missing(run)), str(missing(run)))

    log = dict(month=datetime.datetime(2027, 1, 1), name="Case", model="o3", tokens_in=5000, tokens_out=900, cached=100, requests=10, region="France",
               facility="On-premises (legacy)", market_ci=80)
    keys = [key for key, *_ in usage.INPUTS]
    checks("the good row of the Usage Log fills every column", sorted(keys) == sorted(log), str(keys))
    put = lambda rows: on_rows("Usage Log", usage.COLUMN, usage.FIRST + 1, rows)
    plain, run = model.run(put([log])), model.run(put([log] + [dict(log, **{key: NA}) for key in keys] + [{"model": NA}]))
    no_errors(checks, "error values on the Usage Log", run)
    for i in range(1, len(keys) + 2):
        status = run["Usage Log", "%s%d" % (usage.COLUMN["status"], usage.FIRST + 1 + i)]
        checks("Usage Log, error value %d: the Status names it" % i, status == "A cell of this row " + WORDS, status)
    for key in ("e_low", "e_mid", "e_high", "c_mid", "c_market", "embodied", "water", "energy"):
        at = "Usage Log", "%s%d" % (usage.COLUMN[key], usage.TOTAL)
        same(checks, "error values on the Usage Log: the total of " + key, plain[at], run[at])
    for key, c in usage.MONTH_COLUMN.items():
        at = "Usage Log", "%s%d" % (c, usage.MONTH_FIRST)
        same(checks, "error values on the Usage Log: the first month, " + key, plain[at], run[at])

    # In the tables one row of the user is complete and in use. Every other one is broken.
    own = {refs.MODEL: dict(model="Mine", provider="Me", status="current", cls="Mid", reasoning="no", openness="open", license="MIT", arch="dense", params_total=7, params_active=7,
                            ctx_tokens=9000, released="2027", lo=0.1, e_out=0.2, hi=0.3, tier="T1", vintage="2027", basis="Meter", source="Me"),
           refs.REGION: dict(region="Home", ci_lo=10, ci=20, ci_hi=30, ewif_lo=1, ewif=2, ewif_hi=3, vintage="2027", source="Me", ewif_source="Me", notes="x"),
           refs.FACILITY: dict(profile="Cellar", pue_lo=1, pue=1.1, pue_hi=1.2, wue_lo=0, wue=0.1, wue_hi=0.2, source="Me", notes="x")}
    use = dict(READY, model="Mine", region="Home", facility="Cellar", tokens_in=1000, tokens_out=100)
    changes = {**on_assessment(use), **on_rows("Inventory", C, first, [use])}
    put = lambda t, r, cells: {(t.sheet, "%s%d" % (t.letter(k), r)): v for k, v in cells.items()}
    for t, cells in own.items():
        changes.update(put(t, t.last, cells))
    plain, broken, tried = model.run(changes), dict(changes), set()
    for t, cells in own.items():
        name, room = next(iter(cells)), list(range(t.filled + 1, t.last))
        for i, key in enumerate(cells):
            r = room[i % len(room)]
            tried.add((t.sheet, r))
            broken.update(put(t, r, dict(cells, **{name: "%s %d" % (cells[name], r), key: NA})))
    run = model.run(broken)
    no_errors(checks, "error values in the tables", run)
    for sheet, r in sorted(tried):
        t = next(x for x in own if x.sheet == sheet)
        said = run[sheet, "%s%d" % (t.letter("check"), r)]
        checks("%s, row %d: the Row check names the error value" % (sheet, r), said == "A cell of this row " + WORDS, said)
    before, after = plain.everything(), run.everything()
    moved = [at for at in before if at[:2] not in tried and before[at] != after[at]]
    checks("error values in the tables change nothing elsewhere", not moved, "%d cells: %s" % (len(moved), moved[:5]))


def broken_model(checks):
    """The use case has a model of the user, and a cell of its row holds an error value.

    With an energy value on the Assessment the row need not be complete. But its
    other cells are read all the same."""
    row = dict(model="Mine", provider="Me", status="current", cls="Mid", reasoning="no", openness="open", license="MIT", arch="dense", params_total=7, params_active=7, ctx_tokens=9000,
               released="2027", lo=0.1, e_out=0.2, hi=0.3, tier="T1", kind="own", vintage="2027", basis="Meter", energy_source="Me", source="Me", smaller="o3", sparse="o3")
    M = refs.MODEL
    put = lambda cells: {(M.sheet, "%s%d" % (M.letter(k), M.last)): v for k, v in cells.items()}
    checks("the row of the user fills every open cell", set(row) == {k for k in M.columns if k != "check"}, str(set(M.columns) - set(row)))
    for key in list(row)[1:]:
        for own in ({}, dict(own_e=0.5, own_tier="T1")):
            run = FILE["model"].run({**on_assessment(dict(READY, model="Mine", **own)), **put(dict(row, **{key: NA}))})
            here = "error value in %s of the own model%s" % (key, ", with an own energy value" if own else "")
            no_errors(checks, here, run, LISTS)
            said = run["Assessment", "A6"]
            same(checks, here + ": the status line", "Check this input. Row of the model: “Mine” has an incomplete row in the Model Database: A cell of this row " + WORDS, said)
            note = run["Assessment", "F%d" % chain.INPUT_ROWS["model"]]
            checks(here + ": the note beside the model", "row" in note and "Tier" not in note, note)


def broken_inputs(checks, part):
    """Every input cell of the Assessment, one after the other."""
    keys = list(chain.INPUT_ROWS)[part::2]
    at = [("B%d" % chain.INPUT_ROWS[key], key) for key in keys] + [("C%d" % chain.INPUT_ROWS[chain.ANSWERS[part]], "the note behind an answer")]
    R = assessment.RESULT_ROWS
    for cell, key in at:
        run = FILE["model"].run({**on_assessment(READY), ("Assessment", cell): DIV})
        here = "error value in %s of the Assessment (%s)" % (cell, key)
        no_errors(checks, here, run, LISTS)
        same(checks, here + ": the status line", "Check this input. Input cells: one of them " + WORDS, run["Assessment", "A6"])
        checks(here + ": no result", run["Assessment", "A5"].startswith("No result yet"), run["Assessment", "A5"])
        same(checks, here + ": no value", [DASH] * 6, [run["Assessment", "%s%d" % (c, R[x])] for x in ("energy_wh", "carbon_kg") for c in "BCD"])
        if cell[0] == "B" and str(FILE["book"]["Assessment"]["F" + cell[1:]].value).startswith("="):
            same(checks, here + ": the note beside it", "This cell " + WORDS, run["Assessment", "F" + cell[1:]])
        said = run["Scenario Compare", compare.cell(2, "status")]
        checks(here + ": the other sheets point there", "Correct" in said and "Correct" in run["Mitigation", mitigation.cell("cache", "note")], said)


def broken_measures(checks):
    """Every cell of the user on Mitigation."""
    model, ready = FILE["model"], on_assessment(READY)
    everything = {("Mitigation", "G%d" % r): "Yes" for lever, r in mitigation.ROW.items() if lever != "sparse"}
    whole = model.run({**ready, **everything})
    for column in "CGHIJ":
        # Two measures at a time: the others must not change.
        for pair in (("right_size", "meter"), ("clean_region", "output_length"), ("cache", "batch"), ("reasoning_budget", "accelerators"), ("sparse", "disclosure")):
            hit = {("Mitigation", "%s%d" % (column, mitigation.ROW[lever])): NA for lever in pair if column != "C" or lever in mitigation.SETS}
            run = model.run({**ready, **everything, **hit})
            here = "error value in column %s of Mitigation, %s" % (column, pair[0])
            no_errors(checks, here, run, LISTS)
            for lever, r in mitigation.ROW.items():
                note, touched = run["Mitigation", mitigation.cell(lever, "note")], ("Mitigation", "%s%d" % (column, r)) in hit
                same(checks, "%s: the note of %s" % (here, lever), "A cell of this row " + WORDS if touched else True, note if touched else WORDS not in note)
                same(checks, "%s: %s in the plan" % (here, lever), 0 if touched else whole["Mitigation", mitigation.cell(lever, "counts")], run["Mitigation", mitigation.cell(lever, "counts")])
            lines = [run["Report", "A%d" % (report.ROW["levers"] + i)] for i in range(1, 11)]
            same(checks, here + ": measures in the Report", sum(run["Mitigation", mitigation.cell(x, "counts")] for x in mitigation.ROW), sum(1 for x in lines if x))


def broken_options(checks):
    """Every cell of the user on Scenario Compare, and the lines about the organisation in the Report."""
    model, ready = FILE["model"], on_assessment(READY)
    put = lambda o, key, value: {("Scenario Compare", "%s%d" % (compare.COLUMNS[o][0], compare.OWN[key])): value}
    base = {**ready, **put(2, "model", "o3"), **put(3, "region", "Poland"), **put(4, "cache", 0.5)}
    plain = model.run(base)
    status = lambda run, o: run["Scenario Compare", compare.cell(o, "status")]
    same(checks, "four options can be compared", ["OK"] * 4, [status(plain, o) for o in compare.OPTIONS])
    for key in compare.OWN:
        run = model.run({**base, **put(2, key, NA), **put(4, key, DIV)})
        no_errors(checks, "error value in %s of options 2 and 4" % key, run, LISTS)
        same(checks, "error value in %s of options 2 and 4: status" % key, ["OK", "A cell of this option " + WORDS, "OK", "A cell of this option " + WORDS], [status(run, o) for o in compare.OPTIONS])
        same(checks, "error value in %s: the others stay" % key, [plain["Scenario Compare", compare.cell(o, "carbon")] for o in (1, 3)], [run["Scenario Compare", compare.cell(o, "carbon")] for o in (1, 3)])
        run = model.run({**base, **put(1, key, NA)})
        no_errors(checks, "error value in %s of option 1" % key, run, LISTS)
        same(checks, "error value in %s of option 1: status" % key, ["A cell of this option " + WORDS] + ["Correct option 1 first."] * 3, [status(run, o) for o in compare.OPTIONS])
    for key, r in compare.SHARED.items():
        run = model.run({**base, ("Scenario Compare", "B%d" % r): NA})
        no_errors(checks, "error value in the shared " + key, run, LISTS)
        same(checks, "error value in the shared %s: status" % key, ["A cell of the shared workload " + WORDS] * 4, [status(run, o) for o in compare.OPTIONS])
    for key, _ in report.FACTS:
        no_errors(checks, "error value in the line %s of the Report" % key, model.run({**ready, ("Report", "B%d" % report.ROW[key]): NA}), LISTS)
