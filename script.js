import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// ==========================================
// 1. FIREBASE CONFIGURATION
// ==========================================
const firebaseConfig = {
  apiKey: "AIzaSyB0WyRyW0uMRq0twQ4iYcA70DFqqHD7o5M",
  authDomain: "mediatracker-app.firebaseapp.com",
  projectId: "mediatracker-app",
  storageBucket: "mediatracker-app.firebasestorage.app",
  messagingSenderId: "940017312503",
  appId: "1:940017312503:web:d5e1245680540ec03569f2"
};

let auth = null;
let db = null;
let firebaseReady = false;

try {
  if (firebaseConfig.apiKey && firebaseConfig.apiKey !== "YOUR_API_KEY") {
    const app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
    firebaseReady = true;
  }
} catch (err) {
  console.warn("Firebase init skipped:", err);
}

// ==========================================
// 2. STATE & CONSTANTS
// ==========================================
const LOCAL_STORAGE_KEY = "personal_media_tracker_v1";
const CLOUD_CACHE_PREFIX = "personal_media_tracker_cloud_";
const INTERNAL_EMAIL_DOMAIN = "mediatracker.local";

const VIDEO_STATUSES = ["Watching", "Plan to Watch", "Completed", "On Hold", "Dropped"];
const READING_STATUSES = ["Reading", "Plan to Read", "Completed", "On Hold", "Dropped"];

const FRANCHISE_GROUPS = [
  ["naruto", "boruto"],
  ["dragon ball", "super dragon ball"],
  ["breaking bad", "better call saul"],
  ["game of thrones", "house of the dragon"],
  ["the walking dead", "fear the walking dead"],
  ["avatar the last airbender", "the legend of korra"]
];

let entries = [];
let activeCategory = "Anime";
let currentUser = null;
let currentUsername = "";
let isCreateAccountMode = false;
let isSigningUp = false;
let pendingSignupGuestItems = null;

// Autocomplete state
let debounceTimer = null;
let activeSearchController = null;
let latestSearchToken = 0;

// ==========================================
// 3. DOM REFERENCES
// ==========================================
const syncStatusBadge = document.getElementById("syncStatusBadge");
const openAuthBtn = document.getElementById("openAuthBtn");

const categoryTabs = document.getElementById("categoryTabs");
const mediaForm = document.getElementById("mediaForm");
const editEntryId = document.getElementById("editEntryId");
const selectedPoster = document.getElementById("selectedPoster");
const selectedExternalId = document.getElementById("selectedExternalId");

const titleInput = document.getElementById("titleInput");
const suggestionsList = document.getElementById("suggestionsList");
const statusSelect = document.getElementById("statusSelect");
const seasonGroup = document.getElementById("seasonGroup");
const seasonInput = document.getElementById("seasonInput");
const episodeGroup = document.getElementById("episodeGroup");
const episodeLabel = document.getElementById("episodeLabel");
const episodeInput = document.getElementById("episodeInput");
const timestampGroup = document.getElementById("timestampGroup");
const timestampInput = document.getElementById("timestampInput");
const notesInput = document.getElementById("notesInput");
const submitBtn = document.getElementById("submitBtn");
const cancelEditBtn = document.getElementById("cancelEditBtn");

const filterCategory = document.getElementById("filterCategory");
const filterStatus = document.getElementById("filterStatus");
const searchFilterInput = document.getElementById("searchFilterInput");
const exportBtn = document.getElementById("exportBtn");
const importBtn = document.getElementById("importBtn");
const importFileInput = document.getElementById("importFileInput");
const countSummary = document.getElementById("countSummary");
const mediaList = document.getElementById("mediaList");

// Auth Modal
const authModal = document.getElementById("authModal");
const closeAuthBtn = document.getElementById("closeAuthBtn");
const signedOutView = document.getElementById("signedOutView");
const signedInView = document.getElementById("signedInView");
const tabSignIn = document.getElementById("tabSignIn");
const tabCreateAccount = document.getElementById("tabCreateAccount");
const authForm = document.getElementById("authForm");
const authUsernameLabel = document.getElementById("authUsernameLabel");
const authUsernameInput = document.getElementById("authUsernameInput");
const authEmailGroup = document.getElementById("authEmailGroup");
const authEmailInput = document.getElementById("authEmailInput");
const authPasswordInput = document.getElementById("authPasswordInput");
const forgotPasswordRow = document.getElementById("forgotPasswordRow");
const forgotPasswordBtn = document.getElementById("forgotPasswordBtn");
const authErrorMsg = document.getElementById("authErrorMsg");
const authSuccessMsg = document.getElementById("authSuccessMsg");
const authSubmitBtn = document.getElementById("authSubmitBtn");
const accountDisplayName = document.getElementById("accountDisplayName");
const accountDisplayEmail = document.getElementById("accountDisplayEmail");
const signOutBtn = document.getElementById("signOutBtn");

// Custom Dark Dialog Modal
const dialogModal = document.getElementById("dialogModal");
const dialogTitle = document.getElementById("dialogTitle");
const dialogMessage = document.getElementById("dialogMessage");
const dialogButtons = document.getElementById("dialogButtons");
const dialogCloseBtn = document.getElementById("dialogCloseBtn");
const toastBanner = document.getElementById("toastBanner");

// ==========================================
// 4. MODAL SCROLL GUARD & DARK DIALOG HELPERS
// ==========================================
function syncModalScrollState() {
  const anyOpen = !authModal.classList.contains("hidden") || !dialogModal.classList.contains("hidden");
  document.body.classList.toggle("modal-open", anyOpen);
}

let toastTimeout = null;
function showToast(msg) {
  toastBanner.textContent = msg;
  toastBanner.classList.remove("hidden");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toastBanner.classList.add("hidden"), 3000);
}

let activeDialogResolver = null;
function showDarkDialog({ title, message, buttons }) {
  if (activeDialogResolver) {
    const prev = activeDialogResolver;
    activeDialogResolver = null;
    prev(null);
  }

  return new Promise((resolve) => {
    activeDialogResolver = resolve;
    dialogTitle.textContent = title;
    dialogMessage.textContent = message;
    dialogButtons.innerHTML = "";

    const cleanup = (val) => {
      if (!activeDialogResolver) return;
      const done = activeDialogResolver;
      activeDialogResolver = null;
      dialogModal.classList.add("hidden");
      syncModalScrollState();
      done(val);
    };

    buttons.forEach((btnCfg) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `btn btn-sm ${btnCfg.variant || "btn-secondary"}`;
      btn.textContent = btnCfg.label;
      btn.addEventListener("click", () => cleanup(btnCfg.value));
      dialogButtons.appendChild(btn);
    });

    dialogCloseBtn.onclick = () => cleanup(null);
    dialogModal.classList.remove("hidden");
    dialogModal.scrollTop = 0;
    syncModalScrollState();
  });
}

// ==========================================
// 5. CATEGORY UI & STATUS SEPARATION
// ==========================================
function normalizeStatusForCategory(status, category) {
  const isComic = category === "Comic";
  if (isComic) {
    if (status === "Watching") return "Reading";
    if (status === "Plan to Watch") return "Plan to Read";
    return READING_STATUSES.includes(status) ? status : "Reading";
  } else {
    if (status === "Reading") return "Watching";
    if (status === "Plan to Read") return "Plan to Watch";
    return VIDEO_STATUSES.includes(status) ? status : "Watching";
  }
}

function populateFormStatuses(category, selectedVal = "") {
  const list = category === "Comic" ? READING_STATUSES : VIDEO_STATUSES;
  const normalizedSelected = normalizeStatusForCategory(selectedVal || list[0], category);
  statusSelect.innerHTML = "";
  list.forEach((st) => {
    const opt = document.createElement("option");
    opt.value = st;
    opt.textContent = st;
    if (st === normalizedSelected) opt.selected = true;
    statusSelect.appendChild(opt);
  });
}

function applyCategoryLayout(category, preserveStatus = false) {
  activeCategory = category;

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.category === category);
  });

  const currentStatus = preserveStatus ? statusSelect.value : "";
  populateFormStatuses(category, currentStatus);

  if (category === "Anime") {
    titleInput.placeholder = "Search Anime title...";
    seasonGroup.classList.add("hidden");
    episodeGroup.classList.remove("hidden");
    episodeLabel.textContent = "Episode";
    timestampGroup.classList.remove("hidden");
    notesInput.placeholder = "Arc, sub/dub, platform, or reminder...";
  } else if (category === "Series" || category === "K-Drama") {
    titleInput.placeholder = `Search ${category} title...`;
    seasonGroup.classList.remove("hidden");
    episodeGroup.classList.remove("hidden");
    episodeLabel.textContent = "Episode";
    timestampGroup.classList.remove("hidden");
    notesInput.placeholder = "Season notes, platform, or reminder...";
  } else if (category === "Movie") {
    titleInput.placeholder = "Search Movie title...";
    seasonGroup.classList.add("hidden");
    episodeGroup.classList.add("hidden");
    timestampGroup.classList.remove("hidden");
    notesInput.placeholder = "Language, platform, or reminder...";
  } else if (category === "Comic") {
    titleInput.placeholder = "Search Manga / Manhwa / Comic...";
    seasonGroup.classList.add("hidden");
    episodeGroup.classList.remove("hidden");
    episodeLabel.textContent = "Chapter";
    timestampGroup.classList.add("hidden");
    notesInput.placeholder = "Site, translation group, or arc...";
  }
}

