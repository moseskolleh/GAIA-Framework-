/* ==========================================================================
   store.js: what the page remembers, and who wants to know when it changes.

   The portfolio, the comparison and the report header live in this browser.
   Every change to the portfolio reads the stored list again, applies itself
   and writes it back, so two open tabs cannot overwrite each other's rows.
   Undo takes back one step and leaves alone what was done since.
   ========================================================================== */
const KEYS = {
  rows: "gaia.portfolio.v3", old: "gaia.portfolio.v2", lost: "gaia.portfolio.unreadable", compare: "gaia.compare.v1",
  meta: "gaia.report.v1", recent: "gaia.recent.v1", period: "gaia.period", draft: "gaia.draft",
};
/* use      the use case on Estimate, Compare and Act
   opened   an id for it, new whenever another use case takes its place
   editing  id of the portfolio row it belongs to, or null
   base     that row as it was when it was opened or saved, as a link
   parked   the estimate that was open before a row was */
const state = {
  view: "estimate", use: blankUseCase(), opened: "", editing: null, base: "", parked: null,
  period: "month", notices: [], rows: [], memoryOnly: false,
};
const PERIOD = { month: { per: "per month", n: 1 }, year: { per: "per year", n: 12 } };
const inPeriod = x => x === null ? null : x * PERIOD[state.period].n;

const watchers = [];
function onChange(fn) { watchers.push(fn); }
function changed(what) { watchers.forEach(fn => fn(what)); }

/* A browser may refuse to store anything, or have no room left. What could not
   be stored is kept here, so the page goes on working until it is closed.
   behind is the stored portfolio that the one kept here started from. */
const memory = {};
let behind = null;
const stored = key => { try { return localStorage.getItem(key); } catch (e) { return null; } };
function load(key, fallback) {
  if (key in memory) return JSON.parse(memory[key]);
  try {
    const text = localStorage.getItem(key);
    return text === null ? fallback : parseJSON(text);
  } catch (e) { return fallback; }
}
function keep(key, value) {
  const text = JSON.stringify(value);
  try { localStorage.setItem(key, text); delete memory[key]; matchStores(true); return true; }
  catch (e) { memory[key] = text; if (key === KEYS.rows) behind = stored(key); return false; }
}
/* Chromium sometimes gives a page that was opened as a file another store after
   a reload. The portfolio is missing there, and what is kept there gets lost.
   The store of the tab always stays, so it holds a copy. Both count the writes,
   and the one that is ahead is copied to the other. A page that comes from a
   web server does not need this. What was saved a moment ago is always newer. */
function matchStores(saved) {
  if (location.protocol !== "file:") return;
  try {
    const count = "gaia.count", [here, tab] = [localStorage, sessionStorage].map(s => Number(s.getItem(count)));
    const [from, to] = tab > here && !saved ? [sessionStorage, localStorage] : [localStorage, sessionStorage];
    Object.values(KEYS).forEach(k => { const text = from.getItem(k); if (text !== null && k !== KEYS.draft) to.setItem(k, text); });
    [from, to].forEach(s => s.setItem(count, Math.max(here, tab) + (saved ? 1 : 0)));
  } catch (e) { /* off or full: there is no copy */ }
}

/* --------------------------------------------------------- the use case */
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/* Every edit on Estimate, Compare and Act goes through here. Undo returns the
   fields of this step, unless they have been changed again. */
function setUse(patch, say) {
  const from = document.activeElement, before = copyUseCase(state.use), at = state.opened, after = JSON.parse(JSON.stringify(patch));
  state.use = Object.assign(copyUseCase(state.use), patch);
  changed("use");
  if (say) toast(say, () => {
    if (state.opened !== at) return "Another use case is open now, so nothing was changed.";
    const back = {};
    Object.keys(after).forEach(k => { if (sameValue(state.use[k], after[k])) back[k] = before[k]; });
    setUse(back);
  }, from);
}
const editedRow = () => state.rows.find(r => r.id === state.editing) || null;
const unsaved = () => !!editedRow() && encodeUseCase(state.use) !== state.base;
const isTouched = u => !!u && !sameUse(u, blankUseCase());
const callIt = u => u.name || modelName(u);

/* Every use case that was open during this visit, as it was left. The Back
   button finds it here. */
const left = {};
const leave = () => { left[state.opened] = { use: state.use, editing: state.editing, base: state.base, parked: state.parked }; };
/* Opens a row of the portfolio, or an estimate that is in no row. An estimate
   that gives way to a row waits until the row is closed. */
