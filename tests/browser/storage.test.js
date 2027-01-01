/* What the page keeps in the browser: two tabs, old lists, damaged, blocked
   and full storage. */
"use strict";
const fs = require("node:fs");
const { FIRST, ROWS, START, assert, check, fixture, linkOf, logic, make, says, stored } = require("./lib.js");

const names = async tab => (await tab.rows()).map(u => u.name);
const seen = tab => tab.cards();
/* A new use case with this name, as a row of its own. */
const add = async (tab, name) => {
  await tab.go("portfolio"); await tab.press("New use case"); await tab.page.locator("#view-estimate").waitFor();
  await tab.type("name", name); await tab.press("Add to portfolio");
};

check("two open tabs do not overwrite each other's rows", {}, async one => {
  const two = await one.another();
  await one.go("portfolio"); await two.go("portfolio");
  await add(one, "From tab one"); await add(two, "From tab two");
  assert.deepEqual(await names(one), ["From tab one", "From tab two"]);
  await one.go("portfolio"); await one.page.waitForFunction(() => document.querySelectorAll("#portfolio-body .row").length === 2);
  assert.deepEqual((await seen(one)).sort(), ["From tab one", "From tab two"], "the first tab shows the row of the second without a reload");
  assert.equal(await one.text("#portfolio-tally"), "2 , 2 use cases");
});

check("Undo takes back one's own change and leaves the rows of another tab", { store: stored([make({ name: "First" })]) }, async one => {
  const two = await one.another();
  await one.go("portfolio"); await one.press("del-row1"); assert.deepEqual(await names(one), []);
  await add(two, "From tab two");
  await one.undo();
  assert.deepEqual((await names(one)).sort(), ["First", "From tab two"], "undoing a deletion");
  await add(one, "Mine"); await add(two, "Theirs");
  await one.undo();
  assert.deepEqual((await names(one)).sort(), ["First", "From tab two", "Theirs"], "undoing an addition");
});

check("a row that is edited in one tab and deleted in the other is not saved over another row", { store: stored([make({ name: "A" }), make({ name: "B" })]) }, async one => {
  const two = await one.another();
  await one.go("portfolio"); await one.press("edit-row1"); await one.type("requests", "123");
  await two.go("portfolio"); await two.press("del-row1");
  await one.at("Add to portfolio").waitFor();
  assert.equal(await one.notice(), "“A” was deleted in another tab. What you entered is still here, as an estimate that is not in your portfolio.");
  await one.press("Add to portfolio"); assert.deepEqual((await one.rows()).map(u => [u.name, u.requests]), [["B", 10000], ["A", 123]]);
});

check("the portfolio of 2.2 opens, and the old copy stays where it was", { store: { "gaia.portfolio.v2": fs.readFileSync(fixture("gaia-2.2/storage.json"), "utf-8") } }, async tab => {
  const old = JSON.parse(fs.readFileSync(fixture("gaia-2.2/storage.json"), "utf-8"));
  await tab.go("portfolio"); assert.deepEqual((await seen(tab)).sort(), old.map(r => r.name).sort());
  const want = old.map(logic.fromOldRow).map(logic.evaluate), carbon = logic.show("kg", logic.sumOf(want, "carbon_kg").central);
  says((await tab.texts(".tile"))[1], new RegExp("^Carbon, location-based " + carbon.replace(".", "\\.")));
  await add(tab, "New"); assert.deepEqual(await names(tab), old.map(r => r.name).concat("New"));
  assert.deepEqual(await tab.stored("gaia.portfolio.v2"), old, "2.2 still finds its own list");
  await tab.reload(); await tab.go("portfolio"); assert.equal((await seen(tab)).length, 6, "the old list is not added a second time");
});

/* In about one of ten loads Chromium gives a page that was opened as a file an empty
   store or an old one. Here both stores are kept in the name of the window, which
   every reload leaves alone, so the test decides what the page finds. */
