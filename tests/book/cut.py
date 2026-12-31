"""Input cells that a user cuts and pastes, or drags, to another place.

A formula follows the cell it reads. So after a cut the formulas of one row read
another row, and a use case could be counted twice or a number could come from the
wrong row. LibreOffice leaves the formulas that read the cell at the new place as
they are, Excel gives them #REF!. Both are played through here: the formulas are
rewritten as the program does it, and then every sheet has to say what happened.
"""

import copy
import datetime
import re

from gaia.workbook import assessment, chain, compare, inventory, mitigation, refs, usage
from gaia.workbook.recalc import corner
import gaia.workbook                                # noqa: F401  sets up openpyxl
from openpyxl.utils import get_column_letter

from book.base import DASH, FILE, on_rows, same
from book.cases import GOOD, on_assessment
from book.entries import LISTS, missing, no_errors

PROGRAMS = ("LibreOffice", "Excel")
WORDS = " were cut or dragged. Undo it, then copy the values instead."
# A text, or the address of a cell or a range with an optional sheet.
ADDRESS = re.compile(r'"(?:[^"]|"")*"|(?:(\'(?:[^\']|\'\')+\'|[A-Za-z_][A-Za-z0-9_]*)!)?(\$?[A-Z]{1,3}\$?[0-9]+)(?::(\$?[A-Z]{1,3}\$?[0-9]+))?(?![A-Za-z0-9_(])')
READERS = {}        # cell -> the formulas that name it, or a range of one row or column with it


def read_by(cells):
    """The formulas that a move of these cells can change."""
    if not READERS:
        for key, formula in FILE["model"].formulas.items():
            for m in ADDRESS.finditer(formula):
                if m.group(2):
                    sheet, (r1, c1), (r2, c2) = place(m, key[0])
                    if r1 == r2 or c1 == c2:
                        for r in range(r1, min(r2, r1 + 60) + 1):
                            for c in range(c1, c2 + 1):
                                READERS.setdefault((sheet, r, c), set()).add(key)
    return set().union(*(READERS.get(x, ()) for x in cells))


def place(m, home):
    sheet = home if m.group(1) is None else m.group(1).strip("'").replace("''", "'")
    return sheet, corner(m.group(2)), corner(m.group(3) or m.group(2))


def cut(changes, sheet, moves, program):
    """The workbook with `changes` in it, after the cells of `moves` {from: to} were
    cut and pasted on `sheet` with this program."""
    key = lambda ref: (sheet,) + corner(ref)
    to = {key(a): key(b) for a, b in moves.items()}
    lost = set(to.values()) - set(to)
    model = copy.copy(FILE["model"])
    model.formulas, model.parsed = dict(model.formulas), dict(model.parsed)
    for at in read_by(set(to) | lost):
        def follow(m):
            if not m.group(2):
                return m.group(0)
            there, a, b = place(m, at[0])
            cells = [(there, r, c) for r in range(a[0], b[0] + 1) for c in range(a[1], b[1] + 1)]
            if all(x in to for x in cells):
                ends = [to[(there,) + x][1:] for x in (a, b)]
                words = ["$%s$%d" % (get_column_letter(c), r) for r, c in ends]
                return ("%s!" % m.group(1) if m.group(1) else "") + words[0] + (":" + words[1] if m.group(3) else "")
            if program == "Excel" and all(x in lost for x in cells):
                return "#REF!"
            return m.group(0)
        model.formulas[at] = ADDRESS.sub(follow, model.formulas[at])
        model.parsed.pop(at, None)
    now, after = {(s,) + corner(ref): v for (s, ref), v in changes.items()}, {}
    old = {x: now.get(x, FILE["model"].constants.get(x)) for x in to}
    now.update({x: None for x in to})
    now.update({to[x]: v for x, v in old.items()})
    after = {(s, "%s%d" % (get_column_letter(c), r)): v for (s, r, c), v in now.items()}
    return model.run(after)


def row(sheet, columns, a, b, keys):
    return {"%s%d" % (columns[k], a): "%s%d" % (columns[k], b) for k in keys}


def edges(checks):
    """Excel shortens a range when its first or last cell is cut. So a range over
    several rows begins and ends on a locked cell, which nobody can cut."""
    book, seen = FILE["book"], set()
    for (sheet, r, c), formula in FILE["model"].formulas.items():
        for m in ADDRESS.finditer(formula):
            if m.group(2):
                there, a, b = place(m, sheet)
                if a[0] != b[0] and (there, a, b) not in seen:
                    seen.add((there, a, b))
                    checks("%s!%s, first read by %s %s%d: both ends are locked" % (there, m.group(0).split("!")[-1], sheet, get_column_letter(c), r),
                           book[there].cell(*a).protection.locked and book[there].cell(*b).protection.locked)
                if sheet in LISTS and there not in LISTS:
                    cells = [(there, x, y) for x in range(a[0], b[0] + 1) for y in range(a[1], b[1] + 1)]
                    checks("%s %s%d reads only fixed values of the sheet %s" % (sheet, get_column_letter(c), r, there), not any(x in FILE["model"].formulas for x in cells))
    checks("there are ranges over several rows", len(seen) > 100, str(len(seen)))


