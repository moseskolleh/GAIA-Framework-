/* Random but repeatable use cases, for the logic tests and the browser suite.

       const { generator, NASTY } = require("./fixtures/random.js");
       const next = generator(page, 7);
       next.use()      a use case that can be computed
       next.use({ simple: true })   the same without line breaks, for links typed by hand */
"use strict";

/* Texts that break a page, a link, a spreadsheet or a parser that is careless. */
const NASTY = [
  "=1+1", '=HYPERLINK("http://example.invalid","click")', "@SUM(1,1)", "+1 support line", "-Chatbot", "=cmd|' /C calc'!A0",
  "Zürich – Q&A “bot”", "comma, quote \" and more", "semi;colon", "a=b&c=d#e?f%20g+h", "50% off 100%", "C:\\new\\table",
  "<img src=x onerror=\"window.__xss=1\">", "\"><script>window.__xss=2</script>", "<!--<script>", "{{7*7}} ${7*7}", "javascript:alert(1)",
  "| pipe | table |", "日本語のボット", "🤖 bot 👩‍💻", "عربي", "e\u0301 and é", "null", "undefined", "true", "NaN", "__proto__", "constructor",
];
/* Texts that a spreadsheet or a number parser might turn into something else. */
const NUMBER_LIKE = ["00123", "1-2", "1e5", "1.000", "3,5", "0", "12.11.2026"];

/* A small seeded generator (mulberry32), so that a failure can be repeated. */
function random(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generator(page, seed) {
  const r = random(seed), D = page.D;
  const pick = list => list[Math.floor(r() * list.length)];
  const chance = p => r() < p;
  const digits = (x, n) => Number(x.toPrecision(n));
  // Even in the exponent, so small and large numbers both occur.
  const size = (lo, hi, n) => digits(Math.pow(10, Math.log10(lo) + r() * Math.log10(hi / lo)), n || 6);
  const text = (max, simple) => (chance(0.5) ? pick(NASTY) : pick(["Support", "Search", "Code review", "Reports", "Translation"]) + " " + Math.floor(r() * 1000)
    + (!simple && max > 200 && chance(0.4) ? "\nSecond line, with a tab\tand a comma" : "")).slice(0, max);

  function ownModel() {
    const f = pick([
      // At most 1,700 Wh per 1,000 tokens, below the limit for a figure of one's own.
      () => page.fromMeter({ kwh: size(1, 1e3), tokens_out: size(1e6, 1e10), tokens_in: chance(0.3) ? null : size(1e6, 1e10), boundary: pick(["it", "facility", "gpu"]), pue: 1 + digits(r(), 3) }),
      () => page.fromFigure(size(0.001, 20), pick(D.tiers)),
      () => page.fromParameters(size(0.5, 2000, 3)),
    ])();
    return { label: "Own " + text(60, true), e_out: f.e_out, lo: f.lo, hi: f.hi, tier: f.tier, source: chance(0.8) ? "Log " + text(200, true) : "" };
  }
  function plan(use) {
    const out = {};
    D.mitigation.forEach(l => {
      if (!chance(0.35) || page.RIVAL[l.id] in out) return;   // a plan has room for one new model
      const kind = page.SETTING[l.id];
      out[l.id] = kind === "model" ? pick(page.MODELS).model : kind === "region" ? pick(D.regions).region
        : kind === "tokens" ? Math.max(1, Math.round(use.tokens_out * r())) : kind === "share" ? digits(r(), 3) : true;
    });
    return out;
  }
  function use(o) {
    const simple = o && o.simple, u = page.blankUseCase(), g = pick(D.grading);
    u.name = text(120, true);
    u.task = g.code;
    u.tokens_in = chance(0.2) ? g.tin : chance(0.1) ? 0 : chance(0.1) ? digits(size(1, 1e5), 5) : Math.round(size(1, 1e6));
    u.tokens_out = chance(0.2) ? g.tout : chance(0.1) ? 1 + digits(r() * 50, 3) : Math.max(1, Math.round(size(1, 1e5)));
    u.requests = chance(0.1) ? 0 : Math.round(size(1, 1e10));
    u.model = pick(page.MODELS).model;
    if (chance(0.2)) { u.model = page.OWN; u.own_model = chance(0.4) ? page.classEstimate(pick(D.classes)) : ownModel(); }
    u.deployment = pick(D.deployments).id;
    u.facility = pick(D.facilities).profile;
    if (chance(0.2)) { u.facility = page.OWN; u.own_facility = { pue: 1 + digits(r(), 3), wue: digits(3 * r(), 3) }; }
    u.region = pick(D.regions).region;
    if (chance(0.2)) { u.region = page.OWN; u.own_region = { label: "Grid " + text(40, true), ci: digits(1 + 900 * r(), 4), ewif: digits(5 * r(), 3) }; }
    u.cache = chance(0.4) ? 0 : Math.round(r() * 1000) / 1000;
    u.adder = chance(0.5) ? u.adder : Math.round(r() * 1000) / 1000;
    u.market_ci = chance(0.5) ? null : chance(0.1) ? 0 : digits(900 * r(), 4);
    u.users = chance(0.6) ? null : Math.round(size(1, 1e6));
    u.requests_per_outcome = chance(0.6) ? null : digits(size(0.1, 100), 3);
    u.frugality = [0, 1, 2].map(() => pick([true, false, null]));
    u.evidence = [0, 1, 2].map(() => chance(0.5) ? "" : text(500, simple));
    u.plan = plan(u);
    u.review = chance(0.5) ? "" : "20" + (26 + Math.floor(r() * 5)) + "-0" + (1 + Math.floor(r() * 9)) + "-" + (10 + Math.floor(r() * 18));
    u.owner = chance(0.5) ? "" : text(120, true);
    return u;
  }
  return { use, pick, chance, size, number: r };
}

module.exports = { generator, random, NASTY, NUMBER_LIKE };
