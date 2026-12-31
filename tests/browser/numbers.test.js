/* The numbers on the page equal the engine, and every view that shows a number
   shows the same one. The expected values come from tests/page_logic.js. */
"use strict";
const { FIRST, assert, assertValid, check, linkOf, logic, make, sameAmount, says, stored } = require("./lib.js");
const { generator } = require("../fixtures/random.js");

const { D } = logic;
const OWN_ALL = make({ name: "Own figures", model: logic.OWN, own_model: { label: "Our model", e_out: 0.42, lo: 0.3, hi: 0.7, tier: "T1", source: "Meter log" }, task: "H", tokens_in: 1234, tokens_out: 890, requests: 89000, deployment: "own",
  facility: logic.OWN, own_facility: { pue: 1.31, wue: 0.7 }, region: logic.OWN, own_region: { label: "Works grid", ci: 87.5, ewif: 1.4 }, cache: 0.25, adder: 0.3, market_ci: 12.5, users: 420, requests_per_outcome: 3.5 });
/* name, use case */
const CASES = [
  ["the default", make({ name: "Default" })],
  ["everything entered by hand", OWN_ALL],
  ["a reasoning model on a clean grid", make({ name: "Research", model: "GPT-6 Astra", task: "R", tokens_in: 12000, tokens_out: 6000, requests: 4000, region: "Sweden", market_ci: 0 })],
  ["an open model on own hardware", make({ name: "Tickets", model: "LFM2.5-2.6B", task: "L", tokens_in: 350, tokens_out: 40, requests: 1800000, region: "Germany", deployment: "own", facility: "On-premises (legacy)", cache: 0.6 })],
  ["a model with a disclosed figure", make({ name: "Chat", model: "ChatGPT (fleet average)", requests: 250000, region: "United States", facility: "Hyperscale (best-in-class)" })],
  ["no requests yet", make({ name: "Planned", requests: 0, market_ci: 100 })],
  ["a chip that needs almost nothing", make({ name: "Chip", model: logic.OWN, own_model: { label: "Chip", e_out: 0.00002, lo: 0.00001, hi: 0.00004, tier: "T1", source: "Log" }, task: "L", tokens_in: 10, tokens_out: 5, requests: 3, region: "Norway" })],
  ["a very small total", make({ name: "Rare", model: "Llama 3.2 1B", task: "L", tokens_in: 1, tokens_out: 1, requests: 1, region: "Norway" })],
  ["a very large total", make({ name: "Everyone", model: "GPT-6 Astra", task: "R", tokens_in: 1e6, tokens_out: 1e5, requests: 1e11, region: "India", facility: "On-premises (legacy)", users: 8e9 })],
];
const next = generator(logic, 77);
for (let i = 1; i <= 6; i++) CASES.push(["random case " + i, Object.assign(next.use({ simple: true }), { name: "Random " + i })]);

/* Per request in Wh, g and mL, per month in the same units. */
const wanted = (e, months) => {
  const r = e.result, three = x => [x, [e.low(x), e.high(x)]], n = 1000 * months;
  return {
    energy: [three(r.energy_wh), three(r.energy_month_kwh * n)], carbon: [three(r.carbon_g_per_request), three(r.carbon_kg * n)], water: [three(r.water_ml_per_request), three(r.water_l * n)],
    market: r.carbon_market_kg === null ? null : [three(r.carbon_market_g_per_request), three(r.carbon_market_kg * n)],
  };
};
/* "1.26 kWh 0.42 to 3.8 kWh" is a value and its bounds. Where the bounds have
   no unit, they are in the unit of the value. */
function sameCell(cell, [value, bounds], what) {
  const m = /^([\d.,]+) (.+?) ([\d.,]+ to [\d.,]+)(?: (.+))?$/.exec(cell);
  assert.ok(m, what + ": a value with bounds: " + cell);
  sameAmount(m[1] + " " + m[2], value, what);
  sameAmount(m[3] + " " + (m[4] || m[2]), bounds, what + ", bounds");
}

