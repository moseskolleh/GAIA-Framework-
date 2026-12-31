/* ==========================================================================
   dom.js: building blocks for every view.

   Text always goes in as a text node. Nothing a user, a link or a file
   supplies is ever read as markup.
   ========================================================================== */
const byId = id => document.getElementById(id);
const onPhone = matchMedia("(max-width: 43.75em)");   // the same width as in web/css

/* A date in a text stays on one line. The one at the end of "gpt-4o-2024-08-06" is a part of the name. */
function add(node, kids) {
  [kids].flat(Infinity).forEach(k => {
    if (k === null || k === undefined || k === false || k === "") return;
    if (typeof k === "object") node.appendChild(k);
    else String(k).split(/(\d{4}-\d\d-\d\d)/).forEach((x, i, all) => {
      const text = document.createTextNode(x), box = i % 2 && !/[\w-]$/.test(all[i - 1]) ? document.createElement("span") : text;
      if (box !== text) { box.className = "date"; box.appendChild(text); }
      if (x) node.appendChild(box);
    });
  });
  return node;
}
/* h("button.btn.primary", { type: "button", onclick: save }, "Save"), or without attributes h("p.hint", "Saved.") */
const AS_PROPERTY = ["value", "checked", "disabled", "hidden", "open", "selected"];
function h(tag, ...kids) {
  const parts = tag.split("."), node = document.createElement(parts[0]), attrs = kids[0] && kids[0].constructor === Object ? kids.shift() : {};
  if (parts.length > 1) node.className = parts.slice(1).join(" ");
  Object.keys(attrs).forEach(k => {
    const v = attrs[k];
    if (v === null || v === undefined) return;
    if (k.slice(0, 2) === "on") node.addEventListener(k.slice(2), v);
    else if (k === "style") Object.keys(v).forEach(p => node.style.setProperty(p, v[p]));
    else if (AS_PROPERTY.indexOf(k) >= 0) node[k] = v;
    else if (v !== false) node.setAttribute(k, v === true ? "" : v);
  });
  return add(node, kids);
}

const ICONS = {
  check: "M5 12.5l4.5 4.5L19 7.5", close: "M6 6l12 12M18 6L6 18", plus: "M12 5v14M5 12h14",
  down: "M12 4v12m0 0l-4.5-4.5M12 16l4.5-4.5M5 20h14", up: "M12 20V8m0 0L7.5 12.5M12 8l4.5 4.5M5 4h14",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  copy: "M9 9h10v11H9zM5 15V4h10", edit: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4", bin: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4.5 4.5", warn: "M12 4L2.8 20h18.4zM12 10v4.5M12 17.2v.3",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.5M12 7.5v.3", print: "M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z",
  chevron: "M8 10l4 4 4-4", lower: "M12 5v14m0 0l-5-5m5 5l5-5", higher: "M12 19V5m0 0l-5 5m5-5l5 5", same: "M6 9.5h12M6 14.5h12",
  system: "M4 5h16v11H4zM9 20h6M12 16v4", moon: "M20.5 14.3A8.6 8.6 0 0 1 9.7 3.5a8.6 8.6 0 1 0 10.8 10.8z",
  sort: "M8 10l4-4 4 4M8 14l4 4 4-4", help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.6 9.4a2.5 2.5 0 1 1 3.5 2.6c-.8.4-1.1.8-1.1 1.7M12 16.6v.3",
  sun: "M12 16.2a4.2 4.2 0 1 0 0-8.4 4.2 4.2 0 0 0 0 8.4zM12 2v2.4M12 19.6V22M2 12h2.4M19.6 12H22M4.9 4.9l1.7 1.7M17.4 17.4l1.7 1.7M19.1 4.9l-1.7 1.7M6.6 17.4l-1.7 1.7",
};
function icon(name) {
  const NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.setAttribute("class", "icon");
  p.setAttribute("d", ICONS[name]); s.appendChild(p);
  return s;
}
/* A button that opens a list has the arrow of the lists beside it. */
const listButton = (attrs, ...inside) => h("button.cellbtn", Object.assign({ type: "button" }, attrs), h("span", inside), icon("chevron"));
/* idle: there is nothing to do now, but the control keeps the focus.
   twin: the same word on two buttons that stand in for each other. */
const button = (label, onclick, o) => h("button.btn" + (o && o.kind ? "." + o.kind : ""), {
  type: "button", onclick: o && o.idle ? null : onclick, "data-key": (o && o.key) || label, "data-twin": o && o.twin, "aria-label": o && o.name,
  disabled: !!(o && o.disabled), "aria-disabled": o && o.idle ? "true" : null, title: o && o.title,
}, o && o.icon && icon(o.icon), o && o.bare ? null : label);
const textLink = (label, onclick, key) => h("button.link", { type: "button", onclick, "data-key": key || label }, label);

