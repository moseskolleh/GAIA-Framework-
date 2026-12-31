"""The Report: the seven parts of FRAMEWORK.md §8, filled in by the other sheets.

Use cases come from the Inventory, commitments from Mitigation. The user types
only who reports, for which period, and what deviates from the boundary.
"""

import re

from openpyxl.worksheet.datavalidation import DataValidation

from .. import tables
from . import inventory, lines, mitigation, refs
from .chain import on_assessment
from .layout import CHANGE, DASH, DATE, NAME as FRAMEWORK, NUMBER, WHOLE, Page
from .refs import FACILITY, GUIDANCE, MODEL, REGION, figures, text

WIDTHS = [37, 26, 26, 26, 25, 26, 18, 18, 3, 11, 9, 11, 60]
LAST = "H"                              # the last printed column
FILTER, AT = "J", "K"                   # print filter; row of the use case in the Inventory
USE_CASES, SOURCES = inventory.ROWS, 50

IN_SCOPE = ("The use phase of AI inference: accelerators, host servers and idle capacity, data centre overhead, the emissions of the "
            "electricity, water on site and at power stations, and the manufacturing of the serving hardware.")
OUT_OF_SCOPE = ("Training, end-user devices, networks, building construction and end of life. The totals are therefore lower "
                "than the full life-cycle footprint.")
FACTS = [("organisation", "Organisation"), ("period", "Period covered"), ("prepared", "Prepared by"), ("assessed", "Assessed on")]
ROW = {}


def _place():
    """Fixes every row first, so that the tests and the print breaks can use it."""
    r = 5
    for key, _ in FACTS + [("method", "")]:
        ROW[key] = r
        r += 1
    ROW["gaps"] = r + 1
    r += 2
    for i in range(len(GAPS)):
        ROW["gap_%d" % (i + 1)] = r
        r += 1
    ROW["part_1"] = r + 1
    r += 2
    for key in ("in_scope", "out_of_scope", "deviations"):
        ROW[key] = r
        r += 1
    ROW["uses"] = r + 1                 # header of the table
    r += 2 + USE_CASES
    ROW["part_2"] = r + 1
    ROW["intensity"] = r + 3
    r += 4 + USE_CASES
    ROW["sci_note"] = r
    ROW["part_3"] = r + 2
    ROW["totals"] = r + 3
    r += 4
    for key in ("energy", "carbon", "market", "embodied", "water", "on", "off"):
        ROW["total_" + key] = r
        r += 1
    ROW["paths"] = r + 1
    r += 2 + len(tables.DEPLOYMENTS) + 1
    ROW["scope_note"] = r
    ROW["part_4"] = r + 2
    ROW["grades"] = r + 3
    r += 4 + USE_CASES
    ROW["part_5"] = r + 1
    ROW["tiers"] = r + 2
    r += 3 + len(tables.TIERS)
    ROW["bounds_note"], ROW["steps"] = r, r + 1
    ROW["part_6"] = r + 3
    ROW["plan_note"] = r + 4
    ROW["levers"] = r + 5
    r += 6 + len(mitigation.LEVERS)
    ROW["joint"] = r
    r += 1
    ROW["part_7"] = r + 1
    ROW["sources"] = r + 2
    r += 3 + SOURCES
    ROW["source_note"] = r
    ROW["end"] = r


# ------------------------------------------------------------ what is missing
def _count(key, value="1"):
    """Number of counted use cases with this value in a column of the Inventory."""
    return "COUNTIFS(%s,1,%s,%s)" % (inventory.col("ok"), inventory.col(key), value)