const IN_HAND = () => {
  const both = () => Object.assign({ local: {}, tab: {} }, window.name && JSON.parse(window.name));
  for (const [store, part] of [["localStorage", "local"], ["sessionStorage", "tab"]]) {
    const write = change => { const all = both(); change(all[part]); window.name = JSON.stringify(all); };
    Object.defineProperty(window, store, { value: {
      getItem: k => both()[part][k] ?? null, setItem: (k, v) => write(list => { list[k] = String(v); }), removeItem: k => write(list => { delete list[k]; }),
    } });
  }
  window.held = list => { const all = both(), was = all.local; if (list) window.name = JSON.stringify(Object.assign(all, { local: list })); return was; };
};
check("a page opened as a file keeps its portfolio when the browser hands it another store", { file: true, script: IN_HAND }, async tab => {
  const common = (t, list) => t.page.evaluate(l => window.held(l), list), load = async (t, list) => { await common(t, list); await t.reload(); };
  await add(tab, "Old"); const before = await common(tab);
  await load(tab, {}); assert.deepEqual(await names(tab), ["Old"], "an empty store");
  await add(tab, "New"); assert.deepEqual(await names(tab), ["Old", "New"]);
  await load(tab, before); assert.deepEqual(await names(tab), ["Old", "New"], "the store from before, without the last change");
  await tab.go("portfolio"); assert.deepEqual((await seen(tab)).sort(), ["New", "Old"]);
  says(await tab.text("#portfolio-body"), /^You opened this page as a file\. .* reload the page\. Export a copy/);
  const two = await tab.another(); await load(two, await common(tab)); await add(two, "From tab two");
  for (let i = 0; i < 4; i++) await load(tab, {});
  assert.deepEqual(await names(tab), ["Old", "New"], "what this tab knows");
  await load(tab, await common(two)); assert.deepEqual(await names(tab), ["Old", "New", "From tab two"], "a change in another tab is newer, however often this one was loaded since");
  await common(tab, before); await add(tab, "Last"); await tab.reload(); assert.deepEqual(await names(tab), ["Old", "Last"], "what was saved last stays");
});

check("a name of 2.2 that is too long is cut, and the page says so", { hash: "#portfolio", store: { "gaia.portfolio.v2": JSON.stringify([{ name: "N".repeat(150), model: START, task: "S", tIn: 500, tOut: 300, q: 10 }, { name: "Short", model: START, task: "S", tIn: 500, tOut: 300, q: 10 }]) } }, async tab => {
  assert.deepEqual(await tab.notices(), ["1 name in the portfolio of your earlier version had more than 120 characters. The rest is cut off here. The earlier portfolio is still in this browser."]);
  assert.deepEqual((await seen(tab)).map(n => n.length).sort(), [120, 5]); assert.equal((await tab.stored("gaia.portfolio.v2"))[0].name.length, 150);
});

check("damaged and foreign values in the storage do not stop the page", { store: { [ROWS]: "{not json", "gaia.portfolio.v2": "null", "gaia.compare.v1": "{\"a\":1}", "gaia.report.v1": "[]", "gaia.theme": "purple", "gaia.recent.v1": "{\"x\":1}", "gaia.period": "\"week\"" } }, async tab => {
  const { go, text, press, page, download } = tab;
  says(await text("#estimate-result"), /Energy grade A/);
  for (const view of ["compare", "act", "report", "models"]) await go(view);
  await go("portfolio"); says(await text("#portfolio-body"), /^The stored portfolio could not be read\. Its text is set aside in this browser\. Download the text Remove it/);
  assert.equal((await download(() => press("Download the text"))).text, "{not json", "nothing is lost without a copy");
  // A model can still be chosen, although the list of recent models is no list.
  await go("estimate"); await press("model"); await page.keyboard.type("Gemma 4 E2B"); await page.keyboard.press("Enter"); await page.locator("dialog").waitFor({ state: "detached" });
  says(await text('[data-key="model"]'), /^Model: Gemma 4 E2B /);
});