/* ------------------------------------------------------------ the focus */
const topDialog = () => Array.from(document.querySelectorAll("dialog[open]")).pop();
/* The controls that a redraw has put in the place of this one. */
const twins = (box, node) => ["data-key", "data-twin"].flatMap(name => {
  const word = node && node.getAttribute ? node.getAttribute(name) : null;
  return word ? Array.from(box.querySelectorAll("[" + name + "]")).filter(n => n.getAttribute(name) === word) : [];
});
/* Whoever uses the keyboard has to see the focus. After a click nothing jumps. */
function giveFocus(node) {
  if (/^(H\d|P)$/.test(node.tagName)) node.tabIndex = -1;
  node.focus({ preventScroll: true });
  if (node.matches(":focus-visible")) node.scrollIntoView({ block: "nearest" });
}
/* A message or a bar that comes up at the lower edge must not cover what has
   the focus. What it does not cover stays where it is, and so does what someone
   has scrolled away from. */
function uncover(by) {
  const node = document.activeElement, r = node.getBoundingClientRect(), c = by.getBoundingClientRect();
  if (node.matches(":focus-visible") && r.bottom > c.top && r.top < innerHeight && r.right > c.left && r.left < c.right) node.scrollIntoView({ block: "nearest" });
}
/* Gives the focus to the first of these controls that is still there, or to
   its twin. In a closed menu that is the button of the menu. The heading of
   the box, or of what stands around it, takes the focus without any of them. */
function focusAgain(nodes, box) {
  const top = topDialog(), within = top || byId("view-" + state.view), usable = n => n.isConnected && !n.disabled && n.getClientRects().length > 0 && (!top || top.contains(n));
  const near = n => { const menu = n.closest("details:not([open])"), s = menu && menu.querySelector("summary"); return s && !s.contains(n) ? s : n; };
  const again = nodes.filter(n => n && n !== document.body).map(n => [n].concat(twins(within, n)).map(near).find(usable)).find(Boolean);
  giveFocus(again || [box, box && box.closest("section"), within].map(b => b && Array.from(b.querySelectorAll("h1, h2, h3")).find(usable)).find(Boolean));
}

/* Redraw a box without losing the reader's place. The control with the same
   data-key gets the focus back, and open details stay open. */
function redraw(box, ...kids) {
  const on = document.activeElement, inside = on !== box && box.contains(on);
  const open = Array.from(box.querySelectorAll("details[open][data-key]"), d => d.getAttribute("data-key"));
  box.textContent = "";
  add(box, kids);
  box.querySelectorAll("details[data-key]").forEach(d => { if (open.indexOf(d.getAttribute("data-key")) >= 0) d.open = true; });
  if (!inside) return;
  const again = twins(box, on).find(n => !n.disabled);
  if (again) giveFocus(again); else focusAgain([], box);
}

/* --------------------------------------------------------- telling people */
/* An open dialog silences and covers the rest of the page, so each has places
   for messages of its own. A screen reader only speaks what arrives in a place
   that was there before. */
const surface = () => topDialog() || document.body;
const messages = () => h("div.messages", h("div.toasts", { role: "status" }), h("p.sr.live", { "aria-live": "polite" }));
const placeFor = name => surface().querySelector(":scope > .messages > ." + name);

let liveTimer = 0;
/* For a screen reader: one sentence, once the typing stops. What is wrong with
   the field in use comes first. */
function announce(text) {
  clearTimeout(liveTimer);
  liveTimer = setTimeout(() => {
    const on = document.activeElement, bad = on.hasAttribute("aria-invalid") && byId(on.id + "-bad"), wrong = bad ? bad.textContent : "";
    const say = wrong && text.indexOf(wrong) < 0 ? wrong + " " + text : text, live = placeFor("live");
    if (live.textContent !== say) live.textContent = say;
  }, 700);
}
/* To another place on the same view. The focus goes along, so that the next Tab
   continues from there. */
function jumpTo(node) {
  node.scrollIntoView();
  node.tabIndex = -1;
  node.focus({ preventScroll: true });
}
/* A message at the bottom of the window, with Undo for a step that can be taken
   back. On the keyboard the next Tab leads to it, wherever the page has put the
   focus, and Tab from its last button leads back there. It waits while someone
   is on it, and while a dialog covers it. from is the control that caused it. */
