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
/* RFC 4180. The rows of a text as lists of cells, without its blank lines and
   the lines of dashes that Markdown draws below the headings. */
function cellsOf(src, sep) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  const end = () => { row.push(cell); if (!row.every(c => /^\s*(:?-+:?\s*)?$/.test(c))) rows.push(row); row = []; cell = ""; };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") end();
    else cell += ch;
  }
  end();
  return rows;
}
/* A table with the separator that fits most often in rows as long as their headings,
   or else of its first line. The comma comes last, because it also stands in cells.
   isHead knows headings, also below a title, and the one with the most rows of
   its own length before any other headings is right. Cells stay as they are written.
   What a number means depends on its column. .left names the rows of other tables. */
function parseCSV(text, isHead) {
  const src = text.replace(/^\uFEFF/, ""), first = src.split(/\r?\n/, 1)[0], top = src.slice(0, 2e4), given = r => r.map(c => c.trim()).filter(Boolean), key = r => given(r).join("\n");
  const [sep, at] = [";", "\t", "|", ","].map(s => {
    const rows = cellsOf(top, s), heads = isHead ? rows.map((r, i) => i).filter(i => isHead(rows[i])) : [];
    const below = i => rows.slice(i + 1, heads.find(j => j > i && key(rows[j]) !== key(rows[i]))).filter(r => r.length === rows[i].length).length;
    const i = heads.filter(i => i < 8).sort((a, b) => below(b) - below(a))[0];
    return (i === undefined ? [s, 0, 0] : [s, i, below(i) * (rows[i].length - 1)]).concat(first.split(s).length);
  }).sort((a, b) => b[2] - a[2] || b[3] - a[3])[0];
  const all = cellsOf(src, sep), above = all.splice(0, at), names = (all.shift() || []).map(h => h.trim().slice(0, 200)), own = key(names);
  // Other headings begin another table. Its numbers do not belong to this one.
  const from = above.findIndex(r => isHead(r)), left = from < 0 ? [] : above.slice(from).filter(r => r.some(c => parseNumber(c) > 0)).map(r => given(r)[0]);
  let mine = true;
  const rows = all.filter(r => {
    const cells = given(r), head = isHead && cells.some(c => names.indexOf(c) >= 0) && isHead(cells);
    if (head) mine = key(cells) === own;
    if (!mine) left.push(cells[0]);
    return mine && !head;
  });
  // A second row of headings gives the units: "(thousands)".
  const inner = c => c.trim().replace(/^[(\[](.*)[)\]]$/, "$1"), isUnit = c => (c !== inner(c) || !/\d/.test(c)) && unitOf("Tokens (" + inner(c) + ")") > 1, second = given(rows[0] || []);
  if (second.some(isUnit) && second.every(c => c !== inner(c) || isUnit(c))) rows.shift().forEach((c, i) => { if (c.trim()) names[i] += " (" + inner(c) + ")"; });
  return Object.assign(rows.map(r => {
    const o = {};
    names.forEach((n, i) => { const v = (r[i] || "").trim().replace(/^'(?=[=+\-@])/, ""); if (n || v) o[n || "Column " + (i + 1)] = v; });
    return o;
  }), { left });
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

/* The columns with tokens written to the cache. A sum counts once, and not beside its parts. */
function writtenTo(columns) {
  const all = columns.map(headingOf).filter(h => h.says.cache && h.says.write && !h.fresh && !h.never && !h.says.part), sum = all.filter(h => !h.life);
  return (sum.length ? sum.slice(0, 1) : all).map(h => h.heading);
}

/* What a column holds: 2 numbers above 0, 1 nothing or zeros, 0 words alone. */
function holds(rows, c) {
  let words = false, zero = false;
  for (const r of rows) {
    if (!isGiven(r[c])) continue;
    const n = parseNumber(r[c]);
    if (n > 0) return 2;
    if (n === null) words = true; else zero = true;
  }
  return words && !zero ? 0 : 1;
}

/* A mapping names the columns that hold each quantity. cached_inside says
   whether the input already contains the tokens read from the cache and written
   to it. Where it does not, they are added to it: see inputParts(). A column of
   words, such as "cache_hit" with True and False, counts nothing. */
function mappingFor(columns, source, rows) {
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
    const p = first(["usage.uncached_input_tokens"]) && "usage.";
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
  // Of the headings that fit, one of known words goes first, then the one of a total, then the shortest.
  const rank = h => (h.sure ? 0 : 4000) + (h.says.token ? 0 : 2000) + (h.whole ? 0 : 1000) + h.words, best = fits => (columns.map(headingOf).filter(h => !h.never && !h.says.part && fits(h.says, h)).sort((a, b) => rank(a) - rank(b))[0] || { heading: "" }).heading, counts = h => !rows || holds(rows, h.heading) > 0;
  // "Output" alone also counts tokens, and "Output format" does not.
  const tokens = (s, h) => s.token || (h.sure && /\b(in|out)put\b/.test(h.plain)), named = (s, h, not) => /model|\bllm\b|engine/.test(h.plain) && !s.ask && !s.token && !not.test(h.plain);
  const input = best((s, h) => s.into && !s.out && !s.ask && !(s.cache && !h.fresh) && tokens(s, h)), written = writtenTo(columns), own = headingOf(input), like = (re, not) => columns.find(c => re.test(c.slice(0, 200)) && !(not && not.test(c.slice(0, 200)))) || "";
  return {
    model: best((s, h) => named(s, h, /count|provider|version$/)) || best((s, h) => named(s, h, /count/)),
    input: input ? [input] : [], written,
    cached: best((s, h) => s.cache && !s.write && !h.fresh && !s.out && !s.ask && (s.token || s.into || s.read || /cached/.test(h.plain)) && counts(h)),
    // The API of Anthropic counts written tokens, and input_tokens leaves them
    // out there. prompt_tokens is the word of others, who count all of the input.
    cached_inside: !own.fresh && (!written.length || own.whole || /prompt/i.test(input.slice(0, 200)) || written.every(c => headingOf(c).inside)),
    output: best((s, h) => s.out && !s.into && !s.ask && !s.cache && tokens(s, h)), thoughts: columns.filter(c => /thoughts/i.test(c.slice(0, 200)) && headingOf(c).says.token).slice(0, 1),
    total: best((s, h) => s.whole && s.token && !s.into && !s.out && !s.cache && h.sure),
    requests: best((s, h) => s.ask && h.sure && !s.token && !s.into && !s.out && !s.cache && !s.other_period && counts(h)), each_row: false,
    // "Created by" and "Monthly requests" are no dates.
    start: like(/^(usage[ _-]?)?(date|day|month|week|start|timestamp|created|time|period|datum)(?=[^a-z]|$|time|at|ed|ing|utc)/i, /request|call|quer|user|volume|token|cost|price|count|saved|zone|by$/i), end: like(/^end/i, /user|point/i),
    group: like(/^(use[ _-]?case|application|app|project|service|team|agent)([ _](name|id))?$/i),
  };
}

/* The columns that count tokens or requests and are not in use. The parts of a
   total that is in use need no word, and neither do prices, averages and zeros. */
function notUsed(columns, map, rows) {
  const used = inputParts(map).concat(outputParts(map), map.written, map.cached, map.requests, map.total), whole = map.written.some(c => !headingOf(c).life);
  return columns.map(headingOf).filter(h => used.indexOf(h.heading) < 0 && (h.says.token || h.says.ask || h.says.cache) && !(h.never && h.sure) && !h.fresh && !h.inside && !(h.life && whole)
    && !/\b(id|time|latency)\b/.test(h.plain) && !headingOf((h.says.out ? map.output : h.says.ask ? map.requests : map.input[0]) || "").whole && holds(rows, h.heading) > 1).map(h => h.heading);
}
/* "Not used: A, B and 3 more." */
const leftNote = columns => "Not used: " + columns.slice(0, 12).join(", ") + (columns.length > 12 ? " and " + (columns.length - 12) + " more" : "") + ".";

/* Only these OpenTelemetry operations carry model tokens of their own. Agent
   and fetch spans repeat the tokens of the calls below them. */
const OTEL_INFERENCE = ["chat", "generate_content", "text_completion", "realtime_inference"];

/* The columns that add up to the input. */
const inputParts = map => map.cached_inside ? map.input : map.input.concat(map.written.concat(map.cached || []).filter(c => map.input.indexOf(c) < 0));
/* Google counts the thoughts of a model beside its "candidates". All others count them as output. */
const outputParts = map => !map.output ? [] : /candidates/i.test(map.output.slice(0, 200)) ? [map.output].concat(map.thoughts || []) : [map.output];

/* How a table writes its numbers. One cell such as 0,25 or 412,5 settles that it
   has decimal commas, so "1,125" in it is a little over one and not a thousand.
   With 0.25 or 412.5 the same is true of "1.125". Without such a cell the counts
   decide, because they are whole: beside 607,219 tokens, 1.125 million is a little
   over one. Beside 607219 this is likely and not sure, and otherwise three digits
   after a sign are a thousand. .doubt says how the first cell is read that this may
   be wrong for. plain: written by the page itself, without a sign between
   thousands. A typed number leaves nothing to ask. No sign between thousands
   follows four digits, so 2689.409 settles it too. */
const COMMA = /^-?(0,\d+|\d+,(\d{1,2}|\d{4,})|\d{4,},\d{3}|\d{1,3}(\.\d{3})+(,\d+|\.\d{3}))\s*%?$/, POINT = /^-?(0\.\d+|\d+\.(\d{1,2}|\d{4,})|\d{4,}\.\d{3}|\d{1,3}(,\d{3})+(\.\d+|,\d{3}))\s*%?$/, WITH_COMMA = /^-?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/;
function numberReader(rows, columns, counts, plain) {
  const cell = (re, list) => { for (const r of rows) for (const c of list) if (typeof r[c] === "string" && re.test(r[c])) return r[c]; return ""; }, some = (re, list) => !!cell(re, list), all = plain ? columnsOf(rows) : columns;
  let mark = some(COMMA, all) ? "," : some(POINT, all) || (plain && (some(/^-?\d+\.\d+%?$/, all) || !some(/\d,\d/, all))) ? "." : "", sure = !!mark;
  const large = columns.filter(c => unitOf(c) > 1 && some(/^\d{1,3}[.,]\d{3}$/, [c])), open = cell(/^\d{1,3}[.,]\d{3}$/, large);
  if (!mark) {
    const dot = some(/^\d{1,3}\.\d{3}$/, counts), comma = some(/^\d{1,3},\d{3}$/, counts), spaced = some(/^\d{1,3}['’\s]\d{3}/, all);
    sure = dot !== comma || (!dot && spaced);
    // Beside 950 in its own column, 1,100 is more than a thousand.
    mark = dot && comma ? "" : dot ? "," : comma ? "." : spaced || (some(/^\d{4,}$/, all) && !some(/^\d{1,3}$/, large)) ? (some(/\d,\d/, all) ? "," : ".") : "";
  }
  const read = (text, whole) => mark === "," && WITH_COMMA.test(text) ? Number(text.replace(/\./g, "").replace(",", ".")) : mark === "." && isFinite(Number(text)) ? Number(text) : parseNumber(text, whole);
  const ways = [count(Number(open.replace(/[.,]/, ""))), String(Number(open.replace(",", ".")))];
  if (open && read(open, true) < 1000) ways.reverse();
  read.doubt = open && !sure ? "“" + open + "” is read as " + ways[0] + ". Check that it is not " + ways[1] + "." : "";
  return read;
}
/* Cells that hold something else than a number are named, and count as 0. A dash is an empty cell. */
const lostNote = cells => cells.length > 0 && plural(cells.length, "cell") + (cells.length === 1 ? " cannot be read as a number and counts" : " cannot be read as numbers and count") + " as 0: " + quoted(cells) + ".";
const rowsNote = rows => plural(rows.length, "row") + " left out: " + quoted(rows) + ".";
const quoted = texts => { const some = Array.from(new Set(texts.map(x => "“" + String(x).trim().slice(0, 40) + "”"))); return some.slice(0, 3).join(", ") + (some.length > 3 ? " and others" : ""); };
/* A cell with a unit of its own, such as "120k", says it all. */
const inUnit = (n, cell, times) => n === null || /[a-z]\.?$/i.test(cell) ? n : n * times;
/* Reads the counts of these columns: (row, column) becomes a number, and 0 where
   there is none. .lost holds the cells that say something else. */
function countReader(rows, columns) {
  const times = columns.reduce((o, c) => { o[c] = unitOf(c); return o; }, Object.create(null)), read = numberReader(rows, columns, columns.filter(c => times[c] === 1)), lost = [];
  const amount = (r, c) => {
    const v = r[c], n = typeof v === "number" ? v * times[c] : !isGiven(v) || /^\s*[-–—]+\s*$/.test(v) ? 0 : inUnit(read(String(v), true), v, times[c]);
    if (n === null) lost.push(v);
    return isFinite(n) ? n || 0 : 0;
  };
  return Object.assign(amount, { doubt: read.doubt, lost });
}

/* The label of a row that adds up others: "Total", "Sum (USD)", "November total"
   or "Total for November", but not the name "Total care". */
const SUM_WORD = /(^|[^a-z])((sub|sous|grand|zwischen)?-?totals?|totaux|(zwischen|gesamt)?summe|sum|gesamt(ergebnis)?|insgesamt|overall|average|avg|mean|durchschnitt|mittelwert)(?![a-z])/i;
const MONTH = /^(jan|feb|mar|mär|apr|may|mai|jun|jul|aug|sep|oct|okt|nov|dec|dez)/;
function isSum(cell) {
  if (typeof cell !== "string" || cell.length > 60 || !SUM_WORD.test(cell)) return false;
  const words = cut(cell), end = words.findIndex(w => /[(,]/.test(w));
  return words.slice(0, end < 0 ? words.length : end).every(w => SUM_WORD.test(w) || MONTH.test(w) || /^(grand|sub|sous|running|général)$/.test(w) || kindOf(w) !== "strange");
}
/* What stands in a row that is no use of a model: the label of a sum, an example,
   or a line below the table. "Average" may also be an answer in some column. */
function strayIn(r, map, dated) {
  const day = map.start ? r[map.start] : "", model = r[map.model], keys = Object.keys(r);
  if (dated && isGiven(day) && (!/\d/.test(day) || (day.length > 40 && !anyDate(day)))) return day;
  if (isGiven(model) && (/^[\d.,\s]+%?$/.test(model) || (SUM_WORD.test(model) && SUM_WORD.test(cut(String(model))[0])))) return model;
  const at = keys.find(k => /^example:/i.test(r[k]) || (isSum(r[k]) && (/tot|sum|gesamt/i.test(r[k]) || !isGiven(model) || k === keys[0] || k === map.group))), moment = at && anyDate(day);
  // A row with a time of day is a single request, and its text may well begin with "Sum of".
  return at && !(moment && moment.at === moment.to && moment.at % DAY) ? r[at] : "";
}

/* The rows that count, and the reader of their numbers. .left names the others. */
function sift(all, map) {
  const dated = !!map.start && all.some(r => anyDate(r[map.start])), stray = all.map(r => strayIn(r, map, dated)), some = all.filter((r, i) => !stray[i]), rows = some.length ? some : all;
  // All columns with counts say together how the table writes its numbers.
  const columns = Array.from(new Set(map.input.concat(outputParts(map), map.cached || [], map.requests || [], map.written, map.total || [])));
  return { rows, left: (some.length ? stray.filter(Boolean) : []).concat(all.left || []), reader: countReader(rows, columns) };
}

/* Rows become one line per model, and per group when a column is chosen. */
function summarise(all, map) {
  const { rows, left, reader } = sift(all, map), lines = {}, skipped = { other_operations: 0, no_output: 0, rows: left }, parts = inputParts(map), outs = outputParts(map), used = Array.from(new Set(parts.concat(map.cached || [], outs, map.requests || [])));
  rows.forEach(r => {
    if (Object.keys(r).every(k => k === map.start || k === map.end)) return;
    const op = r["gen_ai.operation.name"];
    if (op !== undefined && OTEL_INFERENCE.indexOf(op) < 0) { skipped.other_operations++; return; }
    // Each cell is read once, so that none is named twice.
    const counts = new Map(used.map(c => [c, reader(r, c)])), amount = (r, c) => counts.get(c), output = outs.reduce((s, c) => s + amount(r, c), 0);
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
  return { lines: Object.keys(lines).map(k => lines[k]).sort((a, b) => b.output - a.output), days, period, skipped, doubt: reader.doubt, lost: reader.lost };
}

function usageOf(rows) {
  const columns = columnsOf(rows), source = sourceOf(columns), mapping = mappingFor(columns, source, rows), m = mapping, beside = source === "Table" ? m.written.concat(m.cached || []) : [];
  if (beside.length && m.input.length && !headingOf(m.input[0]).fresh) {
    // Cached tokens can only be a part of the input when there are fewer of
    // them. Where the file has a total, the total says what the input holds.
    const own = sift(rows, m), sum = list => own.rows.reduce((s, r) => list.reduce((t, c) => t + own.reader(r, c), s), 0);
    const input = sum(m.input), cached = sum(beside), total = sum([].concat(m.total || [])), rest = total - input - sum(outputParts(m)), is = x => Math.abs(rest - x) <= total / 1000;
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
