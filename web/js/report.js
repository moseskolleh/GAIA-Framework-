/* ==========================================================================
   report.js: one record per use case for every export, and the FRAMEWORK.md §8
   report built from those records. The published shape of both is
   schemas/gaia-report.schema.json. Pure functions, no DOM.
   ========================================================================== */
const FORMAT = "gaia-report/1";
const rounded = x => isNum(x) ? Number(x.toPrecision(6)) : null;
const triple = (e, x) => x === null ? null : { low: rounded(e.low(x)), central: rounded(x), high: rounded(e.high(x)) };
const yesNo = a => a === true ? "yes" : a === false ? "no" : null;
const today = () => new Date().toLocaleDateString("sv-SE");         // YYYY-MM-DD, local
const UNTITLED = "Untitled use case";
const nameOf = u => u.name || UNTITLED;
/* What the review date of a use case says today. */
const reviewWords = u => !u.review ? "" : u.review < today() ? "The review was due on " + u.review + "." : "Next review on " + u.review + ".";

/* ----------------------------------------------------------------- record */
/* Everything needed to check or repeat one result. The factor values stand
   beside the row names, so the record still reads when a table has moved on. */
function recordOf(e) {
  const u = e.use, c = e.config, r = e.result;
  const out = { name: nameOf(u) };
  out.inputs = {
    model: u.model && modelName(u), task_code: u.task, task_class: TASK_ROW[u.task].name,
    deployment: u.deployment, tokens_in: u.tokens_in, tokens_out: u.tokens_out,
    cached_input_share: u.cache, requests_per_month: u.requests,
    facility: facilityName(u), region: regionName(u),
    embodied_share: u.adder, market_ci_g_per_kwh: u.market_ci,
    users: u.users, requests_per_outcome: u.requests_per_outcome,
  };
  const lever = (id, text, change) => ({ id, lever: LEVER_ROW[id].lever, setting: SETTING[id] ? u.plan[id] : null, description: text, modelled_carbon_change: change });
  const answers = {
    fit_for_purpose: D.frugality.map((q, i) => ({ question: q.id, answer: yesNo(u.frugality[i]), evidence: u.evidence[i] })),
    commitments: { owner: u.owner, review_date: u.review, levers: r ? leversFor(e).filter(l => l.id in u.plan).map(l => lever(l.id, l.why || l.text, l.chosen && l.change && l.comparable ? rounded(l.change.carbon) : null))
      : Object.keys(u.plan).map(id => lever(id, "", null)) },
  };
  // A row that cannot be computed yet still keeps all that was entered.
  if (!r) return Object.assign(out, { entered: enteredValues(u) }, answers, { problems: e.problems.map(p => p.message) });
  const m = c.model;
  out.factors = {
    model: {
      wh_per_1k_output_tokens: { low: m.lo, central: m.e_out, high: m.hi }, tier: m.tier,
      basis_type: basisOf(m), provider: m.provider, capability_class: m.cls, weights: m.openness,
      vintage: m.vintage, basis: m.basis, source: m.energy_source, facts_source: m.source, own: !!m.own,
      meter: m.own ? u.own_model.meter : undefined,
    },
    facility: { pue: c.facility.pue, wue_l_per_kwh: c.facility.wue, source: c.facility.source, own: !!c.facility.own },
    grid: { ci_g_per_kwh: c.region.ci, ewif_l_per_kwh: c.region.ewif, vintage: c.region.vintage, source: c.region.source, ewif_source: c.region.ewif_source, own: !!c.region.own },
  };
  out.results = {
    energy_wh_per_request: triple(e, r.energy_wh),
    carbon_location_g_per_request: triple(e, r.carbon_g_per_request),
    carbon_market_g_per_request: triple(e, r.carbon_market_g_per_request),
    water_ml_per_request: triple(e, r.water_ml_per_request),
    sci_g_per_request: triple(e, r.sci_g_per_request),
    energy_kwh_per_month: triple(e, r.energy_month_kwh),
    carbon_location_kg_per_month: triple(e, r.carbon_kg),
    carbon_market_kg_per_month: triple(e, r.carbon_market_kg),
    embodied_kg_per_month: triple(e, r.embodied_kg),
    water_l_per_month: triple(e, r.water_l),
    water_on_site_l_per_month: triple(e, r.water_on_site_l),
    water_off_site_l_per_month: triple(e, r.water_off_site_l),
  };
  out.judgement = {
    grade: r.grade, grade_at_low: e.grade_low, grade_at_high: e.grade_high,
    fit_flag: e.flag, guidance: e.guidance, notices: e.notices.map(id => D.notices[id].text),
  };
  return Object.assign(out, answers);
}
/* The values that the user entered in place of a row of the tables. */
function enteredValues(u) {
  const m = u.model === OWN && u.own_model, f = u.facility === OWN && u.own_facility, g = u.region === OWN && u.own_region;
  return {
    model: m ? { wh_per_1k_output_tokens: { low: m.lo, central: m.e_out, high: m.hi }, tier: m.tier, source: m.source, own: true, meter: m.meter } : null,
    facility: f ? { pue: f.pue, wue_l_per_kwh: f.wue, own: true } : null,
    grid: g ? { ci_g_per_kwh: g.ci, ewif_l_per_kwh: g.ewif, own: true } : null,
  };
}