let toastTimer = 0, endToast = () => {};
function toast(text, undo, from) {
  endToast();
  const host = surface(), box = placeFor("toasts");
  let visited = !undo, last = null;
  from = from || document.activeElement;
  const back = () => focusAgain([last, from]);
  const stop = () => clearTimeout(toastTimer), later = () => { stop(); toastTimer = setTimeout(() => { if (host === surface()) close(); else later(); }, undo ? 20000 : 6000); };
  function close() { const inside = box.contains(document.activeElement); endToast(); if (inside) back(); }
  const tab = ev => {
    if (ev.key !== "Tab" || ev.altKey || ev.ctrlKey || ev.metaKey || host !== surface()) return;
    const all = Array.from(box.querySelectorAll("button")), now = document.activeElement, i = all.indexOf(now);
    const enter = i < 0 && !visited && !ev.shiftKey;
    visited = true;
    if (!enter && !(i >= 0 && i === (ev.shiftKey ? 0 : all.length - 1))) return;
    ev.preventDefault();
    if (enter) { last = now; all[0].focus(); } else back();
  };
  // Whoever goes on working elsewhere is not called back.
  const away = ev => { if (!box.contains(ev.target)) visited = true; };
  endToast = () => { stop(); document.removeEventListener("keydown", tab, true); document.removeEventListener("pointerdown", away, true); box.textContent = ""; endToast = () => {}; };
  box.appendChild(h("div.toast", { onmouseenter: stop, onmouseleave: later, onfocusin: stop, onfocusout: later },
    h("span", text),
    undo && h("button.link", { type: "button", onclick: () => { endToast(); const said = undo(); focusAgain([from, last]); if (said) toast(said); else announce("Undone."); } }, "Undo"),
    h("button.x", { type: "button", "aria-label": "Close message", onclick: close }, icon("close"))));
  document.addEventListener("keydown", tab, true); document.addEventListener("pointerdown", away, true);
  document.documentElement.style.setProperty("--message", box.offsetHeight + "px");
  uncover(box);
  later();
}
function callout(kind, ...kids) {
  return h("div.callout" + (kind ? "." + kind : ""), icon(kind ? "warn" : "info"), h("div", kids));
}

/* ------------------------------------------------------------------ files */
function download(name, text, type) {
  // A spreadsheet needs the byte order mark to read UTF-8.
  const url = URL.createObjectURL(new Blob([type === "text/csv" ? "\uFEFF" + text : text], { type: type + ";charset=utf-8" }));
  const a = h("a", { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  toast("Saved " + name + " to your downloads.");
}
/* One button, or two in a browser set to a country that writes 0,126. */
const DECIMAL_COMMA = (1.5).toLocaleString().indexOf(",") > 0;
function csvButtons(name, make, o) {
  const one = (label, commas) => button(label, () => download(name, make(commas), "text/csv"), o);
  return DECIMAL_COMMA ? [one("CSV with decimal commas", true), one("CSV with decimal points", false)] : one("Download CSV", false);
}
const saveTemplate = () => download("gaia-template.csv", templateCSV(DECIMAL_COMMA), "text/csv");
function copyText(text, done) {
  const old = () => {
    const t = h("textarea", { value: text, style: { position: "fixed", opacity: "0" } }), on = document.activeElement;
    (topDialog() || document.body).appendChild(t); t.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { /* not allowed */ }
    t.remove(); if (on) on.focus({ preventScroll: true });
    toast(ok ? done : "The browser did not allow copying.");
  };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(() => toast(done), old);
  else old();
}
const slug = s => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const fileName = (what, ext) => "gaia-" + (slug(what) || "assessment") + "-" + today() + "." + ext;

/* ---------------------------------------------------------- dialogs, terms */
/* A modal sheet. The browser traps the focus and closes it on Escape. A click
   beside it closes it too, unless it holds what someone has typed (firm). */
let sheets = 0;
function sheet(title, o) {
  const opt = o || {}, id = "sheet-" + (++sheets), box = h("dialog.sheet" + (opt.wide ? ".wide" : ""), { "aria-labelledby": id }), body = h("div.sheet-body"), foot = h("div.sheet-foot");
  const from = document.activeElement;
  add(box, [h("div.sheet-head", h("h2", { id, tabindex: "-1" }, title), h("button.iconbtn", { type: "button", "aria-label": "Close", onclick: () => box.close() }, icon("close"))), body, messages(), foot]);
  box.addEventListener("close", () => {
    if (box.querySelector(".toast")) endToast();
    box.remove();
    // Back closes a dialog too, and has given the focus to another place by now.
    const on = document.activeElement;
    if (on === from || on === document.body) focusAgain([from]);
  });
  // In a low window the scroll bar of the sheet belongs to the box as well.
  if (!opt.firm) box.addEventListener("mousedown", ev => { const r = box.getBoundingClientRect(), x = ev.clientX, y = ev.clientY; if (ev.target === box && (x < r.left || x > r.right || y < r.top || y > r.bottom)) box.close(); });
  document.body.appendChild(box);
  box.showModal();
  onSize(foot, () => box.style.setProperty("--foot", foot.offsetHeight + "px"));
  return { box, body, foot, close: () => box.close() };
}
/* What stays in its place while the rest scrolls grows with the text size of
   the reader. The style sheet has to know its height. */
const onSize = (node, tell) => { if (typeof ResizeObserver === "function") new ResizeObserver(tell).observe(node); };

/* A word with its definition one press away. */
function term(id, label) {
  const g = D.glossary[id];
  return h("button.term", { type: "button", "data-key": "term-" + id, "aria-expanded": "false", onclick: ev => explain(ev.currentTarget, g) }, label || g.term);
}
/* The same behind a question mark, for the label of a field. */
const helpFor = id => h("button.help", { type: "button", "data-key": "help-" + id, "aria-expanded": "false", "aria-label": "Explain " + D.glossary[id].term.toLowerCase(), onclick: ev => explain(ev.currentTarget, D.glossary[id]) }, icon("help"));
function explain(at, g) {
  const old = byId("explain"), again = old && old.owner === at;
  if (old) old.shut();
  if (again) return;
  const box = h("div.explain", { id: "explain" }, h("b", g.term + (g.short ? " (" + g.short + ")" : "")), " ", g.text);
  box.owner = at;
  box.shut = () => {
    box.remove(); at.setAttribute("aria-expanded", "false"); at.removeAttribute("aria-describedby");
    document.removeEventListener("pointerdown", outside, true); document.removeEventListener("keydown", key, true); window.removeEventListener("resize", box.shut);
  };
  const outside = ev => { if (!box.contains(ev.target) && !at.contains(ev.target)) box.shut(); };
  const key = ev => {
    if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); box.shut(); at.focus({ preventScroll: true }); }
    else if (ev.key === "Tab") box.shut();
  };
  (at.closest("dialog") || byId("main")).appendChild(box);
  const r = at.getBoundingClientRect(), w = box.offsetWidth, below = r.bottom + 8 + box.offsetHeight < innerHeight;
  box.style.left = Math.max(12, Math.min(r.left, document.documentElement.clientWidth - w - 12)) + "px";
  box.style.top = (below ? r.bottom + 8 : Math.max(8, r.top - box.offsetHeight - 8)) + "px";
  at.setAttribute("aria-expanded", "true"); at.setAttribute("aria-describedby", "explain");
  document.addEventListener("pointerdown", outside, true); document.addEventListener("keydown", key, true); window.addEventListener("resize", box.shut);
  announce(g.term + ". " + g.text);
}

