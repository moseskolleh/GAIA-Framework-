"""The file itself: structure, contrast, stored values, limits, the build, LibreOffice."""

import collections
import contextlib
import datetime
import io
import os
import random
import re
import subprocess
import sys
import tempfile
import zipfile

from common import ROOT, close, read_text

from gaia import tables
from gaia.workbook import about, chain, compare, documents, inventory, mitigation, package, refs, report, usage
from gaia.workbook.recalc import CellError, Recalc, corner
import gaia.workbook                                # noqa: F401  sets up openpyxl
from openpyxl import Workbook, load_workbook
from openpyxl.utils import get_column_letter

from book.base import ANSWERS, FILE, GLOBAL, MODELS, SHEETS, TOL, assess, draw, figures, label, on_rows, same
from book.cases import BAD_ROW, GOOD, LIMITS, on_assessment
from book.plans import SETS

# -------------------------------------------------------------- the file itself
FUNCTIONS = set("""ABS AND COLUMN COUNT COUNTA COUNTIF COUNTIFS DATE EXP FIXED IF IFERROR INDEX INT ISBLANK ISERROR ISNUMBER ISTEXT LEFT LEN LN LOG10 LOWER MATCH MAX MIN
MONTH N NORMSDIST NOT OR REPT ROUND ROUNDDOWN ROW SMALL SQRT SUBSTITUTE SUM SUMIFS SUMPRODUCT SUMSQ TODAY TRIM YEAR""".split())
CALL = re.compile(r"([A-Z][A-Z0-9.]*)\(")
TEXT = re.compile(r'"((?:[^"]|"")*)"')
# The cells a user may fill with any text or value: no list and no limits.
FREE = {"Assessment": "name own_source", "Inventory": "AP", "Usage Log": "B", "Mitigation": "HI", "Model Database": "ABGHIJLRTUVWX",
        "Region Factors": "AHKLM", "Facility Profiles": "AIJ"}
FILTERS = {"Inventory": inventory.LAST, "Usage Log": usage.LAST, "Model Database": refs.MODEL.last, "Region Factors": refs.REGION.last,
           "Facility Profiles": refs.FACILITY.last, "Report": None, "Framework Comparison": None, "SDG & Reporting Map": None, "Glossary": None, "Changelog": None}


def structure(checks):
    """Order, protection, print set-up, links and the texts of every sheet."""
    book = FILE["book"]
    same(checks, "the order of the sheets", list(SHEETS), book.sheetnames)
    version = read_text("VERSION").split()[0]
    line = "Version %s · %s %s" % (version, datetime.date.fromisoformat(tables.VERSION_DATE).strftime("%B"), tables.VERSION_DATE[:4])
    same(checks, "the title", "GAIA Framework", label("Start Here", "A1"))
    checks("the file calculates again when it is opened", bool(book.calculation.fullCalcOnLoad))
    for ws in book:
        s, p = ws.title, ws.protection
        same(checks, s + ": version line", line, ws["A2"].value)
        checks(s + " is protected without a password", p.sheet and not p.password)
        checks(s + ": filters and column widths stay usable", not (p.autoFilter or p.formatColumns or p.selectUnlockedCells))
        checks(s + ": sorting is not offered, because it cannot work", p.sort is not False)
        checks(s + ": rows and columns stay in view", bool(ws.freeze_panes))
        checks(s + ": is printed as wide as the page", ws.sheet_properties.pageSetUpPr.fitToPage and ws.page_setup.fitToWidth in (1, 2, 3) and bool(ws.print_area))
        checks(s + ": has a tab colour", ws.sheet_properties.tabColor is not None)
        # Excel "repairs" a file with overlapping areas and drops what it does not like.
        areas = [list(area.cells) for area in ws.merged_cells.ranges]
        checks(s + ": every merged area has several cells", all(len(cells) > 1 for cells in areas), "%d have one" % sum(len(a) == 1 for a in areas))
        checks(s + ": no two merged areas overlap", sum(map(len, areas)) == len(set().union(*areas)))
        if s in FILTERS:
            checks(s + " has a filter", bool(ws.auto_filter.ref))
            if FILTERS[s]:
                same(checks, s + ": the filter covers every row", FILTERS[s], ws.auto_filter.ref and corner(ws.auto_filter.ref.split(":")[1])[0])
        for row in ws.iter_rows():
            for c in row:
                if c.hyperlink and c.hyperlink.location:
                    where, cell = c.hyperlink.location.rsplit("!", 1)
                    where = where.strip("'").replace("''", "'")
                    checks("%s %s: the link leads somewhere" % (s, c.coordinate), where in SHEETS and book[where][cell].row <= book[where].max_row, c.hyperlink.location)
                texts = [c.value] if isinstance(c.value, str) and c.data_type != "f" else TEXT.findall(c.value) if c.data_type == "f" else []
                for t in texts:
                    checks("%s %s: wording" % (s, c.coordinate), not re.search(r"GAIA 2\.0(?! )|satisf|optional adder|#REF!|\bsort(?:ed|ing)?\b", t) or s in ("Changelog", "Engine", "Model Database", "Methodology & Sources"), t[:120])
                    if s in SHEETS[:7]:
                        checks("%s %s: no em dash" % (s, c.coordinate), "—" not in t, t[:120])
    contrast(checks)


