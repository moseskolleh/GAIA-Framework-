"""The five sheets to read: method and sources, other frameworks, the map to
reporting requirements, the glossary and the changelog."""

from .. import tables
from . import assessment, documents, inventory, mitigation, refs, report, usage
from .layout import NUMBER, WHOLE, Page
from .refs import CONSTANT, MODEL, figures, text

ACT_PAGE = "https://moseskolleh.github.io/GAIA-Framework-/#act"


# ------------------------------------------------------ Methodology & Sources
def _equations():
    """[(result, equation, unit, section, explanation)] in the words of the web page."""
    share = lambda side: "FIXED(100*%s,0)&\"%%\"" % CONSTANT.cell(side, "embodied_adder")
    span = lambda key: '%s&" (range "&%s&" to "&%s&")"' % tuple(CONSTANT.cell(s, key) for s in ("value", "low", "high"))
    return [
        ("IT energy per request", "e_out × (T_out + T_in × (1 − c) ÷ k) ÷ 1,000", "Wh", "§4.1",
         '="e_out is the energy per 1,000 output tokens of the model. T_in and T_out are the tokens, c is the cached share of the input. '
         'Reading a token takes 1/k of the energy of writing one, with k = "&%s&"."' % span("k_in")),
        ("Energy per request", "IT energy × PUE", "Wh", "§4.1", "PUE adds the overhead of the building."),
        ("Energy per month", "Energy per request × requests ÷ 1,000", "kWh", "§4.2", "The bounds of the energy figure carry through every later step."),
        ("Carbon, location-based", "Energy per month × CI ÷ 1,000", "kg CO2e", "§4.3", "CI is the yearly average of the local grid, in g per kWh."),
        ("Carbon, market-based", "Energy per month × market-based factor ÷ 1,000", "kg CO2e", "§4.3",
         "The factor comes from the electricity contracts of the provider. The two carbon figures are never blended."),
        ("Embodied carbon", "Location-based carbon × embodied share", "kg CO2e", "§4.6",
         '="Making the hardware. The default share is "&%s&", with a range from "&%s&" to "&%s&". Because it is a share of operational carbon, it falls on a '
         'clean grid, although the hardware is the same."' % (share("value"), share("low"), share("high"))),
        ("Water", "IT energy × WUE + energy × EWIF", "L", "§4.4",
         "WUE is the water evaporated at the data centre, EWIF the water consumed at power stations, both per kWh."),
        ("SCI score", "(E × I + M) ÷ R", "g CO2e per unit", "§8", "The rate of ISO/IEC 21031: energy, carbon intensity, embodied carbon and the unit."),
        ("Low and high", "Result × low ÷ central, result × high ÷ central", "", "§4.5",
         "The bounds of the model figure. Uncertainty in grid, water and building factors comes on top. The last part of the sheet Assessment shows it as a preview."),
    ]


TIERS = {
    "T1": "Metered on your own deployment over a stated period.",
    "T2": "Published by the provider for its own service.",
    "T3": "Taken from a public benchmark and brought to the same boundary.",
    "T4": "Calculated from active parameters, or a class placeholder for closed models of unknown size.",
}
ANCHORS = (
    ("anchor_frontier", "Frontier", "The largest models of a provider"),
    ("anchor_frontier_fleet", "Frontier, provider with a published median", "Frontier models of a provider that publishes a figure for its whole service"),
    ("anchor_mid", "Mid", "Models of middle size"), ("anchor_small", "Small", "Small models"), ("anchor_tiny", "Tiny", "The smallest models"),
)
PLACES = {}                         # where each part of the method sheet starts, for the tests


