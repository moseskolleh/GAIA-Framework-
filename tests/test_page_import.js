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
  all("2026-11-02 to 2026-11-09", ["2026-W45", "2026W45", "2026-w45", "2026 KW45", "W45 2026", "Week 45, 2026", "KW 45/2026", "CW45-2026"]);
  // The first week of a year is the one with its first Thursday. In 2026 that is 1 January itself, so the year has 53 weeks.
  t.same(["2026-W01", "2026-W1", "2026-W53", "2027-W01", "2021-W01", "2020-W53"].map(c => read(c, true)), ["2025-12-29 to 2026-01-05", "2025-12-29 to 2026-01-05", "2026-12-28 to 2027-01-04", "2027-01-04 to 2027-01-11", "2021-01-04 to 2021-01-11", "2020-12-28 to 2021-01-04"], "weeks at the turn of a year");
  t.same(["2025-W53", "2026-W00", "2026-W54", "W45", "2026-W45-1", "2026-X45"].map(c => read(c, true)), Array(6).fill(null), "weeks that do not exist");
  all("2026-11-01 to 2026-12-01", ["2026-11", "2026/11", "2026.11", "202611", "11/2026", "11.2026", "November 2026", "Nov-2026", "Nov. 2026"]);
  const two = n => (n < 10 ? "0" : "") + n;
  ["january february march april may june july august september october november december", "januar februar märz april mai juni juli august september oktober november dezember", "jan feb mrz apr mai jun jul aug sept okt nov dez", "jänner feber märz april mai juni juli august september oktober november dezember"].forEach(names => names.split(" ").forEach((name, i) => {
    const month = "2026-" + two(i + 1) + "-";
    t.same(read(name + " 2026", true), month + "01 to " + (i < 11 ? "2026-" + two(i + 2) : "2027-01") + "-01", name + " 2026"); t.same(read("1. " + name + " 2026", true), month + "01 to " + month + "02", "1. " + name + " 2026");
  }));
  // A time is one moment. Zones count, and 24:00 is the end of the day.
  [["2026-11-03T14:05:06Z", "2026-11-03T14:05:06"], ["2026-11-03 14:05:06.789 UTC", "2026-11-03T14:05:06.789Z"], ["2026-11-03 14:05:06,5", "2026-11-03T14:05:06.500Z"], ["2026-11-03 14:05", "2026-11-03T14:05:00"], ["2026-11-03T14:05:06+02:00", "2026-11-03T12:05:06"], ["2026-11-03T14:05:06-0530", "2026-11-03T19:35:06"], ["2026-11-03T01:30:00+02:00", "2026-11-02T23:30:00"],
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
    ["weeks", ["2026-11-02", "2026-11-09", "2026-11-16"], "2026-11-02 to 2026-11-23"], ["two days a week apart are two days", ["2026-11-02", "2026-11-09"], "2026-11-02 to 2026-11-10"], ["weeks by their number", ["2026-W45", "2026-W47"], "2026-11-02 to 2026-11-23"], ["nearly weeks", ["2026-11-02", "2026-11-09", "2026-11-15"], "2026-11-02 to 2026-11-16"],
    ["hours", ["2026-11-03 10:00", "2026-11-03 11:00"], "2026-11-03T10:00:00 to 2026-11-03T12:00:00"], ["single requests", ["2026-11-03 10:05", "2026-11-03 11:07"], "2026-11-03T10:05:00 to 2026-11-03T11:07:00"], ["days of another time zone", ["2026-11-01T05:00:00Z", "2026-11-02T05:00:00Z"], "2026-11-01 to 2026-11-03"],
    ["1 to 30 November", [["2026-11-01", "2026-11-30"]], "2026-11-01 to 2026-12-01"], ["1 November to 1 December", [["2026-11-01", "2026-12-01"]], "2026-11-01 to 2026-12-01"], ["1 to 15 November", [["2026-11-01", "2026-11-15"]], "2026-11-01 to 2026-11-16"], ["a day that ends on itself", [["2026-11-01", "2026-11-01"]], "2026-11-01 to 2026-11-02"],
    ["5 November to 1 December", [["2026-11-05", "2026-12-01"]], "2026-11-05 to 2026-12-02"], ["rows that end where the next one starts", [["2026-11-01", "2026-11-02"], ["2026-11-02", "2026-11-03"]], "2026-11-01 to 2026-11-03"], ["a row without its end", [["2026-11-01", "2026-11-02"], ["2026-11-02", ""]], "2026-11-01 to 2026-11-03"],
    ["moments with an end", [["2026-11-01T00:00:00Z", "2026-11-02T00:00:00Z"]], "2026-11-01 to 2026-11-02"], ["a row without a date", ["2026-11-03", "total"], "2026-11-03 to 2026-11-04"], ["no date at all", ["total", ""], null]]
    .forEach(([what, rows, want]) => t.same(period(rows), want, what));
  t.same([["2026-11-03", "n/a", "", "3 Nov"], ["2026-11-03"]].map(cells => page.periodOf(cells.map(date => ({ date })), "date", "").unread), [2, 0], "dates that nobody can read are counted");
  t.same(page.periodOf([{ date: "2026-11-03", end: "2026-11-04" }, { date: "n/a", end: "2026-11-05" }], "date", "end").unread, 1, "also where the rows have an end");
  t.same(["2026-11-01", "2026-11-30"].map(c => period([c], "Month")), ["2026-11-01 to 2026-12-01", "2026-11-01 to 2026-12-01"], "one row in a column of months");
  [["2026-11-01", "2026-12-01", "1 to 30 November 2026"], ["2026-11-01", "2026-11-02", "1 November 2026"], ["2026-10-30", "2026-11-03", "30 October 2026 to 2 November 2026"], ["2026-12-30", "2027-01-02", "30 December 2026 to 1 January 2027"], ["2026-10-31T23:00:00Z", "2026-11-30T23:00:00Z", "1 to 30 November 2026"], ["2026-11-01T05:00:00Z", "2026-11-03T05:00:00Z", "1 to 2 November 2026"], ["2026-11-01T10:00:00Z", "2026-11-02T10:00:00Z", "1 November 2026"], ["2026-11-01T11:00:00Z", "2026-11-02T11:00:00Z", "2 November 2026"],
    ["2026-11-01T10:05:00Z", "2026-11-02T18:00:00Z", "1 to 2 November 2026"], ["2026-11-03T10:00:00Z", "2026-11-03T13:00:00Z", "3 hours on 3 November 2026"], ["2026-11-03T10:00:00Z", "2026-11-03T11:29:00Z", "89 minutes on 3 November 2026"], ["2026-11-03T10:00:00Z", "2026-11-03T11:30:00Z", "2 hours on 3 November 2026"], ["2026-11-03T10:00:00Z", "2026-11-03T10:00:20Z", "1 minute on 3 November 2026"]]
    .forEach(([from, to, want]) => t.same(page.periodWords({ from: Date.parse(from), to: Date.parse(to) }), want, from + " to " + to + " in words"));
});