categoryTabs.addEventListener("click", (e) => {
  const btn = e.target.closest(".tab-btn");
  if (!btn) return;
  hideSuggestions();
  applyCategoryLayout(btn.dataset.category, true);
  if (titleInput.value.trim().length >= 2) {
    triggerAutocompleteSearch(titleInput.value.trim());
  }
});

// Timestamp HH:MM:SS helpers
function formatTimestampDigits(raw) {
  const digits = String(raw || "").replace(/\D/g, "").slice(0, 6);
  const parts = [];
  if (digits.length > 0) parts.push(digits.slice(0, 2));
  if (digits.length > 2) parts.push(digits.slice(2, 4));
  if (digits.length > 4) parts.push(digits.slice(4, 6));
  return parts.join(":");
}

function normalizeTimestamp(raw) {
  const digits = String(raw || "").replace(/\D/g, "").slice(0, 6);
  if (!digits) return "00:00:00";
  const padded = digits.padStart(6, "0");
  const hh = padded.slice(0, 2);
  const mm = String(Math.min(59, Number(padded.slice(2, 4)))).padStart(2, "0");
  const ss = String(Math.min(59, Number(padded.slice(4, 6)))).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

timestampInput.addEventListener("input", (e) => {
  e.target.value = formatTimestampDigits(e.target.value);
});

timestampInput.addEventListener("blur", (e) => {
  if (e.target.value.trim()) {
    e.target.value = normalizeTimestamp(e.target.value);
  }
});

// ==========================================
// 6. STORAGE & CLOUD SYNC (LOCAL + FIRESTORE)
// ==========================================
function getCloudCacheKey(uid) {
  return `${CLOUD_CACHE_PREFIX}${uid}`;
}

function loadEntriesFromKey(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveEntriesToKey(storageKey, list) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(list));
  } catch (err) {
    console.warn("Local storage save error:", err);
  }
}

function loadLocalEntries() {
  return loadEntriesFromKey(LOCAL_STORAGE_KEY);
}

function saveLocalEntries(list) {
  saveEntriesToKey(LOCAL_STORAGE_KEY, list);
}

function loadCloudCache(uid) {
  return uid ? loadEntriesFromKey(getCloudCacheKey(uid)) : [];
}

function saveCloudCache(uid, list) {
  if (uid) saveEntriesToKey(getCloudCacheKey(uid), list);
}

function getEntryMergeKey(item) {
  return `${item.category}::${normalizeTitle(item.title)}`;
}

function entriesHaveProgressDiff(existing, incoming) {
  const existingEp = Number(existing.episode ?? 1);
  const incomingEp = Number(incoming.episode ?? 1);
  const existingSeason = Number(existing.season || 1);
  const incomingSeason = Number(incoming.season || 1);
  const existingStatus = normalizeStatusForCategory(existing.status, existing.category);
  const incomingStatus = normalizeStatusForCategory(incoming.status, incoming.category);
  const existingTs =
    existing.category === "Comic"
      ? ""
      : normalizeTimestamp(existing.timestamp || "");
  const incomingTs =
    incoming.category === "Comic"
      ? ""
      : normalizeTimestamp(incoming.timestamp || "");

  return (
    existingEp !== incomingEp ||
    existingSeason !== incomingSeason ||
    existingStatus !== incomingStatus ||
    existingTs !== incomingTs
  );
}

function formatEntryProgressDetail(item) {
  const epLabel =
    item.category === "Movie"
      ? ""
      : item.category === "Comic"
      ? `Ch ${item.episode ?? 1}`
      : `Ep ${item.episode ?? 1}`;
  const seasonLabel =
    (item.category === "Series" || item.category === "K-Drama")
      ? `S${item.season || 1}`
      : "";
  const ts =
    item.category === "Comic" ? "" : normalizeTimestamp(item.timestamp || "");
  const status = normalizeStatusForCategory(item.status, item.category);
  return [seasonLabel, epLabel, ts, status].filter(Boolean).join(", ");
}

