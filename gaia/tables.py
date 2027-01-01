"""Load the factor tables in data/ as typed rows.

One loader for both builders, the reference engine and the tests, so a column
is read and converted in exactly one place.
"""

import csv
import datetime
import io
import math
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")

TIERS = ("T1", "T2", "T3", "T4")
CLASSES = ("Frontier", "Mid", "Small", "Tiny")      # largest first

# What both tools open with: a widely used mid-tier model on the global average
# grid in an unknown facility. That is the honest starting point for an
# organization that has not looked anything up yet.
DEFAULTS = {
    "model": "GPT-5.6 Terra",
    "task": "S",
    "facility": "Unknown (API default)",
    "region": "Global average",
    "requests": 10000,
}

# The editable placeholder row for a user's own figure. It is not a model, so
# it is never counted, listed or suggested as one.
CUSTOM_MODEL = "Custom / my own model"

# Module G asks how each use case is deployed, and §8 restates the result for a
# GHG inventory from the answer. The first one is the default.
DEPLOYMENTS = (
    {"id": "api", "name": "Provider API",
     "scope": "Scope 3, category 1 (purchased goods and services)"},
    {"id": "cloud", "name": "Rented cloud servers",
     "scope": "Scope 3, category 1, or Scope 2 where the inventory treats the "
              "rented servers as under operational control"},
    {"id": "own", "name": "Own hardware",
     "scope": "Scope 2 (purchased electricity)"},
)


def _version():
    with open(os.path.join(ROOT, "VERSION"), encoding="utf-8") as f:
        text = f.read()
    try:
        number, date = text.split()
        if datetime.date.fromisoformat(date).isoformat() != date:       # 20270101 is a date too
            raise ValueError
    except ValueError:
        raise SystemExit("VERSION has to hold a number and a date, such as 2.4.0 2027-01-01. It holds %r" % text)
    return number, date


VERSION, VERSION_DATE = _version()


# The columns of every table in data/. * names the row. # is a number.
# ? may be empty. ~ may hold the dash that stands for "not disclosed".
# Everything else has to say something.
TABLES = {
    "alignment": "framework element requirement gaia_output",
    "constants": "*id #value #low? #high? unit source vintage note?",
    "equivalents": "*id quantity per_unit equivalent #factor source",
    "facilities": "*profile #pue #pue_low #pue_high #wue_l_kwh #wue_low #wue_high source notes?",
    "frameworks": "*framework org type what_it_does relation_to_gaia",
    "frugality": "*id name question evidence if_no",
    "glossary": "*id term short? definition",
    "grading": "*task_class class_code #tokens_in_default #tokens_out_default #tokens_out_min #tokens_out_max? "
               "#grade_a_max_wh #grade_b_max_wh #grade_c_max_wh #grade_d_max_wh description",
    "guidance": "grades flags guidance",
    "mitigation": "#rank *id short lever who_controls acts_on evidence_type measured_effect evidence",
    "models": "*model provider capability_class reasoning_mode openness license~ architecture "
              "#params_total_b? #params_active_b? context_window~ released?~ status "
              "#wh_per_1k_output_tokens_it #wh_low #wh_high tier vintage basis source",
    "notices": "*id when text",
    "regions": "*region #ci_location_gco2_kwh #ci_low #ci_high #ewif_l_kwh #ewif_low #ewif_high "
               "vintage source ewif_source? notes?",
    "standards": "*standard role_in_gaia",
}

# The rows that the engines, the page and the workbook look up by id.
# tests/test_validate.py compares the lists with the sources that use them.
NEEDED = {
    "constants": "k_in serving_stack_s eta_hw utilisation_u band_t1 band_t2 band_t3 band_t4 embodied_adder z90 "
                 "anchor_frontier anchor_frontier_fleet anchor_mid anchor_small anchor_tiny",
    "equivalents": "led_hours ev_km phone_charges petrol_km glasses showers",
    "frugality": "necessity right_sizing token_discipline",
    "glossary": "token request task_class grade fit tier bounds placeholder pue wue ewif ci dual embodied sci unit "
                "cache active moe reasoning it_energy",
    "mitigation": "right_size reasoning_budget clean_region output_length cache sparse batch meter disclosure "
                  "accelerators",
    "notices": "always_reasons outside_profile over_context anchored",
}


