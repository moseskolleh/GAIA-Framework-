"""The four sheets the calculations look things up in.

Model Database, Region Factors, Facility Profiles and Grading. Rows from data/
are locked. The yellow rows under each table are for the user's own entries.
"""

from .. import tables
from . import refs
from .chain import LIMITS
from .layout import DASH, NUMBER, WHOLE, Page
from .refs import FACILITY, MODEL, REGION, TASK, text


# The bounds of an own energy figure: at most this many times lower or higher.
# The same limit stands in web/js/usecase.js.
REACH = 1000
OWN_ROW = 30                    # height of a yellow row: two lines for the row check


# ------------------------------------------------------- which model to test
# The rules of web/js/levers.js. tests/test_workbook.py compares every row.
def _no_harder_thinking(x, m):
    return x["reasoning"] != "always" or m["reasoning"] == "always"


def _current():
    return [m for m in tables.models() if m["status"] == "current" and not tables.is_custom(m)]


def smaller_model(m, pool):
    """§5.3: one capability class smaller. The same provider's newest model with
    the same kind of weights, or else the middle row of that class."""
    if m["cls"] not in tables.CLASSES[:-1]:
        return None
    below = tables.CLASSES[tables.CLASSES.index(m["cls"]) + 1]
    weights = "open" if m["openness"] == "open" else "closed"
    pool = [x for x in pool if x["cls"] == below and x["openness"] == weights and _no_harder_thinking(x, m)]
    own = [x for x in pool if x["provider"] == m["provider"]]
    if own:
        return sorted(own, key=lambda x: x["released"], reverse=True)[0]
    pool.sort(key=lambda x: x["e_out"])
    return pool[(len(pool) - 1) // 2] if pool else None


def sparser_model(m, pool):
    """The mixture-of-experts model of the same class with the lowest energy."""
    pool = [x for x in pool if x["cls"] == m["cls"] and x["arch"] == "MoE"
            and x["e_out"] < m["e_out"] and _no_harder_thinking(x, m)]
    return min(pool, key=lambda x: x["e_out"]) if pool else None


# ------------------------------------------------------------------- sheets
def _show_checks(page, table):
    c, r = table.letter("check"), table.first
    page.alert("%s%d:%s%d" % (c, r, c, table.last), 'AND(%s%d<>"",%s%d<>"OK")' % (c, r, c, r))


def _check(table, r, groups, *more):
    """What is wrong with row r, in words, or OK. The lookups refuse a row that is not OK.

    `groups` holds (low, central, high, key of LIMITS, name) and, where the bounds may
    lie outside the limits of the central value, how many times lower or higher they
    may be. `more` holds further (test, problem) pairs."""
    name = next(iter(table.columns))
    own = "%s%d" % (table.letter(name), r)
    # The lookups compare trimmed texts, and Excel reads * ? ~ in them as wildcards.
    # It looks for at most 255 letters. COUNTIF passes over an error value in the
    # name of another row, where a comparison would hand it on to every row.
    tests = [("ISTEXT(%s)" % own, "Add a letter to the name: a number alone is not found"),
             ("LEN({0})<=120".format(own), "Shorten the name to at most 120 letters"),
             ("LEN(TRIM({0}))=LEN({0})".format(own), "Remove the extra spaces from the name"),
             ('LEN(SUBSTITUTE(SUBSTITUTE(SUBSTITUTE({0},"*",""),"?",""),"~",""))=LEN({0})'.format(own), "Remove * ? ~ from the name"),
             ('COUNTIF(%s,"="&%s)=1' % (_column(table, name), own), "This name stands here twice")]
    for lo, mid, hi, limits, what, *reach in groups:
        lo, mid, hi = ("%s%d" % (table.letter(k), r) for k in (lo, mid, hi))
        inner = LIMITS[limits][:2]
        outer = (inner[0] / reach[0], inner[1] * reach[0]) if reach else inner
        tests.append(("AND(%s)" % ",".join(refs.is_number(c, *x) for c, x in ((lo, outer), (mid, inner), (hi, outer))),
                      "Give low, central and high for " + what))
        tests.append(("AND(%s<=%s,%s<=%s)" % (lo, mid, mid, hi),
                      "Check the order of low, central and high for " + what.split(",")[0]))
        if reach:
            tests.append(("AND(%s*%d>=%s,%s<=%s*%d)" % (lo, reach[0], mid, hi, mid, reach[0]),
                          "Low and high may be at most {:,} times lower or higher than the central value".format(reach[0])))
    out = '"OK"'
    for test, problem in reversed(tests + list(more)):
        out = "IF(%s,%s,%s)" % (test, out, text(problem))
    figures = ",".join("%s%d" % (table.letter(k), r) for g in groups for k in g[:3])
    out = 'IF(%s,%s,IF(%s="",IF(COUNTA(%s)>0,%s,""),%s))' % (
        refs.holds_error(*_typed(table, r)), text(refs.ERROR_ROW), own, figures, text("Give this row a name in column A"), out)
    if r < table.own:               # nobody can cut a locked cell
        return "=" + out
    cells = [("%s%d" % (letter, r), "", "%s$%d" % (letter, table.head)) for key, letter in table.columns.items() if key not in LOCKED]
    return "=IF(%s,%s,%s)" % (refs.in_place(cells), out, text(refs.CUT_ROW))


def _typed(table, r):
    """The cells of a row that hold no formula, as few areas."""
    areas = []
    for key, letter in table.columns.items():
        if key in LOCKED:
            areas.append(None)
        elif areas and areas[-1]:
            areas[-1][1] = letter
        else:
            areas.append([letter, letter])
    return ["%s%d:%s%d" % (a[0], r, a[1], r) for a in areas if a]


def _column(table, key):
    """A whole column, written for a formula on the same sheet."""
    return table.col(key).split("!")[1]


LOCKED = ("check", "rank", "ci_ok", "ewif_ok")       # calculated, also in the rows of the user
KEPT = {"vintage": refs.AS_TYPED, "released": refs.AS_TYPED}
PRINTED = 5         # rows of the user that a printout of a long table holds. All of them would add eight empty pages


def _own_rows(page, table, words):
    """The yellow rows a user can fill in. The check column stays locked."""
    for r in range(table.filled + 1, table.last + 1):
        for key, column in table.columns.items():
            if key not in LOCKED:
                page.put("%s%d" % (column, r), None, "optional_num" if key in words else "optional",
                         words.get(key, KEPT.get(key)))


def models(book):
    heads = {
        "model": ("Model", 30), "provider": ("Provider", 21), "status": ("Status", 10),
        "cls": ("Capability class", 11), "reasoning": ("Reasoning", 11), "openness": ("Weights", 10),
        "license": ("Licence", 18), "arch": ("Architecture", 13),
        "params_total": ("Parameters, total (billion)", 12), "params_active": ("Parameters, active (billion)", 12),
        "ctx_tokens": ("Context window (tokens)", 12), "released": ("Released", 12),
        "lo": ("Low, Wh per 1,000 output tokens", 13), "e_out": ("Central, Wh per 1,000 output tokens", 13),
        "hi": ("High, Wh per 1,000 output tokens", 13), "tier": ("Evidence tier", 10),
        "kind": ("Kind of figure", 12), "vintage": ("Date of the figure", 12), "check": ("Row check", 34),
        "basis": ("Basis of the figure", 120), "energy_source": ("Source of the energy figure", 60),
        "source": ("Source of the model facts", 60), "smaller": ("Smaller model to test", 28),
        "sparse": ("Sparse alternative", 28)}
    page = Page(book, refs.MODELS, [heads[k][1] for k in MODEL.columns], "reference")
    page.heading("Model Database", last="L", height=62, note=(
        "Energy per 1,000 output tokens at the servers, without data centre overhead. Carbon and water depend on the "
        "region and the facility, so they stand on their own sheets. The first four rows are class placeholders for a "
        "model you do not know. Rows marked legacy are superseded and kept for comparison. “–” means that the provider "
        "has not disclosed it. Kind of figure: a placeholder stands for a class of closed models, a derived "
        "figure comes from the active parameters, a published one from a source."))
    page.merged("M3", "S3", "Your own models: fill in the yellow rows from row %d to row %d. The lists and all lookups "
                "read them. Name, low, central, high and tier are needed, the rest can stay blank. A printout ends with row %d." % (
                    MODEL.own, MODEL.last, MODEL.filled + PRINTED), "plain_note")
    page.link("M2", "Go to the yellow rows", refs.MODELS, "A%d" % MODEL.own)
    page.row(MODEL.head, [heads[k][0] for k in MODEL.columns], "head")
    page.height(MODEL.head, 60)
    number = {"params_total": "General", "params_active": "General", "ctx_tokens": WHOLE,
              "lo": NUMBER, "e_out": NUMBER, "hi": NUMBER}
    pool = _current()
    first, last, c = MODEL.first, MODEL.last, MODEL.columns

    def check(r):
        tier = "%s%d" % (c["tier"], r)
        return _check(MODEL, r, [("lo", "e_out", "hi", "own_e", "the energy, from 0.000001 to 10,000", REACH)], (
            "OR(%s)" % ",".join('%s="%s"' % (tier, t) for t in tables.TIERS), "Choose the evidence tier"))

    for r, m in enumerate(MODEL.rows, first):
        own = tables.is_custom(m)
        small = None if own else smaller_model(m, pool)
        sparse = None if own else sparser_model(m, pool)
        values = dict(m, kind=refs.basis(m), check=check(r),
                      smaller=small and small["model"], sparse=sparse and sparse["model"])
        if own:
            values["basis"] = "Your own row: replace the name and the numbers. The numbers that stand here are only an example."
            values["license"] = values["vintage"] = None
        for key, column in c.items():
            value = values[key]
            if value in (None, "") and not own and key not in ("smaller", "sparse"):
                value = DASH
            kind = "data_name" if key == "model" else "data_num" if key in number else "data"
            if own and key != "check":
                kind = "optional_num" if key in number else "optional"
            page.put("%s%d" % (column, r), value, kind, number.get(key, KEPT.get(key) if own else None))
        page.fit(r, [(values["basis"], heads["basis"][1]), (values["energy_source"], 60), (values["source"], 60)], size=10)
    _own_rows(page, MODEL, number)
    for r in range(MODEL.filled + 1, last + 1):
        page.put("%s%d" % (c["check"], r), check(r), "data")
        page.height(r, OWN_ROW)
    _show_checks(page, MODEL)
    page.digits("%s%d:%s%d" % (c["lo"], first, c["hi"], last))

    def room(key):
        return "{0}{1}:{0}{2}".format(c[key], MODEL.own, last)

    page.choose(room("tier"), tables.TIERS, "Choose T1, T2, T3 or T4.",
                prompt="T1 measured, T2 disclosed by the provider, T3 from a public benchmark, T4 modelled.")
    page.choose(room("cls"), tables.CLASSES, "Choose Frontier, Mid, Small or Tiny.")
    page.choose(room("reasoning"), ("no", "optional", "always", "mixed", "unknown"),
                "Choose no, optional, always, mixed or unknown.")
    page.choose(room("openness"), ("open", "closed", "unknown"), "Choose open, closed or unknown.")
    page.choose(room("status"), ("current", "legacy"), "Choose current or legacy.")
    page.choose(room("kind"), ("own", "published", "derived", "placeholder"),
                "Choose own, published, derived or placeholder.")
    for key in ("lo", "e_out", "hi"):
        low, high, words = LIMITS["own_e"]
        if key != "e_out":
            low, high, words = low / REACH, high * REACH, "Enter Wh per 1,000 output tokens, at most 1,000 times lower or higher than the central value."
        page.limit(room(key), low, high, words, "Energy")
    for key in ("smaller", "sparse"):
        page.choose(room(key), MODEL.col("model"), "Choose a model from the list, or leave the cell blank.")
    page.limit(room("ctx_tokens"), 0, 1000000000, "Enter the number of tokens, or leave it blank.", "Context window")
    # Three pages wide, so that the letters stay readable: the figures come first.
    page.finish(area="A%d:%s%d" % (MODEL.head, c["source"], MODEL.filled + PRINTED), landscape=True, wide=3, columns="A:A",
                titles="%d:%d" % (MODEL.head, MODEL.head), freeze="B%d" % first, table=MODEL.area(), header="Model Database")


def regions(book):
    heads = [("Region", 24), ("Carbon intensity, low (g CO2e/kWh)", 13), ("Carbon intensity, central (g CO2e/kWh)", 13),
             ("Carbon intensity, high (g CO2e/kWh)", 13), ("Off-site water EWIF, low (L/kWh)", 13),
             ("Off-site water EWIF, central (L/kWh)", 13), ("Off-site water EWIF, high (L/kWh)", 13),
             ("Year of the data", 9), ("Rank, 1 = cleanest grid", 11), ("Row check", 34), ("Source of the carbon intensity", 40),
             ("Source of the off-site water factor", 40), ("Notes", 46),
             ("Carbon intensity of a complete row", 13), ("EWIF of a complete row", 13)]
    page = Page(book, refs.REGIONS, [w for _, w in heads], "reference")
    page.heading("Region Factors", last="K", height=48, note=(
        "Carbon intensity: grams of CO2 equivalent emitted per kWh of electricity, yearly average of the grid. "
        "EWIF, the electricity water intensity factor: litres consumed at power stations per kWh. “Global average” stands "
        "in when the region is not known. Where no source is recorded for a water factor, the row says so. Your own regions: fill in "
        "the yellow rows from row %d to row %d. The lists and lookups read them. A printout ends with row %d." % (
            REGION.own, REGION.last, REGION.filled + PRINTED)))
    page.row(REGION.head, [h for h, _ in heads], "head")
    page.height(REGION.head, 62)
    c, first, last = REGION.columns, REGION.first, REGION.last
    number = {k: "General" for k in ("ci_lo", "ci", "ci_hi", "ewif_lo", "ewif", "ewif_hi", "rank")}
    number["rank"] = "0"
    # A row that is not finished must not become the cleanest grid.
    ci, ewif = _column(REGION, "ci_ok"), _column(REGION, "ewif_ok")

    def formula(key, r):
        if key == "check":
            return _check(REGION, r, [("ci_lo", "ci", "ci_hi", "own_ci", "the carbon intensity, from 0 to 5,000"),
                                      ("ewif_lo", "ewif", "ewif_hi", "own_ewif", "the off-site water, from 0 to 1,000")])
        if key in ("ci_ok", "ewif_ok"):
            return '=IF(%s%d="OK",%s%d,"")' % (c["check"], r, c[key[:-3]], r)
        # The order of web/js/levers.js: lowest carbon first, then lowest water. COUNTIF
        # would compare with the 15 digits of a text, so a row could be below itself.
        return '=IF({ok}{r}="OK",SUMPRODUCT(ISNUMBER({ci})*(({ci}<{a}{r})+({ci}={a}{r})*({ewif}<{b}{r})))+1,"")'.format(
            ok=c["check"], a=c["ci"], b=c["ewif"], r=r, ci=ci, ewif=ewif)

    for r in range(first, last + 1):
        row = REGION.rows[r - first] if r <= REGION.filled else None
        for key, column in c.items():
            if key in LOCKED:
                page.put("%s%d" % (column, r), formula(key, r), {"check": "data", "rank": "data_num"}.get(key, "working"), number.get(key))
            elif row:
                page.put("%s%d" % (column, r), row[key] or (refs.NO_SOURCE if key == "ewif_source" else DASH),
                         "data_name" if key == "region" else "data_num" if key in number else "data", number.get(key))
            else:
                page.put("%s%d" % (column, r), None, "optional_num" if key in number else "optional", number.get(key, KEPT.get(key)))
        if row:
            page.fit(r, [(row["source"], 40), (row["ewif_source"], 40), (row["notes"], 46)], size=10)
        else:
            page.height(r, OWN_ROW)
    page.merged("N4", "O4", "Working columns", "note")
    _show_checks(page, REGION)
    for key in ("ci_lo", "ci", "ci_hi"):
        page.limit("{0}{1}:{0}{2}".format(c[key], REGION.own, last), *LIMITS["own_ci"],
                   "Carbon intensity")
    for key in ("ewif_lo", "ewif", "ewif_hi"):
        page.limit("{0}{1}:{0}{2}".format(c[key], REGION.own, last), *LIMITS["own_ewif"],
                   "Off-site water")
    page.finish(area="A%d:M%d" % (REGION.head, REGION.filled + PRINTED), landscape=True, wide=2, tall=1, columns="A:A",
                titles="%d:%d" % (REGION.head, REGION.head), freeze="B%d" % first, table=REGION.area(), header="Region Factors")


def facilities(book):
    heads = [("Facility profile", 34), ("PUE, low", 10), ("PUE, central", 10), ("PUE, high", 10),
             ("On-site water WUE, low (L/kWh)", 13), ("On-site water WUE, central (L/kWh)", 13),
             ("On-site water WUE, high (L/kWh)", 13), ("Row check", 34), ("Source", 60), ("Notes", 44)]
    page = Page(book, refs.FACILITIES, [w for _, w in heads], "reference")
    page.heading("Facility Profiles", last="I", height=48, note=(
        "PUE, power usage effectiveness: all electricity the building uses, divided by the electricity that reaches the "
        "computers. 1 would mean no overhead. WUE, water usage effectiveness: litres evaporated at the data centre per kWh "
        "used by the computers. Your own facilities: fill in the yellow rows from row %d to row %d. The lists and lookups "
        "read them." % (FACILITY.own, FACILITY.last)))
    page.row(FACILITY.head, [h for h, _ in heads], "head")
    page.height(FACILITY.head, 48)
    c, first, last = FACILITY.columns, FACILITY.first, FACILITY.last
    number = {k: "0.00" for k in ("pue_lo", "pue", "pue_hi", "wue_lo", "wue", "wue_hi")}
    for r in range(first, last + 1):
        row = FACILITY.rows[r - first] if r <= FACILITY.filled else None
        for key, column in c.items():
            if key == "check":
                page.put("%s%d" % (column, r), _check(FACILITY, r, [
                    ("pue_lo", "pue", "pue_hi", "own_pue", "the PUE, from 1 to 10"),
                    ("wue_lo", "wue", "wue_hi", "own_wue", "the WUE, from 0 to 100")]), "data")
            elif row:
                page.put("%s%d" % (column, r), row[key] or DASH, "data_name" if key == "profile" else
                         "data_num" if key in number else "data", number.get(key))
            else:
                page.put("%s%d" % (column, r), None, "optional_num" if key in number else "optional", number.get(key))
        if row:
            page.fit(r, [(row["source"], 60), (row["notes"], 44), (row["profile"], 34)], size=10)
        else:
            page.height(r, OWN_ROW)
    _show_checks(page, FACILITY)
    for key in ("pue_lo", "pue", "pue_hi"):
        page.limit("{0}{1}:{0}{2}".format(c[key], FACILITY.own, last), *LIMITS["own_pue"], "PUE")
    for key in ("wue_lo", "wue", "wue_hi"):
        page.limit("{0}{1}:{0}{2}".format(c[key], FACILITY.own, last), *LIMITS["own_wue"],
                   "On-site water")
    page.finish(area="A1:J%d" % last, landscape=True, titles="%d:%d" % (FACILITY.head, FACILITY.head),
                freeze="B%d" % first, table=FACILITY.area())


NOTICE_TITLE = {
    "always_reasons": "The model always reasons", "outside_profile": "Output length not typical",
    "anchored": "Class placeholder", "over_context": "Larger than the context window"}


def grading(book):
    page = Page(book, refs.GRADING, [28, 9, 11, 11, 13, 13, 11, 11, 11, 11, 62], "reference")
    page.heading("Grading", last="K", height=62, note=(
        "The grade rates the central energy per request against the bands of its task class, in Wh per request. Only the "
        "upper edges of A and B in the Standard class rest on published figures, 0.24 Wh and 0.34 Wh per prompt. All other "
        "edges continue the same spacing, about three times from one letter to the next, and are a design choice. "
        "The default token counts are conventions, not measurements: enter your own counts where you have them."))
    page.merged("A4", "K4", "Task classes and upper band edges (Wh per request)", "section")
    page.row(TASK.head, ["Task class", "Code", "Input tokens, default", "Output tokens, default",
                         "Typical output, from", "Typical output, to", "A up to", "B up to", "C up to", "D up to",
                         "What it covers. Above the edge of D the grade is E."], "head")
    page.height(TASK.head, 46)
    for r, g in enumerate(TASK.rows, TASK.first):
        page.row(r, [g["name"], g["code"], g["tin"], g["tout"], g["out_min"],
                     refs.NO_LIMIT if g["out_max"] is None else g["out_max"], g["a"], g["b"], g["c"], g["d"], g["desc"]],
                 ["data_name", "data"] + ["data_num"] * 8 + ["data"], fmts=[None, None] + [WHOLE] * 4 + ["General"] * 4 + [None])
        page.fit(r, [(g["desc"], 62)], size=10)
    for letter, column in zip("ABCD", "GHIJ"):
        page.put("%s%d" % (column, TASK.head), "%s up to" % letter, "head_num")

    def block(table, title, heads):
        page.merged("A%d" % (table.head - 1), "K%d" % (table.head - 1), title, "section")
        for (key, span), label in zip(table.columns.items(), heads):
            a, b = span.split(":")[0], span.split(":")[-1]
            page.merged("%s%d" % (a, table.head), "%s%d" % (b, table.head), label, "head")
        widths = page.widths
        for r, row in enumerate(table.rows, table.first):
            texts = []
            for i, (key, span) in enumerate(table.columns.items()):
                a, b = span.split(":")[0], span.split(":")[-1]
                value = NOTICE_TITLE.get(row["id"], row["id"]) if key == "title" else row[key]
                page.merged("%s%d" % (a, r), "%s%d" % (b, r), value, "data_name" if i == 0 else "data")
                texts.append((value, sum(widths[ord(a) - 65:ord(b) - 64])))
            page.fit(r, texts, size=10)

    block(refs.GUIDANCE, "Guidance for each pair of grade and fit-for-purpose flag", ["Grade, flag", "Guidance"])
    block(refs.QUESTION, "Fit-for-purpose check: three questions, F0 when all pass, F1 when one fails, F2+ when two or three fail",
          ["Question", "In full", "Evidence to write down", "If the answer is no"])
    block(refs.NOTICE, "Notices shown beside a result. They never change it", ["Notice", "When it appears", "Text"])
    block(refs.DEPLOYMENT, "Deployment paths and where the operational carbon belongs in a greenhouse gas inventory",
          ["Deployment", "Scope"])
    end = refs.DEPLOYMENT.last + 1
    page.merged("A%d" % end, "K%d" % end, "Embodied carbon belongs in Scope 3 for every deployment.", "plain_note")
    page.finish(area="A1:K%d" % end, landscape=True, freeze="B%d" % TASK.first, breaks=(refs.QUESTION.head - 2,))
