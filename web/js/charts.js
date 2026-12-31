/* ==========================================================================
   charts.js: small charts from HTML boxes.

   Positions are percentages, so a chart fits its box at every width and its
   text keeps the size of the page. Every chart says its message in words as
   well, or stands beside a table with the same numbers.
   ========================================================================== */
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const percent = x => (100 * x).toFixed(3) + "%";
/* 0 to 1 along a logarithmic axis from lo to hi. */
const logScale = (lo, hi) => x => x > 0 ? clamp(Math.log(x / lo) / Math.log(hi / lo), 0, 1) : 0;

/* 1, 10, 100 and, when few of those fit, also 2 and 5 or 3. */
function logTicks(lo, hi) {
  if (!(lo > 0 && hi > lo && isFinite(hi))) return [];
  const from = Math.floor(Math.log10(lo)), to = Math.ceil(Math.log10(hi)), span = Math.log10(hi / lo);
  const steps = span < 1.3 ? [1, 2, 5] : span < 2.6 ? [1, 3] : [1], every = span > 7 ? 2 : 1, out = [];
  for (let e = from; e <= to; e++) {
    if (e % every) continue;
    steps.forEach(s => { const v = Number((s * Math.pow(10, e)).toPrecision(3)); if (v >= lo && v <= hi) out.push(v); });
  }
  return out;
}

const spanWords = (kind, low, central, high) => show(kind, central) + " (" + range(kind, low, central, high) + ")";
const gradeSpan = e => e.grade_low === e.grade_high ? "at both bounds" : e.grade_low + " to " + e.grade_high + " within the bounds";

/* The energy of one request on the bands of its task class. */
function gradeAxis(e) {
  const g = e.config.grading, r = e.result, edges = [g.a, g.b, g.c, g.d], lo = g.a / 10, hi = g.d * 3.4, at = logScale(lo, hi);
  const from = [lo].concat(edges), to = edges.concat(hi), low = e.low(r.energy_wh), high = e.high(r.energy_wh);
  return h("figure.axis", { role: "img", "aria-label": "Energy per request on the bands of the " + g.name + " class: " + spanWords("wh", low, r.energy_wh, high)
      + ". " + engine.GRADES.map((x, i) => x + (i < 4 ? " up to " + sig(edges[i]) : " above " + sig(g.d))).join(", ") + " Wh." },
    h("div.bands", null, engine.GRADES.map((x, i) => h("span.g-" + x + (x === r.grade ? ".on" : ""), { style: { width: percent(at(to[i]) - at(from[i])) } }, x))),
    h("div.track", null,
      h("i.whisker", { style: { left: percent(at(low)), width: percent(Math.max(at(high) - at(low), 0.004)) } }),
      h("i.dot", { style: { left: percent(at(r.energy_wh)) } })),
    h("div.ticks", null, edges.map((x, i) => h("span", { style: { left: percent(at(x)) } }, sig(x) + (i === 3 ? " Wh" : "")))));
}

/* Parts of one total. parts: [{ label, value }], at most three. */
function partsBar(title, kind, parts, note) {
  const total = parts.reduce((s, p) => s + p.value, 0), scale = commonScale(kind, parts.map(p => p.value).concat(total));
  return h("div.parts", null,
    h("div.parts-head", null, h("h3", null, title), h("b", null, inScale(scale, total) + " " + scale[1])),
    total > 0 && h("div.bar", { "aria-hidden": "true" }, parts.map((p, i) => p.value > 0 && h("i.p" + (i + 1), { style: { "flex-grow": String(p.value / total) } }))),
    h("ul.legend", null, parts.map((p, i) => h("li", null, h("i.p" + (i + 1), { "aria-hidden": "true" }), h("span", null, p.label),
      h("span.v", null, inScale(scale, p.value) + " " + scale[1] + (total > 0 ? " (" + sig(100 * p.value / total, 2) + "%)" : ""))))),
    note && h("p.note", null, note));
}

/* One line per row: low, central and high on a shared logarithmic axis. The
   caption names the common unit. A row far below it brings its own.
   rows: [{ label, low, central, high, base }] */
function intervalChart(caption, kind, rows) {
  const seen = rows.filter(r => r.central > 0);
  if (!seen.length) return h("p.note", null, "Every value is zero.");
  const lo = Math.min(...seen.map(r => r.low)) / 1.25, hi = Math.max(...seen.map(r => r.high)) * 1.25, at = logScale(lo, hi);
  const ticks = logTicks(lo, hi), scale = commonScale(kind, seen.map(r => r.central));
  const own = r => fitScale(scale, kind, r.central), unit = s => s === scale ? "" : " " + s[1];
  const grid = () => ticks.map(t => h("i.gridline", { style: { left: percent(at(t)) } }));
  return h("figure.intervals", null, h("figcaption", null, caption + ", " + scale[1] + ", logarithmic axis. The line runs from the low to the high bound."),
    rows.map(r => h("div.irow", null, h("span.name", null, r.label),
      h("div.track", { "aria-hidden": "true" }, grid(), r.central > 0 && [
        h("i.whisker", { style: { left: percent(at(r.low)), width: percent(at(r.high) - at(r.low)) } }),
        h("i.dot" + (r.base ? ".base" : ""), { style: { left: percent(at(r.central)) } })]),
      h("span.v", null, h("b", null, inScale(own(r), r.central) + unit(own(r))), h("small", null, inScale(own(r), r.low) + " to " + inScale(own(r), r.high) + unit(own(r)))))),
    h("div.irow.foot", { "aria-hidden": "true" }, h("span.name"), h("div.ticks", null, ticks.map(t => h("span", { style: { left: percent(at(t)) } }, sig(t / scale[2])))), h("span.v")));
}

