/* ==========================================================================
   dates.js: which period do the rows of a usage export cover?

   A month too long or too short changes every monthly total by the same factor,
   so the dates are read by rules that are written down here, and not by
   Date.parse(), whose answer depends on the browser and its time zone.
   All moments are UTC. Pure functions, no DOM.
   ========================================================================== */
const HOUR = 36e5, DAY = 864e5;
const MONTH_NAMES = ["janfebmaraprmayjunjulaugsepoctnovdec", "janfebmäraprmaijunjulaugsepoktnovdez"];
const MOMENT = /^(.*?\d.*?)(?:(?:T|[ ,]+)(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,]\d+)?)?\s*(am|pm)?\s*(z|utc|gmt)?\s*(?:([+-])(\d{2}):?(\d{2}))?)?$/i;
const monthStart = (t, more) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + (more || 0), 1); };

/* { at, to }: the moment a cell names and the end of what it stands for. A bare
   date stands for a day, "2026-11" for a month and a time for that moment.
   null when the cell is empty or no date. No date is longer than 80 characters,
   and MOMENT would need seconds for a cell with thousands of them. */
function readDate(cell, dayFirst) {
  const s = String(cell === null || cell === undefined ? "" : cell).trim(), n = Number(s);
  if (!s || s.length > 80) return null;
  // 202611, 20261103, 2026.11 and 11.2026 are a month or a day, and no count.
  if (isFinite(n) && !/^(19|20)\d\d\.?(\d\d|\d{4})$|^\d{1,2}\.(19|20)\d\d$/.test(s)) {
    // A spreadsheet counts days from 1899-12-30. APIs count seconds or less.
    if (n >= 20000 && n < 80000) { const t = Math.round((n - 25569) * DAY); return { at: t, to: n % 1 ? t : t + DAY }; }
    const t = n < 1e11 ? n * 1e3 : n < 1e14 ? n : n < 1e17 ? n / 1e3 : n / 1e6;
    return n > 1e8 && t < 4e12 ? { at: t, to: t } : null;
  }
  const m = MOMENT.exec(s);
  if (!m) return null;
  const day = calendarDay(m[1].trim().toLowerCase(), dayFirst);
  if (!day || m[2] === undefined) return day;
  // 24:00 is the end of the day, and so the start of the next one.
  const hour = m[5] ? +m[2] % 12 + (/pm/i.test(m[5]) ? 12 : 0) : +m[2], zone = m[7] ? (m[7] + 1) * (+m[8] * 60 + +m[9]) : 0;
  if (hour > 24 || +m[3] > 59) return null;
  const at = day.at + hour * HOUR + (+m[3] - zone) * 6e4 + (+m[4] || 0) * 1e3;
  return { at, to: at };
}
function calendarDay(s, dayFirst) {
  const year = y => +y < 100 ? 2000 + +y : +y;
  const named = x => MONTH_NAMES.reduce((k, all) => { const at = all.indexOf(x.replace(/^(mrz|mae)/, "mar").replace(/^jä/, "ja").slice(0, 3)); return k || (at % 3 === 0 ? at / 3 + 1 : 0); }, 0);
  const day = (y, mo, d) => {
    const at = Date.UTC(year(y), mo - 1, +d), real = new Date(at);
    return mo >= 1 && real.getUTCMonth() === mo - 1 && real.getUTCDate() === +d ? { at, to: at + DAY } : null;
  };
  const month = (y, mo) => { const at = Date.UTC(year(y), mo - 1, 1); return mo >= 1 && mo <= 12 ? { at, to: monthStart(at, 1) } : null; };
  let m;
  if ((m = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})$/.exec(s))) return day(m[1], +m[3], m[4]);
  if ((m = /^(\d{4})(\d{2})(\d{2})$/.exec(s))) return day(m[1], +m[2], m[3]);
  if ((m = /^(\d{4})(?:[-/.](\d{1,2})|(\d{2}))$/.exec(s))) return month(m[1], +(m[2] || m[3]));
  if ((m = /^(\d{1,2})[-/.](\d{4})$/.exec(s))) return month(m[2], +m[1]);
  if ((m = /^(\d{1,2})([-/.])(\d{1,2})\2(\d{4}|\d{2})$/.exec(s))) return dayFirst ? day(m[4], +m[3], m[1]) : day(m[4], +m[1], m[3]);
  if ((m = /^(?:[a-zä]+\.?,?\s+)?(\d{1,2})(?:st|nd|rd|th|\.)?[\s-]+([a-zä]{3,9})\.?,?[\s-]+(\d{4}|\d{2})$/.exec(s))) return day(m[3], named(m[2]), m[1]);
  if ((m = /^(?:[a-zä]+\.?,?\s+)?([a-zä]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/.exec(s))) return day(m[3], named(m[1]), m[2]);
  if ((m = /^([a-zä]{3,9})\.?[\s-]+(\d{4})$/.exec(s))) return month(m[2], named(m[1]));
  return null;
}

