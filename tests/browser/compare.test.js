/* Compare: the estimate against up to four alternatives. */
"use strict";
const { BIG, SMALLER, assert, blank, check, linkOf, literally, logic, make, sameAmount, says } = require("./lib.js");

const BASE = make({ name: "FAQ bot", model: BIG, region: "India", frugality: [true, true, null], evidence: ["Usage log", "", ""], owner: "Support", review: "2027-02-01", plan: { cache: 0.5 } });
const optionIds = tab => tab.page.locator('.matrix [data-key^="model-"]').evaluateAll(list => list.map(n => n.dataset.key.slice(6)));
/* The table as { row label: [cells] }, one object per band. */
async function matrix(tab) {
  const bands = {}; let band = "head";
  (await tab.table(".matrix")).forEach(r => { if (r.length === 1) band = r[0]; else (bands[band] = bands[band] || {})[r[0]] = r.slice(1); });
  return bands;
}

check("four alternatives stand side by side, each with its own numbers", { hash: linkOf(BASE) }, async tab => {
  const { go, press, at, page, text } = tab;
  await go("compare");
  const chips = await tab.texts("#compare-body .chip");
  says(chips[0], /^Cleaner grid region India .*→ Norway/); assert.equal(chips[1], "Smaller model " + BIG + " → " + SMALLER); assert.deepEqual(chips.slice(-2), ["Another model Choose from the list", "A copy Change it yourself"]);
  await press("tip-clean_region"); await press("tip-right_size");
  await press("tip-model"); await page.keyboard.type("Gemma 4 E2B"); await page.keyboard.press("Enter");
  await press("tip-copy");
  assert.equal(await text("#compare-adder"), "Add an alternative Four alternatives fit side by side. Remove one to add another.");
  const ids = await optionIds(tab); assert.equal(ids.length, 4);
  await at("tokens_out-" + ids[3]).fill("600"); await at("requests-" + ids[3]).fill("20,000"); await at("cache-" + ids[3]).fill("40");
  const uses = [BASE, Object.assign({}, BASE, { region: "Norway" }), Object.assign({}, BASE, { model: SMALLER }), Object.assign({}, BASE, { model: "Gemma 4 E2B" }), Object.assign({}, BASE, { tokens_out: 600, requests: 20000, cache: 0.4 })];
  const all = uses.map(logic.evaluate), m = await matrix(tab), value = cell => cell.replace(/ [\d.,]+ to [\d.,]+$/, "");
  assert.deepEqual(m["What you change"].Region.map(x => x.split(/[ (]/)[0]).slice(0, 1), ["India"]);
  assert.deepEqual(m["Result per request"]["Energy grade"].map(x => x.slice(0, 7)), all.map(e => "Grade " + e.result.grade));
  [["Energy", "energy_wh", 1], ["Carbon location-based", "carbon_g_per_request", 1], ["Water", "water_ml_per_request", 1]].forEach(([label, key]) => m["Result per request"][label].forEach((cell, i) => sameAmount(value(cell), all[i].result[key], label + ", column " + i)));
  [["Energy", "energy_month_kwh"], ["Carbon location-based", "carbon_kg"], ["Water", "water_l"]].forEach(([label, key]) => m["Total per month"][label].forEach((cell, i) => sameAmount(value(cell), 1000 * all[i].result[key], label + " per month, column " + i)));
  const change = m["Against your estimate, per request"];
  // Norway against India: only the grid counts. The smaller model against the larger one: only their figures do.
  const { India, Norway } = logic.REGION_ROW, less = logic.pct(logic.MODEL_ROW[SMALLER].e_out / logic.MODEL_ROW[BIG].e_out - 1);
  assert.deepEqual([change.Energy[1], change.Carbon[1], change.Energy[2], change.Carbon[2]].map(x => x.trim()), ["no change", logic.pct(Norway.ci / India.ci - 1), less, less]);
  assert.deepEqual([change.Energy[3], change.Carbon[3], change["Chance of lower carbon preview of version 3.0"][3]], ["lower", "lower", "not comparable"], "figures of a different kind give a direction only");
  assert.equal(change.Energy[4].trim(), logic.pct(all[4].result.energy_wh / all[0].result.energy_wh - 1), "0.4 cached, 600 tokens out");
  const notes = await tab.texts("#compare-notes .callout");
  assert.ok(notes.some(n => /^Option 4: The number of requests differs\. The totals compare different amounts of work\.$/.test(n)), notes.join(" / "));
  assert.ok(notes.some(n => /^Option 3: /.test(n)), "why option 3 has no percentage");
  assert.equal(await page.locator(".matrix td.changed").count(), 6, "every changed input is marked");
  // The chart says the same as the table.
  for (const [metric, label] of [["energy", "Energy"], ["carbon", "Carbon location-based"], ["water", "Water"]]) {
    await at("metric-" + metric).check();
    const shown = await tab.texts("#compare-chart .irow:not(.foot) .v b"), unit = (await text("#compare-chart figcaption")).split(", ")[1];
    assert.equal(shown.length, 5); shown.forEach((n, i) => sameAmount(n + " " + unit, all[i].result[{ energy: "energy_wh", carbon: "carbon_g_per_request", water: "water_ml_per_request" }[metric]], label + " in the chart, line " + i));
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "five columns scroll inside their box");
});

check("options can be removed, brought back and used as the estimate", { hash: linkOf(BASE) }, async tab => {
  const { go, press, at, toast, undo, text, value, inputs, page } = tab;
  await go("compare"); await press("tip-right_size"); await press("tip-copy");
  let ids = await optionIds(tab);
  await at("region-" + ids[1]).selectOption("Sweden");
  await press("remove-" + ids[0]); assert.equal(await toast(), "Option 1 removed."); assert.deepEqual(await optionIds(tab), [ids[1]]);
  await undo(); assert.deepEqual(await optionIds(tab), ids);
  await tab.reload(); assert.deepEqual(await optionIds(tab), ids, "the comparison survives a reload"); assert.equal(await value("region-" + ids[1]), "Sweden");
  await press("use-" + ids[1]); assert.equal(await toast(), "Option 2 is now your estimate.");
  await go("estimate"); assert.deepEqual(await inputs(), Object.assign({}, BASE, { region: "Sweden" }), "the name, the answers, the evidence, the plan, the owner and the review stay");
  await go("compare"); await press("remove-" + ids[0]); await press("remove-" + ids[1]);
  says(await text("#compare-body"), /^Choose an alternative to begin/);
});

check("Undo brings an option back into the list as it is by then", { hash: "#compare", store: { "gaia.compare.v1": [55, 77].map((requests, i) => ({ id: "x" + i, use: make({ requests }) })) } }, async one => {
  const two = await one.another(), requests = async tab => (await tab.stored("gaia.compare.v1")).map(o => o.use.requests);
  await one.press("remove-x0"); assert.equal(await one.toast(), "Option 1 removed."); await one.go("models");
  await two.soon(async () => assert.deepEqual(await optionIds(two), ["x1"])); await two.type("requests-x1", "99"); await two.press("tip-copy"); assert.deepEqual(await requests(two), [99, 10000]);
  await one.undo(); assert.deepEqual(await requests(one), [55, 99, 10000], "with what the other tab has changed since");
  await one.go("compare"); await one.press("remove-x1"); await two.soon(async () => assert.equal((await optionIds(two)).length, 2)); await two.press("tip-copy"); await two.press("tip-copy");
  await one.undo(); assert.deepEqual([await one.toast(), (await requests(one)).length], ["There is no room for a fifth alternative.", 4]);
});

check("the page keeps its place when an option comes or goes", { hash: "#compare", store: { "gaia.compare.v1": [1, 2].map(i => ({ id: "x" + i, use: make({ requests: i }) })) } }, async tab => {
  const { page, at, settled } = tab, down = () => page.evaluate(() => scrollY), top = key => at(key).evaluate(n => n.getBoundingClientRect().top);
  // The mouse goes to the button. The tool must not move the page for it.
  const click = async (key, y) => {
    await at(key).evaluate((n, y) => { n.scrollIntoView({ inline: "center", behavior: "instant" }); scrollTo({ top: scrollY + n.getBoundingClientRect().top - y, behavior: "instant" }); }, y); await settled();
    const r = await at(key).boundingBox(), was = await down(); await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2); await settled(); return was;
  };
  for (const [width, height] of [[1366, 768], [390, 844]]) {
    await page.setViewportSize({ width, height }); await settled(); const place = width + " px: ";
    const first = await click("remove-x1", 300), head = await top("remove-x2"); assert.ok(Math.abs(await down() - first) <= 2, place + "Remove moved the page from " + first + " to " + await down());
    assert.ok(head > 80 && head < 400, place + "the head of the table was at 300 and is at " + head);
    await tab.undo(); await settled(); const was = await click("tip-copy", 400), now = await down(); assert.equal((await optionIds(tab)).length, 3);
    assert.ok(now >= was - 2 && now < was + 400, place + "A copy moved the page from " + was + " to " + now); await click("remove-" + (await optionIds(tab))[2], 300);
  }
});

