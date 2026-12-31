/* What every file of the browser suite shares.

       cd tests/browser && npm ci && npx playwright install chromium && npm test
       GAIA_PAGE=/tmp/page.html npm test      test another build than index.html
       GAIA_SHOTS=/tmp/shots npm test         keep a picture of every failure

   check() opens the page in a new browser context without a network. A test
   fails when the page logs an error or a warning, throws, asks for anything
   but itself, or opens a dialog that the test did not expect.

   The page stands at an address on the web that the suite answers itself, as
   GitHub Pages does for the users. With { file: true } it is opened as a file.
   There Chromium sometimes loses the stored values of a page at a reload. */
"use strict";
const { after, test } = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");
const logic = require("../page_logic.js");

const ROOT = path.join(__dirname, "..", "..");
const PAGE = path.resolve(process.env.GAIA_PAGE || path.join(ROOT, "index.html"));
const ADDRESS = "https://gaia.test/GAIA-Framework-/", FILE = pathToFileURL(PAGE).href;
const DESKTOP = [1280, 900], PHONE = [390, 844];
const VIEWS = ["estimate", "compare", "portfolio", "act", "report", "models", "method", "data"];
const ROWS = "gaia.portfolio.v3";

const browsers = {};
const launched = font => browsers[font] = browsers[font] || chromium.launch({ args: ["--blink-settings=defaultFontSize=" + font] });
const folders = [];
after(async () => { for (const b of Object.values(browsers)) await (await b).close(); folders.forEach(f => fs.rmSync(f, { recursive: true })); });

/* o: hash, size, dark, locale, store { key: value }, script (runs before the
   page), motion, forced, touch, font (text size set in the browser, in px),
   file (opened as a file) */
async function openContext(o) {
  const context = await (await launched(o.font || 16)).newContext({
    offline: true, viewport: { width: (o.size || DESKTOP)[0], height: (o.size || DESKTOP)[1] }, locale: o.locale || "en-GB", timezoneId: "UTC",
    colorScheme: o.dark ? "dark" : "light", reducedMotion: o.motion ? "no-preference" : "reduce", forcedColors: o.forced ? "active" : "none",
    hasTouch: !!o.touch, isMobile: !!o.touch,
  });
  context.setDefaultTimeout(5000);
  await context.route(ADDRESS, route => route.fulfill({ path: PAGE, contentType: "text/html; charset=utf-8" }));
  if (o.store) {
    // Seeded once. A reload must show what the page itself has stored.
    await context.addInitScript(list => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      Object.keys(list).forEach(k => localStorage.setItem(k, typeof list[k] === "string" ? list[k] : JSON.stringify(list[k])));
    }, o.store);
  }
  // Copied text is recorded. The real clipboard is shared by all test processes.
  await context.addInitScript(() => {
    window.copied = [];
    Object.defineProperty(navigator, "clipboard", { value: { writeText: text => { window.copied.push(text); return Promise.resolve(); } }, configurable: true });
  });
  if (o.script) await context.addInitScript(o.script);
  return context;
}

