/* Import: GAIA files of this version and of 2.2, provider usage, any table. */
"use strict";
const fs = require("node:fs");
const { ROWS, assert, check, fixture, logic, make, says, stored } = require("./lib.js");

/* The line that is read out. The preview below it is not. */
const STATUS = "dialog [role=status]:not(.toasts)", said = tab => tab.text(STATUS);
const spoken = tab => tab.page.locator(STATUS).filter({ hasText: /\w/ }).waitFor();
/* Opens the sheet and gives it a fixture, a new file as [name, content], or a text to paste. */
async function load(tab, file, pasted) {
  await tab.go("portfolio"); await tab.press("Import");
  if (pasted !== undefined) await tab.page.locator("#import-text").fill(pasted);
  else if (typeof file === "string") await tab.page.locator("#import-file").setInputFiles(fixture(file));
  else await tab.pick(file[0], file[1]);
  await spoken(tab);
}
/* The tick and the model button of one line of usage data. */
const tick = (tab, n) => tab.page.locator('dialog [data-key^="skip-"]').nth(n);
const modelOf = (tab, n) => tab.page.locator('dialog [data-key^="model-"]').nth(n);
/* What the preview says about each line: name, model, requests, tokens, class. */
const preview = async tab => (await tab.table("dialog .scroll")).slice(1).map(r => r.slice(1));
const summary = u => [u.name, logic.modelName(u), u.task, u.tokens_in, u.tokens_out, u.requests, Number(u.cache.toFixed(6))];

const FROM_22 = [["Customer support assistant", "Gemma 4 26B-A4B", "S", 900, 220, 420000, 0], ["Ticket classification", "LFM2.5-2.6B", "L", 350, 40, 1800000, 0], ["Internal code assistant", "GPT-5.6 Terra", "H", 4000, 900, 160000, 0],
  ["Contract review agent", "GPT-6 Astra", "R", 12000, 6000, 4000, 0], ["Weekly research digest", "GPT-6 Astra", "R", 20000, 8000, 200, 0]];
for (const name of ["portfolio.json", "portfolio.csv"]) {
  check("the 2.2 export " + name + " can be loaded", {}, async tab => {
    await load(tab, "gaia-2.2/" + name);
    assert.equal(await said(tab), "5 use cases found.");
    assert.deepEqual((await preview(tab)).map(r => r[r.length - 1]), Array(5).fill("Ready"));
    await tab.press("add"); assert.equal(await tab.toast(), "5 use cases added.");
    assert.deepEqual((await tab.rows()).map(summary), FROM_22);
    await tab.undo(); assert.deepEqual(await tab.rows(), []);
  });
}
check("the single assessments of 2.2 can be loaded", {}, async tab => {
  const want = make({ name: "Claude Opus 5", model: "Claude Opus 5", task: "H", tokens_in: 1500, tokens_out: 800, requests: 25000, facility: "Hyperscale cloud (typical)", region: "France", adder: 0.3, cache: 0.4, market_ci: 41.5 });
  await load(tab, "gaia-2.2/assessment.json"); await tab.press("add"); assert.deepEqual(await tab.rows(), [want], "JSON");
  await load(tab, "gaia-2.2/assessment.csv"); assert.equal(await said(tab), "1 use case found.", "CSV");
});

