"""The Engine sheet: constants, checks of the inputs and every calculation step.

A step is one row: its name, low, central and high value, the unit and the
equation in words. Formulas are written with names in braces:

    {energy_wh}      central value of a step      {energy_wh.low} its low value
    {in:model}       an input cell on Assessment
    {k:k_in}         a constant                   {k:k_in.high} its high bound

The Assessment sheet shows these cells and calculates nothing itself.
"""

import re

from .. import engine, tables
from . import refs
from .layout import DASH, NUMBER, WHOLE
from .refs import CONSTANT, EQUIVALENT, FACILITY, MODEL, NOTICE, REGION, TASK, text

# ----------------------------------------------------- input cells, Assessment
INPUT_ROWS = {
    "name": 9, "model": 10, "task": 11, "requests": 12,
    "deployment": 14, "region": 15, "facility": 16, "tokens_in": 17, "tokens_out": 18, "cache": 19,
    "adder": 20, "market_ci": 21, "users": 22, "requests_per_outcome": 23,
    "own_e": 25, "own_tier": 26, "own_pue": 27, "own_wue": 28, "own_ci": 29, "own_ewif": 30, "own_source": 31,
    "necessity": 34, "right_sizing": 35, "token_discipline": 36,
}
ANSWERS = ("necessity", "right_sizing", "token_discipline")
# Every input cell, with the notes behind the three answers. Excel shortens an area
# when its first or last row is cut, so it begins and ends on a locked row.
INPUT_AREA = "$B$%d:$D$%d" % (min(INPUT_ROWS.values()) - 1, max(INPUT_ROWS.values()) + 1)
# (lowest, highest, message). The limits of web/js/usecase.js, tested against it.
LIMITS = {
    "requests": (0, 1e12, "Enter the requests per month, from 0 to 1 trillion."),
    "tokens_in": (0, 1e9, "Enter 0 to 1 billion input tokens per request. Blank means the default of the class."),
    "tokens_out": (1, 1e9, "Enter 1 to 1 billion output tokens per request. Blank means the default of the class."),
    "cache": (0, 1, "The cached share lies between 0 and 100%."),
    "adder": (0, 1, "The embodied share lies between 0 and 100%."),
    "market_ci": (0, 5000, "Enter g CO2e per kWh, from 0 to 5,000, or leave it blank."),
    "users": (1, 1e12, "Enter 1 to 1 trillion users, or leave it blank."),
    "requests_per_outcome": (0.001, 1e12, "Enter a number from 0.001 to 1 trillion, or leave it blank."),
    "own_e": (0.000001, 10000, "Enter Wh per 1,000 output tokens, from 0.000001 to 10,000."),
    "own_pue": (1, 10, "A PUE lies between 1 and 10."),
    "own_wue": (0, 100, "Enter litres per kWh, from 0 to 100."),
    "own_ci": (0, 5000, "Enter g CO2e per kWh, from 0 to 5,000."),
    "own_ewif": (0, 1000, "Enter litres per kWh, from 0 to 1,000."),
}
OWN_TIER = "Choose the evidence tier of your own energy figure, T1 to T4."
FIRST_CHECKS = ("cut", "error")
NAMES = {"requests": "Requests per month", "tokens_in": "Input tokens per request",
         "tokens_out": "Output tokens per request", "cache": "Cached share of input", "adder": "Embodied share",
         "market_ci": "Market-based factor", "users": "Users", "requests_per_outcome": "Requests per outcome",
         "own_e": "Own energy value", "own_pue": "Own PUE", "own_wue": "Own WUE", "own_ci": "Own carbon intensity", "own_ewif": "Own EWIF"}


def on_assessment(key):
    return "%s!$B$%d" % (refs.ASSESSMENT, INPUT_ROWS[key])


