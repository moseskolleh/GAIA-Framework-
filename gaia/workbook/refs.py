"""Where things live, and the pieces of formulas several sheets share.

A reference table is described once, here, with room for the rows a user adds.
Every lookup and every dropdown list reads the whole range, so an added row is
found without touching a formula.
"""

from openpyxl.utils import get_column_letter

from .. import engine, tables
from .layout import DASH, literal, quoted

START, ASSESSMENT, INVENTORY, COMPARE = "Start Here", "Assessment", "Inventory", "Scenario Compare"
USAGE, MITIGATION, REPORT, ENGINE = "Usage Log", "Mitigation", "Report", "Engine"
MODELS, REGIONS, FACILITIES, GRADING = "Model Database", "Region Factors", "Facility Profiles", "Grading"
METHOD, FRAMEWORKS, ALIGNMENT = "Methodology & Sources", "Framework Comparison", "SDG & Reporting Map"
GLOSSARY, CHANGELOG = "Glossary", "Changelog"

ORDER = (START, ASSESSMENT, INVENTORY, COMPARE, USAGE, MITIGATION, REPORT, ENGINE, MODELS, REGIONS,
         FACILITIES, GRADING, METHOD, FRAMEWORKS, ALIGNMENT, GLOSSARY, CHANGELOG)


class Table:
    """A table on a sheet: a header row, its rows and room for more.

    `columns` names the column letters, or is just the keys when they stand in
    A, B, C and so on. A key with two letters, "B:F", is one merged cell. `blank`
    says what a cell means that a user left empty in a row of their own. The last
    `examples` rows with data are there for the user to change."""

    def __init__(self, sheet, head, columns, rows, room=0, blank=None, examples=0):
        if not isinstance(columns, dict):
            columns = {key: get_column_letter(i) for i, key in enumerate(columns, 1)}
        self.sheet, self.head, self.columns, self.blank = sheet, head, columns, blank or {}
        self.rows = list(rows)
        self.first = head + 1
        self.filled = head + len(self.rows)          # last row with data
        self.own = self.filled + 1 - examples        # first row a user can fill in
        self.last = self.filled + room               # last row a user can fill in

    def letter(self, key):
        return self.columns[key].split(":")[0]

    def col(self, key):
        """The whole column as an absolute range. Excel shortens a range when its
        last cell is cut, so under the rows of the user it holds one locked cell."""
        c = self.letter(key)
        return "%s!$%s$%d:$%s$%d" % (quoted(self.sheet), c, self.first, c, self.last + (self.last > self.filled))

    def at(self, key, position):
        """The cell of a column at a position found by locate(). A formula would
        read an empty cell as 0, so the columns in `blank` give their word for it."""
        cell = "INDEX(%s,%s)" % (self.col(key), position)
        return 'IF(%s="",%s,%s)' % (cell, text(self.blank[key]), cell) if key in self.blank else cell

    def cell(self, key, name, by="id"):
        """The one cell of the row whose `by` field is `name`."""
        for i, row in enumerate(self.rows):
            if row[by] == name:
                return "%s!$%s$%d" % (quoted(self.sheet), self.letter(key), self.first + i)
        raise SystemExit("build_workbook.py: the table on sheet %s has no row %r" % (self.sheet, name))

    def area(self):
        """The header and every row, for the filter."""
        ends = [c.split(":")[-1] for c in self.columns.values()]
        return "%s%d:%s%d" % (self.letter(next(iter(self.columns))), self.head, ends[-1], self.last)


def model_rows():
    """Class estimates, current models, superseded models, the user's own row."""
    rows = tables.models()
    own = [m for m in rows if tables.is_custom(m)]
    rest = [m for m in rows if not tables.is_custom(m)]
    return (tables.class_estimates() + [m for m in rest if m["status"] == "current"]
            + [m for m in rest if m["status"] != "current"] + own)


def basis(m):
    """What an energy figure rests on, the same four words as web/js/usecase.js."""
    if m["anchored"]:
        return "placeholder"
    if m["derived"]:
        return "derived"
    return "own" if tables.is_custom(m) else "published"


NO_SOURCE, NOT_GIVEN = "No source recorded yet", "No source given"
MODEL = Table(MODELS, 5, (
    "model", "provider", "status", "cls", "reasoning", "openness", "license", "arch", "params_total",
    "params_active", "ctx_tokens", "released", "lo", "e_out", "hi", "tier", "kind", "vintage", "check",
    "basis", "energy_source", "source", "smaller", "sparse"), model_rows(), room=40, blank={
        "kind": "own", "reasoning": "unknown", "openness": "unknown", "ctx_tokens": DASH, "vintage": DASH,
        "energy_source": NOT_GIVEN}, examples=1)
