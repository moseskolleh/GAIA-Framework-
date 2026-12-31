/* ==========================================================================
   portfolio.js: all use cases in one list, with totals and next steps.
   ========================================================================== */
const evaluated = () => state.rows.map(r => Object.assign(evaluate(r.use), { id: r.id }));

/* §5.4 in order of urgency: re-architect, intervene, then the rest. */
function urgency(e) {
  if (!e.result) return 0;
  const fails = e.flag === "F1" || e.flag === "F2+", heavy = "CD".indexOf(e.result.grade) >= 0;
  return e.result.grade === "E" ? 1 : heavy && fails ? 2 : heavy ? 3 : fails ? 4 : e.flag === engine.NOT_ASSESSED ? 5 : 6;
}
/* Opens a row for editing. A row that is open already goes on as it is. */
function editRow(id, view) {
  const row = state.rows.find(r => r.id === id);
  if (!row || (state.editing !== id && !mayLeave())) return false;
  if (state.editing !== id) openUse(row.use, row);
  location.hash = "#" + (view || "estimate");
  return true;
}

function rowCard(e) {
  const u = e.use, r = e.result, fact = (label, kind, x) => h("div.fact", null, h("small", null, label), h("b", null, show(kind, inPeriod(x))), h("small", null, range(kind, e.low(inPeriod(x)), inPeriod(x), e.high(inPeriod(x)))));
  return h("li.card.row", null,
    h("div.who", null, r ? gradeChip(r.grade, true) : h("span.grade.big.none", { "aria-hidden": "true" }, "–"),
      h("div", null, h("h3", null, nameOf(u), e.id === state.editing && h("span.tag", null, unsaved() ? "Open, changes not saved" : "Open")), h("p", null, modelName(u) + ", " + TASK_ROW[u.task].name + ", " + volumeWords(u)),
        h("p", null, DEPLOYMENT_ROW[u.deployment].name + ", " + regionWords(u) + ", " + facilityWords(u)),
        h("p.guidance", null, r ? [h("b", null, e.flag === engine.NOT_ASSESSED ? "Fit not assessed." : "Fit " + e.flag + "."), " ", e.guidance + ". ", reviewWords(u)] : h("span.bad", null, e.problems.map(p => p.message).join(" "))),
        e.notices.indexOf("always_reasons") >= 0 && h("p.caution", null, icon("warn"), "This model always reasons. Check that its hidden tokens are counted."))),
    r && h("div.facts3", null, fact("Energy", "kwh", r.energy_month_kwh), fact("Carbon", "kg", r.carbon_kg), fact("Water", "l", r.water_l)),
    h("div.rowactions", null, button("Edit", () => editRow(e.id), { key: "edit-" + e.id, name: "Edit " + nameOf(u), icon: "edit" }),
      button("Plan", () => editRow(e.id, "act"), { key: "plan-" + e.id, name: "Plan measures for " + nameOf(u) }),
      button("Duplicate", () => addUses([u], "Duplicated “" + nameOf(u) + "”."), { key: "copy-" + e.id, name: "Duplicate " + nameOf(u), icon: "copy", bare: true, title: "Duplicate" }),
      button("Delete", ev => {
        if (e.id === state.editing && !mayLeave()) return;
        const li = ev.currentTarget.closest("li"), near = li.nextElementSibling || li.previousElementSibling, next = near && near.querySelector("[data-key]");
        changeRows(rows => rows.filter(x => x.id !== e.id), "Deleted “" + nameOf(u) + "”.");
        if (next) focusAgain([next]);
      }, { key: "del-" + e.id, name: "Delete " + nameOf(u), icon: "bin", bare: true, title: "Delete" })));
}
function totals(ok) {
  const tile = (label, kind, key, note) => { const t = sumOf(ok, key), p = x => inPeriod(x); return h("div.card.tile", null, h("small", null, label), h("b", null, show(kind, p(t.central))), h("small", null, range(kind, p(t.low), p(t.central), p(t.high)), note && h("br"), note)); };
  const grades = engine.GRADES.map(g => [g, ok.filter(e => e.result.grade === g).length]).filter(x => x[1]);
  const market = ok.filter(e => e.result.carbon_market_kg !== null).length, open = ok.filter(e => e.flag === engine.NOT_ASSESSED).length;
  return h("div.tiles", null, tile("Energy " + PERIOD[state.period].per, "kwh", "energy_month_kwh"), tile("Carbon, location-based", "kg", "carbon_kg", market === ok.length && market ? "Market-based: " + show("kg", inPeriod(sumOf(ok, "carbon_market_kg").central)) : ""), tile("Water", "l", "water_l"),
    h("div.card.tile", null, h("small", null, "Grades"), h("p.gradecount", null, grades.map(([g, n]) => h("span", null, gradeChip(g), " ", count(n)))), h("small", null, open ? plural(open, "use case") + " not assessed for fit" : "All assessed for fit")));
}
const rowLink = (e, key) => h("button.link.name", { type: "button", "data-key": key + e.id, onclick: () => editRow(e.id, "act") }, nameOf(e.use));
function firstSteps(ok) {
  const urgent = ok.filter(e => urgency(e) <= 2).sort((a, b) => urgency(a) - urgency(b) || b.result.carbon_kg - a.result.carbon_kg);
  const seen = {}, best = opportunities(ok).filter(x => { const k = x.index; seen[k] = (seen[k] || 0) + 1; return seen[k] === 1; }).slice(0, 5);
  const gaps = gapsOf(ok), byCarbon = ok.slice().sort((a, b) => b.result.carbon_kg - a.result.carbon_kg), sum = sumOf(ok, "carbon_kg").central;
  const top = byCarbon.slice(0, 8), say = inOneUnit("kg", top.map(e => inPeriod(e.result.carbon_kg))), saved = inOneUnit("kg", best.map(x => x.lever.comparable ? inPeriod(x.saves) : 0));
  const bars = top.map(e => ({ label: nameOf(e.use), mark: gradeChip(e.result.grade), share: sum ? e.result.carbon_kg / sum : 0, value: say(inPeriod(e.result.carbon_kg)) + (sum ? ", " + sig(100 * e.result.carbon_kg / sum) + "%" : "") }));
  return h("div.cols.two", null,
    h("section.card.pad", null, h("h2", null, "What to do first"),
      urgent.length > 0 && h("div", null, h("h3", null, "Needs a decision"), h("ul.plain", null, urgent.slice(0, 5).map(e => h("li", null, rowLink(e, "urgent-"), ": " + e.guidance + ".")))),
      h("h3", null, "Largest savings"),
      best.length ? h("ol.todo", null, best.map(x => h("li", null, h("span", null, rowLink(ok[x.index], "save-"), h("small", null, x.lever.row.short + ": " + x.lever.text)),
        h("span.v", null, x.lever.comparable ? ["−" + saved(inPeriod(x.saves)), h("small", null, PERIOD[state.period].per)] : [icon("lower"), h("small", null, "lower, size unknown")]))))
        : h("p.hint", null, "No measure that changes an input lowers these results further."),
      h("p.hint", null, "One measure per use case, by carbon. Effects of several measures do not add up.")),
    h("section.card.pad", null, h("h2", null, "Where the carbon is"), shareBars(bars), byCarbon.length > 8 && h("p.hint", null, "The 8 largest of " + byCarbon.length + " use cases."),
      gaps.length > 0 && [h("h3", null, "Still missing"), h("ul.plain.small", null, gaps.map(g => h("li", null, g)))]));
}
const exportAll = {
  json: () => download(fileName("portfolio", "json"), JSON.stringify(buildReport(evaluated(), readMeta()), null, 2), "application/json"),
};
let order = "urgency";
const ORDERS = { urgency: ["Most urgent first", (a, b) => urgency(a) - urgency(b) || carbonOf(b) - carbonOf(a)], carbon: ["Most carbon first", (a, b) => carbonOf(b) - carbonOf(a)], name: ["By name", (a, b) => nameOf(a.use).localeCompare(nameOf(b.use))] };
const carbonOf = e => e.result ? e.result.carbon_kg : 0;