async function mergeGuestWithCloudEntries(cloudList, guestList) {
  if (!guestList.length) {
    return { merged: [...cloudList], mergedCount: 0, didChange: false };
  }

  const working = [...cloudList];
  let mergedCount = 0;
  let didChange = false;
  let authConflictPolicy = null;

  for (const guestItem of guestList) {
    if (!guestItem || !guestItem.title) continue;
    const key = getEntryMergeKey(guestItem);
    const existingIdx = working.findIndex((x) => getEntryMergeKey(x) === key);

    if (existingIdx === -1) {
      working.unshift(guestItem);
      mergedCount++;
      didChange = true;
      continue;
    }

    const existing = working[existingIdx];
    if (!entriesHaveProgressDiff(existing, guestItem)) {
      continue;
    }

    if (!authConflictPolicy) {
      const cloudDetail = formatEntryProgressDetail(existing);
      const guestDetail = formatEntryProgressDetail(guestItem);

      authConflictPolicy = await showDarkDialog({
        title: "Account Sync Conflict",
        message: `"${guestItem.title}" exists in both your Account (${cloudDetail}) and Guest list (${guestDetail}). How should conflicts be handled?`,
        buttons: [
          { label: "Use Guest Progress", value: "use_guest", variant: "btn-primary" },
          { label: "Keep Account", value: "keep_cloud", variant: "btn-secondary" },
          { label: "Keep Both", value: "keep_both", variant: "btn-secondary" }
        ]
      });
      if (!authConflictPolicy) authConflictPolicy = "keep_cloud";
    }

    if (authConflictPolicy === "use_guest") {
      working[existingIdx] = {
        ...existing,
        ...guestItem,
        id: existing.id,
        poster: guestItem.poster || existing.poster || "",
        externalId: guestItem.externalId || existing.externalId || "",
        updatedAt: Date.now()
      };
      mergedCount++;
      didChange = true;
    } else if (authConflictPolicy === "keep_both") {
      working.unshift({
        ...guestItem,
        id: `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        updatedAt: Date.now()
      });
      mergedCount++;
      didChange = true;
    }
  }

  return { merged: working, mergedCount, didChange };
}

async function persistEntries() {
  if (currentUser && firebaseReady && db) {
    saveCloudCache(currentUser.uid, entries);
    try {
      await setDoc(
        doc(db, "users", currentUser.uid),
        {
          username: currentUsername || currentUser.email,
          entries,
          updatedAt: Date.now()
        },
        { merge: true }
      );
    } catch (err) {
      console.error("Firestore save failed:", err);
      showToast("Cloud sync delayed—cached locally");
    }
  } else {
    saveLocalEntries(entries);
  }
}

// ==========================================
// 7. FRANCHISE-AWARE DUPLICATE DETECTION
// ==========================================
function normalizeTitle(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractFranchiseBase(str) {
  let base = normalizeTitle(str);
  base = base
    .replace(/ (part|pt|season|s|vol|volume|chapter|ch|movie|film|arc)\s*\d+ /g, "")
    .replace(/ (ii|iii|iv|v|2nd|3rd|4th|final) /g, "")
    .replace(/\s+\d+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  return base || normalizeTitle(str);
}

function getFranchiseRoots(normalizedTitle) {
  const roots = new Set([normalizedTitle]);
  for (const group of FRANCHISE_GROUPS) {
    if (group.some((term) => normalizedTitle === term || normalizedTitle.startsWith(term + " "))) {
      group.forEach((term) => roots.add(term));
    }
  }
  return Array.from(roots);
}

function isRelatedFranchiseTitle(titleA, titleB) {
  if (!titleA || !titleB) return false;
  if (titleA === titleB) return true;

  const checkPrefix = (shorter, longer) =>
    shorter.length >= 4 && longer.startsWith(shorter + " ");

  if (checkPrefix(titleA, titleB) || checkPrefix(titleB, titleA)) return true;

  const rootsA = getFranchiseRoots(titleA);
  const rootsB = getFranchiseRoots(titleB);
  return rootsA.some((rA) =>
    rootsB.some((rB) => rA === rB || checkPrefix(rA, rB) || checkPrefix(rB, rA))
  );
}

function findMatchingEntry(candidate, excludeId = "") {
  const normNew = normalizeTitle(candidate.title);
  const baseNew = extractFranchiseBase(candidate.title);

  for (const item of entries) {
    if (excludeId && item.id === excludeId) continue;
    if (item.category !== candidate.category) continue;

    if (candidate.externalId && item.externalId && candidate.externalId === item.externalId) {
      return { match: item, reason: "exact" };
    }

    const normExisting = normalizeTitle(item.title);
    if (normExisting === normNew) {
      return { match: item, reason: "exact" };
    }

    const baseExisting = extractFranchiseBase(item.title);
    if (
      isRelatedFranchiseTitle(baseNew, baseExisting) ||
      isRelatedFranchiseTitle(normNew, normExisting)
    ) {
      return { match: item, reason: "franchise" };
    }
  }
  return null;
}

// ==========================================
// 8. AUTOCOMPLETE (OLD APIs + POSTER + KEYBOARD CLOSE)
// ==========================================
const SEARCH_TIMEOUT_MS = 3000;
const SEARCH_CACHE_LIMIT = 60;
const searchCache = new Map();

const NON_DRAMA_TYPES = new Set([
  "Reality", "Variety", "Talk Show", "Game Show", "News", "Sports", "Panel Show", "Award Show"
]);

let touchStartX = 0;
let touchStartY = 0;
let didScrollSuggestionList = false;

suggestionsList.addEventListener("pointerdown", (e) => {
  touchStartX = e.clientX;
  touchStartY = e.clientY;
  didScrollSuggestionList = false;
}, { passive: true });

suggestionsList.addEventListener("pointermove", (e) => {
  if (
    Math.abs(e.clientX - touchStartX) > 10 ||
    Math.abs(e.clientY - touchStartY) > 10
  ) {
    didScrollSuggestionList = true;
  }
}, { passive: true });

suggestionsList.addEventListener("scroll", () => {
  didScrollSuggestionList = true;
}, { passive: true });

function secureUrl(url) {
  if (!url || typeof url !== "string") return "";
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      parsed.protocol = "https:";
      return parsed.href;
    }
    return "";
  } catch {
    return url.replace(/^http:\/\//i, "https://");
  }
}

function hideSuggestions() {
  suggestionsList.classList.add("hidden");
  suggestionsList.innerHTML = "";
}

function showSuggestionMessage(msg) {
  suggestionsList.innerHTML = "";
  const box = document.createElement("div");
  box.className = "suggestion-status";
  box.textContent = msg;
  suggestionsList.appendChild(box);
  suggestionsList.classList.remove("hidden");
}

// "Add manually" row: keeps exactly what was typed (no poster) so the user can review it, then tap Add to List
function appendManualRow() {
  const row = document.createElement("div");
  row.className = "suggestion-item suggestion-manual";
  row.setAttribute("role", "option");

  const info = document.createElement("div");
  info.className = "suggestion-info";

  const titleEl = document.createElement("div");
  titleEl.className = "suggestion-title";
  titleEl.textContent = `Add "${titleInput.value.trim()}" manually`;

  const metaEl = document.createElement("div");
  metaEl.className = "suggestion-meta";
  metaEl.textContent = "No poster. Review, then tap Add to List";

  info.appendChild(titleEl);
  info.appendChild(metaEl);
  row.appendChild(info);

  // Same tap handling as normal suggestions: ignore swipe gestures
  row.addEventListener("mousedown", (e) => e.preventDefault());
  row.addEventListener("click", (e) => {
    e.preventDefault();
    if (didScrollSuggestionList) {
      didScrollSuggestionList = false;
      return;
    }
    selectedPoster.value = "";
    selectedExternalId.value = "";
    hideSuggestions();
    titleInput.blur();
  });

  suggestionsList.appendChild(row);
  suggestionsList.classList.remove("hidden");
}

function renderSuggestions(items, emptyMessage = "No matches found") {
  if (!items.length) {
    showSuggestionMessage(emptyMessage);
    appendManualRow();
    return;
  }

  suggestionsList.innerHTML = "";
  items.forEach((item) => {
    const row = document.createElement("div");
    row.className = "suggestion-item";
    row.setAttribute("role", "option");

    let thumb;
    if (item.poster) {
      thumb = document.createElement("img");
      thumb.className = "suggestion-thumb";
      thumb.alt = "";
      thumb.loading = "lazy";
      thumb.referrerPolicy = "no-referrer";
      thumb.src = item.poster;
      thumb.onerror = () => {
        thumb.style.display = "none";
      };
    } else {
      thumb = document.createElement("div");
      thumb.className = "suggestion-thumb";
    }

    const info = document.createElement("div");
    info.className = "suggestion-info";

    const titleEl = document.createElement("div");
    titleEl.className = "suggestion-title";
    titleEl.textContent = item.title;

    const metaEl = document.createElement("div");
    metaEl.className = "suggestion-meta";
    metaEl.textContent = item.meta || activeCategory;

    info.appendChild(titleEl);
    info.appendChild(metaEl);
    row.appendChild(thumb);
    row.appendChild(info);

    // Prevent mousedown from stealing focus before click; ignore swipe gestures
    row.addEventListener("mousedown", (e) => e.preventDefault());
    row.addEventListener("click", (e) => {
      e.preventDefault();
      if (didScrollSuggestionList) {
        didScrollSuggestionList = false;
        return;
      }
      if (item.isMovie && activeCategory === "Anime") {
        applyCategoryLayout("Movie", true);
        showToast("Switched to Movie category");
      }
      titleInput.value = item.title;
      selectedPoster.value = item.poster || "";
      selectedExternalId.value = item.externalId || "";
      hideSuggestions();
      titleInput.blur();
    });

    suggestionsList.appendChild(row);
  });

  appendManualRow();
  suggestionsList.scrollTop = 0;
  suggestionsList.classList.remove("hidden");
}

function makeAbortError() {
  return new DOMException("Aborted", "AbortError");
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("timed out")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function fetchJSON(url, signal, options = {}, ms = SEARCH_TIMEOUT_MS) {
  const res = await withTimeout(
    fetch(url, { ...options, signal, mode: "cors", credentials: "omit" }),
    ms
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return withTimeout(res.json(), ms);
}

function jsonp(buildUrl, signal, ms = SEARCH_TIMEOUT_MS, fixedName = "") {
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) {
      reject(makeAbortError());
      return;
    }

    const callbackName =
      fixedName || `jsonpCb_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
    const script = document.createElement("script");
    let finished = false;
    let timer = null;

    const onAbort = () => finish(reject, makeAbortError());

    function finish(fn, value) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (signal) signal.removeEventListener("abort", onAbort);
      if (script.parentNode) script.parentNode.removeChild(script);
      window[callbackName] = () => {};
      setTimeout(() => {
        try {
          delete window[callbackName];
        } catch {
          window[callbackName] = undefined;
        }
      }, 10000);
      fn(value);
    }

    timer = setTimeout(() => finish(reject, new Error("timed out")), ms);
    window[callbackName] = (data) => finish(resolve, data);
    script.onerror = () => finish(reject, new Error("could not load"));
    if (signal) signal.addEventListener("abort", onAbort, { once: true });

    script.src = buildUrl(callbackName);
    document.head.appendChild(script);
  });
}

async function runSources(sources, signal) {
  const errors = [];
  let anySourceReplied = false;
  let lastEmpty = [];

  for (const [name, run] of sources) {
    if (signal.aborted) throw makeAbortError();
    try {
      const result = await run(signal);
      anySourceReplied = true;
      const items = Array.isArray(result) ? result : result.items;
      if (items.length) return result;
      lastEmpty = result;
    } catch (err) {
      if (err.name === "AbortError" || signal.aborted) throw err;
      errors.push(`${name}: ${err.message}`);
    }
  }

  if (!anySourceReplied) throw new Error(errors.join(" | "));
  return lastEmpty;
}

// ---------- 1. Anime: AniList -> Kitsu -> Jikan ----------
async function searchAnimeAniList(query, signal) {
  const gql = `query ($search: String) {
    Page(perPage: 8) {
      media(search: $search, type: ANIME, isAdult: false) {
        id idMal title { english romaji } seasonYear format episodes
        coverImage { medium large }
      }
    }
  }`;
  const json = await fetchJSON("https://graphql.anilist.co", signal, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query: gql, variables: { search: query } })
  });
  return (json?.data?.Page?.media || [])
    .map((m) => {
      const isMovie = String(m.format || "").toUpperCase() === "MOVIE";
      return {
        title: m.title?.english || m.title?.romaji,
        poster: secureUrl(m.coverImage?.medium || m.coverImage?.large),
        externalId: m.idMal ? `mal_${m.idMal}` : `anilist_${m.id}`,
        isMovie,
        meta: [
          m.format ? String(m.format).replace(/_/g, " ") : "",
          m.seasonYear,
          !isMovie && m.episodes ? `${m.episodes} eps` : ""
        ]
          .filter(Boolean)
          .join(" • ")
      };
    })
    .filter((x) => x.title);
}

async function searchAnimeKitsu(query, signal) {
  const json = await fetchJSON(
    `https://kitsu.io/api/edge/anime?filter%5Btext%5D=${encodeURIComponent(query)}&page%5Blimit%5D=8`,
    signal,
    { headers: { Accept: "application/vnd.api+json" } }
  );
  return (json?.data || [])
    .map((a) => {
      const attr = a.attributes || {};
      const isMovie = String(attr.subtype || "").toLowerCase() === "movie";
      return {
        title: attr.titles?.en || attr.canonicalTitle || attr.titles?.en_jp,
        poster: secureUrl(attr.posterImage?.medium || attr.posterImage?.small),
        externalId: `kitsu_${a.id}`,
        isMovie,
        meta: [
          attr.subtype ? String(attr.subtype).toUpperCase() : "",
          attr.startDate ? attr.startDate.slice(0, 4) : "",
          !isMovie && attr.episodeCount ? `${attr.episodeCount} eps` : ""
        ]
          .filter(Boolean)
          .join(" • ")
      };
    })
    .filter((x) => x.title);
}