def in_place(sheet=""):
    """TRUE while no input cell of the Assessment was cut or dragged. The locked cells
    beside an input are its label in column A and the header over the answers in B."""
    at = lambda column, r: "%s$%s$%d" % (sheet, column, r)
    return refs.in_place([(at("B", r), at("A", r), at("B", INPUT_ROWS[ANSWERS[0]] - 1)) for r in INPUT_ROWS.values()])


def quoted_name(cell, end):
    """“X” is not in the list ..."""
    return '"“"&%s&"%s' % (cell, end + '"')


def missing_or_unknown(cell, blank, unknown):
    return 'IF(%s="",%s,%s)' % (cell, text(blank), quoted_name(cell, "” " + unknown))


# ---------------------------------------------------------------- the checks
def checks():
    """(key, name, formula that is TRUE for a problem, formula of the message).
    Each is only asked when those of FIRST_CHECKS above it find nothing."""
    out = [
        ("cut", "Input cells", "NOT(%s)" % in_place(refs.ASSESSMENT + "!"), text("some " + refs.CUT_HERE)),
        ("error", "Input cells", refs.holds_error("%s!%s" % (refs.ASSESSMENT, INPUT_AREA)), text("one of them " + refs.ERROR_HERE)),
        ("model", "Model", "{pos_model}=0", missing_or_unknown(
            "{in:model}", "Choose a model.", "is not in the Model Database. Choose another model.")),
        # With an energy value of the user the row need not be complete. An error value in it would still be read.
        ("model_row", "Row of the model", 'AND({pos_model}>0,OR({in:own_e}="",{row_model}=%s),{row_model}<>"OK")' % text(refs.ERROR_ROW), quoted_name(
            "{in:model}", "” has an incomplete row in the Model Database: ") + "&{row_model}"),
        ("task", "Task class", "{pos_task}=0", text("Choose a task class.")),
    ]

    def number(key, optional=True):
        low, high, message = LIMITS[key]
        cell = "{in:%s}" % key
        bad = "NOT(%s)" % refs.is_number(cell, low, high)
        out.append((key, NAMES[key], 'AND(%s<>"",%s)' % (cell, bad) if optional else bad, refs.wrong_number(cell, "", message)))

    number("requests", optional=False)
    out.append(("deployment", "Deployment", 'AND({in:deployment}<>"",{pos_deployment}=0)',
                quoted_name("{in:deployment}", "” is not a deployment path. Choose one from the list.")))
    out.append(("region", "Region", "{pos_region}=0", missing_or_unknown(
        "{in:region}", "Choose a region, or Global average when it is not known.",
        "is not in the region table. Choose another region.")))
    out.append(("region_row", "Row of the region", 'AND({pos_region}>0,{row_region}<>"OK")', quoted_name(
        "{in:region}", "” has an incomplete row in Region Factors: ") + "&{row_region}"))
    out.append(("facility", "Facility", "{pos_facility}=0", missing_or_unknown(
        "{in:facility}", "Choose a facility profile, or Unknown (API default).",
        "is not a facility profile. Choose another one.")))
    out.append(("facility_row", "Row of the facility", 'AND({pos_facility}>0,{row_facility}<>"OK")', quoted_name(
        "{in:facility}", "” has an incomplete row in Facility Profiles: ") + "&{row_facility}"))
    for key in ("tokens_in", "tokens_out", "cache", "adder", "market_ci", "users", "requests_per_outcome"):
        number(key)
    tier_known = "OR(%s)" % ",".join('{in:own_tier}="%s"' % t for t in tables.TIERS)
    number("own_e")
    out.append(("own_tier", "Tier of the own value",
                'AND(OR({in:own_e}<>"",{in:own_tier}<>""),NOT(%s))' % tier_known, text(OWN_TIER)))
    for key in ("own_pue", "own_wue", "own_ci", "own_ewif"):
        number(key)
    for q in tables.frugality():
        cell = "{in:%s}" % q["id"]
        out.append((q["id"], q["name"], 'NOT(OR({0}="",{0}="Yes",{0}="No"))'.format(cell),
                    text("Answer “%s” with Yes or No, or leave it blank." % q["name"])))
    return out


