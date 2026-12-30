/* data.js: the tables arrive as { cols, texts, rows }, which leaves out the
   repeated column names. A column listed in "texts" holds positions in that
   list, because the same source stands behind many rows. build_site.py packs. */
function unpack(packed) {
  const out = Object.assign({}, packed.plain);
  Object.keys(packed.tables).forEach(name => {
    const t = packed.tables[name];
    out[name] = t.rows.map(cells => {
      const row = {};
      t.cols.forEach((col, i) => { row[col] = t.texts[col] ? t.texts[col][cells[i]] : cells[i]; });
      return row;
    });
  });
  return out;
}
