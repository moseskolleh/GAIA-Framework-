#!/usr/bin/env python3
"""A table that breaks the framework's rules never reaches a user.

    python3 tests/test_validate.py

1. Every rule of gaia/validate.py: one wrong cell in a copy of data/, and a
   message that names the file and the row (broken_tables.py). A rule that no
   case breaks is a failure too, so a new rule needs a new case there.
2. The loader in gaia/tables.py: every file, column and row that has to be there
   is taken away once. Damaged files are refused, harmless differences are not.
3. Both builders: a broken file stops them with a message a person can act on,
   never with a traceback, and nothing is written.
"""

import ast
import concurrent.futures
import datetime
import inspect
import os
import re
import sys
import tempfile

from common import (DATA, ROOT, Checks, Copy, again, cells, csv_rows, drop, edit_file, named, project_copy,
                    read_text, run, verdict, walk)
from broken_tables import TERRA, energy, rules
from gaia import tables, validate

LEAST = 1900        # a full run makes about 2,000 checks


# --------------------------------------------------------- 1. every rule
class Fired:
    """Which lines of the validator ran while it was in use."""

    def __init__(self):
        self.lines = set()

    def __enter__(self):
        sys.settrace(self.enter)
        return self

    def __exit__(self, *_):
        sys.settrace(None)

    def enter(self, frame, event, arg):
        return self.line if frame.f_code.co_filename == validate.__file__ else None

    def line(self, frame, event, arg):
        self.lines.add(frame.f_lineno)
        return self.line


def rule_lines():
    """{line: text} of every place in the validator that records a problem."""
    with open(validate.__file__, encoding="utf-8") as f:
        source = f.read()
    text = source.split("\n")
    out = {}
    for node in ast.walk(ast.parse(source)):
        if isinstance(node, ast.FunctionDef) and node.name != "warnings":
            for call in ast.walk(node):
                if (isinstance(call, ast.Call) and isinstance(call.func, ast.Attribute)
                        and call.func.attr == "append" and getattr(call.func.value, "id", "") == "out"):
                    out[call.lineno] = text[call.lineno - 1].strip()
    return out


def every_rule(checks, copy):
    checks("the committed tables have no problem", verdict() == [], str(verdict()))
    broken = set()
    for number, (table, change, wanted) in enumerate(rules(), 1):
        name = "case %d, %s.csv, %s" % (number, table, " and ".join(" … ".join(w) for w in wanted))
        copy.edit(table, change)
        with Fired() as fired:
            found = verdict()
        copy.restore(table)
        broken |= fired.lines
        for words in wanted:
            checks(name, any(all(w in message for w in words) for message in found), "got %s" % found)
        # A second complaint about the same cell sends the reader to the wrong place.
        extra = [m for m in found if not any(all(w in m for w in words) for words in wanted)]
        checks(name + ": nothing else is reported", not extra, "also %s" % extra)
    places = rule_lines()
    checks("the validator has its rules", len(places) >= 30, "found %d" % len(places))
    for line, text in sorted(places.items()):
        checks("a case breaks the rule in gaia/validate.py line %d" % line, line in broken, text)


def ages(checks):
    """The months between the vintage of a factor and the release."""
    for vintage, today, want in (("2024", "2026-12-25", 24), ("2025", "2026-01-31", 1), ("2026", "2026-12-25", 0),
                                 ("2023", "2026-12-25", 36), ("2022", "2026-01-01", 37),
                                 ("2024 (national inventory)", "2026-06-01", 18), ("Ember 2024", "2026-06-01", None)):
        got = validate.age(vintage, today)
        checks("%r is %s months old on %s" % (vintage, want, today), got == want, repr(got))
    # A model may be newer than the version. Otherwise nobody could add one between two releases.
    release = datetime.date.fromisoformat(tables.VERSION_DATE)
    for now, then, fits in ((0, 0, True), (0, 1, True), (0, 2, False), (400, 1, True), (400, 401, True),
                            (400, 402, False), (-30, 0, True), (-30, 1, False)):
        today, date = release + datetime.timedelta(now), release + datetime.timedelta(then)
        got = validate.day(date.isoformat(), today)
        checks("%s %s on %s" % (date, "may stand in the table" if fits else "lies in the future", today),
               (got is None) == fits, repr(got))


