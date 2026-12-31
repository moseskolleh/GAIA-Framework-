/* ==========================================================================
   uselist.js: a table with one use case per row, as a person keeps it in a
   spreadsheet, as the workbook lists it, or as an earlier version exported it.

   readUsage() at the end decides what a file is: a GAIA file, a list of use
   cases, or usage totals. Where a table can be read in both ways the page asks.
   Pure functions, no DOM.
   ========================================================================== */
/* A heading without what stands in brackets. Past 200 characters nobody reads
   it, and thousands of open brackets would take seconds. */
const outsideBrackets = h => h.slice(0, 200).replace(/\(.*?\)|\[.*?\]/g, " ");
/* A heading in plain words: "Input tokens (per request)" is "input tokens". */
const plainHeading = h => outsideBrackets(withoutUnit(h.slice(0, 200))).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
  .replace(/^(average|avg|mean|typical|number of|no of|expected|estimated) /, "").replace(/( per| a| each) (request|call|query)$/, "");

/* The period of "Weekly requests", "Requests (per day)" or "Requests (last 30
   days)", as a factor to one month, or null without one. What stands in brackets
   counts only when the words outside name none: "Requests per month (30 days)". */
const PERIOD_DAYS = { d: 1, w: 7, m: MONTH_DAYS, q: 3 * MONTH_DAYS, y: 12 * MONTH_DAYS, a: 12 * MONTH_DAYS };
function perMonth(heading) {
  const find = text => text.match(/(?:\b(\d{1,3}))?[ -]*(da(?:y|ily)|week|month|quarter|year|annual)/i), m = find(outsideBrackets(heading)) || find(heading.slice(0, 200));
  return m && MONTH_DAYS / ((Number(m[1]) || 1) * PERIOD_DAYS[m[2][0].toLowerCase()]);
}
/* The field that a heading stands for. The names are those of our own CSV. */
const HEADINGS = {
  name: /^((ai )?use case( name)?|name|scenario|title|(ai )?application|ai system)$/,
  model: /^((ai |language |llm )?model( name| id| used)?|llm)$/,
  task_class: /^((task )?class|task( type| code)?)$/,
  tokens_in: /^(tokens in|input|(input|prompt) tokens|tokens (input|prompt))$/,
  tokens_out: /^(tokens out|output|(output|completion) tokens|tokens (output|completion))$/,
  requests_per_month: /^((requests|calls|queries|volume|uses)( ((per|a|in|(in the )?(last|past)) )?(\d{1,3} )?(day|week|month|quarter|year)s?)?|(daily|weekly|monthly|quarterly|yearly|annual) (requests|calls|queries|volume|uses))$/,
  deployment: /^(deployment( path| type)?|hosting|hosted)$/,
  region: /^((grid|hosting|server|serving) )?(region|country|location)$/,
  facility: /^(facility( profile)?|data ?cent(re|er))$/,
  cached_input_share: /^((prompt )?cach(e|ed|ing)( (input )?share| share of input| hit rate)?|share cached)$/,
  embodied_share: /^(embodied|hardware) (share|adder)$/,
  market_ci_g_per_kwh: /^market( based)? (factor|ci( g per kwh)?|emission factor)$/,
  users: /^(((monthly )?active|monthly) )?users( per month)?$/,
  requests_per_outcome: /^(requests|calls) per (outcome|result)$/,
  evidence: /^evidence for the three answers$/, owner: /^(owner|responsible)$/, review_date: /^(next )?review( date)?$/, measures: /^(measures|reduction plan|plan)$/,
};
D.frugality.forEach(q => ["", "_evidence"].forEach(end => { HEADINGS[q.id + end] = new RegExp("^" + (q.id + end).replace(/_/g, " ") + "$"); }));
/* Values of the user's own, which count where a name is in none of our tables. */
const FACTORS = { model: /^(wh_per_1k_|tier$|energy_source$)/, facility: /^(pue$|wue_)/, region: /^(ci_g|ewif_)/ };
/* Headings that only a list of use cases has. */
const LIST_ONLY = ["task_class", "deployment", "facility", "embodied_share", "market_ci_g_per_kwh", "requests_per_outcome", "measures"].concat(D.frugality.map(q => q.id));
const LIST_HINTS = ["name", "region", "owner", "review_date", "users"];

const A_NUMBER = /^(tokens_|requests_|cached_|embodied_|market_ci|users$|wh_per_1k|pue$|wue_|ci_g|ewif_)/, A_WHOLE = /^(tokens_|requests_per_month|users$)/, A_SHARE = /^(cached_|embodied_)/;
/* One cell such as 0,25 or 412,5 settles that the numbers of a table have
   decimal commas, so "1,125" in it is a little over one and not a thousand.
   With 0.25 or 412.5 the same is true of "1.125". */
