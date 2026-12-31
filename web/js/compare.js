/* ==========================================================================
   compare.js: the current estimate against up to four alternatives.
   The estimate is the baseline and is edited on its own page.
   ========================================================================== */
const MAX_OPTIONS = 4;
let options = null, matrix = null, metric = "energy";
const METRICS = {
  energy: { name: "Energy", kind: "wh", key: "energy_wh", total: ["kwh", "energy_month_kwh"] }, carbon: { name: "Carbon", kind: "g", key: "carbon_g_per_request", total: ["kg", "carbon_kg"] },
  water: { name: "Water", kind: "ml", key: "water_ml_per_request", total: ["l", "water_l"] },
}, QUANTITIES = Object.keys(METRICS);
const letterOf = i => "Option " + (i + 1), optionUse = id => options.find(o => o.id === id).use;

function readOptions() {
  if (options) return options;
  const saved = load(KEYS.compare, []);
  options = rowsFrom(Array.isArray(saved) ? saved : [], r => r && cleanUseCase(r.use), "option-").slice(0, MAX_OPTIONS);
  return options;
}
function setOptions(list) {
  options = list;
  keep(KEYS.compare, options);
  if (state.view === "compare") drawCompare();
}
const addOption = patch => setOptions(readOptions().concat({ id: newId(), use: Object.assign(copyUseCase(state.use), { plan: {}, name: "" }, patch) }).slice(0, MAX_OPTIONS));
const setOption = (id, patch) => setOptions(options.map(o => o.id === id ? { id, use: Object.assign(copyUseCase(o.use), patch) } : o));
function removeOption(o, i) {
  const from = document.activeElement, all = matrix.node.querySelectorAll(".x"), next = all[i + 1] || all[i - 1];
  if (next) next.focus({ preventScroll: true });
  setOptions(options.filter(x => x.id !== o.id));
  toast(letterOf(i) + " removed.", () => {
    const now = readOptions();
    if (now.length >= MAX_OPTIONS) return "There is no room for a fifth alternative.";
    setOptions(now.slice(0, i).concat(o, now.slice(i)));
  }, from);
}
/* The inputs that the numbers of this page depend on. The others stay as they
   are in the estimate. */
const DECIDES = ["model", "own_model", "task", "tokens_in", "tokens_out", "cache", "requests", "region", "own_region", "facility", "own_facility"];
const takeOption = (id, i) => setUse(DECIDES.reduce((o, k) => { o[k] = optionUse(id)[k]; return o; }, {}), letterOf(i) + " is now your estimate.");

/* The rows of the table: a label, how to build a cell for an option and how
   to say the same thing for the estimate. */
const COMPARE_INPUTS = [
  ["Model", "model", u => modelName(u)], ["Region", "region", u => placeCells(u)[0]], ["Data centre", "facility", u => placeCells(u)[1]],
  ["Input tokens", "tokens_in", u => count(u.tokens_in)], ["Output tokens", "tokens_out", u => count(u.tokens_out)],
  ["Cached input", "cache", u => u.cache === null ? "–" : sig(u.cache * 100) + "%"], ["Requests per month", "requests", u => count(u.requests)],
];
function optionField(o, i, key) {
  const get = () => optionUse(o.id), label = letterOf(i) + ": " + COMPARE_INPUTS.find(r => r[1] === key)[0].toLowerCase();
  const base = { key: key + "-" + o.id, field: key, label, cls: "quiet", get: () => get()[key], set: v => setOption(o.id, { [key]: v }) };
  if (key === "model") {
    const id = fieldId(), bad = h("p.bad", { id }), b = listButton({ "data-key": base.key, "aria-describedby": id, onclick: () => pickModel({ title: "Model for " + letterOf(i).toLowerCase(), current: get().model, own: get().own_model, use: get(), onpick: p => setOption(o.id, p) }) });
    return { node: h("div", null, b, bad), sync(problems) {
      b.firstChild.textContent = modelName(get()); b.setAttribute("aria-label", label + ", " + modelName(get()) + ". Change");
      bad.textContent = messageFor(problems, key); b.toggleAttribute("data-bad", !!bad.textContent);
    } };
  }
  if (key === "region" || key === "facility") {
    // A row of the user's own stays with the option while another one is tried.
    const own = "own_" + key, mine = () => get()[own] || state.use[own];
    const names = key === "region" ? [[DEFAULTS.region, "Not known (" + sig(REGION_ROW[DEFAULTS.region].ci) + " g/kWh)"]].concat(REGION_CHOICES) : D.facilities.map(f => [f.profile, f.profile]);
    const f = selectField(Object.assign(base, { options: names, set: v => setOption(o.id, Object.assign({ [key]: v }, v === OWN && { [own]: mine() })) })), sync = f.sync;
    const say = { region: u => regionWords(u), facility: u => facilityWords(u) }[key];
    f.sync = problems => {
      f.fill(names.concat(mine() ? [[OWN, say(Object.assign(copyUseCase(get()), { [key]: OWN, [own]: mine() }))]] : []));
      sync((problems || []).map(p => p.field.indexOf(own) === 0 ? { field: key, message: p.message } : p));
    };
    return f;
  }
  return numberField(Object.assign(base, { whole: key !== "cache", percent: key === "cache", unit: key === "cache" ? "%" : "" }));
}

