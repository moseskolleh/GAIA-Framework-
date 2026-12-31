/* Tests of what the page reads from files: dates, usage exports of providers
   and the lists that people keep.

       node tests/test_page_import.js

   Prints one summary line and every failure. The exit code is 1 on failure. */
"use strict";
const { page, test, finish, say, make, fixture } = require("./page_test.js");

const { D } = page;

/* --------------------------------------------------------------- dates */
const stamp = t => new Date(t).toISOString().replace("T00:00:00.000Z", "").replace(".000Z", "");
const span = (from, to) => stamp(from) + " to " + stamp(to);
const read = (cell, dayFirst) => { const d = page.readDate(cell, dayFirst); return d && span(d.at, d.to); };
test("A date is read by written rules, and not by those of a browser", t => {
  const all = (want, cells) => cells.forEach(c => t.same(read(c, true), want, say(c)));
  all("2026-11-03 to 2026-11-04", ["2026-11-03", "2026/11/3", "2026.11.03", "20261103", "03.11.2026", "3/11/2026", "3-11-26", "3 November 2026", "3. November 2026", "3 Nov 26", "3-Nov-2026", "3rd November, 2026", "Tue, 3 Nov 2026", "Di., 3. Nov. 2026",
    "November 3, 2026", "Nov. 3rd, 2026", "Tuesday, November 3, 2026", "Tue Nov 3 2026", 46329, "46329"]);
  all("2026-11-01 to 2026-12-01", ["2026-11", "2026/11", "2026.11", "202611", "11/2026", "11.2026", "November 2026", "Nov-2026", "Nov. 2026"]);
  const two = n => (n < 10 ? "0" : "") + n;
  ["january february march april may june july august september october november december", "januar februar märz april mai juni juli august september oktober november dezember", "jan feb mrz apr mai jun jul aug sept okt nov dez"].forEach(names => names.split(" ").forEach((name, i) => {
    const month = "2026-" + two(i + 1) + "-";
    t.same(read(name + " 2026", true), month + "01 to " + (i < 11 ? "2026-" + two(i + 2) : "2027-01") + "-01", name + " 2026"); t.same(read("1. " + name + " 2026", true), month + "01 to " + month + "02", "1. " + name + " 2026");
  }));
  // A time is one moment. Zones count, and 24:00 is the end of the day.
  [["2026-11-03T14:05:06Z", "2026-11-03T14:05:06"], ["2026-11-03 14:05:06.789 UTC", "2026-11-03T14:05:06"], ["2026-11-03 14:05", "2026-11-03T14:05:00"], ["2026-11-03T14:05:06+02:00", "2026-11-03T12:05:06"], ["2026-11-03T14:05:06-0530", "2026-11-03T19:35:06"], ["2026-11-03T01:30:00+02:00", "2026-11-02T23:30:00"],
    ["2026-11-03 2:05 pm", "2026-11-03T14:05:00"], ["2026-11-03 12:30 PM", "2026-11-03T12:30:00"], ["2026-11-03 12:30 am", "2026-11-03T00:30:00"], ["3/11/2026, 11:59:01 PM", "2026-11-03T23:59:01"], ["03.11.2026 24:00", "2026-11-04"], ["2026-11-03T00:00:00Z", "2026-11-03"], [46329.5, "2026-11-03T12:00:00"],
    [1793714706, "2026-11-03T14:05:06"], [1793714706000, "2026-11-03T14:05:06"], ["1793714706000000", "2026-11-03T14:05:06"], ["1793714706000000000", "2026-11-03T14:05:06"]].forEach(([c, want]) => t.same(read(c, true), want + " to " + want, say(c)));
  ["", null, undefined, "abc", "Foo 2026", "3 Foo 2026", "13/2026", "0/2026", "2026-13", "2026-00", "2026-13-01", "2026-11-31", "2026-02-29", "31 November 2026", "2026-11-03 25:00", "2026-11-03 12:60", 0, 12, "1.5", "2026.1", 19999, 80000, 1e8, 4e9].forEach(c => t.same(read(c, true), null, "no date: " + say(c)));
  t.same([20000, 79999, "2024-02-29"].map(c => read(c, true)), ["1954-10-03 to 1954-10-04", "2119-01-10 to 2119-01-11", "2024-02-29 to 2024-03-01"], "the ends of what a spreadsheet counts, and a leap day");
  t.same([read("11/3/2026", false), read("3 November 2026", false)], ["2026-11-03 to 2026-11-04", "2026-11-03 to 2026-11-04"], "the month first");
});
test("The dates of a column decide together which number is the day", t => {
  const real = Intl.DateTimeFormat, within = (locale, cells) => { Intl.DateTimeFormat = function (l, o) { return new real(locale, o); }; try { return page.dayComesFirst(cells); } finally { Intl.DateTimeFormat = real; } };
  [[["13/02/2026"], true], [["01/02/2026", "13/02/2026"], true], [["02/13/2026"], false], [["01/02/2026", "02/13/2026"], false], [["01.02.2026"], true], [["11/01/2026", "11/02/2026"], false], [["11/01/2026 10:00", "11/02/2026 10:00"], false], [["01/11/2026", "02/11/2026"], true]]
    .forEach(([cells, want]) => ["de-DE", "en-US"].forEach(l => t.same(within(l, cells), want, cells.join(", ") + " in any browser")));
  // The first of a month and the first days of a year look alike, and so does one date alone.
  [["02/11/2026"], ["12/12/2026", "12/12/2026"], ["01/01/2026", "01/02/2026"], ["01/01/2026", "02/01/2026"], ["02/03/2026", "04/05/2026"]].forEach(cells => t.same(["de-DE", "en-GB", "en-US"].map(l => within(l, cells)), [true, true, false], cells.join(", ") + " as the browser writes them"));
});
test("The rows of an export cover a whole period", t => {
  const period = (rows, start) => { const s = start || "date", p = page.periodOf(rows.map(r => Array.isArray(r) ? { [s]: r[0], end: r[1] } : { [s]: r }), s, Array.isArray(rows[0]) ? "end" : ""); return p && span(p.from, p.to); };
  [["days", ["2026-11-03", "2026-11-01", "2026-11-02"], "2026-11-01 to 2026-11-04"], ["one day", ["2026-11-03"], "2026-11-03 to 2026-11-04"], ["one moment has no length", ["2026-11-03 14:05"], "2026-11-03T14:05:00 to 2026-11-03T14:05:00"], ["an hour alone is a moment too", ["2026-11-03 14:00"], "2026-11-03T14:00:00 to 2026-11-03T14:00:00"],
    ["months", ["2026-10", "2026-12"], "2026-10-01 to 2027-01-01"], ["the first day of each month", ["2026-10-01", "2026-11-01"], "2026-10-01 to 2026-12-01"], ["the last day of each month", ["2026-10-31", "2026-11-30"], "2026-10-01 to 2026-12-01"], ["a first of the month alone is a day", ["2026-11-01"], "2026-11-01 to 2026-11-02"],
    ["weeks", ["2026-11-02", "2026-11-09", "2026-11-16"], "2026-11-02 to 2026-11-23"], ["two days a week apart are two days", ["2026-11-02", "2026-11-09"], "2026-11-02 to 2026-11-10"], ["nearly weeks", ["2026-11-02", "2026-11-09", "2026-11-15"], "2026-11-02 to 2026-11-16"],
    ["hours", ["2026-11-03 10:00", "2026-11-03 11:00"], "2026-11-03T10:00:00 to 2026-11-03T12:00:00"], ["single requests", ["2026-11-03 10:05", "2026-11-03 11:07"], "2026-11-03T10:05:00 to 2026-11-03T11:07:00"], ["days of another time zone", ["2026-11-01T05:00:00Z", "2026-11-02T05:00:00Z"], "2026-11-01T05:00:00 to 2026-11-03T05:00:00"],
    ["1 to 30 November", [["2026-11-01", "2026-11-30"]], "2026-11-01 to 2026-12-01"], ["1 November to 1 December", [["2026-11-01", "2026-12-01"]], "2026-11-01 to 2026-12-01"], ["1 to 15 November", [["2026-11-01", "2026-11-15"]], "2026-11-01 to 2026-11-16"], ["a day that ends on itself", [["2026-11-01", "2026-11-01"]], "2026-11-01 to 2026-11-02"],
    ["5 November to 1 December", [["2026-11-05", "2026-12-01"]], "2026-11-05 to 2026-12-02"], ["rows that end where the next one starts", [["2026-11-01", "2026-11-02"], ["2026-11-02", "2026-11-03"]], "2026-11-01 to 2026-11-03"], ["a row without its end", [["2026-11-01", "2026-11-02"], ["2026-11-02", ""]], "2026-11-01 to 2026-11-03"],
    ["moments with an end", [["2026-11-01T00:00:00Z", "2026-11-02T00:00:00Z"]], "2026-11-01 to 2026-11-02"], ["a row without a date", ["2026-11-03", "total"], "2026-11-03 to 2026-11-04"], ["no date at all", ["total", ""], null]]
    .forEach(([what, rows, want]) => t.same(period(rows), want, what));
  t.same(["2026-11-01", "2026-11-30"].map(c => period([c], "Month")), ["2026-11-01 to 2026-12-01", "2026-11-01 to 2026-12-01"], "one row in a column of months");
  [["2026-11-01", "2026-12-01", "1 to 30 November 2026"], ["2026-11-01", "2026-11-02", "1 November 2026"], ["2026-10-30", "2026-11-03", "30 October 2026 to 2 November 2026"], ["2026-12-30", "2027-01-02", "30 December 2026 to 1 January 2027"], ["2026-10-31T23:00:00Z", "2026-11-30T23:00:00Z", "1 to 30 November 2026"], ["2026-11-01T05:00:00Z", "2026-11-03T05:00:00Z", "1 to 2 November 2026"],
    ["2026-11-01T10:05:00Z", "2026-11-02T18:00:00Z", "1 to 2 November 2026"], ["2026-11-03T10:00:00Z", "2026-11-03T13:00:00Z", "3 hours on 3 November 2026"], ["2026-11-03T10:00:00Z", "2026-11-03T11:29:00Z", "89 minutes on 3 November 2026"], ["2026-11-03T10:00:00Z", "2026-11-03T11:30:00Z", "2 hours on 3 November 2026"], ["2026-11-03T10:00:00Z", "2026-11-03T10:00:20Z", "1 minute on 3 November 2026"]]
    .forEach(([from, to, want]) => t.same(page.periodWords({ from: Date.parse(from), to: Date.parse(to) }), want, from + " to " + to + " in words"));
});

