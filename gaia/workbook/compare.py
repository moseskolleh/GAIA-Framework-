"""Scenario Compare: up to four options for one workload.

Option 1 starts from the Assessment. Options 2 to 4 start from option 1, so a
blank cell always means "the same", and only what differs has to be filled in.
Each option has three columns: low, central and high.
"""

import re

from .. import tables
from . import lines, refs
from .chain import CHAIN, LIMITS, on_assessment
from .layout import CHANGE, DASH, NUMBER, WHOLE, Page
from .reference import smaller_model
from .refs import FACILITY, MODEL, NOTICE, REGION, TASK, text

OPTIONS = (1, 2, 3, 4)
COLUMNS = {1: "BCD", 2: "EFG", 3: "HIJ", 4: "KLM"}
NOTE = "N"
WIDTHS = [36] + [10.5] * 12 + [44]

# ------------------------------------------------------------------ the rows
SHARED = {"task": 7, "tokens_in": 8, "tokens_out": 9, "requests": 10}
OWN = {"title": 14, "model": 15, "region": 16, "facility": 17, "cache": 18, "market_ci": 19,
       "o_task": 21, "o_tokens_in": 22, "o_tokens_out": 23, "o_requests": 24}
ROW = {}
_BLOCKS = [
    ("used", 26, ["status", "model_name", "evidence", "e_out", "region_name", "ci", "ewif", "facility_name", "pue", "wue",
                  "task_name", "t_in", "t_out", "c_share", "req", "market"]),
    ("results", None, ["energy", "carbon", "carbon_market", "water", "sci", "e_month", "c_month", "m_month", "embodied", "w_month", "grade"]),
    ("change", None, ["d_energy", "d_carbon", "d_water", "d_e_month", "d_c_month", "d_w_month", "overlap"]),
    ("notes", None, ["note_1", "note_2", "note_3", "note_4"]),
    ("working", None, ["on", "pos_model", "pos_region", "pos_facility", "pos_task", "tier", "kind", "openness", "reasoning",
                       "ctx", "adder", "same_model", "comparable", "open_region", "open_water", "same_place", "same_water", "moved"]),
]
_r = 26
for _name, _, _keys in _BLOCKS:
    ROW[_name] = _r
    _r += 2
    for _key in _keys:
        ROW[_key] = _r
        _r += 1
    _r += 1
END = ROW["working"] - 2


def cell(option, key, side=""):
    """The address of a value of an option. Single values stand in the first column."""
    three = key in THREE
    column = COLUMNS[option][{"": 1 if three else 0, "low": 0, "high": 2}[side]]
    return "$%s$%d" % (column, ROW[key] if key in ROW else OWN[key])


THREE = {"e_out", "energy", "carbon", "carbon_market", "water", "sci", "e_month", "c_month", "m_month", "embodied",
         "w_month", "grade"}
NAME = re.compile(r"\{([a-z0-9_:]+)(?:\.(low|high))?\}")


def fill(template, option):
    """{name} is a cell of this option, {1:name} of option 1, {a:name} a step of
    the Assessment, {s:name} the shared workload, {k:name} a constant."""
    def one(m):
        name, side = m.group(1), m.group(2) or ""
        head, _, rest = name.partition(":")
        if rest:
            return {"1": lambda: cell(1, rest, side), "k": lambda: refs.constant(rest),
                    "a": lambda: CHAIN.cell(rest + ("." + side if side else "")),
                    "s": lambda: "$B$%d" % SHARED[rest], "u": lambda: "$E$%d" % SHARED[rest]}[head]()
        return cell(option, name, side)
    return NAME.sub(one, template)