def words(text):
    return re.sub(r"\s+", " ", re.sub(r"[*`]", "", text)).strip()


def entries(text):
    """The rows that the sheet Changelog has to show. This reads the text by blocks, gaia/workbook/documents.py by lines."""
    out, place, part = [], None, None
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"^(#.*|[ \t]*\|.*(?:\n[ \t]*\|.*)*)$", r"\n\1\n", text, flags=re.M)  # a heading or a table is a block
    for block in re.split(r"\n\s*\n|\n(?=\s*(?:[-*]|\d+\.)\s)", text):
        block = block.strip()
        if block.startswith("## "):
            version, _, date = block[3:].partition(" — ")
            place, part = (version, date), "Summary"
        elif place is None or block in ("", "---"):
            continue
        elif block.startswith("#"):
            part = words(block.lstrip("#"))
        elif block.startswith("|"):
            head, _, *lines = [[words(cell) for cell in line.strip().strip("|").split("|")] for line in block.split("\n")]
            out += [(*place, part, ". ".join("%s: %s" % x for x in zip(head, line) if x[1]) + ".") for line in lines]
        else:
            out.append((*place, part, words(re.sub(r"^(?:[-*]|\d+\.)\s+", "", block))))
    return out


def history(checks):
    """The sheet Changelog has one row for each entry of CHANGELOG.md, in the same order, and says what "Unreleased" means.

    CHANGELOG.md has that heading only between two versions, so the sheet is written from three small texts as well."""
    def compare_rows(where, ws, text):
        head = next(r for r in range(1, 20) if ws.cell(r, 1).value == "Version")
        rows, want = [tuple(c.value or "" for c in row) for row in ws.iter_rows(min_row=head + 1, max_col=4)], entries(text)
        same(checks, where + ": the number of rows", len(want), len(rows))
        for expected, row in zip(want, rows):
            same(checks, "%s, %s: %s" % (where, expected[0], expected[3][:60]), expected, (*row[:3], words(row[3])))
            checks("%s, %s: no marks of Markdown in %s" % (where, row[0], row[3][:60]), not re.search(r"\*\*|`", row[3]))
        later = "“Unreleased” means that a change came after version %s " % tables.VERSION
        checks(where + ": it says what a change without a version is", (later in ws["A3"].value) == (want[0][0] == "Unreleased"), ws["A3"].value)

    real, read = read_text("CHANGELOG.md"), documents._text
    compare_rows("Changelog", FILE["book"]["Changelog"], real)
    checks("Changelog: the version of this file is one of them", (tables.VERSION, tables.VERSION_DATE) in {row[:2] for row in entries(real)})
    last = "## %s — %s\n\n- An *old* line\n  goes on.\n" % (tables.VERSION, tables.VERSION_DATE)
    for name, first in (("without Unreleased", ""), ("with an empty one", "## Unreleased\n\n---\n\n"),
                        ("with changes in it", "## Unreleased\n\nWords.\n\n### Data\n\n- **New.** A\n  line.\n\n| A | B |\n|---|---|\n| 1 | `2` |\n\n")):
        text, book = "# Changelog\n\nWords above.\n\n" + first + last, Workbook()
        documents._text = lambda _: text
        try:
            about.changelog(book)
        finally:
            documents._text = read
        compare_rows("a small changelog " + name, book["Changelog"], text)


def shine(color):
    part = [int(color[-6:][i:i + 2], 16) / 255 for i in (0, 2, 4)]
    r, g, b = (x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in part)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(checks):
    """4.5 to 1 between the letters and what is behind them, in every style in use."""
    def pair(where, ink, paper):
        a, b = sorted((shine(ink), shine(paper)), reverse=True)
        ratio = (a + 0.05) / (b + 0.05)
        checks("%s: contrast of %s on %s" % (where, ink, paper), ratio >= 4.5, "%.2f" % ratio)

    seen = set()
    for ws in FILE["book"]:
        for row in ws.iter_rows():
            for c in row:
                if c.value is not None:
                    ink = c.font.color.rgb if c.font.color is not None and c.font.color.type == "rgb" else "FF000000"
                    seen.add((ws.title, ink, c.fill.start_color.rgb if c.fill.fill_type == "solid" else "FFFFFFFF"))
        for area in ws.conditional_formatting:
            for rule in area.rules:
                if rule.dxf is not None and rule.dxf.fill is not None and rule.dxf.font is not None:
                    seen.add((ws.title, rule.dxf.font.color.rgb, rule.dxf.fill.bgColor.rgb))
    for where, ink, paper in sorted(seen):
        pair(where, ink, paper)
    # The rules for the grades are there, and white is what stands on them.
    for s in ("Assessment", "Inventory", "Scenario Compare", "Mitigation", "Report"):
        letters = {x for area in FILE["book"][s].conditional_formatting for rule in area.rules
                   for f in rule.formula for x in re.findall(r'^\$?[A-Z]+\$?[0-9]+="([A-E])"$', f)}
        same(checks, s + ": a colour for every grade", set("ABCDE"), letters)


