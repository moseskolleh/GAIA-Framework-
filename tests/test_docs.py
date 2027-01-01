#!/usr/bin/env python3
"""What the documents say agrees with VERSION, with data/ and with each other.

    python3 tests/test_docs.py

1. One version and one date in every file that names them.
2. The numbers of FRAMEWORK.md §4 to §6 are those of the tables the tools use.
3. The counts in README.md and COMPARISON.md are those of the data, and so are
   the numbers in the sentences that stated.py lists.
4. Every line of evidence/ fits the table, and the documents count them right.
5. Every relative link, file name, section and roadmap step that a document,
   the page or a table mentions exists.

Layout is free: a value may stand in a table or in a sentence, in bold or not.
Numbers are not. A value that a document no longer states is a failure as well,
because FRAMEWORK.md is the specification.
"""

import csv
import datetime
import os
import re

from common import DATA, ROOT, Checks, csv_rows, read_text, walk
from gaia import tables
import stated

LEAST = 1000        # a full run makes about 1,300 checks
CUSTOM = "Custom / my own model"
DOCS = sorted(f for f in os.listdir(ROOT) if f.endswith(".md"))
FENCE = re.compile(r"^```.*?^```", re.M | re.S)
TO = r"\s*(?:–|-|to|…|\.\.\.)\s*"          # how a range may be written
SUPER = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹⁻", "0123456789-")


# ----------------------------------------------------------- reading markdown
def plain(cell):
    """The words of a cell or a sentence, without the marks around them."""
    cell = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", cell).replace("\\|", "|")
    return re.sub(r"\s+", " ", re.sub(r"[*`]", "", cell)).strip()


def same_words(text):
    """For comparing prose: quotes, dashes and signs may be typed in two ways."""
    text = plain(text).lower().replace("×", "x").replace("÷", "/").replace("→", "->")
    text = re.sub(r"[‐-―]", "-", text).replace("“", '"').replace("”", '"').replace("’", "'")
    return re.sub(r"\s+", " ", re.sub(r"\s*-+\s*", "-", text)).strip(" .")


def number(text):
    """'1,000', '1.4×10¹²', '1.4e12', '≤ 0.3' and '×/÷ 3' as a number, or None."""
    text = plain(text).replace(",", "").translate(SUPER)
    hit = re.search(r"(\d+(?:\.\d+)?)(?:\s*[×x*]\s*10\^?(-?\d+)|e\+?(-?\d+))?", text)
    if not hit:
        return None
    return float(hit[1]) * 10.0 ** int(hit[2] or hit[3] or 0)


def grids(text):
    """Every pipe table as a list of rows of plain cells, the header first."""
    out, rows = [], []
    for line in FENCE.sub("", text).split("\n") + [""]:
        if line.lstrip().startswith("|"):
            cells = [plain(c) for c in re.split(r"(?<!\\)\|", line.strip().strip("|"))]
            if not all(re.fullmatch(r":?-+:?", c) for c in cells):
                rows.append(cells)
        elif rows:
            out.append(rows)
            rows = []
    return out


def headings(text):
    """[(level, title)] outside code blocks."""
    return [(len(m[1]), m[2].strip()) for m in re.finditer(r"^(#{1,6})\s+(.*)$", FENCE.sub("", text), re.M)]


def section(text, wanted):
    """Section "5.2" or "4" with everything below it, or "" when there is none."""
    hit = re.search(r"^(#+)\s+%s\.?\s.*$" % re.escape(wanted), text, re.M)
    if not hit:
        return ""
    rest = text[hit.end():]
    end = re.search(r"^#{1,%d}\s" % len(hit[1]), FENCE.sub(lambda m: "x" * len(m[0]), rest), re.M)
    return rest[:end.start()] if end else rest


def anchors(text):
    """The link targets GitHub gives to the headings of a file."""
    out = set()
    for _, title in headings(text):
        slug = re.sub(r"[^\w\- ]", "", plain(title).lower()).replace(" ", "-")
        n = 0
        while slug + ("-%d" % n if n else "") in out:
            n += 1
        out.add(slug + ("-%d" % n if n else ""))
    return out


