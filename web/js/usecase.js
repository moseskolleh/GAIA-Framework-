/* ==========================================================================
   usecase.js: one shape for one AI use case, shared by every tab.

   The estimator, the comparison, the portfolio, the permalink, the files and
   the report all hold the same plain object and send it through evaluate().
   A field therefore cannot be dropped on the way from one tab to another.
   Pure functions, no DOM.
   ========================================================================== */
const OWN = "own";                       // model, facility or region entered by the user
const DEFAULTS = D.defaults;

const byKey = (rows, key) => rows.reduce((o, r) => { o[r[key]] = r; return o; }, Object.create(null));
const REGION_ROW = byKey(D.regions, "region");
const FACILITY_ROW = byKey(D.facilities, "profile");
const TASK_ROW = byKey(D.grading, "code");
const LEVER_ROW = byKey(D.mitigation, "id");
const DEPLOYMENT_ROW = byKey(D.deployments, "id");

/* The placeholder row for a user's own figure is not a model. */
const PLACEHOLDER = D.models.find(m => m.model === D.custom_model);
const MODELS = D.models.filter(m => m !== PLACEHOLDER);
const CURRENT = MODELS.filter(m => m.status === "current");
const MODEL_ROW = byKey(MODELS, "model");

/* The known regions by name, as [value, text], for every list on the page. */
const REGION_CHOICES = D.regions.filter(r => r.region !== DEFAULTS.region).sort((a, b) => a.region.localeCompare(b.region)).map(r => [r.region, r.region + " (" + sig(r.ci) + " g/kWh)"]);
/* Most rows have no source for their water factor yet (P1), so they say so. */
const waterSource = r => r.ewif_source || "no source recorded yet";

const engine = createEngine(D.constants);

function blankUseCase() {
  const g = TASK_ROW[DEFAULTS.task];
  return {
    name: "",
    model: DEFAULTS.model,
    own_model: null,                     // { label, e_out, lo, hi, tier, source, cls, meter }
    task: DEFAULTS.task,
    tokens_in: g.tin, tokens_out: g.tout, requests: DEFAULTS.requests,
    deployment: D.deployments[0].id,
    facility: DEFAULTS.facility, own_facility: null,    // { pue, wue }
    region: DEFAULTS.region, own_region: null,          // { label, ci, ewif }
    cache: 0,
    adder: D.constants.embodied_adder.value,
    market_ci: null,
    users: null, requests_per_outcome: null,
    frugality: [null, null, null],       // true passes, false fails, null unanswered
    evidence: ["", "", ""],
    plan: {},                            // chosen lever id: its setting
    review: "", owner: "",
  };
}
function copyUseCase(u) { return JSON.parse(JSON.stringify(u)); }
/* From a file or a store. An object with a field of one of these names cannot
   be turned into a text, and the page would stop there. */
const parseJSON = text => JSON.parse(text, (k, v) => k === "toString" || k === "valueOf" ? undefined : v);

/* ------------------------------------------------------------- validation */
const isNum = x => typeof x === "number" && isFinite(x);
/* What a figure of the user's own may be. Far outside any real server, and
   still close enough that a chart of it can be drawn. */
const OWN_LIMITS = { e_out: [1e-6, 1e4], spread: 1000, pue: [1, 10], wue: [0, 100], ci: [0, 5000], ewif: [0, 1000] };
const LIMITS = [
  // field, lowest, highest, may be blank, message
  ["tokens_out", 1, 1e9, false, "Enter 1 to 1 billion output tokens per request."],
  ["tokens_in", 0, 1e9, false, "Enter 0 to 1 billion input tokens per request."],
  ["requests", 0, 1e12, false, "Enter the requests per month, from 0 to 1 trillion."],
  ["cache", 0, 1, false, "The cached share lies between 0 and 100%."],
  ["adder", 0, 1, false, "The embodied share lies between 0 and 100%."],
  ["market_ci", 0, 5000, true, "Enter g CO₂e per kWh, from 0 to 5,000, or leave it blank."],
  ["users", 1, 1e12, true, "Enter 1 to 1 trillion users, or leave it blank."],
  ["requests_per_outcome", 0.001, 1e12, true, "Enter a number from 0.001 to 1 trillion, or leave it blank."],
];