/* Back again. Reads records of this version, the JSON and CSV files of 2.2,
   and flat CSV rows. "own" says that a name belongs to the user and not to a
   table, even where a table has the same name. A name that is no longer in a
   table comes back as the user's own figure when the file carries the value. */
const isGiven = x => x !== undefined && x !== null && x !== "";
const yesOrNo = a => /^(yes|y|true|1)$/i.test(a) ? true : /^(no|n|false|0)$/i.test(a) ? false : null;
function fromRecord(rec) {
  if (!rec || typeof rec !== "object") return null;
  const i = rec.inputs || rec, f = rec.factors || rec.entered || {}, m = f.model || {}, site = f.facility || {}, grid = f.grid || {}, e = m.wh_per_1k_output_tokens || {}, plan = rec.commitments || {};
  const one = (...values) => values.find(isGiven), pick = (...names) => one(...names.map(n => i[n]));
  // A field that is there and empty stays empty. The user has to fill it in,
  // and nobody may fill it in for them. One that is missing takes the default.
  const keep = (...names) => { const k = names.find(n => n in i); return k === undefined ? undefined : isGiven(i[k]) ? i[k] : null; };
  const owned = String(i.own_values || ""), own = { model: m.own || /model/.test(owned), facility: site.own || /facility/.test(owned), region: grid.own || /region/.test(owned) };
  const task = pick("task_code") || (D.grading.find(g => g.name === pick("task_class") || g.code === pick("task_class")) || {}).code;
  const raw = {
    name: one(rec.name, rec.use_case, i.use_case, ""), task,
    model: pick("model") || "", facility: pick("facility"), region: pick("region"),
    deployment: (D.deployments.find(d => d.name === pick("deployment")) || { id: pick("deployment") }).id,
    tokens_in: keep("tokens_in"), tokens_out: keep("tokens_out"), requests: keep("requests_per_month", "requests"),
    cache: keep("cached_input_share", "cache"), adder: keep("embodied_share", "embodied_adder"),
    market_ci: pick("market_ci_g_per_kwh", "market_ci"),
    users: pick("users"), requests_per_outcome: pick("requests_per_outcome"),
    review: one(plan.review_date, i.review_date), owner: one(plan.owner, i.owner),
  };
  if (raw.name === UNTITLED) raw.name = "";
  const answers = Array.isArray(rec.fit_for_purpose) ? rec.fit_for_purpose : [];
  const fit = D.frugality.map(q => answers.find(x => x.question === q.id) || { answer: i[q.id], evidence: i[q.id + "_evidence"] });
  raw.frugality = fit.map(x => yesOrNo(x.answer));
  raw.evidence = fit.map(x => x.evidence || "");
  raw.plan = i.measures ? planFrom(i.measures) : {};
  (plan.levers || []).forEach(l => { raw.plan[l.id] = l.setting; });
  const wh = one(e.central, i.wh_per_1k_output_tokens), estimate = D.class_estimates.find(x => x.model === raw.model && (!wh || Number(wh) === x.e_out));
  if (estimate) {
    raw.own_model = { cls: estimate.cls };
    raw.model = OWN;
  } else if (raw.model && raw.model !== D.custom_model && (own.model || !MODEL_ROW[raw.model]) && wh) {
    const source = one(m.source, i.energy_source, "");
    raw.own_model = { label: raw.model === modelName({ model: OWN }) ? "" : raw.model, e_out: wh, lo: one(e.low, i.wh_per_1k_low), hi: one(e.high, i.wh_per_1k_high),
      tier: m.tier || i.tier, source: source === NO_SOURCE ? "" : source, meter: m.meter };
    raw.model = OWN;
  }
  const pue = one(site.pue, i.pue), ci = one(grid.ci_g_per_kwh, i.ci_g_per_kwh);
  if (raw.facility && (own.facility || !FACILITY_ROW[raw.facility]) && isGiven(pue)) {
    raw.own_facility = { pue, wue: one(site.wue_l_per_kwh, i.wue_l_per_kwh) };
    raw.facility = OWN;
  }
  if (raw.region && (own.region || !REGION_ROW[raw.region]) && isGiven(ci)) {
    raw.own_region = { label: raw.region === regionName({ region: OWN }) ? "" : raw.region, ci, ewif: one(grid.ewif_l_per_kwh, i.ewif_l_per_kwh) };
    raw.region = OWN;
  }
  Object.keys(raw).forEach(k => { if (raw[k] === undefined) delete raw[k]; });
  return cleanUseCase(raw);
}
/* The use cases in a GAIA file of any version, or null when it is not one. */
function usesFromGaia(json) {
  if (!json || typeof json !== "object") return null;
  const list = Array.isArray(json.use_cases) ? json.use_cases : json.inputs && (json.format || json.framework) ? [json] : null;
  return list && (json.format === FORMAT || /^GAIA/.test(json.framework || "")) ? list.map(fromRecord).filter(Boolean) : null;
}