# -------------------------------------------------------- 1. version and date
def versions(checks):
    said = read_text("VERSION")
    hit = re.fullmatch(r"(\d+)\.(\d+)\.(\d+) (\d{4}-\d{2}-\d{2})\n", said)
    checks("VERSION holds a number, a blank, a date and a line end", bool(hit), repr(said))
    if not hit:
        return
    version, date = said.split()
    day = datetime.date.fromisoformat(date)
    month = day.strftime("%B %Y")

    def names(where, text, version_too=True, date_too=True):
        found = re.findall(r"\b(\d+\.\d+\.\d+)\b", text) if version_too else [version]
        checks("%s names version %s" % (where, version), found[:1] == [version], str(found[:3]))
        if date_too:
            checks("%s is dated %s" % (where, month), month in text or date in text, text[:300])

    for name in ("README.md", "FRAMEWORK.md", "COMPARISON.md"):
        lines = read_text(name).split("\n")
        line = next((x for x in lines[:20] if re.search(r"\bversion\b", x, re.I)), "")
        names("the header of " + name, line)
        checks("the title of %s holds no version number" % name, not re.search(r"\d\.\d", lines[0]), lines[0])
    plan, short = read_text("ROADMAP.md"), version.rsplit(".", 1)[0]
    checks("ROADMAP.md is up to date for %s" % version, "Updated %s for v%s**" % (month, version) in plan and "stands (v%s," % version in plan)
    checks("COMPARISON.md compares version %s" % short, "| **GAIA %s** |" % short in read_text("COMPARISON.md"))
    # Sentences with the version of today or a planned one in the place of "#". One that is gone is no mistake.
    for name, words, planned in (
            ("FRAMEWORK.md", "same valid inputs, version # gives", False), ("ROADMAP.md", "every step after #", False),
            ("ROADMAP.md", "After # the next ones", False), ("ROADMAP.md", r"# \(today\)", False),
            ("ROADMAP.md", "Together they are release #", True), ("README.md", "release # is planned", True),
            ("ROADMAP.md", r"Phase \d as #", True),
            ("ROADMAP.md", r"^\| \*\*\d\*\* \|[^|]*\| # \|[^|]*\| Open", True)):
        for found in re.findall(words.replace("#", r"(\d+(?:\.\d+)+)"), read_text(name), re.M):
            later = tuple(map(int, found.split("."))) > tuple(map(int, version.split(".")))
            checks("%s: %r fits version %s" % (name, words.replace("#", found), version), later if planned else found in (version, short))

    # Contributors collect their lines under "Unreleased". The release names it.
    log = re.sub(r"[ \t]+$", "", read_text("CHANGELOG.md"), flags=re.M)
    checks("CHANGELOG.md begins with its title and its introduction", bool(re.match(r"\ufeff?\s*# .+\n\s*(?![-*+] )[^#\s]", log)), log[:60])
    checks("CHANGELOG.md: Unreleased stands above every version", "Unreleased" not in re.findall(r"^## (.+)$", log, re.M)[1:])
    log = re.sub(r"^## Unreleased$", "", log, flags=re.M)
    entries = re.findall(r"^## (\S+)(?: — (\S+))?", log, re.M)
    checks("the top entry of CHANGELOG.md is this release", entries[:1] == [(version, date)], str(entries[:1]))
    order = [tuple(map(int, re.findall(r"\d+", v))) for v, _ in entries]
    checks("the entries of CHANGELOG.md run from new to old", order == sorted(set(order), reverse=True), str(entries))
    checks("the dates of CHANGELOG.md run from new to old", [d for _, d in entries] == sorted(
        (d for _, d in entries), reverse=True), str(entries))

    sitemap = read_text("sitemap.xml")
    checks("sitemap.xml has the date of the release", re.findall(r"<lastmod>(.*?)</lastmod>", sitemap) == [date],
           str(re.findall(r"<lastmod>(.*?)</lastmod>", sitemap)))
    names("the foot of the page", " ".join(re.sub("<.*?>", "", p) for p in re.findall(r"<p><b>GAIA [^<]*</b>.*?</p>", read_text("index.html"))))
    home = re.findall(r'rel="canonical" href="([^"]+)"', read_text("web", "template.html"))
    checks("sitemap.xml names the address of the page", re.findall(r"<loc>(.*?)</loc>", sitemap) == home, str(home))
    checks("robots.txt points to the sitemap", home and home[0] + "sitemap.xml" in read_text("robots.txt"))
    for name in ("README.md", "_config.yml"):
        old = [v for v in re.findall(r"\bGAIA (?:Framework )?v?(\d+(?:\.\d+)+)|\bversion:? v?(\d+(?:\.\d+)+)",
                                     read_text(name), re.I)]
        old = [a or b for a, b in old if (a or b) not in (version, "2.0", "1.0")]
        checks("%s names no other version as its own" % name, not old, str(old))


