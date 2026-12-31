"""The Assessment sheet: one use case in full.

Inputs on top, results below. The sheet holds no arithmetic: it shows the steps
of the Engine sheet. Results appear only while the status line starts with OK.
"""

from .. import tables
from . import lines, refs
from .chain import CHAIN, INPUT_AREA, INPUT_ROWS, LIMITS, OWN_TIER, in_place, on_assessment
from .enginesheet import SIGNED
from .layout import CHANCE, NUMBER, WHOLE, Page
from .refs import DEPLOYMENT, FACILITY, MODEL, QUESTION, REGION, TASK, figures, percent, text

WIDTHS = [38, 17, 17, 17, 17, 56]
STATUS = "$A$6"
RESULT_ROWS = {}                    # key -> row, filled below and read by the tests


def ok(value, otherwise=text("–")):
    return '=IF(LEFT(%s,2)="OK",%s,%s)' % (STATUS, value, otherwise)


def _without_factor(yes, no):
    """A note about the market-based factor, blank while its cell holds an error value."""
    return '=IF(ISERROR({x}),"",IF({x}="",{yes},{no}))'.format(x=on_assessment("market_ci"), yes=text(yes), no=text(no))


def _rows():
    """Every result row: (key, label, unit, note, format). None starts a section."""
    c = CHAIN.cell
    unknown_place = ('IF(%s=1,"The region is not known, so the real value can lie further away. See part 9.",'
                     '"The bounds cover the energy figure of the model only.")') % c("region_open")
    return [
        ("main", "5. Results", [
            ("energy_wh", "Energy per request", "Wh", "Electricity of the servers and of the building.", "strong"),
            ("energy_month_kwh", "Energy per month", "kWh", "", ""),
            ("carbon_kg", "Operational carbon, location-based", "kg CO2e per month", "=" + unknown_place, "strong"),
            ("carbon_range_kg", "Same energy on the cleanest and the dirtiest grid", "kg CO2e per month",
             '=IF({o}=1,"The region is not known. Low is {a}, high is {b}.","Shown while the region is {g}.")'.format(
                 o=c("region_open"), a='"&%s&"' % c("clean_region"), b='"&%s&"' % c("dirty_region"),
                 g=tables.DEFAULTS["region"]), "in"),
            ("carbon_market_kg", "Operational carbon, market-based", "kg CO2e per month",
             _without_factor("Not provided. GAIA does not guess it from the grid.", "From your factor. Report it beside the location-based value."), ""),
            ("embodied_kg", "Embodied carbon", "kg CO2e per month",
             "A share of location-based carbon, so it falls on a clean grid although the hardware is the same.", ""),
            ("carbon_total_kg", "Total carbon, location-based and embodied", "kg CO2e per month", "Training is not part of any result.", ""),
            ("water_l", "Water, total", "L per month", '=IF(%s=1,"The region is not known, so the off-site part can lie further away.",'
             '"The bounds cover the energy figure of the model only.")' % c("water_open"), "strong"),
            ("water_on_site_l", "of which on site (WUE)", "L per month", "Evaporated at the data centre.", "in"),
            ("water_off_site_l", "of which off site (EWIF)", "L per month", "Consumed at the power stations.", "in"),
            ("sci_g_per_request", "Software Carbon Intensity (SCI)", "g CO2e per request",
             "ISO/IEC 21031: location-based and embodied carbon for one request.", ""),
        ]),
    ]


UNITS = [("request", "Per request", None), ("million_output_tokens", "Per 1 million output tokens", "per_million"),
         ("user_month", "Per user and month", "per_user"), ("outcome", "Per finished outcome", "per_outcome")]
QUANTITIES = [("energy", "Energy", "energy_wh", "Wh"), ("carbon", "Carbon, location-based", "carbon_g_per_request", "g CO2e"),
              ("carbon_market", "Carbon, market-based", "carbon_market_g_per_request", "g CO2e"),
              ("sci", "Carbon with embodied (SCI)", "sci_g_per_request", "g CO2e"),
              ("water", "Water", "water_ml_per_request", "mL")]


