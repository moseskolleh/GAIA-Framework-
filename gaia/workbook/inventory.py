"""The Inventory: one row per use case, each with its own calculation.

Nothing here reads the Assessment sheet. The first fifteen headers are the ones
the web page recognises in a pasted table, so they must not be reworded.
"""

from openpyxl.utils import get_column_letter

from .. import tables
from . import lines, refs
from .chain import LIMITS
from .layout import DASH, NUMBER, WHOLE, Page
from .refs import DEPLOYMENT, FACILITY, MODEL, REGION, TASK, text

ROWS = 40
TOTAL, HEAD, FIRST = 4, 5, 6
LAST = FIRST + ROWS - 1
EXAMPLE = "Example: customer support assistant"
NOT_STATED = "Not stated"

# key, header, width, kind of cell, number format
INPUTS = [
    ("name", "Use case", 34, "input", None),
    ("model", "Model", 25, "input", None),
    ("task", "Task class", 17, "input", None),
    ("tokens_in", "Input tokens per request", 15, "optional_num", WHOLE),
    ("tokens_out", "Output tokens per request", 15, "optional_num", WHOLE),
    ("requests", "Requests per month", 18, "input_num", WHOLE),
    ("deployment", "Deployment", 17, "optional", None),
    ("region", "Region", 18, "input", None),
    ("facility", "Facility", 23, "input", None),
    ("cache", "Cached share of input", 10, "optional_num", "0.0%"),
    ("adder", "Embodied share", 11, "optional_num", "0.0%"),
    ("market_ci", "Market-based factor (g CO2e/kWh)", 14, "optional_num", "General"),
    ("necessity", "Necessity", 11, "optional", None),
    ("right_sizing", "Right-sizing", 11, "optional", None),
    ("token_discipline", "Token discipline", 11, "optional", None),
    ("evidence", "Evidence for the three answers", 55, "optional", None),
]
RESULTS = [
    ("status", "Status", 48, "note", None),
    ("energy", "Energy per request (Wh)", 12, "result_strong", NUMBER),
    ("e_low", "Energy per month, low (kWh)", 12, "result", NUMBER),
    ("e_mid", "Energy per month, central (kWh)", 12, "result_strong", NUMBER),
    ("e_high", "Energy per month, high (kWh)", 12, "result", NUMBER),
    ("c_low", "Carbon per month, location-based, low (kg CO2e)", 15, "result", NUMBER),
    ("c_mid", "Carbon per month, location-based, central (kg CO2e)", 15, "result_strong", NUMBER),
    ("c_high", "Carbon per month, location-based, high (kg CO2e)", 15, "result", NUMBER),
    ("c_market", "Carbon per month, market-based (kg CO2e)", 14, "result", NUMBER),
    ("embodied", "Embodied carbon per month (kg CO2e)", 13, "result", NUMBER),
    ("water", "Water per month (L)", 12, "result_strong", NUMBER),
    ("grade", "Grade", 8, "grade", None),
    ("grades", "Grade, low to high", 11, "result_text", None),
    ("flag", "Fit for purpose", 13, "result_text", None),
    ("tier", "Evidence tier", 10, "result_text", None),
    ("points", "Points to check", 54, "note", None),
]
WORKING = ["ok", "number", "dash", "pos_model", "pos_task", "pos_region", "pos_facility", "pos_deployment",
           "called", "dry", "no_market", "no_proof", "hidden", "too_long", "path", "t_in", "t_out", "c_share", "share_m", "e_out", "f_low", "f_high", "pue", "wue", "ci", "ewif",
           "kind", "reasoning", "ctx", "energy_it", "grade_low", "grade_high",
           "m_low", "m_high", "b_low", "b_high", "w_low", "w_high", "on", "on_low", "on_high",
           "off", "off_low", "off_high", "model_no", "region_no", "facility_no", "moved"]
