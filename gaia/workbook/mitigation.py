"""Mitigation: the ten levers applied to the use case of the Assessment.

The rules are those of web/js/levers.js: what a lever sets, what is suggested,
when it does not apply and when two figures must not be compared by size.
tests/test_workbook.py runs both and compares them.
"""

import re

from openpyxl.worksheet.datavalidation import DataValidation

from .. import tables
from . import refs
from .chain import CHAIN, on_assessment
from .lines import UNFINISHED
from .compare import HOST, OTHER_EVIDENCE, TWO_PLACEHOLDERS, SAME_PLACEHOLDER
from .layout import CHANGE, DASH, DATE, NUMBER, WHOLE, Page
from .refs import MODEL, REGION, TASK, figures, text

LEVERS = tables.mitigation()
SETS = {"right_size": "model", "reasoning_budget": "tokens", "clean_region": "region", "output_length": "tokens",
        "cache": "share", "sparse": "model"}
CACHE_TARGET = 0.8
NO_REGION = "Your region is not known, so the size of this change is not known either. Find out first where the model runs. "
NO_WATER = "The off-site water factor of your region is not known, so the size of the change in water is not known either. "
REGION_CHECK = {"api": "Possible only where your provider offers this model in that region.",
                "cloud": "Check first where your data may be processed.",
                "own": "Possible with new hardware, or when the work moves to a hosted service."}
EVIDENCE = {"measured": "Measured effect", "modelled": "Modelled effect", "not quantified": "Direction only",
            "no saving": "Better evidence, no saving", "manufacturer": "Manufacturer figure"}
# A measure can be proven in studies while the two figures of this case prove nothing.
ONLY_PLACEHOLDERS = "Two placeholders, no measurement"

HEAD, FIRST = 6, 7
ROW = {lever["id"]: FIRST + i for i, lever in enumerate(LEVERS)}
LAST = FIRST + len(LEVERS) - 1
PLAN = LAST + 2
PLAN_ROW = {key: PLAN + 2 + i for i, key in enumerate(("energy_month", "carbon_month", "water_month", "energy", "carbon", "grade"))}
FACTS = PLAN_ROW["grade"] + 3
FACT_ROW = {lever["id"]: FACTS + 2 + i for i, lever in enumerate(LEVERS)}
END = FACTS + 1 + len(LEVERS) + 2

COLUMN = {"lever": "A", "suggested": "B", "mine": "C", "energy": "D", "carbon": "E", "water": "F", "chosen": "G",
          "owner": "H", "target": "I", "review": "J", "note": "K",
          "used": "M", "why": "N", "pos": "O", "e_out": "P", "t_out": "Q", "share": "R", "ci": "S", "ewif": "T",
          "energy_wh": "U", "carbon_g": "V", "water_ml": "W", "comparable": "X", "counts": "Y", "text": "Z", "evidence": "AA"}
WIDTHS = [30, 27, 27, 14, 12, 12, 10, 17, 24, 13, 60, 3] + [14] * 15
NAMES = {"used": "Setting used", "why": "Why it does not apply", "pos": "Row in the table", "e_out": "Wh per 1,000 output tokens",
         "t_out": "Output tokens", "share": "Cached share", "ci": "CI (g/kWh)", "ewif": "EWIF (L/kWh)", "energy_wh": "Energy (Wh)",
         "carbon_g": "Carbon (g)", "water_ml": "Water (mL)", "comparable": "Sizes can be compared", "counts": "Part of the plan",
         "text": "In words", "evidence": "Kind of evidence"}
NAME = re.compile(r"\{([a-z0-9_:]+)(?:\.(low|high))?\}")


def cell(lever, key, sheet=False):
    at = "$%s$%d" % (COLUMN[key], ROW[lever])
    return "%s!%s" % (refs.MITIGATION, at) if sheet else at


def column(key):
    """The cells of all measures, for other sheets. As inventory.col, it runs from
    the header to the empty row below."""
    return "{0}!${1}${2}:${1}${3}".format(refs.MITIGATION, COLUMN[key], HEAD, LAST + 1)