def _place():
    """Fixes the row of every result before anything is written."""
    r = 38
    RESULT_ROWS["results"] = r
    r += 3
    for row in _rows()[0][2]:
        RESULT_ROWS[row[0]] = r
        r += 1
    RESULT_ROWS["units"] = r + 1
    r += 3
    for unit, _, _ in UNITS:
        RESULT_ROWS["unit_" + unit] = r
        r += 1
        for quantity, _, _, _ in QUANTITIES:
            RESULT_ROWS["%s_%s" % (unit, quantity)] = r
            r += 1
    RESULT_ROWS["judgement"] = r + 1
    r += 2
    for key in ("grade", "grade_bounds", "flag", "guidance", "notice_1", "notice_2", "notice_3", "notice_4"):
        RESULT_ROWS[key] = r
        r += 1
    RESULT_ROWS["everyday"] = r + 1
    r += 2
    for key in ("eq_led_hours", "eq_ev_km", "eq_phone_charges", "eq_petrol_km", "eq_water"):
        RESULT_ROWS[key] = r
        r += 1
    RESULT_ROWS["preview"] = r + 1
    r += 4
    for key in ("p_energy", "p_carbon", "p_carbon_total", "p_water"):
        RESULT_ROWS[key] = r
        r += 1
    r += 1
    for letter in "ABCDE":
        RESULT_ROWS["odds_" + letter] = r
        r += 1
    RESULT_ROWS["end"] = r


_place()


def at(key, column="C"):
    """The address of a result, for other sheets and for the tests."""
    return "%s!$%s$%d" % (refs.ASSESSMENT, column, RESULT_ROWS[key])


# ---------------------------------------------------------------------- write
def write(book):
    page = Page(book, refs.ASSESSMENT, WIDTHS, "work")
    page.heading("Assessment: one use case", last="F", height=34, note=(
        "Fill in the yellow cells. Pale cells are optional: blank means the value named beside them. The totals and the Report read the "
        "sheet Inventory: enter every use case there, this one too, one row each. A copy of this sheet does not calculate."))
    page.link("D2", "Go to the Inventory", refs.INVENTORY)
    page.link("F2", "Go to the results", refs.ASSESSMENT, "A%d" % RESULT_ROWS["results"])
    own = '&"|"&'.join("$B$%d" % INPUT_ROWS[k] for k in SIGNED)
    page.merged("A5", "F5", ok(CHAIN.cell("headline"), text("No result yet. The line below says what to correct.")), "headline")
    page.height(5, 40)
    page.merged("A6", "F6", (
        '=IF(NOT({placed}),{cut},IF({error},{words},IF({own}<>{signed},"This sheet is a copy, and a copy does not calculate. Use the sheet Inventory for more use cases.",'
        'IF({n}>0,"Check this input. "&{first},"OK. All inputs can be used."&IF({notices}>0," See the notices beside the grade.","")))))').format(
        placed=in_place(), cut=text("Check this input. Input cells: some " + refs.CUT_HERE),
        error=refs.holds_error(INPUT_AREA), words=text("Check this input. Input cells: one of them " + refs.ERROR_HERE),
        own=own, signed=CHAIN.cell("signature"), n=CHAIN.cell("problems"), first=CHAIN.cell("first_problem"),
        notices=CHAIN.cell("notices")), "status")
    page.height(6, 22)
    page.alert("A5:F6", 'LEFT(%s,2)<>"OK"' % STATUS)
    _inputs(page)
    _answers(page)
    _results(page)
    _units(page)
    _judgement(page)
    _everyday(page)
    _preview(page)
    end = RESULT_ROWS["end"]
    page.finish(area="A1:F%d" % (end - 1), freeze="A7", breaks=(RESULT_ROWS["results"] - 1, RESULT_ROWS["judgement"] - 1))