def formulas_and_values(checks):
    """Every formula has the value it gives, and nothing a spreadsheet of 2016 lacks."""
    book, stored = FILE["book"], FILE["stored"]
    now, used = FILE["model"].run().everything(), set()
    for (s, r, c), value in now.items():
        cell = "%s%d" % (get_column_letter(c), r)
        where, formula, kept = "%s %s" % (s, cell), book[s][cell].value, stored[s][cell].value
        kept = "" if kept is None else kept
        if isinstance(kept, datetime.datetime):
            kept = (kept - datetime.datetime(1899, 12, 30)).days
        same(checks, where + ": the stored value is the value of the formula", value, kept)
        checks(where + ": no error value", not isinstance(value, CellError) and not str(kept).startswith("#"), str(value))
        plain = TEXT.sub('""', formula)
        used.update(CALL.findall(plain))
        depth = most = 0
        for x in plain:
            depth += (x == "(") - (x == ")")
            most = max(most, depth)
        checks(where + ": within the limits of Excel", len(formula) <= 8192 and most <= 64 and all(len(t) <= 255 for t in TEXT.findall(formula)))
        checks(where + ": the formula is locked", book[s][cell].protection.locked)
        # In a copy of a sheet, a formula that names the sheet would read the original. The Assessment does so on purpose: that is how a copy of it knows what it is.
        checks(where + ": the formula does not name its own sheet", s == "Assessment" or not {s + "!", "'%s'!" % s} & set(re.findall(r"(?:'[^']*'|\w+)!", plain)), formula[:80])
    # A reference to the next row can give the right answer for years. So every
    # row of a table must hold the formulas of the row above it, moved by one.
    # Only the rows that a user can fill in ask whether their cells were cut.
    plain = lambda f, r: re.sub(r'("(?:[^"]|"")*")|(?<![$0-9A-Z])(\$?[A-Z]{1,2})([0-9]+)(?![0-9(])',
                                lambda m: m.group(1) or "%s{%d}" % (m.group(2), int(m.group(3)) - r), f)
    parts = [("Inventory", inventory.FIRST + 1, inventory.LAST), ("Usage Log", usage.FIRST + 1, usage.LAST), ("Usage Log", usage.MONTH_FIRST + 1, usage.MONTH_LAST)]
    for t in (refs.MODEL, refs.REGION, refs.FACILITY):
        parts += [(t.sheet, t.first, t.own - 1), (t.sheet, t.own, t.last)]
    for s, first, last in parts:
        for c in range(1, book[s].max_column + 1):
            column = [book[s].cell(r, c).value for r in range(first, last + 1)]
            column = [plain(f, r) if str(f).startswith("=") else None for r, f in enumerate(column, first)]
            wanted = collections.Counter(column).most_common(1)[0][0]
            for r, f in enumerate(column, first):
                checks("%s %s%d: the same formula as in the rows around it" % (s, get_column_letter(c), r), f == wanted, "%s, others %s" % (f, wanted))
    checks("only functions that every spreadsheet has", used <= FUNCTIONS, str(sorted(used - FUNCTIONS)))
    checks("there are more than 8,000 formulas", len(now) > 8000, str(len(now)))
    with zipfile.ZipFile(FILE["path"]) as z:
        for i, s in enumerate(book.sheetnames, 1):
            xml = z.read("xl/worksheets/sheet%d.xml" % i).decode("utf-8")
            bare = re.findall(r'<c r="([A-Z]+[0-9]+)"[^>]*><f>[^<]*</f>(?:<v ?/>|<v></v>|</c>)', xml)
            blank = [x for x in bare if now.get((s,) + corner(x)) != ""]
            same(checks, s + ": no formula without a stored value", [], blank[:5])
    with_defaults = FILE["stored"]["Start Here"]["A6"].value
    want = assess({"model": tables.DEFAULTS["model"], "task": tables.DEFAULTS["task"], "region": GLOBAL, "facility": tables.DEFAULTS["facility"],
                   "requests": tables.DEFAULTS["requests"]})["energy_wh"]
    checks("the self-check on Start Here", str(with_defaults).startswith("OK.") and figures(want) + " Wh per request" in str(with_defaults), str(with_defaults))
    broken = FILE["model"].run({("Model Database", "%s%d" % (refs.MODEL.letter("e_out"), refs.MODEL.first + next(
        i for i, m in enumerate(refs.MODEL.rows) if m["model"] == tables.DEFAULTS["model"]))): 9})["Start Here", "A6"]
    checks("the self-check notices a changed table", broken.startswith("Warning."), broken)


