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

/* ---------------------------------------------------------------- units */
test("A unit counts, however the heading writes it", t => {
  const two = u => table('Date,Model,Requests,"Input tokens' + u + '","Output tokens' + u + '"', "2026-11-01,model-a,100,1250.5,320.5", "2026-11-02,model-a,120,1100.2,300.1");
  [" (in thousands, rounded)", " (in thousands, per month)", " (in thousands per month)", " (in thousands of tokens)", " (in k tokens)", " (in Tsd., geschätzt)", " (1,000 tokens)", " (k / mo)", "/1000"].forEach(u => t.same(one(two(u)), [2350700, 0, 620600, 220], "Input tokens" + u));
  t.same(one(two(" (in million tokens)")), [2350700000, 0, 620600000, 220], "in million tokens");
  t.same(list(table('Use case,Model,Tokens in,Tokens out,"Requests (in thousands, per month)"', "Bot," + START + ",500,300,12.5")).uses.map(figures), [[500, 300, 12500]], "a unit and a period in one bracket");
  t.same(list(table("Use case,Model,Input tokens in thousands of tokens,Output tokens in k tokens,Requests per month", "Bot," + START + ",1.5,2.5,5000")).uses.map(figures), [[1500, 2500, 5000]], "a unit with its noun, without brackets");
  t.same(one("Date,Model,Requests,Input tokens,Output tokens\n,,,(thousands),(thousands)\n2026-11-01,model-a,100,50.5,20.1\n2026-11-02,model-a,200,100.2,40.3\n"), [150700, 0, 60400, 300], "units in a second row of headings");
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
test("Columns that hold the same thing twice count once", t => {
  const row = "2026-11-01,model-a,1,", head = "Date,Model,Requests,", of = (heads, cells) => { const u = usage(table(head + heads, row + cells)); return [u.lines[0].slice(1, 4), u.left]; };
  t.same(of("Input tokens,Total input tokens,Output tokens", "1000,4000,500"), [[4000, 0, 500], []], "the total wins over the shorter heading");
  t.same(of("Uncached input tokens,cache_creation_input_tokens,cache_write_tokens,Cache read tokens,Output tokens", "1000,300,300,3000,500"), [[4300, 3000, 500], ["cache_write_tokens"]], "two sums of what was written to the cache");
  t.same(of("Uncached input tokens,cache_creation_input_tokens,ephemeral_5m_input_tokens,ephemeral_1h_input_tokens,Cache read tokens,Output tokens", "1000,300,200,100,3000,500"), [[4300, 3000, 500], []], "a sum of written tokens and its two parts");
  t.same(of("Input tokens,Avg cache write tokens per request,Cache read tokens,Output tokens", "1000,50,300,500"), [[1000, 300, 500], []], "an average of written tokens is no sum");
  // A total settles what the input holds, also in a small table and where its parts are rounded.
  t.same(["100,30,50,150", "100,30,50,180", "1000,800,500,2301", "1000,800,500,2000"].map(cells => of("Input tokens,Cached tokens,Output tokens,Total tokens", cells)[0]), [[100, 30, 50], [130, 30, 50], [1800, 800, 500], [1000, 800, 500]], "the total of input and output, with the cached tokens, almost so, and of something else");
  t.same(of("promptTokenCount,candidatesTokenCount,thoughtsTokenCount,thoughts_tokens", "1000,300,200,200"), [[1000, 0, 500], ["thoughts_tokens"]], "thoughts that stand there twice");
  t.same(of("Input,Output,Input tokens of the month,Output tokens of the month", "1,2,1000,500")[0], [1000, 0, 500], "a heading that speaks of tokens wins over a shorter one");
  t.same([of("Input tokens,Cache tokens,Output tokens", "1000,300,500"), of("Cached tokens,Output tokens", "300,500")], [[[1000, 300, 500], []], [[0, 300, 500], []]], "cache tokens, and a table that says nothing about its input");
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
  // "Average" is the label of a row in its first column and in the column that splits the table. In any other column it is an answer.
  const average = (heads, a, b) => { const u = usage(table(heads, a, b)); return [sums(u), u.rows]; };
  t.same([average("Team,Model,Requests,Input tokens,Output tokens", "Support,model-a,100,50000,20000", "Average,model-a,100,50000,20000"), average("Model,Team,Requests,Input tokens,Output tokens", "model-a,Support,100,50000,20000", "model-a,Average,100,50000,20000"), average("Model,Quality,Requests,Input tokens,Output tokens", "model-a,Good,100,50000,20000", "model-a,Average,100,50000,20000")],
    [[[50000, 0, 20000, 100], ["Average"]], [[50000, 0, 20000, 100], ["Average"]], [[100000, 0, 40000, 200], []]], "where the word average stands");
  // A log of requests with their texts: some of them begin like a label.
  const log = usage('timestamp,prompt,input_tokens,output_tokens\n2026-11-01T10:00:00Z,"Sum of all invoices in this table, please",900,300\n2026-11-01T10:05:00Z,Translate this letter,700,400\n2026-11-01T10:07:00Z,"Total for 2025 and 2026?",800,100\n2026-11-01T10:09:00Z,Summe in Zelle B7 erklaeren,800,100\n2026-11-01T10:12:00Z,Write a poem,100,300\n');
  t.same([sums(log), log.rows], [[3300, 0, 1200, 0], []], "requests that begin with Sum and Total");
  const day = (a, b) => { const u = usage(table("Time,Prompt,Model,Input tokens,Output tokens", a + ",Sum of all requests,model-a,900,300", b + ",Write a poem,model-a,100,300")); return [sums(u).slice(0, 3), u.rows]; };
  t.same([["2026-11-25 10:05", "2026-11-25 10:06"], ["11/25/2026 10:05", "11/25/2026 10:06"], ["25/11/2026 10:05", "25/11/2026 10:06"], ["2026-11-25", "2026-11-26"], ["11/25/2026", "11/26/2026"]].map(([a, b]) => day(a, b)),
    Array(3).fill([[1000, 0, 600], []]).concat(Array(2).fill([[100, 0, 300], ["Sum of all requests"]])), "a request has a time of day, however the date is written, and a sum has none");
  // A long date is a date, and a long line with a year in it is none.
  const spelled = usage(table("Date,Model,Input tokens,Output tokens", ...["Wednesday, 4", "Thursday, 5"].map(d => '"' + d + ' November 2026 12:00:00 AM UTC +00:00",model-a,500,300'))), below = usage(table("Date,Model,Input tokens,Output tokens", "2026-11-04,model-a,500,300", "* The figures for 2026 leave out the test system,model-a,500,300"));
  t.same([spelled, below].map(u => [sums(u).slice(0, 3), u.days, u.rows]), [[[1000, 0, 600], 2, []], [[500, 0, 300], 1, ["* The figures for 2026 leave out the test system"]]], "more than 40 letters in the column of the date");
  const words = n => "Total " + "tokens ".repeat(9).slice(0, n - 6); t.same([words(60), words(61), "(Total)", "Total (care)", "Total care"].map(x => page.isSum(x.replace(/ $/, "s"))), [true, false, true, true, false], "a label is short, and only words in brackets may be strange");
  // A long table has one number per row, and no page can add that up without help.
  const long = usage("Date,Name,Metric,Value\n2026-11-01,Our model A,Input tokens,50000\n2026-11-01,Our model A,Output tokens,20000\n2026-11-02,Our model A,Input tokens,60000\n2026-11-02,Our model A,Output tokens,30000\n");
  t.same([long.lines, long.none, Object.keys(page.readUsage("Date,Name,Metric,Value\n2026-11-01,Our model A,Input tokens,50000\n2026-11-01,Our model A,Output tokens,20000\n").rows[0])], [[], 4, ["Date", "Name", "Metric", "Value"]], "a cell that reads like a heading is none");
  t.same(list("| Use case | Model | Tokens in | Tokens out | Requests per month |\n|---|---|---|---|---|\n| Support bot | " + START + " | 1,200 | 300 | 5,000 |\n").uses.map(figures), [[1200, 300, 5000]], "a table in Markdown"); t.same(one("| Date | Model | Requests | Input tokens | Output tokens |\n|:--|---|--:|--:|--:|\n| 2026-11-01 | model-a | 100 | 50,000 | 20,000 |\n"), [50000, 0, 20000, 100], "a usage table in Markdown");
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
  const odd = usage("Model,Input tokens,Output tokens\nx,thousands,k\nmodel-a,5,3\n"); t.same([sums(odd), odd.lost], [[5, 0, 3, 0], ["thousands", "k"]], "a row with another word is no row of units");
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
  t.same([["|", "| | Model | Tokens in | Tokens out |\n|---|---|--:|--:|\n", "| Bot | " + START + " | 500 | 300 |\n"], ["#", "#,,Model,Tokens in,Tokens out\n", "1,Bot," + START + ",500,300\n"], ["Use case", "Use case,,Model,Tokens in,Tokens out\n", "Bot,old," + START + ",500,300\n"]].map(([, head, row]) => list(head + row).uses.map(u => u.name)), [["Bot"], ["Bot"], ["Bot"]], "in Markdown, behind numbers of the rows, and where a column with names has its heading");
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

finish("headings and tables", 700);