/* The plan in one cell: "right_size=GPT-5.6 Luna; cache=0.6; meter". */
const planText = plan => Object.keys(plan).map(id => SETTING[id] ? id + "=" + plan[id] : id).join("; ");
const planFrom = text => String(text).split(/;\s*/).reduce((plan, part) => {
  const at = part.indexOf("="), id = (at < 0 ? part : part.slice(0, at)).trim();
  if (id) plan[id] = at < 0 ? true : part.slice(at + 1).trim();
  return plan;
}, {});

/* One flat row per use case, for a spreadsheet. The input columns keep the
   names fromRecord() reads, so an exported file can be loaded again. */
const INPUT_COLUMNS = ["name", "model", "task_class", "tokens_in", "tokens_out", "requests_per_month", "deployment",
  "facility", "region", "cached_input_share", "embodied_share", "market_ci_g_per_kwh", "users", "requests_per_outcome",
  "necessity", "right_sizing", "token_discipline"];
function flatRecord(e) {
  const rec = recordOf(e), o = {};
  INPUT_COLUMNS.forEach(k => { o[k] = k === "name" ? rec.name : rec.inputs[k]; });
  D.frugality.forEach((q, i) => { o[q.id] = yesNo(e.use.frugality[i]); });
  D.frugality.forEach((q, i) => { o[q.id + "_evidence"] = e.use.evidence[i]; });
  const own = { model: e.use.model, facility: e.use.facility, region: e.use.region }, made = { gaia_version: D.version, assessed_on: today() };
  Object.assign(o, { owner: e.use.owner, review_date: e.use.review, measures: planText(e.use.plan), own_values: Object.keys(own).filter(k => own[k] === OWN).join("; ") });
  const f = rec.factors || rec.entered, wh = (f.model || {}).wh_per_1k_output_tokens || {};
  Object.assign(o, { wh_per_1k_low: wh.low, wh_per_1k_output_tokens: wh.central, wh_per_1k_high: wh.high, tier: (f.model || {}).tier },
    f.facility && { pue: f.facility.pue, wue_l_per_kwh: f.facility.wue_l_per_kwh }, f.grid && { ci_g_per_kwh: f.grid.ci_g_per_kwh, ewif_l_per_kwh: f.grid.ewif_l_per_kwh });
  if (rec.problems) return Object.assign(o, { energy_source: (f.model || {}).source, problem: rec.problems.join(" ") }, made);
  Object.keys(rec.results).forEach(k => ["low", "central", "high"].forEach(b => { o[k + "_" + b] = rec.results[k] ? rec.results[k][b] : null; }));
  Object.assign(o, {
    grade: rec.judgement.grade, grade_at_low: rec.judgement.grade_at_low, grade_at_high: rec.judgement.grade_at_high,
    fit_flag: rec.judgement.fit_flag, guidance: rec.judgement.guidance,
    energy_source: f.model.source, energy_vintage: f.model.vintage, facility_source: f.facility.source,
    grid_source: f.grid.source, grid_vintage: f.grid.vintage,
  });
  return Object.assign(o, made);
}
function recordsCSV(evaluated, commas) {
  const rows = evaluated.map(flatRecord), head = [];
  rows.forEach(r => Object.keys(r).forEach(k => { if (head.indexOf(k) < 0) head.push(k); }));
  return toCSV([head].concat(rows.map(r => head.map(k => r[k]))), commas);
}
function templateCSV(commas) {
  const u = blankUseCase();
  u.name = "Example: support assistant";
  const o = flatRecord(evaluate(u));
  return toCSV([INPUT_COLUMNS, INPUT_COLUMNS.map(k => o[k])], commas);
}

