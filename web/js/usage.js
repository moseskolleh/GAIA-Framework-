/* ==========================================================================
   usage.js: turns a provider's usage export into use cases.

   The file is read in the page. Nothing is sent anywhere.

   Presets follow the documented response shapes, checked in December 2026:
   - OpenAI usage API, organization.usage.completions.result (openai-openapi)
   - Anthropic Usage and Cost Analytics API, and the older Usage and Cost API
   - OpenTelemetry GenAI semantic conventions, OTLP JSON and one span per line
   Any other table goes through a column mapper that the user confirms.
   Pure functions, no DOM.
   ========================================================================== */
const MONTH_DAYS = 365.25 / 12;

/* ---------------------------------------------------------------- reading */
/* RFC 4180. The rows of a text as lists of cells. */
function cellsOf(src, sep) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
/* A table with the separator of its first line. isHead finds the headings where
   a title stands above them. Cells stay as they are written. What a number means
   depends on its column. */
function parseCSV(text, isHead) {
  const src = text.replace(/^\uFEFF/, ""), first = src.split(/\r?\n/, 1)[0], top = src.slice(0, 2e4);
  const seps = [",", ";", "\t", "|"].map(s => [s, first.split(s).length]).sort((a, b) => b[1] - a[1]).map(x => [x[0], isHead ? cellsOf(top, x[0]).slice(0, 8).findIndex(isHead) : -1]);
  const found = seps.find(x => x[1] >= 0) || [seps[0][0], 0], rows = cellsOf(src, found[0]).slice(found[1]);
  const names = (rows.shift() || []).map(h => h.trim().slice(0, 200));
  return rows.filter(r => r.some(c => c.trim() !== "")).map(r => {
    const o = {};
    names.forEach((n, i) => { const v = (r[i] || "").trim().replace(/^'(?=[=+\-@])/, ""); if (n || v) o[n || "Column " + (i + 1)] = v; });
    return o;
  });
}

/* { a: { b: 1 } } becomes { "a.b": 1 }, so one mapper serves every shape. */
function flat(value, prefix, out) {
  out = out || {};
  Object.keys(value).forEach(k => {
    const v = value[k], name = prefix ? prefix + "." + k : k;
    if (v && typeof v === "object" && !Array.isArray(v)) flat(v, name, out);
    else if (!Array.isArray(v)) out[name] = v;
  });
  return out;
}

/* OTLP wraps every attribute value in its type. */
function otelAttributes(list) {
  if (!Array.isArray(list)) return Object.assign({}, list || {});
  const o = {};
  list.forEach(a => {
    const v = a.value || {};
    o[a.key] = v.stringValue !== undefined ? v.stringValue : v.intValue !== undefined ? Number(v.intValue)
      : v.doubleValue !== undefined ? v.doubleValue : v.boolValue;
  });
  return o;
}
/* The resource says which service made the call. The span wins on a clash. */
function otelSpan(span, resource) {
  const o = Object.assign(otelAttributes((resource || span.resource || {}).attributes), otelAttributes(span.attributes));
  const t = span.startTimeUnixNano || span.start_time || span.startTime;
  if (t) o.start = t;
  return o;
}

function rowsFromJSON(json) {
  if (json && Array.isArray(json.resourceSpans)) {
    return json.resourceSpans.flatMap(r => (r.scopeSpans || []).flatMap(s => (s.spans || []).map(span => otelSpan(span, r.resource))));
  }
  const list = Array.isArray(json) ? json : json && Array.isArray(json.data) ? json.data : json ? [json] : [];
  return list.filter(x => x && typeof x === "object").flatMap(item => {
    if (item.resourceSpans || Array.isArray(item.data)) return rowsFromJSON(item);
    if (item.attributes) return [otelSpan(item)];
    const inner = Array.isArray(item.results) ? item.results : Array.isArray(item.result) ? item.result : null;
    if (!inner) return [flat(item)];
    const span = {};
    ["start_time", "end_time", "starting_at", "ending_at"].forEach(k => { if (k in item) span[k] = item[k]; });
    // A day without use is empty, and still a day of the period.
    return inner.length ? inner.map(r => Object.assign({}, span, flat(r))) : [span];
  });
}
const columnsOf = rows => Object.keys(rows.reduce((o, r) => { Object.keys(r).forEach(k => { o[k] = 1; }); return o; }, {}));

/* ---------------------------------------------------------------- mapping */
function sourceOf(columns) {
  const has = c => columns.indexOf(c) >= 0;
  if (columns.some(c => c.indexOf("gen_ai.") === 0)) return "OpenTelemetry";
  if (has("usage.uncached_input_tokens") || (has("uncached_input_tokens") && has("starting_at"))) return "Anthropic";
  if (has("num_model_requests") || has("input_cached_tokens")) return "OpenAI";
  return "Table";
}

/* "Requests (thousands)", "Output tokens, millions" and "requests_k" count in
   larger units, and the rest of the heading says what they count. In "per 1,000
   tokens" the number is no unit: such a column holds a price or a rate. */
const UNIT = /(?:^|[\s_,;:/([-]+)(per[\s_]+|in[\s_]+|x ?)?(?:(1?k|tsd|thousands?|(?:1[,. ]?|')?000s?)|1?m|mio|mn|millions?)(?=$|[\s_,;:/.)\]-])(?:\.?[)\]]| of )?/i;
function unitIn(heading) {
  const m = heading.slice(0, 200).match(UNIT);
  return m && !/^per/i.test(m[1]) ? m : null;
}
const unitOf = heading => { const m = unitIn(heading); return !m ? 1 : m[2] ? 1e3 : 1e6; };
const withoutUnit = heading => {
  const m = unitIn(heading);
  // The "in" of tokens_in_k says which tokens these are.
  return !m ? heading : (heading.slice(0, m.index + (/tokens?_in$/i.test(heading.slice(0, m.index + 3)) ? 3 : 0)) + " " + heading.slice(m.index + m[0].length)).trim();
};
const unitNote = heading => "“" + heading + "” is read in " + (unitOf(heading) === 1e3 ? "thousands." : "millions.");

/* Input tokens that exclude the cached ones say so in their name. */
const FRESH = /un[ _-]?cached|non?[ _-]?cache|(without|excl\w*)[ _-]cache|fresh/i;

/* A mapping names the columns that hold each quantity. Several input columns
   are added up. cached_inside says whether they already contain the cached
   tokens, which decides how the cached share is worked out. */
function mappingFor(columns, source) {
  const first = names => names.find(n => columns.indexOf(n) >= 0) || "";
  if (source === "OpenTelemetry") return {
    // Not every span names the model that answered, so the one asked for stands in.
    model: first(["gen_ai.response.model", "gen_ai.request.model"]), model_else: "gen_ai.request.model",
    input: [first(["gen_ai.usage.input_tokens", "gen_ai.usage.prompt_tokens"])].filter(Boolean),
    cached: first(["gen_ai.usage.cache_read.input_tokens"]), cached_inside: true,
    output: first(["gen_ai.usage.output_tokens", "gen_ai.usage.completion_tokens"]),
    requests: "", each_row: true, start: "start", end: "",
    group: first(["gen_ai.agent.name", "service.name"]),
  };
  if (source === "Anthropic") {
    const p = columns.indexOf("usage.uncached_input_tokens") >= 0 ? "usage." : "";
    return {
      model: first(["group.model", "model"]),
      input: ["uncached_input_tokens", "cache_creation.ephemeral_1h_input_tokens", "cache_creation.ephemeral_5m_input_tokens"]
        .map(n => p + n).filter(n => columns.indexOf(n) >= 0),
      cached: first([p + "cache_read_input_tokens"]), cached_inside: false,
      output: p + "output_tokens", requests: first(["usage.requests"]), each_row: false,
      start: "starting_at", end: "ending_at",
      group: "",
    };
  }
  if (source === "OpenAI") return {
    model: first(["model"]), input: ["input_tokens"], cached: first(["input_cached_tokens"]), cached_inside: true,
    output: "output_tokens", requests: "num_model_requests", each_row: false,
    start: first(["start_time"]), end: first(["end_time"]), group: "",
  };
  // What a column counts stands in its heading without the unit.
  const counts = columns.map(c => [c, withoutUnit(c.slice(0, 200))]), like = (re, not) => (counts.find(c => re.test(c[1]) && !(not && not.test(c[0]))) || [""])[0];
  const isInput = /(input|prompt|context).*token|tokens?.*(in|input|prompt)\)?$/i, price = /cost|price|[$€£]|\b(usd|eur|rates?)\b|\bper[ _]?(1|k\b|m\b|thousand|million)/i;
  const input = (counts.find(c => isInput.test(c[1]) && !price.test(c[0]) && (!/cach/i.test(c[0]) || FRESH.test(c[0]))) || [""])[0];
  // Tokens written to the cache are input as well. An input column that leaves
  // out the cached ones leaves these out too, and so does input_tokens in the
  // usage object of the Anthropic API.
  const sum = columns.filter(c => /^(usage\.)?cache_creation_input_tokens$/.test(c)).slice(0, 1);
  const written = sum.length || !FRESH.test(input) ? sum : columns.filter(c => /cach.*(creat|writ)/i.test(c) && !price.test(c));
  return {
    model: like(/model|\bllm\b|engine/i, /request|count|cost|price|version$/i) || like(/model.?version$/i),
    input: [input].concat(written).filter(Boolean),
    cached: columns.find(c => /cach.*(read|hit|token|input)|cached/i.test(c) && !/creat|write/i.test(c) && !price.test(c) && !FRESH.test(c)) || "",
    cached_inside: !written.length && !FRESH.test(input),
    output: like(/(output|completion|generated).*token|tokens?.*(out|output|completion)\)?$/i, new RegExp("reason|" + price.source, "i")),
    requests: like(/^((total|monthly|num(ber of)?|n|api|llm|model|#)[ _]*)*(requests?|calls|queries|invocations)([ _](count|total)| ?(\/|per|a|in the) ?month)?$|request.*count|count.*request/i), each_row: false,
    // "Created by" and "Monthly requests" are no dates.
    start: like(/^(usage[ _-]?)?(date|day|month|week|start|timestamp|created|time|period|datum)(?=[^a-z]|$|time|at|ed|ing|utc)/i, /request|call|quer|user|volume|token|cost|price|count|saved|zone|by$/i), end: like(/^end/i, /user|point/i),
    group: like(/^(use[ _-]?case|application|app|project|service|team|agent)([ _](name|id))?$/i),
  };
}

/* Only these OpenTelemetry operations carry model tokens of their own. Agent
   and fetch spans repeat the tokens of the calls below them. */
const OTEL_INFERENCE = ["chat", "generate_content", "text_completion", "realtime_inference"];

/* Token and request counts are whole, so "750.000" is 750 thousand. */
const toNumber = v => typeof v === "number" ? (isFinite(v) ? v : 0) : v === null || v === undefined || v === "" ? 0 : parseNumber(v, true) || 0;

/* Rows become one line per model, and per group when a column is chosen. */
function summarise(rows, map) {
  const lines = {}, skipped = { other_operations: 0, no_output: 0 }, units = Object.create(null);
  const amount = (r, c) => toNumber(r[c]) * (units[c] || (units[c] = unitOf(c)));
  rows.forEach(r => {
    if (Object.keys(r).every(k => k === map.start || k === map.end)) return;
    const op = r["gen_ai.operation.name"];
    if (op !== undefined && OTEL_INFERENCE.indexOf(op) < 0) { skipped.other_operations++; return; }
    const output = map.output ? amount(r, map.output) : 0;
    if (!(output > 0)) { skipped.no_output++; return; }
    const model = String(r[map.model] || r[map.model_else] || "").trim(), group = map.group ? String(r[map.group] || "").trim() : "";
    const key = model + "\u0000" + group;
    const line = lines[key] || (lines[key] = { key, model, group, input: 0, cached: 0, output: 0, requests: 0 });
    const cached = map.cached ? amount(r, map.cached) : 0;
    line.input += map.input.reduce((s, c) => s + amount(r, c), 0) + (map.cached_inside ? 0 : cached);
    line.cached += cached;
    line.output += output;
    line.requests += map.each_row ? 1 : map.requests ? amount(r, map.requests) : 0;
  });
  const period = periodOf(rows, map.start, map.end), days = period && period.to > period.from ? (period.to - period.from) / DAY : null;
  return { lines: Object.keys(lines).map(k => lines[k]).sort((a, b) => b.output - a.output), days, period, skipped };
}

function usageOf(rows) {
  const columns = columnsOf(rows), source = sourceOf(columns), mapping = mappingFor(columns, source);
  // Cached tokens can only be a part of the input when there are fewer of them.
  const total = list => list.reduce((s, c) => s + unitOf(c) * rows.reduce((t, r) => t + toNumber(r[c]), 0), 0);
  if (source === "Table" && mapping.cached && mapping.cached_inside && total([mapping.cached]) > total(mapping.input)) mapping.cached_inside = false;
  return { kind: "usage", rows, columns, source, mapping };
}

/* ---------------------------------------------------------- model matching */
/* "openai/gpt-4o-mini-2024-07-18" and "GPT-4o mini" are the same model. */
function modelKey(name) {
  return name.toLowerCase()
    .replace(/^.*\//, "")                                    // provider prefix
    .replace(/^(us|eu|apac|global)\./, "").replace(/^(anthropic|openai|meta|mistral|amazon|google|cohere|deepseek)[.:]/, "")
    .replace(/[-@_](\d{8}|\d{4}-\d{2}-\d{2}|\d{4}|00\d)(?=$|[-:@_])/g, "")    // release stamp
    .replace(/-v\d+(:\d+)?$/, "").replace(/:.*$/, "")
    .replace(/\b(latest|instruct|it|chat|hf|turbo-instruct|fp8|fp16|awq|gptq)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}
const MODEL_BY_KEY = MODELS.reduce((o, m) => { o[modelKey(m.model)] = m.model; return o; }, Object.create(null));

/* { model, sure }. Only an exact match after cleaning is "sure". A guess is
   offered when the rest of the name says nothing about the size. What is left
   of "gpt-5-mini" is another model, so it is no guess for GPT-5. */
const SAYS_NOTHING = /^((preview|exp|experimental|beta|latest|ga|online|free|extended)\d*|\d{4,8})+$/;
function matchModel(name) {
  const key = modelKey(String(name).slice(0, 200));
  if (!key) return { model: "", sure: false };
  if (MODEL_BY_KEY[key]) return { model: MODEL_BY_KEY[key], sure: true };
  const rest = k => key.indexOf(k) === 0 ? key.slice(k.length) : k.indexOf(key) === 0 ? k.slice(key.length) : "";
  const near = Object.keys(MODEL_BY_KEY).filter(k => k.length > 3 && SAYS_NOTHING.test(rest(k))).sort((a, b) => rest(a).length - rest(b).length)[0];
  return { model: near ? MODEL_BY_KEY[near] : "", sure: false };
}

/* One use case from a summary line. The monthly totals do not depend on the
   request count: energy is linear in tokens. The grade does. */
function useFromLine(line, model, days, outputPerRequest) {
  const requests = line.requests > 0 ? line.requests : line.output / outputPerRequest, monthly = requests * MONTH_DAYS / days;
  const u = blankUseCase();
  u.name = line.group ? line.group + " (" + line.model + ")" : line.model || "Imported usage";
  u.model = model;
  const average = x => Math.round(10 * x / requests) / 10;
  u.tokens_out = Math.max(1, average(line.output));
  u.tokens_in = average(line.input);
  // One request in three months is a third of a request a month, and not none.
  u.requests = monthly >= 100 ? Math.round(monthly) : Number(monthly.toPrecision(3));
  u.cache = line.input > 0 ? tidy(Math.min(1, line.cached / line.input)) : 0;
  const g = classFor(u.tokens_out);
  u.task = g ? g.code : DEFAULTS.task;
  return u;
}