async function searchAnimeJikan(query, signal) {
  const json = await fetchJSON(
    `https://api.jikan.moe/v4/anime?q=${encodeURIComponent(query)}&limit=8&sfw=true`,
    signal
  );
  return (json?.data || [])
    .map((a) => {
      const isMovie = String(a.type || "").toLowerCase() === "movie";
      return {
        title: a.title_english || a.title,
        poster: secureUrl(a.images?.jpg?.image_url || a.images?.webp?.image_url),
        externalId: `mal_${a.mal_id}`,
        isMovie,
        meta: [a.type, a.year, !isMovie && a.episodes ? `${a.episodes} eps` : ""]
          .filter(Boolean)
          .join(" • ")
      };
    })
    .filter((x) => x.title);
}

// ---------- 2. Series & K-Drama: TVMaze ----------
function isKoreanShow(show) {
  const lang = (show.language || "").toLowerCase();
  const country = (
    show.network?.country?.code ||
    show.webChannel?.country?.code ||
    ""
  ).toUpperCase();
  return lang === "korean" || country === "KR";
}

function isJapaneseAnimation(show) {
  const lang = (show.language || "").toLowerCase();
  const country = (
    show.network?.country?.code ||
    show.webChannel?.country?.code ||
    ""
  ).toUpperCase();
  return show.type === "Animation" && (lang === "japanese" || country === "JP");
}

function matchesQueryPrefix(title, query) {
  const qTokens = normalizeTitle(query).split(" ").filter(Boolean);
  if (!qTokens.length) return false;
  const tTokens = normalizeTitle(title).split(" ").filter(Boolean);
  return qTokens.every((qt) => tTokens.some((tt) => tt.startsWith(qt)));
}

async function fetchTVMazeRaw(q, signal) {
  const json = await fetchJSON(
    `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`,
    signal
  );
  return (Array.isArray(json) ? json : []).map((r) => r.show).filter(Boolean);
}

async function searchShowsTVMazeBasic(query, category, signal) {
  let shows = await fetchTVMazeRaw(query, signal);
  let picked;
  let emptyMessage;

  if (category === "K-Drama") {
    picked = shows.filter(
      (s) => isKoreanShow(s) && s.type !== "Animation" && !NON_DRAMA_TYPES.has(s.type)
    );
    if (!picked.length && query.trim().includes(" ")) {
      const prefixQuery = query.trim().split(/\s+/).slice(0, -1).join(" ");
      if (prefixQuery.length >= 2) {
        const fallbackShows = await fetchTVMazeRaw(prefixQuery, signal);
        picked = fallbackShows.filter(
          (s) =>
            isKoreanShow(s) &&
            s.type !== "Animation" &&
            !NON_DRAMA_TYPES.has(s.type) &&
            matchesQueryPrefix(s.name, query)
        );
      }
    }
    emptyMessage = "No Korean dramas found. Try the Series tab, or type the title manually.";
  } else {
    picked = shows.filter((s) => !isKoreanShow(s) && !isJapaneseAnimation(s));
    if (!picked.length) {
      if (shows.some(isKoreanShow)) {
        emptyMessage = "That looks like a K-Drama. Switch to the K-Drama tab.";
      } else if (shows.some(isJapaneseAnimation)) {
        emptyMessage = "That looks like an anime. Switch to the Anime tab.";
      }
    }
  }

  const items = picked.slice(0, 8).map((s) => ({
    title: s.name,
    poster: secureUrl(s.image?.medium || s.image?.original),
    externalId: `tvmaze_${s.id}`,
    meta: [
      s.network?.name || s.webChannel?.name || s.language,
      s.premiered ? s.premiered.slice(0, 4) : ""
    ]
      .filter(Boolean)
      .join(" • ")
  }));

  return { items, emptyMessage };
}

// ---- K-Drama / Series: IMDb for typing + TVMaze for country (falls back to the basic search above) ----
const showLookupCache = new Map();

function imdbNameCandidates(query) {
  const lower = query.trim().toLowerCase();
  const underscored = lower
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
  const squashed = lower.replace(/[^a-z0-9]/g, "");
  return [...new Set([underscored, squashed].filter(Boolean))];
}

function imdbShowHits(json) {
  const showTypes = new Set(["tvSeries", "tvMiniSeries"]);
  return (Array.isArray(json?.d) ? json.d : [])
    .filter(
      (r) =>
        r &&
        r.l &&
        /^tt/.test(String(r.id || "")) &&
        (showTypes.has(r.qid) || /^TV (mini-)?series$/i.test(String(r.q || "")))
    )
    .slice(0, 5)
    .map((r) => {
      const rawImg = Array.isArray(r.i) ? r.i[0] : (r.i?.imageUrl || "");
      const thumbUrl = rawImg
        ? rawImg.replace(/\._V1_.*\.jpg$/i, "._V1_QL75_UX300_.jpg")
        : "";
      return {
        id: r.id,
        title: r.l,
        year: r.y ? String(r.y) : "",
        poster: secureUrl(thumbUrl)
      };
    });
}

async function searchIMDbShows(query, signal) {
  for (const name of imdbNameCandidates(query)) {
    try {
      const data = await jsonp(
        () => `https://sg.media-imdb.com/suggests/${name[0]}/${encodeURIComponent(name)}.json`,
        signal,
        SEARCH_TIMEOUT_MS,
        `imdb$${name}`
      );
      return imdbShowHits(data);
    } catch (err) {
      if (err.name === "AbortError" || signal.aborted) throw err;
    }
  }
  return [];
}

// Returns the TVMaze show, null (not on TVMaze) or undefined (could not check right now)
async function lookupTVMazeByIMDb(imdbId, signal) {
  if (showLookupCache.has(imdbId)) return showLookupCache.get(imdbId);
  try {
    const show = await fetchJSON(
      `https://api.tvmaze.com/lookup/shows?imdb=${encodeURIComponent(imdbId)}`,
      signal,
      {},
      1500
    );
    showLookupCache.set(imdbId, show);
    return show;
  } catch (err) {
    if (err.name === "AbortError" || signal.aborted) throw err;
    if (err.message === "HTTP 404") {
      showLookupCache.set(imdbId, null);
      return null;
    }
    return undefined;
  }
}

async function searchShowsCombined(query, category, signal) {
  const keepAbort = (err) => {
    if (err.name === "AbortError" || signal.aborted) throw err;
    return [];
  };
  const [imdbHits, nameShows] = await Promise.all([
    searchIMDbShows(query, signal).catch(keepAbort),
    fetchTVMazeRaw(query, signal).catch(keepAbort)
  ]);
  if (!imdbHits.length) return null;

  const lookups = await Promise.all(imdbHits.map((h) => lookupTVMazeByIMDb(h.id, signal)));

  const yearOf = (s) => (s.premiered ? s.premiered.slice(0, 4) : "");
  const used = new Set();
  const entries = [];

  imdbHits.forEach((hit, i) => {
    let show = lookups[i] || null;
    if (!show) {
      show =
        nameShows.find(
          (s) =>
            normalizeTitle(s.name) === normalizeTitle(hit.title) &&
            (!hit.year || !yearOf(s) || hit.year === yearOf(s))
        ) || null;
    }
    if (show) {
      if (used.has(show.id)) return;
      used.add(show.id);
    }
    entries.push({ show, hit });
  });

  nameShows.forEach((s) => {
    if (used.has(s.id)) return;
    used.add(s.id);
    entries.push({ show: s, hit: null });
  });

  const picked = entries.filter(({ show }) => {
    if (!show) return true; // country unknown: shown in both tabs
    if (category === "K-Drama") {
      return isKoreanShow(show) && show.type !== "Animation" && !NON_DRAMA_TYPES.has(show.type);
    }
    return !isKoreanShow(show) && !isJapaneseAnimation(show) && !(show.genres || []).includes("Anime");
  });

  return picked.slice(0, 8).map(({ show, hit }) => {
    if (show) {
      return {
        title: show.name,
        poster: secureUrl(show.image?.medium || show.image?.original) || (hit ? hit.poster : ""),
        externalId: `tvmaze_${show.id}`,
        meta: [
          show.network?.name || show.webChannel?.name || show.language,
          yearOf(show)
        ]
          .filter(Boolean)
          .join(" • ")
      };
    }
    return {
      title: hit.title,
      poster: hit.poster,
      externalId: `imdb_${hit.id}`,
      meta: [hit.year, "country unknown"].filter(Boolean).join(" • ")
    };
  });
}

async function searchShowsTVMaze(query, category, signal) {
  try {
    const items = await searchShowsCombined(query, category, signal);
    if (items && items.length) return { items };
  } catch (err) {
    if (err.name === "AbortError" || signal.aborted) throw err;
  }
  return searchShowsTVMazeBasic(query, category, signal);
}

