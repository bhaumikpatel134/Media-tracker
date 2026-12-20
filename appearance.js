(() => {
  const KEY = "media_tracker_appearance_v1";
  const defaults = { theme: "dark", accent: "violet", background: "glow", density: "comfortable" };
  const modal = document.getElementById("appearanceModal");
  const openBtn = document.getElementById("openAppearanceBtn");
  const closeBtn = document.getElementById("closeAppearanceBtn");
  const doneBtn = document.getElementById("doneAppearanceBtn");
  const resetBtn = document.getElementById("resetAppearanceBtn");
  if (!modal || !openBtn) return;

  let prefs = { ...defaults };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    prefs = { ...defaults, ...saved };
  } catch {}

  const valid = {
    theme: ["dark", "soft", "light"],
    accent: ["violet", "blue", "teal", "rose", "amber"],
    background: ["plain", "glow"],
    density: ["comfortable", "compact"]
  };
  Object.keys(valid).forEach((key) => {
    if (!valid[key].includes(prefs[key])) prefs[key] = defaults[key];
  });

  function apply(save = true) {
    const root = document.documentElement;
    root.dataset.theme = prefs.theme;
    root.dataset.accent = prefs.accent;
    root.dataset.background = prefs.background;
    root.dataset.density = prefs.density;
    modal.querySelectorAll("[data-theme-choice]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.themeChoice === prefs.theme)));
    modal.querySelectorAll("[data-accent-choice]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.accentChoice === prefs.accent)));
    modal.querySelectorAll("[data-background-choice]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.backgroundChoice === prefs.background)));
    modal.querySelectorAll("[data-density-choice]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.densityChoice === prefs.density)));
    if (save) {
      try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch {}
    }
  }

  function open() {
    modal.classList.remove("hidden");
    openBtn.setAttribute("aria-expanded", "true");
    document.body.classList.add("appearance-modal-open");
    requestAnimationFrame(() => modal.classList.add("is-open"));
    const first = modal.querySelector("[aria-pressed='true']");
    if (first) first.focus();
  }

  function close() {
    modal.classList.remove("is-open");
    openBtn.setAttribute("aria-expanded", "false");
    document.body.classList.remove("appearance-modal-open");
    setTimeout(() => modal.classList.add("hidden"), 180);
    openBtn.focus();
  }

  openBtn.addEventListener("click", open);
  closeBtn.addEventListener("click", close);
  doneBtn.addEventListener("click", close);
  modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.classList.contains("hidden")) close();
  });
  modal.querySelectorAll("[data-theme-choice]").forEach((b) => b.addEventListener("click", () => { prefs.theme = b.dataset.themeChoice; apply(); }));
  modal.querySelectorAll("[data-accent-choice]").forEach((b) => b.addEventListener("click", () => { prefs.accent = b.dataset.accentChoice; apply(); }));
  modal.querySelectorAll("[data-background-choice]").forEach((b) => b.addEventListener("click", () => { prefs.background = b.dataset.backgroundChoice; apply(); }));
  modal.querySelectorAll("[data-density-choice]").forEach((b) => b.addEventListener("click", () => { prefs.density = b.dataset.densityChoice; apply(); }));
  resetBtn.addEventListener("click", () => { prefs = { ...defaults }; apply(); });
  apply(false);
})();