for (const [name, use] of CASES) {
  const e = logic.evaluate(use), g = e.config.grading;
  check("Estimate, Compare, Portfolio and Report agree with the engine: " + name, { hash: linkOf(use) }, async tab => {
    const { page, at, go, press, table, text } = tab;
    /* ---- Estimate */
    says(await text("#estimate-result .verdict"), new RegExp("^Grade " + e.result.grade + " .*Energy grade " + e.result.grade + " " + g.name.replace("/", "\\/") + " class, "
      + (e.grade_low === e.grade_high ? "at both bounds" : "between " + e.grade_low + " and " + e.grade_high + " within the bounds") + "\\. " + e.config.model.tier + " " + logic.TIER_NAME[e.config.model.tier] + (e.config.model.anchored ? ", class placeholder$" : "$")));
    says(await text("#estimate-result .guidance"), new RegExp("^" + (e.guidance + ". " + (logic.reviewWords(use) || (e.flag === "F0" && "AB".includes(e.result.grade) ? "Set a review date" : ""))).trim().replace(/[.?]/g, "\\$&") + "$"));
    for (const [period, months] of [["month", 1], ["year", 12]]) {
      await at("period-" + period).check();
      const rows = await table("#estimate-result .figures"), want = wanted(e, months), list = [["Energy", want.energy], ["Carbon location-based", want.carbon]].concat(want.market ? [["Carbon market-based", want.market]] : [], [["Water on and off site", want.water]]);
      assert.deepEqual(rows[0].slice(1), ["Per request", "Per " + period]);
      assert.deepEqual(rows.slice(1).map(r => r[0]), list.map(x => x[0]));
      list.forEach(([label, [one, all]], i) => { sameCell(rows[i + 1][1], one, label + " per request"); sameCell(rows[i + 1][2], all, label + " per " + period); });
    }
    /* ---- Compare: the first column is the estimate */
    await go("compare"); await press("tip-copy"); await page.locator(".matrix").waitFor();
    const matrix = await table(".matrix"), from = label => matrix.findIndex(r => r[0] === label), want = wanted(e, 12);
    assert.equal(matrix[from("Total per year")][0], "Total per year", "the period follows the switch of the other view");
    [["Energy", want.energy], ["Carbon location-based", want.carbon], ["Water", want.water]].forEach(([label, [one, all]]) => {
      const at1 = from("Result per request") + 1, at2 = from("Total per year"), row = (start, l) => matrix.slice(start).find(r => r[0] === l);
      for (const col of [1, 2]) { sameCell(row(at1, label)[col], one, label + " per request in Compare"); sameCell(row(at2, label)[col], all, label + " per year in Compare"); }
    });
    says(matrix[from("Energy grade")][1], new RegExp("^Grade " + e.result.grade + " "));
    /* ---- Portfolio */
    await go("estimate"); await press("Add to portfolio"); await go("portfolio"); await at("period-month").check();
    const month = wanted(e, 1), tiles = await tab.texts("#portfolio-body .tile"), facts = await tab.texts("#portfolio-body .row .fact"), label = ["Energy per month", "Carbon, location-based", "Water"];
    [month.energy, month.carbon, month.water].forEach(([, all], i) => {
      sameCell(tiles[i].slice(label[i].length).replace(/ Market-based: .*$/, "").trim(), all, "tile " + label[i]);
      sameCell(facts[i].replace(/^(Energy|Carbon|Water) /, ""), all, "row " + label[i]);
    });
    if (month.market) sameAmount(/Market-based: (.*)$/.exec(tiles[1])[1], month.market[1][0], "market-based carbon in the portfolio");
    /* ---- Report */
    await go("report");
    const tables = await page.locator("#report-body .document table").evaluateAll(list => list.map(t => Array.from(t.rows, r => Array.from(r.cells, c => c.innerText.replace(/\s+/g, " ").trim()))));
    const one = tables.find(t => /^Energy, /.test(t[0][1])), all = tables.find(t => t[0].join() === "Quantity,Low,Central,High,Unit,Central per year");
    [["Energy", month.energy], ["Location-based carbon", month.carbon], ["Water", month.water]].forEach(([label, [value]]) => {
      const i = one[0].findIndex(h => h.startsWith(label + ", ")), unit = one[0][i].split(", ")[1], m = /^(.*) \((.*)\)$/.exec(one[1][i]);
      sameAmount(m[1] + " " + unit, value[0], label + " per request in the report"); sameAmount(m[2] + " " + unit, value[1], label + " per request in the report, bounds", 3);
    });
    [["Energy", month.energy], ["Operational carbon, location-based", month.carbon], ["Water", month.water]].concat(month.market ? [["Operational carbon, market-based", month.market]] : []).forEach(([label, [, value]]) => {
      const row = all.find(r => r[0] === label);
      sameAmount(row[2] + " " + row[4], value[0], label + " per month in the report"); sameAmount(row[1] + " to " + row[3] + " " + row[4], value[1], label + " per month in the report, bounds", 3);
      sameAmount(row[5], 12 * value[0], label + " per year in the report");
    });
  });
}