# ------------------------------------------------- 2. numbers in FRAMEWORK.md
class Spec:
    def __init__(self, checks):
        self.checks, self.text = checks, read_text("FRAMEWORK.md")
        self.k = {r["id"]: r for r in csv_rows("constants")}

    def part(self, wanted):
        text = section(self.text, wanted)
        self.checks("FRAMEWORK.md has a section §%s" % wanted, bool(text))
        return text

    def says(self, where, what, pattern, want):
        """Every place that matches has to hold the number, and one has to exist."""
        text = plain(self.part(where).replace("|", " "))
        found = [number(x if isinstance(x, str) else x[0]) for x in re.findall(pattern, text, re.I)]
        self.checks("FRAMEWORK.md §%s states %s" % (where, what), bool(found), "no match for %s, the data says %g" % (pattern, want))
        for got in found:
            self.checks("FRAMEWORK.md §%s, %s" % (where, what), abs(got - want) <= 1e-9 * want,
                        "the document says %g, the data %g" % (got, want))

    def spans(self, where, what, low, high, percent=False):
        """A range such as 5–20 or 10% to 50% that has to appear in a section."""
        text = plain(self.part(where))
        mark = r"\s*%?" if percent else ""
        both = [r"%g(?:\.0+)?0*" % x if x == int(x) else re.escape("%g" % x) + "0*" for x in (low, high)]
        self.checks("FRAMEWORK.md §%s states the range of %s" % (where, what),
                    re.search(r"(?<![\d.])" + both[0] + mark + TO + both[1] + r"(?![\d.]*\d)", text) is not None,
                    "the data says %g to %g" % (low, high))


NUM = r"(\d+(?:\.\d+)?(?:\s*×\s*10[¹²³\d]+)?)"


def constants(checks, spec):
    k = {key: tuple(float(r[c]) if r[c] else None for c in ("value", "low", "high")) for key, r in spec.k.items()}
    spec.says("4.1", "the ratio k of output to input energy", r"\bk\s*(?:≈|=)\s*" + NUM, k["k_in"][0])
    spec.spans("4.1", "k", k["k_in"][1], k["k_in"][2])
    spec.says("4.1", "the serving-stack multiplier S", r"\bS\s*(?:≈|=)\s*" + NUM, k["serving_stack_s"][0])
    spec.spans("4.1", "S", *k["serving_stack_s"][1:])
    spec.says("4.5", "the hardware efficiency", r"(?:≈|=)\s*(\d+(?:\.\d+)?\s*×\s*10[¹²³\d]+)", k["eta_hw"][0])
    spec.says("4.5", "the utilisation u", r"utili[sz]ation[^.|]{0,40}?default\s*(?:of\s*)?" + NUM, k["utilisation_u"][0])
    spec.spans("4.5", "u", *k["utilisation_u"][1:])
    spec.says("4.6", "the embodied share", r"embodied (?:adder|share)\s*(?:=|≈|of|is)\s*" + NUM + r"\s*%",
              100 * k["embodied_adder"][0])
    spec.spans("4.6", "the embodied share", 100 * k["embodied_adder"][1], 100 * k["embodied_adder"][2], percent=True)

    tiers, classes = {}, {}
    for grid in grids(spec.part("4.5")):
        head = [c.lower() for c in grid[0]]
        band = next((i for i, c in enumerate(head) if re.search(r"band|÷", c)), None)
        anchor = next((i for i, c in enumerate(head) if "anchor" in c), None)
        for row in grid[1:]:
            tier = re.match(r"T([1-4])\b", row[0])
            if tier and band is not None and band < len(row):
                tiers.setdefault("band_t" + tier[1], []).append(number(row[band]))
            cls = re.match(r"(Frontier|Mid|Small|Tiny)\b(.*)", row[0], re.I)
            if cls and anchor is not None:
                fleet = "_fleet" if "fleet" in cls[2].lower() else ""
                classes.setdefault("anchor_" + cls[1].lower() + fleet, []).append(number(row[anchor]))
                if band is not None and band != anchor:
                    checks("FRAMEWORK.md §4.5, the band of the anchor for %s" % row[0], number(row[band]) == k["band_t4"][0], row[band])
    for what, found in (("tier", tiers), ("anchor", classes)):
        for key in (x for x in k if x.startswith("band_t" if what == "tier" else "anchor_")):
            checks("FRAMEWORK.md §4.5 has a row for %s" % key, key in found)
            for got in found.get(key, ()):
                checks("FRAMEWORK.md §4.5, %s" % key, got == k[key][0], "the document says %s, the data %g" % (got, k[key][0]))