/* Expected are the length in days and the words, as a person would say them who made the file. */
test("One time of day in every row stands for days, whatever that time is", t => {
  const start = Date.UTC(2026, 9, 1), many = (n, f) => Array.from({ length: n }, (x, i) => f(i)), date = i => new Date(start + i * 864e5).toISOString().slice(0, 10), days = (n, time, from) => many(n, i => date((from || 0) + i) + time);
  const firsts = ["2026-10-01", "2026-11-01", "2026-12-01"], lasts = ["2026-10-31", "2026-11-30", "2026-12-31"], steps = (n, minutes, from) => many(n, i => new Date(start + ((from || 0) + i * minutes) * 6e4).toISOString()), and = (all, time) => all.map(d => d + time);
  const quarter = "1 October 2026 to 31 December 2026", clocks = ["2026-10-23T22:00:00Z", "2026-10-24T22:00:00Z", "2026-10-25T23:00:00Z", "2026-10-26T23:00:00Z", "2026-10-27T23:00:00Z"];
  [["noon", days(5, " 12:00"), 5, "1 to 5 October 2026"], ["11:00", days(5, " 11:00"), 5, "1 to 5 October 2026"], ["23:59:59", days(5, " 23:59:59"), 5, "1 to 5 October 2026"], ["a job at 10:05", days(5, "T10:05:00Z"), 5, "1 to 5 October 2026"], ["a job at 20:05", days(5, "T20:05:00Z"), 5, "1 to 5 October 2026"], ["24:00", days(3, " 24:00"), 3, "2 to 4 October 2026"],
    ["midnight in Berlin, without a zone", days(5, " 23:00", 30), 5, "1 to 5 November 2026"], ["midnight in New Zealand", days(5, "T11:00:00Z", 30), 5, "1 to 5 November 2026"], ["seconds since 1970, with the change of the clocks", ["1792879200", "1792969200", "1793055600"], 3, "25 to 27 October 2026"], ["seconds since 1970 in New Zealand", ["1793444400", "1793530800"], 2, "1 to 2 November 2026"], ["days of a spreadsheet at noon", ["46296.5", "46297.5"], 2, "1 to 2 October 2026"],
    ["days with a gap", [date(0), date(1), date(3)], 4, "1 to 4 October 2026"], ["days with their end", many(4, i => [clocks[i], clocks[i + 1]]), 4, "24 to 27 October 2026"], ["days with their last second", many(4, i => [clocks[i], clocks[i + 1].replace(/T2(.):00:00/, (x, h) => "T2" + (h - 1) + ":59:59")]), 4, "24 to 27 October 2026"],
    ["a month in one row", [["2026-09-30T22:00:00Z", "2026-10-31T23:00:00Z"]], 31, "1 to 31 October 2026"], ["a month to its last second", [["2026-10-01T00:00:00Z", "2026-10-31T23:59:59Z"]], 31, "1 to 31 October 2026"], ["days from 00:00 to 23:59", many(4, i => [date(i) + " 00:00", date(i) + " 23:59"]), 4, "1 to 4 October 2026"],
    ["months at noon", and(firsts, " 12:00"), 92, quarter], ["months at noon UTC", and(firsts, "T12:00:00Z"), 92, quarter], ["months at noon in Berlin", ["2026-11-01T11:00:00Z", "2026-12-01T11:00:00Z"], 61, "1 November 2026 to 31 December 2026"], ["months in New Zealand", ["2026-04-30T12:00:00Z", "2026-05-31T12:00:00Z", "2026-06-30T12:00:00Z"], 92, "1 May 2026 to 31 July 2026"],
    ["last days of months at 00:00", and(lasts, " 00:00"), 92, quarter], ["last days of months at 23:59:59", and(lasts, " 23:59:59"), 92, quarter], ["last days of months at 23:59 UTC", and(lasts, "T23:59Z"), 92, quarter], ["last days of months at 11:59 pm", and(lasts, " 11:59 pm"), 92, quarter], ["weeks", [date(4), date(11), date(18)].map(d => d + " 23:59:59"), 21, "5 to 25 October 2026"],
    // Less than a day apart, the rows are hours or an even part of one.
    ["hours", steps(24, 60), 1, "1 October 2026"], ["hours in India", steps(24, 60, 18.5 * 60), 1, "2 October 2026"], ["half hours", steps(48, 30), 1, "1 October 2026"], ["quarters of an hour", steps(96, 15), 1, "1 October 2026"], ["ten minutes", steps(6, 10, 540), 1 / 24, "60 minutes on 1 October 2026"], ["five minutes", steps(288, 5), 1, "1 October 2026"], ["six hours, one hour long", steps(4, 360), 19 / 24, "19 hours on 1 October 2026"],
    ["hours with their end", many(25, i => [steps(26, 60, 600)[i], steps(26, 60, 600)[i + 1]]), 25 / 24, "1 to 2 October 2026"], ["seven minutes are no part of an hour", steps(3, 7), 14 / 1440, "14 minutes on 1 October 2026"], ["hours that begin at 10:05", steps(3, 60, 605), 125 / 1440, "2 hours on 1 October 2026"],
    // Single requests are neither.
    ["requests 25 hours apart", ["2026-10-01 10:00:07", "2026-10-02 11:00:07"], 25 / 24, "1 to 2 October 2026"], ["requests 25 hours apart, with a part of a second", ["2026-10-01 10:00:00.123", "2026-10-02 11:00:00.123"], 25 / 24, "1 to 2 October 2026"], ["requests 21 hours apart", ["2026-10-01 10:00", "2026-10-02 07:00"], 22 / 24, "22 hours on 1 October 2026"], ["three requests, two of them on one day", ["2026-10-01 10:00", "2026-10-01 11:00", "2026-10-02 10:00"], 25 / 24, "1 to 2 October 2026"]]
    .forEach(([what, cells, length, words]) => { const p = page.periodOf(cells.map(c => Array.isArray(c) ? { date: c[0], end: c[1] } : { date: c }), "date", Array.isArray(cells[0]) ? "end" : ""); t.near((p.to - p.from) / 864e5, length, what); t.same(page.periodWords(p), words, what); });
  // One row alone has a length only where its column says so.
  t.same(["date", "Month", "Week"].map(date => { const p = page.periodOf([{ [date]: "2026-10-31 23:59:59" }], date, ""); return (p.to - p.from) / 864e5; }), [0, 31, 7], "one row");
});