def cut_rows(checks, program):
    """The Inventory, the Usage Log and the yellow rows of the three tables."""
    C, first, keys = inventory.COLUMN, inventory.FIRST + 1, [k for k, *_ in inventory.INPUTS]
    status = lambda run, s, c, r: run[s, "%s%d" % (c, r)]
    use = dict(GOOD, tokens_in=9000, tokens_out=800, cache=0.1, market_ci=80, adder=0.1, necessity="Yes", evidence="x")
    checks("the use case for the cuts fills every column but two", len(set(keys) - set(use)) <= 2, str(set(keys) - set(use)))
    # One whole row goes to an empty row. Then one cell for every column goes to the row below.
    rows = [dict(use, name="Row %d" % i, requests=1000 + i) for i in range(2 + 2 * len(keys))]
    changes, free = on_rows("Inventory", C, first, rows), first + len(rows) + 2
    moves = row("Inventory", C, first + 1, free, keys)
    for i, k in enumerate(keys):
        moves.update(row("Inventory", C, first + 2 + 2 * i, first + 3 + 2 * i, [k]))
    run = cut(changes, "Inventory", moves, program)
    here = "%s, cut on the Inventory" % program
    no_errors(checks, here, run)
    said = "Cells of this row" + WORDS
    same(checks, here + ": a row that nobody touched", "OK", status(run, "Inventory", C["status"], first))
    same(checks, here + ": the row that was cut", said, status(run, "Inventory", C["status"], first + 1))
    same(checks, here + ": the row it went to", "OK" if program == "LibreOffice" else said, status(run, "Inventory", C["status"], free))
    good = {first: 1000}
    if program == "LibreOffice":
        good[free] = 1001
    for i, k in enumerate(keys):
        a, b = first + 2 + 2 * i, first + 3 + 2 * i
        same(checks, "%s: the row whose %s was cut" % (here, k), said, status(run, "Inventory", C["status"], a))
        same(checks, "%s: the row that got the %s" % (here, k), "OK" if program == "LibreOffice" else said, status(run, "Inventory", C["status"], b))
        if program == "LibreOffice":
            good[b] = 1000 + (a if k == "requests" else b) - first
    wrong = 1 + len(rows) - len(good)
    same(checks, here + ": the use cases that count", "Total: %d use case%s" % (len(good), "" if len(good) == 1 else "s"), run["Inventory", "A%d" % inventory.TOTAL])
    same(checks, here + ": the rows that do not", "%d rows are left out of the totals. The column Status says what to correct. 1 example row is not counted." % wrong, run["Inventory", "B%d" % inventory.TOTAL])
    checks(here + ": the Report says so too", "%d rows of the Inventory cannot be computed and are left out of the totals." % wrong in missing(run), str(missing(run)))
    plain = FILE["model"].run(on_rows("Inventory", C, first, [dict(use, requests=n) for n in good.values()]))
    for key in ("e_low", "e_mid", "e_high", "c_mid", "c_market", "embodied", "water"):
        at = "Inventory", "%s%d" % (C[key], inventory.TOTAL)
        same(checks, "%s: the total of %s" % (here, key), plain[at], run[at])

    U, first, keys = usage.COLUMN, usage.FIRST + 1, [k for k, *_ in usage.INPUTS]
    log = dict(month=datetime.datetime(2027, 1, 1), name="Case", model="o3", tokens_in=5000, tokens_out=900, cached=100, requests=10, region="France",
               facility="On-premises (legacy)", market_ci=80)
    changes, free = on_rows("Usage Log", U, first, [log] * (2 + 2 * len(keys))), first + 4 + 2 * len(keys)
    moves = row("Usage Log", U, first + 1, free, keys)
    for i, k in enumerate(keys):
        moves.update(row("Usage Log", U, first + 2 + 2 * i, first + 3 + 2 * i, [k]))
    run = cut(changes, "Usage Log", moves, program)
    here = "%s, cut on the Usage Log" % program
    no_errors(checks, here, run)
    for r in range(first, free + 1):
        got = r == free or (r >= first + 2 and (r - first) % 2 == 1 and r < free - 1)
        want = "OK" if r == first or (got and program == "LibreOffice") else "" if r == free - 1 or r == free - 2 else said
        same(checks, "%s: the status of row %d" % (here, r), want, status(run, "Usage Log", U["status"], r))
    counted = 1 if program == "Excel" else 2 + len(keys)
    one = FILE["model"].run(on_rows("Usage Log", U, first, [log]))
    for key in ("e_low", "e_mid", "e_high", "c_mid", "c_market", "embodied", "water"):
        at = "Usage Log", "%s%d" % (U[key], usage.TOTAL)
        same(checks, "%s: the total of %s" % (here, key), one[at] * counted, run[at])
        if key in usage.MONTH_COLUMN:
            at = "Usage Log", "%s%d" % (usage.MONTH_COLUMN[key], usage.MONTH_FIRST)
            same(checks, "%s: the first month, %s" % (here, key), one[at] * counted, run[at])

    # One row of each table is in use. Its cells go to another row, all together or one by one.
    own = {refs.MODEL: dict(model="Mine", provider="Me", status="current", cls="Mid", reasoning="no", openness="open", license="MIT", arch="dense", params_total=7, params_active=7,
                            ctx_tokens=9000, released="2027", lo=0.1, e_out=0.2, hi=0.3, tier="T1", kind="own", vintage="2027", basis="Meter", energy_source="Me", source="Me",
                            smaller="Other 1", sparse="Other 1"),
           refs.REGION: dict(region="Home", ci_lo=10, ci=20, ci_hi=30, ewif_lo=1, ewif=2, ewif_hi=3, vintage="2027", source="Me", ewif_source="Me", notes="x"),
           refs.FACILITY: dict(profile="Cellar", pue_lo=1, pue=1.1, pue_hi=1.2, wue_lo=0, wue=0.1, wue_hi=0.2, source="Me", notes="x")}
    use = dict(GOOD, model="Mine", region="Home", facility="Cellar", tokens_in=1000, tokens_out=100)
    for t, cells in own.items():
        name, check, last = next(iter(cells)), t.letter("check"), t.last
        checks("%s: the row fills every open cell" % t.sheet, set(cells) == {k for k in t.columns if k not in ("check", "rank", "ci_ok", "ewif_ok")})
        base = {**on_assessment(use), **on_rows("Inventory", C, inventory.FIRST + 1, [use])}
        for other, its in own.items():
            base.update(on_rows(other.sheet, {k: other.letter(k) for k in its}, other.last, [its]))
        columns = {k: t.letter(k) for k in cells}
        run = cut(base, t.sheet, row(t.sheet, columns, last, last - 3, cells), program)
        here = "%s, a row of %s was cut" % (program, t.sheet)
        no_errors(checks, here, run)
        same(checks, here + ": the row check", [said, "OK" if program == "LibreOffice" else said], [run[t.sheet, "%s%d" % (check, r)] for r in (last, last - 3)])
        words = run["Assessment", "A6"]
        checks(here + ": the Assessment", words.startswith("OK") if program == "LibreOffice" else "incomplete row" in words and "Undo it" in words, words)
        # One by one, each from its own row to the row above. Rows with other names, so that each stands once.
        for part in (list(cells)[0::3], list(cells)[1::3], list(cells)[2::3]):
            changes, moves, top = dict(base), {}, last - 1 if t is refs.MODEL else t.last
            for i, k in enumerate(part):
                r = top - 2 * i
                changes.update(on_rows(t.sheet, columns, r - 1, [dict(cells, **{name: "Other %d" % (2 * i + j)}) for j in (1, 2)]))
                moves.update(row(t.sheet, columns, r, r - 1, [k]))
            run = cut(changes, t.sheet, moves, program)
            here = "%s, cut in %s: %s" % (program, t.sheet, ", ".join(part))
            no_errors(checks, here, run)
            for i, k in enumerate(part):
                r = top - 2 * i
                same(checks, "%s: the row whose %s was cut" % (here, k), said, run[t.sheet, "%s%d" % (check, r)])
                same(checks, "%s: the row that got the %s" % (here, k), "OK" if program == "LibreOffice" else said, run[t.sheet, "%s%d" % (check, r - 1)])