/* What stops this use case from being computed: [{ field, message }]. */
function problemsOf(u) {
  const out = [];
  const bad = (field, message) => out.push({ field, message });
  LIMITS.forEach(([field, lo, hi, optional, message]) => {
    const v = u[field];
    if (v === null && optional) return;
    if (!isNum(v) || v < lo || v > hi) bad(field, message);
  });
  const within = (x, key) => isNum(x) && x >= OWN_LIMITS[key][0] && x <= OWN_LIMITS[key][1];
  if (u.model === OWN) {
    const o = u.own_model || {};
    if (!within(o.e_out, "e_out")) bad("model", "Enter your own energy figure, from 0.000001 to 10,000 Wh per 1,000 output tokens.");
    else if (!(o.lo <= o.e_out && o.hi >= o.e_out)) bad("model", "The bounds of your own figure must lie on either side of it.");
    else if (!(o.lo * OWN_LIMITS.spread >= o.e_out && o.hi <= o.e_out * OWN_LIMITS.spread)) bad("model", "The bounds of your own figure lie too far from it: at most 1,000 times lower or higher.");
  } else if (!MODEL_ROW[u.model]) bad("model", u.model ? "“" + u.model + "” is not in the model database. Choose another model." : "Choose a model.");
  if (u.facility === OWN) {
    const f = u.own_facility || {};
    if (!within(f.pue, "pue")) bad("own_facility.pue", "A PUE lies between 1.0 and 10.");
    if (!within(f.wue, "wue")) bad("own_facility.wue", "Enter litres per kWh, from 0 to 100.");
  } else if (!FACILITY_ROW[u.facility]) bad("facility", "“" + u.facility + "” is not a facility profile. Choose another one.");
  if (u.region === OWN) {
    const r = u.own_region || {};
    if (!within(r.ci, "ci")) bad("own_region.ci", "Enter g CO₂e per kWh, from 0 to 5,000.");
    if (!within(r.ewif, "ewif")) bad("own_region.ewif", "Enter litres per kWh, from 0 to 1,000.");
  } else if (!REGION_ROW[u.region]) bad("region", "“" + u.region + "” is not in the region table. Choose another region.");
  if (!TASK_ROW[u.task]) bad("task", "Choose a task class.");
  return out;
}

/* ----------------------------------------------- your own figures as rows */
const NO_SOURCE = "No source given";
function tierBand(tier) { return D.constants["band_" + tier.toLowerCase()].value; }

/* Two kinds: a figure the user knows, or a class estimate for a user who does
   not know the model. The second one is a class anchor of §4.5. */
function ownModelRow(o) {
  if (o.cls) return Object.assign({ own: true }, D.class_estimates.find(m => m.cls === o.cls));
  return {
    model: o.label || "My own figure", provider: "Your own figure", cls: null, openness: "unknown",
    reasoning: "unknown", arch: "undisclosed", params_active: null, params_total: null, ctx_tokens: null,
    status: "current", e_out: o.e_out, lo: o.lo, hi: o.hi, tier: o.tier,
    vintage: "", source: o.source || NO_SOURCE, energy_source: o.source || NO_SOURCE,
    basis: "Entered by the user. GAIA has not checked it.",
    anchored: false, derived: false, own: true,
  };
}
/* A value the user knows carries no spread of its own in the preview. */
function ownFacilityRow(f) {
  return {
    profile: "My own facility", pue: f.pue, pue_lo: f.pue, pue_hi: f.pue,
    wue: f.wue, wue_lo: f.wue, wue_hi: f.wue, source: "Entered by the user", notes: "", own: true,
  };
}
function ownRegionRow(r) {
  return {
    region: r.label || "My own region", ci: r.ci, ci_lo: r.ci, ci_hi: r.ci,
    ewif: r.ewif, ewif_lo: r.ewif, ewif_hi: r.ewif,
    vintage: "", source: "Entered by the user", ewif_source: "Entered by the user", notes: "", own: true,
  };
}

