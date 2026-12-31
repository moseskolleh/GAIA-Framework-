/* The form of the Estimate view and the sheets that choose a model. */
"use strict";
const { ADDRESS, BIG, FIRST, SMALLER, START, WORLD, assert, blank, check, linkOf, literally, logic, make, sameAmount, says } = require("./lib.js");

const { D } = logic, ALWAYS = logic.CURRENT.filter(m => m.reasoning === "always").map(m => m.model);

/* Choose a model the way a person does: open the list, search, press the row. */
async function choose(tab, name) {
  await tab.press("model");
  const sheet = tab.page.getByRole("dialog", { name: "Choose a model" });
  if (logic.MODEL_ROW[name]) await sheet.getByRole("searchbox").fill(name);
  await sheet.locator(".prow").filter({ has: tab.page.locator("b", { hasText: new RegExp("^" + literally(name) + "$") }) }).first().click();
  await sheet.waitFor({ state: "detached" });
}
const counts = async tab => [await tab.value("tokens_in"), await tab.value("tokens_out")];
/* The example of a class, as the two fields and as a sentence show it. */
const example = code => [logic.TASK_ROW[code].tin, logic.TASK_ROW[code].tout].map(logic.count), inWords = code => example(code)[0] + " in, " + example(code)[1] + " out";

check("every model that always reasons brings its own class when the counts are untouched", {}, async tab => {
  assert.ok(ALWAYS.length > 0, "the table has such models");
  for (const name of ALWAYS) {
    await tab.visit(linkOf(blank({ requests: 10000 + ALWAYS.indexOf(name) })));
    await tab.page.waitForFunction(q => document.querySelector('[data-key="requests"]').value === q, logic.count(10000 + ALWAYS.indexOf(name)));
    assert.ok(await tab.at("task-S").isChecked());
    await choose(tab, name);
    assert.ok(await tab.at("task-R").isChecked(), name + " opens on class R");
    assert.deepEqual(await counts(tab), example("R"), name);
    assert.equal(await tab.toast(), name + " always reasons. The task class is now Reasoning/agentic, with " + inWords("R") + " tokens.");
    const e = logic.evaluate(make({ model: name, task: "R", tokens_in: logic.TASK_ROW.R.tin, tokens_out: logic.TASK_ROW.R.tout }));
    says(await tab.text("#estimate-result .verdict"), new RegExp("Energy grade " + e.result.grade + " Reasoning/agentic class"), name);
    sameAmount((await tab.table("#estimate-result .figures"))[1][1].replace(/ [\d.,]+ to .*$/, ""), e.result.energy_wh, name);
    assert.equal(await tab.page.locator("#estimate-result .callout.warn").count(), 0, name + " leaves no warning");
  }
});

check("a text field that is full says so, in a place that was there before", {}, async tab => {
  // A screen reader stays silent when the place and its text arrive together.
  const place = tab.page.locator('#estimate-form .field:has([data-key="name"]) [role=status]'), live = () => place.evaluate(n => { const c = getComputedStyle(n); return [n.dataset.first, c.display !== "none" && c.visibility === "visible", n.textContent]; });
  await tab.type("name", "x".repeat(119)); await place.evaluate(n => { n.dataset.first = "yes"; }); assert.deepEqual(await live(), ["yes", true, ""]);
  await tab.at("name").press("End"); await tab.page.keyboard.insertText("yz"); assert.equal(await tab.value("name"), "x".repeat(119) + "y", "the browser cuts the rest");
  assert.deepEqual(await live(), ["yes", true, "This field holds up to 120 characters."]); assert.ok((await place.boundingBox()).width > 100, "and everybody can read it");
  await tab.type("name", "Bot"); assert.deepEqual(await live(), ["yes", true, ""]);
});

check("Undo takes the model and the class back", {}, async tab => {
  await choose(tab, "GPT-6 Astra"); await tab.undo();
  assert.deepEqual([await tab.at("task-S").isChecked(), await counts(tab)], [true, example("S")]);
  says(await tab.text('[data-key="model"]'), new RegExp("^Model: " + literally(START) + " "));
});

