"""One wrong cell at a time, and the message that it has to cause.

A new rule in gaia/validate.py needs a new line in rules(). tests/test_validate.py
runs them all and names the rules that no line here breaks.
"""

from common import cells, csv_rows, drop
from gaia import tables, validate


def energy(value, low, high, **more):
    return dict(wh_per_1k_output_tokens_it=value, wh_low=low, wh_high=high, **more)


def one_of(what, fits):
    """The name of the last current row that fits. Which one it is does not matter."""
    rows = [r["model"] for r in csv_rows("models") if r["status"] == "current" and fits(r)
            and r["model"] != tables.DEFAULTS["model"]]
    if not rows:
        raise SystemExit("tests/broken_tables.py needs a current row in models.csv: %s" % what)
    return rows[-1]


def placeholder(cls, wh):
    return lambda r: (r["capability_class"] == cls and r["basis"].startswith("Class anchor")
                      and float(r["wh_per_1k_output_tokens_it"]) == wh)


TERRA = one_of("a placeholder of the class Mid", placeholder("Mid", 0.3))
SOL = one_of("a placeholder of the class Frontier at 1.2", placeholder("Frontier", 1.2))
KIMI = one_of("a mixture of experts calculated from its parameters",
              lambda r: r["architecture"] == "MoE" and "eta=1.4e12" in r["basis"])