# ----------------------------------------------------------------- the steps
def steps():
    """[(section title, [(key, name, low, central, high, unit, words, format)])]."""
    m, t, f, r = MODEL, TASK, FACILITY, REGION
    glob = text(tables.DEFAULTS["region"])

    def look(table, key, pos):
        return table.at(key, "{%s}" % pos)

    def own(cell, value):
        return 'IF({in:%s}="",%s,{in:%s})' % (cell, value, cell)

    def low_high(cell, key):
        """The region is not known: its real value can be that of any other row."""
        side = lambda which, all_rows: own(cell, "IF(TRIM({in:region})=%s,%s(%s),%s)" % (
            glob, all_rows, r.col(key + "_ok"), look(r, key + which, "pos_region")))
        return side("_lo", "MIN"), side("_hi", "MAX")

    band = 'IF({in:own_tier}="T1",{k:band_t1},IF({in:own_tier}="T2",{k:band_t2},IF({in:own_tier}="T3",{k:band_t3},{k:band_t4})))'
    energy_it = "%s*({tokens_out}+{billable_in}/{k:k_in})/1000"
    ci_lo, ci_hi = low_high("own_ci", "ci")
    ewif_lo, ewif_hi = low_high("own_ewif", "ewif")
    scaled = lambda key, times: tuple("{%s%s}*%s" % (key, s, times) for s in (".low", "", ".high"))
    out = [("Values in use", [
        ("e_out", "Energy per 1,000 output tokens", 'IF({in:own_e}="",%s,{in:own_e}/{own_band})' % look(m, "lo", "pos_model"),
         own("own_e", look(m, "e_out", "pos_model")), 'IF({in:own_e}="",%s,{in:own_e}*{own_band})' % look(m, "hi", "pos_model"),
         "Wh, IT energy", "From the Model Database, or your own value with the band of its tier", NUMBER),
        ("own_band", "Band of your own energy value", None, 'IF({in:own_e}="","–",%s)' % band, None, "×/÷", "By the tier you chose. Only used with your own value", "General"),
        ("tier", "Evidence tier", None, 'IF({in:own_e}="",%s,{in:own_tier})' % look(m, "tier", "pos_model"), None, "", "Of the energy figure in use", None),
        ("kind", "Kind of figure", None, 'IF({in:own_e}="",%s,"own")' % look(m, "kind", "pos_model"), None, "", "Placeholder, derived, published or own", None),
        ("reasoning", "Reasoning", None, look(m, "reasoning", "pos_model"), None, "", "Whether the model reasons before it answers", None),
        ("ctx", "Context window", None, look(m, "ctx_tokens", "pos_model"), None, "tokens", "From the Model Database", WHOLE),
        ("code", "Code of the task class", None, look(t, "code", "pos_task"), None, "", "From the sheet Grading", None),
        ("tokens_in", "Input tokens per request", None, own("tokens_in", look(t, "tin", "pos_task")), None, "tokens", "Your value, or the default of the task class", WHOLE),
        ("tokens_out", "Output tokens per request", None, own("tokens_out", look(t, "tout", "pos_task")), None, "tokens", "Your value, or the default of the task class", WHOLE),
        ("requests", "Requests per month", None, "{in:requests}", None, "requests", "Your value", WHOLE),
        ("cache", "Cached share of the input", None, own("cache", "0"), None, "", "Your value, or 0", "0.0%"),
        ("adder", "Embodied share", None, own("adder", "{k:embodied_adder}"), None, "", "Your value, or the default", "0.0%"),
        ("market_ci", "Market-based carbon factor", None, own("market_ci", text(DASH)), None, "g CO2e/kWh", "Your value. Not provided when blank", NUMBER),
        ("pue", "Data centre overhead, PUE", own("own_pue", look(f, "pue_lo", "pos_facility")), own("own_pue", look(f, "pue", "pos_facility")),
         own("own_pue", look(f, "pue_hi", "pos_facility")), "ratio", "Electricity of the building ÷ electricity of the computers", "0.00"),
        ("wue", "On-site water, WUE", own("own_wue", look(f, "wue_lo", "pos_facility")), own("own_wue", look(f, "wue", "pos_facility")),
         own("own_wue", look(f, "wue_hi", "pos_facility")), "L per kWh, IT energy", "Water evaporated at the data centre", "0.00"),
        ("ci", "Grid carbon intensity, CI", ci_lo, own("own_ci", look(r, "ci", "pos_region")), ci_hi, "g CO2e/kWh",
         "Yearly average of the grid. For Global average, low and high are the range over all regions of the table", NUMBER),
        ("ewif", "Off-site water, EWIF", ewif_lo, own("own_ewif", look(r, "ewif", "pos_region")), ewif_hi, "L per kWh",
         "Water consumed at power stations. For Global average, low and high are the range over all regions", "0.00"),
    ]), ("Energy, carbon and water", [
        ("billable_in", "Input tokens that are processed", None, "{tokens_in}*(1-{cache})", None, "tokens", "Input tokens × (1 − cached share)  (§4.1)", NUMBER),
        ("energy_it_wh", "IT energy per request", energy_it % "{e_out.low}", energy_it % "{e_out}", energy_it % "{e_out.high}", "Wh",
         "Energy per 1,000 output tokens × (output tokens + processed input tokens ÷ k) ÷ 1,000  (§4.1)", NUMBER),
        ("energy_wh", "Energy per request") + scaled("energy_it_wh", "{pue}") + ("Wh", "IT energy per request × PUE  (§4.1)", NUMBER),
        ("energy_month_kwh", "Energy per month") + scaled("energy_wh", "{requests}/1000") + ("kWh", "Energy per request × requests ÷ 1,000  (§4.2)", NUMBER),
        ("energy_it_month_kwh", "IT energy per month") + scaled("energy_it_wh", "{requests}/1000") + ("kWh", "IT energy per request × requests ÷ 1,000", NUMBER),
        ("carbon_kg", "Operational carbon, location-based") + scaled("energy_month_kwh", "{ci}/1000") + ("kg CO2e", "Energy per month × grid carbon intensity ÷ 1,000  (§4.3)", NUMBER),
        ("carbon_market_kg", "Operational carbon, market-based") + tuple(
            'IF(ISNUMBER({market_ci}),%s,"–")' % x for x in scaled("energy_month_kwh", "{market_ci}/1000")) + (
            "kg CO2e", "Energy per month × market-based factor ÷ 1,000. Never blended with the line above  (§4.3)", NUMBER),
        ("embodied_kg", "Embodied carbon") + scaled("carbon_kg", "{adder}") + ("kg CO2e", "Location-based carbon × embodied share  (§4.6)", NUMBER),
        ("carbon_total_kg", "Total carbon, location-based and embodied") + tuple("{carbon_kg%s}+{embodied_kg%s}" % (s, s) for s in (".low", "", ".high")) + (
            "kg CO2e", "Location-based carbon + embodied carbon", NUMBER),
        ("water_on_site_l", "Water on site") + scaled("energy_it_month_kwh", "{wue}") + ("L", "IT energy per month × WUE  (§4.4)", NUMBER),
        ("water_off_site_l", "Water off site") + scaled("energy_month_kwh", "{ewif}") + ("L", "Energy per month × EWIF  (§4.4)", NUMBER),
        ("water_l", "Water, total") + tuple("{water_on_site_l%s}+{water_off_site_l%s}" % (s, s) for s in (".low", "", ".high")) + (
            "L", "Water on site + water off site", NUMBER),
        ("carbon_g_per_request", "Location-based carbon per request") + scaled("energy_wh", "{ci}/1000") + ("g CO2e", "Energy per request × grid carbon intensity ÷ 1,000", NUMBER),
        ("carbon_market_g_per_request", "Market-based carbon per request") + tuple(
            'IF(ISNUMBER({market_ci}),%s,"–")' % x for x in scaled("energy_wh", "{market_ci}/1000")) + (
            "g CO2e", "Energy per request × market-based factor ÷ 1,000", NUMBER),
        ("sci_g_per_request", "Software Carbon Intensity, SCI") + scaled("carbon_g_per_request", "(1+{adder})") + (
            "g CO2e per request", "(E × I + M) ÷ R of ISO/IEC 21031, with one request as R  (§8)", NUMBER),
        ("water_ml_per_request", "Water per request") + tuple("{energy_it_wh%s}*{wue}+{energy_wh%s}*{ewif}" % (s, s) for s in (".low", "", ".high")) + (
            "mL", "IT energy per request × WUE + energy per request × EWIF", NUMBER),
    ]), ("How many requests make one unit (§2.2)", [
        ("per_million", "1 million output tokens", None, "1000000/{tokens_out}", None, "requests", "1,000,000 ÷ output tokens per request", NUMBER),
        ("per_user", "1 user for a month", None, 'IF({in:users}="","–",{requests}/{in:users})', None, "requests", "Requests per month ÷ users", NUMBER),
        ("per_outcome", "1 finished outcome", None, 'IF({in:requests_per_outcome}="","–",{in:requests_per_outcome})', None, "requests", "Your value", NUMBER),
    ]), ("Carbon on the cleanest and the dirtiest grid of the table", [
        ("clean_region", "Cleanest grid", None, "INDEX(%s,MATCH(1,%s,0))" % (r.col("region"), r.col("rank")), None, "", "Lowest carbon intensity, then lowest off-site water", None),
        ("dirty_region", "Dirtiest grid", None, "INDEX({0},MATCH(MAX({1}),{1},0))".format(r.col("region"), r.col("ci_ok")), None, "", "Highest carbon intensity", None),
        ("region_open", "The carbon intensity is not known", None, 'IF(AND(TRIM({in:region})=%s,{in:own_ci}=""),1,0)' % glob, None, "1 = yes", "1 while Global average stands in for the region", "0"),
        ("water_open", "The off-site water factor is not known", None, 'IF(AND(TRIM({in:region})=%s,{in:own_ewif}=""),1,0)' % glob, None, "1 = yes", "1 while Global average stands in for the region", "0"),
        ("carbon_range_kg", "Location-based carbon per month", 'IF({region_open}=1,{energy_month_kwh}*MIN(%s)/1000,"–")' % r.col("ci_ok"), None,
         'IF({region_open}=1,{energy_month_kwh}*MAX(%s)/1000,"–")' % r.col("ci_ok"), "kg CO2e", "The central energy on the cleanest and on the dirtiest grid", NUMBER),
    ])]
    out += _judgement() + _everyday() + _preview() + _words()
    return out


