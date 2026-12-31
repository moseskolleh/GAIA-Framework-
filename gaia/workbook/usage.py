"""The Usage Log: what was really used, month by month.

Each row holds its own region, facility and market factor, so a later change on
another sheet does not rewrite a closed month. The totals per month stand below
the table and find the months on their own.
"""

import datetime

from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

from .. import tables
from . import lines, refs
from .chain import LIMITS
from .layout import DASH, MONTH, NUMBER, WHOLE, Page
from .refs import FACILITY, MODEL, REGION, text

ROWS, MONTHS = 120, 36
TOTAL, HEAD, FIRST = 4, 5, 6
LAST = FIRST + ROWS - 1
EXAMPLE = "Example: customer support assistant"
EXAMPLE_STATUS = "Example, not counted. Give it your own name to count it."

INPUTS = [
    ("month", "Month", 13, "input", MONTH),
    ("name", "Use case", 25, "input", refs.AS_TYPED),
    ("model", "Model", 25, "input", None),
    ("tokens_in", "Input tokens in the month", 14, "input_num", WHOLE),
    ("tokens_out", "Output tokens in the month", 14, "input_num", WHOLE),
    ("cached", "Of the input tokens: from the cache", 14, "optional_num", WHOLE),
    ("requests", "Requests in the month", 13, "optional_num", WHOLE),
    ("region", "Region", 18, "input", None),
    ("facility", "Facility", 23, "input", None),
    ("market_ci", "Market-based factor (g CO2e/kWh)", 14, "optional_num", "General"),
]
RESULTS = [
    ("status", "Status", 48, "note", None),
    ("e_low", "Energy, low (kWh)", 12, "result", NUMBER), ("e_mid", "Energy, central (kWh)", 12, "result_strong", NUMBER),
    ("e_high", "Energy, high (kWh)", 12, "result", NUMBER),
    ("c_low", "Carbon, location-based, low (kg CO2e)", 14, "result", NUMBER),
    ("c_mid", "Carbon, location-based, central (kg CO2e)", 14, "result_strong", NUMBER),
    ("c_high", "Carbon, location-based, high (kg CO2e)", 14, "result", NUMBER),
    ("c_market", "Carbon, market-based (kg CO2e)", 14, "result", NUMBER),
    ("embodied", "Embodied carbon (kg CO2e)", 13, "result", NUMBER),
    ("water", "Water (L)", 12, "result_strong", NUMBER),
    ("energy", "Energy per request (Wh)", 12, "result", NUMBER),
    ("tier", "Evidence tier", 10, "result_text", None),
]
# The factors a row used, for the record.
FACTORS = [
    ("e_out", "Wh per 1,000 output tokens used", 13, "result", NUMBER), ("pue", "PUE used", 8, "result", "0.00"),
    ("wue", "WUE used (L/kWh)", 10, "result", "0.00"), ("ci", "CI used (g CO2e/kWh)", 11, "result", NUMBER),
    ("ewif", "EWIF used (L/kWh)", 10, "result", "0.00"), ("vintage", "Year of the grid data", 11, "result_text", None),
]
WORKING = ["ok", "dash", "pos_model", "pos_region", "pos_facility", "start", "f_low", "f_high", "energy_it", "e_known", "r_known", "moved"]
WORKING_NAME = {
    "ok": "Counted (1 = yes)", "dash": "Sign for no result", "pos_model": "Row of the model", "pos_region": "Row of the region",
    "pos_facility": "Row of the facility", "start": "First day of the month", "f_low": "Low ÷ central", "f_high": "High ÷ central",
    "energy_it": "IT energy (kWh)", "e_known": "Energy of rows with requests (kWh)", "r_known": "Requests counted",
    "moved": "Cells cut or dragged (1 = yes)"}
KEYS = [c[0] for c in INPUTS + RESULTS + FACTORS] + WORKING
COLUMN = {key: get_column_letter(i) for i, key in enumerate(KEYS, 1)}
END = COLUMN["vintage"]

