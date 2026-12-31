/* ==========================================================================
   levers.js: the mitigation catalogue applied to one use case.

   Estimate, Act, Portfolio and the report all read leversFor(). A lever that
   changes an input is computed by running the engine again on a copy with that
   one input changed. A lever without a computable effect says so in words.
   Pure functions, no DOM.
   ========================================================================== */

/* What a lever sets. A lever that is missing here changes no input. */
const SETTING = {
  right_size: "model", reasoning_budget: "tokens", clean_region: "region",
  output_length: "tokens", cache: "share", sparse: "model",
};
/* A measure never makes a result worse: a cap adds no tokens, and a target
   below today's cached share takes nothing out of the cache. */
const PATCH = {
  model: v => ({ model: v, own_model: null }),
  region: v => ({ region: v, own_region: null }),
  tokens: (v, u) => ({ tokens_out: Math.min(u.tokens_out, v) }),
  share: (v, u) => ({ cache: Math.max(u.cache, v) }),
};
const CACHE_TARGET = 0.8;
const REASONING = D.grading.find(g => g.code === "R");

function cleanSetting(id, v) {
  const kind = SETTING[id], n = v === null || v === "" || v === true ? NaN : Number(v);
  if (kind === "model") return MODEL_ROW[v] ? v : null;
  if (kind === "region") return REGION_ROW[v] ? v : null;
  if (kind === "tokens") return isFinite(n) && n >= 1 ? n : null;
  if (kind === "share") return isFinite(n) && n >= 0 && n <= 1 ? n : null;
  return true;
}
/* Two measures name another model. A plan has room for one of them. */
const RIVAL = { right_size: "sparse", sparse: "right_size" };
function cleanPlan(raw) {
  const plan = {};
  D.mitigation.forEach(l => {
    const v = l.id in raw && !(RIVAL[l.id] in plan) ? cleanSetting(l.id, raw[l.id]) : null;
    if (v !== null) plan[l.id] = v;
  });
  return plan;
}

/* The copy of a use case with one lever, or a whole plan, applied. */
function withLever(u, id, value) {
  const kind = SETTING[id];
  return kind ? Object.assign(copyUseCase(u), PATCH[kind](value, u)) : copyUseCase(u);
}
function withPlan(u, plan) {
  let out = copyUseCase(u);
  D.mitigation.forEach(l => {
    // Two levers bound the output length. The tighter one counts.
    if (l.id in plan && SETTING[l.id]) out = withLever(out, l.id, plan[l.id]);
  });
  return out;
}

/* ------------------------------------------------ which row to suggest */
const newest = rows => rows.slice().sort((a, b) => a.released < b.released ? 1 : a.released > b.released ? -1 : 0)[0];

/* §5.3 asks for one capability class smaller. The same provider's newest model
   of that class is the switch a team can try this week. Where the provider has
   none, the middle row of the class stands in, not the smallest one. */
/* A model that always reasons writes many times more tokens for the same
   request, so it is never the lighter choice for one that does not. */
const noHarderThinking = (x, m) => x.reasoning !== "always" || m.reasoning === "always";
function smallerModel(m) {
  const i = D.classes.indexOf(m.cls);
  if (i < 0 || i === D.classes.length - 1) return null;
  const weights = m.openness === "open" ? "open" : "closed";
  const pool = CURRENT.filter(x => x.cls === D.classes[i + 1] && x.openness === weights && noHarderThinking(x, m));
  const own = pool.filter(x => x.provider === m.provider);
  if (own.length) return newest(own);
  pool.sort((a, b) => a.e_out - b.e_out);
  return pool[(pool.length - 1) >> 1] || null;
}
function sparserModel(m) {
  return CURRENT.filter(x => x.cls === m.cls && x.arch === "MoE" && x.e_out < m.e_out && noHarderThinking(x, m))
    .sort((a, b) => a.e_out - b.e_out)[0] || null;
}
const CLEANEST = D.regions.slice().sort((a, b) => a.ci - b.ci || a.ewif - b.ewif)[0];