/* ----------------------------------------------------------------- report */
const IN_SCOPE = "The use phase of AI inference: accelerators, host servers and idle capacity, data centre overhead, the emissions of the electricity, water on site and at power stations, and the manufacturing of the serving hardware.";
const OUT_OF_SCOPE = "Not counted: training, end-user devices, networks, building construction and end of life. The totals are therefore lower than the full life-cycle footprint.";

function blankMeta() {
  return { title: "Environmental footprint of AI use", organisation: "", prepared_by: "", period: "", deviations: "" };
}

/* What stands between these use cases and a conforming §8 report. */
function gapsOf(evaluated) {
  const out = [], ok = evaluated.filter(e => e.result), failed = evaluated.filter(e => !e.result), named = 5;
  const say = (k, one, many) => { if (k) out.push(k === 1 ? one : many.replace("#", k)); };
  if (!evaluated.length) return ["There is no use case yet."];
  failed.slice(0, named).forEach(e => out.push("“" + nameOf(e.use) + "” cannot be computed and is left out of the totals. " + e.problems.map(p => p.message).join(" ")));
  say(Math.max(0, failed.length - named), "1 more use case cannot be computed and is left out of the totals.", "# more use cases cannot be computed and are left out of the totals.");
  const noted = id => ok.filter(e => e.notices.indexOf(id) >= 0).length;
  say(noted("always_reasons"), "1 use case has a model that always reasons, but not the Reasoning class. If its hidden reasoning tokens are not counted, the result is too low.", "# use cases have a model that always reasons, but not the Reasoning class. If the hidden reasoning tokens are not counted, the results are too low.");
  say(noted("over_context"), "1 use case has more tokens per request than its model can take.", "# use cases have more tokens per request than their model can take.");
  say(ok.filter(e => e.use.market_ci === null).length, "1 use case has no market-based carbon factor, so only location-based carbon is reported for it.", "# use cases have no market-based carbon factor, so only location-based carbon is reported for them.");
  say(ok.filter(e => e.flag === engine.NOT_ASSESSED).length, "1 use case has an unanswered fit-for-purpose question.", "# use cases have unanswered fit-for-purpose questions.");
  say(ok.filter(e => e.use.frugality[1] === true && !e.use.evidence[1]).length, "1 use case passes the right-sizing question without a note of the test behind it.", "# use cases pass the right-sizing question without a note of the test behind it.");
  say(ok.filter(e => !Object.keys(e.use.plan).length).length, "1 use case has no reduction measure chosen.", "# use cases have no reduction measure chosen.");
  say(ok.filter(e => Object.keys(e.use.plan).length && !e.use.review).length, "1 plan has no review date.", "# plans have no review date.");
  say(ok.filter(e => e.use.review && e.use.review < today()).length, "1 review date has passed.", "# review dates have passed.");
  say(ok.filter(e => !e.config.region.ewif_source).length, "1 use case is in a region whose off-site water factor has no recorded source.", "# use cases are in regions whose off-site water factor has no recorded source.");
  say(ok.filter(e => e.config.region.region === DEFAULTS.region).length, "1 use case uses the global average grid because its region is not known.", "# use cases use the global average grid because their region is not known.");
  return out;
}