# The table of months: key -> column, header, number format.
SUMMARY = LAST + 2
MONTH_FIRST = SUMMARY + 2
MONTH_LAST = MONTH_FIRST + MONTHS - 1
PER_MONTH = [
    ("month", "Month", MONTH), ("rows", "Rows counted", WHOLE), ("requests", "Requests", WHOLE),
    ("e_low", "Energy, low (kWh)", NUMBER), ("e_mid", "Energy, central (kWh)", NUMBER), ("e_high", "Energy, high (kWh)", NUMBER),
    ("c_low", "Carbon, location-based, low (kg CO2e)", NUMBER),
    ("c_mid", "Carbon, location-based, central (kg CO2e)", NUMBER), ("c_high", "Carbon, location-based, high (kg CO2e)", NUMBER), ("water", "Water (L)", NUMBER),
    ("bar", "Energy per month, longest bar = highest month", None), ("energy", "Energy per request (Wh)", NUMBER)]
MONTH_COLUMN = {key: get_column_letter(i) for i, (key, _, _) in enumerate(PER_MONTH, 1)}


def address(row):
    return lambda key: "$%s%d" % (COLUMN[key], row)


def _here(key):
    """A whole column, from the header to the empty row below, as inventory.col."""
    return "$%s$%d:$%s$%d" % (COLUMN[key], HEAD, COLUMN[key], LAST + 1)


NAMED = {"tokens_in": "Input tokens", "tokens_out": "Output tokens", "cached": "Cached tokens", "requests": "Requests"}


def formulas():
    """{key: template} of one row."""
    look, m, r, f = lines.look, MODEL, REGION, FACILITY
    most = 10 ** 15
    typed = lambda key, words: refs.wrong_number("{%s}" % key, NAMED[key], words)
    tests = [
        lines.no_errors("{month}:{market_ci}"),
        ("NOT(%s)" % refs.is_number("{month}", 36526, 109574), text("Enter the month as a date, for example 15 January 2027.")),
    ] + lines.names_known(task=False) + [
        ("NOT(%s)" % refs.is_number("{tokens_in}", 0, most), typed("tokens_in", "Enter the input tokens of the month, or 0.")),
        ("NOT(%s)" % refs.is_number("{tokens_out}", 1, most), typed("tokens_out", "Enter the output tokens of the month, at least 1.")),
        ('AND({cached}<>"",NOT(%s))' % refs.is_number("{cached}", 0, most), typed("cached", "Enter the cached input tokens, or leave the cell blank.")),
        ('AND({cached}<>"",{cached}>{tokens_in})', text("There are more cached tokens than input tokens. Correct one of the two.")),
        ('AND({requests}<>"",NOT(%s))' % refs.is_number("{requests}", 1, most), typed("requests", "Enter the requests of the month, or leave the cell blank.")),
    ] + lines.places_known() + [lines.number("market_ci")]
    status = lines.first_problem(tests, "COUNTA({month}:{market_ci})>0")
    status = status[:status.rindex('"OK"')] + 'IF(LEFT({name},7)="Example",%s,"OK")' % text(EXAMPLE_STATUS) + status[status.rindex('"OK"') + 4:]
    out = {"status": status, "moved": lines.moved(INPUTS, COLUMN, HEAD), "ok": 'IF({status}="OK",1,0)',
           "dash": 'IF({status}="","",IF(OR({ok}=1,{status}=%s),"",%s))' % (text(EXAMPLE_STATUS), text(DASH))}
    for key in ("pos_model", "pos_region", "pos_facility"):
        out[key] = lines.POSITIONS[key]
    computed = {
        "e_out": look(m, "e_out", "pos_model"),
        "f_low": "%s/{e_out}" % look(m, "lo", "pos_model"), "f_high": "%s/{e_out}" % look(m, "hi", "pos_model"),
        "pue": look(f, "pue", "pos_facility"), "wue": look(f, "wue", "pos_facility"),
        "ci": look(r, "ci", "pos_region"), "ewif": look(r, "ewif", "pos_region"), "vintage": look(r, "vintage", "pos_region"),
        # §4.1 for a whole month: Wh per 1,000 tokens, so ÷ 1,000,000 gives kWh.
        "energy_it": "{e_out}*({tokens_out}+({tokens_in}-N({cached}))/{k:k_in})/1000000",
        "e_mid": "{energy_it}*{pue}", "e_low": "{e_mid}*{f_low}", "e_high": "{e_mid}*{f_high}",
        "c_mid": "{e_mid}*{ci}/1000", "c_low": "{c_mid}*{f_low}", "c_high": "{c_mid}*{f_high}",
        "c_market": 'IF({market_ci}="",%s,{e_mid}*{market_ci}/1000)' % text(DASH),
        "embodied": "{c_mid}*{k:embodied_adder}",
        "water": lines.water("{energy_it}", "{e_mid}"),
        "energy": 'IF({requests}="",%s,{e_mid}*1000/{requests})' % text(DASH),
        "tier": look(m, "tier", "pos_model"),
        "start": "DATE(YEAR({month}),MONTH({month}),1)",
        "e_known": 'IF({requests}="",0,{e_mid})', "r_known": 'IF({requests}="",0,{requests})',
    }
    for key, value in computed.items():
        out[key] = 'IF(AND({status}<>"",{dash}=""),%s,{dash})' % value
    out["start"] = 'IF({ok}=1,DATE(YEAR({month}),MONTH({month}),1),"")'
    return out


