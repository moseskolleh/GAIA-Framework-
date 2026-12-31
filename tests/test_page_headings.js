/* Tests of how the page reads the headings of a table, word by word, and of
   tables as programs and people really write them.

       node tests/test_page_headings.js

   Every table here has one right reading. Most of them were once read in
   another way, and without a word about it. */
"use strict";
const { page, test, finish, say, make, fixture } = require("./page_test.js");

const START = page.DEFAULTS.model;
const table = (heads, ...rows) => [heads].concat(rows).join("\n") + "\n", quote = h => /[,;]/.test(h) ? '"' + h + '"' : h;
/* What the page makes of a usage table, also where it would first offer a list. */
function usage(text) {
  const f = page.readUsage(text), u = f.kind === "usage" ? f : page.usageOf(f.rows), m = u.mapping, s = page.summarise(u.rows, m);
  const inUse = Array.from(new Set(page.inputParts(m).concat(page.outputParts(m), m.cached, m.requests))).filter(Boolean);
  return { kind: f.kind, lines: s.lines.map(l => [l.model, l.input, l.cached, l.output, l.requests]), days: s.days, rows: s.skipped.rows, doubt: s.doubt, lost: s.lost, map: m,
    group: s.lines.map(l => l.group), left: page.notUsed(u.columns, m, u.rows), strange: inUse.filter(c => !page.headingOf(c).sure), none: s.skipped.no_output };
}
const sums = u => u.lines.reduce((a, l) => a.map((x, i) => x + l[i + 1]), [0, 0, 0, 0]);
/* The one line of a table with a single model: [input, cached, output, requests]. */
const one = text => { const u = usage(text); return u.lines.length === 1 ? u.lines[0].slice(1) : u.lines; };
const list = text => { const f = page.readUsage(text); return f.kind === "list" ? { uses: f.uses, notes: f.notes } : { uses: [], notes: [f.kind] }; };
const figures = u => [u.tokens_in, u.tokens_out, u.requests];

/* ---------------------------------------------------------------- words */
test("Every word of a heading has one meaning", t => {
  // The unit, whether all words are known, and whether the column can be added up at all.
  const all = (unit, sure, never, heads) => heads.forEach(c => { const h = page.headingOf(c); t.same([h.unit, h.sure, h.never], [unit, sure, never], say(c)); });
  all(1, true, false, ["Input tokens", "input_tokens", "inputTokens", "InputTokenCount", "Input-Tokens", "usage.inputTokens.total", "Output tokens (incl. reasoning)", "Input tokens (incl. system prompt)", "Number of requests", "No. of requests", "num_model_requests",
    "Requests per month (2,000 employees)", "Requests (2026)", "Requests (last 30 days)", "requests_last_30_days", "AzureOpenAIRequests", "Azure OpenAI Requests", "ProcessedPromptTokens", "GeneratedTokens", "candidatesTokenCount", "cachedContentTokenCount", "Sum of Input tokens", "Summe von Input tokens", "Input tokens - 5 min", ""]);
  all(1000, true, false, ["Input tokens (in thousands, rounded)", "Input tokens (in thousands, per month)", "Input tokens (in thousands per month)", "Input tokens (in thousands of tokens)", "Input tokens (in k tokens)", "Input tokens (in Tsd., geschätzt)", "Input tokens (1,000 tokens)", "Input tokens (k / mo)", "Input tokens/1000", "Input tokens /1000",
    "Requests (in thousands, per month)", "Requests (k / mo)", "Tokens in / out (k)", "input_tokens_in_k", "tokens_in_k", "inputTokensK", "Input tokens (approx. thousands)", "outputtokens_k"]);
  all(1e6, true, false, ["Input tokens (in million tokens)", "output_tokens_m", "Tokens in in millions", "Tokens in (in Mio.)"]);
  // A unit twice, a number that nobody explains, or a word that is in no list.
  all(1, false, false, ["Requests (429)", "Requests 1000", "Requests 2,000", "Request ID", "Successful requests", "Output tokens per project", "Output tokens (Max plan)", "Output tokens (Pro/Max)", "Output tokens - Claude Max", "Output tokens (limit 200k)", "Output tokens (100% of traffic)", "Output tokens (excl. reasoning)", "Requests per month: plan", "k"]);
  // A price, a share, an average, a limit or a rate.
  all(1, true, true, ["Output tokens, max", "Output tokens: max", "maxOutputTokens", "p95 output tokens", "Requests, peak", "Requests, cost in EUR", "Requests per day, per user", "Requests per month, per user", "Output tokens per user", "Output tokens/request", "Output tokens per req", "Output tokens/s", "Avg. output tokens", "avgOutputTokens", "Cached %", "Input token cost", "USD per 1M input tokens"]);
  all(1, true, false, ["Requests (1,000 seats)", "ephemeral_5m_input_tokens"]); all(1000, true, false, ["Input tokens 1000s", "Total k input tokens", "Input tokens in thousands of tokens"]); all(1, false, false, ["Input tokens b", "Requests in 1k tokens"]);
  all(1000, false, false, ["Input tokens (k) (thousands)"]); all(1, true, true, ["Tokens a request", "Cached tokens per input token"]);
  // Where a word stands decides what it speaks of.
  const says = c => { const h = page.headingOf(c); return Object.keys(h.says).filter(k => h.says[k] && k !== "fill").sort().join(" ") + (h.fresh ? " FRESH" : "") + (h.whole ? " WHOLE" : "") + (h.life ? " LIFE" : ""); };
  [["Input tokens (w/o cache)", "into token FRESH"], ["Input tokens (cache excluded)", "into token FRESH"], ["Input tokens (cached tokens not included)", "into token FRESH"], ["Input tokens net of cache", "into token FRESH"], ["Non-cached input tokens", "into token FRESH"], ["usage.inputTokens.noCache", "into token FRESH"], ["Base input tokens", "fresh into token FRESH"],
    ["prompt_cache_miss_tokens", "cache fresh into token FRESH"], ["Input tokens incl. cached", "into token WHOLE"], ["Input tokens (incl. cache)", "into token WHOLE"], ["Input tokens (cache included)", "into token WHOLE"], ["All input tokens", "into token whole WHOLE"], ["Input tokens, cached", "cache into token"], ["Cache hits & refreshes", "cache read"],
    ["Cache write tokens (5 min)", "cache token write LIFE"], ["cacheWrite5mTokens", "cache token write LIFE"], ["ephemeral1hInputTokens", "cache into token write LIFE"], ["1-hour cache write tokens", "cache token write LIFE"], ["Input (w/ Cache Write)", "cache into write"], ["Input (w/o Cache Write)", "into FRESH"], ["Reasoning output tokens", "out part token"],
    ["Output tokens (for the prompt)", "out token"], ["Input tokens (with cache)", "into token WHOLE"], ["Usage (no. of input tokens)", "into not token"], ["Tokens out / in", "into out token"], ["Out / in tokens", "into out token"], ["Number of tokens in", "into token"], ["Total tokens in", "into token whole WHOLE"],
    ["Tokens in the month", "time token"], ["Tokens in", "into token"], ["Requests per day", "ask other_period time"], ["Requests per month", "ask time"]].forEach(([c, want]) => t.same(says(c), want, say(c)));
  // What is left of a heading without its unit and its brackets.
  [["input_tokens_in_k", "input tokens"], ["tokens_in_k", "tokens in"], ["Output (text) tokens", "output tokens"], ["Output (text (plain) only) tokens", "output tokens"], ["Requests in thousands of requests", "requests"]].forEach(([c, want]) => { const h = page.headingOf(c); t.same([h.plain, h.main], [want, want], say(c)); });
});

/* The field names that providers and gateways document. Some databases keep them in lower case, and others in capitals. */
test("A name in one word is read like the same name with signs between its words", t => {
  const sets = [["modelId", "invocations", "inputTokenCount", "outputTokenCount", "cacheReadInputTokenCount", "cacheWriteInputTokenCount"], ["modelVersion", "requestCount", "promptTokenCount", "candidatesTokenCount", "cachedContentTokenCount"],
    ["model", "requests", "promptTokens", "completionTokens", "cachedTokens"], ["model", "requestCount", "inputTokens", "outputTokens", "cacheReadInputTokens", "cacheCreationInputTokens"], ["modelName", "numRequests", "numInputTokens", "numOutputTokens", "numCachedTokens"],
    ["modelName", "callCount", "inputTokensCount", "outputTokensCount", "cachedInputTokensCount"], ["modelName", "totalRequests", "totalInputTokens", "totalOutputTokens", "totalCachedTokens"], ["llmModel", "apiCalls", "tokensIn", "tokensOut", "tokensCacheRead"]];
  sets.forEach(names => [n => n, n => n.toLowerCase(), n => n.toUpperCase(), n => n.replace(/([A-Z])/g, "_$1").toLowerCase()].forEach(write => {
    const all = names.map(write), m = page.mappingFor(all, "Table"); t.same([m.model, m.requests, m.input, m.output, m.cached, m.written], [all[0], all[1], [all[2]], all[3], all[4], all.slice(5)], all.join());
  }));
  // Only a word whose parts are all known is split.
  t.same(["inputtokencount", "tokensin", "inactive", "timeout", "tokenizer", "noncached".repeat(5), "outputformat", "costperrequest"].map(w => page.headingOf(w).plain), ["input token count", "tokens in", "inactive", "timeout", "tokenizer", "noncached".repeat(5), "outputformat", "cost per request"], "words that stay whole");
});

/* ---------------------------------------------------------------- units */
test("A unit counts, however the heading writes it", t => {
  const two = u => table('Date,Model,Requests,"Input tokens' + u + '","Output tokens' + u + '"', "2026-11-01,model-a,100,1250.5,320.5", "2026-11-02,model-a,120,1100.2,300.1");
  [" (in thousands, rounded)", " (in thousands, per month)", " (in thousands per month)", " (in thousands of tokens)", " (in k tokens)", " (in Tsd., geschätzt)", " (1,000 tokens)", " (k / mo)", "/1000"].forEach(u => t.same(one(two(u)), [2350700, 0, 620600, 220], "Input tokens" + u));
  t.same(one(two(" (in million tokens)")), [2350700000, 0, 620600000, 220], "in million tokens");
  t.same(list(table('Use case,Model,Tokens in,Tokens out,"Requests (in thousands, per month)"', "Bot," + START + ",500,300,12.5")).uses.map(figures), [[500, 300, 12500]], "a unit and a period in one bracket");
  t.same(list(table("Use case,Model,Input tokens in thousands of tokens,Output tokens in k tokens,Requests per month", "Bot," + START + ",1.5,2.5,5000")).uses.map(figures), [[1500, 2500, 5000]], "a unit with its noun, without brackets");
  t.same(one("Date,Model,Requests,Input tokens,Output tokens\n,,,(thousands),(thousands)\n2026-11-01,model-a,100,50.5,20.1\n2026-11-02,model-a,200,100.2,40.3\n"), [150700, 0, 60400, 300], "units in a second row of headings");
  // A power of ten is a unit too. An asterisk before a number multiplies, and any other one marks a field that must be filled in.
  [["x10^6", 1e6], ["×10^6", 1e6], ["10^6", 1e6], ["x 10^6", 1e6], ["*10^6", 1e6], ["x1e6", 1e6], ["1e6", 1e6], ["x10⁶", 1e6], ["10⁹", 1e9], ["x10^3", 1000], ["10³", 1000]].forEach(([u, n]) => t.same([page.unitOf("Input tokens (" + u + ")"), page.headingOf("Input tokens (" + u + ")").sure], [n, true], u));
  t.same(list(table("Use case*,Model*,Tokens in*,Tokens out*,Requests per month* (x10^3)", "Bot," + START + ",500,300,5")), { uses: list(table("Use case,Model,Tokens in,Tokens out,Requests per month", "Bot," + START + ",500,300,5000")).uses, notes: [page.unitNote("Requests per month* (x10^3)")] }, "fields that must be filled in");
  // A cell can have a unit of its own. The signs of the whole table say what its number means.
  const bill = (heads, ...rows) => { const u = usage(table(heads, ...rows)); return [one(table(heads, ...rows)), u.doubt]; };
  t.same([bill("Month;Model;Requests;Input tokens;Output tokens;Cost", "2026-10;model-a;60000;1.250 Mio.;312,5 Mio.;1.234,56 €", "2026-11;model-a;60000;980,5 Mio.;300,0 Mio.;1.100,10 €"), bill("Month,Model,Requests,Input tokens,Output tokens,Cost", '2026-10,model-a,60000,"1,250M",312.5M,"$1,234.56"', '2026-11,model-a,60000,980.5M,300M,"$1,100.10"'),
    bill("Model,Requests,Input tokens,Output tokens", 'model-a,60000,"1,250,000k","312,500k"'), bill("Model;Requests;Input tokens;Output tokens", "model-a;30 Tsd.;1.250,5 Tsd.;4.500 Tsd.")], [[[2230500000, 0, 612500000, 120000], ""], [[2230500000, 0, 612500000, 120000], ""], [[1250000000, 0, 312500000, 60000], ""], [[1250500, 0, 4500000, 30000], ""]], "the table settles the sign");
  t.same([bill("Model,Requests,Input tokens,Output tokens", 'model-a,30k,"18,000k","4,500k"'), bill("Model,Requests,Input tokens,Output tokens", 'model-a,60000,"1,250 M",310 M', "model-a,60000,950 M,300 M"), bill("Model,Requests,Input tokens,Output tokens", "model-a,60000,1.250M,2.310M")],
    [[[18000000, 0, 4500000, 30000], "“18,000k” is read as 18,000,000. Check that it is not 18,000."], [[2200000000, 0, 610000000, 120000], "“1,250 M” is read as 1,250,000,000. Check that it is not 1,250,000."], [[1250000, 0, 2310000, 60000], "“1.250M” is read as 1,250,000. Check that it is not 1,250,000,000."]], "nothing settles the sign, so the page asks");
  t.same(list(table("Use case,Model,Input tokens,Output tokens,Requests per month", "Bot," + START + ',"1,200",300,"1,250k"', "Search," + START + ",900,150,12.5k")).uses.map(u => u.requests), [1250000, 12500], "a unit in the cells of a list");
  // JSON holds numbers. They are as they are, and the unit counts all the same.
  t.same(one(JSON.stringify([{ date: "2026-11-01", model: "model-a", requests: 900, output_tokens_m: 1.125, input_tokens_m: 5 }])), [5000000, 0, 1125000, 900], "millions in JSON");
  t.same(list(JSON.stringify([{ use_case: "Bot", model: START, tokens_in: 500, tokens_out: 300, requests_k: 1.125, "Market factor (kg/kWh)": 0.35 }])).uses.map(u => figures(u).concat(u.market_ci)), [[500, 300, 1125, 350]], "thousands and a grid factor in JSON");
});
test("A number that can be read in two ways is named with both", t => {
  const doubt = (cell, is, not) => "“" + cell + "” is read as " + is + ". Check that it is not " + not + ".";
  const beside = usage(table("Date,Model,Requests,Input tokens (k),Output tokens (k)", '2026-11-01,model-a,3000,"1,250","1,100"', '2026-11-02,model-a,2800,"1,180",950'));
  t.same([sums(beside), beside.doubt], [[2430000, 0, 2050000, 5800], doubt("1,250", "1,250", "1.25")], "1,100 stands beside 950 in its column");
  const german = usage(table("Date;Model;Requests;Input tokens (k);Output tokens (k)", "2026-11-01;model-a;3000;1.250;1.100", "2026-11-02;model-a;2800;1.180;950"));
  t.same([sums(german), german.doubt], [[2430000, 0, 2050000, 5800], doubt("1.250", "1,250", "1.25")], "the same with points");
  // No sign between thousands follows four digits, so 2689.409 settles the others, also when the cached tokens are compared with the input.
  const parts = "Input tokens (thousands);Cached tokens (thousands);Output tokens (thousands)", settled = [2689409, 644758, 201188];
  [["Model;" + parts, "model-a;2689.409;644.758;201.188", 0], ["Model;" + parts + ";Requests", "model-a;2689,409;644,758;201,188;589", 589], ["Model;" + parts + ";Requests", "model-a;689.409;144.758;201.188;1,234", 1234], ["Model;" + parts + ";Total tokens (thousands)", "model-a;689.409;144.758;201.188;2890.597", 0]]
    .forEach(([heads, row, requests]) => { const u = usage(heads + "\n" + row + "\n"); t.same([u.lines[0].slice(1), u.doubt], [(/2.689|2689/.test(row) ? settled : [689409, 144758, 201188]).concat(requests), ""], row); });
  const plan = list(table("Use case,Model,Tokens in,Tokens out,Requests per month (thousands)", 'Support bot,' + START + ',1200,300,"1,250"', 'Search,' + START + ',1500,300,"2,500"'));
  t.same([plan.uses.map(figures), plan.notes.filter(n => /Check/.test(n))], [[[1200, 300, 1250], [1500, 300, 2500]], [doubt("1,250", "1.25", "1,250")]], "a table that writes 1200 without a sign");
});

