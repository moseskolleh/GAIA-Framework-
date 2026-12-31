/* Runs web/js/engine.js outside the browser for the Python tests.
   stdin:  {"constants": {...}, "calls": [["assess", arg, ...], ...]}
   stdout: the results, in order, as a JSON array */
"use strict";
const path = require("path");
const { createEngine } = require(path.join(__dirname, "..", "web", "js", "engine.js"));

/* JSON turns NaN and Infinity into null, and null means "not provided" here.
   Their names make sure that such a result can never pass as one. */
function visible(key, value) {
  if (value === undefined) return "undefined";
  return typeof value === "number" && !isFinite(value) ? String(value) : value;
}

/* The way in: {"number": "NaN"} stands for a number that JSON cannot hold. */
function revive(key, value) {
  return value && typeof value.number === "string" ? Number(value.number) : value;
}

function answer(engine, call) {
  try {
    return engine[call[0]].apply(null, call.slice(1));
  } catch (err) {
    return { threw: String(err.message) };
  }
}

let input = "";
process.stdin.on("data", chunk => { input += chunk; });
process.stdin.on("end", () => {
  const job = JSON.parse(input, revive);
  const engine = createEngine(job.constants);
  process.stdout.write(JSON.stringify(job.calls.map(call => answer(engine, call)), visible));
});
