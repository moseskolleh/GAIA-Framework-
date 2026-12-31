/* The portfolio: add, edit, copy, delete, undo, order, export and load again. */
"use strict";
const { START, assert, assertValid, check, linkOf, logic, make, says, stored } = require("./lib.js");
const { generator } = require("../fixtures/random.js");

const THREE = [
  make({ name: "Support bot", requests: 420000 }),
  make({ name: "Agent", model: "GPT-6 Astra", task: "R", tokens_in: 20000, tokens_out: 40000, requests: 900, region: "India", frugality: [false, false, true] }),
  make({ name: "Archive search", model: "Gemma 4 E2B", task: "L", tokens_in: 300, tokens_out: 80, requests: 5000, region: "Norway", frugality: [true, true, true] }),
];
const names = tab => tab.cards();
const saved = async tab => (await tab.rows()).map(u => u.name);

check("an empty portfolio offers three ways to begin", {}, async tab => {
  await tab.go("portfolio");
  assert.deepEqual(await tab.texts("#portfolio-body h2"), ["Start from your estimate", "Load your usage data", "Fill in a table"]);
  assert.equal(await tab.page.locator("#portfolio-body .tile, #portfolio-actions .menu, #portfolio-tally:visible").count(), 0, "no tiles of zeros and nothing to export");
  await tab.press("Add the current estimate");
  assert.deepEqual([await names(tab), await tab.focused() !== "body"], [[START], true]);
  assert.equal(await tab.text("#portfolio-tally"), "1 , 1 use case");
});

check("add, edit, save, stop editing", { hash: linkOf(make({ name: "Bot" })) }, async tab => {
  const { press, toast, go, type, notice, at, value, page } = tab, editing = "You are editing “Bot” from your portfolio. Stop editing and start a new estimate";
  await press("Add to portfolio"); assert.equal(await toast(), "“Bot” is in your portfolio.");
  assert.equal(await notice(), editing, "the estimate is now this row");
  await go("portfolio"); assert.equal(await tab.text("#portfolio-body .row h3 .tag"), "Open");
  await press((await page.locator('[data-key^="edit-"]').first().getAttribute("data-key")));
  await page.locator("#view-estimate").waitFor();
  assert.equal(await notice(), editing);
  assert.ok(await at("Save changes").isDisabled(), "nothing to save yet");
  await type("requests", "20000"); await type("name", "Bot 2"); assert.ok(await at("Save changes").isEnabled());
  assert.equal(await notice(), "You are editing “Bot” from your portfolio. Your changes are not saved yet. Save changes Stop editing and start a new estimate");
  assert.deepEqual((await tab.rows()).map(u => [u.name, u.requests]), [["Bot", 10000]], "the portfolio changes only when the person saves");
  await press("Save changes"); assert.equal(await toast(), "Saved “Bot 2” in your portfolio.");
  assert.deepEqual((await tab.rows()).map(u => [u.name, u.requests]), [["Bot 2", 20000]]); assert.ok(await at("Save changes").isDisabled());
  await type("requests", "30000"); await press("Save as new"); assert.deepEqual((await tab.rows()).map(u => [u.name, u.requests]), [["Bot 2", 20000], ["Bot 2 (2)", 30000]]);
  // Leaving unsaved changes asks first, and "no" keeps them.
  assert.equal(await value("name"), "Bot 2 (2)", "the new row is the one that is open"); await type("requests", "31000");
  tab.answers.push(false, true);
  await go("portfolio"); const other = page.getByRole("button", { name: "Edit Bot 2", exact: true });
  await other.click(); assert.deepEqual(tab.asked, ["The changes to “Bot 2 (2)” are not saved. Continue without saving them?"]); assert.ok(await page.locator("#view-portfolio").isVisible());
  await other.click(); await page.locator("#view-estimate").waitFor(); assert.deepEqual([await value("name"), await value("requests")], ["Bot 2", "20,000"]);
  await press("stop"); assert.deepEqual([await value("name"), await notice()], ["", ""]);
});