def _gaps():
    """[(number of cases, sentence for one, sentence for several with #)].

    An input cell can hold an error value. So these formulas read the calculated
    columns, and of an input they only ask whether something stands there."""
    c, planned = inventory.col, mitigation.column("counts")
    counted, left_out = "SUM(%s)" % c("ok"), lines.left_out(c("status"), c("model"))
    without = lambda key: "SUMPRODUCT((%s=1)*ISBLANK(%s))" % (planned, mitigation.column(key))
    # The rows of the Inventory with the name of the Assessment. The header holds no number in the column ok.
    name = on_assessment("name")
    same = 'ISNUMBER({ok})*(LEFT({status},7)<>"Example")*({called}<>"")*({called}=TRIM({name}))'.format(
        name=name, **{key: c(key) for key in ("ok", "status", "called")})
    return [
        ("IF(AND(%s=0,%s=0),1,0)" % (counted, left_out), "There is no use case yet. Fill in the sheet Inventory.", None),
        (left_out,
         "1 row of the Inventory cannot be computed and is left out of the totals.",
         "# rows of the Inventory cannot be computed and are left out of the totals."),
        # The measures belong to the use case on the Assessment, the totals to the Inventory.
        ("IF(OR(NOT(ISBLANK(%s)),SUM(%s)>0),IF(IFERROR(SUMPRODUCT(%s),0)=0,1,0),0)" % (name, planned, same),
         "The use case on the sheet Assessment has no row of the same name on the sheet Inventory, or only one that is called an example, so it may be "
         "missing from the totals.", None),
        # The range ends on two locked cells, an empty one above and the method below, so a cut does not shorten it.
        ("%d-COUNTA($B$%d:$B$%d)" % (len(FACTS) + 1, ROW[FACTS[0][0]] - 1, ROW["method"]),
         "1 line about the reporting organisation above is empty.", "# lines about the reporting organisation above are empty."),
        (_count("path", text(inventory.NOT_STATED)), "1 use case has no deployment, so its place in a greenhouse gas inventory is open.",
         "# use cases have no deployment, so their place in a greenhouse gas inventory is open."),
        (_count("hidden"), "1 use case has a model that always reasons, but not the Reasoning class. If its hidden reasoning tokens are not counted, "
         "the result is too low.", "# use cases have a model that always reasons, but not the Reasoning class. If the hidden reasoning tokens are not "
         "counted, the results are too low."),
        (_count("too_long"), "1 use case has more tokens per request than its model can take.", "# use cases have more tokens per request than their model can take."),
        (_count("no_market"), "1 use case has no market-based carbon factor, so only location-based carbon is reported for it.",
         "# use cases have no market-based carbon factor, so only location-based carbon is reported for them."),
        (_count("flag", text("Not assessed")), "1 use case has an unanswered fit-for-purpose question.",
         "# use cases have unanswered fit-for-purpose questions."),
        (_count("no_proof"), "1 use case passes the right-sizing question without a note of the test behind it.",
         "# use cases pass the right-sizing question without a note of the test behind it."),
        (_count("pos_region", "MATCH(%s,%s,0)" % (text(tables.DEFAULTS["region"]), REGION.col("region"))),
         "1 use case uses the global average grid because its region is not known.",
         "# use cases use the global average grid because their region is not known."),
        (_count("dry"), "1 use case is in a region whose off-site water factor has no recorded source.",
         "# use cases are in regions whose off-site water factor has no recorded source."),
        ("IF(AND(%s>0,SUM(%s)=0,%s=0),1,0)" % (counted, planned, mitigation.IDLE), "No reduction measure is chosen on the sheet Mitigation.", None),
        (mitigation.IDLE, "1 chosen measure is left out of the plan. The column Note on the sheet Mitigation says why.",
         "# chosen measures are left out of the plan. The column Note on the sheet Mitigation says why."),
        (without("owner"), "1 chosen measure has no owner.", "# chosen measures have no owner."),
        (without("target"), "1 chosen measure has no target.", "# chosen measures have no target."),
        (without("review"), "1 chosen measure has no review date.", "# chosen measures have no review date."),
        ('COUNTIFS(%s,1,%s,"<"&TODAY())' % (planned, mitigation.column("review")), "1 review date has passed.", "# review dates have passed."),
    ]