WORKING_NAME = {
    "ok": "Counted (1 = yes)", "number": "Number", "dash": "Sign for no result", "pos_model": "Row of the model",
    "pos_task": "Row of the class", "pos_region": "Row of the region", "pos_facility": "Row of the facility",
    "pos_deployment": "Row of the deployment", "called": "Name used", "dry": "Water factor without a source", "no_market": "No market-based factor",
    "no_proof": "Right-sized without a note", "hidden": "Always reasons, other class", "too_long": "More than the context window",
    "path": "Deployment used", "t_in": "Input tokens used",
    "t_out": "Output tokens used", "c_share": "Cached share used", "share_m": "Embodied share used",
    "e_out": "Wh per 1,000 output tokens", "f_low": "Low ÷ central", "f_high": "High ÷ central", "pue": "PUE",
    "wue": "WUE (L/kWh)", "ci": "CI (g/kWh)", "ewif": "EWIF (L/kWh)", "kind": "Kind of figure",
    "reasoning": "Reasoning", "ctx": "Context window", "energy_it": "IT energy per request (Wh)",
    "grade_low": "Grade at low", "grade_high": "Grade at high", "m_low": "Market-based, low",
    "m_high": "Market-based, high", "b_low": "Embodied, low", "b_high": "Embodied, high", "w_low": "Water, low",
    "w_high": "Water, high", "on": "Water on site (L)", "on_low": "Water on site, low", "on_high": "Water on site, high",
    "off": "Water off site (L)", "off_low": "Water off site, low", "off_high": "Water off site, high", "model_no": "Models so far",
    "region_no": "Regions so far", "facility_no": "Facilities so far", "moved": "Cells cut or dragged (1 = yes)"}
KEYS = [c[0] for c in INPUTS + RESULTS] + WORKING
COLUMN = {key: get_column_letter(i) for i, key in enumerate(KEYS, 1)}
END = COLUMN["points"]


def address(row):
    return lambda key: "$%s%d" % (COLUMN[key], row)


def col(key):
    """A whole column, for formulas on any sheet. Excel shortens a range when its
    first or last cell is cut, so it runs from the header to the empty row below."""
    c = COLUMN[key]
    return "%s!$%s$%d:$%s$%d" % (refs.INVENTORY, c, HEAD, c, LAST + 1)


