/* ==========================================================================
   reference.js: the tables of the Method and Data pages, from the same data
   the calculator uses.
   ========================================================================== */
const drawn = {};
const K = D.constants;
/* 5e3 as 5 × 10³ */
const powerOfTen = x => x.toExponential(1).replace(/e\+?(\d+)$/, (all, e) => " × 10" + e.replace(/\d/g, d => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]));

function drawMethod() {
  if (drawn.method) return;
  drawn.method = true;
  const eq = (name, formula, text) => h("div.eq", null, h("b", null, name), h("code", null, formula), h("p", null, text));
  redraw(byId("method-equations"), h("div.card.pad.eqs", null,
    eq([term("it_energy", "IT energy"), " per request, Wh"], "E_IT = e_out × (T_out + T_in × (1 − c) / k) / 1000", ["e_out is the energy per 1,000 output tokens of the model row. T_in and T_out are the tokens, c the share of the input served from a ", term("cache", "cache"), ". Reading a token takes 1/k of the energy of writing one, with k = " + sig(K.k_in.value) + " (range " + sig(K.k_in.low) + " to " + sig(K.k_in.high) + ")."]),
    eq("Energy per request, Wh", "E = E_IT × PUE", [term("pue", "PUE"), " adds the overhead of the building."]),
    eq("Carbon, g CO₂e", "C = E × CI / 1000", [term("ci", "CI"), " is the grid intensity in g per kWh. Location-based and market-based carbon use the same formula with different factors."]),
    eq("Embodied carbon", "M = C × embodied share", ["Default " + sig(K.embodied_adder.value * 100) + "%, range " + sig(K.embodied_adder.low * 100) + "% to " + sig(K.embodied_adder.high * 100) + "%. ", term("embodied", "What is embodied carbon?")]),
    eq("Water, mL", "W = E_IT × WUE + E × EWIF", [term("wue", "WUE"), " is the water used on site, ", term("ewif", "EWIF"), " the water used at power stations."]),
    eq("Model energy without a measurement, Wh per 1,000 output tokens", "e_out = 1000 × 2 × N / (η × u) / 3600 × S", ["For open models of a known size. N is the number of ", term("active", "active parameters"), ", η = " + powerOfTen(K.eta_hw.value) + " operations per joule, u = " + sig(K.utilisation_u.value) + " utilisation, S = " + sig(K.serving_stack_s.value) + " for the rest of the server."])));
  redraw(byId("method-tiers"), table("Evidence tiers", ["Tier", "What it means", { label: "Smallest band", num: 1 }, { label: "Current models", num: 1 }], D.tiers.map(t => [[tierBadge(t), " ", TIER_NAME[t]], TIER_WORDS[t] + ".", "×/÷ " + sig(tierBand(t)), count(CURRENT.filter(m => m.tier === t).length)])),
    h("p.note", null, plural(CURRENT.filter(m => m.derived).length, "current model") + " of tier T4 are calculated from parameters, " + count(CURRENT.filter(m => m.anchored).length) + " are ", term("placeholder", "placeholders"), "."));
  redraw(byId("method-grades"), table("Upper limit of each grade in Wh per request", ["Task class", "Typical work", { label: "Example tokens", num: 1 }].concat(engine.GRADES.map(g => ({ label: g === "E" ? "E, above" : g + ", up to", num: 1 }))),
    D.grading.map(g => [g.name, g.desc, profile(g), sig(g.a), sig(g.b), sig(g.c), sig(g.d), sig(g.d)])));
  redraw(byId("method-fit"), h("div.cols.three", null, D.frugality.map(q => h("div.card.pad", null, h("h3", null, q.name), h("p", null, q.question), h("p.hint", null, "Evidence: " + q.evidence + "."))))
    , table("What the grade and the check mean together", ["Grade", "Fit for purpose", "Guidance"], D.guidance.map(g => [g.grades.split("").join(" or "), g.flags.split("|").length > 3 ? "Any answer" : g.flags.split("|").join(" or "), g.guidance]), { caption: true }),
    h("p.note", null, "F0: all three questions passed. F1: one failed. F2+: two or three failed. An open question leaves the flag at “Not assessed”."));
  const dry = D.regions.filter(r => !r.ewif_source).length;
  byId("method-water").textContent = dry ? "The off-site factor of " + dry + " of the " + D.regions.length + " regions has no recorded source yet." : "";
  redraw(byId("method-standards"), table("Standards GAIA builds on", ["Standard", "Role in GAIA"], D.standards.map(s => [s.name, s.note.slice(0, 1).toUpperCase() + s.note.slice(1)])));
  redraw(byId("method-frameworks"), h("details.more", { "data-key": "fw" }, h("summary", null, "Other frameworks and tools"), table("Other frameworks", ["Framework", "Organisation", "What it does", "Relation to GAIA"], D.frameworks.map(f => [f.framework, [f.org, h("small", null, f.type)], f.what, f.relation]))),
    h("details.more", { "data-key": "al" }, h("summary", null, "Reporting frameworks and the GAIA output that supports them"), table("Reporting frameworks", ["Framework", "Element", "Requirement", "GAIA output that supports it"], D.alignment.map(a => [a.framework, a.element, a.requirement, a.gaia_output])),
      h("p.note", null, "This table shows where a GAIA figure can be used. It does not say that a requirement is met.")));
  redraw(byId("method-glossary"), h("dl.glossary", null, Object.keys(D.glossary).map(k => D.glossary[k]).sort((a, b) => a.term.localeCompare(b.term)).map(g => h("div", null, h("dt", null, g.term, g.short && h("small", null, " " + g.short)), h("dd", null, g.text)))));
}