check("the focus stays in the table while a person works with the keyboard", {}, async tab => {
  const { go, press, at, focused, page } = tab;
  await go("compare"); await press("tip-copy"); const [id] = await optionIds(tab);
  await at("region-" + id).focus(); await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown");
  assert.equal(await focused(), "region-" + id); assert.notEqual(await tab.value("region-" + id), "Global average");
  await at("tokens_out-" + id).focus(); await page.keyboard.press("ControlOrMeta+a"); await page.keyboard.type("1250");
  assert.deepEqual([await focused(), await tab.value("tokens_out-" + id)], ["tokens_out-" + id, "1250"], "no digit is lost while the results are redrawn");
  await page.keyboard.press("Tab"); assert.equal(await focused(), "cache-" + id);
});

check("an option with a mistake says so and leaves the others alone", {}, async tab => {
  const { go, press, at, messages } = tab;
  await go("compare"); await press("tip-copy"); await press("tip-copy"); const ids = await optionIds(tab);
  await at("tokens_out-" + ids[0]).fill("0");
  assert.deepEqual(await messages(), ["Enter 1 to 1 billion output tokens per request."]);
  const m = await matrix(tab); assert.deepEqual([m["Result per request"]["Energy grade"][1], m["Result per request"].Energy[1]], ["Check the marked entries above", "–"]); says(m["Result per request"]["Energy grade"][2], /^Grade A/);
  assert.equal(await tab.page.locator("#compare-chart .irow:not(.foot)").count(), 2, "the chart leaves it out");
});