/* ------------------------------------------------ the lines of the headings */
test("What stands above the headings, or in a second line of them, belongs to them", t => {
  const rows = ["2026-11-01,model-a,100,50.5,20.5,1.2", "2026-11-02,model-a,200,100.5,40.5,2.4"], thousands = [151000, 0, 61000, 300], H = "Date,Model,Requests,Input tokens,Output tokens,Cost";
  // A unit in the line above, in a title, or in the line below. The table is the same each time.
  [[",,,Tokens (k),,", "Date,Model,Requests,Input,Output,Cost"], ["Date,Model,Requests,Tokens (k),,Cost", ",,,Input,Output,USD"], ["Tokens in thousands", "Date,Model,Requests,Input,Output,Cost"], ["All tokens in thousands", "", H], [H, ",,,k,k,USD"], [H, ",,,'000,'000,"], [H, ",,,(thousands),(thousands),(USD)"], [H, ",,,x1000,1000s,"], [H, ",,count,thousands,thousands,USD"]]
    .forEach(heads => t.same(one(table(...heads, ...rows)), thousands, heads.join(" / ")));
  t.same(one(table("Tokens in thousands", H, ...rows)), thousands, "a title gives its unit to headings that have none"); t.same(one(table("Tokens in thousands", H.replace(/tokens/g, "tokens (k)"), ...rows)), thousands, "and only to those");
  // Nobody knows what "figures" are, so the line is named. The cost has no unit of tokens.
  const figures_ = usage(table("Figures in thousands", H, ...rows)); t.same([sums(figures_), figures_.rows], [[151, 0, 61, 300], ["Figures in thousands"]], "a unit of something is named");
  t.same(Object.keys(page.readUsage(table(",,,Tokens (k),,", "Date,Model,Requests,Input,Output,Cost", ...rows)).rows[0]), ["Date", "Model", "Requests", "Input (thousands)", "Output (thousands)", "Cost"], "the unit in the names of the columns");
  t.same(list(table("Use case;Model;Input tokens;Output tokens;Requests per month", ";;tokens;tokens;thousands", "Bot;" + START + ";1200;300;45")).uses.map(figures), [[1200, 300, 45000]], "a second line of units in a list");
  // The same heading twice gets the words above it, or else a number.
  const names = (...lines) => { const u = usage(table(...lines)), all = Object.keys(page.readUsage(table(...lines)).rows[0]); return [all, sums(u), u.left]; };
  t.same(names(",,Tokens,,Cost (USD),", "Month,Model,Input,Output,Input,Output", "2026-10,model-a,18000000,4500000,31.5,63", "2026-11,model-a,18000000,4800000,31.5,67.2"), [["Month", "Model", "Input (Tokens)", "Output (Tokens)", "Input (Cost (USD))", "Output (Cost (USD))"], [36000000, 0, 9300000, 0], []], "tokens beside their cost");
  t.same(names(",OpenAI,,Anthropic,", "Month,Input tokens,Output tokens,Input tokens,Output tokens", "2026-10,18000000,4500000,7000000,1500000"), [["Month", "Input tokens (OpenAI)", "Output tokens (OpenAI)", "Input tokens (Anthropic)", "Output tokens (Anthropic)"], [18000000, 0, 4500000, 0], ["Input tokens (Anthropic)", "Output tokens (Anthropic)"]], "two providers side by side");
  t.same(names("Model,Requests,Input tokens,Output tokens,Requests,Input tokens,Output tokens", "model-a,100,50000,20000,200,100000,40000").slice(1), [[50000, 0, 20000, 100], ["Requests (2)", "Input tokens (2)", "Output tokens (2)"]], "the same headings twice, and nothing above them");
});
test("A table is found below its titles, and a row may be shorter or longer than the headings", t => {
  const H = "Date,Model,Requests,Input tokens,Output tokens", D = ["2026-11-01,model-a,100,50000,20000", "2026-11-02,model-a,200,100000,40000"], want = [[["model-a", 150000, 0, 60000, 300]], 2, []];
  const of = (...lines) => { const u = usage(lines.join("\n") + "\n"); return [u.lines, u.days, u.rows]; }, comma = D.map(r => r + ",");
  t.same(of("LLM usage November 2026", H + ",Comment", ...D), want, "rows without their empty last cell"); t.same(of("LLM usage", H, ...comma), want, "rows that end with a comma"); t.same(of("LLM usage", H + ",,,", ...D.map(r => r + ",,,")), want, "a sheet with empty columns");
  t.same(of(H, ...comma, "", "Model,Input tokens,Output tokens", "model-a,150000,60000"), want.slice(0, 2).concat([["Model", "model-a"]]), "a small table below rows that end with a comma");
  t.same(list(table("AI use cases", "Use case,Model,Tokens in,Tokens out,Requests per month,Notes", "Bot," + START + ",500,300,5000", "Search," + START + ",900,400,7000")).uses.map(figures), [[500, 300, 5000], [900, 400, 7000]], "a list without its empty last cells");
  t.same(of("Usage report", "Company: Acme", "Department: IT", "Period: November 2026", "Prepared by: Ann", "Date: 2026-12-01", "Version: 2", "Status: final", H, ...D), want, "eight lines above");
  // A summary above the rows of each day.
  const models = "abcdefg".split("").map(x => "model-" + x + ",30,3000,900"), days = Array.from({ length: 30 }, (_, i) => "2026-11-" + String(i + 1).padStart(2, "0") + ",model-" + "abcdefg"[i % 7] + ",7,700,210"), both = usage(table("Model,Requests,Input tokens,Output tokens", ...models, "", H, ...days));
  t.same([sums(both), both.days, both.rows.length], [[21000, 0, 6300, 210], 30, 7], "the table with the most rows counts, and the summary is named");
  // Headings that nobody knows, below a title: the person chooses among them.
  t.same(page.usageOf(page.readUsage("LLM usage November 2026\nDatum,Modell,Anfragen,Eingabe,Ausgabe\n" + D.join("\n") + "\n").rows).columns, ["Datum", "Modell", "Anfragen", "Eingabe", "Ausgabe"], "unknown headings below a title");
  // The same table once more, in other words: a sum by hand below an export.
  t.same(of("date,model,requests,input_tokens,output_tokens", ...D, "", "Month,Model,Requests,Input tokens,Output tokens", "2026-11,model-a,300,150000,60000"), want.slice(0, 2).concat([["Month", "2026-11"]]), "other headings in the same order"); t.same(of("date,model,requests,input_tokens,output_tokens", ...D, "", "Month,Model name,Total requests,Total input tokens,Total output tokens", "2026-11,model-a,300,150000,60000"), want.slice(0, 2).concat([["Month", "2026-11"]]), "and in other words");
  t.same(of("model,requests,input_tokens,output_tokens", "model-a,300,150000,60000", "", "Team,Sum of prompt tokens,Sum of generated tokens", "Support,150000,60000"), [[["model-a", 150000, 0, 60000, 300]], null, ["Team", "Support"]], "and with words for the sums");
  // Thousands with commas and without quotation marks move the cells, and the page says so.
  const wide = text => page.readUsage(text).rows.wide; t.same([wide(table(H, "2026-11-01,model-a,1,200,50,000,20,000", "2026-11-02,model-a,2,400,100,000,40,000")), wide(table(H, ...D)), wide(table(H, ...comma))], [2, 0, 0], "rows with more cells than headings");
  t.same([page.wideNote(1), page.wideNote(2)], ["1 row has more cells than the table has headings, so the numbers may stand in the wrong columns.", "2 rows have more cells than the table has headings, so the numbers may stand in the wrong columns."], "the sentence"); t.ok(list(table("Use case,Model,Tokens in,Tokens out,Requests per month", "Bot," + START + ",1,200,300,5000")).notes.indexOf(page.wideNote(1)) >= 0, "also in a list");
  // Markup: bold words in Markdown, and double bars around the headings of Jira. Two bars in another row are an empty cell.
  t.same(list("| **Use case** | **Model** | **Tokens in** | **Tokens out** | **Requests per month** |\n|---|---|--:|--:|--:|\n| **Bot** | " + START + " | 500 | 300 | 5,000 |\n").uses.map(u => [u.name].concat(figures(u))), [["Bot", 500, 300, 5000]], "bold words"); const jira = "||Date||Model||Requests||Input tokens||Output tokens||\n|2026-11-01|model-a|100|50000|20000|\n|2026-11-02|model-a|200|100000|40000|\n";
  t.same([jira, "h2. Usage\n" + jira].map(x => one(x)), Array(2).fill([150000, 0, 60000, 300]), "double bars"); t.same(one("Tokens in|Cached tokens|Requests|Model|Completion tokens|Project|Date\n||(k)||(millions)||\n5000|1000|2|model-a|0.5|Alpha|2026-11-01\n"), [5000, 1000, 500000, 2000], "a row of units with empty cells between them");
});