def cut_inputs(checks, program):
    """One input of the Assessment after the other goes to the input below it."""
    R, use = assessment.RESULT_ROWS, dict(GOOD, name="Help desk", tokens_in=9000, market_ci=80, cache=0.1, own_e=0.3, own_tier="T1", own_pue=1.2, necessity="Yes")
    keys = list(chain.INPUT_ROWS)
    notes = ["F%d" % r for r in chain.INPUT_ROWS.values() if ("Assessment", r, 6) in FILE["model"].formulas]
    checks("some notes beside the inputs are calculated", len(notes) > 4, str(notes))
    for i, key in enumerate(keys):
        a, b = chain.INPUT_ROWS[key], chain.INPUT_ROWS[keys[i - 1 if i == len(keys) - 1 else i + 1]]
        run = cut(on_assessment(use), "Assessment", {"%s%d" % (c, a): "%s%d" % (c, b) for c in "BCD"}, program)
        here = "%s, B%d of the Assessment (%s) was cut to B%d" % (program, a, key, b)
        no_errors(checks, here, run, LISTS)
        same(checks, here + ": the status line", "Check this input. Input cells: some" + WORDS, run["Assessment", "A6"])
        checks(here + ": no result", run["Assessment", "A5"].startswith("No result yet"), run["Assessment", "A5"])
        same(checks, here + ": no value", [DASH] * 6, [run["Assessment", "%s%d" % (c, R[x])] for x in ("energy_wh", "carbon_kg") for c in "BCD"])
        same(checks, here + ": a calculated note would speak of another cell, so all are empty", [""] * len(notes), [run["Assessment", ref] for ref in notes])
        said = run["Scenario Compare", compare.cell(2, "status")]
        checks(here + ": the other sheets point there", "Correct" in said and "Correct" in run["Mitigation", mitigation.cell("cache", "note")], said)


