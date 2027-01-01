#!/usr/bin/env python3
"""The sentences in the documents that state a number of today's tables.

    python3 tests/stated.py          # write today's numbers into the documents

Each sentence stands below with a {name} in the place of a number. The test of
the documents puts in what data/ gives today and compares, so a changed row
names every sentence that has to follow it. Whoever words one of these sentences
anew does it here as well.
"""

import csv
import json
import os
import re
import statistics

from common import ROOT, VECTORS, read_text
from gaia import engine, tables

SENTENCES = {
    "README.md": [
        "{all} models from {providers} providers, {open} of them open-weight. {now} are current.",
        "{t4_now} of the {now} current models are modelled (T4), and {t2_now} rest on a figure of their provider.",
        "{derived} values are derived from active parameters and record this as",
        "The other {anchored} T4 values are placeholders, set by capability class,",
        "For {dry} of the {regions} regions the off-site water factor has no recorded source,",
        "{read_windows} context {read_windows:window/windows} and {read_counts} parameter {read_counts:count/counts} were "
        "read by software only, and no person has confirmed them yet",
        "tests/vectors/engine-v2.json holds {vectors} cases",
    ],
    "COMPARISON.md": [
        "({open} of {all} rows; {derived} values derived from active parameters)",
        "{t4} of GAIA's {all} model rows are T4 and {t2} rest on a figure of the provider",
        "{sources} different entries cover the {all} models. {arxiv} of the rows name an arXiv number, none a URL. "
        "The vintage column repeats the release date of the model in {repeated} of the {all} rows.",
    ],
    "FRAMEWORK.md": [
        "Of the {all} models in data/models.csv, {t4} are T4, {t3} are T3, {t2} are T2 and {t1:word} is T1. "
        "All {t3} T3 rows are superseded models. Of the {now} current rows, {t4_now} are T4.",
        "{derived} of the {all} rows ({derived_now} of them current) are derived from the active parameters with the "
        "formula below. All of them are open-weight models. {anchored} rows ({anchored_now} of them current) are closed "
        "models that carry a class placeholder.",
        "The Frontier placeholder of {frontier:.2f} is {frontier_times} times the median of the {open_frontier} current "
        "open Frontier rows ({open_frontier_median:g}).",
        "The table holds {like_r1:word} DeepSeek models with {active:g} billion active parameters each. DeepSeek-R1 has "
        "a benchmark (T3) and stands at {r1:one} Wh per 1,000 output tokens, with bounds {r1_low:one} to {r1_high:one}. "
        "DeepSeek-V3.2 and DeepSeek-V3.2-Speciale are derived (T4) and stand at {v3:one}, with bounds {v3_low:one} to "
        "{v3_high:one}. The values are {r1_times} times apart and the bounds do not overlap.",
        "Llama 3.3 70B is stored at {l70:one} where the formula gives {l70_formula:.3f}, and Llama 3.1 8B at {l8:one} "
        "where it gives {l8_formula:.3f}. Of the {derived_now} current derived rows, {sparse} are mixtures of experts.",
        "Example: GPT-5.6 Terra with {s_in} input and {s_out} output tokens, facility and region not known. "
        "Location-based carbon is {ex:#.2g} g CO2e per request. The published bounds are {ex_low:#.2g} to {ex_high:#.2g} g, "
        "and the preview gives {ex_least:#.2g} to {ex_most:#.2g} g. The unknown grid causes {ex_grid:.0%} of that "
        "uncertainty and the model energy {ex_model:.0%}. For energy the two intervals are close: {wh_low:#.2g} to "
        "{wh_high:#.2g} Wh published, {wh_least:#.2g} to {wh_most:#.2g} Wh in the preview.",
        "one request in the Reasoning/agentic class needs {r_times:.3g} times the energy of one request in the Standard "
        "class on the same model,",
        "{always} of the {now} current models always reason, and hidden reasoning tokens use energy too.",
        "every one of the {now} current models gets an A or a B in every task class, with each of the {sites:word} "
        "facility profiles. In the Standard class with the facility not known, {grade_a} get an A and {grade_b} a B.",
        "For {reach} of the {now} models in that Standard case, the bounds reach into another grade.",
        "{t4} of the {all} model rows are T4, and so are {t4_now} of the {now} current ones,",
        "DeepSeek-R1, stands {r1_times} times above the derived value of DeepSeek-V3.2 with the same number of active "
        "parameters, and the bounds of the two do not overlap (§4.5). The conflict is not resolved. {sparse} of the "
        "{derived_now} current derived rows are mixtures of experts.",
        "holds {grids} regions and the global average,",
        "on the cleanest and on the dirtiest grid of the table, {cleanest:g} to {dirtiest:g} g CO2e/kWh,",
        "These sources are recorded for {wet:word} rows of the region table, Global average and United States. For the "
        "off-site water factor of the other {dry} of {regions} regions no source is recorded,",
        "The off-site water factor has no recorded source for {dry} of {regions} regions.",
        "and {always} of the current models always reason.",
        "In {repeated} of the {all} model rows the vintage repeats the release date of the model,",
        "{read_windows} context {read_windows:window/windows} and {read_counts} parameter {read_counts:count/counts} come "
        "from automated readings of the official pages, and no person has confirmed them.",
        "tests/vectors/engine-v2.json holds {vectors} cases",
    ],
    "ROADMAP.md": [
        "{t4_now} of {now} ({t4_share:.0%}). {t2_now:Word} are T2 and {t31_now:word} is T3 or T1. Every T3 row is a "
        "superseded model.",
        "Current rows that are class-anchor placeholders | {anchored_now}. These are closed models",
        "Current open-weight rows that could be metered | {open_now}. None has been metered.",
        "Median uncertainty interval of current rows (high ÷ low) | ×{median:.1f}, meaning",
        "2024 data for all {regions} regions.",
        "The source of the off-site water factor is recorded for {wet} of the {regions}.",
        "All {regions} regions get the note.",
        "For {dry} of the {regions} present regions the source of the off-site water factor is missing as well.",
        "The {regions} regions include no African country and only one Latin American one,",
        "The {constants} constants stand in data/constants.csv.",
        "Each run compares them on {vectors} published vectors",
        "The {open_now} current open-weight rows can then move from",
        "Goal: turn the {open_now} current open-weight rows from modelled to measured,",
        "The class alone sets {by_class} of the {anchored_now} current placeholders. GPT-5.6 Terra is Mid and gives "
        "{terra:.3f} Wh and grade {terra_grade} on the default request; as Frontier it would give {terra_up:.3f} Wh and "
        "grade {terra_up_grade}.",
        "set {by_anchor} of the {anchored} placeholders; GPT-5 has {gpt5:one}.",
        "DeepSeek-R1 is stored at {r1:one} from a benchmark, DeepSeek-V3.2 at {v3:one} from the formula. Both activate "
        "{active:g} billion parameters. The values are {r1_times} times apart and the bounds do not overlap. Of the "
        "{derived_now} current derived rows, {sparse} are sparse.",
        "It is a placeholder at {deep:one}, while o3 has a benchmark at {o3:one}. On the Reasoning profile that is "
        "{deep_wh:.2f} against {o3_wh:.1f} Wh.",
        "missing for the other {dry} regions. On the default request this factor sets {off_site:.0%} of the water.",
        "S enters all {derived} derived rows and two benchmark rows.",
        "In {repeated} of {all} rows it repeats the release date of the model,",
        "All {t3} rows with a benchmark are legacy.",
        "{sources} different entries cover {all} rows, and none is a URL.",
        "{read_windows} context {read_windows:window/windows} and {read_counts} parameter {read_counts:count/counts} in "
        "models.csv come from automated readings of the official pages, and no person has confirmed them. Of the counts "
        "that these readings changed, three set an energy figure: Granite 4.2 30B at {granite:g}, Qwen3 32B at {qwen:g} "
        "and Mistral Medium 3.5 at {medium:g} Wh per 1,000 output tokens.",
        "in its report, and the table has {nano:g}.",
        "in the announcement, and the table has {small:g}.",
        "{open_dates:Word} release {open_dates:date/dates} in evidence/ {open_dates:is/are} open for this reason. "
        "{open_qwen:Word} Qwen {open_qwen:model/models} {open_qwen:stands/stand} as dense,",
        "Olmo Hybrid 7B is built the same way and stands as hybrid. LFM2.5-2.6B stands as dense, and its maker calls it hybrid.",
        "EuroLLM-22B stands with 22 billion, and its card says 22.6. Llama 3.2 1B stands with 1, and its card says 1.23, "
        "which would raise its energy figure from {llama:g} to {llama_card:.2g} Wh per 1,000 output tokens.",
        "The same hardware therefore gets {india:.1f} times more embodied carbon in India than in Sweden.",
        "Current rows that are not T4 | 2 of 118 (2%) | {not_t4} of {now} ({not_t4_share:.0%}) |",
        "Current open-weight rows with a benchmark or accepted receipts (T3) | 0 of 76 | {open_t3} of {open_now} |",
        "Median high ÷ low interval, current rows | ×9.2 | ×{median:.1f} |",
        "Countries and zones, plus cloud-region codes resolved | 20 (none in Africa) / 0 | {regions} (none in Africa) / 0 |",
    ],
    "web/template.html": [
        "{read_windows} context {read_windows:window/windows} and {read_counts} parameter {read_counts:count/counts} come "
        "from automated readings of the official pages, and no person has confirmed them.",
    ],
}
# The documents say that no region of the table lies in Africa and one in Latin America.
AFRICA = ("Algeria|Angola|Benin|Botswana|Burkina|Burundi|Cabo Verde|Cameroon|Chad|Comoros|Congo|Djibouti|Egypt|Eritrea|"
          "Eswatini|Ethiopia|Gabon|Gambia|Ghana|Guinea|Ivory Coast|Kenya|Lesotho|Liberia|Libya|Madagascar|Malawi|Mali|"
          "Mauritania|Mauritius|Morocco|Mozambique|Namibia|Niger|Rwanda|Senegal|Seychelles|Sierra Leone|Somalia|Sudan|"
          "Tanzania|Togo|Tunisia|Uganda|Zambia|Zimbabwe|Africa")