def methodology(book):
    widths = [30, 50, 15, 20, 66]
    page = Page(book, refs.METHOD, widths, "about")
    page.heading("Methodology & Sources", last="E", height=34, note=(
        "The method in short. FRAMEWORK.md is the full text, and the section numbers refer to it. Every model, region and data centre has its source "
        "in its own row on the sheets Model Database, Region Factors and Facility Profiles. The constants stand on the sheet Engine with theirs."))
    page.link("C2", "Go to the constants", refs.ENGINE, "A%d" % CONSTANT.head)

    def section(r, title):
        PLACES[title.split(".")[0]] = r
        page.merged("A%d" % r, "E%d" % r, title, "section")
        page.height(r, 20)
        return r + 1

    def wide(r, label, words):
        page.put("A%d" % r, label, "label_strong")
        page.merged("B%d" % r, "E%d" % r, words, "label")
        page.fit(r, [(words, sum(widths[1:])), (label, widths[0])], least=18)
        return r + 1

    def row(r, values, kinds, fmts=None):
        page.row(r, values, kinds, fmts=fmts)
        page.fit(r, [(_readable(v), w) for v, w in zip(values, widths)], least=18)
        return r + 1

    r = section(5, "1. What is counted")
    r = wide(r, "Included", report.IN_SCOPE)
    r = wide(r, "Left out", report.OUT_OF_SCOPE)
    r = wide(r, "Training", "Not part of any result. FRAMEWORK.md §4.7 describes how to attribute a share of it by hand.")
    r = wide(r, "Stated for", "One request, one million output tokens, one user for a month, or one finished outcome (§2.2).")

    r = section(r + 1, "2. Equations")
    page.row(r, ["Result", "Equation", "Unit", "Section", "Explanation"], "head")
    for name, equation, unit, where, words in _equations():
        r = row(r + 1, [name, equation, unit, where, words], ["label_strong", "label", "label", "label", "note"]) - 1
    r = section(r + 2, "3. Evidence tiers")
    page.row(r, ["Tier", "What it means", "Smallest band (×/÷)", "Current models", "Rule"], ["head", "head", "head_num", "head_num", "head"])
    page.height(r, 32)
    first = r + 1
    status, tier, provider, kind, check = (MODEL.col(x) for x in ("status", "tier", "provider", "kind", "check"))
    # Class estimates and the example row for an own model are not models of a provider,
    # and a row of the user counts once it is complete.
    known = lambda more: "=" + "-".join('COUNTIFS({s},"current",{c},"OK",{m}{p})'.format(s=status, c=check, m=more, p=p) for p in (
        "", ',%s,"Not known"' % provider, ',%s,"(user)"' % provider))
    for t in tables.TIERS:
        r += 1
        page.row(r, [t, TIERS[t], "=" + refs.constant("band_" + t.lower()), known('%s,"%s"' % (tier, t)), None],
                 ["label_strong", "label", "result", "result", "note"], fmts=[None, None, "General", WHOLE, None])
        page.fit(r, [(TIERS[t], widths[1])], least=32)
    page.merged("E%d" % first, "E%d" % r, (
        "The tier sets the smallest band around the central value. A row can have a wider band, never a narrower one. An open model can be metered by "
        "whoever runs it. A closed model reaches T3 through a public benchmark and T2 only through its provider."), "note")

    r = section(r + 2, "4. Figures without a measurement (tier T4)")
    n, p = (known('%s,"%s"' % (kind, x))[1:] for x in ("derived", "placeholder"))
    page.merged("A%d" % r, "E%d" % r, '=({0})&" current models are calculated from their active parameters with the formula below, and "&({1})&" closed models '
                'carry the placeholder of their class."'.format(n, p), "label")
    page.height(r, 20)
    r += 1
    page.row(r, ["Formula for open models", "e_out = 1,000 × 2 × N ÷ (η × u) ÷ 3,600 × S", "Value", "Range", "Source"], ["head", "head", "head_num", "head_num", "head"])
    for key, name, words in (
            ("eta_hw", "η", "Operations an accelerator performs per joule"), ("utilisation_u", "u", "Share of its peak that an accelerator reaches while it serves"),
            ("serving_stack_s", "S", "Factor for the rest of the server and for idle time")):
        c = tables.constants()[key]
        span = "–" if c["low"] is None else '=%s&" to "&%s' % (CONSTANT.cell("low", key), CONSTANT.cell("high", key))
        r = row(r + 1, [name, words, "=" + refs.constant(key), span, c["source"]],
                ["label_strong", "label", "result", "result", "note"], [None, None, "0.0E+00" if key == "eta_hw" else "General", None, None]) - 1
    per_billion = "1000*2*1000000000/(%s*%s)/3600*%s" % tuple(refs.constant(x) for x in ("eta_hw", "utilisation_u", "serving_stack_s"))
    r += 1
    PLACES["per_billion"] = r
    page.row(r, ["1 billion active parameters", "N = 1,000,000,000 gives this energy per 1,000 output tokens, in Wh", "=" + per_billion, "–",
                 "The table holds the result with two significant figures. Total parameters decide how much memory a model needs, not the energy per token."],
             ["label_strong", "label", "result", "result", "note"], fmts=[None, None, NUMBER, None, None])
    page.height(r, 32)
    example = next(m for m in MODEL.rows if m["derived"] and m["status"] == "current")
    at = "MATCH(%s,%s,0)" % (text(example["model"]), MODEL.col("model"))
    r += 1
    PLACES["example"] = r
    page.row(r, ["Example: " + example["model"], '="The formula for "&%s&" billion active parameters. The Model Database holds the figure beside it."' % (
        "INDEX(%s,%s)" % (MODEL.col("params_active"), at)), "=INDEX(%s,%s)*%s" % (MODEL.col("params_active"), at, per_billion),
        "=INDEX(%s,%s)" % (MODEL.col("e_out"), at), "Value of the formula, then value of the table."],
        ["label_strong", "label", "result", "result", "note"], fmts=[None, None, NUMBER, NUMBER, None])
    page.height(r, 32)
    page.digits("C%d:D%d" % (r - 1, r))
    r += 2
    page.row(r, ["Class placeholder", "Used for closed models of this class", "Wh per 1,000 output tokens", "Low to high", "Source"],
             ["head", "head", "head_num", "head_num", "head"])
    page.height(r, 32)
    PLACES["anchors"] = r + 1
    band = refs.constant("band_t4")
    for key, name, words in ANCHORS:
        value = refs.constant(key)
        r = row(r + 1, [name, words, "=" + value, "=%s&\" to \"&%s" % (figures("(%s/%s)" % (value, band)), figures("(%s*%s)" % (value, band))),
                        tables.constants()[key]["source"]], ["label_strong", "label", "result", "result", "note"], [None, None, "0.00", None, None]) - 1
    r += 1
    page.merged("A%d" % r, "E%d" % r, "A placeholder stands for a measurement that does not exist. Two models that share one are not equally efficient. "
                "Nothing published tells them apart.", "plain_note")
    page.height(r, 18)

    r = section(r + 2, "5. Known limitations (FRAMEWORK.md §10)")
    PLACES["limitations"] = r
    for i, words in enumerate(documents.limitations(), 1):
        page.put("A%d" % r, i, "label_strong")
        page.merged("B%d" % r, "E%d" % r, words, "label")
        page.fit(r, [(words, sum(widths[1:]))], least=18)
        r += 1

    r = section(r + 1, "6. Sources (FRAMEWORK.md §11)")
    PLACES["sources"] = r
    before = None
    for group, words in documents.sources():
        page.put("A%d" % r, group if group != before else None, "label_strong")
        page.merged("B%d" % r, "E%d" % r, words, "label")
        page.fit(r, [(words, sum(widths[1:])), (group if group != before else "", widths[0])], least=18)
        before = group
        r += 1
    page.finish(area="A1:E%d" % (r - 1), landscape=True, freeze="A5", breaks=[PLACES[n] - 1 for n in "356"])


