/* ==========================================================================
   picker.js: choosing a model, or entering a figure of your own.
   ========================================================================== */
/* "gpt5.6 luna", "GPT-5.6-Luna" and "luna 5.6" all find the same model. */
const plainText = s => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9.]+/g, " ").trim(), joined = s => plainText(s).replace(/[ .]/g, "");
const SEARCH = MODELS.map(m => ({ m, name: joined(m.model), words: plainText([m.model, m.provider, m.cls, m.openness, "weights", m.tier, TIER_NAME[m.tier], m.arch === "MoE" ? "moe mixture of experts" : m.arch,
  m.reasoning === "always" ? "reasoning always" : "", m.anchored ? "placeholder" : "", m.license].join(" ")).split(" ") }));
const VOCABULARY = new Set(SEARCH.flatMap(s => s.words)), latest = (a, b) => b.released.localeCompare(a.released);
/* The best hit first: the model of that name, names that begin with the query,
   names that hold it, then models that its words describe. A word of the table
   is taken whole, so "pro" is not "proprietary" and "open" is not "OpenAI".
   Any other word may be the beginning of one. */
function findModels(query) {
  const all = joined(query), parts = plainText(query).split(" ");
  const told = s => parts.every(p => s.name.indexOf(joined(p)) >= 0 || s.words.some(w => VOCABULARY.has(p) ? w === p : w.indexOf(p) === 0));
  const rank = s => { const at = s.name.indexOf(all); return at === 0 ? +(s.name !== all) : at > 0 ? 2 : told(s) ? 3 : 4; };
  return SEARCH.map(s => [rank(s), s.m]).filter(x => x[0] < 4).sort((a, b) => a[0] - b[0] || latest(a[1], b[1])).map(x => x[1]);
}

const modelFacts = m => [m.provider, m.cls && m.cls + " class", m.openness === "open" ? "open weights" : m.openness === "closed" ? "closed weights" : null,
  m.reasoning === "always" ? "always reasons" : null, m.status === "legacy" ? "superseded" : null].filter(Boolean).join(" · ");

const TIER_WORDS = { T1: "Metered on your own deployment", T2: "Published by the provider for its own service", T3: "From a public benchmark, on the same boundary", T4: "Calculated from the size, or a class placeholder" };
const tierLegend = () => h("p.tierline", null, D.tiers.map(t => h("span", null, tierBadge(t), " " + TIER_NAME[t])));

/* o: title, current (model name or null), own (the user's own figure), use
   (the use case it is for), listed (only models of the table), onpick(patch).
   A patch is what setUse() takes: { model, own_model } and, with a meter
   reading of a whole building, its overhead. */