def _section(page, r, title):
    page.merged("A%d" % r, "F%d" % r, title, "section")
    page.height(r, 20)


def _field(page, key, label, unit, note, value=None, optional=True, number=None, height=17):
    r = INPUT_ROWS[key]
    page.put("A%d" % r, label, "label")
    kind = ("optional" if optional else "input") + ("_num" if number not in (None, refs.AS_TYPED) else "")
    page.merged("B%d" % r, "D%d" % r, value, kind, number)
    page.put("E%d" % r, unit, "note")
    if note.startswith("="):                # after a cut it would speak of another cell
        note = '=IF(%s=1,"",IF(ISERROR(%s),%s,%s))' % (CHAIN.cell("c_cut"), on_assessment(key), text("This cell " + refs.ERROR_HERE), note[1:])
    page.put("F%d" % r, note, "note")
    page.height(r, height)
    return "B%d" % r


def _inputs(page):
    c, d = CHAIN.cell, tables.DEFAULTS
    task = next(g for g in tables.grading() if g["code"] == d["task"])["name"]
    limit = lambda key, title, prompt=None: page.limit("B%d" % INPUT_ROWS[key], *LIMITS[key], title, prompt)
    _section(page, 8, "1. Start with these")
    _field(page, "name", "Name of the use case", "", "A short name, for example customer support assistant.", optional=False, number=refs.AS_TYPED)
    kind = c("pos_model")
    known = ('IF({k}="placeholder","Class placeholder: no published figure stands behind it.",IF({k}="derived","Derived from the '
             'active parameters of the model.",IF({k}="published","Published figure.","Your own row in the Model Database.")))').format(
        k=MODEL.at("kind", kind))
    ref = _field(page, "model", "Model", "", (
        '=IF({p}=0,"Choose from the list. If you do not know the model, take one of the first four rows.",IF({row}<>"OK",{open},{known}&" Tier "&{tier}&'
        '". Reasoning: "&{reasoning}&"."&IF({status}="legacy"," This model is superseded and kept for comparison.","")))').format(
        p=kind, row=c("row_model"), open=text(lines.UNFINISHED % ("model", refs.MODELS)), known=known, tier=MODEL.at("tier", kind),
        reasoning=MODEL.at("reasoning", kind), status=MODEL.at("status", kind)), d["model"], optional=False, height=32)
    page.choose(ref, MODEL.col("model"), "Choose a model from the list. Your own models go into the yellow rows of the Model Database.",
                "Model", "Current models come first, superseded ones last. If you do not know the model, take one of the first four rows.")
    ref = _field(page, "task", "Task class", "", '=IF({p}=0,"Choose the kind of work one request does.",{d}&".")'.format(
        p=c("pos_task"), d=TASK.at("desc", c("pos_task"))), task, optional=False, height=32)
    page.choose(ref, TASK.col("name"), "Choose Light, Standard, Heavy or Reasoning/agentic.", "Task class",
                "The kind of work one request does. Each class has its own grade bands and default token counts.")
    _field(page, "requests", "Requests per month", "requests", "One question and its answer make one request. An agent that calls the "
           "model ten times makes ten requests.", d["requests"], optional=False, number=WHOLE, height=32)
    limit("requests", "Requests per month")

    _section(page, 13, "2. Refine if you know them")
    ref = _field(page, "deployment", "Deployment", "", (
        '=IF({x}="","Optional. It decides where the carbon belongs in a greenhouse gas inventory.",IF({p}=0,"Choose from the list.",'
        '"Inventory: "&{scope}&"."&IF(AND(TRIM({x})={own},{open}="closed")," The weights of this model are closed, so it cannot run on your '
        'own hardware. Check the model or the deployment.","")))').format(
        x=on_assessment("deployment"), p=c("pos_deployment"), scope=DEPLOYMENT.at("scope", c("pos_deployment")),
        own=text(tables.DEPLOYMENTS[-1]["name"]), open='IF(%s="OK",%s,"")' % (c("row_model"), MODEL.at("openness", kind))),
        tables.DEPLOYMENTS[0]["name"], height=46)
    page.choose(ref, DEPLOYMENT.col("name"), "Choose Provider API, Rented cloud servers or Own hardware.", "Deployment")
    ref = _field(page, "region", "Region of the electricity grid", "", (
        '=IF({p}=0,"Choose from the list.",IF({row}<>"OK",{open},{ci}&" g CO2e per kWh. Off-site water (EWIF): "&{ew}&" L per kWh."&IF(TRIM({x})={g},'
        '" This is the world average, for a region you do not know.","")&IF({src}={no}," No source is recorded for this water factor yet.","")))').format(
        p=c("pos_region"), row=c("row_region"), open=text(lines.UNFINISHED % ("region", refs.REGIONS)), ci=figures(REGION.at("ci", c("pos_region"))), ew=figures(REGION.at("ewif", c("pos_region")), 2),
        x=on_assessment("region"), g=text(d["region"]), src=REGION.at("ewif_source", c("pos_region")), no=text(refs.NO_SOURCE)), d["region"], height=46)
    page.choose(ref, REGION.col("region"), "Choose a region from the list. Your own regions go into the yellow rows of Region Factors.", "Region")
    ref = _field(page, "facility", "Data centre", "", (
        '=IF({p}=0,"Choose from the list.",IF({row}<>"OK",{open},"Overhead of the building (PUE): "&FIXED({pue},2)&". On-site water (WUE): "&FIXED({wue},2)&" L per kWh."))').format(
        p=c("pos_facility"), row=c("row_facility"), open=text(lines.UNFINISHED % ("facility", refs.FACILITIES)), pue=FACILITY.at("pue", c("pos_facility")), wue=FACILITY.at("wue", c("pos_facility"))), d["facility"], height=32)
    page.choose(ref, FACILITY.col("profile"), "Choose a facility profile. Your own go into the yellow rows of Facility Profiles.", "Data centre")
    for key, label, column, more in (
            ("tokens_in", "Input tokens per request", "tin", " Prompt, history and documents together."),
            ("tokens_out", "Output tokens per request", "tout", " Count hidden reasoning tokens too.")):
        _field(page, key, label, "tokens", (
            '=IF({p}=0,IF({x}="","Blank: the default of the task class.","In use: your value."),'
            'IF({x}="","In use: "&{d}&", the default of the class.","In use: your value. The default of the class is "&{d}&"."))&{m}').format(
            x=on_assessment(key), p=c("pos_task"), d="FIXED(%s,0)" % TASK.at(column, c("pos_task")), m=text(more)), number=WHOLE, height=32)
        limit(key, label, "A token is a short word or a part of a longer one. Your bill or usage page has the counts.")
    share = "0.0%"
    _field(page, "cache", "Cached share of the input", "% of the input", "Blank: 0%. Your measured hit rate. Cached input is not processed again, "
           "so GAIA counts no energy for it.", number=share, height=32)
    limit("cache", "Cached share")
    _field(page, "adder", "Embodied share", "% of carbon", '="Blank: "&{p}&". Making the hardware, as a share of location-based carbon."'.format(
        p=percent(refs.constant("embodied_adder"))), number=share, height=32)
    limit("adder", "Embodied share")
    _field(page, "market_ci", "Market-based carbon factor", "g CO2e/kWh", "Blank: not provided. From the electricity contracts of the provider.", number="General")
    limit("market_ci", "Market-based factor")
    _field(page, "users", "People who use it each month", "users", "Optional. Adds a result per user and month.", number=WHOLE)
    limit("users", "Users")
    _field(page, "requests_per_outcome", "Requests per finished outcome", "requests", "Optional. For example 4 requests per resolved ticket.", number="General")
    limit("requests_per_outcome", "Requests per outcome")

    _section(page, 24, "3. My own values for this use case (optional). Blank means: use the table")

    def in_use(key, pos, cell, shown, unit=""):
        """The table gives no number while the name is unknown or a row of the user is not finished."""
        return ('=IF(IF({p}=0,FALSE,ISNUMBER({c})),IF({x}="","In use: "&{t}&"{u} from the table.","In use: your value, not "&{t}&"{u} from the table."),'
                'IF({x}="","Blank: the value from the table.","In use: your value."))').format(x=on_assessment(key), p=c(pos), c=cell, t=shown, u=unit)

    energy = MODEL.at("e_out", c("pos_model"))
    ref = _field(page, "own_e", "Energy, measured or disclosed", "Wh per 1,000 output tokens",
                 in_use("own_e", "pos_model", energy, figures(energy), " Wh"), number="General", height=32)
    limit("own_e", "Own energy value", "At the servers, without the overhead of the building. "
               "Divide the energy by (output tokens + input tokens ÷ %g), times 1,000." % tables.constants()["k_in"]["value"])
    ref = _field(page, "own_tier", "Evidence tier of that value", "", (
        '=IF(ISERROR({e}),"",IF({e}="","Only needed with an energy value of your own.",IF({t}="","Needed: it sets the bounds.",'
        'IF(ISNUMBER({b}),"Bounds: ×/÷ "&{b}&" around your value.",""))))').format(
        e=on_assessment("own_e"), t=on_assessment("own_tier"), b=c("own_band")))
    page.choose(ref, tables.TIERS, OWN_TIER, "Evidence tier", "T1 you metered it, T2 the provider disclosed it, T3 a public benchmark, T4 a model.")
    for key, label, unit, pos, table_, column, digits, title in (
            ("own_pue", "Overhead of the building, PUE", "ratio, 1 or more", "pos_facility", FACILITY, "pue", 2, "Own PUE"),
            ("own_wue", "On-site water, WUE", "L per kWh", "pos_facility", FACILITY, "wue", 2, "Own WUE"),
            ("own_ci", "Carbon intensity of the grid", "g CO2e/kWh", "pos_region", REGION, "ci", None, "Own carbon intensity"),
            ("own_ewif", "Off-site water, EWIF", "L per kWh", "pos_region", REGION, "ewif", 2, "Own EWIF")):
        value = table_.at(column, c(pos))
        shown = "FIXED(%s,%d)" % (value, digits) if digits else figures(value)
        _field(page, key, label, unit, in_use(key, pos, value, shown), number="General")
        limit(key, title)
    _field(page, "own_source", "Source of my own values", "", "Name the meter, the report or the contract, with its date. For the Inventory, add a row to the table instead.", height=32)