check("names stay unique", {}, async tab => {
  const { press, go, page } = tab, three = [START, START + " (2)", START + " (3)"];
  await press("Add to portfolio"); for (let i = 0; i < 2; i++) await press("Save as new");
  assert.deepEqual(await saved(tab), three);
  await go("portfolio"); await page.getByRole("button", { name: "Delete " + three[1] }).click();
  await go("estimate"); await press("Save as new");
  assert.deepEqual((await saved(tab)).sort(), three, "the free name is used again, never twice");
});

check("a copy of a very long name is stored whole, under a name of its own", {}, async tab => {
  const { press, type, go, notice, page, reload } = tab, words = "Assistant that answers the questions of customers about invoices, contracts and deliveries in the shared mailbox of the team";
  for (const length of [115, 116, 118, 120]) {
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await reload(); await go("estimate"); await type("name", words.slice(0, length)); assert.equal((await tab.value("name")).length, length);
    await press("Add to portfolio"); for (let i = 0; i < 2; i++) { await press("Save as new"); says(await notice(), / Stop editing and start a new estimate$/); assert.ok(!/not saved/.test(await notice()), "after Save as new nothing is left to save"); }
    await go("portfolio"); await press("copy-" + (await tab.stored("gaia.portfolio.v3")).rows[0].id); const list = await saved(tab);
    assert.deepEqual([list.length, new Set(list).size, list[0], list.filter(n => n.length > 120)], [4, 4, words.slice(0, length), []], list.join(" | ")); assert.ok(list.slice(1).every(n => / \([234]\)$/.test(n) && words.startsWith(n.slice(0, -4))), list.join(" | "));
    await reload(); assert.deepEqual(await saved(tab), list);
  }
  // The number needs four letters, and the first of them falls into an emoji.
  await go("estimate"); await type("name", "x".repeat(115) + "\u{1F600}" + "yz"); await press("Save as new"); await press("Save as new"); const last = (await saved(tab)).pop(); assert.deepEqual([last, last.isWellFormed()], ["x".repeat(115) + " (2)", true]);
});

check("a full portfolio takes no more, says so, and its own export can be loaded again", { store: stored(Array.from({ length: 2000 }, (_, i) => make({ name: "Use " + (i + 1), requests: 1000 + i }))) }, async tab => {
  const { press, toast, go, menu, download, page, notice } = tab, same = async step => { assert.equal(await toast(), "A portfolio holds up to 2,000 use cases. Delete some before you add more.", step); const list = await saved(tab); assert.deepEqual([list.length, list[0], list[1999]], [2000, "Use 1", "Use 2000"], step); };
  await press("Add to portfolio"); await same("Add to portfolio"); assert.equal(await notice(), "", "the estimate is no row");
  await go("portfolio"); await press("copy-row1"); await same("Duplicate"); await press("edit-row1"); await page.locator("#view-estimate").waitFor(); await tab.type("requests", 5); await press("Save as new"); await same("Save as new"); await press("Save changes"); assert.equal((await tab.rows())[0].requests, 5);
  await go("portfolio"); const file = await download(() => menu("all", "Download JSON")), before = await tab.rows(); await menu("all", "Delete all"); assert.equal((await tab.rows()).length, 0);
  await press("Import"); await tab.pick(file.name, file.text); await page.locator("dialog [role=status]", { hasText: "2,000 use cases found." }).waitFor(); await press("add"); assert.deepEqual(await tab.rows(), before);
});

check("duplicate, delete and undo", { store: stored(THREE) }, async tab => {
  const { go, page, toast, undo, menu } = tab, before = await tab.rows();
  await go("portfolio");
  await page.getByRole("button", { name: "Duplicate Agent" }).click(); assert.equal(await toast(), "Duplicated “Agent”.");
  const rows = await tab.rows(); assert.deepEqual([rows.length, rows[3]], [4, Object.assign({}, THREE[1], { name: "Agent (2)" })]);
  await undo(); assert.deepEqual(await tab.rows(), before);
  await page.getByRole("button", { name: "Delete Agent" }).click(); assert.equal(await toast(), "Deleted “Agent”."); assert.deepEqual(await saved(tab), ["Support bot", "Archive search"]);
  assert.notEqual(await tab.focused(), "body", "the focus is not lost with the button");
  await undo(); assert.deepEqual(await tab.rows(), before, "at its old place, with everything it had");
  await menu("all", "Delete all"); assert.equal(await toast(), "Deleted 3 use cases."); assert.deepEqual(await tab.rows(), []); says(await tab.text("#portfolio-body"), /Start from your estimate/);
  await undo(); assert.deepEqual(await tab.rows(), before);
  await tab.reload(); await go("portfolio"); assert.equal((await names(tab)).length, 3);
});