def write(book):
    widths = [c[2] for c in INPUTS + RESULTS + FACTORS] + [13] * len(WORKING)
    page = Page(book, refs.USAGE, widths, "work")
    page.heading("Usage Log: what was really used, month by month", back=False, last="I", height=72, note=(
        "One row per month, use case and model, with the token counts of your bill or usage page. Every row keeps its own region, "
        "facility and market factor, and shows the factors it used with the year of the grid data. A new version of this file has "
        "new factors, so keep the old file for closed months. Blank cached tokens count as 0. Requests are optional: without them "
        "there is no value per request. Printing gives the totals per month. To print rows of the log, select them and print the selection."))
    page.link("C2", "Back to Start Here", refs.START)
    page.link("E2", "Go to the totals per month", refs.USAGE, "A%d" % SUMMARY)
    _table(page)
    _total(page)
    _limits(page)
    _months(page)
    page.finish(header="Usage Log: totals per month", area="A%d:L%d" % (SUMMARY, MONTH_LAST + 1), landscape=True,
                freeze="C%d" % FIRST, table="A%d:%s%d" % (HEAD, END, LAST), tall=1)


def _table(page):
    day = datetime.datetime.strptime(tables.VERSION_DATE, "%Y-%m-%d").replace(day=1)
    d = tables.DEFAULTS
    task = next(g for g in tables.grading() if g["code"] == d["task"])
    example = {"month": day, "name": EXAMPLE, "model": d["model"], "tokens_in": task["tin"] * d["requests"],
               "tokens_out": task["tout"] * d["requests"], "requests": d["requests"], "region": d["region"], "facility": d["facility"]}
    page.height(HEAD, 62)
    cells = INPUTS + RESULTS + FACTORS
    for key, label, _, kind, _ in cells:
        page.put("%s%d" % (COLUMN[key], HEAD), label, "head_num" if kind.endswith("num") or kind in ("result", "result_strong") else "head")
    for key in WORKING:
        page.put("%s%d" % (COLUMN[key], HEAD), WORKING_NAME[key], "working")
        page.ws["%s%d" % (COLUMN[key], HEAD)].alignment = page.ws["A%d" % HEAD].alignment.copy(horizontal="right")
    page.merged("%s%d" % (COLUMN[WORKING[0]], TOTAL), "%s%d" % (COLUMN[WORKING[-1]], TOTAL), "Working columns. Nothing to fill in here.", "note")
    templates = formulas()
    for r in range(FIRST, LAST + 1):
        page.height(r, 30)
        for key, _, _, kind, fmt in INPUTS:
            page.put("%s%d" % (COLUMN[key], r), example.get(key) if r == FIRST else None, kind, fmt)
        for key, _, _, kind, fmt in RESULTS + FACTORS:
            page.put("%s%d" % (COLUMN[key], r), "=" + lines.fill(templates[key], address(r)), kind, fmt)
        for key in WORKING:
            page.put("%s%d" % (COLUMN[key], r), "=" + lines.fill(templates[key], address(r)), "working",
                     "yyyy-mm-dd" if key == "start" else "General")
    page.digits("%s%d:%s%d" % (COLUMN["e_low"], TOTAL, COLUMN["energy"], LAST))
    page.digits("%s%d:%s%d" % (COLUMN["e_out"], FIRST, COLUMN["e_out"], LAST))
    page.digits("%s%d:%s%d" % (COLUMN["ci"], FIRST, COLUMN["ci"], LAST))
    status = "$%s%d" % (COLUMN["status"], FIRST)
    page.alert("%s%d:%s%d" % (COLUMN["status"], FIRST, COLUMN["status"], LAST),
               'AND({0}<>"",{0}<>"OK",LEFT({0},7)<>"Example")'.format(status))
    page.faded("A%d:%s%d" % (FIRST, END, LAST), 'LEFT($B%d,7)="Example"' % FIRST)