def _answers(page):
    _section(page, 32, "4. Fit-for-purpose check. It stands beside the grade and is never merged with it")
    page.put("A33", "Question", "head")
    page.put("B33", "Yes or No", "head")
    page.merged("C33", "F33", "Evidence: what was tested or decided, with a date", "head")
    for q in QUESTION.rows:
        r = INPUT_ROWS[q["id"]]
        page.put("A%d" % r, "%s. %s" % (q["name"], q["question"]), "label")
        page.put("B%d" % r, None, "optional")
        page.merged("C%d" % r, "F%d" % r, None, "optional")
        page.fit(r, [("%s. %s" % (q["name"], q["question"]), WIDTHS[0])], least=48)
        page.choose("B%d" % r, ("Yes", "No"), "Choose Yes or No, or leave the cell blank while the question is open.", q["name"],
                    "If the answer is no: %s." % q["if_no"].rstrip("."))


def _three(page, r, key, fmt=NUMBER, strong=False, low=True, central=True, high=True, times=None):
    for column, side, wanted in (("B", ".low", low), ("C", "", central), ("D", ".high", high)):
        value = None
        if wanted:
            cell = CHAIN.cell(key + side)
            value = ok(cell if times is None else 'IF(OR(ISTEXT({0}),ISTEXT({1})),"–",{0}*{1})'.format(cell, CHAIN.cell(times)))
        page.put("%s%d" % (column, r), value, "result_strong" if strong and column == "C" else "result", fmt)