def notes(checks, copy):
    """warnings() lets a release through, but not in silence."""
    clean = " ".join(validate.warnings(tables.everything()))
    copy.edit("regions", cells("France", vintage="2023"))
    checks("an ageing factor is mentioned", "more than 18 months old" in " ".join(
        validate.warnings(tables.everything())) and "2023" in " ".join(validate.warnings(tables.everything())))
    copy.restore("regions")
    wide = energy("1", "0.1", "10", tier="T3", basis="Measured", source="x")
    copy.edit("models", cells(TERRA, **wide))
    checks("bounds much wider than the tier are mentioned", TERRA not in clean and TERRA in " ".join(
        validate.warnings(tables.everything())))
    copy.restore("models")


def plausible(checks):
    """A slip of the unit or two swapped columns can pass every rule above.

    The limits are far apart on purpose. Nothing real comes near them: the
    dirtiest grid is below 1,100 g/kWh, and 60 GPUs do not serve one request."""
    limits = {
        "models": {"wh_per_1k_output_tokens_it": (0.001, 30), "params_total_b": (0.1, 20000),
                   "params_active_b": (0.1, 3000)},
        "regions": {"ci_location_gco2_kwh": (5, 1100), "ewif_l_kwh": (0.1, 15)},
        "facilities": {"pue": (1, 3), "wue_l_kwh": (0, 5)},
        "grading": {"tokens_in_default": (50, 20000), "tokens_out_default": (10, 50000), "grade_a_max_wh": (0.01, 50)},
    }
    for table, columns in limits.items():
        for row in csv_rows(table):
            for column, (low, high) in columns.items():
                # Only a model with less than a billion active parameters can need less.
                if column == "wh_per_1k_output_tokens_it" and 0 < float(row["params_active_b"].strip() or 0) < 1:
                    low = 0.0002
                if row[column].strip():
                    checks("%s.csv %r: %s is plausible" % (table, list(row.values())[0], column),
                           low <= float(row[column]) <= high, row[column])


# ---------------------------------------------------------- 2. the loader
TABLES = sorted(f[:-4] for f in os.listdir(DATA) if f.endswith(".csv"))
NUMBERS = {
    "constants": ("value", "low", "high"),
    "models": ("wh_per_1k_output_tokens_it", "wh_low", "wh_high", "params_total_b", "params_active_b"),
    "regions": ("ci_location_gco2_kwh", "ci_low", "ci_high", "ewif_l_kwh", "ewif_low", "ewif_high"),
    "facilities": ("pue", "pue_low", "pue_high", "wue_l_kwh", "wue_low", "wue_high"),
    "grading": ("tokens_in_default", "tokens_out_default", "tokens_out_min", "tokens_out_max",
                "grade_a_max_wh", "grade_b_max_wh", "grade_c_max_wh", "grade_d_max_wh"),
    "equivalents": ("factor",),
    "mitigation": ("rank",),
}
WHOLE = ("tokens_in_default", "tokens_out_default", "tokens_out_min", "rank")
# `released` may be empty for the placeholder row only, which a rule above checks.
MAY_BE_EMPTY = {
    "constants": ("low", "high", "note"), "glossary": ("short",), "facilities": ("notes",),
    "grading": ("tokens_out_max",), "regions": ("ewif_source", "notes"),
    "models": ("params_total_b", "params_active_b", "released"),
}
WITHOUT_A_NAME = ("alignment", "guidance")      # their rows are named by line and first cell
NAME = {t: "id" if "id" in csv_rows(t)[0] else list(csv_rows(t)[0])[0] for t in TABLES if t not in WITHOUT_A_NAME}


def in_first_row(**new):
    def change(head, rows):
        for column, value in new.items():
            rows[0][head.index(column)] = value
    return change