def _judgement():
    edges = [("edge_" + x, "Upper edge of %s" % x.upper(), None, TASK.at(x, "{pos_task}"), None, "Wh per request",
              "Band of the task class  (§5.2)", "General") for x in "abcd"]
    bands = ["{edge_%s}" % x for x in "abcd"]
    grade = [refs.grade_of("{energy_wh%s}" % s, bands) for s in (".low", "", ".high")]
    notice = [
        ("n_always_reasons", "The model always reasons", 'AND({reasoning}="always",{code}<>"R")'),
        ("n_outside_profile", "Output length not typical", "OR({tokens_out}<%s,AND(ISNUMBER(%s),{tokens_out}>%s))" % (
            TASK.at("out_min", "{pos_task}"), TASK.at("out_max", "{pos_task}"), TASK.at("out_max", "{pos_task}"))),
        ("n_over_context", "Larger than the context window", "AND(ISNUMBER({ctx}),{tokens_in}+{tokens_out}>{ctx})"),
        ("n_anchored", "Class placeholder", '{kind}="placeholder"')]
    rows = [(key, "Notice: " + name, None, "IF(%s,1,0)" % test, None, "1 = applies", tables.notices()[key[2:]]["when"], "0")
            for key, name, test in notice]
    # The k-th line on Assessment shows the k-th notice that applies.
    total = "+".join("{%s}" % key for key, _, _ in notice)
    listed = []
    for k in range(1, 5):
        line = '""'
        for i in range(len(notice), 0, -1):
            before = "+".join("{%s}" % n[0] for n in notice[:i])
            line = "IF(AND({%s}=1,%s=%d),%s,%s)" % (notice[i - 1][0], before, k, NOTICE.cell("text", notice[i - 1][0][2:]), line)
        listed.append(("notice_%d" % k, "Notice line %d" % k, None, line, None, "", "The text of the notice, in the order above", None))
    return [("Grade and fit for purpose", edges + [
        ("grade", "Grade") + tuple(grade) + ("", "The band the energy per request falls into, at the low, central and high value  (§5.2)", None),
        ("flag", "Fit-for-purpose flag", None, refs.flag_of(*("{in:%s}" % a for a in ANSWERS)), None, "",
         "F0 all passed, F1 one failed, F2+ two or three failed, otherwise Not assessed  (§5.3)", None),
        ("guidance", "Guidance", None, "INDEX({0},MATCH({{grade}}&\", \"&{{flag}},{1},0))".format(
            refs.GUIDANCE.col("guidance"), refs.GUIDANCE.col("key")), None, "", "For the pair of grade and flag  (§5.4)", None),
    ]), ("Notices", rows + [("notices", "Notices that apply", None, total, None, "", "Sum of the four lines above", "0")] + listed)]