const COMMA = /^-?(0,\d+|\d+,(\d{1,2}|\d{4,}))\s*%?$/, POINT = /^-?(0\.\d+|\d+\.(\d{1,2}|\d{4,}))\s*%?$/, WITH_COMMA = /^-?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/;

const REGION_ALIAS = { __proto__: null, us: "United States", usa: "United States", unitedstatesofamerica: "United States", uk: "United Kingdom", gb: "United Kingdom", greatbritain: "United Kingdom",
  eu: "EU average", europe: "EU average", uae: "United Arab Emirates", korea: "South Korea", world: DEFAULTS.region, unknown: DEFAULTS.region, notknown: DEFAULTS.region };
const DEPLOYMENT_ALIAS = [[/\bapi|provider|saas/i, "api"], [/cloud|\brent/i, "cloud"], [/\bown|\bself|\bon.?prem/i, "own"]];
const bare = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
/* The one row of a table that a person's words name, or the words themselves:
   an unknown name has to be corrected by a person, not replaced here. */
function rowNamed(text, names) {
  const key = bare(text), same = names.filter(n => bare(n) === key), starts = names.filter(n => key.length > 2 && bare(n).indexOf(key) === 0);
  return same[0] || (starts.length === 1 ? starts[0] : text);
}

/* "Tokens in / out" holds both counts in one cell, such as "500 / 300". A cell
   with one count only leaves the other one to be filled in. */
const BOTH_TOKENS = /^(tokens (in|input) (out|output)|(in|input) (out|output) tokens)$/;
/* Is this row the headings of such a list? */
const isListHead = cells => { const has = re => cells.some(c => re.test(plainHeading(c))); return has(HEADINGS.model) && [HEADINGS.tokens_out, HEADINGS.requests_per_month, BOTH_TOKENS].some(has); };
/* The sheet "Inventory" of the workbook, saved as CSV, has a column that only its table fills. */
const COUNTED = "Counted (1 = yes)";
function splitTokens(rows) {
  const both = columnsOf(rows).find(c => BOTH_TOKENS.test(plainHeading(c))), unit = both && { 1000: " (thousands)", 1000000: " (millions)" }[unitOf(both)] || "";
  return !both ? rows : rows.map(r => {
    const two = String(r[both] === undefined ? "" : r[both]).split(/[/|;]/);
    return Object.assign({ ["Tokens in" + unit]: two[0].trim(), ["Tokens out" + unit]: two.length === 2 ? two[1].trim() : "" }, r);
  });
}

/* A table as a list of use cases, or null when its headings do not fit.
   likely says that this is the better reading of the table. */
