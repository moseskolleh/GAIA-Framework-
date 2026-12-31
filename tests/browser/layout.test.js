/* What has to fit: windows of every size, wide and large fonts, wide text
   spacing and paper. */
"use strict";
const { ADDRESS, PHONE, SMALLER, VIEWS, assert, check, linkOf, logic, make, says, stored } = require("./lib.js");

const LIST = [
  make({ name: "Support bot", requests: 420000, market_ci: 412.5, plan: { clean_region: "Norway", cache: 0.6, meter: true }, owner: "Platform team", review: "2027-03-31" }),
  make({ name: "Agent", model: "GPT-6 Astra", task: "R", tokens_in: 20000, tokens_out: 40000, requests: 9e8, region: "India", frugality: [false, false, true] }),
  make({ name: "Archive search with a name that is longer than most", model: "Gemma 4 E2B", task: "L", tokens_in: 300, tokens_out: 80, requests: 5, region: "United Arab Emirates", facility: "Hyperscale cloud (typical)", frugality: [true, true, true] }),
];
const STORE = Object.assign(stored(LIST), { "gaia.compare.v1": LIST.map((use, i) => ({ id: "x" + i, use })), "gaia.report.v1": { title: "Support", organisation: "Acme", prepared_by: "Platform team" } });
/* Numbers of every length: a small one, a very large one and one with a third row. */
const ENTRIES = [make({ requests: 1, tokens_in: 0, tokens_out: 1 }), make({ requests: 1e12, tokens_in: 9e5, tokens_out: 9e5 }), make({ model: "GPT-6 Astra", task: "R", tokens_in: 2000, tokens_out: 4000, requests: 87654321, region: "India", market_ci: 412.5, users: 1234, requests_per_outcome: 3, plan: { clean_region: "Norway", cache: 0.6 } })];

/* What is wider than the window or than the box that holds it. A box that a
   person can scroll may hold more than it shows, but not one with a result:
   no scroll bar of a tablet says that a column is missing. */
const spill = () => {
  const room = document.documentElement.clientWidth, view = document.querySelector(".view:not([hidden])"), out = new Set(), say = (what, n, a, b) => out.add(what + " " + (n.innerText || "").slice(0, 40).replace(/\s+/g, " ") + ": " + Math.round(a) + " in " + Math.round(b));
  if (document.documentElement.scrollWidth > room) out.add("the page: " + document.documentElement.scrollWidth + " in " + room);
  view.querySelectorAll(".card, .group, .choice, .btn, .document, .callout, .field").forEach(n => { if (n.getClientRects().length && !n.closest(".scroll") && n.scrollWidth > n.clientWidth + 1) say("box", n, n.scrollWidth, n.clientWidth); });
  document.querySelectorAll("header.site a, header.site button").forEach(n => { const r = n.getBoundingClientRect(); if (r.right > room + 1) say("header", n, r.right, room); });
  view.querySelectorAll(":is(.figures, .details, .planned) .scroll").forEach(n => { if (n.scrollWidth > n.clientWidth + 1) say("table", n, n.scrollWidth, n.clientWidth); });
  view.querySelectorAll(".figures td").forEach(n => { const text = document.createRange(), box = n.getBoundingClientRect(); text.selectNodeContents(n); const r = text.getBoundingClientRect(); if (r.width && (r.right > box.right + 1 || r.left < box.left - 1)) say("number", n, r.width, box.width); });
  return Array.from(out);
};
/* Words of a view that are broken in the middle. A web address may be. */
const split = selector => Array.from(document.querySelectorAll(selector)).flatMap(box => {
  const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), out = [];
  for (let n; (n = walk.nextNode());) for (const m of n.data.matchAll(/[\p{L}\p{N}.,%()]+/gu)) {
    const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
    const tops = new Set(Array.from(r.getClientRects(), q => Math.round(q.top)));
    if (tops.size > 1 && m[0].length < 23) out.push(m[0]);
  }
  return out;
});

const broken = (page, selector) => page.evaluate("(" + split + ")(" + JSON.stringify(selector) + ")");
/* The rows in which a name lies on the figures of the same row. */
const clash = ([row, name, figures]) => Array.from(document.querySelectorAll(row)).filter(tr => {
  const lines = q => Array.from(tr.querySelectorAll(q)).filter(n => n.checkVisibility()).flatMap(n => { const r = document.createRange(); r.selectNodeContents(n); return Array.from(r.getClientRects()); }), b = lines(figures);
  return lines(name).some(x => b.some(y => x.right > y.left + 1 && x.left < y.right - 1 && x.bottom > y.top + 2 && x.top < y.bottom - 2));
}).map(tr => tr.innerText.slice(0, 40).replace(/\s+/g, " "));