def _limits(page):
    whole = lambda key: "{0}{1}:{0}{2}".format(COLUMN[key], FIRST, LAST)
    rule = DataValidation(type="date", operator="between", formula1="36526", formula2="109574", allow_blank=True)
    page._rule(rule, "Enter the month as a date, for example 15 January 2027. Any day of the month will do.", "Month",
               "Any day of the month. The cell shows the month and the year.")
    rule.add(whole("month"))
    page.choose(whole("model"), MODEL.col("model"), "Choose a model from the list. Your own models go into the yellow rows of the Model Database.", "Model")
    page.choose(whole("region"), REGION.col("region"), "Choose a region from the list, or Global average when it is not known.", "Region")
    page.choose(whole("facility"), FACILITY.col("profile"), "Choose a facility profile, or Unknown (API default).", "Facility")
    most = 10 ** 15
    page.limit(whole("tokens_in"), 0, most, "Enter the input tokens of the month, or 0.", "Input tokens",
               "All input tokens of the month, the cached ones included.")
    page.limit(whole("tokens_out"), 1, most, "Enter the output tokens of the month, at least 1.", "Output tokens",
               "All output tokens of the month. Hidden reasoning tokens count too.")
    page.limit(whole("cached"), 0, most, "Enter the cached input tokens, or leave the cell blank.", "Cached input tokens",
               "The part of the input tokens that came from the prompt cache. GAIA counts no energy for it.")
    page.limit(whole("requests"), 1, most, "Enter the requests of the month, or leave the cell blank.", "Requests")
    page.limit(whole("market_ci"), *LIMITS["market_ci"], "Market-based factor")


def _total(page):
    r, ok, status = TOTAL, _here("ok"), _here("status")
    count = "SUM(%s)" % ok
    left_out = lines.left_out(status, _here("model"))
    page.put("A%d" % r, "All months", "label_strong")
    page.merged("B%d" % r, "%s%d" % (COLUMN["market_ci"], r), (
        '="Total of "&{n}&IF({n}=1," row. "," rows. ")&IF({left}=0,"No row is left out because of a problem.",IF({left}=1,"1 row is",'
        '{left}&" rows are")&" left out: the column Status says what to correct.")&{lost}&{example}'
        ).format(n=count, left=left_out, example=lines.examples_left_out(status),
                 lost=lines.without_status(status, _here("model"))), "status")
    page.alert("B%d:%s%d" % (r, COLUMN["market_ci"], r), "%s>0" % left_out)
    page.put("%s%d" % (COLUMN["status"], r), "Totals of the counted rows", "label_strong")
    for key in ("e_low", "e_mid", "e_high", "c_low", "c_mid", "c_high", "embodied", "water"):
        page.put("%s%d" % (COLUMN[key], r), "=SUMIFS(%s,%s,1)" % (_here(key), ok), "result_strong", NUMBER)
    page.put("%s%d" % (COLUMN["c_market"], r), '=IF(AND({n}>0,{n}=COUNTIFS({ok},1,{f},">=0")),SUMIFS({m},{ok},1),"–")'.format(
        n=count, ok=ok, f=_here("market_ci"), m=_here("c_market")), "result_strong", NUMBER)
    page.put("%s%d" % (COLUMN["energy"], r), '=IF(SUMIFS({q},{ok},1)>0,SUMIFS({e},{ok},1)*1000/SUMIFS({q},{ok},1),"–")'.format(
        q=_here("r_known"), e=_here("e_known"), ok=ok), "result", NUMBER)
    page.put("%s%d" % (COLUMN["tier"], r), None, "result")
    page.height(r, 24)