def loader(checks, copy):
    good = tables.everything()
    for table in TABLES:
        cells_of(checks, copy, table)
        if table in NAME:
            names_of(checks, copy, table)
        columns_of(checks, copy, table)
        harmless(checks, copy, table, good)
        damaged(checks, copy, table)

    france = next(r for r in csv_rows("regions") if r["region"] == "France")
    copy.edit("regions", cells("France", vintage=" %s " % france["vintage"], source="\t%s " % france["source"]))
    checks("spaces around a cell that is no name do not count", tables.everything() == good, str(verdict()))
    copy.restore("regions")
    for text in ("Lever {no_such_lever}", "Lever {}", "Levers {cache} and {Cache}", "Lever {right size}"):
        copy.edit("alignment", in_first_row(gaia_output=text))
        checks("alignment.csv: %s is refused by name" % text, named(
            verdict(), "alignment.csv", csv_rows("alignment")[0]["framework"], "gaia_output", "has no lever"), str(verdict()))
        copy.restore("alignment")
    for key in [r["id"] for r in csv_rows("constants")]:
        copy.edit("constants", cells(key, value="0", low="", high=""))
        checks("constants.csv: %s = 0 is refused" % key, named(verdict(), "constants.csv", key, "above zero"), str(verdict()))
        copy.restore("constants")
    checks("the copy is whole again", tables.everything() == good)


def cells_of(checks, copy, table):
    """Each cell of the first row, once empty and once with something that is no answer."""
    row = csv_rows(table)[0]
    name = row[NAME[table]] if table in NAME else list(row.values())[0]

    def refused(column, text, *words):
        copy.edit(table, in_first_row(**{column: text}))
        said = verdict()
        copy.restore(table)
        label = name if column != NAME.get(table, list(row)[0]) else repr(text) if re.search(r"\w", text) else "line 2"
        checks("%s.csv, %s = %r is refused by name" % (table, column, text),
               named(said, table + ".csv", column, label, *words), str(said))

    for column in row:
        optional = column in MAY_BE_EMPTY.get(table, ())
        if optional and row[column] and column != "released":
            both = ("low", "high") if column in ("low", "high") else (column,)
            copy.edit(table, in_first_row(**dict.fromkeys(both, "")))
            checks("%s.csv, %s may be empty" % (table, column), verdict() == [], str(verdict()))
            copy.restore(table)
        elif not optional:
            refused(column, "", "expected a number" if column in NUMBERS.get(table, ()) else "empty")
        if column in NUMBERS.get(table, ()):
            for text in ("nan", "inf", "-inf", "1e999", "0,3", "0.3 Wh", "1 000", "1_000", "1e400", "1e-320", "—", "\u0663"):
                refused(column, text, "expected a number", repr(text))
            if column in WHOLE:
                refused(column, "1.5", "whole number", "1.5")
        elif column not in ("context_window", "license", "released"):
            for text in ("-", "–", "...", "?"):
                refused(column, text, "says nothing", repr(text))
        # The workbook would show 2 for the first one, and could not be opened or built with the others.
        refused(column, "=1+1", "begins with =")
        for sign in "\x01\x0b\x7f\ufffe\uffff":
            refused(column, "a%sb" % sign, "cannot be shown", repr("a%sb" % sign))


def names_of(checks, copy, table):
    """The tools look rows up by name, so a name has to be exact and there once."""
    column = NAME[table]
    name = csv_rows(table)[0][column]
    at = list(csv_rows(table)[0]).index(column)
    others = {"in small letters": name.lower(), "in capitals": name.upper(), "": name}
    for how, twin in others.items():
        copy.edit(table, lambda head, rows: rows + [rows[0][:at] + [twin] + rows[0][at + 1:]])
        checks("%s.csv: the same %s twice %s is refused" % (table, column, how),
               named(verdict(), table + ".csv", "duplicate " + column, repr(twin), "line 2"), str(verdict()))
        copy.restore(table)
    for what, twin in (("before", " " + name), ("after", name + " "), ("after, one that does not break,", name + "\u00a0"),
                       ("inside", name[:1] + "  " + name[1:])):
        copy.edit(table, in_first_row(**{column: twin}))
        checks("%s.csv: a space %s the %s is refused" % (table, what, column),
               named(verdict(), table + ".csv line 2", "spaces", column, repr(twin)), str(verdict()))
        copy.restore(table)


