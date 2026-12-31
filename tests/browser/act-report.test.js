/* Act and Report: the plan with its joint effect, and the disclosure. */
"use strict";
const { START, assert, assertValid, check, linkOf, literally, logic, make, sameAmount, says, stored } = require("./lib.js");

const BOT = make({ name: "Support bot", region: "India", requests: 420000, frugality: [true, true, true], evidence: ["Log", "Test", "Limit set"], market_ci: 300 });

check("a plan shows its joint effect, not the sum of the single effects", { hash: linkOf(BOT) }, async tab => {
  const { go, at, text, table, press, page, type, texts } = tab;
  await go("act");
  says(await text("#view-act .result"), /^Your plan Tick the measures you will take\. Their joint effect appears here\./);
  assert.equal(await page.locator(".lever").count(), 10);
  await at("take-clean_region").check(); await at("take-output_length").check(); await at("take-cache").check(); await at("take-meter").isDisabled();
  const plan = { clean_region: "Norway", output_length: 150, cache: 0.8 }, before = logic.evaluate(BOT), after = logic.evaluate(logic.withPlan(BOT, plan));
  assert.deepEqual((await texts("#view-act .result ul li")).map(x => x.split(":")[0]), ["Cleaner grid region", "Shorter output", "Prompt cache"]);
  const rows = await table("#view-act .result .scroll");
  assert.deepEqual(rows[0], ["", "Now", "With the plan", "Change"]);
  [["Energy", "energy_month_kwh"], ["Carbon", "carbon_kg"], ["Water", "water_l"]].forEach(([label, key], i) => {
    assert.equal(rows[i + 1][0], label); sameAmount(rows[i + 1][1], 1000 * before.result[key], label + " now"); sameAmount(rows[i + 1][2], 1000 * after.result[key], label + " with the plan");
    assert.equal(rows[i + 1][3], logic.pct(after.result[key] / before.result[key] - 1));
  });
  // By hand: 150 + 500 × 0.2 / 10 output tokens of work against 300 + 500 / 10, and the two grids.
  const { India, Norway } = logic.REGION_ROW; assert.deepEqual([rows[1][3], rows[2][3]], ["−54.3%", logic.pct(160 / 350 * Norway.ci / India.ci - 1)]);
  await at("period-year").check(); sameAmount((await table("#view-act .result .scroll"))[1][1], 12000 * before.result.energy_month_kwh, "per year");
  // The setting of a measure changes the plan at once.
  await type("set-output_length", "200"); await type("set-cache", "50"); await at("set-clean_region").selectOption("France");
  const other = logic.evaluate(logic.withPlan(BOT, { clean_region: "France", output_length: 200, cache: 0.5 }));
  sameAmount((await table("#view-act .result .scroll"))[2][2], 12000 * other.result.carbon_kg, "after changing the settings");
  assert.equal(await tab.focused(), "set-cache", "the focus stays in the field while the plan is redrawn");
  await type("owner", "Platform team"); await at("review").fill("2027-03-31");
  await press("Add to portfolio with this plan"); assert.equal(await tab.toast(), "“Support bot” is in your portfolio.");
  assert.deepEqual(await tab.rows(), [Object.assign({}, BOT, { plan: { clean_region: "France", output_length: 200, cache: 0.5 }, owner: "Platform team", review: "2027-03-31" })]);
  await at("take-cache").uncheck(); assert.equal(await page.locator("#view-act .result ul li").count(), 2);
});

check("only one measure can swap the model", { hash: linkOf(BOT) }, async tab => {
  const { go, at, toast, page, press, text } = tab;
  await go("act"); await at("take-right_size").check(); await at("take-sparse").check();
  assert.equal(await toast(), "Only one new model fits into a plan. “Smaller model” was taken out."); assert.ok(!await at("take-right_size").isChecked());
  says(await text("#view-act .result .scroll"), /Carbon .* lower/, "a figure of another kind gives a direction only"); says(await text("#view-act .result"), /The size of one of them is not known, so only the direction is shown\./);
  await press("set-sparse"); await page.keyboard.type("Mistral Small 4"); await page.keyboard.press("Enter"); says(await text("#view-act .result ul"), /Mistral Small 4/);
});