/* JavaScript turns an object into a text by its own toString and valueOf. */
const MUTE = JSON.stringify({ toString: 1, valueOf: 1 }), MUTE_ROWS = '{"version":3,"rows":[{"id":' + MUTE + ',"use":{"name":' + MUTE + ',"model":' + MUTE + ',"task":' + MUTE + ',"tokens_out":' + MUTE + ',"review":' + MUTE + ',"plan":{"cache":' + MUTE + '}}}]}';
check("a stored object that cannot become a text does not stop the page", {
  store: { [ROWS]: MUTE_ROWS, "gaia.compare.v1": '[{"id":' + MUTE + ',"use":{"model":' + MUTE + ',"region":' + MUTE + '}}]', "gaia.report.v1": '{"title":' + MUTE + '}', "gaia.recent.v1": "[" + MUTE + "]", "gaia.period": MUTE },
  script: 'if (!sessionStorage.length) sessionStorage.setItem("gaia.draft", ' + JSON.stringify('{"line":' + MUTE + ',"base":' + MUTE + ',"use":{"model":' + MUTE + '}}') + ")",
}, async tab => {
  says(await tab.text("#estimate-result"), /./); for (const view of ["compare", "portfolio", "act", "report", "models"]) await tab.go(view);
  assert.equal((await seen(tab)).length, 1, "the row is still there");
});

check("rows with foreign or missing fields are cleaned, not thrown away", { store: { [ROWS]: { version: 3, rows: [null, 5, { id: 7, use: { name: "Half", model: "GPT-5.6 Terra", tokens_out: "300", frugality: "yes", evidence: [1, 2], plan: { __proto__: 1, nonsense: true }, extra: "<b>" } }, { id: "x", use: make({ name: "Whole" }) }, {}] } } }, async tab => {
  await tab.go("portfolio");
  const list = await seen(tab); assert.ok(list.includes("Whole") && list.includes("Half"), list.join(", "));
  for (const view of ["estimate", "report", "act"]) await tab.go(view);
});

const BLOCKED = () => { for (const name of ["localStorage", "sessionStorage"]) Object.defineProperty(window, name, { get() { throw new DOMException("denied", "SecurityError"); }, configurable: true }); };
const FULL = () => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (window.full !== false) throw new DOMException("full", "QuotaExceededError"); set.call(this, k, v); }; };
for (const [name, script] of [["blocked", BLOCKED], ["full", FULL]]) {
  check("a " + name + " storage does not stop the page, and the page says that nothing is kept", { script, hash: linkOf(make(FIRST)) }, async tab => {
    const { go, type, press, text, page, menu, download } = tab;
    await type("requests", "20000"); says(await text("#estimate-result"), /2\.52 kWh/);
    const warning = "This browser could not store the portfolio, so export it before you close the tab.";
    await type("name", "Kept in memory"); await press("Add to portfolio"); assert.equal(await tab.toast(), "“Kept in memory” is in your portfolio. " + warning, "the warning stands where the person is");
    await type("name", "Second"); await press("Save as new"); await type("requests", "30000"); await press("Save changes"); assert.equal(await tab.toast(), "Saved “Second” in your portfolio. " + warning);
    await go("portfolio"); assert.deepEqual((await seen(tab)).sort(), ["Kept in memory", "Second"]);
    says(await text("#portfolio-body"), /^This browser could not store your portfolio\. It is lost when you close the tab, so export it first\./);
    assert.equal(JSON.parse((await download(() => menu("all", "Download JSON"))).text).use_cases.length, 2);
    await page.locator('[aria-label="Delete Second"]').click(); await tab.undo(); assert.equal((await seen(tab)).length, 2);
    for (const view of ["compare", "act", "report", "models", "method", "data"]) await go(view);
    await go("report"); await type("meta-organisation", "Acme"); says(await text("#report-body .document"), /Kept in memory/);
    await go("compare"); await press("tip-copy"); await page.locator(".matrix").waitFor();
    await go("estimate"); await press("model"); await page.keyboard.type("Luna"); await page.keyboard.press("Enter"); says(await text('[data-key="model"]'), /GPT-5\.6 Luna/);
  });
  check("a portfolio that a " + name + " storage did not take is not lost without a question", { script }, async tab => {
    await tab.type("name", "Bot"); await tab.reload(); assert.deepEqual(tab.asked, [], "nothing to lose yet");
    await add(tab, "Bot"); tab.answers.push(true); await tab.reload(); assert.deepEqual(tab.asked, ["beforeunload"]);
  });
  check("the theme and the period can be switched with a " + name + " storage", { script }, async ({ page, at }) => {
    const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
    assert.equal(await theme(), "light"); await page.locator("#theme").click(); await page.locator("#theme").click();
    assert.equal(await theme(), "dark", "two presses lead from the system by light to dark"); says(await page.locator("#theme").getAttribute("aria-label"), /^Colours: dark\./);
    await at("period-year").check(); assert.ok(await page.locator("#estimate-result th", { hasText: "Per year" }).isVisible());
  });
}