def formulas():
    """{key: template} of one row."""
    look, m, t, r, f = lines.look, MODEL, TASK, REGION, FACILITY
    points = lines.notices()
    tests = ([lines.no_errors("{name}:{evidence}")] + lines.names_known() + [lines.number(k) for k in ("tokens_in", "tokens_out")]
             + [lines.number("requests", optional=False)]
             + [('AND({deployment}<>"",{pos_deployment}=0)', text("Choose a deployment from the list, or leave the cell blank."))]
             + lines.places_known() + [lines.number(k) for k in ("cache", "adder", "market_ci")] + lines.answers())
    filled = "COUNTA({name}:{evidence})>0"
    status = lines.first_problem(tests, filled)
    # A row that is called an example shows its results and is not counted.
    status = status[:status.rindex('"OK"')] + 'IF(LEFT({name},7)="Example",%s,"OK")' % text(EXAMPLE_STATUS) + status[status.rindex('"OK"') + 4:]
    out = {
        "status": status,
        "moved": lines.moved(INPUTS, COLUMN, HEAD),
        "ok": 'IF({status}="OK",1,0)',
        "dash": 'IF({status}="","",IF(OR({ok}=1,{status}=%s),"",%s))' % (text(EXAMPLE_STATUS), text(DASH)),
    }
    out.update(lines.POSITIONS)
    # The Report looks for the use case of the Assessment here. A name can hold
    # * and ?, which a lookup reads as wildcards, so the names have to be equal.
    out["called"] = 'IF(ISERROR({name}),"",TRIM({name}))'
    computed = {
        "t_in": lines.blank_means("tokens_in", look(t, "tin", "pos_task")),
        "t_out": lines.blank_means("tokens_out", look(t, "tout", "pos_task")),
        "c_share": lines.blank_means("cache", "0"),
        "share_m": lines.blank_means("adder", "{k:embodied_adder}"),
        "e_out": look(m, "e_out", "pos_model"),
        "f_low": "%s/{e_out}" % look(m, "lo", "pos_model"), "f_high": "%s/{e_out}" % look(m, "hi", "pos_model"),
        "pue": look(f, "pue", "pos_facility"), "wue": look(f, "wue", "pos_facility"),
        "ci": look(r, "ci", "pos_region"), "ewif": look(r, "ewif", "pos_region"),
        "kind": look(m, "kind", "pos_model"), "reasoning": look(m, "reasoning", "pos_model"),
        "ctx": look(m, "ctx_tokens", "pos_model"),
        "path": 'IF({deployment}="",%s,TRIM({deployment}))' % text(NOT_STATED),
        # What the Report asks for, 1 where it is missing. It reads no input cell itself.
        "dry": "IF(%s=%s,1,0)" % (look(r, "ewif_source", "pos_region"), text(refs.NO_SOURCE)),
        "no_market": 'IF({market_ci}="",1,0)', "no_proof": 'IF(AND({right_sizing}="Yes",{evidence}=""),1,0)',
        "hidden": "IF(%s,1,0)" % points["always_reasons"], "too_long": "IF(%s,1,0)" % points["over_context"],
        "energy_it": lines.ENERGY_IT,
        "energy": "{energy_it}*{pue}",
        "e_mid": "{energy}*{requests}/1000", "e_low": "{e_mid}*{f_low}", "e_high": "{e_mid}*{f_high}",
        "c_mid": "{e_mid}*{ci}/1000", "c_low": "{c_mid}*{f_low}", "c_high": "{c_mid}*{f_high}",
        "c_market": 'IF({market_ci}="",%s,{e_mid}*{market_ci}/1000)' % text(DASH),
        "embodied": "{c_mid}*{share_m}",
        "water": "(%s)*{requests}/1000" % lines.water("{energy_it}", "{energy}"),
        "grade": lines.grade("{energy}"),
        "grade_low": lines.grade("({energy}*{f_low})"), "grade_high": lines.grade("({energy}*{f_high})"),
        "grades": 'IF({grade_low}={grade_high},{grade_low},{grade_low}&" to "&{grade_high})',
        "flag": refs.flag_of("{necessity}", "{right_sizing}", "{token_discipline}"),
        "tier": look(m, "tier", "pos_model"),
        "points": lines.notice_words(),
        "on": "{energy_it}*{wue}*{requests}/1000", "off": "{energy}*{ewif}*{requests}/1000",
    }
    for short, key in (("m", "c_market"), ("b", "embodied"), ("w", "water"), ("on", "on"), ("off", "off")):
        for side in ("low", "high"):
            computed["%s_%s" % (short, side)] = 'IF(ISNUMBER({%s}),{%s}*{f_%s},%s)' % (key, key, side, text(DASH))
    for key, value in computed.items():
        out[key] = 'IF(AND({status}<>"",{dash}=""),%s,{dash})' % value
    return out


EXAMPLE_STATUS = "Example, not counted. Give it your own name to count it."


def write(book):
    widths = [c[2] for c in INPUTS + RESULTS] + [13] * len(WORKING)
    page = Page(book, refs.INVENTORY, widths, "work")
    page.heading("Inventory: all use cases, one per row", back=False, last="I", height=60, note=(
        "Fill in the yellow cells of a row. Pale cells are optional: blank tokens mean the default of the task class, a blank "
        "cached share 0%, a blank embodied share the default of 25%, a blank market-based factor “not provided”. Every row "
        "calculates on its own. Own values typed on the Assessment do not count here: add a row of your own to the sheet Model Database, "
        "Region Factors or Facility Profiles, and choose it in the list.")
        .replace("25%", "%g%%" % (100 * tables.constants()["embodied_adder"]["value"])))
    page.link("B2", "Back to Start Here", refs.START)
    page.link("D2", "Go to the breakdown below the table", refs.INVENTORY, "A%d" % (LAST + 2))
    page.link("H2", "Go to the report", refs.REPORT)
    _header(page)
    _rows(page)
    _total(page)
    _limits(page)
    _breakdown(page)
    # The Report prints the use cases by tier and by deployment as well.
    page.finish(header="Inventory: all use cases, one per row", area="A%d:%s%d" % (TOTAL, END, LAST),
                landscape=True, titles="%d:%d" % (HEAD, HEAD), columns="A:A",
                freeze="B%d" % FIRST, table="A%d:%s%d" % (HEAD, END, LAST), wide=3)