check("token counts that a person typed are never replaced", {}, async tab => {
  const typed = [example("S")[0], String(logic.TASK_ROW.S.tout + 50)]; await tab.type("tokens_out", typed[1]);
  await choose(tab, "GPT-6 Astra");
  assert.deepEqual([await tab.at("task-S").isChecked(), await counts(tab)], [true, typed], "by a model that always reasons");
  says(await tab.text("#estimate-result .callout.warn"), /^This model always reasons, and hidden reasoning tokens use energy too\./);
  for (const task of ["L", "H", "R", "S"]) { await tab.at("task-" + task).check(); assert.deepEqual(await counts(tab), typed, "by the class " + task); }
  assert.equal(await tab.text("#profile-hint"), "Your own counts. Use the Standard example (" + inWords("S") + ")");
  await tab.press("profile"); assert.deepEqual(await counts(tab), example("S"));
  for (const g of D.grading) { await tab.at("task-" + g.code).check(); assert.deepEqual(await counts(tab), example(g.code), "untouched counts follow the class"); }
  await tab.at("task-S").check(); await tab.press("switch-class"); assert.deepEqual([await tab.at("task-R").isChecked(), await counts(tab)], [true, example("R")], "the offer in the warning");
});

check("a request with an unusual length offers the class that fits", { hash: linkOf(make({ tokens_out: 3000 })) }, async tab => {
  says(await tab.text("#estimate-result .callout.warn"), /^The output length is not typical of this task class.* Switch to the Reasoning\/agentic class$/);
  await tab.press("switch-class");
  assert.deepEqual([await tab.at("task-R").isChecked(), await counts(tab)], [true, ["500", "3,000"]], "the typed counts stay");
  assert.equal(await tab.page.locator("#estimate-result .callout.warn").count(), 0);
});

check("invalid input shows a message at the field and no result", {}, async tab => {
  const { page, type, messages, text, at } = tab;
  await page.locator('details[data-key="more"] > summary').click();
  const notNumber = v => "“" + v + "” is not a number. Write it like 10,000 or 250k.";
  const cases = [
    ["tokens_out", "0", "Enter 1 to 1 billion output tokens per request."], ["tokens_out", "-5", "Enter 1 to 1 billion output tokens per request."], ["tokens_out", "", "Enter 1 to 1 billion output tokens per request."],
    ["tokens_out", "abc", notNumber("abc")], ["tokens_out", "1e400", notNumber("1e400")], ["tokens_out", "--5", notNumber("--5")], ["tokens_in", "12 apples", notNumber("12 apples")], ["tokens_in", "-1", "Enter 0 to 1 billion input tokens per request."],
    ["cache", "150", "The cached share lies between 0 and 100%."], ["cache", "-1", "The cached share lies between 0 and 100%."], ["adder", "101", "The embodied share lies between 0 and 100%."],
    ["market_ci", "-50", "Enter g CO₂e per kWh, from 0 to 5,000, or leave it blank."], ["users", "0", "Enter 1 to 1 trillion users, or leave it blank."], ["requests_per_outcome", "0", "Enter a number from 0.001 to 1 trillion, or leave it blank."],
  ];
  for (const [key, typed, message] of cases) {
    const before = await tab.value(key);
    await type(key, typed);
    assert.deepEqual(await messages(), [message], key + " = " + typed);
    assert.equal(await at(key).getAttribute("aria-invalid"), "true");
    const said = await at(key).evaluate(n => n.getAttribute("aria-describedby").split(" ").map(id => document.getElementById(id).innerText).join(" "));
    assert.ok(said.startsWith(message), "a screen reader hears the message at the field: " + said);
    says(await text("#estimate-result"), /^No result yet Correct these entries to see the result:/, key + " = " + typed);
    assert.deepEqual([await page.locator("#view-estimate .grade").count(), await at("Add to portfolio").isDisabled(), await at("Compare").isDisabled()], [0, true, true]);
    await type(key, before || "");
    says(await text("#estimate-result"), /Energy grade A/); assert.equal(await at(key).getAttribute("aria-invalid"), null);
  }
  // Two problems at once, both named, and the other views say why they are empty.
  await type("tokens_out", "0"); await type("cache", "150");
  assert.deepEqual(await page.locator("#estimate-result li").allInnerTexts(), ["Enter 1 to 1 billion output tokens per request.", "The cached share lies between 0 and 100%."]);
  await tab.go("compare"); says(await text("#compare-body"), /^Your estimate has no result yet, so there is nothing to compare with\. Enter 1 to 1 billion output tokens per request\. Complete the estimate$/);
  await tab.go("act"); says(await text("#act-body"), /This use case has no result yet: Enter 1 to 1 billion output tokens per request\. Complete the estimate$/);
  await tab.go("report"); says(await text("#report-body .document"), /cannot be computed and is left out of the totals/);
});