/* One tab, with everything it did wrong in `wrong` and the helpers to use it. */
async function openTab(context, o) {
  const page = await context.newPage(), wrong = [], address = o.file ? FILE : ADDRESS, tab = { page, context, wrong, answers: [], asked: [] };
  page.on("request", r => { const url = r.url().split("#")[0]; if (url !== address && !/^(blob|data):/.test(url)) wrong.push("request: " + url); });
  page.on("console", m => { if (/error|warning/.test(m.type())) wrong.push("console " + m.type() + ": " + m.text()); });
  page.on("pageerror", err => wrong.push("exception: " + err.message));
  page.on("dialog", d => {
    tab.asked.push(d.message() || d.type());
    if (!tab.answers.length) wrong.push("unexpected dialog: " + (d.message() || d.type()));
    return tab.answers.shift() ? d.accept() : d.dismiss();
  });

  /* The visible control with this data-key. An open sheet covers the page. */
  const at = tab.at = key => page.locator('dialog[open] [data-key="' + key + '"]:visible, body:not(:has(dialog[open])) [data-key="' + key + '"]:visible').first();
  tab.goto = hash => page.goto(address + (hash || ""));
  /* Another address in the same tab, as when a person edits the address bar. */
  tab.visit = hash => page.evaluate(h => { location.hash = h; }, hash);
  tab.reload = () => page.reload();
  tab.go = async view => { await page.locator('[data-view="' + view + '"]').click(); await page.locator("#view-" + view).waitFor(); };
  tab.type = async (key, value) => { await at(key).fill(String(value)); };
  tab.press = async key => { await at(key).click(); };
  tab.value = key => at(key).inputValue();
  tab.text = async selector => clean(await page.locator(selector).first().innerText());
  tab.texts = async selector => (await page.locator(selector).allInnerTexts()).map(clean);
  tab.toast = () => tab.text(".toasts span");
  tab.undo = () => page.locator(".toasts").getByRole("button", { name: "Undo" }).click();
  tab.messages = async () => (await page.locator("p.bad:visible").allInnerTexts()).map(clean);
  tab.focused = () => page.evaluate(() => { const n = document.activeElement; return n.getAttribute("data-key") || n.id || n.getAttribute("aria-label") || n.tagName.toLowerCase(); });
  tab.stored = key => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  /* The names on the cards of the portfolio, without the tag beside them. */
  tab.cards = () => page.locator("#portfolio-body .row h3").evaluateAll(list => list.map(n => n.firstChild.textContent));
  // The sentences of the notices, without the link that puts them away.
  tab.notices = async () => (await page.locator(".view:not([hidden]) .notices p").allInnerTexts()).map(clean);
  tab.notice = async () => (await tab.notices()).join(" ");
  tab.rows = async () => ((await tab.stored(ROWS)) || { rows: [] }).rows.map(r => r.use);
  tab.menu = async (key, item) => { await page.locator('details[data-key="' + key + '"] > summary').click(); await page.locator('details[data-key="' + key + '"]').getByRole("button", { name: item, exact: true }).click(); };
  /* Chooses a file from the disk, as a person does. To send its content through the
     connection to the browser takes seconds for a large file on a busy machine. */
  tab.pick = async (name, data) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "gaia-")), file = path.join(folder, name);
    folders.push(folder); fs.writeFileSync(file, data);
    await page.locator("#import-file").setInputFiles(file);
  };
  tab.download = async action => {
    const [file] = await Promise.all([page.waitForEvent("download"), action()]), name = file.suggestedFilename();
    return { name, text: fs.readFileSync(await file.path(), "utf-8") };
  };
  tab.copied = async action => {
    const before = await page.evaluate(() => window.copied.length);
    await action();
    await page.waitForFunction(n => window.copied.length > n, before);
    return page.evaluate(() => window.copied[window.copied.length - 1]);
  };
  /* The inputs of the page as its own link describes them. */
  tab.inputs = async () => logic.decodeUseCase((await tab.copied(() => tab.menu("export", "Copy link"))).split("#estimate&")[1]).use;
  tab.table = selector => page.locator(selector).first().evaluate(node => Array.from((node.matches("table") ? node : node.querySelector("table")).rows, r => Array.from(r.cells, c => c.innerText.replace(/\s+/g, " ").trim())));
  /* The same check until it passes, for what the page redraws a moment later. */
  tab.soon = async body => { for (let i = 0; ; i++) { try { return await body(); } catch (err) { if (i > 40) throw err; await page.waitForTimeout(50); } } };
  /* Two frames later every redraw of the last action is done. */
  tab.settled = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  await tab.goto(o.hash);
  return tab;
}

const clean = text => text.replace(/\s+/g, " ").trim();
/* assert.match() without printing a whole view when it fails. */
const says = (text, pattern, what) => assert.ok(pattern.test(text), (what ? what + ": " : "") + pattern + " is not in: " + (text.length > 400 ? text.slice(0, 400) + " ..." : text));

/* check("name", options, async tab => { ... }) */
function check(name, o, body) {
  test(name, { timeout: 60000 }, async t => {
    const context = await openContext(o), tabs = [], tab = await openTab(context, o);
    tabs.push(tab);
    tab.another = async more => { const next = await openTab(context, Object.assign({}, o, more)); tabs.push(next); return next; };
    try {
      await body(tab, t);
      assert.deepEqual(tabs.flatMap(x => x.wrong), [], "the page asks for nothing and logs nothing");
    } catch (err) {
      if (process.env.GAIA_SHOTS) await tab.page.screenshot({ path: path.join(process.env.GAIA_SHOTS, name.replace(/[^\w]+/g, "-").slice(0, 80) + ".png"), fullPage: true }).catch(() => {});
      throw err;
    } finally { await context.close(); }
  });
}

