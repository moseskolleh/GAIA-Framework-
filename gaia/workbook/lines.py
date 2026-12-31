"""One use case in one row: the equations of chain.py for a table.

Inventory and Usage Log hold a use case per row, Scenario Compare one per
column. Each says in which cell a quantity stands. The formulas are written once
here, with names in braces, so the sheets cannot drift apart.

    {model}, {requests} ...   cells of the row
    {k:k_in}                  a constant on the Engine sheet
"""

import re

from .. import tables
from . import refs
from .chain import LIMITS, NAMES, quoted_name
from .refs import DEPLOYMENT, FACILITY, MODEL, REGION, TASK, text

EACH = re.compile(r"\{([a-z0-9_:]+)\}")


def fill(template, address):
    """Turns {names} into addresses. `address` is a function of the name."""
    def one(m):
        name = m.group(1)
        return refs.constant(name[2:]) if name.startswith("k:") else address(name)
    return EACH.sub(one, template)


# ------------------------------------------------------------- where it stands
POSITIONS = {
    "pos_model": refs.locate("{model}", MODEL.col("model")),
    "pos_task": refs.locate("{task}", TASK.col("name"), TASK.col("code")),
    "pos_region": refs.locate("{region}", REGION.col("region")),
    "pos_facility": refs.locate("{facility}", FACILITY.col("profile")),
    "pos_deployment": refs.locate("{deployment}", DEPLOYMENT.col("name")),
}


def look(table, key, pos):
    return table.at(key, "{%s}" % pos)


# ------------------------------------------------------------------ the checks
UNFINISHED = "The row of this %s is not complete. Its Row check on the sheet %s says what to do."


def missing(cell, blank, unknown):
    """What to say about a name that a table does not hold, or an empty cell."""
    return 'IF({%s}="",%s,%s)' % (cell, text(blank), quoted_name("{%s}" % cell, "” " + unknown))


def names_known(model=True, task=True):
    """[(test that is TRUE for a problem, message)] for the names in a row."""
    out = []
    if model:
        out.append(("{pos_model}=0", missing("model", "Choose a model.", "is not in the Model Database. Choose one from the list.")))
        out.append(('%s<>"OK"' % look(MODEL, "check", "pos_model"), text(UNFINISHED % ("model", refs.MODELS))))
    if task:
        out.append(("{pos_task}=0", text("Choose a task class.")))
    return out


def places_known():
    return [
        ("{pos_region}=0", missing("region", "Choose a region, or Global average.", "is not in the region table. Choose one from the list.")),
        ('%s<>"OK"' % look(REGION, "check", "pos_region"), text(UNFINISHED % ("region", refs.REGIONS))),
        ("{pos_facility}=0", missing("facility", "Choose a facility, or Unknown (API default).", "is not a facility profile. Choose one from the list.")),
        ('%s<>"OK"' % look(FACILITY, "check", "pos_facility"), text(UNFINISHED % ("facility", refs.FACILITIES))),
    ]


def no_errors(cells):
    """The first test of a row: (test that is TRUE for a problem, message)."""
    return refs.holds_error(cells), text(refs.ERROR_ROW)


def moved(inputs, columns, head):
    """1 when a cell of the row was cut or dragged. `inputs` is the list of the
    sheet, `columns` gives the letters, and the header stands in row `head`."""
    return "IF(%s,0,1)" % refs.in_place([("{%s}" % key, "", "%s$%d" % (columns[key], head)) for key, *_ in inputs])


def left_out(status, model):
    """The number of rows that a total does not hold, without the examples. A row
    inserted by hand has no formulas, so it has a model and no status. The model is
    what the user typed, so it is only asked whether something stands there. The
    ranges begin at the header, which is the one that is taken off."""
    return 'SUMPRODUCT(({0}<>"OK")*(LEFT({0},7)<>"Example")*((({0}<>"")+(1-ISBLANK({1})))>0))-1'.format(status, model)


def without_status(status, model):
    return ('IF(SUMPRODUCT(({0}="")*(1-ISBLANK({1})))=0,""," A filled row without a Status has lost its formulas: copy them from the row above.")'
            ).format(status, model)


def examples_left_out(status):
    """The end of a total line. A row called an example is never counted."""
    n = 'COUNTIF(%s,"Example*")' % status
    return 'IF({n}=0,"",IF({n}=1," 1 example row is not counted."," "&{n}&" example rows are not counted."))'.format(n=n)


def number(key, optional=True, message=None):
    what = key[2:] if key.startswith("o_") else key              # {o_requests} on Scenario Compare
    low, high, words = LIMITS[what]
    bad = "NOT(%s)" % refs.is_number("{%s}" % key, low, high)
    return ('AND({%s}<>"",%s)' % (key, bad) if optional else bad, refs.wrong_number("{%s}" % key, NAMES[what], message or words))


def answers():
    out = []
    for q in tables.frugality():
        cell = "{%s}" % q["id"]
        out.append(('NOT(OR({0}="",{0}="Yes",{0}="No"))'.format(cell),
                    text("Answer %s with Yes or No, or leave it blank." % q["name"])))
    return out


def first_problem(tests, filled):
    """The first problem in words, OK, or nothing for an empty row. A row whose
    cells were cut cannot tell whether it is empty, so this comes first."""
    out = '"OK"'
    for test, message in reversed(tests):
        out = "IF(%s,%s,%s)" % (test, message, out)
    return 'IF({moved}=1,%s,IF(%s,%s,""))' % (text(refs.CUT_ROW), filled, out)


# --------------------------------------------------------------- the equations
def blank_means(cell, default):
    return 'IF({%s}="",%s,{%s})' % (cell, default, cell)


ENERGY_IT = "{e_out}*({t_out}+{t_in}*(1-{c_share})/{k:k_in})/1000"          # §4.1, Wh per request


def water(energy_it, energy):
    """§4.4: litres for kWh, millilitres for Wh."""
    return "%s*{wue}+%s*{ewif}" % (energy_it, energy)


def grade(energy, pos="pos_task"):
    return refs.grade_of(energy, [look(TASK, x, pos) for x in "abcd"])


def notices(pos="pos_task"):
    """The rules of gaia.engine.notices, in its order: {id: test}."""
    low, high = look(TASK, "out_min", pos), look(TASK, "out_max", pos)
    return {
        "always_reasons": 'AND({reasoning}="always",%s<>"R")' % look(TASK, "code", pos),
        "outside_profile": "OR({t_out}<%s,AND(ISNUMBER(%s),{t_out}>%s))" % (low, high, high),
        "over_context": "AND(ISNUMBER({ctx}),{t_in}+{t_out}>{ctx})",
        "anchored": '{kind}="placeholder"',
    }


# A few words for a table cell, so that all four fit into two lines. The full text
# stands on the sheet Grading under the same names.
NOTICE_SHORT = {
    "always_reasons": "Always reasons: count hidden tokens.",
    "outside_profile": "Output length not typical.",
    "over_context": "Larger than the context window.",
    "anchored": "Class placeholder.",
}


def notice_words(pos="pos_task"):
    tests = notices(pos)
    return "TRIM(%s)" % "&".join('IF(%s,%s,"")' % (tests[key], text(NOTICE_SHORT[key] + " ")) for key in tests)
