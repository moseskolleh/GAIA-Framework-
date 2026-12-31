"""Writes the Engine sheet from the constants and the chain."""

from .. import engine, tables
from . import refs
from .chain import CHAIN, FIRST_CHECKS, on_assessment
from .layout import NUMBER, Page
from .refs import CONSTANT, EQUIVALENT, FACILITY, MODEL, TASK, text

CONSTANT_NAME = {
    "k_in": "Energy of an output token ÷ energy of an input token (k)",
    "serving_stack_s": "Serving stack multiplier (S)",
    "eta_hw": "Accelerator efficiency (η)",
    "utilisation_u": "Share of peak performance in serving (u)",
    "band_t1": "Band of tier T1, measured", "band_t2": "Band of tier T2, disclosed",
    "band_t3": "Band of tier T3, benchmarked", "band_t4": "Band of tier T4, modelled",
    "embodied_adder": "Embodied share of operational carbon",
    "z90": "Bounds of a 90% interval, in standard deviations (z)",
    "anchor_frontier": "Class placeholder, frontier",
    "anchor_frontier_fleet": "Class placeholder, frontier with a published fleet median",
    "anchor_mid": "Class placeholder, mid", "anchor_small": "Class placeholder, small",
    "anchor_tiny": "Class placeholder, tiny",
}
WIDTHS = [42, 14, 14, 14, 21, 60, 12, 46]
HOW = sum(WIDTHS[5:])               # the equations run over the last three columns


ROW_KINDS = ["label", "result", "result", "result", "note"]


def default_energy():
    """Wh per request of the shared defaults, from the reference implementation."""
    d = tables.DEFAULTS
    pick = lambda rows, key, value: next(x for x in rows if x[key] == value)
    task = pick(tables.grading(), "code", d["task"])
    return engine.assess(
        pick(tables.models(), "model", d["model"]), task, pick(tables.facilities(), "profile", d["facility"]),
        pick(tables.regions(), "region", d["region"]), task["tin"], task["tout"], d["requests"])["energy_wh"]


def write(book):
    page = Page(book, refs.ENGINE, WIDTHS, "reference")
    page.heading("Engine", last="H", height=34, note=(
        "Every constant and every step behind the sheet Assessment, one per row, with its equation in words. The section "
        "numbers refer to FRAMEWORK.md. Nothing here is typed by hand: the constants come from data/constants.csv. "
        "Inventory, Scenario Compare and Usage Log follow the same equations in their own rows."))
    _constants(page)
    _equivalents(page)
    _checks(page)
    first = CHAIN.heads[0]
    for (title, rows), head in zip(CHAIN.sections, CHAIN.heads):
        _section(page, head, title)
        _heads(page, head + 1, ("Step", "Low", "Central", "High", "Unit", "How"))
        for i, (key, name, low, central, high, unit, words, fmt) in enumerate(rows):
            r = head + 2 + i
            page.put("A%d" % r, name, "label")
            for column, template in zip("BCD", (low, central, high)):
                value = None
                if template is not None:
                    value = refs.guarded("{ok}=1", template)
                    value = CHAIN.fill(value)
                page.put("%s%d" % (column, r), value, "result_text" if fmt is None else "result", fmt)
                if fmt is None:             # a long text runs on, it does not make the row tall
                    page.ws["%s%d" % (column, r)].alignment = page.ws["A%d" % r].alignment.copy(wrap_text=False)
            page.put("E%d" % r, unit, "note")
            _how(page, r, words)
            page.fit(r, [(name, WIDTHS[0]), (words, HOW), (unit, WIDTHS[4])], least=16)
    _self_check(page)
    page.digits("B%d:D%d" % (first, CHAIN.self_check - 2))
    page.finish(area="A1:H%d" % (CHAIN.self_check + 8), landscape=True, freeze="B5",
                breaks=[CHAIN.top - 1] + [CHAIN.heads[i] - 1 for i in (0, 3, 7)])


def _section(page, r, title):
    page.merged("A%d" % r, "H%d" % r, title, "section")


def _heads(page, r, names):
    page.row(r, names[:5], ["head", "head_num", "head_num", "head_num", "head"])
    page.merged("F%d" % r, "H%d" % r, names[5], "head")


def _how(page, r, words, kind="note"):
    page.merged("F%d" % r, "H%d" % r, words, kind)


def _constants(page):
    head = CONSTANT.head
    _section(page, head - 1, "Constants")
    page.row(head, ["Constant", "Low", "Value", "High", "Unit", "Source", "Vintage", "Note"],
             ["head", "head_num", "head_num", "head_num"] + ["head"] * 4)
    for r, k in enumerate(CONSTANT.rows, CONSTANT.first):
        name = CONSTANT_NAME.get(k["id"], k["id"])
        fmt = "0.0E+00" if abs(k["value"]) >= 1e6 else "General"
        page.row(r, [name, k["low"], k["value"], k["high"], k["unit"], k["source"], k["vintage"], k["note"]],
                 ["label", "data_num", "data_num", "data_num", "data", "data", "data", "data"],
                 fmts=[None, "General", fmt, "General", None, None, None, None])
        page.fit(r, [(name, WIDTHS[0]), (k["source"], WIDTHS[5]), (k["note"], WIDTHS[7]), (k["unit"], WIDTHS[4])], size=10)