def expected_rules():
    """{(sheet, cell): what may be entered}: a tuple (type, low, high) or a list of names."""
    out = {}
    names = lambda t, key: (t.sheet, t.letter(key), t.first, t.last + (t.last > t.filled))      # with the locked cell below, see refs.Table.col
    model, task, region = names(refs.MODEL, "model"), names(refs.TASK, "name"), names(refs.REGION, "region")
    facility, scope = names(refs.FACILITY, "profile"), names(refs.DEPLOYMENT, "name")
    lists = {"model": model, "task": task, "region": region, "facility": facility, "deployment": scope, "own_tier": ("T1", "T2", "T3", "T4")}
    lists.update({k: ("Yes", "No") for k in ANSWERS})
    limits = {k: ("decimal",) + v for k, v in LIMITS.items()}
    of = lambda key: lists.get(key) or limits.get(key)
    for key, row in chain.INPUT_ROWS.items():
        out["Assessment", "B%d" % row] = of(key)
    for r in range(inventory.FIRST, inventory.LAST + 1):
        for key, *_ in inventory.INPUTS:
            out["Inventory", "%s%d" % (inventory.COLUMN[key], r)] = of(key)
    for key, row in compare.SHARED.items():
        out["Scenario Compare", "B%d" % row] = of(key)
    for key, row in compare.OWN.items():
        for o in compare.OPTIONS:
            out["Scenario Compare", "%s%d" % (compare.COLUMNS[o][0], row)] = of(key.replace("o_", ""))
    date, most = ("date", 36526, 109574), 1e15
    month = {"month": date, "tokens_in": ("decimal", 0, most), "tokens_out": ("decimal", 1, most), "cached": ("decimal", 0, most), "requests": ("decimal", 1, most)}
    for r in range(usage.FIRST, usage.LAST + 1):
        for key, *_ in usage.INPUTS:
            out["Usage Log", "%s%d" % (usage.COLUMN[key], r)] = month.get(key) or of(key)
    kinds = {"model": model, "region": region, "tokens": ("decimal", 1, 1e9), "share": ("decimal", 0, 1)}
    for lever, row in mitigation.ROW.items():
        if lever in SETS:
            out["Mitigation", "C%d" % row] = kinds[SETS[lever]]
        out["Mitigation", "G%d" % row], out["Mitigation", "J%d" % row] = ("Yes", "No"), date
    for t, keys, rule in ((refs.MODEL, ("e_out",), limits["own_e"]), (refs.MODEL, ("lo", "hi"), ("decimal", 1e-9, 1e7)), (refs.MODEL, ("tier",), lists["own_tier"]),
                          (refs.REGION, ("ci_lo", "ci", "ci_hi"), limits["own_ci"]), (refs.REGION, ("ewif_lo", "ewif", "ewif_hi"), limits["own_ewif"]),
                          (refs.FACILITY, ("pue_lo", "pue", "pue_hi"), limits["own_pue"]), (refs.FACILITY, ("wue_lo", "wue", "wue_hi"), limits["own_wue"])):
        for r in range(t.filled + 1, t.last + 1):
            out.update({(t.sheet, "%s%d" % (t.letter(k), r)): rule for k in keys})
    return out


