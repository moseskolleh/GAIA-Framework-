#!/usr/bin/env python3
"""List every cell of data/ that changed since another version, old and new.

    python3 tools/data_changes.py main          compare with a branch or a commit

No test can see a wrong digit when the number stays plausible: 38 is as good a
number as 83. A person who holds the source next to this list can. CI writes the
list into the summary of every pull request.

Exit code 1 when a number or a tier that changes results moved, or a row went,
and no new line of CHANGELOG.md names the row (FRAMEWORK.md §9: never silently). A slip in
a row that nobody meant to touch is found that way.
"""

import csv
import io
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEYS = {"constants": "id", "equivalents": "id", "frugality": "id", "glossary": "id", "mitigation": "id",
        "notices": "id", "facilities": "profile", "frameworks": "framework", "grading": "task_class",
        "models": "model", "regions": "region", "standards": "standard"}
RESULTS = {"constants": ("value", "low", "high"), "equivalents": ("factor",),
           "facilities": ("pue", "pue_low", "pue_high", "wue_l_kwh", "wue_low", "wue_high"),
           "grading": ("tokens_in_default", "tokens_out_default", "grade_a_max_wh", "grade_b_max_wh",
                       "grade_c_max_wh", "grade_d_max_wh"),
           "models": ("wh_per_1k_output_tokens_it", "wh_low", "wh_high", "tier"),
           "regions": ("ci_location_gco2_kwh", "ci_low", "ci_high", "ewif_l_kwh", "ewif_low", "ewif_high")}
WHOLE = "(whole row)"


def git(*args):
    res = subprocess.run(["git", "-C", ROOT] + list(args), capture_output=True)
    return res.stdout.decode("utf-8-sig") if res.returncode == 0 else ""


def text_of(*path):
    path = os.path.join(ROOT, *path)
    if not os.path.exists(path):
        return ""
    with open(path, encoding="utf-8-sig", newline="") as f:
        return f.read()


def names(name):
    """The names of all rows as they stand now."""
    return [r.get(KEYS.get(name, "")) or "" for r in
            csv.DictReader(io.StringIO(text_of("data", name + ".csv"), newline=""))]


def table_changes(name, old, new):
    """[(row, column, before, after)] for one table."""
    before, after = (list(csv.DictReader(io.StringIO(text, newline=""))) for text in (old, new))
    key = KEYS.get(name, "")
    # A table that got its ids in between, and no row, is matched line by line.
    if key and before and key not in before[0] and len(before) == len(after):
        before = [{key: now.get(key), **was} for was, now in zip(before, after)]
    before, after = ({r.get(key) or "row %d" % i: r for i, r in enumerate(rows, 1)} for rows in (before, after))
    out = [(key, WHOLE, "there", "removed") for key in before if key not in after]
    for key, row in after.items():
        was = before.get(key)
        for column in dict.fromkeys(list(row) + list(was or ())):
            a, b = (was or {}).get(column) or "", row.get(column) or ""
            if a != b:
                out.append((key, column, a if was else "(new row)", b))
    return out


def named(key, log, keys):
    """GPT-5.5 is not named by a line about GPT-5.5 Pro, nor o3 by one about o3-mini."""
    for longer in keys:
        if key != longer and key in longer:
            log = log.replace(longer, "")
    return re.search(r"(?<![\w.-])%s(?![\w-]|\.\w)" % re.escape(key), log) is not None


def moved(old, new):
    """How far a number moved, or nothing when the cells hold words."""
    try:
        return "%+.0f%%" % (100 * (float(new) / float(old) - 1))
    except (ValueError, ZeroDivisionError):
        return ""


def cell(text):
    text = text.replace("|", "\\|").replace("\r", "").replace("\n", " ")
    return "(empty)" if text == "" else text if len(text) < 160 else text[:157] + "..."


def main():
    if len(sys.argv) != 2:
        print(__doc__.strip())
        return 2
    base = git("rev-parse", "--verify", "--quiet", sys.argv[1] + "^{commit}").strip()
    if not base:
        print("%s is not a version that git knows" % sys.argv[1], file=sys.stderr)
        return 2
    files = {os.path.basename(f) for f in git("ls-tree", "--name-only", base, "data/").split()}
    files |= set(os.listdir(os.path.join(ROOT, "data")))
    known = set(git("show", base + ":CHANGELOG.md").splitlines())
    log = "\n".join(line for line in text_of("CHANGELOG.md").splitlines() if line not in known)

    total, silent = 0, []
    print("## Changed cells in data/\n")
    for name in sorted(f[:-4] for f in files if f.endswith(".csv")):
        found = table_changes(name, git("show", "%s:data/%s.csv" % (base, name)), text_of("data", name + ".csv"))
        if not found:
            continue
        total += len(found)
        print("### %s.csv\n\n| Row | Column | Before | After | Change |\n|---|---|---|---|---|" % name)
        keys = {key for key, *_ in found} | set(names(name))
        counts = RESULTS.get(name, ()) + (WHOLE,) * (name in RESULTS)
        for key, column, a, b in found:
            print("| %s | %s | %s | %s | %s |" % (cell(key), column, cell(a), cell(b), moved(a, b)))
            if a != "(new row)" and column in counts and not named(key, log, keys):
                silent.append("data/%s.csv, %s: %s changed from %s to %s" % (name, key, column, cell(a), cell(b)))
        print()
    print("%d cells changed. Check every number against its source before you approve." % total
          if total else "No cell changed.")
    if silent:
        said = ["", "CHANGELOG.md does not name these changes. Were they meant?", ""] + ["- " + s for s in silent]
        print("\n".join(said))
        print("\n".join(said), file=sys.stderr)
    return 1 if silent else 0


if __name__ == "__main__":
    raise SystemExit(main())