def _equivalents(page):
    head = EQUIVALENT.head
    _section(page, head - 1, "Factors for everyday terms")
    _heads(page, head, ("Everyday term", None, "Factor", None, "Per", "Source"))
    for r, e in enumerate(EQUIVALENT.rows, EQUIVALENT.first):
        page.row(r, [e["equivalent"], None, e["factor"], None, e["per_unit"]], ["label", "data_num", "data_num", "data_num", "data"],
                 fmts=[None, None, "General", None, None])
        _how(page, r, e["source"], "data")
        page.fit(r, [(e["source"], HOW), (e["equivalent"], WIDTHS[0])], size=10)


def _checks(page):
    c = CHAIN
    _section(page, c.top, "Where the inputs stand in the tables")
    _heads(page, c.top + 1, ("Lookup", None, "Row", None, "", "How"))
    for key, name, template in c.places:
        r = c.rows[key]
        found = key.startswith("pos")
        page.row(r, [name, None, "=" + c.fill(template), None, "0 = not found" if found else None], ROW_KINDS)
        _how(page, r, "Position in the table. The whole name has to match" if found else "The check column of the row that was found")
    _section(page, c.check_head, "Checks of the inputs")
    _heads(page, c.check_head + 1, ("Input", None, "Problem", None, "1 = problem", "Message"))
    before = []
    for key, name, test, message in c.checks:
        r = c.rows["c_" + key]
        found = "IF(%s,1,0)" % test
        if before:
            found = "IF(%s>0,0,%s)" % ("+".join(before), found)
        if key in FIRST_CHECKS:
            before.append("{c_%s}" % key)
        page.row(r, [name, None, "=" + c.fill(found), None, None], ROW_KINDS)
        _how(page, r, '=IF($C$%d=1,%s,"–")' % (r, c.fill(message)))
    a, b = c.rows["c_" + c.checks[0][0]], c.rows["c_" + c.checks[-1][0]]
    inputs, flags, words = ("$%s$%d:$%s$%d" % (x, a, x, b) for x in "ACF")
    signature = '&"|"&'.join(on_assessment(k) for k in SIGNED)
    for key, name, formula, how in (
            ("problems", "Number of problems", "=SUM(%s)" % flags, "Results appear only when this is 0"),
            ("first_problem", "First problem", '=IF({problems}=0,"",INDEX(%s,MATCH(1,%s,0))&": "&INDEX(%s,MATCH(1,%s,0)))' % (
                inputs, flags, words, flags),
             "Shown in the status line of Assessment"),
            ("ok", "All inputs can be used", "=IF({problems}=0,1,0)", "1 = yes"),
            ("signature", "Inputs in one text", '=IF(%s>0,"",%s)' % ("+".join(before), signature),
             "A copy of the sheet Assessment compares its own inputs with this text and says that it is a copy")):
        r = c.rows[key]
        page.row(r, [name, None, c.fill(formula), None, None], ["label_strong", "result", "result_text", "result", "note"])
        _how(page, r, how)
        page.ws["C%d" % r].alignment = page.ws["C%d" % r].alignment.copy(wrap_text=False)


SIGNED = ("name", "model", "task", "requests", "deployment", "region", "facility", "tokens_in", "tokens_out", "cache",
          "adder", "market_ci", "users", "requests_per_outcome", "own_e", "own_tier", "own_pue", "own_wue", "own_ci",
          "own_ewif", "necessity", "right_sizing", "token_discipline")


def _self_check(page):
    """The defaults of tables.DEFAULTS, worked out from the tables on the sheets."""
    top, d = CHAIN.self_check, tables.DEFAULTS
    task = next(g for g in tables.grading() if g["code"] == d["task"])["name"]
    _section(page, top, "Self-check with the shared defaults")
    _heads(page, top + 1, ("Step", None, "Value", None, "Unit", "How"))
    at = lambda table, key, name, by: "INDEX(%s,MATCH(%s,%s,0))" % (table.col(key), text(name), table.col(by))
    k = CONSTANT.cell("value", "k_in").split("!")[1]
    energy = "={e}*({o}+{i}/{k})/1000*{p}".format(
        e=at(MODEL, "e_out", d["model"], "model"), o=at(TASK, "tout", d["task"], "code"),
        i=at(TASK, "tin", d["task"], "code"), k=k, p=at(FACILITY, "pue", d["facility"], "profile"))
    rows = [
        ("Defaults", "%s, %s, %s, %s" % (d["model"], task, d["facility"], d["region"]), "", "Both tools open with these", None),
        ("Energy per request, this workbook", energy, "Wh", "Worked out from the tables of this file", NUMBER),
        ("Energy per request, web page", default_energy(), "Wh", "Stored when this file was built, from the reference implementation", NUMBER),
        ("Do they agree", "=IF(ABS(C%d/C%d-1)<0.000001,1,0)" % (top + 3, top + 4), "1 = yes", "0 means that a table of this file was changed", "0"),
    ]
    for i, (name, value, unit, how, fmt) in enumerate(rows):
        r = top + 2 + i
        page.row(r, [name, None, value, None, unit], ["label", "result", "result" if fmt else "result_text", "result", "note"],
                 fmts=[None, None, fmt, None, None])
        _how(page, r, how)
        if not fmt:
            page.ws["C%d" % r].alignment = page.ws["C%d" % r].alignment.copy(wrap_text=False)
    page.digits("C%d:C%d" % (top + 3, top + 4))


def self_check_cells():
    top = CHAIN.self_check
    return {key: "%s!$C$%d" % (refs.ENGINE, top + 3 + i) for i, key in enumerate(("here", "page", "agree"))}
