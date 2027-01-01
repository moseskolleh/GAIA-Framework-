/* Tests of the page modules that need no browser: numbers, results, links,
   files, reports and measures. test_page_import.js has the imports, and
   test_page_headings.js the tables that people and programs write.

       node tests/test_page_logic.js

   Prints one summary line and every failure. The exit code is 1 on failure.
   The exports are checked against schemas/gaia-report.schema.json with the
   Python package "jsonschema" (requirements-dev.txt). */
"use strict";
const { spawnSync } = require("child_process");
const path = require("path");
const { page, test, finish, say, make, run, own, fixture } = require("./page_test.js");
const { generator, NASTY, NUMBER_LIKE } = require("./fixtures/random.js");

const { D } = page;
const reload = uses => page.readUsage(JSON.stringify(page.buildReport(uses.map(page.evaluate), page.blankMeta()))).uses;

/* ----------------------------------------------------------- numbers */
test("Numbers are shown with three digits and one unit", t => {
  const cases = [
    [page.sig(0), "0"], [page.sig(1234.5), "1,230"], [page.sig(999.6), "1,000"], [page.sig(0.126), "0.126"], [page.sig(0.0000595984), "0.0000596"],
    [page.sig(12.3456), "12.3"], [page.sig(-5.678), "-5.68"], [page.sig(0.378, 2), "0.38"], [page.sig(null), "–"], [page.sig(NaN), "–"], [page.sig(Infinity), "–"],
    [page.count(1234567.891), "1,234,567.89"], [page.count(null), "–"], [page.plural(1, "row"), "1 row"], [page.plural(1000, "row"), "1,000 rows"], [page.plural(2, "match", "matches"), "2 matches"],
    [page.show("wh", 0.126), "0.126 Wh"], [page.show("wh", 0.005), "5 mWh"], [page.show("wh", 1500), "1.5 kWh"], [page.show("wh", 0), "0 Wh"],
    [page.show("kwh", 0.05), "50 Wh"], [page.show("kwh", 1.26), "1.26 kWh"], [page.show("kwh", 1260), "1.26 MWh"], [page.show("kwh", 2.5e6), "2.5 GWh"],
    [page.show("g", 0.0595984), "59.6 mg CO₂e"], [page.show("g", 2.38), "2.38 g CO₂e"], [page.show("kg", 0.0378), "37.8 g CO₂e"], [page.show("kg", 2380), "2.38 t CO₂e"], [page.show("kg", null), "–"],
    [page.show("l", 3.57), "3.57 L"], [page.show("l", 0.05), "50 mL"], [page.show("l", 42800), "42.8 m³"], [page.show("ml", 0.357), "0.357 mL"], [page.show("ml", 1500), "1.5 L"],
    [page.range("wh", 0.042, 0.126, 0.378), "0.042 to 0.38 Wh"], [page.range("kwh", 0.042, 0.126, 0.378), "0.042 to 0.38 kWh"], [page.range("kg", 0.0199, 0.0596, 0.179), "20 to 180 g CO₂e"],
    [page.pct(-0.9986), "−99.8%"], [page.pct(-0.6), "−60%"], [page.pct(-0.9710057), "−97.1%"], [page.pct(0.05), "+5%"], [page.pct(-0.0004), "0%"], [page.pct(-1), "−100%"], [page.pct(null), "–"], [page.pct(NaN), "–"], [page.pct(-Infinity), "–"], [page.pct(-0.0567), "−5.7%"],
    [page.chance(0.999), "over 99%"], [page.chance(0.995), "over 99%"], [page.chance(0.994), "99%"], [page.chance(0.5), "50%"], [page.chance(0.005), "1%"], [page.chance(0.001), "under 1%"], [page.chance(null), "–"],
    [page.changeWord(-0.2), "lower"], [page.changeWord(0.2), "higher"], [page.changeWord(0.0004), "no change"], [page.changeText(-0.2, true), "−20%"], [page.changeText(-0.2, false), "lower"], [page.changeText(Infinity, true), "higher"], [page.changeText(0.0004, true), "no change"],
    [page.show("wh", 5e-6), "5 µWh"], [page.show("kwh", 5e-9), "5 µWh"], [page.show("kg", 5e-9), "5 µg CO₂e"], [page.show("g", 5e-6), "5 µg CO₂e"], [page.show("l", 5e-7), "0.5 µL"], [page.show("ml", 5e-4), "0.5 µL"],
    [page.show("g", 999), "999 g CO₂e"], [page.show("g", 1000), "1 kg CO₂e"], [page.show("g", 2.5e6), "2.5 t CO₂e"], [page.show("l", 0.099), "99 mL"], [page.show("l", 0.1), "0.1 L"], [page.show("l", 9900), "9,900 L"], [page.show("ml", 999), "999 mL"], [page.show("ml", 1000), "1 L"], [page.show("ml", 9.9e6), "9,900 L"], [page.show("ml", 2.5e7), "25 m³"],
    [page.range("wh", 1, 2, Infinity), "–"], [page.range("wh", NaN, 2, 3), "–"],
    [page.sig(-0), "0"], [page.count(NaN), "–"], [page.pct(0.006), "+0.6%"], [page.pct(-0.0005), "−0.05%"], [page.show("kwh", 1000), "1 MWh"], [page.show("kwh", 1e6), "1 GWh"], [page.show("kwh", 1e9), "1 TWh"],
    [page.show("wh", 999.4), "999 Wh"], [page.show("wh", 999.6), "1 kWh"], [page.show("kg", 999.7), "1 t CO₂e"], [page.show("l", 9996), "10 m³"], [page.show("kwh", 0.09996), "0.1 kWh"],
  ];
  cases.forEach(([got, want], i) => t.same(got, want, "case " + (i + 1)));
  // The three numbers of a range must be comparable, whatever the size.
  const next = generator(page, 11);
  for (let i = 0; i < 400; i++) {
    const x = next.size(1e-6, 1e9), kind = next.pick(["wh", "kwh", "g", "kg", "l", "ml"]), text = page.range(kind, x / 3, x, x * 3);
    t.ok(/^[\d.,]+ to [\d.,]+ \S+( CO₂e)?$/.test(text), "a range has one unit", text);
    t.same(page.show(kind, x), page.show(kind, Number(x.toPrecision(3))), "the rounded number decides the unit");
  }
  // One list, one unit, so that the numbers can be compared without reading it.
  const list = (kind, values) => { const say = page.inOneUnit(kind, values); return values.map(x => say(x)); };
  t.same(list("kg", [0.0745, 0.00231, 0.9]), ["74.5 g CO₂e", "2.31 g CO₂e", "900 g CO₂e"], "a list with small and large values");
  t.same(list("kg", [900, 0.0004, 0, null]), ["900 kg CO₂e", "0.4 g CO₂e", "0 kg CO₂e", "–"], "a value far below all others brings its own unit");
  t.same([list("kg", [5e-6, null]), list("kg", [1e-6, 5e-9]), list("kwh", [1e-12])], [["5 mg CO₂e", "–"], ["1,000 µg CO₂e", "5 µg CO₂e"], ["0.001 µWh"]], "the smallest units, down to a value below the last one");
  t.same([page.inOneUnit("wh", [1500, 90])(90, 30, 270), page.inOneUnit("wh", [0.126])(0.126, 0.0417, 0.3784)], ["0.09 kWh (0.03 to 0.27 kWh)", "0.126 Wh (0.042 to 0.38 Wh)"], "the bounds stand in the same unit, with two digits");
});

test("A figure in Wh never stands on another side of a grade limit than its grade", t => {
  const number = s => Number(s.replace(/,/g, ""));
  D.grading.forEach(g => [g.a, g.b, g.c, g.d].forEach(limit => [-0.3, -0.04, -0.004, -1e-3, -1e-5, 0, 1e-5, 1e-4, 8e-4, 1e-3, 0.004, 0.0499, 0.3].forEach(off => {
    const x = limit * (1 + off), want = page.engine.grade(x, g), [low, , high] = page.range("wh", x, limit, x).split(" ");
    t.same([page.show("wh", x).split(" ")[0], low, high, page.inOneUnit("wh", [x])(x, x, x).split(" ")[0]].map(s => page.engine.grade(number(s), g)), [want, want, want, want], x + " Wh in the class " + g.name);
  })));
  t.same([page.show("wh", 0.3), page.show("wh", 0.30024), page.show("wh", 0.29988), page.range("wh", 0.11, 0.33, 1.008), page.show("kg", 0.30024)], ["0.3 Wh", "0.3002 Wh", "0.3 Wh", "0.11 to 1.01 Wh", "0.3 kg CO₂e"], "one more digit only where it is needed");
  // Beside a very small value the same energy stands in mWh, and beside a large one in kWh.
  const limits = D.grading.flatMap(g => [g.a, g.b, g.c, g.d]);
  limits.forEach(limit => [1.0003, 1, 0.9997].forEach(by => [["mWh", 1e-3, [limit * by, limit / 5000]], ["kWh", 1e3, [limit * by, 5000]]].forEach(([unit, size, all]) => {
    const [n, u] = page.inOneUnit("wh", all)(limit * by).split(" "); if (u !== unit) return;
    t.same([number(n) * size > limit * (1 + 1e-9), number(n) * size < limit * 0.9999], [by > 1, false], limit * by + " Wh in " + unit);
  })));
  t.same([page.inOneUnit("wh", [0.30024, 1e-5])(0.30024), page.inOneUnit("wh", [0.2 * 1.5, 1e-5])(0.2 * 1.5), page.show("wh", 0.2 * 1.5), page.show("kwh", 300.24)], ["300.2 mWh", "300 mWh", "0.3 Wh", "300 kWh"], "the last digits of a computer are no reason, and neither is a month");
});
test("A typed number is read the way people write it", t => {
  const read = [
    ["10,000", 10000], ["10 000", 10000], ["10\u202f000", 10000], ["10\u00a0000", 10000], ["10'000", 10000], ["10_000", 10000], ["250k", 250000], ["1.2M", 1.2e6], ["1.5bn", 1.5e9], ["1.5 billion", 1.5e9], ["2 Mrd", 2e9], ["2 Mn", 2e6],
    ["1.234,5", 1234.5], ["1,234.5", 1234.5], ["1.000,5", 1000.5], ["1.234.567", 1234567], ["1,234,567", 1234567], ["1,5", 1.5], ["1,500", 1500], ["0,5", 0.5], [".5", 0.5], ["12%", 12], ["1e6", 1e6], ["-5", -5], ["+7", 7], ["  42 ", 42],
    ["", null], ["abc", null], ["250000 requests", 250000], ["1.5 million", 1500000], ["1.5 Mio", 1.5e6], ["1,5 Mio.", 1.5e6], ["250000/month", 250000], ["250 000 per month", 250000], ["1 trillion", 1e12], ["3 tsd", 3000], ["--5", null], ["1e400", null], ["1,2,3", null], ["1.2.3", null], ["1,234.5.6", null], ["1.234,5,6", null], ["1,500e3", 1500], ["1.500e3", 1500], ["Infinity", null], ["NaN", null], ["0x10", null], ["1k5", null], [".", null], ["%", null],
  ];
  read.forEach(([text, want]) => t.same(page.parseNumber(text, true), want, "whole number field, " + say(text)));
  t.same(page.parseNumber("250.000", true), 250000, "250.000 in a field for whole numbers");
  t.same(page.parseNumber("250.000", false), 250, "250.000 in a field for decimals");
  t.same(page.parseNumber("0.250", true), 0.25, "0.250 cannot be grouped");
  t.same([page.parseNumber("1,125", false), page.parseNumber("1,125", false, 100)], [1125, 1.125], "1,125 is over a thousand, unless the field ends below that");
});

