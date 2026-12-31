/* ==========================================================================
   fields.js: form controls. Each call returns { node, sync }. The control is
   built once and sync() brings it up to date, so nothing is ever redrawn
   under the cursor of a person who is typing.
   ========================================================================== */
let fieldCount = 0;
const fieldId = () => "f" + (++fieldCount);

/* Label, control, hint and message, wired together for a screen reader. */
function frame(o, id, control, extra) {
  const bad = h("p.bad", { id: id + "-bad", hidden: true });
  if (o.hint) control.setAttribute("aria-describedby", id + "-hint");
  const node = h("div.field" + (o.cls ? "." + o.cls : ""), null,
    h("div.label", null, h("label", { for: id }, o.label), o.term && helpFor(o.term)),
    control.parentNode || control, extra, o.hint && h("p.hint", { id: id + "-hint" }, o.hint), bad);
  const tell = problem => {
    bad.hidden = !problem; bad.textContent = problem || "";
    if (problem) control.setAttribute("aria-invalid", "true"); else control.removeAttribute("aria-invalid");
    control.setAttribute("aria-describedby", [problem ? id + "-bad" : "", o.hint ? id + "-hint" : ""].filter(Boolean).join(" ") || id + "-bad");
  };
  return { node, tell };
}
const messageFor = (problems, key) => ((problems || []).find(p => p.field === key) || {}).message || "";

/* A number the way people write it: 10,000 or 10 000 or 250k. The value that
   was understood is shown as soon as it differs from what was typed.
   o: key, label, hint, unit, term, whole, percent, get(), set(n), and
   max    the largest sensible value, which settles what "1,125" means
   field  the name of the field in problemsOf(), when it is not the key */
function numberField(o) {
  const id = fieldId(), k = o.percent ? 100 : 1;
  // The text that the page wrote, and the number it stands for. That text is
  // never read again: 312.125 must not come back as 312,125.
  let text = "", value = null, opened = -1;
  const input = h("input", { id, type: "text", inputmode: o.whole ? "numeric" : "decimal", autocomplete: "off", spellcheck: "false", "data-key": o.key, placeholder: o.placeholder });
  const echo = h("span.echo", { "aria-hidden": "true" });
  const box = h("div.input", null, input, o.unit && h("span.unit", { "aria-hidden": "true" }, o.unit));
  const f = frame(o, id, input, echo);
  if (o.unit) f.node.querySelector("label").appendChild(h("span.sr", null, ", in " + o.unit));
  const read = () => {
    if (input.value === text) return value;
    const n = parseNumber(input.value, o.whole, o.percent ? 100 : o.max);
    return n === null ? null : tidy(n / k);
  };
  const write = v => { value = v; text = v === null ? "" : count2(v * k); input.value = text; echo.textContent = ""; };
  input.addEventListener("input", () => {
    const n = read(), plain = n === null ? "" : count2(n * k);
    echo.textContent = plain && plain.replace(/,/g, "") !== input.value.trim().replace(/[,\s]/g, "") ? "= " + plain : "";
    o.set(n);
  });
  input.addEventListener("blur", () => { const n = read(); if (n !== null && input.value !== text) write(n); });
  return { node: f.node, input, sync(problems) {
    const v = isNum(o.get()) ? o.get() : null, now = read(), same = v === null ? now === null : now !== null && Math.abs(now - v) <= 1e-9 * Math.abs(v);
    // Text that nobody could read belongs to the use case it was typed for.
    if (!same || opened !== state.opened) write(v);
    opened = state.opened;
    const typed = input.value.trim();
    f.tell(typed && read() === null ? "“" + typed + "” is not a number. Write it like 10,000 or 250k." : messageFor(problems, o.field || o.key));
  } };
}
/* Every digit a person typed, up to nine places. */
const count2 = x => x.toLocaleString("en-US", { maximumFractionDigits: 9 });

function textField(o) {
  const id = fieldId(), max = o.max || 120, full = h("p.sr", { role: "status" });
  // The browser cuts what is longer, and would not say so. A screen reader only
  // speaks what arrives in a place that was there before.
  const measureUp = () => { const now = input.value.length < max ? "" : "This field holds up to " + max + " characters."; full.className = now ? "hint" : "sr"; if (full.textContent !== now) full.textContent = now; };
  const input = h(o.long ? "textarea" : "input", { id, type: o.long ? null : o.type || "text", rows: o.long, maxlength: max, autocomplete: "off", placeholder: o.placeholder, "data-key": o.key,
    oninput: () => { measureUp(); o.set(input.value); } });
  const f = frame(o, id, input, full);
  return { node: f.node, input, sync(problems) { if (input.value !== (o.get() || "")) input.value = o.get() || ""; measureUp(); f.tell(messageFor(problems, o.field || o.key)); } };
}