function listOf(table) {
  const all = splitTokens(table), columns = columnsOf(all).filter(c => all === table || !BOTH_TOKENS.test(plainHeading(c))), at = {}, own = c => columns.indexOf(c) >= 0;
  // A file that the page wrote is taken literally. A person's table is not.
  const written = own("own_values") || own("wh_per_request"), notes = [];
  columns.forEach(c => { const f = Object.keys(HEADINGS).find(k => HEADINGS[k].test(plainHeading(c))); if (f && !(f in at)) at[f] = c; });
  if (!at.model || !(at.tokens_out || at.requests_per_month)) return null;
  // People leave the heading above the names of the rows empty.
  if (!at.name && all.some(r => isNaN(r["Column 1"] || 0))) at.name = "Column 1";
  const period = at.requests_per_month ? perMonth(at.requests_per_month) : null, per = period || 1, sheet = !!at.evidence;
  const field = Object.keys(at).reduce((o, f) => { o[at[f]] = f; return o; }, Object.create(null)), nameOfColumn = c => field[c] || c, cell = (r, f) => String(isGiven(r[at[f]]) ? r[at[f]] : "");
  // Rows without a use case: an example, a sum, and lines below the table.
  const isTotal = r => /^(grand )?totals?\b/i.test(cell(r, "name")) && !cell(r, "model"), isExample = r => /^example:/i.test(cell(r, "name"));
  const rows = written ? all : all.filter(r => r[COUNTED] !== "" && (cell(r, "name") || cell(r, "model")) && !isTotal(r) && !isExample(r));
  const some = re => rows.some(r => columns.some(c => A_NUMBER.test(nameOfColumn(c)) && re.test(r[c]))), commas = some(COMMA), points = !commas && some(POINT);
  const number = (f, v, c) => {
    if (typeof v !== "string") return v;
    const whole = v.slice(0, 200), text = whole.replace(/\s*%$/, ""), percent = text !== whole;
    let n = commas && WITH_COMMA.test(text) ? Number(text.replace(/\./g, "").replace(",", ".")) : (written || points) && isFinite(Number(text)) ? Number(text) : parseNumber(text, A_WHOLE.test(f));
    if (n !== null && A_WHOLE.test(f)) n *= unitOf(c);
    if (n !== null && A_SHARE.test(f) && (percent || (!written && n > 1 && n <= 100))) n /= 100;
    return n;
  };
  const dayFirst = dayComesFirst(rows.map(r => cell(r, "review_date"))), lost = { dates: 0, measures: 0, classes: 0, answers: 0, paths: 0, names: 0 };
  const uses = rows.map(r => {
    const rec = {};
    columns.forEach(c => {
      const f = nameOfColumn(c), v = r[c];
      if (A_NUMBER.test(f) && isGiven(v)) rec[f] = number(f, v, c);
      // An empty cell for a count has to be filled in. Any other one is left
      // out. In the workbook, blank tokens mean the default of the class.
      else if (isGiven(v) || written || (A_WHOLE.test(f) && !(sheet && /^tokens/.test(f)))) rec[f] = isGiven(v) ? v : null;
    });
    if (!at.requests_per_month) rec.requests_per_month = null;
    else if (per !== 1 && isNum(rec.requests_per_month)) { const n = rec.requests_per_month * per; rec.requests_per_month = n >= 100 ? Math.round(n) : Number(n.toPrecision(6)); }
    if (written) return fromRecord(rec);
    if (rec.model) { const m = matchModel(rec.model); if (m.sure) rec.model = m.model; }
    if (rec.region) rec.region = REGION_ALIAS[bare(rec.region)] || rowNamed(rec.region, D.regions.map(x => x.region));
    if (rec.facility) rec.facility = rowNamed(rec.facility, D.facilities.map(x => x.profile));
    if (rec.deployment) { rec.deployment = (DEPLOYMENT_ALIAS.find(a => a[0].test(rec.deployment)) || [])[1]; if (!rec.deployment) lost.paths++; }
    const named = rec.task_class && rowNamed(rec.task_class, D.grading.map(g => g.name)), fits = isNum(rec.tokens_out) && classFor(rec.tokens_out);
    rec.task_class = D.grading.some(g => g.name === named) ? named : D.grading.some(g => g.code === String(named).toUpperCase()) ? named.toUpperCase() : "";
    if (!rec.task_class) { if (named) lost.classes++; rec.task_class = fits ? fits.code : ""; }
    D.frugality.forEach(q => { if (rec[q.id] && yesOrNo(rec[q.id]) === null) lost.answers++; });
    // The workbook has one note for all three answers. It goes to a yes, and first of all to the test of a smaller model.
    const worth = q => (a => a === null ? 0 : a ? 2 : 1)(yesOrNo(rec[q.id])) + (q.id === "right_sizing" ? 0.5 : 0);
    if (rec.evidence) rec[D.frugality.reduce((a, b) => worth(b) > worth(a) ? b : a).id + "_evidence"] = rec.evidence;
    if (!rec.name) rec.name = rec.model || "";
    if (rec.name.length > 120) lost.names++;
    if (rec.review_date) {
      const d = readDate(rec.review_date, dayFirst);
      if (d) rec.review_date = new Date(Math.max(d.at, d.to - DAY)).toISOString().slice(0, 10); else lost.dates++;
    }
    const u = fromRecord(rec);
    lost.measures += Object.keys(planFrom(rec.measures || "")).filter(id => !(id in u.plan)).length;
    return u;
  });
  if (!written) {
    if (!at.tokens_in || !at.tokens_out) notes.push("The table has no column for " + (at.tokens_out ? "input" : at.tokens_in ? "output" : "input and output") + " tokens, so the typical number of each task class stands in.");
    if (!at.requests_per_month) notes.push("The table has no column for requests per month. Enter them for each use case.");
    else if (per !== 1) notes.push("“" + at.requests_per_month + "” is converted to an average month of 30.4 days.");
    else if (!period) notes.push("“" + at.requests_per_month + "” is read as requests per month.");
    Object.keys(at).filter(f => A_WHOLE.test(f) && unitOf(at[f]) > 1).forEach(f => notes.push(unitNote(at[f])));
    if (all.some(isTotal)) notes.push("The row of totals is left out.");
    if (!sheet && all.some(isExample)) notes.push("The example row is left out.");
    if (lost.names) notes.push(plural(lost.names, "name") + " shortened to 120 characters.");
    if (lost.classes) notes.push(plural(lost.classes, "task class", "task classes") + " not recognised. The output tokens decide instead.");
    if (lost.paths) notes.push(plural(lost.paths, "deployment") + " not recognised. “" + D.deployments[0].name + "” stands in.");
    if (lost.answers) notes.push(plural(lost.answers, "answer") + " other than yes or no. The question stays open.");
    if (lost.dates) notes.push(plural(lost.dates, "review date") + " could not be read. Enter " + (lost.dates === 1 ? "it" : "them") + " on the Act page.");
    if (lost.measures) notes.push(plural(lost.measures, "measure") + " left out: not a measure of GAIA, or without its setting, as in “cache=0.6”.");
    const left = columns.filter(c => !field[c] && !Object.keys(FACTORS).some(k => FACTORS[k].test(c) && uses.some(u => u[k] === OWN)));
    if (left.length && !sheet) notes.push("Not used: " + left.slice(0, 12).join(", ") + (left.length > 12 ? " and " + (left.length - 12) + " more" : "") + ".");
  }
  // Sums over many requests look like the tokens of one request, only larger.
  const longest = uses.reduce((x, u) => Math.max(x, u.tokens_out || 0), 0), map = mappingFor(columns, "Table");
  // "Month" says when something was measured. "Start date" and "Date added" are facts about a use case.
  const measured = map.start && (map.end || /^(usage[ _-]?)?(date|day|month|week|period|time(stamp)?)$/i.test(map.start)), sums = map.output && !at.tokens_out;
  const likely = !sums && ((longest <= 1e6 && (LIST_ONLY.some(f => at[f]) || (!measured && (period || /use.?case|scenario/i.test(at.name))))) || (!map.start && longest <= 1e5 && LIST_HINTS.some(f => at[f])));
  return { kind: "list", rows: table, uses, notes, written, example: all.some(isExample), likely: written || !!likely };
}