def limits_of_cells(checks):
    """Every input is unlocked and refuses what does not belong there."""
    book, rules = FILE["book"], {}
    for ws in book:
        for d in ws.data_validations.dataValidation:
            where = "%s: rule for %s" % (ws.title, str(d.sqref)[:30])
            if d.type is None:              # only a message beside a cell that takes any text
                checks(where + " has something to say", bool(d.showInputMessage) and bool(d.prompt) and bool(d.promptTitle), str(d.prompt))
                continue
            checks(where + " stops a wrong entry", bool(d.showErrorMessage) and d.errorStyle in (None, "stop"), str(d.errorStyle))
            checks(where + " says what to do", bool(d.error) and 10 <= len(d.error) <= 255 and bool(d.errorTitle), str(d.error))
            checks(where + ": the texts are within the limits of Excel", max(len(x or "") for x in (d.errorTitle, d.promptTitle)) <= 32
                   and max(len(x or "") for x in (d.prompt, d.formula1, d.formula2)) <= 255)
            for area in d.sqref.ranges:
                for r in range(area.min_row, area.max_row + 1):
                    for c in range(area.min_col, area.max_col + 1):
                        rules[ws.title, "%s%d" % (get_column_letter(c), r)] = d
    for (s, cell), want in expected_rules().items():
        checks("%s %s is open for input" % (s, cell), not book[s][cell].protection.locked)
        d = rules.get((s, cell))
        if want is None:
            continue
        if d is None:
            checks("%s %s has a rule" % (s, cell), False)
        elif want[0] in ("decimal", "date"):
            got = (d.type, d.operator or "between", float(d.formula1), float(d.formula2 or "nan"))
            same(checks, "%s %s: its limits" % (s, cell), (want[0], "between", float(want[1]), float(want[2])), got)
        elif len(want) == 4 and isinstance(want[2], int):
            sheet, ends = d.formula1.lstrip("=").rsplit("!", 1)
            same(checks, "%s %s: its list" % (s, cell), ("list", want[0], "$%s$%d:$%s$%d" % (want[1], want[2], want[1], want[3])), (d.type, sheet.strip("'"), ends))
        else:
            same(checks, "%s %s: its list" % (s, cell), ("list", '"%s"' % ",".join(want)), (d.type, d.formula1))
    # These cells are repeated by a formula elsewhere. In the text format -20% and 2027-01 stay what was typed.
    typed = [("Mitigation", "I%d" % r) for r in mitigation.ROW.values()]
    typed += [(t.sheet, "%s%d" % (t.letter("vintage"), r)) for t in (refs.MODEL, refs.REGION) for r in range(t.own, t.last + 1)]
    for s, cell in typed:
        same(checks, "%s %s keeps what is typed" % (s, cell), "@", book[s][cell].number_format)
    same(checks, "Mitigation: the target says so", {"calculates no formula" in str(d.prompt) for d in book["Mitigation"].data_validations.dataValidation
                                                  for a in d.sqref.ranges if a.min_col <= 9 <= a.max_col}, {True})
    # A name can be a formula, such as =Assessment!B9. The text format would show the formula itself.
    names = [("Assessment", "B%d" % chain.INPUT_ROWS["name"])] + [("Scenario Compare", "%s%d" % (compare.COLUMNS[o][0], compare.OWN["title"])) for o in compare.OPTIONS]
    names += [("Mitigation", "H%d" % r) for r in mitigation.ROW.values()]
    names += [(s, "%s%d" % (x.COLUMN["name"], r)) for s, x in (("Inventory", inventory), ("Usage Log", usage)) for r in range(x.FIRST, x.LAST + 1)]
    for s, cell in names:
        same(checks, "%s %s calculates a formula" % (s, cell), "General", book[s][cell].number_format)
    for ws in book:
        for row in ws.iter_rows():
            for c in row:
                if c.protection.locked or type(c).__name__ == "MergedCell":
                    continue
                checks("%s %s: an open cell holds no formula" % (ws.title, c.coordinate), c.data_type != "f")
                free = FREE.get(ws.title, "")
                known = c.column_letter in free if ws.title != "Assessment" else c.row in [chain.INPUT_ROWS[k] for k in free.split()] + [
                    chain.INPUT_ROWS[k] for k in ANSWERS]
                known = known or ws.title == "Report" or (ws.title == "Scenario Compare" and c.row == compare.OWN["title"])
                checks("%s %s: an open cell has a rule or needs none" % (ws.title, c.coordinate), (ws.title, c.coordinate) in rules or known)


