/* Every view, its address, and what the page may not do. */
"use strict";
const { test } = require("node:test");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const { ADDRESS, FIRST, PAGE, PHONE, ROOT, VIEWS, assert, check, linkOf, logic, make, says, stored } = require("./lib.js");

const HEADING = {
  estimate: "The environmental cost of AI, visible at the moment of decision", compare: "Compare options for the same job", portfolio: "Portfolio", act: "Act",
  report: "Report", models: "Models", method: "Method", data: "Data",
};
const titleOf = view => (view === "estimate" ? "" : HEADING[view].split(" ")[0] + " · ") + "GAIA: Green AI Assessment";

test("the page under test is built from the sources of this checkout", () => {
  const out = spawnSync("python3", [path.join(ROOT, "build_site.py"), "--check", "--out", PAGE], { encoding: "utf-8" });
  assert.equal(out.status, 0, out.stdout + out.stderr);
});

for (const view of VIEWS) {
  check("the " + view + " view opens by its link, with its own heading and content", { hash: "#" + view }, async ({ page, text }) => {
    assert.deepEqual(await page.locator(".view:visible").evaluateAll(list => list.map(n => n.id)), ["view-" + view]);
    assert.deepEqual(await page.locator("h1:visible").allInnerTexts(), [HEADING[view]]);
    assert.equal(await page.title(), titleOf(view));
    assert.deepEqual(await page.locator('nav.views a[aria-current="page"]').evaluateAll(list => list.map(a => a.dataset.view)), [view]);
    const content = {
      estimate: ["#estimate-result", /Energy grade A/], compare: ["#compare-body", /Choose an alternative to begin/], portfolio: ["#portfolio-body", /Start from your estimate/], act: ["#act-body", /Smaller model/],
      report: ["#report-body", /1\. Inventory and boundary/], models: ["#models-body", /Llama 3\.2 1B/], method: ["#method-equations", /E_IT = e_out/], data: ["#data-body", /Electricity grids/],
    }[view];
    says(await text(content[0]), content[1]);
  });
}

check("the menu opens every view, and Back and Forward return to it", {}, async ({ page, go }) => {
  const now = () => page.locator(".view:visible").getAttribute("id");
  for (const view of VIEWS.slice(1)) {
    await go(view);
    assert.equal(await page.title(), titleOf(view));
    assert.equal(await page.evaluate(() => scrollY), 0, view + " starts at the top");
    assert.equal(await page.evaluate(() => document.activeElement.innerText), HEADING[view], "a screen reader starts at the heading of " + view);
  }
  for (const view of VIEWS.slice(0, -1).reverse()) { await page.goBack(); await page.locator("#view-" + view).waitFor(); assert.equal(await now(), "view-" + view, "Back to " + view); }
  await page.goForward(); await page.locator("#view-compare").waitFor();
  assert.equal(await now(), "view-compare", "Forward");
});

check("an address that names no view opens the estimate", {}, async ({ page, visit, text }) => {
  for (const hash of ["#nonsense", "#constructor", "#toString", "#__proto__", "#hasOwnProperty/x", "#&", "#%E0%A4%A", "#estimate/limits", "#=", "#=&=="]) {
    await visit("#data"); await page.locator("#view-data").waitFor();
    await visit(hash); await page.locator("#view-estimate").waitFor({ timeout: 2000 }).catch(() => assert.fail(hash + " leaves the page on another view"));
    assert.match(await text("#estimate-result h2"), /Energy grade A/, hash);
  }
});

check("a link to a part of the method scrolls to it", { hash: "#method/limits" }, async ({ page, visit }) => {
  const top = id => page.evaluate(x => document.getElementById(x).getBoundingClientRect().top, id);
  const seen = async id => { const y = await top(id); return y >= 0 && y < 300; };
  assert.ok(await seen("m-limits"), "opened by the link");
  assert.equal(await page.evaluate(() => document.activeElement.id), "m-limits");
  const links = page.locator("#view-method .toc a");
  assert.equal(await links.count(), 9);
  for (let i = 0; i < 9; i++) {
    const id = await links.nth(i).getAttribute("data-to");
    await links.nth(i).click(); await page.waitForFunction(x => document.activeElement.id === x, id);
    assert.ok(await seen(id) || await page.evaluate(() => Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight), id + " is in sight");
    await page.evaluate(() => scrollTo(0, 0)); await links.nth(i).click();
    assert.ok(await page.evaluate(() => scrollY) > 0, "a second click on the same entry scrolls again");
  }
  await visit("#method/nothing"); await page.locator("#view-method").waitFor();
});