function openUse(use, row) {
  leave();
  if (row && !state.editing && isTouched(state.use)) state.parked = state.use;
  if (!row) state.parked = null;
  Object.assign(state, { use: copyUseCase(use), editing: row ? row.id : null, base: row ? encodeUseCase(row.use) : "", opened: newId(), notices: [] });
  changed("use");
}
function reopen(id) {
  if (!left[id]) return false;
  const was = state.opened, name = callIt(state.use), kept = left[id].parked && sameUse(left[id].parked, state.use);
  const open = state.editing ? unsaved() : isTouched(state.use) && !kept;
  leave();
  Object.assign(state, left[id], { opened: id, notices: [] });
  followRow();
  if (open) toast("Another use case is open again. “" + name + "” is not saved.", () => { reopen(was); changed("use"); });
  return true;
}
/* A row can change while it is open, in another tab for example. The page then
   shows the new version, unless something of it was changed here too. */
function followRow() {
  const row = editedRow();
  if (!row) state.editing = null;
  else if (!unsaved()) { state.use = copyUseCase(row.use); state.base = encodeUseCase(row.use); }
}
const mayLeave = () => !unsaved() || confirm("The changes to “" + nameOf(state.use) + "” are not saved. Continue without saving them?");
function closeRow() { openUse(state.parked || blankUseCase()); }
/* An estimate that is in no row gives way to another one. Undo opens it again,
   and says so when something was entered in the meantime. */
function giveWay(use, say) {
  if (!mayLeave()) return false;
  const old = state.editing ? state.parked : state.use, was = state.opened;
  openUse(use);
  if (isTouched(old)) toast(say + "“" + callIt(old) + "” was not in your portfolio.", () => { reopen(was); changed("use"); });
  return true;
}
const startNew = () => giveWay(blankUseCase(), "A new use case is open. ");

/* What a reload of the page brings back. */
function writeDraft() {
  try { sessionStorage.setItem(KEYS.draft, JSON.stringify({ line: state.opened, use: state.use, editing: state.editing, base: state.base, parked: state.parked })); }
  catch (e) {
    // Off or full. An old draft would come back in place of the newer address.
    try { sessionStorage.removeItem(KEYS.draft); } catch (e2) { /* off */ }
  }
}
function readDraft() {
  let d = null;
  try { d = parseJSON(sessionStorage.getItem(KEYS.draft)); } catch (e) { /* start with the default */ }
  const use = d && cleanUseCase(d.use);
  if (!use) return;
  // A new version of the page is no change of the row, so its number goes into the link.
  const base = String(d.base || "").replace(/&v=[^&]*$/, "&v=" + D.version);
  Object.assign(state, { use, opened: String(d.line || state.opened), editing: d.editing, base, parked: cleanUseCase(d.parked) });
  followRow();
}

/* ---------------------------------------------------------- the portfolio */
/* An id that depends on nothing but the place, so that a list without ids
   reads the same twice. */
const rowsFrom = (list, clean, kind) => list.map((r, i) => ({ id: r && typeof r.id === "string" && r.id ? r.id : kind + i, use: clean(r) })).filter(r => r.use);
/* The rows in a stored text, or null when it holds none that can be read. */
function rowsIn(text) {
  try { return rowsFrom(parseJSON(text).rows, r => r && cleanUseCase(r.use), "row-"); } catch (e) { return null; }
}
function readRows() {
  const mine = rowsIn(memory[KEYS.rows]);
  let text = null;
  try { text = localStorage.getItem(KEYS.rows); }
  catch (e) { state.memoryOnly = true; return mine || []; }
  const rows = rowsIn(text);
  // What this tab could not store is added to what another tab has stored since.
  if (mine) return rows && text !== behind ? withoutStep(rows, mine, rowsIn(behind) || []) : mine;
  if (rows) return rows;
  if (text !== null) { keep(KEYS.lost, text); return []; }
  // First visit since 2.2. The old list stays where it is.
  const old = load(KEYS.old, []);
  if (!Array.isArray(old)) return [];
  state.shortened = old.filter(r => r && String(r.name).length > 120).length;
  return rowsFrom(old, fromOldRow, "v2-");
}
/* The list without one step: rows that it added go, rows that it removed return
   to their place, and rows that it changed get their old content, unless they
   were changed again. */
