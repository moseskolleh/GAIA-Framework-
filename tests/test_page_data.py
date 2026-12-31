#!/usr/bin/env python3
"""The published page is what the sources say, and nothing else.

    python3 tests/test_page_data.py

1. The committed index.html equals a fresh build.
2. Every cell of every CSV file reaches the page. The page data is unpacked the
   way the page does it, and compared through the mapping written below. The
   mapping is not taken from gaia/tables.py, because a swapped column there is
   what this test looks for.
3. The page is one file: the security policy accepts its own scripts only, no
   address is loaded, and it stays inside the weight budget.
4. Rules for the sources: no file above 600 lines, and no method constant typed
   into code (ROADMAP.md steps 0.1 and 0.8).
"""

import base64
import hashlib
import html.parser
import json
import os
import random
import re
import subprocess
import sys
import tempfile

from common import DATA, PAGE, ROOT, Checks, csv_rows, project_copy, read_text, run, walk

import build_site
from gaia import tables

BUDGET = 350000     # bytes, ROADMAP.md step 0.7
MOST_LINES = 600    # ROADMAP.md step 0.8
LEAST = 5000        # a full run makes about 5,900 checks

# csv column>name on the page. A # marks a number, a ? one that may be missing,
# a ! a column that the page does not carry.
COLUMNS = {
    "alignment": "framework element requirement gaia_output",
    "constants": "id value# low? high? unit source vintage note",
    "equivalents": "id quantity per_unit equivalent factor# source",
    "facilities": "profile pue# pue_low>pue_lo# pue_high>pue_hi# wue_l_kwh>wue# wue_low>wue_lo# wue_high>wue_hi# "
                  "source notes",
    "frameworks": "framework org type what_it_does>what relation_to_gaia>relation",
    "frugality": "id name question evidence if_no",
    "glossary": "id term short definition>text",
    "grading": "task_class>name class_code>code tokens_in_default>tin# tokens_out_default>tout# "
               "tokens_out_min>out_min# tokens_out_max>out_max? grade_a_max_wh>a# grade_b_max_wh>b# "
               "grade_c_max_wh>c# grade_d_max_wh>d# description>desc",
    "guidance": "grades flags guidance",
    "mitigation": "rank# id short lever who_controls>who acts_on evidence_type measured_effect>effect evidence",
    "models": "model provider capability_class>cls reasoning_mode>reasoning openness license architecture>arch "
              "params_total_b>params_total? params_active_b>params_active? context_window>ctx released status "
              "wh_per_1k_output_tokens_it>e_out# wh_low>lo# wh_high>hi# tier vintage basis source",
    "notices": "id when! text",
    "regions": "region ci_location_gco2_kwh>ci# ci_low>ci_lo# ci_high>ci_hi# ewif_l_kwh>ewif# ewif_low>ewif_lo# "
               "ewif_high>ewif_hi# vintage source ewif_source notes",
    "standards": "standard>name role_in_gaia>note",
}
DERIVED = {"models": {"ctx_tokens", "energy_source", "anchored", "derived"}, "regions": {"spread"}}
PLAIN = {"version", "version_date", "defaults", "custom_model", "tiers", "classes", "class_estimates", "deployments"}

DEFAULTS = {"model": tables.DEFAULTS["model"], "task": "S", "facility": "Unknown (API default)",
            "region": "Global average", "requests": 10000}
CUSTOM = "Custom / my own model"
CLASSES = ["Frontier", "Mid", "Small", "Tiny"]


class Page(html.parser.HTMLParser):
    """Tags with their attributes in order, and the text of scripts and styles."""

    def __init__(self, text):
        super().__init__()
        self.tags, self.text, self.inside = [], {"script": [], "style": [], "": []}, ""
        self.feed(text)
        self.close()

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))
        if tag in ("script", "style"):
            self.inside = tag
            self.text[tag].append("")

    def handle_startendtag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))

    def handle_endtag(self, tag):
        if tag == self.inside:
            self.inside = ""

    def handle_data(self, data):
        if self.inside:
            self.text[self.inside][-1] += data
        else:
            self.text[""].append(data)


