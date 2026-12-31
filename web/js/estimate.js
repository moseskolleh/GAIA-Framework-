/* ==========================================================================
   estimate.js: the form, the result beside it, and the detail below.
   ========================================================================== */
const DIRTIEST = D.regions.slice().sort((a, b) => b.ci - a.ci)[0];
const TASK_EXAMPLE = {
  L: "Sort a ticket, extract a date, complete a line", S: "Answer a question, summarise, translate",
  H: "Write code or a report, search in long documents", R: "Agents, deep research, long thinking",
};
const profile = g => count(g.tin) + " in, " + count(g.tout) + " out";
/* Every model in Wh, so that a list can be compared. Only a figure of the
   user's own can be too small for that. */
const whText = x => x < 0.0005 ? show("wh", x) : sig(x) + " Wh";
const isGlobal = e => e.config.region.region === DEFAULTS.region && !e.config.region.own;

/* ------------------------------------------------------- choices with care */
/* A new class brings its token profile along, but only when the counts were
   still those of the old class. Numbers a person typed are never replaced. */
function chooseTask(code) {
  const u = state.use, old = TASK_ROW[u.task], g = TASK_ROW[code];
  setUse(Object.assign({ task: code }, u.tokens_in === old.tin && u.tokens_out === old.tout ? { tokens_in: g.tin, tokens_out: g.tout } : {}));
}
/* A model that always reasons writes hidden tokens. With the counts of another
   class still untouched, the result would be several times too low. */
function chooseModel(patch) {
  const u = state.use, old = TASK_ROW[u.task], m = MODEL_ROW[patch.model], g = REASONING;
  if (m && m.reasoning === "always" && u.task !== "R" && u.tokens_in === old.tin && u.tokens_out === old.tout) {
    setUse(Object.assign({ task: "R", tokens_in: g.tin, tokens_out: g.tout }, patch),
      m.model + " always reasons. The task class is now " + g.name + ", with " + profile(g) + " tokens.");
  } else setUse(patch);
}
function chooseDeployment(id) {
  const u = state.use, was = { api: DEFAULTS.facility, cloud: "Hyperscale cloud (typical)", own: "Colocation / enterprise (typical)" };
  // A reading with the overhead of its building belongs to that building.
  const reading = (u.own_model || {}).meter, untouched = !(reading && reading.boundary === "facility") && Object.keys(was).some(k => was[k] === u.facility);
  setUse(Object.assign({ deployment: id }, untouched && FACILITY_ROW[was[id]] ? { facility: was[id], own_facility: null } : {}));
}
/* A chosen lever becomes the new input. Undo brings the old one back. */
let appliedAt = -1000;
function applyLever(l) {
  // The list is new after each measure. A double press must not take two.
  const now = performance.now();
  if (now - appliedAt < 500) return;
  appliedAt = now;
  const next = withLever(state.use, l.id, l.value), plan = Object.assign({}, state.use.plan);
  delete plan[l.id];
  setUse(Object.assign(next, { plan }), l.row.short + ": " + l.text + ".");
}

