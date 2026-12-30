/* The Models view: filters, order, detail, chart and CSV. */
"use strict";
const { assert, check, literally, logic, says } = require("./lib.js");

const { D } = logic, ALL = logic.MODELS, CURRENT = logic.CURRENT;
const shown = tab => tab.page.locator("tr[data-model]").evaluateAll(list => list.map(r => r.dataset.model));
const nameSet = list => list.map(m => m.model).sort();
const everything = async tab => { if (await tab.page.locator('[data-key="all-models"]').count()) await tab.press("all-models"); return shown(tab); };

check("the list begins with the first 40 current models, from low to high energy", { hash: "#models" }, async tab => {
  const { text, press, page } = tab;
  assert.equal(await text("#models-body > [role=status]"), CURRENT.length + " models. " + (ALL.length - CURRENT.length) + " superseded models not shown.");
  assert.equal((await shown(tab)).length, 40); assert.equal(await text('[data-key="all-models"]'), "Show all " + CURRENT.length + " models");
  await press("all-models"); assert.deepEqual((await shown(tab)).sort(), nameSet(CURRENT));
  const values = await page.locator("tr[data-model] td:nth-child(3) b").allInnerTexts();
  assert.deepEqual(values.map(Number), CURRENT.map(m => m.e_out).sort((a, b) => a - b).map(x => Number(logic.sig(x).replace(/,/g, ""))));
  await page.locator('[data-key="legacy"]').check(); assert.deepEqual((await everything(tab)).sort(), nameSet(ALL)); says(await text('tr[data-model="GPT-4o"]'), /superseded/);
});

check("every filter shows the matching rows and nothing else", { hash: "#models" }, async tab => {
  const { at, text, press, type } = tab;
  const cases = [["filter-cls", "Tiny", m => m.cls === "Tiny"], ["filter-weights", "closed", m => m.openness === "closed"], ["filter-weights", "open", m => m.openness === "open"], ["filter-tier", "T2", m => m.tier === "T2"], ["filter-tier", "T4", m => m.tier === "T4"]];
  for (const [key, value, want] of cases) {
    await at(key).selectOption(value);
    const list = CURRENT.filter(want); assert.deepEqual((await everything(tab)).sort(), nameSet(list), key + " " + value);
    says(await text("#models-body > [role=status]"), new RegExp("^" + logic.plural(list.length, "model") + " match\\. "));
    await press("clear");
  }
  await at("filter-cls").selectOption("Mid"); await at("filter-weights").selectOption("open"); await type("find", "google");
  assert.deepEqual((await everything(tab)).sort(), nameSet(CURRENT.filter(m => m.cls === "Mid" && m.openness === "open" && m.provider === "Google")), "three filters together");
  assert.equal(await tab.focused(), "find", "the search keeps the focus while the list is redrawn");
  await press("clear"); assert.deepEqual([await tab.value("find"), await tab.value("filter-cls"), (await shown(tab)).length], ["", "", 40]);
});

check("a filter that matches superseded rows only says so and can show them", { hash: "#models" }, async tab => {
  const { at, text, press } = tab, past = ALL.filter(m => m.status !== "current" && m.tier === "T3");
  assert.ok(past.length > 0 && !CURRENT.some(m => m.tier === "T3"), "the table still has T3 rows among the superseded models only");
  await at("filter-tier").selectOption("T3");
  says(await text("#models-body .empty"), new RegExp("^No model matches these filters\\. Show " + logic.plural(past.length, "superseded match", "superseded matches") + "$"));
  await press("show-legacy"); assert.deepEqual((await everything(tab)).sort(), nameSet(past)); assert.ok(await at("legacy").isChecked());
});

check("the search finds words in any order and names of tiers", { hash: "#models" }, async tab => {
  await tab.at("legacy").check();
  for (const [q, name] of [["anthropic opus", "Claude Opus 5"], ["opus anthropic", "Claude Opus 5"], ["gpt 5", "GPT-5.6 Terra"], ["gpt5", "GPT-5.6 Luna"], ["qwen 3", "Qwen3.5-4B"], ["qwen apache", "Qwen3.5-4B"]]) {
    await tab.type("find", q); assert.ok((await everything(tab)).includes(name), "“" + q + "” finds " + name + ", shown: " + (await shown(tab)).slice(0, 5));
  }
  await tab.at("legacy").uncheck();
  await tab.type("find", "T2"); assert.deepEqual((await everything(tab)).sort(), nameSet(CURRENT.filter(m => m.tier === "T2")));
  await tab.type("find", "no such model"); says(await tab.text("#models-body"), /No model matches these filters\./);
});

check("every column sorts both ways, rows without a value stay last, and the order is announced", { hash: "#models" }, async tab => {
  const { press, page, focused } = tab; await press("all-models");
  const cell = { model: 0, cls: 1, e_out: 2, tier: 3, params_active: 4, ctx_tokens: 5, released: 6 };
  const key = { model: m => m.model, cls: m => D.classes.indexOf(m.cls), tier: m => m.tier, released: m => m.released };
  for (const k of Object.keys(cell)) for (const way of ["ascending", "descending"]) {
    await press("sort-" + k);
    assert.deepEqual(await page.locator("table.models th[aria-sort]").evaluateAll(list => list.map(n => [n.cellIndex, n.getAttribute("aria-sort")])), [[cell[k], way]]);
    assert.equal(await focused(), "sort-" + k, "the focus stays on the heading");
    const values = (await shown(tab)).map(name => (key[k] || (m => m[k]))(logic.MODEL_ROW[name])), known = values.filter(v => v !== null && v !== "");
    assert.ok(values.slice(known.length).every(v => v === null || v === ""), k + " " + way + ": rows without a value come last");
    known.forEach((v, i) => { if (i) { const d = typeof v === "string" ? known[i - 1].localeCompare(v) : known[i - 1] - v; assert.ok(way === "ascending" ? d <= 0 : d >= 0, k + " " + way + ": " + known[i - 1] + " before " + v); } });
  }
});