# Compiles every script, runs the data script and unpacks it with web/js/data.js.
UNPACK = """
const fs = require("fs"), vm = require("vm");
const scripts = JSON.parse(fs.readFileSync(0, "utf8")), out = { broken: [] };
scripts.forEach((text, i) => {
  try { new vm.Script(text); } catch (err) { out.broken.push("script " + (i + 1) + ": " + err.message); }
});
const data = scripts.find(s => s.includes("window.GAIA_DATA ="));
if (data) {
  const page = { window: {} };
  vm.runInNewContext(data, page);
  out.data = new Function(fs.readFileSync(process.argv[1], "utf8") + "\\nreturn unpack;")()(page.window.GAIA_DATA);
}
process.stdout.write(JSON.stringify(out));
"""


def in_node(page):
    """{broken: scripts that do not compile, data: the unpacked page data}."""
    res = subprocess.run(["node", "-e", UNPACK, os.path.join(ROOT, "web", "js", "data.js")],
                         input=json.dumps(page.text["script"]), capture_output=True, text=True, timeout=60)
    return json.loads(res.stdout) if res.returncode == 0 else {"broken": [res.stderr[-600:]], "data": {}}


# ------------------------------------------------------- 1. the build
def fresh(checks, folder):
    """The text of a fresh build, after a comparison with the committed file."""
    path = os.path.join(folder, "page.html")
    build = [sys.executable, "build_site.py"]
    code, said = run(build + ["--out", path])
    checks("build_site.py runs", code == 0, said[-600:])
    if code:
        return ""
    with open(path, encoding="utf-8", newline="") as f:
        text = f.read()
    committed = open(PAGE, encoding="utf-8", newline="").read() if os.path.exists(PAGE) else ""
    checks("index.html is a fresh build of the sources", committed == text,
           "run make build, and commit index.html" if committed else "the file is missing")

    checks("--check accepts the page it built", run(build + ["--check", "--out", path])[0] == 0)
    with open(path, "a", encoding="utf-8", newline="") as f:
        f.write(" ")
    checks("--check refuses a page with one more character", run(build + ["--check", "--out", path])[0] == 1)
    checks("--check refuses a page that is not there", run(build + ["--check", "--out", path + ".no"])[0] == 1)
    return text


# -------------------------------------------------------- 2. the data
def columns(table):
    """[(csv column, page name, how to read the cell)]."""
    out = []
    for word in COLUMNS[table].split():
        column, _, name = word.rstrip("#?!").partition(">")
        read = {"#": float, "?": lambda s: float(s) if s else None}.get(word[-1], str)
        out.append((column, "" if word[-1] == "!" else name or column, read))
    return out


def every_cell(checks, data):
    files = {f[:-4] for f in os.listdir(DATA) if f.endswith(".csv")}
    checks("every file in data/ has a mapping in this test", files == set(COLUMNS), str(sorted(files ^ set(COLUMNS))))
    checks("the page holds nothing that this test does not know", set(data) == set(COLUMNS) | PLAIN,
           str(sorted(set(data) ^ (set(COLUMNS) | PLAIN))))
    ranks = {r["id"]: r["rank"] for r in csv_rows("mitigation")}
    for table in sorted(files & set(COLUMNS)):
        rows, mapped = csv_rows(table), columns(table)
        checks("%s.csv: every column has a mapping" % table, set(rows[0]) == {c for c, _, _ in mapped},
               str(sorted(set(rows[0]) ^ {c for c, _, _ in mapped})))
        page = data.get(table)
        if isinstance(page, dict):                      # these tables are looked up by id
            page = [dict(row, id=key) for key, row in page.items()]
        page = page or []
        checks("%s: as many rows as the file" % table, len(page) == len(rows), "%d, not %d" % (len(page), len(rows)))
        known = {name for _, name, _ in mapped} | DERIVED.get(table, set())
        for number, (row, shown) in enumerate(zip(rows, page), 2):
            where = "%s.csv line %d" % (table, number)
            checks(where + ": nothing unknown on the page", set(shown) <= known, str(sorted(set(shown) - known)))
            for column, name, read in mapped:
                if not name:
                    continue
                want = read(row.get(column, "").strip())
                if (table, column) == ("alignment", "gaia_output"):
                    want = re.sub(r"\{(\w+)\}", lambda m: ranks[m.group(1)], want)
                got = shown.get(name, "nothing")
                checks("%s: %s" % (where, column), want == got and isinstance(want, str) == isinstance(got, str),
                       "file %r, page %r" % (want, got))