class DataError(ValueError):
    """What makes a table unreadable, as sentences that name the file, the row and the column."""

    def __init__(self, *found):
        super().__init__("; ".join(found))
        self.found = list(found)


def _text(name):
    """data/<name>.csv as text. A byte order mark, which spreadsheets like to add, does no harm."""
    try:
        with open(os.path.join(DATA, name + ".csv"), "rb") as f:
            raw = f.read()
    except FileNotFoundError:
        raise DataError("%s.csv: the file is missing from data/" % name) from None
    try:
        text, lost = raw.decode("utf-8-sig"), len(raw)
    except UnicodeDecodeError as err:
        text, lost = "", err.start
    # Two bytes for each letter decode without an error, and leave zeros behind.
    # The question mark in a diamond is what an earlier program left of a letter.
    for sign in (b"\0", "\ufffd".encode()):
        lost = min(lost, raw.find(sign) if sign in raw else lost)
    if lost < len(raw):
        raise DataError("%s.csv line %d: the file is not in UTF-8. Save it again as CSV UTF-8 (comma delimited)"
                        % (name, raw.count(b"\n", 0, lost) + 1))
    return text


def _header(name, head):
    """The columns of TABLES[name] as {column: marks}, after a look at the first line."""
    if not any(head):
        raise DataError("%s.csv: the file is empty" % name)
    if len(head) == 1 and re.search(r"[;\t|]", head[0]):
        raise DataError("%s.csv line 1: the cells are not separated by commas. Save it again as "
                        "CSV UTF-8 (comma delimited)" % name)
    columns = {re.sub(r"\W", "", c): c for c in TABLES[name].split()}
    found = ["%s.csv line 1: the column %r is missing" % (name, c) for c in columns if c not in head]
    found += ["%s.csv line 1: no tool reads the column %r" % (name, c) for c in head if c not in columns]
    found += ["%s.csv line 1: the column %r is there twice" % (name, c) for c in columns if head.count(c) > 1]
    if found:
        raise DataError(*found)
    return columns


def read(name):
    """Rows of data/<name>.csv as dictionaries of stripped strings.

    A row with a field too many or too few is refused. An unquoted comma in one
    cell would otherwise shift every cell behind it without a word. So is an
    empty cell, unless TABLES allows it, and a name that stands there twice.
    """
    lines = csv.reader(io.StringIO(_text(name), newline=""), strict=True)
    rows, found, seen = [], [], {}
    try:
        head = [h.strip() for h in next(lines, [])]
        columns = _header(name, head)
        key = next((c for c, marks in columns.items() if "*" in marks), None)
        for cells in lines:
            if not any(c.strip() for c in cells):
                continue
            line = "%s.csv line %d" % (name, lines.line_num)
            if len(cells) != len(head):
                raise DataError("%s (%r): %d fields where the header has %d. Put quotes around a cell that "
                                "contains a comma." % (line, cells[0], len(cells), len(head)))
            if any("\n" in c or "\r" in c for c in cells):
                raise DataError("%s: a cell of the row %r runs over several lines. Is a quote not closed?"
                                % (line, cells[0][:60]))
            row = {k: v.strip() for k, v in zip(head, cells)}
            where = ("%s.csv %r" % (name, row[key]) if key and re.search(r"\w", row[key])
                     else "%s (%r)" % (line, cells[0]))
            rows.append(row)
            found += _cells(where, columns, row)
            if key:
                same, raw = " ".join(row[key].split()).casefold(), cells[head.index(key)]
                if same in seen:        # the lookups of the workbook do not tell capitals apart
                    found.append("%s.csv: duplicate %s %r in line %d and line %d"
                                 % (name, key, row[key], seen[same], lines.line_num))
                seen[same] = lines.line_num
                if raw != " ".join(raw.split()):
                    found.append("%s: spaces too many in the %s %r" % (line, key, raw))
            elif row in rows[:-1]:
                found.append("%s: the same row stands there twice" % where)
    except csv.Error as err:
        raise DataError("%s.csv line %d: a quote is in the wrong place or not closed (%s)"
                        % (name, lines.line_num, err)) from None
    if not rows:
        raise DataError("%s.csv: the file has a header and no rows" % name)
    found += ["%s.csv: the row %r is missing" % (name, i) for i in NEEDED.get(name, "").split() if i not in seen]
    if found:
        raise DataError(*found)
    return rows


