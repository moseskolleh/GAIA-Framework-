/* data.js: the tables arrive by column as { cols, texts }, with "keys" where the
   rows are looked up by an id. A column listed in "texts" holds positions in that
   list, because the same value stands in many rows: one sign per row, 0 to 9 and
   then a to z, or a list of numbers. A text that is a list has numbers for the
   sentences that other texts share. build_site.py packs. */
function unpack(packed) {
  const out = Object.assign({}, packed.plain), text = x => Array.isArray(x) ? x.map(p => typeof p === "number" ? packed.pieces[p] : p).join(" ") : x;
  Object.keys(packed.tables).forEach(name => {
    const t = packed.tables[name], rows = [];
    Object.keys(t.cols).forEach(col => {
      const texts = t.texts[col], at = x => typeof x === "string" ? parseInt(x, 36) : x;
      Array.from(t.cols[col]).forEach((x, i) => { (rows[i] = rows[i] || {})[col] = texts ? text(texts[at(x)]) : x; });
    });
    out[name] = t.keys ? Object.fromEntries(t.keys.map((key, i) => [key, rows[i]])) : rows;
  });
  return out;
}