def derived(checks, data):
    """What the page adds to the rows, worked out here once more."""
    for r in data["models"]:
        anchored = r["basis"].startswith("Class anchor")
        physics = "T4-physics(" in r["basis"]
        size = re.fullmatch(r"([\d.]+)([KM])", r["ctx"])
        tokens = round(float(size[1]) * (1000 if size[2] == "K" else 1000000)) if size else None
        checks("%s: placeholder or not" % r["model"], r["anchored"] is anchored)
        checks("%s: derived from its parameters or not" % r["model"], r["derived"] is physics)
        checks("%s: context window" % r["model"], r["ctx_tokens"] == tokens, "%r for %s" % (r["ctx_tokens"], r["ctx"]))
        # A provider is not the source of a figure that GAIA filled in.
        credit = r["energy_source"]
        checks("%s: who the energy figure comes from" % r["model"],
               "placeholder" in credit and r["source"] not in credit if anchored
               else credit.startswith("GAIA physics formula") and credit.endswith(r["source"]) if physics
               else credit == r["source"], credit)

    regions = csv_rows("regions")
    with_spread = [r for r in data["regions"] if r.get("spread")]
    checks("one region stands for all of them", [r["region"] for r in with_spread] == [DEFAULTS["region"]])
    for key, column in (("ci", "ci_location_gco2_kwh"), ("ewif", "ewif_l_kwh")):
        values = [float(r[column]) for r in regions]
        checks("the range of %s runs over all regions" % column,
               with_spread and with_spread[0]["spread"][key] == [min(values), max(values)])

    k = {r["id"]: float(r["value"]) for r in csv_rows("constants")}
    estimates = data["class_estimates"]
    checks("one estimate per class, the largest first", [r["cls"] for r in estimates] == CLASSES)
    for r in estimates:
        anchor, band = k["anchor_" + r["cls"].lower()], k["band_t4"]
        checks("the estimate for %s is the anchor of its class with the T4 band" % r["cls"],
               (r["e_out"], r["lo"], r["hi"], r["tier"]) == (anchor, anchor / band, anchor * band, "T4"), str(r))
        checks("the estimate for %s looks like any other row" % r["cls"], set(r) == set(data["models"][0]))

    version, date = read_text("VERSION").split()
    for name, want in (("version", version), ("version_date", date), ("defaults", DEFAULTS),
                       ("custom_model", CUSTOM), ("tiers", ["T1", "T2", "T3", "T4"]), ("classes", CLASSES)):
        checks("the page knows " + name, data[name] == want, "%r, not %r" % (data[name], want))
    checks("three ways to deploy", [d["id"] for d in data["deployments"]] == ["api", "cloud", "own"])


def counts(checks, page):
    """Superseded rows and the row for a user's own figure are not models to choose."""
    now = [r for r in csv_rows("models") if r["status"] == "current" and r["model"] != CUSTOM]
    number = {"models": len(now), "current models": len(now), "providers": len({r["provider"] for r in now}),
              "grid regions": len(csv_rows("regions"))}
    seen = {what: 0 for what in number}
    plain = "".join(page.text[""]) + "".join(a.get("content") or "" for t, a in page.tags if t == "meta")
    for count, what in re.findall(r"(\d[\d,]*) (current models|models|providers|grid regions)\b", plain):
        seen[what] += 1
        checks("the page counts %s %s" % (count, what), int(count.replace(",", "")) == number[what], str(number[what]))
    checks("every count is printed at least once", all(seen.values()), str(seen))
    weights = re.search(r"(\d+) of them have open weights", plain)
    checks("the count of open weights", weights and int(weights[1]) == sum(r["openness"] == "open" for r in now),
           str(weights and weights[0]))


# ----------------------------------------------------- 3. one closed file
LOADS = ("src", "srcset", "poster", "data", "action", "formaction", "background", "ping", "manifest", "code", "archive")
CALLS = (r"\bfetch\s*\(", r"XMLHttpRequest", r"WebSocket", r"EventSource", r"sendBeacon", r"importScripts",
         r"\bimport\s*\(", r"\bnew\s+(Image|Audio|Worker|SharedWorker)\b", r"serviceWorker", r"\.srcset?\s*=",
         r"RTCPeerConnection", r"\beval\s*\(", r"\binnerHTML\b", r"\bouterHTML\b", r"insertAdjacentHTML",
         r"document\.write")