/* -------------------------------------------------------------- the form */
let form = null;
function buildForm() {
  const u = () => state.use, one = (key, more) => numberField(Object.assign({ key, get: () => u()[key], set: v => setUse({ [key]: v }) }, more));
  const f = {};
  f.name = textField({ key: "name", label: "Name of the use case", placeholder: "For example: support bot", get: () => u().name, set: v => setUse({ name: v }) });
  f.task = choiceField({ key: "task", label: "What does one request do?", term: "task_class", cards: true, get: () => u().task, set: chooseTask,
    options: D.grading.map(g => ({ value: g.code, title: g.name, text: TASK_EXAMPLE[g.code], note: profile(g) })) });
  f.tokens_in = one("tokens_in", { label: "Input tokens per request", term: "token", whole: true, hint: "Prompt, history and documents together." });
  f.tokens_out = one("tokens_out", { label: "Output tokens per request", whole: true, term: "reasoning", hint: "Including hidden reasoning tokens." });
  const fit = h("p.hint", { id: "profile-hint" });
  const model = h("div");
  f.requests = one("requests", { label: "Requests per month", term: "request", whole: true });
  const people = peopleHelper();
  f.deployment = choiceField({ key: "deployment", label: "How is the model deployed?", get: () => u().deployment, set: chooseDeployment, options: D.deployments.map(d => ({ value: d.id, title: d.name })) });
  // Values of the user's own begin with those of the row that was chosen, and
  // they are still there after a look at another row.
  f.region = selectField({ key: "region", label: "Region of the electricity grid", term: "ci", get: () => u().region,
    set: v => setUse(v === OWN ? { region: v, own_region: u().own_region || { label: "", ci: regionOf(u()).ci, ewif: regionOf(u()).ewif } } : { region: v }),
    options: [[DEFAULTS.region, "Not known (world: " + sig(REGION_ROW[DEFAULTS.region].ci) + " g/kWh)"], { group: "Regions", options: REGION_CHOICES }, [OWN, "Enter my own values"]] });
  f.facility = selectField({ key: "facility", label: "Data centre", term: "pue", get: () => u().facility,
    set: v => setUse(v === OWN ? { facility: v, own_facility: u().own_facility || { pue: facilityOf(u()).pue, wue: facilityOf(u()).wue } } : { facility: v }),
    options: D.facilities.map(x => [x.profile, x.profile + " (PUE " + x.pue + ")"]).concat([[OWN, "Enter my own values"]]) });
  const own = (box, key, more) => numberField(Object.assign({ key: box + "." + key, get: () => (u()[box] || {})[key], set: v => setUse({ [box]: Object.assign({}, u()[box], { [key]: v }) }) }, more));
  f.own_ci = own("own_region", "ci", { label: "Grid carbon intensity", unit: "g CO₂e/kWh", max: OWN_LIMITS.ci[1] });
  f.own_ewif = own("own_region", "ewif", { label: "Off-site water", term: "ewif", unit: "L/kWh", max: OWN_LIMITS.ewif[1] });
  f.own_pue = own("own_facility", "pue", { label: "PUE", unit: "", max: OWN_LIMITS.pue[1] });
  f.own_wue = own("own_facility", "wue", { label: "On-site water", term: "wue", unit: "L/kWh", max: OWN_LIMITS.wue[1] });
  const questions = D.frugality.map((q, i) => questionField(q, i, {
    answer: n => u().frugality[n], setAnswer: (n, v) => setUse({ frugality: u().frugality.map((a, j) => j === n ? v : a) }),
    evidence: n => u().evidence[n], setEvidence: (n, v) => setUse({ evidence: u().evidence.map((a, j) => j === n ? v : a) }),
  }));
  f.cache = one("cache", { label: "Input served from a cache", term: "cache", percent: true, unit: "%", hint: "Your measured hit rate, from the usage page of the provider." });
  f.market_ci = one("market_ci", { label: "Market-based carbon factor", term: "dual", unit: "g CO₂e/kWh", max: OWN_LIMITS.ci[1], hint: "From the electricity contracts of the provider. Leave it blank when unknown." });
  f.adder = one("adder", { label: "Embodied carbon", term: "embodied", percent: true, unit: "%", hint: "Share of operational carbon added for making the hardware. The default is 25%." });
  f.users = one("users", { label: "People who use it each month", whole: true, hint: "Adds a result per user and month." });
  f.requests_per_outcome = one("requests_per_outcome", { label: "Requests per finished outcome", hint: "For example 4 requests per resolved ticket. Adds a result per outcome." });
  const more = h("details.more", { "data-key": "more" }, h("summary", null, "More settings", h("span.hint", null, "Cache, market-based carbon, embodied carbon, users")),
    h("div.grid2", null, f.cache.node, f.market_ci.node, f.adder.node, f.users.node, f.requests_per_outcome.node));
  const ownRegion = h("div.grid2.inset", null, f.own_ci.node, f.own_ewif.node), ownFacility = h("div.grid2.inset", null, f.own_pue.node, f.own_wue.node);
  const top = h("h2", { tabindex: "-1" }, "The work"), again = textLink("Start again", () => { if (startNew()) top.focus({ preventScroll: true }); }, "again");
  add(byId("estimate-form"), [
    h("section.group", null, h("div.parts-head", null, top, again), f.name.node, f.task.node, h("div.grid2", null, f.tokens_in.node, f.tokens_out.node), fit),
    section("The model", null, model),
    section("The volume", null, h("div.grid2", null, f.requests.node, people.node)),
    section("The place", null, f.deployment.node, h("div.grid2", null, f.region.node, f.facility.node), ownRegion, ownFacility),
    section("Is it fit for purpose?", "Three questions beside the grade. An efficient model can still do needless work.", questions.map(q => q.node)),
    more,
  ]);
  byId("estimate-form").addEventListener("submit", ev => ev.preventDefault());
  form = { sync() {
    const use = u(), problems = problemsOf(use), g = TASK_ROW[use.task];
    Object.keys(f).forEach(k => f[k].sync(problems));
    questions.forEach(q => q.sync());
    people.sync(); again.hidden = !!state.editing || !isTouched(use);
    ownRegion.hidden = use.region !== OWN; ownFacility.hidden = use.facility !== OWN;
    if (problems.some(p => ["cache", "market_ci", "adder", "users", "requests_per_outcome"].indexOf(p.field) >= 0)) more.open = true;
    fit.textContent = "";
    if (use.tokens_in === g.tin && use.tokens_out === g.tout) add(fit, "These are example counts for the " + g.name + " class, not measurements. Your bill or usage page has the real ones.");
    else add(fit, ["Your own counts. ", textLink("Use the " + g.name + " example (" + profile(g) + ")", () => { setUse({ tokens_in: g.tin, tokens_out: g.tout }); giveFocus(fit); }, "profile")]);
    drawModel(model, use, problems);
  } };
}
function drawModel(box, use, problems) {
  const bad = messageFor(problems, "model"), m = bad ? null : configOf(Object.assign(copyUseCase(use), { region: DEFAULTS.region, facility: DEFAULTS.facility, task: DEFAULTS.task })).model;
  const open = () => pickModel({ current: use.model, own: use.own_model, use, onpick: chooseModel });
  redraw(box, h("button.modelbtn", { type: "button", "data-key": "model", onclick: open, "data-bad": bad ? "" : null, "aria-describedby": bad ? "model-bad" : null },
    h("span", null, h("span.sr", null, "Model: "), h("b", null, modelName(use)), h("small", null, m ? m.cls && m.own ? "Class estimate" : modelFacts(m) : "")),
    m && h("span.v", null, whText(m.e_out), h("small", null, "per 1,000 output tokens")), m && tierBadge(m.tier), h("span.change", null, "Change")),
  bad && h("p.bad", { id: "model-bad" }, bad),
  m && m.anchored && h("p.hint", null, D.notices.anchored.text),
  m && m.own && !m.cls && h("p.hint", null, "Source: " + m.source + ". ", textLink("Edit the figure", () => ownFigure({ own: use.own_model, use, onpick: chooseModel }), "edit-own")));
}
function peopleHelper() {
  const v = { people: null, uses: 5, days: 21 };
  let of = "";
  const say = h("p.hint", { role: "status" }), n = () => v.people > 0 && v.uses > 0 && v.days > 0 ? Math.round(v.people * v.uses * v.days) : null;
  const take = button("Use this number", () => { setUse({ requests: n(), users: v.people }); d.open = false; d.firstChild.focus(); });
  const one = (key, label) => numberField({ key: "people-" + key, label, get: () => v[key], set: x => { v[key] = x; draw(); } });
  const fields = [one("people", "People"), one("uses", "Requests per person and working day"), one("days", "Working days per month")];
  const draw = () => { fields.forEach(x => x.sync([])); say.textContent = n() ? "= " + count(n()) + " requests per month" : ""; take.disabled = !n(); };
  const d = h("details.helper", { "data-key": "people" }, h("summary", null, "Work it out from the number of people"), fields.map(x => x.node), say, take);
  // The number of people belongs to one use case, not to the next one.
  return { node: d, sync() { if (of !== state.opened) { of = state.opened; v.people = null; draw(); } } };
}

