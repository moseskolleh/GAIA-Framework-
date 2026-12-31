#!/usr/bin/env python3
"""What differs between two versions of the workbook, cell by cell.

    python3 tools/workbook_diff.py OLD.xlsx NEW.xlsx

Git shows a workbook as one binary file. This lists the values, formulas,
formats, input checks, names and sheet settings that changed, so a reviewer can
read them. Exit code 0 when the contents are equal, 1 when they differ.

It reads the files with the standard library and shares no code with the
builder, because it also checks the builder's work (ROADMAP.md step 0.6).
"""

import hashlib
import posixpath
import sys
import xml.etree.ElementTree as ET
import zipfile

MAIN = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
RELATION = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
SHOWN = 40


def tag(element):
    return element.tag.split("}")[-1]


def same_form(element):
    """The XML of an element in a form that does not depend on who wrote it."""
    return ET.canonicalize(ET.tostring(element, encoding="unicode"), strip_text=False)


def styles(root):
    """(what each cell format looks like, the other parts of the style sheet).

    A cell holds only the number of its format. The number changes when a format
    is added before it, so the format itself is what has to be compared."""
    part = {tag(child): child for child in root}
    lists = {name: [same_form(x) for x in part[name]] for name in ("fonts", "fills", "borders") if name in part}
    codes = {x.get("numFmtId"): x.get("formatCode") for x in part.get("numFmts", [])}
    looks = []
    for xf in part.get("cellXfs", []):
        look = {name: lists[name][int(xf.get(key, 0))] for name, key in
                (("fonts", "fontId"), ("fills", "fillId"), ("borders", "borderId")) if name in lists}
        look["number format"] = codes.get(xf.get("numFmtId"), "built in, number " + xf.get("numFmtId", "0"))
        look["alignment and lock"] = "".join(same_form(x) for x in xf)
        look["other format settings"] = rest_of(xf, "fontId", "fillId", "borderId", "numFmtId")
        looks.append(look)
    skip = ("fonts", "fills", "borders", "numFmts", "cellXfs")
    return looks, {name: same_form(x) for name, x in part.items() if name not in skip}


def rest_of(element, *known):
    """The attributes that are not compared by name, as one text."""
    return " ".join("%s=%s" % kv for kv in sorted(element.attrib.items()) if kv[0] not in known)


def text_of(item):
    """A shared string: its text, or its XML when parts of it have a format."""
    if item.find(MAIN + "r") is not None:
        return same_form(item)
    return "".join(t.text or "" for t in item.iter(MAIN + "t"))


def contents(path):
    """The whole file as {place: {what: text}}. Two equal files give two equal answers."""
    out = {}
    with zipfile.ZipFile(path) as archive:
        parts = {name: archive.read(name) for name in archive.namelist() if not name.endswith("/")}
    root = {name: ET.fromstring(data) for name, data in parts.items() if name.endswith((".xml", ".rels"))}
    strings = [text_of(x) for x in root.get("xl/sharedStrings.xml", [])]
    looks, rest = styles(root["xl/styles.xml"])
    for name, xml in rest.items():
        out["style sheet, " + name] = {"content": xml}

    book, sheets = root["xl/workbook.xml"], {}
    targets = {r.get("Id"): posixpath.normpath(posixpath.join("xl", r.get("Target").lstrip("/")))
               .replace("xl/xl/", "xl/") for r in root["xl/_rels/workbook.xml.rels"]}
    for child in book:
        if tag(child) == "sheets":
            out["workbook"] = {"order of the sheets": ", ".join(s.get("name") for s in child)}
            for s in child:
                sheets[targets[s.get(RELATION)]] = s.get("name")
                out["sheet " + s.get("name")] = {"state": s.get("state", "visible")}
        elif tag(child) == "definedNames":
            for n in child:
                own = " of sheet " + n.get("localSheetId") if n.get("localSheetId") else ""
                out["name " + n.get("name") + own] = {"range": n.text or "", "settings": rest_of(n, "name", "localSheetId")}
        else:
            out["workbook, " + tag(child)] = {"content": same_form(child)}

    done = {"xl/workbook.xml", "xl/styles.xml", "xl/sharedStrings.xml"} | set(sheets)
    for part, sheet in sheets.items():
        for child in root[part]:
            if tag(child) == "sheetData":
                for row in child:
                    kept = rest_of(row, "r", "spans")
                    if kept:
                        out["%s, row %s" % (sheet, row.get("r"))] = {"settings": kept}
                    for c in row:
                        out["%s!%s" % (sheet, c.get("r"))] = cell(c, strings, looks)
            elif tag(child) == "dataValidations":
                for check in child:
                    out["%s, input check of %s" % (sheet, check.get("sqref"))] = {"rule": same_form(check)}
            else:
                place = out.setdefault("sheet " + sheet, {})
                place[tag(child)] = place.get(tag(child), "") + same_form(child)
    for name in parts:
        if name not in done:
            out["part " + name] = {"content": same_form(root[name]) if name in root
                                   else hashlib.sha256(parts[name]).hexdigest()}
    return out


def cell(c, strings, looks):
    formula, value = c.find(MAIN + "f"), c.find(MAIN + "v")
    inline = c.find(MAIN + "is")
    shown = "" if value is None else value.text or ""
    if c.get("t") == "s":
        shown = strings[int(shown)]
    elif inline is not None:
        shown = text_of(inline)
    out = {"value": shown, "type": c.get("t", "n").replace("inlineStr", "s"), "settings": rest_of(c, "r", "s", "t")}
    if formula is not None:
        out["formula"] = "=" + (formula.text or "")
        out["formula settings"] = rest_of(formula)
    if looks:
        out.update(looks[int(c.get("s", 0))])
    return out


def equal(what, a, b):
    if a == b:
        return True
    try:        # the last digits of a computed value can depend on the machine
        return what == "value" and abs(float(a) - float(b)) <= 1e-9 * max(abs(float(a)), abs(float(b)))
    except (TypeError, ValueError):
        return False


def short(text):
    text = "nothing" if text in (None, "") else " ".join(str(text).split())
    return text if len(text) < 90 else text[:87] + "..."


def differences(old, new):
    """[sentence] for every difference between two files. Empty means equal."""
    a, b, out = contents(old), contents(new), []
    for place in list(b) + [p for p in a if p not in b]:
        if place not in a or place not in b:
            here = a.get(place) or b[place]
            text = here.get("formula") or here.get("value") or here.get("range") or ""
            out.append("%s %s%s" % (place, "is new" if place in b else "is gone", ": " + short(text) if text else ""))
            continue
        for what in dict.fromkeys(list(a[place]) + list(b[place])):
            if not equal(what, a[place].get(what), b[place].get(what)):
                words = a[place].get(what), b[place].get(what)
                xml = any(str(w).startswith("<") for w in words)
                out.append("%s: %s %s" % (place, what, "differs" if xml else "was %s, is %s" % tuple(map(short, words))))
    return out


def show(found):
    for line in found[:SHOWN]:
        print("  " + line)
    if len(found) > SHOWN:
        print("  ... and %d more" % (len(found) - SHOWN))


def main():
    if len(sys.argv) != 3:
        print(__doc__.strip())
        return 2
    found = differences(*sys.argv[1:])
    print("%d differences" % len(found) if found else "The contents are equal.")
    show(found)
    return 1 if found else 0


if __name__ == "__main__":
    raise SystemExit(main())
