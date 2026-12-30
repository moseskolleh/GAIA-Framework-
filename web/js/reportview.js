/* ==========================================================================
   reportview.js: the §8 disclosure as a document, on screen and on paper.
   ========================================================================== */
/* Whatever is stored, the header consists of texts. */
function readMeta() {
  const meta = blankMeta(), got = load(KEYS.meta, null) || {};
  Object.keys(meta).forEach(k => { if (typeof got[k] === "string") meta[k] = got[k]; });
  return meta;
}
let metaForm = null, reportTimer = 0;
/* The report as it is at this moment. The buttons ask again when they are
   pressed, because the page redraws the document only after a pause in typing. */
function reportNow() {
  const own = state.rows.length > 0, list = own ? evaluated() : [evaluate(state.use)], meta = readMeta();
  return { own, list, meta, blocks: reportBlocks(list, meta) };
}

function drawBlocks(blocks) {
  return blocks.map(b => {
    if (b.type === "title") return h("h2.doctitle", null, b.text);
    if (b.type === "h2") return h("h3", null, b.text);
    if (b.type === "p") return h("p", null, b.text);
    if (b.type === "facts") return h("dl.docfacts", null, b.items.map(f => h("div", null, h("dt", null, f[0]), h("dd", null, f[1]))));
    if (b.type === "list") return h("ul", null, b.items.map(i => h("li", null, i)));
    return table(b.head.map(c => c.label || c).join(", "), b.head, b.rows, { cls: "doc", stack: true });
  });
}
function drawReport() {
  clearTimeout(reportTimer);
  const { own, meta, blocks } = reportNow();
  if (!metaForm) {
    const one = (key, label, more) => textField(Object.assign({ key: "meta-" + key, label, get: () => readMeta()[key], set: v => { keep(KEYS.meta, Object.assign(readMeta(), { [key]: v })); clearTimeout(reportTimer); reportTimer = setTimeout(() => { if (state.view === "report") drawReport(); }, 300); } }, more));
    const fields = [one("title", "Title"), one("organisation", "Organisation"), one("period", "Period covered", { placeholder: "For example: fourth quarter 2026" }), one("prepared_by", "Prepared by"),
      one("deviations", "Deviations from the boundary", { long: 2, max: 600, hint: "What you left out or added, and why." })];
    const doc = h("article.document.card"), note = h("div.noprint");
    redraw(byId("report-body"), note, h("details.more.card.pad.noprint", { open: true }, h("summary", null, "Header of the report"), h("div.grid2", null, fields.map(f => f.node))), doc);
    metaForm = { fields, doc, note };
  }
  metaForm.fields.forEach(f => f.sync([]));
  redraw(metaForm.note, !own && callout("", h("p", null, "Your portfolio is empty, so this preview shows only the current estimate. "), h("a", { href: "#portfolio" }, "Open the portfolio")),
    unsaved() && callout("warn", h("p", null, "The report shows “" + nameOf(editedRow().use) + "” without the changes that you have not saved."), textLink("Save changes", saveEdited, "save-row")));
  const what = meta.organisation || "report";
  redraw(byId("report-actions"), button("Print or save as PDF", () => window.print(), { kind: "primary", icon: "print" }),
    button("Copy Markdown", () => copyText(toMarkdown(reportNow().blocks), "Report copied as Markdown."), { icon: "copy" }),
    h("details.menu", { "data-key": "report" }, h("summary.btn", null, "Download", icon("chevron")), h("div", null,
      button("Markdown", () => download(fileName(what, "md"), toMarkdown(reportNow().blocks), "text/markdown")),
      button("JSON", () => { const now = reportNow(); download(fileName(what, "json"), JSON.stringify(buildReport(now.list, now.meta), null, 2), "application/json"); }),
      csvButtons(fileName(what, "csv"), commas => recordsCSV(reportNow().list, commas)))));
  redraw(metaForm.doc, drawBlocks(blocks));
}