/* The page uses the fonts of the system, so a text takes more room on one
   machine than on another. These are the widest of the usual ones. */
const WIDE = ':root { --sans: Verdana, "DejaVu Sans", "Bitstream Vera Sans", sans-serif; --serif: "DejaVu Serif", "Bitstream Vera Serif", Georgia, serif; }';
const SPACING = "* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important; } p { margin-bottom: 2em !important; }";
for (const [name, o, widths] of [
  ["", {}, [320, 360, 390, 430, 700, 760, 901, 1000, 1280, 1366, 1920]],
  [" in a wide font", {}, [320, 360, 390, 430, 700, 760, 901, 1000, 1280, 1366, 1920]],
  [" in a wide font with the text spacing of WCAG 1.4.12", {}, [320, 390, 500, 700, 901, 1000, 1366, 1920]],
  [" in a wide font with a text size of 32 px in the browser", { font: 32 }, [390, 700, 901, 1000, 1366, 1920]],
]) {
  check("nothing is wider than the window" + name, Object.assign({ store: STORE }, o), async tab => {
    const { page, visit, settled } = tab;
    if (/wide font/.test(name)) await page.addStyleTag({ content: WIDE });
    if (/spacing/.test(name)) await page.addStyleTag({ content: SPACING });
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      for (const hash of VIEWS.map(v => "#" + v).concat(ENTRIES.map(linkOf))) {
        await visit(hash); await page.locator("#view-" + hash.slice(1).split("&")[0]).waitFor(); await settled();
        assert.deepEqual(await page.evaluate(spill), [], hash.slice(0, 90) + " at " + width + " px");
      }
    }
  });
}

check("the grade, the numbers and the next steps are in sight beside the form, also in a low window", {}, async ({ page, at, settled, press }) => {
  const inSight = (selector, high) => page.locator(selector).first().evaluate((n, max) => { const r = n.getBoundingClientRect(); return r.top >= 0 && r.bottom <= max + 1; }, high);
  const parts = [["the grade", "#estimate-result .grade"], ["the first number", "#estimate-result .figures tbody td"], ["Add to portfolio", '#estimate-result [data-key="Add to portfolio"]'], ["Compare", '#estimate-result [data-key="Compare"]'], ["Export", '#estimate-result details[data-key="export"]']];
  for (const [width, height] of [[1280, 720], [1366, 768], [1366, 620], [1440, 789], [1000, 500], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    for (const y of [0, 250, 1200]) {
      await page.evaluate(top => scrollTo(0, top), y); await settled();
      // The introduction takes its room at the top of the page.
      for (const [what, selector] of y ? parts : parts.slice(0, height > 600 ? 2 : 1)) assert.ok(await inSight(selector, height), what + " is in sight in " + width + " x " + height + ", scrolled by " + y);
    }
  }
  await page.setViewportSize({ width: 1366, height: 620 }); await page.evaluate(() => scrollTo(0, 0)); await press("Add to portfolio"); await at("Save as new").waitFor();
});

check("no word and no number of the result is broken on a small phone", { size: [320, 700], touch: true }, async ({ page, visit, settled }) => {
  for (const [font, width] of ["", WIDE].flatMap(font => [320, 328, 336, 344, 360, 390].map(width => [font, width]))) {
    if (font) await page.addStyleTag({ content: font });
    await page.setViewportSize({ width, height: 700 });
    // Ten digits, as in the largest entry, may break. Nobody runs a trillion requests a month.
    for (const hash of ["#estimate", linkOf(ENTRIES[0]), linkOf(ENTRIES[2])]) {
      await visit(hash); await settled();
      assert.deepEqual(await broken(page, "#estimate-result .figures"), [], hash.slice(0, 90) + " at " + width + " px" + (font && " in a wide font"));
    }
  }
});

for (const font of [16, 20, 24]) check("a date is never broken at its strokes with a text size of " + font + " px", { font, size: [320, 700], store: STORE, touch: true }, async ({ page, visit, settled }) => {
  const dates = () => {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), out = [];
    document.querySelectorAll(".view:not([hidden]) details").forEach(d => { d.open = true; });
    for (let n; (n = walk.nextNode());) for (const m of n.parentNode.checkVisibility() ? n.data.matchAll(/\d{4}-\d\d-\d\d/g) : []) {
      const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + 10);
      out.push([new Set(Array.from(r.getClientRects(), q => Math.round(q.top))).size, n.parentNode.parentNode.innerText.slice(0, 60)]);
    }
    return out;
  };
  const late = "act&" + linkOf(make({ review: "2026-03-31", plan: { cache: 0.6 } })).split("&").slice(1).join("&");
  for (const width of [320, 336, 352, 368, 384, 400, 416]) {
    await page.setViewportSize({ width, height: 700 });
    for (const view of ["portfolio", "estimate", "report", late]) {
      await visit("#" + view); await settled(); const found = await page.evaluate(dates);
      assert.ok(found.length > 0, view + ": dates in sight"); assert.deepEqual(found.filter(d => d[0] > 1), [], view + " at " + width + " px");
    }
  }
});