def _months(page):
    page.merged("A%d" % SUMMARY, "L%d" % SUMMARY, "Totals per month", "section")
    head = SUMMARY + 1
    page.height(head, 64)
    for key, label, _ in PER_MONTH:
        page.put("%s%d" % (MONTH_COLUMN[key], head), label, "head" if key in ("month", "bar") else "head_num")
    start = _here("start")
    for r in range(MONTH_FIRST, MONTH_LAST + 1):
        here = "$A%d" % r
        if r == MONTH_FIRST:
            value = '=IF(COUNT({0})=0,"",MIN({0}))'.format(start)
        else:
            before = "$A%d" % (r - 1)
            value = '=IF({b}="","",IF(COUNTIF({s},">"&{b})=0,"",SMALL({s},COUNTIF({s},"<="&{b})+1)))'.format(b=before, s=start)
        page.put("A%d" % r, value, "result_text", MONTH)
        for key, _, fmt in PER_MONTH[1:]:
            if key == "rows":
                out = "COUNTIF(%s,%s)" % (start, here)
            elif key == "bar":
                top = "MAX($%s$%d:$%s$%d)" % (MONTH_COLUMN["e_mid"], MONTH_FIRST, MONTH_COLUMN["e_mid"], MONTH_LAST)
                out = 'REPT("█",ROUND(24*$%s%d/%s,0))' % (MONTH_COLUMN["e_mid"], r, top)
            elif key == "energy":
                q = "SUMIFS(%s,%s,%s)" % (_here("r_known"), start, here)
                out = 'IF(%s>0,SUMIFS(%s,%s,%s)*1000/%s,"–")' % (q, _here("e_known"), start, here, q)
            elif key == "requests":
                q = "SUMIFS(%s,%s,%s)" % (_here("r_known"), start, here)
                out = 'IF(%s>0,%s,"–")' % (q, q)
            else:
                out = "SUMIFS(%s,%s,%s)" % (_here(key), start, here)
            ref = "%s%d" % (MONTH_COLUMN[key], r)
            page.put(ref, '=IF(%s="","",%s)' % (here, out), "result_text" if key == "bar" else "result_strong" if key in ("e_mid", "c_mid") else "result", fmt)
            if key == "bar":
                page.ws[ref].font = page.ws[ref].font.copy(color="0E6B48")
                page.ws[ref].alignment = page.ws[ref].alignment.copy(wrap_text=False)
    page.digits("%s%d:%s%d" % (MONTH_COLUMN["e_low"], MONTH_FIRST, MONTH_COLUMN["water"], MONTH_LAST))
    page.digits("%s%d:%s%d" % (MONTH_COLUMN["energy"], MONTH_FIRST, MONTH_COLUMN["energy"], MONTH_LAST))
    page.merged("A%d" % (MONTH_LAST + 1), "L%d" % (MONTH_LAST + 1), (
        '=IF(COUNTIF({s},">"&MAX($A${a}:$A${b}))>0,"The log holds more months than this table. The later months are only in the total above the log.",'
        '"The table finds the months of the log on its own, up to {n} of them.")').format(s=start, a=MONTH_FIRST, b=MONTH_LAST, n=MONTHS), "plain_note")