def _readable(value):
    """What a formula that only joins texts will roughly look like, for the row height."""
    if not isinstance(value, str) or not value.startswith("="):
        return value if isinstance(value, str) else ""
    return "".join(value.split('"')[1::2]) + " " * 24 if '"' in value else ""


# -------------------------------------------------------- Framework Comparison
def frameworks(book):
    widths = [32, 27, 20, 52, 66]
    page = Page(book, refs.FRAMEWORKS, widths, "about")
    page.heading("Framework Comparison", last="E", height=32, note=(
        "How GAIA relates to other frameworks, tools and standards. A row describes the relation. It does not claim that GAIA conforms to a standard or "
        "that anyone has certified it."))
    head = 5
    page.row(head, ["Framework", "Organisation", "Kind", "What it does", "Relation to GAIA"], "head")
    rows = tables.frameworks()
    for r, f in enumerate(rows, head + 1):
        values = [f["framework"], f["org"], f["type"], f["what"], f["relation"]]
        page.row(r, values, ["data_name"] + ["data"] * 4)
        page.fit(r, list(zip(values, widths)), size=10)
    r = head + len(rows) + 2
    page.merged("A%d" % r, "E%d" % r, "Standards GAIA builds on", "section")
    r += 1
    page.put("A%d" % r, "Standard", "head")
    page.merged("B%d" % r, "E%d" % r, "Role in GAIA", "head")
    for s in tables.standards():
        r += 1
        page.put("A%d" % r, s["name"], "data_name")
        page.merged("B%d" % r, "E%d" % r, s["note"][:1].upper() + s["note"][1:], "data")
        page.fit(r, [(s["name"], widths[0]), (s["note"], sum(widths[1:]))], size=10)
    page.finish(area="A1:E%d" % r, landscape=True, freeze="B%d" % (head + 1),
                table="A%d:E%d" % (head, head + len(rows)))