/* What the energy figure of a row rests on. A gap between two rows says
   something about the two models only when both rest on the same basis. */
function basisOf(m) {
  if (m.anchored) return "placeholder";
  if (m.derived) return "derived";
  return m.own ? "own" : "published";
}
function modelName(u) {
  return u.model === OWN ? (u.own_model && u.own_model.label) || "My own figure" : u.model || "No model chosen";
}
function regionName(u) {
  return u.region === OWN ? (u.own_region && u.own_region.label) || "My own region" : u.region;
}
function facilityName(u) { return u.facility === OWN ? "My own facility" : u.facility; }
/* For a line of text. The default region and data centre mean that nobody knows
   them, and a value of the user's own has no table to look it up in. */
const regionWords = u => u.region === DEFAULTS.region ? "region not known"
  : regionName(u) + (u.region === OWN && u.own_region ? " (" + sig(u.own_region.ci) + " g CO₂e/kWh)" : "");
const volumeWords = u => isNum(u.requests) ? plural(u.requests, "request") + " per month" : "requests per month not entered";
const facilityWords = u => u.facility === DEFAULTS.facility ? "data centre not known"
  : facilityName(u) + (u.facility === OWN && u.own_facility ? " (PUE " + sig(u.own_facility.pue) + ")" : "");
/* The same for a table, where the heading says what it is. */
const placeCells = u => [u.region === DEFAULTS.region ? "Not known" : regionWords(u), u.facility === DEFAULTS.facility ? facilityName(u) : facilityWords(u)];

/* The rows a use case names, or the default row where the table has no such name. */
const facilityOf = u => u.facility === OWN ? ownFacilityRow(u.own_facility || {}) : FACILITY_ROW[u.facility] || FACILITY_ROW[DEFAULTS.facility];
const regionOf = u => u.region === OWN ? ownRegionRow(u.own_region || {}) : REGION_ROW[u.region] || REGION_ROW[DEFAULTS.region];

/* The rows and numbers the engine takes. Only call it without problems. */
function configOf(u) {
  return {
    model: u.model === OWN ? ownModelRow(u.own_model) : MODEL_ROW[u.model],
    grading: TASK_ROW[u.task],
    facility: facilityOf(u), region: regionOf(u),
    tokens_in: u.tokens_in, tokens_out: u.tokens_out, requests: u.requests,
    cache: u.cache, adder: u.adder, market_ci: u.market_ci,
    users: u.users, requests_per_outcome: u.requests_per_outcome,
  };
}

/* Everything a view needs to know about one use case. */
function evaluate(u) {
  const problems = problemsOf(u);
  const flag = engine.frugality(u.frugality);
  if (problems.length) {
    // The grade does not depend on the volume (P4), so it stays while only the
    // number of requests is missing. partial is the same use case without any.
    const partial = problems.every(p => p.field === "requests") ? evaluate(Object.assign(copyUseCase(u), { requests: 0 })) : null;
    return { use: u, problems, flag, notices: [], config: null, result: null, partial };
  }
  const c = configOf(u);
  const r = engine.assess(c);
  return {
    use: u, problems, flag, config: c, result: r, notices: engine.notices(c),
    guidance: engine.guidance(r.grade, flag, D.guidance),
    // The letters at the low and the high bound. They often differ.
    grade_low: engine.grade(r.energy_wh * r.factor_low, c.grading),
    grade_high: engine.grade(r.energy_wh * r.factor_high, c.grading),
    low: x => x * r.factor_low,
    high: x => x * r.factor_high,
  };
}

/* The class whose typical output length (§5.1) fits, or null without a count. At
   a limit that two classes share it is the lighter one, whose grades are stricter. */