def _cells(where, columns, row):
    """[sentence] for every cell that is empty or not a number, although it has to be."""
    found = []
    for column, marks in columns.items():
        cell = row[column]
        # A spreadsheet reads the one as a formula and cannot store the other.
        if cell[:1] == "=" or re.search("[\x00-\x1f\x7f\ufffe\uffff]", cell):
            found.append("%s, %s: the cell %s" % (where, column, "begins with =. Put a word before it" if cell[:1] == "="
                                                  else "holds a sign that cannot be shown: %r" % cell[:60]))
        elif "#" in marks and (cell or "?" not in marks):
            try:
                number(cell, "%s, %s" % (where, column))
            except DataError as err:
                found += err.found
        elif not (re.search(r"\w", cell) or (cell == "" and "?" in marks) or (cell == "—" and "~" in marks)):
            found.append("%s, %s: %s%s" % (where, column, "%r says nothing" % cell if cell else "the cell is empty",
                                           " (P1)" if column in ("source", "vintage", "basis") else ""))
    return found


def number(text, where=""):
    """A required numeric field. An empty or malformed cell is an error, never a zero."""
    if re.fullmatch(r"[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d{1,2})?", text, re.ASCII) and math.isfinite(float(text)):
        return float(text)
    raise DataError("%s: expected a number, got %r" % (where or "data", text))


def whole(text, where=""):
    """A required count. Cutting off a fraction would show another number than the table holds."""
    value = number(text, where)
    if value != int(value):
        raise DataError("%s: expected a whole number, got %r" % (where or "data", text))
    return int(value)


def optional(text, where=""):
    """A numeric field that may legitimately be undisclosed. Empty stays None."""
    if text == "":
        return None
    value = number(text, where)
    return int(value) if value == int(value) else value


def constants():
    """data/constants.csv keyed by id. Every method constant the engines use."""
    out = {}
    for r in read("constants"):
        where = "constants.csv %r" % r["id"]
        if number(r["value"], where) <= 0:      # many are divisors
            raise DataError("%s, value: a constant must be above zero, not %s" % (where, r["value"]))
        out[r["id"]] = {
            "value": number(r["value"], where),
            "low": optional(r["low"], where),
            "high": optional(r["high"], where),
            "unit": r["unit"], "source": r["source"],
            "vintage": r["vintage"], "note": r["note"],
        }
    return out


def context_tokens(text):
    """'1.05M' or '128K' as a number of tokens, None when not disclosed."""
    m = re.fullmatch(r"(\d+(?:\.\d+)?)([KM])", text)
    return None if not m else int(round(float(m.group(1)) * {"K": 1e3, "M": 1e6}[m.group(2)]))


PLACEHOLDER_SOURCE = "GAIA class placeholder, FRAMEWORK.md §4.5. No figure has been published"
PHYSICS_SOURCE = "GAIA physics formula, FRAMEWORK.md §4.5, from the active parameters in: "


