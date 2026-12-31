/* ==========================================================================
   format.js: numbers and units for people. Pure functions.
   ========================================================================== */

/* Three significant figures. More digits than the bounds support would be
   pseudo-precision (P2). */
function sig(x, digits) {
  const d = digits || 3;
  if (x === null || x === undefined || !isFinite(x)) return "–";
  if (x === 0) return "0";
  const mag = Math.floor(Math.log10(Math.abs(x)));
  if (mag >= d) return Number(x.toPrecision(d)).toLocaleString("en-US");
  return x.toLocaleString("en-US", { maximumFractionDigits: Math.min(Math.max(0, d - 1 - mag), 9) });
}

/* A count the user typed: shown in full, never rounded to three figures. */
function count(x) {
  return x === null || x === undefined || !isFinite(x) ? "–"
    : x.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

/* What a person typed, as a number. null means it cannot be read.
   "10,000", "10 000", "250k", "1.5 million", "250,000 requests" and "1.234,5"
   all work. One separator followed by three digits is a thousands separator in
   a whole-number field, so "250.000" is 250 thousand there and 250 in a decimal
   field. "1,125" is over a thousand, unless the field ends below that, and so is
   the 1,250 of "1,250k". */
const UNIT_NAMES = { 1000: "thousands", 1000000: "millions", 1000000000: "billions", 1000000000000: "trillions" };
const SCALE_WORDS = [[1e3, "k|ktok|tsd|tausend|thousands?"], [1e6, "m|mm|mn|mio|mln|mtok|millions?|millionen"], [1e9, "b|bn|mrd|billions?|milliarden?"], [1e12, "tn|trillions?"]].map(w => [w[0], w[1], new RegExp("^(" + w[1] + ")$", "i")]);
const scaleOf = word => (SCALE_WORDS.find(w => w[2].test(word)) || [])[0];
const UNITS = "(" + SCALE_WORDS.map(w => w[1]).join("|") + ")\\.?";
const UNIT_WORDS = /(tokens?|requests?|calls?|users?|people|days?)?((per|a|\/)(request|month))?$/i;
function parseNumber(text, whole, most) {
  const m = /^([+-]?)([\d.,]+)(e[+-]?\d+)?([a-z]*)\.?$/i
    .exec(String(text).slice(0, 200).trim().replace(/[\s\u00a0\u202f'’_]/g, "").replace(/%$/, "").replace(UNIT_WORDS, ""));
  if (!m || !/\d/.test(m[2])) return null;
  let d = m[2];
  const suffix = m[4], dots = d.split(".").length - 1, commas = d.split(",").length - 1;
  if (dots && commas) {
    const decimal = d.lastIndexOf(".") > d.lastIndexOf(",") ? "." : ",";
    d = d.split(decimal === "." ? "," : ".").join("").replace(",", ".");
  } else if (dots + commas > 1) {
    if (!/^\d{1,3}([.,]\d{3})+$/.test(d)) return null;
    d = d.replace(/[.,]/g, "");
  } else if (dots + commas === 1) {
    const grouped = /^[1-9]\d{0,2}[.,]\d{3}$/.test(d) && !m[3], all = d.replace(/[.,]/, "");
    d = grouped && (commas || (whole && !suffix)) && !(Number(all) > most) ? all : d.replace(",", ".");
  }
  const n = Number(m[1] + d + (m[3] || "")) * (suffix ? scaleOf(suffix) : 1);
  return isFinite(n) ? n : null;
}

/* [from, unit, divisor], largest first. The last row of each is the smallest. */
const SCALES = {
  wh: [[1e3, "kWh", 1e3], [0.01, "Wh", 1], [1e-5, "mWh", 1e-3], [0, "µWh", 1e-6]],
  kwh: [[1e9, "TWh", 1e9], [1e6, "GWh", 1e6], [1e3, "MWh", 1e3], [0.1, "kWh", 1], [1e-5, "Wh", 1e-3], [1e-8, "mWh", 1e-6], [0, "µWh", 1e-9]],
  kg: [[1e9, "Mt CO₂e", 1e9], [1e3, "t CO₂e", 1e3], [0.1, "kg CO₂e", 1], [1e-5, "g CO₂e", 1e-3], [1e-8, "mg CO₂e", 1e-6], [0, "µg CO₂e", 1e-9]],
  g: [[1e6, "t CO₂e", 1e6], [1e3, "kg CO₂e", 1e3], [0.1, "g CO₂e", 1], [1e-5, "mg CO₂e", 1e-3], [0, "µg CO₂e", 1e-6]],
  l: [[1e4, "m³", 1e3], [0.1, "L", 1], [1e-6, "mL", 1e-3], [0, "µL", 1e-6]],
  ml: [[1e7, "m³", 1e6], [1e3, "L", 1e3], [1e-3, "mL", 1], [0, "µL", 1e-3]],
};
const PLAIN_UNIT = { wh: "Wh", kwh: "kWh", kg: "kg CO₂e", g: "g CO₂e", l: "L", ml: "mL" };

/* The rounded number decides, so 999.6 Wh is 1 kWh and never 1,000 Wh. */
function scaleFor(kind, value) {
  if (!value) return [0, PLAIN_UNIT[kind], 1];
  return SCALES[kind].find(s => Math.abs(value) >= s[0] * 0.9995);
}
/* A value in the unit of a scale. The energy of a request gets more digits where
   the usual ones would put it on the limit of a grade that it is above: 0.3002
   and not 0.3, and 300.2 beside other values in mWh. */
const GRADE_LIMITS = D.grading.flatMap(g => [g.a, g.b, g.c, g.d]);
function inScale(scale, value, digits) {
  if (value === null || value === undefined) return "–";
  const x = tidy(value / scale[2]), limits = SCALES.wh.indexOf(scale) < 0 ? [] : GRADE_LIMITS.map(limit => tidy(limit / scale[2]));
  let d = digits || 3;
  while (d < 7 && limits.some(limit => x > limit && Number(x.toPrecision(d)) <= limit)) d++;
  return sig(x, d);
}
function measure(kind, value) {
  if (value === null || value === undefined || !isFinite(value)) return { n: "–", u: "" };
  const s = scaleFor(kind, value);
  return { n: inScale(s, value), u: s[1] };
}
function show(kind, value) {
  const m = measure(kind, value);
  return m.u ? m.n + " " + m.u : m.n;
}
/* One unit for a whole row or column, taken from its largest value, so that
   "0.6 kg" never stands beside "1 g" as if it were less. A smaller unit where
   the least value would be all zeros, as long as the largest stays readable. */
function commonScale(kind, values) {
  const seen = values.map(v => Math.abs(v || 0)).filter(v => v > 0), all = SCALES[kind], most = Math.max(0, ...seen), least = Math.min(...seen);
  if (!seen.length) return scaleFor(kind, 0);
  let at = all.indexOf(scaleFor(kind, most));
  while (least / all[at][2] < 0.01 && at + 1 < all.length && most / all[at + 1][2] < 1e4) at++;
  return all[at];
}
/* The common unit, or the own unit of a value that is far below all others. */
const fitScale = (scale, kind, value) => !value || Math.abs(value) / scale[2] >= 0.001 ? scale : scaleFor(kind, value);
/* Writes each of these values in the unit they share, with its bounds if given. */
function inOneUnit(kind, values) {
  const common = commonScale(kind, values);
  return (x, low, high) => {
    const s = fitScale(common, kind, x);
    return x === null ? "–" : inScale(s, x) + " " + s[1] + (high === undefined ? "" : " (" + inScale(s, low, 2) + " to " + inScale(s, high, 2) + " " + s[1] + ")");
  };
}

/* Low to high in the unit of the central value, so the three stay comparable. */
function range(kind, low, central, high) {
  if (!isFinite(low) || !isFinite(high)) return "–";
  const s = scaleFor(kind, central);
  return inScale(s, low, 2) + " to " + inScale(s, high, 2) + " " + s[1];
}

/* A signed change. 99.86% never becomes "100%", which would read as "gone". */
function pct(x) {
  if (x === null || x === undefined || !isFinite(x)) return "–";
  const a = Math.abs(x * 100);
  if (a < 0.05) return "0%";
  const s = a >= 99.5 && a < 100 ? (Math.floor(a * 10) / 10).toFixed(1) : sig(a, a < 10 ? 2 : 3);
  return (x > 0 ? "+" : "−") + s + "%";
}
/* A probability in words a reader can act on: never 0% or 100%. */
function chance(p) {
  if (p === null || p === undefined) return "–";
  if (p >= 0.995) return "over 99%";
  if (p < 0.005) return "under 1%";
  return Math.round(p * 100) + "%";
}
/* A change in words where its size is not known, or where it starts at zero. */
function changeWord(d) { return Math.abs(d) < 0.0005 ? "no change" : d < 0 ? "lower" : "higher"; }
const changeText = (d, comparable) => comparable && isFinite(d) && Math.abs(d) >= 0.0005 ? pct(d) : changeWord(d);

function plural(n, one, many) { return count(n) + " " + (n === 1 ? one : many || one + "s"); }

/* RFC 4180. A leading =, +, - or @ in a text cell would run as a formula when
   the file is opened in a spreadsheet, so it is quoted with an apostrophe.

   Where people write 0,126 a spreadsheet reads 0.126 as 126. For them the
   numbers get decimal commas and the cells are separated by semicolons. */
function csvCell(v, commas) {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return commas ? String(v).replace(".", ",") : String(v);
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",;\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function toCSV(rows, commas) {
  return rows.map(r => r.map(v => csvCell(v, commas)).join(commas ? ";" : ",")).join("\r\n") + "\r\n";
}