/* Count and share of monthly energy per evidence tier. */
function tierShares(evaluated) {
  const ok = evaluated.filter(e => e.result), total = ok.reduce((s, e) => s + e.result.energy_month_kwh, 0);
  return D.tiers.map(tier => {
    const rows = ok.filter(e => e.config.model.tier === tier);
    const kwh = rows.reduce((s, e) => s + e.result.energy_month_kwh, 0);
    return { tier, count: rows.length, share: total > 0 ? kwh / total : null };
  });
}

function buildReport(evaluated, meta) {
  const ok = evaluated.filter(e => e.result);
  const total = key => { const t = sumOf(ok, key); return { low: rounded(t.low), central: rounded(t.central), high: rounded(t.high) }; };
  const everyMarket = ok.length > 0 && ok.every(e => e.result.carbon_market_kg !== null);
  return {
    format: FORMAT,
    tool: { name: "GAIA", version: D.version, data_date: D.version_date, specification: "FRAMEWORK.md" },
    title: meta.title || blankMeta().title, organisation: meta.organisation, prepared_by: meta.prepared_by,
    period: meta.period, assessed_on: today(),
    boundary: { in_scope: IN_SCOPE, out_of_scope: OUT_OF_SCOPE, deviations: meta.deviations },
    use_cases: evaluated.map(recordOf),
    totals_per_month: {
      energy_kwh: total("energy_month_kwh"), carbon_location_kg: total("carbon_kg"),
      carbon_market_kg: everyMarket ? total("carbon_market_kg") : null,
      embodied_kg: total("embodied_kg"), water_l: total("water_l"),
      by_deployment: D.deployments.map(d => {
        const rows = ok.filter(e => e.use.deployment === d.id);
        return { deployment: d.id, name: d.name, scope: d.scope, use_cases: rows.length,
          energy_kwh: rounded(sumOf(rows, "energy_month_kwh").central), carbon_location_kg: rounded(sumOf(rows, "carbon_kg").central) };
      }).filter(d => d.use_cases),
    },
    data_quality: { by_tier: tierShares(evaluated).map(t => ({ tier: t.tier, use_cases: t.count, share_of_energy: rounded(t.share) })) },
    gaps: gapsOf(evaluated),
  };
}

/* ------------------------------------------------------- report as blocks */
/* One list of headings, paragraphs, lists and tables. The page draws it and
   toMarkdown() writes it, so both always say the same. */
