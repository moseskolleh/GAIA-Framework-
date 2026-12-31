/* Runs in the head, before the first paint, so the page never flashes in the
   wrong colours. app.js calls gaiaTheme("dark") when the reader switches. The
   choice also holds where the browser does not let the page store it. */
var gaiaPick = null;
function gaiaTheme(pick) {
  try {
    if (pick === "system") localStorage.removeItem("gaia.theme");
    else if (pick) localStorage.setItem("gaia.theme", pick);
    else gaiaPick = localStorage.getItem("gaia.theme") || gaiaPick;
  } catch (e) { /* storage is off */ }
  if (pick) gaiaPick = pick;
  var known = gaiaPick === "dark" || gaiaPick === "light";
  var dark = known ? gaiaPick === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  return known ? gaiaPick : "system";
}
gaiaTheme();
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () { gaiaTheme(); });