# ------------------------------------------------------------- the formulas
def templates(option):
    look = lines.look
    m, r, f = MODEL, REGION, FACILITY
    first = option == 1
    a = lambda key, side="": "{a:%s%s}" % (key, "." + side if side else "")
    one = lambda key, side="": "{1:%s%s}" % (key, "." + side if side else "")

    def pick(own, pos, table, key, step, ours, side=""):
        start = a(step, side) if first else one(ours, side)
        return 'IF({%s}="",%s,%s)' % (own, start, look(table, key, pos))

    own_energy = on_assessment("own_e")
    model_start = ('IF(%s="",TRIM(%s),TRIM(%s)&" (own value)")' % (own_energy, on_assessment("model"), on_assessment("model"))) if first else one("model_name")
    place = lambda own, step: ('IF(%s="",TRIM(%s),"Own value")' % (own, on_assessment(step)))
    region_start = place("%s&%s" % (on_assessment("own_ci"), on_assessment("own_ewif")), "region") if first else one("region_name")
    facility_start = place("%s&%s" % (on_assessment("own_pue"), on_assessment("own_wue")), "facility") if first else one("facility_name")
    typed = lambda cell_, otherwise: "IF(ISERROR(%s),%s,%s)" % (cell_, text(DASH), otherwise)
    out = {
        "moved": "IF(%s,0,1)" % refs.in_place([("{%s}" % k, "$A$%d" % row, "$%s$%d" % (COLUMNS[option][0], min(OWN.values()) - 1)) for k, row in OWN.items()]),
        "on": "1" if first else "IF({moved}=1,1,IF(COUNTA(%s)>0,1,0))" % ",".join("{%s}" % k for k in OWN),
        "pos_model": lines.POSITIONS["pos_model"], "pos_region": lines.POSITIONS["pos_region"],
        "pos_facility": lines.POSITIONS["pos_facility"],
        "pos_task": refs.locate("{task_name}", TASK.col("name"), TASK.col("code")),
        "task_name": typed("{o_task}", 'IF({o_task}="",{u:task},{o_task})'),
        "status": status(option),
        "model_name": 'IF({model}="",%s,TRIM({model}))' % model_start,
        "region_name": 'IF({region}="",%s,TRIM({region}))' % region_start,
        "facility_name": 'IF({facility}="",%s,TRIM({facility}))' % facility_start,
        "tier": pick("model", "pos_model", m, "tier", "tier", "tier"),
        "kind": pick("model", "pos_model", m, "kind", "kind", "kind"),
        "openness": 'IF({model}="",%s,%s)' % (m.at("openness", a("pos_model")) if first else one("openness"), look(m, "openness", "pos_model")),
        "reasoning": pick("model", "pos_model", m, "reasoning", "reasoning", "reasoning"),
        "ctx": pick("model", "pos_model", m, "ctx_tokens", "ctx", "ctx"),
        "adder": a("adder"),
        "evidence": '{tier}&", "&%s' % kind_words("{kind}"),
        "ci": pick("region", "pos_region", r, "ci", "ci", "ci"), "ewif": pick("region", "pos_region", r, "ewif", "ewif", "ewif"),
        "pue": pick("facility", "pos_facility", f, "pue", "pue", "pue"), "wue": pick("facility", "pos_facility", f, "wue", "wue", "wue"),
        "c_share": 'IF({cache}="",%s,{cache})' % (a("cache") if first else one("c_share")),
        "t_in": 'IF({o_tokens_in}="",{u:tokens_in},{o_tokens_in})',
        "t_out": 'IF({o_tokens_out}="",{u:tokens_out},{o_tokens_out})',
        "req": 'IF({o_requests}="",{u:requests},{o_requests})',
        # Contracts differ between providers, so a factor is never taken over
        # from another option.
        "market": 'IF({market_ci}="",%s,{market_ci})' % (a("market_ci") if first else text(DASH)),
        "same_model": "1" if first else "IF({model_name}={1:model_name},1,0)",
        "comparable": "1" if first else "IF(OR({same_model}=1,{kind}={1:kind}),1,0)",
        # A saving in carbon or water has no size while one of the two grids is
        # not known. Energy does not depend on the grid.
        "open_region": 'IF({region}="",%s,IF(TRIM({region})=%s,1,0))' % (a("region_open") if first else one("open_region"), text(tables.DEFAULTS["region"])),
        "open_water": 'IF({region}="",%s,IF(TRIM({region})=%s,1,0))' % (a("water_open") if first else one("open_water"), text(tables.DEFAULTS["region"])),
        "same_water": "1" if first else "IF({open_water}={1:open_water},1,0)",
        "same_place": "1" if first else "IF({open_region}={1:open_region},1,0)",
    }
    for side, column in (("low", "lo"), ("", "e_out"), ("high", "hi")):
        dot = "." + side if side else ""
        out["e_out" + dot] = pick("model", "pos_model", m, column, "e_out", "e_out", side)
        it = "{e_out%s}*({t_out}+{t_in}*(1-{c_share})/{k:k_in})/1000" % dot
        e = "{energy%s}" % dot
        out["energy" + dot] = "%s*{pue}" % it
        out["carbon" + dot] = e + "*{ci}/1000"
        out["carbon_market" + dot] = 'IF(ISNUMBER({market}),%s*{market}/1000,"–")' % e
        out["water" + dot] = "%s/{pue}*{wue}+%s*{ewif}" % (e, e)
        out["sci" + dot] = "{carbon%s}*(1+{adder})" % dot
        month = "{req}/1000"
        for key, per in (("e_month", "energy"), ("c_month", "carbon"), ("w_month", "water")):
            out[key + dot] = "{%s%s}*%s" % (per, dot, month)
        out["m_month" + dot] = 'IF(ISNUMBER({market}),{carbon_market%s}*%s,"–")' % (dot, month)
        out["embodied" + dot] = "{c_month%s}*{adder}" % dot
        out["grade" + dot] = lines.grade(e)
    if not first:
        for key in ("energy", "carbon", "water", "e_month", "c_month", "w_month"):
            known = {"energy": "", "e_month": "", "water": "*{same_water}", "w_month": "*{same_water}"}.get(key, "*{same_place}")
            out["d_" + key] = refs.change_shown("{%s}" % key, "{1:%s}" % key, "{comparable}%s=1" % known)
        out["overlap"] = ('IF({same_model}=1,"Same model, so its uncertainty cancels out",IF(AND({energy.low}<={1:energy.high},'
                          '{1:energy.low}<={energy.high}),"Yes: the evidence does not settle which uses less","No"))')
    return out