check("OpenAI usage becomes one use case per model", {}, async tab => {
  await load(tab, "openai-completions.json");
  assert.equal(await said(tab), "Usage data from OpenAI. 2 lines found. 2 can be added.");
  assert.equal(await tab.value("days"), "2");
  assert.deepEqual(await preview(tab), [["gpt-5.6-terra", "GPT-5.6 Terra", "13,697", "1,000 / 3,000", "Reasoning/agentic"], ["gpt-4o-mini-2024-07-18", "GPT-4o mini", "121,750", "1,000 / 200", "Standard"]]);
  assert.equal(await tab.page.locator('[data-key="per"]:visible').count(), 0, "the file has request counts");
  await tab.press("add"); assert.equal(await tab.toast(), "2 use cases added.");
  assert.deepEqual((await tab.rows()).map(summary), [["gpt-5.6-terra", "GPT-5.6 Terra", "R", 1000, 3000, 13697, 0], ["gpt-4o-mini-2024-07-18", "GPT-4o mini", "S", 1000, 200, 121750, 0.625]]);
  // By hand: 121,750 requests × (200 + 1000 × 0.375 / 10) tokens × Wh per 1,000 × PUE.
  const mini = logic.MODEL_ROW["GPT-4o mini"].e_out, kwh = 121750 * (200 + 37.5) / 1000 * mini * logic.FACILITY_ROW[logic.D.defaults.facility].pue / 1000;
  says(await tab.text(".row:has(h3:text-is('gpt-4o-mini-2024-07-18')) .fact"), new RegExp("^Energy " + logic.show("kwh", kwh).replace(".", "\\.")));
});

check("Anthropic usage without a request count asks for the output per request", {}, async tab => {
  await load(tab, "anthropic-usage-report.json");
  assert.equal(await said(tab), "Usage data from Anthropic. 2 lines found. 2 can be added."); assert.equal(await tab.value("per"), String(logic.TASK_ROW.S.tout)); await tab.type("per", "300");
  assert.deepEqual(await preview(tab), [["claude-opus-5", "Claude Opus 5", "20,292", "1,500 / 300", "Standard"], ["claude-haiku-4-5-20251001", "Claude Haiku 4.5", "4,566", "4,000 / 300", "Standard"]]);
  await tab.type("per", "3000");
  assert.deepEqual((await preview(tab)).map(r => r.slice(2)), [["2,029", "15,000 / 3,000", "Reasoning/agentic"], ["457", "40,000 / 3,000", "Reasoning/agentic"]]);
  assert.equal(await tab.focused(), "per", "the preview is redrawn while the person types, and the focus stays");
  await tab.type("per", ""); assert.ok(await tab.at("add").isDisabled(), "nothing can be added without it"); assert.deepEqual(await tab.messages(), ["Enter at least 1 token."]); says(await said(tab), /0 can be added\.$/);
});

check("OpenTelemetry traces count model calls only, grouped by service", {}, async tab => {
  await load(tab, "otlp-traces.json");
  says(await said(tab), /^Usage data from OpenTelemetry\. 2 lines found\./);
  assert.deepEqual((await preview(tab)).map(r => r.slice(0, 2)), [["gpt-5.6-terra-2026-07-09 support-bot", "GPT-5.6 Terra"], ["gpt-5.6-luna ticket-router", "GPT-5.6 Luna"]]);
  says(await tab.text("dialog"), /3 rows left out: not a model call, or a repetition of the tokens of the calls below it\./); says(await tab.text("dialog"), /1 row without output tokens left out\./);
  await tick(tab, 0).uncheck(); assert.equal(await tab.text('dialog [data-key="add"]'), "Add 1 use case"); await tab.press("add");
  assert.deepEqual((await tab.rows()).map(u => u.name), ["ticket-router (gpt-5.6-luna)"], "a line without its tick is not added");
});