def _everyday():
    base = {"Energy": "{energy_month_kwh}", "Carbon": "{carbon_kg}", "Water": "{water_l}"}
    rows = []
    for e in EQUIVALENT.rows:
        value = base[e["quantity"]] + ("/1000" if e["per_unit"].startswith("1000") else "")
        rows.append(("eq_" + e["id"], e["equivalent"], None, "%s*%s" % (value, EQUIVALENT.cell("factor", e["id"]).split("!")[1]),
                     None, "", "%s per month × factor per %s" % (e["quantity"], e["per_unit"]), NUMBER))
    return [("Everyday terms", rows + [
        ("eq_water", "Water: glasses below 1,000 L, showers above", None, "IF({water_l}<1000,{eq_glasses},{eq_showers})", None, "", "", NUMBER),
        ("eq_water_name", "Name of that unit", None, "IF({water_l}<1000,%s,%s)" % tuple(
            EQUIVALENT.cell("equivalent", x).split("!")[1] for x in ("glasses", "showers")), None, "", "", None)])]


def _preview():
    """§4.5 and §5.2 of version 3.0, as gaia.engine.uncertainty and grade_odds.

    One factor at a time moves to its low and its high value. The logarithms of
    the two ratios are added in quadrature, below and above the central value."""
    def moves(key, name, low, high, words):
        smaller, larger = "MIN(%s,%s)" % (low, high), "MAX(%s,%s)" % (low, high)
        return (key, name, "IF(%s>0,MAX(0,-LN(%s)),0)" % (smaller, smaller), None,
                "IF(%s>0,MAX(0,LN(%s)),0)" % (larger, larger), "ln", words, "0.000")

    def ratio(expression, name):
        """The expression with one factor at its low and high value ÷ central."""
        parts = [expression.replace("{%s}" % name, "{%s%s}" % (name, s)) for s in (".low", ".high")]
        test = "IF(%s>0,%s,1)" % (expression, "%s/" + expression)
        return [test % ("(%s)" % p if "+" in p else p) for p in parts]

    tokens = "({tokens_out}+{billable_in}/{k:k_in})"
    k_ratio = [tokens.replace("{k:k_in}", "{k:k_in%s}" % s) + "/" + tokens for s in (".low", ".high")]
    water = "({wue}+{pue}*{ewif})"
    adder = ["(1+MIN({k:embodied_adder.low},{adder}))/(1+{adder})", "(1+MAX({k:embodied_adder.high},{adder}))/(1+{adder})"]
    rows = [
        moves("u_model", "Model figure", "{e_out.low}/{e_out}", "{e_out.high}/{e_out}", "Energy per 1,000 output tokens at its low and high value"),
        moves("u_k", "Input against output energy, k", *k_ratio, "k at its low and high value"),
        moves("u_pue", "PUE, for energy and carbon", *ratio("{pue}", "pue"), "PUE at its low and high value"),
        moves("u_ci", "Grid carbon intensity", *ratio("{ci}", "ci"), "CI at its low and high value"),
        moves("u_adder", "Embodied share", *adder, "Embodied share at its low and high value"),
        moves("u_pue_w", "PUE, for water", *ratio(water, "pue"), "It acts on the off-site part only"),
        moves("u_wue", "On-site water", *ratio(water, "wue"), "WUE at its low and high value"),
        moves("u_ewif", "Off-site water", *ratio(water, "ewif"), "EWIF at its low and high value"),
    ]
    sums = {"energy": ("Energy per request", "energy_wh", "Wh", ("u_model", "u_k", "u_pue")),
            "carbon": ("Location-based carbon per request", "carbon_g_per_request", "g CO2e", ("u_model", "u_k", "u_pue", "u_ci")),
            "carbon_total": ("Carbon with embodied, per request", "sci_g_per_request", "g CO2e", ("u_model", "u_k", "u_pue", "u_ci", "u_adder")),
            "water": ("Water per request", "water_ml_per_request", "mL", ("u_model", "u_k", "u_pue_w", "u_wue", "u_ewif"))}
    for key, (name, value, unit, parts) in sums.items():
        root = ["IF({%s}>0,SQRT(%s),0)" % (value, "+".join("{%s%s}^2" % (p, s) for p in parts)) for s in (".low", ".high")]
        rows.append(("w_" + key, name + ": width", root[0], None, root[1], "ln",
                     "Square root of the sum of squares of " + ", ".join(
                         r[1] for r in rows if r[0] in parts), "0.000"))
        rows.append(("p_" + key, name, "{%s}*EXP(-{w_%s.low})" % (value, key), "{%s}" % value,
                     "{%s}*EXP({w_%s.high})" % (value, key), unit, "Central value × e to the power of − width and + width", NUMBER))
    below = []
    for x in "abcd":
        side = "IF({edge_%s}>{energy_wh},{w_energy.high},{w_energy.low})" % x
        rest = "IF({s}=0,IF({{edge_{x}}}>={{energy_wh}},1,0),NORMSDIST(LN({{edge_{x}}}/{{energy_wh}})*{{k:z90}}/{s}))".format(s=side, x=x)
        below.append(("below_" + x, "Chance of energy at or below the edge of %s" % x.upper(), None,
                      "IF({energy_wh}>0,%s,1)" % rest, None, "", "Normal distribution of the logarithm, with z of the Engine sheet at the bounds", "0.000"))
    odds = []
    for i, letter in enumerate(engine.GRADES):
        upper = "{below_%s}" % "abcd"[i] if i < 4 else "1"
        lower = "-{below_%s}" % "abcd"[i - 1] if i else ""
        odds.append(("odds_" + letter, "Probability of grade " + letter, None, upper + lower, None, "",
                     "Difference between two neighbouring edges", "0.000"))
    return [("How sure is this? Preview of version 3.0. It changes no result above", rows + below + odds)]