def sentence(key, blank):
    """The limits of a number in words. A blank cell means something else here
    than on the Assessment."""
    return LIMITS[key][2].replace(" Blank means the default of the class.", "").replace(", or leave it blank.", ".") + blank


def kind_words(cell_):
    return ('IF({0}="placeholder","class placeholder",IF({0}="derived","derived from active parameters",'
            'IF({0}="published","published figure","own figure")))').format(cell_)


def status(option):
    """OK, Not used, or the first problem of an option in words."""
    a, _, b = COLUMNS[option]
    # From the header to the locked row below, as inventory.col.
    area = lambda x, rows, y: "$%s$%d:$%s$%d" % (x, min(rows.values()) - 1, y, max(rows.values()) + 1)
    tests = [("{a:ok}=0", '"Correct the Assessment first: "&{a:first_problem}'),
             ("NOT(%s)" % refs.in_place([("$B$%d" % r, "$A$%d" % r, "$B$%d" % (min(SHARED.values()) - 1)) for r in SHARED.values()]),
              text("Cells of the shared workload " + refs.CUT_HERE)),
             (refs.holds_error(area("B", SHARED, "D")), text("A cell of the shared workload " + refs.ERROR_HERE)),
             ("%s=0" % refs.locate("{u:task}", TASK.col("name"), TASK.col("code")), text("The shared task class is not in the list. Choose one from the list."))]
    for key, message in (("tokens_in", "Check the shared input tokens: a number, 0 or more."), ("tokens_out", "Check the shared output tokens: a number, 1 or more."),
                         ("requests", "Check the shared requests per month: a number, 0 or more.")):
        tests.append(('AND({s:%s}<>"",NOT(%s))' % (key, refs.is_number("{s:%s}" % key, *LIMITS[key][:2])), text(message)))
    if option > 1:
        tests.append(('{1:status}<>"OK"', text("Correct option 1 first.")))
    tests += [("{moved}=1", text("Cells of this option " + refs.CUT_HERE)),
              (refs.holds_error(area(a, OWN, b)), text("A cell of this option " + refs.ERROR_HERE)),
              ('AND({model}<>"",{pos_model}=0)', lines.missing("model", "", "is not in the Model Database. Choose one from the list.")),
              ('AND({model}<>"",%s<>"OK")' % 'IF({pos_model}=0,"",%s)' % lines.look(MODEL, "check", "pos_model"),
               text(lines.UNFINISHED % ("model", refs.MODELS))),
              ('AND({region}<>"",{pos_region}=0)', lines.missing("region", "", "is not in the region table. Choose one from the list.")),
              ('AND({region}<>"",%s<>"OK")' % 'IF({pos_region}=0,"",%s)' % lines.look(REGION, "check", "pos_region"),
               text(lines.UNFINISHED % ("region", refs.REGIONS))),
              ('AND({facility}<>"",{pos_facility}=0)', lines.missing("facility", "", "is not a facility profile. Choose one from the list.")),
              ('AND({facility}<>"",%s<>"OK")' % 'IF({pos_facility}=0,"",%s)' % lines.look(FACILITY, "check", "pos_facility"),
               text(lines.UNFINISHED % ("facility", refs.FACILITIES))),
              lines.number("cache"), lines.number("market_ci"),
              ('AND({o_task}<>"",{pos_task}=0)', text("The task class of this option is not in the list. Choose one from the list."))]
    for key in ("tokens_in", "tokens_out", "requests"):
        tests.append(lines.number("o_" + key, message=sentence(key, "")))
    out = '"OK"'
    for test, message in reversed(tests):
        out = "IF(%s,%s,%s)" % (test, message, out)
    return out if option == 1 else 'IF({on}=0,"Not used",%s)' % out