/* -------------------------------------------------------------- columns */
test("The cache is counted once, in the input or beside it", t => {
  const row = "2026-11-01,model-a,1,", head = "Date,Model,Requests,";
  ["Total input tokens", "Input tokens (total)", "All input tokens", "Input tokens incl. cache"].forEach(h => t.same(one(table(head + h + ",Output tokens,Cache read tokens,Cache write tokens", row + "4300,500,3000,300")), [4300, 3000, 500, 1], h));
  const json = usageObject => one(JSON.stringify([Object.assign({ date: "2026-11-01", model: "model-a" }, usageObject)])), whole = [4300, 3000, 500, 0];
  t.same(json({ usage: { inputTokens: { total: 4300, noCache: 1000, cacheRead: 3000, cacheWrite: 300 }, outputTokens: { total: 500, text: 500, reasoning: 0 } } }), whole, "a total and its parts, one level below");
  t.same(json({ usage: { inputTokens: 4300, inputTokenDetails: { noCacheTokens: 1000, cacheReadTokens: 3000, cacheWriteTokens: 300 }, outputTokens: 500, totalTokens: 4800 } }), whole, "details of the input");
  t.same(json({ usage_metadata: { input_tokens: 4300, output_tokens: 500, total_tokens: 4800, input_token_details: { cache_read: 3000, cache_creation: 300 } } }), whole, "details of the input, written with lines");
  t.same(json({ usage: { input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 3000, cache_creation_input_tokens: 300 } }), whole, "the input without the cache");
  t.same(json({ usage: { input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 3000, cache_creation_input_tokens: 300, cache_creation: { ephemeral_5m_input_tokens: 200, ephemeral_1h_input_tokens: 100 } } }), whole, "written tokens and their two parts");
  // Tokens are written to the cache for five minutes or for an hour. Both count.
  [["Cache write tokens (5 min)", "Cache write tokens (1 hour)"], ["5-minute cache write tokens", "1-hour cache write tokens"], ["cacheWrite5mTokens", "cacheWrite1hTokens"], ["ephemeral5mInputTokens", "ephemeral1hInputTokens"], ["Cache write tokens (5m)", "Cache write tokens (1h)"], ["cache_creation.ephemeral_5m_input_tokens", "cache_creation.ephemeral_1h_input_tokens"], ["5m cache writes", "1h cache writes"]]
    .forEach(([a, b]) => t.same(one(table(head + "Uncached input tokens," + a + "," + b + ",Cache read tokens,Output tokens", row + "1000,200,100,3000,500")), [4300, 3000, 500, 1], a + " and " + b));
  t.same(one(table(head + "Base input tokens,Cache writes,Cache hits & refreshes,Output tokens", row + "1000,300,3000,500")), [4300, 3000, 500, 1], "the words of a price list");
  t.same(one(table(head + "Base input tokens,5m cache writes,1h cache writes,Cache hits & refreshes,Output tokens", row + "1000,200,100,3000,500")), [4300, 3000, 500, 1], "the same with two kinds of writes");
  t.same(one(table(head + "Input tokens incl. cached,Cached tokens,Output tokens", row + "4300,3000,500")), [4300, 3000, 500, 1], "an input that holds the cached tokens");
  ["w/o cache", "net of cache", "less cached", "minus cache", "ohne Cache", "excl. cache", "without cached tokens", "not cached", "non-cached"].forEach(x => t.same(one(table(head + "Input tokens (" + x + "),Output tokens,Cache read tokens", row + "1000,500,3000")), [4000, 3000, 500, 1], x));
  t.same(one(table(head + "Input tokens (incl. cache),Output tokens,Cache read tokens,Cache write tokens", row + "4300,500,3000,300")), [4300, 3000, 500, 1], "an input that holds what is read and written");
  // In a list of use cases the cache is a share. A number of tokens is none, and is named.
  const shares = (heads, ...cells) => { const f = list(table("Use case,Model,Input tokens,Cached input,Output tokens,Requests per month" + heads, ...cells.map((c, i) => "Bot " + i + "," + START + "," + c))); return [f.uses.map(u => u.cache), f.notes]; };
  t.same(shares("", "1000,50,300,5000", "200,80,300,5000"), [[0, 0], ["Not used: Cached input."]], "cached input in tokens"); t.same(shares(",Cached share", "1000,50,300,5000,30%"), [[0.3], ["Not used: Cached input."]], "with a share beside it"); t.same(shares("", "1000,30%,300,5000", "1000,0.3,300,5000")[0], [0.3, 0.3], "cached input as a share");
});
test("Of columns that look alike the right one is used, and the other one is named", t => {
  const pick = (heads, cells, want, left) => { const f = list(table("Use case,Model,Input tokens," + heads.map(quote).join(), "Bot," + START + ",1200," + cells)); t.same([f.uses.map(u => figures(u).slice(1).concat(u.region)), f.notes.filter(n => /^Not used/.test(n))], [[want.concat(want.length < 3 ? page.DEFAULTS.region : [])], left ? ["Not used: " + left + "."] : []], heads.join(" | ")); };
  pick(["Output tokens, max", "Output tokens", "Requests per month"], "8000,300,5000", [300, 5000], "Output tokens, max"); pick(["Output tokens: max", "Output tokens", "Requests per month"], "8000,300,5000", [300, 5000], "Output tokens: max");
  pick(["Output tokens", "Requests, cost in EUR", "Requests per month"], "300,12.5,5000", [300, 5000], "Requests, cost in EUR"); pick(["Output tokens", "Requests per day, per user", "Requests per month"], "300,2,12000", [300, 12000], "Requests per day, per user");
  pick(["Output tokens", "Requests per month, per user", "Users"], "300,40,200", [300, null], "Requests per month, per user"); pick(["Output tokens", "Requests, failed", "Requests per month"], "300,7,5000", [300, 5000], "Requests, failed"); pick(["Output tokens", "Requests, peak", "Requests per month"], "300,70,5000", [300, 5000], "Requests, peak");
  pick(["Input tokens, cached", "Output tokens", "Requests per month"], "900,300,5000", [300, 5000], "Input tokens, cached"); pick(["Output tokens", "Requests per month", "Region, comment", "Region"], "300,5000,see mail,Germany", [300, 5000, "Germany"], "Region, comment"); pick(["Output tokens", "Requests per month", "Name, contact", "Requests per month, estimate"], "300,5000,Ada,4", [300, 5000], "Name, contact, Requests per month, estimate");
  pick(["Output tokens", "Requests per month, estimate", "Volume"], "300,5000,3 TB", [300, 5000], "Volume"); pick(["Output tokens", "Requests per month, average of 2026"], "300,5000", [300, 5000]);
  ["Input tokens / request,Output tokens / request", "Input tokens per request,Output tokens per request", "Tokens per request (input),Tokens per request (output)"].forEach(heads => t.same(list(table("Use case,Model," + heads + ",Requests per month", "Bot," + START + ",1200,300,5000")).uses.map(figures), [[1200, 300, 5000]], heads));
  const mixed = list(table("Use case,Model,Input tokens,Tokens out / in,Requests per month", "Bot," + START + ",1200,300,5000")); t.same([mixed.uses.map(u => u.tokens_in), mixed.notes.pop()], [[1200], "Not used: Tokens out / in."], "a column of two things is not taken for one of them");
  // Totals win over averages, limits and rates in a usage table.
  ["Input tokens/request,Output tokens/request", "Input tokens per req,Output tokens per req", "Input tokens/s,Output tokens/s", "Input tokens per user,Output tokens per user", "Input tokens per day,Output tokens per day", "p95 input tokens,p95 output tokens", "avgInputTokens,avgOutputTokens", "maxInputTokens,maxOutputTokens"].forEach(heads =>
    t.same(one(table("Date,Model,Requests," + heads + ",Input tokens,Output tokens", "2026-11-01,model-a,100,500,200,50000,20000", "2026-11-02,model-a,200,500,200,100000,40000")), [150000, 0, 60000, 300], heads));
  t.same(one(table("Date,Model,Requests,Input tokens,Output tokens (incl. reasoning)", "2026-11-01,model-a,100,50000,20000")), [50000, 0, 20000, 100], "an output that holds the reasoning"); t.same(one(table("Date,Model,Requests,Input tokens,Reasoning output tokens,Output tokens", "2026-11-01,model-a,100,50000,7000,20000")), [50000, 0, 20000, 100], "a part of the output before all of it");
  t.same(["Requests (last 30 days)", "Requests (2026)"].map(h => one(table("Date,Model," + h + ",Input tokens,Output tokens", "2026-11-01,model-a,5,50000,20000"))[3]), [5, 5], "requests of a period");
  t.same([one(table("Date,Model,Requests (429),Requests (200),Input tokens,Output tokens", "2026-11-01,model-a,5,100,50000,20000")), usage(table("Date,Model,Requests (429),Requests (200),Input tokens,Output tokens", "2026-11-01,model-a,5,100,50000,20000")).left], [[50000, 0, 20000, 0], ["Requests (429)", "Requests (200)"]], "requests by the code of their answer");
});
test("A column that speaks of one request, of some requests or of both directions is not mistaken for a sum", t => {
  const rows = (x, y) => ["2026-11-01," + x + ",model-a,50000,20000", "2026-11-02," + y + ",model-a,100000,40000"], asks = h => usage(table("Date," + quote(h) + ",Model,Input tokens,Output tokens", ...rows(123456, 123457))).map.requests;
  ["Request No.", "Request #", "Request number", "request_num", "request_no", "Call No.", "Call #", "Query number", "Invocation number", "request_ms", "Request (ms)", "Request (s)", "call_seconds", "Call minutes", "request_total_ms", "request_hour", "request_month", "request_user", "Request customer", "Request text"].forEach(h => t.same(asks(h), "", h + " counts none"));
  ["Requests", "Request count", "request_count", "No. of requests", "# requests", "#requests", "# of requests", "Number of requests", "Requests (total)", "Request(s)", "Total request count", "COUNT(request_id)", "Request volume", "Requests billed", "Requests (last 24 hours)"].forEach(h => t.same(asks(h), h, h + " counts them"));
  // Only some of the requests hit the cache.
  ["Requests with cache hits", "Requests with cache", "Cached requests"].forEach(h => t.same(one(table("Date,Model," + h + ",Requests,Input tokens,Output tokens", "2026-11-01,model-a,40,100,50000,20000", "2026-11-02,model-a,90,200,100000,40000")), [150000, 0, 60000, 300], h));
  t.same(usage(table("Date,Model,Requests,Cache hits,Input tokens,Output tokens", "2026-11-01,model-a,100,40,50000,20000")).left, ["Cache hits"], "hits may be requests or tokens, so they are named");
  // The sum of both directions is a total. It is neither of them, whatever stands first.
  ["(input + output)", "(in + out)", "(in+out)", "(input and output)", "(in and out)", "(output + input)", "(input & output)", "(input, output)", "(prompt + completion)", ": input + output"].forEach(x => ["Total tokens ", "All tokens ", "Tokens "].forEach(w => { const u = usage(table("Date,Model,Requests," + quote(w + x) + ",Input tokens,Output tokens", "2026-11-01,model-a,100,70000,50000,20000"));
    t.same(sums(u), [50000, 0, 20000, 100], w + x); }));
  // "in" at the end of a heading names the input, whatever stands between it and the tokens.
  ["tokens_used_", "token_count_", "Tokens total ", "Token usage ", "Tokens processed ", "Tokens billed ", "Number of tokens ", "# "].forEach(w => t.same(one(table("Date,Model,Requests," + w + "in" + (w === "# " ? " tokens" : "") + "," + w + "out" + (w === "# " ? " tokens" : ""), "2026-11-01,model-a,100,50000,20000")), [50000, 0, 20000, 100], w + "in"));
  ["Token count (in)", "Tokens per month (in)", "Tokens consumed (in)"].forEach(h => t.same(usage(table("Date,Model,Requests," + h + "," + h.replace("in)", "out)"), "2026-11-01,model-a,100,50000,20000")).lines[0].slice(1), [50000, 0, 20000, 100], h));
  // Texts stand below "input" and "output", and their tokens below headings with a word that nobody knows.
  ["metrics.prompt_tokens,metrics.completion_tokens", "native_tokens_prompt,native_tokens_completion", "gen_ai_input_tokens,gen_ai_output_tokens", "billed_input_tokens,billed_output_tokens", "response.usage.input_tokens,response.usage.output_tokens"].forEach(heads => { const u = usage(table("created,input,output,metadata.model," + heads, "2026-11-01T10:00:00Z,Write a poem,Roses are red,model-a,10,300", "2026-11-02T10:00:00Z,Translate,Gern,model-a,20,100")); t.same([sums(u), u.lost], [[30, 0, 400, 0], []], heads); });
  // What was measured goes before what was billed or expected, and the input before its context.
  [["Billed input tokens", "Input tokens"], ["Estimated input tokens", "usage.prompt_tokens"], ["Context tokens", "Prompt tokens"], ["Query", "Requests"]].forEach(([a, b]) => { const u = usage(table("Date,Model," + a + "," + b + ",Output tokens", "2026-11-01,model-a,7,50000,20000")); t.same([u.map.input[0] || u.map.requests, u.left], [b, [a]], b + " and not " + a); });
  ["Output tokens with reasoning", "Output tokens (with thinking)", "Output tokens (incl. reasoning)"].forEach(h => { const u = usage(table("Date,Model,Requests,Input tokens," + h + ",Total tokens", "2026-11-01,model-a,100,50000,20000,70000")); t.same([sums(u), u.map.thoughts], [[50000, 0, 20000, 100], []], h); });
});
test("The model stands in the column whose cells name models", t => {
  const model = (heads, ...cells) => usage(table("Date," + heads + ",Requests,Input tokens,Output tokens", ...cells.map((c, i) => "2026-11-0" + (i + 1) + "," + c + ",100,50000,20000"))).map.model;
  [["model_api", "responses"], ["model_details", "128k context"], ["model_context", "128000"], ["model_used", "true"], ["model_usage", "0.5"], ["num_models", "1"], ["Models", "2"], ["Azure model", "yes"], ["llm_api", "chat"], ["llm_input", "Write a poem"], ["model_output", "Roses"], ["Model family", "large"], ["model_type", "chat"]].forEach(([h, cell]) => ["model_name", "Model ID", "Model", "response_model"].forEach(own =>
    t.same([model(own + "," + h, START + "," + cell), model(h + "," + own, cell + "," + START)], [own, own], own + " beside " + h)));
  // A name of one's own is in no table, but the model below it is. A date of a version names no model.
  t.same([model("model_name,base_model", "our-model," + START), model("Model name,Model version", START + ",2026-08-06"), model("model_name,model_api", "our-model,responses"), model("Model,fallback_model", START + "," + START)], ["base_model", "Model name", "model_name", "Model"], "names of one's own, versions and a second model");
  // The heading need not speak of a model at all.
  const mixed = (...cells) => usage(table("Label,Requests,Input tokens,Output tokens", ...cells.map(c => c + ",100,50000,20000"))).map.model; t.same([mixed(START, "2026-10", "2026-11"), mixed(START, "our-model", "our-other-model", "a third one"), mixed(START, "a", "b", "c", "d")], ["", "Label", ""], "labels of models above their months, one known name among four, and one among five");
  t.same([model("Deployment name", START), model("request_model", START), model("snapshot_id", START), model("Team", "Support"), model("Team", "Sales,"), model("engine", "our-engine")], ["Deployment name", "request_model", "snapshot_id", "", "", "engine"], "a model below another heading");
  t.same(list(table("Use case,Model(s),Tokens in,Tokens out,# requests per month", "Bot," + START + ",500,300,5000")).uses.map(u => [u.model].concat(figures(u))), [[START, 500, 300, 5000]], "a list with Model(s) and # requests");
});
test("Columns that hold the same thing twice count once", t => {
  const row = "2026-11-01,model-a,1,", head = "Date,Model,Requests,", of = (heads, cells) => { const u = usage(table(head + heads, row + cells)); return [u.lines[0].slice(1, 4), u.left]; };
  t.same(of("Input tokens,Total input tokens,Output tokens", "1000,4000,500"), [[4000, 0, 500], ["Input tokens"]], "the total wins over the shorter heading, which is named");
  t.same(of("Uncached input tokens,cache_creation_input_tokens,cache_write_tokens,Cache read tokens,Output tokens", "1000,300,300,3000,500"), [[4300, 3000, 500], ["cache_write_tokens"]], "two sums of what was written to the cache");
  t.same(of("Uncached input tokens,cache_creation_input_tokens,ephemeral_5m_input_tokens,ephemeral_1h_input_tokens,Cache read tokens,Output tokens", "1000,300,200,100,3000,500"), [[4300, 3000, 500], []], "a sum of written tokens and its two parts");
  t.same(of("Input tokens,Avg cache write tokens per request,Cache read tokens,Output tokens", "1000,50,300,500"), [[1000, 300, 500], []], "an average of written tokens is no sum");
  // A total settles what the input holds, also in a small table and where its parts are rounded.
  t.same(["100,30,50,150", "100,30,50,180", "1000,800,500,2301", "1000,800,500,2000"].map(cells => of("Input tokens,Cached tokens,Output tokens,Total tokens", cells)[0]), [[100, 30, 50], [130, 30, 50], [1800, 800, 500], [1000, 800, 500]], "the total of input and output, with the cached tokens, almost so, and of something else");
  t.same(of("promptTokenCount,candidatesTokenCount,thoughtsTokenCount,thoughts_tokens", "1000,300,200,200"), [[1000, 0, 500], ["thoughts_tokens"]], "thoughts that stand there twice");
  t.same(of("Input,Output,Input tokens of the month,Output tokens of the month", "1,2,1000,500")[0], [1000, 0, 500], "a heading that speaks of tokens wins over a shorter one");
  t.same([of("Input tokens,Cache tokens,Output tokens", "1000,300,500"), of("Cached tokens,Output tokens", "300,500")], [[[1000, 300, 500], []], [[0, 300, 500], []]], "cache tokens, and a table that says nothing about its input");
});
test("The total of a file says whether the reasoning stands beside the output", t => {
  // One tool writes both in its details of the usage, another beside its own columns. The total adds up only one way.
  const seen = (startTime, usageDetails) => ({ startTime, model: "model-a", usageDetails });
  const tool = usage(JSON.stringify([seen("2026-11-01T10:00:00Z", { input: 400, input_cached_tokens: 100, output: 170, output_reasoning_tokens: 30, total: 700 }), seen("2026-11-02T10:00:00Z", { input: 500, input_cached_tokens: 200, output: 200, output_reasoning_tokens: 100, total: 1000 })]));
  t.same([sums(tool), tool.map.thoughts_beside, tool.map.cached_inside], [[1200, 300, 500, 0], true, false], "cached and reasoning tokens beside the others");
  const of = cells => { const u = usage(table("Date,Model,Requests,Input tokens,Cached tokens,Output tokens,Reasoning tokens,Total tokens", "2026-11-01,model-a,1," + cells)); return [sums(u).slice(0, 3), u.left]; };
  t.same(["1000,300,500,200,1500", "1000,300,500,200,1700", "1000,300,500,200,1800", "1000,300,500,200,2000", "1000,300,500,200,9000"].map(of), [[[1000, 300, 500], ["Reasoning tokens"]], [[1000, 300, 700], []], [[1300, 300, 500], ["Reasoning tokens"]], [[1300, 300, 700], []], [[1000, 300, 500], ["Reasoning tokens"]]], "inside, beside the output, beside the input, beside both, and a total of something else");
});
test("A column of words counts nothing", t => {
  const read = text => { const u = usage(text); return [sums(u), u.map.cached, u.map.requests, u.lost]; };
  t.same(read(table("timestamp,model,request,response,input_tokens,output_tokens", "2026-11-01T10:00:00Z,model-a,Write 3 poems,Roses,10,300", "2026-11-02T10:00:00Z,model-a,Translate this,Gern,20,100")), [[30, 0, 400, 0], "", "", []], "the text of a request");
  t.same(read(table("date,model,cached,input_tokens,output_tokens,requests", "2026-11-01,model-a,no,1000,300,1", "2026-11-02,model-a,yes,2000,100,1")), [[3000, 0, 400, 2], "", "requests", []], "cached: yes or no");
  t.same(read(table("date,model,cache_hit,input_tokens,output_tokens", "2026-11-01,model-a,False,1000,300", "2026-11-02,model-a,True,2000,100")), [[3000, 0, 400, 0], "", "", []], "a hit in the cache: true or false");
  t.same(read(table("date,model,input,output,prompt_tokens,completion_tokens", "2026-11-01,model-a,Write a poem,Roses,1000,300")), [[1000, 0, 300, 0], "", "", []], "the texts beside their tokens");
  // Zeros and empty cells are numbers all the same, and one number among words is one.
  t.same(["0", "", "0,n/a", "n/a,7"].map(cells => { const u = usage(table("model,cached_tokens,input_tokens,output_tokens", ...cells.split(",").map(c => "model-a," + c + ",1000,300"))); return [u.map.cached, u.lost]; }), [["cached_tokens", []], ["cached_tokens", []], ["cached_tokens", ["n/a"]], ["cached_tokens", ["n/a"]]], "a column with at least one number, or with none and no word");
  t.same(usage(table("model,input_tokens,output_tokens", "model-a,x,y")).lost, ["x", "y"], "where no other column holds tokens, the words are named");
});