function drawPortfolio() {
  const all = evaluated(), ok = all.filter(e => e.result), lost = load(KEYS.lost, "");
  redraw(byId("portfolio-actions"), all.length > 0 && periodSwitch(),
    button("New use case", () => { if (startNew()) location.hash = "#estimate"; }, { kind: all.length ? "primary" : "", icon: "plus" }),
    button("Import", importSheet, { icon: "up" }),
    all.length > 0 && h("details.menu", { "data-key": "all" }, h("summary.btn", null, "Export", icon("chevron")), h("div", null, csvButtons(fileName("portfolio", "csv"), commas => recordsCSV(evaluated(), commas)), button("Download JSON", exportAll.json),
      button("Delete all", () => { if (mayLeave()) changeRows(() => [], "Deleted " + plural(all.length, "use case") + "."); }))));
  const warn = [state.memoryOnly && all.length > 0 && callout("warn", "This browser could not store your portfolio. It is lost when you close the tab, so export it first."),
    location.protocol === "file:" && callout("", "You opened this page as a file. A browser does not always keep what a file stores. If use cases are missing, reload the page. Export a copy when you finish."),
    lost && callout("warn", h("p", null, "The stored portfolio could not be read. Its text is set aside in this browser."),
      h("p.links", null, textLink("Download the text", () => download("gaia-unreadable.txt", lost, "text/plain")), textLink("Remove it", () => { keep(KEYS.lost, ""); if (!all.length) keep(KEYS.rows, { version: 3, rows: [] }); drawPortfolio(); })))];
  if (!all.length) {
    redraw(byId("portfolio-body"), warn, h("div.cols.three.start", null,
      h("section.card.pad", null, h("h2", null, "Start from your estimate"), h("p", null, "Add the use case you have on the Estimate page: " + modelName(state.use) + ", " + volumeWords(state.use) + "."), button("Add the current estimate", addCurrent, { kind: "primary", icon: "plus", disabled: problemsOf(state.use).length > 0 })),
      h("section.card.pad", null, h("h2", null, "Load your usage data"), h("p", null, "The usage exports of OpenAI and Anthropic, OpenTelemetry traces and any table with tokens per model. The file stays in this browser."), button("Import usage", importSheet, { icon: "up" })),
      h("section.card.pad", null, h("h2", null, "Fill in a table"), h("p", null, "One row per use case, in any spreadsheet program. Your own list or the Inventory sheet of the Excel workbook works too, saved as CSV."), button("Download the CSV template", saveTemplate, { icon: "down" }))));
    return;
  }
  const sorter = selectField({ key: "order", label: "Order", get: () => order, set: v => { order = v; drawPortfolio(); }, options: Object.keys(ORDERS).map(k => [k, ORDERS[k][0]]) });
  sorter.sync([]);
  const none = all.length - ok.length;
  redraw(byId("portfolio-body"), warn, ok.length > 0 && [none > 0 && callout("warn", plural(none, "use case") + " without a result. The totals leave " + (none === 1 ? "it" : "them") + " out. The list below says what to correct."), totals(ok), firstSteps(ok)],
    h("div.listhead", null, h("h2", null, plural(all.length, "use case")), sorter.node),
    h("ul.rows", null, all.slice().sort(ORDERS[order][1]).map(rowCard)),
    h("p.hint", null, "Totals add up the low bounds and the high bounds, as if every figure erred in the same direction. The real range is likely narrower."));
}