SAME_PLACEHOLDER = "Both models rest on the same class placeholder, so GAIA cannot tell them apart."
TWO_PLACEHOLDERS = ("Both figures are class placeholders. This is the gap between two placeholders, not a measured difference "
                    "between these models.")
OTHER_EVIDENCE = "The two figures rest on different evidence. Read the direction, not the size."
HOST = ("The new model has open weights, so someone has to host it. An idle or inefficient server can cost more energy than "
        "the switch saves.")


def notes(option):
    """Everything a reader has to know before comparing this option."""
    parts = []
    say = lambda test, words: parts.append('IF(%s,%s,"")' % (test, words if words.startswith("Grading!") else text(words + " ")))
    if option > 1:
        say("AND({same_model}=0,{kind}<>{1:kind})", OTHER_EVIDENCE)
        say('AND({same_model}=0,{kind}="placeholder",{1:kind}="placeholder",{e_out}<>{1:e_out})', TWO_PLACEHOLDERS)
        say('AND({same_model}=0,{kind}="placeholder",{1:kind}="placeholder",{e_out}={1:e_out})', SAME_PLACEHOLDER)
        say('AND({same_model}=0,{openness}="open",{1:openness}<>"open")', HOST)
        say("AND({same_place}=0,{same_water}=0)", "One of the two regions is not known, so the size of the change in carbon and water is not known either.")
        say("AND({same_place}=0,{same_water}=1)", "One of the two grids is not known, so the size of the change in carbon is not known either.")
        say("AND({same_place}=1,{same_water}=0)", "One of the two off-site water factors is not known, so the size of the change in water is not known either.")
        say("OR(%s)" % ",".join("AND({1:%s}=0,{%s}>0)" % (x, x) for x in ("carbon", "water", "e_month")),
            "Option 1 has the value 0 where this option has more. From 0 there is no change in percent, so it says “higher”.")
        say("{pos_task}<>{1:pos_task}", "The task class differs, so the grades use different bands.")
        say("OR({t_in}<>{1:t_in},{t_out}<>{1:t_out})", "The token counts differ, so one request is not the same amount of work.")
        say("{req}<>{1:req}", "The number of requests differs. The totals compare different amounts of work.")
    for key, test in lines.notices().items():
        if key == "anchored":
            continue
        before = "" if option == 1 else ",NOT(%s)" % re.sub(r"\{(?!k:)", "{1:", test)
        say("AND(%s%s)" % (test, before), NOTICE.cell("text", key) + '&" "')
    if option == 1:
        say('{kind}="placeholder"', "The energy figure is a class placeholder. No published figure stands behind it.")
    return "&".join(parts)