check("a table with unknown columns can be mapped by hand", {}, async tab => {
  const { at, press, page, text, value } = tab;
  await load(tab, "unknown-table.csv");
  assert.equal(await text("dialog details[open] summary"), "Which column is which?"); assert.ok(await at("add").isDisabled());
  says(await text("dialog"), /No row has output tokens\. Check which column holds them\./);
  for (const [key, column] of [["model", "name"], ["output", "completion"], ["input", "prompt"], ["requests", "count"], ["start", "when"], ["group", "service"]]) await at("map-" + key).selectOption(column);
  assert.equal(await value("days"), "2");
  let lines = await preview(tab);
  assert.deepEqual(lines.map(r => r[0]), ["Acme LM 7 Search, internal", "GPT-5.6 Terra Drafting"]); says(lines[0][1], /Choose a model ?Not recognised/);
  says(await text("dialog"), /1 line will not be added\. Choose a model for it, or clear the tick\./); assert.equal(await text('[data-key="add"]'), "Add 1 use case");
  says(await modelOf(tab, 0).getAttribute("aria-label"), /^Choose a model for Acme LM 7, Search, internal, not recognised$/);
  await modelOf(tab, 0).click(); await page.keyboard.type("Mistral Small 4"); await page.keyboard.press("Enter");
  lines = await preview(tab); assert.equal(lines[0][1], "Mistral Small 4"); says(await tab.focused(), /^model-Acme LM 7/, "the focus returns to the line");
  await press("add");
  assert.deepEqual((await tab.rows()).map(summary), [["Search, internal (Acme LM 7)", "Mistral Small 4", "L", 400, 100, 7609, 0], ["Drafting (GPT-5.6 Terra)", "GPT-5.6 Terra", "S", 1000, 500, 761, 0]]);
});

check("a model chosen by hand stays with its line when the columns change", {}, async tab => {
  const rows = [["alpha-lm", 100, 9000, "x"], ["beta-lm", 100, 5000, "y"], ["beta-lm", 100, 4500, "x"]];
  await load(tab, null, "model,requests,output_tokens,team\n" + rows.map(r => r.join(",")).join("\n") + "\n");
  assert.deepEqual((await preview(tab)).map(r => r[0]), ["alpha-lm x", "beta-lm y", "beta-lm x"], "a column of teams splits the lines by itself");
  if (await tab.page.locator('dialog details:not([open]) > summary').count()) await tab.page.locator("dialog details > summary").click();
  await tab.at("map-group").selectOption("");
  assert.deepEqual((await preview(tab)).map(r => r[0]), ["beta-lm", "alpha-lm"]);
  await modelOf(tab, 0).click(); await tab.page.keyboard.type("Gemma 4 E2B"); await tab.page.keyboard.press("Enter");
  await tick(tab, 1).uncheck();
  await tab.at("map-group").selectOption("team");
  const lines = await preview(tab), ticks = await tab.page.locator('dialog [data-key^="skip-"]').evaluateAll(list => list.map(n => n.checked));
  lines.forEach((r, i) => {
    if (/^alpha-lm/.test(r[0])) { assert.ok(!/Gemma/.test(r[1]), "alpha-lm must not get the model that was chosen for beta-lm: " + lines.map(x => x.slice(0, 2).join(" as ")).join(", ")); assert.equal(ticks[i], false, "the tick of alpha-lm stays cleared"); }
    else says(r[1], /Gemma 4 E2B/, "beta-lm keeps its model");
  });
});

check("plain tables of a gateway are read, also with decimal commas", {}, async tab => {
  await load(tab, "gateway-semicolons.csv"); assert.equal(await tab.value("days"), "2");
  assert.deepEqual((await preview(tab)).map(r => r.slice(0, 4)), [["gpt-5.6-luna", "GPT-5.6 Luna", "30,438", "1,500 / 200"], ["mistral-small-4", "Mistral Small 4", "15,219", "400 / 80.5"]]);
  await tab.press("cancel"); await tab.page.locator("dialog").waitFor({ state: "detached" }); assert.deepEqual(await tab.rows(), []);
  await load(tab, "gateway-daily.csv"); assert.equal(await tab.value("days"), "3");
  await tab.type("days", "30"); assert.deepEqual((await preview(tab))[0].slice(2, 4), ["304", "800 / 400"], "the person knows the period better than the file");
});

