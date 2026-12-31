/* The harness of the Node tests of the page: small, and without a package.

       const { page, test, finish } = require("./page_test.js");

   test(name, t => ...) is one group. t.ok, t.same, t.near and t.throws count a
   check each and note a failure. A few failures of each kind are printed, the
   rest is counted. finish(name, least) prints the summary line and ends the
   process with exit code 1 on failure, also when fewer than "least" checks ran:
   then a loop may have been empty. */
"use strict";
const { isDeepStrictEqual } = require("util");
const fs = require("fs");
const path = require("path");
const page = require("./page_logic.js");

const started = Date.now(), SHOWN = 2;      // failures printed of each kind
let checks = 0, groups = 0;
const failures = [];
const say = x => { const t = JSON.stringify(x); return t === undefined ? String(x) : t.length > 240 ? t.slice(0, 240) + " ..." : t; };

function test(name, fn) {
  const kinds = {};
  const fail = (what, detail) => { (kinds[what] = kinds[what] || []).push(detail ? what + ": " + detail : what); };
  const t = {
    ok(good, what, detail) { checks++; if (!good) fail(what, detail); },
    same(got, want, what) { checks++; if (!isDeepStrictEqual(got, want)) fail(what, "expected " + say(want) + ", got " + say(got)); },
    near(got, want, what, tol) { checks++; if (!(Math.abs(got - want) <= (tol || 1e-9) * Math.max(Math.abs(want), 1e-300))) fail(what, "expected " + want + ", got " + got); },
    throws(fn2, want, what) { let said = "no error"; try { fn2(); } catch (err) { said = err.message; } t.same(said, want, what); },
    count(more) { checks += more; },
  };
  groups++;
  try { fn(t); } catch (err) { fail("stopped", err.stack.split("\n").slice(0, 3).join(" ")); }
  Object.keys(kinds).forEach(k => {
    kinds[k].slice(0, SHOWN).forEach(f => failures.push(name + "\n    " + f));
    if (kinds[k].length > SHOWN) failures.push(name + "\n    " + k + ": " + (kinds[k].length - SHOWN) + " more like this");
  });
}

function finish(name, least) {
  if (checks < least) failures.push("Only " + checks + " checks ran. A loop may have been empty.");
  failures.forEach(f => console.log("FAIL " + f));
  console.log((failures.length ? "FAILED" : "ok") + ": " + name + ", " + checks.toLocaleString("en-US") + " checks in " + groups + " groups, " +
    failures.length + " failure lines, " + ((Date.now() - started) / 1000).toFixed(1) + " s");
  process.exit(failures.length ? 1 : 0);
}

/* What most groups need. The tokens are written out, so that another example
   profile in data/grading.csv does not change what a test expects. */
const make = patch => Object.assign(page.blankUseCase(), { tokens_in: 500, tokens_out: 300 }, patch);
module.exports = {
  page, test, finish, say, make,
  run: patch => page.evaluate(make(patch)),
  own: (label, more) => ({ model: page.OWN, own_model: Object.assign({ label, e_out: 0.5, lo: 0.4, hi: 0.6, tier: "T1", source: "Meter log" }, more) }),
  fixture: name => fs.readFileSync(path.join(__dirname, "fixtures", name), "utf-8"),
};