# --------------------------------------------------------------------- write
def seeds():
    """What the sheet opens with: one lever at a time, then two together."""
    pool = [x for x in tables.models() if x["status"] == "current" and not tables.is_custom(x)]
    base = next(x for x in pool if x["model"] == tables.DEFAULTS["model"])
    small = smaller_model(base, pool)["model"]
    clean = min(tables.regions(), key=lambda x: (x["ci"], x["ewif"]))["region"]
    return {1: {"title": "As on the Assessment"}, 2: {"title": "Smaller model", "model": small},
            3: {"title": "Cleaner grid", "region": clean}, 4: {"title": "Both", "model": small, "region": clean}}


LABELS = [
    ("status", "Status", "status", None, "OK, or what to correct"),
    ("model_name", "Model", "result_text", None, ""),
    ("evidence", "Evidence", "result_text", None, "Evidence tier and kind of figure"),
    ("e_out", "Energy per 1,000 output tokens", "result", NUMBER, "Wh, IT energy"),
    ("region_name", "Region", "result_text", None, ""),
    ("ci", "Grid carbon intensity, CI", "result", NUMBER, "g CO2e/kWh"),
    ("ewif", "Off-site water, EWIF", "result", "0.00", "L per kWh, at the power stations"),
    ("facility_name", "Data centre", "result_text", None, ""),
    ("pue", "Overhead of the building, PUE", "result", "0.00", "ratio"),
    ("wue", "On-site water, WUE", "result", "0.00", "L per kWh, at the data centre"),
    ("task_name", "Task class", "result_text", None, ""),
    ("t_in", "Input tokens per request", "result", WHOLE, "tokens"),
    ("t_out", "Output tokens per request", "result", WHOLE, "tokens"),
    ("c_share", "Cached share of the input", "result", "0.0%", ""),
    ("req", "Requests per month", "result", WHOLE, "requests"),
    ("market", "Market-based factor", "result", NUMBER, "g CO2e/kWh"),
]
RESULTS = [
    ("energy", "Energy per request", "Wh", True), ("carbon", "Carbon per request, location-based", "g CO2e", True),
    ("carbon_market", "Carbon per request, market-based", "g CO2e. “–”: no factor given", False),
    ("water", "Water per request", "mL", True), ("sci", "Carbon with embodied, per request (SCI)", "g CO2e", False),
    ("e_month", "Energy per month", "kWh", False), ("c_month", "Carbon per month, location-based", "kg CO2e", False),
    ("m_month", "Carbon per month, market-based", "kg CO2e", False),
    ("embodied", "Embodied carbon per month", "kg CO2e, a share of location-based carbon, so it falls on a clean grid", False),
    ("w_month", "Water per month", "L", False),
]
CHANGES = [
    ("d_energy", "Energy per request"), ("d_carbon", "Carbon per request, location-based"), ("d_water", "Water per request"),
    ("d_e_month", "Energy per month"), ("d_c_month", "Carbon per month, location-based"), ("d_w_month", "Water per month")]


def write(book):
    page = Page(book, refs.COMPARE, WIDTHS, "work")
    page.heading("Scenario Compare: up to four options, one workload", back=False, last=NOTE, height=32, note=(
        "Option 1 starts from the Assessment. Options 2 to 4 start from option 1: fill in only what differs. An option without "
        "any entry is not used. Compare energy and carbon per request first, then the totals per month."))
    page.link("B2", "Back to Start Here", refs.START)
    page.link("F2", "Go to the Assessment", refs.ASSESSMENT)
    _shared(page)
    _options(page)
    _used(page)
    _results(page)
    _changes(page)
    _notes(page)
    _working(page)
    page.finish(area="A1:%s%d" % (NOTE, END), landscape=True, freeze="B5", breaks=(ROW["used"] - 1, ROW["results"] - 1))