check("the preview of a usage table says what is left out and what is not certain", {}, async tab => {
  await load(tab, null, "Date,Model,Requests,Input tokens,Output tokens (k)\n2026-11-01,gpt-5.6-terra,100,500,1.250\n2026-11-02,gpt-5.6-terra,100,500,2.500\n3 Nov,gpt-5.6-terra,100,500,1.500\nTotal,,300,1500,5.250\n");
  assert.equal((await preview(tab)).length, 1, "the row of totals is no line"); assert.equal(await tab.value("days"), "2");
  const hints = async () => (await tab.texts("dialog .preview .hint")).filter(x => /\w/.test(x)), all = (await hints()).join("\n");
  for (const hint of ["1 row has a date that cannot be read, so check the number of days.", "“1.250” is read as 1,250. Check that it is not 1.25.", "1 row left out: “Total”.", "“Output tokens (k)” is read in thousands."]) assert.ok(all.includes(hint), hint + " is missing in:\n" + all);
  await tab.page.locator("#import-text").fill("Date,Model,Requests,Input tokens,Output tokens (k)\n2026-11-01,gpt-5.6-terra,100,500,1.250\n2026-11-02,gpt-5.6-terra,100,500,0.500\n");
  await tab.soon(async () => assert.ok(!/Check that it is not|left out|cannot be read/.test((await hints()).join("\n")), "nothing is uncertain in this table"));
});

check("the preview names what it adds up, what it does not use or know, and what it cannot read", {}, async tab => {
  const name = logic.CURRENT[0].model, hears = (yes, no) => tab.soon(async () => {
    const all = (await tab.page.locator("dialog .preview .hint:visible").allInnerTexts()).join("\n");
    yes.forEach(x => assert.ok(all.includes(x), x + " is missing in:\n" + all)); (no || []).forEach(x => assert.ok(!all.includes(x), x + " is in:\n" + all));
  });
  await load(tab, null, "day,model,promptTokenCount,candidatesTokenCount,thoughtsTokenCount,embeddingTokens,requests\n2026-11-01," + name + ",1000,200,50,7,10\n2026-11-02," + name + ",n.v.,200,50,8,10\nSum of November,,1000,400,100,15,20\n");
  assert.equal((await preview(tab))[0][3], "50 / 25", "the thoughts are output, and the row with the sum is no request");
  await hears(["The output is the sum of “candidatesTokenCount” and “thoughtsTokenCount”.", "Not used: embeddingTokens.", "1 cell cannot be read as a number and counts as 0: “n.v.”.", "1 row left out: “Sum of November”.",
    "Read in all: 1,000 input tokens, 500 output tokens and 20 requests. Compare these sums with your file."], ["does not know"]);
  await tab.page.locator("#import-text").fill("day,model,zorb input tokens,output tokens,image input tokens,requests\n2026-11-01," + name + ",1000,200,7,10\n2026-11-02," + name + ",2000,200,8,10\n");
  const doubt = "GAIA does not know every word in “zorb input tokens”. Check that this column holds the right numbers.";
  await hears([doubt, "Not used: image input tokens."], ["cannot be read", "left out"]);
  // Whoever chooses a column has checked it.
  await tab.at("map-input").selectOption("image input tokens"); await hears(["Not used: zorb input tokens."], [doubt]); await tab.at("map-input").selectOption("zorb input tokens"); await hears(["Not used: image input tokens."], [doubt]);
  // A table without a column for the input is read, and the page says what that means.
  const none = "The file has no column for input tokens, so they count as 0.", rows = (head, cells) => tab.page.locator("#import-text").fill("day,model," + head + "\n" + ["01", "02"].map(d => "2026-11-" + d + "," + name + "," + cells + "\n").join(""));
  await rows("output tokens,requests", "200,10"); await hears([none]); assert.equal((await preview(tab))[0][3], "0 / 20"); await rows("input tokens,output tokens,requests", "0,200,10"); await hears([], [none]);
  // Tokens of sound and pictures have other prices, and the page has no energy value of their own for them.
  const report = JSON.parse(fs.readFileSync(fixture("openai-completions.json"), "utf8")), first = report.data[0].results[0]; first.input_audio_tokens = 120; first.output_audio_tokens = 80; await tab.page.locator("#import-text").fill(JSON.stringify(report)); await hears(["Not used: input_audio_tokens, output_audio_tokens."]);
});