/* ------------------------------------------------------------ the result */
const FIT_WORDS = { F0: "all three questions passed", F1: "one question failed", "F2+": "two or more questions failed" };
function fitWords(e) {
  if (FIT_WORDS[e.flag]) return h("span", null, h("b", null, e.flag), ", " + FIT_WORDS[e.flag]);
  const open = e.use.frugality.filter(a => a === null).length;
  return h("span", null, h("b", null, "Not assessed"), open === 3 ? "" : ", " + plural(open, "question") + " still open");
}
/* The figures of one quantity: per request and per period, with bounds. */
function figureRow(label, note, kinds, values, e, totals) {
  const cell = (kind, x) => h("td.num", null, x === null ? "–" : [h("b", null, show(kind, x)), h("small", null, range(kind, e.low(x), x, e.high(x)))]);
  return h("tr", null, h("th", { scope: "row" }, label, note && h("small", null, note)), cell(kinds[0], values[0]), cell(kinds[1], totals ? inPeriod(values[1]) : null));
}
function figures(e, totals) {
  const r = e.result, g = isGlobal(e), ends = [CLEANEST, DIRTIEST].map(row => r.energy_wh * row.ci / 1000), unit = commonScale("g", ends);
  return h("div.figures", null, h("div.parts-head", null, h("h3", null, "Footprint"), periodSwitch()), h("table", null, h("caption.sr", null, "Energy, carbon and water with low and high bounds"),
    h("thead", null, h("tr", null, h("td"), h("th.num", { scope: "col" }, "Per request"), h("th.num", { scope: "col" }, state.period === "year" ? "Per year" : "Per month"))),
    h("tbody", null,
      figureRow("Energy", "", ["wh", "kwh"], [r.energy_wh, r.energy_month_kwh], e, totals),
      figureRow("Carbon", "location-based", ["g", "kg"], [r.carbon_g_per_request, r.carbon_kg], e, totals),
      r.carbon_market_kg !== null && figureRow("Carbon", "market-based", ["g", "kg"], [r.carbon_market_g_per_request, r.carbon_market_kg], e, totals),
      figureRow("Water", "on and off site", ["ml", "l"], [r.water_ml_per_request, r.water_l], e, totals))),
  h("p.note", null, "Below each value: its ", term("bounds", "low and high bound"), "."),
  g && h("p.note", null, "The region is not known. The same request emits " + inScale(unit, ends[0]) + " " + unit[1] + " in " + CLEANEST.region + " and " + inScale(unit, ends[1]) + " " + unit[1] + " in " + DIRTIEST.region + "."));
}
function noticeList(e) {
  const g = classFor(e.use.tokens_out), swap = g && g.code !== e.use.task;
  // The placeholder has its own line at the model and at the grade.
  return e.notices.filter(id => id !== "anchored").map(id => callout("warn", h("p", null, D.notices[id].text),
    (id === "outside_profile" || id === "always_reasons") && swap && textLink("Switch to the " + g.name + " class", () => setUse({ task: g.code }), "switch-class"),
    id === "always_reasons" && !swap && textLink("Use the " + REASONING.name + " example (" + profile(REASONING) + ")", () => setUse({ task: "R", tokens_in: REASONING.tin, tokens_out: REASONING.tout }), "switch-class")))
    .concat(e.use.deployment === "own" && e.config.model.openness === "closed" ? callout("warn", "The weights of this model are closed, so it cannot run on your own hardware. Check the model or the deployment.") : []);
}
function savings(e) {
  const list = topLevers(e, 3);
  return h("section.card.pad.span.savings", { id: "savings" }, h("h2", null, "What would change the most"),
    list.length ? h("ul", null, list.map(l => h("li", null,
      h("span", null, h("b", null, l.row.short), h("small", null, l.text)),
      h("span.v", null, l.comparable ? [pct(l.change.carbon), h("small", null, "carbon")] : [icon("lower"), h("small", null, "lower")]),
      button("Apply", () => applyLever(l), { key: "apply-" + l.id, name: "Apply: " + l.row.short + ", " + l.text }))))
      : h("p.hint", null, "None of the measures that change an input lowers this result further."),
    h("p.hint", null, "Effects do not add up. ", h("a", { href: "#act" }, "See all ten measures")));
}
/* Without a number of requests the grade and the figures per request still
   hold (P4). Only the totals wait for it. */
