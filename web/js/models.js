/* ==========================================================================
   models.js: the model database, as a chart and as a table.
   ========================================================================== */
const filters = { q: "", cls: "", weights: "", tier: "", legacy: false, sort: "e_out", down: false, more: false };
const FIRST_ROWS = 40;
let modelTools = null;

const matches = legacy => (filters.q ? findModels(filters.q) : MODELS).filter(m =>
  (legacy || m.status === "current") && (!filters.cls || m.cls === filters.cls) && (!filters.weights || m.openness === filters.weights) && (!filters.tier || m.tier === filters.tier));
/* Rows without a value go last in both directions: not published is not zero. */
function sorted(rows) {
  const k = filters.sort, way = filters.down ? -1 : 1;
  return rows.slice().sort((a, b) => {
    const x = k === "cls" ? D.classes.indexOf(a.cls) : a[k], y = k === "cls" ? D.classes.indexOf(b.cls) : b[k], none = v => v === null || v === "";
    if (none(x) || none(y)) return none(x) - none(y) || a.model.localeCompare(b.model);
    return way * (typeof x === "string" ? x.localeCompare(y) : x - y) || a.e_out - b.e_out || a.model.localeCompare(b.model);
  });
}
function modelsCSV(rows, commas) {
  const cols = [["model", "model"], ["provider", "provider"], ["capability_class", "cls"], ["weights", "openness"], ["status", "status"], ["wh_per_1k_output_tokens", "e_out"], ["wh_low", "lo"], ["wh_high", "hi"], ["evidence_tier", "tier"],
    ["energy_source", "energy_source"], ["architecture", "arch"], ["active_parameters_b", "params_active"], ["total_parameters_b", "params_total"], ["context_window", "ctx"], ["reasoning", "reasoning"], ["license", "license"], ["released", "released"], ["vintage", "vintage"], ["basis", "basis"], ["source_of_model_facts", "source"]];
  return toCSV([cols.map(c => c[0]).concat("basis_type", "gaia_version")].concat(rows.map(m => cols.map(c => m[c[1]]).concat(basisOf(m), D.version))), commas);
}

const REASONING_WORDS = { always: "Always on", optional: "Can be switched on or off", no: "None", mixed: "Differs between its versions or modes" };
function modelDetail(m) {
  const fact = (k, v) => v && h("div", null, h("dt", null, k), h("dd", null, v));
  return h("div.mdetail", null, h("p", null, m.basis), h("dl.docfacts", null,
    fact("Evidence", m.tier + " " + evidenceWords(m) + (m.derived ? ", from parameters" : "")), fact("Source of the energy figure", m.energy_source), fact("Source of the model facts", m.source), fact("Dated", m.vintage),
    fact("Capability class", m.cls), fact("Architecture", m.arch === "MoE" ? term("moe", "Mixture of experts") : m.arch === "undisclosed" ? "Not published" : m.arch),
    fact("Active parameters", m.params_active === null ? "Not published" : sig(m.params_active) + " billion" + (m.params_total > m.params_active ? " of " + sig(m.params_total) + " billion" : "")), fact("Context window", m.ctx_tokens ? m.ctx + " tokens" : "Not published"),
    fact("Reasoning", REASONING_WORDS[m.reasoning]), fact("Licence", m.license), fact("Released", m.released)));
}
const openRows = {};
function modelTable(rows) {
  // c3, c2 and c1 leave the table one after the other where the window is too
  // narrow for them. The detail of a row has all of them, and the tier (c1)
  // moves below the name.
  const cols = [["model", "Model"], ["cls", "Class", "c2"], ["e_out", "Wh per 1,000 output tokens", "num"], ["tier", "Evidence", "c1"], ["params_active", "Active parameters", "num c3"], ["ctx_tokens", "Context", "num c3"], ["released", "Released", "c2"]];
  const head = cols.map(([k, label, cls]) => h("th", { scope: "col", class: cls || null, "aria-sort": filters.sort === k ? (filters.down ? "descending" : "ascending") : null },
    h("button.sort", { type: "button", "data-key": "sort-" + k, onclick: () => { filters.down = filters.sort === k ? !filters.down : false; filters.sort = k; drawModels(); } }, label, icon(filters.sort === k ? (filters.down ? "lower" : "higher") : "sort"))));
  const body = rows.map((m, i) => {
    const id = "m" + i, open = !!openRows[m.model], detail = h("tr.detail", { id, hidden: !open }, h("td", { colspan: 8 }, open && modelDetail(m)));
    const b = h("button.expand", { type: "button", "data-key": "open-" + m.model, "data-twin": i === FIRST_ROWS ? "more" : null, "aria-expanded": String(open), "aria-controls": id, onclick: () => {
      const now = openRows[m.model] = detail.hidden; detail.hidden = !now; b.setAttribute("aria-expanded", String(now));
      if (now && !detail.firstChild.firstChild) detail.firstChild.appendChild(modelDetail(m));
    } }, icon("chevron"), h("span", null, h("b", null, m.model), h("small", null, m.provider + (m.openness === "open" ? ", open weights" : ", closed weights") + (m.status === "legacy" ? ", superseded" : "")), h("small.narrow", null, m.tier + " " + evidenceWords(m))));
    return [h("tr", { "data-model": m.model }, h("th", { scope: "row" }, b), h("td.c2", null, m.cls), h("td.num", null, h("b", null, sig(m.e_out)), h("small", null, sig(m.lo, 2) + " to " + sig(m.hi, 2))),
      h("td.c1", null, tierBadge(m.tier), m.anchored && h("small", null, "placeholder"), m.derived && h("small", null, "from parameters")),
      h("td.num.c3", null, m.params_active === null ? h("small", null, "not published") : [sig(m.params_active) + " B", m.params_total > m.params_active && h("small", null, "of " + sig(m.params_total) + " B")]),
      h("td.num.c3", null, m.ctx_tokens ? m.ctx : h("small", null, "not published")), h("td.c2", null, m.released ? m.released.slice(0, 7) : "–"),
      h("td", null, button("Use", () => { chooseModel({ model: m.model, own_model: null }); rememberModel(m.model); location.hash = "#estimate"; }, { key: "use-" + m.model, name: "Use " + m.model + " in the estimate" }))), detail];
  });
  return scroller("Models", h("table.models", null, h("caption.sr", null, "Models with energy per 1,000 output tokens"), h("colgroup", null, cols.concat(0).map(() => h("col"))), h("thead", null, h("tr", null, head, h("td"))), h("tbody", null, body)));
}