# Marked, but not part of the plan: the Note says why. The header is taken off.
IDLE = '(COUNTA({0})-1-COUNTIF({0},"No")-SUM({1}))'.format(column("chosen"), column("counts"))


def fill(template, lever):
    """{name} is a cell of this lever, {a:name} a step of the Assessment."""
    def one(m):
        name, side = m.group(1), m.group(2)
        if name.startswith("a:"):
            return CHAIN.cell(name[2:] + ("." + side if side else ""))
        return refs.constant(name[2:]) if name.startswith("k:") else cell(lever, name)
    return NAME.sub(one, template)


# ------------------------------------------------------------------ the rules
def suggestion(lever):
    """(formula of the suggested setting or a dash, formula of the reason why not)."""
    pos = CHAIN.cell("pos_model")
    model = on_assessment("model")
    if lever in ("right_size", "sparse"):
        new = MODEL.at("smaller" if lever == "right_size" else "sparse", pos)
        cls, found = MODEL.at("cls", pos), refs.locate(new, MODEL.col("model"))
        # In a row of the user the name can be anything, or name an unfinished row.
        known = 'IF(%s=0,FALSE,%s="OK")' % (found, MODEL.at("check", found))
        less = 'IF(%s="",0,IF(%s,IF(%s<{a:e_out},1,0),0))' % (new, known, MODEL.at("e_out", found))
        if lever == "right_size":
            why = ('IF({new}="",IF({cls}="Tiny",{model}&" is already in the smallest capability class.",{own}),'
                   '"No saving here: "&{new}&", one class smaller, does not use less energy per token than this model.")').format(
                new=new, cls=cls, model=model, own=text("There is no suggestion for a row of your own. Choose a smaller model to compare it with."))
        else:
            why = ('IF({pos}>={yellow},{own},"No sparse model in the "&LOWER({cls})&" class uses less energy than this one.")').format(
                pos=pos, yellow=MODEL.own - MODEL.first + 1, cls=cls,
                own=text("There is no suggestion for a row of your own. Choose a sparse model to compare it with."))
        why = 'IF(%s="",%s,IF(%s,%s,"“"&%s&"” cannot be suggested: the Model Database has no complete row with this name. Correct the row of "&%s&"."))' % (
            new, why, known, why, new, model)
        return "IF(%s=1,%s,%s)" % (less, new, text(DASH)), why
    if lever == "clean_region":
        clean = "{a:clean_region}"
        cleanest = "MIN(%s)" % REGION.col("ci_ok")
        return "IF({a:ci}>%s,%s,%s)" % (cleanest, clean, text(DASH)), text("This is already the cleanest grid in the table.")
    if lever == "reasoning_budget":
        least = TASK.cell("out_min", "R", by="code")
        return "IF({a:tokens_out}>%s,%s,%s)" % (least, least, text(DASH)), text("This use case has no long reasoning output to cap.")
    if lever == "output_length":
        return "IF({a:tokens_out}>=2,ROUND({a:tokens_out}/2,0),%s)" % text(DASH), text("The output is already minimal.")
    if lever == "cache":
        return ("IF(AND({a:tokens_in}>0,{a:cache}<%g),%g,%s)" % (CACHE_TARGET, CACHE_TARGET, text(DASH)),
                'IF({a:tokens_in}>0,%s,%s)' % (text("The cached share is already 80% or more."), text("There is no input to cache.")))
    tier, openness = "{a:tier}", MODEL.at("openness", pos)
    if lever == "meter":
        return None, 'IF({t}="T1",{m},IF({o}="closed",{c},IF(AND({o}="unknown",{{a:kind}}="placeholder"),{f},"")))'.format(
            t=tier, o=openness, m=text("This figure is already a measurement."),
            c=text("Closed weights: only the provider can meter this model (§4.8)."), f=text("Find out first which model this is."))
    if lever == "disclosure":
        return None, 'IF({t}="T1",{m},IF({t}="T2",{d},""))'.format(
            t=tier, m=text("This figure is already a measurement."), d=text("The provider already discloses this figure."))
    return None, '""'