def defaults(checks, spec):
    """The factors of the facility profiles and of the default region."""
    f = {r["profile"]: r for r in csv_rows("facilities")}
    pue, wue = "4.1", "4.4"
    near = r"[^\d.;]{0,60}?(?:\d+/\d+[^\d.;]{0,20}?)?" + NUM
    for words, profile in ((r"best[- ]in[- ]class", "Hyperscale (best-in-class)"),
                           (r"cloud typical|hyperscale[^.;]{0,20}?typical", "Hyperscale cloud (typical)"),
                           (r"colocation", "Colocation / enterprise (typical)"),
                           (r"legacy", "On-premises (legacy)"),
                           (r"unknown", "Unknown (API default)")):
        checks("facilities.csv has the profile %s" % profile, profile in f)
        if profile in f:
            spec.says(pue, "the PUE of " + profile, "(?:%s)%s" % (words, near), float(f[profile]["pue"]))
            if "unknown" not in words:
                spec.says(wue, "the WUE of " + profile, "(?:%s)%s" % (words, near), float(f[profile]["wue_l_kwh"]))
    regions = csv_rows("regions")
    world = next(r for r in regions if r["region"] == "Global average")
    spec.says("4.3", "the global average grid", r"global average\s*(?:\(|of|is|=|:)\s*" + NUM,
              float(world["ci_location_gco2_kwh"]))
    spec.says("4.4", "the default off-site water factor", NUM + r"\s*L/kWh\s*central", float(world["ewif_l_kwh"]))
    spec.spans("4.4", "the off-site water factor", float(world["ewif_low"]), float(world["ewif_high"]))

    # "30 to 708 g CO2e/kWh": the range across the regions, wherever it is written.
    # DECISIONS.md keeps the numbers of the day of a decision.
    known = [float(r["ci_location_gco2_kwh"]) for r in regions if r is not world]
    said = 0
    for name in ("FRAMEWORK.md", "README.md", "COMPARISON.md"):
        for low, high in re.findall(r"(?<![\d.])(\d+)" + TO + r"(\d+)\s*g(?:rams)?\b", plain(read_text(name))):
            said += 1
            checks("%s: the range of the grids" % name, (float(low), float(high)) == (min(known), max(known)),
                   "%s to %s, the data says %g to %g" % (low, high, min(known), max(known)))
    checks("the documents state the range across the grids", said > 0)