def policy(checks, page):
    """The browser enforces the promise of FRAMEWORK.md P7 only if the policy is right."""
    names = [t for t, _ in page.tags]
    at = [i for i, (t, a) in enumerate(page.tags) if t == "meta" and a.get("http-equiv", "").lower()
          == "content-security-policy"]
    checks("one Content-Security-Policy", len(at) == 1, str(len(at)))
    if not at:
        return
    before = [t for t in names[:at[0]] if t not in ("html", "head", "meta")]
    checks("the policy stands before everything it covers", not before, str(before))
    rules = {}
    for part in page.tags[at[0]][1]["content"].split(";"):
        words = part.split()
        if words:
            checks("the directive %s appears once" % words[0], words[0] not in rules)
            rules[words[0]] = words[1:]
    hashes = ["'sha256-%s'" % base64.b64encode(hashlib.sha256(s.encode("utf-8")).digest()).decode("ascii")
              for s in page.text["script"]]
    checks("three scripts, all inline", len(hashes) == 3 and not any(a for t, a in page.tags if t == "script"))
    checks("the policy accepts these scripts and no other", sorted(rules.get("script-src", [])) == sorted(hashes),
           "policy %s, scripts %s" % (rules.get("script-src"), hashes))
    for name in ("default-src", "form-action", "base-uri"):
        checks("%s is 'none'" % name, rules.get(name) == ["'none'"], str(rules.get(name)))
    allowed = {"style-src": ["'unsafe-inline'"], "img-src": ["data:"]}
    for name, sources in rules.items():
        if name not in ("script-src", "default-src", "form-action", "base-uri"):
            checks("%s allows nothing from outside" % name, sources == allowed.get(name, ["'none'"]), str(sources))


def closed(checks, text, page):
    for tag, attrs in page.tags:
        for name, value in attrs.items():
            value = (value or "").strip()
            if name in LOADS:
                checks("<%s %s> loads nothing" % (tag, name), value.startswith("data:"), value[:100])
            checks("<%s> has no script in %s" % (tag, name),
                   not name.startswith("on") and not value.lower().startswith("javascript:"), value[:100])
        if tag == "link":
            checks("<link rel=%s> loads nothing" % attrs.get("rel"),
                   attrs.get("rel") == "canonical" or attrs.get("href", "").startswith("data:"), str(attrs)[:200])
        if tag == "a" and re.match(r"(https?:)?//", attrs.get("href", "")):
            host = re.match(r"(?:https?:)?//([^/]*)", attrs["href"])[1]
            checks("a link leads to a known address", attrs["href"].startswith("https://")
                   and host in ("github.com", "moseskolleh.github.io"), attrs["href"])
        checks("<%s> is not used" % tag, tag not in ("iframe", "object", "embed", "base", "frame", "portal"))
    style = "\n".join(page.text["style"]) + "\n".join(a.get("style") or "" for _, a in page.tags)
    checks("no style sheet is imported", "@import" not in style)
    for address in re.findall(r"(?:url|image-set)\(\s*['\"]?([^)'\"]*)", style):
        checks("the styles load nothing", address.startswith(("data:", "#")), address[:100])
    code = "\n".join(s for s in page.text["script"] if "window.GAIA_DATA =" not in s)
    for call in CALLS:
        hit = re.search(call, code)
        checks("no script uses %s" % call, not hit, code[hit.start() - 60:hit.end() + 60] if hit else "")
    size = len(text.encode("utf-8"))
    checks("the page weighs at most %d bytes" % BUDGET, size <= BUDGET, "%d bytes. ROADMAP.md step 0.7 sets this budget. "
           "Make room in the page. If new rows of a table need more, say so in the pull request, so that the maintainer decides" % size)
    checks("no placeholder is left", not re.search(r"\{\{[A-Z_]+\}\}", text))
    local = [a["href"] for t, a in page.tags if t == "a" and not re.match(r"#|https?:|mailto:", a.get("href", "#"))]
    checks("the page links to the workbook", "GAIA_Assessment_Tool.xlsx" in local, str(local))
    for name in local:
        checks("the linked file %s exists" % name, os.path.exists(os.path.join(ROOT, name)))


HOSTILE = "</script><!--<script><img src=x onerror=alert(1)> \u2028 \\ \\1 \\g<0> $& {{CSS}} \"q\" 'q' `q` &amp; <b>"