/* ----------------------------------------------------------------- rows */
test("Titles, sums, examples and lines below a table are no use of a model", t => {
  const titled = usage("LLM usage by model, input and output tokens, November 2026\nDate,Model,Requests,Input tokens,Output tokens\n2026-11-01,model-a,100,50000,20000\n2026-11-02,model-a,200,100000,40000\n");
  t.same([titled.lines, titled.days], [[["model-a", 150000, 0, 60000, 300]], 2], "a title that speaks of the same things");
  t.same(list("AI use cases by model, with output tokens, 2026\nUse case,Model,Tokens in,Tokens out,Requests per month\nBot," + START + ",500,300,5000\nSearch," + START + ",900,400,700\n").uses.map(figures), [[500, 300, 5000], [900, 400, 700]], "a title above a list");
  const plain = usage("LLM usage November 2026\nDate,Requests,Input tokens,Output tokens\n2026-11-01,100,50000,20000\n2026-11-02,200,100000,40000\n"); t.same([plain.lines, plain.days], [[["", 150000, 0, 60000, 300]], 2], "a title above a table without a model");
  const both = usage("Date,Model,Requests,Input tokens,Output tokens\n2026-11-01,model-a,100,50000,20000\n2026-11-02,model-a,200,100000,40000\nTotal,model-a,300,150000,60000\nTotal,,330,165000,66000\n");
  t.same([both.lines, both.days, both.rows], [[["model-a", 150000, 0, 60000, 300]], 2, ["Total", "Total"]], "a total for each model, and one for all");
  ["Gesamtergebnis", "Total November", "November total", "Summe November", "Zwischensumme", "Total général", "Sous-total", "Monthly total", "Running total", "Total USD", "Average", "Durchschnitt", "** Total **", "Overall", "Total Nov 2026", "Sum", "TOTAL:"].forEach(label => {
    const u = usage("Date,Requests,Input tokens,Output tokens\n2026-11-01,100,50000,20000\n2026-11-02,200,100000,40000\n" + label + ",300,150000,60000\n"); t.same([u.lines, u.days, u.rows], [[["", 150000, 0, 60000, 300]], 2, [label]], label); });
  const note = usage("Date,Requests,Input tokens,Output tokens\n2026-11-01,100,50000,20000\n2026-11-02,200,100000,40000\n\nExported on 3 November 2026 from the gateway of the team in Berlin,,,\n"); t.same([note.lines, note.days, note.rows], [[["", 150000, 0, 60000, 300]], 2, ["Exported on 3 November 2026 from the gateway of the team in Berlin"]], "a line below the table that holds a date");
  ["Total YTD 2026", "Total MTD", "Summe KW 45", "Summe KW45", "Total W45", "Total Q4", "Total FY26", "Total H2 2026", "Total 11/2026", "Total 01/11/2026 - 30/11/2026", "Total as of 30 Nov 2026", "Summe bis 30.11.2026", "Total model-a", "Total 30 days", "Totaal 2026", "Suma 2026"].forEach(label => {
    const u = usage("Date,Model,Requests,Input tokens,Output tokens\n2026-11-01,model-a,100,50000,20000\n2026-11-02,model-a,200,100000,40000\n" + label + ",model-a,300,150000,60000\n"); t.same([u.lines, u.days, u.rows], [[["model-a", 150000, 0, 60000, 300]], 2, [label]], label + " in the column of the date"); });
  // Without a date the words settle it, or else the numbers: those of a sum are the sum of the rows above it.
  const teams = (...more) => { const u = usage(table("Team,Model,Requests,Input tokens,Output tokens", "Support,model-a,100,50000,20000", "Legal,model-a,210,100000,40000", ...more)); return [u.lines.reduce((s, l) => s + l[4], 0), u.rows]; };
  ["Total for all teams", "Total of all teams", "Total all teams", "Total per team", "Total for Support", "Total for Acme AG", "Total across teams", "Sum over all teams", "Summe aller Teams", "Summe über alle Teams", "Average per team", "Total for the period", "Total 11/2026", "Total period", "Total, all teams"].forEach(label =>
    t.same(teams((/,/.test(label) ? '"' + label + '"' : label) + ",model-a,155,75000,30000"), [310, [label]], label + " whatever the numbers"));
  ["Support total", "EMEA total", "Total EMEA", "Summe Support", "All teams", "All", "Alle", "Σ", "Ø", "Total customer support"].forEach(label => t.same([teams(label + ",model-a,310,150000,60000"), teams(label + ",model-a,310,150200,59800"), teams(label + ",model-a,155,75000,30000"), teams(label + ",,310,,60000")], [[310, [label]], [310, [label]], [465, []], [310, [label]]], label + " with the sums, with rounded ones, with other numbers and with empty cells"));
  const pivot = usage(table("Team,Model,Requests,Input tokens,Output tokens", "Support,model-a,100,50000,20000", ",model-b,210,100000,40000", "Support total,,310,150000,60000", "Legal,model-a,30,7000,900", "Legal total,,30,7000,900", "EMEA total,,340,157000,60900", ",,340,157000,60900"));
  t.same([sums(pivot), pivot.rows], [[157000, 0, 60900, 340], ["Support total", "Legal total", "EMEA total", "340"]], "sums of sums, and a last row without a word");
  const above = usage(table("Date,Model,Requests,Input tokens,Output tokens", "2026-11-01,All models,310,150000,60000", "2026-11-01,model-a,100,50000,20000", "2026-11-01,model-b,210,100000,40000", "2026-11-02,All models,30,7000,900", "2026-11-02,all-mini,10,6000,500", "2026-11-02,model-b,20,1000,400"));
  t.same([sums(above), above.rows, above.lines.length], [[157000, 0, 60900, 340], ["All models", "All models"], 3], "sums above their parts, and a model with such a name");
  // "Average" is the label of a row in its first column and in the column that splits the table. In any other column it is an answer.
  const average = (heads, a, b) => { const u = usage(table(heads, a, b)); return [sums(u), u.rows]; };
  t.same([average("Team,Model,Requests,Input tokens,Output tokens", "Support,model-a,100,50000,20000", "Average,model-a,100,50000,20000"), average("Model,Team,Requests,Input tokens,Output tokens", "model-a,Support,100,50000,20000", "model-a,Average,100,50000,20000"), average("Model,Quality,Requests,Input tokens,Output tokens", "model-a,Good,100,50000,20000", "model-a,Average,100,50000,20000")],
    [[[50000, 0, 20000, 100], ["Average"]], [[50000, 0, 20000, 100], ["Average"]], [[100000, 0, 40000, 200], []]], "where the word average stands");
  // A log of requests with their texts: some of them begin like a label.
  const log = usage('timestamp,prompt,input_tokens,output_tokens\n2026-11-01T10:00:00Z,"Sum of all invoices in this table, please",900,300\n2026-11-01T10:05:00Z,Translate this letter,700,400\n2026-11-01T10:07:00Z,"Total for 2025 and 2026?",800,100\n2026-11-01T10:09:00Z,Summe in Zelle B7 erklaeren,800,100\n2026-11-01T10:12:00Z,Write a poem,100,300\n');
  t.same([sums(log), log.rows], [[3300, 0, 1200, 0], []], "requests that begin with Sum and Total");
  const day = (a, b) => { const u = usage(table("Time,Prompt,Model,Input tokens,Output tokens", a + ",Sum of all requests,model-a,900,300", b + ",Write a poem,model-a,100,300")); return [sums(u).slice(0, 3), u.rows]; };
  t.same([["2026-11-25 10:05", "2026-11-25 10:06"], ["11/25/2026 10:05", "11/25/2026 10:06"], ["25/11/2026 10:05", "25/11/2026 10:06"], ["2026-11-25", "2026-11-26"], ["11/25/2026", "11/26/2026"]].map(([a, b]) => day(a, b)),
    Array(5).fill([[1000, 0, 600], []]), "a row with its own model and date counts, whatever its text says, unless its numbers add up others");
  // A long date is a date, and a long line with a year in it is none.
  const spelled = usage(table("Date,Model,Input tokens,Output tokens", ...["Wednesday, 4", "Thursday, 5"].map(d => '"' + d + ' November 2026 12:00:00 AM UTC +00:00",model-a,500,300'))), below = usage(table("Date,Model,Input tokens,Output tokens", "2026-11-04,model-a,500,300", "* The figures for 2026 leave out the test system,model-a,500,300"));
  t.same([spelled, below].map(u => [sums(u).slice(0, 3), u.days, u.rows]), [[[1000, 0, 600], 2, []], [[500, 0, 300], 1, ["* The figures for 2026 leave out the test system"]]], "more than 40 letters in the column of the date");
  const words = n => "Total " + "tokens ".repeat(9).slice(0, n - 6); t.same([words(60), words(61), "(Total)", "Total (care)", "Total care"].map(x => page.isSum(x.replace(/ $/, "s"))), [true, false, true, true, false], "a label is short, and only words in brackets may be strange");
  // A long table has one number per row, and no page can add that up without help.
  const long = usage("Date,Name,Metric,Value\n2026-11-01,Our model A,Input tokens,50000\n2026-11-01,Our model A,Output tokens,20000\n2026-11-02,Our model A,Input tokens,60000\n2026-11-02,Our model A,Output tokens,30000\n");
  t.same([long.lines, long.none, Object.keys(page.readUsage("Date,Name,Metric,Value\n2026-11-01,Our model A,Input tokens,50000\n2026-11-01,Our model A,Output tokens,20000\n").rows[0])], [[], 4, ["Date", "Name", "Metric", "Value"]], "a cell that reads like a heading is none");
  t.same(list("| Use case | Model | Tokens in | Tokens out | Requests per month |\n|---|---|---|---|---|\n| Support bot | " + START + " | 1,200 | 300 | 5,000 |\n").uses.map(figures), [[1200, 300, 5000]], "a table in Markdown"); t.same(one("| Date | Model | Requests | Input tokens | Output tokens |\n|:--|---|--:|--:|--:|\n| 2026-11-01 | model-a | 100 | 50,000 | 20,000 |\n"), [50000, 0, 20000, 100], "a usage table in Markdown");
});
test("A sum of a week, a month or a quarter is found by its numbers", t => {
  const H = "Date,Requests,Input tokens,Output tokens", of = (heads, ...rows) => { const u = usage(table(heads, ...rows)); return [sums(u), u.days && Math.round(u.days), u.rows]; }, two = ["2026-11-01,30000,18000000,4500000", "2026-11-02,30000,18000000,4800000"], both = [36000000, 0, 9300000, 60000];
  const a = "November 2026,60000,36000000,9300000", b = a.replace("November 2026", "2026-11"); t.same([of(H, a, ...two), of(H, ...two, a), of(H, b, ...two), of(H, ...two, b)], [[both, 2, ["November 2026"]], [both, 2, ["November 2026"]], [both, 2, ["2026-11"]], [both, 2, ["2026-11"]]], "a month above or below its days");
  t.same(of(H, "November 2026,60000,36000000,9400000", ...two), [[72000000, 0, 18700000, 120000], 30, []], "a month with other numbers is a row of its own"); t.same([of(H, "November 2026,60000,36000000,9300000", two[0].replace("30000,18000000,4500000", "60000,36000000,9300000")), of(H, two[0], "2026-12,30000,18000000,4500000")], [[both, 1, ["November 2026"]], [[36000000, 0, 9000000, 60000], 61, []]], "a month beside its only day, and one that follows a day");
  // Excel puts the months, their days and the sum of all into one column.
  const pivot = head => usage([head, "Oct\t60000\t36000000\t9000000", "30-Oct\t30000\t18000000\t4500000", "31-Oct\t30000\t18000000\t4500000", "Nov\t60000\t36000000\t9300000", "01-Nov\t30000\t18000000\t4500000", "02-Nov\t30000\t18000000\t4800000", "Grand Total\t120000\t72000000\t18300000"].join("\n") + "\n");
  [["Row Labels\tSum of Requests\tSum of Input tokens\tSum of Output tokens"], ["Zeilenbeschriftungen\tSumme von Requests\tSumme von Input tokens\tSumme von Output tokens"]].forEach(([h]) => { const u = pivot(h); t.same([sums(u), u.rows], [[72000000, 0, 18300000, 120000], ["Oct", "Nov", "Grand Total"]], h.slice(0, 10)); });
  // Quarters between their months, also one that is not over, and weeks below their days.
  const month = (m, n) => "2026-" + m + "," + n + "," + 600 * n + "," + 150 * n, quarters = [month("07", 10), month("08", 20), month("09", 30), "Q3 2026,60,36000,9000", month("10", 40), month("11", 50), "Q4 2026 to date,90,54000,13500"];
  t.same(of("Month,Requests,Input tokens,Output tokens", ...quarters), [[90000, 0, 22500, 150], 153, ["Q3 2026", "Q4 2026 to date"]], "quarters below their months"); t.same(of("Month,Requests,Input tokens,Output tokens", quarters[3], ...quarters.slice(0, 3), quarters[6], ...quarters.slice(4, 6)), [[90000, 0, 22500, 150], 153, ["Q3 2026", "Q4 2026 to date"]], "quarters above them");
  t.same(of("Week,Requests,Input tokens,Output tokens", ...["2026-11-02,10,6000,1500", "2026-11-09,20,12000,3000", "2026-11-16,30,18000,4500", "2026-11-23,40,24000,6000"], "November 2026,100,60000,15000"), [[60000, 0, 15000, 100], 28, ["November 2026"]], "weeks with their month");
  t.same(of("Period,Requests,Input tokens,Output tokens", "2026-11-01,10,6000,1500", "2026-11-02,20,12000,3000", "Week 1,30,18000,4500", "2026-11-08,30,18000,4500", "2026-11-09,40,24000,6000", "Week 2,70,42000,10500"), [[60000, 0, 15000, 100], 9, ["Week 1", "Week 2"]], "weeks without a date");
  // The parts of a sum need not be the rows next to it: an example, a title or another sum may stand between them.
  t.same(of("Team,Model,Requests,Input tokens,Output tokens", "Support,model-a,100,50000,20000", "Legal,model-a,200,100000,40000", ",,,,", "Both teams,,300,150000,60000"), [[150000, 0, 60000, 300], null, ["Both teams"]], "an empty row above the sum"); t.same(of("Team,Model,Requests,Input tokens,Output tokens", "Support,model-a,100,50000,20000", "Support,model-a,100,50000,20000"), [[100000, 0, 40000, 200], null, []], "two equal rows with a model are two rows");
  // In a list only a clear label without a model is a sum.
  const uses = list(table("Use case,Model,Tokens in,Tokens out,Requests per month", "Bot," + START + ",500,300,45000", "Search," + START + ",900,400,240000", "Total for all teams,,,,285000")); t.same([uses.uses.map(u => u.name), uses.notes], [["Bot", "Search"], ["The row of totals is left out."]], "a list with a sum for all teams");
});
test("A row with a model of its own counts, whatever stands in its date or beside it", t => {
  const H = "Date,Model,Requests,Input tokens,Output tokens", D = ["2026-11-01,model-a,100,50000,20000", "2026-11-02,model-a,200,100000,40000"], of = (heads, ...rows) => { const u = usage(table(heads, ...rows)); return [u.lines.map(l => [l[0], l[4]]), u.days, u.rows]; };
  ["-", "–", "n/a", "N/A", "unknown", "", "?"].forEach(x => t.same(of(H, ...D, x + ",model-b,50,9000,3000", x + ",model-b,60,8000,2000"), [[["model-a", 300], ["model-b", 110]], 2, []], say(x) + " in the column of the date"));
  t.same(of("Month,Model,Requests,Input tokens,Output tokens", "November,model-a,100,50000,20000", "December,model-a,200,100000,40000", "January 2027,model-a,300,150000,60000")[0], [["model-a", 600]], "months without their year");
  // A remark beside a date and a model is no label, and neither is a word that stands in every row.
  ["monthly total", "until 15 November", "total from API", "sum of all keys", "Total", "average load"].forEach(x => t.same(of(H + ",Remark", D[0] + "," + x, D[1] + ","), [[["model-a", 300]], 2, []], "a remark: " + x));
  t.same(of("Date,Model,Aggregation,Requests,Input tokens,Output tokens", "2026-11-01,model-a,Total,100,50000,20000", "2026-11-01,model-a,Average,1,500,200", "2026-11-02,model-a,Total,200,100000,40000", "2026-11-02,model-a,Average,1,500,200"), [[["model-a", 300]], 2, ["Average", "Average"]], "totals and averages of the same days"); t.same(of("Date,Model,Aggregation,Requests,Input tokens,Output tokens", ...D.map(r => r.replace("model-a", "model-a,Total"))), [[["model-a", 300]], 2, []], "totals in every row");
  // Some name their models 4.1, 5 or 17. A number of models in a sum looks the same, and the counts tell the two apart. 1,250 is no model.
  t.same(of("Date,GPT model,Requests,Input tokens,Output tokens", "2026-11-01,4o,100,50000,20000", "2026-11-01,4.1,100,50000,20000", "2026-11-02,5,200,100000,40000"), [[["5", 200], ["4o", 100], ["4.1", 100]], 2, []], "models with a number for a name");
  t.same(of("Model ID,Requests,Input tokens,Output tokens", "17,100,50000,20000", "23,200,100000,40000", "Total,300,150000,60000"), [[["23", 200], ["17", 100]], null, ["Total"]], "numbers for all models, and their sum"); t.same(of("Model ID,Requests,Input tokens,Output tokens", "1017,100,50000,20000", "1023,200,100000,40000", "Total,300,150000,60000"), [[["1023", 200], ["1017", 100]], null, ["Total"]], "long numbers for all models");
  t.same(of("Date,Model,Requests,Input tokens,Output tokens", "2026-11-01,model-a,100,50000,20000", "2026-11-01,model-b,200,100000,40000", "2026-11-01,2,300,150000,60000", "2026-11-02,model-a,100,50000,20000", "2026-11-02,model-b,200,100000,40000", "2026-11-02,2,300,150000,60000"), [[["model-b", 400], ["model-a", 200]], 2, ["2026-11-01", "2026-11-02"]], "the number of models in the sum of a day");
  // A title between two tables with the same headings is no day. Beside a column of months, the one with days says more.
  const blocks = usage(["October 2026", H, "2026-10-30,model-a,100,50000,20000", "2026-10-31,model-a,100,50000,20000", "", "November 2026", H, ...D].join("\n") + "\n"); t.same([sums(blocks), blocks.days, blocks.rows], [[250000, 0, 100000, 500], 4, ["November 2026"]], "a table for each month");
  t.same([of("Month," + H, ...D.map(r => "2026-11," + r)), of("Billing month," + H, ...D.map(r => "2026-11," + r)), of(H + ",Created at", ...D.map(r => r + ",2026-12-05"))], Array(3).fill([[["model-a", 300]], 2, []]), "days beside a month, and beside the day of the export");
});
test("The end of a period is found under the words that name its start", t => {
  const days = (a, b, from, to) => { const u = usage(table(a + "," + b + ",Model,Requests,Input tokens,Output tokens", from + "," + to + ",model-a,60000,36000000,9300000")); return [u.days, u.map.start, u.map.end]; };
  [["Period start", "Period end"], ["period_start", "period_end"], ["Usage start date", "Usage end date"], ["usage_start_time", "usage_end_time"], ["UsageStartDate", "UsageEndDate"], ["Date from", "Date to"], ["Week start", "Week end"], ["Period from", "Period to"], ["Start date", "End date"], ["starting_at", "ending_at"], ["From", "To"], ["Billing period start", "Billing period end"], ["Startdatum", "Enddatum"], ["Start", "End"]]
    .forEach(([a, b]) => { t.same(days(a, b, "2026-11-01", "2026-11-30"), [30, a, b], a + " and " + b); t.same(days(b, a, "2026-11-30", "2026-11-01"), [30, a, b], b + " before " + a); });
  // "Week ending" alone is the date of its row, and an "end" that is no date ends nothing.
  t.same([usage(table("Week ending,Model,Requests,Input tokens,Output tokens", "2026-11-08,model-a,1,500,200", "2026-11-15,model-a,1,500,200")), usage(table("Date,End user,Model,Requests,Input tokens,Output tokens", "2026-11-08,ada,model-a,1,500,200")), usage(table("Date,Endpoint,Model,Requests,Input tokens,Output tokens", "2026-11-08,2026-11-09,model-a,1,500,200"))].map(u => [u.map.start, u.map.end]), [["Week ending", ""], ["Date", ""], ["Date", ""]], "words that end no period");
});
test("A file may hold more than one table, and only one of them counts", t => {
  const H = "Date,Model,Requests,Input tokens,Output tokens", day = (d, m) => "2026-" + (m || 11) + "-0" + d + ",model-a,100,50000,20000", days = n => Array.from({ length: n }, (_, i) => day(i + 1)), of = (...rows) => { const u = usage(rows.join("\n")); return [u.lines, u.days, u.rows]; }, three = [["model-a", 150000, 0, 60000, 300]];
  t.same(of(H, ...days(3), "", "Month,Model,Requests,Input tokens,Output tokens", "2026-11,model-a,300,150000,60000"), [three, 3, ["Month", "2026-11"]], "a sum per month and model below, with as many columns");
  t.same(of("Month,Model,Requests,Input tokens,Output tokens", "2026-11,model-a,300,150000,60000", "", H, ...days(3)), [three, 3, ["2026-11"]], "the same above"); t.same(of(H, ...days(3), "", "Model,Input tokens,Output tokens", "gpt-4o,150000,60000"), [three, 3, ["Model", "gpt-4o"]], "a sum per model below, with digits in the name");
  // The same headings again go on with the same table, as on every page of a long print.
  t.same([of(H, ...days(3), "", H, day(4)), of(H, day(1), "", H, day(2), day(3), day(4))].map(x => x.slice(0, 1).concat(x[2])), [[[["model-a", 200000, 0, 80000, 400]]], [[["model-a", 200000, 0, 80000, 400]]]], "the same headings twice");
  const f = list(table("Use case,Model,Tokens in,Tokens out,Requests per month", "Bot," + START + ",500,300,5000", "", "Model,Input tokens,Output tokens", START + ",2500000,1500000")); t.same([f.uses.map(figures), f.notes], [[[500, 300, 5000]], ["2 rows left out: “Model”, “" + START + "”."]], "a list with another table below");
  // Files of Windows, and lines above the headings. Where a list has no tokens, those of the class stand in.
  const usual = page.TASK_ROW[page.DEFAULTS.task];
  t.same(of(...["LLM usage", "Team: Platform", "Period: November 2026", "Exported by: gateway", "", H].concat(days(3)).join("\r\n").split("\n")), [three, 3, []], "lines above the headings, with the line ends of Windows");
  t.same(["Model,Requests per month\n" + START + ",5000\n", "Use case,Model,Tokens in / out\nBot," + START + ",500 / 300\n", "Use case,Model,Output tokens per request\nBot," + START + ",300\n"].map(x => list("AI use cases, 2026\n" + x).uses.map(figures)), [[[usual.tin, usual.tout, 5000]], [[500, 300, null]], [[usual.tin, 300, null]]], "a title above a short list");
});
test("The separator is the sign that fits most often", t => {
  const cells = [["Model", "Input tokens, thousands", "Output tokens, thousands"], ["model-a", "1250,5", "300,5"], ["model-b", "2500,5", "100,5"]];
  [";", "\t", "|"].forEach(s => t.same(usage(cells.map(r => r.join(s)).join("\n")).lines, [["model-a", 1250500, 0, 300500, 0], ["model-b", 2500500, 0, 100500, 0]], "as many decimal commas as columns, with " + say(s)));
  t.same(one(table("Date,Model,Requests,Input tokens,Output tokens,Notes; tags", "2026-11-01,model-a,100,50000,20000,a; b", "2026-11-02,model-a,200,100000,40000,c; d")), [150000, 0, 60000, 300], "a semicolon in every row of a table with commas");
  // A column without a heading gets a name, and a row of units needs no brackets. A row of thousands is no row of units.
  t.same(page.usageOf(page.readUsage(table("Date,Model,Input tokens,Output tokens,", "2026-11-01,model-a,5,2,x")).rows).columns.pop(), "Column 5", "a column without a heading");
  ["thousands", "k", "(k)"].forEach(u => t.same(one("Date,Model,Requests,Input tokens,Output tokens\n,,," + u + "," + u + "\n2026-11-01,model-a,100,50.5,20.1\n"), [50500, 0, 20100, 100], "units in a second row: " + u)); t.same(one("Requests,Input tokens,Output tokens\n1000,1000,1000\n2000,3000,4000\n"), [4000, 0, 5000, 3000], "a first row of thousands");
  t.same(["1k,2k,3k", "(name),(thousands),(k)\nmodel-a,5,3"].map((rows, i) => one((i ? "Model," : "Requests,") + "Input tokens,Output tokens\n" + rows + "\n")), [[2000, 0, 3000, 1000], [5000, 0, 3000, 0]], "a first row of numbers with their unit, and a second row that is all in brackets");
  const odd = usage("Model,Input tokens,Output tokens\nmodel-b,thousands,k\nmodel-a,5,3\n"); t.same([sums(odd), odd.lost], [[5, 0, 3, 0], ["thousands", "k"]], "a row with another word is no row of units");
});
test("The Usage Log of the workbook, saved as CSV, is read", t => {
  const u = usage(fixture("workbook-usage-log.csv"));
  t.same([u.kind, u.map.model, u.map.group, u.map.cached, u.map.requests, u.map.start], ["usage", "Model", "Use case", "Of the input tokens: from the cache", "Requests in the month", "Month"], "its columns");
  t.same([u.lines.map((l, i) => [u.group[i]].concat(l)), u.days, u.lost, u.strange], [[["Chat, internal", "GPT-5.6 Terra", 300000000, 0, 78125000, 250000], ["Contract review", "Claude Sonnet 5", 15900000, 6360000, 3975000, 2650]], 61, [], []], "its rows, in October and November");
  t.same(u.rows, ["Example: customer support assistant", "Totals per month", "Month", "1,250", "251,400"], "the example, and the table of months below");
});