/* Lengths from zero. rows: [{ label, share, value, mark }] */
function shareBars(rows) {
  const top = Math.max(...rows.map(r => r.share), 1e-12);
  return h("ul.shares", null, rows.map(r => h("li", null,
    h("span.name", null, r.mark, r.label),
    h("span.rail", { "aria-hidden": "true" }, h("i", { style: { width: percent(r.share / top) } })),
    h("span.v", null, r.value))));
}

/* The probability of each letter, for the 3.0 preview. */
function oddsBar(odds) {
  const said = engine.GRADES.filter(g => odds[g] >= 0.005);
  return h("div", null, h("div.odds", { "aria-hidden": "true" }, said.map(g => h("span.g-" + g, { style: { "flex-grow": String(odds[g]) } }, odds[g] >= 0.07 && h("b", null, g)))),
    h("p", null, said.map(g => g + " " + chance(odds[g])).join(", ") + "."));
}

/* Every model as a dot: one row per class, one shared logarithmic axis. Dots
   that would overlap are stacked. Rows of a class that share one placeholder
   become a single ring with their number. The arrow keys walk through it. */
function modelStrip(models, pick) {
  if (!models.length) return null;
  const lo = Math.min(...models.map(m => m.e_out)) / 1.3, hi = Math.max(...models.map(m => m.e_out)) * 1.3, at = logScale(lo, hi), ticks = logTicks(lo, hi);
  const tip = h("p.tip", { role: "status" }), dots = [];
  const mark = (x, level, label, cls, onclick) => {
    const b = h("button.mdot." + cls, { type: "button", tabindex: dots.length ? "-1" : "0", "aria-label": label, onclick,
      onmouseenter: () => { tip.textContent = label; }, onfocus: () => { tip.textContent = label; },
      style: { left: percent(x), bottom: (6 + level * 13) + "px" } }, cls === "shared" ? onclick.n : null);
    dots.push(b);
    return b;
  };
  const say = m => m.model + ", " + m.provider + ": " + sig(m.lo, 2) + " / " + sig(m.e_out) + " / " + sig(m.hi, 2) + " Wh, " + m.tier + (m.openness === "open" ? ", open weights" : ", closed weights");
  // The chart is drawn before it has a width, so this is what the window leaves for it.
  const px = Math.min(innerWidth, 1288) - (onPhone.matches ? 152 : 198);
  const rows = D.classes.map(cls => {
    const mine = models.filter(m => m.cls === cls).sort((a, b) => a.e_out - b.e_out);
    if (!mine.length) return null;
    // Each mark takes the lowest place where it covers no other one.
    const shared = {}, taken = [], marks = [];
    mine.filter(m => m.anchored).forEach(m => { (shared[m.e_out] = shared[m.e_out] || []).push(m); });
    let deep = 0;
    const place = (x, wide, high) => {
      const near = taken.filter(t => Math.abs(t.x - x) * px < (t.wide + wide) / 2 + 1);
      let level = 0;
      while (near.some(t => level < t.level + t.high && t.level < level + high)) level++;
      taken.push({ x, wide, high, level });
      deep = Math.max(deep, level + high - 1);
      return level;
    };
    mine.filter(m => !m.anchored).forEach(m => { const x = at(m.e_out); marks.push(mark(x, place(x, 11, 1), say(m), m.openness, () => pick(m.model))); });
    Object.keys(shared).forEach(v => {
      const list = shared[v], go = () => pick(null, cls), x = at(Number(v)); go.n = String(list.length);
      marks.push(mark(x, place(x, 28, 22 / 13), plural(list.length, "closed " + cls + " model") + " without a published figure " + (list.length > 1 ? "share" : "has") + " the placeholder " + sig(Number(v)) + " Wh", "shared", go));
    });
    return h("div.srow", null, h("span.name", null, h("b", null, cls), h("small", null, plural(mine.length, "model"))),
      h("div.track", { style: { height: (28 + deep * 13) + "px" } }, ticks.map(t => h("i.gridline", { style: { left: percent(at(t)) } })), marks));
  });
  const walk = ev => {
    const i = dots.indexOf(document.activeElement), step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
    if (i < 0 || !step) return;
    ev.preventDefault();
    const next = dots[clamp(i + step, 0, dots.length - 1)];
    dots[i].tabIndex = -1; next.tabIndex = 0; next.focus();
  };
  return h("figure.strip", { onkeydown: walk },
    h("figcaption", null, h("b", null, "Wh per 1,000 output tokens"), h("span", null, "Logarithmic axis. Each step to the right is a multiple, not an addition.")),
    h("ul.legend.inline", { "aria-hidden": "true" }, h("li", null, h("i.mdot.open"), "Open weights"), h("li", null, h("i.mdot.closed"), "Closed weights"), h("li", null, h("i.mdot.shared", null, "n"), "Placeholder shared by n closed models")),
    rows, h("div.srow.foot", { "aria-hidden": "true" }, h("span.name"), h("div.ticks", null, ticks.map(t => h("span", { style: { left: percent(at(t)) } }, sig(t))))), tip);
}