/* A model with closed weights and no published figure, for which the page names an open one that is sparse. */
const CLOSED = logic.CURRENT.find(m => { const by = id => logic.leversFor(logic.evaluate(make({ model: m.model }))).find(l => l.id === id); return m.openness === "closed" && m.tier === "T4" && by("sparse").value && !by("sparse").why; }).model;
check("a measure that does not apply says why, and none sells self-hosting as a saving", { hash: linkOf(make({ model: CLOSED })) }, async tab => {
  const { go, page, at, text, copied, press } = tab;
  await go("act");
  const off = await page.locator(".lever.off").evaluateAll(list => list.map(n => [n.querySelector("input").dataset.key, n.querySelector("input").disabled, n.querySelector(".effect").innerText.trim()]));
  assert.deepEqual(off, [["take-reasoning_budget", true, "This use case has no long reasoning output to cap."], ["take-meter", true, "Closed weights: only the provider can meter this model (§4.8)."]]);
  says(await text('.lever:has([data-key="take-sparse"])'), /open weights, so someone has to host it\. An idle or inefficient server can cost more energy than the switch saves\./);
  says(await text('.lever:has([data-key="take-disclosure"])'), /The bounds would narrow from a factor of 3\.\d+ to a factor of 1\.\d+ around the central value\. This counts every factor, as “How sure is this\?” on Estimate does\./);
  says(await text('.lever:has([data-key="take-clean_region"])'), /Your region is not known/);
  says(await copied(() => press("Copy the message")), new RegExp("We use " + literally(CLOSED) + " and "));
  assert.ok(await at("ask").locator("pre").isHidden());
});

check("a use case of the portfolio can be planned and saved", { store: stored([BOT, make({ name: "Other" })]) }, async tab => {
  const { go, at, press, page, toast, value, text } = tab;
  await go("portfolio"); await press("plan-row1"); await page.locator("#view-act").waitFor(); assert.equal(await value("which"), "row1");
  await at("take-cache").check(); assert.ok(await at("Save changes").isEnabled()); await press("Save changes"); assert.equal(await toast(), "Saved “Support bot” in your portfolio.");
  assert.deepEqual((await tab.rows()).map(u => u.plan), [{ cache: 0.8 }, {}]);
  await at("take-output_length").check();
  tab.answers.push(false); await at("which").selectOption("row2"); assert.equal(tab.asked.length, 1); assert.equal(await value("which"), "row1", "the list returns to the row that is still open");
  tab.answers.push(true); await at("which").selectOption("row2"); says(await text(".actfor"), new RegExp(literally(START) + ", 10,000 requests per month"));
});

/* ------------------------------------------------------------- the report */
const SET = [BOT, make({ name: "Research | agent", model: "GPT-6 Astra", task: "R", tokens_in: 12000, tokens_out: 6000, requests: 4000, region: "Sweden", deployment: "cloud", plan: { reasoning_budget: 2000 }, owner: "Lab", review: "2027-02-01" }), make({ name: "Broken", tokens_out: null })];
const PARTS = ["1. Inventory and boundary", "2. Intensity per request", "3. Totals per month", "4. Grade and fit for purpose", "5. Data quality", "6. Commitments", "7. Sources and vintages"];

check("the report has the seven parts of the disclosure, its version and its date", { store: stored(SET) }, async tab => {
  const { go, type, page, text, texts } = tab;
  await go("report");
  await type("meta-title", "AI footprint 2026"); await type("meta-organisation", "Musterwerk GmbH"); await type("meta-period", "Q4 2026"); await type("meta-prepared_by", "Sustainability office"); await type("meta-deviations", "Training is left out.");
  await tab.soon(async () => { assert.equal(await text(".doctitle"), "AI footprint 2026"); says(await text("#report-body .document"), /Training is left out\./); });
  const heads = await texts("#report-body .document h3"); assert.deepEqual(heads.filter(h => /^\d/.test(h)), PARTS);
  const doc = await text("#report-body .document");
  ["Musterwerk GmbH", "Q4 2026", "Sustainability office", "Training is left out.", "GAIA " + logic.D.version, "Research | agent", "Cap reasoning/thinking budgets on bounded tasks: 6,000 → 2,000 output tokens per request", "2027-02-01", "Lab"].forEach(x => assert.ok(doc.includes(x), "the report names " + x));
  says(doc, /“Broken” cannot be computed and is left out of the totals\. Enter 1 to 1 billion output tokens per request\./);
  await tab.reload(); assert.equal(await tab.value("meta-organisation"), "Musterwerk GmbH", "the header survives a reload");
});