/* --------------------------------------------------------------- usage */
const imported = (name, per) => { const f = page.readUsage(typeof name === "string" ? fixture(name) : name.text), s = page.summarise(f.rows, f.mapping); return { f, s, uses: s.lines.map(l => page.useFromLine(l, page.matchModel(l.model).model, s.days, per || 300)) }; };
const lineOf = l => [l.model, l.group, l.input, l.cached, l.output, l.requests], useOf = u => [u.name, u.model, u.task, u.tokens_in, u.tokens_out, u.requests, Number(u.cache.toFixed(6))];
test("Provider usage files are read as documented", t => {
  const o = imported("openai-completions.json");
  t.same([o.f.source, o.s.days], ["OpenAI", 2], "OpenAI: two daily buckets");
  t.same(o.s.lines.map(lineOf), [["gpt-5.6-terra", "", 900000, 0, 2700000, 900], ["gpt-4o-mini-2024-07-18", "", 8000000, 5000000, 1600000, 8000]], "OpenAI: cached tokens are part of the input");
  t.same(o.uses.map(useOf), [["gpt-5.6-terra", "GPT-5.6 Terra", "R", 1000, 3000, 13697, 0], ["gpt-4o-mini-2024-07-18", "GPT-4o mini", "S", 1000, 200, 121750, 0.625]], "OpenAI: scaled to a month of 30.4375 days");
  const a = imported("anthropic-usage-report.json");
  t.same([a.f.source, a.s.days], ["Anthropic", 2], "Anthropic usage report");
  t.same(a.s.lines.map(lineOf), [["claude-opus-5", "", 2000000, 1200000, 400000, 0], ["claude-haiku-4-5-20251001", "", 1200000, 0, 90000, 0]], "Anthropic: cache reads and cache writes are added to the input");
  t.same(a.uses.map(useOf), [["claude-opus-5", "Claude Opus 5", "S", 1500, 300, 20292, 0.6], ["claude-haiku-4-5-20251001", "Claude Haiku 4.5", "S", 4000, 300, 4566, 0]], "Anthropic: no request count, so 300 output tokens each");
  const b = imported("anthropic-analytics.json");
  t.same([b.f.source, b.s.days, b.s.skipped.no_output, b.s.lines.map(lineOf)], ["Anthropic", 2, 1, [["claude-sonnet-5", "", 8000000, 5500000, 1600000, 8000]]], "Anthropic analytics");
  t.same(b.uses.map(useOf), [["claude-sonnet-5", "Claude Sonnet 5", "S", 1000, 200, 121750, 0.6875]], "Anthropic analytics, use case");
  t.same(page.mappingFor(["uncached_input_tokens", "cache_read_input_tokens", "output_tokens", "model"], "Anthropic").input, ["uncached_input_tokens"], "Anthropic: the input in the first column");
  const sorted = page.mappingFor(["input_audio_tokens", "input_cached_tokens", "input_tokens", "model", "num_model_requests", "output_audio_tokens", "output_tokens", "project_id"], "OpenAI");
  t.same([sorted.input, sorted.output, sorted.requests, sorted.group], [["input_tokens"], "output_tokens", "num_model_requests", ""], "OpenAI: the totals, whatever stands before them");
  const quiet = JSON.parse(fixture("openai-completions.json")), next = Math.max(...quiet.data.map(d => d.end_time)); quiet.data.push(Object.assign({}, quiet.data[0], { start_time: next, end_time: next + 86400, results: [] }));
  const calm = imported({ text: JSON.stringify(quiet) }).s; t.same([calm.days, calm.skipped], [3, { other_operations: 0, no_output: 0 }], "a day without use is a day of the period and no row that was left out");
  t.same([true, false, "true", undefined].map(has_more => page.readUsage(JSON.stringify(Object.assign(JSON.parse(fixture("openai-completions.json")), { has_more }))).more), [true, false, false, false], "a report says whether more pages follow");
  // Energy is linear in tokens, so the monthly total does not depend on how the requests are cut.
  const monthly = [100, 300, 4000].map(per => page.evaluate(imported("anthropic-usage-report.json", per).uses[0]).result.energy_month_kwh);
  monthly.forEach(x => t.near(x, monthly[0], "monthly energy without a request count", 2e-3));
});
test("Traces count every model call once", t => {
  const o = imported("otlp-traces.json");
  t.same([o.f.source, o.s.skipped], ["OpenTelemetry", { other_operations: 3, no_output: 1 }], "agent, tool and embedding spans are left out");
  t.same(o.s.lines.map(lineOf), [["gpt-5.6-terra-2026-07-09", "support-bot", 2400, 1800, 700, 2], ["gpt-5.6-luna", "ticket-router", 720, 0, 100, 2]], "one line per service and model");
  t.near(o.s.days, 2, "days", 1e-4); t.same(o.uses.map(u => u.name), ["support-bot (gpt-5.6-terra-2026-07-09)", "ticket-router (gpt-5.6-luna)"], "names");
  t.same(page.otelAttributes([["a", { stringValue: "x" }], ["b", { intValue: "300" }], ["c", { doubleValue: 1.5 }], ["d", { boolValue: true }], ["e"]].map(([key, value]) => ({ key, value }))), { a: "x", b: 300, c: 1.5, d: true, e: undefined }, "every type of attribute");
  const l = imported("otel-spans.jsonl");
  t.same([l.f.source, l.s.days, l.s.skipped.other_operations, l.s.lines.map(lineOf)], ["OpenTelemetry", 11, 1, [["claude-opus-5", "report-writer", 10000, 3000, 4000, 2]]], "one span per line");
});
test("Plain tables are read", t => {
  const s = imported("gateway-semicolons.csv");
  t.same([s.f.source, s.s.days, s.s.lines.map(lineOf)], ["Table", 2, [["gpt-5.6-luna", "", 3000000, 1000000, 400000, 2000], ["mistral-small-4", "", 400000, 0, 80500, 1000]]], "semicolons, decimal commas and grouped thousands");
  const d = imported("gateway-daily.csv");
  t.same([d.s.days, d.uses.map(useOf)], [3, [["gpt-5.6-terra", "GPT-5.6 Terra", "S", 800, 400, 3044, 0]]], "a bare date stands for the whole day");
  const table = (text, what, want) => { const x = imported({ text }).s; t.same([x.days, x.lines.map(lineOf)], want, what); }, luna = [["gpt-5.6-luna", "", 1875000, 0, 250000, 1250]];
  table('month,model,requests,input_tokens,output_tokens\n2026-10,gpt-5.6-luna,"1,250","1,875,000","250,000"\n', "a bare month stands for the whole month", [31, luna]);
  table("month\tmodel\trequests\tprompt tokens\tcompletion tokens\r\n2026-12\tgpt-5.6-luna\t1 250\t1 875 000\t250 000\r\n", "tabs, and December ends in the next year", [31, luna]);
  table("model;requests;input_tokens;output_tokens\ngpt-5.6-luna;1.250;1.875.000;250.000\n", "1.875.000 shows that dots group thousands in this table", [null, luna]);
  table("day;model;requests;input_tokens;output_tokens;cost\n02.11.2026;gpt-5.6-luna;625;937.500;125.000;1,25\n03.11.2026;gpt-5.6-luna;625;937.500;125.000;1,25\n", "02.11. and 03.11. are two days in November", [2, luna]);
  // Tokens read from the cache and written to it belong to the input, wherever the table lists them.
  const own = (head, cells, what, want) => t.same(imported({ text: head + "\n" + cells + "\n" }).s.lines.map(lineOf), [want], what);
  own("model,input_tokens,cached_tokens,output_tokens,requests", "gpt-5.6-terra,1000,800,500,2", "cached tokens are a part of the input", ["gpt-5.6-terra", "", 1000, 800, 500, 2]); own("model,input_tokens,cached_tokens,output_tokens,requests", "gpt-5.6-terra,1000,1000,500,2", "also when all of it is cached", ["gpt-5.6-terra", "", 1000, 1000, 500, 2]);
  own("model,input_tokens,cached_tokens,output_tokens,requests", "gpt-5.6-terra,1000,3000,500,2", "more cached tokens than input stand beside it", ["gpt-5.6-terra", "", 4000, 3000, 500, 2]); own("model,uncached_input_tokens,cached_input_tokens,output_tokens,requests", "gpt-5.6-terra,1000,300,500,2", "an input without the cached tokens", ["gpt-5.6-terra", "", 1300, 300, 500, 2]);
  own("model,input_tokens,cache_creation_input_tokens,cache_read_input_tokens,output_tokens,requests", "claude-opus-5,1000,200,300,500,2", "the usage object of the Anthropic API", ["claude-opus-5", "", 1500, 300, 500, 2]);
  own("usage_date_utc,model_version,input_tokens_no_cache,input_tokens_cache_write_5m,input_tokens_cache_write_1h,input_tokens_cache_read,output_tokens", "2026-11-01,claude-opus-5,1000,200,100,300,500", "two columns of tokens written to the cache", ["claude-opus-5", "", 1600, 300, 500, 0]);
  own("model,uncached_input_tokens,cache_creation_input_tokens,cache_creation.ephemeral_5m_input_tokens,cache_read_input_tokens,output_tokens", "claude-opus-5,1000,200,200,300,500", "a sum beside its parts counts once", ["claude-opus-5", "", 1500, 300, 500, 0]);
  t.same(imported({ text: JSON.stringify({ model: "gpt-5.6-terra", input_tokens: 20, output_tokens: 1, requests: 1 }) }).s.lines.map(lineOf), [["gpt-5.6-terra", "", 20, 0, 1, 1]], "a file with a single object, whose answer is one token long");
  t.same(imported({ text: "model,input_tokens,cached_tokens,output_tokens,requests\ngpt-5.6-terra,9000,0,500,2\ngpt-5.6-luna,1000,3000,500,2\n" }).uses.map(u => u.cache), [0, 1], "no more than all of the input comes from the cache");
  t.same([Infinity, NaN, null, "", "x", "1,250"].map(page.toNumber), [0, 0, 0, 0, 0, 1250], "a count that is no number is none");
  t.same(page.readUsage("model,output_tokens,requests\ngpt-5.6-terra,400,1\n").more, false, "a table has no further pages");
  const few = imported({ text: "model,output_tokens,requests\ngpt-5.6-terra,400,1000\n" }), short = page.useFromLine(few.s.lines[0], "GPT-5.6 Terra", 30.4375, 300);
  t.same([short.tokens_in, short.tokens_out, short.cache, short.requests], [0, 1, 0, 1000], "no input, and less than one output token per request");
  t.same(page.readUsage("when;what;how many, about\n2026-11-01;Acme LM 7;5\n").rows, [{ when: "2026-11-01", what: "Acme LM 7", "how many, about": "5" }], "the separator that is most frequent, where no heading is known");
  const u = page.readUsage(fixture("unknown-table.csv"));
  t.same([u.source, u.mapping.model, u.mapping.output, u.rows[0].service], ["Table", "", "", "Search, internal"], "columns that nobody can guess stay open");
  const map = Object.assign({}, u.mapping, { model: "name", output: "completion", input: ["prompt"], requests: "count", start: "when", group: "service" }), x = page.summarise(u.rows, map);
  t.same([x.days, x.lines.map(lineOf)], [2, [["Acme LM 7", "Search, internal", 200000, 0, 50000, 500], ["GPT-5.6 Terra", "Drafting", 50000, 0, 25000, 50]]], "a table with columns named by hand");
});
test("A heading may name a unit, and a price is no count", t => {
  const row = (heads, cells) => { const u = page.usageOf(page.parseCSV(heads.map(h => '"' + h + '"').join(",") + "\n" + cells.join(",") + "\n")); return page.summarise(u.rows, u.mapping).lines.map(lineOf)[0]; };
  const base = ["Model", "Input tokens", "Output tokens"], k = 1000, m = 1000000;
  const requests = (head, times) => t.same(row(base.concat(head), ["gpt-5.6-terra", 5000000, 900000, 12]), ["gpt-5.6-terra", "", 5000000, 0, 900000, 12 * times], "a column called " + head);
  ["Requests", "Number of requests", "Total number of requests", "Total API calls", "LLM calls", "requests_total", "num_requests", "Requests per month", "Monthly requests", "Requests / month"].forEach(h => requests(h, 1));
  ["Requests (thousands)", "Requests, thousands", "Requests in thousands", "Requests (k)", "Requests [k]", "Requests k", "requests_k", "requests_thousands", "Requests/thousands", "Thousands of requests", "Thousand requests", "Requests (x 1,000)", "Requests x1000",
    "Requests '000", "Requests (000s)", "Requests (Tsd.)", "Number of requests (thousands)", "API calls (thousands)", "Requests per month (thousands)"].forEach(h => requests(h, k));
  ["Requests (millions)", "Requests in millions", "Requests (M)", "Requests (mn)", "Million requests", "Total requests (millions)"].forEach(h => requests(h, m));
  const tokens = (heads, cells, want, what) => t.same(row(["Model"].concat(heads), ["gpt-5.6-terra"].concat(cells)), ["gpt-5.6-terra", ""].concat(want), what || heads.join(" and "));
  tokens(["Output tokens in thousands", "Input tokens in thousands", "Requests"], [900, 5000, 7], [5000000, 0, 900000, 7]);
  tokens(["Tokens (output)", "Tokens (input)", "Calls"], [900, 5000, 7], [5000, 0, 900, 7]);
  tokens(["Input tokens (millions)", "Cached tokens (thousands)", "Output tokens (k)", "Requests"], [1.5, 700, 300, 7], [1500000, 700000, 300000, 7], "cached tokens in a smaller unit are still a part of the input");
  // What a token costs is written with the same words as how many there are.
  tokens(["USD per 1M input tokens", "USD per 1M output tokens", "Input tokens", "Output tokens", "Requests"], [2, 8, 5000, 900, 7], [5000, 0, 900, 7]);
  tokens(["Input rate per 1,000 tokens", "Output token rate", "Input tokens", "Output tokens", "Requests"], [2, 8, 5000, 900, 7], [5000, 0, 900, 7]);
  tokens(["Input tokens ($)", "Output tokens (€)", "Cached tokens (EUR)", "Input tokens", "Generated tokens", "Requests"], [2, 8, 1, 5000, 900, 7], [5000, 0, 900, 7]);
  t.same(["Model", "input_tokens_cache_write_5m", "cache_creation.ephemeral_1h_input_tokens", "num_model_requests", "Requests (last 30 days)", "Tokens per 1,000 requests", "Network", "Requests (m2)"].map(page.unitOf), [1, 1, 1, 1, 1, 1, 1, 1], "headings without a unit");
  t.same(page.withoutUnit("Requests (last 30 days)"), "Requests (last 30 days)", "and they stay as they are");
});
test("Several pages of a report count as one", t => {
  const one = JSON.parse(fixture("openai-completions.json")), two = JSON.parse(JSON.stringify(one));
  two.data.forEach(b => { b.start_time += 172800; b.end_time += 172800; });
  const want = [4, [["gpt-5.6-terra", "", 1800000, 0, 5400000, 1800], ["gpt-4o-mini-2024-07-18", "", 16000000, 10000000, 3200000, 16000]]];
  [["a list of pages", JSON.stringify([one, two])], ["one page per line", JSON.stringify(one) + "\n" + JSON.stringify(two)]].forEach(([what, text]) => { const x = imported({ text }).s; t.same([x.days, x.lines.map(lineOf)], want, what); });
  one.data.forEach(b => { b.result = b.results; delete b.results; });
  t.same(imported({ text: JSON.stringify(one) }).s.lines.length, 2, "the field is called result in the schema and results in the example");
});
test("Model names of providers find their row", t => {
  page.MODELS.forEach(m => t.same(page.matchModel(m.model), { model: m.model, sure: true }, "its own name"));
  const sure = { "gpt-4o-mini-2024-07-18": "GPT-4o mini", "openai/gpt-4o-mini": "GPT-4o mini", "gpt-5.6-terra-2026-07-09": "GPT-5.6 Terra", "o3-2025-04-16": "o3", "claude-opus-5": "Claude Opus 5", "claude-haiku-4-5-20251001": "Claude Haiku 4.5",
    "anthropic.claude-sonnet-4-5-20250929-v1:0": "Claude Sonnet 4.5", "us.anthropic.claude-haiku-4-5-20251001-v1:0": "Claude Haiku 4.5", "claude-3-7-sonnet-latest": "Claude 3.7 Sonnet", "models/gemini-2.5-flash": "Gemini 2.5 Flash",
    "meta-llama/Llama-3.3-70B-Instruct": "Llama 3.3 70B", "deepseek-ai/DeepSeek-R1": "DeepSeek-R1", "qwen3-32b-fp8": "Qwen3 32B" };
  Object.keys(sure).forEach(k => t.same(page.matchModel(k), { model: sure[k], sure: true }, k));
  // What says nothing about the size may follow the name. Then the model is offered, unless its name is too short to tell.
  const keys = Object.keys(page.MODEL_BY_KEY), whole = k => page.MODEL_BY_KEY[k]; t.ok(keys.some(k => k.length === 4) && keys.some(k => k.length < 4), "short names to test with");
  keys.forEach(k => ["-preview", "-beta-2", "-preview-09-2026"].forEach(end => { const got = page.matchModel(k + end); t.same([got.model, got.sure], [k.length > 3 ? whole(k) : "", false], k + end); }));
  // The other way round, a table can hold the longer name. Today none does, so one is added here.
  const name = "Acme LM Preview", key = page.modelKey(name); page.MODEL_BY_KEY[key] = name; t.same(["acme-lm", "acme-l", "acme-lm-preview"].map(page.matchModel), [{ model: name, sure: false }, { model: "", sure: false }, { model: name, sure: true }], "a name without its last word"); delete page.MODEL_BY_KEY[key];
  // A relative of a listed model may be offered, but a person has to agree.
  ["gpt-5-mini", "gpt-4-0613", "o3-mini", "o3-pro", "mistral-large-2411", "claude-opus-4-20250514", "gpt", "whisper-1", "text-embedding-3-small", ""].forEach(k => t.same(page.matchModel(k).sure, false, say(k)));
});