check("the import knows how many use cases another tab has added or deleted in the meantime", {}, async tab => {
  const { page, at } = tab, two = await tab.another({ hash: "#data" }), box = page.locator("#import-text"), why = () => tab.texts("dialog .sheet-foot .bad"), offers = (on, words) => tab.soon(async () => assert.deepEqual([await at("add").isEnabled(), await why()], [on, words]));
  const list = n => "name,model,task_class,tokens_in,tokens_out,requests_per_month\n" + ("Bot," + logic.CURRENT[0].model + ",S,500,300,10\n").repeat(n), full = n => ["A portfolio holds up to 2,000 use cases, and yours has " + n + "."];
  const write = (from, n) => from.page.evaluate(([key, value]) => localStorage.setItem(key, value), [ROWS, JSON.stringify({ version: 3, rows: Array.from({ length: n }, (_, i) => ({ id: "r" + i, use: make({ name: "Row " + i }) })) })]);
  await write(two, 1); await load(tab, ["list.csv", list(1998)]); await offers(true, []);
  await write(two, 3); await offers(false, full(3));
  // The reason for the grey button stands beside it in a low window too.
  for (const [width, height] of [[1280, 460], [844, 390], [390, 844], [1280, 900], [390, 420], [320, 400]]) {
    await page.setViewportSize({ width, height }); assert.deepEqual([await page.locator("dialog .sheet-foot .bad").isVisible(), await at("replace").isEnabled()], [true, true], width + " x " + height);
    // With that sentence the foot can be half as high as a low window. It scrolls away there, so that the list above it can be read.
    await tab.soon(async () => { const free = await page.evaluate(() => { const d = document.querySelector("dialog[open]"); d.scrollTop = 0; const b = d.getBoundingClientRect(), f = d.querySelector(".sheet-foot").getBoundingClientRect(); return (Math.min(f.top, b.bottom) - b.top) / b.height; }); assert.ok(free > 0.6, width + " x " + height + ": " + Math.round(100 * free) + "% of the dialog are free"); });
  }
  await write(two, 2); await offers(true, []);
  // The news may also come too late for the button. Nothing is lost then either.
  await write(tab, 5); await tab.press("add"); await offers(false, full(5)); assert.deepEqual([await said(tab), (await tab.rows()).length], ["1,998 use cases found.", 5]);
  // An emptied dialog has no such button, whatever the other tab does.
  await box.fill(list(1)); await offers(true, []); await box.fill(""); await tab.soon(async () => assert.equal(await at("add").count(), 0)); await write(two, 2); await tab.settled(); assert.equal(await at("add").count(), 0);
  await box.fill(list(2)); await offers(true, []); await tab.press("add"); assert.deepEqual((await tab.rows()).map(u => u.name), ["Row 0", "Row 1", "Bot", "Bot (2)"]);
});

check("tokens written to the cache count as input, and the person can correct it", {}, async tab => {
  await load(tab, null, "Date,Model,Requests,inputTokens,outputTokens,cacheCreationTokens\n2026-11-01,claude-opus-5,10,1000,500,3000\n2026-11-02,claude-opus-5,10,1000,500,3000\n");
  assert.equal((await preview(tab))[0][3], "400 / 50"); says(await tab.text("dialog"), /The input is the sum of “inputTokens” and “cacheCreationTokens”\./);
  if (await tab.page.locator("dialog details:not([open]) > summary").count()) await tab.page.locator("dialog details > summary").click();
  assert.equal(await tab.value("map-inside"), "no"); await tab.at("map-inside").selectOption("yes");
  assert.equal((await preview(tab))[0][3], "100 / 50");
});