/* ---------------------------------------------------------------- words that nobody knows */
test("What the page does not understand is named", t => {
  ["(Max plan)", "(Pro/Max)", "(limit 200k)", "(100% of traffic)", "- Claude Max", "(Team Berlin)", "Berlin"].forEach(x => {
    const u = usage(table("Date,Model,Requests,Input tokens " + x + ",Output tokens " + x, "2026-11-01,model-a,100,100000,50000")); t.same([u.lines[0].slice(1), u.strange], [[100000, 0, 50000, 100], ["Input tokens " + x, "Output tokens " + x]], "Input tokens " + x); });
  t.same([page.wordsNote(["A"]), page.wordsNote(["A", "B"])], ["GAIA does not know every word in “A”. Check that this column holds the right numbers.", "GAIA does not know every word in “A” and “B”. Check that these columns hold the right numbers."], "the sentence");
  t.same(list(table("Use case,Model,Tokens in,Tokens out,Requests per month: plan", "Bot," + START + ",500,300,5000")).notes, [page.wordsNote(["Requests per month: plan"])], "the same for a list"); t.same(list(table("Use case,Model,Input tokens (incl. system prompt),Output tokens,Requests per month", "Bot," + START + ",500,300,5000")).notes, [], "whatever is included, the column holds the whole");
  // Cells that are no number count as 0, and their text is shown.
  const lost = cell => { const u = usage(table("Date,Model,Requests,Input tokens,Output tokens", "2026-11-01,model-a,100," + quote(cell) + ",20000", "2026-11-02,model-a,100,50000,20000")); return [u.lines[0][1], u.lost]; };
  ["~50000", "12,50,000", "100000*", "n/a"].forEach(cell => t.same(lost(cell), [50000, [cell]], cell)); ["-", "–", ""].forEach(cell => t.same(lost(cell), [50000, []], say(cell) + " is an empty cell"));
  t.same([[], ["n/a"], ["a", "b"], ["a", "b", "c", "d", "a"]].map(page.lostNote), [false, "1 cell cannot be read as a number and counts as 0: “n/a”.", "2 cells cannot be read as numbers and count as 0: “a”, “b”.", "5 cells cannot be read as numbers and count as 0: “a”, “b”, “c” and others."], "how it is said");
  // Columns that count tokens or requests and are not in use. Zeros, prices, averages, times and numbers of a request need no word.
  const left = (heads, cells) => usage(table("date,model,requests,input_tokens,output_tokens," + heads, "2026-11-01,model-a,2,1000,500," + cells)).left;
  t.same(left("reasoning_tokens,audio_input_tokens,tool_calls", "200,30,4"), ["reasoning_tokens", "audio_input_tokens", "tool_calls"], "parts that may stand beside the total"); t.same(left("reasoning_tokens,audio_input_tokens", "0,0"), [], "zeros"); t.same(left("output_token_details.reasoning,input_cost,avg_output_tokens,request_id,request_latency_ms,time_to_first_token", "200,3,250,77,120,90"), [], "what is no count, or a detail of one in use");
  t.same(usage(table("date,model,requests,total_input_tokens,total_output_tokens,reasoning_tokens,audio_input_tokens", "2026-11-01,model-a,2,1000,500,200,30")).left, [], "a part of a total needs no word"); t.same(usage(table("User,Model,Requests,Tokens", "ada,model-a,20,5000")).left, ["Tokens"], "tokens of an unknown kind");
  t.same([page.leftNote(["A"]), page.leftNote(Array.from({ length: 15 }, (_, i) => "C" + i))], ["Not used: A.", "Not used: C0, C1, C2, C3, C4, C5, C6, C7, C8, C9, C10, C11 and 3 more."], "how it is said, also of many");
});
test("No word goes by unseen: a heading with an unknown one is never sure", t => {
  const strange = ["Berlin", "tier 2", "v3", "legacy", "blocked", "partial", "EU", "team M", "#7", "bis Mai"], places = [w => c => c + " " + w, w => c => c + " (" + w + ")", w => c => c + ", " + w, w => c => w + " " + c, w => c => c + " - " + w, w => c => c.replace(" ", " " + w + " ")];
  ["Input tokens", "Output tokens", "Cached tokens", "Requests", "Input tokens (thousands)", "Requests per month", "Tokens in", "Total output tokens"].forEach(c => { t.ok(page.headingOf(c).sure, c + " alone is sure"); strange.forEach(w => places.forEach(p => { const h = p(w)(c); if (h !== c) t.ok(!page.headingOf(h).sure, "a heading with an unknown word", say(h)); })); });
});