def hostile_text(checks):
    """A note in a CSV file must stay a note. Two strings once broke the page (ENG-11)."""
    name = "x " + " ".join(HOSTILE.split())         # a name with odd spaces is refused
    with project_copy() as folder:
        path = os.path.join(folder, "data", "standards.csv")
        with open(path, "a", encoding="utf-8", newline="") as f:
            f.write('"%s","%s"\n' % (name.replace('"', '""'), HOSTILE.replace('"', '""')))
        out = os.path.join(folder, "page.html")
        code, said = run([sys.executable, "build_site.py", "--out", out], cwd=folder)
        checks("a build with hostile text in a table", code == 0, said[-300:])
        if code:
            return
        with open(out, encoding="utf-8", newline="") as f:
            page = Page(f.read())
    policy(checks, page)
    blob = next((s for s in page.text["script"] if "window.GAIA_DATA =" in s), "<")
    checks("the data script holds no tag", "<" not in blob)
    got = in_node(page)
    checks("the scripts still compile", not got["broken"], str(got["broken"]))
    checks("the text arrives as it was", got.get("data", {}).get("standards", [{}])[-1]
           == {"name": name, "note": HOSTILE}, str(got.get("data", {}).get("standards", [{}])[-1])[:300])


def packed(checks):
    """Whatever the tables hold, pack() and unpack() give it back, value for value."""
    r = random.Random(61)
    long = ["One sentence that stands in more than one text.", "Another sentence of some length.", "A third one, with 1,000 in it."]
    kinds = [lambda: r.choice((0, 1, 2.5, 1000000, 12345.678)), lambda: r.choice((True, False)), lambda: r.choice((None, 0, 1, True, "1", "")),
             lambda: r.choice(("A word", "Another word that is longer", "")), lambda: " ".join(r.sample(long, r.randint(0, 3))),
             lambda: r.choice((["A", "B"], ["A", "B", "C"], [], [0, 1], [long[0], long[1]])), lambda: r.choice(({"low": 1}, {"low": 1, "why": long[0]})), lambda: r.random(), lambda: "Value number %d" % r.randrange(60)]
    def row():
        return {"c%d" % k: kind() for k, kind in enumerate(kinds)}
    # A list of rows, rows by their id, and what is no table: rows of different columns, and nothing at all.
    tables_ = [{"t%d" % i: [row() for _ in range(r.choice((1, 2, 40, 400)))], "ids": {"id %d" % k: row() for k in range(r.choice((1, 2, 40)))},
                "one": {"a": [1, "1"]}, "uneven": {"a": {"low": 1}, "b": {"low": 1, "high": 2}}, "mixed": {"a": {"low": 1}, "b": 2}, "none": [], "empty": {}} for i in range(60)]
    code = "const fs = require('fs'), unpack = new Function(fs.readFileSync(process.argv[1], 'utf8') + '\\nreturn unpack;')();" \
           "process.stdout.write(JSON.stringify(JSON.parse(fs.readFileSync(0, 'utf8')).map(unpack)));"
    done = subprocess.run(["node", "-e", code, os.path.join(ROOT, "web", "js", "data.js")], input=json.dumps([build_site.pack(json.loads(json.dumps(t))) for t in tables_]),
                          capture_output=True, text=True, timeout=60)
    checks("the packed tables can be unpacked", done.returncode == 0, done.stderr[-300:])
    for i, (want, got) in enumerate(zip(tables_, json.loads(done.stdout or "[]"))):
        # As text, because 1 and true are equal in Python.
        checks("table %d comes back as it was" % i, json.dumps(want, sort_keys=True) == json.dumps(got, sort_keys=True),
               next(("%s: %r is %r" % (c, a[c], b.get(c)) for t in want for a, b in zip(want[t], got.get(t, [])) if isinstance(a, dict)
                     for c in a if json.dumps(a[c], sort_keys=True) != json.dumps(b.get(c), sort_keys=True)), ""))