/* ------------------------------------------------------- expected values */
/* blank() is what the page opens with. make() has token counts of its own, so that
   a test can spell them out, also when the examples of the classes change. */
const blank = patch => Object.assign(logic.blankUseCase(), patch);
const make = patch => blank(Object.assign({ tokens_in: 500, tokens_out: 300 }, patch));
const linkOf = use => "#estimate&" + logic.encodeUseCase(use);
/* The model that the page opens with. A newer model may replace any row that is
   current today, and any row may get a figure of its own, so a test takes its
   names from here. BIG is a model for which the page suggests a smaller one with
   a percentage, which it names only where both figures are of one kind. */
const START = logic.D.defaults.model;
const smaller = model => logic.topLevers(logic.evaluate(make({ model })), 3).find(l => l.id === "right_size" && l.comparable);
const BIG = [START].concat(logic.CURRENT.map(m => m.model)).find(smaller), SMALLER = smaller(BIG).value;
/* The place that version 2.3.0 opens with, written out, and FIRST with its model
   too. A test that spells out a result uses them, so that newer figures and grid
   factors do not change what the test expects. */
const WORLD = { region: logic.OWN, own_region: { label: "World 2024", ci: 473, ewif: 2 }, facility: logic.OWN, own_facility: { pue: 1.2, wue: 1 }, adder: 0.25 };
const FIRST = Object.assign({ model: logic.OWN, own_model: { label: "Model of 2.3.0", e_out: 0.3, lo: 0.3 / 3, hi: 0.3 * 3, tier: "T4", source: "Class placeholder" } }, WORLD);
const literally = words => words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const stored = uses => ({ [ROWS]: { version: 3, rows: uses.map((use, i) => ({ id: "row" + (i + 1), use })) } });

/* "1.26 kWh" as a number in the base unit of its quantity: Wh, g or mL. It
   reads what the page shows without using the functions that wrote it. */
const UNITS = {
  "µWh": 1e-6, "mWh": 1e-3, "Wh": 1, "kWh": 1e3, "MWh": 1e6, "GWh": 1e9, "TWh": 1e12,
  "µg CO₂e": 1e-6, "mg CO₂e": 1e-3, "g CO₂e": 1, "kg CO₂e": 1e3, "t CO₂e": 1e6, "Mt CO₂e": 1e12, "µL": 1e-3, "mL": 1, "L": 1e3, "m³": 1e6,
};
function amounts(text) {
  const m = /^([\d.,]+(?: to [\d.,]+)?) (.+)$/.exec(text.trim());
  assert.ok(m && UNITS[m[2]], "a quantity with a known unit: " + text);
  return m[1].split(" to ").map(n => Number(n.replace(/,/g, "")) * UNITS[m[2]]);
}
/* Equal to the digits that are shown: three for a value, two for a bound. */
function sameAmount(text, want, what, digits) {
  amounts(text).forEach((got, i) => {
    const x = [].concat(want)[i], slack = 0.51 * Math.pow(10, 1 - (digits || (Array.isArray(want) ? 2 : 3)));
    assert.ok(x === 0 ? got === 0 : Math.abs(got / x - 1) <= slack, what + ": the page shows " + text + ", the engine gives " + x);
  });
}

/* The schema check that the logic tests use, for what the browser saved. */
function assertValid(text) {
  const out = spawnSync("python3", [path.join(ROOT, "schemas", "validate.py"), "-"], { input: JSON.stringify(JSON.parse(text)), encoding: "utf-8" });
  assert.equal(out.status, 0, out.stdout + out.stderr);
}
const fixture = name => path.join(__dirname, "..", "fixtures", name);

module.exports = { ADDRESS, BIG, DESKTOP, FIRST, PAGE, PHONE, ROOT, ROWS, SMALLER, START, VIEWS, WORLD, amounts, assert, assertValid, blank, check, fixture, linkOf, literally, logic, make, sameAmount, says, stored };