/* The setting GAIA suggests, or { why } when the lever does not apply. */
function suggest(id, e) {
  const u = e.use, m = e.config.model, r = e.config.region;
  if (id === "right_size") {
    if (!m.cls) return { why: "Your own figure has no capability class. Look for a smaller model on the Compare page." };
    const s = smallerModel(m);
    if (!s) return { why: m.model + " is already in the smallest capability class." };
    if (s.e_out >= m.e_out) return { why: "No saving here: " + s.model + ", one class smaller, does not use less energy per token than this model." };
    return { value: s.model };
  }
  if (id === "sparse") {
    if (!m.cls) return { why: "Your own figure has no capability class to search in." };
    const s = sparserModel(m);
    return s ? { value: s.model } : { why: "No sparse model in the " + m.cls.toLowerCase() + " class uses less energy than this one." };
  }
  if (id === "clean_region") {
    return r.ci > CLEANEST.ci ? { value: CLEANEST.region } : { why: "This is already the cleanest grid in the table." };
  }
  if (id === "reasoning_budget") {
    return u.tokens_out > REASONING.out_min ? { value: REASONING.out_min }
      : { why: "This use case has no long reasoning output to cap." };
  }
  if (id === "output_length") {
    return u.tokens_out >= 2 ? { value: Math.round(u.tokens_out / 2) } : { why: "The output is already minimal." };
  }
  if (id === "cache") {
    if (!(u.tokens_in > 0)) return { why: "There is no input to cache." };
    return u.cache < CACHE_TARGET ? { value: CACHE_TARGET } : { why: "The cached share is already 80% or more." };
  }
  return { why: "" };
}

/* What a setting means, for a person. */
function describe(id, u, value) {
  const kind = SETTING[id];
  if (kind === "model") return modelName(u) + " → " + value;
  if (kind === "region") {
    const from = configOf(u).region, to = REGION_ROW[value];
    return from.region + " (" + sig(from.ci) + " g/kWh) → " + to.region + " (" + sig(to.ci) + " g/kWh)";
  }
  if (kind === "tokens") return count(u.tokens_out) + " → " + count(value) + " output tokens per request";
  if (kind === "share") return sig(u.cache * 100) + "% → " + sig(value * 100) + "% of the input served from the prompt cache";
  return "";
}

/* Relative change of the central values. Volume cancels, so a use case with
   no requests yet still shows what a lever would do. From zero to anything is
   more, but no percentage says how much. */
function changeOf(before, after) {
  const d = key => before.result[key] > 0 ? after.result[key] / before.result[key] - 1 : after.result[key] > 0 ? Infinity : 0;
  return {
    energy: d("energy_wh"), carbon: d("carbon_g_per_request"), water: d("water_ml_per_request"),
    carbon_kg: after.result.carbon_kg - before.result.carbon_kg,
  };
}

/* A model swap compares two energy figures. When they rest on different kinds
   of evidence, most of the gap can be the method and not the models, so views
   show the direction and leave the size out. */
function swapNote(from, to) {
  const a = basisOf(from), b = basisOf(to);
  const host = to.openness === "open" && from.openness !== "open"
    ? " The new model has open weights, so someone has to host it. An idle or inefficient server can cost more energy than the switch saves." : "";
  if (a !== b) return { comparable: false, note: "The two figures rest on different evidence. Read the direction, not the size." + host };
  return { comparable: true, note: (a !== "placeholder" ? "" : from.e_out === to.e_out ? "Both models rest on the same class placeholder, so GAIA cannot tell them apart."
    : "Both figures are class placeholders. This is the gap between two placeholders, not a measured difference between these models.") + host };
}

/* With the region not known, the saving of a cleaner one is not known either:
   the provider may already run on a clean grid. */
const noRegion = u => u.region === DEFAULTS.region;
const REGION_CHECK = {
  api: "Possible only where your provider offers this model in that region.",
  cloud: "Check first where your data may be processed.",
  own: "Possible with new hardware, or when the work moves to a hosted service.",
};
function regionNote(u) {
  return (noRegion(u) ? "Your region is not known, so the size of this change is not known either. Find out first where the model runs. " : "") + REGION_CHECK[u.deployment];
}

/* The whole catalogue for one evaluated use case, in evidence order.
   chosen   part of the plan and applicable to this use case
   why      the reason a lever has nothing to offer here
   comparable  false when only the direction of the change is known, not its size
   change   relative change of the central values when the engine can compute it
   narrows  for the two evidence levers, how much the interval would shrink */