const classFor = tokensOut => D.grading.find(g => tokensOut >= g.out_min && (g.out_max === null || tokensOut <= g.out_max)) || null;

/* Low, central and high of a sum over several use cases. Each keeps its own
   band, and the bounds add up as if every row erred the same way. That is the
   widest reading, and the only one that needs no assumption about how the
   errors of two model rows are related. */
function sumOf(evaluated, key) {
  return evaluated.reduce((t, e) => {
    if (!e.result || e.result[key] === null) return t;
    t.low += e.low(e.result[key]);
    t.central += e.result[key];
    t.high += e.high(e.result[key]);
    return t;
  }, { low: 0, central: 0, high: 0 });
}

/* ------------------------------------------------- figures of your own */
/* §4.1 solved for e_out: a meter reading as Wh per 1k output tokens.
   boundary: "it" the whole server, "facility" includes the PUE, "gpu" the
   accelerator alone, which needs the serving-stack multiplier S. */
function fromMeter(o) {
  const K = D.constants, S = K.serving_stack_s;
  const tokens = o.tokens_out + (o.tokens_in || 0) / K.k_in.value;
  const wh = o.kwh * 1000 / (o.boundary === "facility" ? o.pue : 1);
  const s = o.boundary === "gpu" ? S : { value: 1, low: 1, high: 1 };
  const base = 1000 * wh / tokens, width = tierBand("T1");
  return { e_out: base * s.value, lo: base * s.low / width, hi: base * s.high * width, tier: "T1" };
}
/* The reading behind a metered figure, kept so that it can be edited later. */
const BOUNDARY = { __proto__: null, it: "the whole server", facility: "the server and the building overhead", gpu: "the accelerator alone" };
function cleanMeter(o) {
  const out = { boundary: BOUNDARY[o.boundary] ? o.boundary : "it" };
  ["kwh", "tokens_out", "tokens_in", "pue"].forEach(k => { out[k] = isNum(o[k]) ? o[k] : null; });
  return out;
}
const meterWords = o => "Metered: " + sig(o.kwh, 6) + " kWh for " + count(o.tokens_out) + " output and " + count(o.tokens_in || 0) + " input tokens, " + BOUNDARY[o.boundary] +
  (o.boundary === "facility" ? " (PUE " + sig(o.pue) + ")" : "");
/* §4.5 the Tier-4 physics model for N billion active parameters. */
function fromParameters(billions) {
  const K = D.constants, width = tierBand("T4");
  const e = 1000 * (2 * billions * 1e9 / (K.eta_hw.value * K.utilisation_u.value)) / 3600 * K.serving_stack_s.value;
  return { e_out: e, lo: e / width, hi: e * width, tier: "T4" };
}
function fromFigure(e, tier) {
  return { e_out: e, lo: e / tierBand(tier), hi: e * tierBand(tier), tier };
}
function classEstimate(cls) {
  const m = D.class_estimates.find(x => x.cls === cls);
  return { label: m.model, e_out: m.e_out, lo: m.lo, hi: m.hi, tier: m.tier, source: m.source, cls };
}

/* -------------------------------------------------------------- permalink */
/* The parameter names of 2.2 keep their meaning, so old links open.
   New in 2.3: "own" rows, the deployment path, the plan, and a "-" in fr for a
   question nobody has answered. */