def columns_of(checks, copy, table):
    first = csv_rows(table)[0]
    rename = lambda old, new: lambda head, rows: head.__setitem__(head.index(old), new)
    for column in first:
        copy.edit(table, rename(column, column + "_x"))
        checks("%s.csv: the renamed column %s is refused by name" % (table, column),
               named(verdict(), table + ".csv", "column %r is missing" % column), str(verdict()))
        copy.restore(table)
    last = list(first)[-1]
    for what, change, words in (
            ("a column that no tool reads", lambda head, rows: [head.append("remark")] and [r + ["x"] for r in rows],
             ("no tool reads", "'remark'")),
            ("a column that is there twice", lambda head, rows: [head.append(last)] and [r + ["x"] for r in rows],
             (repr(last), "twice")),
            ("the same row twice", lambda head, rows: rows + [rows[0]], ("duplicate " + NAME[table] if table in NAME else "twice",)),
            ("one field too many", lambda head, rows: [rows[0] + ["x"]] + rows[1:], (list(first.values())[0], "fields")),
            ("one field too few", lambda head, rows: [rows[0][:-1]] + rows[1:], (list(first.values())[0], "fields"))):
        copy.edit(table, change)
        checks("%s.csv with %s is refused" % (table, what), named(verdict(), table + ".csv", *words), str(verdict()))
        copy.restore(table)


def harmless(checks, copy, table, good):
    """Spreadsheet programs make these changes on their own, and they mean nothing."""
    with open(copy.path(table), encoding="utf-8-sig", newline="") as f:
        text = f.read()
    commas = "," * text.split("\n")[0].count(",")
    for what, new in (("a byte order mark", "\ufeff" + text), ("Windows line ends", text.replace("\n", "\r\n")),
                      ("empty lines at the end", text + "\n" + commas + "\n\n")):
        with open(copy.path(table), "w", encoding="utf-8", newline="") as f:
            f.write(new)
        said = verdict()
        checks("%s.csv with %s reads the same" % (table, what), not said and tables.everything() == good, str(said))
    copy.restore(table)


def damaged(checks, copy, table):
    """The file as a whole: gone, empty, or saved in another form."""
    file = table + ".csv"
    with open(copy.path(table), "rb") as f:
        raw = f.read()
    text = raw.decode("utf-8")
    header = text.split("\n")[0] + "\n"
    with_accent = text.replace("\n", "\n\u00e9", 2)
    for what, new, words in (
            ("no file", None, ("missing from data/",)),
            ("an empty file", b"", ("empty",)),
            ("a file of empty lines", b"\n\n", ("empty",)),
            ("a header and no rows", header.encode(), ("header and no rows",)),
            ("semicolons", text.replace(",", ";").encode(), ("not separated by commas",)),
            ("tabs", text.replace(",", "\t").encode(), ("not separated by commas",)),
            ("UTF-16", text.encode("utf-16"), ("line 1", "not in UTF-8")),
            ("UTF-16 without a mark", text.encode("utf-16-le"), ("line 1", "not in UTF-8")),
            ("Latin-1", with_accent.encode("latin-1", "replace"), ("line 2", "not in UTF-8")),
            ("a letter that got lost", with_accent.replace("\u00e9", "\ufffd").encode(), ("line 2", "not in UTF-8")),
            ("an open quote", (text + '"x').encode(), ("quote",)),
            ("a quote inside a cell", (text + '"x"y' + "," * header.count(",") + "\n").encode(), ("quote",)),
            ("a cell over two lines", (text + '"x\ny"' + "," * header.count(",") + "\n").encode(), ("several lines",))):
        if new is None:
            os.remove(copy.path(table))
        else:
            with open(copy.path(table), "wb") as f:
                f.write(new)
        checks("%s with %s is refused" % (file, what), named(verdict(), file, *words), str(verdict()))
    copy.restore(table)