def problem_of(kind):
    """What is wrong with a setting the user typed, or an empty text."""
    if kind == "model":
        return 'IF({mine}="","",IF({pos}=0,"“"&{mine}&"” is not in the Model Database. Choose one from the list.",IF(%s<>"OK",%s,"")))' % (MODEL.at("check", "{pos}"), text(UNFINISHED % ("model", refs.MODELS)))
    if kind == "region":
        return 'IF({mine}="","",IF({pos}=0,"“"&{mine}&"” is not in the region table. Choose one from the list.",IF(%s<>"OK",%s,"")))' % (REGION.at("check", "{pos}"), text(UNFINISHED % ("region", refs.REGIONS)))
    limits = (1, 1e9, "Enter 1 to 1 billion output tokens per request.") if kind == "tokens" else (0, 1, "The cached share lies between 0 and 100%.")
    return 'IF(OR({mine}="",%s),"",%s)' % (refs.is_number("{mine}", *limits[:2]), text(limits[2]))


def size_known(quantity, comparable, kind):
    """Whether a change has a size. An own carbon intensity on the Assessment
    settles carbon, and only an own water factor settles water."""
    if kind == "region" and quantity == "water":
        return CHAIN.cell("water_open") + "=0"
    return comparable + "=1"


def narrowing(tier):
    """How a better source narrows the energy interval, as a factor. The preview
    of version 3.0 adds the logarithms of the other factors in quadrature."""
    now = "EXP(({a:w_energy.low}+{a:w_energy.high})/2)"
    side = lambda s: "SQRT(LN({k:band_%s})^2+{a:u_k.%s}^2+{a:u_pue.%s}^2)" % (tier.lower(), s, s)
    then = "EXP((%s+%s)/2)" % (side("low"), side("high"))
    return now, then


TYPED = ("mine", "chosen", "owner", "target", "review")
MARK = 'IF(OR({chosen}="",{chosen}="Yes",{chosen}="No"),"","Write Yes in the column Chosen, or leave it blank. ")&'


def reason(why):
    """The reason `why` a measure is not used, after what is wrong with the cells of its row."""
    return 'IF(%s,IF(%s,%s,%s),%s)' % (
        refs.in_place([("{%s}" % key, "", "%s$%d" % (COLUMN[key], HEAD)) for key in TYPED]),
        refs.holds_error(*("{%s}" % key for key in TYPED)), text(refs.ERROR_ROW), why, text(refs.CUT_ROW))