/* ----------------------------------------------- lists of use cases */
test("A cell of a list means what a person means by it", t => {
  const cells = (heads, ...rows) => list(table("Use case,Model,Tokens in,Tokens out,Requests per month," + heads, ...rows.map((r, i) => "Bot " + i + "," + START + ",500,300,5000," + r))), first = (heads, cell, key) => { const f = cells(heads, cell); return [f.uses[0][key], page.problemsOf(f.uses[0]).length, f.notes.length]; };
  const each = (heads, key, pairs) => pairs.forEach(([cell, want]) => t.same(first(heads, cell, key), want, heads + ": " + cell));
  // The beginning of a name is enough where only one row begins with it. Everything else is left for the person to correct.
  each("Region", "region", [["Ger", ["Germany", 0, 0]], ["germany", ["Germany", 0, 0]], ["UK", ["United Kingdom", 0, 0]], ["not known", ["Global average", 0, 0]], ["Fr", ["Fr", 1, 0]], ["United", ["United", 1, 0]], ["Atlantis", ["Atlantis", 1, 0]]]);
  each("Facility", "facility", [["Hyperscale cloud", ["Hyperscale cloud (typical)", 0, 0]], ["Hyperscale", ["Hyperscale", 1, 0]], ["legacy", ["legacy", 1, 0]]]);
  each("Task class", "task", [["heavy", ["H", 0, 0]], ["reasoning", ["R", 0, 0]], ["l", ["L", 0, 0]], ["Chat", ["S", 0, 1]]]);
  each("Deployment", "deployment", [["own servers", ["own", 0, 0]], ["AWS cloud", ["cloud", 0, 0]], ["somewhere", ["api", 0, 1]]]);
  each("Review date", "review", [["March 2027", ["2027-03-31", 0, 0]], ["2027-03", ["2027-03-31", 0, 0]], ["2027-03-05 14:00", ["2027-03-05", 0, 0]], ["05.03.2027", ["2027-03-05", 0, 0]], ["soon", ["", 0, 1]]]);
  // A share of 1 is all of it. Where one cell of the column is above 1, all of them are percent, up to 100.
  const share = (heads, ...rows) => cells(heads, ...rows).uses.map(u => u.cache); t.same([share("Cached share", "1", "0.4"), share("Cached share", "100", "101", "40"), share("Cached share (%)", "0.5"), share("Cached share (%)", "5", "0.5"), share("Cached input", "1"), share("Cached input", "2")], [[1, 0.4], [1, 101, 0.4], [0.5], [0.05, 0.005], [1], [0]], "cached shares");
  t.same(cells("Cached input", "2").notes, ["Not used: Cached input."], "two is no share"); t.same([["x,300"], ["x,y"]].map(([two]) => list(table("Use case,Model,Tokens in,Tokens out,Requests per month", "Bot," + START + "," + two + ",5000")).notes), [["1 cell cannot be read as a number: “x”."], ["2 cells cannot be read as numbers: “x”, “y”."]], "cells that hold no number");
  // The names may stand below an empty heading. A count of the rows is no name.
  const names = (...first) => list(table(",Model,Tokens in,Tokens out,Requests per month", ...first.map(n => n + "," + START + ",500,300,5000"))).uses.map(u => u.name); t.same([names("Bot", "Search"), names("", "Search"), names("1", "2")], [["Bot", "Search"], [START, "Search"], [START, START]], "names below an empty heading");
  t.same([["|", "| | Model | Tokens in | Tokens out |\n|---|---|--:|--:|\n", "| Bot | " + START + " | 500 | 300 |\n"], ["#", "#,,Model,Tokens in,Tokens out\n", "1,Bot," + START + ",500,300\n"], ["|#", "| # | | Model | Tokens in | Tokens out |\n|---|---|---|--:|--:|\n", "| 1 | Bot | " + START + " | 500 | 300 |\n"], ["Use case", "Use case,,Model,Tokens in,Tokens out\n", "Bot,old," + START + ",500,300\n"]].map(([, head, row]) => list(head + row).uses.map(u => u.name)), [["Bot"], ["Bot"], ["Bot"], ["Bot"]], "in Markdown, behind numbers of the rows, in both, and where a column with names has its heading");
  // The first column of words names the uses, whatever its heading, unless its cells repeat or another column has the names.
  const named = (heads, ...firsts) => { const l = list(table(heads + ",Model,Tokens in,Tokens out,Requests per month", ...firsts.map(x => x + "," + START + ",500,300,5000"))); return l.uses.map(u => u.name).concat(l.notes); }, same = name => [START, START, "Not used: " + name.replace(/\.$/, "") + "."];
  ["App", "Project", "Team", "Assistant", "Anwendung", "usecase", "Task"].forEach(h => t.same(named(h, "Letters", "Search"), ["Letters", "Search"], "names below " + h));
  t.same([named("App", "Bot", "Bot"), named("Provider", "Acme", "Other"), named("No.", "1", "2"), named("No.,App", "1,Letters", "2,Search"), named("App,Use case", "x,Letters", "y,Search")], [same("App"), same("Provider"), same("No."), ["Letters", "Search", "Not used: No."], ["Letters", "Search", "Not used: App."]], "what is no name");
  t.same([["Task", page.D.grading[1].name, "Search"], ["Task class", "Letters", "Search"]].map(([h, ...cells]) => { const l = list(table(h + ",Model,Tokens in,Tokens out,Requests per month", ...cells.map(x => x + "," + START + ",500,300,5000"))); return [l.uses.map(u => u.name), l.notes.length]; }), [[[START, START], 1], [[START, START], 1]], "a column of task classes");
  // Of a list that no portfolio can hold only the number of its rows is said, and the longest answer still tells it from a log of days.
  const many = (n, out) => { const f = page.readUsage(table("Use case,Model,Tokens in,Tokens out,Requests per month", ...Array(n).fill("Bot," + START + ",500," + out + ",5000"))); return [f.kind, f.uses && [f.uses.length, f.uses[n - 1].name, f.uses[n - 1].tokens_out]]; };
  t.same([many(page.MOST_USES, 300), many(page.MOST_USES + 1, 300), many(page.MOST_USES + 1, 3e6)[0]], [["list", [page.MOST_USES, "Bot", 300]], ["list", [page.MOST_USES + 1, undefined, 300]], "usage"], "more rows than a portfolio holds");
  const rows = list(table("Use case,Model,Tokens in,Tokens out,Requests per month", "Bot," + START + ",500,300,5000", "Total care assistant,,500,300,100", "Subtotal,,500,300,5100", "Summe,,500,300,5100")); t.same([rows.uses.map(u => u.name), rows.notes], [["Bot", "Total care assistant"], ["The row of totals is left out."]], "a name that begins like a total, and rows of totals");
  t.same(list(table("Use case,Model,Tokens in / out (bn),Requests per month", "Bot," + START + ",0.002 / 0.001,1")).uses.map(figures), [[2000000, 1000000, 1]], "two counts in one cell, in billions");
});
test("Who asks is a remark on requests, and a rate is no count", t => {
  const with_ = h => { const f = list(table("Use case,Model,Tokens in,Tokens out," + quote(h), "Bot," + START + ",500,300,5000")); return [f.uses[0].requests, f.notes.some(n => /^Not used/.test(n))]; };
  ["Requests per month (all users)", "Requests per month (by all users)", "Requests per month (2,000 employees)", "Requests (internal users)"].forEach(h => t.same(with_(h), [5000, false], h)); ["Requests per month (per user)", "Requests per month, per user", "Requests per user", "Output tokens (all users)"].forEach(h => t.same(with_(h), [null, true], h));
});
test("Sums over many requests are not the tokens of one", t => {
  const kind = (heads, row) => page.readUsage(table(heads, row)).kind, heavy = n => kind("Use case,Model,Task class,Tokens in,Tokens out,Requests per month", "Bot," + START + ",Heavy,500," + n + ",5000"), region = n => kind("Model,Region,Tokens in,Tokens out", START + ",Germany,500," + n);
  t.same([heavy(900000), heavy(5000000), region(90000), region(900000)], ["list", "usage", "list", "usage"], "which reading comes first"); const own = page.readUsage(page.recordsCSV([page.evaluate(make({ name: "Total" }))])); t.same([own.uses.map(u => u.name), own.either], [["Total"], undefined], "a file that the page wrote has one reading only");
});