def cut_choices(checks, program):
    """The options of Scenario Compare and the measures on Mitigation."""
    base = {**on_assessment(dict(GOOD, tokens_in=9000)), **{("Scenario Compare", "%s%d" % (compare.COLUMNS[o][0], compare.OWN["cache"])): 0.1 * o for o in (2, 3, 4)}}
    status = lambda run: [run["Scenario Compare", compare.cell(o, "status")] for o in compare.OPTIONS]
    same(checks, "the options before a cut", ["OK"] * 4, status(FILE["model"].run(base)))
    cells = lambda a, b, r, q: {"%s%d" % (x, r): "%s%d" % (y, q) for x, y in zip(compare.COLUMNS[a], compare.COLUMNS[b])}
    of_option = "Cells of this option" + WORDS
    for key, r in compare.OWN.items():
        run = cut(base, "Scenario Compare", cells(2, 3, r, r), program)
        here = "%s, %s of option 2 was cut to option 3" % (program, key)
        no_errors(checks, here, run, LISTS)
        same(checks, here, ["OK", of_option, "OK" if program == "LibreOffice" else of_option, "OK"], status(run))
        run = cut(base, "Scenario Compare", cells(1, 4, r, r), program)
        same(checks, "%s, %s of option 1 was cut" % (program, key), [of_option] + ["Correct option 1 first."] * 3, status(run))
    # An option without a value of its own is not in use, but a cut cell of it still counts.
    empty = {**base, **{("Scenario Compare", "%s%d" % (compare.COLUMNS[o][0], r)): None for o in (2, 3, 4) for r in compare.OWN.values()}}
    same(checks, "empty options before a cut", ["OK"] + ["Not used"] * 3, status(FILE["model"].run(empty)))
    for key, r in compare.OWN.items():
        run = cut(empty, "Scenario Compare", cells(2, 3, r, r), program)
        same(checks, "%s, the empty %s of option 2 was cut to option 3" % (program, key), ["OK", of_option, "Not used" if program == "LibreOffice" else of_option, "Not used"], status(run))
    for r in compare.SHARED.values():
        run = cut(base, "Scenario Compare", cells(1, 1, r, r - 1 if r > min(compare.SHARED.values()) else r + 1), program)
        no_errors(checks, "%s, the shared cell B%d was cut" % (program, r), run, LISTS)
        same(checks, "%s, the shared cell B%d was cut" % (program, r), ["Cells of the shared workload" + WORDS] * 4, status(run))
    base = {**on_assessment(dict(GOOD, tokens_in=9000)), **{("Mitigation", "G%d" % r): "Yes" for lever, r in mitigation.ROW.items() if lever != "sparse"}}
    whole, rows = FILE["model"].run(base), mitigation.ROW
    for column in "CGHIJ":
        a, b = ("right_size", "cache") if column == "C" else ("meter", "batch")
        run = cut(base, "Mitigation", {"%s%d" % (column, rows[a]): "%s%d" % (column, rows[b])}, program)
        here = "%s, column %s of Mitigation was cut from %s to %s" % (program, column, a, b)
        no_errors(checks, here, run, LISTS)
        for lever in rows:
            hit = lever == a or (lever == b and program == "Excel")
            note = run["Mitigation", mitigation.cell(lever, "note")]
            checks("%s: the note of %s" % (here, lever), (note == "Cells of this row" + WORDS) == hit, note)
            if hit or lever != b:
                same(checks, "%s: %s in the plan" % (here, lever), 0 if hit else whole["Mitigation", mitigation.cell(lever, "counts")], run["Mitigation", mitigation.cell(lever, "counts")])