function buildModelTools() {
  const set = patch => { Object.assign(filters, patch); drawModels(); };
  const q = textField({ key: "find", type: "search", label: "Search", placeholder: "Name, provider or property", get: () => filters.q, set: v => set({ q: v, more: false }) });
  const pick = (key, label, options) => selectField({ key: "filter-" + key, label, get: () => filters[key], set: v => set({ [key]: v, more: false }), options: [["", "All"]].concat(options) });
  const fields = [q, pick("cls", "Class", D.classes.map(c => [c, c])), pick("weights", "Weights", [["open", "Open weights"], ["closed", "Closed weights"]]), pick("tier", "Evidence", D.tiers.map(t => [t, t + " " + TIER_NAME[t]]))];
  const legacy = h("input", { type: "checkbox", "data-key": "legacy", onchange: () => set({ legacy: legacy.checked }) });
  const status = h("p.hint", { role: "status" }), chart = h("div"), profileBox = h("div"), list = h("div");
  redraw(byId("models-body"), h("div.filters", null, fields.map(f => f.node), h("label.check", null, legacy, "Show superseded models")), status, h("div.card.pad", null, chart, profileBox), list);
  modelTools = { fields, legacy, status, chart, profileBox, list };
}
function drawModels() {
  if (!modelTools) buildModelTools();
  const t = modelTools, rows = sorted(matches(filters.legacy)), hidden = filters.legacy ? 0 : matches(true).length - rows.length;
  t.fields.forEach(f => f.sync([])); t.legacy.checked = filters.legacy;
  const active = filters.q || filters.cls || filters.weights || filters.tier;
  redraw(t.status, plural(rows.length, "model") + (!active ? ". " : rows.length === 1 ? " matches. " : " match. "), hidden > 0 && [plural(hidden, "superseded model") + " not shown. "], active && textLink("Clear the filters", () => { Object.assign(filters, { q: "", cls: "", weights: "", tier: "" }); drawModels(); }, "clear"));
  redraw(t.chart, modelStrip(rows, (name, cls) => {
    if (!name) { Object.assign(filters, { cls, weights: "closed", tier: "T4", more: true }); drawModels(); return; }
    filters.more = true; openRows[name] = true; drawModels();
    const tr = t.list.querySelector('[data-model="' + CSS.escape(name) + '"]');
    if (tr) { tr.scrollIntoView({ block: "center" }); tr.querySelector("button").focus({ preventScroll: true }); }
  }));
  const by = D.tiers.map(x => [x, rows.filter(m => m.tier === x).length]), ph = rows.filter(m => m.anchored).length;
  redraw(t.profileBox, rows.length > 0 && h("p.tierline", null, by.map(([x, n]) => h("span", null, tierBadge(x), " ", TIER_NAME[x] + ": ", h("b", null, count(n)))), ph > 0 && h("span", null, "of which placeholders: ", h("b", null, count(ph)))));
  const shown = filters.more ? rows : rows.slice(0, FIRST_ROWS);
  redraw(t.list, rows.length ? modelTable(shown) : h("div.card.pad.empty", null, h("p", null, "No model matches these filters."), hidden > 0 && textLink("Show " + plural(hidden, "superseded match", "superseded matches"), () => { filters.legacy = true; drawModels(); }, "show-legacy")),
    shown.length < rows.length && [h("p.onpaper", null, "These are the first " + FIRST_ROWS + " of " + count(rows.length) + " models."),
      h("p.center", null, button("Show all " + count(rows.length) + " models", () => { filters.more = true; drawModels(); }, { key: "all-models", twin: "more" }))]);
  redraw(byId("models-actions"), csvButtons(fileName("models", "csv"), commas => modelsCSV(rows, commas), { icon: "down" }));
}