# -------------------------------------------------- the arithmetic and the build
# A small sheet with a blank cell, texts, numbers and an error value, and what Excel answers.
SMALL = [("a", 1, None, None), ("B", 2, "x", "#N/A"), (None, 3, "open", 7), ("GPT-4", None, "Yes", "x"), ("c", 0.1035, "text", None), (" d ", -2.5, 0, 9)]
KNOWN = """
A3="" -> True | A3=0 -> True | IF(A3="",1,2) -> 1 | B4=0 -> True | B4="" -> True | ISNUMBER(B4) -> False | ISTEXT(A3) -> False | N(B4) -> 0 | N(A1) -> 0
N(B2) -> 2 | A2="b" -> True | A1="A" -> True | A1<"b" -> True | A3<"a" -> True | C4>5 -> True | B4*2 -> 0 | IF(B4>=0,1,0) -> 1 | IF(A3,1,2) -> 2
INDEX(C1:C6,1)="" -> True | INDEX(C1:C6,1) -> 0 | INDEX(C1:C6,6)="" -> False | INDEX(B1:B6,4)+1 -> 1 | IF(INDEX(A1:A6,3)="","blank","full") -> 'blank'
IF(1=1,5,1/0) -> 5 | IF(1=2,1/0,7) -> 7 | IFERROR(1/0,3) -> 3 | IFERROR(INDEX(A1:A6,9),"none") -> 'none' | IF(B1>0,"y",MATCH("zz",A1:A6,0)) -> 'y'
IFERROR(MATCH("zz",A1:A6,0),0) -> 0 | MATCH("b",A1:A6,0) -> 2 | MATCH("GPT*",A1:A6,0) -> 4 | IFERROR(MATCH("",A1:A6,0),0) -> 0
IFERROR(MATCH(TRIM(A6),A1:A6,0),0) -> 0 | IFERROR(MATCH(TRIM(A3),A1:A6,0),0) -> 0 | MATCH(0.1035,B1:B6,0) -> 5
SUM(B1:B6) -> 3.6035 | SUM(C1:C6) -> 0 | MAX(B1:B6) -> 3 | MIN(B1:B6) -> -2.5 | MAX(C1:C3) -> 0 | MAX(B4) -> 0 | MIN(B4,5) -> 5 | COUNT(A1:C6) -> 6
COUNTA(A1:C6) -> 15 | COUNTIF(A1:A6,"b") -> 1 | COUNTIF(A1:A6,"") -> 1 | COUNTIF(B1:B6,">1") -> 2 | COUNTIFS(A1:A6,"gpt-4",C1:C6,"yes") -> 1
COUNTIFS(B1:B6,">=0") -> 4 | SUMIFS(B1:B6,A1:A6,"b") -> 2 | SUMIFS(B1:B6,C1:C6,"") -> 1 | SMALL(B1:B6,2) -> 0.1035
FIXED(0.1035,3) -> '0.104' | FIXED(B5,3) -> '0.104' | FIXED(0.0015517241,5) -> '0.00155' | FIXED(1234567.5,0) -> '1,234,568' | FIXED(1234567,-3) -> '1,235,000'
FIXED(5000,-1) -> '5,000' | FIXED(-0.001,2) -> '0.00' | FIXED(2.675,2) -> '2.68' | FIXED(B4,2) -> '0.00' | FIXED(1000000000000,0) -> '1,000,000,000,000'
ROUND(2.5,0) -> 3 | ROUND(-2.5,0) -> -3 | ROUND(150.5,0) -> 151 | ROUND(1234,-2) -> 1200 | ROUNDDOWN(-0.9959,3) -> -0.995 | ROUNDDOWN(0.997,3) -> 0.997
AND(ISNUMBER(B1),NOT(ISTEXT(B1)),B1>=0) -> True | AND(ISNUMBER(A1),A1>=0) -> False | OR(A1="x",C4="yes") -> True | AND(B1>0,A1<>"") -> True
LEFT(A4,3) -> 'GPT' | LEFT(A3,2) -> '' | LEN(A3) -> 0 | LEN(TRIM(A6)) -> 1 | LOWER("ABC") -> 'abc' | SUBSTITUTE("a*b*","*","") -> 'ab' | SUBSTITUTE("a~b","?","") -> 'a~b' | REPT("x",3) -> 'xxx' | REPT("x",0) -> ''
"a"&A3&"b" -> 'ab' | "a"&B4 -> 'a' | "n"&B1 -> 'n1' | B5&"" -> '0.1035' | 1/3&"" -> '0.333333333333333' | TRIM("  a   b ") -> 'a b' | 0.1+0.2&"" -> '0.3'
SUMPRODUCT((A1:A6<>"")*(A1:A6<>"B")*(LEFT(A1:A6,3)<>"GPT")) -> 3 | SUMPRODUCT((A1:A6="")*1) -> 1 | SUMPRODUCT((B1:B6=1)*(C1:C6="")) -> 1
YEAR(46023) -> 2026 | MONTH(46023) -> 1 | DATE(2027,1,1) -> 46388 | INT(-0.5) -> -1 | INT(LOG10(0.001)) -> -3 | INT(LOG10(1000)) -> 3
ISERROR(D2) -> True | ISERROR(D1) -> False | ISERROR(A2) -> False | IF(ISERROR(D2),"e",D2) -> 'e' | IFERROR(D2,"e") -> 'e' | SUMPRODUCT(ISERROR(A1:D6)*1) -> 1
ISBLANK(D1) -> True | ISBLANK(D2) -> False | ISBLANK(B6) -> False | NOT(ISBLANK(A1)) -> True | SUMPRODUCT(ISBLANK(A1:A6)*1) -> 1 | SUMPRODUCT((B1:B6=1)*ISBLANK(C1:C6)) -> 1
SUMPRODUCT((A1:A6<>"")*(1-ISBLANK(D1:D6))) -> 3 | COUNTA(D1:D6) -> 4 | COUNTIF(D1:D6,"x") -> 1 | COUNTIF(D1:D6,"="&C2) -> 1 | COUNTIF(A1:A6,"="&A2) -> 1 | MATCH("x",D1:D6,0) -> 4
COUNTIFS(B1:B6,">0",D1:D6,"<"&TODAY()) -> 1 | COUNTIFS(D1:D6,">=0") -> 2 | IF(TODAY()>46000,1,0) -> 1 | OR(ISERROR(D1),ISERROR(D2)) -> True
ROW(A9)-ROW($A$4) -> 5 | COLUMN(T!C1) -> 3 | COLUMN() -> 6 | ROW()-ROW(F2)>0 -> True | SUMSQ(3,4) -> 25 | IFERROR(SUMSQ(ROW(#REF!)-ROW(A1),COLUMN(A1)),7) -> 7
SUMSQ(ROW(A2)-ROW(B2),COLUMN(B$2)-COLUMN(B7))=0 -> True | IFERROR(SUMSQ(ROW(B4)-ROW(B4),COLUMN(D2)-COLUMN(D1)),1) -> 0 | ROW(B1)&"" -> '1' | N(ROW(D2)) -> 2
NORMSDIST(1.5) -> 0.9331927987311419 | EXP(1) -> 2.718281828459045 | LN(2) -> 0.6931471805599453 | SQRT(2) -> 1.4142135623730951 | 2^3 -> 8 | ABS(B6) -> 2.5
"""
# What the package does differently from Excel. recalc.py has its own version of these.
CORRECTED = ('FIXED(0.1035,3)', 'FIXED(B5,3)', 'FIXED(2.675,2)', 'TRIM("  a   b ")', '0.1+0.2&""', '1/3&""')