/* ----------------------------------------------------------------- tables */
/* head: [label] or [{ label, num }]. The first cell of a row is its header,
   except in a plain table. With more than three columns, or with stack, each
   row becomes a list of labelled values on a phone. The roles are written out
   because some browsers drop them when the layout changes. A table that is
   still wider than its box can be scrolled by keyboard. */
const wide = typeof ResizeObserver === "function" ? new ResizeObserver(list => list.forEach(x => {
  const box = x.target;
  if (box.scrollWidth > box.clientWidth + 1) box.tabIndex = 0; else box.removeAttribute("tabindex");
})) : null;
function scroller(label, node) {
  const box = h("div.scroll", { role: "region", "aria-label": label }, node);
  if (wide) wide.observe(box);
  return box;
}
function table(caption, head, rows, o) {
  const opt = o || {}, stack = opt.stack || head.length > 3, cols = head.map(c => typeof c === "object" ? c : { label: c }), role = name => stack ? name : null;
  // Only a word that no column can hold, such as a web address, may be cut.
  const long = v => /\S{23}/.test(v) ? "long" : null;
  const cell = (v, i) => i || opt.plain ? h("td", { class: cols[i].num ? "num" : /^\d{4}-\d\d/.test(v) ? "date" : long(v), role: role("cell"), "data-label": stack ? cols[i].label : null }, stack ? h("div", v) : v)
    : h("th", { scope: "row", role: role("rowheader"), class: long(v) }, v);
  return scroller(caption, h("table" + (opt.cls ? "." + opt.cls : "") + (stack ? ".stacked" : ""), { role: role("table") },
    h("caption" + (opt.caption ? "" : ".sr"), caption),
    h("thead", { role: role("rowgroup") }, h("tr", { role: role("row") }, cols.map(c => h("th", { scope: "col", role: role("columnheader"), class: c.num ? "num" : null }, c.label)))),
    h("tbody", { role: role("rowgroup") }, rows.map(r => h("tr", { role: role("row") }, r.map(cell))))));
}

const gradeChip = (letter, big) => h("span.grade.g-" + letter + (big ? ".big" : ""), h("span.sr", "Grade "), letter);
/* Four steps, more filled in for better evidence. The label always says it too. */
function tierBadge(tier) {
  const n = 5 - Number(tier[1]);
  return h("span.tier", { title: tier + ": " + TIER_NAME[tier] }, h("span.meter", { "aria-hidden": "true" }, [1, 2, 3, 4].map(i => h("i" + (i <= n ? ".on" : "")))), tier);
}