check("a row opens its sources, and Use takes the model to the estimate", { hash: "#models" }, async tab => {
  const { type, press, at, page, text, toast } = tab, m = CURRENT.find(x => x.openness === "open" && x.reasoning !== "always");
  await type("find", m.model); const open = at("open-" + m.model);
  assert.equal(await open.getAttribute("aria-expanded"), "false"); await open.click(); assert.equal(await open.getAttribute("aria-expanded"), "true");
  const detail = await page.locator("#" + await open.getAttribute("aria-controls")).innerText();
  [m.basis, m.energy_source, m.source, m.license].forEach(x => assert.ok(detail.replace(/\s+/g, " ").includes(x.replace(/\s+/g, " ")), "the detail names " + x));
  await open.click(); assert.ok(await page.locator("tr.detail:visible").count() === 0);
  await press("use-" + m.model); await page.locator("#view-estimate").waitFor(); says(await text('[data-key="model"]'), new RegExp("^Model: " + literally(m.model) + " "));
  const thinks = CURRENT.find(x => x.reasoning === "always").model;
  await tab.go("models"); await type("find", thinks); await press("use-" + thinks); await page.locator("#view-estimate").waitFor();
  assert.equal(await toast(), thinks + " always reasons. The task class is now Reasoning/agentic, with 2,000 in, 4,000 out tokens."); assert.ok(await at("task-R").isChecked());
});

check("the chart shows every model of the list and leads to its row", { hash: "#models" }, async tab => {
  const { page, press, at, text } = tab, dots = page.locator(".strip .srow .mdot");
  const counted = async () => (await page.locator(".strip .srow .mdot").evaluateAll(list => list.map(n => n.classList.contains("shared") ? Number(n.innerText) : 1))).reduce((a, b) => a + b, 0);
  assert.equal(await counted(), CURRENT.length, "dots and shared rings add up to all models");
  await at("filter-weights").selectOption("open"); assert.equal(await counted(), CURRENT.filter(m => m.openness === "open").length); await press("clear");
  assert.equal(await page.locator('.strip .srow .mdot[tabindex="0"]').count(), 1, "one stop for the Tab key");
  await dots.first().focus(); await page.keyboard.press("ArrowRight"); const label = await page.evaluate(() => document.activeElement.getAttribute("aria-label"));
  assert.equal(await text(".strip .tip"), label, "the text under the chart names the dot"); await page.keyboard.press("Enter");
  const name = label.split(", ")[0]; assert.equal(await tab.focused(), "open-" + name); assert.equal(await at("open-" + name).getAttribute("aria-expanded"), "true");
  await page.locator(".strip .srow .mdot.shared").first().click();
  assert.deepEqual([await tab.value("filter-weights"), await tab.value("filter-tier")], ["closed", "T4"]); assert.ok((await shown(tab)).every(n => logic.MODEL_ROW[n].openness === "closed"));
});

check("no dot of the chart covers another one, also after the window has changed", { hash: "#models" }, async ({ page, soon }) => {
  for (const width of [1366, 768, 390, 320, 992]) {
    await page.setViewportSize({ width, height: 900 });
    await soon(async () => assert.deepEqual(await page.locator(".strip .srow .mdot").evaluateAll(list => list.filter(n => {
      n.scrollIntoView({ block: "center", behavior: "instant" });
      const r = n.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) !== n;
    }).map(n => n.getAttribute("aria-label"))), [], "at " + width + " px"));
  }
});

check("the names keep their room when a row is opened", { hash: "#models" }, async ({ page, soon }) => {
  const widths = () => page.locator("table.models tr[data-model]").first().evaluate(row => Array.from(row.cells, c => Math.round(c.getBoundingClientRect().width)).filter(Boolean));
  for (const width of [320, 360, 390, 480, 600, 768, 1366]) {
    await page.setViewportSize({ width, height: 900 });
    await soon(async () => {
      const open = page.locator("table.models button.expand"), before = await widths(), name = before[0];
      assert.ok(name >= 90, "the names have " + name + " px at " + width + " px"); await open.first().click(); const after = await widths(); await open.first().click();
      assert.ok(after[0] >= 0.92 * name, width + " px: " + before + " became " + after);
    });
  }
});

check("the CSV holds the rows of the list with version and basis", { hash: "#models" }, async tab => {
  const { at, press, download } = tab;
  await at("filter-cls").selectOption("Tiny");
  const file = await download(() => press("Download CSV")), rows = logic.parseCSV(file.text), want = CURRENT.filter(m => m.cls === "Tiny");
  says(file.name, /^gaia-models-\d{4}-\d\d-\d\d\.csv$/); assert.deepEqual(rows.map(r => r.model).sort(), nameSet(want));
  rows.forEach(r => { const m = logic.MODEL_ROW[r.model]; assert.deepEqual([Number(r.wh_per_1k_output_tokens), Number(r.wh_low), Number(r.wh_high), r.evidence_tier, r.gaia_version, r.basis, r.basis_type], [m.e_out, m.lo, m.hi, m.tier, D.version, m.basis, logic.basisOf(m)], r.model); });
});
