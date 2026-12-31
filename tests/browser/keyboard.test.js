/* Work without a mouse and without sight: every stop of the Tab key, dialogs,
   forced colours, and the sentences that a screen reader reads out. */
"use strict";
const { BIG, DESKTOP, FIRST, PHONE, VIEWS, assert, check, linkOf, logic, make, says, stored } = require("./lib.js");

const LIST = [make({ name: "Support bot", requests: 420000 }), make({ name: "Agent", model: "GPT-6 Astra", task: "R", tokens_in: 20000, tokens_out: 40000, requests: 900, region: "India", frugality: [false, false, true] })];
const STORE = Object.assign(stored(LIST), { "gaia.compare.v1": LIST.map((use, i) => ({ id: "x" + i, use })) });

/* What the control with the focus shows: whether any part of it can be seen,
   whether it is marked, and what it is called. A heading from which the next Tab
   goes on is a place and no control, so it has no mark. */
const stop = async () => {
  // Where the page has moved, the bar with the result comes or goes one frame later.
  if (window.wasAt !== scrollY) await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  window.wasAt = scrollY;
  const n = document.activeElement;
  if (!n || n === document.body) return null;
  const r = n.getBoundingClientRect(), own = n.closest("label, .field, .choices") || n, marked = x => { const c = getComputedStyle(x); return c.outlineStyle !== "none" && parseFloat(c.outlineWidth) > 0 || c.boxShadow !== "none"; };
  let seen = 0;
  for (let i = 1; i < 6; i++) for (let j = 1; j < 4; j++) { const top = document.elementFromPoint(r.left + r.width * i / 6, r.top + r.height * j / 4); if (top && (n.contains(top) || top.contains(n) && top !== document.body && !top.matches("main, .view") || own !== n && own.contains(top))) seen++; }
  n.dataset.stop = n.dataset.stop || String(document.querySelectorAll("[data-stop]").length + 1);
  return { id: n.dataset.stop, name: n.getAttribute("data-key") || n.getAttribute("aria-label") || n.innerText.slice(0, 30) || n.tagName, seen: seen > 0, marked: n.tabIndex < 0 || marked(n) || !!n.nextElementSibling && marked(n.nextElementSibling) };
};
/* A message with Undo goes after 20 seconds, too soon for all the stops. */
const STAYS = () => { const later = window.setTimeout; window.setTimeout = (f, ms, ...rest) => later(f, ms > 5000 ? 1e8 : ms, ...rest); };
const LOW = [1000, 500], FORMS = ["estimate", "compare", "portfolio", "act"];
for (const [size, views, message] of [[DESKTOP, VIEWS], [LOW, ["estimate", "act", "models"]], [PHONE, FORMS], [PHONE, FORMS, true], [[844, 390], FORMS, true], [LOW, FORMS, true]]) {
  check("every stop of the Tab key can be seen and is marked, at " + size.join(" x ") + (message ? " with a message open" : ""), { store: STORE, size, script: message && STAYS }, async ({ page, go }) => {
    for (const view of views) {
      if (message) { await go("portfolio"); await page.locator('[aria-label="Duplicate Support bot"]').click(); await page.mouse.move(2, 2); }
      await go(view); await page.locator("[data-skip]").focus(); const seen = new Set();
      for (let i = 0; i < 300; i++) {
        await page.keyboard.press("Tab"); const at = await page.evaluate(stop);
        if (!at || seen.has(at.id)) break;
        seen.add(at.id); assert.deepEqual([at.seen, at.marked], [true, true], view + ": the control “" + at.name + "” is hidden or has no mark");
      }
      assert.ok(seen.size > 15, view + " has " + seen.size + " stops"); assert.equal(await page.locator(".toast").count(), message ? 1 : 0);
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

check("a screen reader hears one sentence when the typing stops, and the mistake first", { hash: linkOf(make(FIRST)) }, async ({ page, type, at, soon, go, press }) => {
  const live = () => page.evaluate(() => document.querySelector("body > .messages .live").textContent), heard = pattern => soon(async () => says(await live(), pattern));
  await at("requests").focus(); await page.keyboard.press("ControlOrMeta+a"); await page.keyboard.type("250000", { delay: 20 });
  await heard(/^Grade A\. 0\.126 Wh per request\. 14\.9 kg CO₂e per month\. Fit for purpose: not assessed\.$/);
  await type("requests", "many"); await heard(/^“many” is not a number\. Write it like 10,000 or 250k\. Grade A\./);
  await type("requests", "10"); await go("compare"); await press("tip-copy"); const id = (await page.locator(".matrix [data-key^=model-]").first().getAttribute("data-key")).slice(6);
  await heard(/^Option 1: energy no change, carbon no change, water no change, grade A, /); await at("region-" + id).selectOption("Norway"); await heard(/^Option 1: energy no change, carbon −[\d.]+%, water −[\d.]+%, grade A, /);
  assert.equal(await page.locator("[aria-live], [role=status]").evaluateAll(list => list.filter(n => n.checkVisibility() && n.innerText.length > 400).length), 0, "no region reads out a whole view");
});

/* The control with the focus, and "out of sight" when nobody can see it. */
const where = tab => tab.page.evaluate(() => {
  const n = document.activeElement, r = n.getBoundingClientRect(), bar = document.querySelector("header.site").getBoundingClientRect().bottom;
  const name = n === document.body ? "nothing" : n.closest("summary") ? "menu " + n.closest("details").dataset.key : n.getAttribute("data-key") || n.getAttribute("aria-label") || n.innerText;
  return name.replace(/\s+/g, " ").trim() + (r.bottom <= bar || r.top >= innerHeight ? ", out of sight" : "");
});
const keys = async (tab, ...list) => { for (const k of list) await tab.page.keyboard.press(k); await tab.settled(); return where(tab); };
/* Presses a control with the Enter key, as a person does who has reached it. */
const enter = async (tab, node) => { await node.focus(); await tab.page.keyboard.press("Shift"); return keys(tab, "Enter"); };

check("the focus stays in sight after a step, on the way through its message and after Undo", { size: [1366, 768], store: stored(LIST) }, async tab => {
  const { page, at, go, type } = tab, around = ["Tab", "Tab", "Tab"], item = (menu, name) => page.locator('details[data-key="' + menu + '"]').getByRole("button", { name });
  await type("name", "Bot");
  assert.equal(await enter(tab, at("Add to portfolio")), "Save changes", "the button that takes its place"); assert.equal(await keys(tab, "Enter"), "Save changes", "it has nothing to do yet"); assert.equal((await tab.rows()).length, 3);
  assert.deepEqual([await keys(tab, "Tab"), await keys(tab, "Tab"), await keys(tab, "Tab")], ["Undo", "Close message", "Save changes"]);
  await type("requests", 555); assert.equal(await enter(tab, at("Save changes")), "Save changes"); assert.equal(await tab.toast(), "Saved “Bot” in your portfolio."); assert.equal(await keys(tab, ...around), "Save changes");
  await at("Compare").focus(); assert.equal(await keys(tab, "Tab", "Enter", "Tab", "Enter"), "menu export", "a choice in a menu leads back to the menu"); await tab.soon(async () => says(await tab.toast(), /^Link copied\./));
  await page.evaluate(() => scrollTo(0, 0)); assert.equal(await enter(tab, at("stop")), await tab.text("#view-estimate h1"), "the note about the row is gone, so the title has the focus");
  await go("act"); await at("which").selectOption("row1"); await at("take-batch").check(); assert.equal(await enter(tab, at("Save changes")), "Save changes"); assert.equal(await keys(tab, ...around), "Save changes");
  await go("report"); await page.locator('details[data-key="report"] summary').focus(); await keys(tab, "Enter"); assert.equal(await enter(tab, item("report", /JSON/)), "menu report");
  await go("portfolio"); await page.evaluate(() => scrollTo(0, document.body.scrollHeight)); const last = (await page.locator('[data-key^="del-"]').last().getAttribute("data-key"));
  says(await enter(tab, at(last)), /^edit-(?!.*out of sight)/, "the next row has the focus"); says(await keys(tab, ...around), /^edit-(?!.*out of sight)/, "and gets it back"); await enter(tab, page.getByRole("button", { name: "Undo" })); assert.equal(await where(tab), last, "after Undo the row is there again");
  await page.locator('details[data-key="all"] summary').focus(); await keys(tab, "Enter"); assert.equal(await enter(tab, item("all", "Delete all")), "Portfolio"); assert.equal(await keys(tab, "Tab", "Enter"), "menu all"); assert.equal((await tab.rows()).length, 3);
});

check("a step on Compare and in the list of models leaves the page and the focus where they are", { size: [1366, 768], hash: linkOf(make({ model: BIG })), store: { "gaia.compare.v1": [{ id: "x1", use: make({ requests: 1 }) }] } }, async tab => {
  await tab.go("compare"); const { page, at, go, focused } = tab, down = () => page.evaluate(() => Math.round(scrollY)), remove = page.locator('[data-key^="remove-"]');
  // where() says whether the control is in sight. More rows can make the rows above them higher, so the page may go down.
  const step = async (node, key) => { await node.scrollIntoViewIfNeeded(); await tab.settled(); const was = await down(), to = await enter(tab, node); assert.ok(await down() > was - 200, (key || to) + ": the page went from " + was + " to " + await down()); return to; };
  assert.equal(await step(at("tip-copy")), "tip-copy", "the button of the next copy"); assert.equal(await remove.count(), 2);
  assert.equal(await step(at("tip-right_size"), "a suggestion"), "Add an alternative", "the suggestion has gone, its heading has the focus"); assert.equal(await remove.count(), 3);
  const ids = await remove.evaluateAll(list => list.map(n => n.dataset.key));
  assert.equal(await step(remove.nth(1), "Remove"), ids[2], "the option that takes its place"); assert.deepEqual([await keys(tab, "Tab"), await keys(tab, "Enter")], ["Undo", ids[1]], "after Undo the option is there again");
  await enter(tab, remove.nth(2)); assert.equal(await focused(), ids[1], "the option before the last one"); await enter(tab, remove.nth(1)); assert.equal(await enter(tab, remove.nth(0)), "Choose an alternative to begin", "none is left");
  await go("models"); const name = await step(at("all-models"), "Show all"), rows = await page.locator("tr[data-model]").evaluateAll(list => list.map(r => r.dataset.model));
  assert.equal(name, "open-" + rows[40], "the first of the new rows"); assert.equal(rows.length, logic.CURRENT.length);
});

check("the first alternative on Compare leads to the top of what is new, and a press with the mouse moves nothing", { hash: linkOf(make({ model: BIG })), store: { "gaia.compare.v1": [] } }, async tab => {
  await tab.go("compare"); const { page, at, press, settled } = tab, chart = page.locator("#compare-chart");
  for (const [width, height] of [[1366, 768], PHONE]) for (const key of ["tip-copy", "tip-right_size"]) {
    await page.setViewportSize({ width, height }); await page.evaluate(() => scrollTo(0, 0)); assert.equal(await enter(tab, at(key)), await tab.text("#view-compare h1"));
    assert.ok(await chart.evaluate(n => { const r = n.getBoundingClientRect(); return r.top > 0 && r.top < innerHeight - 100; }), "the new chart is in sight at " + width + " px");
    await page.locator('[data-key^="remove-"]').click(); await at(key).evaluate(n => { n.scrollIntoView({ block: "center" }); }); await settled();
    // New buttons appear above the chips. Where they are out of sight, the browser scrolls by their height, so that what is in sight stays.
    const place = () => page.locator("#compare-body").evaluate(n => [scrollY, n.getBoundingClientRect().top]), was = await place(); await press(key); await settled(); const now = await place();
    assert.ok(was.some((x, i) => Math.abs(x - now[i]) <= 1), "with the mouse the page stays: " + was + " and " + now); await page.locator('[data-key^="remove-"]').click();
  }
});

/* Every stop of the Tab key, once around the page or the dialog, that nobody can see. */
async function hiddenStops(page, ...keys) {
  const out = [];
  for (const key of keys) {
    const seen = new Set(); await page.evaluate(() => document.querySelectorAll("[data-stop]").forEach(n => { delete n.dataset.stop; }));
    for (let i = 0; i < 200; i++) {
      await page.keyboard.press(key); const at = await page.evaluate(stop);
      // From the last control of a dialog the browser goes to its own buttons first.
      if (!at) continue; if (seen.has(at.id)) break;
      seen.add(at.id); if (!at.seen) out.push(key + ": " + at.name);
    }
    assert.ok(seen.size > 5, seen.size + " stops");
  }
  return out;
}
const THINKS = logic.CURRENT.find(m => m.reasoning === "always").model;
for (const [size, font] of [[[320, 568], 16], [PHONE, 16], [[390, 700], 24]]) {
  check("a long message hides no stop of the Tab key, at " + size.join(" x ") + " with a text size of " + font + " px", { size, font, script: STAYS }, async ({ page, press }) => {
    await press("model"); await page.keyboard.type(THINKS); await page.keyboard.press("Enter"); await page.locator("dialog").waitFor({ state: "detached" });
    assert.ok(await page.locator(".toast span").evaluate(n => n.getClientRects().length && n.offsetHeight > 2.5 * parseFloat(getComputedStyle(n).lineHeight)), "the message has three lines or more");
    await page.locator("[data-skip]").focus(); assert.deepEqual(await hiddenStops(page, "Tab"), []); await page.locator("footer.site a").last().focus(); assert.deepEqual(await hiddenStops(page, "Shift+Tab"), []);
  });
}
check("the bar with the result covers nothing that has the focus when it comes up", { size: PHONE }, async ({ page, settled }) => {
  // A window so high that a link is at its lower edge when the result leaves it at the upper one.
  const link = page.locator('#view-estimate .hint a[href="#act"]'), bar = page.locator("#minibar"), bottom = what => what.evaluate(n => n.getBoundingClientRect().bottom), end = () => bottom(page.locator("#estimate-result"));
  const below = await bottom(link) - await end(), roll = async to => { await page.evaluate(y => scrollBy(0, y), await end() - to); await settled(); };
  await page.setViewportSize({ width: PHONE[0], height: Math.round(below + 100) });
  for (const keys of [true, false]) {
    if (keys) { await page.keyboard.press("Tab"); await link.focus(); } else await page.mouse.click(2, 200);
    await roll(95); assert.equal(await bar.isVisible(), false); await roll(65); assert.equal(await bar.isVisible(), true);
    if (!keys) { assert.ok(Math.abs(await end() - 65) <= 1, "without the keyboard nothing moves"); continue; }
    assert.ok(await link.evaluate(n => n === document.activeElement && n.getBoundingClientRect().bottom <= document.getElementById("minibar").getBoundingClientRect().top), "the link is above the bar");
    // What someone has scrolled away from does not call the page back.
    await roll(95); assert.equal(await bar.isVisible(), false); await roll(-600); assert.deepEqual([await bar.isVisible(), Math.round(await end())], [true, -600]);
  }
});
for (const size of [DESKTOP, [1024, 768], PHONE]) {
  check("the page goes where it is scrolled to, whatever has the focus, at " + size.join(" x "), { size }, async ({ page, at, settled }) => {
    const more = page.locator('details[data-key="more"] > summary'), last = at("requests_per_outcome"), card = page.locator("#estimate-result"), y = () => page.evaluate(() => scrollY);
    await more.click(); await page.mouse.move(size[0] / 3, size[1] / 2);
    // "See result" in the bar gives the focus to the card, which can be higher than the window.
    await card.evaluate(n => { n.tabIndex = -1; });
    for (const [control, name] of [[last, "a field"], [more, "a summary"], [card, "the result"]]) for (const keys of [false, true]) for (const way of [1, -1]) {
      await page.keyboard.press("Tab"); await control.focus();
      // The result leaves the window while the control is still at its edge.
      await control.evaluate((n, way) => { const r = n.getBoundingClientRect(); scrollBy(0, way > 0 ? r.bottom - 240 : r.top - innerHeight + 240); }, way);
      let back = 0, on = -1;
      // The browser moves on for a moment after an arrow key.
      for (let still = 0; still < 5;) { await settled(); const now = await y(); still = now === on ? still + 1 : 0; on = now; }
      for (let i = 0; i < 12; i++) {
        if (keys && control === last) break;      // there the arrow keys change the number
        if (keys) await page.keyboard.press(way > 0 ? "ArrowDown" : "ArrowUp"); else await page.mouse.wheel(0, way * 25);
        await settled(); await settled(); const now = await y(); back = Math.max(back, (on - now) * way); on = now;
      }
      assert.ok(back <= 2, name + (keys ? ", with the arrow keys" : ", with the wheel") + (way > 0 ? " down" : " up") + ": " + back + " px back");
    }
  });
}
for (const [size, font] of [[[390, 420], 16], [[320, 400], 16], [[360, 640], 24], [[375, 667], 28]]) {
  check("the foot of the import hides no stop of the Tab key, at " + size.join(" x ") + " with a text size of " + font + " px", { size, font, store: stored(LIST), hash: "#portfolio" }, async tab => {
    const { page, press, at } = tab, name = logic.CURRENT[0].model, title = page.locator("dialog h2").first();
    for (const [what, text, full] of [["a list that does not fit", "name,model,task_class,tokens_in,tokens_out,requests_per_month\n" + ("Use," + name + ",S,500,300,10\n").repeat(1999), 1], ["a usage table", "model,input tokens,output tokens,requests\n" + name + ",1000000,200000,500\nSomething else,1000,200,5\n", 0]]) {
      await press("Import"); await tab.pick("list.csv", text); await at("add").waitFor(); if (!full) await tab.type("days", 30); await tab.settled();
      assert.equal(await page.locator("dialog .sheet-foot .bad").count(), full, what); await title.focus(); assert.deepEqual(await hiddenStops(page, "Tab", "Shift+Tab"), [], what); await page.keyboard.press("Escape");
    }
  });
}

check("a button that was pressed with the keyboard stays in sight when its message takes the place", { size: [844, 390], hash: "#portfolio" }, async tab => {
  await tab.press("Import"); const save = tab.page.locator("dialog").getByRole("button", { name: "Download the CSV template" });
  await tab.download(() => enter(tab, save)); await tab.page.locator("dialog .toast").waitFor(); await tab.settled();
  assert.deepEqual(await tab.page.evaluate(() => { const r = document.activeElement.getBoundingClientRect(), d = document.querySelector("dialog").getBoundingClientRect(); return [document.activeElement.innerText.trim(), r.top >= d.top && r.bottom <= d.bottom + 1]; }), ["Download the CSV template", true]);
});

check("a link that goes with its reason hands the focus on", { size: [1366, 768], store: stored(LIST) }, async tab => {
  const { page, at, go, type, press, focused } = tab;
  await type("tokens_out", 77); says(await enter(tab, at("profile")), /^These are example counts for the Standard class/, "the note in its place");
  await go("portfolio"); await press("Import"); await page.locator("#import-text").fill("model,input tokens,output tokens,requests\n" + logic.CURRENT[0].model + ",1000000,200000,500\n"); await at("one-month").waitFor();
  await enter(tab, at("one-month")); assert.equal(await focused(), "days", "the field that the link has filled in"); assert.equal(await at("one-month").count(), 0);
});

check("a dialog closes at a press beside it, not at a press on its own scroll bar", { size: [844, 390], store: stored(LIST) }, async tab => {
  const { page, press, go } = tab, open = page.locator("dialog[open]");
  /* What the browser reports for a press on the scroll bar of the dialog: the
     dialog itself, at a point inside its box. */
  const down = (x, y) => open.evaluate((n, [x, y]) => { const r = n.getBoundingClientRect(); n.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, clientX: r.left + r.width * x, clientY: r.top + r.height * y })); }, [x, y]);
  // The import holds what a person has pasted, so a press beside it does not close it.
  for (const [view, key, left] of [["estimate", "model", 0], ["portfolio", "Import", 1]]) for (const beside of [[-0.05, 0.5], [1.05, 0.5]]) {
    await go(view); await press(key); await open.waitFor(); assert.ok(await open.evaluate(n => n.scrollHeight > n.clientHeight), key + ": in a low window the dialog itself scrolls");
    for (const inside of [[0.995, 0.3], [0.995, 0.9], [0.5, 0.5]]) { await down(...inside); assert.equal(await open.count(), 1, key + " at " + inside); }
    await down(...beside); assert.equal(await open.count(), left, key + ": a press beside it"); if (left) await page.keyboard.press("Escape"); await open.waitFor({ state: "detached" });
  }
});

check("a message stands where the reader is, and covers no button of a dialog", { size: PHONE, store: stored(LIST) }, async tab => {
  const { page, press, go, settled } = tab, body = () => page.locator("body > .messages .toasts span").allInnerTexts();
  await page.evaluate(() => { document.querySelector("body > .messages .toasts").dataset.first = "1"; });
  await go("portfolio"); await press("del-row1"); const [before] = await body(); says(before, /^Deleted “/);
  // The message of an earlier step waits behind the dialog, and Undo with it.
  await press("Import"); assert.equal(await page.locator("dialog .toasts span").count(), 0); await tab.download(() => press("Download the CSV template"));
  assert.deepEqual([await page.locator("dialog .toasts span").allInnerTexts(), await body()], [["Saved gaia-template.csv to your downloads."], []], "a message of the dialog stands in the dialog");
  const boxes = await page.evaluate(() => ["dialog .toast", "dialog .sheet-foot", "dialog .sheet-body"].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.top, r.bottom]; }));
  assert.ok(boxes[0][1] <= boxes[1][0] + 1 && boxes[0][0] >= boxes[2][1] - 1, "it covers neither the text nor the buttons: " + boxes);
  await page.locator("#import-text").fill("Use case,Model,Tokens in,Tokens out,Requests per month\nOne," + logic.CURRENT[0].model + ",500,300,10\nTwo," + logic.CURRENT[0].model + ",500,300,20\n"); await press("add"); await settled();
  // A screen reader speaks what arrives in a region that was there before.
  assert.deepEqual([await body(), await page.locator('body > .messages .toasts[data-first="1"] .toast').count(), await page.locator("dialog").count()], [["2 use cases added."], 1, 0]);
  const thinks = logic.CURRENT.find(m => m.reasoning === "always").model;
  await tab.undo(); await go("estimate"); await press("model"); await page.locator("dialog .prow", { has: page.getByText(thinks, { exact: true }) }).first().click(); await settled();
  says((await body())[0], / always reasons\. The task class is now /);
});

check("another use case begins at the top of its card in a low window", { size: [1366, 640], store: stored(LIST) }, async ({ page, press, go }) => {
  const card = down => page.evaluate(d => { const c = document.getElementById("estimate-result"); if (d) c.scrollTop = 300; return c.scrollTop; }, down);
  for (const step of [async () => { await go("portfolio"); await press("edit-row1"); }, async () => { await press("stop"); }]) {
    await go("estimate"); assert.ok(await card(true) > 40, "the card scrolls inside"); await step(); assert.equal(await card(false), 0);
  }
});