# What a person writes, then what the page carries. Each line has a slash, a
# sign or a quote that a careless rule reads wrongly.
SCRIPTS = [
    ('a = b / c / d;  // half\nx = "a  /  b"', 'a=b/c/d;\nx="a  /  b"'),
    ('if (x) /"/.test(y) && say("a  b")', 'if(x)/"/.test(y)&&say("a  b")'),
    ("f(x) / 2 + g('a  /  b')", "f(x)/2+g('a  /  b')"),
    ("n++ / 2 + '  /  '", "n++/2+'  /  '"),
    ("o.in / 2 + '  /  '", "o.in/2+'  /  '"),
    ("a + ++b - --c", "a+ ++b- --c"),
    ("1 .toFixed(2)", "1 .toFixed(2)"),
    ("a / /b  c/.exec(d)", "a/ /b  c/.exec(d)"),
    ('return /[/"]  +/g /* x */ in y', 'return/[/"]  +/g in y'),
    # A line break that can end a statement stays, every other one goes.
    ("let a = 1\nlet b = 2", "let a=1\nlet b=2"),
    ("return\n(a)", "return\n(a)"),
    ("a\n++b\nc--\nd", "a\n++b\nc--\nd"),
    ("a +\n+b", "a+ +b"),
    ("if (a) {\n  b(1,\n    2);\n  c\n}\nd", "if(a){b(1,2);c}\nd"),
    ("f(() => {\n  const a = 1;\n  const b = 2;\n  c();\n  d()\n  e();\n});\ng();", "f(()=>{let a=1,b=2;c();d()\ne()});\ng();"),
    # The last semicolon of a block goes, but not the one that is all a loop does.
    ("() => { a(); b(); };\nif (c) { return; }", "()=>{a();b()};\nif(c){return}"),
    ("{ for (;;); } { while (a()); } { if (b);\n}", "{for(;;);}{while(a());}{if(b);}"),
    ("{ f(a);\n}\n{ if (b) f(a); }", "{f(a)}\n{if(b)f(a)}"),
    ("return true || a.true, { true: false, b: true } ? false : true;", "return!0||a.true,{true:!1,b:!0}?false:!0;"),
    ("x = true\n  && 'true'; case false: y", "x=!0&&'true';case false:y"),
    ("a =>\n  b\n    .c(d &&\n e\n || f)\n[g]", "a=>b.c(d&&e||f)\n[g]"),
    ('x = {\n  y: "z"\n}\nw', 'x={y:"z"}\nw'),
    # Neighbours with "const" or "let" become one statement, and only they.
    ("const a = 1;\nconst b = 2, c = 3; const d = 4;\ne", "let a=1,\nb=2,c=3,d=4;\ne"),
    ("const a = () => { const b = 1; const c = [b]; return c; };\nconst d = { e: 1 };", "let a=()=>{let b=1,c=[b];return c},\nd={e:1};"),
    ("a();\nconst b = 1;\nc();\nconst d = 2;", "a();\nlet b=1;\nc();\nlet d=2;"),
    ("const a = 1\nb();\nconst c = 2;", "let a=1\nb();\nlet c=2;"),
    ("a.const = 1;\nconst b = 2;", "a.const=1;\nlet b=2;"),
    ("const a = b.let; const { c } = a;\nconst [d] = c;", "let a=b.let,{c}=a,\n[d]=c;"),
    ("for (const a of b) c(a);\nconst d = 1;", "for(let a of b)c(a);\nlet d=1;"),
    ("let a;\nconst b = 2;\nlet c = 3;", "let a,\nb=2,\nc=3;"),
]
# Functions and constants get short names. "#list" stands for the one that "list" gets.
SHORTER = [
    ("const list = 1;\nconst o = { list: list, b: list, c: a.list, d: a?.list };", "let #list=1,\no={list:#list,b:#list,c:a.list,d:a?.list};"),
    ("f(...list, [...list], b => list, { ...list });", "f(...#list,[...#list],b=>#list,{...#list});"),
    ("x = a ? list : b ? c : list;\ny = { z: a ? list : 1 };", "x=a?#list:b?c:#list;\ny={z:a?#list:1};"),
    ("function list(a) { list(); }\nif (a) { list(); } else { list(1); }\nb(() => { list(); });", "function #list(a){#list()}\nif(a){#list()}else{#list(1)}\nb(()=>{#list()});"),
    ("list('list', /list/, list.list);", "#list('list',/list/,#list.list);"),
    ("switch (a) { case list: list(); }", "switch(a){case #list:#list()}"),
    # A variable with the same name hides the function, also in the page.
    ("function other(list) { let a = 1, list = 2, b; list = [a, list, b]; return list; }\nlist();", "function #other(#list){let a=1,#list=2,b;#list=[a,#list,b];return #list}\n#list();"),
    # One word that is a property and a value at once keeps its name everywhere, and so does a label.
    ("const list = 1;\nconst o = { list };\nother(list);", "let list=1,\no={list};\n#other(list);"),
    ("const { a, list } = b;\nlist(a);", "let{a,list}=b;\nlist(a);"),
    ("function other({ a, list = 1 }) { return list; }", "function #other({a,list=1}){return list}"),
    ("const o = { list() { return 1; } };\nlist();", "let o={list(){return 1}};\nlist();"),
    ("a();\nlist: for (;;) { other(); break list; }", "a();\nlist:for(;;){#other();break list}"),
    ("const ab = 1;\nab();", "let ab=1;\nab();"),
]
STYLES = [
    ('a { content: "} /* x */ ;  " ; }  /* note */\nb  >  c { d: 1px  2px }', 'a{content:"} /* x */ ;  "}b>c{d:1px 2px}'),
    ("a::before { content: ' ;  } ' ; margin: 0/**/1px }", "a::before{content:' ;  } ';margin:0 1px}"),
]