GAPS = range(18)
_place()
GAPS = _gaps()


# ---------------------------------------------------------------------- write
def write(book):
    page = Page(book, refs.REPORT, WIDTHS, "work")
    page.heading("Environmental footprint of AI use", back=False, last=LAST, height=32, note=(
        "The report of FRAMEWORK.md §8. It fills itself from the sheets Inventory and Mitigation. Fill in the yellow cells. Before you print, "
        "open the filter in cell %s4 and untick “empty”: this hides the lines without content. After a change on another sheet, do it again, "
        "because a filter does not follow on its own." % FILTER))
    page.link("B2", "Back to Start Here", refs.START)
    page.link("C2", "Go to the Inventory", refs.INVENTORY)
    page.link("D2", "Go to Mitigation", refs.MITIGATION)
    page.put(FILTER + "4", "Print filter", "head")
    page.merged("K4", "M4", "Working columns. Nothing to fill in here.", "note")
    _facts(page)
    _missing(page)
    _part_1(page)
    _part_2(page)
    _part_3(page)
    _part_4(page)
    _part_5(page)
    _part_6(page)
    _part_7(page)
    for r in range(5, ROW["end"] + 1):
        if page.ws["%s%d" % (FILTER, r)].value is None:
            page.put("%s%d" % (FILTER, r), "keep", "working")
    # The filter hides rows, so where a page ends is not known here. These parts begin on a new page, with their tables.
    page.finish(area="A1:%s%d" % (LAST, ROW["end"]), landscape=True, freeze="A5", table="%s4:%s%d" % (FILTER, FILTER, ROW["end"]),
                breaks=[ROW["part_%d" % n] - 1 for n in (2, 4, 7)])


def _part(page, n, title):
    r = ROW["part_%d" % n]
    page.merged("A%d" % r, "%s%d" % (LAST, r), "%d. %s" % (n, title), "section")
    page.height(r, 20)


def _filter(page, r, test):
    page.put("%s%d" % (FILTER, r), '=IF(%s,"empty","keep")' % test, "working")


def _facts(page):
    for key, label in FACTS:
        r = ROW[key]
        page.put("A%d" % r, label, "label_strong")
        page.merged("B%d" % r, "D%d" % r, None, "input", DATE if key == "assessed" else None)
    rule = DataValidation(type="date", operator="between", formula1="36526", formula2="109574", allow_blank=True)
    page._rule(rule, "Enter a date, for example 30 June 2027.", "Date", "The day on which the inputs were checked.")
    rule.add("B%d" % ROW["assessed"])
    r = ROW["method"]
    page.put("A%d" % r, "Method and data", "label_strong")
    page.merged("B%d" % r, "D%d" % r, "%s, version %s, data of %s" % (FRAMEWORK, tables.VERSION, tables.VERSION_DATE), "result_text")


def _missing(page):
    r = ROW["gaps"]
    page.merged("A%d" % r, "%s%d" % (LAST, r), "What is missing", "section")
    first, last = ROW["gap_1"], ROW["gap_%d" % len(GAPS)]
    for i, (count, one, many) in enumerate(GAPS, 1):
        line = ROW["gap_%d" % i]
        page.put("%s%d" % (AT, line), "=" + count, "working")
        above = "MAX($L$%d:$L%d)" % (r, line - 1)
        page.put("L%d" % line, '=IF($K%d>0,%s+1,"")' % (line, above), "working")
        words = text(one) if many is None else 'IF($K%d=1,%s,$K%d&%s)' % (line, text(one), line, text(many[1:]))
        page.put("M%d" % line, '=IF($K%d>0,%s,"")' % (line, words), "working")
        shown = '=IFERROR(INDEX($M$%d:$M$%d,MATCH(%d,$L$%d:$L$%d,0)),"")' % (first, last, i, first, last)
        if i == 1:
            shown = '=IF(SUM($K$%d:$K$%d)=0,"Nothing. The report is complete.",%s)' % (first, last, shown[1:])
        page.merged("A%d" % line, "%s%d" % (LAST, line), shown, "label")
        _filter(page, line, '$A%d=""' % line)


