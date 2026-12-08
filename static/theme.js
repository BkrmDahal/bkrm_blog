// Applies the saved light/dark preference before first paint. Same key as tools.rpy3.com.
(() => {
  try {
    const saved = localStorage.getItem("rpy3_theme");
    if (saved === "light" || saved === "dark") {
      document.documentElement.dataset.theme = saved;
    }
  } catch {}
})();