def rules():
    """(table, change, [words of every message it has to cause])."""
    k = "constants.csv 'k_in'"
    yield "constants", cells("k_in", low=""), [(k, "both bounds or neither")]
    yield "constants", cells("k_in", high=""), [(k, "both bounds or neither")]
    yield "constants", cells("k_in", low="11"), [(k, "do not bracket")]
    yield "constants", cells("k_in", high="9.99"), [(k, "do not bracket")]

    row = "models.csv '%s'" % TERRA
    yield "models", cells(TERRA, wh_low="0.31"), [(row, "do not bracket"), (row, "low bound", "narrower", "T4"),
                                                  (row, "low bound", "T4 row is 0.1")]
    yield "models", cells(TERRA, wh_high="0.29"), [(row, "do not bracket"), (row, "high bound", "narrower", "T4"),
                                                   (row, "high bound", "T4 row is 0.9")]
    yield "models", cells(TERRA, **energy("0", "0", "0")), [(row, "above zero")]
    yield "models", cells(TERRA, wh_low="0"), [(row, "above zero")]
    yield "models", cells(TERRA, **energy("-0.3", "-0.9", "-0.1")), [(row, "above zero")]
    yield "models", cells(TERRA, tier="T5"), [(row, "tier must be one of", "'T5'")]
    yield "models", cells(TERRA, tier="t4"), [(row, "tier must be one of", "'t4'")]
    # A band that is wide on one side only is not a T4 band (ENG-07).
    yield "models", cells(TERRA, wh_low="0.3"), [(row, "low bound", "narrower", "×/÷ 3"),
                                                 (row, "low bound", "T4 row is 0.1")]
    yield "models", cells(TERRA, wh_high="0.3"), [(row, "high bound", "narrower", "×/÷ 3"),
                                                  (row, "high bound", "T4 row is 0.9")]
    for tier, below in (("T1", "1.14"), ("T2", "1.49"), ("T3", "1.99")):
        plain = dict(basis="Measured", tier=tier)
        yield "models", cells(TERRA, **energy("1", "0.1", below, **plain)), [(row, "high bound", "narrower", tier)]
        yield "models", cells(TERRA, **energy("1", "0.9", "9", **plain)), [(row, "low bound", "narrower", tier)]
    yield "models", cells(KIMI, architecture="Mixture"), [("models.csv '%s'" % KIMI, "architecture", "'Mixture'")]
    yield "models", cells(TERRA, openness="Open"), [(row, "openness", "'Open'")]
    for context in ("128000", "128k", "128 K", "1.2.3M", ".M"):
        yield "models", cells(TERRA, context_window=context), [(row, "context_window", repr(context))]
    yield "models", cells(TERRA, status="retired"), [(row, "status", "'retired'")]
    for name in (KIMI, TERRA):
        yield "models", cells(name, capability_class="Large"), [
            ("models.csv '%s'" % name, "capability_class must be one of", "'Large'")]
    year, month = int(tables.VERSION_DATE[:4]), tables.VERSION_DATE[:7]
    for column in ("vintage", "released"):
        for text in ("Sept 2026", "2026-13", "2026-02-30", "2026-9", "09/2026", "2026-09-03 to 2026-10", "26", "Q3"):
            yield "models", cells(TERRA, **{column: text}), [(row, column, "must be a date", repr(text))]
        for text in (str(year + 1), "%d-01" % (year + 1), "%d-01-01" % (year + 1), month + "-31"):
            if text > tables.VERSION_DATE:
                yield "models", cells(TERRA, **{column: text}), [(row, column, text, "after the date of this version")]
    yield "models", cells(TERRA, released=""), [(row, "released", "must be a date")]
    yield "models", cells(TERRA, reasoning_mode="sometimes"), [(row, "reasoning_mode", "'sometimes'")]
    yield "models", cells(TERRA, wh_low="0.09"), [(row, "low bound", "T4 row is 0.1", "0.09")]
    yield "models", cells(TERRA, wh_high="1.0"), [(row, "high bound", "T4 row is 0.9", "stores 1")]
    yield "models", cells(TERRA, tier="T3"), [(row, "placeholder is T4 by definition")]
    yield "models", cells(TERRA, **energy("0.6", "0.2", "1.8")), [(row, "anchor for Mid", "0.3", "0.6")]
    yield "models", cells(SOL, **energy("12", "4", "36")), [
        ("models.csv '%s'" % SOL, "anchor for Frontier", "1.2 or 0.8", "12")]

    row = "models.csv '%s'" % KIMI
    old = next(r for r in csv_rows("models") if r["model"] == KIMI)
    total, active = old["params_total_b"], old["params_active_b"]
    yield "models", cells(KIMI, params_total_b=active, params_active_b=active), [(row, "fewer active than total")]
    yield "models", cells(KIMI, params_total_b=active, params_active_b=total), [
        (row, "fewer active than total"), (row, "basis says A=" + active, total)]
    ten = [("%.4g" % (10 * float(old[c]))) for c in ("wh_per_1k_output_tokens_it", "wh_low", "wh_high")]
    yield "models", cells(KIMI, **energy(*ten)), [(row, "A=" + active, "implies", ten[0])]
    yield "models", cells(KIMI, tier="T3"), [(row, "physics-derived", "T4")]
    yield "models", cells(KIMI, params_active_b="", params_total_b="-5"), [(row, "parameters", "above zero")]
    # A modelled value has to say where it comes from (§4.5).
    for basis in ("Modelled from the size", "T4-physics(A=?): to be checked", "T4-physics(A=0)", "T4-physics(A=1.2.3)"):
        yield "models", cells(KIMI, basis=basis), [(row, "basis", "T4-physics(A=...)", "Class anchor")]
    # What a basis repeats has to be what constants.csv says.
    said = old["basis"]
    assert all(x in said for x in ("S=1.7", "eta=1.4e12", "u=0.3")), said
    for before, after, key in (("S=1.7", "S=1.2", "serving_stack_s"), ("eta=1.4e12", "eta=1.4e13", "eta_hw"),
                               ("u=0.3", "u=0.5", "utilisation_u")):
        yield "models", cells(KIMI, basis=said.replace(before, after)), [(row, "the basis says", key)]
    llama = next(r for r in csv_rows("models") if "S = 1.7" in r["basis"])
    yield "models", cells(llama["model"], basis=llama["basis"].replace("S = 1.7", "S = 2")), [
        ("models.csv %r" % llama["model"], "the basis says 2", "serving_stack_s")]
    # A row that converts a published figure has to store about that result.
    for r in csv_rows("models"):
        if validate.converted(r["basis"]):
            ten = [("%.4g" % (factor * float(r[c]))) for factor in (10, 0.1) for c in
                   ("wh_per_1k_output_tokens_it", "wh_low", "wh_high")]
            for wrong in (ten[:3], ten[3:]):
                yield "models", cells(r["model"], **energy(*wrong)), [
                    ("models.csv %r" % r["model"], "basis converts to", wrong[0])]

    france, now = "regions.csv 'France'", next(r for r in csv_rows("regions") if r["region"] == "France")
    ci, ewif = float(now["ci_location_gco2_kwh"]), float(now["ewif_l_kwh"])
    for what, wrong in (("carbon intensity", dict(ci_low="%g" % (ci + 1))), ("carbon intensity", dict(ci_high="%g" % (ci - 1))),
                        ("EWIF", dict(ewif_low="%g" % (ewif + 0.1))), ("EWIF", dict(ewif_high="%g" % (ewif - 0.1)))):
        yield "regions", cells("France", **wrong), [(france, what, "do not bracket")]
    for wrong in (dict(ci_low="0"), dict(ewif_low="-0.1")):
        yield "regions", cells("France", **wrong), [(france, "must be positive")]
    yield "regions", cells("France", vintage="Ember 2024"), [(france, "start with a year", "'Ember 2024'")]
    old_year = str(int(tables.VERSION_DATE[:4]) - 5)
    yield "regions", cells("France", vintage=old_year), [(france, "months old", "36")]
    yield "regions", cells("France", vintage=str(year + 1)), [(france, "after the date of this version")]

    place, legacy = "facilities.csv 'On-premises (legacy)'", "On-premises (legacy)"
    pue = float(next(r for r in csv_rows("facilities") if r["profile"] == legacy)["pue"])
    for wrong in (dict(pue_low="%g" % (pue + 0.1)), dict(pue_high="%g" % (pue - 0.1))):
        yield "facilities", cells(legacy, **wrong), [(place, "PUE", "do not bracket")]
    for wrong in (dict(wue_low="9"), dict(wue_high="0.01")):
        yield "facilities", cells(legacy, **wrong), [(place, "WUE", "do not bracket")]
    yield "facilities", cells(legacy, pue_low="0.99"), [(place, "PUE below 1.0")]
    yield "facilities", cells(legacy, wue_low="-0.1"), [(place, "WUE below 0")]

    std = "grading.csv 'Standard'"
    yield "grading", cells("Heavy", class_code="S"), [("grading.csv", "duplicate class code 'S'"),
                                                      ("grading.csv", "class code 'H' is missing")]
    yield "grading", cells("Heavy", class_code="X"), [("grading.csv 'Heavy'", "class_code must be one of", "'X'"),
                                                      ("grading.csv", "class code 'H' is missing")]
    yield "grading", cells("Standard", grade_a_max_wh="0"), [(std, "increase from A to D")]
    yield "grading", cells("Standard", grade_b_max_wh="3.0"), [(std, "increase from A to D")]
    yield "grading", cells("Standard", grade_c_max_wh="0.9"), [(std, "increase from A to D")]
    yield "grading", cells("Standard", grade_d_max_wh="2.9"), [(std, "increase from A to D")]
    yield "grading", cells("Standard", tokens_in_default="-1"), [(std, "token profile must be positive")]
    yield "grading", cells("Light", tokens_out_default="0"), [("grading.csv 'Light'", "token profile must be positive")]
    yield "grading", cells("Light", tokens_out_min="-1"), [("grading.csv 'Light'", "outside the typical range")]
    yield "grading", cells("Standard", tokens_out_default="50"), [(std, "outside the typical range")]
    yield "grading", cells("Standard", tokens_out_default="99999"), [(std, "outside the typical range")]

    for factor in ("0", "-100"):
        yield "equivalents", cells("led_hours", factor=factor), [("equivalents.csv 'led_hours'", "factor", "positive")]

    yield "equivalents", cells("glasses", quantity="water"), [("equivalents.csv 'glasses'", "quantity", "'water'")]
    yield "equivalents", cells("glasses", per_unit="100 L"), [("equivalents.csv 'glasses'", "per_unit", "'100 L'")]

    lever = "mitigation.csv 'cache'"
    yield "mitigation", cells("cache", who_controls="user"), [(lever, "who_controls must be one of")]
    yield "mitigation", cells("cache", rank="4"), [("mitigation.csv", "ranks must run 1, 2, 3")]
    yield "mitigation", lambda head, rows: rows[::-1], [("mitigation.csv", "ranks must run 1, 2, 3")]
    yield "mitigation", cells("cache", acts_on="water"), [(lever, "acts_on must be one of")]
    yield "mitigation", cells("cache", evidence_type="guessed"), [(lever, "evidence_type must be one of")]

    yield "guidance", lambda head, rows: rows[1:], [
        ("guidance.csv", letter + " with F0", "matches 0 rows") for letter in csv_rows("guidance")[0]["grades"]]
    yield "guidance", lambda head, rows: rows + [["E", "F1", "Go ahead"]], [
        ("guidance.csv", "E with F1", "matches 2 rows")]
    yield "guidance", lambda head, rows: rows + [["X", "F3", "Go ahead"]], [
        ("guidance.csv 'Go ahead'", "no grade and no flag is called 'X' or 'F3'")]

    # Both tools open on these rows, so they have to be there and up to date.
    first = tables.DEFAULTS["model"]
    yield "models", cells(first, model="Another name"), [("the default", first, "gaia/tables.py", "not in models.csv")]
    yield "models", cells(first, status="legacy"), [("the default", first, "legacy", "DEFAULTS in gaia/tables.py")]
    yield "models", drop(tables.CUSTOM_MODEL), [("the default", tables.CUSTOM_MODEL, "models.csv")]
    yield "regions", drop("Global average"), [("the default", "'Global average'", "regions.csv")]
    yield "facilities", drop("Unknown (API default)"), [("the default", "'Unknown (API default)'", "facilities.csv")]
    yield "grading", drop("Standard"), [("grading.csv", "class code 'S' is missing")]