def _use_cases(page, head, heads, columns):
    """A table with one line per counted use case. `columns` are (span, formula
    with {key} for a column of the Inventory, kind, format)."""
    for (a, b, _, kind, _), label in zip(columns, heads):
        page.merged("%s%d" % (a, head), "%s%d" % (b, head), label, "head_num" if kind == "result" else "head")
    page.height(head, 34)
    for n in range(1, USE_CASES + 1):
        r = head + n
        page.put("%s%d" % (AT, r), '=IFERROR(MATCH(%d,%s,0),"")' % (n, inventory.col("number")), "working")
        at = "$%s%d" % (AT, r)
        for a, b, template, kind, fmt in columns:
            value = re.sub(r"\{([a-z_]+)\}", lambda m: "INDEX(%s,%s)" % (inventory.col(m.group(1)), at), template)
            page.merged("%s%d" % (a, r), "%s%d" % (b, r), '=IF(%s="","",%s)' % (at, value), kind, fmt)
        page.height(r, 30)              # two lines, as in the Inventory: a name can be long
        _filter(page, r, '%s=""' % at)


NAME = 'IF({name}="","Untitled use case",{name})'


def _part_1(page):
    _part(page, 1, "Inventory and boundary")
    for key, words in (("in_scope", IN_SCOPE), ("out_of_scope", OUT_OF_SCOPE)):
        r = ROW[key]
        page.put("A%d" % r, "Included" if key == "in_scope" else "Left out", "label_strong")
        page.merged("B%d" % r, "%s%d" % (LAST, r), words, "label")
        page.height(r, 32)
    r = ROW["deviations"]
    page.put("A%d" % r, "Deviations from this", "label_strong")
    page.merged("B%d" % r, "%s%d" % (LAST, r), None, "optional")
    page.height(r, 32)
    _use_cases(page, ROW["uses"], ["Use case", "Model", "Task class", "Deployment", "Region", "Facility", "Tokens in / out", "Requests per month"], [
        ("A", "A", NAME, "label", None), ("B", "B", "{model}", "label", None), ("C", "C", "{task}", "label", None),
        ("D", "D", "{path}", "label", None), ("E", "E", "{region}", "label", None), ("F", "F", "{facility}", "label", None),
        ("G", "G", 'FIXED({t_in},0)&" / "&FIXED({t_out},0)', "result", None), ("H", "H", "{requests}", "result", WHOLE)])


def _spread(value):
    """Central value with its bounds in brackets, three significant figures."""
    return '%s&" ("&%s&" to "&%s&")"' % tuple(figures("(%s%s)" % (value, times)) for times in ("", "*{f_low}", "*{f_high}"))


def _part_2(page):
    _part(page, 2, "Intensity per request")
    r = ROW["part_2"] + 1
    page.merged("A%d" % r, "%s%d" % (LAST, r), "Central value, with the low and high bound in brackets.", "plain_note")
    water = "({energy_it}*{wue}+{energy}*{ewif})"
    _use_cases(page, ROW["intensity"], ["Use case", "Energy (Wh)", "Location-based carbon (g CO2e)", "Market-based carbon (g CO2e)", "Water (mL)",
                                        "SCI score (g CO2e)", "Evidence tier", "Kind of figure"], [
        ("A", "A", NAME, "label", None), ("B", "B", _spread("{energy}"), "result", None),
        ("C", "C", _spread("{energy}*{ci}/1000"), "result", None),
        ("D", "D", 'IF({market_ci}="","not provided",%s)' % _spread("{energy}*{market_ci}/1000"), "result", None),
        ("E", "E", _spread(water), "result", None), ("F", "F", _spread("{energy}*{ci}/1000*(1+{share_m})"), "result", None),
        ("G", "G", "{tier}", "result_text", None), ("H", "H", 'IF({kind}="placeholder","class placeholder",{kind})', "result_text", None)])
    r = ROW["sci_note"]
    page.merged("A%d" % r, "%s%d" % (LAST, r), (
        "The SCI score restates each result as (E × I + M) / R of ISO/IEC 21031, with location-based carbon and one request as R. "
        "Embodied carbon (M) is a share of location-based carbon, so it falls on a clean grid although the hardware is the same."), "plain_note")
    page.height(r, 30)