test("CSV cells cannot run as formulas and survive a spreadsheet", t => {
  ["=1+1", "+1 support line", "-Chatbot", "@SUM(1,1)", "\tx", "\rx"].forEach(s => t.ok(/^"?'/.test(page.csvCell(s)), "an apostrophe before " + say(s)));
  t.same(page.csvCell(-5), "-5", "a negative number stays a number");
  t.same(page.csvCell('a "b", c'), '"a ""b"", c"', "quotes are doubled");
  t.same(page.csvCell(null), "", "null is an empty cell");
  t.same(page.toCSV([["a", 0.126], ["0.126", 1500]], false), "a,0.126\r\n0.126,1500\r\n", "decimal points");
  t.same(page.toCSV([["a", 0.126], ["0.126", 1500]], true), "a;0,126\r\n0.126;1500\r\n", "decimal commas change numbers only");
});

/* ------------------------------------------------------------- results */
test("A case worked by hand gives these numbers", t => {
  // The estimate that version 2.3.0 opens with, written out so that newer factors do not change it.
  const e = run({ model: page.OWN, own_model: { label: "Mid class", e_out: 0.3, lo: 0.1, hi: 0.9, tier: "T4", source: "FRAMEWORK.md" }, task: "S", tokens_in: 500, tokens_out: 300, requests: 10000, adder: 0.25,
    region: page.OWN, own_region: { label: "World 2024", ci: 473, ewif: 2 }, facility: page.OWN, own_facility: { pue: 1.2, wue: 1 } }), r = e.result, want = { energy_wh: 0.126, energy_month_kwh: 1.26, carbon_g_per_request: 0.059598, carbon_kg: 0.59598, water_ml_per_request: 0.357, water_l: 3.57,
    embodied_kg: 0.148995, sci_g_per_request: 0.0744975, water_on_site_l: 1.05, water_off_site_l: 2.52 };
  Object.keys(want).forEach(k => t.near(r[k], want[k], k));
  t.same([r.grade, e.grade_low, e.grade_high, e.flag], ["A", "A", "B", "Not assessed"], "judgement");
  t.near(e.low(r.energy_wh), 0.042, "low bound"); t.near(e.high(r.energy_wh), 0.378, "high bound");
  // §4.1 to §4.4 written out once more, on random cases.
  const next = generator(page, 5);
  for (let i = 0; i < 400; i++) {
    const u = next.use(), x = page.evaluate(u), m = x.config.model, f = x.config.facility, g = x.config.region, q = u.requests;
    const it = m.e_out * (u.tokens_out + u.tokens_in * (1 - u.cache) / 10) / 1000, wh = it * f.pue, near = (key, want2) => t.near(x.result[key], want2, key);
    near("energy_wh", wh); near("energy_month_kwh", wh * q / 1000); near("carbon_g_per_request", wh * g.ci / 1000); near("carbon_kg", wh * g.ci * q / 1e6);
    near("water_ml_per_request", it * f.wue + wh * g.ewif); near("water_l", (it * f.wue + wh * g.ewif) * q / 1000); near("embodied_kg", u.adder * wh * g.ci * q / 1e6);
    if (u.market_ci !== null) near("carbon_market_kg", wh * u.market_ci * q / 1e6);
  }
});

test("The chance of a lower result ends with an answer for every pair", t => {
  // A grid of nearly zero once made the approximation of the normal curve run for ever.
  t.same([page.engine.normalCdf(NaN), page.engine.normalCdf(-Infinity), page.engine.normalCdf(Infinity)].map(x => isNaN(x) ? "none" : x), ["none", 0, 1], "the ends of the normal curve");
  t.near(page.engine.normalCdf(1.96), 0.9750021, "the normal curve at 1.96", 1e-6);
  const grids = [0, 1e-306, 1e-9, 30, 5000].map(ci => run({ region: page.OWN, own_region: { label: "", ci, ewif: 0 } }));
  grids.forEach(a => grids.forEach(b => ["energy", "carbon", "water"].forEach(q => {
    const x = page.engine.compare(q, a.config, b.config);
    t.ok(x.lower === null || (x.lower >= 0 && x.lower <= 1), "a chance lies between 0 and 1", q + ": " + say(x));
  })));
});

test("Figures of your own follow §4.5", t => {
  // 12 kWh for 20 million output and 50 million input tokens: 25 million token equivalents.
  const o = { kwh: 12, tokens_out: 20e6, tokens_in: 50e6, boundary: "it", pue: 1.2 }, it = page.fromMeter(o);
  t.near(it.e_out, 0.48, "whole server"); t.near(it.lo, 0.48 / 1.15, "T1 low"); t.near(it.hi, 0.48 * 1.15, "T1 high"); t.same(it.tier, "T1", "a meter gives T1");
  t.near(page.fromMeter(Object.assign({}, o, { boundary: "facility" })).e_out, 0.4, "the PUE is taken out");
  const gpu = page.fromMeter(Object.assign({}, o, { boundary: "gpu" }));
  t.near(gpu.e_out, 0.48 * 1.7, "the rest of the server is added"); t.near(gpu.lo, 0.48 * 1.4 / 1.15, "with the least it can be"); t.near(gpu.hi, 0.48 * 2 * 1.15, "and the most");
  t.near(page.fromMeter({ kwh: 1, tokens_out: 1000, tokens_in: null, boundary: "it" }).e_out, 1000, "a reading without input tokens");
  t.same(["it", "facility", "gpu"].map(boundary => page.meterWords(Object.assign({}, o, { boundary }))), ["the whole server", "the server and the building overhead (PUE 1.2)", "the accelerator alone"].map(where => "Metered: 12 kWh for 20,000,000 output and 50,000,000 input tokens, " + where), "a reading in words");
  t.same(page.meterWords(Object.assign({}, o, { tokens_in: null })), "Metered: 12 kWh for 20,000,000 output and 0 input tokens, the whole server", "a reading without input tokens, in words");
  const p = page.fromParameters(100);        // 1000 × 2 × 100e9 / (1.4e12 × 0.3) / 3600 × 1.7
  t.near(p.e_out, 0.22486772, "100 billion active parameters", 1e-7); t.near(p.hi / p.e_out, 3, "T4 band");
  t.near(page.fromFigure(0.6, "T3").lo, 0.3, "T3 band"); t.near(page.fromFigure(0.6, "T3").hi, 1.2, "T3 band");
  const narrow = page.cleanUseCase(make(own("x", { lo: 0.49, hi: 0.51, tier: "T2" }))).own_model; t.near(narrow.lo, 0.5 / 1.5, "bounds closer than the band of the tier become the band, below"); t.near(narrow.hi, 0.75, "and above");
  // An open row of the portfolio is called unsaved when its link has changed.
  const again = u => page.cleanUseCase(JSON.parse(JSON.stringify(u))), old = page.fromOldRow({ model: D.custom_model, task: "S" });
  t.same([old, again(old), again(again(old))].map(page.encodeUseCase), Array(3).fill(page.encodeUseCase(old)), "the own figure of version 2.2 reads the same again");
  const typed = [[0.3, 0.1, 0.9], [0.6, 0.2, 1.8], [2.1, 0.7, 6.3]], keep = ([e_out, lo, hi]) => { const m = again(make(own("x", { e_out, lo, hi, tier: "T4" }))).own_model; return [m.e_out, m.lo, m.hi]; };
  t.same(typed.map(keep), typed, "bounds typed in at the edge of the band stay as they are");
  D.classes.forEach(cls => { const c = page.classEstimate(cls), e = run({ model: page.OWN, own_model: c }); t.same([e.problems, e.config.model.anchored, e.config.model.tier], [[], true, "T4"], "class estimate " + cls); });
});

test("Rows, places and classes have the right words", t => {
  const kinds = { placeholder: m => m.anchored, derived: m => m.derived && !m.anchored, published: m => !m.derived && !m.anchored };
  Object.keys(kinds).forEach(k => page.MODELS.filter(kinds[k]).forEach(m => t.same(page.basisOf(m), k, "the basis of " + m.model)));
  t.same([run(own("Mine")), run({ model: page.OWN, own_model: page.classEstimate("Mid") })].map(e => page.basisOf(e.config.model)), ["own", "placeholder"], "the basis of a figure of your own");
  const grid = { label: "Our grid", ci: 35, ewif: 1 }, site = { pue: 1.2, wue: 0 }, words = patch => [page.regionWords(make(patch)), page.facilityWords(make(patch))];
  t.same([words({}), words({ region: "Germany", facility: "On-premises (legacy)" }), words({ region: page.OWN, own_region: grid, facility: page.OWN, own_facility: site }), words({ region: page.OWN, facility: page.OWN })],
    [["region not known", "data centre not known"], ["Germany", "On-premises (legacy)"], ["Our grid (35 g CO₂e/kWh)", "My own facility (PUE 1.2)"], ["My own region", "My own facility"]], "places in words");
  t.same([{}, { region: "Germany", facility: "On-premises (legacy)" }, { region: page.OWN, own_region: grid, facility: page.OWN, own_facility: site }].map(patch => page.placeCells(make(patch))),
    [["Not known", page.DEFAULTS.facility], ["Germany", "On-premises (legacy)"], ["Our grid (35 g CO₂e/kWh)", "My own facility (PUE 1.2)"]], "places in a table");
  t.same(page.REGION_CHOICES.map(c => c[0]), D.regions.map(r => r.region).filter(r => r !== page.DEFAULTS.region).sort((a, b) => a.localeCompare(b)), "the regions to choose from, without the one that stands for none");
  // A value of your own that is no longer chosen is not part of a link.
  t.ok(!/(^|&)(ci|ew|rn|pue|wue|oe)=/.test(page.encodeUseCase(make({ region: "Germany", own_region: grid, own_facility: site, own_model: own("x").own_model }))), "a link holds only what is chosen");
  // FRAMEWORK §5.1: up to 100, 100 to 500, 500 to 2,000, and above 2,000.
  t.same([0, 1, 100, 100.5, 499, 500, 500.5, 1999, 2000, 2000.5, 2001, 1e9].map(n => page.classFor(n).code).join(""), "LLLSSSHHHRRR", "the class by output tokens, and the stricter one at a shared limit");
  D.grading.forEach(g => t.same(page.classFor(g.tout).code, g.code, "the typical length of the class " + g.name));
  t.same([page.classFor(-1), page.classFor(NaN)], [null, null], "no class without a count");
  const long = "x".repeat(600), cut = page.cleanUseCase(make({ name: long, owner: long, evidence: [long, "", ""], region: page.OWN, own_region: { label: long, ci: 1, ewif: 1 }, ...own(long, { source: long }) }));
  t.same([cut.name, cut.owner, cut.evidence[0], cut.own_region.label, cut.own_model.label, cut.own_model.source].map(x => x.length), [120, 120, 500, 80, 120, 300], "the longest texts that are kept");
  t.same([118, 119, 120].map(n => page.cleanUseCase({ name: "x".repeat(n) + "\u{1F600}" }).name).map(name => [name.length, name.isWellFormed()]), [[120, true], [119, true], [120, true]], "no half of an emoji is kept");
});

test("Words and objects in the place of another value stay harmless", t => {
  const base = make({ name: "x" }), figure = { label: "m", e_out: 1, lo: 0.5, hi: 2, tier: "T1", source: "", meter: { boundary: "it", kwh: 1, tokens_out: 1000, tokens_in: 5, pue: null } };
  const places = Object.keys(base).map(k => [k, v => make({ [k]: v })])
    .concat(Object.keys(figure).map(k => ["own_model." + k, v => make({ model: page.OWN, own_model: { ...figure, [k]: v } })]), Object.keys(figure.meter).map(k => ["meter." + k, v => make({ model: page.OWN, own_model: { ...figure, meter: { ...figure.meter, [k]: v } } })]))
    .concat(["pue", "wue"].map(k => ["own_facility." + k, v => make({ facility: page.OWN, own_facility: { pue: 1.2, wue: 1, [k]: v } })]), ["label", "ci", "ewif"].map(k => ["own_region." + k, v => make({ region: page.OWN, own_region: { label: "r", ci: 1, ewif: 1, [k]: v } })]));
  for (const v of ["constructor", "__proto__", "toString", {}, [], [5], true, page.parseJSON('{"valueOf":1,"toString":1}')]) for (const [what, put] of places) {
    const u = page.cleanUseCase(put(v)), said = [JSON.stringify(u), page.nameOf(u), page.modelName(u), page.regionWords(u), page.facilityWords(u), page.encodeUseCase(u), page.problemsOf(u).map(p => p.message).join(" "), u.own_model && u.own_model.meter ? page.meterWords(u.own_model.meter) : ""].join(" ");
    page.evaluate(u); t.ok(!/native code|\[object|undefined|NaN/.test(said), what + " = " + JSON.stringify(v) + ": " + said.slice(0, 200));
    if (typeof v === "object") Object.keys(page.LIMITS.map(l => l[0]).reduce((o, k) => { o[k] = 1; return o; }, {})).filter(k => k === what).forEach(k => t.same(u[k], null, k + " is no number"));
  }
});

test("Invalid input is named and never becomes a result", t => {
  const bad = [
    [{ tokens_out: 0 }, "tokens_out", "Enter 1 to 1 billion output tokens per request."], [{ tokens_out: null }, "tokens_out", "Enter 1 to 1 billion output tokens per request."], [{ tokens_out: -5 }, "tokens_out", "Enter 1 to 1 billion output tokens per request."],
    [{ tokens_in: -1 }, "tokens_in", "Enter 0 to 1 billion input tokens per request."], [{ tokens_in: null }, "tokens_in", "Enter 0 to 1 billion input tokens per request."],
    [{ cache: 1.5 }, "cache", "The cached share lies between 0 and 100%."], [{ adder: -0.1 }, "adder", "The embodied share lies between 0 and 100%."],
    [{ market_ci: -50 }, "market_ci", "Enter g CO₂e per kWh, from 0 to 5,000, or leave it blank."], [{ users: 0 }, "users", "Enter 1 to 1 trillion users, or leave it blank."], [{ requests_per_outcome: 0 }, "requests_per_outcome", "Enter a number from 0.001 to 1 trillion, or leave it blank."],
    [{ model: "GPT-9" }, "model", "“GPT-9” is not in the model database. Choose another model."], [{ region: "Atlantis" }, "region", "“Atlantis” is not in the region table. Choose another region."], [{ facility: "Shed" }, "facility", "“Shed” is not a facility profile. Choose another one."],
    [own("x", { e_out: 0 }), "model", "Enter your own energy figure, from 0.000001 to 10,000 Wh per 1,000 output tokens."], [own("x", { lo: 0.7 }), "model", "The bounds of your own figure must lie on either side of it."],
    [{ facility: page.OWN, own_facility: { pue: 0.9, wue: 1 } }, "own_facility.pue", "A PUE lies between 1.0 and 10."], [{ facility: page.OWN, own_facility: { pue: 1.2, wue: -1 } }, "own_facility.wue", "Enter litres per kWh, from 0 to 100."],
    [{ region: page.OWN, own_region: { ci: null, ewif: 1 } }, "own_region.ci", "Enter g CO₂e per kWh, from 0 to 5,000."], [{ region: page.OWN, own_region: { ci: 400, ewif: 1001 } }, "own_region.ewif", "Enter litres per kWh, from 0 to 1,000."],
    [{ model: "" }, "model", "Choose a model."], [{ task: "?" }, "task", "Choose a task class."], [{ facility: page.OWN, own_facility: { pue: 11, wue: 1 } }, "own_facility.pue", "A PUE lies between 1.0 and 10."], [{ market_ci: 5001 }, "market_ci", "Enter g CO₂e per kWh, from 0 to 5,000, or leave it blank."],
    [own("x", { e_out: 5e-324, lo: 1e-324, hi: 1e300 }), "model", "Enter your own energy figure, from 0.000001 to 10,000 Wh per 1,000 output tokens."], [own("x", { lo: 1e-6 }), "model", "The bounds of your own figure lie too far from it: at most 1,000 times lower or higher."],
  ];
  bad.forEach(([patch, field, message]) => { const e = run(patch); t.same([e.problems, e.result], [[{ field, message }], null], say(patch)); });
  t.same([[0.001, 1000], [0.000999, 1000], [0.001, 1001]].map(([lo, hi]) => run(own("x", { e_out: 1, lo, hi })).problems.length), [0, 1, 1], "bounds of exactly 1,000 times are the widest");
  ["__proto__", "constructor", "toString"].forEach(k => t.ok(run({ model: k }).result === null && run({ region: k }).result === null && run({ facility: k }).result === null, k + " is not a row"));
  // Both ends of what may be entered, and the first step beyond them.
  const site = (k, v) => ({ facility: page.OWN, own_facility: Object.assign({ pue: 1.2, wue: 1 }, { [k]: v }) }), grid = (k, v) => ({ region: page.OWN, own_region: Object.assign({ label: "", ci: 400, ewif: 1 }, { [k]: v }) }), energy = v => own("x", { e_out: v, lo: v, hi: v });
  [["tokens_out", 1, 1e9], ["tokens_in", 0, 1e9], ["requests", 0, 1e12], ["cache", 0, 1], ["adder", 0, 1], ["market_ci", 0, 5000], ["users", 1, 1e12], ["requests_per_outcome", 0.001, 1e12]].map(([k, lo, hi]) => [k, lo, hi, v => ({ [k]: v })])
    .concat([["pue", 1, 10], ["wue", 0, 100]].map(([k, lo, hi]) => [k, lo, hi, v => site(k, v)]), [["ci", 0, 5000], ["ewif", 0, 1000]].map(([k, lo, hi]) => [k, lo, hi, v => grid(k, v)]), [["e_out", 1e-6, 1e4, energy]])
    .forEach(([k, lo, hi, patch]) => t.same([lo, hi, lo - 1e-9 * Math.max(1e-3, lo) - 1e-12, hi * (1 + 1e-9)].map(v => run(patch(v)).problems.length), [0, 0, 1, 1], "the limits of " + k));
});

test("Without a valid request count only the totals are missing (P4)", t => {
  const all = run({}).result.energy_wh;
  [null, -5].forEach(requests => {
    const e = run({ requests }), r = e.partial.result;
    t.same(e.problems, [{ field: "requests", message: "Enter the requests per month, from 0 to 1 trillion." }], "message for " + requests);
    t.same([r.grade, r.energy_wh], ["A", all], "grade and energy per request for " + requests + " requests");
    t.ok(e.result === null && !r.energy_month_kwh && !r.carbon_kg && !r.water_l, "no monthly total for " + requests + " requests");
  });
  t.same([run({ requests: null, tokens_out: null }).partial, run({ model: "GPT-9" }).partial], [null, null], "nothing without tokens or a model");
});

/* --------------------------------------------------------------- links */
test("A link restores every input exactly", t => {
  const next = generator(page, 1);
  for (let i = 0; i < 2000; i++) {
    const u = next.use(), got = page.decodeUseCase(page.encodeUseCase(u));
    t.same(got.notices, [], "no notice");
    Object.keys(u).forEach(k => t.same(got.use[k], u[k], k));
  }
  NASTY.concat(NUMBER_LIKE).forEach(s => {
    const u = make({ name: s, owner: s, evidence: [s, s, s] }), g = page.decodeUseCase(page.encodeUseCase(u)).use;
    t.same([g.name, g.owner, g.evidence], [u.name, u.owner, u.evidence], "text " + say(s));
  });
  const one = make({ name: "x" }), turned = Object.fromEntries(Object.entries(one).reverse()); t.same([page.sameUse(one, turned), page.sameUse(one, make({ name: "y" }))], [true, false], "the inputs decide whether two use cases are the same, not their order");
});

const LATE = "The end of this link is missing. A message may have cut it off. What is missing has its usual starting value.";
test("A link that another program has changed", t => {
  const next = generator(page, 3);
  const twice = { "with &amp; for &": s => s.replace(/&/g, "&amp;"), "encoded once more": encodeURIComponent, "with its percent signs encoded once more": s => s.replace(/%/g, "%25"),
    "with %20 for each space and encoded once more": s => s.replace(/\+/g, "%20").replace(/%/g, "%25") };
  // With an own data centre nothing but the name may need a code in a link, so "90%faster" looks like one that was encoded twice.
  const site = { facility: page.OWN, own_facility: { pue: 1.3, wue: 1 } }, faster = NASTY.concat(NUMBER_LIKE, "100%", "90%faster answers", "100%accurate check", "90%cached", "50%20off", "20%ab", "5% off", "10%, 20% or 30%", "50%+", "Büro (Köln)").map(name => make(Object.assign({ name, owner: name }, site)));
  NASTY.concat(NUMBER_LIKE, "100%", "5%25 off", "a=b&c=d", "&amp;", "%3D").map(name => make({ name, owner: name })).concat(faster, Array.from({ length: 300 }, () => next.use())).forEach(u => {
    const link = page.encodeUseCase(u);
    t.same(page.repairLink(link), link, "a whole link stays as it is");
    Object.keys(twice).forEach(how => t.same(page.decodeUseCase(twice[how](link)), page.decodeUseCase(link), how));
  });
  t.same(["100%", "%3D%", "a=%25%", "", "a=1&b"].map(page.repairLink), ["100%", "=", "a=%25%", "", "a=1&b"], "what cannot be repaired stays as it is, and half a code at the end goes");
  // Wherever a message cuts a link off, the page says so. Without its last word, the version, a link that holds
  // nothing but what 2.2 knew looks like one of 2.2. Any other field tells the two apart.
  const cut = (u, end) => { const link = page.encodeUseCase(u), whole = link.indexOf(end) + end.length, wrong = []; for (let n = 3; n <= link.length; n++) if ((page.decodeUseCase(link.slice(0, n)).notices.indexOf(LATE) >= 0) !== (n < whole)) wrong.push(link.slice(0, n)); return wrong; };
  const support = { requests: 250000, region: "France", frugality: [true, false, null] }, full = make(Object.assign({ name: "Support", users: 40, evidence: ["Seen by Ada", "", "Tested in May"], plan: { cache: 0.6, meter: true }, review: "2027-05-01", owner: "Ada" }, support));
  t.same([cut(make(support), "&fr=10-"), cut(make(Object.assign({ name: "Support" }, support)), "&v=2"), cut(full, "&v=2")], [[], [], []], "cut links");
  // The start of a number is another number: 25 of 250000. So a number at the cut has its starting value, as if it were not there.
  const numbers = page.encodeUseCase(make({ name: "N", tokens_in: 4000, tokens_out: 812.5, requests: 250000, adder: 0.35, cache: 0.625, market_ci: 41.5, users: 4000, requests_per_outcome: 2.5, plan: { cache: 0.65, output_length: 250, meter: true }, ...own("Own", { e_out: 0.55, lo: 0.45, hi: 0.65 }),
    facility: page.OWN, own_facility: { pue: 1.35, wue: 1.25 }, region: page.OWN, own_region: { label: "Grid", ci: 412.5, ewif: 1.75 } })), seen = [];
  numbers.split("&").forEach((part, i, all) => { const [key, value] = part.split("="), before = all.slice(0, i).join("&"); if (!i || key === "v" || !(value && isFinite(value))) return; seen.push(key);
    for (let n = before.length + key.length + 3; n <= before.length + 1 + part.length; n++) t.same(page.decodeUseCase(numbers.slice(0, n)).use, page.decodeUseCase(before + "&n=N").use, "a number that is cut off: " + key); });
  t.same(seen.sort().join(" "), "a c ci ew mci oe oh ol po pue q ti to u wue xcache xoutput_length", "the numbers of a link");
  // The start of a name can be the name of another model: GPT-5.4 of GPT-5.4 mini. What cannot be mistaken stays.
  const longer = D.models.map(m => m.model).filter(name => D.models.some(m => m.model !== name && name.indexOf(m.model) === 0)), start = name => D.models.map(m => m.model).filter(x => x !== name && name.indexOf(x) === 0);
  t.ok(longer.length > 5, "names that begin with another one"); longer.forEach(name => start(name).forEach(part => ["m", "xright_size", "xsparse"].forEach(key => {
    const before = key === "m" ? "n=N" : "n=N&m=" + encodeURIComponent(name) + "&t=S", want = page.decodeUseCase(before), got = page.decodeUseCase(before + "&" + key + "=" + encodeURIComponent(part)); t.same([got.use, got.notices], [want.use, want.notices], key + " cut off in " + name); })));
  const sure = D.models.map(m => m.model).find(name => !D.models.some(m => m.model !== name && m.model.indexOf(name) === 0) && name !== D.defaults.model); t.same(page.decodeUseCase("n=N&m=" + encodeURIComponent(sure)).use.model, sure, "a name that begins no other one is whole");
  t.same(page.decodeUseCase("n=N&m=" + encodeURIComponent(full.model) + "&r=India&xclean_region=Norway").use.plan, { clean_region: "Norway" }, "a region at the cut is whole");
  // The answers stay answers, wherever the end is lost behind them.
  const link = page.encodeUseCase(full), answered = link.indexOf("&fr=10-") + 7;
  for (let n = answered; n <= link.length; n++) { const got = page.decodeUseCase(link.slice(0, n)); t.same([got.use.frugality, got.use.requests, got.notices.filter(x => x !== LATE && !/^The plan in|review date belongs|version/.test(x))], [[true, false, null], 250000, []], "the answers in a link that is cut off behind them"); }
  // Encoded once more and cut off, also in the middle of a code: what can be read is read, and nothing opens as the default without a word.
  [encodeURIComponent, twice["with its percent signs encoded once more"]].forEach((again, i) => { const long = again(link), from = again(link.slice(0, link.indexOf("&t="))).length; for (let n = from; n < long.length; n++) { const got = page.decodeUseCase(long.slice(0, n)); if (n > again(link.slice(0, link.indexOf("&ti="))).length) t.same([got.use.name, got.use.model], ["Support", full.model], "a link encoded once more and cut off, way " + i); t.ok(got.notices.length > 0 || n >= again(link.slice(0, link.indexOf("&v=") + 4)).length, "a link encoded once more and cut off without a word, way " + i, long.slice(0, n)); } });
  ["q=5", "a=25&c=0", ""].forEach(s => t.same(page.decodeUseCase(s).notices, [], "a few inputs written by hand: " + s));
});

test("Links of 2.2 still open", t => {
  const open = link => page.decodeUseCase(link), base = "&f=Unknown+%28API+default%29&r=Global+average&a=25&c=0&fr=---";
  t.same(open("m=GPT-5.6+Terra&t=S&ti=500&to=300&q=10000" + base), { use: make({ model: "GPT-5.6 Terra", adder: 0.25 }), notices: [] }, "the default of 2.2");
  const full = open("m=Claude+Opus+5&t=H&ti=1500&to=800&q=25000&f=Hyperscale+cloud+%28typical%29&r=France&a=30&c=40&mci=41.5&fr=101");
  t.same(full, { use: make({ model: "Claude Opus 5", task: "H", tokens_in: 1500, tokens_out: 800, requests: 25000, facility: "Hyperscale cloud (typical)", region: "France", adder: 0.3, cache: 0.4, market_ci: 41.5, frugality: [null, false, null] }),
    notices: ["This link comes from an older version, where the three fit-for-purpose questions were ticked from the start. A tick in it is not taken as an answer."] }, "every parameter of 2.2, where a tick was the starting state and no answer");
  t.same(open("m=GPT-4o&fr=101&v=" + D.version).use.frugality, [true, false, true], "a tick in a link of this version is an answer");
  t.near(page.evaluate(full.use).result.energy_wh, page.MODEL_ROW["Claude Opus 5"].e_out * (800 + 1500 * 0.6 / 10) / 1000 * page.FACILITY_ROW["Hyperscale cloud (typical)"].pue, "its energy, as 2.2 calculated it");
  t.same(open("m=GPT-4o&t=L").use, make({ model: "GPT-4o", task: "L", tokens_in: page.TASK_ROW.L.tin, tokens_out: page.TASK_ROW.L.tout }), "a short link takes the tokens of its class");
  const mine = open("m=Custom+%2F+my+own+model&t=S&ti=500&to=300&q=10000" + base).use;
  t.same([mine.model, page.problemsOf(mine), mine.own_model.e_out > 0], [page.OWN, [], true], "the placeholder of 2.2 becomes a figure of your own");
  t.same([open("m=GPT-6+Astra&t=S").use.task, open("m=GPT-6+Astra&t=S").use.tokens_out], ["S", page.TASK_ROW.S.tout], "a class named in a link is kept, also for a model that always reasons");
});

test("A damaged or outdated link says what is wrong", t => {
  const open = link => page.decodeUseCase(link), fields = link => page.problemsOf(open(link).use).map(p => p.field);
  t.same(fields("a=90&c=150"), ["cache"], "c=150"); t.same(fields("to=-5"), ["tokens_out"], "to=-5"); t.same(fields("q=-10&mci=-50"), ["requests", "market_ci"], "q=-10 and mci=-50");
  t.same(open("a=0").use.adder, 0, "a=0 means 0% and nothing else"); t.same(open("a=100").use.adder, 1, "a=100");
  [["a=abc", "abc", "adder"], ["c=abc", "abc", "cache"], ["ti=1e999", "1e999", "tokens_in"], ["q=ten", "ten", "requests"]].forEach(([link, word, field]) => {
    t.same(open(link).notices, ["The link carries “" + word + "” where a number belongs."], link); t.same(fields(link), [field], link + " has no result");
  });
  const swap = (what, was, now) => ["The link names the " + what + " “" + was + "”, which is not in this version. “" + now + "” is used instead."];
  t.same(open("m=GPT-9&fr=---").notices, swap("model", "GPT-9", D.defaults.model), "unknown model"); t.same(open("m=GPT-9").notices.length, 2, "unknown model in a link that is cut off"); t.same(open("m=GPT-9").use.model, D.defaults.model, "the default model stands in");
  t.same(open("r=Atlantis").notices, swap("region", "Atlantis", "Global average"), "unknown region"); t.same(open("f=Shed").notices, swap("facility profile", "Shed", "Unknown (API default)"), "unknown facility");
  t.same(open("t=Z").notices, ["The link names the task class “Z”, which does not exist. Standard is used instead."], "unknown class");
  t.same(open("v=2.2.0").notices, ["This link was made with GAIA 2.2.0. The result can differ, because this is version " + D.version + "."], "older version");
  t.same([open("v=" + D.version).notices, open("v=%3Cscript%3E").notices, open("v=1.1." + "1".repeat(3000)).notices, open("fr=12").use.frugality, open("fr=0").use.frugality], [[], [], [], [null, null, null], [null, null, null]], "nothing to say");
  ["__proto__", "constructor", "toString"].forEach(k => t.same([open("m=" + k).use.model, open("r=" + k).use.region, open("t=" + k).use.task], [D.defaults.model, "Global average", "S"], k + " is no row"));
  const out = (name, value) => "The plan in the link sets “" + name + "” to “" + value + "”, which cannot be used. This measure is left out.";
  t.same(open("xright_size=GPT-9&xclean_region=Atlantis&xcache=5&xoutput_length=0").notices, [out("Smaller model", "GPT-9"), out("Cleaner grid region", "Atlantis"), out("Shorter output", "0"), out("Prompt cache", "5")], "unknown names and numbers in a plan");
  const two = open("xright_size=GPT-5.6+Luna&xsparse=Gemma+4+26B-A4B"); t.same([Object.keys(two.use.plan), two.notices.length], [["right_size"], 1], "two new models in one plan");
  t.same([open("rv=2027-02-30").use.review, open("rv=2027-02-30").notices, open("rv=2027-02-28").use.review], ["", ["The link carries “2027-02-30” where a review date belongs."], "2027-02-28"], "a day that no calendar has");
  t.same(open("d=satellite").notices, ["The link names the deployment “satellite”, which is not in this version. “Provider API” is used instead."], "unknown deployment");
  // A field left blank must not come back as a number that nobody typed.
  ["requests", "tokens_in", "tokens_out"].forEach(k => { const g = open(page.encodeUseCase(make({ [k]: null }))); t.ok(g.use[k] === null || g.notices.length > 0, "a blank " + k + " comes back without a notice", String(g.use[k])); });
});

/* --------------------------------------------------------------- files */
/* A measure that does not apply to the use case is not part of a report. */
const applied = u => { page.leversFor(page.evaluate(u)).forEach(l => { if (l.why) delete u.plan[l.id]; }); return u; };
const compareAll = (t, got, want, where) => { t.same(got.length, want.length, where + ", number of use cases"); want.forEach((u, i) => { if (got[i]) Object.keys(u).forEach(k => t.same(got[i][k], u[k], where + ", " + k)); }); };

test("An exported portfolio comes back without loss", t => {
  const next = generator(page, 2), uses = Array.from({ length: 500 }, () => next.use()), all = uses.map(page.evaluate);
  compareAll(t, page.readUsage("\uFEFF" + page.recordsCSV(all, false)).uses, uses, "CSV with decimal points");
  compareAll(t, page.readUsage("\uFEFF" + page.recordsCSV(all, true)).uses, uses, "CSV with decimal commas");
  const json = uses.map(page.copyUseCase).map(applied);
  compareAll(t, reload(json), json, "JSON");
  // Three digits after the only decimal sign in the file are no thousand, because the page writes no sign between thousands.
  const exact = make({ name: "x", tokens_in: 1.125, tokens_out: 1, adder: 0, cache: 0, model: page.OWN, own_model: { label: "m", e_out: 1, lo: 1, hi: 1, tier: "T1", source: "s" }, facility: page.OWN, own_facility: { pue: 1, wue: 0 }, region: page.OWN, own_region: { label: "g", ci: 1, ewif: 0 } });
  t.same([false, true].map(commas => page.readUsage(page.recordsCSV([page.evaluate(exact)], commas)).uses[0].tokens_in), [1.125, 1.125], "a single number with three decimals");
  const nameless = [make({ name: "" })]; t.same([page.readUsage(page.recordsCSV(nameless.map(page.evaluate), false)).uses[0].name, reload(nameless)[0].name], ["", ""], "a use case without a name gets none on the way");
});
test("Texts that look like numbers come back unchanged", t => {
  NUMBER_LIKE.forEach(s => { const e = run({ name: s, owner: s, evidence: [s, "", ""] }); [false, true].forEach(commas => {
    const g = page.readUsage(page.recordsCSV([e], commas)).uses[0]; t.same([g.name, g.owner, g.evidence[0]], [s, s, s], (commas ? "decimal commas, " : "decimal points, ") + say(s)); }); });
});
test("A figure of your own keeps its value when its name is also in a table", t => {
  const mine = make(Object.assign({ name: "Metered" }, own("Llama 3.1 8B"))), grid = make({ name: "Own grid", region: page.OWN, own_region: { label: "France", ci: 12, ewif: 1 } });
  t.same(reload([mine])[0].own_model, mine.own_model, "own model, JSON"); t.same(reload([grid])[0].own_region, grid.own_region, "own region, JSON");
  const site = { pue: 1.05, wue: 0.1 }, report = page.buildReport([page.evaluate(make({ facility: page.OWN, own_facility: site }))], page.blankMeta()); report.use_cases[0].inputs.facility = D.facilities[1].profile; t.same(page.readUsage(JSON.stringify(report)).uses[0].own_facility, site, "own facility, JSON");
  const csv = page.readUsage(page.recordsCSV([mine, grid].map(page.evaluate), false)).uses;
  t.same(csv[0].own_model, mine.own_model, "own model, CSV"); t.same(csv[1].own_region, grid.own_region, "own region, CSV");
});
test("A carbon-free grid of your own survives the export", t => {
  const u = make({ name: "Solar", region: page.OWN, own_region: { label: "Own solar", ci: 0, ewif: 0 }, facility: page.OWN, own_facility: { pue: 1, wue: 0 } });
  [["JSON", reload([u])[0]], ["CSV", page.readUsage(page.recordsCSV([page.evaluate(u)], false)).uses[0]]].forEach(([how, g]) => {
    t.same([g.own_region, g.own_facility], [u.own_region, u.own_facility], how); t.same(page.problemsOf(g), [], how + " can be computed"); });
});
test("A row that cannot be computed keeps what was entered", t => {
  const u = make({ name: "Half done", tokens_out: null, frugality: [true, false, null], evidence: ["Log of March", "", ""], plan: { cache: 0.6 }, review: "2027-01-15", owner: "Search team" });
  const mine = Object.assign(page.copyUseCase(u), own("Our model"), { region: page.OWN, own_region: { label: "Our grid", ci: 35, ewif: 1 }, facility: page.OWN, own_facility: { pue: 1.2, wue: 0.5 } });
  [["JSON", reload([u, mine])], ["CSV", page.readUsage(page.recordsCSV([u, mine].map(page.evaluate), false)).uses]].forEach(([how, got]) => {
    ["tokens_out", "frugality", "evidence", "plan", "review", "owner"].forEach(k => t.same(got[0][k], u[k], how + ", " + k)); ["model", "own_model", "region", "own_region", "facility", "own_facility"].forEach(k => t.same(got[1][k], mine[k], how + ", " + k)); });
});
test("Files of 2.2 can be loaded", t => {
  const rows = JSON.parse(fixture("gaia-2.2/storage.json")), want = rows.map(r => make({ name: r.name, model: r.model, task: r.task, region: r.region, facility: r.facility, tokens_in: r.tIn, tokens_out: r.tOut, requests: r.q }));
  t.same(rows.map(page.fromOldRow), want, "the stored portfolio"); t.same([null, undefined, 5, "x"].map(page.fromOldRow), [null, null, null, null], "damaged rows of it");
  t.same(page.readUsage(fixture("gaia-2.2/portfolio.json")).uses, want, "portfolio JSON"); t.same(page.readUsage(fixture("gaia-2.2/portfolio.csv")).uses, want, "portfolio CSV");
  const one = make({ model: "Claude Opus 5", task: "H", tokens_in: 1500, tokens_out: 800, requests: 25000, facility: "Hyperscale cloud (typical)", region: "France", adder: 0.3, cache: 0.4, market_ci: 41.5 });
  // Such a file carries the flag, and not the answers that lead to it.
  ["json", "csv"].forEach(end => { const f = page.readUsage(fixture("gaia-2.2/assessment." + end)); t.same(f.uses, [one], "assessment " + end); t.same(f.notes, ["The file gives the fit-for-purpose flag F1 without the answers behind it, so the three questions are open."], "its flag, " + end); });
  t.same(page.readUsage(fixture("gaia-2.2/portfolio.json")).notes, [], "a portfolio carries none");
  // What the page wrote is taken literally: this is a use case and no example row, and nobody replaces the name of a model.
  const literal = page.readUsage(fixture("gaia-2.2/portfolio.csv").replace("Customer support assistant,Gemma 4 26B-A4B", "Example: chat,gemma-4-26b-a4b")).uses; t.same([literal.length, literal[0].name, literal[0].model], [want.length, "Example: chat", "gemma-4-26b-a4b"], "a name that looks like an example");
  const cmp = page.readUsage(fixture("gaia-2.2/comparison.csv")).uses;
  t.same(cmp.map(u => u.name), ["Current setup", "Right-sized + clean grid", "Claude Opus 5 · France"], "names in the comparison CSV"); t.same(cmp.map(u => u.model), ["Claude Opus 5", "DeepSeek-V4-Flash", "Claude Opus 5"], "models in the comparison CSV");
});
test("The CSV template can be filled in by hand", t => {
  [false, true].forEach(commas => {
    const text = page.templateCSV(commas), example = text.trim().split("\r\n")[1], own = example.replace("Example: support assistant", "Desk"), read = page.readUsage(text.trim() + "\r\n" + own), u = read.uses;
    t.throws(() => page.readUsage(text), "This table holds only the example row. Write your use cases below it.", "the example of the template is no use case");
    t.same([u.length, u[0].name, page.problemsOf(u[0]).length, u[0].adder, read.notes], [1, "Desk", 0, D.constants.embodied_adder.value, ["The example row is left out."]], "a row below the example");
  });
  const got = page.readUsage('name,model,task_class,tokens_in,tokens_out,requests_per_month,cached_input_share\nBot,GPT-5.6 Terra,Standard,"1,200",300,"10,000",50%\nBlank,,Standard,500,300,10000,0\n').uses;
  t.same([got[0].tokens_in, got[0].requests, got[0].cache], [1200, 10000, 0.5], "numbers the way people write them");
  t.ok(page.problemsOf(got[1]).some(p => p.field === "model"), "a row without a model must be corrected, not computed with " + got[1].model);
});
test("Other files are not taken for GAIA files", t => {
  ["{}", "[]", "null", "5", '"text"', '{"inputs":{}}', '{"inputs":{"model":"GPT-4o"}}', '{"use_cases":[]}', '[{"format":"gaia-report/1"}]'].forEach(s => t.same(page.usesFromGaia(JSON.parse(s)), null, s));
  t.same(page.usesFromGaia({ format: "gaia-report/1", use_cases: [null, 5, "x", { name: "Bot", inputs: { model: "GPT-4o" } }] }).map(u => u.name), ["Bot"], "entries that are no use case are left out");
  t.throws(() => page.readUsage("  "), "The file is empty.", "empty file"); t.throws(() => page.readUsage('{"a":'), "This is not valid JSON.", "half a file"); t.throws(() => page.readUsage("model,tokens_out\n"), "No rows found in this file.", "only a header");
});

/* ------------------------------------------------------------- reports */
const validator = path.join(__dirname, "..", "schemas", "validate.py");
const validate = reports => spawnSync("python3", [validator, "-"], { input: reports.map(r => JSON.stringify(r)).join("\n"), encoding: "utf-8", maxBuffer: 1 << 26 });
test("Every export is valid against the schema", t => {
  const next = generator(page, 3), broken = [{ requests: null }, { tokens_out: 0 }, { model: "GPT-9" }, { tokens_in: -5 }, { region: "Atlantis" }, { cache: 1.5 }, { market_ci: -1 }, { requests: 1e13 }];
  const metered = Object.assign(own("Metered", Object.assign({ source: "" }, page.fromMeter({ kwh: 12, tokens_out: 20e6, boundary: "gpu" }), { meter: { kwh: 12, tokens_out: 20e6, tokens_in: null, boundary: "gpu", pue: null } })), { name: "Metered" });
  const reports = [[], [page.blankUseCase()], broken.map(make), [make(metered), make(Object.assign({ tokens_out: 0 }, metered))]].concat(Array.from({ length: 150 }, () => Array.from({ length: Math.floor(next.number() * 5) }, () => Object.assign(next.use(), next.chance(0.2) ? next.pick(broken) : {}))))
    .map(list => page.buildReport(list.map(page.evaluate), Object.assign(page.blankMeta(), { organisation: next.pick(NASTY), deviations: next.pick(NASTY) })));
  const out = validate(reports);
  t.count(reports.length - 1);
  t.ok(out.status === 0, "exports of the page", (out.stdout + out.stderr).split("\n").slice(0, 8).join("\n    "));
  // The schema has to refuse what it does not describe.
  const good = JSON.stringify(reports[1]), spoil = fn => { const r = JSON.parse(good); fn(r, r.use_cases[0]); return r; };
  const spoiled = [spoil(r => { r.extra = 1; }), spoil(r => { delete r.gaps; }), spoil((r, u) => { u.results.energy_wh_per_request.low = -1; }), spoil((r, u) => { u.judgement.grade = "F"; }), spoil((r, u) => { delete u.results.water_l_per_month; }),
    spoil((r, u) => { u.inputs.tokens_out = 0; }), spoil((r, u) => { u.factors.model.tier = "T5"; }), spoil((r, u) => { u.problems = []; }), spoil(r => { r.format = "gaia-report/2"; }), spoil(r => { r.assessed_on = "25.12.2026"; }),
    spoil((r, u) => { u.fit_for_purpose.pop(); }), spoil((r, u) => { u.factors.grid.ci_g_per_kwh = null; }), spoil((r, u) => { u.commitments.review_date = "soon"; }), spoil(r => { r.data_quality.by_tier.reverse(); })];
  const reading = JSON.parse(JSON.stringify(reports[3])); reading.use_cases[0].factors.model.meter.boundary = "socket"; spoiled.push(reading);
  const said = validate(spoiled).stdout;
  spoiled.forEach((r, i) => t.ok(said.indexOf("line " + (i + 1) + ":") >= 0, "the schema accepts spoiled report " + (i + 1)));
});
test("The report adds up and names its gaps", t => {
  const next = generator(page, 4);
  for (let i = 0; i < 60; i++) {
    const list = Array.from({ length: 1 + Math.floor(next.number() * 5) }, () => next.use()).map(page.evaluate), rep = page.buildReport(list, page.blankMeta()), sum = (key, f) => list.reduce((s, e) => s + f(e, e.result[key]), 0);
    [["energy_kwh", "energy_month_kwh"], ["carbon_location_kg", "carbon_kg"], ["water_l", "water_l"], ["embodied_kg", "embodied_kg"]].forEach(([to, from]) => {
      t.near(rep.totals_per_month[to].central, sum(from, (e, x) => x), to, 1e-5); t.near(rep.totals_per_month[to].low, sum(from, (e, x) => e.low(x)), to + ", low", 1e-5); t.near(rep.totals_per_month[to].high, sum(from, (e, x) => e.high(x)), to + ", high", 1e-5); });
    t.near(rep.totals_per_month.by_deployment.reduce((s, d) => s + d.carbon_location_kg, 0), rep.totals_per_month.carbon_location_kg.central, "sum over deployments", 1e-5);
    t.same(rep.data_quality.by_tier.reduce((s, x) => s + x.use_cases, 0), list.length, "every use case has a tier");
    // The document has the same number of cells in every row, whatever the names contain.
    const text = page.toMarkdown(page.reportBlocks(list, page.blankMeta())), cells = line => line.replace(/\\\|/g, "").split("|").length;
    text.split("\n\n").filter(b => b[0] === "|").forEach(b => { const lines = b.trim().split("\n"); t.ok(lines.every(l => cells(l) === cells(lines[0])), "a broken table", b.slice(0, 200)); });
    list.forEach(e => t.ok(text.indexOf(page.show("kg", e.result.carbon_kg)) >= 0 || list.length > 1, "carbon of the only use case"));
  }
  const gaps = page.gapsOf([run({ name: "A" }), run({ name: "B", tokens_out: 0 })]);
  t.same(gaps, ["“B” cannot be computed and is left out of the totals. Enter 1 to 1 billion output tokens per request.", "1 use case has no market-based carbon factor, so only location-based carbon is reported for it.", "1 use case has an unanswered fit-for-purpose question.",
    "1 use case has no reduction measure chosen.", "1 use case uses the global average grid because its region is not known."].concat(D.regions.find(r => r.region === "Global average").ewif_source ? [] : ["1 use case is in a region whose off-site water factor has no recorded source."]), "gaps");
  t.same(page.gapsOf([]), ["There is no use case yet."], "an empty portfolio");
});

test("Every kind of gap is counted in words", t => {
  const ready = make(Object.assign(own("Ours"), { region: page.OWN, own_region: { label: "Our grid", ci: 35, ewif: 1 }, market_ci: 12, frugality: [true, true, true], evidence: ["Minutes", "Trial", "Cap"], plan: { batch: true }, review: "2099-01-15" }));
  const always = page.CURRENT.find(m => m.reasoning === "always"), unsourced = D.regions.find(r => !r.ewif_source && r.region !== D.defaults.region), global = D.regions.find(r => r.region === D.defaults.region);
  const water = ["1 use case is in a region whose off-site water factor has no recorded source.", "2 use cases are in regions whose off-site water factor has no recorded source."], none = ["", ""];
  t.same(page.gapsOf([page.evaluate(ready)]), [], "a use case without a gap");
  [[{ market_ci: null }, "1 use case has no market-based carbon factor, so only location-based carbon is reported for it.", "2 use cases have no market-based carbon factor, so only location-based carbon is reported for them."], [{ frugality: [true, null, true] }, "1 use case has an unanswered fit-for-purpose question.", "2 use cases have unanswered fit-for-purpose questions."],
    [{ evidence: ["", "", ""] }, "1 use case passes the right-sizing question without a note of the test behind it.", "2 use cases pass the right-sizing question without a note of the test behind it."], [{ plan: {} }, "1 use case has no reduction measure chosen.", "2 use cases have no reduction measure chosen."],
    [{ review: "" }, "1 plan has no review date.", "2 plans have no review date."], [{ review: "2020-01-31" }, "1 review date has passed.", "2 review dates have passed."],
    [{ model: always.model, own_model: null }, "1 use case has a model that always reasons, but not the Reasoning class. If its hidden reasoning tokens are not counted, the result is too low.", "2 use cases have a model that always reasons, but not the Reasoning class. If the hidden reasoning tokens are not counted, the results are too low."],
    [{ model: always.model, own_model: null, task: "R", tokens_in: always.ctx_tokens }, "1 use case has more tokens per request than its model can take.", "2 use cases have more tokens per request than their model can take."],
    [{ region: global.region, own_region: null }].concat(["1 use case uses the global average grid because its region is not known.", "2 use cases use the global average grid because their region is not known."]).concat(global.ewif_source ? [none] : [water]), ...(unsourced ? [[{ region: unsourced.region, own_region: null }].concat(water)] : [])]
    .forEach(([patch, one, two, before]) => [1, 2].forEach(n => t.same(page.gapsOf(Array(n).fill(page.evaluate(Object.assign(page.copyUseCase(ready), patch)))), (before && before[n - 1] ? [before[n - 1]] : []).concat(n === 1 ? one : two), "gaps of " + n + " with " + say(patch))));
  const broken = Array.from({ length: 7 }, (_, i) => run({ name: "B" + i, tokens_out: 0 })), said = page.gapsOf(broken);
  t.same([said.length, said[4], said[5], page.gapsOf(broken.slice(1))[5]], [6, "“B4” cannot be computed and is left out of the totals. Enter 1 to 1 billion output tokens per request.", "2 more use cases cannot be computed and are left out of the totals.", "1 more use case cannot be computed and is left out of the totals."], "the first five are named");
});
test("The report says what was computed", t => {
  // Two use cases worked by hand with figures of their own, one in an unknown region and one without a plan. The last two have no requests, so they add nothing to the totals.
  const lever = id => D.mitigation.find(l => l.id === id).lever, clean = page.CLEANEST, global = D.regions.find(r => r.region === D.defaults.region), meter = own("Meter A", { e_out: 0.5, lo: 0.4, hi: 0.66, source: "Meter log, week 40" });
  const bot = make(Object.assign({ name: "Support bot", region: page.OWN, own_region: { label: "Our grid", ci: 35, ewif: 1.5 }, facility: page.OWN, own_facility: { pue: 1.2, wue: 0.4 }, market_ci: 12, deployment: "own", adder: 0.25, frugality: [true, true, true], plan: { output_length: 150, meter: true }, owner: "Ada", review: "2099-01-15" }, meter));
  const draft = make(Object.assign({ name: "Drafting", task: "H", tokens_in: 2000, tokens_out: 1000, cache: 0.5, requests: 2000, adder: 0.36, region: page.OWN, own_region: { label: "", ci: 400, ewif: 2.4 }, facility: page.OWN, own_facility: { pue: 1.5, wue: 1 }, deployment: "cloud", frugality: [true, false, null], plan: { batch: true, disclosure: true } }, own("Benchmark B", { e_out: 1, lo: 0.5, hi: 2, tier: "T3", source: "Lab report" })));
  const night = make(Object.assign({ name: "Night job", requests: 0, plan: { clean_region: clean.region }, owner: "Bo" }, own("Estimate C", { tier: "T4" }))), idea = Object.assign(page.copyUseCase(bot), { name: "Idea", requests: 0, plan: {}, owner: "Cy", review: "", deployment: "api" });
  const blocks = page.reportBlocks([bot, draft, night, idea].map(page.evaluate), Object.assign(page.blankMeta(), { title: "Our report", organisation: "Acme", period: "November 2026", deviations: "None" })), head = b => b.head.map(c => c.label || c);
  const under = (title, from) => { const list = from || blocks, i = list.findIndex(b => b.type === "h2" && b.text === title), rest = list.slice(i + 1), end = rest.findIndex(b => b.type === "h2"); return end < 0 ? rest : rest.slice(0, end); }, tables = (title, from) => under(title, from).filter(b => b.type === "table"), row = (b, name) => b.rows.find(r => r[0] === name);
  t.same(blocks.slice(0, 2), [{ type: "title", text: "Our report", items: "Our report", head: "Our report", rows: undefined }].concat(blocks[1]), "the title"); t.same(blocks[1].items.map(f => f[0]), ["Organisation", "Period", "Assessed on", "Method and data"], "facts that were given");
  t.ok(page.toMarkdown(blocks).indexOf("# Our report\n\n**Organisation:** Acme  \n**Period:** November 2026  \n**Assessed on:** ") === 0, "its first lines as Markdown", page.toMarkdown(blocks).slice(0, 200)); t.ok(under("1. Inventory and boundary").some(b => b.text === "Deviations: None"), "deviations from the boundary");
  t.same([bot, draft].map(u => row(tables("1. Inventory and boundary")[0], u.name)), [["Support bot", "Meter A", "Standard", "Own hardware", "Our grid (35 g CO₂e/kWh)", "My own facility (PUE 1.2)", "500 / 300", "10,000"], ["Drafting", "Benchmark B", "Heavy", "Rented cloud servers", "My own region (400 g CO₂e/kWh)", "My own facility (PUE 1.5)", "2,000 / 1,000, 50% of the input cached", "2,000"]], "inventory");
  const per = tables("2. Intensity per request")[0]; t.same(head(per), ["Use case", "Energy, Wh", "Location-based carbon, mg CO₂e", "Market-based carbon, mg CO₂e", "Water, mL", "SCI score, mg CO₂e", "Evidence"], "one unit in each column");
  t.same([bot, draft].map(u => row(per, u.name)), [["Support bot", "0.21 (0.168 to 0.277)", "7.35 (5.88 to 9.7)", "2.52 (2.02 to 3.33)", "0.385 (0.308 to 0.508)", "9.19 (7.35 to 12.1)", "T1"], ["Drafting", "1.65 (0.825 to 3.3)", "660 (330 to 1,320)", "not provided", "5.06 (2.53 to 10.1)", "898 (449 to 1,800)", "T3"]], "per request");
  const [sums, scopes] = tables("3. Totals per month"); t.same(sums.rows, [["Energy", "3.33", "5.4", "9.37", "kWh", "64.8 kWh"], ["Operational carbon, location-based", "0.719", "1.39", "2.74", "kg CO₂e", "16.7 kg CO₂e"], ["Operational carbon, market-based", "–", "not provided for every use case", "–", "", "–"], ["Embodied carbon", "0.252", "0.494", "0.975", "kg CO₂e", "5.92 kg CO₂e"], ["Water", "8.14", "14", "25.3", "L", "168 L"]], "totals, and twelve times the month");
  t.same(scopes.rows, D.deployments.map(d => [d.name, d.scope].concat({ api: ["0 kWh", "0 kg CO₂e"], cloud: ["3.3 kWh", "1.32 kg CO₂e"], own: ["2.1 kWh", "73.5 g CO₂e"] }[d.id])), "by deployment");
  const advice = (grade, flag) => page.engine.guidance(grade, flag, D.guidance); t.same([bot, draft].map(u => row(tables("4. Grade and fit for purpose")[0], u.name)), [["Support bot", "A", "A", "F0", advice("A", "F0")], ["Drafting", "B", "A to C", "Not assessed", advice("B", "Not assessed")]], "judgement");
  t.same(tables("5. Data quality")[0].rows, [["T1 Measured", "2", "38.9%"], ["T2 Disclosed", "0", "0%"], ["T3 Benchmarked", "1", "61.1%"], ["T4 Modelled", "1", "0%"]], "evidence by share of energy"); t.ok(under("5. Data quality").some(b => b.text === "Steps to better evidence: Drafting (ask the provider for a measured figure)."), "steps to better evidence");
  t.same(tables("6. Commitments")[0].rows, [["Support bot", lever("output_length") + ": 300 → 150 output tokens per request", "−42.9%", "Ada", "2099-01-15"], ["Drafting", lever("batch"), "no direct saving", "–", "–"], ["Drafting", lever("disclosure"), "no direct saving", "–", "–"],
    ["Night job", lever("clean_region") + ": " + global.region + " (" + page.sig(global.ci) + " g/kWh) → " + clean.region + " (" + page.sig(clean.ci) + " g/kWh)", "lower, size not known", "Bo", "–"], ["Idea", "No measure chosen yet", "–", "Cy", "–"]], "commitments");
  const sources = tables("7. Sources and vintages")[0].rows, factor = (what, name) => sources.find(r => r[0] === what && r[1] === name), user = "Entered by the user", share = "Embodied carbon, share of operational carbon", usual = page.sig(D.constants.embodied_adder.value * 100) + "%";
  t.same([factor("Model energy, Wh per 1,000 output tokens", "Meter A"), factor("Grid, g CO₂e/kWh", "Our grid"), factor("Market-based factor, g CO₂e/kWh", "Support bot"), factor(share, "Drafting"), factor(share, "Default"), factor("Grid, g CO₂e/kWh", global.region)].map(r => r.slice(2)), [["0.5 (0.4 to 0.66)", "–", "Meter log, week 40"], ["35", "–", user], ["12", "–", user], ["36%", "–", user], [usual, "–", D.constants.embodied_adder.source], [page.sig(global.ci), global.vintage, global.source]], "sources");
  const alone = page.reportBlocks([page.evaluate(bot)], page.blankMeta()); t.same(tables("3. Totals per month", alone)[0].rows[2], ["Operational carbon, market-based", "20.2", "25.2", "33.3", "g CO₂e", "0.302 kg CO₂e"], "market-based carbon when every use case has it");
  const own2 = page.reportBlocks([page.evaluate(Object.assign(page.copyUseCase(draft), { plan: { meter: true } }))], page.blankMeta()); t.ok(under("5. Data quality", own2).some(b => b.text === "Steps to better evidence: Drafting (meter the deployment)."), "a meter as the step");
  const empty = page.reportBlocks([], page.blankMeta()), nothing = page.buildReport([], page.blankMeta()); t.ok(under("6. Commitments", empty).some(b => b.text === "None yet."), "no commitments"); t.same([tables("6. Commitments", empty).length, nothing.totals_per_month.carbon_market_kg, tables("5. Data quality", empty)[0].rows[0]], [0, null, ["T1 Measured", "0", "–"]], "a report without use cases");
  t.same([page.evidenceWords({ tier: "T4", anchored: true }), page.evidenceWords({ tier: "T1" })], ["Modelled, placeholder", "Measured"], "the evidence in words");
});

test("The exports say what a reader needs", t => {
  const day = page.today(), e = run({ name: "Cached", cache: 0.4, adder: 0.31 }), doc = list => page.toMarkdown(page.reportBlocks(list, page.blankMeta()));
  t.ok(/\| 500 \/ 300, 40% of the input cached \|/.test(doc([e])), "the report names the cached share", doc([e]).slice(0, 1200));
  t.ok(/\| Embodied carbon, share of operational carbon \| Cached \| 31% \|/.test(doc([e])), "the report names an embodied share of one's own");
  t.ok(doc([run({})]).indexOf("| Embodied carbon, share of operational carbon | Default | " + page.sig(D.constants.embodied_adder.value * 100) + "% |") > 0, "and the default one");
  // Version and date stand in every row, also where nothing could be computed.
  const rows = page.parseCSV(page.recordsCSV([run({ name: "A" }), run({ name: "B", tokens_out: 0 })], false));
  t.same(rows.map(r => [r.name, r.gaia_version, r.assessed_on]), [["A", D.version, day], ["B", D.version, day]], "version and date in the CSV");
  const heads = page.recordsCSV([run({}), run({ tokens_out: 0 }), run(own("x"))], false).split("\r\n")[0].split(","); t.same(heads.filter((c, i) => heads.indexOf(c) !== i), [], "no heading stands twice");
  t.same(page.toMarkdown([{ type: "list", items: ["a_b", "c"] }, { type: "table", head: ["Row", { label: "Value", num: 1 }], rows: [["a", "1"]] }, { type: "p", text: "End" }]), "- a\\_b\n- c\n\n| Row | Value |\n| --- | ---: |\n| a | 1 |\n\nEnd\n", "a list, a table and a paragraph as Markdown");
  // A viewer of Markdown shows a name and does not follow it.
  const text = doc([run({ name: "<img src=x> [click](https://example.org) \x60code\x60" })]);
  t.ok(text.indexOf("&lt;img src=x> \\[click](https://example.org) \\\x60code\\\x60") >= 0, "a name stays a name", text.split("\n").find(l => /img/.test(l)));
  const line = name => doc([run({ name })]).split("\n").find(l => l[0] === "|" && /GPT|Standard/.test(l)).split(" | ")[0].slice(2);
  [["snake_case __init__ *new* ~~old~~ $5", "snake\\_case \\_\\_init\\_\\_ \\*new\\* \\~\\~old\\~\\~ \\$5"], ["R&D &lt;b&gt; & more", "R&D &amp;lt;b&amp;gt; & more"], ["see https://example.org/a_b/~c?x=1&y=2 and a_b", "see https://example.org/a_b/~c?x=1&y=2 and a\\_b"]].forEach(([name, want]) => t.same(line(name), want, "no sign of a name is lost"));
  t.same(page.volumeWords(make({ requests: null })), "requests per month not entered", "a blank number of requests in words");
  t.same([page.reviewWords(make({ review: "2020-01-31" })), page.gapsOf([run({ review: "2020-01-31" })]).filter(x => /review/.test(x))], ["The review was due on 2020-01-31.", ["1 review date has passed."]], "a review date that has passed");
  t.same(page.gapsOf([run({ review: page.today() })]).filter(x => /review/.test(x)), [], "a review that is due today has not passed");
  // A meter figure of a model with closed weights keeps its reading, a class estimate keeps its class.
  const meter = { kwh: 12, tokens_out: 20e6, tokens_in: 50e6, boundary: "facility", pue: 1.2 }, mine = make({ name: "Metered", model: page.OWN, own_model: Object.assign({ label: "Unknown model, mid class", source: "Log" }, page.fromMeter(meter), { meter }) });
  t.same(reload([mine])[0].own_model, page.cleanUseCase(mine).own_model, "a metered figure with the name of a class estimate"); t.same(reload([mine])[0].own_model.meter, meter, "and its reading");
  const cls = make({ name: "Class", model: page.OWN, own_model: page.classEstimate("Mid") }); t.same(reload([cls])[0].own_model, cls.own_model, "a class estimate");
});

/* -------------------------------------------------------------- levers */
test("A plan has a joint effect, not a sum", t => {
  // 0.36 Wh per 1,000 output tokens and a tenth of it for the input: 0.36 × (300 + 50) / 1000 = 0.126 Wh, and 0.36 × (150 + 10) / 1000 = 0.0576 Wh with the plan.
  const base = make(Object.assign({ facility: page.OWN, own_facility: { pue: 1, wue: 1 } }, own("Ours", { e_out: 0.36, lo: 0.3, hi: 0.45 }))), before = page.evaluate(base), plan = { clean_region: "Norway", output_length: 150, cache: 0.8 }, after = page.evaluate(page.withPlan(base, plan));
  const share = 0.0576 * page.REGION_ROW.Norway.ci / (0.126 * page.REGION_ROW["Global average"].ci);
  t.near(after.result.energy_wh, 0.0576, "150 output tokens and a fifth of 500 input tokens"); t.near(after.result.carbon_kg / before.result.carbon_kg - 1, share - 1, "carbon");
  t.same(page.pct(after.result.carbon_kg / before.result.carbon_kg - 1), "−" + ((1 - share) * 100).toFixed(1).replace(".0", "") + "%", "in words");
  t.same(page.withPlan(make({ tokens_out: 9000 }), { reasoning_budget: 2000, output_length: 4500 }).tokens_out, 2000, "the tighter of two token limits counts");
  t.same(page.withPlan(make({ tokens_out: 9000 }), { reasoning_budget: 2000, output_length: 1500 }).tokens_out, 1500, "the tighter of two token limits counts, other way round");
  t.same(page.withPlan(base, { meter: true, batch: true }), base, "a measure without a setting changes nothing");
  const effect = patch => { const e = run(Object.assign({}, base, patch)); return page.planEffect(e, page.leversFor(e)); }, here = { region: page.OWN, own_region: { label: "Our grid", ci: 400, ewif: 1 } }, both = effect(Object.assign({ plan }, here));
  t.near(both.change.carbon, 0.0576 * page.REGION_ROW.Norway.ci / (0.126 * 400) - 1, "the plan as one change"); t.same([both.chosen.map(l => l.id).sort(), both.known("carbon"), effect({ plan }).known("carbon"), effect({ plan }).known("energy")], [Object.keys(plan).sort(), true, false, true], "whether its size is known");
  t.same([effect({ plan: { batch: true } }).change, effect({}).change, effect({}).chosen], [null, null, []], "a plan without an effect to compute");
  // In the report the single effects stand under each other, so the joint one has to follow them.
  const part6 = uses => { const b = page.reportBlocks(uses.map(u => run(Object.assign({}, base, u))), page.blankMeta()), i = b.findIndex(x => x.text === "6. Commitments"); return [b[i + 1].rows.map(r => r.slice(0, 3)), b[i + 2].text]; }, all = "All measures of this use case together";
  const [rows, note] = part6([Object.assign({ name: "Both", plan }, here), { name: "One", plan: { cache: 0.8, batch: true } }, { name: "Open", plan: { cache: 0.8, clean_region: "Norway" } }]);
  t.same([rows.map(r => r[0]).join(), rows[3], rows.filter(r => r[1] === all).map(r => r[0])], ["Both,Both,Both,Both,One,One,Open,Open,Open", ["Both", all, page.pct(both.change.carbon)], ["Both", "Open"]], "a line for the measures of one use case together");
  t.same([rows[8], note], [["Open", all, "lower, size not known"], "Single effects do not add up. The line for all measures calculates them together."], "its size is not known when that of one measure is not"); t.same(part6([{ plan: { cache: 0.8, batch: true } }])[1], "7. Sources and vintages", "nothing to add up");
  // A measure never makes the result worse than it is today.
  t.same([page.withPlan(make({ cache: 0.9 }), { cache: 0.5 }).cache, page.withPlan(make({ tokens_out: 100 }), { output_length: 400 }).tokens_out], [0.9, 100], "a target below today's cached share, a cap above today's length");
  ["", null, "abc", true, NaN].forEach(v => ["cache", "output_length", "reasoning_budget", "right_size", "clean_region"].forEach(id => t.same(page.cleanSetting(id, v), null, id + " set to " + say(v))));
  t.same([page.cleanSetting("cache", 1), page.cleanSetting("cache", 0), page.cleanSetting("cache", 1.01), page.cleanSetting("output_length", 1), page.cleanSetting("output_length", 0.5)], [1, 0, null, 1, null], "the ends of a setting");
  t.same(page.cleanPlan({ right_size: "GPT-9", clean_region: "Atlantis", cache: 7, output_length: "abc", meter: 1, constructor: 1, nonsense: 1 }), { meter: true }, "unknown settings are dropped");
});
test("No suggested measure raises the footprint", t => {
  page.CURRENT.forEach(m => ["Global average", "India", "Norway"].forEach(region => ["L", "R"].forEach(task => {
    const g = page.TASK_ROW[task], e = run({ model: m.model, region, task, tokens_in: g.tin, tokens_out: g.tout });
    page.leversFor(e).forEach(l => {
      if (l.change) t.ok(l.change.carbon < 1e-12 && l.change.energy < 1e-12, l.id + " raises the footprint", m.model + " in " + region + ", carbon " + l.change.carbon);
      if (page.SETTING[l.id] === "model" && l.value) {
        const to = page.MODEL_ROW[l.value];
        t.ok(to.reasoning !== "always" || m.reasoning === "always", l.id + " leads to a model that always reasons", m.model + " to " + l.value);
        t.ok(to.openness !== "open" || m.openness === "open" || /someone has to host it/.test(l.note), l.id + " does not say that an open model needs a host", m.model + " to " + l.value);
        t.same(l.comparable, page.basisOf(m) === page.basisOf(to), l.id + " compares figures of the same kind only");
        t.ok(l.change.energy < 0 && to.e_out < m.e_out, l.id + " names a model that saves nothing", m.model + " to " + l.value);
      }
      if (l.id === "clean_region" && l.change) t.same(l.comparable, region !== "Global average", "the size of a cleaner region is known only when the region is");
    });
    const top = page.topLevers(e, 9);
    t.ok(top.every((l, i) => !i || top[i - 1].comparable > l.comparable || (top[i - 1].comparable === l.comparable && top[i - 1].change.carbon <= l.change.carbon)), "order of the savings", m.model);
  })));
  const reasons = run({ tokens_in: 12000, tokens_out: 6000, task: "R" }), cap = page.leversFor(reasons).find(l => l.id === "reasoning_budget");
  t.same([cap.value, cap.text], [2000, "6,000 → 2,000 output tokens per request"], "the reasoning budget changes the output only"); t.near(cap.change.energy, 3200 / 7200 - 1, "its effect");
  t.same(page.leversFor(run({ tokens_in: 100, tokens_out: 100 })).find(l => l.id === "reasoning_budget").why, "This use case has no long reasoning output to cap.", "not offered for a short answer");
});
test("Which model a measure names", t => {
  const day = m => m.released, closed = m => m.openness !== "open";
  page.CURRENT.forEach(m => {
    const [right, sparse] = ["right_size", "sparse"].map(id => page.leversFor(run({ model: m.model })).find(l => l.id === id)), lower = D.classes[D.classes.indexOf(m.cls) + 1];
    const pool = page.CURRENT.filter(x => x.cls === lower && closed(x) === closed(m) && (x.reasoning !== "always" || m.reasoning === "always")), mine = pool.filter(x => x.provider === m.provider);
    if (!lower) t.same(right.why, m.model + " is already in the smallest capability class.", "the smallest class");
    else if (right.why) t.ok(/^No saving here: /.test(right.why) && !right.change, "why there is no smaller model", m.model + ": " + right.why);
    else {
      const to = page.MODEL_ROW[right.value], less = pool.filter(x => x.e_out < to.e_out).length, more = pool.filter(x => x.e_out > to.e_out).length;
      t.ok(pool.indexOf(to) >= 0, "one class smaller, with the same kind of weights", m.model + " to " + to.model);
      if (mine.length) t.ok(mine.indexOf(to) >= 0 && mine.every(x => day(x) <= day(to)), "the newest one of the same provider", m.model + " to " + to.model);
      else t.ok(less <= pool.length / 2 && more <= pool.length / 2, "or the middle one of the class", m.model + " to " + to.model + ", " + less + " below and " + more + " above of " + pool.length);
    }
    const rivals = page.CURRENT.filter(x => x.cls === m.cls && x.arch === "MoE" && x.e_out < m.e_out && (x.reasoning !== "always" || m.reasoning === "always"));
    t.same(sparse.value ? page.MODEL_ROW[sparse.value].e_out : null, rivals.length ? Math.min(...rivals.map(x => x.e_out)) : null, "the sparse model with the least energy");
    t.same(sparse.why, rivals.length ? "" : "No sparse model in the " + m.cls.toLowerCase() + " class uses less energy than this one.", "why there is none");
  });
  t.same([{ openness: "closed" }, { openness: "closed", cls: D.classes[D.classes.length - 1] }].map(page.smallerModel), [null, null], "nothing is smaller than a model without a class, or than the smallest class");
  const best = page.CLEANEST; t.ok(D.regions.every(r => r.ci > best.ci || (r.ci === best.ci && r.ewif >= best.ewif)), "the cleanest grid, and at a tie the one with less water");
});
test("What a measure says", t => {
  const lever = (id, patch) => page.leversFor(run(patch)).find(l => l.id === id), closed = page.CURRENT.find(m => m.openness === "closed" && m.reasoning === "no") || page.CURRENT.find(m => m.openness === "closed"), open = page.CURRENT.find(m => m.openness === "open" && m.reasoning === "no"), always = page.CURRENT.find(m => m.reasoning === "always");
  const disclosed = own("x", { tier: "T2", lo: 0.3, hi: 0.8 }), guess = { model: page.OWN, own_model: page.classEstimate("Mid") }, standard = D.class_estimates.find(m => m.cls === "Mid"), clean = page.CLEANEST, here = { region: page.OWN, own_region: { label: "Our grid", ci: 400, ewif: 1 } };
  [["cache", { tokens_in: 0 }, "There is no input to cache."], ["cache", { cache: 0.8 }, "The cached share is already 80% or more."], ["output_length", { tokens_out: 1 }, "The output is already minimal."], ["reasoning_budget", { tokens_out: 2000, task: "R" }, "This use case has no long reasoning output to cap."], ["clean_region", { region: clean.region }, "This is already the cleanest grid in the table."],
    ["right_size", own("x"), "Your own figure has no capability class. Look for a smaller model on the Compare page."], ["sparse", own("x"), "Your own figure has no capability class to search in."], ["meter", own("x"), "This figure is already a measurement."], ["disclosure", own("x"), "This figure is already a measurement."], ["disclosure", disclosed, "The provider already discloses this figure."],
    ["meter", { model: closed.model }, "Closed weights: only the provider can meter this model (§4.8)."], ["meter", guess, "Find out first which model this is."], ["meter", disclosed, ""], ["meter", { model: open.model }, ""], ["disclosure", { model: closed.model }, ""], ["disclosure", guess, ""]]
    .forEach(([id, patch, why]) => { const l = lever(id, Object.assign({ plan: page.SETTING[id] ? {} : { [id]: true } }, patch)), sets = !!page.SETTING[id]; t.same([l.why, l.chosen, !!l.narrows, l.change], [why, !why, !why && !sets, null], id + " for " + say(patch)); });
  [["cache", { cache: 0.75 }, 0.8, "75% → 80% of the input served from the prompt cache"], ["output_length", { tokens_out: 301 }, 151, "301 → 151 output tokens per request"], ["output_length", { tokens_out: 2 }, 1, "2 → 1 output tokens per request"], ["reasoning_budget", { tokens_out: 2001, task: "R" }, 2000, "2,001 → 2,000 output tokens per request"],
    ["clean_region", here, clean.region, "Our grid (400 g/kWh) → " + clean.region + " (" + page.sig(clean.ci) + " g/kWh)"]].forEach(([id, patch, value, text]) => { const l = lever(id, patch); t.same([l.value, l.text, l.why], [value, text, ""], id + " for " + say(patch)); });
  // What stands beside a number, so that nobody reads more into it than there is.
  t.same([lever("output_length", { plan: { output_length: 300 } }).note, lever("output_length", { plan: { output_length: 299 } }).note, lever("cache", { cache: 0.5, plan: { cache: 0.5 } }).note, lever("cache", { cache: 0.5, plan: { cache: 0.6 } }).note], ["This is not below today's 300 output tokens, so it changes nothing.", "", "This is not above today's share, so it saves nothing.", ""], "a target that changes nothing");
  t.same([always, open].map(m => lever("reasoning_budget", { model: m.model, task: "R", tokens_out: 4000 }).note), ["This model always reasons. Its budget can be limited, not switched off.", ""], "a model that always reasons");
  const check = { api: "Possible only where your provider offers this model in that region.", cloud: "Check first where your data may be processed.", own: "Possible with new hardware, or when the work moves to a hosted service." }, unknown = "Your region is not known, so the size of this change is not known either. Find out first where the model runs. ";
  Object.keys(check).forEach(deployment => t.same([lever("clean_region", Object.assign({ deployment }, here)), lever("clean_region", { deployment })].map(l => [l.note, l.comparable]), [[check[deployment], true], [unknown + check[deployment], false]], "a cleaner region, deployment " + deployment));
  // A better source narrows the interval to that of the same figure with the better band.
  const wide = lever("disclosure", guess), e = run(guess), same = tier => { const u = page.engine.uncertainty("energy", run(Object.assign(own("x", page.fromFigure(e.config.model.e_out, tier)))).config); return Math.sqrt(u.high / u.low); };
  t.same(wide.narrows.tier, "T2", "a disclosure leads to T2"); t.near(wide.narrows.to, same("T2"), "the interval with a disclosed figure"); t.near(wide.narrows.from, same("T4"), "the interval of today"); t.near(lever("meter", { model: open.model }).narrows.to, lever("meter", Object.assign({}, disclosed)).narrows.to, "a meter gives every model the same interval", 1e-6);
  // Two figures of a different kind compare in direction only, and open weights need a host.
  const kind = (openness, basis, e_out) => Object.assign({ openness, e_out: e_out || 1 }, basis), stand = { anchored: true }, host = " The new model has open weights, so someone has to host it. An idle or inefficient server can cost more energy than the switch saves.";
  [[kind("closed"), kind("closed"), true, ""], [kind("open"), kind("open"), true, ""], [kind("open"), kind("closed"), true, ""], [kind("closed"), kind("open"), true, host], [kind("closed", stand), kind("closed"), false, "The two figures rest on different evidence. Read the direction, not the size."],
    [kind("closed", stand), kind("closed", stand), true, "Both models rest on the same class placeholder, so GAIA cannot tell them apart."], [kind("closed", stand), kind("open", stand, 0.5), true, "Both figures are class placeholders. This is the gap between two placeholders, not a measured difference between these models." + host]]
    .forEach(([from, to, comparable, note], i) => t.same(page.swapNote(from, to), { comparable, note }, "the note on switch " + (i + 1)));
  // From zero to anything is more, and no percentage says how much.
  const grid = ci => run({ region: page.OWN, own_region: { label: "", ci, ewif: 0 } }), change = (a, b) => page.changeOf(grid(a), grid(b)).carbon;
  t.same([change(0, 400), change(0, 0), change(400, 0), page.changeText(change(0, 400), true)], [Infinity, 0, -1, "higher"], "a carbon-free grid before or after");
  const top = page.topLevers(run(here), 9); t.ok(top.length > 2, "savings to order"); t.same(page.topLevers(run(here), 2).map(l => l.id), top.slice(0, 2).map(l => l.id), "the first two savings");
  const list = page.opportunities([run(here), run({ requests: 0 }), run({ tokens_out: 0 }), run(Object.assign({}, here, { requests: 5 }))]); t.ok(list.length > 3 && list.every(o => o.saves > 0 && (o.index === 0 || o.index === 3)), "savings of a portfolio come from use cases with a result and requests");
  t.ok(list.every((o, i) => !i || list[i - 1].lever.comparable > o.lever.comparable || (list[i - 1].lever.comparable === o.lever.comparable && list[i - 1].saves >= o.saves)), "and the largest one comes first");
  const ask = patch => page.disclosureRequest(run(patch)).split("\n"), last = patch => ask(patch).pop();
  t.same([ask(guess)[0], ask(own("Our model"))[0]], ["Request for environmental data: the model behind your service", "Request for environmental data: Our model"], "who is asked for what");
  t.same([last(own("x", { lo: 0.4123, hi: 0.6123 })), last(own("x", { source: "" })), last(guess)], ["Today our assessment uses 0.5 Wh per 1,000 output tokens (0.41 to 0.61). Source: Meter log.", "Today our assessment uses 0.5 Wh per 1,000 output tokens (0.4 to 0.6).", "Today our assessment uses a placeholder of " + page.sig(standard.e_out) + " Wh per 1,000 output tokens (" + page.sig(standard.lo, 2) + " to " + page.sig(standard.hi, 2) + "), because no figure has been published."], "what the assessment uses today");
});

finish("page logic", 30000);
