/* Loads the "logic" modules of the page in Node, without a browser.

       const page = require("./page_logic.js");
       page.evaluate(page.blankUseCase())

   The files are joined in the order of web/modules.json, exactly as
   build_site.py joins them, and receive the same data object. */
"use strict";
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");

const data = JSON.parse(execFileSync("python3", ["-c",
  "import json, sys; sys.path.insert(0, " + JSON.stringify(ROOT) + "); import build_site; print(json.dumps(build_site.page_data()))"],
  { encoding: "utf-8", maxBuffer: 1 << 26 }));
const order = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "modules.json"), "utf-8")).logic;
const source = order.map(name => fs.readFileSync(path.join(ROOT, "web", "js", name + ".js"), "utf-8")).join("\n");

/* Every top-level function and constant of the modules becomes a property. */
const names = Array.from(new Set(Array.from(source.matchAll(/^(?:const|function) ([A-Za-z_][A-Za-z0-9_]*)/gm), m => m[1])));
module.exports = new Function("D", "module",
  '"use strict";\n' + source + "\nreturn { D, " + names.join(", ") + " };")(data, undefined);