function buildMatrix() {
  const cols = options, fields = {}, cells = {}, base = {};
  const cell = (row, id, node) => { const td = h("td", null, node); (cells[row] = cells[row] || {})[id] = td; return td; };
  const baseCell = row => { const td = h("td.base"); base[row] = td; return td; };
  const inputs = COMPARE_INPUTS.map(([label, key]) => h("tr", null, h("th", { scope: "row" }, label), baseCell(key),
    cols.map((o, i) => { const f = optionField(o, i, key); fields[key + o.id] = f; return cell(key, o.id, f.node); })));
  const out = (label, row, note) => h("tr", null, h("th", { scope: "row" }, label, note && h("small", null, note)), baseCell(row), cols.map(o => cell(row, o.id)));
  const band = text => h("tr.band", null, h("th", { colspan: cols.length + 2, scope: "colgroup" }, h("span", null, text))), total = band("");
  matrix = { key: cols.map(o => o.id).join(), fields, cells, base, total, chart: h("div.card.chartcard", { id: "compare-chart" }), notes: h("div", { id: "compare-notes" }), adder: h("div", { id: "compare-adder" }), node: scroller("Comparison", h("table.matrix", null, h("caption.sr", null, "Your estimate and the alternatives side by side"),
    h("thead", null, h("tr", null, h("td"), h("th", { scope: "col" }, h("b", null, "Your estimate"), h("a", { href: "#estimate" }, "Edit")),
      cols.map((o, i) => h("th", { scope: "col" }, h("b", null, letterOf(i)), h("span.colactions", null,
        button("Use", () => takeOption(o.id, i), { key: "use-" + o.id, name: "Use " + letterOf(i).toLowerCase() + " as your estimate" }),
        h("button.x", { type: "button", "data-key": "remove-" + o.id, "aria-label": "Remove " + letterOf(i).toLowerCase(), onclick: () => removeOption(options.find(x => x.id === o.id), i) }, icon("close"))))))),
    h("tbody", null, band("What you change"), inputs, band("Result per request"), out("Energy grade", "grade"), out("Fit for purpose", "fit"), out("Evidence", "tier"), out("Energy", "energy"), out("Carbon", "carbon", "location-based"), out("Water", "water"),
      band("Against your estimate, per request"), out("Energy", "d_energy"), out("Carbon", "d_carbon"), out("Water", "d_water"), out("Chance of lower carbon", "chance", "preview of version 3.0"),
      total, out("Energy", "t_energy"), out("Carbon", "t_carbon", "location-based"), out("Water", "t_water")))) };
}

/* The questions are about the job, so the answers count for every option. Only
   the one about the size of the model is open again when the model differs. A
   figure of the user's own can have the name of a row in the table. */
const sameModel = (a, b) => a.model === b.model && a.e_out === b.e_out && !a.own === !b.own;
const fitOf = (base, e) => sameModel(base.config.model, e.config.model) ? base.flag : engine.frugality([base.use.frugality[0], null, base.use.frugality[2]]);
/* What an option changes against the estimate, and what to know about it.
   sure(q): the size of the change is known, not only its direction. */