def energy_source(basis, source):
    """Where the energy value of a row comes from.

    The source column names the document behind the facts about the model. For a
    placeholder or a derived value that document holds no energy figure, and
    printing it beside the number would credit the provider with a claim it
    never made."""
    if basis.startswith("Class anchor"):
        return PLACEHOLDER_SOURCE
    return PHYSICS_SOURCE + source if "T4-physics(" in basis else source


def models():
    rows = []
    for r in read("models"):
        where = "models.csv %r" % r["model"]
        rows.append({
            "model": r["model"], "provider": r["provider"],
            "cls": r["capability_class"], "reasoning": r["reasoning_mode"],
            "openness": r["openness"], "license": r["license"],
            "arch": r["architecture"],
            "params_total": optional(r["params_total_b"], where),
            "params_active": optional(r["params_active_b"], where),
            "ctx": r["context_window"], "ctx_tokens": context_tokens(r["context_window"]),
            "released": r["released"],
            "status": r["status"],
            "e_out": number(r["wh_per_1k_output_tokens_it"], where),
            "lo": number(r["wh_low"], where),
            "hi": number(r["wh_high"], where),
            "tier": r["tier"], "vintage": r["vintage"],
            "basis": r["basis"], "source": r["source"],
            "energy_source": energy_source(r["basis"], r["source"]),
            # A placeholder for a class of closed models, against a value
            # derived from the row's own active parameters.
            "anchored": r["basis"].startswith("Class anchor"),
            "derived": "T4-physics(" in r["basis"],
        })
    return rows


def class_estimates():
    """Rows for a user who does not know the model: the class anchors of §4.5.

    They stand next to the database in both tools and are not part of it, so
    they are never counted, listed or suggested as models."""
    k = constants()
    band = k["band_t4"]["value"]
    rows = []
    for cls in CLASSES:
        anchor = k["anchor_" + cls.lower()]
        rows.append({
            "model": "Unknown model, %s class" % cls.lower(), "provider": "Not known",
            "cls": cls, "reasoning": "unknown", "openness": "unknown", "license": "unknown",
            "arch": "undisclosed", "params_total": None, "params_active": None,
            "ctx": "—", "ctx_tokens": None, "released": "", "status": "current",
            "e_out": anchor["value"], "lo": anchor["value"] / band, "hi": anchor["value"] * band,
            "tier": "T4", "vintage": anchor["vintage"],
            "basis": "Class estimate: the model is not known, so the class anchor stands in (§4.5).",
            "source": anchor["source"], "energy_source": PLACEHOLDER_SOURCE,
            "anchored": True, "derived": False,
        })
    return rows


def is_custom(row):
    return row["model"] == CUSTOM_MODEL


def regions():
    rows = []
    for r in read("regions"):
        where = "regions.csv %r" % r["region"]
        rows.append({
            "region": r["region"],
            "ci": number(r["ci_location_gco2_kwh"], where),
            "ci_lo": number(r["ci_low"], where),
            "ci_hi": number(r["ci_high"], where),
            "ewif": number(r["ewif_l_kwh"], where),
            "ewif_lo": number(r["ewif_low"], where),
            "ewif_hi": number(r["ewif_high"], where),
            "vintage": r["vintage"], "source": r["source"],
            "ewif_source": r["ewif_source"], "notes": r["notes"],
        })
    # The default row stands in for a region nobody has looked up. The real one
    # can be any of the others, so their range is its spread (§4.3).
    for r in rows:
        if r["region"] == DEFAULTS["region"]:
            r["spread"] = {key: [min(x[key] for x in rows), max(x[key] for x in rows)]
                           for key in ("ci", "ewif")}
    return rows