/* The address has room for a portfolio of so many characters. The other pages of the same address fill the rest. */
const ROOM = most => "(" + (max => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === "gaia.portfolio.v3" && v.length > max) throw new DOMException("full", "QuotaExceededError"); set.call(this, k, v); }; }) + ")(" + most + ")";
const SHORT = [make({ name: "First" }), make({ name: "From two" })], LONG = make({ name: "Long", evidence: ["a", "b", "c"].map(x => x.repeat(400)) });
check("what a second tab stores is not lost when the first one had no room", { store: stored(SHORT.slice(0, 1)), script: ROOM(JSON.stringify(stored(SHORT)[ROWS]).length + 400) }, async one => {
  const two = await one.another(), list = async tab => (await seen(tab)).sort(), warned = tab => tab.page.locator("#portfolio-body .callout.warn").count();
  await one.visit(linkOf(LONG)); await one.soon(async () => assert.equal(await one.value("name"), "Long")); await one.press("Add to portfolio"); await one.go("portfolio");
  assert.deepEqual([await names(one), await list(one), await warned(one)], [["First"], ["First", "Long"], 1], "the first tab goes on with what it could not store");
  await add(two, "From two"); assert.deepEqual(await names(two), ["First", "From two"]);
  await one.soon(async () => assert.deepEqual(await list(one), ["First", "From two", "Long"], "it shows what the other tab has stored since"));
  await one.press("copy-row1"); assert.deepEqual([await names(one), await list(one)], [["First", "From two"], ["First", "First (2)", "From two", "Long"]], "and keeps it with the next step");
  await two.go("portfolio"); await two.press("del-row1"); await one.soon(async () => assert.deepEqual(await list(one), ["First (2)", "From two", "Long"], "a row that the other tab has deleted is gone here too"));
  await one.page.locator('[aria-label="Delete First (2)"]').click(); await one.page.locator('[aria-label="Delete Long"]').click();
  assert.deepEqual([await names(one), await list(one), await warned(one)], [["From two"], ["From two"], 0], "with room again both tabs hold the same");
  await two.soon(async () => assert.deepEqual(await list(two), ["From two"]));
});

check("a portfolio that cannot be read is gone for good once it is removed", { store: { [ROWS]: "{broken" }, hash: "#portfolio" }, async tab => {
  const { press, page, reload } = tab, notes = () => page.locator("#portfolio-body .callout").count();
  assert.equal(await notes(), 1); await press("Remove it"); assert.equal(await notes(), 0); await reload(); assert.equal(await notes(), 0, "after a reload");
  await add(tab, "New"); await tab.go("portfolio"); assert.deepEqual([await names(tab), await notes()], [["New"], 0]);
  // With rows beside it only the note goes.
  await page.evaluate(k => { localStorage.setItem(k, "{broken"); }, ROWS); await reload(); await add(tab, "Next"); await tab.go("portfolio"); assert.equal(await notes(), 1);
  await press("Remove it"); await reload(); assert.deepEqual([await names(tab), await notes()], [["Next"], 0]);
});

check("an empty portfolio does not ask for an export because nothing can be stored", { script: BLOCKED, hash: "#portfolio" }, async tab => {
  const notes = () => tab.page.locator("#portfolio-body .callout").count();
  assert.equal(await notes(), 0, "on the first visit"); await add(tab, "Bot"); await tab.go("portfolio"); assert.equal(await notes(), 1);
  await tab.menu("all", "Delete all"); assert.deepEqual([await tab.toast(), await notes()], ["Deleted 1 use case.", 0]);
});