def _section(page, r, title):
    page.merged("A%d" % r, "%s%d" % (NOTE, r), title, "section")
    page.height(r, 20)


def _shared(page):
    _section(page, 5, "1. One workload for all options")
    page.put("A6", "Shared workload", "head")
    page.merged("B6", "D6", "Another value (optional)", "head")
    page.merged("E6", "G6", "In use", "head_num")
    page.merged("H6", NOTE + "6", "Note", "head")
    rows = [("task", "Task class", "optional", None, "Blank: as on the Assessment. It sets the grade bands."),
            ("tokens_in", "Input tokens per request", "optional_num", WHOLE, "Blank: as on the Assessment."),
            ("tokens_out", "Output tokens per request", "optional_num", WHOLE, "Blank: as on the Assessment."),
            ("requests", "Requests per month", "optional_num", WHOLE, "Blank: as on the Assessment.")]
    for key, label, kind, fmt, note in rows:
        r = SHARED[key]
        page.put("A%d" % r, label, "label")
        page.merged("B%d" % r, "D%d" % r, None, kind, fmt)
        start = "IF(ISERROR({0}),{1},{0})".format(on_assessment("task"), text(DASH)) if key == "task" else CHAIN.cell(key)
        page.merged("E%d" % r, "G%d" % r, '=IF(ISERROR($B${0}),{2},IF($B${0}="",{1},$B${0}))'.format(r, start, text(DASH)), "result", fmt)
        page.merged("H%d" % r, "%s%d" % (NOTE, r), note, "note")
        if key != "task":
            page.limit("B%d" % r, *LIMITS[key][:2], sentence(key, " Blank means as on the Assessment."), label)
    page.choose("B%d" % SHARED["task"], TASK.col("name"), "Choose Light, Standard, Heavy or Reasoning/agentic.", "Task class")


def _title(o):
    return '="Option {0}"&IF(ISERROR({1}),"",IF({1}="","",": "&{1}))'.format(o, cell(o, "title"))


def _head(page, r, first, note):
    page.put("A%d" % r, first, "head")
    for o in OPTIONS:
        a, _, b = COLUMNS[o]
        page.merged("%s%d" % (a, r), "%s%d" % (b, r), _title(o), "head_mid")
    page.put("%s%d" % (NOTE, r), note, "head")
    page.height(r, 30)