REGION = Table(REGIONS, 5, (
    "region", "ci_lo", "ci", "ci_hi", "ewif_lo", "ewif", "ewif_hi", "vintage", "rank", "check",
    "source", "ewif_source", "notes", "ci_ok", "ewif_ok"), tables.regions(), room=15, blank={
        "vintage": DASH, "source": NOT_GIVEN, "ewif_source": NO_SOURCE})
FACILITY = Table(FACILITIES, 5, (
    "profile", "pue_lo", "pue", "pue_hi", "wue_lo", "wue", "wue_hi", "check", "source", "notes"),
    tables.facilities(), room=10, blank={"source": NOT_GIVEN})
TASK = Table(GRADING, 5, (
    "name", "code", "tin", "tout", "out_min", "out_max", "a", "b", "c", "d", "desc"), tables.grading())


def guidance_rows():
    """One row for every pair of grade and flag, so that a lookup needs no parsing."""
    rows = tables.guidance()
    return [{"key": "%s, %s" % (g, f), "guidance": engine.guidance(g, f, rows)}
            for g in engine.GRADES for f in ("F0", "F1", "F2+", engine.NOT_ASSESSED)]


GUIDANCE = Table(GRADING, TASK.last + 4, {"key": "A", "guidance": "B:K"}, guidance_rows())
QUESTION = Table(GRADING, GUIDANCE.last + 4, {
    "name": "A", "question": "B:F", "evidence": "G:J", "if_no": "K"}, tables.frugality())
NOTICE = Table(GRADING, QUESTION.last + 4, {"title": "A", "when": "B:F", "text": "G:K"},
               [dict(row, id=key) for key, row in tables.notices().items()])
DEPLOYMENT = Table(GRADING, NOTICE.last + 4, {"name": "A", "scope": "B:K"}, tables.DEPLOYMENTS)

CONSTANT = Table(ENGINE, 6, {
    "name": "A", "low": "B", "value": "C", "high": "D", "unit": "E", "source": "F", "vintage": "G", "note": "H"},
    [dict(row, id=key) for key, row in tables.constants().items()])
EQUIVALENT = Table(ENGINE, CONSTANT.last + 4, {
    "equivalent": "A", "factor": "C", "per_unit": "E", "source": "F"}, tables.equivalents())

NO_LIMIT = "no upper end"           # Reasoning has no longest typical output
# The number format of a cell that keeps what is typed. Without it a program stores
# -20% or 2027-01 as a number, and a formula that repeats the cell shows the number.
# It also keeps a formula as text. So a name, which may be a formula, does not have it.
AS_TYPED = "@"


def constant(key):
    return CONSTANT.cell("value", key)


# -------------------------------------------------------------- formula pieces
def text(s):
    """A text constant inside a formula."""
    return '"%s"' % s.replace('"', '""')


def locate(cell, *columns):
    """Position of a name in a column, 0 when it is not there.

    MATCH reads * and ? in the looked-up text as wildcards, so "GPT*" would
    quietly find the first GPT row. The second look compares the whole name."""
    one = "IFERROR(IF(INDEX({c},MATCH(TRIM({x}),{c},0))=TRIM({x}),MATCH(TRIM({x}),{c},0),0),0)"
    found = [one.format(c=c, x=cell) for c in columns]
    out = found[-1]
    for f in reversed(found[:-1]):
        out = "MAX(%s,%s)" % (f, out)
    return out


def holds_error(*areas):
    """TRUE when a cell of the areas holds an error value such as #N/A. Every other
    test would only hand the error on, so this one has to come first."""
    return "%s>0" % "+".join("SUMPRODUCT(ISERROR(%s)*1)" % a for a in areas)


ERROR_HERE = "holds an error value such as #N/A. Type the value again."
ERROR_ROW = "A cell of this row " + ERROR_HERE
CUT_HERE = "were cut or dragged. Undo it, then copy the values instead."
CUT_ROW = "Cells of this row " + CUT_HERE


def in_place(cells):
    """TRUE while every input cell stands where the formulas expect it.

    A formula follows a cell that is cut or dragged to another place. In Excel, the
    formulas that read the cell at that place get #REF! as well. `cells` holds
    (cell, a locked cell in its row or "" for the row of the formula, a locked cell
    in its column)."""
    apart = ",".join("ROW({0})-ROW({1}),COLUMN({0})-COLUMN({2})".format(*x) for x in cells)
    return "IFERROR(SUMSQ(%s),1)=0" % apart


def is_number(cell, low, high=None):
    """TRUE for a number within the limits, FALSE for blank, text and the rest."""
    test = "ISNUMBER({0}),NOT(ISTEXT({0})),{0}>={1}".format(cell, literal(low))
    return "AND(%s%s)" % (test, "" if high is None else ",%s<=%s" % (cell, literal(high)))