function drawResult(e) {
  const box = byId("estimate-result"), row = editedRow(), x = e.result ? e : e.partial;
  if (!x) {
    redraw(box, h("div", null, h("h2", null, "No result yet"), h("p", null, "Correct these entries to see the result:"), h("ul", null, e.problems.map(p => h("li", null, p.message)))), saveBar(row, e));
    announce("No result. " + e.problems.map(p => p.message).join(" "));
    return;
  }
  const r = x.result, g = x.config.grading, m = x.config.model, warnings = noticeList(x), best = topLevers(x, 1)[0];
  const span = x.grade_low === x.grade_high ? "at both bounds" : "between " + x.grade_low + " and " + x.grade_high + " within the bounds";
  redraw(box,
    h("div.verdict", null, gradeChip(r.grade, true), h("div", null, h("h2", null, "Energy ", term("grade", "grade"), " " + r.grade), h("p", null, g.name + " class, " + span + "."),
      h("p", null, tierBadge(m.tier), " ", term("tier", TIER_NAME[m.tier]), m.anchored && [", ", term("placeholder", "class placeholder")]))),
    h("p.onpaper", null, inputsText(e.use)),
    gradeAxis(x), figures(x, !!e.result),
    h("div.fit", null, h("p", null, term("fit", "Fit for purpose"), ": ", fitWords(x)),
      h("p.guidance", null, x.guidance + ". ", reviewWords(e.use) || x.flag === "F0" && "AB".indexOf(r.grade) >= 0 && h("a", { href: "#act" }, "Set a review date"))),
    (!e.result || warnings.length > 0) && h("div", null, !e.result && callout("warn", h("p", null, "There are no totals yet. " + e.problems[0].message)), warnings), saveBar(row, e),
    h("ul.onward", null, best && h("li", null, textLink("What would change the most", () => jumpTo(byId("savings")), "to-savings"), ": " + best.row.short.toLowerCase() + ", carbon " + changeText(best.change.carbon, best.comparable)),
      h("li", null, textLink("Every number behind this result", () => jumpTo(byId("sources")), "to-sources"))));
  announce("Grade " + r.grade + ". " + show("wh", r.energy_wh) + " per request. " + (e.result ? show("kg", inPeriod(r.carbon_kg)) + " " + PERIOD[state.period].per + ". " : e.problems[0].message + " ") + "Fit for purpose: " + (FIT_WORDS[x.flag] || "not assessed") + ".");
}
/* The form stays off the paper, so the result says there what it is for. */
const inputsText = u => (u.name ? u.name + ": " : "") + modelName(u) + ", " + count(u.tokens_in) + " tokens in and " + count(u.tokens_out) + " out per request" +
  (u.cache ? ", " + sig(u.cache * 100) + "% of the input cached" : "") + ", " + volumeWords(u) + ". " + DEPLOYMENT_ROW[u.deployment].name + ", " + regionWords(u) + ", " + facilityWords(u) + ".";
