/* Every failure and one summary line, like the other test files of GAIA. */
"use strict";
const path = require("node:path");

module.exports = async function* report(source) {
  const started = Date.now();
  let passed = 0, failed = 0, skipped = 0;
  for await (const { type, data } of source) {
    if (type === "test:stderr") yield data.message;
    if (type === "test:pass" && data.skip !== undefined) skipped++;
    else if (type === "test:pass" && data.details.type !== "suite") passed++;
    if (type !== "test:fail" || data.details.type === "suite") continue;
    const err = data.details.error, cause = err.cause || err, at = String(cause.stack || "").split("\n").filter(line => /\.test\.js:/.test(line));
    // Node calls a file with a failed test failed too. That is not news.
    if (failed && !at.length && /\.test\.js$/.test(data.name)) continue;
    failed++;
    yield "FAIL " + data.name + "\n    " + String(cause.message || cause).trim().split("\n").slice(0, 30).join("\n    ") + "\n"
      + at.slice(0, 2).map(line => "    at " + path.basename(line.replace(/\)$/, "")) + "\n").join("");
  }
  yield (failed ? "FAILED" : "ok") + ": browser suite, " + (passed + failed) + " tests, " + failed + " failures" + (skipped ? ", " + skipped + " skipped" : "") + ", " + ((Date.now() - started) / 1000).toFixed(0) + " s\n";
};
