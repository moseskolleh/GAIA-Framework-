/* What a person has entered is never lost without a word: Back and Forward,
   Undo, a new use case, Save as new, Delete and a second tab. */
"use strict";
const { ROWS, START, assert, check, linkOf, make, says, stored } = require("./lib.js");

const A = make({ name: "A", requests: 1000 }), B = make({ name: "B", requests: 2000 });
const saved = async tab => (await tab.rows()).map(u => [u.name, u.requests]);
const open = async tab => [await tab.value("name"), Number((await tab.value("requests")).replace(/,/g, ""))];
const back = async (tab, view) => { await tab.page.goBack(); await tab.page.locator("#view-" + view).waitFor(); };
/* The estimate page with these entries, which are in no row of the portfolio. */
const jot = async (tab, name, requests) => { await tab.type("name", name); await tab.type("requests", requests); };
const edit = async (tab, id) => { await tab.go("portfolio"); await tab.press("edit-" + id); await tab.page.locator("#view-estimate").waitFor(); };

check("Back to the portfolio closes neither a new use case nor an open row", { store: stored([A]) }, async tab => {
  const { go, press, page } = tab;
  await go("portfolio"); await press("New use case"); await page.locator("#view-estimate").waitFor();
  await jot(tab, "Idea", 555); await back(tab, "portfolio");
  assert.equal(await page.locator(".toasts span").count(), 0, "nothing was replaced, so there is nothing to say");
  await go("estimate"); assert.deepEqual(await open(tab), ["Idea", 555], "the new use case is still open");
  await edit(tab, "row1"); await tab.type("requests", 1111); await back(tab, "portfolio");
  assert.equal(await tab.text("#portfolio-body .row h3 .tag"), "Open, changes not saved");
  await go("estimate"); assert.deepEqual(await open(tab), ["A", 1111], "the changes to the row are still there");
  assert.deepEqual(await saved(tab), [["A", 1000]]);
});

check("Back to another use case says so, and Undo returns", { store: stored([A, B]) }, async tab => {
  await edit(tab, "row1"); await edit(tab, "row2"); await tab.type("requests", 2222);
  await back(tab, "portfolio"); await back(tab, "estimate");
  assert.deepEqual(await open(tab), ["A", 1000]);
  assert.equal(await tab.toast(), "Another use case is open again. “B” is not saved.");
  await tab.undo(); assert.deepEqual(await open(tab), ["B", 2222], "with what was entered");
  assert.ok(await tab.at("Save changes").isEnabled(), "it is still row B that is edited");
});

check("an estimate that gives way to a row waits until the row is closed", { store: stored([A]) }, async tab => {
  const { press, notice } = tab;
  await jot(tab, "Idea", 555); await edit(tab, "row1");
  assert.equal(await notice(), "You are editing “A” from your portfolio. Stop editing and go back to your estimate");
  await press("stop"); assert.deepEqual(await open(tab), ["Idea", 555]);
  // It also waits while the row turns into a new one.
  await edit(tab, "row1"); await tab.type("requests", 1234); await press("Save as new");
  assert.deepEqual(await saved(tab), [["A", 1000], ["A (2)", 1234]]);
  await press("stop"); assert.deepEqual(await open(tab), ["Idea", 555], "after Save as new");
});

check("Undo of Save as new returns to the row it came from, with its changes", { store: stored([A]) }, async tab => {
  const { press, at, undo, notice } = tab;
  await edit(tab, "row1"); await tab.type("requests", 1234); await press("Save as new"); await undo();
  assert.deepEqual(await saved(tab), [["A", 1000]]); assert.deepEqual(await open(tab), ["A", 1234]);
  says(await notice(), /^You are editing “A” from your portfolio\. Your changes are not saved yet\./);
  assert.ok(await at("Save changes").isEnabled()); await press("Save changes"); assert.deepEqual(await saved(tab), [["A", 1234]]);
  await undo(); assert.deepEqual(await saved(tab), [["A", 1000]], "Undo of Save changes");
  assert.deepEqual(await open(tab), ["A", 1234], "the entries stay, so they can be saved again"); assert.ok(await at("Save changes").isEnabled());
});

check("Undo of an addition gives back the estimate as it was", {}, async tab => {
  const { press, undo, at, notice, go } = tab;
  await tab.type("requests", 555); await press("Add to portfolio"); assert.deepEqual(await open(tab), [START, 555]);
  await undo(); assert.deepEqual([await saved(tab), await open(tab), await notice()], [[], ["", 555], ""], "without the name that the row had got");
  // What was typed after the addition stays.
  await press("Add to portfolio"); await tab.type("requests", 777); await tab.type("name", "Mine"); await undo();
  assert.deepEqual([await saved(tab), await open(tab)], [[], ["Mine", 777]]); assert.ok(await at("Add to portfolio").isVisible());
  await go("portfolio"); await press("Add the current estimate"); assert.deepEqual(await saved(tab), [["Mine", 777]]);
});

