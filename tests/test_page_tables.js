/* Random usage tables and lists of use cases, written in the many ways in which
   programs and people write them. What went in has to come out.

       node tests/test_page_tables.js [tables of each kind] [first seed]

   A failure names its seed, and the same seed gives the same table. */
"use strict";
const { page, test, finish } = require("./page_test.js");

const MANY = Number(process.argv[2]) || 1500, FIRST = Number(process.argv[3]) || 1, DAY = 864e5, MONTH = 365.25 / 12;
/* Mulberry32: a small generator with a good spread. */
function random(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* --------------------------------------------------------------- writing */
// [decimal sign, sign between the thousands]
const STYLES = [[".", ""], [".", ","], [",", "."], [",", ""], [",", "\u202f"], [",", "\u00a0"], [".", "'"], [".", "’"]];
const write = (n, digits, [point, sign]) => { const [whole, rest] = n.toFixed(digits).split("."); return whole.replace(/\B(?=(\d{3})+$)/g, sign) + (rest ? point + rest : ""); };
const UNITS = { 1000: [" (thousands)", " (k)", " (in thousands)", ", thousands", " in thousands", " (Tsd.)", " in Tsd.", " (000s)", " ('000)", " [k]", " (000)", " (x 1,000)", " (×1000)", " (1,000s)", " (in thousands, rounded)", " (approx. thousands)", "/1000", "_k", "_thousands"],
  1000000: [" (millions)", " (M)", " in millions", ", millions", " (Mio.)", " in Mio.", " (mn)", " (1,000,000)", " (x 1000000)", " (in millions, rounded)", "_m", "_millions"] };
const OF_TOKENS = { 1000: [" (in k tokens)", " (in thousands of tokens)", " (1,000 tokens)"], 1000000: [" (in million tokens)", " (MTok)"] };
/* "Tokens in (k)", but "tokens_in_k": a unit that begins with a line needs a heading with lines. */
const inUnits = (head, unit) => unit[0] !== "_" ? head + unit : /[(,/]/.test(head) ? head + " (" + unit.slice(1) + ")" : head.toLowerCase().replace(/ /g, "_") + unit;
const two = n => String(n).padStart(2, "0"), MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DATES = [d => d.toISOString().slice(0, 10), d => d.toISOString(), d => two(d.getUTCDate()) + "." + two(d.getUTCMonth() + 1) + "." + d.getUTCFullYear(), d => MONTHS[d.getUTCMonth()] + " " + d.getUTCDate() + ", " + d.getUTCFullYear(), d => d.getUTCDate() + " " + MONTHS[d.getUTCMonth()] + " " + d.getUTCFullYear()];
/* The names of today's models in the forms that a table may hold and the page is sure of. */
const NAMES = page.MODELS.slice(0, 40).flatMap(m => [m.model, m.model.toLowerCase(), m.model.toLowerCase().replace(/ /g, "-")].map(text => [text, m.model])).filter(([text, model]) => { const m = page.matchModel(text); return m.sure && m.model === model; });

/* The text of a table. Cells that hold the separator, a quotation mark or a
   line break need quotation marks, and any other cell may have them. A few
   tables are written in Markdown, where two asterisks make a word bold. One
   asterisk marks a field that must be filled in. Some programs write one
   separator more in each row, and others none behind the last filled cell. */
function table(r, rows, title) {
  if (r() < 0.05) { const bold = r() < 0.3 ? "**" : ""; return rows.slice(0, 1).map(x => x.map(c => c && bold + c + bold)).concat([rows[0].map(() => r() < 0.5 ? "---" : "--:")], rows.slice(1)).map(x => "| " + x.join(" | ") + " |").join("\n") + "\n"; }
  if (r() < 0.04) rows = [rows[0].map(c => c && c + "*")].concat(rows.slice(1));
  const edge = r(), last = x => x.reduce((n, c, i) => c ? i + 1 : n, 1); if (edge < 0.08) rows = rows.map((x, i) => i ? x.concat("") : x); else if (edge < 0.16) rows = rows.map((x, i) => i ? x.slice(0, last(x)) : x);
  const pick = a => a[Math.floor(r() * a.length)], sep = pick([",", ",", ";", "\t", "|"]), end = pick(["\n", "\n", "\r\n"]);
  const cell = s => s.indexOf(sep) >= 0 || /["\n]/.test(s) || r() < 0.05 ? '"' + s.replace(/"/g, '""') + '"' : s;
  const above = r() < 0.12 ? [[title].concat(r() < 0.5 ? rows[0].slice(1).map(() => "") : [])].concat(r() < 0.5 ? [[""]] : []) : [];
  return (r() < 0.1 ? "\uFEFF" : "") + above.concat(rows).map(x => x.map(cell).join(sep)).join(end) + (r() < 0.8 ? end : "");
}

/* ----------------------------------------------------------- usage tables */
const HEADS = {
  model: ["Model", "model", "Model name", "model_name", "LLM", "Model ID", "Engine"],
  input: ["Input tokens", "input_tokens", "Prompt tokens", "prompt_tokens", "Tokens in", "tokens_in", "Tokens (input)", "Total input tokens", "Context tokens", "InputTokens"],
  output: ["Output tokens", "output_tokens", "Completion tokens", "completion_tokens", "Tokens out", "tokens_out", "Tokens (output)", "Total output tokens", "Generated tokens", "OutputTokens"],
  cached: ["Cached input tokens", "cached_tokens", "Cached tokens", "cache_read_tokens", "Cache read tokens"],
  requests: ["Requests", "requests", "Number of requests", "num_requests", "Total requests", "Request count", "Calls", "API calls", "Invocations", "Queries", "API requests"],
  date: ["Date", "date", "Day", "Usage date", "usage_date", "Datum", "Timestamp"], group: ["Project", "project", "Team", "Application", "Service", "project_name", "App"],
};
// The input can also leave out what the cache gave, and what was written to it.
const FRESH = ["Uncached input tokens", "uncached_input_tokens", "Input tokens (excl. cache)", "Input tokens (w/o cache)", "input_tokens_no_cache", "Fresh input tokens", "Base input tokens", "Input tokens (cached tokens not included)"], WRITTEN = ["Cache write tokens", "cache_creation_input_tokens", "Cache creation tokens", "cacheWriteTokens"];
// Parts of the counts, or counts beside them. The page does not use them and says so.
const BESIDE = ["Reasoning tokens", "reasoning_output_tokens", "Audio input tokens", "Failed requests"];
// Columns that say nothing about the numbers, and must not be taken for them.
const OTHERS = ["Cost", "Cost (USD)", "cost_usd", "Input cost", "Output cost", "Input token cost", "Output tokens ($)", "usd_per_1m_input_tokens", "Avg output tokens per request", "max_input_tokens", "Cache hit rate", "User", "API key", "Notes", "Provider", "Currency", "Output tokens per request", "Output tokens/s", "p95 output tokens", "Requests per user", "Input tokens, max"];
const PARTS = ["input", "output", "cached", "requests"];

function usageTable(r) {
  const pick = a => a[Math.floor(r() * a.length)], chance = p => r() < p, style = pick(STYLES), day = pick(DATES), days = 2 + Math.floor(r() * 29), from = Date.UTC(2026, Math.floor(r() * 11), 1 + Math.floor(r() * 20));
  const has = { model: true, input: true, output: true, cached: chance(0.35), requests: chance(0.85), date: chance(0.75), group: chance(0.25) }, unit = {}, digits = {}, head = {}, truth = {};
  Object.keys(HEADS).forEach(k => {
    unit[k] = PARTS.indexOf(k) >= 0 && chance(0.25) ? pick(k === "requests" ? [1000] : [1000, 1000000]) : 1; digits[k] = unit[k] === 1 ? 0 : pick([1, 2, 3, 3]);
    head[k] = pick(HEADS[k]);
  });
  if (has.cached && chance(0.3)) { has.fresh = true; head.input = pick(FRESH); if (chance(0.5)) { has.written = true; head.written = pick(WRITTEN); } }
  // The units stand in the headings, all of them in a row of their own below, or in every cell.
  const below = chance(0.1), inCells = !below && chance(0.12), second = {}, cellUnit = {}, show = (k, n) => write(n / unit[k], digits[k], style) + (cellUnit[k] || "");
  PARTS.forEach(k => { if (!has[k] || unit[k] === 1) return; const word = unit[k] === 1000 ? ["thousands", "k"] : ["millions", "M"]; if (inCells) cellUnit[k] = pick(["", " "]) + pick(word.concat(unit[k] === 1000 ? "Tsd." : "Mio.")); else if (below) second[k] = "(" + pick(word) + ")"; else head[k] = inUnits(head[k], pick(k === "requests" || has.fresh || chance(0.7) ? UNITS[unit[k]] : OF_TOKENS[unit[k]])); });
  // Or the line above has the unit once for all columns of tokens.
  const over = {}, tokens = ["input", "output", "cached"].filter(k => has[k]); if (!has.fresh && chance(0.06)) { const [n, words] = pick([[1000, ["Tokens (k)", "Tokens (thousands)", "Tokens in thousands"]], [1e6, ["Tokens (M)", "Tokens in millions"]]]), word = pick(words);
    tokens.forEach(k => { unit[k] = n; digits[k] = 3; cellUnit[k] = second[k] = ""; over[k] = word; head[k] = { input: "Input", output: "Output", cached: "Cached" }[k]; }); }
  let shownInput = 0;
  const rows = [], all = { input: 0, output: 0, cached: 0, requests: 0 }, sums = { input: 0, output: 0, cached: 0, requests: 0 }, groups = has.group ? ["Alpha", "Beta"].slice(0, 1 + Math.floor(r() * 2)) : [""], models = [0, 1, 2].slice(0, 1 + Math.floor(r() * 3)).map(() => pick(NAMES)[0]).filter((m, i, all) => all.indexOf(m) === i);
  for (let d = 0; d < (has.date ? days : 1); d++) models.forEach(model => groups.forEach(group => {
    const requests = Math.max(1, Math.round(Math.exp(r() * 9))), input = Math.round(requests * (200 + r() * 5000)), output = Math.max(1, Math.round(requests * (50 + r() * 900))), n = { requests, input, output, cached: Math.round(input * r() * 0.9) }, written = has.written ? Math.round((input - n.cached) * r()) : 0, cells = { model, group, date: day(new Date(from + d * DAY)), written: write(written, 0, style) };
    if (has.fresh) n.input -= n.cached + written;
    // The page can only know the number that the cell shows.
    PARTS.forEach(k => { const shown = Number((n[k] / unit[k]).toFixed(digits[k])); if (k === "output" && !(shown > 0)) { cells.none = true; } n[k] = shown * unit[k]; all[k] += n[k]; cells[k] = show(k, n[k]); });
    if (cells.none) return rows.push(cells);
    if (has.fresh) { shownInput += n.input; n.input += n.cached + written; }
    const t = truth[model + "|" + group] || (truth[model + "|" + group] = { input: 0, output: 0, cached: 0, requests: 0 }); PARTS.forEach(k => { t[k] += n[k]; sums[k] += n[k]; }); rows.push(cells);
  }));
  const beside = BESIDE.filter(() => chance(0.05) && !over.input), more = OTHERS.filter(() => chance(0.06)).concat(beside); let columns = Object.keys(HEADS).concat("written").filter(k => has[k]).concat(more);
  if (chance(0.6)) columns = columns.map(c => [r(), c]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  // A remark beside a model may sound like the label of a sum. A row without output counts nothing, whatever stands beside it.
  const remark = () => pick(["x", "x", "", "monthly total", "until 15 November", "total from API", "see mail"]);
  const lines = rows.map(c => columns.map(k => k in c ? c[k] : k === "Notes" ? (c.none ? "x" : remark()) : beside.indexOf(k) >= 0 ? write(1 + Math.floor(r() * 900), 0, style) : /cost|\$|usd_/i.test(k) ? write(r() * 9, 2, style) : /tokens|rate|per/i.test(k) ? write(0.25 + Math.floor(r() * 90), 2, style) : "x"));
  // The words of some labels do not say that they are a sum. Its numbers do.
  const place = has.date ? "date" : "group", total = chance(0.15) && has[place]; if (total) lines.push(columns.map(k => k === place ? pick(has.date ? ["Total", "Grand total", "Summe", "Total:"] : has.model || unit.output === 1 ? ["EMEA total", "Total EMEA", "Total for all teams"] : ["Total for all teams"]) : k in sums ? show(k, k === "input" && has.fresh ? shownInput : sums[k]) : ""));
  // A row for the month, above or below its days. Only its numbers say that it is a sum.
  const last = new Date(from + (days - 1) * DAY), inMonth = has.date && last.getUTCMonth() === new Date(from).getUTCMonth() && !total && chance(0.15); if (inMonth) lines.splice(chance(0.5) ? 0 : lines.length, 0, columns.map(k => k === "date" ? pick([MONTHS[last.getUTCMonth()] + " " + last.getUTCFullYear(), last.toISOString().slice(0, 7)]) : k in all ? show(k, all[k]) : ""));
  // The same two headings once more, for another team or another year.
  const twice = chance(0.05) && !over.input; if (twice) { columns = columns.concat("input", "output"); lines.forEach(x => x.push(write(7, 0, style), write(9, 0, style))); }
  // A second table in the same file, such as a sum per month and model, counts nothing.
  const other = has.date && !below && !tokens.some(k => over[k]) && chance(0.12) ? pick(["above", "below"]) : "", fields = ["date", "model", "requests", "input", "output"].filter(k => has[k]), named2 = other === "below" && chance(0.5) ? [["Totals per month"]] : [];
  const sum = [fields.map(k => k === "date" ? "Month" : head[k])].concat(models.map(m => fields.map(k => k === "date" ? "2026-11" : k === "model" ? m : show(k, sums[k])))), main = (tokens.some(k => over[k]) ? [columns.map(k => over[k] || "")] : []).concat([columns.map(k => head[k] || k)], Object.values(second).some(Boolean) ? [columns.map(k => second[k] || "")] : [], lines);
  const text = table(r, other === "above" ? sum.concat([[""]], main) : other ? main.concat([[""]], named2, sum) : main, "Usage report November 2026"), again = ["input", "output"].map(k => head[k] + " (2)" + (second[k] ? " " + second[k] : "")); Object.keys(second).filter(k => second[k]).forEach(k => { head[k] += " " + second[k]; }); Object.keys(over).forEach(k => { head[k] += " (" + page.UNIT_NAMES[unit[k]] + ")"; });
  // A part of a total needs no word of its own.
  const named = beside.filter(b => !/total/i.test(b === "Failed requests" ? (has.requests ? head.requests : "") : /output/.test(b) ? head.output : head.input));
  if (twice) named.push(...again);
  return { text, truth, sums, has, head, left: (total || inMonth ? 1 : 0) + (other === "above" ? sums.output && models.length : other ? named2.length + sum.length : 0), named, days: has.date ? days : null };
}

test("What went into a usage table comes out of it", t => {
  let read = 0, doubts = 0, rounded = 0;
  for (let i = 0; i < MANY; i++) {
    const seed = FIRST * 1e6 + i, made = usageTable(random(seed)), of = " (seed " + seed + ")\n" + made.text.split(/\r?\n/).slice(0, 5).join("\n");
    const f = page.readUsage(made.text), usage = f.kind === "usage" ? f : page.usageOf(f.rows), map = Object.assign({}, usage.mapping, { group: made.has.group ? made.head.group : "" });
    if (f.kind !== "usage") t.ok(f.either, "a table that is read as a list can be read as usage", of);
    t.same([map.model, map.input, map.output, map.cached, map.requests, map.start], [made.head.model, [made.head.input], made.head.output].concat(["cached", "requests", "date"].map(k => made.has[k] ? made.head[k] : "")), "the columns" + of);
    t.same([page.notUsed(usage.columns, map, usage.rows).sort(), page.inputParts(map).concat(map.output, map.cached, map.requests).filter(c => c && !page.headingOf(c).sure)], [made.named.sort(), []], "what is named" + of);
    const s = page.summarise(usage.rows, map), got = Object.fromEntries(s.lines.map(l => [l.model + "|" + l.group, l]));
    // Where nothing in the table says what "1.250" means, the page asks to check it.
    if (s.doubt) { doubts++; continue; }
    // Rounded to 0.1 million, the cached tokens can be more than the input, and then stand beside it.
    if (!made.has.fresh && made.sums.cached > made.sums.input) { rounded++; continue; }
    read++;
    t.same([Object.keys(got).sort(), s.skipped.rows.length], [Object.keys(made.truth).sort(), made.left], "the lines" + of);
    if (made.days) t.near(s.days, made.days, "the days" + of);
    Object.keys(made.truth).forEach(k => PARTS.forEach(p => { if (made.has[p] !== false && got[k] && made.truth[k][p]) t.near(got[k][p], made.truth[k][p], p + of, 1e-9); }));
  }
  t.ok(read > MANY * 0.95, "nearly every table can be read without a doubt", read + " read, " + doubts + " in doubt, " + rounded + " rounded");
});

/* A program in Berlin that writes its times in UTC begins the days of November at 23:00 and those of October at 22:00. */
test("Days, weeks and months begin at midnight in any time zone", t => {
  const zones = ["Europe/Berlin", "Europe/London", "America/New_York", "America/Los_Angeles", "Asia/Kolkata", "Asia/Tokyo", "Australia/Sydney", "Pacific/Auckland", "Pacific/Honolulu", "Asia/Kathmandu"], n = Math.min(MANY, 1500);
  zones.forEach((zone, z) => {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
    const there = at => { const o = {}; parts.formatToParts(new Date(at)).forEach(x => { o[x.type] = +x.value; }); return Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute); };
    const midnight = day => { let at = day; for (let i = 0; i < 3; i++) at += day - there(at); return new Date(at).toISOString(); };
    for (let i = 0; i < n / 30; i++) {
      const r = random(FIRST * 1e6 + z * 1000 + i), kind = ["day", "week", "month"][i % 3], many = 3 + Math.floor(r() * (kind === "day" ? 60 : 9)), month = Math.floor(r() * 12), first = Date.UTC(2026, month, kind === "month" ? 1 : 1 + Math.floor(r() * 28));
      const begin = k => kind === "month" ? Date.UTC(2026, month + k, 1) : first + k * (kind === "week" ? 7 : 1) * DAY, rows = Array.from({ length: many }, (x, k) => k), end = i % 2 && kind !== "week";
      const p = page.periodOf(rows.map(k => ({ start: midnight(begin(k)), end: end ? midnight(begin(k + 1)) : "" })), "start", end ? "end" : "");
      t.same([(p.to - p.from) / DAY, page.periodWords(p)], [(begin(many) - first) / DAY, page.periodWords({ from: first, to: begin(many) })], many + " rows, one per " + kind + ", from " + midnight(first) + " in " + zone + (end ? ", with their ends" : ""));
    }
  });
});

/* ------------------------------------------------------ lists of use cases */
const PERIODS = [["Requests per month", 1], ["requests_per_month", 1], ["Monthly requests", 1], ["Requests", 1], ["Requests (per month)", 1], ["Expected requests per month", 1], ["Requests per month (5,000 users)", 1], ["Requests per month (est.)", 1], ["Requests per month, average of 2026", 1], ["Requests per day", MONTH], ["Daily requests", MONTH], ["Requests/day", MONTH],
  ["Weekly requests", MONTH / 7], ["Requests per week", MONTH / 7], ["Requests per year", 1 / 12], ["Annual requests", 1 / 12], ["Requests (last 30 days)", MONTH / 30], ["Requests in the last 90 days", MONTH / 90], ["requests_last_30_days", MONTH / 30], ["requests_last_7_days", MONTH / 7], ["requests_per_day", MONTH]];
const LIST = { name: ["Use case", "AI use case", "Name", "Scenario", "Application", "Title", ""], model: ["Model", "Model name", "AI model", "LLM", "Model used"], input: ["Tokens in", "Input tokens", "Prompt tokens", "Tokens (input)", "Average input tokens", "Input tokens per request", "tokens_in", "Input tokens (per request)"],
  output: ["Tokens out", "Output tokens", "Completion tokens", "Tokens (output)", "Average output tokens", "Output tokens per request", "tokens_out", "Typical output tokens"], share: ["Cached share", "Cached share (%)", "Cached %", "Cached input (%)", "Cache hit rate"], users: ["Users", "Users per month", "Monthly active users"], owner: ["Owner", "Responsible"] };
const NOTES = ["Notes", "Status", "ID", "Budget (EUR)", "evidence", "inputs"];

function listTable(r) {
  const pick = a => a[Math.floor(r() * a.length)], chance = p => r() < p, style = pick(STYLES), [period, by] = pick(PERIODS), percent = pick(["sign", "number", "share"]), head = {}, unit = { requests: chance(0.2) ? 1000 : 1, tokens: chance(0.2) ? 1000 : 1 };
  Object.keys(LIST).forEach(k => { head[k] = pick(LIST[k]); if (unit.tokens > 1 && /put/.test(k)) head[k] = inUnits(head[k], pick(UNITS[1000])); }); head.requests = unit.requests > 1 ? inUnits(period, pick(UNITS[1000])) : period;
  const digits = { requests: unit.requests > 1 ? pick([1, 2, 3]) : 0, tokens: unit.tokens > 1 ? pick([1, 2, 3]) : 0 }, seen = (n, k) => Number((n / unit[k]).toFixed(digits[k]));
  const uses = Array.from({ length: 1 + Math.floor(r() * 6) }, (_, i) => {
    const [text, model] = pick(NAMES), input = seen(50 + r() * 9000, "tokens"), output = Math.max(seen(40 + r() * 4000, "tokens"), digits.tokens ? 0.1 : 1), requests = Math.max(seen(Math.exp(r() * 13), "requests"), digits.requests ? 0.1 : 1), share = Math.round((percent === "number" ? 0.02 : 0) * 100 + r() * 90) / 100, users = 1 + Math.floor(r() * 20000);
    return { name: pick(["Support bot", "Code help", "Report writer", "Meeting notes, short", "Übersetzung"]) + " " + (i + 1), model, input: input * unit.tokens, output: output * unit.tokens, requests: requests * unit.requests * by, share, users, owner: "Ada",
      cells: { model: text, input: write(input, digits.tokens, style), output: write(output, digits.tokens, style), requests: write(requests, digits.requests, style), share: percent === "sign" ? write(share * 100, 0, style) + "%" : write(percent === "number" ? share * 100 : share, percent === "number" ? 0 : 2, style), users: write(users, 0, style), owner: "Ada" } };
  });
  const has = { share: chance(0.4), users: chance(0.4), owner: chance(0.3) }; let columns = ["name", "model", "input", "output", "requests"].concat(Object.keys(has).filter(k => has[k]));
  const more = NOTES.filter(() => chance(0.12)); columns = columns.concat(more); if (chance(0.4)) columns = [columns[0]].concat(columns.slice(1).map(c => [r(), c]).sort((a, b) => a[0] - b[0]).map(x => x[1]));
  if (chance(0.1)) { columns.unshift("number"); head.number = pick(["#", "", "No."]); }
  const rows = uses.map((u, i) => columns.map(k => k === "number" ? String(i + 1) : k === "name" ? u.name : more.indexOf(k) >= 0 ? "x" : u.cells[k])), total = chance(0.1), other = chance(0.08); if (total) rows.push(columns.map((k, i) => i ? (k === "users" ? "99" : "") : "Total"));
  if (other) rows.push([""], ["Month", head.model, head.output], ["2026-11", uses[0].cells.model, write(90000 + r() * 9e6, 0, style)]);
  return { text: table(r, [columns.map(k => k in head ? head[k] : k)].concat(rows), "AI use cases 2026"), uses, has, more, total, other };
}

test("What went into a list of use cases comes out of it", t => {
  let read = 0, first = 0, doubts = 0;
  for (let i = 0; i < MANY; i++) {
    const seed = FIRST * 1e6 + i, made = listTable(random(seed)), of = " (seed " + seed + ")\n" + made.text.split(/\r?\n/).slice(0, 5).join("\n");
    const f = page.readUsage(made.text), list = f.kind === "list" ? f : page.listOf(f.rows);
    t.ok(list, "a list is known as one", of); if (!list) continue;
    if (f.kind === "list") first++; else t.ok(f.either, "a list that is read as usage can be read as a list", of);
    if (list.notes.some(n => /Check that it is not/.test(n))) { doubts++; continue; }
    read++;
    t.same(list.uses.map(u => [u.name, u.model].concat(made.has.owner ? u.owner : [], made.has.users ? u.users : [])), made.uses.map(u => [u.name, u.model].concat(made.has.owner ? u.owner : [], made.has.users ? u.users : [])), "names, models, owners and users" + of);
    t.same(list.notes.some(n => /^2 rows left out: “Month”, “2026-11”/.test(n)), made.other, "another table" + of);
    t.same([list.notes.some(n => /totals/.test(n)), list.notes.filter(n => /^Not used/.test(n)).join().replace(/\W+/g, " ").split(" ").filter(w => /evidence|inputs|Status|Notes|ID|Budget/.test(w)).sort()], [made.total, made.more.map(m => m.replace(/ .*/, "")).sort()], "what is left out" + of);
    made.uses.forEach((u, k) => { const got = list.uses[k] || {}; t.near(got.tokens_in, u.input, "input" + of); t.near(got.tokens_out, u.output, "output" + of); t.near(got.requests, u.requests, "requests" + of, u.requests >= 100 ? 0.006 : 1e-5); if (made.has.share) t.ok(Math.abs(got.cache - u.share) < 1e-9, "cached share" + of, got.cache + " for " + u.share); });
  }
  t.ok(read > MANY * 0.95 && first > MANY * 0.7, "nearly every list is known as one at once", read + " read, " + first + " at once, " + doubts + " in doubt");
});

finish("random tables", MANY * 20);
