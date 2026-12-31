/* ==========================================================================
   app.js: views, links and start-up.

   The address holds the view and, on Estimate, the inputs:
   #estimate&m=...  #compare&s=...&s=...  #method/limits
   Links made by 2.2 (#m=... and #compare&m=...) still open.

   Each entry in the browser history also notes which use case was open. Going
   back within one use case changes only the view, so what was entered on
   another page stays. An entry of another use case opens that one as it was
   left, but only on a view that shows it: a look at the portfolio closes
   nothing. An address without a note is a link, and its inputs count.
   ========================================================================== */
const VIEWS = {
  estimate: { title: "Estimate", draw: drawEstimate }, compare: { title: "Compare", draw: drawCompare }, portfolio: { title: "Portfolio", draw: drawPortfolio },
  act: { title: "Act", draw: drawAct }, report: { title: "Report", draw: drawReport }, models: { title: "Models", draw: drawModels },
  method: { title: "Method", draw: drawMethod }, data: { title: "Data", draw: drawData },
};
const drawView = () => { drawNotices(); VIEWS[state.view].draw(); };

/* { view, part, params } */
function readAddress(hash) {
  const text = repairLink(hash.replace(/^#/, "")), cut = text.indexOf("&"), head = cut < 0 ? text : text.slice(0, cut);
  if (head.indexOf("=") >= 0) return { view: "estimate", part: "", params: text };
  const [view, part] = head.split("/");
  return { view: Object.keys(VIEWS).indexOf(view) >= 0 ? view : "estimate", part: part || "", params: cut < 0 ? "" : text.slice(cut + 1) };
}

/* The inputs in the address follow every edit, without new history entries.
   What was typed last is written before a click leaves the view. */
let addressTimer = 0, address = "", part = "";
function rememberInputs() {
  clearTimeout(addressTimer);
  addressTimer = setTimeout(writeInputs, 250);
}
function writeInputs() {
  clearTimeout(addressTimer);
  addressTimer = 0;
  writeDraft();
  const to = "#" + state.view + (state.view === "estimate" ? "&" + encodeUseCase(state.use) : part ? "/" + part : "");
  try { history.replaceState({ gaia: state.opened, row: state.editing }, "", to); } catch (e) { /* too many changes in a short time */ }
  address = location.hash;
}
const writePending = () => { if (addressTimer) writeInputs(); };

function openAddress(first) {
  if (byId("explain")) byId("explain").shut();
  // A dialog belongs to the view that opened it.
  document.querySelectorAll("dialog[open]").forEach(d => d.close());
  const to = readAddress(location.hash), note = history.state && history.state.gaia ? history.state : null, moved = state.view !== to.view;
  state.notices = [];
  state.view = to.view;
  part = to.part;
  if (!(note && (WORK_VIEWS.indexOf(to.view) < 0 || note.gaia === state.opened || reopen(note.gaia))) && to.params) openParams(to, note);
  Object.keys(VIEWS).forEach(v => { byId("view-" + v).hidden = v !== to.view; });
  document.querySelectorAll("[data-view]").forEach(a => {
    if (a.dataset.view === to.view) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  document.title = (to.view === "estimate" ? "" : VIEWS[to.view].title + " · ") + "GAIA: Green AI Assessment";
  minibar(null);
  drawView();
  writeInputs();
  const target = part && byId("m-" + part);
  if (target) { target.tabIndex = -1; target.scrollIntoView(); target.focus({ preventScroll: true }); }
  else if (!first && moved) {
    // On the way back the browser returns to the old place in the page itself.
    if (!note) scrollTo(0, 0);
    byId("view-" + to.view).querySelector("h1").focus({ preventScroll: true });
  }
}
/* note.row: the inputs in this address belonged to a row of the portfolio. */
function openParams(to, note) {
  const said = {}, tell = list => { list.forEach(n => { said[n] = 1; }); state.notices = Object.keys(said); };
  if (to.view === "compare" && /(^|&)s=/.test(to.params)) {
    const all = new URLSearchParams(to.params).getAll("s"), list = all.slice(0, 1 + MAX_OPTIONS).map(decodeUseCase), had = readOptions();
    openUse(list[0].use);
    options = list.slice(1).map(x => ({ id: newId(), use: x.use }));
    keep(KEYS.compare, options);
    tell(list.flatMap(x => x.notices).concat(all.length > list.length ? "The link holds " + (all.length - 1) + " alternatives. Only the first " + MAX_OPTIONS + " are shown." : []));
    if (had.length) toast("The alternatives in this link have replaced yours.", () => setOptions(had));
    return;
  }
  const row = note && state.rows.find(r => r.id === note.row);
  // A row as it is stored may name a model that a link cannot.
  const got = row && encodeUseCase(row.use) === to.params ? { use: row.use, notices: [] } : decodeUseCase(to.params);
  if (row || !sameUse(got.use, state.use)) openUse(got.use, row);
  tell(got.notices);
}

/* What a link, another tab or an open row has to say, below the title. */
const WORK_VIEWS = ["estimate", "compare", "act"];
function drawNotices() {
  const box = byId("view-" + state.view).querySelector(".notices"), work = WORK_VIEWS.indexOf(state.view) >= 0, row = work && editedRow(), open = row && unsaved(), waits = work && state.parked;
  const now = JSON.stringify([state.notices, row && [nameOf(row.use), open], waits && callIt(waits)]);
  if (box.now === now) return;       // a screen reader hears each of them once
  box.now = now;
  redraw(box, state.notices.length > 0 && callout("warn", state.notices.map(n => h("p", n)), textLink("Dismiss", () => { state.notices = []; drawNotices(); })),
    row ? callout("", h("p", "You are editing “" + nameOf(row.use) + "” from your portfolio." + (open ? " Your changes are not saved yet." : "")),
      h("p.links", open && textLink("Save changes", saveEdited, "save-row"), textLink(waits ? "Stop editing and go back to your estimate" : "Stop editing and start a new estimate", () => { if (mayLeave()) closeRow(); }, "stop")))
      : waits && callout("", h("p", "Your estimate “" + callIt(waits) + "” is still waiting."), textLink("Go back to it", () => giveWay(waits, ""), "stop")));
}

/* On a phone the result leaves the screen while the form is being filled in. A
   bar at the bottom then repeats its headline. box is what the bar stands for.
   moved: the focus has moved since the bar came up. The browser may have brought
   the control to the very place of the bar. Whoever scrolls is left alone, also
   with the focus on the result itself. */
const bar = { box: null, parts: null, label: "", inSight: true, moved: false };
addEventListener("focusin", () => { bar.moved = true; });
["wheel", "touchmove"].forEach(name => addEventListener(name, () => { bar.moved = false; }, { passive: true }));
addEventListener("keydown", ev => { if (/^(Arrow|Page|Home|End)/.test(ev.key) && !ev.target.matches("input, select, textarea")) bar.moved = false; });
const barWatch = typeof IntersectionObserver === "function" ? new IntersectionObserver(list => {
  bar.inSight = list[list.length - 1].isIntersecting;
  drawBar();
}, { rootMargin: "-80px 0px -40px 0px" }) : null;
function minibar(box, parts, label) {
  if (barWatch && bar.box !== box) {
    if (bar.box) barWatch.unobserve(bar.box);
    bar.inSight = true;
    if (box) barWatch.observe(box);
  }
  Object.assign(bar, { box, parts, label });
  drawBar();
}
function drawBar() {
  const node = byId("minibar"), b = bar, was = node.hidden;
  node.hidden = !b.box || !b.parts || b.inSight;
  document.documentElement.classList.toggle("has-minibar", !node.hidden);
  if (node.hidden) return;
  redraw(node, b.parts, button(b.label, () => jumpTo(b.box), { key: "see" }));
  if (was && b.moved && !b.box.contains(document.activeElement)) uncover(node);
  bar.moved = false;
}

function drawTheme() {
  const now = gaiaTheme(), next = { system: "light", light: "dark", dark: "system" }[now], name = { system: "as the system", light: "light", dark: "dark" };
  const b = byId("theme");
  b.textContent = ""; b.appendChild(icon({ system: "system", light: "sun", dark: "moon" }[now]));
  b.setAttribute("aria-label", "Colours: " + name[now] + ". Switch to " + name[next]);
  b.title = "Colours: " + name[now];
  b.onclick = () => { gaiaTheme(next); drawTheme(); };
}
function drawTally() {
  const n = state.rows.length, t = byId("portfolio-tally");
  t.hidden = !n; t.textContent = "";
  if (n) add(t, [h("span", { "aria-hidden": "true" }, String(n)), h("span.sr", ", " + plural(n, "use case"))]);
}
function watchHeader() {
  const head = document.querySelector("header.site");
  onSize(head, () => document.documentElement.style.setProperty("--bar", (getComputedStyle(head).position === "sticky" ? head.offsetHeight : 0) + "px"));
}

/* Paper cannot open a detail or show an address, so both are written out. */
let closed = [];
function beforePrint() {
  if (state.view === "report") drawReport();
  closed = Array.from(document.querySelectorAll("main details:not([open]):not(.menu)"));
  closed.forEach(d => { d.open = true; });
  byId("imprint").textContent = "GAIA " + D.version + " of " + D.version_date + ". Printed on " + today() + ". " + (state.view === "estimate" ? linkTo("estimate", encodeUseCase(state.use)) : state.view === "compare" ? compareLink() : linkTo(state.view));
}
function afterPrint() { closed.forEach(d => { d.open = false; }); closed = []; }

function start() {
  document.querySelectorAll(".view").forEach(v => v.firstElementChild.after(h("div.notices", { role: "status" })));
  watchHeader();
  startStore();
  onChange(what => {
    if (what === "rows") drawTally();
    if (what !== "period") rememberInputs();
    drawView();
  });
  drawTheme(); drawTally();
  document.addEventListener("click", writePending, true);
  window.addEventListener("pagehide", writePending);
  // Two entries can differ in the address, in the use case or in both.
  const move = () => { if (location.hash !== address || !history.state || history.state.gaia !== state.opened) openAddress(false); };
  window.addEventListener("popstate", move);
  window.addEventListener("hashchange", move);
  document.querySelector("[data-skip]").addEventListener("click", ev => { ev.preventDefault(); byId("main").focus(); byId("main").scrollIntoView(); });
  document.querySelectorAll(".toc a").forEach(a => a.addEventListener("click", ev => {
    // A second click on the same entry changes no address, so it scrolls here.
    if (a.getAttribute("href") === location.hash) { ev.preventDefault(); openAddress(false); }
  }));
  // Menus close like menus: a click elsewhere, Escape, or a choice.
  const shut = d => { const had = d.contains(document.activeElement); d.open = false; if (had) d.querySelector("summary").focus({ preventScroll: true }); };
  document.addEventListener("click", ev => document.querySelectorAll("details.menu[open]").forEach(d => { if (!d.contains(ev.target) || ev.target.closest(".menu > div button")) shut(d); }));
  document.addEventListener("keydown", ev => { if (ev.key !== "Escape") return; const d = document.querySelector("details.menu[open]"); if (d) { d.open = false; d.querySelector("summary").focus(); } });
  onPhone.addEventListener("change", drawView);
  // Where the dots of the chart on Models can stand follows from the width.
  let wide = innerWidth, later = 0;
  window.addEventListener("resize", () => { clearTimeout(later); later = setTimeout(() => { if (innerWidth !== wide && state.view === "models") drawView(); wide = innerWidth; }, 150); });
  window.addEventListener("beforeprint", beforePrint);
  window.addEventListener("afterprint", afterPrint);
  window.addEventListener("beforeunload", ev => { if (unsaved() || (state.memoryOnly && state.rows.length)) ev.preventDefault(); });
  openAddress(true);
  if (state.shortened) { state.notices.push(plural(state.shortened, "name") + " in the portfolio of your earlier version had more than 120 characters. The rest is cut off here. The earlier portfolio is still in this browser."); drawNotices(); }
}
start();