def squeezed(checks):
    """The page leaves out comments and blanks. It must not lose anything else."""
    for source, want in SCRIPTS:
        got = build_site.squeeze_script(source)
        checks("the script %r" % source, got == want, got)
    for source, want in STYLES:
        got = build_site.squeeze_style(source)
        checks("the style %r" % source, got == want, got)
    names = {"list", "other", "ab"}
    for source, want in SHORTER:
        got, seen = build_site.squeeze_script(source, names), set()
        pattern = re.sub(r"\\#(\w+)", lambda m: "(?P=%s)" % m[1] if m[1] in seen else seen.add(m[1]) or "(?P<%s>[a-zA-Z]\\w)" % m[1], re.escape(want))
        checks("short names in the script %r" % source, re.fullmatch(pattern, got), got)
    alone, both = build_site.shorten(["list"], {"list"})[0], build_site.shorten(["other", " ", "list"], {"list", "other"})
    checks("another function changes no short name", both[2] == alone != both[0], str(both))
    got = build_site.squeeze_script("list(%s);" % alone, names)
    checks("a short name is none that the script has", re.fullmatch(r"([a-zA-Z]\w)\(%s\);" % alone, got) and not got.startswith(alone), got)
    # In the page, a function that is called by its long name has that name.
    script, code = read_text("index.html").rpartition("<script>")[2], "\n".join(read_text("web", "js", f) for f in os.listdir(os.path.join(ROOT, "web", "js")) if f != "theme.js")
    long = {n for n in re.findall(r"^(?:async )?(?:const|let|function) (\w{3,})", code, re.M)}
    script = re.sub(build_site.TEXT, '""', script)
    kept = {n for n in long if re.search(r"(?:function |let |,\n)%s\b" % n, script)}
    lost = {n for n in long - kept if re.search(r"(?<![\w.$])%s\(" % n, script)}
    checks("no function of the page is called by a name that it does not have", len(long) > 400 and not lost, str(sorted(lost)))
    checks("nearly all functions of the page have short names", len(kept) < 20, str(sorted(kept)))
    for source in ("x = {}\n/a/.test(b)", "of / 2"):
        try:
            got = build_site.squeeze_script(source)
        except SystemExit as stop:
            got = str(stop)
        checks("a slash with two meanings stops the build", "two ways" in got, got)
    # Without its blanks this would open an HTML comment in the page.
    with project_copy() as folder:
        with open(os.path.join(folder, "web", "js", "app.js"), "a", encoding="utf-8", newline="") as f:
            f.write("const below = (a, b) => a < !--b;\n")
        code, said = run([sys.executable, "build_site.py", "--out", os.path.join(folder, "page.html")], cwd=folder)
        checks("a sign that would open a comment stops the build", code != 0 and "must not contain" in said, said[-300:])


# ------------------------------------------------------- 4. the sources
def sources():
    """Every file a person writes and reads as code."""
    for folder, folders, files in walk():
        folders[:] = [d for d in folders if d not in ("legacy", "data", "docs", "vectors", "fixtures")]
        for name in files:
            path = os.path.relpath(os.path.join(folder, name), ROOT)
            if path != "index.html" and (name.endswith((".py", ".js", ".mjs", ".cjs", ".css", ".html", ".yml"))
                                         or name in ("Makefile", "pre-commit")):
                yield path