check("deleting the row that is being edited ends the editing", { store: stored(THREE) }, async ({ go, press, page, at, notice }) => {
  await go("portfolio"); await press("edit-row1"); await go("portfolio"); await press("del-row1"); await go("estimate");
  assert.ok(await at("Add to portfolio").isVisible()); assert.equal(await notice(), "");
  assert.equal(await page.locator('[data-key="Save changes"]').count(), 0);
});

check("the list can be ordered by urgency, carbon and name", { store: stored(THREE) }, async tab => {
  const { go, at, page } = tab, carbon = u => logic.evaluate(u).result.carbon_kg;
  await go("portfolio");
  assert.deepEqual(await names(tab), ["Agent", "Support bot", "Archive search"], "first what needs a decision, then what is open, then what is fine");
  await at("order").focus(); await at("order").selectOption("carbon"); assert.deepEqual(await names(tab), THREE.slice().sort((a, b) => carbon(b) - carbon(a)).map(u => u.name));
  await at("order").selectOption("name"); assert.deepEqual(await names(tab), ["Agent", "Archive search", "Support bot"]);
  assert.equal(await tab.focused(), "order", "the focus stays on the list of orders");
  assert.equal(await page.locator("#portfolio-body .row").first().locator(".grade").innerText().then(x => x.replace(/\s+/g, " ").trim()), "Grade " + logic.evaluate(THREE[1]).result.grade);
});

check("what to do first follows from the numbers", { store: stored(THREE) }, async tab => {
  const { go, texts, text, press, page, value } = tab, all = THREE.map(logic.evaluate), sum = logic.sumOf(all, "carbon_kg").central;
  await go("portfolio");
  says(await text("#portfolio-body section:has(> h2:text-is('What to do first'))"), /Needs a decision Agent: (Priority for intervention|Re-architect)/);
  const shares = await texts("#portfolio-body .shares li"), order = all.slice().sort((a, b) => b.result.carbon_kg - a.result.carbon_kg);
  order.forEach((e, i) => says(shares[i], new RegExp("Grade " + e.result.grade + " ?" + e.use.name + " .*, " + logic.sig(100 * e.result.carbon_kg / sum).replace(".", "\\.") + "%$")));
  assert.ok((await texts("#portfolio-body .todo li")).length >= 2);
  await press("urgent-row2"); await page.locator("#view-act").waitFor(); assert.equal(await value("which"), "row2");
});

check("amounts that are read one below the other share a unit", { store: stored([THREE[0], THREE[1], Object.assign({}, THREE[2], { requests: 1e5, region: "Poland" })]) }, async ({ go, texts }) => {
  await go("portfolio");
  for (const list of [await texts("#portfolio-body .shares li"), await texts("#portfolio-body .todo li")]) {
    const units = list.map(x => (/[\d.,]+ (\S+) CO₂e/.exec(x) || [])[1]).filter(Boolean);
    assert.ok(units.length >= 2 && units.every(u => u === units[0]), list.join(" | "));
  }
});

check("two rows that differ only in the data centre or the tokens can be told apart", { store: stored([make({ name: "Bot" }), make({ name: "Bot (2)", facility: "On-premises (legacy)", tokens_in: 9000 })]) }, async tab => {
  await tab.go("portfolio");
  const words = (await tab.texts("#portfolio-body .row .who p:not(.guidance)")), one = words.slice(0, words.length / 2).join(" "), two = words.slice(words.length / 2).join(" ");
  assert.notEqual(one, two, "both rows say: " + one);
});