LATIN = ("Argentina|Bolivia|Brazil|Chile|Colombia|Costa Rica|Cuba|Dominican|Ecuador|El Salvador|Guatemala|Honduras|"
         "Mexico|Nicaragua|Panama|Paraguay|Peru|Uruguay|Venezuela|Latin America")
WORDS = "none one two three four five six seven eight nine ten eleven twelve".split()
MARK = "[*`]*"
THEN = "After you have worded a sentence anew, change it or its claim in tests/stated.py as well."


class Number:
    """A value that a sentence can ask for as a word, as "3.0" or in any format of Python. With "date/dates" it gets the
    first word for one and the second for any other number."""

    def __init__(self, value):
        self.value = value

    def __format__(self, how):
        if how in ("word", "Word"):
            text = WORDS[self.value] if self.value < len(WORDS) else str(self.value)
            return text.capitalize() if how == "Word" else text
        if how == "one":
            text = "%g" % self.value
            return text if "." in text else text + ".0"
        if "/" in how:
            return how.split("/")[self.value != 1]
        return format(self.value, how)


class Rows(dict):
    """Rows by name. A sentence that names a row which is gone needs a person."""

    def __missing__(self, name):
        raise SystemExit("tests/stated.py: a document speaks of %r, and data/ has no such row any more. "
                         "Word that sentence anew, there and here." % name)