# ------------------------------------------- the ids that the tools ask for
def sources(*patterns):
    """The text of the sources, without the lists that are under test."""
    out = {}
    for folder, _, files in walk():
        for f in files:
            path = os.path.relpath(os.path.join(folder, f), ROOT).replace(os.sep, "/")
            if any(re.fullmatch(p, path) for p in patterns):
                out[path] = read_text(path)
    return out


def asked_for():
    """{table: ids} that the engines, the page and the workbook look up, read from their sources."""
    page = sources(r"web/js/\w+\.js", r"web/template\.html")
    tools = {**page, **sources(r"gaia/workbook/\w+\.py", r"gaia/(engine|validate)\.py"),
             "class estimates": inspect.getsource(tables.class_estimates)}
    everything = "\n".join(tools.values())
    quoted = set(re.findall(r"""["'](\w+)["']""", everything))
    out = {t: quoted & {r["id"] for r in csv_rows(t)} for t in ("equivalents", "frugality", "mitigation", "notices")}
    # K.k_in and constants.k_in in the page, constants["k_in"] and lists of ids in Python.
    # Every id has an underscore or a digit, which k.value and k.source have not.
    ids = {r["id"] for r in csv_rows("constants")} | set(tables.NEEDED["constants"].split())
    dotted = set(re.findall(r"\b(?:K|k|constants)\.([a-z]\w*[_\d]\w*)", "\n".join(page.values())))
    out["constants"] = quoted & ids | dotted
    for start, ends in (("band_", [t.lower() for t in tables.TIERS]), ("anchor_", [c.lower() for c in tables.CLASSES])):
        if re.search(r'"%s" ?\+' % start, everything):
            out["constants"] |= {start + end for end in ends}
    # term("pue") and helpFor("pue") draw a definition, { term: "pue" } hands one to a field.
    out["glossary"] = set(re.findall(r"""\b(?:term|helpFor)\(["'](\w+)["']""", "\n".join(page.values())))
    out["glossary"] |= set(re.findall(r"""\bterm: ?["'](\w+)["']""", "\n".join(page.values())))
    terms = re.search(r"^TERMS = \[(.*?)\]", tools["gaia/workbook/start.py"], re.S | re.M)
    out["glossary"] |= set(re.findall(r'"(\w+)"', terms.group(1)))
    return out


def needed(checks, copy):
    """A tool that asks for a row that is gone would fail in front of the user."""
    asked = asked_for()
    checks("the lists of needed rows cover the same tables", set(asked) == set(tables.NEEDED))
    for table, ids in asked.items():
        listed = tables.NEEDED[table].split()
        checks("%s: the sources name some ids" % table, len(ids) >= 3 or table == "equivalents", str(ids))
        checks("%s: every id that a source asks for is in tables.NEEDED" % table, ids <= set(listed),
               ", ".join(sorted(ids - set(listed))))
        for key in listed:
            copy.edit(table, drop(key))
            checks("%s.csv: the missing row %s is refused by name" % (table, key),
                   named(verdict(), table + ".csv", repr(key), "missing"), str(verdict()))
            copy.restore(table)


# -------------------------------------------------------- 3. both builders
def as_text(change, encoding="utf-8"):
    """A case that rewrites a file as a whole."""
    def apply(path):
        with open(path, encoding="utf-8", newline="") as f:
            old = f.read()
        new = change(old).encode(encoding, "replace")
        if new == old.encode("utf-8"):
            raise AssertionError("the case changes nothing in %s" % path)
        with open(path, "wb") as f:
            f.write(new)
    return apply


def as_cells(change):
    return lambda path: edit_file(path, change)


