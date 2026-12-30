/* Tests of the page modules that need no browser: format, usecase, levers,
   report and usage.

       node tests/test_page_logic.js

   Prints one summary line and every failure. The exit code is 1 on failure.
   The exports are checked against schemas/gaia-report.schema.json with the
   Python package "jsonschema" (requirements-dev.txt). */
"use strict";
const { isDeepStrictEqual } = require("util");
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const page = require("./page_logic.js");
const { generator, NASTY, NUMBER_LIKE } = require("./fixtures/random.js");

const { D } = page;
const started = Date.now();
const fixture = name => fs.readFileSync(path.join(__dirname, "fixtures", name), "utf-8");
const say = x => { const t = JSON.stringify(x); return t === undefined ? String(x) : t.length > 240 ? t.slice(0, 240) + " ..." : t; };

/* -------------------------------------------------------------- harness */
const SHOWN = 2;                 // failures printed of each kind, the rest is counted
let checks = 0, groups = 0;
const failures = [];
function test(name, fn) {
  const kinds = {};
  const fail = (what, detail) => { (kinds[what] = kinds[what] || []).push(detail ? what + ": " + detail : what); };
  const t = {
    ok(good, what, detail) { checks++; if (!good) fail(what, detail); },
    same(got, want, what) { checks++; if (!isDeepStrictEqual(got, want)) fail(what, "expected " + say(want) + ", got " + say(got)); },
    near(got, want, what, tol) { checks++; if (!(Math.abs(got - want) <= (tol || 1e-9) * Math.max(Math.abs(want), 1e-300))) fail(what, "expected " + want + ", got " + got); },
    throws(fn2, want, what) { let said = "no error"; try { fn2(); } catch (err) { said = err.message; } t.same(said, want, what); },
  };
  groups++;
  try { fn(t); } catch (err) { fail("stopped", err.stack.split("\n").slice(0, 3).join(" ")); }
  Object.keys(kinds).forEach(k => {
    kinds[k].slice(0, SHOWN).forEach(f => failures.push(name + "\n    " + f));
    if (kinds[k].length > SHOWN) failures.push(name + "\n    " + k + ": " + (kinds[k].length - SHOWN) + " more like this");
  });
}

const make = patch => Object.assign(page.blankUseCase(), patch);
const run = patch => page.evaluate(make(patch));
const reload = uses => page.readUsage(JSON.stringify(page.buildReport(uses.map(page.evaluate), page.blankMeta()))).uses;
const own = (label, more) => ({ model: page.OWN, own_model: Object.assign({ label, e_out: 0.5, lo: 0.4, hi: 0.6, tier: "T1", source: "Meter log" }, more) });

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
    [page.pct(-0.9986), "−99.8%"], [page.pct(-0.6), "−60%"], [page.pct(-0.9710057), "−97.1%"], [page.pct(0.05), "+5%"], [page.pct(-0.0004), "0%"], [page.pct(-1), "−100%"], [page.pct(null), "–"],
    [page.chance(0.999), "over 99%"], [page.chance(0.001), "under 1%"], [page.chance(0.5), "50%"], [page.band(1.5), "×/÷ 1.5"],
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
  t.same(page.inOneUnit("wh", [1500, 90])(90, 30, 270), "0.09 kWh (0.03 to 0.27 kWh)", "the bounds stand in the same unit");
});

