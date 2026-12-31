#!/usr/bin/env python3
"""Write tests/vectors/engine-v2.json, the published test vectors.

    python3 tests/make_vectors.py            # rewrite the file
    python3 tests/make_vectors.py --check    # fail if the reference has drifted

The inputs are plain numbers copied from the tables as they stood when the
file was made, so a data refresh alone leaves it as it is. Running this script
copies the tables of today. Before an equation changes, run it once and commit
the result. The next run then shows the effect of the equation alone. A new
equation is a new major version with a file of its own (ROADMAP.md steps 0.4
and 3.7).
"""

import json
import random
import sys

from common import VECTORS, close
from gaia import VERSION, engine, tables

MODEL = ("e_out", "lo", "hi")
BANDS = ("a", "b", "c", "d")
FACILITY = ("pue", "wue")
REGION = ("ci", "ewif")


def cases():
    m = {x["model"]: x for x in tables.models()}
    regions, facilities, grades = tables.regions(), tables.facilities(), tables.grading()
    std = next(g for g in grades if g["code"] == "S")
    glob = next(r for r in regions if r["region"] == tables.DEFAULTS["region"])
    unk = next(f for f in facilities if f["profile"] == tables.DEFAULTS["facility"])
    base = m[tables.DEFAULTS["model"]]

    def case(name, model=base, grading=std, facility=unk, region=glob, tokens_in=500,
             tokens_out=300, requests=10000, adder=0.25, cache=0.0, market_ci=None):
        return name, {
            "model": {k: model[k] for k in MODEL},
            "grading": {k: grading[k] for k in BANDS},
            "facility": {k: facility[k] for k in FACILITY},
            "region": {k: region[k] for k in REGION},
            "tokens_in": tokens_in, "tokens_out": tokens_out, "requests": requests,
            "adder": adder, "cache": cache, "market_ci": market_ci,
        }

    # One row for every distinct energy triple, so each tier and anchor is in.
    seen = set()
    for x in tables.models():
        triple = tuple(x[k] for k in MODEL)
        if triple not in seen:
            seen.add(triple)
            yield case("model/%s/%s" % (x["tier"], x["model"]), model=x)
    yield case("model/T1/own meter", model={"e_out": 0.21, "lo": 0.21 / 1.15, "hi": 0.21 * 1.15})
    for g in grades:
        yield case("task/" + g["name"], grading=g, tokens_in=g["tin"], tokens_out=g["tout"])
    for f in facilities:
        yield case("facility/" + f["profile"], facility=f, tokens_in=1000,
                   tokens_out=2000, requests=500000, adder=0.5, market_ci=41.0)
    for r in regions:
        yield case("region/" + r["region"], region=r)
    for c in (0.0, 0.25, 0.5, 0.999, 1.0):
        yield case("cache/%g" % c, cache=c, tokens_in=100000, tokens_out=10, requests=12345)
    yield case("market/zero", market_ci=0.0)
    yield case("edge/no requests", requests=0)
    yield case("edge/no input", tokens_in=0)
    yield case("edge/no output", tokens_out=0)
    yield case("edge/no tokens", tokens_in=0, tokens_out=0)
    yield case("edge/one token, one request", tokens_in=0, tokens_out=1, requests=1)
    yield case("edge/very large", tokens_in=2e6, tokens_out=1e6, requests=1e10)
    # Every band edge, met exactly and passed by a hair.
    for letter in BANDS:
        for name, factor in (("at", 1.0), ("above", 1.0 + 1e-6)):
            e = std[letter] * factor
            yield case("band/%s %s" % (name, letter),
                       model={"e_out": e, "lo": e / 3, "hi": e * 3},
                       facility=dict(unk, pue=1.0), tokens_in=0, tokens_out=1000)
    # On paper 0.2 times 1.5 is the limit of 0.3. In binary numbers it is a hair above.
    for g in grades[:2]:
        yield case("band/at 0.3 on paper, " + g["name"], grading=g,
                   model={"e_out": 0.2, "lo": 0.2 / 3, "hi": 0.6},
                   facility=dict(unk, pue=1.5), tokens_in=0, tokens_out=1000)
    rng = random.Random(20261225)
    every = list(m.values())
    for i in range(120):
        yield case("random/%02d" % i, model=rng.choice(every), grading=rng.choice(grades),
                   facility=rng.choice(facilities), region=rng.choice(regions),
                   tokens_in=rng.randrange(0, 200000), tokens_out=rng.randrange(1, 20000),
                   requests=rng.randrange(1, 10 ** rng.randrange(1, 9)),
                   adder=round(rng.uniform(0.1, 0.5), 3), cache=round(rng.random(), 3),
                   market_ci=rng.choice([None, 0.0, 24.0, 350.0]))


def build():
    k = engine.CONSTANTS
    return {
        "title": "GAIA engine test vectors",
        "method_version": 2,
        "made_with": VERSION,
        "note": "Each case gives plain inputs and the results of the FRAMEWORK.md §4 and "
                "§5.2 equations. The units are in the key names. The energy of a model is "
                "in Wh per 1,000 output tokens at the IT boundary. factor_low and "
                "factor_high scale every result to its low and high bound. A limit of a grade "
                "belongs to the better grade, and the energy is rounded to 12 significant "
                "digits before it is compared with the limits. A tool that reproduces every "
                "number within the tolerance and every grade implements the GAIA method.",
        "tolerance_relative": 1e-9,
        "constants": {"k_in": k["k_in"]["value"]},
        "cases": [{"id": name, "in": given, "out": engine.assess(**given)}
                  for name, given in cases()],
    }


def write(doc):
    head = {k: v for k, v in doc.items() if k != "cases"}
    lines = [json.dumps(c, ensure_ascii=False) for c in doc["cases"]]
    text = json.dumps(head, ensure_ascii=False, indent=1)[:-2]
    with open(VECTORS, "w", encoding="utf-8", newline="\n") as f:
        f.write(text + ',\n "cases": [\n  ' + ",\n  ".join(lines) + "\n ]\n}\n")


def load():
    """The published file, and its constants in the form the engines take.

    The constants come with the file, so an edit of data/constants.csv does not
    make the vectors look wrong."""
    with open(VECTORS, encoding="utf-8") as f:
        doc = json.load(f)
    return doc, {name: {"value": value} for name, value in doc["constants"].items()}


def stale():
    """Differences between the committed file and the reference engine."""
    doc, constants = load()
    out = []
    for c in doc["cases"]:
        got = engine.assess(constants=constants, **c["in"])
        for key, want in c["out"].items():
            if not close(want, got[key], doc["tolerance_relative"]):
                out.append("%s: %s is %r, the vector says %r" % (c["id"], key, got[key], want))
    return out


if __name__ == "__main__":
    if "--check" in sys.argv:
        bad = stale()
        print("\n".join(bad) or "engine-v2.json matches the reference")
        raise SystemExit(1 if bad else 0)
    doc = build()
    write(doc)
    print("Wrote %s (%d cases)" % (VECTORS, len(doc["cases"])))