def _options(page):
    _section(page, 12, "2. The options")
    page.put("A13", "What you choose", "head")
    for o in OPTIONS:
        page.merged("%s13" % COLUMNS[o][0], "%s13" % COLUMNS[o][2], "Option %d" % o, "head_mid")
    page.put(NOTE + "13", "Blank means", "head")
    rows = [("title", "Name of the option", refs.AS_TYPED, "Only a label."),
            ("model", "Model", None, "Option 1: the energy figure of the Assessment. Others: as option 1."),
            ("region", "Region", None, "Option 1: the grid values of the Assessment. Others: as option 1."),
            ("facility", "Data centre", None, "Option 1: PUE and WUE of the Assessment. Others: as option 1."),
            ("cache", "Cached share of the input", "0.0%", "Option 1: as on the Assessment. Others: as option 1."),
            ("market_ci", "Market-based factor (g CO2e/kWh)", "General", "Option 1: as on the Assessment. Others: not provided, because contracts differ."),
            ("o_task", "Task class", None, "The shared task class."),
            ("o_tokens_in", "Input tokens per request", WHOLE, "The shared value."),
            ("o_tokens_out", "Output tokens per request", WHOLE, "The shared value."),
            ("o_requests", "Requests per month", WHOLE, "The shared value.")]
    page.merged("A20", NOTE + "20", "Optional: only when the workload of an option differs from the shared one", "head")
    start = seeds()
    for key, label, fmt, note in rows:
        r = OWN[key]
        page.put("A%d" % r, label, "label")
        page.put("%s%d" % (NOTE, r), note, "note")
        page.fit(r, [(note, WIDTHS[-1])], least=18, size=10)
        for o in OPTIONS:
            a, _, b = COLUMNS[o]
            kind = ("input" if key in ("model", "region", "facility") else "optional") + ("_num" if fmt and key != "title" else "")
            page.merged("%s%d" % (a, r), "%s%d" % (b, r), start[o].get(key), kind, fmt)
            ref = "%s%d" % (a, r)
            if key == "model":
                page.choose(ref, MODEL.col("model"), "Choose a model from the list, or leave the cell blank.", "Model")
            elif key == "region":
                page.choose(ref, REGION.col("region"), "Choose a region from the list, or leave the cell blank.", "Region")
            elif key == "facility":
                page.choose(ref, FACILITY.col("profile"), "Choose a facility profile, or leave the cell blank.", "Data centre")
            elif key == "o_task":
                page.choose(ref, TASK.col("name"), "Choose a task class from the list, or leave the cell blank.", "Task class")
            elif key != "title":
                what = key.replace("o_", "")
                blank = " Blank means the shared value." if what != key else (
                    " Blank means as on the Assessment." if o == 1 else " Blank means not provided." if key == "market_ci" else " Blank means as option 1.")
                page.limit(ref, *LIMITS[what][:2], sentence(what, blank), label[:32])


def _put(page, option, key, kind, fmt, made, plain=False):
    """One value of an option, blank while the option is not used or not valid."""
    a, mid, b = COLUMNS[option]
    r = ROW[key]
    hide = lambda value: "=" + fill(value if plain else 'IF({status}="OK",%s,IF({status}="Not used","",%s))' % (value, text(DASH)), option)
    if key in THREE:
        for column, side in ((a, ".low"), (mid, ""), (b, ".high")):
            page.put("%s%d" % (column, r), hide(made[key + side]), kind + ("_strong" if kind == "result" and not side else ""), fmt)
    else:
        page.merged("%s%d" % (a, r), "%s%d" % (b, r), hide(made[key]) if key in made else None, kind, fmt)


def _used(page):
    r = ROW["used"]
    _section(page, r, "3. What is compared: the values in use")
    _head(page, r + 1, "Low, central and high where there are three values", "Unit")
    made = {o: templates(o) for o in OPTIONS}
    for key, label, kind, fmt, note in LABELS:
        page.put("A%d" % ROW[key], label, "label")
        page.put("%s%d" % (NOTE, ROW[key]), note, "note")
        for o in OPTIONS:
            _put(page, o, key, kind, fmt, made[o], plain=key in ("status", "task_name"))
        page.height(ROW[key], 32 if key in ("model_name", "evidence", "facility_name") else 17)
    page.height(ROW["status"], 60)
    for o in OPTIONS:
        ref = cell(o, "status")
        page.alert("%s%d:%s%d" % (COLUMNS[o][0], ROW["status"], COLUMNS[o][2], ROW["status"]), 'AND(%s<>"OK",%s<>"Not used")' % (ref, ref))
    page.digits("B%d:M%d" % (ROW["e_out"], ROW["e_out"]))
    page.digits("B%d:M%d" % (ROW["ci"], ROW["ci"]))
    page.digits("B%d:M%d" % (ROW["market"], ROW["market"]))