def facilities():
    rows = []
    for r in read("facilities"):
        where = "facilities.csv %r" % r["profile"]
        rows.append({
            "profile": r["profile"],
            "pue": number(r["pue"], where),
            "pue_lo": number(r["pue_low"], where),
            "pue_hi": number(r["pue_high"], where),
            "wue": number(r["wue_l_kwh"], where),
            "wue_lo": number(r["wue_low"], where),
            "wue_hi": number(r["wue_high"], where),
            "source": r["source"], "notes": r["notes"],
        })
    return rows


def grading():
    rows = []
    for r in read("grading"):
        where = "grading.csv %r" % r["task_class"]
        rows.append({
            "name": r["task_class"], "code": r["class_code"],
            "tin": whole(r["tokens_in_default"], where + ", tokens_in_default"),
            "tout": whole(r["tokens_out_default"], where + ", tokens_out_default"),
            # §5.1 typical output length. Reasoning has no upper end.
            "out_min": whole(r["tokens_out_min"], where + ", tokens_out_min"),
            "out_max": optional(r["tokens_out_max"], where),
            "a": number(r["grade_a_max_wh"], where),
            "b": number(r["grade_b_max_wh"], where),
            "c": number(r["grade_c_max_wh"], where),
            "d": number(r["grade_d_max_wh"], where),
            "desc": r["description"],
        })
    return rows


def equivalents():
    return [{
        "id": r["id"], "quantity": r["quantity"], "per_unit": r["per_unit"],
        "equivalent": r["equivalent"],
        "factor": number(r["factor"], "equivalents.csv %r" % r["equivalent"]),
        "source": r["source"],
    } for r in read("equivalents")]


def mitigation():
    return [{
        "rank": whole(r["rank"], "mitigation.csv %r, rank" % r["id"]), "id": r["id"],
        "short": r["short"], "lever": r["lever"], "who": r["who_controls"],
        "acts_on": r["acts_on"], "evidence_type": r["evidence_type"],
        "effect": r["measured_effect"], "evidence": r["evidence"],
    } for r in read("mitigation")]


def guidance():
    return read("guidance")


def frugality():
    return read("frugality")


def notices():
    """Warnings both tools show beside a result, keyed by id."""
    return {r["id"]: {"when": r["when"], "text": r["text"]} for r in read("notices")}


def glossary():
    """Every term a reader meets, in one sentence or two."""
    return {r["id"]: {"term": r["term"], "short": r["short"], "text": r["definition"]}
            for r in read("glossary")}


def frameworks():
    return [{
        "framework": r["framework"], "org": r["org"], "type": r["type"],
        "what": r["what_it_does"], "relation": r["relation_to_gaia"],
    } for r in read("frameworks")]


def standards():
    return [{"name": r["standard"], "note": r["role_in_gaia"]} for r in read("standards")]


def alignment():
    """Lever numbers are written as {lever_id}, so a new ranking renumbers them."""
    ranks = {m["id"]: str(m["rank"]) for m in mitigation()}
    rows = read("alignment")
    found = ["alignment.csv %r, %s, gaia_output: mitigation.csv has no lever %r" % (r["framework"], r["element"], i)
             for r in rows for i in re.findall(r"\{([^}]*)\}", r["gaia_output"]) if i not in ranks]
    if found:
        raise DataError(*found)
    return [{
        "framework": r["framework"], "element": r["element"],
        "requirement": r["requirement"],
        "gaia_output": re.sub(r"\{(\w+)\}", lambda m: ranks[m.group(1)], r["gaia_output"]),
    } for r in rows]


def everything():
    """All tables at once, under the names the web page uses."""
    return {
        "constants": constants(), "models": models(),
        "class_estimates": class_estimates(), "regions": regions(),
        "facilities": facilities(), "grading": grading(), "guidance": guidance(),
        "frugality": frugality(), "notices": notices(), "mitigation": mitigation(),
        "glossary": glossary(),
        "equivalents": equivalents(), "frameworks": frameworks(),
        "standards": standards(), "alignment": alignment(),
        "deployments": list(DEPLOYMENTS),
    }
