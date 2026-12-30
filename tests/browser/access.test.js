/* Accessibility: the rules of axe-core for WCAG 2.2 AA on every view and every
   dialog. What a person does without a mouse is in keyboard.test.js. */
"use strict";
const fs = require("node:fs");
const { PHONE, VIEWS, assert, check, make, stored } = require("./lib.js");

const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf-8");
const LIST = [make({ name: "Support bot", requests: 420000 }), make({ name: "Agent", model: "GPT-6 Astra", task: "R", tokens_in: 20000, tokens_out: 40000, requests: 900, region: "India", frugality: [false, false, true] })];
const STORE = Object.assign(stored(LIST), { "gaia.compare.v1": LIST.map((use, i) => ({ id: "x" + i, use })) });

const breaches = page => page.evaluate(async () => {
  const got = await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"], rules: { "label-content-name-mismatch": { enabled: true } }, resultTypes: ["violations"] });
  return got.violations.map(v => v.id + ": " + v.nodes.slice(0, 3).map(n => n.target.join(" ") + " (" + ((n.any[0] || n.all[0] || n.none[0] || {}).message || "") + ")").join("; "));
});
/* The dialogs and boxes that open over a view. */
const OVER = [
  ["the list of models", "estimate", tab => tab.press("model")], ["an own figure", "estimate", async tab => { await tab.press("model"); await tab.page.getByRole("button", { name: /Enter my own figure/ }).click(); }],
  ["the Share menu", "estimate", tab => tab.page.locator('details[data-key="export"] > summary').click()], ["an explanation", "estimate", tab => tab.page.locator("#view-estimate button.help").first().click()],
  ["wrong entries", "estimate", async tab => { await tab.type("requests", "abc"); await tab.type("tokens_out", ""); }], ["the import", "portfolio", tab => tab.press("Import")],
  ["a table to import", "portfolio", async tab => { await tab.press("Import"); await tab.page.locator("dialog textarea").fill("model,input tokens,output tokens,requests\nGPT-5.6 Luna,1000000,200000,500\nSomething else,1000,200,5"); await tab.page.locator("dialog [data-key=add]").waitFor(); }],
];
for (const [name, o] of [["in light colours", {}], ["in dark colours", { dark: true }], ["on a phone", { size: PHONE, touch: true }]]) {
  check("axe-core finds nothing on any view " + name, Object.assign({ store: STORE, script: AXE }, o), async tab => {
    for (const view of VIEWS) { await tab.go(view); await tab.settled(); assert.deepEqual(await breaches(tab.page), [], view); }
    await tab.go("portfolio"); await tab.menu("all", "Delete all"); await tab.settled(); assert.deepEqual(await breaches(tab.page), [], "an empty portfolio with a message");
  });
  check("axe-core finds nothing in any dialog " + name, Object.assign({ store: STORE, script: AXE }, o), async tab => {
    for (const [what, view, open] of OVER) { await tab.go(view); await open(tab); await tab.settled(); assert.deepEqual(await breaches(tab.page), [], what); await tab.page.evaluate(() => document.querySelectorAll("dialog").forEach(d => d.close())); await tab.page.keyboard.press("Escape"); }
  });
}