check("a number is read the way people write it, and the reading is shown", {}, async tab => {
  const { page, at, type, value } = tab, echo = () => page.locator('.field:has([data-key="requests"]) .echo').innerText();
  const cases = [["250000 requests", 250000], ["250k", 250000], ["1.2M", 1200000], ["2 Mn", 2000000], ["250.000", 250000], ["1.000,5", 1000.5], ["250 000", 250000], ["250'000", 250000], ["1e6", 1000000], ["10,000", 10000]];
  for (const [typed, want] of cases) {
    await type("requests", typed);
    assert.equal(await echo(), typed === "250 000" || typed === "10,000" ? "" : "= " + logic.count(want), typed);
    await at("requests").blur();
    assert.equal(await value("requests"), logic.count(want), typed + " after leaving the field"); assert.equal(await echo(), "");
    await page.waitForFunction(q => new URLSearchParams(location.hash.slice(10)).get("q") === q, String(want));
  }
  // A mouse wheel over a field must not change it.
  await at("requests").focus(); await page.mouse.move(...Object.values(await at("requests").boundingBox()).slice(0, 2).map(x => x + 10)); await page.mouse.wheel(0, 200); await page.waitForTimeout(100);
  assert.equal(await value("requests"), "10,000");
});

check("a value from a link that looks grouped is not multiplied by a thousand when the field is left", { hash: "#estimate&ti=412.125&to=300" }, async tab => {
  const shown = async () => sameAmount((await tab.table("#estimate-result .figures"))[1][1].replace(/ [\d.,]+ to .*$/, ""), logic.evaluate(make({ tokens_in: 412.125 })).result.energy_wh, "energy of 412.125 input tokens");
  await shown();
  await tab.at("tokens_in").focus(); await tab.at("tokens_out").focus();
  assert.equal(await tab.value("tokens_in"), "412.125");
  await shown();
});

check("the deployment brings a data centre that fits, unless one was chosen", {}, async ({ at, value, text }) => {
  for (const [id, facility] of [["cloud", "Hyperscale cloud (typical)"], ["own", "Colocation / enterprise (typical)"], ["api", "Unknown (API default)"]]) { await at("deployment-" + id).check(); assert.equal(await value("facility"), facility); }
  await at("facility").selectOption("On-premises (legacy)"); await at("deployment-own").check();
  assert.equal(await value("facility"), "On-premises (legacy)", "a chosen data centre stays");
  says(await text("#estimate-result"), /The weights of this model are closed, so it cannot run on your own hardware\./);
});

check("own values for the grid and the data centre start from the chosen row and are used", {}, async ({ at, type, value, text, table, messages }) => {
  await at("region").selectOption("France"); await at("region").selectOption({ label: "Enter my own values" });
  const france = D.regions.find(r => r.region === "France"); assert.deepEqual([await value("own_region.ci"), await value("own_region.ewif")], [String(france.ci), String(france.ewif)]);
  await type("own_region.ci", "0"); await type("own_region.ewif", "0"); await at("facility").selectOption({ label: "Enter my own values" }); await type("own_facility.pue", "1"); await type("own_facility.wue", "0.5");
  const rows = await table("#estimate-result .figures");
  says(rows[2][1], /^0 g CO₂e/); sameAmount(rows[3][1].replace(/ [\d.,]+ to .*$/, ""), logic.evaluate(blank()).result.energy_it_wh * 0.5, "water without power stations");
  await type("own_facility.pue", "0.9"); assert.deepEqual(await messages(), ["A PUE lies between 1.0 and 10."]);
  await type("own_facility.pue", "1"); await type("own_region.ci", ""); assert.deepEqual(await messages(), ["Enter g CO₂e per kWh, from 0 to 5,000."]);
  await at("region").selectOption("Norway"); assert.deepEqual(await messages(), []);
  says(await text("#estimate-more .sources"), /Off-site water \(EWIF\)/);
});