check("Undo of New use case opens the old one again, also after something was typed", { store: stored([A]) }, async tab => {
  const { go, press, toast, undo, page } = tab, start = async () => { await go("portfolio"); await press("New use case"); await page.locator("#view-estimate").waitFor(); };
  await jot(tab, "Idea", 555); await start();
  assert.equal(await toast(), "A new use case is open. “Idea” was not in your portfolio."); assert.deepEqual(await open(tab), ["", 10000]);
  await undo(); assert.deepEqual(await open(tab), ["Idea", 555]);
  await start(); await tab.type("requests", 777); await undo();
  assert.deepEqual(await open(tab), ["Idea", 555]); assert.equal(await toast(), "Another use case is open again. “" + START + "” is not saved.");
  await undo(); assert.deepEqual(await open(tab), ["", 777], "and that can be taken back too");
});

check("a row with unsaved changes is not closed without a question", { store: stored([A, B]) }, async tab => {
  const { go, press, asked, answers } = tab, question = "The changes to “A” are not saved. Continue without saving them?";
  await edit(tab, "row1"); await tab.type("requests", 1234); await go("portfolio");
  for (const [key, item] of [["del-row1"], ["New use case"], ["edit-row2"], ["all", "Delete all"]]) {
    answers.push(false); if (item) await tab.menu(key, item); else await press(key);
    assert.deepEqual([asked.splice(0), await saved(tab)], [[question], [["A", 1000], ["B", 2000]]], "“no” after " + (item || key));
  }
  await press("del-row2"); assert.deepEqual([asked, await saved(tab)], [[], [["A", 1000]]], "another row is deleted without a question");
  await go("estimate"); assert.deepEqual(await open(tab), ["A", 1234]);
  answers.push(true); await press("stop"); assert.deepEqual([asked, await open(tab)], [[question], ["", 10000]]);
});

check("a row deleted in another tab stays as an estimate, and the one that waited still waits", { store: stored([A]) }, async tab => {
  const { notices, press, at } = tab;
  await jot(tab, "Idea", 555); await edit(tab, "row1"); await tab.type("requests", 1234);
  const two = await tab.another(); await two.go("portfolio"); await two.press("del-row1"); await at("Add to portfolio").waitFor();
  assert.deepEqual(await notices(), ["“A” was deleted in another tab. What you entered is still here, as an estimate that is not in your portfolio.", "Your estimate “Idea” is still waiting."]);
  assert.deepEqual(await open(tab), ["A", 1234]); await press("stop"); assert.deepEqual(await open(tab), ["Idea", 555]);
  assert.equal(await tab.toast(), "“A” was not in your portfolio."); await tab.undo(); assert.deepEqual(await open(tab), ["A", 1234]);
});

check("a row that another tab has changed is not overwritten without a question", { store: stored([A]) }, async tab => {
  const { press, asked, answers } = tab;
  await edit(tab, "row1"); await tab.type("requests", 1234);
  const two = await tab.another(); await edit(two, "row1"); await two.type("requests", 9); await two.press("Save changes");
  await tab.soon(async () => { answers.length = 0; answers.push(false); await press("Save changes"); assert.equal(asked.length, 1); });
  assert.deepEqual([asked, await saved(tab)], [["“A” has been changed since you opened it here. Replace that version with yours?"], [["A", 9]]]);
  answers.push(true); await press("Save changes"); assert.deepEqual(await saved(tab), [["A", 1234]]);
});

check("a row whose model is not in this version survives a reload and Back", { store: stored([make({ name: "Old", model: "GPT-9", region: "Atlantis" }), B]) }, async tab => {
  const { go, text, at } = tab;
  await edit(tab, "row1"); await tab.page.waitForTimeout(300); await tab.reload();
  says(await text('[data-key="model"]'), /^Model: GPT-9/); assert.ok(await at("Save changes").isDisabled(), "nothing was changed");
  await go("models"); await back(tab, "estimate"); says(await text('[data-key="model"]'), /^Model: GPT-9/, "after Back");
  await edit(tab, "row2"); assert.deepEqual(tab.asked, [], "no question about changes that nobody made");
  await back(tab, "portfolio"); await back(tab, "models").catch(() => {}); assert.deepEqual((await tab.rows())[0].model, "GPT-9");
});

check("two tabs share the alternatives of a comparison", {}, async one => {
  const two = await one.another(), ids = tab => tab.page.locator('.matrix [data-key^="model-"]').count();
  await one.go("compare"); await two.go("compare"); await one.press("tip-copy"); await two.soon(async () => assert.equal(await ids(two), 1, "the second tab shows it at once"));
  await two.press("tip-copy"); await one.soon(async () => assert.equal(await ids(one), 2, "neither tab has replaced the list of the other"));
  assert.equal((await one.stored("gaia.compare.v1")).length, 2);
});

