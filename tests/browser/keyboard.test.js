/* Work without a mouse and without sight: every stop of the Tab key, dialogs,
   forced colours, and the sentences that a screen reader reads out. */
"use strict";
const { DESKTOP, PHONE, VIEWS, WORLD, assert, check, linkOf, make, says, stored } = require("./lib.js");

const LIST = [make({ name: "Support bot", requests: 420000 }), make({ name: "Agent", model: "GPT-6 Astra", task: "R", tokens_in: 20000, tokens_out: 40000, requests: 900, region: "India", frugality: [false, false, true] })];
const STORE = Object.assign(stored(LIST), { "gaia.compare.v1": LIST.map((use, i) => ({ id: "x" + i, use })) });

/* What the control with the focus shows: whether any part of it can be seen,
   whether it is marked, and what it is called. */
const stop = () => {
  const n = document.activeElement;
  if (!n || n === document.body) return null;
  const r = n.getBoundingClientRect(), own = n.closest("label, .field, .choices") || n, marked = x => { const c = getComputedStyle(x); return c.outlineStyle !== "none" && parseFloat(c.outlineWidth) > 0 || c.boxShadow !== "none"; };
  let seen = 0;
  for (let i = 1; i < 6; i++) for (let j = 1; j < 4; j++) { const top = document.elementFromPoint(r.left + r.width * i / 6, r.top + r.height * j / 4); if (top && (n.contains(top) || top.contains(n) && top !== document.body && !top.matches("main, .view") || own !== n && own.contains(top))) seen++; }
  n.dataset.stop = n.dataset.stop || String(document.querySelectorAll("[data-stop]").length + 1);
  return { id: n.dataset.stop, name: n.getAttribute("data-key") || n.getAttribute("aria-label") || n.innerText.slice(0, 30) || n.tagName, seen: seen > 0, marked: marked(n) || !!n.nextElementSibling && marked(n.nextElementSibling) };
};
for (const [size, views] of [[DESKTOP, VIEWS], [[1000, 500], ["estimate", "act", "models"]], [PHONE, ["estimate", "compare", "portfolio", "act"]]]) {
  check("every stop of the Tab key can be seen and is marked, at " + size.join(" x "), { store: STORE, size }, async ({ page, go }) => {
    for (const view of views) {
      await go(view); await page.locator("[data-skip]").focus(); const seen = new Set();
      for (let i = 0; i < 300; i++) {
        await page.keyboard.press("Tab"); const at = await page.evaluate(stop);
        if (!at || seen.has(at.id)) break;
        seen.add(at.id); assert.deepEqual([at.seen, at.marked], [true, true], view + ": the control “" + at.name + "” is hidden or has no mark");
      }
      assert.ok(seen.size > 15, view + " has " + seen.size + " stops");
    }
  });
}

check("a focused dot of the chart is marked in forced colours too", { forced: true, hash: "#models" }, async ({ page }) => {
  await page.locator(".strip .srow .mdot").first().focus(); await page.keyboard.press("ArrowRight");
  const look = () => page.evaluate(() => { const c = getComputedStyle(document.activeElement); return [document.activeElement.className.includes("mdot"), c.outlineStyle, parseFloat(c.outlineWidth) >= 2]; });
  assert.deepEqual(await look(), [true, "solid", true]);
});

check("a dialog keeps the focus inside, closes with Escape and gives the focus back", {}, async tab => {
  const { page, press, go, focused } = tab, inside = () => page.evaluate(() => !!document.activeElement.closest("dialog"));
  for (const [view, key] of [["estimate", "model"], ["portfolio", "Import"]]) {
    await go(view); await press(key); assert.ok(await inside(), key + " moves the focus into the dialog");
    for (let i = 0; i < 12; i++) { await page.keyboard.press(i % 2 ? "Shift+Tab" : "Tab"); await page.keyboard.press("Tab"); assert.ok(await inside() || await page.evaluate(() => document.activeElement === document.body), "the page behind cannot be reached"); }
    await page.keyboard.press("Escape"); assert.equal(await focused(), key);
  }
});

check("a screen reader hears one sentence when the typing stops, and the mistake first", { hash: linkOf(make(WORLD)) }, async ({ page, type, at, soon, go, press }) => {
  const live = () => page.evaluate(() => document.getElementById("live").textContent), heard = pattern => soon(async () => says(await live(), pattern));
  await at("requests").focus(); await page.keyboard.press("ControlOrMeta+a"); await page.keyboard.type("250000", { delay: 20 });
  await heard(/^Grade A\. 0\.126 Wh per request\. 14\.9 kg CO₂e per month\. Fit for purpose: not assessed\.$/);
  await type("requests", "many"); await heard(/^“many” is not a number\. Write it like 10,000 or 250k\. Grade A\./);
  await type("requests", "10"); await go("compare"); await press("tip-copy"); const id = (await page.locator(".matrix [data-key^=model-]").first().getAttribute("data-key")).slice(6);
  await heard(/^Option 1: energy no change, carbon no change, water no change, grade A, /); await at("region-" + id).selectOption("Norway"); await heard(/^Option 1: energy no change, carbon −[\d.]+%, water −[\d.]+%, grade A, /);
  assert.equal(await page.locator("[aria-live], [role=status]").evaluateAll(list => list.filter(n => n.checkVisibility() && n.innerText.length > 400).length), 0, "no region reads out a whole view");
});