function leversFor(e) {
  return D.mitigation.map(row => {
    const id = row.id, planned = id in e.use.plan, m = e.config.model;
    const s = suggest(id, e), sets = !!SETTING[id];
    const value = planned && sets ? e.use.plan[id] : s.value;
    const out = { id, row, value, chosen: planned, why: planned && sets ? "" : s.why || "",
      text: "", note: "", comparable: true, after: null, change: null, narrows: null };
    if (sets && value !== undefined) {
      out.after = evaluate(withLever(e.use, id, value));
      out.text = describe(id, e.use, value);
      if (out.after.result) {
        out.change = changeOf(e, out.after);
        if (SETTING[id] === "model") Object.assign(out, swapNote(m, out.after.config.model));
        if (SETTING[id] === "region") Object.assign(out, { comparable: !noRegion(e.use), note: regionNote(e.use) });
      }
      if (id === "reasoning_budget" && m.reasoning === "always") {
        out.note = "This model always reasons. Its budget can be limited, not switched off.";
      }
      if (SETTING[id] === "tokens" && value >= e.use.tokens_out) out.note = "This is not below today's " + count(e.use.tokens_out) + " output tokens, so it changes nothing.";
      if (SETTING[id] === "share" && value <= e.use.cache) out.note = "This is not above today's share, so it saves nothing.";
    }
    if (id === "meter") {
      if (m.tier === "T1") out.why = "This figure is already a measurement.";
      else if (m.openness === "closed") out.why = "Closed weights: only the provider can meter this model (§4.8).";
      else if (m.own && m.cls) out.why = "Find out first which model this is.";
      else out.narrows = narrowing(e, "T1");
    }
    if (id === "disclosure") {
      if (m.tier === "T1") out.why = "This figure is already a measurement.";
      else if (m.tier === "T2") out.why = "The provider already discloses this figure.";
      else out.narrows = narrowing(e, "T2");
    }
    if (out.why) out.chosen = false;
    return out;
  });
}

/* The chosen measures calculated together. Their joint effect can be less than
   the sum of the single ones: fewer tokens on a cleaner grid save less carbon.
   known(what): the size of the change is known, and not only its direction. */
function planEffect(e, list) {
  const chosen = list.filter(l => l.chosen), after = evaluate(withPlan(e.use, chosen.reduce((o, l) => { o[l.id] = l.value === undefined ? true : l.value; return o; }, {})));
  const known = what => chosen.every(l => !l.change || !l.change[what] || l.comparable);
  return { chosen, after, known, change: after.result && chosen.some(l => l.change) ? changeOf(e, after) : null };
}

/* The savings to put first: what the user controls, comparable figures before
   direction-only ones, then the largest cut in carbon. */
function topLevers(e, n) {
  return leversFor(e)
    .filter(l => l.change && l.change.carbon < -0.005 && l.row.who.indexOf("User") >= 0)
    .sort((a, b) => (b.comparable - a.comparable) || a.change.carbon - b.change.carbon)
    .slice(0, n);
}

/* How far a better source would narrow the energy interval (preview): the
   half-width as a factor, now and with the band of another tier. */
function narrowing(e, tier) {
  const c = e.config, m = c.model, w = tierBand(tier);
  const width = i => Math.sqrt(i.high / i.low);
  const better = Object.assign({}, c, { model: Object.assign({}, m, { lo: m.e_out / w, hi: m.e_out * w }) });
  return { tier, from: width(engine.uncertainty("energy", c)), to: width(engine.uncertainty("energy", better)) };
}

/* The largest savings across several use cases, by carbon per month. */
function opportunities(evaluated) {
  const out = [];
  evaluated.forEach((e, index) => {
    if (!e.result) return;
    leversFor(e).forEach(l => {
      if (l.change && l.change.carbon_kg < 0) out.push({ index, use: e.use, lever: l, saves: -l.change.carbon_kg });
    });
  });
  return out.sort((a, b) => (b.lever.comparable - a.lever.comparable) || b.saves - a.saves);
}

/* What to ask a provider, as text to paste into a message. */
function disclosureRequest(e) {
  const m = e.config.model, name = m.own && m.cls ? "the model behind your service" : m.model;
  return [
    "Request for environmental data: " + name,
    "",
    "We use " + name + " and assess the footprint of that use. Please provide, for this model or for the service that runs it:",
    "",
    "1. Energy per 1,000 output tokens, or per median request with its token counts, as a measured value.",
    "2. The boundary of that figure: accelerator only, whole server, idle capacity, facility overhead.",
    "3. The measurement period, the hardware and the method.",
    "4. The regions that serve our requests.",
    "5. The PUE and the WUE of those facilities.",
    "6. The market-based emission factor of the electricity, in g CO₂e per kWh, and the instruments behind it.",
    "7. Whether a third party has assured the figures.",
    "",
    m.anchored
      ? "Today our assessment has to use a placeholder with bounds from one third to three times the central value, because no figure has been published."
      : "Today our assessment uses " + sig(m.e_out) + " Wh per 1,000 output tokens (" + sig(m.lo, 2) + " to " + sig(m.hi, 2) + ")" + (m.energy_source === NO_SOURCE ? "." : ". Source: " + m.energy_source + "."),
  ].join("\n");
}