check("a notice leaves with its reason, or when it is put away", {}, async tab => {
  const { visit, notice, press, page, go } = tab, link = requests => linkOf(make({ name: "Shared", model: "GPT-9", requests }));
  const said = "The link names the model “GPT-9”, which is not in this version. “" + START + "” is used instead.", there = () => page.waitForFunction(() => /GPT-9/.test(document.querySelector("#view-estimate .notices").innerText));
  await visit(link(10)); await there(); assert.equal(await notice(), said);
  await press("Dismiss"); assert.equal(await notice(), "");
  await visit("#data"); await page.locator("#view-data").waitFor(); await visit(link(20)); await there(); await press("Add to portfolio"); assert.equal(await notice(), "You are editing “Shared” from your portfolio. Stop editing and start a new estimate", "a row of its own has no link to explain");
  await visit(link(30)); await there(); await go("compare"); await go("estimate"); assert.equal(await notice(), "", "it does not follow through the views");
});

check("a portfolio that cannot be read is set aside, also when something is added first", { store: { [ROWS]: "{broken" } }, async tab => {
  const { press, undo, go, text, download } = tab;
  await jot(tab, "New", 555); await press("Add to portfolio"); assert.deepEqual(await saved(tab), [["New", 555]]); await undo(); assert.deepEqual(await saved(tab), []);
  await go("portfolio"); says(await text("#portfolio-body"), /^The stored portfolio could not be read\. Its text is set aside in this browser\./);
  assert.equal((await download(() => press("Download the text"))).text, "{broken");
  await press("Remove it"); assert.ok(!/could not be read/.test(await text("#portfolio-body"))); await tab.reload(); assert.equal(await tab.stored("gaia.portfolio.unreadable"), "");
});

const FULL = () => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (window.full !== false) throw new DOMException("full", "QuotaExceededError"); set.call(this, k, v); }; };
check("the warning about a full storage ends when there is room again", { script: FULL }, async tab => {
  const { press, go, page, text } = tab, warns = async () => /^This browser could not store your portfolio\./.test(await text("#portfolio-body"));
  await tab.type("name", "One"); await press("Add to portfolio"); await go("portfolio"); assert.ok(await warns());
  await page.evaluate(() => { window.full = false; }); await page.locator('[aria-label="Duplicate One"]').click();
  assert.ok(!await warns()); assert.deepEqual(await saved(tab), [["One", 10000], ["One (2)", 10000]], "the storage holds the rows that it had refused");
});

check("Back closes an open explanation", {}, async tab => {
  const { go, press, page } = tab;
  await go("models"); await go("estimate"); await page.locator("#estimate-result .term").first().click(); await page.locator("#explain").waitFor();
  await back(tab, "models"); assert.equal(await page.locator("#explain").count(), 0);
});

check("Back closes an open dialog, which belongs to the view behind it", { store: stored([A]) }, async tab => {
  const { go, press, page } = tab, dialogs = page.locator("dialog[open]");
  await go("portfolio"); await go("estimate"); const model = await tab.text("[data-key=model]");
  await press("model"); await dialogs.waitFor(); await back(tab, "portfolio");
  assert.equal(await dialogs.count(), 0, "the list of models"); assert.equal(await page.evaluate(() => document.activeElement.textContent), "Portfolio");
  await press("Import"); await dialogs.waitFor(); await page.goForward(); await page.locator("#view-estimate").waitFor();
  assert.equal(await dialogs.count(), 0, "the import"); assert.equal(await tab.text("[data-key=model]"), model); assert.deepEqual(await saved(tab), [["A", 1000]]);
});

check("Back from an open dialog to a part of a page leaves the focus at that part", { size: [1366, 768], hash: "#method", store: stored([A]) }, async tab => {
  const { press, page } = tab, at = () => page.evaluate(() => { const n = document.activeElement; return [n.textContent.slice(0, 40), Math.round(n.getBoundingClientRect().top), Math.round(scrollY)]; });
  // Without the mouse, because the tool moves the page before it clicks.
  const leave = async () => { await page.locator('[data-view="portfolio"]').evaluate(n => n.click()); await page.locator("#view-portfolio").waitFor(); };
  await page.locator(".toc a").last().click(); await tab.settled(); const part = await at(); assert.ok(part[2] > 1000 && part[1] > 0 && part[1] < 300, "the last part stands at the top of the window: " + part);
  await leave(); await back(tab, "method"); await tab.soon(async () => assert.deepEqual(await at(), part, "without a dialog"));
  await leave(); await press("Import"); await page.locator("dialog[open]").waitFor(); await back(tab, "method"); await tab.settled(); assert.deepEqual(await at(), part, "with a dialog");
});

check("the focus goes on from the place where a dialog or a message was", { store: stored([A, B]) }, async tab => {
  const { press, focused, page, go } = tab;
  await press("model"); await page.getByRole("dialog").waitFor(); await page.keyboard.press("Escape"); assert.equal(await focused(), "model");
  await go("portfolio"); await press("del-row1"); assert.notEqual(await focused(), "body", "after Delete");
  await page.keyboard.press("Tab"); assert.equal(await page.evaluate(() => document.activeElement.textContent), "Undo", "the next Tab leads to Undo");
  await page.keyboard.press("Enter"); assert.notEqual(await focused(), "body", "after Undo"); assert.deepEqual((await saved(tab)).length, 2);
  await press("New use case"); await page.locator("#view-estimate").waitFor(); assert.equal(await page.evaluate(() => document.activeElement.tagName), "H1", "a new use case begins at the heading");
});
