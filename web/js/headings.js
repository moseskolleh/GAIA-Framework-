/* ==========================================================================
   headings.js: what the heading of a column says, word by word.

   "Input tokens (in thousands)", "inputTokensK" and "input_tokens_in_k" say the
   same. Every word that the page knows has one meaning, and a heading with any
   other word is not sure. The page may still use such a column, but it names it,
   so that nobody gets a wrong number without a word. Pure functions, no DOM.
   ========================================================================== */
const MEANING = Object.create(null);
Object.entries({
  token: "token tokens tok toks",
  into: "input inputs prompt context",
  out: "output outputs out completion completions generated candidates",
  cache: "cache cached caching",
  read: "read reads hit hits refresh refreshes",
  write: "write writes written creation created",
  fresh: "uncached noncached fresh new base miss misses",
  not: "not no non un without excl excluding exclusive except net less minus ohne",
  incl: "incl including inclusive",
  whole: "total totals all overall",
  ask: "request requests req reqs call calls query queries invocation invocations",
  price: "cost costs price prices pricing spend spent rate rates fee fees charge charges usd eur gbp chf $ € £",
  limit: "max maximum min minimum limit limits peak median share ratio percent percentage %",
  mean: "avg average mean typical ø",
  part: "reasoning thinking thoughts audio image images video tool tools function failed error errors accepted rejected prediction",
  who: "user users employee employees customer customers person people head seat seats",
  time: "day days daily week weeks weekly month months monthly mo quarter quarters quarterly year years yearly annual annually",
  clock: "s sec second seconds minute minutes h hour hours ms",
  fill: "sum summe text of in the a an and or for from to per with by x number num n count counts quantity qty volume used usage use llm ai api model models azure processed content last past rounded approx about ca circa est estimate estimated expected actual active detail details metadata metric metrics response billed gen which thereof von davon geschätzt gerundet kg kwh mwh",
}).forEach(([kind, words]) => words.split(" ").forEach(w => { MEANING[w] = kind; }));

/* The words of a heading. Brackets and commas stand alone. Past 200 characters
   nobody reads a heading, and a pattern would only spend its time on the rest. */