def grade_tables(checks, spec):
    rows = {r["class_code"]: r for r in csv_rows("grading")}
    found = 0
    for grid in grids(spec.part("5.1")):
        for row in grid[1:]:
            code = re.match(r"([LSHR])\b", row[0])
            if not code:
                continue
            r, found = rows[code[1]], found + 1
            typical = next((c for c in row[1:] if re.search(r"\bout", c)), "")
            want = [r["tokens_out_min"]] if r["tokens_out_min"] != "0" else []
            want += [r["tokens_out_max"]] if r["tokens_out_max"] else []
            got = [str(int(number(x))) for x in re.findall(r"\d[\d,]*", typical)]
            checks("FRAMEWORK.md §5.1, the typical output of class %s" % code[1], got[:len(want)] == want,
                   "%r, the data says %s" % (typical, want))
            checks("FRAMEWORK.md §5.1, the name of class %s" % code[1], r["task_class"].lower() in row[0].lower(), row[0])
            tokens = "%s / %s" % (r["tokens_in_default"], r["tokens_out_default"])
            checks("FRAMEWORK.md §5.1, the default tokens of class %s" % code[1], row[-1] == tokens,
                   "the document says %s, the data %s" % (row[-1], tokens))
    checks("FRAMEWORK.md §5.1 has a row per task class", found == len(rows), str(found))

    found = 0
    for grid in grids(spec.part("5.2")):
        codes = [re.match(r"([LSHR])\b", c) for c in grid[0]]
        if sum(bool(c) for c in codes) < 4:
            continue
        for row in grid[1:]:
            letter = row[0][:1]
            for code, cell in zip(codes, row):
                if code and letter in "ABCDE":
                    found += 1
                    limit = float(rows[code[1]]["grade_%s_max_wh" % ("d" if letter == "E" else letter.lower())])
                    checks("FRAMEWORK.md §5.2, grade %s in class %s" % (letter, code[1]), number(cell) == limit,
                           "%r, the data says %g" % (cell, limit))
                    checks("FRAMEWORK.md §5.2, the sign of grade %s in class %s" % (letter, code[1]),
                           re.match(r">|above|over" if letter == "E" else r"≤|<=|up to|to\b", cell) is not None, cell)
    checks("FRAMEWORK.md §5.2 has the limits of four classes and five grades", found == 20, str(found))


def letters(text):
    """'A–B', 'AB', 'C or D' and 'any' as a set of grades."""
    text = plain(text)
    if re.search(r"\bany\b|\ball\b", text, re.I):
        return set("ABCDE")
    ends = re.findall(r"[A-E]", text)
    span = re.search(r"([A-E])\s*[–-]\s*([A-E])", text)
    return set("ABCDE"["ABCDE".index(span[1]):"ABCDE".index(span[2]) + 1]) if span else set(ends)


def flags(text):
    text, out = plain(text), set()
    if re.search(r"\bany\b|\ball\b", text, re.I):
        return {"F0", "F1", "F2+", "Not assessed"}
    if re.search(r"not assessed", text, re.I):
        out.add("Not assessed")
    if re.search(r"F1\s*\+|F1 (?:or|and) (?:more|higher|above)", text):
        out |= {"F1", "F2+"}
    return out | {f for f in ("F0", "F1", "F2+") if re.search(re.escape(f) + r"(?!\w)", text)}


def guidance(checks, spec):
    """§5.4 and guidance.csv give the same sentence for every grade and flag."""
    said = {}
    for grid in grids(spec.part("5.4")):
        for row in grid[1:]:
            key = " ".join(row[:-1]) if len(row) > 2 else row[0]
            split = re.split(r",| and (?=F\d|[Nn]ot)", key, maxsplit=1) if len(row) == 2 else row[:2]
            if len(split) == 2:
                for letter in letters(split[0]):
                    for flag in flags(split[1]):
                        said.setdefault((letter, flag), []).append(row[-1])
    for row in csv_rows("guidance"):
        for letter in row["grades"]:
            for flag in row["flags"].split("|"):
                got = said.get((letter, flag.strip()), [])
                checks("FRAMEWORK.md §5.4, grade %s with %s" % (letter, flag), [same_words(x) for x in got]
                       == [same_words(row["guidance"])], "the document says %s, the data %r" % (got, row["guidance"]))


def levers(checks, spec):
    rows, shown = csv_rows("mitigation"), {}
    for grid in grids(spec.part("6")):
        for row in grid[1:]:
            if re.fullmatch(r"\d+", row[0]):
                shown[int(row[0])] = row
    checks("FRAMEWORK.md §6 has a row per lever", sorted(shown) == [int(r["rank"]) for r in rows], str(sorted(shown)))
    for r in rows:
        cells = [same_words(c) for c in shown.get(int(r["rank"]), [])]
        for column in ("lever", "measured_effect", "evidence"):
            # Inside FRAMEWORK.md a section needs no file name before it.
            checks("FRAMEWORK.md §6, lever %s: %s" % (r["rank"], column), same_words(r[column].replace("FRAMEWORK.md §", "§")) in cells,
                   "the data says %r, the document %s" % (r[column], shown.get(int(r["rank"]))))

    names = [same_words(r["framework"]) for r in csv_rows("frameworks")]
    first = [same_words(row[0]) for grid in grids(section(spec.text, "7")) for row in grid[1:]]
    for name in names:
        checks("FRAMEWORK.md §7 lists %s" % name, any(c.startswith(name) or name.startswith(c) for c in first if c), str(first))
    checks("FRAMEWORK.md §7 lists nothing more than frameworks.csv", len(first) == len(names), "%d and %d" % (len(first), len(names)))

    part = plain(spec.part("8"))
    for d in tables.DEPLOYMENTS:
        scope = re.match(r"Scope \d(?:, category \d+)?", d["scope"])[0]
        checks("FRAMEWORK.md §8 names %s for %s" % (scope, d["name"]), same_words(scope) in same_words(part))