function reportBlocks(evaluated, meta) {
  const rep = buildReport(evaluated, meta), ok = evaluated.filter(e => e.result), out = [];
  const add = (type, a, b) => out.push({ type, text: a, items: a, head: a, rows: b });
  // One unit per column or row, so that a longer number is always a larger one.
  const spans = (kind, key) => {
    const scale = commonScale(kind, ok.map(e => e.result[key]));
    return { head: scale[1], of: e => {
      const x = e.result[key];
      if (x === null) return "not provided";
      const s = fitScale(scale, kind, x);
      return inScale(s, x) + " (" + inScale(s, e.low(x)) + " to " + inScale(s, e.high(x)) + ")" + (s === scale ? "" : " " + s[1]);
    } };
  };
  const three = (kind, t) => { const s = scaleFor(kind, t.central); return [inScale(s, t.low), inScale(s, t.central), inScale(s, t.high), s[1], show(kind, t.central * 12)]; };
  const name = e => nameOf(e.use), num = label => ({ label, num: 1 });

  add("title", rep.title);
  add("facts", [["Organisation", rep.organisation], ["Period", rep.period], ["Prepared by", rep.prepared_by],
    ["Assessed on", rep.assessed_on], ["Method and data", "GAIA " + D.version + ", " + D.version_date]].filter(f => f[1]));
  if (rep.gaps.length) { add("h2", "What is missing"); add("list", rep.gaps); }

  add("h2", "1. Inventory and boundary");
  add("p", IN_SCOPE); add("p", OUT_OF_SCOPE);
  if (rep.boundary.deviations) add("p", "Deviations: " + rep.boundary.deviations);
  add("table", ["Use case", "Model", "Task class", "Deployment", "Region", "Facility", num("Tokens in / out"), num("Requests per month")],
    evaluated.map(e => [name(e), modelName(e.use), TASK_ROW[e.use.task].name, DEPLOYMENT_ROW[e.use.deployment].name, regionWords(e.use), facilityWords(e.use),
      count(e.use.tokens_in) + " / " + count(e.use.tokens_out) + (e.use.cache ? ", " + sig(e.use.cache * 100) + "% of the input cached" : ""), count(e.use.requests)]));

  add("h2", "2. Intensity per request");
  add("p", "Central value, with the low and high bound in brackets.");
  const wh = spans("wh", "energy_wh"), loc = spans("g", "carbon_g_per_request"), mkt = spans("g", "carbon_market_g_per_request"),
    ml = spans("ml", "water_ml_per_request"), sci = spans("g", "sci_g_per_request");
  add("table", ["Use case", num("Energy, " + wh.head), num("Location-based carbon, " + loc.head), num("Market-based carbon, " + mkt.head), num("Water, " + ml.head), num("SCI score, " + sci.head), "Evidence"],
    ok.map(e => [name(e), wh.of(e), loc.of(e), mkt.of(e), ml.of(e), sci.of(e), e.config.model.tier]));
  add("p", "The SCI score restates each result as (E × I + M) / R of ISO/IEC 21031, with location-based carbon and one request as R.");

  add("h2", "3. Totals per month");
  const t = rep.totals_per_month;
  add("table", ["Quantity", num("Low"), num("Central"), num("High"), "Unit", num("Central per year")], [
    ["Energy"].concat(three("kwh", t.energy_kwh)), ["Operational carbon, location-based"].concat(three("kg", t.carbon_location_kg)),
    t.carbon_market_kg ? ["Operational carbon, market-based"].concat(three("kg", t.carbon_market_kg)) : ["Operational carbon, market-based", "–", "not provided for every use case", "–", "", "–"],
    ["Embodied carbon"].concat(three("kg", t.embodied_kg)), ["Water"].concat(three("l", t.water_l))]);
  if (t.by_deployment.length) {
    add("p", "For a greenhouse gas inventory:");
    add("table", ["Deployment", "Where operational carbon belongs", num("Energy per month"), num("Carbon per month, location-based")],
      t.by_deployment.map(d => [d.name, d.scope, show("kwh", d.energy_kwh), show("kg", d.carbon_location_kg)]));
    add("p", "Embodied carbon belongs in Scope 3 for every deployment.");
  }

  add("h2", "4. Grade and fit for purpose");
  add("table", ["Use case", "Grade", "Low to high", "Fit for purpose", "Guidance"],
    ok.map(e => [name(e), e.result.grade, e.grade_low === e.grade_high ? e.grade_low : e.grade_low + " to " + e.grade_high, e.flag, e.guidance]));

  add("h2", "5. Data quality");
  add("table", ["Evidence tier", num("Use cases"), num("Share of energy")], tierShares(evaluated).map(x => [x.tier + " " + TIER_NAME[x.tier], count(x.count), x.share === null ? "–" : sig(x.share * 100) + "%"]));
  add("p", "The bounds cover the energy figure of the model. Uncertainty in grid carbon, water and facility factors comes on top (FRAMEWORK.md §4.5).");
  const steps = ok.flatMap(e => leversFor(e).filter(l => l.chosen && l.narrows)
    .map(l => name(e) + " (" + (l.id === "meter" ? "meter the deployment" : "ask the provider for a measured figure") + ")"));
  add("p", steps.length ? "Steps to better evidence: " + steps.join(", ") + "." : "No step to better evidence has been chosen yet.");

  add("h2", "6. Commitments");
  let joint = 0;
  const plans = ok.flatMap(e => {
    const who = [e.use.owner || "–", e.use.review || "–"], plan = planEffect(e, leversFor(e)), several = plan.chosen.filter(l => l.change).length > 1;
    const size = (d, sure) => changeText(d, sure) + (sure || changeWord(d) === "no change" ? "" : ", size not known");
    const row = (measure, change) => [name(e), measure, change].concat(who);
    if (!plan.chosen.length) return who.join("") === "––" ? [] : [row("No measure chosen yet", "–")];
    const rows = plan.chosen.map(l => row(l.row.lever + (l.text ? ": " + l.text : ""), l.change ? size(l.change.carbon, l.comparable) : "no direct saving"));
    if (!several) return rows;
    joint++;
    return rows.concat([row("All measures of this use case together", size(plan.change.carbon, plan.known("carbon")))]);
  });
  if (!plans.length) add("p", "None yet.");
  else add("table", ["Use case", "Measure", num("Expected change in carbon"), "Owner", "Review"], plans);
  if (joint) add("p", "Single effects do not add up. The line for all measures calculates them together.");

  add("h2", "7. Sources and vintages");
  const seen = {}, source = (what, row, value, text, vintage) => { seen[[what, row, value, text].join("|")] = [what, row, value, vintage || "–", text]; };
  ok.forEach(e => {
    const m = e.config.model, r = e.config.region, f = e.config.facility;
    source("Model energy, Wh per 1,000 output tokens", m.model, sig(m.e_out) + " (" + sig(m.lo, 2) + " to " + sig(m.hi, 2) + ")", m.energy_source, m.vintage);
    source("Grid, g CO₂e/kWh", r.region, sig(r.ci), r.source, r.vintage);
    source("Off-site water, L/kWh", r.region, sig(r.ewif), waterSource(r), "");
    source("Data centre, PUE and on-site water in L/kWh", f.profile, sig(f.pue) + " and " + sig(f.wue), f.source, "");
    if (e.use.market_ci !== null) source("Market-based factor, g CO₂e/kWh", name(e), sig(e.use.market_ci), "Entered by the user", "");
    const usual = e.use.adder === D.constants.embodied_adder.value;
    source("Embodied carbon, share of operational carbon", usual ? "Default" : name(e), sig(e.use.adder * 100) + "%", usual ? D.constants.embodied_adder.source : "Entered by the user", "");
  });
  add("table", ["Factor", "Row", num("Value"), "Vintage", "Source"], Object.keys(seen).sort().map(k => seen[k]));
  return out;
}