test("A typed number is read the way people write it", t => {
  const read = [
    ["10,000", 10000], ["10 000", 10000], ["10\u202f000", 10000], ["10\u00a0000", 10000], ["10'000", 10000], ["10_000", 10000], ["250k", 250000], ["1.2M", 1.2e6], ["1.5bn", 1.5e9], ["2 Mn", 2e6],
    ["1.234,5", 1234.5], ["1,234.5", 1234.5], ["1.000,5", 1000.5], ["1.234.567", 1234567], ["1,234,567", 1234567], ["1,5", 1.5], ["1,500", 1500], ["0,5", 0.5], [".5", 0.5], ["12%", 12], ["1e6", 1e6], ["-5", -5], ["+7", 7], ["  42 ", 42],
    ["", null], ["abc", null], ["250000 requests", 250000], ["1.5 million", 1500000], ["1.5 Mio", 1.5e6], ["1,5 Mio.", 1.5e6], ["250000/month", 250000], ["250 000 per month", 250000], ["1 trillion", 1e12], ["3 tsd", 3000], ["--5", null], ["1e400", null], ["1,2,3", null], ["1.2.3", null], ["Infinity", null], ["NaN", null], ["0x10", null], ["1k5", null], [".", null], ["%", null],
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
  const e = run({ model: page.OWN, own_model: { label: "Mid class", e_out: 0.3, lo: 0.1, hi: 0.9, tier: "T4", source: "FRAMEWORK.md" }, task: "S", tokens_in: 500, tokens_out: 300, requests: 10000,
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
  t.near(page.fromMeter(Object.assign({}, o, { boundary: "gpu" })).e_out, 0.48 * 1.7, "the rest of the server is added");
  const p = page.fromParameters(100);        // 1000 × 2 × 100e9 / (1.4e12 × 0.3) / 3600 × 1.7
  t.near(p.e_out, 0.22486772, "100 billion active parameters", 1e-7); t.near(p.hi / p.e_out, 3, "T4 band");
  t.near(page.fromFigure(0.6, "T3").lo, 0.3, "T3 band");
  D.classes.forEach(cls => { const c = page.classEstimate(cls), e = run({ model: page.OWN, own_model: c }); t.same([e.problems, e.config.model.anchored, e.config.model.tier], [[], true, "T4"], "class estimate " + cls); });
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
    [{ model: "" }, "model", "Choose a model."], [{ facility: page.OWN, own_facility: { pue: 11, wue: 1 } }, "own_facility.pue", "A PUE lies between 1.0 and 10."], [{ market_ci: 5001 }, "market_ci", "Enter g CO₂e per kWh, from 0 to 5,000, or leave it blank."],
    [own("x", { e_out: 5e-324, lo: 1e-324, hi: 1e300 }), "model", "Enter your own energy figure, from 0.000001 to 10,000 Wh per 1,000 output tokens."], [own("x", { lo: 1e-6 }), "model", "The bounds of your own figure lie too far from it: at most 1,000 times lower or higher."],
  ];
  bad.forEach(([patch, field, message]) => { const e = run(patch); t.same([e.problems, e.result], [[{ field, message }], null], say(patch)); });
  ["__proto__", "constructor", "toString"].forEach(k => t.ok(run({ model: k }).result === null && run({ region: k }).result === null && run({ facility: k }).result === null, k + " is not a row"));
  [{ requests: 0 }, { tokens_in: 0 }, { market_ci: 0 }, { cache: 1 }, { adder: 0 }].forEach(p => t.same(run(p).problems, [], say(p) + " is allowed"));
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
});

test("Links of 2.2 still open", t => {
  const open = link => page.decodeUseCase(link), base = "&f=Unknown+%28API+default%29&r=Global+average&a=25&c=0";
  t.same(open("m=GPT-5.6+Terra&t=S&ti=500&to=300&q=10000" + base), { use: make({ model: "GPT-5.6 Terra" }), notices: [] }, "the default of 2.2");
  const full = open("m=Claude+Opus+5&t=H&ti=1500&to=800&q=25000&f=Hyperscale+cloud+%28typical%29&r=France&a=30&c=40&mci=41.5&fr=101");
  t.same(full, { use: make({ model: "Claude Opus 5", task: "H", tokens_in: 1500, tokens_out: 800, requests: 25000, facility: "Hyperscale cloud (typical)", region: "France", adder: 0.3, cache: 0.4, market_ci: 41.5, frugality: [null, false, null] }),
    notices: ["This link comes from an older version, where the three fit-for-purpose questions were ticked from the start. A tick in it is not taken as an answer."] }, "every parameter of 2.2, where a tick was the starting state and no answer");
  t.same(open("m=GPT-4o&fr=101&v=" + D.version).use.frugality, [true, false, true], "a tick in a link of this version is an answer");
  t.near(page.evaluate(full.use).result.energy_wh, page.MODEL_ROW["Claude Opus 5"].e_out * (800 + 1500 * 0.6 / 10) / 1000 * page.FACILITY_ROW["Hyperscale cloud (typical)"].pue, "its energy, as 2.2 calculated it");
  t.same(open("m=GPT-4o&t=L").use, make({ model: "GPT-4o", task: "L", tokens_in: 300, tokens_out: 80 }), "a short link takes the tokens of its class");
  const mine = open("m=Custom+%2F+my+own+model&t=S&ti=500&to=300&q=10000" + base).use;
  t.same([mine.model, page.problemsOf(mine), mine.own_model.e_out > 0], [page.OWN, [], true], "the placeholder of 2.2 becomes a figure of your own");
  t.same([open("m=GPT-6+Astra&t=S").use.task, open("m=GPT-6+Astra&t=S").use.tokens_out], ["S", 300], "a class named in a link is kept, also for a model that always reasons");
});

test("A damaged or outdated link says what is wrong", t => {
  const open = link => page.decodeUseCase(link), fields = link => page.problemsOf(open(link).use).map(p => p.field);
  t.same(fields("a=90&c=150"), ["cache"], "c=150"); t.same(fields("to=-5"), ["tokens_out"], "to=-5"); t.same(fields("q=-10&mci=-50"), ["requests", "market_ci"], "q=-10 and mci=-50");
  t.same(open("a=0").use.adder, 0, "a=0 means 0% and nothing else"); t.same(open("a=100").use.adder, 1, "a=100");
  [["a=abc", "abc", "adder"], ["c=abc", "abc", "cache"], ["ti=1e999", "1e999", "tokens_in"], ["q=ten", "ten", "requests"]].forEach(([link, word, field]) => {
    t.same(open(link).notices, ["The link carries “" + word + "” where a number belongs."], link); t.same(fields(link), [field], link + " has no result");
  });
  const swap = (what, was, now) => ["The link names the " + what + " “" + was + "”, which is not in this version. “" + now + "” is used instead."];
  t.same(open("m=GPT-9").notices, swap("model", "GPT-9", D.defaults.model), "unknown model"); t.same(open("m=GPT-9").use.model, D.defaults.model, "the default model stands in");
  t.same(open("r=Atlantis").notices, swap("region", "Atlantis", "Global average"), "unknown region"); t.same(open("f=Shed").notices, swap("facility profile", "Shed", "Unknown (API default)"), "unknown facility");
  t.same(open("t=Z").notices, ["The link names the task class “Z”, which does not exist. Standard is used instead."], "unknown class");
  t.same(open("v=2.2.0").notices, ["This link was made with GAIA 2.2.0. The result can differ, because this is version " + D.version + "."], "older version");
  t.same([open("v=" + D.version).notices, open("v=%3Cscript%3E").notices, open("fr=12").use.frugality], [[], [], [null, null, null]], "nothing to say");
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
});
test("Texts that look like numbers come back unchanged", t => {
  NUMBER_LIKE.forEach(s => { const e = run({ name: s, owner: s, evidence: [s, "", ""] }); [false, true].forEach(commas => {
    const g = page.readUsage(page.recordsCSV([e], commas)).uses[0]; t.same([g.name, g.owner, g.evidence[0]], [s, s, s], (commas ? "decimal commas, " : "decimal points, ") + say(s)); }); });
});
test("A figure of your own keeps its value when its name is also in a table", t => {
  const mine = make(Object.assign({ name: "Metered" }, own("Llama 3.1 8B"))), grid = make({ name: "Own grid", region: page.OWN, own_region: { label: "France", ci: 12, ewif: 1 } });
  t.same(reload([mine])[0].own_model, mine.own_model, "own model, JSON"); t.same(reload([grid])[0].own_region, grid.own_region, "own region, JSON");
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
  const mine = Object.assign(page.copyUseCase(u), own("Our model"));
  [["JSON", reload([u, mine])], ["CSV", page.readUsage(page.recordsCSV([u, mine].map(page.evaluate), false)).uses]].forEach(([how, got]) => {
    ["tokens_out", "frugality", "evidence", "plan", "review", "owner"].forEach(k => t.same(got[0][k], u[k], how + ", " + k)); t.same([got[1].model, got[1].own_model], [mine.model, mine.own_model], how + ", own figure"); });
});
test("Files of 2.2 can be loaded", t => {
  const rows = JSON.parse(fixture("gaia-2.2/storage.json")), want = rows.map(r => make({ name: r.name, model: r.model, task: r.task, region: r.region, facility: r.facility, tokens_in: r.tIn, tokens_out: r.tOut, requests: r.q }));
  t.same(rows.map(page.fromOldRow), want, "the stored portfolio");
  t.same(page.readUsage(fixture("gaia-2.2/portfolio.json")).uses, want, "portfolio JSON"); t.same(page.readUsage(fixture("gaia-2.2/portfolio.csv")).uses, want, "portfolio CSV");
  const one = make({ model: "Claude Opus 5", task: "H", tokens_in: 1500, tokens_out: 800, requests: 25000, facility: "Hyperscale cloud (typical)", region: "France", adder: 0.3, cache: 0.4, market_ci: 41.5 });
  t.same(page.readUsage(fixture("gaia-2.2/assessment.json")).uses, [one], "assessment JSON");
  t.same(page.readUsage(fixture("gaia-2.2/assessment.csv")).uses, [one], "assessment CSV");
  const cmp = page.readUsage(fixture("gaia-2.2/comparison.csv")).uses;
  t.same(cmp.map(u => u.name), ["Current setup", "Right-sized + clean grid", "Claude Opus 5 · France"], "names in the comparison CSV"); t.same(cmp.map(u => u.model), ["Claude Opus 5", "DeepSeek-V4-Flash", "Claude Opus 5"], "models in the comparison CSV");
});
test("The CSV template can be filled in by hand", t => {
  [false, true].forEach(commas => {
    const text = page.templateCSV(commas), example = text.trim().split("\r\n")[1], own = example.replace("Example: support assistant", "Desk"), read = page.readUsage(text.trim() + "\r\n" + own), u = read.uses;
    t.throws(() => page.readUsage(text), "This table holds only the example row. Write your use cases below it.", "the example of the template is no use case");
    t.same([u.length, u[0].name, page.problemsOf(u[0]).length, u[0].adder, read.notes], [1, "Desk", 0, 0.25, ["The example row is left out."]], "a row below the example");
  });
  const got = page.readUsage('name,model,task_class,tokens_in,tokens_out,requests_per_month,cached_input_share\nBot,GPT-5.6 Terra,Standard,"1,200",300,"10,000",50%\nBlank,,Standard,500,300,10000,0\n').uses;
  t.same([got[0].tokens_in, got[0].requests, got[0].cache], [1200, 10000, 0.5], "numbers the way people write them");
  t.ok(page.problemsOf(got[1]).some(p => p.field === "model"), "a row without a model must be corrected, not computed with " + got[1].model);
});
test("Other files are not taken for GAIA files", t => {
  ["{}", "[]", '{"inputs":{}}', '{"use_cases":[]}', '[{"format":"gaia-report/1"}]'].forEach(s => t.same(page.usesFromGaia(JSON.parse(s)), null, s));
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
  checks += reports.length - 1;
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

test("The exports say what a reader needs", t => {
  const day = new Date().toISOString().slice(0, 10), e = run({ name: "Cached", cache: 0.4, adder: 0.3 }), doc = list => page.toMarkdown(page.reportBlocks(list, page.blankMeta()));
  t.ok(/\| 500 \/ 300, 40% of the input cached \|/.test(doc([e])), "the report names the cached share", doc([e]).slice(0, 1200));
  t.ok(/\| Embodied carbon, share of operational carbon \| Cached \| 30% \|/.test(doc([e])), "the report names an embodied share of one's own");
  t.ok(/\| Embodied carbon, share of operational carbon \| Default \| 25% \|/.test(doc([run({})])), "and the default one");
  // Version and date stand in every row, also where nothing could be computed.
  const rows = page.parseCSV(page.recordsCSV([run({ name: "A" }), run({ name: "B", tokens_out: 0 })], false));
  t.same(rows.map(r => [r.name, r.gaia_version, r.assessed_on]), [["A", D.version, day], ["B", D.version, day]], "version and date in the CSV");
  // A viewer of Markdown shows a name and does not follow it.
  const text = doc([run({ name: "<img src=x> [click](https://example.org) \x60code\x60" })]);
  t.ok(text.indexOf("&lt;img src=x> \\[click](https://example.org) \\\x60code\\\x60") >= 0, "a name stays a name", text.split("\n").find(l => /img/.test(l)));
  t.same(page.volumeWords(make({ requests: null })), "requests per month not entered", "a blank number of requests in words");
  t.same([page.reviewWords(make({ review: "2020-01-31" })), page.gapsOf([run({ review: "2020-01-31" })]).filter(x => /review/.test(x))], ["The review was due on 2020-01-31.", ["1 review date has passed."]], "a review date that has passed");
  // A meter figure of a model with closed weights keeps its reading, a class estimate keeps its class.
  const meter = { kwh: 12, tokens_out: 20e6, tokens_in: 50e6, boundary: "facility", pue: 1.2 }, mine = make({ name: "Metered", model: page.OWN, own_model: Object.assign({ label: "Unknown model, mid class", source: "Log" }, page.fromMeter(meter), { meter }) });
  t.same(reload([mine])[0].own_model, page.cleanUseCase(mine).own_model, "a metered figure with the name of a class estimate");
  const cls = make({ name: "Class", model: page.OWN, own_model: page.classEstimate("Mid") }); t.same(reload([cls])[0].own_model, cls.own_model, "a class estimate");
});

/* -------------------------------------------------------------- levers */
test("A plan has a joint effect, not a sum", t => {
  const base = make({ facility: page.OWN, own_facility: { pue: 1.2, wue: 1 } }), before = page.evaluate(base), plan = { clean_region: "Norway", output_length: 150, cache: 0.8 }, after = page.evaluate(page.withPlan(base, plan));
  const share = 0.0576 * page.REGION_ROW.Norway.ci / (0.126 * page.REGION_ROW["Global average"].ci);
  t.near(after.result.energy_wh, 0.0576, "150 output tokens and a fifth of 500 input tokens"); t.near(after.result.carbon_kg / before.result.carbon_kg - 1, share - 1, "carbon");
  t.same(page.pct(after.result.carbon_kg / before.result.carbon_kg - 1), "−" + ((1 - share) * 100).toFixed(1) + "%", "in words");
  t.same(page.withPlan(make({ tokens_out: 9000 }), { reasoning_budget: 2000, output_length: 4500 }).tokens_out, 2000, "the tighter of two token limits counts");
  t.same(page.withPlan(make({ tokens_out: 9000 }), { reasoning_budget: 2000, output_length: 1500 }).tokens_out, 1500, "the tighter of two token limits counts, other way round");
  t.same(page.withPlan(base, { meter: true, batch: true }), base, "a measure without a setting changes nothing");
  // A measure never makes the result worse than it is today.
  t.same([page.withPlan(make({ cache: 0.9 }), { cache: 0.5 }).cache, page.withPlan(make({ tokens_out: 100 }), { output_length: 400 }).tokens_out], [0.9, 100], "a target below today's cached share, a cap above today's length");
  ["", null, "abc", true, NaN].forEach(v => ["cache", "output_length", "reasoning_budget", "right_size", "clean_region"].forEach(id => t.same(page.cleanSetting(id, v), null, id + " set to " + say(v))));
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

/* --------------------------------------------------------------- usage */
const imported = (name, per) => { const f = page.readUsage(typeof name === "string" ? fixture(name) : name.text), s = page.summarise(f.rows, f.mapping); return { f, s, uses: s.lines.map(l => page.useFromLine(l, page.matchModel(l.model).model, s.days, per || 300)) }; };
const lineOf = l => [l.model, l.group, l.input, l.cached, l.output, l.requests], useOf = u => [u.name, u.model, u.task, u.tokens_in, u.tokens_out, u.requests, Number(u.cache.toFixed(6))];
test("Provider usage files are read as documented", t => {
  const o = imported("openai-completions.json");
  t.same([o.f.source, o.s.days], ["OpenAI", 2], "OpenAI: two daily buckets");
  t.same(o.s.lines.map(lineOf), [["gpt-5.6-terra", "", 900000, 0, 2700000, 900], ["gpt-4o-mini-2024-07-18", "", 8000000, 5000000, 1600000, 8000]], "OpenAI: cached tokens are part of the input");
  t.same(o.uses.map(useOf), [["gpt-5.6-terra", "GPT-5.6 Terra", "R", 1000, 3000, 13697, 0], ["gpt-4o-mini-2024-07-18", "GPT-4o mini", "S", 1000, 200, 121750, 0.625]], "OpenAI: scaled to a month of 30.4375 days");
  const a = imported("anthropic-usage-report.json");
  t.same([a.f.source, a.s.days], ["Anthropic", 2], "Anthropic usage report");
  t.same(a.s.lines.map(lineOf), [["claude-opus-5", "", 2000000, 1200000, 400000, 0], ["claude-haiku-4-5-20251001", "", 1200000, 0, 90000, 0]], "Anthropic: cache reads and cache writes are added to the input");
  t.same(a.uses.map(useOf), [["claude-opus-5", "Claude Opus 5", "S", 1500, 300, 20292, 0.6], ["claude-haiku-4-5-20251001", "Claude Haiku 4.5", "S", 4000, 300, 4566, 0]], "Anthropic: no request count, so 300 output tokens each");
  const b = imported("anthropic-analytics.json");
  t.same([b.f.source, b.s.days, b.s.skipped.no_output, b.s.lines.map(lineOf)], ["Anthropic", 2, 1, [["claude-sonnet-5", "", 8000000, 5500000, 1600000, 8000]]], "Anthropic analytics");
  t.same(b.uses.map(useOf), [["claude-sonnet-5", "Claude Sonnet 5", "S", 1000, 200, 121750, 0.6875]], "Anthropic analytics, use case");
  // Energy is linear in tokens, so the monthly total does not depend on how the requests are cut.
  const monthly = [100, 300, 4000].map(per => page.evaluate(imported("anthropic-usage-report.json", per).uses[0]).result.energy_month_kwh);
  monthly.forEach(x => t.near(x, monthly[0], "monthly energy without a request count", 2e-3));
});
test("Traces count every model call once", t => {
  const o = imported("otlp-traces.json");
  t.same([o.f.source, o.s.skipped], ["OpenTelemetry", { other_operations: 3, no_output: 1 }], "agent, tool and embedding spans are left out");
  t.same(o.s.lines.map(lineOf), [["gpt-5.6-terra-2026-07-09", "support-bot", 2400, 1800, 700, 2], ["gpt-5.6-luna", "ticket-router", 720, 0, 100, 2]], "one line per service and model");
  t.near(o.s.days, 2, "days", 1e-4); t.same(o.uses.map(u => u.name), ["support-bot (gpt-5.6-terra-2026-07-09)", "ticket-router (gpt-5.6-luna)"], "names");
  const l = imported("otel-spans.jsonl");
  t.same([l.f.source, l.s.days, l.s.skipped.other_operations, l.s.lines.map(lineOf)], ["OpenTelemetry", 11, 1, [["claude-opus-5", "report-writer", 10000, 3000, 4000, 2]]], "one span per line");
});
test("Plain tables are read", t => {
  const s = imported("gateway-semicolons.csv");
  t.same([s.f.source, s.s.days, s.s.lines.map(lineOf)], ["Table", 2, [["gpt-5.6-luna", "", 3000000, 1000000, 400000, 2000], ["mistral-small-4", "", 400000, 0, 80500, 1000]]], "semicolons, decimal commas and grouped thousands");
  const d = imported("gateway-daily.csv");
  t.same([d.s.days, d.uses.map(useOf)], [3, [["gpt-5.6-terra", "GPT-5.6 Terra", "S", 800, 400, 3044, 0]]], "a bare date stands for the whole day");
  const table = (text, what, want) => { const x = imported({ text }).s; t.same([x.days, x.lines.map(lineOf)], want, what); }, luna = [["gpt-5.6-luna", "", 1875000, 0, 250000, 1250]];
  table('month,model,requests,input_tokens,output_tokens\n2026-10,gpt-5.6-luna,"1,250","1,875,000","250,000"\n', "a bare month stands for the whole month", [31, luna]);
  table("month\tmodel\trequests\tprompt tokens\tcompletion tokens\r\n2026-12\tgpt-5.6-luna\t1 250\t1 875 000\t250 000\r\n", "tabs, and December ends in the next year", [31, luna]);
  table("model;requests;input_tokens;output_tokens\ngpt-5.6-luna;1.250;1.875.000;250.000\n", "1.875.000 shows that dots group thousands in this table", [null, luna]);
  table("day;model;requests;input_tokens;output_tokens;cost\n02.11.2026;gpt-5.6-luna;625;937.500;125.000;1,25\n03.11.2026;gpt-5.6-luna;625;937.500;125.000;1,25\n", "02.11. and 03.11. are two days in November", [2, luna]);
  const u = page.readUsage(fixture("unknown-table.csv"));
  t.same([u.source, u.mapping.model, u.mapping.output, u.rows[0].service], ["Table", "", "", "Search, internal"], "columns that nobody can guess stay open");
  const map = Object.assign({}, u.mapping, { model: "name", output: "completion", input: ["prompt"], requests: "count", start: "when", group: "service" }), x = page.summarise(u.rows, map);
  t.same([x.days, x.lines.map(lineOf)], [2, [["Acme LM 7", "Search, internal", 200000, 0, 50000, 500], ["GPT-5.6 Terra", "Drafting", 50000, 0, 25000, 50]]], "a table with columns named by hand");
});
test("Several pages of a report count as one", t => {
  const one = JSON.parse(fixture("openai-completions.json")), two = JSON.parse(JSON.stringify(one));
  two.data.forEach(b => { b.start_time += 172800; b.end_time += 172800; });
  const want = [4, [["gpt-5.6-terra", "", 1800000, 0, 5400000, 1800], ["gpt-4o-mini-2024-07-18", "", 16000000, 10000000, 3200000, 16000]]];
  [["a list of pages", JSON.stringify([one, two])], ["one page per line", JSON.stringify(one) + "\n" + JSON.stringify(two)]].forEach(([what, text]) => { const x = imported({ text }).s; t.same([x.days, x.lines.map(lineOf)], want, what); });
  one.data.forEach(b => { b.result = b.results; delete b.results; });
  t.same(imported({ text: JSON.stringify(one) }).s.lines.length, 2, "the field is called result in the schema and results in the example");
});
test("Model names of providers find their row", t => {
  page.MODELS.forEach(m => t.same(page.matchModel(m.model), { model: m.model, sure: true }, "its own name"));
  const sure = { "gpt-4o-mini-2024-07-18": "GPT-4o mini", "openai/gpt-4o-mini": "GPT-4o mini", "gpt-5.6-terra-2026-07-09": "GPT-5.6 Terra", "o3-2025-04-16": "o3", "claude-opus-5": "Claude Opus 5", "claude-haiku-4-5-20251001": "Claude Haiku 4.5",
    "anthropic.claude-sonnet-4-5-20250929-v1:0": "Claude Sonnet 4.5", "us.anthropic.claude-haiku-4-5-20251001-v1:0": "Claude Haiku 4.5", "claude-3-7-sonnet-latest": "Claude 3.7 Sonnet", "models/gemini-2.5-flash": "Gemini 2.5 Flash",
    "meta-llama/Llama-3.3-70B-Instruct": "Llama 3.3 70B", "deepseek-ai/DeepSeek-R1": "DeepSeek-R1", "qwen3-32b-fp8": "Qwen3 32B" };
  Object.keys(sure).forEach(k => t.same(page.matchModel(k), { model: sure[k], sure: true }, k));
  // A relative of a listed model may be offered, but a person has to agree.
  ["gpt-5-mini", "gpt-4-0613", "o3-mini", "o3-pro", "mistral-large-2411", "claude-opus-4-20250514", "gpt", "whisper-1", "text-embedding-3-small", ""].forEach(k => t.same(page.matchModel(k).sure, false, say(k)));
});

/* --------------------------------------------------------------- lists */
test("The Inventory of the workbook, saved as CSV, is read", t => {
  const want = [make({ name: "Support bot", model: "GPT-5.6 Terra", requests: 24000, region: "Germany", facility: "Hyperscale cloud (typical)" }),
    make({ name: "Drafting", model: "Gemma 4 31B", task: "H", tokens_in: 1500, tokens_out: 812.5, requests: 1200, region: "France", facility: "On-premises (legacy)", cache: 0.25, adder: 0.1, market_ci: 41.5, frugality: [true, false, true], evidence: ["Minutes of 4 March", "", ""] }),
    make({ name: "No requests yet", model: "Claude Opus 5", task: "L", tokens_in: 300, tokens_out: 80, requests: null })];
  ["points", "commas"].forEach(kind => {
    const text = fixture("workbook-inventory-" + kind + ".csv"), f = page.readUsage(text);
    t.same([f.kind, f.notes, f.uses], ["list", [], want], "titles above the headings, an example, empty rows and a breakdown below, with decimal " + kind);
    t.throws(() => page.readUsage(text.split("\n").filter(l => !/^(Support bot|Drafting|No requests yet)/.test(l)).join("\n")), "This table holds only the example row. Write your use cases below it.", "the sheet as it is delivered");
  });
});
test("A list that a person keeps means what its headings say", t => {
  const list = text => page.readUsage(text), one = (head, cells) => list(head + "\n" + cells + "\n"), use = (head, cells) => one(head, cells).uses[0];
  const base = "Use case,Model,Tokens in,Tokens out,", bot = "Bot,GPT-5.6 Terra,500,300,", month = 365.25 / 12;
  [["Monthly requests", 1], ["Requests / month", 1], ["Requests per month", 1], ["Weekly requests", month / 7], ["Requests per day", month], ["Annual requests", 1 / 12], ["Requests (k) per month", 1000]].forEach(([head, by]) =>
    t.near(use(base + head, bot + "1200").requests, 1200 * by, head, 5e-4));
  const full = use("AI use case,Model used,Input tokens,Output tokens,Requests per month,Monthly active users,Start date,Created by", "Bot,gpt-5.6-terra,500,300,1200,420,2026-01-05,Ada");
  t.same([full.name, full.model, full.users, full.owner], ["Bot", "GPT-5.6 Terra", 420, ""], "a start date is not a month of usage, and who created a row does not own the use case");
  // The dates of a column decide together which number is the day.
  [["15.01.2027", "2027-01-15"], ["3/31/2027", "2027-03-31"], ["31/3/2027", "2027-03-31"], ["2027-03-31", "2027-03-31"], ["31 March 2027", "2027-03-31"]].forEach(([typed, day]) => t.same(use(base + "Requests per month,Review date", bot + "10," + typed).review, day, "review date " + typed));
  const lost = one(base + "Requests per month,Review date", bot + "10,2026-99-99"); t.same([lost.uses[0].review, lost.notes], ["", ["1 review date could not be read. Enter it on the Act page."]], "a date that does not exist");
  // One cell that can only be a decimal number settles the others.
  const mixed = list("Use case;Model;Tokens in;Tokens out;Requests per month;Cached share\nA;GPT-5.6 Terra;412.500;300;10;0.35\nB;GPT-5.6 Terra;500;80.25;10;0\n").uses;
  t.same([mixed[0].tokens_in, mixed[0].cache, mixed[1].tokens_out], [412.5, 0.35, 80.25], "412.500 beside 0.35");
  t.same(use("Use case\tModel\tTokens in\tTokens out\tRequests per month\tCached", "Bot\tGPT-5.6 Terra\t1.200\t300\t10.000\t20%"), make({ name: "Bot", model: "GPT-5.6 Terra", tokens_in: 1200, requests: 10000, cache: 0.2 }), "1.200 and 10.000 without such a cell");
  // The empty first heading of a sheet stands above the names.
  t.same(list("\tModel\tTokens in\tTokens out\tRequests per month\nBot\tGPT-5.6 Terra\t500\t300\t10\n").uses.map(u => [u.name, u.requests]), [["Bot", 10]], "a pasted sheet with an empty corner");
  const sums = list(base + "Requests per month\n" + bot + "10\nTotal,,500,300,10\n"); t.same([sums.uses.length, sums.notes], [1, ["The row of totals is left out."]], "a row of totals");
  const plan = one(base + "Requests per month,Measures", bot + "10,cache; output_length; batch"); t.same([plan.uses[0].plan, plan.notes], [{ batch: true }, ["2 measures left out: not a measure of GAIA, or without its setting, as in “cache=0.6”."]], "a measure without its setting is not 100% or one token");
  const factors = one("name,model,task_class,tokens_in,tokens_out,requests_per_month,wh_per_1k_output_tokens,tier,ci_g_per_kwh", "Bot,Our model,Standard,500,300,10,0.4,T1,35");
  t.same([factors.uses[0].own_model.e_out, factors.notes], [0.4, ["Not used: ci_g_per_kwh."]], "an own figure is used where the model is unknown, a grid factor without a region is not");
  const odd = one(base + "Requests per month,Task class,Deployment,Necessity,Right sizing", bot + "10,Huge,Moon base,maybe,yes");
  t.same([odd.uses[0].task, odd.uses[0].deployment, odd.uses[0].frugality], ["S", "api", [null, true, null]], "words that stand for nothing in GAIA");
  t.same(odd.notes, ["1 task class not recognised. The output tokens decide instead.", "1 deployment not recognised. “" + D.deployments[0].name + "” stands in.", "1 answer other than yes or no. The question stays open."], "each of them is named");
  [["Provider API", "api"], ["SaaS", "api"], ["Rented cloud", "cloud"], ["Own hardware", "own"], ["on-prem", "own"], ["Self-hosted", "own"], ["Unknown", "api"], ["not known", "api"]].forEach(([typed, want]) => t.same(use(base + "Requests per month,Deployment", bot + "10," + typed).deployment, want, "deployment " + typed));
  ["[]", "[null]", "{}", "[[]]"].forEach(s => t.throws(() => list(s), "No rows found in this file.", s));
});
/* An object of the language answers to these names although nobody put them there. */
test("A name such as constructor is a name like any other", t => {
  ["constructor", "__proto__", "toString", "valueOf", "hasOwnProperty"].forEach(w => {
    const f = page.readUsage("Use case,Model,Tokens in,Tokens out,Requests per month,Region,Data centre,Task class,Deployment,Necessity\n" + w + "," + w + ",500,300,10," + [w, w, w, w, w].join() + "\n"), u = f.uses[0];
    t.same([u.name, u.model, u.region, u.facility, u.task, u.deployment, u.frugality[0]], [w, w, w, w, "S", "api", null], w + " in every cell of a list");
    t.same([page.evaluate(u).result, page.problemsOf(u).map(p => p.field).sort()], [null, ["facility", "model", "region"]], w + " is in none of our tables");
    // A cell under __proto__ is lost before anybody could name it.
    if (w !== "__proto__") t.same(page.readUsage("Use case,Model,Tokens in,Tokens out,Requests per month," + w + "\nBot,GPT-5.6 Terra,500,300,10,x\n").notes, ["Not used: " + w + "."], w + " as a heading");
    const x = imported({ text: "model,input_tokens,output_tokens,requests," + w + "\n" + w + ",1000,500,2,x\n" });
    t.same([x.s.lines.map(lineOf), page.matchModel(w)], [[[w, "", 1000, 0, 500, 2]], { model: "", sure: false }], w + " as a model in a table of totals");
  });
});

/* ------------------------------------------------------------- summary */
if (checks < 30000) failures.push("Only " + checks + " checks ran. A loop may have been empty.");
failures.forEach(f => console.log("FAIL " + f));
console.log((failures.length ? "FAILED" : "ok") + ": page logic, " + checks.toLocaleString("en-US") + " checks in " + groups + " groups, " + failures.length + " failure lines, " + ((Date.now() - started) / 1000).toFixed(1) + " s");
process.exit(failures.length ? 1 : 0);