def arithmetic(checks):
    """recalc.py against known answers and against the ExcelModel of the package."""
    book = Workbook()
    ws = book.active
    ws.title = "T"
    for r, row in enumerate(SMALL, 1):
        for c, x in enumerate(row, 1):
            ws.cell(r, c, x)
    known = [x.strip().rsplit(" -> ", 1) for line in KNOWN.strip().split("\n") for x in line.split(" | ")]
    for r, (formula, _) in enumerate(known, 1):
        ws.cell(r, 6, "=" + formula)
    values = Recalc(book).run().everything()
    with tempfile.TemporaryDirectory(prefix="gaia-test-") as folder:
        path = os.path.join(folder, "small.xlsx")
        with open(path, "wb") as f:
            f.write(package.to_bytes(book, values))
        theirs = whole_model(path)
    for r, (formula, answer) in enumerate(known, 1):
        want, got = eval(answer, {}), values["T", r, 6]             # a literal from the table above
        same(checks, "recalc: " + formula, want, got)
        if formula not in CORRECTED:
            same(checks, "ExcelModel: " + formula, want, theirs["T", r, 6])
    used = {x for f in FILE["model"].formulas.values() for x in CALL.findall(TEXT.sub('""', f))}
    tried = {x for f, _ in known for x in CALL.findall(TEXT.sub('""', f))}
    checks("every function of the workbook is tried", used <= tried, str(sorted(used - tried)))


def whole_model(path):
    """{(sheet, row, column): value} from the full calculation of the package."""
    import formulas
    out, names = {}, {s.upper(): s for s in load_workbook(path, read_only=True).sheetnames}
    with contextlib.redirect_stderr(io.StringIO()):         # it shows a progress bar
        solution = formulas.ExcelModel().loads(path).finish().calculate()
    for key, value in solution.items():
        m = re.fullmatch(r"'\[[^\]]+\](.+)'!([A-Z]+[0-9]+)", str(key))
        if m and hasattr(value, "value"):
            x = value.value.ravel()[0]
            out[(names[m.group(1).replace("''", "'")],) + corner(m.group(2))] = x.item() if hasattr(x, "item") else x
    return out


def rebuild(checks):
    """Two builds in processes of their own give the same bytes, and the file is one of them."""
    with tempfile.TemporaryDirectory(prefix="gaia-test-") as folder:
        paths = [os.path.join(folder, x) for x in ("one.xlsx", "two.xlsx")]
        running = [subprocess.Popen([sys.executable, os.path.join(ROOT, "build_workbook.py"), "--out", p], cwd=folder, stdout=subprocess.PIPE,
                                    stderr=subprocess.STDOUT, text=True, env=dict(os.environ, PYTHONHASHSEED=seed, TZ=zone))
                   for p, seed, zone in zip(paths, ("1", "2"), ("UTC", "Asia/Tokyo"))]
        for p in running:
            said = p.communicate(timeout=240)[0]
            checks("the workbook can be built", p.returncode == 0, said[-500:])
        if any(p.returncode for p in running):
            return
        one, two = (open(p, "rb").read() for p in paths)
        checks("two builds give the same bytes", one == two)
        import build_workbook
        found = build_workbook.stale(FILE["path"], one)
        checks("the file is what the sources give", not found, "run python3 build_workbook.py. " + "; ".join(found[:3]))
        with zipfile.ZipFile(io.BytesIO(one)) as z:
            checks("the file carries no time of the build", {x.date_time for x in z.infolist()} == {(1980, 1, 1, 0, 0, 0)})
            core = z.read("docProps/core.xml").decode("utf-8")
            same(checks, "the dates in the file are the date of the version", {tables.VERSION_DATE}, set(re.findall(r">(\d{4}-\d\d-\d\d)T", core)))


# ------------------------------------------------------- the slow comparisons
def awkward():
    """One workbook with inputs on every sheet, among them wrong ones."""
    r = random.Random(7)
    changes = on_assessment(dict(draw(r, "o3"), region=GLOBAL, requests=1234, tokens_out=5000, cache=0.2, task="Heavy"))
    rows = [dict(draw(r, x), name="Case") for x in list(MODELS)[::5]] + [dict(GOOD, **x) for x, _ in BAD_ROW[:12]]
    changes.update(on_rows("Inventory", inventory.COLUMN, inventory.FIRST + 1, rows[:inventory.ROWS - 1]))
    changes.update({("Mitigation", "G%d" % row): "Yes" for lever, row in mitigation.ROW.items() if lever != "sparse"})
    changes.update({("Scenario Compare", "E%d" % compare.OWN["region"]): "Poland", ("Scenario Compare", "H%d" % compare.OWN["cache"]): 7})
    changes.update(on_rows("Usage Log", usage.COLUMN, usage.FIRST + 1, [
        {"month": datetime.datetime(2027, 1 + i, 9), "name": "Case", "model": x, "tokens_in": 1000, "tokens_out": 10 ** i, "region": GLOBAL,
         "facility": tables.DEFAULTS["facility"], "requests": i or None} for i, x in enumerate(list(MODELS)[:9])]))
    return changes


