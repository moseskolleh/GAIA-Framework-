/* ==========================================================================
   importer.js: from a file or pasted text to use cases, with a preview.
   The file is read in the page and never leaves it.
   ========================================================================== */
const DEFAULT_OUTPUT = TASK_ROW[DEFAULTS.task].tout, MOST_BYTES = 25e6, MOST_LINES = 60, MOST_SHOWN = 100;

/* Spreadsheet programs also write UTF-16 and the old Windows letters. */
async function textOf(file) {
  if (file.size > MOST_BYTES) throw new Error("This file is larger than 25 MB. Export a shorter period, or daily totals instead of single requests.");
  const bytes = new Uint8Array(await file.arrayBuffer()), starts = (a, b) => bytes[0] === a && bytes[1] === b;
  if (starts(0x50, 0x4b)) throw new Error("This is an Excel workbook. Save the sheet as CSV first and choose that file, or copy its rows and paste them here.");
  if (starts(0xff, 0xfe) || starts(0xfe, 0xff)) return new TextDecoder(starts(0xff, 0xfe) ? "utf-16le" : "utf-16be").decode(bytes);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch (e) { return new TextDecoder("windows-1252").decode(bytes); }
}

function importSheet() {
  const s = sheet("Import use cases or usage data", { wide: true, firm: true }), status = h("div", { role: "status" }), out = h("div.preview");
  const file = h("input", { id: "import-file", type: "file", accept: ".csv,.tsv,.txt,.json,.jsonl,.ndjson,text/csv,application/json" });
  const paste = h("textarea", { id: "import-text", rows: 4, spellcheck: "false" });
  // Only this line is read out. The preview below it can be long.
  const say = node => { const text = typeof node === "string" ? node : node.textContent; if (status.textContent !== text) { status.textContent = ""; add(status, node); } };
  const empty = () => { refoot = () => {}; out.textContent = status.textContent = ""; redraw(s.foot, button("Cancel", s.close, { key: "cancel" }), button("Download the CSV template", saveTemplate, { icon: "down" })); };
  const fail = text => { empty(); say(callout("warn", text)); };
  const view = { say, foot: s.foot, close: s.close };
  const read = text => { try { preview(readUsage(text), out, view); } catch (err) {
    // Errors of the language are not for people. Those of the page are.
    const why = err.constructor === Error ? err.message : "This file is not built like any that GAIA knows.";
    fail(why + (/\b(CSV|table)\b/.test(why) ? "" : " GAIA reads CSV and JSON."));
  } };
  file.addEventListener("change", () => { if (file.files[0]) textOf(file.files[0]).then(read, err => fail(err.message || "The file could not be read.")); });
  let wait = 0;
  paste.addEventListener("input", () => { clearTimeout(wait); wait = setTimeout(() => { if (paste.value.trim()) read(paste.value); else empty(); }, 400); });
  add(s.body, [h("p", "The file is read in this browser and is not sent anywhere. GAIA recognises its own exports, a table with one use case per row, the usage reports of the OpenAI and Anthropic APIs, and OpenTelemetry traces. For any other table you name the columns."),
    h("div.grid2", h("div.field", h("div.label", h("label", { for: "import-file" }, "Choose a file")), file), h("div.field", h("div.label", h("label", { for: "import-text" }, "Or paste its content")), paste)), status, out]);
  empty();
  file.focus();
}
/* Some tables make sense in two ways, and only a person knows which is right. */
function preview(job, out, view) {
  const kind = job.either && choiceField({ key: "kind", label: "What is one row of this table?", get: () => job.kind,
    set: v => preview(Object.assign(v === "list" ? listOf(job.rows) : usageOf(job.rows), { either: true, more: job.more }), out, view),
    options: [{ value: "list", title: "One use case" }, { value: "usage", title: "The use of a model in a period" }] });
  const box = h("div.preview");
  redraw(out, kind && kind.node, job.more && callout("warn", "This is one page of a longer answer. Without the other pages the totals are too low."), box);
  if (kind) kind.sync();
  if (job.kind === "usage") previewUsage(job, box, view);
  // A log with one row per request can look like a list. No page can show that many use cases.
  else if (job.uses.length > MOST_USES) {
    view.say(callout("warn", "These are " + count(job.uses.length) + " rows. " + MOST_WORDS + ". " +
      (kind ? "If one row is a request or a day, choose “The use of a model in a period”." : "Import the file in parts, or add rows up first.")));
    finish(view, []);
  } else previewList(job.uses, job.notes || [], box, view);
}
/* What can be done with them, in the foot of the dialog. Another tab may fill
   the portfolio, or make room in it, while the dialog is open. */