/* ---------------------------------------------------------------- shapes */
test("Exports of gateways, clouds and tools are read as they are written", t => {
  const shape = (name, text, want, how) => { const u = usage(text), h = how || {}; t.same([sums(u), u.lines.length, u.left, u.strange, u.lost], [want, h.lines || 1, h.left || [], h.strange || [], []], name); };
  shape("a gateway with one row per request", table("request_id,call_type,api_key,spend,total_tokens,prompt_tokens,completion_tokens,startTime,endTime,model,user,cache_hit,cache_key,request_tags", "chat-1,acompletion,k-1,0.01,1500,1000,500,2026-11-01T10:00:00Z,2026-11-01T10:00:04Z,model-a,ada,False,k1,[]", "chat-2,acompletion,k-1,0.02,2500,2000,500,2026-11-02T10:00:00Z,2026-11-02T10:00:04Z,model-a,ada,True,k2,[]"), [3000, 0, 1000, 0]);
  shape("hits and misses of a cache", table("date,model,prompt_cache_hit_tokens,prompt_cache_miss_tokens,completion_tokens,request_count", "2026-11-01,model-a,3000,1000,500,2"), [4000, 3000, 500, 2]);
  shape("metrics of a cloud, with the cache beside the input", table("Timestamp,ModelId,InputTokenCount,OutputTokenCount,CacheReadInputTokenCount,CacheWriteInputTokenCount,Invocations,InvocationLatency", "2026-11-01,model-a,1000,500,3000,300,2,1200"), [4300, 3000, 500, 2]);
  shape("metrics of a cloud, with names of its own", table("Date,ModelDeploymentName,ProcessedPromptTokens,GeneratedTokens,AzureOpenAIRequests,TokenTransaction", "2026-11-01,model-a,1000,500,2,1500"), [1000, 0, 500, 2], { left: ["TokenTransaction"] });
  // Google counts the thoughts beside the answer and the cached content within the prompt: 4,000 + 500 + 200 = 4,700.
  shape("the usage metadata of Gemini", table("date,model,promptTokenCount,candidatesTokenCount,cachedContentTokenCount,thoughtsTokenCount,totalTokenCount", "2026-11-01,model-a,4000,500,3000,200,4700"), [4000, 3000, 700, 0]);
  shape("the same as JSON", JSON.stringify([{ date: "2026-11-01", model: "model-a", usageMetadata: { promptTokenCount: 4000, candidatesTokenCount: 500, thoughtsTokenCount: 200, totalTokenCount: 4700 } }]), [4000, 0, 700, 0]);
  shape("an editor that splits the input by what it writes to the cache", table("Date,User,Kind,Model,Max Mode,Input (w/ Cache Write),Input (w/o Cache Write),Cache Read,Output Tokens,Total Tokens,Cost", "2026-11-01T10:00:00.000Z,a,Included,model-a,No,300,1000,3000,500,4800,0.1"), [4300, 3000, 500, 0]);
  shape("a router of many providers", table("generation_id,created_at,cost_total,tokens_prompt,tokens_completion,tokens_reasoning,tokens_cached,model_permaslug,provider_name,cancelled,generation_time_ms,time_to_first_token_ms,app_name", "gen-1,2026-11-01 10:00:00.000,0.01,4000,500,200,3000,model-a,Acme,false,1200,300,Chat"), [4000, 3000, 500, 0], { left: ["tokens_reasoning"] });
  shape("a tracing tool", table("id,timestamp,name,latency,inputTokens,outputTokens,totalTokens,totalCost,usageDetails.input_cached_tokens", "1,2026-11-01T10:00:00Z,chat,3,4000,500,4500,2,3000"), [4000, 3000, 500, 0]);
});
test("An own export that a spreadsheet program has saved again is read as before", t => {
  const uses = [make({ name: "A", tokens_out: 312.125, cache: 0.236, requests: 250000 }), make({ name: "B", tokens_out: 80, requests: 1250 })], want = [[312.125, 0.236, 250000], [80, 0, 1250]];
  const back = text => page.readUsage(text).uses.map(u => [u.tokens_out, u.cache, u.requests]), csv = page.recordsCSV(uses.map(page.evaluate)), typed = (cell, by) => { const changed = csv.replace("," + cell + ",", ',"' + by + '",'); t.ok(changed !== csv, "the cell " + cell + " is there"); return changed; };
  t.same([csv, typed("250000", "250,000"), typed("1250", "1,250"), typed("312.125", "312.125")].map(back), [want, want, want, want], "a number that was typed again with a comma between the thousands");
});

/* Each of these tables has two columns for one thing, and only one rule tells them apart. */
test("Of two columns that could mean the same, the right one counts", t => {
  const of = (heads, ...rows) => { const u = usage(table(heads, ...rows)); return [sums(u), u.lines[0][0], u.left, u.strange]; }, M = "model-a";
  t.same(of("model,input_tokens,cache_creation_audio_tokens,cache_creation_input_tokens,cache_read_input_tokens,output_tokens,requests", M + ",1000,7,300,500,200,10"), [[1800, 500, 200, 10], M, ["cache_creation_audio_tokens"], []], "a part of what was written to the cache is no second sum");
  t.same(of("Model,Input tokens,Cache miss tokens (write),Cache read tokens,Output tokens,Requests", M + ",1300,300,500,200,10")[0], [1300, 500, 200, 10], "misses of the cache are fresh input and not written beside it");
  t.same(of("Model,Output tokens (legacy),Output tokens in the last month,Input tokens,Requests", M + ",1,20000,50000,100"), [[50000, 0, 20000, 100], M, ["Output tokens (legacy)"], []], "a heading of known words goes before a shorter one with a strange word");
  t.same(of("Model provider,Model name,Input tokens,Output tokens,Requests", "OpenAI," + START + ",50000,20000,100").slice(0, 2), [[50000, 0, 20000, 100], START], "the provider of a model is no model"); t.same(of("Model calls,Model name,Input tokens,Output tokens", "100," + START + ",50000,20000").slice(0, 2), [[50000, 0, 20000, 100], START], "calls of a model are no model");
  t.same(of("Model provider,Model title,Input tokens,Output tokens,Requests", "Acme,our-own-model,50000,20000,100")[1], "our-own-model", "also when nobody knows the model");
  t.same(of("model,input_tokens,input_tokens_details.cached_tokens,input_tokens_details.cache_write_tokens,output_tokens", M + ",10000,4000,3000,500")[0], [10000, 4000, 500, 0], "details of the input are inside of it, also what was written to the cache");
  t.same(of("model,input_tokens,cached_tokens,output_tokens,total_tokens_legacy", M + ",10000,4000,500,14500"), [[10000, 4000, 500, 0], M, ["total_tokens_legacy"], []], "a total with a strange word settles nothing");
  const uses = (heads, ...rows) => list(table(heads, ...rows)), one = uses("Use case,Model,Input tokens,Output tokens (for customers),Output tokens,Requests per month", "Bot," + START + ",500,7,200,2100"); t.same([figures(one.uses[0]), one.notes], [[500, 200, 2100], ["Not used: Output tokens (for customers)."]], "a plain heading goes before one with a remark on people");
  t.same(uses("Use case,Model,Input tokens,Output tokens,Requests (Q3)", "Bot," + START + ",500,200,2100").notes, ["“Requests (Q3)” is read as requests per month."], "a quarter is a known word");
});
test("A count per day or per week is a sum in the rows of days or weeks", t => {
  const days = ["2026-11-01", "2026-11-02", "2026-11-03"], weeks = ["2026-W45", "2026-W46", "2026-W47"], months = ["2026-09", "2026-10", "2026-11"], teams = ["a", "b", "c"];
  const of = (start, dates, ask, into, out) => { const u = usage(table([start, "Model", into || "Input tokens", out || "Output tokens", ask].join(","), ...dates.map((d, i) => d + ",model-a," + 1000 * (i + 1) + "," + 500 * (i + 1) + "," + (100 + 10 * i)))); return [u.lines.length ? sums(u).filter((_, i) => i !== 1) : u.none, u.days && Math.round(u.days), u.left]; };
  ["Requests per day", "Daily requests", "Requests (per day)", "requests_per_day", "Requests/day"].forEach(h => t.same([of("Date", days, h), of("Month", months, h), of("Week", weeks, h), of("Team", teams, h)[0]], [[[6000, 3000, 330], 3, []], [[6000, 3000, 0], 91, [h]], [[6000, 3000, 0], 21, [h]], [6000, 3000, 0]], h));
  t.same([of("Week", weeks, "Weekly requests"), of("Calendar week", weeks, "Weekly requests"), of("Date", days, "Weekly requests"), of("Month", months, "Weekly requests")], [[[6000, 3000, 330], 21, []], [[6000, 3000, 330], 21, []], [[6000, 3000, 0], 3, ["Weekly requests"]], [[6000, 3000, 0], 91, ["Weekly requests"]]], "Weekly requests");
  // How far apart the dates are says how long a row lasts, in whatever way they are written.
  const every = { days, "days in America": ["11/01/2026", "11/02/2026", "11/03/2026"], "days with gaps": ["2026-11-02", "2026-11-06", "2026-11-07"], "days of another time zone": ["2026-10-24T22:00:00Z", "2026-10-25T23:00:00Z", "2026-10-26T23:00:00Z"], weeks: ["2026-11-02", "2026-11-09", "2026-11-16"], months: ["2026-09-01", "2026-10-01", "2026-11-01"],
    "months in America": ["09/01/2026", "10/01/2026", "11/01/2026"], hours: ["2026-11-01 10:00", "2026-11-01 11:00", "2026-11-01 12:00"], moments: ["2026-11-01T10:11:12Z", "2026-11-02T10:11:15Z", "2026-11-03T09:00:00Z"] };
  Object.entries(every).forEach(([what, dates]) => ["Daily", "Weekly"].forEach(w => {
    const fits = what.indexOf(w === "Daily" ? "days" : "weeks") === 0, h = [w + " requests", w + " input tokens", w + " output tokens"], got = of("Date", dates, ...h);
    t.same([got[0], got[2]], fits ? [[6000, 3000, 330], []] : [3, [h[1], h[2], h[0]]], w + " counts in the rows of " + what); t.same(of("Date", dates, h[0])[0], [6000, 3000, fits ? 330 : 0], w + " requests alone in the rows of " + what);
  }));
  // One date alone stands for its day, unless the heading, the cell or the end of the row says more.
  const lone = (head, cell, ask) => one(table(head + ",Model,Input tokens,Output tokens," + ask, cell + ",model-a,500,300,20"))[3];
  t.same([lone("Date", "2026-11-01", "Requests per day"), lone("Month", "2026-11-01", "Requests per day"), lone("Date", "2026-11", "Requests per day"), lone("Week starting", "2026-11-02", "Requests per day"), lone("Start date,End date", "2026-11-01,2026-11-30", "Requests per day")], [20, 0, 0, 0, 0], "one row and requests per day");
  t.same([lone("Date", "2026-11-02", "Weekly requests"), lone("Week starting", "2026-11-02", "Weekly requests"), lone("Date", "2026-W45", "Weekly requests"), lone("Week", "45", "Weekly requests")], [0, 20, 20, 20], "one row and requests per week");
  t.same(of("Quarter", ["Q1 2026", "Q2 2026", "Q3 2026"], "Quarterly requests"), [[6000, 3000, 0], null, ["Quarterly requests"]], "a quarter is no date that the page reads");
});
/* Deliberate mistakes in the code went unseen until these tables stood here. */
test("Small differences between tables that look alike", t => {
  const H = "Date,Model,Requests,Input tokens,Output tokens", A = "2026-11-01,model-a,100,50000,20000", B = "2026-11-02,model-a,200,100000,40000", whole = [150000, 0, 60000, 300], thousand = whole.map((x, i) => i < 3 ? x * 1000 : x);
  // Between two tables, a title or a group stands directly above the headings that it belongs to. Any other unit is named.
  const other = ["Model,Input tokens,Output tokens", "gpt-4o,1,2"];
  [[other.concat("Usage in thousands of tokens", H, A, B), thousand, ["gpt-4o"]], [other.concat(",,,Tokens (k),", "Date,Model,Requests,Input,Output", A, B), thousand, ["gpt-4o"]], [["Usage in thousands of tokens"].concat(other, H, A, B), whole, ["Usage in thousands of tokens", "gpt-4o"]],
    [other.concat("Usage in thousands of tokens", "Export of November", H, A, B), whole, ["gpt-4o", "Usage in thousands of tokens"]], [other.concat("Total tokens (k),210", H, A, B), whole, ["gpt-4o", "Total tokens (k)"]], [[H, A, B, "Per model in thousands of tokens", "Model,Input tokens,Output tokens", "model-a,150,60"], whole, ["Per model in thousands of tokens", "Model", "model-a"]],
    // One table: a title may have another line below it. A limit or a sum with its number gives no unit.
    [["Usage in thousands of tokens", "Export of November", H, A, B], thousand, []], [["Context window (k tokens): 128", H, A, B], whole, ["Context window (k tokens): 128"]], [["Total tokens (k),210", H, A, B], whole, ["Total tokens (k)"]]]
    .forEach(([lines, want, rows]) => { const u = usage(table(...lines)); t.same([sums(u), u.rows], [want, rows], lines.join(" / ")); });
  // Of two tables the longer one counts, and of two that are equally long the one with more columns.
  const short = ["Model,Input tokens,Output tokens", "model-b,7,3"], long = [H, A, B];
  t.same([short.concat("", long), long.concat("", short), [H, A, ""].concat(short), short.concat("", H, A)].map(x => sums(usage(table(...x)))), [whole, whole, [50000, 0, 20000, 100], [50000, 0, 20000, 100]], "two tables in one file");
  t.same(one(table(",Tokens (k),", "Model,Input,Output", "model-a,50.5,20.5")), [50500, 0, 20500, 0], "one row below two lines of headings");
  // Some programs write a space before a quotation mark.
  t.same(one('Date, Model, Requests, "Input tokens", "Output tokens"\n2026-11-01, model-a, "1,100", "50,000", "20,000"\n2026-11-02, model-a, "1,200", "100,000", "40,000"\n'), [150000, 0, 60000, 2300], "spaces before quotation marks");
  const bars = list("| Use case | Model | Tokens in | Tokens out | Request per month |\n|---|---|---|---|---|\n| \"Support\" bot | " + START + " | 500 | 300 | 5000 |\n| \"Search | " + START + " | 900 | 400 | 7000 |\n");
  t.same([bars.uses.map(u => u.name), bars.uses.map(figures), bars.notes], [['"Support" bot', '"Search'], [[500, 300, 5000], [900, 400, 7000]], []], "quotation marks in a Markdown table");
  const below = usage("| Date | Model | Input tokens | Output tokens |\n|---|---|---|---|\n| 2026-11-01 | model-a | 500 | 300 |\n\nFigures of 2026, see the plan\n"); t.same([sums(below), below.rows], [[500, 0, 300, 0], ["Figures of 2026, see the plan"]], "a line of text below a Markdown table is named whole");
  // One request, a count of requests, or requests per day.
  t.same([["Request", "1", "2"], ["Request per day", "100", "200"], ["Request/day", "100", "200"]].map(([c, a, b]) => one(table("Date,Model," + c + ",Input tokens,Output tokens", "2026-11-01,model-a," + a + ",50000,20000", "2026-11-02,model-a," + b + ",100000,40000"))[3]), [3, 300, 300], "one word for one request and for many");
  t.same(["Request per month", "Call a day", "Query per year", "Request", "Call"].map(c => page.fieldOf(c).field || ""), ["requests_per_month", "requests_per_month", "requests_per_month", "", ""], "in a list, one request is no number of requests");
  // Every second heading of a pair is named, also where it says no more than "Input".
  t.same(usage(table(",Oct 2026,,Nov 2026,", "Model,Input,Output,Input,Output", "model-a,500,300,600,400")).left, ["Input (Nov 2026)", "Output (Nov 2026)"], "two months beside each other");
  t.same(usage(table("Model,Input,Output,Input,Output", "model-a,500,300,0,0")).left, [], "a second pair without a number needs no word");
  // Sums are found by their label, their place and their numbers.
  const rows = (heads, ...lines) => { const u = usage(table(heads, ...lines)); return [sums(u), u.rows, u.days]; }, N = "Date,Model,Note,Requests,Input tokens,Output tokens";
  t.same(rows(N, "2026-11-01,model-a,,100,50000,20000", "2026-11-02,model-a,,200,100000,40000", "2026-11-02,,Total,300,150000,60000"), [whole, ["Total"], 2], "a sum with a date, and its word among the notes");
  t.same(rows(H, A, B, "All,model-a,300,150000,60000"), [whole, ["All"], 2], "All in the column of the date");
  t.same(rows(H, A, B, "Forecast,model-a,300,170000,70000"), [[320000, 0, 130000, 600], [], 2], "a forecast has a model and numbers of its own, so it counts, and its date is unread");
  t.same(rows("Period,Model,Requests,Input tokens,Output tokens", "Average,,150,75000,30000", "2026-11-01,model-a,100,50000,20000", "2026-11-02,model-a,200,100000,40000").slice(0, 2), [whole, ["Average"]], "an average above the days");
  t.same(rows("Date,Text,Model,Input tokens,Output tokens", "2026-11-25 00:00,Sum of all requests,model-a,500,300", "2026-11-25 00:00,Hello,model-a,500,300"), [[1000, 0, 600, 0], [], 1], "a text that a person typed is no label");
  t.same(rows("Quality,Model,Input tokens,Output tokens", "High,model-a,500,300", "Total,model-a,700,200"), [[500, 0, 300, 0], ["Total"], null], "a label in the first column, also beside a model and with numbers of its own");
  t.same(rows("Row Labels,Sum of Requests,Sum of Input tokens,Sum of Output tokens", "Oct,60000,36000000,9200000", "2026-10-30,60000,36000000,9200000", "Nov,30000,18000000,4600000", "2026-11-02,30000,18000000,4600000", "Grand Total,90000,54000000,13800000").slice(0, 2), [[54000000, 0, 13800000, 90000], ["Oct", "Nov", "Grand Total"]], "a pivot table with months of one day, where October has twice the numbers of November");
  // A cost below one is no count, so its row is one without output.
  const cost = usage(table("Table 1: usage per day", H, A, B, "", "Table 2: cost per model", "Model,Input cost,Output cost,Total cost", "model-a,0.38,0.60,0.98")); t.same([sums(cost), cost.rows, cost.none], [whole, ["Table 2: cost per model", "Total cost"], 1], "a table of costs below");
  // Which columns are taken.
  t.same([["Date,LLM,LLM,Input tokens,Output tokens", "2026-11-01,model-a,x,5,3"], ["Date,Model,Requests,Tokens in thousands (in),Tokens in thousands (out)", A.replace("50000,20000", "50.5,20.5")], ["Date,Model,Input tokens,Output tokens,Total tokens (in/out)", "2026-11-01,model-a,5,3,8"], ["output_tokens", "5", "6"], ["Use case,Model,Tokens in / out,Requests per month", "Bot," + START + ",,10"]]
    .map(lines => { const m = usage(table(...lines)).map; return [m.model, m.input.join(), m.output]; }), [["LLM", "Input tokens", "Output tokens"], ["Model", "Tokens in thousands (in)", "Tokens in thousands (out)"], ["Model", "Input tokens", "Output tokens"], ["", "", "output_tokens"], ["Model", "", ""]], "the columns in use");
  t.same(page.inputParts({ cached_inside: false, input: ["a"], written: ["a", "b"], cached: "a" }), ["a", "b"], "no column counts twice"); t.same(["num_model_requests", "input_cached_tokens"].map(c => page.sourceOf([c, "x"], [])), ["OpenAI", "OpenAI"], "one name of OpenAI is enough");
  t.same(page.readUsage("output_tokens\n5\n6\n").either, false, "a table of one column is no list of use cases");
  // A date and a period belong to usage, also beside a column that a list could have.
  t.same([["Date\tDeployment\tModel\tRegion\tCalls\tPrompt tokens\tCompletion tokens", "2026-11-01\tchat-eu\tmodel-a\tswedencentral\t1000\t2500000\t400000"], ["Start date,End date,Model,Input tokens,Output tokens,Requests per day", "2026-11-01,2026-11-30," + START + ",50000,20000,100"]].map(lines => page.readUsage(table(...lines)).kind), ["usage", "usage"], "usage of a deployment");
  t.same(["11/25/2026", "11/26/2026"].map((d, i) => d + ",model-a," + (i + 1) + ",500,300").concat().map((x, i, all) => i ? page.periodWords(page.summarise(...(u => [u.rows, u.mapping])(page.readUsage(table(H, ...all)))).period) : ""), ["", "25 to 26 November 2026"], "the month before the day");
  t.same(usage(table(H, "2026-11-01 14:05,model-a,1,500,300")).days, null, "one moment is no number of days");
  // Cells and notes of a list.
  t.same(list(table("Use case,Model,Tokens in,Tokens out,Requests per month,Cached share", "A," + START + ",500,300,5000,1.5", "B," + START + ",500,300,5000,0.5")).uses.map(u => u.cache), [0.015, 0.005], "one share above 1 says that all are per cent");
  t.same(list(table('Use case,Model,"Tokens in (average of 1,000 requests)","Tokens out (max 4,000)",Requests per month (for 3 million customers)', "Bot," + START + ",500,300,12")).notes.map(n => n.split("”").map(x => x.split("“")[1]).filter(Boolean)), [["Tokens in (average of 1,000 requests)", "Tokens out (max 4,000)"]], "who asks is no doubt about the requests");
  t.same([3, 4].map(n => page.rowsNote(Array.from({ length: n }, (x, i) => "r" + i))), ["3 rows left out: “r0”, “r1”, “r2”.", "4 rows left out: “r0”, “r1”, “r2” and others."], "three rows are all named");
  t.same(page.rowsNote(["ab".repeat(21)]), "1 row left out: “" + "ab".repeat(20) + "”.", "a long cell is quoted with its first 40 characters");
  t.same(page.readUsage(table("Date,Model,Input tokens " + "x".repeat(300) + ",Output tokens", "2026-11-01,model-a,5,3")).columns.map(c => c.length), [4, 5, 200, 13], "a heading has 200 characters at most");
  t.same([12, 13].map(n => page.leftNote(Array.from({ length: n }, (x, i) => "c" + i)).slice(-13)), ["c9, c10, c11.", "1 and 1 more."], "and twelve columns");
});