check("the model list finds a model by any order of words", {}, async tab => {
  const { page, press } = tab, sheet = page.getByRole("dialog"), search = sheet.getByRole("searchbox"), first = async q => { await search.fill(q); return (await sheet.locator(".prow b").allInnerTexts()).slice(0, 60); };
  await press("model"); await sheet.waitFor();
  assert.ok(await search.evaluate(n => n === document.activeElement), "the search has the focus");
  assert.deepEqual((await sheet.locator("h3").allInnerTexts()).slice(0, 1), ["I do not know the exact model"]);
  assert.equal(await sheet.locator(".prow").count(), logic.CURRENT.length + 4, "every current model and four classes");
  const has = async (q, all, none) => { const got = await first(q); all.forEach(m => assert.ok(got.indexOf(m) >= 0, "“" + q + "” finds " + m + ", got " + got.slice(0, 6))); (none || []).forEach(m => assert.ok(got.indexOf(m) < 0, "“" + q + "” should not find " + m)); };
  const opus = ["Claude Opus 5"], terra = ["GPT-5.6 Terra", "GPT-5.6 Luna"], past = sheet.getByLabel("Show superseded models too");
  await past.check();           // so that the names below may become superseded ones
  for (const q of ["anthropic opus", "opus anthropic", "Opus5", "opus 5", "claude-opus-5"]) await has(q, opus, terra);
  for (const q of ["GPT 5.6", "gpt5.6", "gpt-5.6", "GPT-5.6", "openai 5.6"]) await has(q, terra, opus);
  await has("gpt 5", terra); await has("gpt5", terra); await has("qwen 3", ["Qwen3.5-4B"]); await has("luna 5.6", ["GPT-5.6 Luna"], ["GPT-5.6 Terra"]); await has("open weights tiny", ["Llama 3.2 1B"], terra);
  await has("qwen apache", ["Qwen3.5-4B"], terra);
  await past.uncheck();
  await search.fill("T2"); assert.deepEqual(new Set(await sheet.locator(".prow .tier").allInnerTexts()), new Set(["T2"]), "“T2” finds rows of this tier only");
  await search.fill("no such model"); assert.equal(await tab.text("dialog [role=status]"), "No model matches “no such model”. Take the class that fits best, or enter a figure of your own.");
  assert.deepEqual(await sheet.locator(".prow b").allInnerTexts(), ["A large, leading model", "An everyday model", "A small, fast model", "A very small model"]);
  await search.fill("gpt-4o"); assert.equal(await tab.text("dialog [role=status]"), "2 models found. Newer models have superseded them.");
  
  await search.fill("gemini pro"); says(await tab.text("dialog [role=status]"), /^\d+ models? found, and \d+ superseded ones? not shown\.$/); await search.fill("gpt-4o");
  await past.check(); assert.ok((await sheet.locator(".prow b").allInnerTexts()).indexOf("GPT-4o") >= 0);
  await page.keyboard.press("Escape"); await sheet.waitFor({ state: "detached" });
  assert.equal(await tab.focused(), "model", "the focus returns to the button");
});

check("Enter takes the first match, and models used lately come first", {}, async tab => {
  const { page, press, text } = tab, haiku = logic.CURRENT.find(m => /^Claude Haiku/.test(m.model)).model;
  await press("model"); await page.keyboard.type(haiku.replace("Claude ", "").toLowerCase()); await page.keyboard.press("Enter");
  says(await text('[data-key="model"]'), new RegExp("^Model: " + literally(haiku) + " "));
  await tab.reload(); await press("model");
  assert.deepEqual([(await page.locator("dialog h3").allInnerTexts())[0], await text("dialog .prow b")], ["Used recently", haiku]);
});