function pickModel(o) {
  const s = sheet(o.title || "Choose a model", { wide: true });
  const query = h("input", { type: "search", "aria-label": "Search by name, provider or class", placeholder: "Name, provider or class", autocomplete: "off", spellcheck: "false" });
  const legacy = h("input", { type: "checkbox", onchange: () => draw() });
  const list = h("div.plist"), found = h("p.hint", { role: "status" });
  const done = patch => { s.close(); if (patch.model !== OWN) rememberModel(patch.model); o.onpick(patch); };
  const row = m => h("button.prow", { type: "button", tabindex: "-1", "aria-current": m.model === o.current ? "true" : null, onclick: () => done({ model: m.model, own_model: null }) },
    h("span", null, h("b", null, m.model), h("small", null, modelFacts(m))),
    h("span.v", null, whText(m.e_out), h("small", null, m.anchored ? "placeholder" : "per 1,000 tokens")), tierBadge(m.tier));
  const mine = o.own && !o.own.cls ? o.own : null, own = () => { s.close(); ownFigure(o); };
  const classes = () => !o.listed && group("I do not know the exact model", D.class_estimates.map(m => h("button.prow", { type: "button", tabindex: "-1", onclick: () => done({ model: OWN, own_model: classEstimate(m.cls) }) },
    h("span", null, h("b", null, CLASS_HINT[m.cls][0]), h("small", null, CLASS_HINT[m.cls][1])), h("span.v", null, whText(m.e_out), h("small", null, "placeholder")), tierBadge("T4"))),
  "Take the class that fits best. The bounds run from one third to three times the value.");
  const named = m => joined(m.model) === joined(query.value);
  let sure = false;
  const group = (title, rows, hint) => rows.length > 0 && h("section", null, h("h3", null, title), hint && h("p.hint", null, hint), rows);

  function draw() {
    const q = query.value.trim(), all = q ? findModels(q) : MODELS.slice().sort(latest), now = all.filter(m => m.status === "current");
    // An older model that is named in full, or that alone matches, is what the
    // reader is looking for.
    const shown = legacy.checked || (q && !now.length) ? all : all.filter(m => m.status === "current" || named(m)), past = all.length - shown.length;
    list.textContent = "";
    if (!q) add(list, [group("Used recently", recentModels().map(n => row(MODEL_ROW[n]))), classes()]);
    const byProvider = {};
    shown.forEach(m => { (byProvider[m.provider] = byProvider[m.provider] || []).push(m); });
    // With a query, the provider of the best hit comes first.
    Object.keys(byProvider).sort((a, b) => q ? 0 : a.localeCompare(b)).forEach(p => add(list, group(p, byProvider[p].map(row))));
    found.textContent = !q ? "" : shown.length ? plural(shown.length, "model") + " found" + (past ? ", and " + plural(past, "superseded one") + " not shown" : now.length ? "" : ". Newer models have superseded " + (shown.length === 1 ? "it" : "them")) + "."
      : "No model matches “" + q + "”." + (o.listed ? " Try another name." : " Take the class that fits best, or enter a figure of your own.");
    sure = shown.length > 0 && (shown.length === 1 || named(shown[0]));
    if (q && !shown.length) add(list, classes());
    const first = list.querySelector("[aria-current]") || list.querySelector(".prow");
    if (first) first.tabIndex = 0;
  }
  const rows = () => Array.from(list.querySelectorAll(".prow"));
  const step = (from, by) => { const all = rows(), i = from ? all.indexOf(from) : -1, to = all[clamp(i + by, 0, all.length - 1)]; if (to) { all.forEach(x => { x.tabIndex = -1; }); to.tabIndex = 0; to.focus(); } };
  query.addEventListener("input", draw);
  query.addEventListener("keydown", ev => {
    if (ev.key === "ArrowDown") { ev.preventDefault(); step(null, 1); }
    // Enter takes a model only where there is no doubt which one is meant.
    if (ev.key === "Enter" && query.value.trim() && rows().length) { ev.preventDefault(); if (sure) rows()[0].click(); else step(null, 1); }
  });
  list.addEventListener("keydown", ev => {
    const at = document.activeElement.closest(".prow"), by = { ArrowDown: 1, ArrowUp: -1 }[ev.key];
    if (!at || !by) return;
    ev.preventDefault();
    if (by < 0 && rows().indexOf(at) === 0) query.focus(); else step(at, by);
  });
  add(s.body, [h("div.psearch", null, icon("search"), query), h("label.check", null, legacy, "Show superseded models too"), tierLegend(), found, list]);
  add(s.foot, o.listed ? h("p.hint", null, "A plan names a model of this list.") : [button(mine ? "Edit my own figure" : "Enter my own figure", own, { icon: "edit" }), h("p.hint", null, mine ? "“" + (mine.label || "My own figure") + "”, " + whText(mine.e_out) + " per 1,000 output tokens." : "For a model that is not in the list, or one you have metered yourself.")]);
  draw();
  query.focus();
}
const CLASS_HINT = {
  Frontier: ["A large, leading model", "Frontier class: the most capable model a provider offers"],
  Mid: ["An everyday model", "Mid class: the usual default of assistants and chat tools"],
  Small: ["A small, fast model", "Small class: sold as mini, flash, lite or haiku"],
  Tiny: ["A very small model", "Tiny class: runs on a phone or a single modest accelerator"],
};

/* A figure of the user's own, in three ways (§4.5, §4.8). What was entered
   the last time comes back, a meter reading as a meter reading. */