def wrong_number(cell, name, message):
    """The message about a number that cannot be used. "12 000" looks like a
    number and is a text, so the limits alone would not explain it."""
    return 'IF(ISTEXT({0}),"“"&{0}&{1},{2})'.format(
        cell, text("”%s is text. Type it as a number." % (name and " in " + name)), text(message))


def figures(cell, digits=3):
    """A number as text with three significant figures, in the reader's locale.

    FIXED uses the separators of the reader. TEXT(x,"0.00") does not: a German
    Excel reads the point in that pattern as a thousands separator."""
    return 'IF(%s=0,"0",FIXED(%s,%d-INT(LOG10(ABS(%s)))))' % (cell, cell, digits - 1, cell)


def percent(cell, digits=0):
    return 'FIXED(100*%s,%d)&"%%"' % (cell, digits)


def starts(start):
    """Where a unit begins. The rounded number decides, so that 999.6 kWh is
    1.00 MWh and never 1,000 kWh. Three significant figures are shown."""
    return literal(start * 0.9995)


def with_unit(cell, steps, like=None, bare=False):
    """A number as text in the unit that fits: steps = [(from, divisor, unit)].

    `like` is the cell that decides the unit, so that the bounds of a value can
    stand in the same one. `bare` leaves the unit out."""
    out, like = None, like or cell
    for start, divisor, unit in reversed(steps):
        x = cell if divisor == 1 else "(%s%s%s)" % (
            (cell, "/", literal(divisor)) if divisor > 1 else (cell, "*", literal(round(1 / divisor))))
        words = "FIXED({x},2-INT(LOG10(ABS({x}))))".format(x=x) + ("" if bare else "&" + text(" " + unit))
        out = words if out is None else "IF(ABS(%s)>=%s,%s,%s)" % (like, starts(start), words, out)
    return "IF(%s=0,%s,%s)" % (cell, text("0" if bare else "0 " + [u for s, d, u in steps if d == 1][0]), out)


ENERGY_WH = [(1000, 1000, "kWh"), (0.01, 1, "Wh"), (0, 0.001, "mWh")]
ENERGY_KWH = [(1e9, 1e9, "TWh"), (1e6, 1e6, "GWh"), (1000, 1000, "MWh"), (0.1, 1, "kWh"), (0, 0.001, "Wh")]
CARBON_KG = [(1e9, 1e9, "Mt CO2e"), (1000, 1000, "t CO2e"), (0.1, 1, "kg CO2e"), (0, 0.001, "g CO2e")]
WATER_L = [(10000, 1000, "m³"), (0.1, 1, "L"), (0, 0.001, "mL")]


def grade_of(energy, bands):
    """§5.2. `bands` are the four upper edges as cells or lookups. The limits have
    the allowance of gaia.engine.grade."""
    a, b, c, d = ("%s*%s" % (x, literal(engine.ALLOWANCE)) for x in bands)
    return 'IF({e}<={a},"A",IF({e}<={b},"B",IF({e}<={c},"C",IF({e}<={d},"D","E"))))'.format(e=energy, a=a, b=b, c=c, d=d)


def flag_of(necessity, right_sizing, discipline):
    """§5.3. Two failures settle it, otherwise an open question keeps it open."""
    cells = (necessity, right_sizing, discipline)
    fails = "+".join('IF(%s="No",1,0)' % c for c in cells)
    passes = "+".join('IF(%s="Yes",1,0)' % c for c in cells)
    return 'IF({f}>=2,"F2+",IF({f}+{p}<3,"Not assessed",IF({f}=1,"F1","F0")))'.format(f=fails, p=passes)


def change(now, before):
    """A relative change. It never rounds to -100% while something is left, and
    less than 0.05% is no change, so -0.0% cannot appear."""
    d = "({n}/{b}-1)".format(n=now, b=before)
    return ("IF({b}>0,IF(ABS{d}<0.0005,0,IF(AND(ABS{d}>=0.995,ABS{d}<1),ROUNDDOWN({x},3),{x})),0)"
            ).format(b=before, d=d, x=d[1:-1])


def change_shown(now, before, sized):
    """What a cell for a change shows: a number, or only the direction while the
    size is not known. From zero there is no percentage, so it says "higher"."""
    return ('IF(AND({b}=0,{n}>0),"higher",IF(ABS({x})<0.0005,"no change",IF({s},{x},IF({x}<0,"lower","higher"))))'
            ).format(n=now, b=before, x=change(now, before), s=sized)


def guarded(test, value, otherwise=text(DASH)):
    return "=IF(%s,%s,%s)" % (test, value, otherwise)