const TIER_NAME = { T1: "Measured", T2: "Disclosed", T3: "Benchmarked", T4: "Modelled" };
const evidenceWords = m => TIER_NAME[m.tier] + (m.anchored ? ", placeholder" : "");
/* A name stays text, also where a viewer would read a tag, a link or a style
   in it. An address stays an address. */
function toMarkdown(blocks) {
  const plain = t => t.replace(/[\\[|*_~$\x60]/g, "\\$&").replace(/&(?=#?\w+;)/g, "&amp;").replace(/</g, "&lt;");
  const text = v => String(v).replace(/\s*[\r\n]\s*/g, " ").split(/(https?:\/\/[^\s|<>[\\\x60]+)/).map((t, i) => i % 2 ? t : plain(t)).join("");
  const line = cells => "| " + cells.join(" | ") + " |";
  return blocks.map(b => {
    if (b.type === "title") return "# " + text(b.text);
    if (b.type === "h2") return "## " + b.text;
    if (b.type === "facts") return b.items.map(f => "**" + f[0] + ":** " + text(f[1])).join("  \n");
    if (b.type === "list") return b.items.map(i => "- " + text(i)).join("\n");
    if (b.type === "table") return [b.head.map(c => text(c.label || c)), b.head.map(c => c.num ? "---:" : "---")].concat(b.rows.map(r => r.map(text))).map(line).join("\n");
    return text(b.text);
  }).join("\n\n") + "\n";
}