check("the report can be saved as Markdown, JSON and CSV with the same content", { store: Object.assign(stored(SET), { "gaia.report.v1": { title: "Footprint", organisation: "Müster & Co" } }) }, async tab => {
  const { go, menu, download, copied, press, text, table } = tab, day = new Date().toISOString().slice(0, 10), rows = SET.map(logic.evaluate);
  await go("report");
  const md = await download(() => menu("report", "Markdown")), json = await download(() => menu("report", "JSON")), csv = await download(() => menu("report", "Download CSV"));
  assert.equal(await copied(() => press("Copy Markdown")), md.text);
  says(md.text, /^# Footprint\n/); PARTS.forEach(p => assert.ok(md.text.includes("\n## " + p + "\n"), p + " in Markdown"));
  assert.ok(md.text.includes("Research \\| agent"), "a pipe in a name does not break the table");
  const tables = md.text.split("\n\n").filter(b => b[0] === "|").map(b => b.trim().split("\n").map(l => l.replace(/\\\|/g, "¦").split("|").slice(1, -1).map(c => c.trim().replace(/¦/g, "|"))));
  assert.deepEqual(tables[0].filter((r, i) => i !== 1), await table("#report-body .document table"), "the first table reads the same on the page");
  tables.forEach(t => assert.ok(t.every(r => r.length === t[0].length), "every row has as many cells as the head"));
  assertValid(json.text);
  const report = JSON.parse(json.text);
  assert.deepEqual([report.format, report.tool.version, report.organisation, report.use_cases.length], ["gaia-report/1", logic.D.version, "Müster & Co", 3]); says(report.assessed_on, new RegExp(day));
  assert.ok(Math.abs(report.totals_per_month.carbon_location_kg.central / (rows[0].result.carbon_kg + rows[1].result.carbon_kg) - 1) < 1e-5);
  assert.deepEqual(report.use_cases.map(u => u.problems ? "problems" : u.judgement.grade), [rows[0].result.grade, rows[1].result.grade, "problems"]);
  const list = logic.parseCSV(csv.text); assert.deepEqual(list.map(r => [r.name, r.fit_flag, r.gaia_version, r.assessed_on]), [["Support bot", "F0", logic.D.version, day], ["Research | agent", "Not assessed", logic.D.version, day], ["Broken", "", logic.D.version, day]]);
  says(await text("#report-body .document"), /Müster & Co/);
  assert.deepEqual([md.name, json.name, csv.name], ["md", "json", "csv"].map(x => "gaia-muster-co-" + day + "." + x));
});

check("an empty portfolio gives a preview of the current estimate and says so", { hash: linkOf(make({ name: "Only one" })) }, async tab => {
  await tab.go("report");
  says(await tab.text("#report-body .callout"), /^Your portfolio is empty, so this preview shows only the current estimate\. Open the portfolio$/);
  says(await tab.text("#report-body .document"), /Only one/);
  assert.equal(await tab.focused(), "h1");
});

check("every table of the report names the row it belongs to", { store: stored(SET) }, async tab => {
  await tab.go("report");
  const wrong = await tab.page.locator("#report-body .document table").evaluateAll(list => list.filter(t => !t.caption || !t.tHead || Array.from(t.tBodies[0].rows).some(r => r.cells[0].tagName !== "TH" || r.cells[0].scope !== "row") || Array.from(t.tHead.rows[0].cells).some(c => c.tagName !== "TH")).map(t => t.innerText.slice(0, 60)));
  assert.deepEqual(wrong, []);
});

check("a setting that makes no sense stays in its field with a message, and the plan keeps the last one", { hash: linkOf(BOT) }, async tab => {
  const { go, at, type, messages, value, text } = tab;
  await go("act"); await at("take-cache").check(); await type("set-cache", "60"); const plan = await text("#view-act .result");
  for (const wrong of ["abc", "", "150"]) { await type("set-cache", wrong); assert.deepEqual(await messages(), [wrong === "abc" ? "“abc” is not a number. Write it like 10,000 or 250k." : "Enter a share between 0 and 100%."], "“" + wrong + "”"); assert.equal(await text("#view-act .result"), plan); }
  await go("report"); await go("act"); assert.equal(await value("set-cache"), "150", "it is still there after a look at another view");
  await type("set-cache", "50"); assert.deepEqual(await messages(), []); await at("take-output_length").check(); await type("set-output_length", "0"); assert.deepEqual(await messages(), ["Enter at least 1 token."]);
});

check("the plan names its period, and a review date that has passed is marked everywhere", { store: stored([Object.assign({}, BOT, { plan: { cache: 0.6 }, owner: "Lab", review: "2026-01-31" })]) }, async tab => {
  const { go, at, press, text } = tab, late = /The review was due on 2026-01-31\./;
  await go("portfolio"); says(await text(".row"), late); await press("plan-row1"); await tab.page.locator("#view-act").waitFor(); says(await text("#view-act .result"), late);
  assert.equal(await text("#view-act .result caption"), "Before and after the plan, per month"); await at("period-year").check(); assert.equal(await text("#view-act .result caption"), "Before and after the plan, per year");
  await go("estimate"); says(await text("#estimate-result .guidance"), late); await go("report"); says(await text("#report-body .document"), /What is missing 1 review date has passed\./);
  await go("act"); await at("review").fill("2099-01-31"); assert.ok(!late.test(await text("#view-act .result")));
});

check("nobody is told to ask a provider about a figure of their own", {}, async tab => {
  const { go, visit, page } = tab, asks = async use => { await visit(linkOf(use)); await page.locator("#view-estimate").waitFor(); await go("act"); return page.locator('#view-act h2:text-is("Ask your provider")').isVisible(); };
  const own = tier => make({ name: tier, model: logic.OWN, own_model: { label: "Ours", e_out: 0.4, lo: 0.3, hi: 0.5, tier, source: "Log" } });
  assert.deepEqual([await asks(make({ name: "Closed" })), await asks(own("T1")), await asks(own("T3")), await asks(make({ name: "Own hardware", model: "Gemma 4 E2B", deployment: "own" }))], [true, false, true, false]);
});