WINDOWS, COUNTS = ("context_window",), ("params_total_b", "params_active_b")
COLUMNS = "model field before official state quote address remark".split()


def evidence():
    """The files of evidence/ as [(name, lines)]."""
    folder, out = os.path.join(ROOT, "evidence"), []
    for name in sorted(f for f in os.listdir(folder) if f.endswith(".csv")):
        with open(os.path.join(folder, name), encoding="utf-8-sig", newline="") as f:
            table = csv.DictReader(f)
            try:
                head, lines = table.fieldnames, list(table)
            except UnicodeDecodeError as error:
                raise SystemExit("evidence/%s is not saved as UTF-8: %s" % (name, error))
        if head != COLUMNS:
            raise SystemExit("evidence/%s: the first line has to be %s. A spreadsheet program can change it when it "
                             "saves the file." % (name, ",".join(COLUMNS)))
        for line in lines:
            if None in line or line["address"] is None:
                raise SystemExit("evidence/%s, %s, %s: a line has %d cells. Put a text that holds a comma in double quotes."
                                 % (name, line["model"], line["field"], len(COLUMNS)))
        out.append((name, lines))
    return out


def quoted(state, *fields):
    """The lines of evidence/ in one state that speak of one of these columns, as [(model, official value)]."""
    return [(line["model"], line["official"]) for _, lines in evidence() for line in lines
            if line["state"] == state and line["field"] in fields]