check("files that cannot be read say so and change nothing", { store: stored([make({ name: "Kept" })]) }, async tab => {
  const { page, press, go, text } = tab, read = async (body, want) => { await page.locator("#import-text").fill(body); await page.locator("dialog .callout").filter({ hasText: want }).waitFor(); };
  await go("portfolio"); await press("Import");
  await read("{\"a\":", "This is not valid JSON. GAIA reads CSV and JSON."); await read("model,tokens\n", "No rows found in this file. GAIA reads CSV and JSON.");
  await tab.pick("empty.csv", ""); await page.locator("dialog .callout").filter({ hasText: "The file is empty." }).waitFor();
  await tab.pick("photo.png", Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 255, 254, 0, 1])); await page.waitForTimeout(200);
  assert.equal(await page.locator('dialog [data-key="add"]:enabled').count(), 0, "a picture gives no use case");
  await tab.pick("big.csv", Buffer.alloc(26e6, "a")); await page.locator("dialog .callout").filter({ hasText: "This file is larger than 25 MB." }).waitFor();
  await page.keyboard.press("Escape"); assert.deepEqual((await tab.rows()).map(u => u.name), ["Kept"]); says(await text("#portfolio-body"), /Kept/);
});

check("the template can be saved and loaded", {}, async tab => {
  await tab.go("portfolio");
  const file = await tab.download(() => tab.press("Download the CSV template"));
  assert.equal(file.name, "gaia-template.csv"); says(file.text, /^\uFEFFname,model,task_class,tokens_in,tokens_out,requests_per_month,/);
  await tab.press("Import"); const box = tab.page.locator("#import-text"), own = file.text.trim().split("\r\n")[1].replace("Example: support assistant", "Desk");
  await box.fill(file.text); await tab.page.locator("dialog .callout").waitFor(); assert.equal(await tab.text("dialog .callout"), "This table holds only the example row. Write your use cases below it.");
  await box.fill(file.text.trim() + "\r\n" + own); await tab.soon(async () => assert.equal(await said(tab), "1 use case found.")); says(await tab.text("dialog"), /The example row is left out\./);
  await tab.press("add"); assert.deepEqual((await tab.rows()).map(u => u.name), ["Desk"]);
});

check("a file with a broken row says which one, and names never collide", { store: stored([make({ name: "Bot" })]) }, async tab => {
  await load(tab, null, "name,model,task_class,tokens_in,tokens_out,requests_per_month\nBot,GPT-5.6 Terra,Standard,500,300,1000\nBot,GPT-9,Standard,500,300,1000\n");
  assert.deepEqual((await preview(tab)).map(r => r[r.length - 1]), ["Ready", "“GPT-9” is not in the model database. Choose another model."]);
  assert.equal(await said(tab), "2 use cases found. 1 row needs a correction."); says(await tab.text("dialog"), /Rows with a problem are added too\. You can correct them in the portfolio\./);
  await tab.press("add"); assert.deepEqual((await tab.rows()).map(u => u.name), ["Bot", "Bot (2)", "Bot (3)"]);
  // The number of a copy goes up. A year is a part of the name.
  const line = name => name + "," + logic.CURRENT[0].model + ",Standard,500,300,1000\n";
  await load(tab, null, "name,model,task_class,tokens_in,tokens_out,requests_per_month\n" + ["Bot (3)", "Budget (2026)", "Budget (2026)", "Budget (2027)"].map(line).join("")); await preview(tab);
  await tab.press("add"); assert.deepEqual((await tab.rows()).map(u => u.name).slice(3), ["Bot (4)", "Budget (2026)", "Budget (2026) (2)", "Budget (2027)"]);
});