function drawData() {
  if (drawn.data) return;
  drawn.data = true;
  const n = (label, unit) => ({ label: label + (unit ? ", " + unit : ""), num: 1 }), three = (lo, x, hi) => [h("b", null, sig(x)), h("small", null, sig(lo) + " to " + sig(hi))];
  const part = (id, title, text, node) => h("section", { id }, h("h2", null, title), h("p.prose", null, text), node);
  const byCarbon = D.regions.slice().sort((a, b) => a.ci - b.ci);
  redraw(byId("data-body"),
    part("d-regions", "Electricity grids", "Annual average carbon intensity and off-site water of each region, from the cleanest grid to the dirtiest.",
      table("Electricity grids", ["Region", n("Carbon", "g CO₂e/kWh"), n("Off-site water", "L/kWh"), "Dated", "Source"], byCarbon.map(r => [[r.region, r.notes && h("small", null, r.notes)], three(r.ci_lo, r.ci, r.ci_hi), three(r.ewif_lo, r.ewif, r.ewif_hi), r.vintage, [r.source, h("small", null, "Water: " + waterSource(r))]]))),
    part("d-facilities", "Data centres", "Profiles for the overhead of the building and for on-site water. Use the figures of your own site when you have them.",
      table("Data centres", ["Profile", n("PUE"), n("On-site water", "L/kWh"), "Source"], D.facilities.map(f => [[f.profile, f.notes && h("small", null, f.notes)], three(f.pue_lo, f.pue, f.pue_hi), three(f.wue_lo, f.wue, f.wue_hi), f.source]))),
    part("d-constants", "Method constants", "The values the equations use, with the range the specification states.",
      table("Method constants", ["Constant", n("Value"), "Range", "Unit", "Source and note"], Object.keys(K).map(id => { const c = K[id]; return [id, c.value >= 1e6 ? powerOfTen(c.value) : String(c.value), c.low === null ? "–" : sig(c.low) + " to " + sig(c.high), c.unit, [c.source, c.note && h("small", null, c.note)]]; }))),
    part("d-levers", "Mitigation measures", "In the order of their evidence. “Direction only” means that no source for the size of the effect has been recorded.",
      table("Mitigation measures", ["Measure", "Who decides", "Acts on", "Kind of evidence", "Effect", "Source"], D.mitigation.map(l => [l.rank + ". " + l.lever, l.who, l.acts_on, EVIDENCE_WORDS[l.evidence_type], l.effect, l.evidence]))),
    part("d-everyday", "Everyday equivalents", "Used only to illustrate a result, never to calculate one.",
      table("Everyday equivalents", ["Quantity", "Per", n("Factor"), "Equivalent", "Source"], D.equivalents.map(q => [q.quantity, q.per_unit, sig(q.factor), q.equivalent, q.source]))),
    part("d-models", "Models", "The model table has its own page with search, filters and a chart.", h("p", null, h("a", { href: "#models" }, "Open the model table"))));
}