// ---------- 3. Movie: IMDb JSONP -> iTunes JSONP -> Filtered Wikipedia ----------
function mapIMDbResults(json) {
  const movieTypes = new Set(["feature", "movie", "tvMovie", "video"]);
  return (json?.d || [])
    .filter((r) => r && r.l && String(r.id || "").startsWith("tt") && movieTypes.has(r.qid))
    .map((r) => {
      const rawImg = Array.isArray(r.i) ? r.i[0] : (r.i?.imageUrl || "");
      const thumbUrl = rawImg
        ? rawImg.replace(/\._V1_.*\.jpg$/i, "._V1_QL75_UX300_.jpg")
        : "";
      return {
        title: r.l,
        poster: secureUrl(thumbUrl),
        externalId: `imdb_${r.id}`,
        meta: [r.y, r.s ? r.s.split(",").slice(0, 2).join(",").trim() : ""]
          .filter(Boolean)
          .join(" • ")
      };
    });
}

async function searchMoviesIMDb(query, signal) {
  const clean = query.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!clean) return [];
  const data = await jsonp(
    () => `https://sg.media-imdb.com/suggests/${clean[0]}/${encodeURIComponent(clean)}.json`,
    signal,
    SEARCH_TIMEOUT_MS,
    `imdb$${clean}`
  );
  return mapIMDbResults(data).slice(0, 8);
}

async function searchMoviesITunes(query, signal) {
  const data = await jsonp(
    (cb) =>
      `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&country=US&media=movie&entity=movie&limit=8&callback=${cb}`,
    signal,
    SEARCH_TIMEOUT_MS
  );
  return (data?.results || [])
    .filter((m) => m.trackName)
    .map((m) => ({
      title: m.trackName,
      poster: secureUrl(m.artworkUrl100 ? m.artworkUrl100.replace("100x100bb", "300x450bb") : ""),
      externalId: `itunes_${m.trackId}`,
      meta: [m.primaryGenreName, m.releaseDate ? m.releaseDate.slice(0, 4) : ""]
        .filter(Boolean)
        .join(" • ")
    }));
}

async function searchMoviesWikipedia(query, signal) {
  const url =
    "https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search" +
    `&gsrsearch=${encodeURIComponent(query.trim() + " film")}&gsrlimit=8` +
    "&prop=pageimages%7Cdescription&piprop=thumbnail&pithumbsize=300";
  const json = await fetchJSON(url, signal);
  const pages = Object.values(json?.query?.pages || {}).sort(
    (a, b) => (a.index || 0) - (b.index || 0)
  );

  return pages
    .filter((p) => {
      const combined = `${p.title || ""} ${p.description || ""}`.toLowerCase();
      if (/\(character\)|protagonist|fictional|film series|franchise|universe|trilogy|saga|soundtrack|film score|album by|score by|video game|novel|list of|discography/.test(combined)) {
        return false;
      }
      return / (film|movie) /.test(combined);
    })
    .slice(0, 8)
    .map((p) => {
      const desc = p.description || "Film";
      const yearMatch = (p.title + " " + desc).match(/ (?:18|19|20)\d{2} /);
      return {
        title: p.title.replace(/\s*\((?:\d{4}\s+)?film\)\s*$/i, "").trim(),
        poster: secureUrl(p.thumbnail?.source),
        externalId: `wiki_${p.pageid}`,
        meta: ["Film", yearMatch ? yearMatch[0] : ""].filter(Boolean).join(" • ")
      };
    });
}

// ---------- 4. Comic: AniList -> Jikan ----------
async function searchComicAniList(query, signal) {
  const gql = `query ($search: String) {
    Page(perPage: 8) {
      media(search: $search, type: MANGA, isAdult: false, format_not_in: [NOVEL]) {
        id title { english romaji } countryOfOrigin chapters coverImage { medium }
      }
    }
  }`;
  const json = await fetchJSON("https://graphql.anilist.co", signal, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query: gql, variables: { search: query } })
  });
  const originLabel = { KR: "Manhwa", JP: "Manga", CN: "Manhua" };
  return (json?.data?.Page?.media || [])
    .map((m) => ({
      title: m.title?.english || m.title?.romaji,
      poster: secureUrl(m.coverImage?.medium),
      externalId: `anilist_manga_${m.id}`,
      meta: [originLabel[m.countryOfOrigin] || "Comic", m.chapters ? `${m.chapters} ch` : ""]
        .filter(Boolean)
        .join(" • ")
    }))
    .filter((x) => x.title);
}

async function searchComicJikan(query, signal) {
  const json = await fetchJSON(
    `https://api.jikan.moe/v4/manga?q=${encodeURIComponent(query)}&limit=8&sfw=true`,
    signal
  );
  return (json?.data || [])
    .map((m) => ({
      title: m.title_english || m.title,
      poster: secureUrl(m.images?.jpg?.image_url),
      externalId: `mal_manga_${m.mal_id}`,
      meta: [m.type, m.chapters ? `${m.chapters} ch` : ""].filter(Boolean).join(" • ")
    }))
    .filter((x) => x.title);
}

function sourcesForCategory(category, query) {
  if (category === "Anime") {
    return [
      ["AniList", (s) => searchAnimeAniList(query, s)],
      ["Kitsu", (s) => searchAnimeKitsu(query, s)],
      ["Jikan", (s) => searchAnimeJikan(query, s)]
    ];
  }
  if (category === "Series" || category === "K-Drama") {
    return [["TVMaze", (s) => searchShowsTVMaze(query, category, s)]];
  }
  if (category === "Movie") {
    return [
      ["IMDb", (s) => searchMoviesIMDb(query, s)],
      ["iTunes", (s) => searchMoviesITunes(query, s)],
      ["Wikipedia", (s) => searchMoviesWikipedia(query, s)]
    ];
  }
  return [
    ["AniList", (s) => searchComicAniList(query, s)],
    ["Jikan", (s) => searchComicJikan(query, s)]
  ];
}

