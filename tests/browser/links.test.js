/* Links: a permalink restores every input, old links still open, and a
   damaged link says what is wrong. */
"use strict";
const { ADDRESS, SMALLER, START, assert, check, linkOf, literally, logic, make, sameAmount, says, stored } = require("./lib.js");
const { generator } = require("../fixtures/random.js");

const FULL = make({
  name: "Support bot & “FAQ” <b>", model: logic.OWN, own_model: { label: "Our 8B model", e_out: 0.42, lo: 0.3, hi: 0.7, tier: "T1", source: "Meter log, March 2026" }, task: "H",
  tokens_in: 1234, tokens_out: 567, requests: 89000, deployment: "own", facility: logic.OWN, own_facility: { pue: 1.31, wue: 0.7 }, region: logic.OWN, own_region: { label: "Works grid", ci: 87.5, ewif: 1.4 },
  cache: 0.286, adder: 0.31, market_ci: 12.5, users: 420, requests_per_outcome: 3.5, frugality: [true, false, null], evidence: ["Usage log 12/2026", "", "Reviewed by Zoë"],
  plan: { clean_region: "Norway", cache: 0.6, batch: true }, review: "2027-03-31", owner: "Platform team",
});

check("a permalink restores every input, also own figures, evidence, plan, owner and review", { hash: linkOf(FULL) }, async ({ page, at, go, inputs, value, text }) => {
  const fields = { name: FULL.name, tokens_in: "1,234", tokens_out: "567", requests: "89,000", "own_region.ci": "87.5", "own_region.ewif": "1.4", "own_facility.pue": "1.31", "own_facility.wue": "0.7", region: "own", facility: "own", "evidence-necessity": "Usage log 12/2026", "evidence-token_discipline": "Reviewed by Zoë" };
  for (const key of Object.keys(fields)) assert.equal(await value(key), fields[key], key);
  for (const key of ["task-H", "deployment-own", "fit-necessity-true", "fit-right_sizing-false", "fit-token_discipline-null"]) assert.ok(await at(key).isChecked(), key);
  says(await text('[data-key="model"]'), /^Model: Our 8B model .*0\.42 Wh per 1,000 output tokens T1/);
  await page.locator('details[data-key="more"] > summary').click();
  const more = { cache: "28.6", market_ci: "12.5", adder: "31", users: "420", requests_per_outcome: "3.5" };
  for (const key of Object.keys(more)) assert.equal(await value(key), more[key], key);
  assert.deepEqual(await inputs(), FULL, "the link of the page describes the same inputs");
  await go("act");
  assert.deepEqual([await value("owner"), await value("review")], ["Platform team", "2027-03-31"]);
  for (const id of ["clean_region", "cache", "batch"]) assert.ok(await at("take-" + id).isChecked(), id + " is part of the plan");
  assert.deepEqual([await value("set-clean_region"), await value("set-cache")], ["Norway", "60"]);
});

check("random use cases survive the address bar and the link button", {}, async ({ page, inputs, visit }) => {
  const next = generator(logic, 21);
  for (let i = 0; i < 25; i++) {
    const use = next.use();
    await visit(linkOf(use));
    await page.waitForFunction(name => (document.querySelector('[data-key="name"]') || {}).value === name, use.name);
    assert.deepEqual(await inputs(), use);
  }
});

check("the address follows the edits, and a reload keeps them", {}, async ({ page, type, press, inputs, at, visit, text, reload }) => {
  await type("name", "Draft"); await type("requests", "250k"); await at("task-H").check(); await at("region").selectOption("France");
  await page.waitForFunction(() => /q=250000/.test(location.hash) && /r=France/.test(location.hash) && /t=H/.test(location.hash));
  const want = make({ name: "Draft", requests: 250000, task: "H", tokens_in: 2000, tokens_out: 1000, region: "France" });
  assert.deepEqual(await inputs(), want);
  await reload();
  assert.deepEqual(await inputs(), want, "after a reload");
  // The draft also survives a visit without inputs in the address.
  await visit("#data"); await page.locator("#view-data").waitFor(); await reload(); await page.locator('[data-view="estimate"]').click();
  assert.deepEqual(await inputs(), want, "after a reload on another view");
  await press("model"); await page.getByRole("dialog").waitFor(); await page.keyboard.press("Escape");
  says(await text("#estimate-result"), /Energy grade A/);
});

