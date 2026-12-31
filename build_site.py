#!/usr/bin/env python3
"""Build index.html, the GAIA web page, from web/ and data/.

    python3 build_site.py               write index.html
    python3 build_site.py --check       fail when index.html is out of date
    python3 build_site.py --out PAGE    write to another path

The page is a build artifact: one file, no external requests, no fonts, no
analytics. Its data comes from data/*.csv through gaia/tables.py, the same
loader the workbook uses, so the two tools cannot drift apart (FRAMEWORK.md §9).

    web/template.html    markup with {{...}} placeholders
    web/modules.json     the order in which web/js and web/css are joined
    web/js/*.js          "logic" files are pure and run in Node, "view" files draw
    web/css/*.css        styles
"""

import argparse
import base64
import hashlib
import json
import os
import re
import sys
from collections import Counter

from gaia import tables, validate

WEB = os.path.join(tables.ROOT, "web")
OUT = os.path.join(tables.ROOT, "index.html")


def read(*path):
    with open(os.path.join(WEB, *path), encoding="utf-8") as f:
        return f.read()


def modules():
    return json.loads(read("modules.json"))


def page_data(loaded=None):
    """Everything the page knows, as one object (D in the scripts)."""
    data = {
        "version": tables.VERSION, "version_date": tables.VERSION_DATE,
        "defaults": tables.DEFAULTS, "custom_model": tables.CUSTOM_MODEL,
        "tiers": list(tables.TIERS), "classes": list(tables.CLASSES),
    }
    data.update(loaded or tables.everything())
    # When a notice applies is a rule in web/js/engine.js. The column is for people.
    data["notices"] = {key: {"text": row["text"]} for key, row in data["notices"].items()}
    # Only the row that stands for an unknown region has a range over all of them.
    data["regions"] = [dict(row, spread=row.get("spread")) for row in data["regions"]]
    return data


PIECE = re.compile(r"(?<=[.:]) (?=\S)")
SIGNS = "0123456789abcdefghijklmnopqrstuvwxyz"


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def pack(data):
    """The page data without its repetition: tables as { cols, texts }, with their
    "keys" where the rows are looked up by an id. "cols" holds the values of
    each column.

    A column whose values repeat becomes a list of its distinct values in
    "texts" and a position per row, where that is shorter: one sign per row, 0
    to 9 and then a to z, or a list of numbers when that is not enough. A text
    itself becomes a list where some of its sentences stand in other texts too:
    a number is the place of such a sentence in "pieces". unpack() in
    web/js/data.js reverses both.
    """
    out = {"plain": {}, "tables": {}}
    for name, table in data.items():
        keys = list(table) if isinstance(table, dict) else []
        rows = [table[key] for key in keys] or table
        if not (isinstance(rows, list) and rows and all(isinstance(r, dict) and r.keys() == rows[0].keys() for r in rows)):
            out["plain"][name] = table
            continue
        texts, columns = {}, {}
        for c in rows[0]:
            values = [r[c] for r in rows]
            # By the written value: 1 and true are equal in Python, not here.
            distinct = {compact(v): v for v in values}
            at = {v: i for i, v in enumerate(distinct)}
            places, listed = [at[compact(v)] for v in values], list(distinct.values())
            if len(listed) <= len(SIGNS):
                places = "".join(SIGNS[p] for p in places)
            # A list in "texts" is a text in pieces, so a value that is a list stays in its row.
            if len(compact(places)) + len(compact({c: listed})) < len(compact(values)) and not any(isinstance(v, list) for v in listed):
                texts[c], values = listed, places
            columns[c] = values
        out["tables"][name] = {"cols": columns, "texts": texts}
        if keys:
            out["tables"][name]["keys"] = keys
    lists = [t for table in out["tables"].values() for t in table["texts"].values() if all(isinstance(v, str) for v in t)]
    often = Counter(p for texts in lists for text in texts for p in PIECE.split(text))
    pieces = out["pieces"] = [p for p, n in often.items() if n > 1 and len(p) > 12]
    place = {p: i for i, p in enumerate(pieces)}
    for texts in lists:
        for i, text in enumerate(texts):
            parts = []
            for p in PIECE.split(text):
                if p not in place and parts and isinstance(parts[-1], str):
                    parts[-1] += " " + p
                else:
                    parts.append(place.get(p, p))
            if parts != [text]:
                texts[i] = parts
    return out


# The readable source is web/. The page carries the same program and the same
# styles without comments and without the blanks that mean nothing. A text in
# quotes and a regular expression stay as they are.
TEXT = r"""(?P<text>"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')"""
TOKEN = re.compile(TEXT + r"|(?P<comment>/\*.*?\*/|//[^\n]*)|(?P<blank>\s+)|(?P<word>[\w$]+)|(?P<sign>\+\+|--|.)", re.S)
PATTERN = re.compile(r"/(?:[^/\\\[\n]|\\.|\[(?:[^\]\\\n]|\\.)*\])+/[a-z]*")
# After these a slash opens a regular expression. After a value it divides.
OPENS_AFTER = set("(,=:[!&|?{;+-*/%~^<>") | {"", "return", "typeof", "case", "in", "else", "do"}
# No statement ends after the first signs or before the second ones, so a line
# break there means nothing. The others stay: one statement stands on one line.
GOES_ON, STILL_ON = set("(,[{=:?&|+*<>"), set(".,)]}?:&|")
STYLE = re.compile(TEXT + r"|(?P<end>\s*;?\s*\}\s*)|(?P<sign>\s*[{;,]\s*)|(?P<colon>:\s+)|(?P<blank>\s+)")