function dedupeSuggestions(items) {
  const seen = new Set();
  return items.filter((item) => {
    const key = `${normalizeTitle(item.title)}|${item.meta}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function triggerAutocompleteSearch(query) {
  if (activeSearchController) activeSearchController.abort();
  const controller = new AbortController();
  activeSearchController = controller;
  const token = ++latestSearchToken;

  const category = activeCategory;
  const cacheKey = `${category}|${query.toLowerCase()}`;

  if (searchCache.has(cacheKey)) {
    renderSuggestions(searchCache.get(cacheKey));
    return;
  }

  showSuggestionMessage(`Searching ${category}...`);

  try {
    const out = await runSources(sourcesForCategory(category, query), controller.signal);
    if (token !== latestSearchToken || controller.signal.aborted) return;

    const rawItems = Array.isArray(out) ? out : out.items;
    const items = dedupeSuggestions(rawItems);

    if (items.length) {
      if (searchCache.size >= SEARCH_CACHE_LIMIT) {
        searchCache.delete(searchCache.keys().next().value);
      }
      searchCache.set(cacheKey, items);
    }
    renderSuggestions(items, out.emptyMessage || "No matches found");
  } catch (err) {
    if (err.name === "AbortError" || controller.signal.aborted) return;
    if (token === latestSearchToken) {
      showSuggestionMessage(`Search unavailable (${err.message}). Type the title manually.`);
      appendManualRow();
    }
  }
}

titleInput.addEventListener("input", () => {
  selectedPoster.value = "";
  selectedExternalId.value = "";
  const q = titleInput.value.trim();
  clearTimeout(debounceTimer);
  if (q.length < 2) {
    latestSearchToken++;
    if (activeSearchController) activeSearchController.abort();
    hideSuggestions();
    return;
  }
  debounceTimer = setTimeout(() => triggerAutocompleteSearch(q), 320);
});

// Enter closes the keyboard instead of saving; saving always needs a tap on "Add to List"
[titleInput, seasonInput, episodeInput, timestampInput, notesInput].forEach((field) => {
  field.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.isComposing) {
      e.preventDefault();
      field.blur();
    }
  });
});

document.addEventListener("touchstart", (e) => {
  if (!e.target.closest(".autocomplete-wrapper")) {
    hideSuggestions();
  }
}, { passive: true });

document.addEventListener("mousedown", (e) => {
  if (!e.target.closest(".autocomplete-wrapper")) {
    hideSuggestions();
  }
});

// ==========================================
// 9. ADD / EDIT / INCREMENT / DELETE ENTRIES
// ==========================================
function resetForm() {
  editEntryId.value = "";
  selectedPoster.value = "";
  selectedExternalId.value = "";
  titleInput.value = "";
  seasonInput.value = "1";
  episodeInput.value = "1";
  timestampInput.value = "";
  notesInput.value = "";
  submitBtn.textContent = "Add to List";
  cancelEditBtn.classList.add("hidden");
  populateFormStatuses(activeCategory);
  hideSuggestions();
}

cancelEditBtn.addEventListener("click", resetForm);

mediaForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const title = titleInput.value.trim();
  if (!title) return;

  const isEditing = Boolean(editEntryId.value);
  const existingItem = isEditing ? entries.find((x) => x.id === editEntryId.value) : null;
  const normalizedStatus = normalizeStatusForCategory(statusSelect.value, activeCategory);

  const entryData = {
    id: isEditing ? editEntryId.value : `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    category: activeCategory,
    title,
    status: normalizedStatus,
    season:
      activeCategory === "Series" || activeCategory === "K-Drama"
        ? Math.max(1, parseInt(seasonInput.value, 10) || 1)
        : 1,
    episode:
      activeCategory === "Movie" ? 0 : Math.max(0, parseInt(episodeInput.value, 10) || 0),
    timestamp:
      activeCategory === "Comic"
        ? ""
        : normalizedStatus === "Completed"
        ? "00:00:00"
        : normalizeTimestamp(timestampInput.value),
    notes: notesInput.value.trim(),
    poster: secureUrl(selectedPoster.value) || existingItem?.poster || "",
    externalId: selectedExternalId.value || existingItem?.externalId || "",
    updatedAt: Date.now()
  };

  const dup = findMatchingEntry(entryData, editEntryId.value);
  if (dup) {
    if (dup.reason === "exact") {
      if (!entriesHaveProgressDiff(dup.match, entryData)) {
        const idx = entries.findIndex((x) => x.id === dup.match.id);
        if (idx !== -1) {
          entries[idx] = {
            ...entries[idx],
            notes: entryData.notes || entries[idx].notes || "",
            poster: entryData.poster || entries[idx].poster || "",
            externalId: entryData.externalId || entries[idx].externalId || "",
            updatedAt: Date.now()
          };
        }
        resetForm();
        renderList();
        await persistEntries();
        showToast(`"${dup.match.title}" already has matching progress`);
        return;
      }

      const currentDetail = formatEntryProgressDetail(dup.match);
      const newDetail = formatEntryProgressDetail(entryData);

      const choice = await showDarkDialog({
        title: "Already in Your List",
        message: `"${dup.match.title}" already exists in your ${dup.match.category} list with different progress (Current: ${currentDetail} vs. New: ${newDetail}). How do you want to save it?`,
        buttons: [
          { label: "Update Existing", value: "update", variant: "btn-primary" },
          { label: "Add Separately", value: "separate", variant: "btn-secondary" },
          { label: "Cancel", value: "cancel", variant: "btn-secondary" }
        ]
      });

      if (!choice || choice === "cancel") return;

      if (choice === "update") {
        const idx = entries.findIndex((x) => x.id === dup.match.id);
        if (idx !== -1) {
          entries[idx] = {
            ...entries[idx],
            ...entryData,
            id: dup.match.id,
            poster: entryData.poster || dup.match.poster || "",
            externalId: entryData.externalId || dup.match.externalId || ""
          };
        }
        resetForm();
        renderList();
        await persistEntries();
        showToast(`Updated "${dup.match.title}"`);
        return;
      }
    } else if (dup.match.status !== "Completed") {
      const dialogButtons = [
        { label: "Add Separately", value: "separate", variant: "btn-primary" },
        {
          label: `Mark "${dup.match.title}" Completed & Add`,
          value: "complete_and_add",
          variant: "btn-secondary"
        },
        { label: "Update Existing", value: "update", variant: "btn-secondary" },
        { label: "Cancel", value: "cancel", variant: "btn-secondary" }
      ];

      const choice = await showDarkDialog({
        title: "Related Title Found",
        message: `You already have "${dup.match.title}" (${dup.match.status}) in your ${dup.match.category} list. How do you want to save "${entryData.title}"?`,
        buttons: dialogButtons
      });

      if (!choice || choice === "cancel") return;

      if (choice === "complete_and_add") {
        const idx = entries.findIndex((x) => x.id === dup.match.id);
        if (idx !== -1) {
          entries[idx] = {
            ...entries[idx],
            status: "Completed",
            timestamp: entries[idx].category === "Comic" ? "" : "00:00:00",
            updatedAt: Date.now() - 1
          };
        }
      } else if (choice === "update") {
        const idx = entries.findIndex((x) => x.id === dup.match.id);
        if (idx !== -1) {
          entries[idx] = {
            ...entries[idx],
            ...entryData,
            id: dup.match.id,
            poster: entryData.poster || dup.match.poster || "",
            externalId: entryData.externalId || dup.match.externalId || ""
          };
        }
        resetForm();
        renderList();
        await persistEntries();
        showToast(`Updated "${dup.match.title}"`);
        return;
      }
    }
  }

  if (isEditing) {
    const idx = entries.findIndex((x) => x.id === editEntryId.value);
    if (idx !== -1) entries[idx] = entryData;
    showToast("Entry updated");
  } else {
    entries.unshift(entryData);
    showToast("Added to list");
  }

  resetForm();
  renderList();
  await persistEntries();
});