SCALE = {"energy": [(1e6, 1e6, "GWh"), (1000, 1000, "MWh"), (0.1, 1, "kWh"), (0, 0.001, "Wh")],
         "carbon": [(1000, 1000, "t CO2e"), (0.1, 1, "kg CO2e"), (0, 0.001, "g CO2e")],
         "water": [(10000, 1000, "m³"), (0.1, 1, "L"), (0, 0.001, "mL")]}


def _scaled(kind, central):
    """(divisor, unit) that fit a value, as formulas."""
    divisor, unit = None, None
    for start, d, u in reversed(SCALE[kind]):
        d = refs.literal(d)
        divisor = d if divisor is None else "IF(%s>=%s,%s,%s)" % (central, refs.starts(start), d, divisor)
        unit = text(u) if unit is None else "IF(%s>=%s,%s,%s)" % (central, refs.starts(start), text(u), unit)
    plain = next(u for _, d, u in SCALE[kind] if d == 1)
    return "IF(%s=0,1,%s)" % (central, divisor), "IF(%s=0,%s,%s)" % (central, text(plain), unit)


def _part_3(page):
    _part(page, 3, "Totals per month")
    head = ROW["totals"]
    page.row(head, ["Quantity", "Low", "Central", "High", "Unit", "Central per year"],
             ["head", "head_num", "head_num", "head_num", "head", "head_num"])
    t = inventory.total
    counted = inventory.col("ok")
    add = lambda column: "SUMIFS(%s,%s,1)" % (inventory.col(column), counted)
    rows = [("energy", "Energy", "energy", (t("e_low"), t("e_mid"), t("e_high"))),
            ("carbon", "Operational carbon, location-based", "carbon", (t("c_low"), t("c_mid"), t("c_high"))),
            ("market", "Operational carbon, market-based", "carbon", (add("m_low"), t("c_market"), add("m_high"))),
            ("embodied", "Embodied carbon", "carbon", (add("b_low"), t("embodied"), add("b_high"))),
            ("water", "Water", "water", (add("w_low"), t("water"), add("w_high"))),
            ("on", "Water used on site", "water", (add("on_low"), add("on"), add("on_high"))),
            ("off", "Water used at power stations", "water", (add("off_low"), add("off"), add("off_high")))]
    for key, label, kind, (low, central, high) in rows:
        r = ROW["total_" + key]
        divisor, unit = _scaled(kind, "$L%d" % r)
        shown = "$K%d" % r
        page.put("A%d" % r, label, "label_in" if key in ("on", "off") else "label")
        page.put("L%d" % r, "=IF(ISNUMBER(%s),%s,0)" % (central, central), "working")
        page.put("K%d" % r, "=" + divisor, "working")
        have = "ISNUMBER(%s)" % central
        for column, value in (("B", low), ("C", central), ("D", high)):
            page.put("%s%d" % (column, r), '=IF(%s,%s/%s,"–")' % (have, value, shown), "result_strong" if column == "C" else "result", NUMBER)
        page.put("E%d" % r, "=IF(%s,%s,%s)" % (have, unit, text("not provided for every use case" if key == "market" else DASH)), "note")
        page.put("F%d" % r, '=IF(%s,12*%s/%s,"–")' % (have, central, shown), "result", NUMBER)
        page.height(r, 32 if key == "market" else 18)
    page.digits("B%d:D%d" % (ROW["total_energy"], ROW["total_off"]))
    page.digits("F%d:F%d" % (ROW["total_energy"], ROW["total_off"]))
    head = ROW["paths"]
    for a, b, label, kind in (("A", "A", "For a greenhouse gas inventory", "head"), ("B", "C", "Where operational carbon belongs", "head"),
                              ("D", "D", "Use cases", "head_num"), ("E", "E", "Energy (kWh per month)", "head_num"),
                              ("F", "F", "Location-based (kg CO2e per month)", "head_num"),
                              ("G", "H", "Market-based (kg CO2e per month)", "head_num")):
        page.merged("%s%d" % (a, head), "%s%d" % (b, head), label, kind)
    page.height(head, 32)
    names = [(d["name"], d["scope"]) for d in tables.DEPLOYMENTS] + [(inventory.NOT_STATED, "Fill in the column Deployment of the Inventory")]
    for r, (name, scope) in enumerate(names, head + 1):
        page.put("A%d" % r, name, "label")
        page.merged("B%d" % r, "C%d" % r, scope, "note")
        for a, b, source, fmt in (("D", "D", "C", WHOLE), ("E", "E", "D", NUMBER), ("F", "F", "E", NUMBER), ("G", "H", "F", NUMBER)):
            page.merged("%s%d" % (a, r), "%s%d" % (b, r), "=" + inventory.part("path", name, source), "result", fmt)
        page.height(r, 18)
        if name == inventory.NOT_STATED:
            _filter(page, r, "$D%d=0" % r)
    page.digits("E%d:G%d" % (head + 1, head + len(names)))
    r = ROW["scope_note"]
    page.merged("A%d" % r, "%s%d" % (LAST, r), "Embodied carbon belongs in Scope 3 for every deployment. Low and high add the bounds of all use "
                "cases as if every figure erred in the same direction, so the real range is likely narrower.", "plain_note")
    page.height(r, 18)