# ----------------------------------------------------- SDG & Reporting Map
def where():
    """{element of data/alignment.csv: up to two cells that hold the output}."""
    a = lambda key, column="C": assessment.at(key, column)
    rep = lambda key, column="C": "%s!$%s$%d" % (refs.REPORT, column, report.ROW[key])
    act = lambda key, column="E": "%s!$%s$%d" % (refs.MITIGATION, column, mitigation.ROW[key])
    plan = lambda key: "%s!$C$%d" % (refs.MITIGATION, mitigation.PLAN_ROW[key])
    # One line per deployment, in the order of tables.DEPLOYMENTS.
    path = lambda name, column: "%s!$%s$%d" % (refs.REPORT, column, report.ROW["paths"] + 1 + [d["id"] for d in tables.DEPLOYMENTS].index(name))
    months = "%s!$A$%d" % (refs.USAGE, usage.SUMMARY)
    return {
        "Target 6.4": [a("million_output_tokens_water"), months],
        "Target 7.3": [a("grade", "B"), plan("energy")],
        "Target 7.2": [a("carbon_market_kg"), act("clean_region")],
        "Target 8.4": [a("outcome_energy"), a("outcome_water")],
        "Target 9.4": [act("right_size", "A"), "%s!$A$%d" % (refs.MITIGATION, mitigation.FACT_ROW["accelerators"])],
        "Target 12.2": [inventory.total("e_mid"), inventory.total("water")],
        "Target 12.6": [rep("organisation", "A")],
        "Targets 13.2 / 13.3": [rep("total_carbon"), act("right_size", "A")],
        "GRI 302-1": [path("own", "E")],
        "GRI 302-2": [path("api", "E"), path("cloud", "E")],
        "GRI 302-3": [a("request_energy"), a("million_output_tokens_energy")],
        "GRI 302-4": [plan("energy"), months],
        "GRI 303-5": [rep("total_on"), rep("total_off")],
        "GRI 305-2": [path("own", "F"), path("own", "G")],
        "GRI 305-3": [path("api", "F"), rep("total_embodied")],
        "GRI 305-4": [a("sci_g_per_request"), a("million_output_tokens_sci")],
        "E1-5": [path("api", "E")],
        "E1-6": [path("api", "F"), path("api", "G")],
        "E1-4": [plan("energy"), "%s!$H$%d" % (refs.MITIGATION, mitigation.HEAD)],
        "E3-4": [rep("total_water"), rep("total_on")],
        "Cross-industry metrics": [rep("total_carbon"), a("sci_g_per_request")],
        "Climate & water questionnaires": [rep("total_carbon"), rep("part_5", "A")],
        "Near-term Scope 2/3 targets": [rep("total_carbon"), months],
        "Art. 53(1)(a), Annex XI": [ACT_PAGE],
        "Principles 7–9": [rep("organisation", "A"), "%s!$A$%d" % (refs.MITIGATION, mitigation.FACTS)],
    }


