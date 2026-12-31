/* ==========================================================================
   act.js: the ten measures applied to the current use case, and the plan.
   ========================================================================== */
const EVIDENCE_WORDS = { "measured": "Measured in studies", "modelled": "Modelled effect", "not quantified": "Direction only", "no saving": "Better evidence, no saving", "manufacturer": "Manufacturer figure" };
let actForm = null, levers = null;

/* A setting that cannot be used stays in its field with a message. The plan
   keeps the last one that worked. typed: lever id to what stands in the field. */
let typed = {}, typedFor = "";
const SETTING_RULE = { tokens: "Enter at least 1 token.", share: "Enter a share between 0 and 100%." };

function setPlan(id, value) {
  const plan = Object.assign({}, state.use.plan);
  let say = "";
  delete typed[id];
  if (value === null) delete plan[id];
  else {
    plan[id] = value;
    // Both swap the model, so only one of them can be part of the plan.
    const other = RIVAL[id];
    if (other && other in plan) { delete plan[other]; say = "Only one new model fits into a plan. “" + LEVER_ROW[other].short + "” was taken out."; }
  }
  setUse({ plan }, say);
}
function leverControl(id) {
  const kind = SETTING[id], key = "set-" + id, value = () => id in typed ? typed[id] : id in state.use.plan ? state.use.plan[id] : levers[id].value;
  const set = v => { const ok = cleanSetting(id, v); if (ok === null) { typed[id] = v; drawAct(); } else setPlan(id, ok); };
  if (kind === "model") {
    const b = listButton({ "data-key": key, onclick: () => pickModel({ title: "Which model instead?", current: value(), listed: true, onpick: p => set(p.model) }) });
    return { node: h("div.field", h("div.label", h("b", "New model")), b), sync() { b.firstChild.textContent = value() || "Choose"; b.setAttribute("aria-label", "New model: " + (value() || "none") + ". Change"); } };
  }
  if (kind === "region") return selectField({ key, label: "New region", get: value, set, options: REGION_CHOICES });
  if (kind === "tokens") return numberField({ key, label: "Output tokens per request", whole: true, get: value, set });
  if (kind === "share") return numberField({ key, label: "Cached share", percent: true, unit: "%", get: value, set });
  return null;
}
function effectOf(l) {
  if (l.why) return h("p.hint", l.why);
  if (l.change) {
    const one = (name, d) => h("span", h("small", name), h("b", changeText(d, l.comparable)));
    return h("div.effects", one("Energy", l.change.energy), one("Carbon", l.change.carbon), one("Water", l.change.water));
  }
  if (l.narrows) return h("p", "The bounds would narrow from a factor of " + sig(l.narrows.from) + " to a factor of " + sig(l.narrows.to) + " around the central value. This counts every factor, as “How sure is this?” on Estimate does.");
  return h("p", l.row.effect + ".");
}
/* The page is built once per visit. What a person can type in stays where it
   is while the numbers around it change. */