/* The sentences and tables under the result, for a case that fills all of them. */
check("the detail under an estimate adds up", { hash: linkOf(OWN_ALL) }, async ({ page, at, table, text, texts }) => {
  const e = logic.evaluate(OWN_ALL), r = e.result, c = e.config;
  await at("period-month").check();
  const units = await table("#estimate-more .scroll[aria-label='Results per functional unit']"), per = { "1 request": 1, "1 million output tokens": 1e6 / 890, "1 user for a month": 89000 / 420, "1 finished outcome": 3.5, "1 month": 89000, "1 year": 1068000 };
  assert.deepEqual(units[0], ["Unit", "Energy", "Carbon", "Market-based", "Water", "SCI score"]);
  assert.deepEqual(units.slice(1).map(row => row[0]), Object.keys(per));
  units.slice(1).forEach(row => [r.energy_wh, r.carbon_g_per_request, r.carbon_market_g_per_request, r.water_ml_per_request, r.sci_g_per_request].forEach((x, i) => sameAmount(row[i + 1], x * per[row[0]], row[0] + ", " + units[0][i + 1])));
  // Each part and its share, against the equations of §4.
  const parts = await texts("#estimate-more .parts"), out = 0.42 * 890, input = 0.42 * 1234 * 0.75 / 10, kwh = 89000 / 1e6;
  const shown = (block, label, value, unit, share) => { const m = new RegExp(label.replace(/[()]/g, "\\$&") + " ([\\d.,]+) (\\S+(?: CO₂e)?) \\(([\\d.]+)%\\)").exec(block); assert.ok(m, label + " in " + block); sameAmount(m[1] + " " + m[2], value * unit, label); assert.ok(Math.abs(m[3] - 100 * share) <= 0.6, label + " is " + m[3] + "%"); };
  const it = out + input, all = it * 1.31;
  [["Writing the output", out], ["Reading the input", input], ["Data centre overhead", all - it]].forEach(([label, x]) => shown(parts[0], label, x * kwh, 1000, x / all));
  [["Electricity", 1], ["Making the hardware (embodied)", 0.3]].forEach(([label, x]) => shown(parts[1], label, r.carbon_kg * x, 1000, x / 1.3));
  [["Cooling, at the data centre", r.water_on_site_l], ["Power stations", r.water_off_site_l]].forEach(([label, x]) => shown(parts[2], label, x, 1000, x / r.water_l));
  // The bounds of all factors are never narrower than the bounds of the model alone.
  const sure = await table("#estimate-more .scroll[aria-label='Bounds per request']"), numbers = s => s.split(" to ").map(x => Number(x.replace(/,/g, "")));
  sure.slice(1).forEach(row => { const [lo, hi] = numbers(row[2]), [low, high] = numbers(row[3]); assert.ok(low <= lo && high >= hi && low <= Number(row[1]) && Number(row[1]) <= high, row.join(" | ")); });
  const odds = logic.engine.gradeOdds(logic.engine.uncertainty("energy", c), c.grading);
  assert.ok(Math.abs(Object.values(odds).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  says(await text("#estimate-more .odds + p"), new RegExp(Object.keys(odds).filter(k => odds[k] >= 0.005).map(k => k + " " + logic.chance(odds[k])).join(", ") + "\\."));
  // Every factor with its value and its source.
  const sources = await table("#estimate-more .sources"), row = label => sources.find(x => x[0] === label);
  assert.deepEqual(row("Model energy").slice(1), ["0.42 Wh per 1,000 output tokens", "0.3 to 0.7", "T1 Measured", "Meter log"]);
  assert.deepEqual(row("Data centre overhead (PUE)").slice(1, 4), ["1.31", "–", "Your value"]); assert.deepEqual(row("Grid carbon").slice(1, 4), ["87.5 g CO₂e/kWh", "–", "Your value"]);
  assert.equal(row("Market-based carbon factor")[1], "12.5 g CO₂e/kWh"); assert.equal(row("Embodied share")[1], "30%");
});

check("the estimate that 2.3.0 opened with shows these numbers", { hash: linkOf(make(FIRST)) }, async ({ text, table, texts }) => {
  assert.deepEqual((await table("#estimate-result .figures")).slice(1), [["Energy", "0.126 Wh 0.042 to 0.38 Wh", "1.26 kWh 0.42 to 3.8 kWh"], ["Carbon location-based", "59.6 mg CO₂e 20 to 180 mg CO₂e", "0.596 kg CO₂e 0.2 to 1.8 kg CO₂e"], ["Water on and off site", "0.357 mL 0.12 to 1.1 mL", "3.57 L 1.2 to 11 L"]]);
  says(await text("#estimate-result"), /^Grade A Energy grade A Standard class, between A and B within the bounds\. T4 Modelled /);
  assert.deepEqual(await texts("#estimate-more .parts-head b"), ["1.26 kWh", "0.745 kg CO₂e", "3.57 L"]);
  assert.deepEqual((await table("#estimate-more .scroll[aria-label='Results per functional unit']")).slice(1), [["1 request", "0.126 Wh", "59.6 mg CO₂e", "0.357 mL", "74.5 mg CO₂e"], ["1 million output tokens", "420 Wh", "199 g CO₂e", "1.19 L", "248 g CO₂e"],
    ["1 month", "1.26 kWh", "0.596 kg CO₂e", "3.57 L", "0.745 kg CO₂e"], ["1 year", "15.1 kWh", "7.15 kg CO₂e", "42.8 L", "8.94 kg CO₂e"]], "a month has the units of the card above");
  assert.equal(await text("#estimate-more .odds + p"), "A 90%, B 10%.");
});

check("an unknown region shows the same request on the cleanest and on the dirtiest grid", {}, async ({ text, inputs }) => {
  const said = /The region is not known\. The same request emits (.+) in (.+) and (.+) in (.+)\.$/.exec(await text("#estimate-result .figures"));
  const wh = logic.evaluate(await inputs()).result.energy_wh, ci = D.regions.filter(r => r.region !== D.defaults.region).map(r => r.ci);
  [[1, Math.min(...ci)], [3, Math.max(...ci)]].forEach(([i, want]) => { assert.equal(logic.REGION_ROW[said[i + 1]].ci, want); sameAmount(said[i], wh * want / 1000, said[i + 1]); });
});

check("the grade does not depend on the number of requests", { hash: linkOf(make(Object.assign({}, FIRST, { requests: 0 }))) }, async ({ type, text, table, messages, go }) => {
  says(await text("#estimate-result"), /Energy grade A/);
  assert.deepEqual((await table("#estimate-result .figures")).slice(1).map(r => r[2]), ["0 kWh 0 to 0 kWh", "0 kg CO₂e 0 to 0 kg CO₂e", "0 L 0 to 0 L"]);
  for (const typed of ["-5", ""]) {
    await type("requests", typed);
    assert.deepEqual(await messages(), ["Enter the requests per month, from 0 to 1 trillion."]);
    says(await text("#estimate-result"), /Energy grade A/, "with " + (typed || "no") + " requests only the totals are missing");
    says((await table("#estimate-result .figures"))[1][1], /^0\.126 Wh/);
  }
});

const MIX = CASES.map(x => x[1]).filter(u => u.requests < 1e9);
check("the totals of a portfolio are the sum of its rows, in every view and every export", { store: stored(MIX) }, async tab => {
  const { at, go, menu, download, page, texts } = tab, all = MIX.map(logic.evaluate), sum = (key, f) => all.reduce((s, e) => s + f(e, e.result[key]), 0);
  await go("portfolio");
  const [energy, carbon, water] = await texts("#portfolio-body .tile"), total = key => [sum(key, (e, x) => x * 1000), [sum(key, (e, x) => e.low(x) * 1000), sum(key, (e, x) => e.high(x) * 1000)]];
  sameCell(energy.replace("Energy per month ", ""), total("energy_month_kwh"), "energy"); sameCell(carbon.replace("Carbon, location-based ", ""), total("carbon_kg"), "carbon"); sameCell(water.replace("Water ", ""), total("water_l"), "water");
  const grades = {}; all.forEach(e => { grades[e.result.grade] = (grades[e.result.grade] || 0) + 1; });
  says((await texts("#portfolio-body .tile"))[3], new RegExp("^Grades " + "ABCDE".split("").filter(g => grades[g]).map(g => "Grade " + g + " " + grades[g]).join(" ")));
  const file = await download(() => menu("all", "Download JSON")), report = JSON.parse(file.text);
  assertValid(file.text);
  [["energy_kwh", "energy_month_kwh"], ["carbon_location_kg", "carbon_kg"], ["water_l", "water_l"], ["embodied_kg", "embodied_kg"]].forEach(([key, from]) => assert.ok(Math.abs(report.totals_per_month[key].central / sum(from, (e, x) => x) - 1) < 1e-5, key + " in the JSON export"));
  report.use_cases.forEach((u, i) => { assert.equal(u.name, MIX[i].name); assert.ok(Math.abs(u.results.energy_wh_per_request.central / all[i].result.energy_wh - 1) < 1e-5); assert.equal(u.judgement.grade, all[i].result.grade); });
  const csv = await download(() => menu("all", "Download CSV")), rows = logic.parseCSV(csv.text), cell = (i, name) => rows[i][name];
  MIX.forEach((u, i) => { assert.equal(cell(i, "name"), u.name); assert.equal(cell(i, "grade"), all[i].result.grade); assert.ok(Math.abs(cell(i, "carbon_location_kg_per_month_central") / all[i].result.carbon_kg - 1) < 1e-5 || all[i].result.carbon_kg === 0, u.name + " in the CSV export"); });
  await go("report");
  const totals = await page.locator("#report-body .document table").evaluateAll(list => list.map(t => Array.from(t.rows, r => Array.from(r.cells, c => c.innerText.trim())))).then(list => list.find(t => t[0][0] === "Quantity"));
  sameAmount(totals[1][2] + " " + totals[1][4], sum("energy_month_kwh", (e, x) => x * 1000), "energy in the report");
  assert.ok(await at("Print or save as PDF").isVisible());
});

check("extreme inputs give readable numbers and no exponent", {}, async ({ page, visit, text }) => {
  for (const u of [{ tokens_in: 1e9, tokens_out: 1e9, requests: 1e12, model: "GPT-6 Astra", region: "India" }, { tokens_in: 0, tokens_out: 1, requests: 1, model: "Llama 3.2 1B", region: "Norway" }, { region: logic.OWN, own_region: { label: "Sun", ci: 0, ewif: 0 }, facility: logic.OWN, own_facility: { pue: 1, wue: 0 } }]) {
    await visit(linkOf(make(u)));
    await page.waitForFunction(x => new URLSearchParams(location.hash.slice(10)).get("ti") === String(x), u.tokens_in === undefined ? 500 : u.tokens_in);
    for (const view of ["estimate", "compare", "act", "report"]) {
      await page.locator('[data-view="' + view + '"]').click(); await page.locator("#view-" + view).waitFor();
      const words = await text("#view-" + view);
      assert.ok(!/NaN|Infinity|undefined|null|\[object|\de[+-]?\d/.test(words.replace("1.4e12 FLOPs", "")), view + " of " + JSON.stringify(u) + ": " + (/.{30}(NaN|Infinity|undefined|null|\[object|\de[+-]?\d).{0,30}/.exec(words) || [""])[0]);
    }
  }
});

check("a use case without a number of requests says so in words", { hash: linkOf(make({ name: "Planned", requests: null })) }, async ({ text, page, go, press }) => {
  assert.equal(await page.locator("h2", { hasText: "In everyday terms" }).count(), 0, "no list without an entry");
  assert.ok((await page.locator(".onpaper").first().textContent()).includes("requests per month not entered")); says(await text("#estimate-result"), /There are no totals yet\. Enter the requests per month, from 0 to 1 trillion\./);
  await go("act"); says(await text("#view-act .result"), /Enter the requests per month first\./);
});

check("everyday terms leave out what is too small to say, and count in whole words", {}, async ({ visit, page, texts, settled }) => {
  for (const requests of [1, 40, 1000, 1e6, 1e11]) {
    await visit(linkOf(make({ requests }))); await page.waitForFunction(q => document.querySelector('[data-key="requests"]').value.replace(/,/g, "") === q, String(requests)); await settled();
    const said = await texts(".everyday li"); said.forEach(t => assert.ok(!/^(0 |–)|NaN|\b1 hours\b|undefined/.test(t), requests + " requests: " + t));
    if (requests >= 1000) assert.ok(said.length >= 4, said.join(" | ")); assert.equal(await page.locator("h2", { hasText: "In everyday terms" }).count(), said.length ? 1 : 0);
  }
});