check("an example in an empty field can be read to its end on a small phone, also in a wide font", { size: [360, 780], touch: true }, async ({ page, go }) => {
  await page.addStyleTag({ content: WIDE });
  for (const view of ["estimate", "act", "report", "models"]) {
    await go(view);
    assert.deepEqual(await page.locator("input[placeholder]:visible").evaluateAll(list => list.filter(n => {
      const s = getComputedStyle(n), pen = document.createElement("canvas").getContext("2d"); pen.font = s.font;
      return pen.measureText(n.placeholder).width > n.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
    }).map(n => n.placeholder)), [], view);
  }
});

check("a closed list shows its whole choice, also the longest one, and follows the arrow keys", { store: STORE }, async ({ page, visit, settled }) => {
  /* Chooses every option in turn, without telling the page to keep it. */
  const cut = () => Array.from(document.querySelectorAll(".view:not([hidden]) select")).filter(n => n.checkVisibility()).flatMap(n => {
    const face = n.parentNode.querySelector(".face"), before = n.selectedIndex, wrong = [];
    for (const i of Array.from(n.options, (_, j) => j).concat(before)) {
      n.selectedIndex = i; n.dispatchEvent(new Event("input", { bubbles: true }));
      const box = face.getBoundingClientRect(), all = n.getBoundingClientRect();
      if (face.textContent !== n.options[i].text || face.scrollWidth > face.clientWidth || face.scrollHeight > face.clientHeight || box.height > all.height + 1 || box.width > all.width + 1) wrong.push(n.dataset.key + ": " + n.options[i].text + " shows " + face.textContent);
    }
    return wrong.concat(n.options.length > 1 ? [] : ["no choice in " + n.dataset.key]);
  });
  let lists = 0;
  for (const width of [320, 390, 768, 1024, 1366]) {
    await page.setViewportSize({ width, height: 900 });
    for (const view of VIEWS) {
      await visit("#" + view); await page.locator("#view-" + view).waitFor(); await settled();
      assert.deepEqual(await page.evaluate(cut), [], view + " at " + width + " px");
      lists += await page.locator("select:visible").count();
    }
  }
  assert.ok(lists > 30, "lists: " + lists);
  await visit("#estimate");
  const region = page.locator('[data-key="region"]');
  for (const key of ["ArrowDown", "ArrowDown", "End", "Home"]) {
    await region.press(key); await settled();
    assert.equal(await page.locator(".select:has([data-key=region]) .face").textContent(), await region.evaluate(n => n.selectedOptions[0].text));
  }
});

check("in a low window the way to an own figure stays in sight, and never covers what has the focus", {}, async ({ page, press }) => {
  await page.addStyleTag({ content: WIDE });
  for (const [width, height] of [[640, 360], [844, 390], [320, 460]]) {
    await page.setViewportSize({ width, height }); await press("model");
    const seen = () => page.evaluate(() => { const box = n => n.getBoundingClientRect(), foot = box(document.querySelector("dialog[open] .sheet-foot")), at = box(document.activeElement); return { foot: foot.bottom <= innerHeight && foot.top > 0, focus: at.bottom <= foot.top + 1 && at.top >= -1 }; });
    for (let i = 0; i < 25; i++) { assert.deepEqual(await seen(), { foot: true, focus: true }, width + " x " + height + ", step " + i); await page.keyboard.press("ArrowDown"); }
    await page.keyboard.press("Escape");
  }
});