BROKEN = [
    ("a comma without quotes", "regions", as_text(lambda t: re.sub(r'"([^"\n]*,[^"\n]*)"', r"\1", t, count=1)),
     ("regions.csv", "fields")),
    ("an empty number", "models", as_cells(cells(TERRA, wh_per_1k_output_tokens_it="")), ("models.csv", TERRA)),
    ("nan", "regions", as_cells(cells("France", ci_low="nan")), ("regions.csv", "France", "nan")),
    ("inf", "facilities", as_cells(cells("On-premises (legacy)", pue_high="inf")), ("facilities.csv", "On-premises")),
    ("a decimal comma", "models", as_cells(cells(TERRA, wh_low="0,1")), ("models.csv", TERRA, "0,1")),
    ("bounds the wrong way round", "regions", as_cells(cells("France", ci_low="60", ci_high="20")),
     ("regions.csv", "France", "bracket")),
    ("a row without a source", "facilities", as_cells(cells("On-premises (legacy)", source="")),
     ("facilities.csv", "On-premises", "source")),
    ("a tier with a typing error", "models", as_cells(cells(TERRA, tier="T44")), ("models.csv", TERRA, "T44")),
    ("a renamed column", "models", as_text(lambda t: t.replace("wh_low,", "wh_lo,", 1)), ("models.csv", "wh_low")),
    ("a missing constant", "constants", as_cells(drop("band_t4")), ("constants.csv", "band_t4")),
    ("semicolons, as some spreadsheets save", "regions", as_text(lambda t: t.replace(",", ";")),
     ("regions.csv", "commas")),
    ("UTF-16", "constants", as_text(lambda t: t, "utf-16"), ("constants.csv", "UTF-8")),
    ("a header only", "glossary", as_text(lambda t: t.split("\n")[0] + "\n"), ("glossary.csv", "no rows")),
    ("a doubled constant", "constants", as_cells(again("k_in")), ("constants.csv", "k_in", "duplicate")),
    ("a lever that does not exist", "alignment", as_text(lambda t: t.replace("{clean_region}", "{cleaner}")),
     ("alignment.csv", "gaia_output", "cleaner")),
    ("a release in the future", "models", as_cells(cells(TERRA, released="2099-01")), ("models.csv", TERRA, "released")),
    ("the Windows character set", "regions", as_text(lambda t: t.replace("Hydro", "Hydro \u2013 "), "cp1252"),
     ("regions.csv", "UTF-8")),
    ("an empty file", "notices", as_text(lambda t: ""), ("notices.csv",)),
    ("no file at all", "glossary", os.remove, ("glossary.csv",)),
]


def build_broken(job):
    """[(name, ok, detail)] of one builder on one broken file."""
    builder, (what, table, damage, words) = job
    name = "%s with %s in %s.csv" % (builder, what, table)
    with project_copy() as folder:
        damage(os.path.join(folder, "data", table + ".csv"))
        before = set(os.listdir(folder))
        code, said = run([sys.executable, builder], cwd=folder)
        new = {f for f in os.listdir(folder) if f != "__pycache__"} - before
    last = said.splitlines()[-1] if said else "nothing"
    return [(name + ": it stops", code != 0, "it ended with exit code 0"),
            (name + ": no traceback", "Traceback" not in said, last),
            (name + ": the message says where", all(w in said for w in words), "it ends with: " + last),
            (name + ": nothing is written", not new, ", ".join(sorted(new)))]


def builders(checks):
    jobs = [(b, case) for b in ("build_site.py", "build_workbook.py") for case in BROKEN]
    with concurrent.futures.ThreadPoolExecutor(os.cpu_count()) as pool:
        for results in pool.map(build_broken, jobs):
            for result in results:
                checks(*result)


def main():
    checks = Checks()
    with tempfile.TemporaryDirectory(prefix="gaia-test-") as folder:
        copy = Copy(folder)
        try:
            every_rule(checks, copy)
            needed(checks, copy)
            notes(checks, copy)
            loader(checks, copy)
        finally:
            tables.DATA = DATA
    ages(checks)
    plausible(checks)
    builders(checks)
    checks.at_least(LEAST)
    return checks.report("validation")


if __name__ == "__main__":
    raise SystemExit(main())
