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
  const rows = [], opens = sep === "|" ? c => c === "" : c => !c.trim();
  let row = [], cell = "", quoted = false;
  const end = () => { row.push(cell); if (!row.every(c => /^\s*(:?-+:?\s*)?$/.test(c))) rows.push(row); row = []; cell = ""; };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && opens(cell)) { quoted = true; cell = ""; }
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") end();
    else cell += ch;
  }
  end();
  return rows;
}
/* A table with the separator that fits most often in rows below their headings, or else
   in the headings. The comma comes last, because it also stands in cells. isHead knows
   headings, also below a title, and the ones with the most rows before any other headings
   are right. Where it knows none, the first long line holds them. Cells stay as they are
   written. What a number means depends on its column. .left names the rows of other
   tables, and .wide counts the rows with more cells than there are headings. */
function parseCSV(text, isHead) {
  // Jira and Confluence write their headings between double bars. No bar stands above them.
  const src = text.replace(/^\uFEFF/, "").replace(/^[^|]*(\|\|[^|\n]+){2,}\|\|(?=\s*\n)/, l => l.replace(/\|\|/g, "|")), top = src.slice(0, 2e4), given = r => r.map(c => c.trim()).filter(Boolean), key = r => given(r).map(bare).join("\n");
  // A row of the table has a number, and its last filled cell is no further than the last heading. Some programs end each row with a comma, and others leave out the empty cells there.
  const width = r => r.reduce((n, c, i) => c.trim() ? i + 1 : n, 0), fits = (r, n) => width(r) > 1 && width(r) <= n && r.some(c => parseNumber(c) !== null);
  const [sep, at] = [";", "\t", "|", ","].map(s => {
    const rows = cellsOf(top, s), heads = isHead ? rows.map((r, i) => i).filter(i => isHead(rows[i])) : [];
    const below = i => rows.slice(i + 1, heads.find(j => j > i && key(rows[j]) !== key(rows[i]))).filter(r => fits(r, rows[i].length)).length;
    const i = heads.filter(i => i < 30).sort((a, b) => below(b) - below(a) || rows[b].length - rows[a].length)[0], long = Math.max(...rows.slice(0, 30).map(width));
    if (i !== undefined) return [s, i, below(i) * (rows[i].length - 1), rows[i].length];
    const j = rows.findIndex(r => 2 * width(r) > long);
    return [s, Math.max(0, j), 0, 0, j < 0 ? 0 : width(rows[j])];
  }).sort((a, b) => b[2] - a[2] || b[3] - a[3] || b[4] - a[4] || a[1] - b[1])[0];
  const all = cellsOf(sep === "|" ? src.replace(/\*\*/g, "") : src, sep);
  // The first bar of a Markdown table separates nothing.
  if (sep === "|" && all.every(r => r.length < 2 || !r[0].trim())) all.forEach(r => { if (r.length > 1) r.shift(); });
  // A sheet of Excel has no more columns than that.
  const above = all.splice(0, at), plain = (all.shift() || []).slice(0, 16384).map(h => h.trim().slice(0, 200).replace(/^\*+|\*+$/g, "")), own = key(plain), known = new Set(plain.map(bare)), from = above.findIndex((r, i) => i < at - 1 && isHead(r)), seen = Object.create(null);
  // The line above can belong to the headings, also as the first of two lines. "Tokens (k)" over "Input" and "Output" gives them their unit, as "Tokens in thousands" does for the whole table, and "Limit (k tokens): 128" does not. A line with a number belongs to a table above.
  const last = above[at - 1], over = last && (from < 0 || !last.some(c => parseNumber(c) !== null)) ? last : [], several = given(over).length > 1, ofTokens = c => { const h = headingOf(c); return h.unit > 1 && h.says.token && !h.says.ask && !h.says.price && !/[:=]\s*[\d.,]+$/.test(c); };
  const units = new Set(above.slice(0, from < 0 ? at : from).concat([over]).flatMap(given).filter(c => unitOf(c) > 1)), title = from < 0 && above.map(given).filter(r => r.length === 1).map(r => r[0]).find(ofTokens);
  let group = "", mine = true;
  const names = plain.map((n, i) => {
    const up = (over[i] || "").trim();
    group = up || group;
    n = n || (several && up && (fieldOf(up).field || mappingFor([up], "Table").start) ? up : "");
    // The same heading twice, as in "Tokens: input, output" beside "Cost: input, output", gets the words above it or a number.
    if (n && group && several && plain.indexOf(n) !== plain.lastIndexOf(n)) n += " (" + group + ")";
    const h = headingOf(n), unit = [group, title].find(c => c && ofTokens(c));
    if (unit && h.unit === 1 && !h.says.price && (h.says.token || (!h.says.ask && (h.says.into || h.says.out || h.says.cache)))) { n += " (" + UNIT_NAMES[unitOf(unit)] + ")"; units.delete(unit); }
    seen[n] = (seen[n] || 0) + 1;
    return n && seen[n] > 1 ? n + " (" + seen[n] + ")" : n;
  });
  // Other headings begin another table. Its numbers do not belong to this one.
  const left = Array.from(units).concat(from < 0 ? [] : above.slice(from).filter(r => r !== over).map(r => [given(r)[0], r]).filter(([c, r]) => r.some(c => parseNumber(c) > 0) || (given(r).length === 1 && unitOf(c) > 1)).map(x => x[0]));
  const rows = all.filter(r => {
    const cells = given(r), head = isHead && (cells.some(c => known.has(bare(c))) || (cells.length > 1 && !cells.some(c => /\d/.test(c)))) && isHead(cells);
    if (head) mine = key(cells) === own;
    if (!mine) left.push(cells[0]);
    return mine && !head;
  });
  // A second row of headings gives the units: "(thousands)", or "thousands" beside "tokens" and "USD".
  const inner = c => c.trim().replace(/^[(\[](.*)[)\]]$/, "$1"), isUnit = c => (c !== inner(c) || !/\d/.test(c) || /^\s*[x×'’]|\ds\s*$/i.test(c)) && unitOf("Tokens (" + inner(c) + ")") > 1, second = given(rows[0] || []);
  if (second.some(isUnit) && second.every(c => c !== inner(c) || isUnit(c) || (!/\d/.test(c) && headingOf(c).sure))) rows.shift().forEach((c, i) => { if (c.trim()) names[i] += " (" + inner(c) + ")"; });
  return Object.assign(rows.map(r => {
    const o = {};
    names.forEach((n, i) => { const v = (r[i] || "").trim().replace(/^'(?=[=+\-@])/, ""); if (n || v) o[n || "Column " + (i + 1)] = v; });
    return o;
  }), { left, wide: rows.filter(r => given(r.slice(names.length)).length).length });
}
const wideNote = n => plural(n, "row") + (n === 1 ? " has" : " have") + " more cells than the table has headings, so the numbers may stand in the wrong columns.";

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
  // Of the headings that fit, a column of words goes last. One of known words goes first, then the one of all tokens, then what was measured and not expected or billed, then the shortest.
  // For the model, the cells say more than the heading: "model_api" and "model_context" name none.
  const counts = h => !rows || holds(rows, h.heading) > 0, rank = h => ((h.says.into || h.says.out) && !counts(h) ? 8000 : 0) + (h.sure ? 0 : 4000) + (h.says.token ? 0 : 2000) + (h.whole || h.says.ask ? 0 : 1000) + (/\b(est|expect|bill|context|(request|call|query)$)/.test(h.plain) ? 500 : 0) + h.words;
  const some = (rows || []).slice(0, 40), names = c => some.some(r => /[a-z]/i.test(r[c]) && matchModel(r[c]).model);
  // Without such a heading, a column that names models and no dates will do.
  const known = c => { const given = some.filter(r => isGiven(r[c])), n = given.filter(r => MODEL_BY_KEY[modelKey(String(r[c]).slice(0, 200))]).length; return n > 0 && 4 * n >= given.length && !given.some(r => anyDate(r[c])); };
  const byModel = h => (names(h.heading) ? 0 : 2e4) + (fieldOf(h.heading).field === "model" ? 0 : 1e4) + rank(h);
  const best = (fits, by) => (columns.map(headingOf).filter(h => !h.never && !h.says.part && fits(h.says, h)).map(h => [(by || rank)(h), h.heading]).sort((a, b) => a[0] - b[0])[0] || ["", ""])[1];
  const like = (re, not) => columns.filter(c => re.test(c.slice(0, 200)) && !(not && not.test(c.slice(0, 200)))), firstDate = c => { const r = rows && rows.find(r => anyDate(r[c])), d = r && anyDate(r[c]); return d ? d.to - d.at : null; };
  // "Created by" and "Monthly requests" are no dates. Beside a column of months, the one with days says more, but "Created at" may be the day of the export.
  const ends = like(/^((usage|period|billing|service|date|day|week|month)[\s_.(-]*)*(end(e|datum)?|to|until|bis)(?=[^a-z]|$|date|time|ing|ed)/i, /user|point|token|to.date/i).filter(c => !rows || firstDate(c) !== null);
  const starts = like(/^((usage|period|billing|service|calendar|iso)[ _-]?)*(date|day|month|week|start|timestamp|created|time|period|datum)(?=[^a-z]|$|date|time|at|ed|ing|utc|datum)|^(from|von)$/i, /request|call|quer|user|volume|token|cost|price|count|saved|zone|by$|billing.?date/i).filter(c => ends.indexOf(c) < 0);
  const start = (starts.length > 1 && starts.find(c => { const days = firstDate(c); return days !== null && days <= DAY && !/^created/i.test(c); })) || starts[0] || ends[0] || "";
  // "Daily tokens" and "Weekly requests" are sums in the rows of days and of weeks. In the row of a month they are rates.
  let step = null;
  const sum = h => { if (!h.says.other_period) return true; const w = /(day|daily)|week/i.exec(h.heading.slice(0, 200)); if (step === null) step = stepOf(rows || [], start, ends.length > 0); return !!w && Math.abs(step - (w[1] ? DAY : 7 * DAY)) <= HOUR; };
  // "Output" alone also counts tokens, and "Output format" does not.
  const tokens = (s, h) => (s.token || (h.sure && /\b(in|out)put\b/.test(h.plain))) && (sum(h) || firstDate(start) === null), named = (s, h, not) => /model|\bllm\b|engine/.test(h.plain) && (!s.ask || /^request model$/.test(h.plain)) && !s.token && !not.test(h.plain);
  // "Request No.", "request_ms" and "Request month" speak of a single request. "Request count" and "No. of request" count them.
  const ofOne = h => { const w = cut(h.heading), i = w.findIndex(x => /^(request|req|call|query|invocation)$/.test(x)); return i >= 0 && w.length > 1 && !/^(per|\/)$/.test(w[i + 1]) && !w.some((x, j) => /^(counts?|totals?|quantity|qty|volume|sum|usage)$/.test(x) || (j < i && /^(num|number|n|no)$/.test(x))); };
  const input = best((s, h) => s.into && !s.out && !s.ask && !(s.cache && !h.fresh) && tokens(s, h)), written = writtenTo(columns), own = headingOf(input), output = best((s, h) => s.out && !s.into && !s.ask && !s.cache && tokens(s, h));
  return {
    model: best((s, h) => named(s, h, /count|provider|version$/), byModel) || best((s, h) => named(s, h, /count/), byModel) || columns.slice(0, 400).find(known) || "",
    input: input ? [input] : [], written,
    cached: best((s, h) => s.cache && !s.write && !h.fresh && !s.out && !s.ask && (s.token || s.into || (h.sure && /cached|read|refresh/.test(h.plain))) && counts(h)),
    // The API of Anthropic counts written tokens, and input_tokens leaves them
    // out there. prompt_tokens is the word of others, who count all of the input.
    cached_inside: !own.fresh && (!written.length || own.whole || /prompt/i.test(input.slice(0, 200)) || written.every(c => headingOf(c).inside)),
    // Google counts the thoughts of a model beside its "candidates". All others count them as output.
    output, thoughts: columns.filter(c => c !== output && /thoughts|reasoning|thinking/i.test(c.slice(0, 200)) && headingOf(c).says.token && !headingOf(c).inside).slice(0, 1), thoughts_beside: /candidates/i.test(output.slice(0, 200)),
    total: best((s, h) => s.whole && (s.token || /\busage\b/.test(h.plain)) && !s.into && !s.out && !s.cache && h.sure),
    requests: best((s, h) => s.ask && (h.sure || /^count\W/i.test(h.heading)) && !ofOne(h) && !s.clock && !s.token && !s.into && !s.out && !s.cache && sum(h) && counts(h)), each_row: false,
    start, end: ends.find(c => c !== start) || "",
    group: like(/^(use[ _-]?case|application|app|project|service|team|agent)([ _](name|id))?$/i)[0] || "",
  };
}

/* The columns that count tokens or requests and are not in use, also a second "Input" and "Output". The parts of a
   total that is in use need no word, and neither do prices, averages and zeros.
   "Input tokens" beside "Total input tokens" says nothing of a part. */
function notUsed(columns, map, rows) {
  const used = inputParts(map).concat(outputParts(map), map.written, map.cached, map.requests, map.output ? map.total : []), whole = map.written.some(c => !headingOf(c).life);
  const partOf = (h, all) => all.whole && h.plain.split(" ").some(w => all.plain.split(" ").indexOf(w) < 0);
  return columns.map(headingOf).filter(h => used.indexOf(h.heading) < 0 && (h.says.token || h.says.ask || h.says.cache || /^(in|out)put$/.test(h.plain)) && !(h.never && h.sure) && !(h.fresh && !headingOf(map.input[0] || "").fresh) && !h.inside && !(h.life && whole)
    && !h.says.clock && !/\b(id|time|latency)\b/.test(h.plain) && !partOf(h, headingOf((h.says.out ? map.output : h.says.ask ? map.requests : map.input[0]) || "")) && holds(rows, h.heading) > 1).map(h => h.heading);
}
/* "Not used: A, B and 3 more." */
const leftNote = columns => ("Not used: " + columns.slice(0, 12).join(", ") + (columns.length > 12 ? " and " + (columns.length - 12) + " more" : "")).replace(/\.$/, "") + ".";

/* Only these OpenTelemetry operations carry model tokens of their own. Agent
   and fetch spans repeat the tokens of the calls below them. */
const OTEL_INFERENCE = ["chat", "generate_content", "text_completion", "realtime_inference"];

/* The columns that add up to the input. */
const inputParts = map => map.cached_inside ? map.input : map.input.concat(map.written.concat(map.cached || []).filter(c => map.input.indexOf(c) < 0));
const outputParts = map => !map.output ? [] : map.thoughts_beside ? [map.output].concat(map.thoughts) : [map.output];

/* How a table writes its numbers. One cell such as 0,25 or 412,5 settles that it
   has decimal commas, so "1,125" in it is a little over one and not a thousand.
   With 0.25 or 412.5 the same is true of "1.125". Without such a cell the counts
   decide, because they are whole: beside 607,219 tokens, 1.125 million is a little
   over one. Beside 607219 this is likely and not sure, and otherwise three digits
   after a sign are a thousand. .doubt says how the first cell is read that this may
   be wrong for. plain: written by the page itself, without a sign between
   thousands. A typed number leaves nothing to ask. No sign between thousands
   follows four digits, so 2689.409 settles it too. */
const settles = (point, comma) => new RegExp("^-?[$€£]?(0" + point + "\\d+|\\d+" + point + "(\\d{1,2}|\\d{4,})|\\d{4,}" + point + "\\d{3}|\\d{1,3}(" + comma + "\\d{3})+(" + point + "\\d+|" + comma + "\\d{3}))\\s*([%$€£]|" + UNITS + ")?$", "i");
const POINT = settles("\\.", ","), COMMA = settles(",", "\\."), WITH_COMMA = /^-?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/;
/* A cell with a unit of its own, such as "1,250 M". */
const inUnits = digits => new RegExp("^(" + digits + ")\\s*" + UNITS + "$", "i"), IN_UNITS = inUnits("[^a-z]{1,30}?"), THREE_DIGITS = "\\d{1,3}[.,]\\d{3}";
function numberReader(rows, columns, counts, plain) {
  const cell = (re, list) => { for (const r of rows) for (const c of list) if (typeof r[c] === "string" && re.test(r[c])) return r[c]; return ""; }, some = (re, list) => !!cell(re, list), all = plain ? columnsOf(rows) : columns;
  let mark = some(COMMA, all) ? "," : some(POINT, all) || (plain && (some(/^-?\d+\.\d+%?$/, all) || !some(/\d,\d/, all))) ? "." : "", sure = !!mark;
  // Counts in a unit, of their heading or of their own.
  const large = (digits, list) => cell(new RegExp("^" + digits + "$"), list.filter(c => unitOf(c) > 1)) || cell(inUnits(digits), list), open = large(THREE_DIGITS, columns);
  if (!mark) {
    const dot = some(/^\d{1,3}\.\d{3}$/, counts), comma = some(/^\d{1,3},\d{3}$/, counts), spaced = some(/^\d{1,3}['’\s]\d{3}/, all);
    sure = dot !== comma || (!dot && spaced);
    // Beside 950 in its own column, 1,100 is more than a thousand.
    mark = dot && comma ? "" : dot ? "," : comma ? "." : spaced || (some(/^\d{4,}$/, all) && !large("\\d{1,3}", columns.filter(c => large(THREE_DIGITS, [c])))) ? (some(/\d,\d/, all) ? "," : ".") : "";
  }
  const halves = cell => { const m = IN_UNITS.exec(cell); return m ? [m[1], scaleOf(m[2])] : [cell, 1]; };
  const read = (cell, whole) => {
    const [text, unit] = halves(cell), n = mark === "," && WITH_COMMA.test(text) ? Number(text.replace(/\./g, "").replace(",", ".")) : mark === "." && isFinite(Number(text)) ? Number(text) : parseNumber(text, whole);
    return n === null ? n : n * unit;
  };
  const [text, unit] = halves(open), ways = ["", "."].map(point => Number(text.replace(/[.,]/, point)) * unit).map(n => Number.isInteger(n) ? count(n) : String(n));
  if (open && read(open, true) < 1000 * unit) ways.reverse();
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

/* The label of a row that adds up others: "Total", "Sum (USD)", "November total",
   "Total for all teams" or "Summe KW 45", but not the name "Total care". */
const SUM_WORD = /(^|[^a-z])((sub|sous|grand|zwischen)?-?totals?|totaux|(zwischen|gesamt)?summe|sum|gesamt|(gesamt)?ergebnis|insgesamt|overall|average|avg|mean|durchschnitt|mittelwert)(?![a-z])/i;
const SUM_OF = new RegExp(SUM_WORD.source + "\\s+(for|of|per|all|across|over|in|to|since|as|until|both|aller?|über|für|pro|bis|von|der|des|im)(?![a-z])", "i");
const MONTH = /^(jan|feb|mar|mär|apr|may|mai|jun|jul|aug|sep|oct|okt|nov|dec|dez)/;
function isSum(cell, alone) {
  if (typeof cell !== "string" || cell.length > 60 || !SUM_WORD.test(cell)) return false;
  const words = cut(cell), end = words.findIndex(w => /[(,]/.test(w));
  return SUM_OF.test(cell) || words.slice(0, end < 0 ? words.length : end).every(w => SUM_WORD.test(w) || (!alone || A_MEAN.test(cell)) && (MONTH.test(w) || /^(grand|sub|sous|running|g[eé]n[eé]ral|period|[yqm]td|[kc]w|fy|[a-z]?\d+|\/)$/.test(w) || kindOf(w) !== "strange"));
}
/* What stands in a row that is no use of a model: the label of a sum, an example, or
   a line below the table. "" for a row that counts. null for one that may add up
   others: "Support total", "All teams", a month among days, a date that nobody can read,
   or no model or no word at all. Its numbers settle that. Where a row names its own model and
   date, a longer remark such as "monthly total" is no label, and neither is "Total" in
   a column in which every row has such a word. t holds what all rows say together. */
const PERHAPS = new RegExp(SUM_WORD.source + "|^(alle?|[σ∑ø])(?![a-z])", "i"), A_MEAN = /average|avg|mean|durchschnitt|mittel|ø/i, DIGITS = /^[\d.,\s]+%?$/;
function strayIn(r, date, t) {
  const map = t.map, day = map.start ? r[map.start] : "", model = isGiven(r[map.model]) ? String(r[map.model]) : "", keys = Object.keys(r), lost = t.dated && isGiven(day) && !date;
  const own = (model || (!map.model && t.dated)) && (date || !t.dated), label = k => !own || (!/note|remark|comment|bemerk/i.test(k) && k === keys[0]) || k === map.group || k === map.model;
  const may = keys.filter(k => String(r[k]).length < 61 && PERHAPS.test(r[k]) && !(k === map.model && matchModel(model).model) && (own && t.same.indexOf(k) >= 0 ? A_MEAN.test(r[k]) : /tot|sum|gesamt/i.test(r[k]) || !model || label(k)));
  // "November", "-" and "n/a" say little of a date, but nothing of a sum.
  if (lost && (SUM_WORD.test(day) || String(day).length > 40 || (!/\d/.test(day) && (PERHAPS.test(day) || !(model || MONTH.test(String(day).toLowerCase()) || /^\W*(n\/?a|unknown)?\W*$/i.test(day)))))) return day;
  // 1,250 is no model. 4.1 may be one, or the number of models in a sum.
  const version = /^\d\d?(\.\d\d?)?$/.test(model);
  if (model && ((DIGITS.test(model) && !version) || (SUM_WORD.test(model) && SUM_WORD.test(cut(model)[0])))) return model;
  // A row with a time of day is a single request, and its text may well begin with "Sum of".
  if (date && date.at === date.to && date.at % DAY) return "";
  const at = keys.find(k => /^example:/i.test(r[k]) && label(k)) || may.find(k => (label(k) || t.same.indexOf(k) >= 0) && (isSum(r[k], own && date) || (t.named && !model && SUM_WORD.test(r[k]))));
  return at ? r[at] : lost || version || may.length || t.pivot || (date && t.long(date)) || (t.named && !model) || ((map.start || map.model) && !isGiven(day) && !model && !keys.some(k => isGiven(r[k]) && /\p{L}/u.test(r[k]))) ? null : "";
}

/* The rows that count, and the reader of their numbers. .left names the others. */
function sift(all, map) {
  const heads = columnsOf(all), dates = all.map(r => map.start && isGiven(r[map.start]) ? anyDate(r[map.start]) : null), day = dates.reduce((least, d) => d ? Math.min(least, d.to - d.at) : least, Infinity);
  // Excel writes the labels of all levels of a pivot table into one column.
  const t = { map, dated: dates.some(Boolean), named: 2 * all.filter(r => isGiven(r[map.model])).length > all.length, same: heads.filter(c => all.every(r => PERHAPS.test(r[c]))), pivot: /^(row labels|zeilenbeschriftungen)$/i.test(heads[0]), long: d => d.to - d.at > 1.5 * day };
  const stray = all.map((r, i) => strayIn(r, dates[i], t));
  // All columns with counts say together how the table writes its numbers.
  const columns = Array.from(new Set(map.input.concat(map.output || [], map.thoughts || [], map.cached || [], map.requests || [], map.written, map.total || [])));
  if (stray.indexOf(null) >= 0) {
    const read = countReader(all.filter((r, i) => !stray[i]), columns), counts = all.map(r => columns.map(c => read(r, c))), kind = i => String(all[i][heads[0]]).replace(/\d+/g, "0").replace(/\p{L}+/gu, "a");
    let steps = 1e7, again = true;
    // Is every count of the row the sum of those above it, back to some row, or of two and more below it?
    // One is enough for a month beside its only day, and below a row with a label or without a model.
    // The parts of a month lie in it. A row with a date and a model of its own adds up rows of that model.
    const adds = (i, step) => {
      const own = columns.map((c, k) => isGiven(all[i][c]) ? counts[i][k] : Infinity), rest = own.slice(), model = all[i][map.model], d = dates[i] && (t.long(dates[i]) || DIGITS.test(model)) ? dates[i] : null;
      const whose = dates[i] && isGiven(model) && !DIGITS.test(model) && !PERHAPS.test(model), one = (d && !DIGITS.test(model)) || (step < 0 && !whose && (!isGiven(model) || Object.values(all[i]).some(v => PERHAPS.test(v))));
      for (let j = i + step, parts = 0; all[j] && steps-- > 0 && own.some(n => n > 0 && n < Infinity); j += step) {
        if (stray[j] || (whose && all[j][map.model] !== model)) continue;
        parts++;
        if (d && !(dates[j] && dates[j].at >= d.at && dates[j].to <= d.to)) return false;
        counts[j].forEach((n, k) => { rest[k] -= n; });
        if (rest.some((n, k) => n < -own[k] / 200)) return false;
        if ((parts > 1 || one || (t.pivot && kind(i) !== kind(j))) && rest.every((n, k) => n <= own[k] / 200)) return true;
      }
      return false;
    };
    // A row of words without a count is a title. A sum of sums is found after its parts, so below them the search goes down and above them up.
    const title = i => !counts[i].some(n => n > 0) && !(dates[i] && isGiven(all[i][map.model])) && Object.values(all[i]).some(v => /\p{L}/u.test(v));
    const look = (i, step) => {
      if (stray[i] !== null || !(title(i) || adds(i, step))) return;
      stray[i] = [PERHAPS, /./].map(re => Object.values(all[i]).find(v => isGiven(v) && re.test(v))).find(Boolean);
      again = true;
    };
    while (again) {
      again = false;
      if (!t.pivot) stray.forEach((s, i) => look(i, -1));
      for (let i = stray.length - 1; i >= 0; i--) look(i, 1);
    }
  }
  // Where every row looks stray, those with a number as the name of their model count, or else all.
  const counted = [s => !s, s => DIGITS.test(s)].find(f => stray.some(f)) || (() => true), rows = all.filter((r, i) => counted(stray[i]));
  return { rows, left: stray.filter(s => !counted(s)).concat(all.left || []), reader: countReader(rows, columns) };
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
  const columns = columnsOf(rows), source = sourceOf(columns), m = mappingFor(columns, source, rows), beside = source === "Table" ? m.written.concat(m.cached || []) : [];
  if (m.input.length && (beside.length || (m.total && m.output && m.thoughts.length))) {
    // Cached tokens can only be a part of the input when there are fewer of them. Where
    // the file has a total, it says what the input holds, and whether the output holds the thoughts.
    const own = sift(rows, m), sum = list => own.rows.reduce((s, r) => list.reduce((t, c) => t + own.reader(r, c), s), 0);
    const input = sum(m.input), cached = sum(beside), total = sum([].concat(m.total || [])), rest = total - input - sum([].concat(m.output || [])), thoughts = sum(m.thoughts);
    if (cached > input) m.cached_inside = false;
    const way = total > 0 && [[true, 0], [false, 0], [true, thoughts], [false, thoughts]].find(([inside, more]) => (inside ? !headingOf(m.input[0]).fresh && cached <= input : cached > 0) && Math.abs(rest - more - (inside ? 0 : cached)) <= total / 1000);
    if (way) { m.thoughts_beside = way[1] > 0; if (cached > 0) m.cached_inside = way[0]; }
  }
  return { kind: "usage", rows, columns, source, mapping: m };
}

/* ---------------------------------------------------------- model matching */
/* "openai/gpt-4o-mini-2024-07-18" and "GPT-4o mini" are the same model. */
function modelKey(name) {
  return name.toLowerCase()
    .replace(/^.*\//, "")                                    // provider prefix
    .replace(/^(us|eu|apac|global)\./, "").replace(/^(anthropic|openai|meta|mistral|amazon|google|cohere|deepseek)[.:]/, "")
    .replace(/[-@_](\d{8}|\d{4}-\d{2}-\d{2}|\d{4}|00\d)(?=$|[-:@_])/g, "")    // release stamp
    .replace(/-v\d+(:\d+)?$/, "").replace(/:.*$/, "")
    .replace(/\b(latest|instruct|it|chat|hf|turbo-instruct|fp8|fp16|awq|gptq)\b/g, "").replace(/\+/g, "plus")
    .replace(/[^a-z0-9]/g, "");
}
const MODEL_BY_KEY = MODELS.reduce((o, m) => { o[modelKey(m.model)] = m.model; return o; }, Object.create(null));

/* { model, sure }. Only an exact match after cleaning is "sure". A guess is
   offered when the rest of the name says nothing about the size. What is left
   of "gpt-5-mini" is another model, so it is no guess for GPT-5. Ollama writes
   the size behind a colon. "deepseek-r1:8b" is another model than DeepSeek-R1,
   and "deepseek-r1:latest" can have any size. */
const SAYS_NOTHING = /^(?=.)(\d{4,})?((preview|exp|experimental|beta|latest|ga|online|free|extended|a\d+b$)\d*)*$/;
function matchModel(name) {
  const text = String(name).slice(0, 200), key = modelKey(text), size = (/:([\d.]+)b\b/i.exec(text) || [])[1], sized = size && MODEL_BY_KEY[key + modelKey(size + "b")], exact = sized || MODEL_BY_KEY[key];
  if (!key || (exact && size && !sized && Math.abs(MODEL_ROW[exact].params_total - size) > 1)) return { model: "", sure: false };
  if (exact) return { model: exact, sure: !/:latest$/i.test(text) };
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