check("a large usage file is read without freezing the page", {}, async tab => {
  const lines = ["day,model,requests,input_tokens,output_tokens"];
  for (let i = 0; i < 60000; i++) lines.push("2026-11-" + String(1 + i % 30).padStart(2, "0") + "," + ["gpt-5.6-terra", "gpt-5.6-luna", "claude-opus-5"][i % 3] + ",10,5000,3000");
  await tab.go("portfolio"); await tab.press("Import");
  const started = Date.now();
  await tab.pick("usage.csv", lines.join("\n")); await spoken(tab);
  assert.ok(Date.now() - started < 4000, "60,000 rows take " + (Date.now() - started) + " ms");
  assert.deepEqual((await preview(tab)).map(r => [r[0], r[2], r[3]]), ["gpt-5.6-terra", "gpt-5.6-luna", "claude-opus-5"].map(m => [m, logic.count(Math.round(200000 / 30 * 365.25 / 12)), "500 / 300"]));
  assert.ok(fs.existsSync(fixture("gateway-daily.csv")));
});

check("a list that a person keeps in a spreadsheet can be pasted", {}, async tab => {
  await load(tab, null, "Use case\tModel\tRequests per day\tTokens in / out\tRegion\tCached\nHelp desk\tgpt 5.6 terra\t8,000\t1,800 / 350\tgermany\t20%\nRouting\tmistral-small-4\t240k\t300 / 20\tmars\t0\n");
  assert.equal(await said(tab), "2 use cases found. 1 row needs a correction.");
  says(await tab.text("dialog .preview"), /“Requests per day” is converted to an average month of 30\.4 days\./);
  assert.ok(await tab.at("kind").locator("visible=true").count() || await tab.page.locator('dialog input[type="radio"]').count() === 2, "the page asks what one row is");
  await tab.press("add");
  assert.deepEqual((await tab.rows()).map(u => [u.name, u.model, u.tokens_in, u.tokens_out, u.requests, u.region, u.cache]), [["Help desk", "GPT-5.6 Terra", 1800, 350, 243500, "Germany", 0.2], ["Routing", "Mistral Small 4", 300, 20, 7305000, "mars", 0]]);
});

for (const [name, how] of [["workbook-inventory-points.csv", "points"], ["workbook-inventory-commas.csv", "commas"]]) {
  check("the Inventory sheet of the workbook can be loaded, saved with decimal " + how, {}, async tab => {
    await load(tab, name); assert.equal(await said(tab), "3 use cases found. 1 row needs a correction."); await tab.press("add");
    const rows = await tab.rows(); assert.deepEqual(rows, logic.readUsage(fs.readFileSync(fixture(name), "utf-8")).uses);
    assert.deepEqual(rows.map(u => [u.name, u.model, u.tokens_out, u.requests, u.region]), [["Support bot", "GPT-5.6 Terra", logic.TASK_ROW.S.tout, 24000, "Germany"], ["Drafting", "Gemma 4 31B", 812.5, 1200, "France"], ["No requests yet", "Claude Opus 5", logic.TASK_ROW.L.tout, null, "Global average"]]);
  });
}

check("an emptied paste box empties the preview", {}, async tab => {
  await load(tab, null, "Use case,Model,Tokens in,Tokens out,Requests per month\nBot,GPT-5.6 Terra,500,300,1000\n"); assert.ok(await tab.at("add").isEnabled());
  await tab.page.locator("#import-text").fill("");
  await tab.soon(async () => assert.deepEqual([await tab.page.locator("dialog .preview").first().innerText(), await tab.page.locator(STATUS).innerText(), await tab.page.locator('dialog [data-key="add"]').count()], ["", "", 0]));
});

check("an own figure in the import keeps the overhead of the building it was metered in", {}, async tab => {
  const { page, press, type, at } = tab;
  await load(tab, null, "model,input_tokens,output_tokens,requests,date\nour-lm,1200000,240000,1000,2026-11-01\nour-lm,1200000,240000,1000,2026-11-30\n");
  await modelOf(tab, 0).click(); await page.getByRole("dialog").last().getByRole("button", { name: "Enter my own figure" }).click();
  await type("kwh", "12"); await type("tokens_out", "20M"); await at("boundary").selectOption("facility"); await type("pue", "1.3"); await page.getByRole("button", { name: "Use this figure" }).click();
  await press("add"); const [u] = await tab.rows(); assert.deepEqual([u.model, u.facility, u.own_facility.pue, u.own_model.tier], [logic.OWN, logic.OWN, 1.3, "T1"]);
});