/* --------------------------------------------------------------- lists */
test("The Inventory of the workbook, saved as CSV, is read", t => {
  const want = [make({ name: "Support bot", model: "GPT-5.6 Terra", requests: 24000, region: "Germany", facility: "Hyperscale cloud (typical)" }),
    make({ name: "Drafting", model: "Gemma 4 31B", task: "H", tokens_in: 1500, tokens_out: 812.5, requests: 1200, region: "France", facility: "On-premises (legacy)", cache: 0.25, adder: 0.1, market_ci: 41.5, frugality: [true, false, true], evidence: ["Minutes of 4 March", "", ""] }),
    make({ name: "No requests yet", model: "Claude Opus 5", task: "L", tokens_in: 300, tokens_out: 80, requests: null })];
  ["points", "commas"].forEach(kind => {
    const text = fixture("workbook-inventory-" + kind + ".csv"), f = page.readUsage(text);
    t.same([f.kind, f.notes, f.uses], ["list", [], want], "titles above the headings, an example, empty rows and a breakdown below, with decimal " + kind);
    t.throws(() => page.readUsage(text.split("\n").filter(l => !/^(Support bot|Drafting|No requests yet)/.test(l)).join("\n")), "This table holds only the example row. Write your use cases below it.", "the sheet as it is delivered");
  });
});
test("The one note of the workbook goes to the answer that needs it", t => {
  const head = "Use case,Model,Output tokens per request,Requests per month,Necessity,Right-sizing,Token discipline,Evidence for the three answers\n";
  [["Yes,Yes,Yes", 1], ["No,Yes,No", 1], [",Yes,", 1], ["Yes,No,Yes", 0], ["No,No,Yes", 2], ["No,No,No", 1], ["No,,", 0], [",,No", 2], [",,", 1]].forEach(([answers, at]) => {
    const u = page.readUsage(head + "Bot,GPT-5.6 Terra,300,10," + answers + ",Test of 1 May\n").uses[0];
    t.same(u.evidence, [0, 1, 2].map(i => i === at ? "Test of 1 May" : ""), "answers " + answers);
  });
  const passed = page.readUsage(head + "Bot,GPT-5.6 Terra,300,10,Yes,Yes,Yes,Test of 1 May\n").uses.map(page.evaluate);
  t.ok(!page.gapsOf(passed, page.blankMeta()).some(g => /right-sizing/.test(g)), "the report does not miss a note that is there");
});
test("A cell that is made to be slow is read at once", t => {
  const quick = (what, head, cells, want) => {
    const begun = Date.now(), f = page.readUsage(head + "\n" + cells + "\n");
    if (f.kind === "usage") page.summarise(f.rows, f.mapping).lines.forEach(l => page.matchModel(l.model));
    t.ok(Date.now() - begun < 1000, what + " takes too long", Date.now() - begun + " ms"); t.same(f.kind, want, what);
  };
  const n = 60000, luna = "gpt-5.6-luna", list = "name,model,task_class,tokens_in,tokens_out,requests_per_month";
  quick("a date of digits, blanks and a line break", "model,date,output_tokens", luna + ',"' + "1".repeat(n) + " ".repeat(n) + '\n1",300', "usage");
  quick("a review date of blanks", list + ",review_date", "A,GPT-5.6 Luna,Standard,500,300,1000,\"1" + " ".repeat(n) + 'x"', "list");
  ["(", "[", "excl", "input", "cach", "token "].forEach(s => quick("a heading of " + s, "model,output_tokens," + s.repeat(n / s.length), luna + ",300,1", "usage"));
  [":", "/", "-0000"].forEach(s => quick("a model name of " + s, "model,output_tokens", '"' + s.repeat(n / s.length) + '\nx",300', "usage"));
  [["1" + " ".repeat(n) + "1", "list"], ["1,".repeat(n / 2), "list"], ["1".repeat(n), "usage"]].forEach(([s, want]) => quick("a number of " + s.slice(0, 2), list, 'A,GPT-5.6 Luna,Standard,500,"' + s + '",1000', want));
});
test("A list that a person keeps means what its headings say", t => {
  const list = text => page.readUsage(text), one = (head, cells) => list(head + "\n" + cells + "\n"), use = (head, cells) => one(head, cells).uses[0];
  const base = "Use case,Model,Tokens in,Tokens out,", bot = "Bot,GPT-5.6 Terra,500,300,", month = 365.25 / 12;
  [["Requests", 1], ["Monthly requests", 1], ["Requests / month", 1], ["Requests per month", 1], ["Weekly requests", month / 7], ["Requests per day", month], ["Requests per quarter", 1 / 3], ["Annual requests", 1 / 12], ["Requests (k) per month", 1000],
    ["Requests per month (30 days)", 1], ["Requests per week (7 days)", month / 7], ["Requests per year (365 days)", 1 / 12], ["Requests per day (average of a year)", month], ["Requests (daily)", month], ["Requests (last 30 days)", month / 30], ["Requests in the last 7 days", month / 7], ["Requests, last 12 months", 1 / 12], ["Requests (year 2026)", 1 / 12], ["Requests (2026)", 1]].forEach(([head, by]) =>
    t.near(use(base + head.replace(/^.*,.*$/, '"$&"'), bot + "1200").requests, 1200 * by, head, 5e-4));
  t.same(["Requests", "Requests (2026)", "Requests per month (30 days)", "Requests per week (7 days)"].map(head => one(base + head, bot + "1200").notes), [["“Requests” is read as requests per month."], ["“Requests (2026)” is read as requests per month."], [], ["“Requests per week (7 days)” is converted to an average month of 30.4 days."]], "what is said about the period of a heading");
  t.same([use(base + "Requests per year", bot + "50").requests, use(base + "Requests per year", bot + "").requests], [4.16667, null], "a small number of requests per year, and none at all");
  const full = use("AI use case,Model used,Input tokens,Output tokens,Requests per month,Monthly active users,Start date,Created by", "Bot,gpt-5.6-terra,500,300,1200,420,2026-01-05,Ada");
  t.same([full.name, full.model, full.users, full.owner], ["Bot", "GPT-5.6 Terra", 420, ""], "a start date is not a month of usage, and who created a row does not own the use case");
  // The dates of a column decide together which number is the day.
  [["15.01.2027", "2027-01-15"], ["3/31/2027", "2027-03-31"], ["31/3/2027", "2027-03-31"], ["2027-03-31", "2027-03-31"], ["31 March 2027", "2027-03-31"]].forEach(([typed, day]) => t.same(use(base + "Requests per month,Review date", bot + "10," + typed).review, day, "review date " + typed));
  const lost = one(base + "Requests per month,Review date", bot + "10,2026-99-99"); t.same([lost.uses[0].review, lost.notes], ["", ["1 review date could not be read. Enter it on the Act page."]], "a date that does not exist");
  const longer = [120, 121, 500].map(n => list(base + "Requests per month\n" + "N".repeat(n) + ",GPT-5.6 Terra,500,300,10\n")); t.same(longer.map(f => [f.uses[0].name.length, f.notes]), [[120, []], [120, ["1 name shortened to 120 characters."]], [120, ["1 name shortened to 120 characters."]]], "a name that is too long");
  t.same([["norway", ["Norway north", "Norway"]], ["norw", ["Norway", "Norway north"]], ["norway n", ["Norway", "Norway north"]], ["no", ["Norway"]]].map(([typed, names]) => page.rowNamed(typed, names)), ["Norway", "norw", "Norway north", "no"], "the whole name first, then the only one that begins like this");
  // The output tokens decide on the class. A count that is no number stays open, and a share may be a percentage.
  t.same([80, 300, 1500, 5000].map(n => use("Use case,Model,Tokens in,Tokens out,Requests per month", "Bot,GPT-5.6 Terra,500," + n + ",10").task).join(""), "LSHR", "the class where the table has none");
  t.same(["n/a", "?", ""].map(cell => use("Use case,Model,Tokens in,Tokens out,Requests per month", "Bot,GPT-5.6 Terra," + cell + ",300," + cell)).map(u => [u.tokens_in, u.requests]), [[null, null], [null, null], [null, null]], "a count that is no number");
  t.same(["0.5%", "1%", "1", "0.4", "40", "40%", "100"].map(cell => use(base + "Requests per month,Cached share", bot + "10," + cell).cache), [0.005, 0.01, 1, 0.4, 0.4, 0.4, 1], "a share as a percentage or not");
  // The start of a name is enough when only one row has it. Any other name has to be corrected.
  [["united king", "United Kingdom"], ["USA", "United States"], ["united", "united"], ["kingdom", "kingdom"]].forEach(([typed, want]) => t.same(use(base + "Requests per month,Region", bot + "10," + typed).region, want, "region " + typed));
  // Both counts in one cell, and tables that leave a column out.
  [["500 / 300", [500, 300]], ["500|300", [500, 300]], ["500", [500, null]], ["500 / 300 / 20", [500, null]], ["", [null, null]]].forEach(([typed, want]) => { const u = use("Use case,Model,Tokens in / out,Requests per month", "Bot,GPT-5.6 Terra," + typed + ",10"); t.same([u.tokens_in, u.tokens_out], want, "tokens in and out as " + say(typed)); });
  t.same(one("Use case,Model,Tokens in / out,Requests per month", "Bot,GPT-5.6 Terra,500 / 300,10").notes, [], "that column is not called unused");
  const without = what => ["The table has no column for " + what + " tokens, so the typical number of each task class stands in."], heavy = page.TASK_ROW.H;
  [["Use case,Model,Task class,Requests per month", "Bot,GPT-5.6 Terra,Heavy,10", [heavy.tin, heavy.tout, 10], without("input and output")], ["Use case,Model,Task class,Tokens out,Requests per month", "Bot,GPT-5.6 Terra,Heavy,900,10", [heavy.tin, 900, 10], without("input")],
    ["Use case,Model,Task class,Tokens in,Requests per month", "Bot,GPT-5.6 Terra,Heavy,900,10", [900, heavy.tout, 10], without("output")], ["Use case,Model,Tokens in,Tokens out", "Bot,GPT-5.6 Terra,500,300", [500, 300, null], ["The table has no column for requests per month. Enter them for each use case."]]]
    .forEach(([head, cells, want, notes]) => { const f = one(head, cells), u = f.uses[0]; t.same([u.tokens_in, u.tokens_out, u.requests, f.notes], want.concat([notes]), head); });
  t.same(use(base + "Requests per month", ",GPT-5.6 Terra,500,300,10").name, "GPT-5.6 Terra", "a row without a name takes the one of its model");
  [["Tokens in (thousands),Tokens out", "1.5,300"], ["Input tokens in thousands,Output tokens in thousands", "1.5,0.3"], ["Thousand input tokens,Output tokens", "1.5,300"], ["tokens_in_k,tokens_out", "1.5,300"], ["Tokens in / out (k)", "1.5 / 0.3"], ["Tokens in / out", "1500 / 300"]].forEach(([heads, cells]) => {
    const x = use("Use case,Model," + heads + ",Requests per month", "Bot,GPT-5.6 Terra," + cells + ",2"); t.same([x.tokens_in, x.tokens_out, x.requests], [1500, 300, 2], heads);
  });
  t.same(one("Use case,Model,Tokens in (k),Tokens out,Requests per month (millions)", "Bot,GPT-5.6 Terra,1.5,300,2").notes, ["“Tokens in (k)” is read in thousands.", "“Requests per month (millions)” is read in millions."], "larger units are named");
  const more = "abcdefghijklmn".split("").map(x => "Extra " + x), unused = one(base + "Requests per month," + more.join(), bot + "10" + ",x".repeat(14)).notes;
  t.same(unused, ["Not used: " + more.slice(0, 12).join(", ") + " and 2 more."], "a long list of unused columns");
  t.same(one(base + "Requests per month," + more.slice(0, 12).join(), bot + "10" + ",x".repeat(12)).notes, ["Not used: " + more.slice(0, 12).join(", ") + "."], "a list that is just short enough");
  // One cell that can only be a decimal number settles the others.
  const mixed = list("Use case;Model;Tokens in;Tokens out;Requests per month;Cached share\nA;GPT-5.6 Terra;412.500;300;10;0.35\nB;GPT-5.6 Terra;500;80.25;10;0\n").uses;
  t.same([mixed[0].tokens_in, mixed[0].cache, mixed[1].tokens_out], [412.5, 0.35, 80.25], "412.500 beside 0.35");
  t.same(use("Use case\tModel\tTokens in\tTokens out\tRequests per month\tCached", "Bot\tGPT-5.6 Terra\t1.200\t300\t10.000\t20%"), make({ name: "Bot", model: "GPT-5.6 Terra", tokens_in: 1200, requests: 10000, cache: 0.2 }), "1.200 and 10.000 without such a cell");
  // The empty first heading of a sheet stands above the names.
  t.same(list("\tModel\tTokens in\tTokens out\tRequests per month\nBot\tGPT-5.6 Terra\t500\t300\t10\n").uses.map(u => [u.name, u.requests]), [["Bot", 10]], "a pasted sheet with an empty corner");
  const sums = list(base + "Requests per month\n" + bot + "10\nTotal,,500,300,10\n"); t.same([sums.uses.length, sums.notes], [1, ["The row of totals is left out."]], "a row of totals");
  const plan = one(base + "Requests per month,Measures", bot + "10,cache; output_length; batch"); t.same([plan.uses[0].plan, plan.notes], [{ batch: true }, ["2 measures left out: not a measure of GAIA, or without its setting, as in “cache=0.6”."]], "a measure without its setting is not 100% or one token");
  const factors = one("name,model,task_class,tokens_in,tokens_out,requests_per_month,wh_per_1k_output_tokens,tier,ci_g_per_kwh", "Bot,Our model,Standard,500,300,10,0.4,T1,35");
  t.same([factors.uses[0].own_model.e_out, factors.notes], [0.4, ["Not used: ci_g_per_kwh."]], "an own figure is used where the model is unknown, a grid factor without a region is not");
  const odd = one(base + "Requests per month,Task class,Deployment,Necessity,Right sizing", bot + "10,Huge,Moon base,maybe,yes");
  t.same([odd.uses[0].task, odd.uses[0].deployment, odd.uses[0].frugality], ["S", "api", [null, true, null]], "words that stand for nothing in GAIA");
  t.same(odd.notes, ["1 task class not recognised. The output tokens decide instead.", "1 deployment not recognised. “" + D.deployments[0].name + "” stands in.", "1 answer other than yes or no. The question stays open."], "each of them is named");
  [["Provider API", "api"], ["SaaS", "api"], ["Rented cloud", "cloud"], ["Own hardware", "own"], ["on-prem", "own"], ["Self-hosted", "own"], ["Unknown", "api"], ["not known", "api"]].forEach(([typed, want]) => t.same(use(base + "Requests per month,Deployment", bot + "10," + typed).deployment, want, "deployment " + typed));
  ["[]", "[null]", "{}", "[[]]"].forEach(s => t.throws(() => list(s), "No rows found in this file.", s));
});
test("A table that makes sense in two ways is read in the likelier one", t => {
  const kind = text => { const f = page.readUsage(text); return [f.kind, f.either]; };
  [["model,input_tokens,output_tokens,requests\ngpt-5.6-terra,5000000,2000000,900", "usage", "sums over many requests"], ["date,use case,model,requests,input_tokens,output_tokens\n2026-11-01,Bot,gpt-5.6-terra,10,5000,3000", "usage", "a date of measurement"], ["Use case,Model,Tokens out,Requests per month,Start date\nBot,GPT-5.6 Terra,300,10,2026-01-05", "list", "the date on which a use case began"],
    ["name,model,output tokens,requests,region\nBot,gpt-5.6-terra,300,10,Germany", "list", "a region and few tokens"], ["name,model,output tokens,requests,region\nBot,gpt-5.6-terra,5000000,10,Germany", "usage", "a region and millions of tokens"], ["model,tokens out,requests per month\ngpt-5.6-terra,300,10", "list", "requests per month"],
    ["Notes (a, b, c, d, e, f, g);Use case;Model;Tokens out;Requests per month\nx;Bot;GPT-5.6 Terra;300;10", "list", "commas in the heading of a table with semicolons"]].forEach(([text, want, what]) => t.same(kind(text), [want, true], what));
  t.throws(() => page.readUsage('{"format":"gaia-report/2","use_cases":[]}'), "This report was written by another version of GAIA (gaia-report/2) and cannot be read here.", "a report of a later version");
  ['{"format":"gaia-report/1","use_cases":[]}', '{"format":"gaia-report/1"}', '{"framework":"GAIA 2.2.0","use_cases":[]}'].forEach(s => t.throws(() => page.readUsage(s), "This GAIA file holds no use case.", s));
});
/* An object of the language answers to these names although nobody put them there. */
test("A name such as constructor is a name like any other", t => {
  ["constructor", "__proto__", "toString", "valueOf", "hasOwnProperty"].forEach(w => {
    const f = page.readUsage("Use case,Model,Tokens in,Tokens out,Requests per month,Region,Data centre,Task class,Deployment,Necessity\n" + w + "," + w + ",500,300,10," + [w, w, w, w, w].join() + "\n"), u = f.uses[0];
    t.same([u.name, u.model, u.region, u.facility, u.task, u.deployment, u.frugality[0]], [w, w, w, w, "S", "api", null], w + " in every cell of a list");
    t.same([page.evaluate(u).result, page.problemsOf(u).map(p => p.field).sort()], [null, ["facility", "model", "region"]], w + " is in none of our tables");
    // A cell under __proto__ is lost before anybody could name it.
    if (w !== "__proto__") t.same(page.readUsage("Use case,Model,Tokens in,Tokens out,Requests per month," + w + "\nBot,GPT-5.6 Terra,500,300,10,x\n").notes, ["Not used: " + w + "."], w + " as a heading");
    const x = imported({ text: "model,input_tokens,output_tokens,requests," + w + "\n" + w + ",1000,500,2,x\n" });
    t.same([x.s.lines.map(lineOf), page.matchModel(w)], [[[w, "", 1000, 0, 500, 2]], { model: "", sure: false }], w + " as a model in a table of totals");
  });
});

finish("page import", 300);