def squeeze_script(text):
    out, heads, head, before, last, gap, at = [], [], False, "", "", "", 0
    const = [False]     # for each open bracket: does its statement begin with "const"?
    while at < len(text):
        match = TOKEN.match(text, at)
        kind, token = match.lastgroup, match.group(0)
        if token == "/":
            if last in ("}", "of"):
                raise SystemExit("build_site.py: this slash can be read in two ways, so write it differently: " + text[max(0, at - 30):at + 30])
            if head if last == ")" else last in OPENS_AFTER and before != ".":
                token = PATTERN.match(text, at).group(0)
        at += len(token)
        if kind in ("blank", "comment"):
            gap = "\n" if "\n" in gap + token else " "
            continue
        # "const a = 1; const b = 2;" is one statement: "const a = 1, b = 2;".
        if token == "const" and last == ";" and const[-1]:
            out[-1], last, gap = ",\n" if gap == "\n" else ",", ",", ""
            continue
        # A line break can end a statement, so most of them stay. A blank stays
        # where two words, or two signs like "+ +", would grow together.
        ends = gap == "\n" and last and last not in GOES_ON and token not in STILL_ON
        const[-1] = last != "." if token == "const" else const[-1] and last != ";" and not ends
        if ends:
            out.append("\n")
        elif gap and (re.match(r"\w\w|\+\+|--|//|\d\.", last[-1:] + token[0]) or "$" in (last[-1:], token[0])):
            out.append(" ")
        out.append(token)
        if token in ("(", "[", "{"):
            const.append(False)
        elif token in (")", "]", "}") and len(const) > 1:
            const.pop()
        # The brackets of "if (…)" are followed by a statement, not by a sign.
        if token == "(":
            heads.append(last in ("if", "while", "for"))
        elif token == ")":
            head = bool(heads) and heads.pop()
        before, last, gap = last, token, ""
    return "".join(out)


def squeeze_style(text):
    def sub(match):
        return {"text": match.group(0), "end": "}\n", "sign": match.group(0).strip(), "colon": ":", "blank": " "}[match.lastgroup]
    return STYLE.sub(sub, re.sub(TEXT + r"|/\*.*?\*/", lambda m: m.group("text") or " ", text, flags=re.S)).strip()


def stats(models):
    """The counts the page prints. Superseded rows and the placeholder row for
    a user's own figure are not models one can choose, so they do not count."""
    current = [m for m in models if m["status"] == "current" and not tables.is_custom(m)]
    return {
        "MODEL_COUNT": str(len(current)),
        "OPEN_COUNT": str(sum(m["openness"] == "open" for m in current)),
        "PROVIDER_COUNT": str(len({m["provider"] for m in current})),
    }


def script_hash(text):
    """The source a Content-Security-Policy accepts for one inline script."""
    digest = hashlib.sha256(text.encode("utf-8")).digest()
    return "'sha256-%s'" % base64.b64encode(digest).decode("ascii")


def build():
    data = page_data(validate.load("build_site.py"))

    parts = modules()
    # "</script>" or "<!--" inside a string would end or change the inline block.
    blob = compact(pack(data)).replace("<", "\\u003c")
    app = "\n".join(read("js", name + ".js") for name in parts["logic"] + parts["view"])
    small = squeeze_script(app)
    if "`" in app or re.search(r"</script|<!--", app + small, re.I):
        raise SystemExit("build_site.py: web/js must not contain a template literal, </script or <!--")
    fill = {
        "CSS": squeeze_style("\n".join(read("css", name + ".css") for name in parts["css"])),
        "THEME_JS": squeeze_script(read("js", "theme.js")),
        "DATA": "window.GAIA_DATA = " + blob + ";",
        "JS": '(function () {\n"use strict";\nconst D = unpack(window.GAIA_DATA);\n' + small + "\n})();",
        "VERSION": tables.VERSION, "VERSION_DATE": tables.VERSION_DATE,
        "REGION_COUNT": str(len(data["regions"])),
    }
    fill.update(stats(data["models"]))
    # The browser itself holds the page to it: the policy lets these three
    # inline scripts run and lets nothing be loaded or sent. It does not cover
    # a link that a person follows.
    fill["SCRIPT_HASHES"] = " ".join(script_hash("\n" + fill[k] + "\n") for k in ("THEME_JS", "DATA", "JS"))

    def sub(match):
        if match.group(1) not in fill:
            raise SystemExit("build_site.py: unknown placeholder {{%s}} in template.html" % match.group(1))
        return fill[match.group(1)]

    return re.sub(r"\{\{([A-Z_]+)\}\}", sub, read("template.html"))


def main():
    args = argparse.ArgumentParser(description="Build index.html from web/ and data/.")
    args.add_argument("--out", default=OUT, help="where to write the page")
    args.add_argument("--check", action="store_true", help="compare instead of writing")
    args = args.parse_args()
    html = build()
    if args.check:
        try:
            with open(args.out, encoding="utf-8", newline="") as f:
                same = f.read() == html
        except FileNotFoundError:
            same = False
        print("%s is %s" % (os.path.basename(args.out), "up to date" if same else "OUT OF DATE: run python3 build_site.py"))
        return 0 if same else 1
    with open(args.out, "w", encoding="utf-8", newline="\n") as f:
        f.write(html)
    print("Wrote %s (%.0f KB, no external requests)" % (args.out, len(html.encode("utf-8")) / 1000))
    return 0


if __name__ == "__main__":
    sys.exit(main())