def _part_4(page):
    _part(page, 4, "Grade and fit for purpose")
    guidance = "INDEX(%s,MATCH({grade}&\", \"&{flag},%s,0))&\".\"" % (GUIDANCE.col("guidance"), GUIDANCE.col("key"))
    head = ROW["grades"]
    _use_cases(page, head, ["Use case", "Grade", "Low to high", "Fit-for-purpose check", "Guidance"], [
        ("A", "A", NAME, "label", None), ("B", "B", "{grade}", "grade", None), ("C", "C", "{grades}", "result_text", None),
        ("D", "D", "{flag}", "result_text", None), ("E", LAST, guidance, "result_text", None)])
    page.grades("B%d:B%d" % (head + 1, head + USE_CASES))


def _part_5(page):
    _part(page, 5, "Data quality")
    head = ROW["tiers"]
    page.row(head, ["Evidence tier", "What it means", "Use cases", "Energy (kWh per month)", "Share of energy"],
             ["head", "head", "head_num", "head_num", "head_num"])
    for r, tier in enumerate(tables.TIERS, head + 1):
        page.row(r, [tier, inventory.TIER[tier]], ["label", "note"])
        for column, source, fmt in (("C", "C", WHOLE), ("D", "D", NUMBER), ("E", "E", "0.0%")):
            page.put("%s%d" % (column, r), "=" + inventory.part("tier", tier, source), "result", fmt)
    page.digits("D%d:D%d" % (head + 1, head + len(tables.TIERS)))
    r = ROW["bounds_note"]
    page.merged("A%d" % r, "%s%d" % (LAST, r), "The bounds cover the energy figure of the model. Uncertainty in grid carbon, water and facility "
                "factors comes on top (FRAMEWORK.md §4.5).", "plain_note")
    r = ROW["steps"]
    meter, ask = (mitigation.cell(x, "counts", sheet=True) for x in ("meter", "disclosure"))
    page.merged("A%d" % r, "%s%d" % (LAST, r), (
        '=IF({m}+{a}=0,IF({idle}>0,"No step to better evidence is part of the plan.","No step to better evidence has been chosen yet."),"Steps to better evidence: "&IF({m}=1,"meter the deployment","")'
        '&IF({m}+{a}=2," and ","")&IF({a}=1,"ask the provider for a measured figure","")&".")').format(m=meter, a=ask, idle=mitigation.IDLE), "text")


