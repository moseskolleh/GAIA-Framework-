/* data.js: the tables arrive as { cols, texts, rows }, which leaves out the
   repeated column names. A column listed in "texts" holds positions in that
   list, because the same source stands behind many rows. A text that is a list
   has numbers for the sentences that other texts share. build_site.py packs. */
function unpack(packed) {
  const out = Object.assign({}, packed.plain), text = x => typeof x === "string" ? x : x.map(p => typeof p === "number" ? packed.pieces[p] : p).join(" ");
  Object.keys(packed.tables).forEach(name => {
    const t = packed.tables[name];
    out[name] = t.rows.map(cells => {
      const row = {};
      t.cols.forEach((col, i) => { row[col] = t.texts[col] ? text(t.texts[col][cells[i]]) : cells[i]; });
      return row;
    });
  });
  return out;
}
