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

// "Install app" item under More — Platform-Aware Guide & 1-Tap Prompt (v0.9.63)
(() => {
  const btn = document.getElementById("installAppBtn");
  const modal = document.getElementById("installAppModal");
  if (!btn || !modal) return;

  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;
  if (standalone) {
    btn.classList.add("hidden");
    return;
  }

  const titleEl = document.getElementById("installAppTitle");
  const badgeEl = document.getElementById("installAppPlatformBadge");
  const stepsEl = document.getElementById("installAppSteps");
  const actionsEl = document.getElementById("installAppActions");
  const primaryBtn = document.getElementById("installAppPrimaryBtn");
  const secondaryBtn = document.getElementById("installAppSecondaryBtn");
  const closeBtn = document.getElementById("closeInstallAppBtn");
  const iosHintEl = document.getElementById("installAppIosHint");

  const ua = navigator.userAgent || "";
  const isMacTouch = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  const minScreenSide = Math.min(window.screen.width || 0, window.screen.height || 0);
  const isSmallScreen = minScreenSide > 0 ? minScreenSide < 700 : window.innerWidth < 700;
  const isIPhone = /iphone|ipod/i.test(ua) || (isMacTouch && isSmallScreen);
  const isIPad = !isIPhone && (/ipad/i.test(ua) || isMacTouch);
  const isIOS = isIPhone || isIPad;
  const isAndroid = !isIOS && /android/i.test(ua);
  const isMacSafari =
    !isIOS &&
    !isAndroid &&
    /macintosh/i.test(ua) &&
    /safari/i.test(ua) &&
    !/chrome|chromium|crios|edg|opr|firefox|fxios/i.test(ua);
  const platform = isIOS ? "ios" : isAndroid ? "android" : "desktop";

  let installEvent = null;

  // Show "Install app" in the More menu across all non-standalone browsers
  btn.classList.remove("hidden");

  const ICONS = {
    apple: '<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z"/></svg>',
    android: '<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M17.6 9.48l1.84-3.18a.5.5 0 1 0-.86-.5l-1.88 3.24a11.46 11.46 0 0 0-9.4 0L5.42 5.8a.5.5 0 1 0-.86.5L6.4 9.48A10.78 10.78 0 0 0 1 18h22a10.78 10.78 0 0 0-5.4-8.52zM7 14.5a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm10 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2z"/></svg>',
    laptop: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',
    iosShare: '<span class="install-inline-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg></span>',
    addSquare: '<span class="install-inline-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg></span>',
    kebab: '<span class="install-inline-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg></span>',
    desktopInstall: '<span class="install-inline-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 7v6m-3-3 3 3 3-3"/><line x1="8" y1="21" x2="16" y2="21"/></svg></span>'
  };

  function syncLock() {
    const api = window.MediaTrackerModalGuard;
    if (api && typeof api.sync === "function") {
      api.sync();
    } else {
      document.body.classList.toggle("modal-open", !modal.classList.contains("hidden"));
    }
  }

  function renderInstallModal() {
    const hasNativePrompt = Boolean(installEvent);
    let title = "Add to Home Screen";
    let badgeHtml = "";
    let steps = [];
    let primaryText = "Got it";
    let secondaryText = "";
    let rowLayout = false;

    if (platform === "ios") {
      title = "Add to Home Screen";
      badgeHtml = `${ICONS.apple}<span>${isIPad ? "iPadOS · Safari" : "iOS · iPhone"}</span>`;
      steps = [
        `Tap the <strong>Share</strong> button ${ICONS.iosShare} in Safari.`,
        `Scroll down and tap <strong>Add to Home Screen</strong> ${ICONS.addSquare}.`,
        `Tap <strong>Add</strong> to install on your Home Screen.`
      ];
      primaryText = "Got it";
    } else if (platform === "android") {
      title = "Install App";
      badgeHtml = `${ICONS.android}<span>Android · Chrome</span>`;
      steps = [
        `Tap the browser menu ${ICONS.kebab} in Chrome.`,
        `Select <strong>Install app</strong> (or <strong>Add to Home screen</strong>).`,
        `Confirm <strong>Install</strong> to run as an offline app.`
      ];
      if (hasNativePrompt) {
        primaryText = "Install Now";
        secondaryText = "Later";
      } else {
        primaryText = "Got it";
      }
    } else {
      title = "Install Media Tracker?";
      if (isMacSafari) {
        badgeHtml = `${ICONS.laptop}<span>macOS · Safari</span>`;
        steps = [
          `Click <strong>File &rarr; Add to Dock&hellip;</strong> in the Safari menu bar.`,
          `Or click the <strong>Share</strong> icon ${ICONS.iosShare} in the toolbar and choose <strong>Add to Dock</strong>.`,
          `Click <strong>Add</strong> to launch standalone.`
        ];
      } else {
        badgeHtml = `${ICONS.laptop}<span>Laptop / Desktop</span>`;
        steps = [
          `Click the <strong>Install</strong> icon ${ICONS.desktopInstall} in the address bar.`,
          `Or open browser menu <strong>Save and share &rarr; Install page as app</strong>.`,
          `Click <strong>Install</strong> to run standalone.`
        ];
      }
      if (hasNativePrompt) {
        primaryText = "Install";
        secondaryText = "Not now";
        rowLayout = true;
      } else {
        primaryText = "Got it";
      }
    }

    if (titleEl) titleEl.textContent = title;
    if (badgeEl) badgeEl.innerHTML = badgeHtml;
    if (stepsEl) {
      stepsEl.innerHTML = steps
        .map((html, idx) => `<li class="install-step-item"><span class="install-step-num">${idx + 1}</span><span class="install-step-copy">${html}</span></li>`)
        .join("");
    }
    if (primaryBtn) {
      primaryBtn.textContent = primaryText;
      primaryBtn.dataset.mode = hasNativePrompt ? "prompt" : "close";
    }
    if (secondaryBtn) {
      if (secondaryText) {
        secondaryBtn.textContent = secondaryText;
        secondaryBtn.classList.remove("hidden");
        secondaryBtn.classList.toggle("btn-secondary", rowLayout);
        secondaryBtn.classList.toggle("btn-ghost", !rowLayout);
      } else {
        secondaryBtn.classList.add("hidden");
      }
    }
    if (actionsEl) {
      actionsEl.classList.toggle("is-row", rowLayout && Boolean(secondaryText));
    }
    if (iosHintEl) {
      iosHintEl.classList.toggle("hidden", !isIPhone);
    }
  }

  function openInstallModal() {
    const menu = document.getElementById("toolsMenuDetails");
    if (menu) menu.open = false;
    renderInstallModal();
    modal.classList.remove("hidden");
    syncLock();
  }

  function closeInstallModal() {
    if (modal.classList.contains("hidden")) return;
    modal.classList.add("hidden");
    syncLock();
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installEvent = e;
    btn.classList.remove("hidden");
    if (!modal.classList.contains("hidden")) renderInstallModal();
  });

  window.addEventListener("appinstalled", () => {
    installEvent = null;
    btn.classList.add("hidden");
    closeInstallModal();
  });

  btn.addEventListener("click", openInstallModal);
  if (closeBtn) closeBtn.addEventListener("click", closeInstallModal);
  if (secondaryBtn) secondaryBtn.addEventListener("click", closeInstallModal);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeInstallModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.classList.contains("hidden")) {
      e.preventDefault();
      closeInstallModal();
    }
  });

  if (primaryBtn) {
    primaryBtn.addEventListener("click", async () => {
      if (primaryBtn.dataset.mode === "prompt" && installEvent) {
        const promptEvt = installEvent;
        installEvent = null;
        try {
          await promptEvt.prompt();
          const choice = await promptEvt.userChoice;
          if (choice && choice.outcome === "accepted") {
            btn.classList.add("hidden");
          }
        } catch {}
        closeInstallModal();
        return;
      }
      closeInstallModal();
    });
  }
})();