check("a table without dates asks for the days it covers", {}, async tab => {
  await load(tab, null, "model,input_tokens,output_tokens,requests\ngpt-5.6-terra,1200000,240000,1000\n");
  assert.equal(await tab.value("days"), ""); assert.deepEqual(await tab.messages(), ["No dates found. Enter the number of days the file covers."]);
  assert.ok(await tab.at("add").isDisabled(), "a yearly sum must not become a month by itself");
  await tab.press("one-month"); assert.equal(await tab.value("days"), "30.4375"); assert.deepEqual((await preview(tab))[0].slice(2, 4), ["1,000", "1,200 / 240"], "the numbers of one month stay as they are");
  await tab.type("days", "365"); assert.deepEqual((await preview(tab))[0].slice(2, 4), ["83.4", "1,200 / 240"]);
});

check("files of spreadsheet programs are read in every encoding, and a workbook says what to do", {}, async tab => {
  const text = "Use case;Model;Tokens in;Tokens out;Requests per month\nM\u00fcller Bot;GPT-5.6 Terra;500;300;1000\n";
  for (const [what, buffer] of [["UTF-8", Buffer.from(text, "utf8")], ["UTF-16", Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, "utf16le")])], ["Windows-1252", Buffer.from(text, "latin1")]]) {
    await load(tab, ["list.csv", buffer]); says(await tab.text("dialog .preview"), /M\u00fcller Bot/, what);
    await tab.press("cancel"); await tab.page.locator("dialog").waitFor({ state: "detached" });
  }
  await load(tab, ["list.xlsx", Buffer.from([0x50, 0x4b, 3, 4, 20, 0])]);
  assert.equal(await said(tab), "This is an Excel workbook. Save the sheet as CSV first and choose that file, or copy its rows and paste them here.");
});

check("a portfolio takes 2,000 use cases, and a longer table is no list of them", {}, async tab => {
  const { page, at } = tab, line = "Bot," + logic.CURRENT[0].model + ",S,500,300,10\n";
  const list = n => ["list.csv", "name,model,task_class,tokens_in,tokens_out,requests_per_month\n" + line.repeat(n)];
  await load(tab, list(2001));
  assert.equal(await said(tab), "These are 2,001 rows. A portfolio holds up to 2,000 use cases. If one row is a request or a day, choose “The use of a model in a period”."); assert.ok(await at("add").isDisabled());
  await at("kind-usage").check(); await tab.soon(async () => says(await said(tab), /^1 line found\./));
  await tab.pick(...list(2000)); await tab.soon(async () => assert.equal(await said(tab), "2,000 use cases found."));
  // A busy machine takes some seconds to draw that many cards.
  await at("add").click({ timeout: 60000 }); const names = (await tab.rows()).map(u => u.name); assert.deepEqual([names.length, new Set(names).size, names[0], names[1999]], [2000, 2000, "Bot", "Bot (2000)"]);
  // Undo brings a row back also where another tab has filled its place, and says what that means.
  await page.locator('[data-key^="del-"]').last().click({ timeout: 60000 }); await tab.go("data");
  const two = await tab.another({ hash: "#data" }); await two.page.evaluate(key => { const all = JSON.parse(localStorage.getItem(key)); all.rows.push(Object.assign({}, all.rows[0], { id: "new" })); localStorage.setItem(key, JSON.stringify(all)); }, ROWS);
  assert.equal((await tab.rows()).length, 2000); await tab.undo(); assert.equal((await tab.rows()).length, 2001);
  assert.equal(await tab.toast(), "A portfolio holds up to 2,000 use cases, and yours has 2,001. Delete some, so that an export of them can be imported again.");
});