check("Enter never takes another model than the one whose name was typed", {}, async tab => {
  // The risky names are those that stand inside another name, such as "GPT-6 Astra" and "GPT-6 Astra Pro".
  const names = logic.MODELS.map(m => m.model), bare = s => s.toLowerCase().replace(/[^a-z0-9]/g, ""), risky = names.filter(a => names.some(b => a !== b && bare(b).includes(bare(a))));
  assert.ok(risky.length >= 10, "there are such names: " + risky.length);
  for (const name of risky) { await tab.press("model"); await tab.page.keyboard.insertText(name); await tab.page.keyboard.press("Enter"); await tab.page.locator("dialog").waitFor({ state: "detached" }); assert.ok((await tab.text('[data-key="model"]')).startsWith("Model: " + name + " "), name + " gives " + await tab.text('[data-key="model"]')); }
  // Where more than one can be meant, Enter leads into the list and chooses nothing.
  const before = await tab.text('[data-key="model"]'); await tab.press("model"); await tab.page.keyboard.insertText("claude"); await tab.page.keyboard.press("Enter");
  assert.ok(await tab.page.evaluate(() => document.activeElement.matches("dialog .prow"))); await tab.page.keyboard.press("Escape"); assert.equal(await tab.text('[data-key="model"]'), before);
});

check("a person who does not know the model can take a class", { hash: linkOf(make(WORLD)) }, async tab => {
  const names = { "A large, leading model": ["Frontier", 1.2], "An everyday model": ["Mid", 0.3], "A small, fast model": ["Small", 0.12], "A very small model": ["Tiny", 0.05] };
  for (const name of Object.keys(names)) {
    await choose(tab, name);
    const e = logic.evaluate(make(Object.assign({}, WORLD, { model: logic.OWN, own_model: logic.classEstimate(names[name][0]) })));
    assert.ok(Math.abs(e.config.model.e_out - names[name][1]) < 1e-9);
    sameAmount((await tab.table("#estimate-result .figures"))[1][1].replace(/ [\d.,]+ to .*$/, ""), names[name][1] * 0.42, name);
    says(await tab.text('[data-key="model"]'), new RegExp("^Model: Unknown model, " + names[name][0].toLowerCase() + " class Class estimate"));
    assert.deepEqual(logic.evaluate(await tab.inputs()).result, e.result, "the link keeps it");
  }
});

check("an own figure can come from a meter, a report or the size of the model", { hash: linkOf(make(WORLD)) }, async tab => {
  const { page, press, type, at, text } = tab, sheet = page.getByRole("dialog", { name: "Enter your own figure" }), use = sheet.getByRole("button", { name: "Use this figure" });
  const open = async () => { await press("model"); await page.getByRole("dialog").getByRole("button", { name: "Enter my own figure" }).click(); await sheet.waitFor(); };
  await open(); assert.ok(await use.isDisabled()); assert.equal(await text(".outcome"), "Fill in the fields above to see the figure.");
  await type("kwh", "12"); await type("tokens_out", "20M"); await type("tokens_in", "50M");
  assert.equal(await text(".outcome"), "0.48 Wh per 1,000 output tokens (0.42 to 0.55), T1 measured");
  await at("boundary").selectOption("gpu"); assert.equal(await text(".outcome"), "0.816 Wh per 1,000 output tokens (0.58 to 1.1), T1 measured");
  await at("boundary").selectOption("facility"); await type("pue", "1.2"); assert.equal(await text(".outcome"), "0.4 Wh per 1,000 output tokens (0.35 to 0.46), T1 measured");
  await type("pue", "0.5"); assert.ok(await use.isDisabled(), "a PUE below 1"); await type("pue", "1.2");
  await type("label", "Our 8B model"); await type("source", "Meter log, March"); await use.click();
  says(await text('[data-key="model"]'), /^Model: Our 8B model .*0\.4 Wh per 1,000 output tokens T1 Change$/);
  says(await text("#estimate-form"), /Source: Meter log, March\. Edit the figure/);
  await press("edit-own"); await sheet.waitFor();
  assert.deepEqual(await Promise.all(["kwh", "tokens_out", "tokens_in", "boundary", "pue", "label", "source"].map(tab.value)), ["12", "20,000,000", "50,000,000", "facility", "1.2", "Our 8B model", "Meter log, March"], "the reading comes back, not only the figure");
  await at("way-figure").check(); await at("tier").selectOption("T3"); await type("e", "0,6"); assert.equal(await text(".outcome"), "0.6 Wh per 1,000 output tokens (0.3 to 1.2), T3 benchmarked"); await use.click();
  assert.equal(await tab.focused(), "edit-own", "the focus returns to the link that opened the sheet");
  await press("edit-own"); await sheet.waitFor(); assert.deepEqual([await tab.value("e"), await tab.value("tier")], ["0.6", "T3"]);
  await at("way-params").check(); await type("params", "100"); await type("label", ""); await type("source", ""); assert.equal(await text(".outcome"), "0.225 Wh per 1,000 output tokens (0.075 to 0.67), T4 modelled"); await use.click();
  says(await text('[data-key="model"]'), /^Model: My own figure /); says(await text("#estimate-form"), /Derived from 100 billion active parameters/);
});