def _heads(page, r, first="Result"):
    page.row(r, [first, "Low", "Central", "High", "Unit", "Note"], ["head", "head_num", "head_num", "head_num", "head", "head"])


def _results(page):
    top = RESULT_ROWS["results"]
    _section(page, top, _rows()[0][1])
    page.merged("A%d" % (top + 1), "F%d" % (top + 1), "=" + STATUS, "status")
    page.alert("A%d:F%d" % (top + 1, top + 1), 'LEFT(%s,2)<>"OK"' % STATUS)
    _heads(page, top + 2)
    for key, label, unit, note, look in _rows()[0][2]:
        r = RESULT_ROWS[key]
        page.put("A%d" % r, label, {"strong": "label_strong", "in": "label_in"}.get(look, "label"))
        _three(page, r, key, strong=look == "strong", central=key != "carbon_range_kg")
        page.put("E%d" % r, unit, "note")
        page.put("F%d" % r, note, "note")
        page.height(r, 30 if len(note) > 50 or note.startswith("=") else 17)
    page.digits("B%d:D%d" % (RESULT_ROWS["energy_wh"], RESULT_ROWS["sci_g_per_request"]))


def _units(page):
    top = RESULT_ROWS["units"]
    _section(page, top, "6. The same results for other units")
    _heads(page, top + 1, "Unit and quantity")
    for unit, label, times in UNITS:
        r = RESULT_ROWS["unit_" + unit]
        page.merged("A%d" % r, "D%d" % r, label, "label_strong")
        note = {"request": "One question and its answer.", "million_output_tokens": "Compares models that write answers of different length.",
                "user_month": "Needs the number of users in part 2.", "outcome": "Needs the requests per outcome in part 2."}[unit]
        page.merged("E%d" % r, "F%d" % r, note, "note")
        for quantity, name, key, measure in QUANTITIES:
            line = RESULT_ROWS["%s_%s" % (unit, quantity)]
            page.put("A%d" % line, name, "label_in")
            _three(page, line, key, times=times)
            page.put("E%d" % line, measure, "note")
            page.put("F%d" % line, _without_factor("Not provided while the factor in part 2 is blank.", "") if quantity == "carbon_market" else None, "note")
    page.digits("B%d:D%d" % (top + 2, RESULT_ROWS["outcome_water"]))