/* --------------------------------------------------------------- usage */
const imported = (name, per) => { const f = page.readUsage(typeof name === "string" ? fixture(name) : name.text), s = page.summarise(f.rows, f.mapping); return { f, s, uses: s.lines.map(l => page.useFromLine(l, page.matchModel(l.model).model, s.days, per || 300)) }; };
const lineOf = l => [l.model, l.group, l.input, l.cached, l.output, l.requests], useOf = u => [u.name, u.model, u.task, u.tokens_in, u.tokens_out, u.requests, Number(u.cache.toFixed(6))];
test("Provider usage files are read as documented", t => {
  const o = imported("openai-completions.json");
  t.same([o.f.source, o.s.days], ["OpenAI", 2], "OpenAI: two daily buckets");
  t.same(o.s.lines.map(lineOf), [["gpt-5.6-terra", "", 900000, 0, 2700000, 900], ["gpt-4o-mini-2024-07-18", "", 8000000, 5000000, 1600000, 8000]], "OpenAI: cached tokens are part of the input");
  t.same(page.summarise(o.f.rows, Object.assign({}, o.f.mapping, { cached_inside: false })).lines.map(lineOf), [["gpt-5.6-terra", "", 900000, 0, 2700000, 900], ["gpt-4o-mini-2024-07-18", "", 13000000, 5000000, 1600000, 8000]], "OpenAI: the person may say that the cached tokens stand beside the input");
  t.same(o.uses.map(useOf), [["gpt-5.6-terra", "GPT-5.6 Terra", "R", 1000, 3000, 13697, 0], ["gpt-4o-mini-2024-07-18", "GPT-4o mini", "S", 1000, 200, 121750, 0.625]], "OpenAI: scaled to a month of 30.4375 days");
  const a = imported("anthropic-usage-report.json");
  t.same([a.f.source, a.s.days], ["Anthropic", 2], "Anthropic usage report");
  t.same(a.s.lines.map(lineOf), [["claude-opus-5", "", 2000000, 1200000, 400000, 0], ["claude-haiku-4-5-20251001", "", 1200000, 0, 90000, 0]], "Anthropic: cache reads and cache writes are added to the input");
  t.same(a.uses.map(useOf), [["claude-opus-5", "Claude Opus 5", "S", 1500, 300, 20292, 0.6], ["claude-haiku-4-5-20251001", "Claude Haiku 4.5", "S", 4000, 300, 4566, 0]], "Anthropic: no request count, so 300 output tokens each");
  const b = imported("anthropic-analytics.json");
  t.same([b.f.source, b.s.days, b.s.skipped.no_output, b.s.lines.map(lineOf)], ["Anthropic", 2, 1, [["claude-sonnet-5", "", 8000000, 5500000, 1600000, 8000]]], "Anthropic analytics");
  t.same(b.uses.map(useOf), [["claude-sonnet-5", "Claude Sonnet 5", "S", 1000, 200, 121750, 0.6875]], "Anthropic analytics, use case");
  t.same(page.mappingFor(["uncached_input_tokens", "cache_read_input_tokens", "output_tokens", "model"], "Anthropic"), { model: "model", input: ["uncached_input_tokens"], written: [], cached: "cache_read_input_tokens", cached_inside: false, output: "output_tokens", requests: "", each_row: false, start: "starting_at", end: "ending_at", group: "" }, "Anthropic: the fields by their documented names, and the input in the first column");
  const sorted = page.mappingFor(["input_audio_tokens", "input_cached_tokens", "input_tokens", "model", "num_model_requests", "output_audio_tokens", "output_tokens", "project_id"], "OpenAI");
  t.same([sorted.input, sorted.output, sorted.requests, sorted.group], [["input_tokens"], "output_tokens", "num_model_requests", ""], "OpenAI: the totals, whatever stands before them");
  const quiet = JSON.parse(fixture("openai-completions.json")), next = Math.max(...quiet.data.map(d => d.end_time)); quiet.data.push(Object.assign({}, quiet.data[0], { start_time: next, end_time: next + 86400, results: [] }));
  const calm = imported({ text: JSON.stringify(quiet) }).s; t.same([calm.days, calm.skipped], [3, { other_operations: 0, no_output: 0, rows: [] }], "a day without use is a day of the period and no row that was left out");
  t.same([true, false, "true", undefined].map(has_more => page.readUsage(JSON.stringify(Object.assign(JSON.parse(fixture("openai-completions.json")), { has_more }))).more), [true, false, false, false], "a report says whether more pages follow");
  // Energy is linear in tokens, so the monthly total does not depend on how the requests are cut.
  const monthly = [100, 300, 4000].map(per => page.evaluate(imported("anthropic-usage-report.json", per).uses[0]).result.energy_month_kwh);
  monthly.forEach(x => t.near(x, monthly[0], "monthly energy without a request count", 2e-3));
});
test("Traces count every model call once", t => {
  const o = imported("otlp-traces.json");
  t.same([o.f.source, o.s.skipped], ["OpenTelemetry", { other_operations: 3, no_output: 1, rows: [] }], "agent, tool and embedding spans are left out");
  t.same(o.s.lines.map(lineOf), [["gpt-5.6-terra-2026-07-09", "support-bot", 2400, 1800, 700, 2], ["gpt-5.6-luna", "ticket-router", 720, 0, 100, 2]], "one line per service and model");
  t.near(o.s.days, 2, "days", 1e-4); t.same(o.uses.map(u => u.name), ["support-bot (gpt-5.6-terra-2026-07-09)", "ticket-router (gpt-5.6-luna)"], "names");
  t.same(page.otelAttributes([["a", { stringValue: "x" }], ["b", { intValue: "300" }], ["c", { doubleValue: 1.5 }], ["d", { boolValue: true }], ["e"]].map(([key, value]) => ({ key, value }))), { a: "x", b: 300, c: 1.5, d: true, e: undefined }, "every type of attribute");
  t.same([page.mappingFor(["gen_ai.usage.input_tokens", "gen_ai.usage.cache_creation.input_tokens", "gen_ai.usage.output_tokens"], "OpenTelemetry").written, page.mappingFor(["input_tokens", "output_tokens"], "OpenAI").written], [["gen_ai.usage.cache_creation.input_tokens"], []], "the tokens written to the cache, which decide whether the page asks about them");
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
  // Other programs use other names for the same three counts.
  ["model,inputTokens,outputTokens,cacheCreationTokens,cacheReadTokens", "Model,Input Tokens,Output Tokens,Cache Creation Tokens,Cache Read Tokens", "Model,Input tokens (without cache write),Output tokens,Cache write tokens,Cache read tokens", "Model,Input Tokens (without cache write),Output tokens,Input Tokens (with cache write),Cache read tokens",
    "model,uncached_input_tokens,output_tokens,cache_creation_input_tokens,cache_read_input_tokens"].forEach(head => own(head, "claude-opus-5,1000,500,200,300", head, ["claude-opus-5", "", 1500, 300, 500, 0]));
  own("starting_at,model,uncached_input_tokens,output_tokens,cache_creation_input_tokens,cache_read_input_tokens", "2026-11-01,claude-opus-5,1000,500,200,300", "the report of Anthropic with one column of written tokens", ["claude-opus-5", "", 1500, 300, 500, 0]);
  // prompt_tokens holds all of the input. A column with the total settles it for any name, and more cached tokens than input do too.
  const gateway = (names, cells, want) => own("model," + names + ",cache_creation_input_tokens,cache_read_input_tokens,completion_tokens", "claude-opus-5," + cells, names + " " + cells, ["claude-opus-5", ""].concat(want, 500, 0));
  gateway("prompt_tokens", "1000,200,300,500", [1000, 300]); gateway("prompt_tokens", "1000,200,3000,500", [4200, 3000]); gateway("prompt_tokens,total_tokens", "1000,1500,200,300,500", [1000, 300]); gateway("prompt_tokens,total_tokens", "1000,2000,200,300,500", [1500, 300]);
  gateway("input_tokens,total_tokens", "1000,1500,200,300,500", [1000, 300]); gateway("input_tokens,total_tokens", "1000,2000,200,300,500", [1500, 300]); gateway("input_tokens,total_tokens", "1000,2100,200,300,500", [1500, 300]); gateway("input_tokens,tokens_total", "100,600,200,300,500", [600, 300]);
  own("model,input_tokens,cached_tokens,output_tokens,total_tokens,requests", "gpt-5.6-terra,1000,800,500,2300,2", "a total that counts the cached tokens beside the input", ["gpt-5.6-terra", "", 1800, 800, 500, 2]);
  ["Input tokens (excl. cached)", "Input tokens (excluding cache)", "Input tokens (not cached)", "Input tokens (non-cached)", "Input tokens (no cache)", "Uncached input tokens", "Fresh input tokens", "prompt_cache_miss_tokens"].forEach(head =>
    own("Model," + head + ",Cached tokens,Output tokens,Requests", "gpt-5.6-terra,2000,800,500,1", head, ["gpt-5.6-terra", "", 2800, 800, 500, 1]));
  own("model,prompt_tokens,prompt_cache_hit_tokens,prompt_cache_miss_tokens,completion_tokens", "deepseek-chat,2800,800,2000,500", "hits and misses beside their sum", ["deepseek-chat", "", 2800, 800, 500, 0]);
  // The person decides in the end. Both answers are one step apart.
  const both = page.usageOf(page.parseCSV("model,input_tokens,cache_write_tokens,cache_read_tokens,output_tokens\nclaude-opus-5,1000,200,300,500\n")); t.same([true, false].map(inside => page.summarise(both.rows, Object.assign({}, both.mapping, { cached_inside: inside })).lines[0].input), [1000, 1500], "the same table with the cached tokens inside the input and beside it");
  t.same(page.inputParts({ input: ["a", "b"], written: ["b"], cached: "c", cached_inside: false }), ["a", "b", "c"], "no column counts twice");
  // A share or a rate of cached tokens is no number of tokens, and neither is an average or a limit.
  ["cache_hit_rate", "Cache hit rate", "Cached share", "Cached tokens (%)", "cached_ratio", "Cached tokens in percent"].forEach(head => own("model,input_tokens," + head + ",output_tokens,requests", "gpt-5.6-terra,1000,0.35,500,1", head, ["gpt-5.6-terra", "", 1000, 0, 500, 1]));
  ["max_input_tokens,max_output_tokens", "Avg input tokens per request,Avg output tokens per request", "Average input tokens,Average output tokens", "Input tokens per request,Output tokens per request", "input_token_limit,output_token_limit", "Input tokens per second,Output tokens per minute"].forEach(heads => {
    own("model," + heads + ",input_tokens,output_tokens,requests", "gpt-5.6-terra,40,96,1000,500,2", heads + " before the totals", ["gpt-5.6-terra", "", 1000, 0, 500, 2]); t.same(page.mappingFor(("model," + heads + ",requests").split(","), "Table").output, "", heads + " alone are no totals"); });
  const isRequests = c => page.mappingFor(["model", c], "Table").requests === c; t.same([["requests_per_month", "Requests/month", "number_of_requests", "Requests (last 30 days)", "Requests (past 7 days)", "Requests (2026)"], ["Requests (failed)", "Requests per minute", "Request ID"]].map(all => all.map(isRequests)), [[true, true, true, true, true, true], [false, false, false]], "the column of requests");
  // Rows that add up others are left out, whatever their label and wherever the model stands.
  const totals = (text, what, want, left) => { const x = imported({ text }).s; t.same([x.days, x.lines.map(lineOf), x.skipped.rows.length], [2, want, left === undefined ? 1 : left], what); }, two = [["", "", 150000, 0, 60000, 300]], three = [["gpt-5.6-terra", "", 150000, 0, 60000, 300]];
  ["Total", "Totals", "TOTAL:", "Grand total", "Subtotal", "Sub-total", "Sum", "Summe", "Gesamt", "Gesamtsumme"].forEach(label => totals("Date,Requests,Input tokens,Output tokens\n2026-11-01,100,50000,20000\n2026-11-02,200,100000,40000\n" + label + ",300,150000,60000\n", "a row called " + label, two));
  totals("Date,Model,Requests,Input tokens,Output tokens\n2026-11-01,gpt-5.6-terra,100,50000,20000\n2026-11-02,gpt-5.6-terra,200,100000,40000\nTotal,,300,150000,60000\n", "a total without a model", three); totals("Date,Model,Requests,Input tokens,Output tokens\n2026-11-01,gpt-5.6-terra,100,50000,20000\n2026-11-02,gpt-5.6-terra,200,100000,40000\n,Total,300,150000,60000\n", "a total in the column of the models", three);
  ["Total for November", "Total 2026", "Total (USD)", "Totals per model", "Sum of all days"].forEach(label => totals("Requests,Day,Input tokens,Output tokens\n100,2026-11-01,50000,20000\n200,2026-11-02,100000,40000\n300," + label + ",150000,60000\n", label + " in the second column", two));
  t.same(imported({ text: "Project,Input tokens,Output tokens\nTotal care,1000,500\nSum-Up bot,10,5\nSummary,10,5\n" }).s.skipped.rows, [], "names that begin like a total, without a model"); t.same(imported({ text: "Type,Input tokens,Output tokens\nTotal,1000,500\nTotal,10,5\n" }).s.lines.map(l => l.output), [505], "where every row is a total, they are what there is");
  totals("Service,Date,Model,Requests,Input tokens,Output tokens\nTotal care,2026-11-01,gpt-5.6-terra,100,50000,20000\nSummary bot,2026-11-02,gpt-5.6-terra,200,100000,40000\n", "names that begin like a total", [["gpt-5.6-terra", "Summary bot", 100000, 0, 40000, 200], ["gpt-5.6-terra", "Total care", 50000, 0, 20000, 100]], 0);
  t.same(imported({ text: JSON.stringify({ model: "gpt-5.6-terra", input_tokens: 20, output_tokens: 1, requests: 1 }) }).s.lines.map(lineOf), [["gpt-5.6-terra", "", 20, 0, 1, 1]], "a file with a single object, whose answer is one token long");
  t.same(imported({ text: "model,input_tokens,cached_tokens,output_tokens,requests\ngpt-5.6-terra,9000,0,500,2\ngpt-5.6-luna,1000,3000,500,2\n" }).uses.map(u => u.cache), [0, 1], "no more than all of the input comes from the cache");
  t.same([Infinity, NaN, null, undefined, true, "", "x", "1,250"].map(n => page.countReader([{ n }], ["n"])({ n }, "n")), [0, 0, 0, 0, 0, 0, 0, 1250], "a count that is no number is none");
  t.same(page.readUsage("model,output_tokens,requests\ngpt-5.6-terra,400,1\n").more, false, "a table has no further pages");
  const few = imported({ text: "model,output_tokens,requests\ngpt-5.6-terra,400,1000\n" }), short = page.useFromLine(few.s.lines[0], "GPT-5.6 Terra", 30.4375, 300);
  t.same([short.tokens_in, short.tokens_out, short.cache, short.requests], [0, 1, 0, 1000], "no input, and less than one output token per request");
  const per = (line, days) => { const u = page.useFromLine(Object.assign({ model: "", group: "" }, line), "GPT-5.6 Terra", days, 300); return [u.tokens_in, u.tokens_out, u.cache, u.requests]; }, month = 365.25 / 12;
  t.same([per({ input: 100, cached: 0, output: 900, requests: 1 }, month), per({ input: 1, cached: 1, output: 900, requests: 0 }, month), per({ input: 50, cached: 10, output: 100, requests: 7 }, 3), per({ input: 50, cached: 10, output: 100, requests: 1 }, 92), per({ input: 500, cached: 0, output: 1000, requests: 10 }, 3)],
    [[100, 900, 0, 1], [0.3, 300, 1, 3], [7.1, 14.3, 0.2, 71], [50, 100, 0.2, 0.331], [50, 100, 0, 101]], "one request, no count of requests, and other periods than a month");
  t.same(page.readUsage("when;what;how many, about\n2026-11-01;Acme LM 7;5\n").rows.slice(), [{ when: "2026-11-01", what: "Acme LM 7", "how many, about": "5" }], "the separator that is most frequent, where no heading is known");
  const u = page.readUsage(fixture("unknown-table.csv"));
  t.same([u.source, u.mapping.model, u.mapping.output, u.rows[0].service], ["Table", "name", "", "Search, internal"], "columns that nobody can guess stay open, and the cells tell which one names the model");
  const map = Object.assign({}, u.mapping, { model: "name", output: "completion", input: ["prompt"], requests: "count", start: "when", group: "service" }), x = page.summarise(u.rows, map);
  t.same([x.days, x.lines.map(lineOf)], [2, [["Acme LM 7", "Search, internal", 200000, 0, 50000, 500], ["GPT-5.6 Terra", "Drafting", 50000, 0, 25000, 50]]], "a table with columns named by hand");
});
test("A heading may name a unit, and a price is no count", t => {
  const row = (heads, cells) => { const u = page.usageOf(page.parseCSV(heads.map(h => '"' + h + '"').join(",") + "\n" + cells.join(",") + "\n")); return page.summarise(u.rows, u.mapping).lines.map(lineOf)[0]; };
  const base = ["Model", "Input tokens", "Output tokens"], k = 1000, m = 1000000;
  const requests = (head, times) => t.same(row(base.concat(head), ["gpt-5.6-terra", 5000000, 900000, 12]), ["gpt-5.6-terra", "", 5000000, 0, 900000, 12 * times], "a column called " + head);
  ["Requests", "Number of requests", "Total number of requests", "Total API calls", "LLM calls", "requests_total", "num_requests", "Requests per month", "Monthly requests", "Requests / month"].forEach(h => requests(h, 1));
  ["Requests (thousands)", "Requests, thousands", "Requests in thousands", "Requests (k)", "Requests [k]", "Requests k", "requests_k", "requests_thousands", "Requests/thousands", "Thousands of requests", "Thousand requests", "Requests (x 1,000)", "Requests x1000",
    "Requests '000", "Requests (000s)", "Requests (Tsd.)", "Number of requests (thousands)", "API calls (thousands)", "Requests per month (thousands)", "Requests (’000)", "Requests (000's)", "Requests (in Tausend)", "Requests in Tsd.", "Requests (×1000)", "Requests (*1000)", "Requests (10^3)", "Requests (1e3)", "Requests (1k)",
    "Requests (1 000)", "requests_in_k", "Requests 2026 (k)", "Requests (2026) in thousands", "Requests (k) per month", "Requests in thousands per month", "requests_k_per_month", "Requests, thousands (2026)"].forEach(h => requests(h, k));
  ["Requests (millions)", "Requests in millions", "Requests (M)", "Requests (mn)", "Million requests", "Total requests (millions)", "Requests (x 1,000,000)", "Requests (1,000,000)", "Requests in 1,000,000", "Requests ('000,000)", "Requests (000,000)", "Requests (1.000.000)", "Requests (in Mio.)", "Requests (Millionen)", "Requests (mln)",
    "Requests (MM)", "Requests (1e6)"].forEach(h => requests(h, m));
  ["Requests (billions)", "Requests (bn)", "Requests (B)", "Requests (Mrd.)", "Billion requests", "Requests in 1,000,000,000"].forEach(h => requests(h, 1e9));
  const tokens = (heads, cells, want, what) => t.same(row(["Model"].concat(heads), ["gpt-5.6-terra"].concat(cells)), ["gpt-5.6-terra", ""].concat(want), what || heads.join(" and "));
  tokens(["Output tokens in thousands", "Input tokens in thousands", "Requests"], [900, 5000, 7], [5000000, 0, 900000, 7]);
  tokens(["Tokens (output)", "Tokens (input)", "Calls"], [900, 5000, 7], [5000, 0, 900, 7]);
  tokens(["Input tokens (millions)", "Cached tokens (thousands)", "Output tokens (k)", "Requests"], [1.5, 700, 300, 7], [1500000, 700000, 300000, 7], "cached tokens in a smaller unit are still a part of the input");
  // What a token costs is written with the same words as how many there are.
  tokens(["USD per 1M input tokens", "USD per 1M output tokens", "Input tokens", "Output tokens", "Requests"], [2, 8, 5000, 900, 7], [5000, 0, 900, 7]);
  tokens(["Input rate per 1,000 tokens", "Output token rate", "Input tokens", "Output tokens", "Requests"], [2, 8, 5000, 900, 7], [5000, 0, 900, 7]);
  tokens(["Input tokens ($)", "Output tokens (€)", "Cached tokens (EUR)", "Input tokens", "Generated tokens", "Requests"], [2, 8, 1, 5000, 900, 7], [5000, 0, 900, 7]);
  [["usd_per_1m_input_tokens", "usd_per_1m_output_tokens"], ["input_tokens_usd", "output_tokens_usd"], ["eur_per_million_input_tokens", "eur_per_million_output_tokens"], ["input_token_rate", "output_token_rate"], ["Input tokens (GBP)", "Output tokens (CHF)"], ["Input token spend", "Output token spend"], ["Input token fee", "Output token fees"]]
    .forEach(heads => tokens(heads.concat("input_tokens", "output_tokens", "requests"), [2, 8, 5000, 900, 7], [5000, 0, 900, 7]));
  // The "in" of tokens_in_k says which tokens these are, and the one of output_tokens_in_k belongs to the unit.
  [["output_tokens_in_k", "input_tokens_in_k", 1000], ["output_tokens_in_thousands", "input_tokens_in_thousands", 1000], ["output_tokens_in_millions", "input_tokens_in_millions", 1000000], ["tokens_out_k", "tokens_in_k", 1000], ["Output tokens (MTok)", "Input tokens (MTok)", 1000000], ["Output (million tokens)", "Input (million tokens)", 1000000]].forEach(([out, into, by]) => tokens([out, into, "requests"], [900, 5000, 7], [5000 * by, 0, 900 * by, 7]));
  // A number that counts people, a limit or a window is no unit.
  const none = ["Model", "input_tokens_cache_write_5m", "cache_creation.ephemeral_1h_input_tokens", "num_model_requests", "Requests (last 30 days)", "Tokens per 1,000 requests", "Network", "Requests (m2)", "Requests per month (2,000 employees)", "Tokens in (average of 1,000 requests)", "Tokens in (1,000 requests)", "Output tokens (max 4,000)", "Output tokens max 4 000", "Output tokens (limit 128,000)", "Input tokens (1M context)",
    "Input tokens, 1M context", "Input tokens (128 k context)", "Requests per month (for 3 million customers)", "Requests for 3 million customers", "Requests (M-series)", "Requests (Team M, Berlin)", "USD per 1M", "Tokens (per million)", "Requests (b)", "requests_b", "Requests (2026)", "Requests 2,000", "Requests 1000", "Output tokens, context 1M", "Users (1,000 seats)", "k", ""];
  none.forEach(h => t.same(page.unitOf(h), 1, "a heading without a unit: " + h));
  t.same(["Requests (thousands)", "Requests (M)", "Requests (bn)"].map(page.unitNote), ["“Requests (thousands)” is read in thousands.", "“Requests (M)” is read in millions.", "“Requests (bn)” is read in billions."], "what is said about a unit");
  // The numbers of a column. One decimal number settles what the point or the comma in the others means, and a cell with a unit of its own needs none.
  const sum = (cells, head) => { const u = page.usageOf(cells.map(c => ({ Model: "gpt-5.6-terra", [head || "Output tokens (millions)"]: c }))); return page.summarise(u.rows, u.mapping).lines[0].output; };
  [[["12.500", "0.350"], 12850000], [["12,500", "0,350"], 12850000], [["12.500", "1.250"], 13750000000], [["1.2M", "300"], 301200000], [["1.5 million tokens", "2"], 3500000], [[1.25, 0.5], 1750000]].forEach(([cells, want]) => t.near(sum(cells), want, "output of " + cells.join(" and "), 1e-9));
  // Counts are whole, so a sign in them groups three digits, and the other sign is a decimal one. The first number is a count of requests, the second one of tokens in thousands.
  const check = (cell, is, not) => "“" + cell + "” is read as " + is + ". Check that it is not " + not + ".";
  const pair = (requests, tokens) => { const u = page.usageOf([{ Model: "gpt-5.6-terra", Requests: requests, "Output tokens (k)": tokens }]), s = page.summarise(u.rows, u.mapping); return [s.lines[0].requests, Math.round(s.lines[0].output), s.doubt]; };
  [["607,219", "119.781", [607219, 119781, ""]], ["607.219", "119,781", [607219, 119781, ""]], ["607,219", "1,250", [607219, 1250000, ""]], ["607.219", "1.250", [607219, 1250000, ""]], ["607219", "119.781", [607219, 119781, check("119.781", "119.781", "119,781")]], ["607219", "119,781", [607219, 119781, check("119,781", "119.781", "119,781")]],
    ["607 219", "119,781", [607219, 119781, ""]], ["607\u202f219", "1\u202f250,5", [607219, 1250500, ""]], ["607'219", "119.781", [607219, 119781, ""]], ["607’219", "1’250", [607219, 1250000, ""]], ["1,234,567", "1.250", [1234567, 1250, ""]], ["1.234.567", "1,250", [1234567, 1250, ""]],
    ["12", "1.250", [12, 1250000, check("1.250", "1,250", "1.25")]], ["12", "1,250", [12, 1250000, check("1,250", "1,250", "1.25")]], ["12", "1,250.5", [12, 1250500, ""]], ["12", "1.250,5", [12, 1250500, ""]], ["12", "2500", [12, 2500000, ""]], ["12", "125", [12, 125000, ""]]].forEach(([requests, tokens, want]) => t.same(pair(requests, tokens), want, requests + " requests and " + tokens + " thousand tokens"));
  [[["1.250", "0.5"], 1.75], [["1.250", "750"], 2000], [["1,250", "0.5"], 1250.5], [["1.250", "0,5"], 1250.5], [["120k", "1.5k"], 121500], [["2.5e3", "1"], 2501]].forEach(([cells, want]) => t.near(sum(cells, "Output tokens"), want, "output without a unit of " + cells.join(" and "), 1e-9));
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
  page.MODEL_BY_KEY.ab1 = "AB1"; t.same(["ab1", "ab1-preview"].map(page.matchModel), [{ model: "AB1", sure: true }, { model: "", sure: false }], "a name of three letters is no beginning of others"); delete page.MODEL_BY_KEY.ab1;
  // A relative of a listed model may be offered, but a person has to agree.
  // Ollama writes the size behind a colon. It has to be the size of the row, and "latest" can have any size.
  const plain = m => m.model.toLowerCase().replace(/ /g, "-"), sized = m => /\d\s*b\b/i.test(m.model), open = page.MODELS.filter(m => m.params_total && !sized(m));
  open.forEach(m => t.same([m.params_total, m.params_total / 10, m.params_total * 3 + 7].map(n => page.matchModel(plain(m) + ":" + n + "b")), [{ model: m.model, sure: true }, { model: "", sure: false }, { model: "", sure: false }], m.model + " with its own size and two others"));
  open.forEach(m => t.same(page.matchModel(plain(m) + ":latest"), { model: m.model, sure: false }, m.model + ":latest"));
  page.MODELS.filter(m => / \d+B$/.test(m.model)).forEach(m => t.same(page.matchModel(plain(m).replace(/-(\d+b)$/, ":$1")), { model: m.model, sure: true }, m.model + " with its size behind a colon"));
  // The plus belongs to the name. "a3b" says how many parameters are active, and nothing about another model.
  page.MODELS.filter(m => /\+$/.test(m.model)).forEach(m => t.same([page.matchModel(plain(m).replace("+", "-plus")), page.matchModel(plain(m).replace("+", "")).sure], [{ model: m.model, sure: true }, false], m.model + " and its name without the plus"));
  page.MODELS.filter(m => /-A\d+B$/i.test(m.model)).forEach(m => { const short = plain(m).replace(/-a\d+b$/, ""), other = page.MODELS.find(x => page.modelKey(x.model) === page.modelKey(short)); t.same(page.matchModel(short), other ? { model: other.model, sure: true } : { model: m.model, sure: false }, short); });
  ["gpt-5-mini", "gpt-4-0613", "o3-mini", "o3-pro", "mistral-large-2411", "claude-opus-4-20250514", "gpt", "whisper-1", "text-embedding-3-small", ""].forEach(k => t.same(page.matchModel(k).sure, false, say(k)));
});