check("a meter reading of a whole building brings its overhead along", {}, async tab => {
  const { page, press, type, at, text, value } = tab, sheet = page.getByRole("dialog", { name: "Enter your own figure" });
  await press("model"); await page.getByRole("dialog").getByRole("button", { name: "Enter my own figure" }).click(); await sheet.waitFor();
  await type("kwh", "12"); await type("tokens_out", "20M"); await type("tokens_in", "50M"); await at("boundary").selectOption("facility"); await type("pue", "1.3");
  says(await text("dialog"), /The data centre of this use case gets the PUE of the reading, 1\.3\./); await sheet.getByRole("button", { name: "Use this figure" }).click();
  assert.equal(await value("own_facility.pue"), "1.3"); const now = () => tab.table("#estimate-result .figures"), before = await now();
  await at("deployment-own").check(); assert.deepEqual([await value("own_facility.pue"), await now()], ["1.3", before], "“Own hardware” does not replace the overhead that was metered");
  await press("Add to portfolio"); const file = await tab.download(() => tab.menu("export", "Download JSON"));
  assert.deepEqual(JSON.parse(file.text).use_cases[0].factors.model.meter, { boundary: "facility", kwh: 12, tokens_out: 2e7, tokens_in: 5e7, pue: 1.3 }, "the file carries the reading");
});

check("the three questions set the flag and the guidance, and keep the evidence", {}, async tab => {
  const { at, type, text, press } = tab, fit = () => text("#estimate-result .fit"), ids = D.frugality.map(q => q.id);
  says(await fit(), /^Fit for purpose: Not assessed Efficient per request\. Answer the three/);
  await at("fit-" + ids[0] + "-true").check(); says(await fit(), /Not assessed, 2 questions still open/);
  await type("evidence-" + ids[0], "Ticket 12, reviewed"); await at("fit-" + ids[1] + "-true").check(); await at("fit-" + ids[2] + "-true").check();
  says(await fit(), /F0, all three questions passed Proceed; monitor quarterly\. Set a review date$/);
  await at("fit-" + ids[1] + "-false").check(); says(await fit(), /F1, one question failed Efficient but wasteful by design/);
  assert.equal(await tab.page.locator(".advice:visible").count(), 1, "the advice for the failed question");
  await at("fit-" + ids[0] + "-false").check(); says(await fit(), /F2\+, two or more questions failed /);
  assert.equal(await tab.value("evidence-" + ids[0]), "Ticket 12, reviewed", "the evidence is not thrown away with the answer");
  await press("Add to portfolio"); assert.deepEqual((await tab.rows()).map(u => [u.frugality, u.evidence]), [[[false, false, true], ["Ticket 12, reviewed", "", ""]]]);
});