def _part_6(page):
    _part(page, 6, "Commitments")
    r = ROW["plan_note"]
    page.merged("A%d" % r, "%s%d" % (LAST, r), (
        '="The changes are calculated for the use case on the sheet Assessment"&IF(ISERROR({name}),"",IF({name}="","",": "&{name}))&". Each stands for one measure on its own."'
        ).format(name=on_assessment("name")), "plain_note")
    head = ROW["levers"]
    for a, b, label, kind in (("A", "A", "Measure", "head"), ("B", "C", "Setting", "head"), ("D", "D", "Expected change in carbon per request", "head_num"),
                              ("E", "E", "Owner", "head"), ("F", "F", "Target", "head"), ("G", "G", "Review date", "head"), ("H", "H", "Kind of evidence", "head")):
        page.merged("%s%d" % (a, head), "%s%d" % (b, head), label, kind)
    page.height(head, 32)
    counts = mitigation.column("counts")
    for i in range(len(mitigation.LEVERS)):
        r = head + 1 + i
        # The k-th chosen lever: its row on Mitigation is found by counting. Both lists begin at the header.
        position = ('=IF(SUM({c})<{k},"",MATCH({k},{run},0))').format(c=counts, k=i + 1, run="$L$%d:$L$%d" % (head, head + len(mitigation.LEVERS)))
        page.put("%s%d" % (AT, r), position, "working")
        own = "%s!$Y$%d" % (refs.MITIGATION, mitigation.FIRST + i)
        page.put("L%d" % r, '=IF(%s=1,SUM(%s!$Y$%d:$Y$%d),"")' % (own, refs.MITIGATION, mitigation.FIRST, mitigation.FIRST + i), "working")
        at = "$%s%d" % (AT, r)
        pick = lambda key: "INDEX(%s,%s)" % (mitigation.column(key), at)
        blank = lambda key: 'IF(%s="","–",%s)' % (pick(key), pick(key))
        kinds = pick("evidence")
        for a, b, value, kind, fmt in (
                ("A", "A", pick("lever"), "label", None), ("B", "C", blank("text"), "result_text", None),
                ("D", "D", 'IF(OR(ISNUMBER({c}),{c}="no change"),{c},IF({c}<>"–",{c}&", size not known",IF({k}=%s,"no direct saving","not calculated")))'.format(
                    c=pick("carbon"), k=kinds) % text(mitigation.EVIDENCE["no saving"]), "result", CHANGE),
                ("E", "E", blank("owner"), "result_text", None), ("F", "F", blank("target"), "result_text", None),
                ("G", "G", blank("review"), "result_text", DATE), ("H", "H", kinds, "note", None)):
            page.merged("%s%d" % (a, r), "%s%d" % (b, r), '=IF(%s="","",%s)' % (at, value), kind, fmt)
        if i == 0:
            page.ws["A%d" % r].value = '=IF(%s="",IF(%s>0,"None yet. See the column Note on the sheet Mitigation.","None yet. Choose measures on the sheet Mitigation."),%s)' % (
                at, mitigation.IDLE, pick("lever"))
        else:
            _filter(page, r, '%s=""' % at)
        page.height(r, 32)
    _together(page)