check("a button that opens the list of models looks like the lists beside it", { store: STORE }, async ({ page, go, press }) => {
  const arrows = () => page.evaluate(() => Array.from(document.querySelectorAll(".cellbtn")).filter(n => n.checkVisibility()).map(n => {
    const box = n.getBoundingClientRect(), arrow = n.querySelector(":scope > svg.icon"), a = arrow && arrow.getBoundingClientRect();
    return a && a.width > 10 && box.right - a.right < 16 && a.top >= box.top && a.bottom <= box.bottom && n.firstChild.getBoundingClientRect().right <= a.left && box.height >= 40;
  }));
  await go("compare"); assert.deepEqual(await arrows(), LIST.map(() => true), "one in each option");
  await go("act"); await page.locator("[data-key=take-right_size]").check(); assert.ok((await arrows()).length && (await arrows()).every(Boolean), "on Act");
  await go("portfolio"); await press("Import"); await page.locator("#import-text").fill("model,requests,input_tokens,output_tokens\ngpt-5.6-terra,100,50000,30000\nmy-own-model,10,5000,3000\n");
  await page.locator("dialog .cellbtn").nth(1).waitFor(); assert.deepEqual(await arrows(), [true, true], "in the import");
});

check("on a phone a model name in the list has the whole width", { size: [320, 640] }, async ({ page, press }) => {
  await press("model");
  const [row, names, tallest] = await page.evaluate(() => [document.querySelector(".prow").clientWidth, Array.from(document.querySelectorAll(".prow b")).map(n => n.clientWidth), Math.max(...Array.from(document.querySelectorAll(".prow")).map(n => n.offsetHeight))]);
  assert.ok(Math.min(...names) > 0.85 * row, "narrowest name: " + Math.min(...names) + " of " + row + " px"); assert.ok(tallest < 200, "tallest row: " + tallest + " px");
});

check("a name without a space breaks instead of widening the page", { store: stored([46, 120].map((n, i) => make({ name: "Kundenserviceautomatisierung_".repeat(5).slice(0, n), requests: 9e6 * (i + 1) }))) }, async ({ page, visit, settled }) => {
  for (const width of [320, 390, 768, 1366]) {
    await page.setViewportSize({ width, height: 900 });
    for (const view of ["portfolio", "report"]) { await visit("#" + view); await page.locator("#view-" + view).waitFor(); await settled(); assert.deepEqual(await page.evaluate(spill), [], view + " at " + width + " px"); }
    await visit("#portfolio"); await settled();
    assert.deepEqual(await page.locator(".link.name").evaluateAll(list => list.filter(n => { const r = n.getBoundingClientRect(), p = n.parentNode.getBoundingClientRect(); return r.right > p.right + 1; }).map(n => n.textContent)), [], "names in their place at " + width + " px");
  }
});

/* The name of an open use case stands in notices and messages too. */
for (const [size, name] of [["51 letters", "customer_support_summary_assistant_production_eu_v2"], ["120 letters", "x".repeat(120)]]) {
  check("a name of " + size + " without a space fits in every notice and message", { store: stored([make({ name: "A" }), make({ name, requests: 500000 })]) }, async ({ page, go, press, type, settled, undo, rows }) => {
    for (const width of [320, 390, 768, 1000]) {
      await page.setViewportSize({ width, height: 900 }); await go("portfolio"); await press("edit-row2"); await type("requests", width);
      for (const view of ["estimate", "compare", "act", "report", "portfolio"]) { await go(view); await settled(); assert.deepEqual(await page.evaluate(spill), [], view + " at " + width + " px, open and not saved"); }
      await go("estimate"); await press("Save changes"); await go("portfolio"); await press("del-row2"); await settled();
      const box = await page.locator(".toast").evaluate(n => Array.from(n.querySelectorAll("button"), b => b.getBoundingClientRect()).map(r => [r.left >= 0, r.right <= innerWidth, r.width >= 24]));
      assert.deepEqual(box, [[true, true, true], [true, true, true]], "Undo and Close of the message at " + width + " px"); await undo(); assert.equal((await rows()).length, 2);
    }
  });
}