let refoot = () => {};
onChange(what => { if (what === "rows") refoot(); });
function finish(view, uses) {
  refoot = () => { if (view.foot.isConnected) finish(view, uses); };
  const done = () => { view.close(); location.hash = "#portfolio"; }, full = state.rows.length + uses.length > MOST_USES;
  redraw(view.foot, button("Add " + plural(uses.length, "use case"), () => { if (readRows().length + uses.length > MOST_USES) { rowsElsewhere(); return; } done(); addUses(uses, plural(uses.length, "use case") + " added."); }, { key: "add", kind: "primary", icon: "plus", disabled: !uses.length || full }),
    state.rows.length > 0 && uses.length > 0 && button("Replace the portfolio", () => { if (!mayLeave()) return; done(); changeRows(() => withUses([], uses), "Portfolio replaced by " + plural(uses.length, "use case") + "."); }, { key: "replace" }),
    button("Cancel", view.close, { key: "cancel" }), full && h("p.bad", tooMany()));
}
function previewList(uses, notes, box, view) {
  const checked = uses.map(u => ({ u, bad: problemsOf(u) })), wrong = checked.filter(x => x.bad.length).length;
  redraw(box, table("Use cases in this file", ["Name", "Model", "Task class", { label: "Tokens in / out", num: 1 }, { label: "Requests per month", num: 1 }, "Check"],
    checked.slice(0, MOST_SHOWN).map(({ u, bad }) => [nameOf(u), modelName(u), TASK_ROW[u.task].name, count(u.tokens_in) + " / " + count(u.tokens_out), count(u.requests), bad.length ? h("span.bad", bad[0].message) : "Ready"])),
    uses.length > MOST_SHOWN && h("p.hint", "The first " + MOST_SHOWN + " are shown. The other " + count(uses.length - MOST_SHOWN) + " are added too."),
    wrong > 0 && h("p.hint", "Rows with a problem are added too. You can correct them in the portfolio."),
    notes.map(n => h("p.hint", n)));
  view.say(plural(uses.length, "use case") + " found." + (wrong ? " " + plural(wrong, "row") + (wrong === 1 ? " needs" : " need") + " a correction." : ""));
  finish(view, uses);
}