def _results(page):
    r = ROW["results"]
    _section(page, r, "4. Results")
    _head(page, r + 1, "Low, central and high", "Unit")
    made = {o: templates(o) for o in OPTIONS}
    for key, label, note, strong in RESULTS:
        page.put("A%d" % ROW[key], label, "label_strong" if strong else "label")
        page.put("%s%d" % (NOTE, ROW[key]), note, "note")
        page.fit(ROW[key], [(note, WIDTHS[-1]), (label, WIDTHS[0])], least=17, size=11)
        for o in OPTIONS:
            _put(page, o, key, "result", NUMBER, made[o])
    page.digits("B%d:M%d" % (ROW["energy"], ROW["w_month"]))
    r = ROW["grade"]
    page.put("A%d" % r, "Energy grade", "label_strong")
    for o in OPTIONS:
        _put(page, o, "grade", "grade", None, made[o])
    page.put("%s%d" % (NOTE, r), '="Fit-for-purpose flag of the use case: "&%s' % refs.guarded("%s=1" % CHAIN.cell("ok"), CHAIN.cell("flag"))[1:], "note")
    page.height(r, 24)
    page.grades("B%d:M%d" % (r, r))


def _changes(page):
    r = ROW["change"]
    _section(page, r, "5. Difference to option 1, central values")
    _head(page, r + 1, "Lower is better", "Note")
    made = {o: templates(o) for o in OPTIONS}
    words = {"d_energy": "“lower” or “higher” without a number: the size of the difference is not known. The notes below say why.",
             "d_e_month": "The same as per request while all options have the same number of requests."}
    for key, label in CHANGES + [("overlap", "Do the ranges of energy per request overlap?")]:
        page.put("A%d" % ROW[key], label, "label")
        page.put("%s%d" % (NOTE, ROW[key]), words.get(key), "note")
        page.fit(ROW[key], [(words.get(key, ""), WIDTHS[-1]), (label, WIDTHS[0])], least=17, size=10)
        for o in OPTIONS:
            if o == 1:
                page.merged("B%d" % ROW[key], "D%d" % ROW[key], DASH, "result")
            else:
                _put(page, o, key, "result", CHANGE, made[o])
    for o in OPTIONS[1:]:
        page.ws[cell(o, "overlap").replace("$", "")].alignment = page.ws["A%d" % ROW["overlap"]].alignment.copy(horizontal="right", indent=1)
    page.height(ROW["overlap"], 46)


def _notes(page):
    r = ROW["notes"]
    _section(page, r, "6. Before you compare")
    page.put("A%d" % (r + 1), "Option", "head")
    page.merged("B%d" % (r + 1), "%s%d" % (NOTE, r + 1), "Note", "head")
    for o in OPTIONS:
        line = ROW["note_%d" % o]
        page.put("A%d" % line, _title(o), "label")
        body = 'IF({status}="OK",IF(LEN(TRIM(%s))=0,"Nothing to note.",TRIM(%s)),IF({status}="Not used","",{status}))' % (notes(o), notes(o))
        page.merged("B%d" % line, "%s%d" % (NOTE, line), "=" + fill(body, o), "result_text")
        page.height(line, 46)


def _working(page):
    r = ROW["working"]
    _section(page, r, "Working rows. Nothing to fill in here")
    page.put("A%d" % (r + 1), "Step", "working")
    names = {"on": "Option is used (1 = yes)", "pos_model": "Row of the model", "pos_region": "Row of the region",
             "pos_facility": "Row of the facility", "pos_task": "Row of the task class", "tier": "Evidence tier", "kind": "Kind of figure",
             "openness": "Weights", "reasoning": "Reasoning", "ctx": "Context window", "adder": "Embodied share",
             "same_model": "Same model as option 1", "comparable": "The energy figures can be compared",
             "open_region": "Carbon intensity is not known", "open_water": "Off-site water is not known",
             "same_place": "Both carbon intensities known, or neither", "same_water": "Both water factors known, or neither",
             "moved": "Cells cut or dragged (1 = yes)"}
    for o in OPTIONS:
        made = templates(o)
        for key, label in names.items():
            page.put("A%d" % ROW[key], label, "working")
            page.ws["A%d" % ROW[key]].alignment = page.ws["A%d" % ROW["on"]].alignment.copy(horizontal="left")
            _put(page, o, key, "working", "General", made, plain=key in ("on", "pos_model", "pos_region", "pos_facility", "pos_task", "moved"))