def values():
    """The numbers of the sentences, and the claims in them that a number cannot show."""
    k = {name: c["value"] for name, c in tables.constants().items()}
    rows = [m for m in tables.models() if not tables.is_custom(m)]
    now, model = [m for m in rows if m["status"] == "current"], Rows({m["model"]: m for m in rows})
    region, classes = Rows({r["region"]: r for r in tables.regions()}), {g["code"]: g for g in tables.grading()}
    sites = {f["profile"]: f for f in tables.facilities()}
    grid = {name: r["ci"] for name, r in region.items() if name != tables.DEFAULTS["region"]}
    low, high = min(grid.values()), max(grid.values())
    with open(VECTORS, encoding="utf-8") as f:
        vectors = len(json.load(f)["cases"])

    def run(m, code="S", site=tables.DEFAULTS["facility"]):
        g = classes[code]
        return engine.assess(m, g, sites[site], region[tables.DEFAULTS["region"]], g["tin"], g["tout"],
                             tables.DEFAULTS["requests"])

    def preview(quantity, m, code="S"):
        g = classes[code]
        return engine.uncertainty(quantity, m, sites[tables.DEFAULTS["facility"]], region[tables.DEFAULTS["region"]],
                                  g["tin"], g["tout"])

    def reached(m):
        energy = run(m)["energy_wh"]
        return {engine.grade(energy * m[end] / m["e_out"], classes["S"]) for end in ("lo", "e_out", "hi")}

    def formula(m):                                                     # FRAMEWORK.md §4.5
        joules = 1000 * 2 * m["params_active"] * 1e9 / (k["eta_hw"] * k["utilisation_u"])
        return joules / 3600 * k["serving_stack_s"]

    def setting(state):
        """The models whose energy figure the formula works out from a count of evidence/ in this state."""
        return {name for name, count in quoted(state, *COUNTS) if name in model and model[name]["derived"]
                and count == "%g" % (model[name]["params_active"] or 0)}

    def count(which, among=rows):
        return sum(bool(which(m)) for m in among)

    anchors = {name: value for name, value in k.items() if name.startswith("anchor_")}
    r1, v3, o3, deep = (model[name] for name in ("DeepSeek-R1", "DeepSeek-V3.2", "o3", "o3-deep-research"))
    l70, l8, terra = model["Llama 3.3 70B"], model["Llama 3.1 8B"], model["GPT-5.6 Terra"]
    granite, qwen, nano = model["Granite 4.2 30B"], model["Qwen3 32B"], model["Nemotron 3 Nano"]
    small, medium = model["Mistral Small 4"], model["Mistral Medium 3.5"]
    wide = [m["e_out"] for m in now if m["openness"] == "open" and m["cls"] == "Frontier"]
    first, up = run(terra), run(dict(terra, e_out=k["anchor_frontier"]))
    low_share, high_share = terra["lo"] / terra["e_out"], terra["hi"] / terra["e_out"]
    carbon, energy = preview("carbon", terra), preview("energy", terra)
    letters = [run(m)["grade"] for m in now]
    said = {
        "all": len(rows), "now": len(now), "regions": len(region), "constants": len(k), "vectors": vectors,
        "sites": len(sites), "providers": len({m["provider"] for m in rows}),
        "sources": len({m["source"] for m in rows}), "arxiv": count(lambda m: "arxiv" in m["source"].lower()),
        "repeated": count(lambda m: m["vintage"] == m["released"]),
        "open": count(lambda m: m["openness"] == "open"), "open_now": count(lambda m: m["openness"] == "open", now),
        "open_t3": count(lambda m: m["openness"] == "open" and m["tier"] == "T3", now),
        "always": count(lambda m: m["reasoning"] == "always", now),
        "derived": count(lambda m: m["derived"]), "derived_now": count(lambda m: m["derived"], now),
        "sparse": count(lambda m: m["derived"] and m["arch"] == "MoE", now),
        "anchored": count(lambda m: m["anchored"]), "anchored_now": count(lambda m: m["anchored"], now),
        "by_class": count(lambda m: m["anchored"] and m["e_out"] == anchors["anchor_" + m["cls"].lower()], now),
        "by_anchor": count(lambda m: m["anchored"] and m["e_out"] in anchors.values()),
        "frontier": k["anchor_frontier"], "open_frontier": len(wide), "open_frontier_median": statistics.median(wide),
        "frontier_times": round(k["anchor_frontier"] / statistics.median(wide)),
        "active": r1["params_active"], "r1": r1["e_out"], "r1_low": r1["lo"], "r1_high": r1["hi"],
        "like_r1": count(lambda m: (m["provider"], m["params_active"]) == (r1["provider"], r1["params_active"])),
        "v3": v3["e_out"], "v3_low": v3["lo"], "v3_high": v3["hi"], "r1_times": round(r1["e_out"] / v3["e_out"]),
        "l70": l70["e_out"], "l70_formula": formula(l70), "l8": l8["e_out"], "l8_formula": formula(l8),
        "grade_a": letters.count("A"), "grade_b": letters.count("B"),
        "reach": count(lambda m: len(reached(m)) > 1, now),
        "read_windows": len(quoted("applied", *WINDOWS)), "read_counts": len(quoted("applied", *COUNTS)),
        "open_dates": len(quoted("open", "released")),
        "open_qwen": sum(name.startswith("Qwen") for state in ("open", "kept") for name, _ in quoted(state, "architecture")),
        "granite": granite["e_out"], "qwen": qwen["e_out"], "medium": medium["e_out"],
        "nano": nano["params_active"], "small": small["params_active"],
        "llama": model["Llama 3.2 1B"]["e_out"], "llama_card": formula({"params_active": 1.23}),
        "grids": len(region) - 1, "wet": sum(bool(r["ewif_source"]) for r in region.values()),
        "dry": sum(not r["ewif_source"] for r in region.values()),
        "median": statistics.median(m["hi"] / m["lo"] for m in now),
        "terra": first["energy_wh"], "terra_grade": first["grade"],
        "terra_up": up["energy_wh"], "terra_up_grade": up["grade"],
        "s_in": classes["S"]["tin"], "s_out": classes["S"]["tout"], "ex": carbon["central"],
        "ex_low": carbon["central"] * low_share, "ex_high": carbon["central"] * high_share,
        "ex_least": carbon["low"], "ex_most": carbon["high"],
        "ex_grid": carbon["budget"]["ci"], "ex_model": carbon["budget"]["model"],
        "wh_low": energy["central"] * low_share, "wh_high": energy["central"] * high_share,
        "wh_least": energy["low"], "wh_most": energy["high"],
        "r_times": run(terra, "R")["energy_wh"] / first["energy_wh"],
        "off_site": first["water_off_site_l"] / first["water_l"], "gpt5": model["GPT-5"]["e_out"],
        "deep": deep["e_out"], "deep_wh": run(deep, "R")["energy_wh"],
        "o3": o3["e_out"], "o3_wh": run(o3, "R")["energy_wh"],
        "india": region["India"]["ci"] / region["Sweden"]["ci"], "cleanest": low, "dirtiest": high,
    }
    for tier in tables.TIERS:
        said[tier.lower()] = count(lambda m: m["tier"] == tier)
        said[tier.lower() + "_now"] = count(lambda m: m["tier"] == tier, now)
    said.update(not_t4=len(now) - said["t4_now"], t31_now=said["t3_now"] + said["t1_now"])
    said.update(t4_share=said["t4_now"] / len(now), not_t4_share=said["not_t4"] / len(now))
    given = sorted({run(m, code, site)["grade"] for m in now for code in classes for site in sites})

    def inside(lands):
        return [name for name in region if re.search(lands, name)]

    span = "about %.0fx across the regions in data/regions.csv, from %g g CO2e/kWh (%s) to %g (%s)" % (
        high / low, low, ", ".join(n for n in grid if grid[n] == low), high, ", ".join(n for n in grid if grid[n] == high))
    effect = {m["id"]: m["effect"] for m in tables.mitigation()}
    moe = [m for m in now if m["openness"] == "open" and m["cls"] == "Frontier" and m["params_active"]]
    totals = [m["params_total"] for m in moe if m["params_total"]]
    trillions = lambda b: "%gB" % b if b < 1000 else "%gT" % (b / 1000)                     # noqa: E731
    sparse = "activate %g-%s of %s-%s parameters" % (
        min(m["params_active"] for m in moe), trillions(max(m["params_active"] for m in moe)),
        trillions(min(totals)), trillions(max(totals)))

    # A sentence that counts nothing has to go. The list holds only the counts that a sentence still asks for.
    none_left = [name for name in ("read_windows", "read_counts", "open_dates", "open_qwen")
                 if "{" + name in str(SENTENCES) and not said[name]]
    noted = {m["model"] for m in rows if re.search("Not confirmed yet|only software|question 18", m["basis"])}
    claims = [
        ("FRAMEWORK.md §5.2: every current model gets an A or a B", given in (["A"], ["A", "B"]),
         "the engine gives %s" % ", ".join(given)),
        ("FRAMEWORK.md §4.5: all T3 rows are superseded models", not said["t3_now"], "%d are current" % said["t3_now"]),
        ("FRAMEWORK.md §4.5: every derived row is an open-weight model and every placeholder a closed one",
         all(m["openness"] == ("open" if m["derived"] else "closed") for m in rows if m["derived"] or m["anchored"]), ""),
        ("FRAMEWORK.md §4.5: the bounds of DeepSeek-R1 and DeepSeek-V3.2 do not overlap", r1["lo"] > v3["hi"], ""),
        ("COMPARISON.md: no row names a URL", not count(lambda m: "http" in m["source"]), ""),
        ("README.md, COMPARISON.md, FRAMEWORK.md and ROADMAP.md: the grid factors are of 2024",
         {r["vintage"] for r in region.values()} == {"2024"}, ""),
        ("data/mitigation.csv, lever clean_region, and FRAMEWORK.md §6: the span of the grids",
         span in effect["clean_region"], "Today it is " + span),
        ("data/mitigation.csv, lever sparse, and FRAMEWORK.md §6: what the open Frontier models activate",
         sparse in effect["sparse"], "Today they " + sparse),
        ("FRAMEWORK.md §4.4: the examples of T4 are a derived row and a placeholder",
         v3["derived"] and terra["anchored"], ""),
        ("FRAMEWORK.md §10 and ROADMAP.md §0, step 1.2 and success measures: no region lies in Africa and one in Latin "
         "America", (inside(AFRICA), inside(LATIN)) == ([], ["Brazil"]), str(inside(AFRICA) + inside(LATIN))),
        ("FRAMEWORK.md, the paragraph below the version line, and ROADMAP.md, open question 18: of the counts that the "
         "readings changed, those of Granite 4.2 30B, Qwen3 32B and Mistral Medium 3.5 set an energy figure",
         setting("applied") | setting("confirmed") == {granite["model"], qwen["model"], medium["model"]}, ""),
        ("data/models.csv: the basis says \"Not confirmed yet\" in the rows whose energy figure rests on a count that no "
         "person has confirmed, and in no other row",
         noted == setting("applied"), "Wrong in the row of " + ", ".join(sorted(noted ^ setting("applied")))),
        ("ROADMAP.md, open question 18, and evidence/README.md: the counts of Nemotron 3 Nano and Mistral Small 4 are the "
         "only open numbers", {name for name, _ in quoted("open", *WINDOWS, *COUNTS)} == {nano["model"], small["model"]}, ""),
        ("ROADMAP.md, open question 19: LFM2.5-2.6B stands as dense and Olmo Hybrid 7B as hybrid",
         ("LFM2.5-2.6B", "hybrid") in quoted("open", "architecture") + quoted("kept", "architecture")
         and (model["LFM2.5-2.6B"]["arch"], model["Olmo Hybrid 7B"]["arch"]) == ("dense", "hybrid"), ""),
        ("ROADMAP.md, open question 19: EuroLLM-22B stands with 22 billion parameters and Llama 3.2 1B with 1 billion",
         (model["EuroLLM-22B"]["params_active"], model["Llama 3.2 1B"]["params_active"]) == (22, 1), ""),
        ("ROADMAP.md, open question 11: Devstral 2, Devstral Small 2, Mistral Large 3 and Mistral Medium 3.5 are current",
         all(model[name]["status"] == "current" for name in ("Devstral 2", "Devstral Small 2", "Mistral Large 3", medium["model"])), ""),
        ("README.md, FRAMEWORK.md §10, ROADMAP.md, open questions 18 and 19, and the limitations in web/template.html: "
         "there is still something to count", not none_left,
         "Zero today: %s. The end of evidence/README.md has the steps" % ", ".join(none_left)),
        ("FRAMEWORK.md §4.4: the water factor has a source for Global average and United States",
         {r["region"] for r in region.values() if r["ewif_source"]} == {"Global average", "United States"}, ""),
    ]
    return {name: Number(value) for name, value in said.items()}, claims


