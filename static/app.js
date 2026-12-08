// rpy3.com
//   - Light / dark theme toggle (shared localStorage key with tools.rpy3.com)
//   - Writing index filter: search box + topic pills ('/' focuses, Esc clears)
//   - Copy buttons on code blocks
(() => {
  const mediaDark = window.matchMedia("(prefers-color-scheme: dark)");
  const themeBtn = document.querySelector("[data-theme-toggle]");
  const themeLabel = document.querySelector("[data-theme-label]");

  function effectiveTheme() {
    const forced = document.documentElement.dataset.theme;
    if (forced === "light" || forced === "dark") return forced;
    return mediaDark.matches ? "dark" : "light";
  }

  function syncThemeUI() {
    if (!themeBtn || !themeLabel) return;
    const current = effectiveTheme();
    themeLabel.textContent = current === "dark" ? "Dark" : "Light";
    themeBtn.setAttribute("aria-label", `Switch to ${current === "dark" ? "light" : "dark"} theme`);
  }

  if (themeBtn) {
    syncThemeUI();
    themeBtn.addEventListener("click", () => {
      const next = effectiveTheme() === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem("rpy3_theme", next); } catch {}
      syncThemeUI();
    });
    mediaDark.addEventListener("change", syncThemeUI);
  }

  // ---- Writing filter ----
  const input = document.querySelector("[data-filter-input]");
  if (input) {
    const section = input.closest("section");
    const rows = [...section.querySelectorAll(".post-row")];
    const pills = [...section.querySelectorAll("[data-filter-pill]")];
    const count = section.querySelector("[data-filter-count]");
    const clear = section.querySelector("[data-filter-clear]");
    const empty = section.querySelector("[data-filter-empty]");
    let topic = "all";
    const pad = (n) => String(n).padStart(2, "0");

    function apply() {
      const q = input.value.trim().toLowerCase();
      let shown = 0;
      for (const row of rows) {
        const okText = !q || row.dataset.search.toLowerCase().includes(q);
        const okTopic = topic === "all" || row.dataset.tags === topic;
        row.hidden = !(okText && okTopic);
        if (!row.hidden) shown++;
      }
      count.textContent = `${pad(shown)} / ${pad(rows.length)}`;
      clear.hidden = !q && topic === "all";
      empty.hidden = shown > 0;
    }

    input.addEventListener("input", apply);
    for (const pill of pills) {
      pill.addEventListener("click", () => {
        topic = pill.dataset.filterPill;
        for (const p of pills) p.setAttribute("aria-pressed", String(p === pill));
        apply();
      });
    }
    clear.addEventListener("click", () => {
      input.value = "";
      topic = "all";
      for (const p of pills) p.setAttribute("aria-pressed", String(p.dataset.filterPill === "all"));
      apply();
      input.focus();
    });
    document.addEventListener("keydown", (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "");
      if (e.key === "/" && !typing) {
        e.preventDefault();
        input.focus();
      } else if (e.key === "Escape" && document.activeElement === input) {
        input.value = "";
        apply();
        input.blur();
      }
    });
  }

  // ---- Copy code ----
  for (const btn of document.querySelectorAll("[data-copy-code]")) {
    btn.addEventListener("click", async () => {
      const code = btn.parentElement.querySelector("code");
      try {
        await navigator.clipboard.writeText(code.innerText);
        btn.textContent = "Copied";
        btn.dataset.copied = "true";
      } catch {
        btn.textContent = "Select & copy";
      }
      setTimeout(() => {
        btn.textContent = "Copy";
        delete btn.dataset.copied;
      }, 1600);
    });
  }
})();