def _header(page):
    page.height(HEAD, 78)
    for key, label, _, kind, _ in INPUTS + RESULTS:
        page.put("%s%d" % (COLUMN[key], HEAD), label, "head_num" if "num" in kind or kind in ("result", "result_strong") else "head")
    for key in WORKING:
        page.put("%s%d" % (COLUMN[key], HEAD), WORKING_NAME[key], "working")
        page.ws["%s%d" % (COLUMN[key], HEAD)].alignment = page.ws["A%d" % HEAD].alignment.copy(horizontal="right")
    first, last = COLUMN[WORKING[0]], COLUMN[WORKING[-1]]
    page.merged("%s%d" % (first, TOTAL), "%s%d" % (last, TOTAL), "Working columns. Nothing to fill in here.", "note")


def _rows(page):
    d = tables.DEFAULTS
    task = next(g for g in tables.grading() if g["code"] == d["task"])["name"]
    example = {"name": EXAMPLE, "model": d["model"], "task": task, "requests": d["requests"],
               "deployment": tables.DEPLOYMENTS[0]["name"], "region": d["region"], "facility": d["facility"]}
    templates = formulas()
    for r in range(FIRST, LAST + 1):
        page.height(r, 30)
        for key, _, _, kind, fmt in INPUTS:
            page.put("%s%d" % (COLUMN[key], r), example.get(key) if r == FIRST else None, kind, fmt)
        for key, _, _, kind, fmt in RESULTS:
            page.put("%s%d" % (COLUMN[key], r), "=" + lines.fill(templates[key], address(r)), kind, fmt)
        for key in WORKING:
            if key == "number":
                counted = "$%s$%d:$%s%d" % (COLUMN["ok"], FIRST, COLUMN["ok"], r)
                value = '=IF(%s=1,SUM(%s),"")' % (address(r)("ok"), counted)
            elif key in DISTINCT:
                value = _first_time(key, r)
            else:
                value = "=" + lines.fill(templates[key], address(r))
            page.put("%s%d" % (COLUMN[key], r), value, "working", "General")
    area = "%s%d:%s%d"
    page.digits(area % (COLUMN["energy"], TOTAL, COLUMN["water"], LAST))
    page.grades(area % (COLUMN["grade"], FIRST, COLUMN["grade"], LAST))
    status = "$%s%d" % (COLUMN["status"], FIRST)
    page.alert(area % (COLUMN["status"], FIRST, COLUMN["status"], LAST),
               'AND({0}<>"",{0}<>"OK",LEFT({0},7)<>"Example")'.format(status))
    page.faded(area % ("A", FIRST, END, LAST), 'LEFT($A%d,7)="Example"' % FIRST)


DISTINCT = {"model_no": "pos_model", "region_no": "pos_region", "facility_no": "pos_facility"}


def _first_time(key, r):
    """Numbers the rows that bring in a new model, region or facility. The
    Report lists the sources from this, each one once."""
    above = lambda k: "$%s$%d:$%s%d" % (COLUMN[k], HEAD, COLUMN[k], r - 1)
    here = address(r)
    return '=IF(%s=1,IF(COUNTIFS(%s,1,%s,%s)=0,MAX(%s)+1,""),"")' % (
        here("ok"), above("ok"), above(DISTINCT[key]), here(DISTINCT[key]), above(key))