function startEditing(item, focusTimestamp = false) {
  applyCategoryLayout(item.category, false);
  editEntryId.value = item.id;
  titleInput.value = item.title;
  selectedPoster.value = item.poster || "";
  selectedExternalId.value = item.externalId || "";
  populateFormStatuses(item.category, item.status);
  seasonInput.value = item.season || 1;
  episodeInput.value = item.episode ?? 1;
  timestampInput.value = item.timestamp || "";
  notesInput.value = item.notes || "";
  submitBtn.textContent = "Save Changes";
  cancelEditBtn.classList.remove("hidden");

  if (focusTimestamp && item.category !== "Comic") {
    timestampInput.focus({ preventScroll: true });
    timestampInput.select();
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function incrementProgress(id, field) {
  const item = entries.find((x) => x.id === id);
  if (!item) return;

  if (field === "season") {
    item.season = (parseInt(item.season, 10) || 1) + 1;
    item.episode = 1;
  } else if (field === "episode") {
    item.episode = (parseInt(item.episode, 10) || 0) + 1;
  }

  if (item.category !== "Comic") {
    item.timestamp = "00:00:00";
  }

  if (item.status === "Plan to Watch") item.status = "Watching";
  if (item.status === "Plan to Read") item.status = "Reading";
  item.updatedAt = Date.now();

  renderList();
  await persistEntries();
}

async function deleteEntry(item) {
  const confirmed = await showDarkDialog({
    title: "Delete Entry",
    message: `Remove "${item.title}" from your ${item.category} list?`,
    buttons: [
      { label: "Cancel", value: false, variant: "btn-secondary" },
      { label: "Delete", value: true, variant: "btn-danger" }
    ]
  });

  if (!confirmed) return;
  entries = entries.filter((x) => x.id !== item.id);
  if (editEntryId.value === item.id) resetForm();
  renderList();
  await persistEntries();
  showToast(`Deleted "${item.title}"`);
}

// ==========================================
// 10. RENDER LIST (DOM REUSE + CLICKABLE TIMESTAMP)
// ==========================================
function renderProgressContent(progressEl, item, normalizedStat) {
  progressEl.innerHTML = "";

  if (normalizedStat === "Completed") {
    progressEl.textContent = "✓ Finished";
    return;
  }

  const tsValue = item.timestamp || "00:00:00";
  const tsBtn = document.createElement("button");
  tsBtn.type = "button";
  tsBtn.className = "timestamp-btn";
  tsBtn.textContent = `⏱ ${tsValue}`;
  tsBtn.title = "Tap to edit timestamp";
  tsBtn.onclick = () => startEditing(item, true);

  if (item.category === "Anime") {
    progressEl.append(`Ep ${item.episode || 1} • `, tsBtn);
  } else if (item.category === "Series" || item.category === "K-Drama") {
    progressEl.append(`S${item.season || 1} • Ep ${item.episode || 1} • `, tsBtn);
  } else if (item.category === "Movie") {
    progressEl.append(tsBtn);
  } else if (item.category === "Comic") {
    progressEl.textContent = `Chapter ${item.episode || 1}`;
  }
}

function updateCardElement(card, item) {
  const safePoster = secureUrl(item.poster);
  const posterBox = card.querySelector(".poster-box");
  let existingImg = posterBox.querySelector("img");

  if (safePoster) {
    if (!existingImg) {
      posterBox.innerHTML = "";
      existingImg = document.createElement("img");
      existingImg.alt = `${item.title} cover`;
      existingImg.loading = "lazy";
      existingImg.referrerPolicy = "no-referrer";
      existingImg.onerror = () => {
        posterBox.innerHTML = "No Cover";
      };
      posterBox.appendChild(existingImg);
    }
    if (existingImg.getAttribute("src") !== safePoster) {
      existingImg.src = safePoster;
    }
    existingImg.alt = `${item.title} cover`;
  } else {
    posterBox.textContent = "No Cover";
  }

  card.querySelector(".card-title").textContent = item.title;
  card.querySelector(".badges-row .badge:not(.badge-status)").textContent = item.category;

  const normalizedStat = normalizeStatusForCategory(item.status, item.category);
  card.querySelector(".badge-status").textContent = normalizedStat;

  renderProgressContent(card.querySelector(".progress-line"), item, normalizedStat);

  const notesEl = card.querySelector(".notes-line");
  if (item.notes) {
    notesEl.textContent = item.notes;
    notesEl.classList.remove("hidden");
  } else {
    notesEl.textContent = "";
    notesEl.classList.add("hidden");
  }

  const actions = card.querySelector(".card-actions");
  actions.innerHTML = "";

  if (normalizedStat !== "Completed") {
    if (item.category === "Anime") {
      const epBtn = document.createElement("button");
      epBtn.type = "button";
      epBtn.className = "btn btn-secondary";
      epBtn.textContent = "+1 Ep";
      epBtn.onclick = () => incrementProgress(item.id, "episode");
      actions.appendChild(epBtn);
    } else if (item.category === "Series" || item.category === "K-Drama") {
      const epBtn = document.createElement("button");
      epBtn.type = "button";
      epBtn.className = "btn btn-secondary";
      epBtn.textContent = "+1 Ep";
      epBtn.onclick = () => incrementProgress(item.id, "episode");

      const sBtn = document.createElement("button");
      sBtn.type = "button";
      sBtn.className = "btn btn-secondary";
      sBtn.textContent = "+1 S";
      sBtn.onclick = () => incrementProgress(item.id, "season");

      actions.appendChild(epBtn);
      actions.appendChild(sBtn);
    } else if (item.category === "Comic") {
      const chBtn = document.createElement("button");
      chBtn.type = "button";
      chBtn.className = "btn btn-secondary";
      chBtn.textContent = "+1 Ch";
      chBtn.onclick = () => incrementProgress(item.id, "episode");
      actions.appendChild(chBtn);
    }
  }

  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.className = "btn btn-secondary";
  editBtn.textContent = "Edit";
  editBtn.onclick = () => startEditing(item, false);

  const delBtn = document.createElement("button");
  delBtn.type = "button";
  delBtn.className = "btn btn-danger";
  delBtn.textContent = "Delete";
  delBtn.onclick = () => deleteEntry(item);

  actions.appendChild(editBtn);
  actions.appendChild(delBtn);
}

function buildCardElement(item) {
  const card = document.createElement("article");
  card.className = "media-card";
  card.dataset.id = item.id;

  const posterBox = document.createElement("div");
  posterBox.className = "poster-box";

  const body = document.createElement("div");
  body.className = "card-body";

  const titleEl = document.createElement("h3");
  titleEl.className = "card-title";

  const badges = document.createElement("div");
  badges.className = "badges-row";

  const catBadge = document.createElement("span");
  catBadge.className = "badge";

  const statBadge = document.createElement("span");
  statBadge.className = "badge badge-status";

  badges.appendChild(catBadge);
  badges.appendChild(statBadge);

  const progress = document.createElement("div");
  progress.className = "progress-line";

  const notesEl = document.createElement("div");
  notesEl.className = "notes-line hidden";

  const actions = document.createElement("div");
  actions.className = "card-actions";

  body.appendChild(titleEl);
  body.appendChild(badges);
  body.appendChild(progress);
  body.appendChild(notesEl);
  body.appendChild(actions);

  card.appendChild(posterBox);
  card.appendChild(body);

  updateCardElement(card, item);
  return card;
}

function renderList() {
  const catFilter = filterCategory.value;
  const statFilter = filterStatus.value;
  const query = searchFilterInput.value.trim().toLowerCase();

  const filtered = entries.filter((item) => {
    const normalizedStat = normalizeStatusForCategory(item.status, item.category);
    if (catFilter !== "All" && item.category !== catFilter) return false;
    if (statFilter !== "All" && normalizedStat !== statFilter) return false;
    if (query && !item.title.toLowerCase().includes(query)) return false;
    return true;
  });

  countSummary.textContent = `Showing ${filtered.length} of ${entries.length} titles`;

  const emptyEl = mediaList.querySelector(".empty-state");
  if (!filtered.length) {
    mediaList.querySelectorAll(".media-card").forEach((el) => el.remove());
    if (!emptyEl) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "No entries match your filter. Add a title above to start tracking!";
      mediaList.appendChild(empty);
    }
    return;
  }

  if (emptyEl) emptyEl.remove();

  const existingCards = new Map();
  mediaList.querySelectorAll(".media-card").forEach((el) => {
    existingCards.set(el.dataset.id, el);
  });

  const keepIds = new Set(filtered.map((item) => item.id));
  existingCards.forEach((el, id) => {
    if (!keepIds.has(id)) el.remove();
  });

  filtered.forEach((item, index) => {
    let card = existingCards.get(item.id);
    if (!card) {
      card = buildCardElement(item);
    } else {
      updateCardElement(card, item);
    }

    const currentAtIndex = mediaList.children[index];
    if (currentAtIndex !== card) {
      mediaList.insertBefore(card, currentAtIndex || null);
    }
  });
}

const FILTER_ALL_STATUSES = [
  "All",
  "Watching",
  "Reading",
  "Plan to Watch",
  "Plan to Read",
  "Completed",
  "On Hold",
  "Dropped"
];
const FILTER_VIDEO_STATUSES = [
  "All",
  "Watching",
  "Plan to Watch",
  "Completed",
  "On Hold",
  "Dropped"
];
const FILTER_COMIC_STATUSES = [
  "All",
  "Reading",
  "Plan to Read",
  "Completed",
  "On Hold",
  "Dropped"
];

function syncFilterStatusOptions() {
  const cat = filterCategory.value;
  const current = filterStatus.value;
  const list =
    cat === "All"
      ? FILTER_ALL_STATUSES
      : cat === "Comic"
      ? FILTER_COMIC_STATUSES
      : FILTER_VIDEO_STATUSES;

  const mapped =
    cat === "All" || current === "All"
      ? current
      : normalizeStatusForCategory(current, cat);

  filterStatus.innerHTML = "";
  list.forEach((st) => {
    const opt = document.createElement("option");
    opt.value = st;
    opt.textContent = st === "All" ? "All Statuses" : st;
    if (st === mapped) opt.selected = true;
    filterStatus.appendChild(opt);
  });
}

filterCategory.addEventListener("change", () => {
  syncFilterStatusOptions();
  renderList();
});
filterStatus.addEventListener("change", renderList);
searchFilterInput.addEventListener("input", renderList);

// ==========================================
// 11. EXPORT (NO FALSE TOAST ON CANCEL) & IMPORT
// ==========================================
exportBtn.addEventListener("click", async () => {
  const fileName = `media-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const jsonStr = JSON.stringify(entries, null, 2);
  const blob = new Blob([jsonStr], { type: "application/json" });

  if (navigator.canShare && navigator.share) {
    try {
      const file = new File([blob], fileName, { type: "application/json" });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: "Media Tracker Backup"
        });
        showToast("Backup exported");
        return;
      }
    } catch (err) {
      if (err.name === "AbortError") {
        return;
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

importBtn.addEventListener("click", () => {
  importFileInput.value = "";
  importFileInput.click();
});

importFileInput.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;

  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed)) throw new Error("Invalid JSON array");

    let addedCount = 0;
    let updatedCount = 0;
    let conflictPolicy = null;

    for (const rawItem of parsed) {
      if (!rawItem || !rawItem.title) continue;
      const category = ["Anime", "Series", "K-Drama", "Movie", "Comic"].includes(rawItem.category)
        ? rawItem.category
        : "Anime";

      const cleanItem = {
        id: rawItem.id || `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        category,
        title: String(rawItem.title).trim(),
        status: normalizeStatusForCategory(rawItem.status || "Watching", category),
        season: Math.max(1, parseInt(rawItem.season, 10) || 1),
        episode: Math.max(0, parseInt(rawItem.episode, 10) || 0),
        timestamp: category === "Comic" ? "" : normalizeTimestamp(rawItem.timestamp),
        notes: rawItem.notes || "",
        poster: secureUrl(rawItem.poster),
        externalId: rawItem.externalId || "",
        updatedAt: rawItem.updatedAt || Date.now()
      };

      const existingIdx = entries.findIndex(
        (x) =>
          x.category === cleanItem.category &&
          normalizeTitle(x.title) === normalizeTitle(cleanItem.title)
      );

      if (existingIdx === -1) {
        entries.push(cleanItem);
        addedCount++;
      } else {
        const existing = entries[existingIdx];
        if (!entriesHaveProgressDiff(existing, cleanItem)) {
          continue;
        }

        if (!conflictPolicy) {
          const currentDetail = formatEntryProgressDetail(existing);
          const jsonDetail = formatEntryProgressDetail(cleanItem);

          conflictPolicy = await showDarkDialog({
            title: "Import Progress Conflict",
            message: `"${cleanItem.title}" already exists with different progress (Current: ${currentDetail} vs. JSON: ${jsonDetail}). How should conflicts be handled?`,
            buttons: [
              { label: "Keep Current", value: "keep", variant: "btn-secondary" },
              { label: "Import as Separate", value: "separate", variant: "btn-secondary" },
              { label: "Overwrite with JSON", value: "overwrite", variant: "btn-primary" }
            ]
          });
          if (!conflictPolicy) conflictPolicy = "keep";
        }

        if (conflictPolicy === "overwrite") {
          entries[existingIdx] = { ...cleanItem, id: existing.id };
          updatedCount++;
        } else if (conflictPolicy === "separate") {
          entries.push({
            ...cleanItem,
            id: `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
          });
          addedCount++;
        }
      }
    }

    renderList();
    await persistEntries();
    await showDarkDialog({
      title: "Import Complete",
      message: `Added ${addedCount} new title(s) and updated ${updatedCount} existing title(s).`,
      buttons: [{ label: "Done", value: true, variant: "btn-primary" }]
    });
  } catch {
    await showDarkDialog({
      title: "Import Error",
      message: "Could not read that file. Please select a valid Media Tracker JSON backup.",
      buttons: [{ label: "OK", value: true, variant: "btn-primary" }]
    });
  }
});

// ==========================================
// 12. FIREBASE AUTH (OPTIONAL EMAIL + USERNAME)
// ==========================================
function setAuthMode(createMode) {
  isCreateAccountMode = createMode;
  tabSignIn.classList.toggle("active", !createMode);
  tabCreateAccount.classList.toggle("active", createMode);
  authErrorMsg.classList.add("hidden");
  authSuccessMsg.classList.add("hidden");

  if (createMode) {
    authUsernameLabel.textContent = "Choose Username";
    authUsernameInput.placeholder = "e.g. alex_99";
    authEmailGroup.classList.remove("hidden");
    forgotPasswordRow.classList.add("hidden");
    authSubmitBtn.textContent = "Create Account";
  } else {
    authUsernameLabel.textContent = "Username or Email";
    authUsernameInput.placeholder = "e.g. alex or you@email.com";
    authEmailGroup.classList.add("hidden");
    forgotPasswordRow.classList.remove("hidden");
    authSubmitBtn.textContent = "Sign In";
  }
}

tabSignIn.addEventListener("click", () => setAuthMode(false));
tabCreateAccount.addEventListener("click", () => setAuthMode(true));

openAuthBtn.addEventListener("click", () => {
  authErrorMsg.classList.add("hidden");
  authSuccessMsg.classList.add("hidden");
  authModal.classList.remove("hidden");
  authModal.scrollTop = 0;
  syncModalScrollState();
});

closeAuthBtn.addEventListener("click", () => {
  authModal.classList.add("hidden");
  syncModalScrollState();
});

function showAuthError(msg) {
  authSuccessMsg.classList.add("hidden");
  authErrorMsg.textContent = msg;
  authErrorMsg.classList.remove("hidden");
}

function showAuthSuccess(msg) {
  authErrorMsg.classList.add("hidden");
  authSuccessMsg.textContent = msg;
  authSuccessMsg.classList.remove("hidden");
}

function sanitizeUsername(raw) {
  return raw.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
}

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!firebaseReady || !auth || !db) {
    showAuthError("Firebase is not configured yet in script.js.");
    return;
  }

  const rawUserField = authUsernameInput.value.trim();
  const password = authPasswordInput.value;
  authSubmitBtn.disabled = true;

  try {
    if (isCreateAccountMode) {
      const cleanUser = sanitizeUsername(rawUserField);
      if (cleanUser.length < 3) {
        throw new Error("Username must be at least 3 letters or numbers.");
      }

      const usernameDocRef = doc(db, "usernames", cleanUser);
      const existingSnap = await getDoc(usernameDocRef);
      if (existingSnap.exists()) {
        throw new Error(`Username "${cleanUser}" is already taken.`);
      }

      const optionalEmail = authEmailInput.value.trim();
      const hasRealEmail = Boolean(optionalEmail);
      const authEmailToUse = hasRealEmail
        ? optionalEmail
        : `${cleanUser}@${INTERNAL_EMAIL_DOMAIN}`;

      // Snapshot guest entries BEFORE createUserWithEmailAndPassword triggers onAuthStateChanged
      pendingSignupGuestItems = loadLocalEntries();
      isSigningUp = true;

      const cred = await createUserWithEmailAndPassword(auth, authEmailToUse, password);

      await setDoc(usernameDocRef, {
        uid: cred.user.uid,
        email: authEmailToUse,
        hasRealEmail
      });

      const initialEntries = Array.isArray(pendingSignupGuestItems) ? pendingSignupGuestItems : [];
      await setDoc(doc(db, "users", cred.user.uid), {
        username: cleanUser,
        hasRealEmail,
        entries: initialEntries,
        updatedAt: Date.now()
      });

      entries = initialEntries;
      currentUsername = cleanUser;
      saveCloudCache(cred.user.uid, entries);
      isSigningUp = false;
      pendingSignupGuestItems = null;

      signedOutView.classList.add("hidden");
      signedInView.classList.remove("hidden");
      accountDisplayName.textContent = currentUsername;
      accountDisplayEmail.textContent = hasRealEmail
        ? authEmailToUse
        : "Username-only account (no email linked)";
      renderList();

      authModal.classList.add("hidden");
      syncModalScrollState();
      showToast(
        initialEntries.length
          ? `Account created! Synced ${initialEntries.length} local titles.`
          : "Account created & cloud synced!"
      );
    } else {
      let emailToSignIn = rawUserField;
      if (!rawUserField.includes("@")) {
        const cleanUser = sanitizeUsername(rawUserField);
        const snap = await getDoc(doc(db, "usernames", cleanUser));
        if (!snap.exists()) {
          throw new Error(`No account found for username "${cleanUser}".`);
        }
        emailToSignIn = snap.data().email;
      }

      await signInWithEmailAndPassword(auth, emailToSignIn, password);
      authModal.classList.add("hidden");
      syncModalScrollState();
      showToast("Signed in & synced!");
    }
  } catch (err) {
    isSigningUp = false;
    pendingSignupGuestItems = null;
    const msg =
      err.code === "auth/invalid-credential" || err.code === "auth/wrong-password"
        ? "Incorrect username/email or password."
        : err.code === "auth/email-already-in-use"
        ? "That email is already registered. Try signing in instead."
        : err.message || "Authentication failed.";
    showAuthError(msg);
  } finally {
    authSubmitBtn.disabled = false;
  }
});

forgotPasswordBtn.addEventListener("click", async () => {
  if (!firebaseReady || !auth || !db) return;
  const rawInput = authUsernameInput.value.trim();
  if (!rawInput) {
    showAuthError("Enter your Username or Email above first, then tap Forgot Password.");
    return;
  }

  try {
    let targetEmail = rawInput;
    if (!rawInput.includes("@")) {
      const cleanUser = sanitizeUsername(rawInput);
      const snap = await getDoc(doc(db, "usernames", cleanUser));
      if (!snap.exists()) {
        showAuthError(`Username "${cleanUser}" not found.`);
        return;
      }
      const data = snap.data();
      if (!data.hasRealEmail || data.email.endsWith(`@${INTERNAL_EMAIL_DOMAIN}`)) {
        showAuthError(
          "This account was created without an email address, so password reset is unavailable."
        );
        return;
      }
      targetEmail = data.email;
    }

    await sendPasswordResetEmail(auth, targetEmail);
    showAuthSuccess(`Password reset email sent to ${targetEmail}.`);
  } catch (err) {
    showAuthError(err.message || "Could not send password reset email.");
  }
});

signOutBtn.addEventListener("click", async () => {
  if (!auth) return;
  if (editEntryId.value) resetForm();
  await signOut(auth);
  authModal.classList.add("hidden");
  syncModalScrollState();
  showToast("Signed out — switched to Guest Mode");
});

if (firebaseReady && auth && db) {
  onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    if (user) {
      syncStatusBadge.textContent = "Cloud Synced";
      syncStatusBadge.className = "sync-badge synced";
      openAuthBtn.textContent = "Account";

      // If sign-up flow is actively initializing the new user document, avoid racing with an empty read
      if (isSigningUp) {
        if (Array.isArray(pendingSignupGuestItems)) {
          entries = [...pendingSignupGuestItems];
          renderList();
        }
        return;
      }

      const userRef = doc(db, "users", user.uid);
      const snap = await getDoc(userRef);
      const data = snap.exists() ? snap.data() : {};
      currentUsername = data.username || user.email.split("@")[0];

      const cloudList = Array.isArray(data.entries)
        ? data.entries
        : loadCloudCache(user.uid);
      const guestList = loadLocalEntries();

      const { merged, mergedCount, didChange } = await mergeGuestWithCloudEntries(
        cloudList,
        guestList
      );

      entries = merged;
      saveCloudCache(user.uid, entries);
      if (guestList.length) {
        saveLocalEntries([]);
      }

      if (didChange) {
        await setDoc(
          userRef,
          { username: currentUsername, entries, updatedAt: Date.now() },
          { merge: true }
        );
      }

      if (mergedCount > 0) {
        showToast(`Synced ${mergedCount} guest title(s) into your account`);
      }

      signedOutView.classList.add("hidden");
      signedInView.classList.remove("hidden");
      accountDisplayName.textContent = currentUsername;
      accountDisplayEmail.textContent = user.email.endsWith(`@${INTERNAL_EMAIL_DOMAIN}`)
        ? "Username-only account (no email linked)"
        : user.email;
    } else {
      currentUsername = "";
      if (editEntryId.value) resetForm();
      syncStatusBadge.textContent = "Guest Mode";
      syncStatusBadge.className = "sync-badge guest";
      openAuthBtn.textContent = "Sign In / Sync";

      signedInView.classList.add("hidden");
      signedOutView.classList.remove("hidden");
      entries = loadLocalEntries();
    }
    renderList();
  });
} else {
  entries = loadLocalEntries();
  renderList();
}

// ==========================================
// 13. INITIALIZE UI & SERVICE WORKER
// ==========================================
applyCategoryLayout("Anime", false);
syncFilterStatusOptions();
setAuthMode(false);

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}