/* The date of a cell that nothing else explains, whichever number is the day. */
const anyDate = cell => readDate(cell, true) || readDate(cell, false);

/* 02/11/2026 is in November here and in February there. One part above 12
   settles it for the whole column, then the part that changes from row to row,
   and only then the language of the browser. */
function dayComesFirst(cells) {
  const parts = cells.map(c => /^(\d{1,2})([-/.])(\d{1,2})\2(\d{4}|\d{2})(?!\d)/.exec(String(c).trim())).filter(Boolean);
  const kinds = i => new Set(parts.map(p => +p[i])).size;
  if (!parts.length || parts.some(p => p[2] === "." || +p[1] > 12)) return true;
  if (parts.some(p => +p[3] > 12)) return false;
  if (kinds(1) === 1 && kinds(3) > 1 && +parts[0][1] !== 1) return false;
  if (kinds(3) === 1 && kinds(1) > 1 && +parts[0][3] !== 1) return true;
  const here = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "numeric", year: "numeric" }).formatToParts(new Date(0)).map(x => x.type);
  return here.indexOf("day") < here.indexOf("month");
}

/* { from, to, unread } of all rows together, or null without a date. Every row
   counts, also one without output: a day on which nobody used the model is still
   a day of the period. The last row covers as much as the rows before it: a
   month, a week, a day or an hour. unread is the number of rows whose date says
   nothing to us, so that the period may be longer than it looks. */
function periodOf(rows, startColumn, endColumn) {
  const known = new Map(), cells = column => column ? rows.map(r => r[column]) : [];
  const dayFirst = dayComesFirst(Array.from(new Set(cells(startColumn).concat(cells(endColumn)))));
  const read = c => { if (!known.has(c)) known.set(c, readDate(c, dayFirst)); return known.get(c); };
  const spans = rows.map(r => [read(r[startColumn]), read(r[endColumn])]).filter(p => p[0]);
  if (!spans.length) return null;
  const unread = rows.filter(r => isGiven(r[startColumn]) && !read(r[startColumn])).length;
  const starts = Array.from(new Set(spans.map(p => p[0].at))).sort((a, b) => a - b), first = starts[0], last = starts[starts.length - 1];
  const all = f => starts.every(f), many = starts.length > 1, monthly = many || /month/i.test(startColumn);
  const reach = f => spans.reduce((t, p) => Math.max(t, f(p)), last);
  let from = first, to = reach(p => p[0].to);
  if (spans.some(p => p[1])) {
    // "1 to 30 November" ends with that day. "1 November to 1 December" ends
    // before it, and so does a row whose end is the start of the next one.
    const begins = new Set(starts), ends = spans.filter(p => p[1] && p[1].at > p[0].at).map(p => p[1].at);
    const before = ends.some(t => begins.has(t)) || (ends.length > 0 && all(t => t === monthStart(t)) && ends.every(t => t === monthStart(t)));
    return { from, to: reach(p => !p[1] ? p[0].to : before ? p[1].at : p[1].to), unread };
  }
  if (monthly && all(t => t === monthStart(t))) to = Math.max(to, monthStart(last, 1));
  else if (monthly && all(t => t % DAY === 0 && t + DAY === monthStart(t, 1))) from = monthStart(from);
  else if (starts.length > 2 && all(t => (t - first) % (7 * DAY) === 0)) to = Math.max(to, last + 7 * DAY);
  else if (all(t => (t - (many ? first : 0)) % DAY === 0)) to = Math.max(to, last + DAY);
  else if (many && all(t => t % HOUR === 0)) to = Math.max(to, last + HOUR);
  return { from, to, unread };
}

/* "1 to 30 November 2026", and for less than a day "12 minutes on ...". */
function periodWords(p) {
  const day = (t, o) => new Date(t).toLocaleDateString("en-GB", Object.assign({ day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }, o));
  const minutes = (p.to - p.from) / 6e4, same = (a, b) => a.slice(a.indexOf(" ")) === b.slice(b.indexOf(" "));
  // Midnight in another time zone still begins the day that its people mean.
  const shift = minutes % 1440 === 0 ? Math.round(p.from / DAY) * DAY - p.from : 0;
  if (minutes < 1440) return (minutes >= 90 ? plural(Math.round(minutes / 60), "hour") : plural(Math.max(1, Math.round(minutes)), "minute")) + " on " + day(p.from);
  const a = day(p.from + shift), b = day(p.to + shift - 1);
  return a === b ? a : (same(a, b) ? a.split(" ")[0] : a) + " to " + b;
}
