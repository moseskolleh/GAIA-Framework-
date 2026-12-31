/* Text from a person, a link, a file or the storage is shown as text. */
"use strict";
const { VIEWS, assert, check, linkOf, logic, make, says, stored } = require("./lib.js");
const { NASTY } = require("../fixtures/random.js");

const HOSTILE = NASTY.concat(["<svg onload=window.__xss=3>", "</script><script>window.__xss=4</script>", "'><img src=x onerror=window.__xss=5>", "<b>bold</b>", "&lt;i&gt;", "</textarea><iframe>", "<style>body{display:none}</style>", "\u202Eabc", "a".repeat(120)]);
/* Nothing ran, and no element came out of a text. */
const harmless = async (tab, where) => assert.deepEqual(await tab.page.evaluate(() => [window.__xss, document.querySelectorAll("main img, main iframe, main script, main style, main svg[onload], main b > b, dialog img, dialog iframe, .toasts img, .toasts b").length, document.body.hidden]), [undefined, 0, false], where);

check("hostile text in every field of a use case stays text, on every view", {}, async tab => {
  const { page, visit, go, at, text } = tab;
  for (let i = 0; i < HOSTILE.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => HOSTILE[(i + k) % HOSTILE.length]);
    const use = make({ name: a, model: logic.OWN, own_model: { label: b, e_out: 1 + i / 100, lo: 0.5, hi: 3, tier: "T4", source: c }, region: logic.OWN, own_region: { label: c, ci: 100, ewif: 1 }, facility: logic.OWN, own_facility: { pue: 1.2, wue: 1 },
      frugality: [true, false, null], evidence: [a, b, c], owner: b, review: "2027-01-01", plan: { output_length: 150 } });
    await visit(linkOf(use)); await page.waitForFunction(x => document.querySelector('[data-key="name"]').value === x, a);
    assert.equal(await tab.value("name"), a); assert.ok((await text('[data-key="model"]')).includes(b.replace(/\s+/g, " ").trim()), "the label of the model reads " + b);
    await harmless(tab, "Estimate with " + a);
    await tab.press("Add to portfolio"); await harmless(tab, "the message about " + a);
    for (const view of ["portfolio", "act", "report", "compare"]) { await go(view); await harmless(tab, view + " with " + a); }
  }
  await go("portfolio"); await at("order").selectOption("name");
  const list = await page.locator("#portfolio-body .row h3").allTextContents(); assert.equal(list.length, Math.ceil(HOSTILE.length / 3)); assert.ok(list.includes(HOSTILE[6]), "names are shown letter by letter");
  await page.locator('[data-key^="del-"]').first().click(); await harmless(tab, "the message about a deleted row");
});

check("hostile text typed into the fields stays text and reaches the exports unchanged", {}, async tab => {
  const { type, press, go, menu, download, page } = tab, bad = "\"><img src=x onerror=window.__xss=9>";
  await type("name", bad); await tab.at("fit-necessity-true").check(); await type("evidence-necessity", bad); await press("Add to portfolio");
  await go("act"); await type("owner", bad); await harmless(tab, "Act");
  await go("report"); for (const key of ["title", "organisation", "period", "prepared_by", "deviations"]) await type("meta-" + key, bad);
  await tab.soon(async () => assert.equal(await page.locator(".doctitle").textContent(), bad)); await harmless(tab, "Report");
  const json = await download(() => menu("report", "JSON")); says(json.name, /^gaia-img-src-x-onerror-window-xss-9-\d{4}-\d\d-\d\d\.json$/);
  assert.deepEqual([JSON.parse(json.text).organisation, JSON.parse(json.text).use_cases[0].name], [bad, bad]);
  await go("models"); await type("find", bad); await harmless(tab, "Models"); await go("estimate"); await press("model"); await page.keyboard.type(bad); await harmless(tab, "the list of models");
  says(await tab.text("dialog .sheet-body [role=status]"), /^No model matches “"><img src=x onerror=window\.__xss=9>”/);
});

check("hostile names in a file, in the storage and in the address stay text", { store: Object.assign(stored([make({ name: HOSTILE[12], model: HOSTILE[13], region: "<img src=x onerror=window.__xss=6>" })]), { "gaia.report.v1": { title: "<img src=x onerror=window.__xss=7>" }, "gaia.recent.v1": ["<img src=x>"] }) }, async tab => {
  const { go, press, page, visit } = tab;
  for (const view of VIEWS) { await go(view); await harmless(tab, view); }
  await go("portfolio"); await press("Import");
  await page.locator("#import-text").fill("team,<img src=x onerror=window.__xss=8>,output_tokens,model\n<b>x</b>,1,500,<img src=x onerror=window.__xss=8>\n"); await page.locator("dialog .preview tbody tr").first().waitFor(); await harmless(tab, "the preview of a file");
  assert.ok((await page.locator("dialog").innerText()).includes("<img src=x onerror=window.__xss=8>")); await page.keyboard.press("Escape");
  for (const hash of ["#<img src=x onerror=window.__xss=10>", "#estimate&m=<img src=x onerror=window.__xss=10>&n=</b><script>window.__xss=11</script>", "#method/<img src=x onerror=window.__xss=10>", "#compare&s=n%3D%3Cimg%20src%3Dx%20onerror%3Dwindow.__xss%3D12%3E&s=m%3D%3Cb%3E"]) {
    await visit(hash); await page.waitForTimeout(60); await harmless(tab, hash);
  }
});