function previewUsage(job, box, view) {
  // Choices are kept by the name in the file, and ticks by model and group, so
  // both stay with their line when the lines change places. Split by a column,
  // the parts of a line start with its tick.
  const v = { map: job.mapping, days: null, own: false, perRequest: DEFAULT_OUTPUT, choice: Object.create(null), skip: {}, byHand: {} };
  const columns = [["", "Not in this file"]].concat(job.columns.map(c => [c, c]));
  const col = (key, label, hint) => selectField({ key: "map-" + key, label, hint, options: columns, get: () => key === "input" ? v.map.input[0] || "" : v.map[key] || "",
    set: x => { v.map[key] = key === "input" ? (x ? [x] : []) : x; v.byHand[x] = true; if (key === "start" || key === "end") v.own = false; draw(); } });
  const cols = [col("model", "Model"), col("output", "Output tokens"), col("input", "Input tokens"), col("cached", "Cached input tokens"), col("requests", "Number of requests"), col("start", "Date or start time"), col("end", "End time"), col("group", "Split by", "For example a project, a key or an agent.")];
  const inside = selectField({ key: "map-inside", label: "The cached tokens are", options: [["yes", "a part of the input tokens"], ["no", "listed beside the input tokens"]], get: () => v.map.cached_inside ? "yes" : "no", set: x => { v.map.cached_inside = x === "yes"; draw(); } });
  const days = numberField({ key: "days", label: "Days covered by the file", max: 5000, hint: "The totals are scaled to an average month of 30.4 days.", get: () => v.days, set: x => { v.days = x; v.own = true; draw(); } });
  const month = textLink("It covers one month", () => { v.days = MONTH_DAYS; v.own = true; draw(); giveFocus(days.input); }, "one-month"), period = h("p.hint");
  const per = numberField({ key: "per", label: "Output tokens per request", whole: true, hint: "The file has no request count. This estimate decides the grade, not the monthly totals.", get: () => v.perRequest, set: x => { v.perRequest = x; draw(); } });
  const body = h("div.preview"), named = job.source !== "Table";
  redraw(box, h("details.more", { open: !named }, h("summary", named ? "Columns" : "Which column is which?"), h("div.grid2", cols.map(c => c.node), inside.node)),
    h("div.grid2", h("div.field", days.node, period, month), per.node), body);
  function draw() {
    const sum = summarise(job.rows, v.map), all = sum.lines, any = all.length > 0;
    if (!v.own) v.days = sum.days ? Number(sum.days.toPrecision(sum.days < 10 ? 2 : 4)) : null;
    const ready = v.days > 0 && v.perRequest > 0;
    cols.forEach(c => c.sync([]));
    inside.node.hidden = !v.map.cached && !v.map.written.length; inside.sync([]);
    days.sync(v.days > 0 ? [] : [{ field: "days", message: sum.period ? "Enter the number of days." : "No dates found. Enter the number of days the file covers." }]);
    month.hidden = !!sum.period || v.days > 0;
    period.textContent = !sum.period ? "" : "In the file: " + periodWords(sum.period) + "." + (sum.days < 1 ? " That is less than a day, so a month worked out from it is rough." : "");
    per.sync(v.perRequest > 0 ? [] : [{ field: "per", message: "Enter at least 1 token." }]);
    per.node.hidden = !any || all.every(l => l.requests > 0);
    const lines = all.slice(0, MOST_LINES).map(l => {
      const guess = matchModel(l.model), picked = v.choice[l.model], model = picked || (guess.model ? { model: guess.model, own_model: null } : null);
      return { l, on: !(v.skip[l.key] === undefined ? v.skip[l.model + "\u0000"] : v.skip[l.key]), sure: guess.sure || !!picked, model, use: model && ready ? Object.assign(useFromLine(l, model.model, v.days, v.perRequest), model) : null };
    });
    const parts = inputParts(v.map), outs = outputParts(v.map), unread = sum.period ? sum.period.unread : 0, inUse = Array.from(new Set(parts.concat(outs, v.map.cached, v.map.requests))).filter(Boolean), strange = named ? [] : inUse.filter(c => !v.byHand[c] && !headingOf(c).sure), left = notUsed(named ? job.columns.filter(c => /audio/.test(c)) : job.columns, v.map, job.rows);
    const uses = lines.filter(x => x.use && x.on).map(x => x.use), open = lines.filter(x => !x.model && x.on).length, what = x => (x.l.model || "the line without a name") + (x.l.group ? ", " + x.l.group : "");
    redraw(body, any ? table("What will be added", ["Add", "In the file", "Model in GAIA", { label: "Requests per month", num: 1 }, { label: "Tokens in / out", num: 1 }, "Task class"], lines.map(x => [
      h("input", { type: "checkbox", checked: x.on, "data-key": "skip-" + x.l.key, "aria-label": "Add " + what(x), onchange: ev => { v.skip[x.l.key] = !ev.target.checked; draw(); } }),
      [x.l.model || "(no name)", x.l.group && h("small", x.l.group)],
      listButton({ "data-key": "model-" + x.l.key, "aria-label": x.model ? "Model in GAIA for " + what(x) + ": " + modelName(x.model) + (x.sure ? "" : ", please check") + ". Change" : "Choose a model for " + what(x) + ", not recognised",
        onclick: () => pickModel({ title: "Which model is “" + x.l.model + "”?", current: x.model && x.model.model, own: x.model && x.model.own_model, use: x.use || blankUseCase(), onpick: p => { v.choice[x.l.model] = p; draw(); } }) }, x.model ? modelName(x.model) : "Choose a model", !x.sure && h("small", x.model ? "Please check" : "Not recognised")),
      x.use ? count(x.use.requests) : "–", x.use ? count(x.use.tokens_in) + " / " + count(x.use.tokens_out) : "–", x.use ? TASK_ROW[x.use.task].name : "–"]), { plain: true })
      : callout("warn", "No row has output tokens. Check which column holds them."),
    all.length > lines.length && h("p.hint", "Only the " + MOST_LINES + " lines with the most output tokens are shown and added."),
    open > 0 && h("p.hint", plural(open, "line") + " will not be added. Choose a model for " + (open === 1 ? "it" : "them") + ", or clear the tick."),
    [["input", parts], ["output", outs]].map(([what, list]) => list.length > 1 && h("p.hint", "The " + what + " is the sum of " + list.map(c => "“" + c + "”").join(" and ") + ".")),
    any && h("p.hint", "Read in all: " + [["input", " input tokens, "], ["output", " output tokens and "], ["requests", " requests"]].map(([k, what]) => count(all.reduce((s, l) => s + l[k], 0)) + what).join("") + ". Compare these sums with your file."),
    any && !parts.length && h("p.hint", "The file has no column for input tokens, so they count as 0."),
    job.rows.wide > 0 && h("p.hint", wideNote(job.rows.wide)),
    inUse.filter(c => unitOf(c) > 1).map(c => h("p.hint", unitNote(c))),
    strange.length > 0 && h("p.hint", wordsNote(strange)),
    left.length > 0 && h("p.hint", leftNote(left)),
    unread > 0 && h("p.hint", plural(unread, "row") + (unread === 1 ? " has a date" : " have dates") + " that cannot be read, so check the number of days."),
    [sum.doubt, lostNote(sum.lost)].map(x => x && h("p.hint", x)),
    sum.skipped.rows.length > 0 && h("p.hint", rowsNote(sum.skipped.rows)),
    sum.skipped.other_operations > 0 && h("p.hint", plural(sum.skipped.other_operations, "row") + " left out: not a model call, or a repetition of the tokens of the calls below it."),
    sum.skipped.no_output > 0 && h("p.hint", plural(sum.skipped.no_output, "row") + " without output tokens left out."));
    view.say((named ? "Usage data from " + job.source + ". " : "") + (!any ? "No row has output tokens." : plural(all.length, "line") + " found. " + (v.days > 0 ? count(uses.length) + " can be added." : "Enter the days covered.")));
    finish(view, uses);
  }
  draw();
}