def templates(lever):
    kind = SETS.get(lever)
    evidence = text(EVIDENCE[next(x["evidence_type"] for x in LEVERS if x["id"] == lever)])
    # Counted only when nothing speaks against it, so a cell with an error value is not read.
    counts = 'IF({why}<>"",0,IF({chosen}="Yes",1,0))'
    base = {"e_out": "{a:e_out}", "t_out": "{a:tokens_out}", "share": "{a:cache}", "ci": "{a:ci}", "ewif": "{a:ewif}"}
    suggested, why = suggestion(lever)
    ready = "{a:ok}=1"
    if not kind:
        note = {"batch": text("Not calculated: direction only. No effect size has a recorded source."),
                "accelerators": text("Not calculated: the provider decides. Ask for it when you talk to the vendor.")}.get(lever)
        if lever in ("meter", "disclosure"):
            now, then = narrowing("T1" if lever == "meter" else "T2")
            note = ('"It saves no energy. The bounds would narrow from a factor of "&%s&" to a factor of "&%s&" around the central value. '
                    'This counts every factor, as part 9 of the Assessment does."') % (figures(now), figures(then))
        return {"why": 'IF(%s,%s,"")' % (ready, reason(why)),
                "note": 'IF(%s,IF({why}<>"",{why},%s%s),%s)' % (ready, MARK, note, text("Correct the Assessment first.")),
                "counts": "IF(%s,%s,0)" % (ready, counts), "evidence": evidence,
                "text": '""', "energy": text(DASH), "carbon": text(DASH), "water": text(DASH)}
    out = {
        "suggested": "IF(%s,%s,%s)" % (ready, suggested, text(DASH)),
        "used": 'IF(ISERROR({mine}),%s,IF({mine}="",{suggested},{mine}))' % text(DASH),
        "why": 'IF(%s,%s,%s)' % (ready, reason('IF({mine}="",IF({suggested}=%s,%s,""),%s)' % (text(DASH), why, problem_of(kind))),
                                 text("Correct the Assessment first.")),
        "evidence": evidence,
    }
    if kind in ("model", "region"):
        table = MODEL if kind == "model" else REGION
        out["pos"] = refs.locate("{used}", table.col("model" if kind == "model" else "region"))
    if kind == "model":
        base["e_out"] = MODEL.at("e_out", "{pos}")
        new_kind, now_kind = MODEL.at("kind", "{pos}"), "{a:kind}"
        same = "TRIM({used})=TRIM(%s)" % on_assessment("model")
        out["comparable"] = 'IF({why}<>"",0,IF(OR(AND(%s,{a:kind}<>"own"),%s=%s),1,0))' % (same, new_kind, now_kind)
        host = 'IF(AND(%s="open",%s<>"open"),%s,"")' % (MODEL.at("openness", "{pos}"), MODEL.at("openness", CHAIN.cell("pos_model")), text(" " + HOST))
        both = 'IF({e_out}={a:e_out},%s,%s)' % (text(SAME_PLACEHOLDER), text(TWO_PLACEHOLDERS))
        note = 'IF(%s,"Same model as now.",IF({comparable}=0,%s,IF(%s="placeholder",%s,"")))&%s' % (same, text(OTHER_EVIDENCE), now_kind, both, host)
        other = cell({"right_size": "sparse", "sparse": "right_size"}[lever], "counts")
        note = 'IF(AND({counts}=1,%s=1),"Only one new model fits into a plan. Keep one of the two measures. ","")&%s' % (other, note)
        out["evidence"] = 'IF({why}<>"",%s,IF(AND(NOT(%s),%s="placeholder",%s="placeholder"),%s,%s))' % (
            evidence, same, new_kind, now_kind, text(ONLY_PLACEHOLDERS), evidence)
        out["text"] = on_assessment("model") + '&" → "&{used}'
    elif kind == "region":
        base["ci"], base["ewif"] = REGION.at("ci", "{pos}"), REGION.at("ewif", "{pos}")
        # Where the model runs now is not known, so nobody can say how much a move
        # to a cleaner grid would save. The first deployment stands in for a blank.
        out["comparable"] = 'IF({why}<>"",0,1-{a:region_open})'
        check = text(REGION_CHECK[tables.DEPLOYMENTS[0]["id"]])
        for d in tables.DEPLOYMENTS[1:]:
            check = "IF(TRIM(%s)=%s,%s,%s)" % (on_assessment("deployment"), text(d["name"]), text(REGION_CHECK[d["id"]]), check)
        note = 'IF({a:region_open}=1,%s,IF({a:water_open}=1,%s,""))&%s' % (text(NO_REGION), text(NO_WATER), check)
        now = 'IF(%s="",TRIM(%s),"Own value")' % (on_assessment("own_ci"), on_assessment("region"))
        out["text"] = '%s&" ("&{a:ci}&" g/kWh) → "&TRIM({used})&" ("&{ci}&" g/kWh)"' % now
    elif kind == "tokens":
        # Two levers bound the output length. Neither can make it longer.
        base["t_out"] = "MIN({a:tokens_out},{used})"
        note = ('IF({a:reasoning}="always","This model always reasons. Its budget can be limited, not switched off.","")'
                if lever == "reasoning_budget" else '""')
        note = ('IF({used}>={a:tokens_out},"This is not below the "&FIXED({a:tokens_out},0)&" output tokens of today, so it changes nothing.",%s)' % note)
        out["text"] = 'FIXED({a:tokens_out},0)&" → "&FIXED({used},0)&" output tokens per request"'
    else:
        # A target below the share of today takes nothing out of the cache.
        base["share"] = "MAX({a:cache},{used})"
        note = 'IF({used}<={a:cache},"This is not above the share of today, so it saves nothing.",%s)' % text("Use your measured hit rate where you have one.")
        out["text"] = 'FIXED(100*{a:cache},0)&"% → "&FIXED(100*{used},0)&"% of the input served from the prompt cache"'
    for key, value in base.items():
        out[key] = 'IF({why}<>"",%s,%s)' % (text(DASH), value)
    out["energy_wh"] = 'IF({why}<>"",%s,{e_out}*({t_out}+{a:tokens_in}*(1-{share})/{k:k_in})/1000*{a:pue})' % text(DASH)
    out["carbon_g"] = 'IF({why}<>"",%s,{energy_wh}*{ci}/1000)' % text(DASH)
    out["water_ml"] = 'IF({why}<>"",%s,{energy_wh}/{a:pue}*{a:wue}+{energy_wh}*{ewif})' % text(DASH)
    out["text"] = 'IF({why}<>"","",%s)' % out["text"]
    for key, now, before in (("energy", "{energy_wh}", "{a:energy_wh}"), ("carbon", "{carbon_g}", "{a:carbon_g_per_request}"),
                             ("water", "{water_ml}", "{a:water_ml_per_request}")):
        change = refs.change(now, before)
        if kind in ("model", "region"):
            change = refs.change_shown(now, before, size_known(key, "{comparable}", kind))
        out[key] = 'IF({why}<>"",%s,%s)' % (text(DASH), change)
    out["note"] = 'IF({why}<>"",{why},%s%s)' % (MARK, note)
    out["counts"] = counts
    return out