def _judgement(page):
    top = RESULT_ROWS["judgement"]
    c = CHAIN.cell
    _section(page, top, "7. Grade and fit for purpose")
    r = RESULT_ROWS["grade"]
    page.put("A%d" % r, "Energy grade", "label_strong")
    page.merged("B%d" % r, "D%d" % r, ok(c("grade")), "grade_big")
    page.merged("E%d" % r, "F%d" % r, "A is the lowest use, E the highest. It rates the central energy per request within the task class, not carbon or water.", "note")
    page.height(r, 42)
    r = RESULT_ROWS["grade_bounds"]
    page.put("A%d" % r, "Grade at the low and at the high bound", "label")
    for column, side in (("B", ".low"), ("C", ""), ("D", ".high")):
        page.put("%s%d" % (column, r), ok(c("grade" + side)), "grade")
    page.merged("E%d" % r, "F%d" % r, "Low, central and high. Different letters mean that the evidence does not settle the grade.", "note")
    page.height(r, 30)
    page.grades("B%d:D%d" % (RESULT_ROWS["grade"], r))
    r = RESULT_ROWS["flag"]
    page.put("A%d" % r, "Fit-for-purpose check", "label")
    page.merged("B%d" % r, "D%d" % r, ok(c("flag")), "grade")
    page.merged("E%d" % r, "F%d" % r, "F0: all three questions passed. F1: one failed. F2+: two or three failed.", "note")
    page.height(r, 30)
    r = RESULT_ROWS["guidance"]
    page.put("A%d" % r, "Guidance", "label_strong")
    page.merged("B%d" % r, "F%d" % r, ok(c("guidance") + '&"."'), "result_text")
    page.height(r, 32)
    for k in range(1, 5):
        r = RESULT_ROWS["notice_%d" % k]
        page.put("A%d" % r, "Notices" if k == 1 else None, "label")
        page.merged("B%d" % r, "F%d" % r, ok('IF(AND(%d=1,%s=0),"None.",%s)' % (k, c("notices"), c("notice_%d" % k)), '""'), "result_text")
        page.height(r, 32)
    page.alert("B%d:F%d" % (RESULT_ROWS["notice_1"], RESULT_ROWS["notice_4"]), 'AND(LEN($B%d)>5,LEFT(%s,2)="OK")' % (
        RESULT_ROWS["notice_1"], STATUS), warn=True)