def _limits(page):
    whole = lambda key: "{0}{1}:{0}{2}".format(COLUMN[key], FIRST, LAST)
    page.choose(whole("model"), MODEL.col("model"), "Choose a model from the list. Your own models go into the yellow rows of the Model Database.", "Model")
    page.choose(whole("task"), TASK.col("name"), "Choose Light, Standard, Heavy or Reasoning/agentic.", "Task class")
    page.choose(whole("deployment"), DEPLOYMENT.col("name"), "Choose Provider API, Rented cloud servers or Own hardware.", "Deployment")
    page.choose(whole("region"), REGION.col("region"), "Choose a region from the list, or Global average when it is not known.", "Region")
    page.choose(whole("facility"), FACILITY.col("profile"), "Choose a facility profile, or Unknown (API default).", "Facility")
    for key in ("tokens_in", "tokens_out", "requests", "cache", "adder", "market_ci"):
        page.limit(whole(key), *LIMITS[key], next(c[1] for c in INPUTS if c[0] == key)[:32])
    for q in tables.frugality():
        page.choose(whole(q["id"]), ("Yes", "No"), "Choose Yes or No, or leave the cell blank while the question is open.",
                    q["name"], q["question"])


def _total(page):
    r = TOTAL
    ok, status = _here("ok"), _here("status")
    count = "SUM(%s)" % ok
    left_out = lines.left_out(status, _here("model"))
    page.put("A%d" % r, '="Total: "&{0}&IF({0}=1," use case"," use cases")'.format(count), "result_strong")
    page.ws["A%d" % r].alignment = page.ws["A%d" % (r + 1)].alignment.copy(horizontal="left")
    page.merged("B%d" % r, "%s%d" % (COLUMN["facility"], r), (
        '=IF({left}=0,"No row is left out because of a problem.",IF({left}=1,"1 row is",{left}&" rows are")&" left out of the totals. '
        'The column Status says what to correct.")&{lost}&{example}').format(
        left=left_out, count=count, example=lines.examples_left_out(status),
        lost=lines.without_status(status, _here("model"))), "status")
    page.alert("B%d:%s%d" % (r, COLUMN["facility"], r), "%s>0" % left_out)
    for key in ("cache", "adder", "market_ci", "necessity", "right_sizing", "token_discipline", "evidence"):
        page.put("%s%d" % (COLUMN[key], r), None, "result")
    page.put("%s%d" % (COLUMN["status"], r), "Totals per month", "label_strong")
    page.put("%s%d" % (COLUMN["energy"], r), None, "result")
    for key in ("e_low", "e_mid", "e_high", "c_low", "c_mid", "c_high", "embodied", "water"):
        page.put("%s%d" % (COLUMN[key], r), "=SUMIFS(%s,%s,1)" % (_here(key), ok), "result_strong", NUMBER)
    page.put("%s%d" % (COLUMN["c_market"], r), '=IF(AND({n}>0,{n}=COUNTIFS({ok},1,{f},">=0")),SUMIFS({m},{ok},1),"–")'.format(
        n=count, ok=ok, f=_here("market_ci"), m=_here("c_market")), "result_strong", NUMBER)
    grades = '&", "&'.join('"%s: "&COUNTIFS(%s,"%s",%s,1)' % (g, _here("grade"), g, ok) for g in "ABCDE")
    page.merged("%s%d" % (COLUMN["grade"], r), "%s%d" % (END, r), "=" + grades, "result_text")
    page.height(r, 24)


def _here(key):
    return col(key).split("!")[1]


BREAKDOWN = {}                      # (kind, name) -> row, read by Report and by the tests