# -------------------------------------------------------- 3. counts of the data
def counts(checks):
    models = [r for r in csv_rows("models") if r["model"] != CUSTOM]
    now = [r for r in models if r["status"] == "current"]

    def of(rows):
        return {"models": len(rows), "open": sum(r["openness"] == "open" for r in rows),
                "providers": len({r["provider"] for r in rows})}

    every, current = of(models), of(now)
    regions = len(csv_rows("regions"))
    either = {what: {every[what], current[what]} for what in every}
    # A sentence may also count the rows that have one thing in common.
    derived = {sum("T4-physics(" in r["basis"] for r in rows) for rows in (models, now)}
    parts = derived | {sum(r["tier"] == tier for r in rows) for tier in tables.TIERS for rows in (models, now)}
    parts |= {sum(r["basis"].startswith("Class anchor") for r in rows) for rows in (models, now)}
    parts |= {sum("arxiv" in r["source"].lower() for r in models), sum(r["vintage"] == r["released"] for r in models)}
    rules = [
        ("current models", r"current (?:models|rows|model rows)", {current["models"]}),
        ("superseded models", r"(?:superseded|legacy|older) (?:models|rows|model rows)", {len(models) - len(now)}),
        ("models", r"(?:models|rows|model rows)", either["models"] | parts),
        ("derived values", r"(?:values|rows|models) (?:are )?derived", derived),
        ("providers", r"providers", either["providers"]),
        ("open models", r"(?:of them (?:are |have |with )?)?open(?:[- ]weights?)?(?: (?:models|rows))?(?=[ ,.);])",
         either["open"]),
        ("regions", r"(?:grid )?regions", {regions, regions - 1}),
        ("facility profiles", r"facility profiles", {len(csv_rows("facilities"))}),
        ("task classes", r"task classes", {len(csv_rows("grading"))}),
        ("levers", r"(?:mitigation )?levers", {len(csv_rows("mitigation"))}),
        ("terms", r"terms", {len(csv_rows("glossary"))}),
    ]
    words = "one two three four five six seven eight nine ten eleven twelve".split()
    seen = 0
    for name in ("README.md", "COMPARISON.md"):
        text = plain(FENCE.sub("", read_text(name)))
        for what, pattern, allowed in rules:
            for count in re.findall(r"(?<![\w.–-])(\d+|%s) %s\b" % ("|".join(words), pattern), text, re.I):
                n = int(count) if count.isdigit() else words.index(count.lower()) + 1
                # "two models" and "three levers" are ordinary sentences, not totals.
                if n > 3 or name == "README.md" and count.isdigit():
                    seen += 1
                    checks("%s counts %s %s" % (name, count, what), n in allowed, "the data says %s" % sorted(allowed))
    checks("README.md states counts of the data", seen >= 3, str(seen))
    readme = read_text("README.md")
    for name in sorted(os.listdir(DATA)):
        if name.endswith(".csv"):
            checks("README.md lists data/%s" % name, name in readme)
    weight, said = os.path.getsize(os.path.join(ROOT, "index.html")) / 1000, re.search(r"\*\*Web page\*\* \| About (\d+) KB", read_text("ROADMAP.md"))
    checks("ROADMAP.md states the weight of the page", bool(said) and abs(int(said.group(1)) - weight) <= 10, "%.0f KB" % weight)