def with_errors():
    """The awkward workbook with error values pasted over inputs of every sheet but the Assessment."""
    changes, broken = awkward(), CellError("#N/A")
    changes.update({("Inventory", "%s%d" % (inventory.COLUMN[key], inventory.FIRST + 2 + i)): broken for i, (key, *_) in enumerate(inventory.INPUTS)})
    changes.update({("Usage Log", "%s%d" % (usage.COLUMN[key], usage.FIRST + 2 + i)): broken for i, (key, *_) in enumerate(usage.INPUTS[:6])})
    changes.update({("Mitigation", "%s%d" % (c, mitigation.ROW[lever])): broken for c, lever in zip("CGHIJ", ("right_size", "cache", "batch", "meter", "output_length"))})
    changes.update({("Scenario Compare", "H%d" % compare.OWN["o_requests"]): broken, ("Report", "B%d" % report.ROW["organisation"]): broken})
    for t, keys in ((refs.MODEL, ("model", "e_out", "status")), (refs.REGION, ("region", "ci", "source")), (refs.FACILITY, ("profile", "pue", "notes"))):
        changes.update({(t.sheet, "%s%d" % (t.letter(key), t.filled + 1 + i)): broken for i, key in enumerate(keys)})
    return changes


def office(checks):
    """The committed file and three awkward ones in ExcelModel and in LibreOffice."""
    with tempfile.TemporaryDirectory(prefix="gaia-test-") as folder:
        paths = [os.path.join(folder, "defaults.xlsx")]
        with open(FILE["path"], "rb") as f, open(paths[0], "wb") as g:
            g.write(f.read())
        stopped = on_assessment(dict(GOOD, requests=CellError("#DIV/0!")))
        for name, changes in (("awkward", awkward()), ("errors", with_errors()), ("stopped", stopped)):
            book = load_workbook(FILE["path"])
            for (s, cell), value in changes.items():
                book[s][cell].value = value
            values = Recalc(book).run().everything()
            wrong = [at for at, x in values.items() if isinstance(x, CellError)]
            checks("%s.xlsx: no formula gives an error" % name, not wrong, str(wrong[:5]))
            paths.append(os.path.join(folder, name + ".xlsx"))
            with open(paths[-1], "wb") as g:
                g.write(package.to_bytes(book, values))
        os.makedirs(os.path.join(folder, "profile", "user"))
        with open(os.path.join(folder, "profile", "user", "registrymodifications.xcu"), "w") as f:
            f.write('<?xml version="1.0" encoding="UTF-8"?><oor:items xmlns:oor="http://openoffice.org/2001/registry"><item oor:path="/org.openoffice.Office.Calc'
                    '/Formula/Load"><prop oor:name="OOXMLRecalcMode" oor:op="fuse"><value>0</value></prop></item></oor:items>')
        res = subprocess.run(["soffice", "-env:UserInstallation=file://" + os.path.join(folder, "profile"), "--headless", "--convert-to", "xlsx",
                              "--outdir", os.path.join(folder, "out")] + paths, capture_output=True, text=True, timeout=300)
        checks("LibreOffice converts the file", res.returncode == 0, res.stderr[-300:])
        for path in paths:
            ours, theirs = load_workbook(path, data_only=True), load_workbook(os.path.join(folder, "out", os.path.basename(path)), data_only=True)
            for name, other in (("LibreOffice", lambda s, r, c: theirs[s].cell(r, c).value), ("ExcelModel", whole_model(path).get)):
                for s, r, c in FILE["model"].formulas:
                    want = ours[s].cell(r, c).value
                    got = other(s, r, c) if name == "LibreOffice" else other((s, r, c))
                    want, got = ((x - datetime.datetime(1899, 12, 30)).days if isinstance(x, datetime.datetime) else "" if x is None else x for x in (want, got))
                    if isinstance(want, str) and isinstance(got, str):
                        # At an exact tie the programs may round the last figure of a text differently.
                        a, b = (re.findall(r"[0-9.,]*[0-9]", x) for x in (want, got))
                        ok = want == got or (len(a) == len(b) and re.sub("[0-9.,]", "", want) == re.sub("[0-9.,]", "", got)
                                             and all(close(float(x.replace(",", "")), float(y.replace(",", "")), 0.01) for x, y in zip(a, b)))
                    elif isinstance(want, (int, float)) and isinstance(got, (int, float)):
                        ok = close(want, got, TOL) or max(abs(want), abs(got)) < 1e-9
                    else:
                        ok = want == got
                    checks("%s, %s, %s R%dC%d" % (name, os.path.basename(path), s, r, c), ok, "stored %r, there %r" % (want, got))