# ------------------------------------------------------------------- the sheet
def write(book):
    page = Page(book, refs.MITIGATION, WIDTHS, "work")
    page.heading("Mitigation: what to change, and what it would do", back=False, last="K", height=46, note=(
        "Ten measures in the order of FRAMEWORK.md §6. The changes are calculated for the use case on the sheet Assessment, one measure "
        "at a time. A blank cell in the column “My setting” means the suggested setting. Choose the measures you will take and give each an "
        "owner, a target and a review date: the Report takes them over. Not every effect is measured, so read the kind of evidence below."))
    page.link("B2", "Back to Start Here", refs.START)
    page.link("C2", "Go to the Assessment", refs.ASSESSMENT)
    page.link("H2", "Go to the evidence", refs.MITIGATION, "A%d" % FACTS)
    page.merged("A4", "K4", (
        '=IF({ok}=1,"For: "&IF({name}="","the use case on the Assessment",{name})&", "&{model}&", "&{region}&", "&FIXED({out},0)&" output tokens per request.",'
        '"The Assessment has a problem, so nothing can be calculated here. "&{first})').format(
        ok=CHAIN.cell("ok"), name=on_assessment("name"), model=on_assessment("model"), region=on_assessment("region"),
        out=CHAIN.cell("tokens_out"), first=CHAIN.cell("first_problem")), "status")
    page.alert("A4:K4", "%s<>1" % CHAIN.cell("ok"))
    page.height(4, 20)
    _levers(page)
    _plan(page)
    _facts(page)
    page.finish(area="A1:K%d" % END, landscape=True, freeze="B%d" % FIRST, breaks=(FACTS - 1,))