check("the browser itself blocks requests and injected code", {}, async tab => {
  const { page } = tab;
  const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
  assert.match(policy, /^default-src 'none'; script-src ('sha256-[A-Za-z0-9+/=]+' ?){3}; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'$/);
  assert.equal(await page.evaluate(() => document.querySelector("meta[http-equiv]").compareDocumentPosition(document.querySelector("script")) & 4), 4, "the policy stands before the first script");
  const got = await page.evaluate(async () => {
    const blocked = [], put = (tag, props, where) => { const n = Object.assign(document.createElement(tag), props); (where || document.body).appendChild(n); return n; };
    addEventListener("securitypolicyviolation", ev => blocked.push(ev.effectiveDirective));
    put("script", { textContent: "window.ran = 'script'" });
    put("div", {}).setAttribute("onclick", "window.ran = 'handler'"); document.body.lastChild.click();
    put("img", { src: "https://gaia.invalid/a.png" }); put("link", { rel: "stylesheet", href: "https://gaia.invalid/a.css" }, document.head); put("iframe", { src: "https://gaia.invalid/" });
    const answer = await fetch("https://gaia.invalid/").then(() => "answered", () => "blocked");
    await new Promise(done => setTimeout(done, 200));
    return { answer, ran: window.ran, blocked: blocked.sort() };
  });
  assert.deepEqual(got, { answer: "blocked", ran: undefined, blocked: ["connect-src", "frame-src", "img-src", "script-src-attr", "script-src-elem", "style-src-elem"] });
  assert.ok(tab.wrong.length >= 6 && tab.wrong.every(w => /Content Security Policy|gaia\.invalid/.test(w)), "this test provoked the messages");
  tab.wrong.length = 0;
});

check("one file without fonts, frames, remote code or trackers", { hash: "#data" }, async ({ page }) => {
  const loads = await page.evaluate(() => Array.from(document.querySelectorAll("script[src], link[href]:not([rel=canonical]), img, iframe, object, embed, audio, video, source, form[action]"), n => n.outerHTML.slice(0, 80)));
  assert.deepEqual(loads.filter(x => !/^<link rel="icon" href="data:/.test(x)), []);
  assert.deepEqual(await page.evaluate(() => performance.getEntriesByType("resource").map(r => r.name).filter(n => !/^data:/.test(n))), []);
  assert.deepEqual(await page.evaluate(() => Array.from(document.fonts).length), 0);
  assert.equal(await page.evaluate(() => document.cookie), "");
});

check("the numbers printed in the text match the tables", {}, async ({ page, go, text }) => {
  const { D } = logic, current = D.models.filter(m => m.status === "current" && m.model !== D.custom_model), count = f => current.filter(f).length;
  assert.match(await text("#view-estimate .facts"), new RegExp("^" + current.length + " models " + D.regions.length + " grid regions"));
  assert.match(await text("footer"), new RegExp("GAIA " + D.version.replace(/\./g, "\\.") + " of " + D.version_date));
  await go("models");
  assert.equal(await text("#view-models .lede"), "Energy per 1,000 output tokens for " + current.length + " current models from " + new Set(current.map(m => m.provider)).size + " providers. " + count(m => m.openness === "open") + " of them have open weights and can be metered.");
  await go("method");
  const tiers = await page.locator("#method-tiers tbody tr").evaluateAll(rows => rows.map(r => [r.cells[0].innerText.trim().slice(0, 2), r.cells[2].innerText, r.cells[3].innerText]));
  assert.deepEqual(tiers, D.tiers.map(t => [t, "×/÷ " + logic.tierBand(t), String(count(m => m.tier === t))]));
  assert.equal((await page.locator("#method-grades tbody tr").count()), 4);
  const roles = await page.locator("#method-standards tbody tr").evaluateAll(rows => rows.map(r => r.cells[1].innerText)); assert.deepEqual([roles.length, roles.filter(x => !/^\p{Lu}/u.test(x))], [D.standards.length, []], "the role of each standard begins with a capital letter");
  assert.deepEqual(await page.locator("#method-grades tbody tr").evaluateAll(rows => rows.map(r => Array.from(r.cells, c => c.innerText).slice(3).map(Number))), D.grading.map(g => [g.a, g.b, g.c, g.d, g.d]));
  await go("data");
  for (const [id, n] of [["d-regions", D.regions.length], ["d-facilities", D.facilities.length], ["d-constants", Object.keys(D.constants).length], ["d-levers", 10], ["d-everyday", D.equivalents.length]]) assert.equal(await page.locator("#" + id + " tbody tr").count(), n, id);
  const grids = (await page.locator("#d-regions tbody tr").evaluateAll(rows => rows.map(r => Number(r.cells[1].querySelector("b").innerText))));
  assert.deepEqual(grids, D.regions.map(r => r.ci).sort((a, b) => a - b), "from the cleanest grid to the dirtiest");
});

check("no link and no button of the page is without a name, and no id is used twice", { store: stored([make({ name: "One" })]) }, async ({ page, go }) => {
  for (const view of VIEWS) {
    await go(view);
    const found = await page.evaluate(() => {
      const ids = Array.from(document.querySelectorAll("[id]"), n => n.id), twice = ids.filter((x, i) => ids.indexOf(x) !== i);
      const mute = Array.from(document.querySelectorAll("a, button, summary")).filter(n => n.checkVisibility() && !(n.getAttribute("aria-label") || n.innerText.trim())).map(n => n.outerHTML.slice(0, 80));
      const dead = Array.from(document.querySelectorAll('a[href^="#"]'), a => a.getAttribute("href")).filter(h => !/^#(estimate|compare|portfolio|act|report|models|method|data)([/&]|$)|^#main$/.test(h));
      return { twice, mute, dead };
    });
    assert.deepEqual(found, { twice: [], mute: [], dead: [] }, view);
  }
});

check("the theme switch goes from system to light to dark and back, and is remembered", { dark: true }, async ({ page, reload }) => {
  const now = () => page.evaluate(() => [document.documentElement.dataset.theme, localStorage.getItem("gaia.theme"), document.getElementById("theme").getAttribute("aria-label"), getComputedStyle(document.body).backgroundColor]);
  const dark = "rgb(14, 16, 15)", light = "rgb(250, 249, 245)";
  assert.deepEqual(await now(), ["dark", null, "Colours: as the system. Switch to light", dark]);
  await page.locator("#theme").click(); assert.deepEqual(await now(), ["light", "light", "Colours: light. Switch to dark", light]);
  await reload(); assert.deepEqual(await now(), ["light", "light", "Colours: light. Switch to dark", light]);
  await page.locator("#theme").click(); assert.deepEqual(await now(), ["dark", "dark", "Colours: dark. Switch to as the system", dark]);
  await page.locator("#theme").click(); assert.deepEqual(await now(), ["dark", null, "Colours: as the system. Switch to light", dark]);
  await page.emulateMedia({ colorScheme: "light" });
  await page.waitForFunction(() => document.documentElement.dataset.theme === "light").catch(() => {});
  assert.deepEqual(await now(), ["light", null, "Colours: as the system. Switch to light", light], "it follows the system while the page is open");
});

check("a phone repeats the result at the bottom once it leaves the screen", { size: PHONE, touch: true, hash: linkOf(make(Object.assign({ requests: 250000 }, FIRST))) }, async ({ page, at, text }) => {
  const bar = page.locator("#minibar");
  await page.evaluate(() => scrollTo(0, 0)); await bar.waitFor();
  assert.match(await text("#minibar"), /^Grade A 0\.126 Wh per request, 14\.9 kg CO₂e per month See result$/);
  const address = page.url();
  await at("see").tap(); await bar.waitFor({ state: "hidden" });
  const box = await page.locator("#estimate-result").boundingBox();
  assert.ok(box.y >= -1 && box.y < 200, "the result is at the top of the screen, at " + box.y);
  assert.equal(page.url(), address, "the address stays");
});

check("the skip link moves on without touching the address", {}, async ({ page }) => {
  const before = page.url();
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  assert.ok(await skip.evaluate(n => n === document.activeElement) && (await skip.boundingBox()).y >= 0, "the first Tab shows it");
  await page.keyboard.press("Enter");
  assert.deepEqual([await page.evaluate(() => document.activeElement.id), page.url()], ["main", before]);
  await page.keyboard.press("Tab");
  assert.ok(await page.evaluate(() => document.getElementById("view-estimate").contains(document.activeElement)), "the next Tab is inside the view");
});

check("the page also works when it is opened as a file", { file: true, hash: linkOf(make({ region: "Sweden" })) }, async tab => {
  assert.match(tab.page.url(), /^file:.*\.html#estimate&/);
  says(await tab.text("#estimate-result"), /Energy grade A/); assert.equal(await tab.value("region"), "Sweden");
  for (const view of VIEWS) await tab.go(view);
});
