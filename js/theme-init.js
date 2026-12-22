// Loaded as a blocking script in <head> so the right theme is set before first paint.
(function () {
  var theme = null;
  try {
    // "theme" is the key the original chess site used.
    theme = localStorage.getItem("sidequest:theme") || localStorage.getItem("theme");
  } catch (e) { /* storage blocked */ }
  if (theme !== "light" && theme !== "dark") {
    theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  document.documentElement.dataset.theme = theme;
})();