def _levers(page):
    page.merged("A5", "K5", "1. What each measure would do per request, and what you decide", "section")
    page.row(HEAD, ["Measure", "Suggested setting", "My setting (optional)", "Energy", "Carbon", "Water", "Chosen", "Owner",
                    "Target", "Review date", "Note"], ["head"] * 3 + ["head_num"] * 3 + ["head"] * 5)
    page.height(HEAD, 24)
    for key, name in NAMES.items():
        page.put("%s%d" % (COLUMN[key], HEAD), name, "working")
    page.merged("M5", "AA5", "Working columns. Nothing to fill in here.", "note")
    for lever in LEVERS:
        key, r = lever["id"], ROW[lever["id"]]
        kind, made = SETS.get(key), templates(key)
        fmt = {"tokens": WHOLE, "share": "0%"}.get(kind)
        put = lambda name, look, form=None: page.put(cell(key, name).replace("$", ""), "=" + fill(made[name], key) if name in made else None, look, form)
        page.put("A%d" % r, "%d. %s" % (lever["rank"], lever["short"]), "label_strong")
        if kind:
            put("suggested", "result_text", fmt)
            page.put("C%d" % r, None, "optional", fmt)
        else:
            page.put("B%d" % r, "No setting", "note")
            page.put("C%d" % r, None, "note")
        for name in ("energy", "carbon", "water"):
            put(name, "result", CHANGE)
        page.put("G%d" % r, None, "input")
        page.put("H%d" % r, None, "optional")
        page.put("I%d" % r, None, "optional", refs.AS_TYPED)
        page.put("J%d" % r, None, "optional", DATE)
        put("note", "note")
        for name in NAMES:
            put(name, "working")
        page.height(r, 58 if kind in ("model", "region") else 46 if key in ("meter", "disclosure") else 32)
        ref = "C%d" % r
        if kind == "model":
            page.choose(ref, MODEL.col("model"), "Choose a model from the list, or leave the cell blank.", "New model")
        elif kind == "region":
            page.choose(ref, REGION.col("region"), "Choose a region from the list, or leave the cell blank.", "New region")
        elif kind == "tokens":
            page.limit(ref, 1, 1e9, "Enter 1 to 1 billion output tokens per request.", "Output tokens per request")
        elif kind == "share":
            page.limit(ref, 0, 1, "The cached share lies between 0 and 100%.", "Cached share")
    page.choose("G%d:G%d" % (FIRST, LAST), ("Yes", "No"), "Choose Yes, or leave the cell blank.", "Part of the plan")
    rule = DataValidation(type="date", operator="between", formula1="36526", formula2="109574", allow_blank=True)
    page._rule(rule, "Enter a date, for example 30 June 2027.", "Review date", "When you will check whether the target is reached.")
    rule.add("J%d:J%d" % (FIRST, LAST))
    page.hint("I%d:I%d" % (FIRST, LAST), "Target", "For example: -20% by June. The cell keeps what you type, so it calculates no formula.")