def _together(page):
    """The joint effect, when two or more of the chosen measures have one."""
    r = ROW["joint"]
    several = "%s>1" % "+".join(mitigation.cell(lever, "counts", sheet=True) for lever in mitigation.SETS)
    change = "%s!$D$%d" % (refs.MITIGATION, mitigation.PLAN_ROW["carbon"])
    page.put("A%d" % r, '=IF(%s,"All these measures together","")' % several, "label_strong")
    page.merged("B%d" % r, "C%d" % r, '=IF(%s,"Single effects do not add up. This line calculates them together.","")' % several, "note")
    page.put("D%d" % r, '=IF({s},IF({d}="–","not calculated",IF(OR(ISNUMBER({d}),{d}="no change"),{d},{d}&", size not known")),"")'.format(
        s=several, d=change), "result", CHANGE)
    page.merged("E%d" % r, "%s%d" % (LAST, r), '=IF(AND(%s,%s="–"),"Two of the measures change the model. Only one new model fits into a plan.","")' % (several, change), "note")
    _filter(page, r, '$A%d=""' % r)
    page.height(r, 32)


def _part_7(page):
    _part(page, 7, "Sources and vintages")
    head = ROW["sources"]
    for a, b, label in (("A", "A", "Factor"), ("B", "C", "Row"), ("D", "D", "Vintage"), ("E", LAST, "Source")):
        page.merged("%s%d" % (a, head), "%s%d" % (b, head), label, "head")
    c = inventory.col
    kinds = [("Model energy", "model_no", "pos_model", MODEL, "model", "vintage", "energy_source"),
             ("Grid", "region_no", "pos_region", REGION, "region", "vintage", "source"),
             ("Off-site water", "region_no", "pos_region", REGION, "region", None, "ewif_source"),
             ("Facility", "facility_no", "pos_facility", FACILITY, "profile", None, "source")]
    before = ["0"]
    for _, number, *_ in kinds:
        before.append(before[-1] + "+MAX(%s)" % c(number))

    def one_of(values, r):
        """The value of the list that line r belongs to, blank after the last."""
        out = '""'
        for i in range(len(values), 0, -1):
            out = "IF($L%d=%d,%s,%s)" % (r, i, values[i - 1], out)
        return "=" + out

    for k in range(1, SOURCES + 1):
        r = head + k
        at = "$%s%d" % (AT, r)
        # Column L: which of the lists the line belongs to. Column K: the row in its table.
        which = "0"
        for i in range(len(kinds), 0, -1):
            which = "IF(%d<=%s,%d,%s)" % (k, before[i], i, which)
        page.put("L%d" % r, "=" + which, "working")
        page.put("K%d" % r, one_of(["INDEX(%s,MATCH(%d-(%s),%s,0))" % (c(pos), k, before[i], c(number))
                                    for i, (_, number, pos, *_) in enumerate(kinds)], r), "working")
        cells = lambda n: [kind[3].at(kind[n], at) if kind[n] else text(DASH) for kind in kinds]
        page.put("A%d" % r, one_of([text(kind[0]) for kind in kinds], r), "label")
        page.merged("B%d" % r, "C%d" % r, one_of(cells(4), r), "label")
        page.put("D%d" % r, one_of(cells(5), r), "result_text")
        page.merged("E%d" % r, "%s%d" % (LAST, r), one_of(cells(6), r), "note")
        page.height(r, 32)
        _filter(page, r, "$L%d=0" % r)
    r = ROW["source_note"]
    page.merged("A%d" % r, "%s%d" % (LAST, r), (
        '=IF({n}>{m},"There are more factors than this list holds. The others stand on the sheets Model Database, Region Factors and Facility Profiles.",'
        '"The sheets Model Database, Region Factors and Facility Profiles give the source of every factor, or say that none is recorded yet.")&" The tables are those of version {v}, {d}."'
        ).format(n=before[-1], m=SOURCES, v=tables.VERSION, d=tables.VERSION_DATE), "plain_note")