const summaryText = e => [
  (e.use.name || "AI use case") + ": " + modelName(e.use) + ", " + volumeWords(e.use) + ", " + regionWords(e.use),
  "Energy " + spanWords("wh", e.low(e.result.energy_wh), e.result.energy_wh, e.high(e.result.energy_wh)) + " per request. Grade " + e.result.grade + " (" + gradeSpan(e) + "), fit for purpose: " + e.flag + ".",
  "Per month: " + show("kwh", e.result.energy_month_kwh) + ", " + show("kg", e.result.carbon_kg) + " (location-based), " + show("l", e.result.water_l) + " water.",
  "Evidence tier " + e.config.model.tier + ". GAIA " + D.version + ", " + linkTo("estimate", encodeUseCase(e.use)),
].join("\n");
const linkTo = (view, params) => location.href.split("#")[0] + "#" + view + (params ? "&" + params : "");
function saveBar(row, e) {
  const u = state.use, ok = !!e.result;
  return h("div.savebar", null,
    row ? [button("Save changes", saveEdited, { kind: "primary", idle: !unsaved(), icon: "check", twin: "save" }), button("Save as new", addCurrent)]
      : button("Add to portfolio", addCurrent, { kind: "primary", icon: "plus", disabled: !ok, twin: "save" }),
    button("Compare", () => { location.hash = "#compare"; }, { disabled: !ok }),
    h("details.menu", { "data-key": "export" }, h("summary.btn", null, "Share", icon("chevron")), h("div", null,
      button("Copy link", () => copyText(linkTo("estimate", encodeUseCase(u)), "Link copied. It contains the inputs, so share it with care.")),
      ok && button("Copy as text", () => copyText(summaryText(e), "Summary copied.")),
      ok && button("Download JSON", () => download(fileName(u.name, "json"), JSON.stringify(buildReport([e], blankMeta()), null, 2), "application/json")),
      ok && csvButtons(fileName(u.name, "csv"), commas => recordsCSV([e], commas)))));
}

