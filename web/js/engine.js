/* ==========================================================================
   engine.js: the GAIA equations, FRAMEWORK.md §4 and §5.

   Pure functions. No DOM, no globals, no dependencies, so Node can load it:

       const { createEngine } = require("./web/js/engine.js");
       const engine = createEngine(constants);        // data/constants.csv by id

   The reference is gaia/engine.py. Function names, result keys and the order
   of operations are the same there, and tests/test_engine.py compares both
   with the workbook formulas on tests/vectors/engine-v2.json.
   ========================================================================== */
function createEngine(K) {
  const NOT_ASSESSED = "Not assessed";
  const GRADES = ["A", "B", "C", "D", "E"];

  /* §4 is defined for finite amounts from 0 up. Anything else stops here:
     minus five tokens would give a negative energy, and with it the best grade
     there is. gaia/engine.py refuses the same inputs. */
  function refuse(field, value, most, above) {
    if (typeof value === "number" && isFinite(value) && (above ? value > 0 : value >= 0) && !(value > most)) return;
    throw new RangeError(field + " must be a number " + (above ? "above 0" : most === undefined ? "of 0 or more" : "from 0 to " + most) + ", not " + value);
  }
  const given = x => x !== null && x !== undefined;

  /* ------------------------------------------------- §4 quantification */
  /*  energy_it = e_out × (T_out + T_in × (1 − cache) / k) / 1000        [Wh]
      energy    = energy_it × PUE                                        [Wh]
      month     = energy × requests / 1000                              [kWh]
      carbon    = month × CI / 1000                                      [kg]
      embodied  = carbon × adder                                         [kg]
      water     = month_it × WUE + month × EWIF                           [L]
      bounds    = every result × lo/e_out and × hi/e_out                       */
  function assess(c) {
    const m = c.model, f = c.facility, r = c.region, cache = given(c.cache) ? c.cache : 0;
    ["tokens_in", "tokens_out", "requests"].forEach(k => refuse(k, c[k]));
    refuse("cache", cache, 1);
    ["adder", "market_ci"].forEach(k => { if (given(c[k])) refuse(k, c[k]); });
    const adder = given(c.adder) ? c.adder : K.embodied_adder.value;
    const market = given(c.market_ci) ? c.market_ci : null;

    const billableIn = c.tokens_in * (1 - cache);
    const energyIt = m.e_out * (c.tokens_out + billableIn / K.k_in.value) / 1000;
    const energy = energyIt * f.pue;
    const energyMonth = energy * c.requests / 1000;
    const energyItMonth = energyIt * c.requests / 1000;
    const carbon = energyMonth * r.ci / 1000;
    const embodied = carbon * adder;
    const waterOnSite = energyItMonth * f.wue, waterOffSite = energyMonth * r.ewif;

    return {
      energy_it_wh: energyIt,
      energy_wh: energy,
      energy_month_kwh: energyMonth,
      energy_it_month_kwh: energyItMonth,
      carbon_kg: carbon,
      carbon_market_kg: market === null ? null : energyMonth * market / 1000,
      embodied_kg: embodied,
      carbon_total_kg: carbon + embodied,
      water_l: waterOnSite + waterOffSite,
      water_on_site_l: waterOnSite,
      water_off_site_l: waterOffSite,
      factor_low: m.lo / m.e_out,
      factor_high: m.hi / m.e_out,
      grade: grade(energy, c.grading),
      carbon_g_per_request: energy * r.ci / 1000,
      carbon_market_g_per_request: market === null ? null : energy * market / 1000,
      sci_g_per_request: energy * r.ci / 1000 * (1 + adder),
      water_ml_per_request: energyIt * f.wue + energy * r.ewif,
    };
  }

  /* §2.2 How many requests make up one functional unit R. What the unit
     divides by has to be above 0, or there is no such unit. */
  function unitsPer(unit, c) {
    if (unit === "request") return 1;
    if (unit === "million_output_tokens") { refuse("tokens_out", c.tokens_out, undefined, true); return 1e6 / c.tokens_out; }
    if (unit === "user_month") { refuse("requests", c.requests); refuse("users", c.users, undefined, true); return c.requests / c.users; }
    if (unit === "outcome") { refuse("requests_per_outcome", c.requests_per_outcome, undefined, true); return c.requests_per_outcome; }
    throw new RangeError("unknown functional unit " + unit);
  }

  /* ------------------------------------------------- §5 interpretation */
  /* 0.2 Wh times 1.5 is 0.30000000000000004 for a computer. With this allowance
     it is on the limit of 0.3, as it is on paper. */
  const ALLOWANCE = 1 + 1e-12;
  function grade(energyWh, bands) {
    return energyWh <= bands.a * ALLOWANCE ? "A" : energyWh <= bands.b * ALLOWANCE ? "B"
      : energyWh <= bands.c * ALLOWANCE ? "C" : energyWh <= bands.d * ALLOWANCE ? "D" : "E";
  }

  /* §5.3 Two failures settle the flag. Otherwise an unanswered question leaves
     it open: a check that was not made is not a pass. */
  function frugality(answers) {
    const fails = answers.filter(a => a === false).length;
    if (fails >= 2) return "F2+";
    if (answers.some(a => a === null || a === undefined)) return NOT_ASSESSED;
    return fails ? "F1" : "F0";
  }

  /* §5.4 The guidance row for one (grade, flag) pair. */
  function guidance(letter, flag, rows) {
    const row = rows.find(r => r.grades.indexOf(letter) >= 0 && r.flags.split("|").indexOf(flag) >= 0);
    return row.guidance;
  }

  /* Ids of the data/notices.csv rows that apply. They never change a result. */
  function notices(c) {
    const m = c.model, g = c.grading, out = [];
    if (m.reasoning === "always" && g.code !== "R") out.push("always_reasons");
    if (c.tokens_out < g.out_min || (g.out_max !== null && c.tokens_out > g.out_max)) out.push("outside_profile");
    if (m.ctx_tokens && c.tokens_in + c.tokens_out > m.ctx_tokens) out.push("over_context");
    if (m.anchored) out.push("anchored");
    return out;
  }

  /* --------------------------------------- uncertainty: a 3.0 PREVIEW */
  /* ROADMAP.md steps 3.1 to 3.4. Nothing below changes a result of assess(). */

  /* Every uncertain input as [row, low, central, high], read as a 90%
     interval. The row name lets two scenarios that use the same row share one
     factor, so its error cancels when they are compared. */
  function factors(c) {
    const k = K.k_in, a = K.embodied_adder, f = c.facility, r = c.region;
    const adder = given(c.adder) ? c.adder : a.value;
    // The global average stands in when the region is not known (§4.3). Its
    // spread then says how far the real region may be from it.
    const wide = r.spread || { ci: [r.ci_lo, r.ci_hi], ewif: [r.ewif_lo, r.ewif_hi] };
    return {
      model: [c.model.model, c.model.lo, c.model.e_out, c.model.hi],
      k_in: ["k_in", k.low, k.value, k.high],
      pue: [f.profile, f.pue_lo, f.pue, f.pue_hi],
      wue: [f.profile, f.wue_lo, f.wue, f.wue_hi],
      ci: [r.region, wide.ci[0], r.ci, wide.ci[1]],
      ewif: [r.region, wide.ewif[0], r.ewif, wide.ewif[1]],
      adder: ["adder", Math.min(a.low, adder), adder, Math.max(a.high, adder)],
    };
  }

  /* The per-request results as functions of the uncertain factors alone. */
  function quantity(name, c) {
    const billableIn = c.tokens_in * (1 - (c.cache || 0));
    const it = v => v.model * (c.tokens_out + billableIn / v.k_in) / 1000;
    return {
      energy: v => it(v) * v.pue,
      carbon: v => it(v) * v.pue * v.ci / 1000,
      carbon_total: v => it(v) * v.pue * v.ci / 1000 * (1 + v.adder),
      water: v => it(v) * (v.wue + v.pue * v.ewif),
    }[name];
  }

  /* Move each factor to its low and its high value with the others central.
     Add the log-ratios in quadrature, separately below and above the central
     value because most stored bounds are asymmetric. */
  function propagate(f, spread) {
    const keys = Object.keys(spread), central = {};
    keys.forEach(k => { central[k] = spread[k][1]; });
    const x = f(central);
    const out = { central: x, low: x, high: x, below: 0, above: 0, budget: {} };
    if (!(x > 0)) return out;
    const wide = {};
    let below = 0, above = 0, total = 0;
    keys.forEach(k => {
      const at = v => f(Object.assign({}, central, { [k]: v }));
      const p = at(spread[k][0]), q = at(spread[k][2]);
      const lo = Math.min(p, q), hi = Math.max(p, q);
      const down = lo > 0 ? Math.max(0, Math.log(x / lo)) : 0;
      const up = Math.max(0, Math.log(hi / x));
      below += down * down;
      above += up * up;
      wide[k] = Math.pow(Math.max(down, up), 2);
      total += wide[k];
    });
    out.below = Math.sqrt(below);
    out.above = Math.sqrt(above);
    out.low = x * Math.exp(-out.below);
    out.high = x * Math.exp(out.above);
    keys.forEach(k => { out.budget[k] = total > 0 ? wide[k] / total : 0; });
    return out;
  }

  function uncertainty(name, c) {
    const all = factors(c), spread = {};
    Object.keys(all).forEach(k => { spread[k] = all[k].slice(1); });
    return propagate(quantity(name, c), spread);
  }

  /* Probability that the true value is at or below a limit. */
  function probabilityBelow(limit, interval) {
    const x = interval.central;
    if (!(x > 0)) return 1;
    if (limit <= 0) return 0;
    const t = Math.log(limit / x);
    const side = t > 0 ? interval.above : interval.below;
    if (side === 0) return t >= 0 ? 1 : 0;
    return normalCdf(t * K.z90.value / side);
  }

  /* The probability of each letter. Sums to 1. */
  function gradeOdds(interval, bands) {
    const edges = [0].concat(["a", "b", "c", "d"].map(b => probabilityBelow(bands[b], interval)), 1);
    const out = {};
    GRADES.forEach((g, i) => { out[g] = edges[i + 1] - edges[i]; });
    return out;
  }

  /* other ÷ base, and how sure it is that other is lower. A row used on both
     sides is one shared factor. Two different model rows are independent. */
  function compare(name, base, other) {
    const spread = {};
    const sides = [base, other].map(c => {
      const all = factors(c), ident = {};
      Object.keys(all).forEach(k => {
        ident[k] = JSON.stringify([k].concat(all[k]));
        spread[ident[k]] = all[k].slice(1);
      });
      return { f: quantity(name, c), ident };
    });
    const at = (s, v) => {
      const own = {};
      Object.keys(s.ident).forEach(k => { own[k] = v[s.ident[k]]; });
      return s.f(own);
    };
    // Zero is exact, for example on a grid of 0 g/kWh. Nothing is lower than
    // it, two zeros do not differ, and there is no ratio to it.
    const central = Object.keys(spread).reduce((o, i) => { o[i] = spread[i][1]; return o; }, {});
    const [fromZero, toZero] = sides.map(s => !(at(s, central) > 0));
    if (fromZero) return { ratio: null, low: null, high: null, lower: toZero ? null : 0 };
    const r = propagate(v => {
      const b = at(sides[0], v);
      return b > 0 ? at(sides[1], v) / b : 0;
    }, spread);
    // A ratio beyond any number still says which of the two is higher.
    const lower = toZero ? 1 : r.central === Infinity ? 0
      : Math.abs(Math.log(r.central)) < 1e-12 ? 0.5 : probabilityBelow(1, r);
    return { ratio: r.central, low: r.low, high: r.high, lower };
  }

  /* Marsaglia (2004), Evaluating the Normal Distribution, J. Stat. Softw. 11(4). */
  function normalCdf(x) {
    if (x < -8) return 0;
    if (x > 8) return 1;
    let s = x, last = 0, term = x;
    for (let i = 3; Math.abs(s - last) > 0; i += 2) {   // ends for NaN too
      last = s;
      term *= x * x / i;
      s = last + term;
    }
    return 0.5 + s * Math.exp(-0.5 * x * x - 0.91893853320467274178);
  }

  return {
    GRADES, NOT_ASSESSED, assess, unitsPer, grade, frugality, guidance, notices,
    factors, uncertainty, probabilityBelow, gradeOdds, compare, normalCdf,
  };
}

if (typeof module === "object" && module.exports) module.exports = { createEngine };