/* --------------------------------------------------------------- lists */
test("The Inventory of the workbook, saved as CSV, is read", t => {
  // Where the sheet leaves the tokens empty, those of the class stand in.
  const usual = code => ({ task: code, tokens_in: page.TASK_ROW[code].tin, tokens_out: page.TASK_ROW[code].tout });
  const want = [make({ name: "Support bot", ...usual("S"), model: "GPT-5.6 Terra", requests: 24000, region: "Germany", facility: "Hyperscale cloud (typical)" }),
    make({ name: "Drafting", model: "Gemma 4 31B", task: "H", tokens_in: 1500, tokens_out: 812.5, requests: 1200, region: "France", facility: "On-premises (legacy)", cache: 0.25, adder: 0.1, market_ci: 41.5, frugality: [true, false, true], evidence: ["Minutes of 4 March", "", ""] }),
    make({ name: "No requests yet", ...usual("L"), model: "Claude Opus 5", requests: null })];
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
  // The time of the processor, so that other programs on the machine make no difference. The slowest of these takes 30 ms.
  const quick = (what, head, cells, want) => {
    const begun = process.cpuUsage(), f = page.readUsage(head + "\n" + cells + "\n");
    if (f.kind === "usage") page.summarise(f.rows, f.mapping).lines.forEach(l => page.matchModel(l.model));
    const used = process.cpuUsage(begun), ms = (used.user + used.system) / 1000;
    t.ok(ms < 300, what + " takes too long", ms + " ms"); t.same(f.kind, want, what);
  };
  const n = 60000, luna = "gpt-5.6-luna", list = "name,model,task_class,tokens_in,tokens_out,requests_per_month";
  quick("a date of digits, blanks and a line break", "model,date,output_tokens", luna + ',"' + "1".repeat(n) + " ".repeat(n) + '\n1",300', "usage");
  quick("a review date of blanks", list + ",review_date", "A,GPT-5.6 Luna,Standard,500,300,1000,\"1" + " ".repeat(n) + 'x"', "list");
  ["(", "[", "excl", "input", "cach", "cached ", "cache ", "un", "no ", "token ", "per ", "price "].forEach(s => quick("a heading of " + s, "model,output_tokens," + s.repeat(n / s.length), luna + ",300,1", "usage"));
  [":", "/", "-0000"].forEach(s => quick("a model name of " + s, "model,output_tokens", '"' + s.repeat(n / s.length) + '\nx",300', "usage"));
  // Digits can be cut into dates in very many ways, and "x" at the end makes none of them right.
  ["1", "20260101", "beta1"].forEach(s => quick("a model name that ends in " + s, "model,output_tokens", "gpt-5-" + s.repeat(180 / s.length) + "x,300", "usage"));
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
  // What a number in a heading counts, when it is not the column.
  [["Tokens in,Tokens out,\"Requests per month (2,000 employees)\"", 1], ["\"Tokens in (average of 1,000 requests)\",\"Tokens out (max 4,000)\",Requests per month (for 3 million customers)", 1], ["Tokens in,Tokens out,Requests per month (x 1000000)", 1000000], ["Tokens in,Tokens out,Requests per month (billions)", 1000000000], ["Tokens (input),Tokens (output),Requests per month (k)", 1000], ["Tokens [in],Tokens [out],Requests per month (in Tsd.)", 1000]]
    .forEach(([heads, by]) => { const u = use("Use case,Model," + heads, "Bot,GPT-5.6 Terra,500,300,12"); t.same([u.tokens_in, u.tokens_out, u.requests], [500, 300, 12 * by], heads); });
  ["\"Requests per month, average of 2026\"", "\"Requests, monthly\"", "Requests: average per month"].forEach(head => t.same(use(base + head, bot + "12").requests, 12, head)); t.same(one("Use case,Model,\"Tokens in, out\",Requests per month", "Bot,GPT-5.6 Terra,500 / 300,12").uses.map(u => [u.tokens_in, u.tokens_out]), [[500, 300]], "both counts in one column with a comma");
  const above = list("AI use cases 2026\n\nTitle;Model name;Typical input tokens (1,000s);Typical output tokens (in thousands);Requests per year, thousands\nBot;GPT-5.6 Terra;0,5;0,3;0,12\n"); t.same([above.kind, above.uses.map(u => [u.name, u.tokens_in, u.tokens_out, u.requests])], ["list", [["Bot", 500, 300, 10]]], "a title above headings that hold another separator");
  t.same(["120k", "120", "0.12M", "1,200"].map(cell => use("Use case,Model,Tokens in,Tokens out,Requests per month (k)", "Bot,GPT-5.6 Terra,500,300,\"" + cell + "\"").requests), [120000, 120000, 120000, 1200000], "a cell with a unit of its own in a column with a unit");
  const shares = (head, cells) => one(base + "Requests per month," + head, cells.map(cell => bot + "10," + cell).join("\n")).uses.map(u => u.cache);
  [["40", "1", "0.5", "0"], ["40", "1", "0"]].forEach((cells, i) => { const f = one(base + "Requests per month,Cached share", cells.map(cell => bot + "10," + cell).join("\n")); t.same([f.uses.map(u => u.cache), f.notes], [[0.4, 0.01, 0.005, 0].filter((x, k) => !i || k !== 2), i ? [] : ["“Cached share” is read in percent."]], "one convention for a whole column, " + cells.join(", ")); });
  [[["40", "1", "0.5", "0"], [0.4, 0.01, 0.005, 0]], [["40%", "1", "0"], [0.4, 0.01, 0]], [["0.76", "0.5", "1", "0"], [0.76, 0.5, 1, 0]], [["0.5%", "0.5"], [0.005, 0.5]]].forEach(([cells, want]) =>
    ["Cached share (%)", "Cached %", "Cached share (percent)", "Cached input (%)"].forEach(head => t.same(shares(head, cells), want, head + " with " + cells.join(", "))));
  // Suppliers state their factor in several units.
  [["Market factor (g/kWh)", 350, []], ["Market factor (kg/kWh)", 0.35, ["g/kWh"]], ["Market-based factor (kg CO2e per kWh)", 0.35, ["g/kWh"]], ["Market factor (t/MWh)", 0.35, ["g/kWh"]], ["Market factor (tCO2e/MWh)", 0.35, ["g/kWh"]], ["Market factor (kg/MWh)", 350, []], ["Market factor", 350, []]].forEach(([head, typed, said]) => {
    const f = one(base + "Requests per month," + head, bot + "10," + typed); t.same([f.uses[0].market_ci, f.notes], [350, said.map(x => "“" + head + "” is converted to " + x + ".")], head);
  });
  t.near(use(base + "Requests per month,Market factor (lb/MWh)", bot + "10,1000").market_ci, 453.59237, "a factor in pounds per MWh");
  // A column that only looks like a field of our own files is not used, and the page says so.
  ["evidence", "inputs", "factors", "commitments", "use_cases", "plan_text"].forEach(head => { const f = one(base + "Requests per month," + head, bot + "10,seen by Ada"); t.same([f.uses, f.notes], [[make({ name: "Bot", model: "GPT-5.6 Terra", requests: 10 })], ["Not used: " + head + "."]], "a column called " + head); });
  const again = one("Use case,Model,model,Tokens in,Tokens out,Requests per month", "Bot,GPT-5.6 Terra,Old bot,500,300,10"); t.same([again.uses[0].model, again.notes], ["GPT-5.6 Terra", ["Not used: model."]], "a second column of the same name");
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