check("a class that differs and an unknown region are named under the table", {}, async tab => {
  const { go, press, at, page } = tab;
  await go("compare"); await press("tip-copy"); const [id] = await optionIds(tab);
  await at("region-" + id).selectOption("Norway");
  assert.deepEqual(await tab.texts("#compare-notes .callout"), ["Option 1: One of the two regions is not known, so the size of the change in carbon and water is not known either."]);
  assert.deepEqual((await matrix(tab))["Against your estimate, per request"].Carbon[1], "lower");
  await go("estimate"); await at("task-H").check(); await go("compare");
  assert.ok((await tab.texts("#compare-notes .callout")).some(n => /The task class is Standard, not Heavy, so the grades use different bands\./.test(n)));
  assert.ok(await page.locator(".matrix").isVisible());
});

check("a model that always reasons is named as a difference in the comparison", {}, async tab => {
  const { go, press, page } = tab;
  await go("compare"); await press("tip-model"); await page.keyboard.type("GPT-6 Astra"); await page.keyboard.press("Enter");
  assert.ok((await tab.texts("#compare-notes .callout")).some(n => /^Option 1: This model always reasons, and hidden reasoning tokens use energy too\./.test(n)));
});

check("the comparison can be copied as a table", { hash: linkOf(BASE) }, async tab => {
  const { go, press, copied } = tab;
  await go("compare"); await press("tip-right_size");
  const lines = (await copied(() => press("Copy as table"))).trim().split("\n"), rows = lines.filter(l => l[0] === "|").map(l => l.split("|").slice(1, -1).map(c => c.trim())), row = name => rows.find(r => r[0] === name);
  assert.deepEqual(rows[0], ["GAIA " + logic.D.version, "Your estimate", "Option 1"]); assert.ok(rows.every(r => r.length === 3));
  assert.deepEqual(row("Model"), ["Model", BIG, SMALLER]);
  const cell = row("Energy per request")[2], less = logic.evaluate(Object.assign({}, BASE, { model: SMALLER })).result.energy_wh;
  says(cell, /^\S+ Wh \([\d.]+ to [\d.]+ Wh\)$/); sameAmount(cell.replace(/ \(.*$/, ""), less, "energy of option 1");
  // What the page shows below the table belongs to the numbers in it.
  says(row("Evidence")[1], /^T4 Modelled, placeholder$/);
  assert.deepEqual(row("Energy against your estimate"), ["Energy against your estimate", "–", logic.pct(less / logic.evaluate(BASE).result.energy_wh - 1)]);
  const seen = await tab.table(".matrix"), shown = seen.find(r => /^Chance of lower carbon/.test(r[0])); assert.equal(row("Chance of lower carbon (preview of version 3.0)")[2], shown[2]);
  says(row("Carbon per month, location-based")[2], /^\S+ k?g CO₂e \(.* to .*\)$/); assert.equal(rows.filter(r => /^Carbon /.test(r[0]) && /, location-based$/.test(r[0])).length, 3, "every carbon figure names its method");
  const notes = lines.filter(l => l[0] === "-"); assert.deepEqual(notes.map(l => l.slice(2)), await tab.texts("#compare-notes .callout"));
  says(notes[0], /^- Option 1: Both figures are class placeholders\. This is the gap between two placeholders, /);
});

check("an own figure with the name of a table row is another model", { hash: linkOf(make({ model: "GPT-5.6 Terra", frugality: [true, true, true] })) }, async tab => {
  const own = make({ model: logic.OWN, own_model: { label: "GPT-5.6 Terra", e_out: 0.1, lo: 0.09, hi: 0.12, tier: "T1", source: "Log" }, frugality: [true, true, true] });
  await tab.page.evaluate(use => localStorage.setItem("gaia.compare.v1", JSON.stringify([{ id: "x1", use }])), own); await tab.reload(); await tab.go("compare");
  const m = await matrix(tab); assert.deepEqual(m["Result per request"]["Fit for purpose"].slice(0, 2), ["F0", "Not assessed"], "the answer about the size belongs to the other model");
  assert.ok((await tab.texts("#compare-notes .callout")).some(n => /^Option 1: .*evidence/.test(n)), "the two figures rest on different evidence");
});

check("the chart gives all options in one unit", {}, async tab => {
  const { go, press, at, texts } = tab;
  await go("compare"); await press("tip-copy"); const [id] = await optionIds(tab); await at("tokens_out-" + id).fill("200000"); await at("tokens_in-" + id).fill("0");
  const unit = /^Energy per request, (\S+), logarithmic axis\./.exec((await texts("#compare-chart figcaption"))[0])[1], rows = (await texts("#compare-chart .irow:not(.foot) .v")).map(t => /^([\d.,]+) ([\d.,]+) to ([\d.,]+)$/.exec(t).slice(1).map(x => Number(x.replace(/,/g, "")) * { mWh: 1e-3, Wh: 1 }[unit]));
  [blank(), blank({ tokens_out: 200000, tokens_in: 0 })].map(logic.evaluate).forEach((e, i) => assert.ok(Math.abs(rows[i][0] / e.result.energy_wh - 1) < 0.006, "row " + i + ": " + rows[i] + " " + unit));
});