test("What only looks like a sum counts, and a sum without a clear label does not", t => {
  const H = "Date,Model,Requests,Input tokens,Output tokens", A = "2026-11-01,model-a,100,50000,20000", B = "2026-11-02,model-a,200,100000,40000", whole = [150000, 0, 60000, 300];
  const read = (want, rows, what, heads, ...lines) => { const u = usage(table(heads, ...lines)); t.same([sums(u), u.rows], [want, rows], what); return u; };
  read([100000, 0, 40000, 200], [], "the same numbers twice on one day", H, A, A);
  read([6000, 0, 600, 60], [], "a day that has by chance the numbers of the two before it, in American dates", H, "11/05/2026,model-a,10,1000,100", "11/06/2026,model-a,20,2000,200", "11/25/2026,model-a,30,3000,300");
  read([170000, 0, 65000, 340], ["see the plan"], "a week that cannot be read, and words, both without a model", H, A, B, "CW 45,,40,20000,5000", "see the plan,,7,900,90");
  ["n/a", "unknown", "-", "November"].forEach(day => read([170000, 0, 65000, 340], [], "a row without a model whose date says " + day, H, A, B, day + ",,40,20000,5000"));
  read(whole, [], "a rating beside a date, in a table without models", "Date,Rating,Requests,Input tokens,Output tokens", "2026-11-01,Average,100,50000,20000", "2026-11-02,Good,200,100000,40000");
  // More than half of the rows have to name a model before a missing one says something.
  read([100000, 0, 40000, 200], [], "one row of two without a model", "Model,Note,Requests,Input tokens,Output tokens", "model-a,chat,100,50000,20000", ",chat,100,50000,20000");
  read(whole, ["chat"], "one row of three without a model", "Model,Note,Requests,Input tokens,Output tokens", "model-a,chat,100,50000,20000", "model-b,chat,200,100000,40000", ",chat,300,150000,60000");
  read(whole, ["Total"], "one model with its total", "Model,Quality,Requests,Input tokens,Output tokens", "model-a,Good,300,150000,60000", "model-a,Total,300,150000,60000");
  read(whole, ["Average"], "a label in the first column, beside a date and a model that is known", "Kind," + H, "Day," + A.replace("model-a", START), "Day," + B.replace("model-a", START), "Average,2026-11-02," + START + ",150,75000,30000");
  read(whole, ["Grand total"], "a label in the column of the projects", "Date,Model,Project,Note,Requests,Input tokens,Output tokens", "2026-11-01,model-a,Bot,x,100,50000,20000", "2026-11-02,model-a,Search,y,200,100000,40000", "2026-11-02,model-a,Grand total,x,300,150000,60000");
  read(whole, ["Grand total"], "a label in every row", "Date,Kind,Model,Requests,Input tokens,Output tokens", "2026-11-01,Daily total,model-a,100,50000,20000", "2026-11-02,Daily total,model-a,200,100000,40000", ",Grand total,model-a,300,150000,60000");
  read(whole, ["300"], "no label, and a column of zeros", "Date,Model,Requests,Input tokens,Cached tokens,Output tokens", "2026-11-01,model-a,100,50000,0,20000", "2026-11-02,model-b,200,100000,0,40000", ",,300,150000,0,60000");
  // Sums of rounded numbers may differ by half a percent.
  [[1000, 1, []], [1001, 2, [""]]].forEach(([more, lines]) => t.same(usage(table(H, "2026-11-01,model-a,10,100000,10000", "2026-11-02,model-b,20,10" + more + ",10100", ",,30,200000,20000")).lines.length, lines + 1, "parts of " + (100000 + Number("10" + more)) + " and a sum of 200000"));
  // Which rows and columns belong to the table.
  read([50500, 0, 20500, 100], [], "two lines of headings and one row", "Date,Model,Requests,Tokens (k),,Cost", ",,,Input,Output,USD", "2026-11-01,model-a,100,50.5,20.5,1.2");
  read([450, 0, 180, 0], ["2026-11-01"], "three rows with three columns after one row with five", H, A, "", "Model,Input tokens,Output tokens", "model-a,150,60", "model-b,150,60", "model-c,150,60");
  read([3000, 0, 300, 0], [], "a title above the numbers of the rows", "Requests", ",Model,Input tokens,Output tokens", "1,model-a,1000,100", "2,model-b,2000,200");
  t.same(page.readUsage(table("Report,November,2026", "Date,,Model,Input tokens,Output tokens", "2026-11-01,x,model-a,500,300")).columns.filter(c => /November/.test(c)), [], "a title above an empty heading is no heading");
  t.same(usage(table("Date,Model,Input tokens,Output tokens,Cost,Type of usage", "2026-11-01,model-a,500,300,2.5,chat")).map.total, "", "a column is a total only where it says so");
  t.same(usage(table("Model,Input tokens,Output tokens", "model-a,1.250,300", 'model-a,"1,250",300')).doubt, "", "both signs in one column are two ways to write a thousand");
  // Dates from the newest to the oldest, hours that begin at a quarter past, and one hour on each day.
  read([6000, 0, 600, 60], [], "requests per day, the newest first", "Date,Model,Requests per day,Input tokens,Output tokens", "2026-11-03,model-a,30,3000,300", "2026-11-02,model-a,20,2000,200", "2026-11-01,model-a,10,1000,100");
  [["15", 3], ["45", 3], ["30", 3]].forEach(([m, hours]) => t.same(read([5000, 0, 500, 50], [], "hours that begin at " + m, H, "2026-11-01T08:" + m + ":00Z,model-a,10,1000,100", "2026-11-01T09:" + m + ":00Z,model-a,20,2000,200", "2026-11-01T10:" + m + ":00Z,model-a,20,2000,200").days, hours / 24, "the last hour counts whole"));
  t.same(read([3000, 0, 300, 30], [], "an hour on each day", "Start,End,Model,Requests,Input tokens,Output tokens", "2026-11-01T09:00:00Z,2026-11-01T10:00:00Z,model-a,10,1000,100", "2026-11-02T09:00:00Z,2026-11-02T10:00:00Z,model-a,20,2000,200").days, 25 / 24, "from the first start to the last end");
});

test("The columns of a list may stand in any order", t => {
  const names = l => [l.uses.map(u => u.name), l.uses.map(figures), l.notes], bot = "Bot," + START + ",500,300,5000", want = [["Bot"], [[500, 300, 5000]], []];
  const cells = bot.split(","), heads = ["Use case", "Model", "Tokens in", "Tokens out", "Requests per month"];
  [[0, 1, 2, 3, 4], [4, 3, 2, 1, 0], [3, 2, 4, 1, 0], [1, 3, 0, 4, 2], [2, 0, 4, 3, 1]].forEach(order => t.same(names(list(table(order.map(i => heads[i]).join(), order.map(i => cells[i]).join()))), want, order.map(i => heads[i]).join()));
  // "Task" can hold the names. Beside a column of names it holds the kinds of task.
  t.same(names(list(table("Task,Model,Tokens in,Tokens out,Requests per month", bot))), want, "tasks as names");
  t.same(list(table("Use case,Task,Model,Tokens in,Tokens out,Requests per month", bot.replace(",", ",Answer questions,"))).notes.length, 1, "a kind of task that is no class is named");
  // Two columns without a heading: the one with words holds the names, also where the other one has a word below the table.
  t.same(names(list(table(",,Model,Tokens in,Tokens out,Requests per month", "1," + bot, "2," + bot.replace("Bot", "Search"), "Checked,,,,,", "Signed,,,,,", "Filed,,,,,"))), [["Bot", "Search"], [[500, 300, 5000], [500, 300, 5000]], [page.leftNote(["Column 1"])]], "numbers of the rows before the names");
  // A date belongs to usage. A class or a path of GAIA beside it belongs to a list.
  t.same(["Task class,Standard", "Deployment,Provider API", "Deployment,chat-eu"].map(x => { const [head, cell] = x.split(","); return page.readUsage(table("Date,Model," + head + ",Input tokens,Output tokens,Requests", "2026-11-01," + START + "," + cell + ",500,300,5000")).kind; }), ["list", "list", "usage"], "what a date stands beside");
});

test("A dash in a column of numbers stands for an empty cell", t => {
  const l = list(table("Use case,Model,Input tokens,Output tokens,Requests per month,Cached share,Embodied share", ...["-,–", "–,—", "—,--", ",", "40%,10%"].map((x, i) => "Use " + i + "," + START + ",500,200,2100," + x))), usual = page.blankUseCase().adder;
  t.same([l.uses.map(u => [u.cache, u.adder]), l.notes], [[[0, usual], [0, usual], [0, usual], [0, usual], [0.4, 0.1]], []], "shares"); t.ok(l.uses.every(u => page.evaluate(u).result), "every one of them has a result");
  t.same(list(table("Use case,Model,Input tokens,Output tokens,Requests per month", "A," + START + ",-,200,2100", "B," + START + ",,200,2100", "C," + START + ",500,200,–")).uses.map(figures), [[null, 200, 2100], [null, 200, 2100], [500, 200, null]], "a count has to be filled in, with a dash as with an empty cell");
});

finish("headings and tables", 700);