function encodeUseCase(u) {
  const p = new URLSearchParams();
  const put = (k, v) => { if (v !== null && v !== undefined && v !== "") p.set(k, String(v)); };
  // An emptied field stays empty. Left out, it would come back as the default.
  const must = (k, v) => p.set(k, isNum(v) ? String(v) : "");
  const percent = x => isNum(x) ? tidy(x * 100) : null;
  put("n", u.name);
  p.set("m", u.model);
  if (u.model === OWN && u.own_model) {
    const o = u.own_model;
    if (o.cls) put("oc", o.cls);
    else { put("oe", o.e_out); put("ol", o.lo); put("oh", o.hi); put("ot", o.tier); put("on", o.label); put("os", o.source); }
  }
  put("t", u.task);
  must("ti", u.tokens_in); must("to", u.tokens_out); must("q", u.requests);
  if (u.deployment !== D.deployments[0].id) put("d", u.deployment);
  put("f", u.facility);
  if (u.facility === OWN && u.own_facility) { put("pue", u.own_facility.pue); put("wue", u.own_facility.wue); }
  put("r", u.region);
  if (u.region === OWN && u.own_region) { put("ci", u.own_region.ci); put("ew", u.own_region.ewif); put("rn", u.own_region.label); }
  must("a", percent(u.adder)); must("c", percent(u.cache)); put("mci", u.market_ci);
  put("u", u.users); put("po", u.requests_per_outcome);
  put("fr", u.frugality.map(a => a === true ? "1" : a === false ? "0" : "-").join(""));
  u.evidence.forEach((e, i) => put("e" + (i + 1), e));
  D.mitigation.forEach(l => { if (l.id in u.plan) put("x" + l.id, u.plan[l.id]); });
  put("rv", u.review); put("ow", u.owner);
  put("v", D.version);
  return p.toString();
}
/* The same inputs, however the object was put together. */
const sameUse = (a, b) => encodeUseCase(a) === encodeUseCase(b);

/* Some programs write &amp; for & or encode a link once more. A whole link has
   neither: every & in a text of it is %26, and its = stand as they are. What was
   encoded twice is a proper link after one step back. A link with the name
   "90%faster" is not, and none has a space as + in one place and as %20 in
   another. The end does not count, because it may be cut off. */
function repairLink(text) {
  const t = text.replace(/&amp;/g, "&"), all = t.indexOf("=") < 0;
  if (all ? !/%3D/i.test(t) : !/%25[0-9a-f]{2}/i.test(t) || /%(?!25)[0-9a-f]{2}/i.test(t)) return t;
  let once = t;
  try { once = decodeURIComponent(t.replace(/%(2(5[0-9a-f]?)?|[0-9a-f])?$/i, "")); } catch (e) { return t; }
  const inner = once.replace(/^[^=&]*&/, "").replace(/&[^&]*$/, "");
  return all || new URLSearchParams(inner).toString() === (inner.indexOf("+") < 0 ? inner.replace(/%20/g, "+") : inner) ? once : t;
}

const NUMBER_KEYS = ["ti", "to", "q", "a", "c", "mci", "u", "po", "oe", "ol", "oh", "pue", "wue", "ci", "ew"];
/* Returns { use, notices }. A value that no longer exists is replaced by the
   default and named in a notice. It is never swapped silently. */