function buildAct(list) {
  const items = {}, who = { Provider: "The provider decides", User: "You decide" };
  const nodes = list.map(l => {
    const id = l.id, row = l.row, control = leverControl(id), box = h("input", { type: "checkbox", "data-key": "take-" + id, onchange: ev => setPlan(id, ev.target.checked ? (SETTING[id] ? levers[id].value : true) : null) });
    const effect = h("div.effect"), note = h("p.hint"), words = h("p", row.effect + ".");
    const li = h("li.card.lever",
      h("div.take", h("label", box, h("span.rank", { "aria-hidden": "true" }, String(row.rank)), h("span", h("b", row.short), h("small", row.lever))),
        h("p.tags", h("span.tag", EVIDENCE_WORDS[row.evidence_type] || row.evidence_type), h("span.tag", who[row.who] || "You or the provider"))),
      effect, h("div.setting", control && control.node), note,
      h("details.why", { "data-key": "why-" + id }, h("summary", "Evidence"), words, h("p.hint", row.evidence)));
    items[id] = { control, box, effect, note, words, li };
    return li;
  });
  const which = selectField({ key: "which", label: "Use case", get: () => state.editing || "", options: [],
    set: v => { const gone = v ? editRow(v, "act") : mayLeave(); if (!v && gone) closeRow(); else if (!gone) drawAct(); } });
  const owner = textField({ key: "owner", label: "Owner", placeholder: "Person or team", get: () => state.use.owner, set: v => setUse({ owner: v }) });
  const review = textField({ key: "review", type: "date", label: "Review date", get: () => state.use.review, set: v => setUse({ review: v }) });
  const f = { items, which, owner, review, late: h("p.hint"), facts: h("div"), warn: h("div"), effect: h("div.planned"), save: h("div.savebar"), ask: h("section.card.pad") };
  f.plan = h("section.card.pad", h("h2", "Your plan"), f.effect, h("div.grid2", owner.node, review.node), f.late, f.save);
  f.body = h("div.bench.actbench", h("div", h("ol.levers", nodes), f.ask), h("div.result", f.plan));
  redraw(byId("act-body"), h("div.actfor", which.node, f.facts), f.warn, f.body);
  return f;
}
/* The rows of the portfolio, and the estimate that is in no row. */
function useChoices() {
  const at = state.editing ? state.parked : state.use, name = at && callIt(at);
  return [["", name ? (state.editing ? "Your estimate: " : "Current estimate: ") + name : "A new estimate"]].concat(state.rows.map(r => [r.id, nameOf(r.use) + (r.id === state.editing && unsaved() ? " (not saved)" : "")]));
}
function drawAct() {
  const e = evaluate(state.use), shown = e.result ? e : e.partial;
  const another = typedFor !== state.opened;
  if (another) { typed = {}; typedFor = state.opened; }
  const list = leversFor(shown || evaluate(blankUseCase()));
  levers = {}; list.forEach(l => { levers[l.id] = l; });
  const f = actForm = actForm || buildAct(list);
  if (another) f.plan.scrollTop = 0;
  f.which.fill(useChoices());
  f.which.sync([]);
  redraw(f.facts, shown && [h("p", gradeChip(shown.result.grade), " ", modelName(e.use) + ", " + (e.result ? volumeWords(e.use) + ", " : "") + regionWords(e.use) + ". "),
    h("p.hint", term("fit", "Fit for purpose"), ": ", fitWords(shown), ". ", h("a", { href: "#estimate" }, "Edit the inputs"))]);
  redraw(f.warn, shown ? noticeList(shown) : callout("warn", h("p", "This use case has no result yet: " + e.problems[0].message), h("a", { href: "#estimate" }, "Complete the estimate")));
  f.body.hidden = !shown;
  if (!shown) { minibar(null); announce("No result. " + e.problems[0].message); return; }
  list.forEach(l => {
    const it = f.items[l.id];
    it.box.checked = l.chosen; it.box.disabled = !!l.why;
    it.li.className = "card lever" + (l.why ? " off" : l.chosen ? " on" : "") + (l.why || !it.control ? " plain" : "");
    if (it.control && !l.why) it.control.sync(l.id in typed ? [{ field: "set-" + l.id, message: SETTING_RULE[SETTING[l.id]] }] : []);
    it.effect.textContent = ""; add(it.effect, effectOf(l));
    it.note.textContent = l.why ? "" : l.note;
    it.words.hidden = !l.why && !l.change && !l.narrows;   // effectOf() shows it already
  });
  drawPlan(f, shown, list, !!e.result);
  const m = shown.config.model;
  // A measured figure needs no provider, and hardware of one's own has none.
  f.ask.hidden = m.tier === "T1" || e.use.deployment === "own";
  redraw(f.ask, h("h2", "Ask your provider"), h("p", (m.openness === "closed" ? "Only the provider can measure a closed model." : "Whoever hosts this model can measure it.") + " This message asks for what is needed."),
    h("details.more", { "data-key": "ask" }, h("summary", "Read the message"), h("pre", disclosureRequest(shown))), button("Copy the message", () => copyText(disclosureRequest(shown), "Message copied."), { icon: "copy" }));
}
/* Without a number of requests there is no total, so only the change is shown. */
function drawPlan(f, e, list, totals) {
  const { chosen, after, change, known } = planEffect(e, list), works = !!change;
  const line = (name, kind, key, what) => {
    const a = totals ? inPeriod(e.result[key]) : null, b = totals ? inPeriod(after.result[key]) : null, say = inOneUnit(kind, [a, b]);
    return [name, say(a), say(b), changeText(change[what], known(what))];
  };
  redraw(f.effect, chosen.length ? h("ul.plain", chosen.map(l => h("li", l.row.short + (l.text ? ": " + l.text : "")))) : h("p", "Tick the measures you will take. Their joint effect appears here."),
    works && [table("Before and after the plan, " + PERIOD[state.period].per, ["", { label: "Now", num: 1 }, { label: "With the plan", num: 1 }, { label: "Change", num: 1 }],
      [line("Energy", "kwh", "energy_month_kwh", "energy"), line("Carbon", "kg", "carbon_kg", "carbon"), line("Water", "l", "water_l", "water")], { caption: true }),
      h("p", "Energy grade: ", gradeChip(e.result.grade), after.result.grade === e.result.grade ? ", unchanged" : [" to ", gradeChip(after.result.grade)]), totals && periodSwitch(),
      h("p.hint", "The measures are calculated together, so this can be less than the sum of the single effects." + (known("carbon") ? "" : " The size of one of them is not known, so only the direction is shown."))]);
  f.owner.sync(); f.review.sync(); f.late.textContent = ""; add(f.late, e.use.review < today() ? reviewWords(e.use) : ""); f.late.hidden = !f.late.textContent;
  const row = editedRow(), carbon = works ? ", carbon " + changeText(change.carbon, known("carbon")) : "";
  redraw(f.save, row ? button("Save changes", saveEdited, { kind: "primary", icon: "check", idle: !unsaved(), twin: "save" }) : button("Add to portfolio with this plan", addCurrent, { kind: "primary", icon: "plus", disabled: !totals, twin: "save" }),
    !row && !totals && h("p.hint", "Enter the requests per month first."));
  announce(chosen.length ? "Plan with " + plural(chosen.length, "measure") + carbon + (works ? ", grade " + after.result.grade : "") + "." : "No measure chosen.");
  minibar(f.plan, chosen.length > 0 && [gradeChip((after.result || e.result).grade), h("span", h("b", plural(chosen.length, "measure")), carbon || " in your plan")], "See plan");
}