for (const [size, font] of [[[320, 700], 16], [[360, 700], 24], [[390, 800], 20]]) {
  check("the import keeps in its dialog what it quotes from a file, at " + size.join(" x ") + " with a text size of " + font + " px", { size, font, touch: true, hash: "#portfolio" }, async ({ page, press, settled }) => {
    const name = logic.CURRENT[0].model, day = "2026-11-01,", rows = (...lines) => lines.join("\n") + "\n", long = "a_name_for_a_column_of_tokens_that_goes_on_and_on_without_a_space";
    await press("Import");
    for (const [hint, text] of [["Not used", rows("date,model,requests,attributes.gen_ai.usage.input_tokens,attributes.gen_ai.usage.output_tokens," + long, day + name + ",5,1000,200,7", "2026-11-02," + name + ",5,1000,200,7")],
      ["rows left out", rows("date,model,requests,input_tokens,output_tokens", day + name + ",5,1000,200", "2026-11-02,my-model,5,1000,200", "https://platform.example.com/usage/export?id=77,,,,", "Total_for_the_billing_period_November_2026,,10,2000,400")]]) {
      await page.locator("#import-text").fill(text); await page.locator("dialog .preview .hint", { hasText: hint }).waitFor(); await settled();
      assert.deepEqual(await page.evaluate(() => Array.from(document.querySelectorAll("dialog, dialog .preview, dialog .hint")).filter(n => n.scrollWidth > n.clientWidth + 1).map(n => n.tagName + "." + n.className + " " + n.innerText.slice(0, 60))), [], "wider than its box");
      assert.deepEqual(await broken(page, "dialog .cellbtn"), [], "broken words");
    }
  });
}
check("the names of the measures on Act stand beside their figures, whole", { hash: linkOf(ENTRIES[2]) }, async ({ page, go, visit, settled }) => {
  await go("act");
  for (const font of ["", WIDE]) {
    if (font) await page.addStyleTag({ content: font });
    for (const hash of ["#act", linkOf(make({}))]) {
      if (hash !== "#act") { await visit(hash); await settled(); await go("act"); }
      for (const width of [320, 390, 700, 705, 740, 785, 900, 901, 960, 1000, 1024, 1060, 1100, 1160, 1200, 1230, 1264, 1265, 1366, 1920]) {
        await page.setViewportSize({ width, height: 900 }); await settled(); const where = "at " + width + " px" + (font && " in a wide font");
        assert.deepEqual([await broken(page, ".lever .take"), await page.evaluate(clash, [".lever", ".take", ".effect"])], [[], []], where);
      }
    }
  }
});

check("the button with the chosen model shows every name whole", {}, async ({ page, settled }) => {
  /* Writes one name after the other into the button. */
  const cut = "(names => { const split = " + split + ", b = document.querySelector('.modelbtn b'), was = b.textContent, out = names.filter(n => { b.textContent = n; return split('.modelbtn b').length > 0; }); b.textContent = was; return out; })(" + JSON.stringify(logic.CURRENT.map(m => m.model)) + ")";
  for (const font of ["", WIDE]) {
    if (font) await page.addStyleTag({ content: font });
    for (const width of [320, 344, 360, 390, 430, 480, 481, 700, 760, 900, 901, 912, 928, 960, 992, 993, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 }); await settled(); assert.deepEqual(await page.evaluate(cut), [], "at " + width + " px" + (font && " in a wide font"));
      assert.deepEqual(await page.evaluate(clash, [".modelbtn", "b", ".v"]), [], "name and figure at " + width + " px");
    }
  }
});