/* An assessment of 2.2 carries the flag only, and its three questions were
   ticked from the start. */
const flagNote = flag => isGiven(flag) ? ["The file gives the fit-for-purpose flag " + String(flag).slice(0, 20) + " without the answers behind it, so the three questions are open."] : [];

/* { kind: "gaia", uses, notes }, { kind: "list", uses, notes, rows } or
   { kind: "usage", rows, columns, source, mapping }. either says that a table
   can also be read the other way. */
function readUsage(text) {
  // Blank lines at the top go. A tab there is an empty first heading.
  const t = text.trim();
  if (!t) throw new Error("The file is empty.");
  let rows, more = false;
  if (t[0] === "{" || t[0] === "[") {
    let json;
    try { json = parseJSON(t); }
    catch (err) {
      // One JSON object per line, as span exporters write them.
      try { json = t.split(/\r?\n/).filter(Boolean).map(parseJSON); }
      catch (err2) { throw new Error("This is not valid JSON."); }
    }
    const uses = usesFromGaia(json);
    if (uses && uses.length) return { kind: "gaia", uses, notes: flagNote((json.results || {}).frugality_flag) };
    if (uses || json.format === FORMAT) throw new Error("This GAIA file holds no use case.");
    if (/^gaia-report\//.test(json.format)) throw new Error("This report was written by another version of GAIA (" + String(json.format).slice(0, 40) + ") and cannot be read here.");
    rows = rowsFromJSON(json);
    more = ([].concat(json).pop() || {}).has_more === true;
  } else {
    rows = parseCSV(text.replace(/^\s*\n/, ""), isListHead);
    // The assessment file of 2.2 has one input per row.
    if (rows.length && columnsOf(rows).join() === "section,field,value,unit") {
      const rec = rows.filter(r => r.section === "input").reduce((o, r) => { o[r.field] = r.value; return o; }, {});
      if (rec.model) return { kind: "gaia", uses: [fromRecord(rec)], notes: flagNote((rows.find(r => r.field === "frugality_flag") || {}).value) };
    }
  }
  if (!rows.length || !columnsOf(rows).length) throw new Error("No rows found in this file.");
  const usage = usageOf(rows), list = usage.source === "Table" ? listOf(rows) : null;
  if (list && list.written) return list;
  if (list && list.likely && !list.uses.length) throw new Error(list.example ? "This table holds only the example row. Write your use cases below it." : "This table has no use case yet.");
  return Object.assign(list && list.likely ? list : usage, { either: !!list, more });
}