check("an export can be loaded again without loss, as JSON and as CSV", { store: stored([]) }, async tab => {
  const { go, press, menu, download, page } = tab, next = generator(logic, 5), uses = [];
  while (uses.length < 12) {
    const u = next.use({ simple: true }), e = logic.evaluate(u);
    logic.leversFor(e).forEach(l => { if (l.why) delete u.plan[l.id]; });        // a measure that does not apply is not reported
    uses.push(Object.assign(u, { name: "Case " + uses.length + " " + u.name.slice(0, 80) }));
  }
  await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), ["gaia.portfolio.v3", stored(uses)["gaia.portfolio.v3"]]);
  await tab.reload(); await go("portfolio");
  const json = await download(() => menu("all", "Download JSON")), csv = await download(() => menu("all", "Download CSV"));
  says(json.name, /^gaia-portfolio-\d{4}-\d\d-\d\d\.json$/); says(csv.name, /^gaia-portfolio-\d{4}-\d\d-\d\d\.csv$/);
  assertValid(json.text);
  assert.ok(csv.text.startsWith("\uFEFF"), "a spreadsheet needs the byte order mark");
  for (const file of [json, csv]) {
    await press("Import");
    await tab.pick(file.name, file.text);
    await page.locator("dialog [role=status]", { hasText: /^12 use cases found\./ }).waitFor();
    await press("replace"); assert.equal(await tab.toast(), "Portfolio replaced by 12 use cases.");
    assert.deepEqual(await tab.rows(), uses, file.name);
  }
  await tab.undo(); assert.equal((await tab.rows()).length, 12);
});

check("a browser set to decimal commas offers both kinds of CSV", { store: stored(THREE.concat(make({ name: "A quarter", cache: 0.25 }))), locale: "de-DE" }, async tab => {
  const { go, menu, download } = tab;
  await go("portfolio");
  const commas = await download(() => menu("all", "CSV with decimal commas")), points = await download(() => menu("all", "CSV with decimal points"));
  says(commas.text, /^\uFEFFname;model;/); says(points.text, /^\uFEFFname,model,/); says(commas.text, /;0,25;/); says(points.text, /,0\.25,/);
  assert.deepEqual(logic.readUsage(commas.text).uses, logic.readUsage(points.text).uses);
});

check("a row that cannot be computed is shown, left out of the totals and can be corrected", { store: stored(THREE.concat(make({ name: "Broken", tokens_out: null, model: "GPT-9" }))) }, async tab => {
  const { go, text, press, page, menu, download } = tab;
  await go("portfolio");
  says(await text(".row:has(h3:text-is('Broken'))"), /“GPT-9” is not in the model database\. Choose another model\./);
  assert.equal(await text("#portfolio-body .callout"), "1 use case without a result. The totals leave it out. The list below says what to correct.");
  says(await text("#portfolio-body .tile"), new RegExp(logic.show("kwh", logic.sumOf(THREE.map(logic.evaluate), "energy_month_kwh").central).replace(".", "\\.")));
  const file = await download(() => menu("all", "Download JSON")), report = JSON.parse(file.text);
  assertValid(file.text); assert.equal(report.use_cases[3].problems.length, 2); says(report.gaps[0], /^“Broken” cannot be computed and is left out of the totals\./);
  await press("edit-row4"); await page.locator("#view-estimate").waitFor();
  assert.deepEqual(await tab.messages(), ["Enter 1 to 1 billion output tokens per request.", "“GPT-9” is not in the model database. Choose another model."]);
  await tab.type("tokens_out", "300"); await press("model"); await page.keyboard.type("luna"); await page.keyboard.press("Enter"); says(await text("#estimate-result"), /Energy grade A/);
});

check("the totals follow the switch between month and year on every view", { store: stored(THREE) }, async ({ go, at, texts, page, reload }) => {
  const want = n => logic.show("kg", n * logic.sumOf(THREE.map(logic.evaluate), "carbon_kg").central);
  await go("portfolio"); says((await texts(".tile"))[1], new RegExp(want(1).replace(".", "\\.")));
  await at("period-year").check(); says((await texts(".tile"))[1], new RegExp(want(12).replace(".", "\\."))); assert.equal((await texts(".tile small"))[0], "Energy per year");
  await go("estimate"); assert.ok(await at("period-year").isChecked()); await reload(); assert.ok(await at("period-year").isChecked(), "after a reload");
});