const FEW = [make({ name: "Agent", model: "GPT-6 Astra", task: "R", tokens_in: 20000, tokens_out: 40000, requests: 9e8, region: "India" }), make({ name: "Support bot", requests: 420000 }), make({ name: "Meeting notes", requests: 9000 }), make({ name: "Translation", requests: 60000 })];
for (const font of [16, 24, 28]) {
  check("names and figures keep apart on a small phone with a text size of " + font + " px", { font, size: [320, 800], touch: true, store: Object.assign(stored(FEW), { "gaia.compare.v1": [{ id: "x1", use: make({ model: SMALLER }) }] }) }, async ({ page, go, settled }) => {
    for (const width of [320, 344, 360, 390, 430]) {
      const where = " at " + width + " px"; await page.setViewportSize({ width, height: 800 });
      await go("portfolio"); await settled(); assert.deepEqual([await broken(page, ".shares .name, .todo li, .facts3"), await page.evaluate(clash, [".shares li", ".name", ".v"])], [[], []], "the lists of the portfolio" + where);
      await go("estimate"); await settled(); assert.deepEqual(await broken(page, ".savings li"), [], "What would change the most" + where);
      await go("compare"); await settled(); assert.deepEqual(await broken(page, "#compare-chart .irow"), [], "the chart of Compare" + where);
      await go("models"); await settled(); assert.equal(await page.locator("tr[data-model]").count(), 40);
      assert.deepEqual(await page.evaluate(clash, ["tr[data-model]", "th b, th small", "td.num b, td.num small"]), [], "the list of models" + where); assert.deepEqual(await broken(page, ".models thead"), [], "the head of the list" + where);
      // Far down in the list the head with the buttons for sorting is still there.
      await page.locator("tr[data-model]").nth(12).evaluate(n => { n.scrollIntoView({ block: "center" }); }); await settled();
      assert.ok(Math.abs(await page.locator(".models thead .sort").first().evaluate(n => n.closest("th").getBoundingClientRect().top)) <= 1, "the head of the list stays in sight" + where);
    }
  });
}

/* What stands in one row of a box and lies on the next one. */
const pile = selector => Array.from(document.querySelectorAll(selector)).flatMap(box => {
  const text = n => { const r = document.createRange(); r.selectNodeContents(n); return Array.from(r.getClientRects()).filter(q => q.width && q.height); }, parts = Array.from(box.children).filter(n => n.checkVisibility());
  return parts.slice(1).filter((n, i) => Math.max(...text(parts[i]).map(q => q.bottom), 0) > Math.min(...text(n).map(q => q.top), Infinity) + 2).map(n => n.innerText.slice(0, 30).replace(/\s+/g, " "));
});
for (const font of [16, 24, 28]) {
  check("the list of models to choose from and their chart keep words and numbers whole with a text size of " + font + " px", { font, size: [320, 800] }, async ({ page, go, press, settled }) => {
    for (const css of ["", WIDE]) {
      if (css) await page.addStyleTag({ content: css });
      for (const width of [320, 340, 360, 390, 480, 700, 1000, 1280]) {
        const where = "at " + width + " px" + (css && " in a wide font"); await page.setViewportSize({ width, height: 800 });
        await go("models"); await settled(); assert.deepEqual(await broken(page, ".strip .name, .mdot.shared"), [], "the chart " + where);
        assert.ok(await page.locator(".strip .mdot.shared").count() > 0); if (width > 480) continue;
        await go("estimate"); await press("model"); await settled(); assert.deepEqual(await page.evaluate(pile, "dialog .sheet-body"), [], "the dialog " + where); await page.keyboard.press("Escape");
      }
    }
  });
}

check("the notice on Act keeps its distance from the cards", { hash: linkOf(make({ task: "L", tokens_out: 212 })) }, async ({ page, go }) => {
  await go("act");
  const gap = await page.evaluate(() => document.querySelector("#act-body .bench").getBoundingClientRect().top - document.querySelector("#act-body .callout.warn").getBoundingClientRect().bottom);
  assert.ok(gap >= 12, "gap: " + gap);
});