function versus(base, e) {
  const a = base.config.model, b = e.config.model, d = changeOf(base, e), notes = [], say = (when, text) => { if (when) notes.push(text); };
  const swap = sameModel(a, b) ? { comparable: true } : swapNote(a, b), place = noRegion(base.use) !== noRegion(e.use), sure = q => swap.comparable && (q === "energy" || !place);
  say(swap.note, swap.note);
  say(place, "One of the two regions is not known, so the size of the change in carbon and water is not known either.");
  say(e.use.task !== base.use.task, "The task class is " + TASK_ROW[e.use.task].name + ", not " + TASK_ROW[base.use.task].name + ", so the grades use different bands.");
  say(e.use.requests !== base.use.requests, "The number of requests differs. The totals compare different amounts of work.");
  say(fitOf(base, e) !== base.flag, "Whether this model is large enough for the job, and no larger than needed, is a question of its own.");
  e.notices.filter(id => base.notices.indexOf(id) < 0 && id !== "anchored").forEach(id => say(1, D.notices[id].text));
  return { d, sure, notes, change: q => changeText(d[q], sure(q)), lower: swap.comparable ? chance(engine.compare("carbon", base.config, e.config).lower) : "not comparable" };
}
const compareLink = () => linkTo("compare", [state.use].concat(options.map(o => o.use)).map(u => "s=" + encodeURIComponent(encodeUseCase(u))).join("&"));
function changeCell(d, comparable) {
  const way = changeWord(d);
  return [icon({ "no change": "same", lower: "lower", higher: "higher" }[way]), " ", way !== "no change" && comparable && isFinite(d) ? h("b", null, pct(d)) : way];
}
function drawCompare() {
  readOptions();
  const base = evaluate(state.use), box = byId("compare-body"), list = options.map(o => ({ o, e: evaluate(o.use) }));
  redraw(byId("compare-actions"), base.result && options.length > 0 && [periodSwitch(),
    button("Copy link", () => copyText(compareLink(), "Link copied. It contains the inputs of every option."), { icon: "link" }),
    button("Copy as table", () => copyText(compareText(base, list), "Table copied as Markdown."), { icon: "copy" })]);
  if (!base.result) {
    matrix = null;
    redraw(box, callout("warn", h("p", null, "Your estimate has no result yet, so there is nothing to compare with. " + base.problems[0].message), h("a", { href: "#estimate" }, "Complete the estimate")));
    return;
  }
  const full = options.length >= MAX_OPTIONS, same = (o, l) => DECIDES.every(k => sameValue(o.use[k], l.after.use[k])), tips = topLevers(base, 4).filter(l => !options.some(o => same(o, l)));
  const adder = h("div.adder", null, h("h2", null, options.length ? "Add an alternative" : "Choose an alternative to begin"),
    full ? h("p.hint", null, "Four alternatives fit side by side. Remove one to add another.") : h("div.chips", null,
      tips.map(l => h("button.chip", { type: "button", "data-key": "tip-" + l.id, onclick: () => addOption(withLever(state.use, l.id, l.value)) }, h("b", null, l.row.short), h("small", null, l.text))),
      h("button.chip", { type: "button", "data-key": "tip-model", onclick: () => pickModel({ title: "Model to compare with", current: null, use: state.use, onpick: addOption }) }, h("b", null, "Another model"), h("small", null, "Choose from the list")),
      h("button.chip", { type: "button", "data-key": "tip-copy", onclick: () => addOption({}) }, h("b", null, "A copy"), h("small", null, "Change it yourself"))));
  if (!options.length) { matrix = null; redraw(box, adder); return; }
  const fresh = !matrix || matrix.key !== options.map(o => o.id).join() || !box.contains(matrix.node);
  const begins = !matrix && box.contains(document.activeElement), left = matrix ? matrix.node.scrollLeft : 0;
  if (fresh) buildMatrix();
  syncMatrix(base, list);
  drawCompareChart(base, list);
  redraw(matrix.adder, adder);
  if (!fresh) return;
  // In one step and complete, so page and table keep their place and the focus.
  redraw(box, matrix.chart, matrix.notes, matrix.node, matrix.adder);
  matrix.node.scrollLeft = left;
  // The first alternative puts the chart and the table above the button that
  // was pressed. The reader starts at the top of what is new.
  if (begins) focusAgain([]);
}
let said = [];
function syncMatrix(base, list) {
  const m = matrix, ok = [base].concat(list.map(x => x.e).filter(e => e.result)), spoken = [];
  const put = (td, ...kids) => { td.textContent = ""; add(td, kids); };
  COMPARE_INPUTS.forEach(([, key, say]) => {
    put(m.base[key], say(state.use));
    list.forEach(({ o, e }) => { const td = m.cells[key][o.id]; m.fields[key + o.id].sync(e.problems); td.dataset.say = say(o.use); td.classList.toggle("changed", say(o.use) !== say(state.use)); });
  });
  const value = (row, kind, key, k) => {
    const scale = commonScale(kind, ok.map(e => e.result[key] * k));
    const text = e => { if (!e.result) return "–"; const x = e.result[key] * k, s = fitScale(scale, kind, x); return [h("b", null, inScale(s, x) + " " + s[1]), h("small", null, inScale(s, e.low(x)) + " to " + inScale(s, e.high(x)))]; };
    put(m.base[row], text(base));
    list.forEach(({ o, e }) => put(m.cells[row][o.id], text(e)));
  };
  const n = PERIOD[state.period].n, per = PERIOD[state.period].per, notes = {};
  QUANTITIES.forEach(q => { const x = METRICS[q]; value(q, x.kind, x.key, 1); value("t_" + q, x.total[0], x.total[1], n); put(m.base["d_" + q], "–"); });
  put(m.base.chance, "–");
  m.total.querySelector("span").textContent = "Total " + per;
  put(m.base.grade, gradeChip(base.result.grade), h("small", null, gradeSpan(base))); put(m.base.fit, base.flag);
  const tier = e => { const x = e.config.model; return [tierBadge(x.tier), h("small", null, evidenceWords(x))]; };
  put(m.base.tier, tier(base));
  list.forEach(({ o, e }, i) => {
    const v = e.result && versus(base, e), to = (row, ...kids) => put(m.cells[row][o.id], v ? kids : "–");
    to("fit", v && fitOf(base, e)); to("tier", v && tier(e)); to("chance", v && v.lower);
    QUANTITIES.forEach(q => to("d_" + q, v && changeCell(v.d[q], v.sure(q))));
    put(m.cells.grade[o.id], v ? [gradeChip(e.result.grade), h("small", null, gradeSpan(e))] : h("span.bad", null, "Check the marked entries above"));
    spoken.push(letterOf(i) + ": " + (v ? QUANTITIES.map(q => q + " " + v.change(q)).join(", ") + ", grade " + e.result.grade + ", " + show("kg", e.result.carbon_kg * n) + " " + per + "." : e.problems[0].message));
    if (v) v.notes.forEach(t => { (notes[t] = notes[t] || []).push(letterOf(i)); });
  });
  redraw(m.notes, Object.keys(notes).map(t => callout("", h("p", null, h("b", null, notes[t].join(", ") + ": "), t))));
  // Only what is new is read out, not all alternatives after each key.
  const news = spoken.filter(t => said.indexOf(t) < 0);
  said = spoken;
  if (news.length) announce(news.join(" "));
}
function drawCompareChart(base, list) {
  const pick = choiceField({ key: "metric", label: "Quantity in the chart", quiet: true, get: () => metric, set: v => { metric = v; drawCompare(); }, options: QUANTITIES.map(k => ({ value: k, title: METRICS[k].name })) }), q = METRICS[metric];
  pick.sync();
  const row = (e, label, isBase) => ({ label: [h("b", null, label), h("small", null, modelName(e.use) + ", " + regionWords(e.use))], base: isBase, low: e.low(e.result[q.key]), central: e.result[q.key], high: e.high(e.result[q.key]) });
  redraw(matrix.chart, pick.node, intervalChart(q.name + " per request", q.kind, [row(base, "Your estimate", true)].concat(list.filter(x => x.e.result).map(x => row(x.e, letterOf(options.indexOf(x.o)), false)))));
}
/* Everything the table and the notes on the page say. */
function compareText(base, list) {
  const all = [["Your estimate", base]].concat(list.map(({ e }, i) => [letterOf(i), e]).filter(x => x[1].result)), sides = all.slice(1).map(x => versus(base, x[1])), per = PERIOD[state.period].per;
  const rows = COMPARE_INPUTS.map(([label, , say]) => [label].concat(all.map(([, e]) => say(e.use)))), line = (label, say) => rows.push([label].concat(all.map(([, e]) => say(e))));
  const span = (kind, key, k) => { const say = inOneUnit(kind, all.map(([, e]) => e.result[key] * k)); return e => { const x = e.result[key] * k; return say(x, e.low(x), e.high(x)); }; }, against = (label, say) => rows.push([label, "–"].concat(sides.map(say)));
  line("Energy grade", e => e.result.grade + " (" + gradeSpan(e) + ")");
  line("Fit for purpose", e => fitOf(base, e));
  line("Evidence", e => e.config.model.tier + " " + evidenceWords(e.config.model));
  const located = q => q === "carbon" ? ", location-based" : "";
  QUANTITIES.forEach(q => line(METRICS[q].name + " per request" + located(q), span(METRICS[q].kind, METRICS[q].key, 1)));
  QUANTITIES.forEach(q => against(METRICS[q].name + " against your estimate" + located(q), v => v.change(q)));
  against("Chance of lower carbon (preview of version 3.0)", v => v.lower);
  QUANTITIES.forEach(q => line(METRICS[q].name + " " + per + located(q), span(METRICS[q].total[0], METRICS[q].total[1], PERIOD[state.period].n)));
  const notes = sides.flatMap((v, i) => v.notes.map(t => all[i + 1][0] + ": " + t));
  return toMarkdown([{ type: "table", head: ["GAIA " + D.version].concat(all.map(a => a[0])), rows }].concat(notes.length ? { type: "list", items: notes } : []));
}
/* The alternatives are the same in every tab of this browser. */
window.addEventListener("storage", ev => { if (ev.key === KEYS.compare) { options = null; if (state.view === "compare") drawCompare(); } });