check("what is stored is what the person entered and nothing else", {}, async tab => {
  await add(tab, "One"); await tab.go("report"); await tab.type("meta-title", "T"); await tab.go("compare"); await tab.press("tip-copy");
  const keys = await tab.page.evaluate(() => Object.keys(localStorage).sort());
  assert.deepEqual(keys, ["gaia.compare.v1", "gaia.portfolio.v3", "gaia.report.v1"]);
  assert.deepEqual(await tab.page.evaluate(() => Object.keys(sessionStorage).sort()), ["gaia.draft"]);
});

check("leaving the page with unsaved changes asks first, otherwise it does not", { store: stored([make({ name: "A" })]) }, async tab => {
  const { go, press, type, page, asked, answers } = tab;
  await type("requests", "5"); await tab.reload(); assert.deepEqual(asked, [], "a new estimate is kept as a draft");
  await go("portfolio"); await press("edit-row1"); await tab.reload(); assert.deepEqual(asked, [], "nothing changed yet");
  await type("requests", "77"); await page.waitForTimeout(300); answers.push(true); await tab.reload(); assert.deepEqual(asked, ["beforeunload"]);
  assert.equal(await tab.value("requests"), "77", "the draft is there again, and so is the row it belongs to"); assert.ok(await tab.at("Save changes").isEnabled());
});

check("a row that is open while a new version of the page comes out is not called unsaved", { store: stored([make({ name: "A" })]) }, async tab => {
  // What a tab of version 2.3.0 has left behind.
  const age = async () => {
    await tab.page.waitForTimeout(300);
    await tab.page.evaluate(() => {
      const draft = JSON.parse(sessionStorage.getItem("gaia.draft"));
      sessionStorage.setItem("gaia.draft", JSON.stringify(Object.assign(draft, { base: draft.base.replace(/&v=[^&]*$/, "&v=2.3.0") })));
    });
  };
  await tab.go("portfolio"); await tab.press("edit-row1"); await age(); await tab.reload();
  assert.equal(await tab.notice(), "You are editing “A” from your portfolio. Stop editing and start a new estimate");
  await tab.reload(); assert.deepEqual(tab.asked, [], "nothing was changed, so nothing is asked");
  await tab.type("requests", "77"); await age(); tab.answers.push(true); await tab.reload();
  says(await tab.notice(), /Your changes are not saved yet\./, "a real change is still announced");
  await tab.press("Save changes"); assert.deepEqual((await tab.rows()).map(u => u.requests), [77]);
  assert.deepEqual(tab.asked, ["beforeunload"], "and saved without another question");
});

const OWN_22 = { name: "A", model: logic.D.custom_model, task: "S", region: "Global average", facility: "Unknown (API default)", tIn: 500, tOut: 300, q: 10000 };
check("a row of 2.2 with an own model is not called unsaved after a reload", { store: { "gaia.portfolio.v2": JSON.stringify([OWN_22]) } }, async tab => {
  await tab.go("portfolio"); await tab.page.locator('[data-key^="edit-"]').click(); await tab.page.waitForTimeout(300);
  for (let i = 0; i < 2; i++) { await tab.reload(); assert.equal(await tab.notice(), "You are editing “A” from your portfolio. Stop editing and start a new estimate"); }
  assert.deepEqual(tab.asked, []);
});

check("a row that another tab has changed is not replaced without a question, also after a reload", { store: stored([make({ name: "A" })]) }, async one => {
  const two = await one.another(), requests = async () => (await one.rows()).map(u => u.requests);
  await one.go("portfolio"); await one.press("edit-row1"); await one.type("requests", "77"); await one.page.waitForTimeout(300);
  await two.go("portfolio"); await two.press("edit-row1"); await two.type("requests", "500"); await two.press("Save changes");
  assert.deepEqual(await requests(), [500]);
  one.answers.push(true, false); await one.reload(); await one.press("Save changes");
  assert.deepEqual(one.asked, ["beforeunload", "“A” has been changed since you opened it here. Replace that version with yours?"]);
  assert.deepEqual(await requests(), [500], "the answer was no");
});