# --------------------------------------------------------- 4. evidence/
def told(value, quote):
    """The quote holds the number of the table: 256K also as 262,144 or 256,000, and 35.3 billion as 35259818545.

    270M and 1.6T are 0.27 and 1600 billion. From 100 billion up the table has whole numbers, so 685 is 684531386000 as
    well. A quote without a digit, such as "two million tokens", is not compared."""
    hit = re.fullmatch(r"(\d+(?:\.\d+)?)([KM]?)", value)
    said = re.findall(r"\d[\d,]*(?:\.\d+)?", re.sub(r"\bone (?=(?:m|b|tr)illion)", "1 ", quote, flags=re.I))
    near = 0.5 if re.fullmatch(r"\d{3,}", value) else 0.005 if re.fullmatch(r"0\.\d\d", value) else 0.05
    sizes = {"K": (1, 1e3, 2 ** 10), "M": (1, 1e6, 2 ** 20), "": (1, 1e9, 1e3, 1e-3)}
    return bool(hit) and (not said or any(abs(float(n.replace(",", "")) / size - float(hit[1])) < near
                                          for n in said for size in sizes[hit[2]]))


def evidence(checks):
    """A line of evidence quotes an official page. An open one waits for a person."""
    models = {r["model"]: r for r in csv_rows("models")}
    seen = set()
    for name, lines in stated.evidence():
        checks("evidence/%s has lines" % name, len(lines) > 0)
        for line in lines:
            where = "evidence/%s: %s, %s" % (name, line["model"], line["field"])
            cell = (line["model"], line["field"])
            now = models.get(line["model"], {}).get(line["field"])
            checks(where + " is a cell of models.csv, named once in evidence/", now is not None and cell not in seen)
            seen.add(cell)
            checks(where + " has a state", line["state"] in ("applied", "confirmed", "open", "kept"), line["state"])
            want = line["official"] if line["state"] in ("applied", "confirmed") else line["before"]
            checks(where + " fits the table", now == want, "%s: the table has %r, not %r" % (line["state"], now, want))
            checks(where + " is a difference", line["before"] != line["official"])
            checks(where + " has a quote and an address", len(line["quote"]) > 8 and line["address"].startswith("https://"),
                   "the address reads %(address)r. A text that holds a comma has to stand in double quotes" % line)
            if line["field"] in stated.WINDOWS + stated.COUNTS:
                checks(where + " stands in its quote", told(line["official"], line["quote"]), "%(official)s: %(quote)s" % line)


# ------------------------------------------------- 5. links, files, sections
def repository_files():
    out = set()
    for folder, folders, files in walk():
        base = os.path.relpath(folder, ROOT)
        out |= {os.path.normpath(os.path.join(base, x)) for x in folders + files}
    return out


def links(checks):
    pages = DOCS + [os.path.relpath(os.path.join(folder, f), ROOT) for folder, _, files in
                    walk(os.path.join(ROOT, ".github")) for f in files if f.endswith(".md")]
    texts = {name: read_text(name) for name in pages}
    own = r"https://github\.com/moseskolleh/GAIA-Framework-/(?:blob|tree|raw)/main/"
    for name, text in texts.items():
        for target in re.findall(r"\]\(\s*<?([^)\s>]+)", FENCE.sub("", text)) + re.findall(r"^\[[^\]]+\]:\s*(\S+)", text, re.M):
            target = re.sub("^" + own, "/", target)
            if re.match(r"[a-z]+:", target):
                continue
            path, _, anchor = target.partition("#")
            home = "" if path.startswith("/") else os.path.dirname(name)
            path = os.path.normpath(os.path.join(home, path.lstrip("/"))) if path else name
            there = os.path.exists(os.path.join(ROOT, path))
            checks("%s: the link to %s leads somewhere" % (name, target), there)
            if anchor and there and path.endswith(".md"):
                checks("%s: the heading behind %s exists" % (name, target),
                       anchor in anchors(texts.get(path) or read_text(path)))
    for path in re.findall(own + r"([^\"#?\s]+)", read_text("web", "template.html") + "".join(
            read_text("web", "js", f) for f in os.listdir(os.path.join(ROOT, "web", "js")))):
        checks("the page links to %s, which exists" % path, os.path.exists(os.path.join(ROOT, path)))

    # A path in code marks is a promise too. Three files are left out, because
    # they name what is planned (the roadmap) or gone (the ledger, the history).
    there = repository_files()
    top = {p.split(os.sep)[0] for p in there}
    for name in ("ROADMAP.md", "DECISIONS.md", "CHANGELOG.md"):
        texts.pop(name, None)
    for name, text in texts.items():
        for path in set(re.findall(r"`((?:[\w.-]+/)+[\w.*-]*|[\w-]+\.(?:py|csv|js|json|md|xlsx|html|xml|yml|txt))`", text)):
            pattern = re.escape(path.rstrip("/")).replace(r"\*\*", ".*").replace(r"\*", "[^/]*")
            if path.split("/")[0] in top or "/" not in path:
                checks("%s: the file %s exists" % (name, path),
                       any(re.fullmatch("(?:.*/)?" + pattern, p) for p in there))