function ownFigure(o) {
  const s = sheet("Enter your own figure", { firm: true }), old = o.own && !o.own.cls ? o.own : null, place = facilityOf(o.use || state.use);
  const v = Object.assign({ way: old && !old.meter ? "figure" : "meter", label: old ? old.label : "", source: old && !(old.meter && old.source === meterWords(old.meter)) ? old.source : "", e: old ? old.e_out : null, tier: old ? old.tier : "T3",
    kwh: null, tokens_out: null, tokens_in: null, boundary: "it", pue: place.pue, params: null }, old && old.meter);
  const num = (key, label, hint, unit, more) => numberField(Object.assign({ key, label, hint, unit, get: () => v[key], set: n => { v[key] = n; draw(); } }, more));
  const way = choiceField({ key: "way", label: "What do you know?", cards: true, get: () => v.way, set: x => { v.way = x; draw(); }, options: [
    { value: "meter", title: "A meter reading", text: "Electricity and tokens over the same period. Tier T1." },
    { value: "figure", title: "A published figure", text: "Wh per 1,000 output tokens from a report or a benchmark." },
    { value: "params", title: "The size of the model", text: "Active parameters. GAIA derives a T4 estimate." }] });
  const sets = {
    meter: [num("kwh", "Electricity used", "Over the period in which the tokens were produced.", "kWh"), num("tokens_out", "Output tokens in that period", "", "tokens", { whole: true }),
      num("tokens_in", "Input tokens in that period", "Leave out cached input.", "tokens", { whole: true }),
      selectField({ key: "boundary", label: "What the meter covers", options: [["it", "The whole server"], ["facility", "The server and the building overhead"], ["gpu", "The accelerator alone (nvidia-smi)"]], get: () => v.boundary, set: x => { v.boundary = x; draw(); } }),
      num("pue", "PUE of the building", "The reading is divided by it.", "", { max: OWN_LIMITS.pue[1] })],
    figure: [num("e", "Energy per 1,000 output tokens", "For the whole server, before the overhead of the building.", "Wh"),
      selectField({ key: "tier", label: "How is it known?", term: "tier", options: [["T1", "T1: I metered it myself"], ["T2", "T2: the provider disclosed it"], ["T3", "T3: a public benchmark"], ["T4", "T4: a model or a guess"]], get: () => v.tier, set: x => { v.tier = x; draw(); } })],
    params: [num("params", "Active parameters", "For a mixture of experts, only the part used for each token.", "billion", { term: "active" })],
  };
  const label = textField({ key: "label", label: "Name of the model", placeholder: "For example: our 8B model", get: () => v.label, set: x => { v.label = x; draw(); } });
  const source = textField({ key: "source", label: "Source", hint: "A link, a report or the meter log. It is printed beside the result.", max: 300, get: () => v.source, set: x => { v.source = x; } });
  const outcome = h("div.outcome", { role: "status" }), use = button("Use this figure", () => {
    const f = figure(), metered = v.way === "meter", patch = { model: OWN, own_model: { label: v.label.trim() || "My own figure", e_out: f.e_out, lo: f.lo, hi: f.hi, tier: f.tier,
      source: v.source.trim() || (v.way === "params" ? "Derived from " + sig(v.params) + " billion active parameters (§4.5)" : metered ? meterWords(v) : "") } };
    if (metered) patch.own_model.meter = cleanMeter(v);
    // The reading holds the overhead of its building, so the result has to
    // add the same overhead again, not that of another data centre.
    if (metered && v.boundary === "facility" && v.pue !== place.pue) Object.assign(patch, { facility: OWN, own_facility: { pue: v.pue, wue: place.wue } });
    s.close();
    o.onpick(patch);
  }, { kind: "primary" });
  /* What stops the chosen way: a message for each wrong field. A field that is
     still empty is not wrong, it is only not there yet. */
  function wrong() {
    const out = [], rule = (key, ok, message) => { if (v[key] !== null && !ok(v[key])) out.push({ field: key, message }); }, [least, most] = OWN_LIMITS.e_out;
    if (v.way === "meter") {
      rule("kwh", x => x > 0, "Enter more than 0 kWh."); rule("tokens_out", x => x >= 1, "Enter at least 1 output token."); rule("tokens_in", x => x >= 0, "Enter 0 or more input tokens.");
      if (v.boundary === "facility") rule("pue", x => x >= OWN_LIMITS.pue[0] && x <= OWN_LIMITS.pue[1], "A PUE lies between 1.0 and 10.");
    } else if (v.way === "figure") rule("e", x => x >= least && x <= most, "Enter 0.000001 to 10,000 Wh per 1,000 output tokens.");
    else rule("params", x => x > 0, "Enter more than 0.");
    return out;
  }
  function figure() {
    if (wrong().length) return null;
    // The bounds of a link or a file stay as long as the figure itself does.
    if (v.way === "figure") return !v.e ? null : old && old.e_out === v.e && old.tier === v.tier ? old : fromFigure(v.e, v.tier);
    if (v.way === "params") return v.params ? fromParameters(v.params) : null;
    return v.kwh && v.tokens_out && (v.boundary !== "facility" || v.pue) ? fromMeter(v) : null;
  }
  function draw() {
    const problems = wrong(), f = figure(), odd = f && (f.e_out < OWN_LIMITS.e_out[0] || f.e_out > OWN_LIMITS.e_out[1]);
    way.sync(); label.sync(); source.sync();
    Object.keys(sets).forEach(k => sets[k].forEach(x => { x.node.hidden = k !== v.way; x.sync(problems); }));
    sets.meter[4].node.hidden = v.way !== "meter" || v.boundary !== "facility";
    redraw(outcome, !f ? (problems.length ? "Correct the marked field to see the figure." : "Fill in the fields above to see the figure.")
      : [h("b", null, whText(f.e_out) + " per 1,000 output tokens"), odd ? ". No server is anywhere near this, so check the units." : " (" + sig(f.lo, 2) + " to " + sig(f.hi, 2) + "), " + f.tier + " " + TIER_NAME[f.tier].toLowerCase()],
    f && !odd && v.way === "meter" && v.boundary === "facility" && v.pue !== place.pue && h("p", null, "The data centre of this use case gets the PUE of the reading, " + sig(v.pue) + "."));
    use.disabled = !f || odd;
  }
  add(s.body, [way.node, h("div.grid2", null, Object.keys(sets).map(k => sets[k].map(f => f.node))), outcome, h("div.grid2", null, label.node, source.node)]);
  add(s.foot, [use, button("Cancel", s.close)]);
  draw();
  (way.node.querySelector("input:checked") || way.node).focus();
}