def _words():
    def words(cell, steps, **how):
        return refs.with_unit("{%s}" % cell, steps, **how)
    low, high = (words("energy_wh." + end, refs.ENERGY_WH, like="{energy_wh}", bare=end == "low") for end in ("low", "high"))
    return [("Text for the headline", [
        ("t_energy", "Energy per request", low, words("energy_wh", refs.ENERGY_WH), high, "", "Three significant figures, all in the unit that fits the central value", None),
        ("t_month", "Energy per month", None, words("energy_month_kwh", refs.ENERGY_KWH), None, "", "", None),
        ("t_carbon", "Location-based carbon per month", None, words("carbon_kg", refs.CARBON_KG), None, "", "", None),
        ("t_water", "Water per month", None, words("water_l", refs.WATER_L), None, "", "", None),
        ("headline", "Headline", None, '"One request uses about "&{t_energy}&" ("&{t_energy.low}&" to "&{t_energy.high}&"). One month: "&{t_month}'
         '&", "&{t_carbon}&" (location-based) and "&{t_water}&" of water. Energy grade "&{grade}&", evidence tier "&{tier}&"."', None, "", "", None),
    ])]


# --------------------------------------------------------------- the addresses
class Chain:
    """Gives every step its row and turns {names} into addresses."""

    def __init__(self):
        self.rows, self.layout = {}, []
        r = EQUIVALENT.last + 2
        self.top = r
        self.places = [
            ("pos_model", "Model", refs.locate("{in:model}", MODEL.col("model"))),
            ("pos_task", "Task class", refs.locate("{in:task}", TASK.col("name"), TASK.col("code"))),
            ("pos_region", "Region", refs.locate("{in:region}", REGION.col("region"))),
            ("pos_facility", "Facility", refs.locate("{in:facility}", FACILITY.col("profile"))),
            ("pos_deployment", "Deployment", refs.locate("{in:deployment}", refs.DEPLOYMENT.col("name"))),
            ("row_model", "Row check of the model", 'IF({pos_model}=0,"",%s)' % MODEL.at("check", "{pos_model}")),
            ("row_region", "Row check of the region", 'IF({pos_region}=0,"",%s)' % REGION.at("check", "{pos_region}")),
            ("row_facility", "Row check of the facility", 'IF({pos_facility}=0,"",%s)' % FACILITY.at("check", "{pos_facility}")),
        ]
        r += 2
        for key, _, _ in self.places:
            self.rows[key] = r
            r += 1
        self.checks = checks()
        self.check_head = r + 1
        r += 3
        for key, _, _, _ in self.checks:
            self.rows["c_" + key] = r
            r += 1
        for key in ("problems", "first_problem", "ok", "signature"):
            self.rows[key] = r
            r += 1
        self.sections = steps()
        self.heads = []
        for title, rows in self.sections:
            r += 1
            self.heads.append(r)
            r += 2
            for row in rows:
                if row[0] in self.rows:
                    raise ValueError("two steps are called " + row[0])
                self.rows[row[0]] = r
                r += 1
        self.self_check = r + 1

    def cell(self, name, sheet=True):
        """The address of a step: "energy_wh", "energy_wh.low", "energy_wh.high"."""
        key, _, side = name.partition(".")
        at = "$%s$%d" % ({"low": "B", "": "C", "high": "D"}[side], self.rows[key])
        return "%s!%s" % (refs.ENGINE, at) if sheet else at

    def fill(self, template, sheet=False):
        def one(m):
            name = m.group(1)
            if name.startswith("in:"):
                return on_assessment(name[3:])
            if name.startswith("k:"):
                key, _, side = name[2:].partition(".")
                return CONSTANT.cell(side or "value", key).split("!")[1]
            return self.cell(name, sheet)
        return re.sub(r"\{([a-z0-9_:.A-E]+)\}", one, template)


CHAIN = Chain()