function withoutStep(rows, before, after) {
  const find = (list, id) => list.find(r => r.id === id);
  const out = rows.filter(r => find(before, r.id) || !find(after, r.id))
    .map(r => { const was = find(before, r.id), then = find(after, r.id); return was && then && sameUse(r.use, then.use) ? was : r; });
  before.forEach((r, i) => {
    if (find(after, r.id) || find(out, r.id)) return;
    const next = before.slice(i + 1).map(x => out.findIndex(y => y.id === x.id)).find(k => k >= 0);
    out.splice(next === undefined ? out.length : next, 0, r);
  });
  return out;
}
/* fn gets the current rows and returns the new ones, or nothing to leave them. */
function changeRows(fn, say, undone) {
  const from = document.activeElement, before = readRows(), was = before.find(r => r.id === state.editing), after = fn(before.slice());
  if (!after) return;
  state.memoryOnly = !keep(KEYS.rows, { version: 3, rows: after });
  state.rows = readRows();
  // Only a step that touched the open row changes what counts as saved. What
  // another tab did to it must still be noticed when the row is saved here.
  const row = editedRow();
  if (row && (!was || !sameUse(was.use, row.use) || sameUse(row.use, state.use))) state.base = encodeUseCase(row.use);
  else if (!row && state.editing) closeRow();
  changed("rows");
  if (say) toast(say + (state.memoryOnly && after.length ? " This browser could not store the portfolio, so export it before you close the tab." : ""), () => {
    if (undone) undone();
    changeRows(rows => withoutStep(rows, before, after));
    if (state.rows.length > MOST_USES) return tooMany() + " Delete some, so that an export of them can be imported again.";
  }, from);
}
function uniqueName(name, taken) {
  const base = name.replace(/(.) \(\d{1,3}\)$/, "$1");   // a copy of "Bot (2)" is "Bot (3)", and a year stays
  // The number has to fit into the 120 characters of a name.
  for (let n = 2; taken.has(name); n++) name = startOf(base, 117 - String(n).length) + " (" + n + ")";
  return name;
}
const MOST_WORDS = "A portfolio holds up to " + count(MOST_USES) + " use cases";
const tooMany = () => MOST_WORDS + ", and yours has " + count(state.rows.length) + ".";
/* The rows with these use cases after them. Each gets a name of its own. More
   than an export can bring back are not added. */
function withUses(rows, uses) {
  if (rows.length + uses.length > MOST_USES) { toast(MOST_WORDS + ". Delete some before you add more."); return null; }
  const taken = new Set(rows.map(r => r.use.name));
  return rows.concat(uses.map(u => {
    const name = uniqueName(u.name || modelName(u), taken);
    taken.add(name);
    return { id: newId(), use: Object.assign(copyUseCase(u), { name }) };
  }));
}
const addUses = (uses, say) => changeRows(rows => withUses(rows, uses), say);
/* What is open becomes a row of its own, and the page goes on editing that row.
   Undo returns to the row it came from, or to an estimate without one, and
   keeps what has been entered since. */
function addCurrent() {
  const all = withUses(readRows(), [state.use]);
  if (!all) return;
  const row = all.pop(), name = state.use.name, from = state.editing, base = state.base;
  changeRows(rows => {
    Object.assign(state, { use: copyUseCase(row.use), editing: row.id, base: encodeUseCase(row.use), notices: [] });
    return rows.concat(row);
  }, "“" + row.use.name + "” is in your portfolio.", () => {
    if (state.editing !== row.id) return;
    const back = readRows().some(r => r.id === from);
    Object.assign(state, { editing: back ? from : null, base: back ? base : "" });
    if (state.use.name === row.use.name) state.use.name = name;
  });
  changed("use");
}
function saveEdited() {
  const old = readRows().find(r => r.id === state.editing) || editedRow(), use = copyUseCase(state.use);
  if (!use.name) use.name = old.use.name || "Use case";
  if (encodeUseCase(old.use) !== state.base && !confirm("“" + nameOf(old.use) + "” has been changed since you opened it here. Replace that version with yours?")) return;
  state.use = use;
  changeRows(rows => rows.map(r => r.id === old.id ? { id: r.id, use } : r), "Saved “" + use.name + "” in your portfolio.");
}

const recentModels = () => { const l = load(KEYS.recent, []); return Array.isArray(l) ? l.filter(m => MODEL_ROW[m]) : []; };
function rememberModel(name) {
  if (MODEL_ROW[name]) keep(KEYS.recent, [name].concat(recentModels().filter(m => m !== name)).slice(0, 5));
}
function setPeriod(p) { state.period = p; keep(KEYS.period, p); changed("period"); }

/* Another tab has changed the portfolio. */
function rowsElsewhere() {
  const was = editedRow();
  state.rows = readRows();
  followRow();
  if (was && !state.editing) state.notices = ["“" + nameOf(was.use) + "” was deleted in another tab. What you entered is still here, as an estimate that is not in your portfolio."];
  changed("rows");
}
function startStore() {
  matchStores();
  state.opened = newId();
  state.rows = readRows();
  if (load(KEYS.period, "") === "year") state.period = "year";
  readDraft();
  window.addEventListener("storage", ev => { if (ev.key === KEYS.rows || ev.key === null) rowsElsewhere(); });
}
