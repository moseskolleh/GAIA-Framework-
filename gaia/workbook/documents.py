"""Texts the workbook takes from FRAMEWORK.md and CHANGELOG.md.

The limitations, the sources and the history have one home, the documents. This
module reads them, so a sheet can never leave one out. It stops the build when a
section cannot be found, because a silent gap would look like a complete list.
"""

import os
import re

from .. import tables

UNRELEASED = "Unreleased"       # the heading of CHANGELOG.md over changes that have no version yet


def _text(name):
    with open(os.path.join(tables.ROOT, name), encoding="utf-8") as f:
        return f.read()


def plain(markdown):
    """Markdown as plain text: no asterisks, backticks or link targets."""
    out = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", markdown)
    out = re.sub(r"\*\*(.+?)\*\*", r"\1", out)
    out = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"\1", out)
    out = re.sub(r"`([^`]*)`", r"\1", out)
    return re.sub(r"\s+", " ", out).strip()


def _missing(what):
    raise SystemExit("build_workbook.py: %s. Check the headings, or gaia/workbook/documents.py." % what)


def section(number):
    """The body of the section "## <number>. ..." of FRAMEWORK.md."""
    m = re.search(r"^## %d\. .*?$(.*?)(?=^## |\Z)" % number, _text("FRAMEWORK.md"), re.M | re.S)
    return m.group(1) if m else _missing("FRAMEWORK.md has no section %d" % number)


def items(body):
    """The bullets of a section, each with its continuation lines."""
    found = []
    for line in body.splitlines():
        if re.match(r"\s*(?:[-*]|\d+\.)\s+", line) and not re.match(r"\s*\*[^*\s].*\*\s*$", line):
            found.append(re.sub(r"^\s*(?:[-*]|\d+\.)\s+", "", line))
        elif found and line.startswith("  ") and line.strip():
            found[-1] += " " + line.strip()
    return [plain(x) for x in found]


def limitations():
    """§10, one text per limitation."""
    return items(section(10)) or _missing("FRAMEWORK.md §10 lists no limitations")


def sources():
    """§11 as [(group, source)]. A group is one line, its sources stand between dots."""
    out = []
    for line in section(11).splitlines():
        line = re.sub(r"^\s*[-*]\s+(?=\S)", "", line).strip()
        if not line or line.startswith(("---", "*GAIA", "|--")):
            continue
        group, _, rest = line.partition(":")
        if not rest or len(group) > 60:
            continue
        parts = re.split(r"\s+·\s+", rest.strip().rstrip("."))
        out += [(plain(group), plain(p)) for p in parts if p.strip()]
    return out or _missing("FRAMEWORK.md §11 lists no sources")


def history():
    """CHANGELOG.md as [(version, date, part, change)], newest first. Changes after the last version come before it."""
    out, version, date, part, open_, heads = [], None, "", "", False, None
    for line in _text("CHANGELOG.md").splitlines():
        head = re.match(r"## \[?(?:v?(\d+\.\d+(?:\.\d+)?)|%s)\]?\s*(?:[—–-]+\s*)?(.*)$" % UNRELEASED, line)
        if head:
            version, date, part, open_ = head.group(1) or UNRELEASED, head.group(2).strip(), "Summary", False
        elif version is None or line.strip() in ("", "---"):
            open_ = False
        elif line.startswith("#"):
            part, open_ = plain(line.lstrip("#")), False
        elif line.lstrip().startswith("|"):
            cells = [plain(c) for c in line.strip().strip("|").split("|")]
            if heads is None:
                heads = cells
            elif not all(re.fullmatch(r":?-+:?", c) for c in cells):
                out.append([version, date, part, ". ".join("%s: %s" % x for x in zip(heads, cells) if x[1]) + "."])
            open_ = False
            continue
        elif re.match(r"\s*(?:[-*]|\d+\.)\s+", line):
            out.append([version, date, part, re.sub(r"^\s*(?:[-*]|\d+\.)\s+", "", line)])
            open_ = True
        elif open_:
            out[-1][3] += " " + line.strip()
        else:
            out.append([version, date, part, line.strip()])
            open_ = True
        heads = None                    # the line was no table row
    if not out:
        _missing("CHANGELOG.md has no entries")
    newest = sum(entry[0] == UNRELEASED for entry in out)
    if tables.VERSION not in [entry[0] for entry in out]:
        out.insert(newest, [tables.VERSION, tables.VERSION_DATE, "This version", "The changes of this version are described in CHANGELOG.md."])
    return [(v, d, p, plain(t)) for v, d, p, t in out]