check("the header keeps its height, and what stays below it knows it", { store: STORE }, async ({ page, settled }) => {
  for (const width of [1360, 1000, 700, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const seen = [];
    for (let i = 0; i < 6; i++) { await settled(); seen.push(await page.evaluate(() => { const head = document.querySelector("header.site"), stays = getComputedStyle(head).position === "sticky"; return [head.offsetHeight, (stays ? head.offsetHeight : 0) - parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--bar"))].join(); })); }
    assert.equal(new Set(seen).size, 1, width + " px: " + seen.join(" | ")); assert.equal(seen[0].split(",")[1], "0", "--bar is the height of the header at " + width + " px");
  }
});

/* The width of A4 and of Letter between the margins of print.css, in CSS px. */
for (const [paper, width] of [["A4", 688], ["Letter", 710]]) {
  check("every view fits on " + paper + ", and no short word is broken", { store: STORE }, async ({ page, visit, settled }) => {
    await page.setViewportSize({ width, height: 1000 }); await page.emulateMedia({ media: "print" });
    for (const view of VIEWS) {
      await visit("#" + view); await page.locator("#view-" + view).waitFor(); await settled();
      const wide = await page.evaluate(room => Array.from(document.querySelectorAll("body *")).filter(n => { const r = n.getBoundingClientRect(); return r.width && r.right > room + 1 && !n.closest("svg, .sr"); }).map(n => n.tagName + "." + n.className + " " + n.innerText.slice(0, 40)).slice(0, 4), width);
      assert.deepEqual(wide, [], view + " is wider than the paper");
      assert.deepEqual(await broken(page, "#view-" + view + " :is(th, td, h1, h2, h3, li, p)"), [], view + " breaks these words");
    }
  });
}

check("paper keeps the names, leaves out what can only be pressed, and says where it comes from", { store: STORE }, async ({ page, go, text, settled }) => {
  await go("portfolio"); const names = await page.locator("#portfolio-body .link.name").allInnerTexts(); assert.ok(names.length >= 4);
  await page.emulateMedia({ media: "print" }); await settled();
  assert.deepEqual(await page.locator("#portfolio-body .link.name:visible").allInnerTexts(), names, "Needs a decision and Largest savings name the use cases");
  for (const view of VIEWS) {
    await page.emulateMedia({ media: "screen" }); await go(view); await page.evaluate(() => dispatchEvent(new Event("beforeprint"))); await page.emulateMedia({ media: "print" }); await settled();
    assert.deepEqual(await page.locator("main .btn:visible, main .x:visible, header.site:visible, #minibar:visible, .toasts:visible").allInnerTexts(), [], view + " prints no control");
    says(await text("#imprint"), new RegExp("^GAIA " + logic.D.version.replace(/\./g, "\\.") + " of " + logic.D.version_date + "\\. Printed on \\d{4}-\\d\\d-\\d\\d\\. " + ADDRESS + "#" + view + (view === "compare" ? "&s=.*&s=" : view === "estimate" ? "&m=" : "$")));
    assert.equal(await page.locator("main details:not(.menu):not([open]):visible").count(), 0, view + " prints what a detail holds");
    // A browser prints no background unless the page asks for it. Bars, dots and the squares of a legend are backgrounds.
    assert.deepEqual(await page.evaluate(() => Array.from(document.querySelectorAll("main *")).filter(n => { const c = getComputedStyle(n), r = n.getBoundingClientRect(); return r.width && r.height && n.checkVisibility() && !/, 0\)|\(255, 255, 255\)/.test(c.backgroundColor) && (!(n.innerText || "").trim() || n.matches(".changed")) && c.printColorAdjust !== "exact"; }).map(n => n.tagName + "." + n.className)), [], view + " prints every coloured mark");
    await page.evaluate(() => dispatchEvent(new Event("afterprint")));
  }
});

check("paper keeps no room for the bar or for a message", { size: PHONE, hash: linkOf(ENTRIES[2]) }, async ({ page, press, settled }) => {
  const room = () => page.evaluate(() => parseFloat(getComputedStyle(document.body).paddingBottom)), on = async media => { await page.emulateMedia({ media }); await settled(); return room(); };
  await page.locator("#minibar").waitFor(); assert.ok(await on("screen") > 60, "the bar has its room on the screen"); assert.equal(await on("print"), 0);
  await on("screen"); await press("Add to portfolio"); await page.locator(".toast").waitFor(); await page.evaluate(() => scrollTo(0, 0)); await page.locator("#minibar").waitFor();
  assert.ok(await on("screen") > 100, "the bar and the message have their room on the screen"); assert.equal(await on("print"), 0);
});

check("paper says that the list of models is only a part of it", { hash: "#models" }, async ({ page, press, settled }) => {
  const part = page.locator("#models-body .onpaper"); assert.ok(await part.isHidden(), "on the screen the button says it");
  await page.emulateMedia({ media: "print" }); await settled(); assert.ok(await part.isVisible()); assert.equal(await part.innerText(), "These are the first 40 of " + logic.CURRENT.length + " models.");
  // Chromium repeats the head of a table on every page, but leaves its buttons blank there. As plain text the names of the columns stay.
  assert.deepEqual(await page.locator(".models thead button").evaluateAll(list => [...new Set(list.map(n => getComputedStyle(n).display))]), ["contents"]); assert.equal(await page.locator(".models tbody .icon:visible").count(), 0, "marks of what can only be pressed");
  await page.emulateMedia({ media: "screen" }); await press("all-models"); await page.emulateMedia({ media: "print" }); await settled(); assert.equal(await part.count(), 0, "the whole list needs no word");
});

/* A table that has to stay in one piece moves to the next page, and leaves the
   page of its heading empty. That made 13 pages of these 40 use cases. */
check("a long table of the report begins on the page of its heading", { hash: "#report", store: stored(Array.from({ length: 40 }, (_, i) => make({ name: "Use case number " + (i + 1) }))) }, async ({ page, settled }) => {
  await page.locator("#report-body .document table").first().waitFor(); await settled();
  const pdf = (await page.pdf({ preferCSSPageSize: true, format: "A4" })).toString("latin1"), pages = (pdf.match(/\/Type\s*\/Page\b/g) || []).length;
  assert.ok(pages > 4 && pages < 12, pages + " pages");
});

check("on a phone a wide table becomes a list with a label for every value", { size: PHONE, touch: true, store: STORE }, async ({ page, go }) => {
  for (const view of ["data", "report", "method", "estimate"]) {
    await go(view);
    const found = await page.evaluate(() => Array.from(document.querySelectorAll(".view:not([hidden]) table.stacked")).filter(t => t.checkVisibility()).map(t => ({
      name: t.caption.innerText, scrolls: t.parentNode.scrollWidth > t.parentNode.clientWidth + 1,
      mute: Array.from(t.querySelectorAll("tbody td")).filter(c => c.innerText.trim() && c.innerText.trim() !== "–" && !(getComputedStyle(c, "::before").content || "").replace(/["\s]|none|normal/g, "")).length,
      roles: ["table", "row", "cell"].every(r => t.matches("[role=table]") && (r === "table" || t.querySelector("[role=" + r + "]"))),
    })));
    assert.ok(found.length > 0 || view === "estimate", view + " has tables"); found.forEach(t => assert.deepEqual([t.scrolls, t.mute, t.roles], [false, 0, true], view + ", " + t.name));
  }
});

check("row labels and section heads stay beside a wide comparison", { size: PHONE, touch: true, store: STORE }, async ({ page, go, settled }) => {
  await go("compare"); const box = page.locator("#compare-body .scroll:has(.matrix)"), left = () => page.evaluate(() => ["tr.band th span", "tbody tr:not(.band) th"].map(s => Math.round(document.querySelector(".matrix " + s).getBoundingClientRect().left)));
  await box.evaluate(n => { n.scrollLeft = 0; }); await settled(); const before = await left();
  await box.evaluate(n => { n.scrollLeft = 300; }); await settled(); assert.equal(await box.evaluate(n => n.scrollLeft), 300, "the table scrolls inside its box");
  (await left()).forEach((x, i) => assert.ok(Math.abs(x - before[i]) <= 1, "it stays at " + before[i] + ", not " + x));
});

check("the comparison stays at the options that were in sight when one of them goes or comes back", { size: PHONE, touch: true, store: STORE }, async ({ page, go, press, undo, settled }) => {
  await go("compare"); const place = to => page.locator("#compare-body .scroll:has(.matrix)").evaluate((n, x) => { if (x !== null) n.scrollLeft = x; return [n.scrollLeft, n.scrollWidth - n.clientWidth]; }, to === undefined ? null : to);
  await place(1e4); await settled(); const [end] = await place(); assert.ok(end > 200, "the last option is in sight: " + end);
  await press("remove-x2"); await settled(); const [after, room] = await place(); assert.deepEqual([after, room < end], [room, true], "as far to the right as the table still goes");
  await place(100); await undo(); await settled(); assert.equal((await place())[0], 100); await press("tip-copy"); await settled(); assert.equal((await place())[0], 100);
});

check("a menu at the foot of the result opens where there is room for it", { size: [1366, 620] }, async ({ page, settled }) => {
  await page.evaluate(() => scrollTo(0, 400)); await page.locator('details[data-key="export"] > summary').click(); await settled();
  const [top, bottom] = await page.locator('details[data-key="export"] > div').evaluate(n => { const r = n.getBoundingClientRect(); return [r.top, r.bottom]; });
  assert.ok(top >= 0 && bottom <= 620, "the whole menu is in sight: " + top + " to " + bottom);
});