def _everyday(page):
    top = RESULT_ROWS["everyday"]
    _section(page, top, "8. In everyday terms, central values per month")
    names = {e["id"]: e for e in refs.EQUIVALENT.rows}
    for key in ("led_hours", "ev_km", "phone_charges", "petrol_km"):
        r, e = RESULT_ROWS["eq_" + key], names[key]
        page.put("A%d" % r, "%s, about the same as" % e["quantity"], "label")
        page.merged("B%d" % r, "D%d" % r, ok(CHAIN.cell("eq_" + key)), "result", NUMBER)
        page.merged("E%d" % r, "F%d" % r, e["equivalent"], "note")
    r = RESULT_ROWS["eq_water"]
    page.put("A%d" % r, "Water, about the same as", "label")
    page.merged("B%d" % r, "D%d" % r, ok(CHAIN.cell("eq_water")), "result", NUMBER)
    page.merged("E%d" % r, "F%d" % r, ok(CHAIN.cell("eq_water_name"), '""'), "note")
    page.digits("B%d:D%d" % (RESULT_ROWS["eq_led_hours"], r))


def _preview(page):
    top = RESULT_ROWS["preview"]
    _section(page, top, "9. How sure is this? Preview of version 3.0")
    page.merged("A%d" % (top + 1), "F%d" % (top + 1), (
        "The bounds above cover the energy figure of the model. This part adds the uncertainty of every other factor. It reads each "
        "range as a 90% interval of a lognormal distribution and changes no result above."), "plain_note")
    page.height(top + 1, 30)
    _heads(page, top + 2, "All factors together, per request")
    for key, label, unit in (("p_energy", "Energy", "Wh"), ("p_carbon", "Carbon, location-based", "g CO2e"),
                             ("p_carbon_total", "Carbon with embodied", "g CO2e"), ("p_water", "Water", "mL")):
        r = RESULT_ROWS[key]
        page.put("A%d" % r, label, "label")
        _three(page, r, key)
        page.put("E%d" % r, unit, "note")
        page.put("F%d" % r, None, "note")
    page.digits("B%d:D%d" % (RESULT_ROWS["p_energy"], RESULT_ROWS["p_water"]))
    for letter in "ABCDE":
        r = RESULT_ROWS["odds_" + letter]
        page.put("A%d" % r, "Probability of grade %s" % letter, "label")
        page.merged("B%d" % r, "D%d" % r, ok(CHAIN.cell("odds_" + letter)), "result", CHANCE)
        page.merged("E%d" % r, "F%d" % r, "The five probabilities add up to 100%." if letter == "A" else None, "note")