def references(checks):
    text = read_text("FRAMEWORK.md")
    spec = {re.match(r"\d+(?:\.\d+)?", title)[0] for _, title in headings(text) if re.match(r"\d", title)}
    # "§8.5" is item 5 of the list in a section that has no headings of its own.
    for number_ in [n for n in spec if "." not in n and not any(s.startswith(n + ".") for s in spec)]:
        spec |= {"%s.%s" % (number_, item) for item in re.findall(r"^(\d+)\. ", section(text, number_), re.M)}
    steps = {re.match(r"\d+\.\d+", title)[0] for _, title in headings(read_text("ROADMAP.md"))
             if re.match(r"\d+\.\d+", title)}
    checks("the sections and steps are found", len(spec) > 25 and len(steps) > 30, "%d, %d" % (len(spec), len(steps)))
    files = [os.path.join("data", f) for f in os.listdir(DATA)] + ["build_site.py", "build_workbook.py"]
    for folder in ("web", "gaia", ".github", "tools", "schemas"):
        for base, _, names in walk(os.path.join(ROOT, folder)):
            files += [os.path.relpath(os.path.join(base, n), ROOT) for n in names]
    files += [f for f in DOCS if f not in ("CHANGELOG.md", "ROADMAP.md")]
    seen = 0
    for name in sorted(files):
        text = read_text(name)
        for line, content in enumerate(text.split("\n"), 1):
            content = re.sub(r"(?:COMPARISON|DECISIONS|ROADMAP)(?:\.md)?\]?(?:\([^)]*\))?,? §+\s*[\d.]+", "", content)
            for found in re.findall(r"§§?\s?(\d+(?:\.\d+)?)(?:\s?(?:–|-|to|and|,)\s?§?(\d+\.\d+))?", content) \
                    + [(x, "") for x in re.findall(r"FRAMEWORK\.md (?:section )?(\d+(?:\.\d+)?)", content)]:
                for number_ in filter(None, found):
                    seen += 1
                    checks("%s line %d: §%s exists in FRAMEWORK.md" % (name, line, number_), number_ in spec)
            for step in re.findall(r"ROADMAP(?:\.md)?,? steps? (\d+\.\d+)", content):
                seen += 1
                checks("%s line %d: step %s exists in ROADMAP.md" % (name, line, step), step in steps)
    checks("sections and steps are quoted", seen > 100, str(seen))

    # A new ranking renumbers the levers. These documents quote them by number.
    ranks = {r["id"]: r["rank"] for r in csv_rows("mitigation")}
    for name in ("FRAMEWORK.md", "DECISIONS.md", "COMPARISON.md", "README.md"):
        text = plain(read_text(name))
        for hit in re.finditer(r"\blever (\d+)\b", text):
            checks("%s: lever %s exists" % (name, hit[1]), hit[1] in ranks.values())
            around = text[max(0, hit.start() - 60):hit.end() + 60].lower()
            for word, key in (("disclos", "disclosure"), ("hosting region", "clean_region"), ("prompt cach", "cache")):
                if word in around:
                    checks("%s: the number of the lever %s" % (name, key), hit[1] == ranks[key],
                           "it is lever %s: … %s …" % (ranks[key], around))


def main():
    checks = Checks()
    spec = Spec(checks)
    versions(checks)
    constants(checks, spec)
    defaults(checks, spec)
    grade_tables(checks, spec)
    guidance(checks, spec)
    levers(checks, spec)
    counts(checks)
    stated.check(checks)
    evidence(checks)
    links(checks)
    references(checks)
    checks.at_least(LEAST)
    return checks.report("documents")


if __name__ == "__main__":
    raise SystemExit(main())