/* options: [value, label] or { group, options }. fill() replaces them. A closed
   list of the browser cuts a long choice, so a text of the page shows it. */
function selectField(o) {
  const id = fieldId(), one = x => h("option", { value: x[0] }, x[1]), face = h("span.face", { "aria-hidden": "true" });
  const show = () => { face.textContent = (input.selectedOptions[0] || {}).text || ""; };
  const input = h("select", { id, "data-key": o.key, oninput: show, onchange: () => o.set(input.value) });
  let filled = "";
  const fill = list => {
    if (JSON.stringify(list) === filled) return;
    filled = JSON.stringify(list);
    input.textContent = "";
    add(input, list.map(x => x.group ? h("optgroup", { label: x.group }, x.options.map(one)) : one(x)));
  };
  fill(o.options);
  const f = frame(o, id, h("div.select", null, input, face, icon("chevron")).firstChild);
  return { node: f.node, input, fill, sync(problems) {
    const v = o.get();
    // A value from a link or a file that the table does not have stays visible.
    const odd = input.querySelector("[data-odd]");
    if (odd && odd.value !== v) odd.remove();
    if (!Array.from(input.options).some(x => x.value === v)) input.insertBefore(h("option", { value: v, "data-odd": "" }, v + " (not in the table)"), input.firstChild);
    input.value = v; show();
    f.tell(messageFor(problems, o.field || o.key));
  } };
}

/* One choice from a few, as cards or as a row of buttons. Real radio buttons,
   so the arrow keys work. o.options: { value, title, text, note } */
function choiceField(o) {
  const name = fieldId(), hint = o.hint && name + "-hint";
  const inputs = o.options.map(x => h("input", { type: "radio", name, value: x.value, "data-key": o.key + "-" + x.value, onchange: ev => { if (ev.target.checked) o.set(x.value); } }));
  const node = h("fieldset." + (o.cards ? "cards" : "segments"), { "aria-describedby": hint },
    h("legend", { class: o.quiet ? "sr" : null }, o.label), o.term && helpFor(o.term),
    h("div.choices", null, o.options.map((x, i) => h("label", null, inputs[i], h("span.choice", null, h("b", null, x.title.split("/").map((t, j) => j ? ["/", h("wbr"), t] : t)), x.text && h("span", null, x.text), x.note && h("small", null, x.note))))),
    o.hint && h("p.hint", { id: hint }, o.hint));
  return { node, sync() { const v = String(o.get()); inputs.forEach(i => { i.checked = i.value === v; }); } };
}

/* A fit-for-purpose question: yes, no, or not answered yet, and the evidence. */
function questionField(q, i, o) {
  const pick = choiceField({
    key: "fit-" + q.id, label: q.question, options: [{ value: "true", title: "Yes" }, { value: "false", title: "No" }, { value: "null", title: "Not answered" }],
    get: () => o.answer(i), set: v => o.setAnswer(i, v === "true" ? true : v === "false" ? false : null),
  });
  const note = textField({ key: "evidence-" + q.id, label: "Evidence", hint: q.evidence + ".", max: 500, long: 2, get: () => o.evidence(i), set: v => o.setEvidence(i, v) });
  const advice = h("p.advice", null, q.if_no + ".");
  const node = h("div.question", null, h("p.qname", null, h("b", null, q.name)), pick.node, note.node, advice);
  return { node, sync() {
    pick.sync(); note.sync();
    note.node.hidden = o.answer(i) !== true && !o.evidence(i) && !note.node.contains(document.activeElement);
    advice.hidden = o.answer(i) !== false;
  } };
}

const section = (title, intro, ...kids) => h("section.group", null, h("h2", null, title), intro && h("p.hint", null, intro), kids);

/* Month or year, the same switch on every view. */
function periodSwitch() {
  const c = choiceField({ key: "period", label: "Period of the totals", quiet: true, get: () => state.period, set: setPeriod,
    options: [{ value: "month", title: "Per month" }, { value: "year", title: "Per year" }] });
  c.sync();
  return c.node;
}