function decodeUseCase(text) {
  const link = repairLink(text), p = new URLSearchParams(link), notices = [];
  const raw = {}, short = v => v.slice(0, 80), made = p.get("v"), fr = /^[01-]{3}$/.test(p.get("fr") || "") ? p.get("fr") : "";
  if (made && made !== D.version && /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(made)) {
    notices.push("This link was made with GAIA " + made + ". The result can differ, because this is version " + D.version + ".");
  }
  // Every link of GAIA names a model and ends in the version, or in 2.2 in the
  // answers. What only newer links hold tells the two apart when the end is cut off.
  const newer = made || Array.from(p.keys()).some(k => /^(n|d|u|po|o[elhtnsc]|pue|wue|ci|ew|rn|e[123]|x\w+|rv|ow)$/.test(k));
  if ((p.has("m") || p.has("n")) && !made && (newer || !fr)) {
    notices.push("The end of this link is missing. A message may have cut it off. What is missing has its usual starting value.");
    // The start of a number is another number: 25 of 250000. So can the start of a name be: GPT-5.4 of GPT-5.4 mini.
    const last = link.split("&").pop().split("=")[0], value = p.get(last);
    if (NUMBER_KEYS.indexOf(last) >= 0 || (last[0] === "x" && isFinite(value)) || (/^(m|x\w+)$/.test(last) && MODEL_ROW[value] && D.models.some(m => m.model !== value && m.model.indexOf(value) === 0))) p.delete(last);
  }
  const take = (k, field) => { if (p.get(k) || p.has(k) && field in EMPTY_MEANS_EMPTY) raw[field] = p.get(k); };
  take("n", "name"); take("t", "task"); take("m", "model"); take("f", "facility"); take("r", "region");
  take("ti", "tokens_in"); take("to", "tokens_out"); take("q", "requests"); take("d", "deployment");
  take("a", "adder"); take("c", "cache"); take("mci", "market_ci");
  take("u", "users"); take("po", "requests_per_outcome"); take("rv", "review"); take("ow", "owner");
  NUMBER_KEYS.forEach(k => {
    if (p.get(k) && !isFinite(Number(p.get(k)))) {
      notices.push("The link carries “" + short(p.get(k)) + "” where a number belongs.");
    }
  });
  ["adder", "cache"].forEach(k => { if (raw[k]) raw[k] = tidy(Number(raw[k]) / 100); });
  if (raw.task && !TASK_ROW[raw.task]) {
    notices.push("The link names the task class “" + short(raw.task) + "”, which does not exist. Standard is used instead.");
    delete raw.task;
  }
  const fall = (field, known, what) => {
    if (!raw[field] || raw[field] === OWN || known(raw[field])) return;
    notices.push("The link names the " + what + " “" + short(raw[field]) + "”, which is not in this version. “" + DEFAULTS[field] + "” is used instead.");
    delete raw[field];
  };
  fall("model", v => MODEL_ROW[v] || v === D.custom_model, "model");
  fall("facility", v => FACILITY_ROW[v], "facility profile");
  fall("region", v => REGION_ROW[v], "region");
  if (raw.deployment && !DEPLOYMENT_ROW[raw.deployment]) notices.push("The link names the deployment “" + short(raw.deployment) + "”, which is not in this version. “" + D.deployments[0].name + "” is used instead.");
  raw.own_model = { cls: p.get("oc"), e_out: p.get("oe"), lo: p.get("ol"), hi: p.get("oh"), tier: p.get("ot"), label: p.get("on"), source: p.get("os") };
  raw.own_facility = { pue: p.get("pue"), wue: p.get("wue") };
  raw.own_region = { label: p.get("rn"), ci: p.get("ci"), ewif: p.get("ew") };
  // Before 2.3 the three questions were ticked from the start, so a tick in an
  // older link does not say that anybody answered.
  if (fr) {
    raw.frugality = fr.split("").map(c => c === "1" && newer ? true : c === "0" ? false : null);
    if (!newer && fr.indexOf("1") >= 0) notices.push("This link comes from an older version, where the three fit-for-purpose questions were ticked from the start. A tick in it is not taken as an answer.");
  }
  raw.evidence = ["e1", "e2", "e3"].map(k => p.get(k));
  raw.plan = {};
  D.mitigation.forEach(l => { if (p.has("x" + l.id)) raw.plan[l.id] = p.get("x" + l.id); });
  const use = cleanUseCase(raw);
  D.mitigation.forEach(l => { if (l.id in raw.plan && !(l.id in use.plan)) notices.push("The plan in the link sets “" + l.short + "” to “" + short(raw.plan[l.id]) + "”, which cannot be used. This measure is left out."); });
  if (raw.review && !use.review) notices.push("The link carries “" + short(raw.review) + "” where a review date belongs.");
  return { use, notices };
}

const EMPTY_MEANS_EMPTY = { model: 1, tokens_in: 1, tokens_out: 1, requests: 1, adder: 1, cache: 1 };
/* 0.236 stays 0.236 on the way to 23.6% and back. */
const tidy = x => Number(x.toPrecision(12));
/* The start of a text, without half an emoji at its end. */
const startOf = (text, max) => text.slice(0, max).replace(/[\uD800-\uDBFF]$/, "");

/* A use case from a link, a file or storage. Unknown fields are dropped and
   missing ones take the default. A wrong value stays and shows up in
   problemsOf(), where the user can see and correct it. */