def _plan(page):
    page.merged("A%d" % PLAN, "K%d" % PLAN, "2. All chosen measures together", "section")
    head = PLAN + 1
    page.row(head, ["Quantity", "Now", "With the chosen measures", "Change"], ["head", "head_num", "head_num", "head_num"])
    page.merged("E%d" % head, "K%d" % head, "Note", "head")
    count = lambda key: cell(key, "counts")
    models = ("right_size", "sparse")
    conflict = "AND(%s=1,%s=1)" % tuple(count(m) for m in models)
    pick = lambda lever, name, other: "IF(%s=1,%s,%s)" % (count(lever), cell(lever, name), other)
    a = lambda key: CHAIN.cell(key)
    e_out = pick("sparse", "e_out", pick("right_size", "e_out", a("e_out")))
    t_out = "MIN(%s,%s,%s)" % (a("tokens_out"), pick("reasoning_budget", "used", a("tokens_out")), pick("output_length", "used", a("tokens_out")))
    share = pick("cache", "share", a("cache"))
    ci, ewif = (pick("clean_region", x, a(x)) for x in ("ci", "ewif"))
    r = PLAN_ROW
    usable = "AND(%s=1,NOT(%s))" % (a("ok"), conflict)
    energy = "%s*(%s+%s*(1-%s)/%s)/1000*%s" % (e_out, t_out, a("tokens_in"), share, refs.constant("k_in"), a("pue"))
    e = "$C$%d" % r["energy"]
    month = a("requests") + "/1000"

    def size(quantity):
        """The size of the change is known when it is for every chosen lever that
        moves this quantity."""
        return "AND(%s)" % ",".join('OR(%s=0,%s,%s="no change")' % (count(m), size_known(quantity, cell(m, "comparable"), SETS[m]), cell(m, quantity))
                                    for m in models + ("clean_region",))

    rows = [
        ("energy_month", "Energy per month (kWh)", a("energy_month_kwh"), "%s*%s" % (e, month), "energy"),
        ("carbon_month", "Carbon per month, location-based (kg CO2e)", a("carbon_kg"), "%s*%s*%s/1000" % (e, month, ci), "carbon"),
        ("water_month", "Water per month (L)", a("water_l"), "(%s/%s*%s+%s*%s)*%s" % (e, a("pue"), a("wue"), e, ewif, month), "water"),
        ("energy", "Energy per request (Wh)", a("energy_wh"), energy, "energy"),
        ("carbon", "Carbon per request, location-based (g CO2e)", a("carbon_g_per_request"), "%s*%s/1000" % (e, ci), "carbon")]
    for key, label, now, then, quantity in rows:
        page.put("A%d" % r[key], label, "label")
        page.put("B%d" % r[key], refs.guarded(a("ok") + "=1", now), "result", NUMBER)
        page.put("C%d" % r[key], refs.guarded(usable, then), "result_strong", NUMBER)
        shown = refs.change_shown("$C$%d" % r[key], "$B$%d" % r[key], size(quantity))
        page.put("D%d" % r[key], refs.guarded(usable, shown), "result", CHANGE)
    page.put("A%d" % r["grade"], "Energy grade", "label")
    bands = [TASK.at(x, a("pos_task")) for x in "abcd"]
    page.put("B%d" % r["grade"], refs.guarded(a("ok") + "=1", a("grade")), "grade")
    page.put("C%d" % r["grade"], refs.guarded(usable, refs.grade_of(e, bands)), "grade")
    page.put("D%d" % r["grade"], None, "result")
    page.grades("B%d:C%d" % (r["grade"], r["grade"]))
    page.digits("B%d:C%d" % (r["energy_month"], r["carbon"]))
    # Without the name of this sheet, a copy of it speaks of its own measures.
    here = lambda formula: formula.replace(refs.MITIGATION + "!", "")
    page.merged("E%d" % r["energy_month"], "K%d" % r["grade"], (
        '=IF({idle}=0,"",IF({idle}=1,"1 chosen measure is left out.",{idle}&" chosen measures are left out.")&" The column Note says why. ")&IF({conflict},"Two chosen measures change the model. Only one new model fits into a plan: keep one of the two.",IF(SUM({all})=0,'
        '"No measure is part of the plan yet, so both columns are the same.",IF({sized}=0,IF({unknown}=0,"The chosen measures bring better evidence and save no energy, so both columns are the same.",'
        '"The effect of the chosen measures is not calculated, so both columns are the same."),'
        '"The measures with a calculated effect are taken together, so this can be less than the sum of '
        'the single effects."&IF({size},""," The size of one of them is not known, so only the direction is shown."))))').format(
        conflict=conflict, idle=here(IDLE), all=here(column("counts")), sized="+".join(count(m) for m in SETS), size=size("carbon"),
        unknown="+".join(count(x["id"]) for x in LEVERS if x["id"] not in SETS and x["evidence_type"] != "no saving")), "note")


def _facts(page):
    page.merged("A%d" % FACTS, "K%d" % FACTS, "3. What each measure is and what the evidence says", "section")
    head = FACTS + 1
    spans = [("A", "A", "Measure"), ("B", "C", "What it means"), ("D", "D", "Who decides"), ("E", "E", "Acts on"),
             ("F", "G", "Kind of evidence"), ("H", "J", "Effect"), ("K", "K", "Source")]
    for a, b, label in spans:
        page.merged("%s%d" % (a, head), "%s%d" % (b, head), label, "head")
    for lever in LEVERS:
        r = FACT_ROW[lever["id"]]
        values = ["%d. %s" % (lever["rank"], lever["short"]), lever["lever"], lever["who"], lever["acts_on"],
                  EVIDENCE[lever["evidence_type"]], lever["effect"], lever["evidence"]]
        for (a, b, _), value in zip(spans, values):
            page.merged("%s%d" % (a, r), "%s%d" % (b, r), value, "data_name" if a == "A" else "data")
        page.height(r, 17)
    page.merged("A%d" % END, "K%d" % END, (
        "Measured: the effect comes from published measurements. Modelled: it follows from the equations of GAIA. Direction only: no effect "
        "size has a recorded source. Better evidence: the measure saves nothing and narrows the bounds. Manufacturer figure: from the maker of "
        "the hardware."), "plain_note")
    page.height(END, 30)
