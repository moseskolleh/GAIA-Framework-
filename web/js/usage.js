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
/* A table with the separator that gives headings and rows of the same length, or
   else of its first line. isHead finds the headings where a title stands above
   them. Cells stay as they are written. What a number means depends on its column. */
function parseCSV(text, isHead) {
  const src = text.replace(/^\uFEFF/, ""), first = src.split(/\r?\n/, 1)[0], top = src.slice(0, 2e4);
  const [sep, at] = [",", ";", "\t", "|"].map(s => {
    const rows = cellsOf(top, s).slice(0, 8), i = isHead ? rows.findIndex(isHead) : -1, wide = i < 0 ? 0 : rows[i].length;
    return [s, Math.max(i, 0), wide && rows.slice(i + 1).filter(r => r.length === wide).length, wide, first.split(s).length];
  }).sort((a, b) => b[2] - a[2] || b[3] - a[3] || b[4] - a[4])[0], rows = cellsOf(src, sep).slice(at);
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
   larger units, and the rest of the heading says what they count. A unit fills
   its brackets, or begins or ends the words outside them. In "(2,000 users)",
   "(1M context)" and "per 1,000 tokens" the number counts something else. */
const WORDS = SCALE_WORDS.map(w => w[1]).join("|").replace("|b|", "|"), ZEROS = "1?[,.'’ ]?000(?:[,.'’ ]?000)*(?:['’]?s)?|1e[369]|10\\^[369]";
const A_UNIT = "(?:in[\\s_]+|[x×*] ?)?(1?(?:" + WORDS + ")|" + ZEROS + ")\\.?", A_PERIOD = "\\s*(?:\\/|per\\b)\\s*(?:day|week|month|quarter|year)";
const UNIT_IN_BRACKETS = new RegExp("(?:[(\\[]|([,;]\\s))\\s*(?:" + A_UNIT + "\\s*[)\\]]|(" + WORDS + ")\\.?(?=" + A_PERIOD + "|[,;]\\s|\\s+(?:of\\s+)?(?:token|request|call)))", "i");
const UNIT_AT_END = new RegExp("(?:[\\s_:/-]|[,;]\\s)+" + A_UNIT + "(?=$|\\s*[(\\[]|[\\s_]+per[\\s_]|" + A_PERIOD + "|[,;:]\\s)", "i"), UNIT_AT_START = new RegExp("^(1?(?:" + WORDS + "))\\.?(?:\\s+of)?[\\s_]+", "i");
/* { times, rest } of a heading, or null. */
function unitIn(heading) {
  const h = heading.slice(0, 200).replace(/([(\[])B([)\]])/, "$1bn$2"), outside = h.replace(/\(.*?\)|\[.*?\]/g, x => "(" + "#".repeat(x.length - 2) + ")");
  let m = UNIT_IN_BRACKETS.exec(h), word = m && (m[2] || m[3]), before = m && h.slice(0, m.index), left = m && !m[2] ? "(" : m && m[1] ? ")" : " ";
  if (!m) {
    m = UNIT_AT_END.exec(outside) || UNIT_AT_START.exec(outside);
    if (!m) return null;
    word = m[1]; before = h.slice(0, m.index); left = " ";
    // "per million", "3 million", "context 1M" and the "in" of tokens_in_k, which says which tokens these are.
    if (/(^|[\s_])per$/i.test(before) || (!/^[^a-z\d×*]*(in[\s_]|[x×*])/i.test(m[0]) && (/(^|[^a-z\d])(?!20[23]\d$)[\d.,]+$/i.test(before) || /^[^a-z\d]*1/i.test(m[0])))) return null;
    if (/^_in_/i.test(m[0]) && /^((avg|average|mean|num|n)_)?tokens?$/i.test(before)) before += "_in";
  }
  const zeros = (word.match(/000/g) || []).length, power = /[369]$/.exec(word);
  return { times: zeros ? Math.pow(1000, zeros) : power ? Math.pow(10, power[0]) : scaleOf(word.replace(/^1/, "")), rest: (before + left + h.slice(m.index + m[0].length)).replace(/[\s_]{2,}/g, " ").trim() };
}
const unitOf = heading => (unitIn(heading) || { times: 1 }).times;
const withoutUnit = heading => (unitIn(heading) || { rest: heading }).rest;
const unitNote = heading => "“" + heading + "” is read in " + UNIT_NAMES[unitOf(heading)] + ".";

/* Input tokens that exclude the cached ones say so in their name. */
const FRESH = /un[ _-]?cached|no[nt]?[ _-]?cache|(without|excl\w*)[. _-]+cache|cache[ _-]?miss|fresh/i;
/* A price, and an average, a limit or a share, are no total to add up. */
const PRICE = /cost|price|spend|[$€£]|(^|[^a-z])((usd|eur|gbp|chf|rates?|fees?)(?![a-z])|per[ _]?(1|[km](?![a-z])|thousand|million))/i;
const NO_TOTAL = /(^|[^a-z])(avg|average|mean|median|max(imum)?|min(imum)?|limit|share|ratio|percent(age)?)(?![a-z])|%|per[ _](request|call|query|second|minute)/i;
/* What a column holds stands at the beginning of its heading. A pattern would only spend its time on the rest. */
const headOf = column => column.slice(0, 200);
/* The columns with tokens written to the cache. A sum counts once, and not beside its parts. */
function writtenTo(columns) {
  const is = (c, re) => re.test(headOf(c)), all = columns.filter(c => is(c, /cach.*(creat|writ)/i) && !is(c, FRESH) && !is(c, PRICE) && !is(c, NO_TOTAL)), sum = all.filter(c => !is(c, /(^|[^a-z0-9])(5 ?m|1 ?h)/i));
  return sum.length ? sum.slice(0, 1) : all;
}

/* A mapping names the columns that hold each quantity. cached_inside says
   whether the input already contains the tokens read from the cache and written
   to it. Where it does not, they are added to it: see inputParts(). */
function mappingFor(columns, source) {
  const first = names => names.find(n => columns.indexOf(n) >= 0) || "";
  if (source === "OpenTelemetry") return {
    // Not every span names the model that answered, so the one asked for stands in.
    model: first(["gen_ai.response.model", "gen_ai.request.model"]), model_else: "gen_ai.request.model",
    input: [first(["gen_ai.usage.input_tokens", "gen_ai.usage.prompt_tokens"])].filter(Boolean), written: writtenTo(columns),
    cached: first(["gen_ai.usage.cache_read.input_tokens"]), cached_inside: true,
    output: first(["gen_ai.usage.output_tokens", "gen_ai.usage.completion_tokens"]),
    requests: "", each_row: true, start: "start", end: "",
    group: first(["gen_ai.agent.name", "service.name"]),
  };
  if (source === "Anthropic") {
    const p = columns.indexOf("usage.uncached_input_tokens") >= 0 ? "usage." : "";
    return {
      model: first(["group.model", "model"]),
      input: [p + "uncached_input_tokens"], written: writtenTo(columns),
      cached: first([p + "cache_read_input_tokens"]), cached_inside: false,
      output: p + "output_tokens", requests: first(["usage.requests"]), each_row: false,
      start: "starting_at", end: "ending_at",
      group: "",
    };
  }
  if (source === "OpenAI") return {
    model: first(["model"]), input: ["input_tokens"], written: [], cached: first(["input_cached_tokens"]), cached_inside: true,
    output: "output_tokens", requests: "num_model_requests", each_row: false,
    start: first(["start_time"]), end: first(["end_time"]), group: "",
  };
  // What a column counts stands in its heading without the unit.
  const counts = columns.map(c => [c, withoutUnit(headOf(c)), headOf(c)]), like = (re, not) => (counts.find(c => re.test(c[1]) && !(not && not.test(c[2]))) || [""])[0];
  const isInput = /(input|prompt|context).*token|tokens?.*(in|input|prompt)\)?$/i, no = new RegExp(PRICE.source + "|" + NO_TOTAL.source, "i");
  const input = (counts.find(c => isInput.test(c[1]) && !no.test(c[2]) && (!/cach/i.test(c[2]) || FRESH.test(c[2]))) || [""])[0], written = writtenTo(columns);
  return {
    model: like(/model|\bllm\b|engine/i, /request|count|cost|price|version$/i) || like(/model.?version$/i),
    input: input ? [input] : [], written,
    cached: (counts.find(c => /cach.*(read|hit|token|input)|cached/i.test(c[2]) && !/creat|write/i.test(c[2]) && !no.test(c[2]) && !FRESH.test(c[2])) || [""])[0],
    // The API of Anthropic counts written tokens, and input_tokens leaves them
    // out there. prompt_tokens is the word of others, who count all of the input.
    cached_inside: !FRESH.test(headOf(input)) && (!written.length || /prompt/i.test(headOf(input))),
    output: like(/(output|completion|generated).*token|tokens?.*(out|output|completion)\)?$/i, new RegExp("reason|" + no.source, "i")),
    total: like(/(^|\.)(total[ _]?tokens?|tokens?[ _]total)$/i, no),
    requests: like(/^((total|monthly|num(ber[ _]of)?|n|api|llm|model|#)[ _]*)*(requests?|calls|queries|invocations)([ _](count|total)|[ _]?(\/|per|a|in the)[ _]?month)?( 20\d\d| ?\((last |past )?\d+( days?)?\))?$|request.*count|count.*request/i), each_row: false,
    // "Created by" and "Monthly requests" are no dates.
    start: like(/^(usage[ _-]?)?(date|day|month|week|start|timestamp|created|time|period|datum)(?=[^a-z]|$|time|at|ed|ing|utc)/i, /request|call|quer|user|volume|token|cost|price|count|saved|zone|by$/i), end: like(/^end/i, /user|point/i),
    group: like(/^(use[ _-]?case|application|app|project|service|team|agent)([ _](name|id))?$/i),
  };
}

/* Only these OpenTelemetry operations carry model tokens of their own. Agent
   and fetch spans repeat the tokens of the calls below them. */
const OTEL_INFERENCE = ["chat", "generate_content", "text_completion", "realtime_inference"];

/* The columns that add up to the input. */
const inputParts = map => map.cached_inside ? map.input : map.input.concat(map.written.concat(map.cached || []).filter(c => map.input.indexOf(c) < 0));

/* How a table writes its numbers. One cell such as 0,25 or 412,5 settles that it
   has decimal commas, so "1,125" in it is a little over one and not a thousand.
   With 0.25 or 412.5 the same is true of "1.125". Without such a cell the counts
   decide, because they are whole: beside 607,219 or 607219 tokens, 1.125 million
   is a little over one. Otherwise three digits after a sign are a thousand, and
   .doubt holds the first cell that this may be wrong for. plain: written by the
   page itself, without a sign between thousands. */
const COMMA = /^-?(0,\d+|\d+,(\d{1,2}|\d{4,})|\d{1,3}(\.\d{3})+(,\d+|\.\d{3}))\s*%?$/, POINT = /^-?(0\.\d+|\d+\.(\d{1,2}|\d{4,})|\d{1,3}(,\d{3})+(\.\d+|,\d{3}))\s*%?$/, WITH_COMMA = /^-?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/;
function numberReader(rows, columns, counts, plain) {
  const cell = (re, list) => { for (const r of rows) for (const c of list) if (re.test(r[c])) return r[c]; return ""; }, some = (re, list) => !!cell(re, list || columns);
  let mark = some(plain ? /\d,\d/ : COMMA) ? "," : plain || some(POINT) ? "." : "";
  if (!mark) {
    const dot = some(/^\d{1,3}\.\d{3}$/, counts), comma = some(/^\d{1,3},\d{3}$/, counts);
    mark = dot && comma ? "" : dot ? "," : comma ? "." : some(/^(\d{4,}$|\d{1,3}['’\s]\d{3})/) ? (some(/\d,\d/) ? "," : ".") : "";
  }
  const read = (text, whole) => mark === "," && WITH_COMMA.test(text) ? Number(text.replace(/\./g, "").replace(",", ".")) : mark === "." && isFinite(Number(text)) ? Number(text) : parseNumber(text, whole);
  read.doubt = mark ? "" : cell(/^\d{1,3}[.,]\d{3}$/, columns.filter(c => unitOf(c) > 1));
  return read;
}
const doubtNote = cell => "“" + cell + "” is read as " + count(parseNumber(cell, true)) + ". Check that it is not " + Number(cell.replace(",", ".")) + ".";
/* A cell with a unit of its own, such as "120k", says it all. */
const inUnit = (n, cell, times) => n === null || /[a-z]\.?$/i.test(cell) ? n : n * times;
/* Reads the counts of these columns: (row, column) becomes a number, and 0 where there is none. */
function countReader(rows, columns) {
  const times = columns.reduce((o, c) => { o[c] = unitOf(c); return o; }, Object.create(null)), read = numberReader(rows, columns, columns.filter(c => times[c] === 1));
  const amount = (r, c) => {
    const v = r[c], n = typeof v === "number" ? v * times[c] : isGiven(v) ? inUnit(read(String(v), true), v, times[c]) : 0;
    return isFinite(n) ? n || 0 : 0;
  };
  amount.doubt = read.doubt;
  return amount;
}

/* The label of a row that adds up others: "Total", "Sum (USD)" or "Total for
   November", but not the name "Total care". No model has a name of this kind. */
const TOTAL = /^((grand |sub-?)?totals?|sum|summe|gesamt(summe)?|insgesamt)\b/i, ONLY_TOTAL = new RegExp(TOTAL.source + "([^a-z(]*$|[^a-z(]*\\(| (for|of|in|per|all|usage|period|overall)\\b)", "i");

/* Rows become one line per model, and per group when a column is chosen. */
function summarise(all, map) {
  const lines = {}, skipped = { other_operations: 0, no_output: 0, totals: 0 }, parts = inputParts(map);
  const left = all.filter(r => isGiven(r[map.model]) ? !TOTAL.test(r[map.model]) : !Object.keys(r).some(k => ONLY_TOTAL.test(r[k]))), rows = left.length ? left : all, amount = countReader(rows, parts.concat(map.cached || [], map.output || [], map.requests || []));
  skipped.totals = all.length - rows.length;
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
    line.input += parts.reduce((s, c) => s + amount(r, c), 0);
    line.cached += cached;
    line.output += output;
    line.requests += map.each_row ? 1 : map.requests ? amount(r, map.requests) : 0;
  });
  const period = periodOf(rows, map.start, map.end), days = period && period.to > period.from ? (period.to - period.from) / DAY : null;
  return { lines: Object.keys(lines).map(k => lines[k]).sort((a, b) => b.output - a.output), days, period, skipped, doubt: amount.doubt };
}

function usageOf(rows) {
  const columns = columnsOf(rows), source = sourceOf(columns), mapping = mappingFor(columns, source), m = mapping, beside = source === "Table" ? m.written.concat(m.cached || []) : [];
  if (beside.length && m.input.length && !FRESH.test(m.input[0])) {
    // Cached tokens can only be a part of the input when there are fewer of
    // them. Where the file has a total, the total says what the input holds.
    const amount = countReader(rows, m.input.concat(beside, m.output || [], m.total || [])), sum = list => rows.reduce((s, r) => list.reduce((t, c) => t + amount(r, c), s), 0);
    const input = sum(m.input), cached = sum(beside), total = sum([].concat(m.total || [])), rest = total - input - sum([].concat(m.output || [])), is = x => Math.abs(rest - x) <= total / 1000;
    if (cached > input) m.cached_inside = false;
    else if (cached > 0 && total > 0 && (is(0) || is(cached))) m.cached_inside = is(0);
  }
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
const SAYS_NOTHING = /^(?=.)(\d{4,})?((preview|exp|experimental|beta|latest|ga|online|free|extended)\d*)*$/;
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