function cleanUseCase(raw) {
  if (!raw || typeof raw !== "object") return null;
  const u = blankUseCase();
  const str = (v, max) => typeof v === "string" ? startOf(v, max) : "";
  const num = v => v === "" || (typeof v !== "string" && typeof v !== "number") ? null : isFinite(Number(v)) ? Number(v) : null;
  u.name = str(raw.name, 120);
  if (TASK_ROW[raw.task]) {
    u.task = raw.task;
    u.tokens_in = TASK_ROW[u.task].tin;
    u.tokens_out = TASK_ROW[u.task].tout;
  }
  ["model", "facility", "region"].forEach(k => { if (typeof raw[k] === "string" && (raw[k] || k === "model")) u[k] = raw[k].slice(0, 120); });
  if (DEPLOYMENT_ROW[raw.deployment]) u.deployment = raw.deployment;
  ["tokens_in", "tokens_out", "requests", "cache", "adder"].forEach(k => { if (raw[k] !== undefined) u[k] = num(raw[k]); });
  ["cache", "adder"].forEach(k => { if (u[k] !== null) u[k] = tidy(u[k]); });
  ["market_ci", "users", "requests_per_outcome"].forEach(k => { u[k] = num(raw[k]); });
  if (u.model === D.custom_model) {
    // Before 2.3 the user's own figure was a placeholder row of the database.
    u.model = OWN;
    u.own_model = { label: "", e_out: PLACEHOLDER.e_out, lo: PLACEHOLDER.lo, hi: PLACEHOLDER.hi, tier: PLACEHOLDER.tier, source: "" };
  } else if (u.model === OWN && raw.own_model && D.classes.indexOf(raw.own_model.cls) >= 0) {
    u.own_model = classEstimate(raw.own_model.cls);
  } else if (u.model === OWN && raw.own_model) {
    // The band of the tier is the smallest one there is (§4.5). A bound that is off in its last digits alone stays.
    const o = raw.own_model, tier = D.tiers.indexOf(o.tier) >= 0 ? o.tier : "T4", e = num(o.e_out), band = tierBand(tier);
    const lo = num(o.lo) || e, hi = num(o.hi) || e, near = 1 + 1e-9;
    u.own_model = {
      label: str(o.label, 120), e_out: e, tier, source: str(o.source, 300),
      lo: e === null ? null : lo <= e / band * near ? lo : e / band,
      hi: e === null ? null : hi * near >= e * band ? hi : e * band,
    };
    if (o.meter) u.own_model.meter = cleanMeter(o.meter);
  }
  if (u.facility === OWN && raw.own_facility) u.own_facility = { pue: num(raw.own_facility.pue), wue: num(raw.own_facility.wue) };
  if (u.region === OWN && raw.own_region) u.own_region = { label: str(raw.own_region.label, 80), ci: num(raw.own_region.ci), ewif: num(raw.own_region.ewif) };
  if (Array.isArray(raw.frugality)) u.frugality = [0, 1, 2].map(i => raw.frugality[i] === true ? true : raw.frugality[i] === false ? false : null);
  if (Array.isArray(raw.evidence)) u.evidence = [0, 1, 2].map(i => str(raw.evidence[i], 500));
  if (raw.plan && typeof raw.plan === "object") u.plan = cleanPlan(raw.plan);
  u.review = /^\d{4}-\d{2}-\d{2}$/.test(raw.review || "") && readDate(raw.review) ? raw.review : "";
  u.owner = str(raw.owner, 120);
  return u;
}

/* Rows saved by 2.2 used short names. They had no cache share, no
   market factor and no frugality answers. */
function fromOldRow(r) {
  if (!r || typeof r !== "object") return null;
  return cleanUseCase({
    name: r.name, model: r.model, task: r.task, region: r.region, facility: r.facility,
    tokens_in: r.tIn, tokens_out: r.tOut, requests: r.q,
  });
}