function cut(heading) {
  return heading.slice(0, 200).replace(/([a-z])\(s\)/gi, "$1s").replace(/^\s*#(\s*of\b)?(?=.*[a-z])/i, "")
    .replace(/([(\[])B([)\]])/g, "$1bn$2").replace(/[(\[]\s*((in|input|prompt)(\s*\/\s*(out|output|completion))?|out|output|completion)\s*[)\]]/gi, " $1 ")
    .replace(/(^|[^a-z])w\/o(?![a-z])/gi, "$1 without ").replace(/(^|[^a-z])w\//gi, "$1 with ").replace(/_/g, " ").replace(/#/g, " number ")
    // inputTokens, LLMTokens, p95Output, OpenAIRequests and write5m, but not kWh
    .replace(/[kM]Wh/g, w => w.toLowerCase()).replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2").replace(/(\p{Lu}|\d)(\p{Lu}\p{Ll})/gu, "$1 $2").replace(/(\p{L}\p{L})(\d)/gu, "$1 $2").toLowerCase().replace(/([a-z])(tokens?)\b/g, "$1 $2").replace(/\bopen ai\b/g, "ai")
    .replace(/\bp\d\d\b/g, " max ").replace(/\bq[1-4]\b/g, " quarter ").replace(/(^|[^\d.])(?:(?:1e|10\^)([369])(?!\d)|10([³⁶⁹]))/g, (m, before, n, small) => before + " 1" + "0".repeat(n || 3 + 3 * "³⁶⁹".indexOf(small)) + " ")
    // "'000", "1000s" and "(000,000)" can only be a unit. "1,000" can also count something.
    .replace(/(\d+(?:[,.'’ ]\d{3}(?!\d))*)(['’]?s\b)?/g, (m, n, s) => { const d = n.replace(/\D/g, ""), z = /^1?((000)+)$/.exec(d); return " " + (z && (s || d[0] === "0") ? ["k", "mn", "bn", "tn"][z[1].length / 3 - 1] : (z || d === n ? "" : "0") + d) + " "; })
    .replace(/[(\[{]/g, " ( ").replace(/[)\]}]/g, " ) ").replace(/[,;:|]|\s[-–—]\s/g, " , ").replace(/\//g, " / ").replace(/×|\*(?=\s*\d)/g, " x ")
    .replace(/[^\p{L}\d%$€£(),/]+/gu, " ").split(" ").filter(Boolean).flatMap(w => (kindOf(w) === "strange" && apart(w)) || w);
}
/* Databases write "inputtokencount" and "tokensin". Such a word is split where all its parts are known. */
function apart(word) {
  for (let i = word.length > 40 ? 0 : word.length; i > 1; i--) {
    const w = word.slice(0, i), rest = kindOf(w) === "strange" || (i < 3 && (w !== "in" || i < word.length)) ? null : i < word.length ? apart(word.slice(i)) : [];
    if (rest) return [w].concat(rest);
  }
  return null;
}
const sizeOf = word => /^1(000)+$/.test(word) ? Number(word) : word === "b" ? 0 : scaleOf(word) || 0;
const ABOUT = "rounded approx about ca circa est estimate estimated";
const A_MONTH = /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?)$/;
const kindOf = word => word === undefined ? "end" : sizeOf(word) ? "unit" : /^\d/.test(word) ? "number" : MEANING[word] || (A_MONTH.test(word) ? "fill" : "strange");

/* What words that belong together say. aside: they stand in brackets or behind a
   comma. noun: what the column counts, "token" or "ask". lined: the heading was
   written with lines, as in tokens_in_k. */
function look(words, aside, noun, lined) {
  const f = { says: {}, unit: 1, odd: false, rate: "", fresh: false, whole: false, life: false, plain: [] }, kinds = words.map(kindOf);
  const is = (i, list) => words[i] !== undefined && list.split(" ").indexOf(words[i]) >= 0, any = (i, list) => list.split(" ").indexOf(kinds[i] || "end") >= 0;
  const directed = kinds.indexOf("into") >= 0 || kinds.indexOf("out") >= 0, counted = noun || kinds.find(k => k === "token" || k === "ask");
  // "excl. cache", "cache excluded" and "incl. reasoning" speak of the words beside them.
  let turn = !aside ? "" : is(words.length - 1, "excluded") ? "not" : is(words.length - 1, "included") ? is(words.length - 2, "not") ? "not" : "incl" : "";
  for (let i = 0; i < words.length; i++) {
    const w = words[i], k = kinds[i];
    if (turn && any(i, "token into out ask") && !aside) turn = "";
    if (k === "number") {
      const j = kinds[i + 1] === "unit" ? i + 2 : i + 1;
      if (kinds[j] === "who") { i = j; continue; }                        // "2,000 users"
      if (w === "1" && j > i + 1) continue;                               // "1 k"
      if ((w !== "1" && is(i + 1, "m min")) || kinds[i + 1] === "clock") { f.life = true; i++; continue; }   // "5m" and "1 hour"
      if (kinds[i + 1] !== "time" && !/^(19|20)\d\d$/.test(w)) f.odd = true;
    } else if (k === "unit") {
      const one = words[i - 1] === "1", b = one ? i - 2 : i - 1, digits = one || /^1/.test(w), to = is(b, "in x /"), end = any(i + 1, "end time whole mean") || is(i + 1, "of per / " + ABOUT);
      if (is(b, "per") || (is(b, "/") && !end)) { f.rate = "unit"; continue; }
      if (digits && kinds[i + 1] === "who") { i++; continue; }            // "1,000 seats"
      const before = to || is(b, ABOUT) || (b < 0 ? aside || (!digits && words.length > 1) : !digits && (aside ? any(b, "token ask") : any(b, "token ask into out cache read write time whole") || is(b, "count number usage")));
      const after = end || (any(i + 1, "token ask") && (!counted || kinds[i + 1] === counted)) || (!aside && any(i + 1, "into out cache"));
      if (!before || !after || f.unit > 1) { f.odd = true; continue; }
      f.unit = sizeOf(w);
      if (words[b] === "in" && lined && !directed && kinds[b - 1] === "token") f.says.into = true; else if (is(b, "in x")) f.plain.pop();
      // "Input tokens in thousands of tokens" needs no second "tokens".
      if (is(i + 1, "of")) i++;
      if (f.says[kinds[i + 1]] && any(i + 1, "token ask")) i++;
      continue;
    } else if (k === "not" && !(w === "no" && is(i + 1, "of"))) turn = "not";
    else if (k === "incl" || (w === "with" && counted !== "ask" && (/^(reason|think)/.test(words[i + 1]) || (kinds[i + 1] === "cache" && kinds[i + 2] !== "write")))) turn = "incl";
    else if (/^(in|ex)cluded$/.test(w) && turn) { /* read above */ }
    else if (w === "in") {
      // "Tokens in", "In / out tokens" and "Tokens out / in", but not "tokens in the month"
      const by = is(i - 1, "/");
      if (((by || any(i - 1, "end token out")) && (any(i + 1, "out token") || is(i + 1, "/ per in") || (is(i + 1, "and") && kinds[i + 2] === "out"))) || ((by || !directed) && kinds[i + 1] === undefined)) f.says.into = true;
    } else if (is(i, "per /") || (w === "a" && kinds[i + 1] === "ask")) {
      if (any(i + 1, "ask token who clock") || (w === "per" && any(i + 1, "part into out"))) { f.rate = kinds[i + 1]; if (w === "/") f.plain.push("per"); }
    } else if (turn && k === "cache") f[turn === "not" ? "fresh" : "whole"] = true;
    else if (turn && (k === "part" || any(i, "read write token into out fill"))) { if (turn === "not" && k === "part") f.odd = true; }
    else if (k === "strange") f.odd = f.odd || turn !== "incl";           // whatever is included, the column holds the whole
    else {
      f.says[k] = true;
      if (k === "fresh" || k === "whole") f[k] = true;
      if (k === "time" && !/^mo/.test(w) && kinds[i - 1] !== "number") f.says.other_period = true;
    }
    if (w === "ephemeral") { f.says.cache = f.says.write = true; f.odd = false; }
    if (/[\p{L}\d]/u.test(w)) f.plain.push(w);
  }
  // "Output tokens (max)" is a limit. "(Max plan)" and "(max 4,000)" say no such thing of the column.
  if (aside && f.odd) f.says.limit = f.says.mean = false;
  return f;
}

/* All that a heading says: { heading, unit, says, aside, plain, main, sure, never,
   fresh, whole, life, inside, words }. never: a price, a share, an average or a
   limit, and so no total to add up. plain is all that stands outside
   brackets, in lower case and without the unit, and main is that up to a comma. */
const HEADS = new Map();
function headingOf(heading) {
  if (HEADS.has(heading)) return HEADS.get(heading);
  const lists = [[]], outside = [true];
  let depth = 0, comma = false, at = 0;
  cut(heading).forEach(w => {
    if (!/^[(),]$/.test(w)) return lists[at].push(w);
    depth = Math.max(0, depth + (w === "(" ? 1 : w === ")" ? -1 : 0)); comma = comma || (w === "," && !depth);
    if (depth || comma) { at = lists.push([]) - 1; outside.push(!depth); } else at = 0;
  });
  const main = look(lists[0], false, "", /_in_/i.test(heading)), noun = main.says.token ? "token" : main.says.ask ? "ask" : "";
  const parts = [main].concat(lists.slice(1).map(l => look(l, true, noun))), rest = parts.slice(1), some = key => parts.some(f => f[key]), units = parts.filter(f => f.unit > 1);
  const says = Object.assign({}, main.says), aside = { odd: rest.some(f => f.odd), rate: (rest.find(f => f.rate) || { rate: "" }).rate, says: Object.assign({}, ...rest.map(f => f.says)) };
  // "Output tokens (for prompts)" are output tokens, and "Total tokens (input + output)" are neither.
  Object.keys(aside.says).forEach(k => { if (aside.says[k] && !(/^(into|out)$/.test(k) && (main.says.into || main.says.out || (aside.says.into && aside.says.out))) && !(/^(token|ask)$/.test(k) && noun)) says[k] = true; });
  const h = { heading, says, aside, unit: units.length ? units[0].unit : 1, fresh: some("fresh"), whole: some("whole"), life: some("life"), inside: /tokens?_?details/i.test(heading.slice(0, 200)), words: lists.flat().length,
    never: ["price", "limit", "mean"].some(k => says[k]) || some("rate"), sure: !some("odd") && units.length < 2,
    plain: parts.flatMap((f, i) => outside[i] ? f.plain : []).join(" "), main: main.plain.join(" ") };
  if (HEADS.size > 2e4) HEADS.clear();
  HEADS.set(heading, h);
  return h;
}
const unitOf = heading => headingOf(heading).unit;
const unitNote = heading => "“" + heading + "” is read in " + UNIT_NAMES[unitOf(heading)] + ".";
/* The page says which columns it uses without knowing every word above them. */
const wordsNote = headings => "GAIA does not know every word in " + headings.map(c => "“" + c + "”").join(" and ") + ". Check that " + (headings.length > 1 ? "these columns hold" : "this column holds") + " the right numbers.";