/* -------------------------------------------------- the detail underneath */
function breakdown(e) {
  const r = e.result, c = e.config, m = c.model, out = m.e_out * c.tokens_out / 1000, input = r.energy_it_wh - out, per = PERIOD[state.period].per;
  const month = x => inPeriod(x * c.requests / 1000);
  return h("section.card.pad", null, h("h2", null, "Where it comes from"), h("p.hint", null, "Central values, " + per + "."),
    partsBar("Energy", "kwh", [{ label: "Writing the output", value: month(out) }, { label: "Reading the input", value: month(input) }, { label: "Data centre overhead", value: month(r.energy_wh - r.energy_it_wh) }]),
    partsBar("Carbon, with hardware", "kg", [{ label: "Electricity", value: inPeriod(r.carbon_kg) }, { label: "Making the hardware (embodied)", value: inPeriod(r.embodied_kg) }],
      "The embodied part is a share of the electricity part, so it shrinks on a clean grid although the hardware is the same."),
    partsBar("Water", "l", [{ label: "Cooling, at the data centre", value: inPeriod(r.water_on_site_l) }, { label: "Power stations", value: inPeriod(r.water_off_site_l) }]));
}
function unitTable(e) {
  const r = e.result, u = e.use, has = { user_month: u.users > 0 && u.requests > 0, outcome: u.requests_per_outcome > 0 };
  const cols = [["Energy", "energy_wh", "wh", "kwh"], ["Carbon", "carbon_g_per_request", "g", "kg"], r.carbon_market_g_per_request !== null && ["Market-based", "carbon_market_g_per_request", "g", "kg"], ["Water", "water_ml_per_request", "ml", "l"], ["SCI score", "sci_g_per_request", "g", "kg"]].filter(Boolean);
  // The rows for a month and a year have the units of the card with the result.
  const units = [["1 request", 1], ["1 million output tokens", engine.unitsPer("million_output_tokens", e.config)]]
    .concat(has.user_month ? [["1 user for a month", engine.unitsPer("user_month", e.config)]] : [], has.outcome ? [["1 finished outcome", engine.unitsPer("outcome", e.config)]] : [], u.requests > 0 ? [["1 month", u.requests, 1], ["1 year", u.requests * 12, 1]] : []);
  return h("section.card.pad", null, h("h2", null, "For other units"), h("p.hint", null, "Central values per ", term("unit", "functional unit"), ". The ", term("sci", "SCI score"), " adds embodied carbon to location-based carbon."),
    table("Results per functional unit", ["Unit"].concat(cols.map(c => ({ label: c[0], num: 1 }))),
      units.map(([name, n, total]) => [name].concat(cols.map(([, key, one, many]) => total ? show(many, r[key] * n / 1000) : show(one, r[key] * n))))),
    !(has.user_month && has.outcome) && h("p.hint", null, "Add the number of users or the requests per outcome under “More settings” for a result per user or per outcome."));
}
const FACTOR_NAME = { model: "Model energy", k_in: "Input against output energy", pue: "Data centre overhead", wue: "On-site water", ci: "Grid carbon", ewif: "Off-site water", adder: "Embodied carbon" };
function howSure(e) {
  const c = e.config, en = engine.uncertainty("energy", c), ca = engine.uncertainty("carbon_total", c), wa = engine.uncertainty("water", c), odds = engine.gradeOdds(en, c.grading);
  const line = (label, kind, i, own) => {
    const s = scaleFor(kind, i.central), two = x => inScale(s, x, 2);
    return [[label, h("small", null, s[1])], inScale(s, i.central), two(own[0]) + " to " + two(own[1]), two(i.low) + " to " + two(i.high)];
  };
  const r = e.result, shares = Object.keys(ca.budget).map(k => ({ label: FACTOR_NAME[k], share: ca.budget[k], value: sig(100 * ca.budget[k], 2) + "%" })).filter(x => x.share >= 0.005).sort((a, b) => b.share - a.share);
  return h("section.card.pad", null, h("h2", null, "How sure is this?", h("span.tag", null, "Preview of version 3.0")),
    h("p.hint", null, "The bounds of a result cover the energy figure of the model. This table adds the uncertainty of every other factor" + (isGlobal(e) ? ", including the unknown region" : "") + ". It does not change any result."),
    table("Bounds per request", ["Per request", { label: "Central", num: 1 }, { label: "Model figure only", num: 1 }, { label: "All factors", num: 1 }], [
      line("Energy", "wh", en, [e.low(r.energy_wh), e.high(r.energy_wh)]),
      line("Carbon, with hardware", "g", ca, [e.low(r.sci_g_per_request), e.high(r.sci_g_per_request)]),
      line("Water", "ml", wa, [e.low(r.water_ml_per_request), e.high(r.water_ml_per_request)])]),
    h("div.grid2", null,
      h("div", null, h("h3", null, "Probability of each grade"), oddsBar(odds), h("p.note", null, "Reads each range as a 90% interval of a lognormal distribution.")),
      h("div", null, h("h3", null, "What the carbon uncertainty comes from"), shares.length ? shareBars(shares) : h("p.note", null, "Nothing to show: the result is zero."))));
}
function provenance(e) {
  const c = e.config, m = c.model, f = c.facility, r = c.region, k = D.constants;
  const three = (lo, x, hi, unit) => [sig(x) + unit, lo === hi ? "–" : sig(lo) + " to " + sig(hi)];
  const rows = [
    ["Model energy"].concat(three(m.lo, m.e_out, m.hi, " Wh per 1,000 output tokens"), [m.tier + " " + TIER_NAME[m.tier]], [[m.energy_source, m.vintage && ". Dated " + m.vintage]]),
    ["Input against output energy", "1 : " + sig(k.k_in.value), "1 : " + sig(k.k_in.low) + " to 1 : " + sig(k.k_in.high), "Method choice", "FRAMEWORK.md §4.1"],
    ["Data centre overhead (PUE)"].concat(three(f.pue_lo, f.pue, f.pue_hi, ""), [f.own ? "Your value" : "Profile"], [f.source]),
    ["On-site water (WUE)"].concat(three(f.wue_lo, f.wue, f.wue_hi, " L/kWh"), [f.own ? "Your value" : "Profile"], [f.source]),
    ["Grid carbon"].concat(three(r.ci_lo, r.ci, r.ci_hi, " g CO₂e/kWh"), [r.own ? "Your value" : "Dated " + r.vintage], [r.source]),
    ["Off-site water (EWIF)"].concat(three(r.ewif_lo, r.ewif, r.ewif_hi, " L/kWh"), [r.own ? "Your value" : r.ewif_source ? "Literature" : "No source"], [waterSource(r)]),
    c.market_ci !== null && ["Market-based carbon factor", sig(c.market_ci) + " g CO₂e/kWh", "–", "Your value", "Entered by the user"],
    ["Embodied share", sig(c.adder * 100) + "%", sig(k.embodied_adder.low * 100) + "% to " + sig(k.embodied_adder.high * 100) + "%", c.adder === k.embodied_adder.value ? "Default" : "Your value", k.embodied_adder.source],
  ].filter(Boolean);
  return h("section.card.pad.span", { id: "sources" }, h("h2", null, "Every number behind this result"), h("p.hint", null, m.basis),
    table("Factors, bounds and sources", ["Factor", "Value", "Low to high", "Evidence", "Source"], rows, { cls: "sources" }));
}
function everyday(e) {
  const r = e.result, base = { Energy: r.energy_month_kwh, Carbon: r.carbon_kg, Water: r.water_l };
  const items = D.equivalents.map(q => {
    const n = inPeriod(base[q.quantity]) * q.factor / (/^1000/.test(q.per_unit) ? 1000 : 1);
    return n >= 0.1 && h("li", null, h("b", null, sig(n, 2).replace(/^1$/, "1.0")), h("span", null, q.equivalent, h("small", null, q.quantity.toLowerCase())));
  }).filter(Boolean);
  return items.length > 0 && h("section.card.pad", null, h("h2", null, "In everyday terms"), h("p.hint", null, "The central result " + PERIOD[state.period].per + " is about the same as:"), h("ul.everyday", null, items));
}
let resultOf = "";
function drawEstimate() {
  if (!form) buildForm();
  form.sync();
  const e = evaluate(state.use), x = e.result ? e : e.partial;
  // In a low window the card scrolls. Another use case begins at its top.
  if (resultOf !== state.opened) { resultOf = state.opened; byId("estimate-result").scrollTop = 0; }
  drawResult(e);
  redraw(byId("estimate-more"), x && h("div.cols.two.details", null, savings(x), e.result && breakdown(e), howSure(x), unitTable(x), e.result && everyday(e), provenance(x)));
  minibar(byId("estimate-result"), x && [gradeChip(x.result.grade), h("span", null, h("b", null, show("wh", x.result.energy_wh)), " per request", e.result && [", ", h("b", null, show("kg", inPeriod(e.result.carbon_kg))), " " + PERIOD[state.period].per])], "See result");
}