check("the evidence can be written anew after the answer has changed", {}, async tab => {
  const { at, focused, page, press, settled } = tab, id = D.frugality[0].id, field = "evidence-" + id;
  await at("fit-" + id + "-true").check(); await tab.type(field, "Ticket 12"); await at("fit-" + id + "-false").check(); assert.ok(await at(field).isVisible());
  await at(field).focus(); await page.keyboard.press("ControlOrMeta+a"); await page.keyboard.press("Backspace"); await settled(); assert.equal(await focused(), field, "the empty field stays while a person is in it");
  await page.keyboard.type("Ticket 13"); assert.equal(await tab.value(field), "Ticket 13"); await press("Add to portfolio"); assert.equal((await tab.rows())[0].evidence[0], "Ticket 13");
  await tab.type(field, ""); await at("name").focus(); await tab.type("name", "Bot"); await tab.soon(async () => assert.ok(await at(field).isHidden(), "it leaves once nobody is in it"));
});

check("the number of requests can come from the number of people", {}, async tab => {
  await tab.page.locator('details[data-key="people"] > summary').click();
  assert.ok(await tab.at("Use this number").isDisabled());
  await tab.type("people-people", "200"); await tab.type("people-uses", "4"); await tab.type("people-days", "20");
  says(await tab.text(".helper"), /= 16,000 requests per month/); await tab.press("Use this number");
  assert.equal(await tab.value("requests"), "16,000"); assert.deepEqual([(await tab.inputs()).requests, (await tab.inputs()).users], [16000, 200]);
});

check("a suggested saving can be applied and undone", { hash: linkOf(make({ model: BIG, region: "India", name: "Bot" })) }, async tab => {
  const { page, press, value, text, texts, toast, undo } = tab, before = await tab.inputs(), { India, Norway } = logic.REGION_ROW;
  const offers = await texts("#savings li"), less = (a, b) => literally(logic.pct(b / a - 1)) + " carbon", figure = name => logic.MODEL_ROW[name].e_out;
  [new RegExp("^Cleaner grid region India .*→ Norway .*" + less(India.ci, Norway.ci)), new RegExp("^Smaller model " + literally(BIG + " → " + SMALLER + " ") + less(figure(BIG), figure(SMALLER))), /^Shorter output 300 → 150 output tokens per request −42\.9% carbon/].forEach((x, i) => says(offers[i], x));
  await press("apply-clean_region");
  assert.equal(await value("region"), "Norway"); says(await toast(), /^Cleaner grid region: India .*→ Norway.*\.$/); sameAmount((await tab.table("#estimate-result .figures"))[2][1].replace(/ [\d.,]+ to .*$/, ""), logic.evaluate(before).result.energy_wh * Norway.ci / 1000, "carbon in Norway");
  await undo(); assert.deepEqual(await tab.inputs(), before);
  await page.waitForTimeout(550); await press("apply-right_size"); await page.waitForTimeout(50); says(await text('[data-key="model"]'), new RegExp("^Model: " + literally(SMALLER) + " "));
  assert.equal(await page.evaluate(() => document.activeElement === document.body), false, "the focus is not lost");
});

check("a double press on Apply does not apply two measures", { hash: linkOf(make({ region: "India" })) }, async tab => {
  await tab.at("apply-output_length").dblclick();
  assert.equal((await tab.inputs()).tokens_out, 150, "300 output tokens become 150 once");
  await tab.page.waitForTimeout(550); await tab.press("apply-output_length");
  assert.equal((await tab.inputs()).tokens_out, 75, "a later press is meant");
});

const HERE = make(Object.assign({ name: "FAQ bot" }, FIRST, { own_region: { label: "Our grid", ci: 30, ewif: 1.2 } }));
check("the summary for a mail says what the page shows", { hash: linkOf(HERE) }, async tab => {
  const text = await tab.copied(() => tab.menu("export", "Copy as text")), lines = text.split("\n");
  assert.deepEqual(lines.slice(0, 3), ["FAQ bot: Model of 2.3.0, 10,000 requests per month, Our grid (30 g CO₂e/kWh)", "Energy 0.126 Wh (0.042 to 0.38 Wh) per request. Grade A (A to B within the bounds), fit for purpose: Not assessed.",
    "Per month: 1.26 kWh, 37.8 g CO₂e (location-based), 2.56 L water."]);
  says(lines[3], new RegExp("^Evidence tier T4\\. GAIA " + D.version.replace(/\./g, "\\.") + ", " + ADDRESS + "#estimate&"));
  assert.deepEqual(logic.decodeUseCase(lines[3].split("#estimate&")[1]).use, HERE);
});