def _breakdown(page):
    r = LAST + 2
    page.merged("A%d" % r, "F%d" % r, "Breakdown of the counted use cases", "section")
    e = "$%s$%d" % (COLUMN["e_mid"], TOTAL)
    ok = _here("ok")

    def table(kind, heads, rows, start):
        page.row(start, heads, ["head", "head"] + ["head_num"] * (len(heads) - 2))
        for i, (name, words, values) in enumerate(rows, start + 1):
            BREAKDOWN[kind, name] = i
            page.put("A%d" % i, name, "label")
            page.put("B%d" % i, words, "note")
            for column, (value, fmt) in zip("CDEF", values):
                page.put("%s%d" % (column, i), value, "result", fmt)
            page.height(i, 16)
        return start + len(rows) + 2

    tier = [(t, TIER[t], [("=COUNTIFS(%s,1,%s,$A{r})" % (ok, _here("tier")), WHOLE),
                          ("=SUMIFS(%s,%s,1,%s,$A{r})" % (_here("e_mid"), ok, _here("tier")), NUMBER),
                          ("=IF(%s>0,D{r}/%s,0)" % (e, e), "0.0%")]) for t in tables.TIERS]
    paths = [(d["name"], d["scope"]) for d in tables.DEPLOYMENTS] + [(NOT_STATED, "Fill in the column Deployment")]
    path = [(name, scope, [("=COUNTIFS(%s,1,%s,$A{r})" % (ok, _here("path")), WHOLE),
                           ("=SUMIFS(%s,%s,1,%s,$A{r})" % (_here("e_mid"), ok, _here("path")), NUMBER),
                           ("=SUMIFS(%s,%s,1,%s,$A{r})" % (_here("c_mid"), ok, _here("path")), NUMBER),
                           ('=IF(AND(C{r}>0,C{r}=COUNTIFS(%s,1,%s,$A{r},%s,">=0")),SUMIFS(%s,%s,1,%s,$A{r}),"–")' % (
                               ok, _here("path"), _here("market_ci"), _here("c_market"), ok, _here("path")), NUMBER)])
            for name, scope in paths]
    grade = [(g, words, [("=COUNTIFS(%s,1,%s,$A{r})" % (ok, _here("grade")), WHOLE)]) for g, words in GRADES.items()]
    flags = [(f, words, [("=COUNTIFS(%s,1,%s,$A{r})" % (ok, _here("flag")), WHOLE)]) for f, words in FLAGS.items()]

    def at_row(rows, start):
        return [(name, words, [(v.replace("{r}", str(start + 1 + i)), f) for v, f in values])
                for i, (name, words, values) in enumerate(rows)]

    r += 1
    page.merged("A%d" % r, "F%d" % r, "Low totals add the low bounds of all rows and high totals the high bounds, as if every "
                "figure erred in the same direction. The real range is likely narrower.", "plain_note")
    page.height(r, 32)
    r += 1
    first = r
    r = table("tier", ["Evidence tier", "What it means", "Use cases", "Energy (kWh)", "Share of energy"], at_row(tier, r), r)
    r = table("path", ["Deployment", "Where operational carbon belongs", "Use cases", "Energy (kWh)",
                       "Location-based (kg CO2e)", "Market-based (kg CO2e)"], at_row(path, r), r)
    r = table("grade", ["Grade", "Energy per request in its class", "Use cases"], at_row(grade, r), r)
    r = table("flag", ["Fit for purpose", "What it means", "Use cases"], at_row(flags, r), r)
    page.digits("D%d:D%d E%d:F%d" % (first, r, first + len(tables.TIERS) + 1, r))
    page.height(BREAKDOWN["path", paths[0][0]] - 1, 46)


TIER = {"T1": "Measured: metered by you", "T2": "Disclosed by the provider", "T3": "Benchmarked by a third party", "T4": "Modelled"}
GRADES = {"A": "Lowest use", "B": "Low", "C": "Middle", "D": "High", "E": "Highest use"}
FLAGS = {"F0": "All three questions passed", "F1": "One question failed", "F2+": "Two or three questions failed",
         "Not assessed": "A question is still open"}


def total(key):
    """The address of a total, for other sheets."""
    return "%s!$%s$%d" % (refs.INVENTORY, COLUMN[key], TOTAL)


def part(kind, name, column):
    """The address of a cell in the breakdown."""
    return "%s!$%s$%d" % (refs.INVENTORY, column, BREAKDOWN[kind, name])