def rules_for_sources(checks):
    files = list(sources())
    checks("the sources are found", len(files) > 40, str(len(files)))
    for path in files:
        lines = read_text(path).count("\n")
        checks("%s has at most %d lines" % (path, MOST_LINES), lines <= MOST_LINES, "%d" % lines)

    # A constant typed into code does not follow an edit of constants.csv. Only
    # the numbers that cannot mean anything else can be searched for.
    k = {r["id"]: float(r["value"]) for r in csv_rows("constants")}
    typed = {"z90": r"\b1\.645\b", "eta_hw": r"\b1\.4(?:0*e\+?12| ?[×x*] ?10(?:¹²|\^12|\*\*12))|\b14000{10}\b|1_400_000_000_000",
             "serving_stack_s": r"\b1\.70?\b(?!e|\w)", "band_t1": r"\b1\.15\b"}
    checks("the constants this test searches for have not changed",
           (k["z90"], k["eta_hw"], k["serving_stack_s"], k["band_t1"]) == (1.645, 1.4e12, 1.7, 1.15),
           "change the patterns in this test as well")
    for path in files:
        if path.startswith(("web/js", "web/template", "gaia", "build_")):
            lines = [line for line in enumerate(read_text(path).split("\n"), 1)
                     if not re.match(r"\s+\w+: \"M[\d.]", line[1])]       # the path of an icon
            for name, pattern in typed.items():
                hits = ["line %d, %s" % (number, re.search(pattern, line)[0])
                        for number, line in lines if re.search(pattern, line)]
                checks("%s takes %s from the constants" % (path, name), not hits, "; ".join(hits))

    parts = json.loads(read_text("web", "modules.json"))
    for kind, folder, extra in (("js", "js", ["theme"]), ("css", "css", [])):
        listed = parts["css"] if kind == "css" else parts["logic"] + parts["view"]
        there = [f[:-len(kind) - 1] for f in os.listdir(os.path.join(ROOT, "web", folder)) if f.endswith("." + kind)]
        checks("web/modules.json lists every file in web/%s once" % folder, sorted(listed + extra) == sorted(there),
               str(sorted(set(listed + extra) ^ set(there))))
    styles(checks, parts["css"])
    words(checks, parts)


def styles(checks, names):
    """A lost brace leaves the light theme as it is and removes the dark one (ENG-02)."""
    for name in names:
        depth, text = 0, re.sub(r"/\*.*?\*/|\"[^\"]*\"|'[^']*'", "", read_text("web", "css", name + ".css"), flags=re.S)
        for char in text:
            depth += {"{": 1, "}": -1}.get(char, 0)
            if depth < 0:
                break
        checks("the braces in web/css/%s.css match" % name, depth == 0, str(depth))
    css = "\n".join(read_text("web", "css", name + ".css") for name in names)
    code = "\n".join(read_text("web", "js", f) for f in sorted(os.listdir(os.path.join(ROOT, "web", "js"))))
    markup = read_text("web", "template.html")
    defined = set(re.findall(r"(--[a-z][\w-]*)\s*:", css + markup)) | set(re.findall(r"[\"'](--[a-z][\w-]*)[\"':]", code))
    for name in sorted(set(re.findall(r"var\(\s*(--[a-z][\w-]*)", css + markup + code))):
        checks("the variable %s is defined" % name, name in defined)


def words(checks, parts):
    """A term behind a question mark needs its row in glossary.csv."""
    known = {r["id"] for r in csv_rows("glossary")}
    code = "\n".join(read_text("web", "js", name + ".js") for name in parts["view"])
    asked = set(re.findall(r"(?:helpFor|\bterm)\(\"(\w+)\"|\bterm: \"(\w+)\"", code))
    asked = {a or b for a, b in asked}
    checks("the scripts ask for terms", len(asked) >= 5, str(sorted(asked)))
    checks("every term the scripts ask for has a definition", asked <= known, str(sorted(asked - known)))


def main():
    checks = Checks()
    with tempfile.TemporaryDirectory(prefix="gaia-test-") as folder:
        text = fresh(checks, folder)
    if text:
        page = Page(text)
        got = in_node(page)
        checks("every script compiles", not got["broken"], str(got["broken"]))
        if got.get("data"):
            every_cell(checks, got["data"])
            derived(checks, got["data"])
        else:
            checks("the page data can be read", False)
        counts(checks, page)
        policy(checks, page)
        closed(checks, text, page)
        hostile_text(checks)
    packed(checks)
    squeezed(checks)
    rules_for_sources(checks)
    checks.at_least(LEAST)
    return checks.report("page")


if __name__ == "__main__":
    raise SystemExit(main())