check("a field left blank stays blank after a reload", {}, async ({ page, type, value, messages, reload }) => {
  for (const [key, message] of [["requests", "Enter the requests per month, from 0 to 1 trillion."], ["tokens_out", "Enter 1 to 1 billion output tokens per request."]]) {
    const before = await value(key);
    await type(key, ""); await page.waitForTimeout(400);
    assert.deepEqual(await messages(), [message]);
    await reload();
    assert.equal(await value(key), "", "the blank field must not come back as " + before);
    assert.deepEqual(await messages(), [message], "after the reload");
    await type(key, before);
  }
});

check("Back undoes a followed link, edits are kept when the view changes", {}, async ({ page, type, go, value, visit }) => {
  await type("requests", "777"); await go("compare");
  await page.goBack(); await page.locator("#view-estimate").waitFor();
  assert.equal(await value("requests"), "777", "the last keystroke is not lost by leaving the view at once");
  await visit(linkOf(make({ requests: 555 }))); await page.waitForFunction(() => document.querySelector('[data-key="requests"]').value === "555");
  await page.goBack(); await page.waitForFunction(() => document.querySelector('[data-key="requests"]').value === "777");
});

check("Back to the estimate keeps a row of the portfolio in editing, whatever its numbers are", { store: stored([FULL, make({ name: "Plain" })]) }, async ({ page, go, press, at }) => {
  for (const id of ["row2", "row1"]) {
    await go("portfolio"); await press("edit-" + id); await page.locator("#view-estimate").waitFor();
    await at("Save changes").waitFor();
    await go("models"); await page.goBack(); await page.locator("#view-estimate").waitFor();
    assert.ok(await at("Save changes").isVisible(), id + " is still the row that is edited");
  }
});

check("what was changed on another view is still there after Back", { hash: "#estimate" }, async ({ page, go, at, press, value }) => {
  const other = logic.CURRENT.slice().sort((a, b) => a.e_out - b.e_out).find(m => m.reasoning === "no").model;
  await go("act"); await at("take-cache").check(); await page.waitForTimeout(300);
  await page.goBack(); await page.locator("#view-estimate").waitFor();
  await go("act");
  assert.ok(await at("take-cache").isChecked(), "a measure of the plan");
  await go("models"); await press("use-" + other); await page.locator("#view-estimate").waitFor();
  await page.goBack(); await page.locator("#view-models").waitFor(); await page.goBack(); await page.goBack(); await page.locator("#view-estimate").waitFor();
  assert.equal(await value("requests"), "10,000");
  says(await page.locator('[data-key="model"]').innerText(), new RegExp(literally(other)), "the model chosen on the Models page");
});

