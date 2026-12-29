(() => {
  const KEY = "media_tracker_appearance_v4";
  const defaults = { theme: "dark", accent: "amber", background: "glow", density: "comfortable" };
  const modal = document.getElementById("appearanceModal");
  const toolsDetails = document.getElementById("toolsMenuDetails");
  const toolsSummary = toolsDetails ? toolsDetails.querySelector("summary") : null;
  const triggers = [
    document.getElementById("openAppearanceBtn"),
    document.getElementById("openAppearanceNavBtn"),
    document.getElementById("mobileSettingsNavBtn")
  ].filter(Boolean);
  const closeBtn = document.getElementById("closeAppearanceBtn");
  const applyBtn = document.getElementById("doneAppearanceBtn");
  const resetBtn = document.getElementById("resetAppearanceBtn");
  if (!modal || !triggers.length) return;

  let savedPrefs = { ...defaults };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    savedPrefs = { ...defaults, ...saved };
  } catch {}

  const valid = {
    theme: ["dark", "soft", "light"],
    accent: ["violet", "blue", "teal", "rose", "amber"],
    background: ["plain", "glow"],
    density: ["comfortable", "compact"]
  };
  Object.keys(valid).forEach((key) => {
    if (!valid[key].includes(savedPrefs[key])) savedPrefs[key] = defaults[key];
  });

  let draftPrefs = { ...savedPrefs };
  let lastOpener = triggers[0];
  let closeTimer = null;

  function renderDomState(prefs) {
    const root = document.documentElement;
    root.dataset.theme = prefs.theme;
    root.dataset.accent = prefs.accent;
    root.dataset.background = prefs.background;
    root.dataset.density = prefs.density;
    modal.querySelectorAll("[data-theme-choice]").forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.themeChoice === prefs.theme))
    );
    modal.querySelectorAll("[data-accent-choice]").forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.accentChoice === prefs.accent))
    );
    modal.querySelectorAll("[data-background-choice]").forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.backgroundChoice === prefs.background))
    );
    modal.querySelectorAll("[data-density-choice]").forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.densityChoice === prefs.density))
    );
  }

  function syncSharedScrollLock() {
    const api = window.MediaTrackerModalGuard;
    if (api && typeof api.sync === "function") {
      api.sync();
    } else {
      document.body.classList.toggle("modal-open", !modal.classList.contains("hidden"));
    }
  }

  function closeToolsPopover() {
    if (toolsDetails && toolsDetails.open) {
      toolsDetails.open = false;
    }
  }

  function open(openerEl) {
    clearTimeout(closeTimer);
    const openedFromTools = Boolean(openerEl && toolsDetails && toolsDetails.contains(openerEl));
    closeToolsPopover();
    lastOpener = openedFromTools && toolsSummary ? toolsSummary : (openerEl || triggers[0]);
    draftPrefs = { ...savedPrefs };
    renderDomState(draftPrefs);
    modal.classList.remove("hidden");
    triggers.forEach((btn) => btn.setAttribute("aria-expanded", "true"));
    syncSharedScrollLock();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => modal.classList.add("is-open"));
    });
    const first = modal.querySelector("[aria-pressed='true']");
    if (first) first.focus();
  }

  function finishClose(commit) {
    if (commit) {
      savedPrefs = { ...draftPrefs };
      try {
        localStorage.setItem(KEY, JSON.stringify(savedPrefs));
      } catch {}
    } else {
      draftPrefs = { ...savedPrefs };
    }
    closeToolsPopover();
    renderDomState(savedPrefs);
    modal.classList.remove("is-open");
    triggers.forEach((btn) => btn.setAttribute("aria-expanded", "false"));
    clearTimeout(closeTimer);
    const completeClose = () => {
      modal.classList.add("hidden");
      syncSharedScrollLock();
      if (lastOpener && typeof lastOpener.focus === "function") {
        lastOpener.focus();
      }
    };
    if (window.innerWidth < 700) {
      completeClose();
    } else {
      closeTimer = setTimeout(completeClose, 180);
    }
  }

  triggers.forEach((btn) => btn.addEventListener("click", () => open(btn)));
  if (closeBtn) closeBtn.addEventListener("click", () => finishClose(false));
  if (applyBtn) applyBtn.addEventListener("click", () => finishClose(true));
  modal.addEventListener("click", (e) => {
    if (e.target === modal) finishClose(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.classList.contains("hidden")) {
      e.preventDefault();
      finishClose(false);
    }
  });

  modal.querySelectorAll("[data-theme-choice]").forEach((b) =>
    b.addEventListener("click", () => {
      draftPrefs.theme = b.dataset.themeChoice;
      renderDomState(draftPrefs);
    })
  );
  modal.querySelectorAll("[data-accent-choice]").forEach((b) =>
    b.addEventListener("click", () => {
      draftPrefs.accent = b.dataset.accentChoice;
      renderDomState(draftPrefs);
    })
  );
  modal.querySelectorAll("[data-background-choice]").forEach((b) =>
    b.addEventListener("click", () => {
      draftPrefs.background = b.dataset.backgroundChoice;
      renderDomState(draftPrefs);
    })
  );
  modal.querySelectorAll("[data-density-choice]").forEach((b) =>
    b.addEventListener("click", () => {
      draftPrefs.density = b.dataset.densityChoice;
      renderDomState(draftPrefs);
    })
  );
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      draftPrefs = { ...defaults };
      renderDomState(draftPrefs);
    });
  }

  renderDomState(savedPrefs);
})();

// Status bar / browser bar colour follows the selected theme
(() => {
  const root = document.documentElement;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  const sync = () => {
    const bg = getComputedStyle(root).getPropertyValue("--bg").trim();
    if (bg) meta.setAttribute("content", bg);
  };
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  sync();
})();

// "Install app" item under More
(() => {
  const btn = document.getElementById("installAppBtn");
  if (!btn) return;
  const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  if (standalone) return;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let installEvent = null;
  if (isIOS) btn.classList.remove("hidden");
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installEvent = e;
    btn.classList.remove("hidden");
  });
  window.addEventListener("appinstalled", () => btn.classList.add("hidden"));

  function showIOSSteps() {
    const box = document.createElement("div");
    box.className = "modal-backdrop";
    box.style.zIndex = "600";
    box.innerHTML = '<div class="modal-card" role="dialog" aria-modal="true" aria-label="Install app">' +
      '<h3>Add to Home Screen</h3>' +
      '<p style="margin:10px 0 16px;line-height:1.7">1. Tap the Share button in Safari.<br>2. Choose <b>Add to Home Screen</b>.<br>3. Tap <b>Add</b>.</p>' +
      '<button type="button" class="btn btn-secondary" style="width:100%">Got it</button></div>';
    box.addEventListener("click", (e) => {
      if (e.target === box || e.target.closest("button")) box.remove();
    });
    document.body.appendChild(box);
  }

  btn.addEventListener("click", async () => {
    const menu = document.getElementById("toolsMenuDetails");
    if (menu) menu.open = false;
    if (installEvent) {
      installEvent.prompt();
      await installEvent.userChoice;
      installEvent = null;
      btn.classList.add("hidden");
    } else if (isIOS) {
      showIOSSteps();
    }
  });
})();