def pattern(sentence):
    """The sentence as a document may hold it: over several lines, partly in bold, with any number in its places."""
    texts = re.split(r"\{[^}]+\}", sentence)
    return re.compile((MARK + r"([\w.,%]+)" + MARK).join(
        "".join((r"\s+" if c == " " else r"\\?\|" if c == "|" else re.escape(c)) + MARK for c in text)
        for text in texts))


def numbers(sentence, today):
    return [place.format_map(today) for place in re.findall(r"\{[^}]+\}", sentence)]


def check(checks):
    """Every sentence stands in its document, with the numbers of today."""
    (today, claims), before = values(), len(checks.failures)
    for name, sentences in SENTENCES.items():
        text = read_text(name)
        for sentence in sentences:
            hit = pattern(sentence).search(text)
            checks("%s has to say: %s" % (name, sentence.format_map(today)),
                   bool(hit) and list(hit.groups()) == numbers(sentence, today),
                   "" if hit else "the sentence is not there. Is it worded anew?")
    if len(checks.failures) > before:
        print("python3 tests/stated.py writes today's numbers into the documents")
    for claim, holds, why in claims:
        checks(claim, holds, why)
    if any(not holds for _, holds, _ in claims):
        print(THEN)


def main():
    (today, claims), failed = values(), 0
    for name, sentences in SENTENCES.items():
        old = text = read_text(name)
        for sentence in sentences:
            hit = pattern(sentence).search(text)
            if not hit:
                print("%s does not say: %s" % (name, sentence))
                failed = 1
                continue
            for i, new in reversed(list(enumerate(numbers(sentence, today), 1))):
                text = text[:hit.start(i)] + new + text[hit.end(i):]
        if text != old:
            with open(os.path.join(ROOT, name), "w", encoding="utf-8", newline="\n") as f:
                f.write(text)
        print("%s: %s" % (name, "written" if text != old else "nothing to change"))
    for claim, holds, why in claims:
        if not holds:
            print("No longer true, so a person has to word it anew. %s. %s" % (claim, why))
            failed = 1
    if failed:
        print(THEN)
    return failed


if __name__ == "__main__":
    raise SystemExit(main())