const PLAIN = "&f=Unknown+%28API+default%29&r=Global+average&a=25&c=0&fr=---";
check("links of 2.2 open with the same inputs", {}, async ({ page, visit, inputs, text, table, at, notice }) => {
  await visit("#m=GPT-5.6+Terra&t=S&ti=500&to=300&q=10000" + PLAIN);
  assert.deepEqual(await inputs(), make({ model: "GPT-5.6 Terra", adder: 0.25 }));
  await visit("#m=Claude+Opus+5&t=H&ti=1500&to=800&q=25000&f=Hyperscale+cloud+%28typical%29&r=France&a=30&c=40&mci=41.5&fr=101");
  await page.waitForFunction(() => /Claude Opus 5/.test(document.querySelector('[data-key="model"]').innerText));
  assert.deepEqual(await inputs(), make({ model: "Claude Opus 5", task: "H", tokens_in: 1500, tokens_out: 800, requests: 25000, facility: "Hyperscale cloud (typical)", region: "France", adder: 0.3, cache: 0.4, market_ci: 41.5, frugality: [null, false, null] }));
  assert.equal(await notice(), "This link comes from an older version, where the three fit-for-purpose questions were ticked from the start. A tick in it is not taken as an answer.");
  const now = logic.evaluate(await inputs()).result, shown = (await table("#estimate-result .figures")).slice(1).map(r => r[2].replace(/ [\d.,]+ to .*$/, ""));
  [now.energy_month_kwh, now.carbon_kg, now.carbon_market_kg, now.water_l].forEach((x, i) => sameAmount(shown[i], x * 1000, "row " + (i + 1)));
  says(await text("#estimate-result"), /Energy grade B .*Fit for purpose: Not assessed, 2 questions still open/);
  // A class named in a link is kept, also for a model that always reasons.
  await visit("#m=GPT-6+Astra&t=S&ti=500&to=300&q=10000" + PLAIN);
  await page.waitForFunction(() => /GPT-6 Astra/.test(document.querySelector('[data-key="model"]').innerText));
  assert.ok(await at("task-S").isChecked()); assert.equal((await inputs()).tokens_out, 300);
  says(await text("#estimate-result .callout.warn"), /^This model always reasons.* Use the Reasoning\/agentic example \(2,000 in, 4,000 out\)$/);
});

check("an old comparison link opens the comparison with its inputs", { hash: "#compare&m=Claude+Opus+5&t=H&ti=1500&to=800&q=25000&f=Hyperscale+cloud+%28typical%29&r=France&a=30&c=40&fr=111" }, async ({ page, go, inputs, text }) => {
  await page.locator("#view-compare").waitFor();
  says(await text("#compare-body"), /Choose an alternative to begin/);
  await go("estimate");
  assert.deepEqual(await inputs(), make({ model: "Claude Opus 5", task: "H", tokens_in: 1500, tokens_out: 800, requests: 25000, facility: "Hyperscale cloud (typical)", region: "France", adder: 0.3, cache: 0.4 }));
});

check("the placeholder row of 2.2 for a model of your own opens as an own figure", { hash: "#m=Custom+%2F+my+own+model&t=S&ti=500&to=300&q=10000" + PLAIN }, async ({ text, page }) => {
  says(await text('[data-key="model"]'), /My own figure/);
  says(await text("#estimate-result"), /Energy grade A/);
  assert.ok(await page.locator('[data-key="edit-own"]').isVisible());
});

check("a damaged link names the problem and shows no result", {}, async ({ page, visit, text, messages, notices }) => {
  const cases = [
    ["a=90&c=150", null, ["The cached share lies between 0 and 100%."]], ["a=abc", "The link carries “abc” where a number belongs.", ["The embodied share lies between 0 and 100%."]],
    ["to=-5", null, ["Enter 1 to 1 billion output tokens per request."]], ["ti=1e999", "The link carries “1e999” where a number belongs.", ["Enter 0 to 1 billion input tokens per request."]],
    ["mci=-50", null, ["Enter g CO₂e per kWh, from 0 to 5,000, or leave it blank."]],
  ];
  for (const [link, notice, bad] of cases) {
    await visit("#data"); await page.locator("#view-data").waitFor();
    await visit("#estimate&" + link); await page.locator("#view-estimate").waitFor();
    // The last input of the link is in the form as soon as its message is.
    await page.waitForFunction(t => Array.from(document.querySelectorAll("p.bad")).some(n => n.textContent === t), bad[0]);
    assert.deepEqual(await notices(), notice ? [notice] : [], link);
    assert.deepEqual(await messages(), bad, link);
    says(await text("#estimate-result"), /^No result yet Correct these entries to see the result: /, link);
    assert.equal(await page.locator("#estimate-result .grade, #estimate-more .card").count(), 0, link + " shows no grade");
  }
});