def alignment(book):
    widths = [30, 20, 40, 56, 27, 27]
    page = Page(book, refs.ALIGNMENT, widths, "about")
    page.heading("SDG & Reporting Map", last="F", height=46, note=(
        "Where a GAIA figure can be used in reporting on goals, standards and laws. The table does not say that a requirement is met. Compare each row with "
        "the text of the requirement that applies to you. The two columns on the right lead to the cell that holds the figure."))
    head = 5
    page.row(head, ["Framework", "Element", "Requirement", "GAIA output that supports it", "Where it stands", "And here"], "head")
    places = where()
    for r, a in enumerate(tables.alignment(), head + 1):
        if a["element"] not in places:
            raise SystemExit("build_workbook.py: data/alignment.csv has the element %r. Say in gaia/workbook/about.py, where(), which cell shows its output." % a["element"])
        values = [a["framework"], a["element"], a["requirement"], a["gaia_output"]]
        page.row(r, values, ["data_name", "data", "data", "data"])
        for column, target in zip("EF", places[a["element"]] + [None]):
            ref = "%s%d" % (column, r)
            if target is None:
                page.put(ref, None, "data")
            elif target.startswith("http"):
                page.link(ref, "Web page, view Act", url=target, kind="data")
            else:
                sheet, cell = target.split("!")
                cell = cell.replace("$", "")
                page.link(ref, "%s, cell %s" % (sheet.strip("'"), cell), sheet.strip("'"), cell, kind="data")
        page.fit(r, list(zip(values, widths)), size=10)
    end = head + len(places)
    page.finish(area="A1:F%d" % end, landscape=True, titles="%d:%d" % (head, head), freeze="B%d" % (head + 1), table="A%d:F%d" % (head, end))


# ------------------------------------------------------ Glossary and Changelog
def glossary(book):
    widths = [38, 18, 100]
    page = Page(book, refs.GLOSSARY, widths, "about")
    page.heading("Glossary", "Every technical term of this file, in plain words. The web page uses the same list.", last="C", height=18)
    head = 5
    page.row(head, ["Term", "Also written", "Meaning"], "head")
    terms = sorted(tables.glossary().values(), key=lambda t: t["term"].lower())
    for r, t in enumerate(terms, head + 1):
        page.row(r, [t["term"], t["short"] or None, t["text"]], ["data_name", "data", "data"])
        page.fit(r, [(t["term"], widths[0]), (t["text"], widths[2])], least=17, size=10)
    end = head + len(terms)
    page.finish(area="A1:C%d" % end, landscape=True, titles="%d:%d" % (head, head), freeze="B%d" % (head + 1), table="A%d:C%d" % (head, end))


def changelog(book):
    widths = [10, 13, 34, 112]
    page = Page(book, refs.CHANGELOG, widths, "about")
    page.heading("Changelog", "Taken from CHANGELOG.md when this file was built. A correction of a published number is listed there, never made in silence.",
                 last="D", height=18, back=False)
    page.link("C2", "Back to Start Here", refs.START)
    head = 5
    page.row(head, ["Version", "Date", "Part", "Change"], "head")
    rows = documents.history()
    for r, (version, date, part, words) in enumerate(rows, head + 1):
        page.row(r, [version, date, part, words], ["data_name", "data", "data", "data"])
        page.fit(r, [(part, widths[2]), (words, widths[3])], least=17, size=10)
    end = head + len(rows)
    page.finish(area="A1:D%d" % end, landscape=True, titles="%d:%d" % (head, head), freeze="A%d" % (head + 1), table="A%d:D%d" % (head, end))