check("a link with an unknown name says what stands in for it", {}, async ({ page, visit, text, notice: said }) => {
  const swap = (what, was, now) => "The link names the " + what + " “" + was + "”, which is not in this version. “" + now + "” is used instead.";
  const cases = [["m=GPT-9&fr=---", swap("model", "GPT-9", START)], ["r=Atlantis", swap("region", "Atlantis", "Global average")], ["f=Shed", swap("facility profile", "Shed", "Unknown (API default)")],
    ["t=Z", "The link names the task class “Z”, which does not exist. Standard is used instead."], ["v=2.2.0", "This link was made with GAIA 2.2.0. The result can differ, because this is version " + logic.D.version + "."],
    ["m=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E&fr=---", swap("model", "<img src=x onerror=alert(1)>", START)]];
  for (const [link, notice] of cases) {
    await visit("#estimate&" + link);
    await page.waitForFunction(t => Array.from(document.querySelectorAll("#view-estimate .notices p"), n => n.innerText).join(" ") === t, notice).catch(async () => assert.equal(await said(), notice, link));
    says(await text("#estimate-result"), /Energy grade A/, link);
  }
  await visit(linkOf(make({ requests: 5 })));
  await page.waitForFunction(() => !document.querySelector("#view-estimate .notices").innerText.trim());
});

check("a link that a mail program has changed still opens, and one that was cut off says so", {}, async ({ page, visit, inputs, notices, settled }) => {
  const use = make({ name: "Search & find 5%", model: SMALLER, requests: 250000, facility: "Hyperscale cloud (typical)", region: "Sweden" }), link = linkOf(use).slice(1);
  for (const [what, hash] of [["with &amp;", link.replace(/&/g, "&amp;")], ["encoded once more", encodeURIComponent(link)], ["its values encoded once more", link.replace(/%/g, "%25")]]) {
    await visit("#data"); await page.locator("#view-data").waitFor(); await visit("#" + hash); await page.locator("#view-estimate").waitFor(); await settled();
    assert.deepEqual([await inputs(), await notices()], [use, []], what);
  }
  await visit("#" + link.slice(0, link.indexOf("&q=") + 5)); await settled();
  await page.waitForFunction(() => /The end of this link is missing/.test(document.querySelector("#view-estimate .notices").innerText));
  // 25 is the start of 250000 and no number that anyone has typed.
  assert.deepEqual(await inputs(), make({ name: "Search & find 5%", model: SMALLER }));
});

check("a comparison link with more alternatives than fit speaks only of those it shows", { hash: "#compare&" + Array.from({ length: 3000 }, (_, i) => "s=m%3DNobody" + i + "%26fr%3D---").join("&") }, async ({ page, notices }) => {
  await page.locator(".matrix").waitFor();
  const said = await notices();
  assert.equal(said.length, 6); says(said[5], /^The link holds 2999 alternatives\. Only the first 4 are shown\.$/);
});

check("a comparison link carries the estimate and every option", {}, async tab => {
  const { page, go, press, at, copied, another } = tab;
  await go("compare"); await press("tip-copy"); await press("tip-copy");
  const ids = (await page.locator('.matrix [data-key^="model-"]').evaluateAll(list => list.map(n => n.dataset.key.slice(6))));
  await at("region-" + ids[0]).selectOption("Sweden"); await at("requests-" + ids[1]).fill("5"); await at("cache-" + ids[1]).fill("28.6");
  const link = await copied(() => press("Copy link"));
  says(link, new RegExp("^" + ADDRESS + "#compare&s=.*&s=.*&s="));
  const next = await another({ hash: "#" + link.split("#")[1] });
  await next.page.locator(".matrix").waitFor();
  const seen = t => t.table(".matrix");
  assert.deepEqual(await seen(next), await seen(tab), "the same table in another tab");
  assert.equal(await next.page.evaluate(() => location.hash), "#compare", "the address is short again");
});
