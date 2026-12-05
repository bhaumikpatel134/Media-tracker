import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// ============================================================================
// FIREBASE CONFIGURATION (Replace with your project's actual config if needed)
// ============================================================================
const firebaseConfig = {
  apiKey: "YOUR_FIREBASE_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};

const LOCAL_STORAGE_KEY = "personal_media_tracker_v14";
const USERNAME_DOMAIN = "users.mediatracker.local";

const VIDEO_STATUSES = [
  "Watching",
  "Plan to Watch",
  "Completed",
  "On Hold",
  "Dropped"
];

const COMIC_STATUSES = [
  "Reading",
  "Plan to Read",
  "Completed",
  "On Hold",
  "Dropped"
];

const CATEGORY_PLACEHOLDERS = {
  Anime: {
    title: "Search Anime title...",
    notes: "Arc, sub/dub, platform, or reminder..."
  },
  Series: {
    title: "Search Series title...",
    notes: "Season notes, platform, or reminder..."
  },
  "K-Drama": {
    title: "Search K-Drama title...",
    notes: "Episode notes, Viki/Netflix, or reminder..."
  },
  Movie: {
    title: "Search Movie title...",
    notes: "Theater/streaming, rewatch note, or reminder..."
  },
  Comic: {
    title: "Search Manga / Manhwa / Comic...",
    notes: "Site, translation group, or arc..."
  }
};

// ============================================================================
// FIREBASE INIT
// ============================================================================
let app = null;
let auth = null;
let db = null;
let firebaseReady = false;

try {
  const hasRealConfig =
    firebaseConfig.apiKey &&
    !firebaseConfig.apiKey.startsWith("YOUR_") &&
    firebaseConfig.projectId &&
    !firebaseConfig.projectId.startsWith("YOUR_");

  if (hasRealConfig) {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
    firebaseReady = true;
  }
} catch (err) {
  console.warn("Firebase init skipped:", err);
  firebaseReady = false;
}

// ============================================================================
// APPLICATION STATE
// ============================================================================
let entries = [];
let activeCategory = "Anime";
let currentUser = null;
let authMode = "signin"; // "signin" | "signup"
let searchTimer = null;
let activeSearchController = null;
let activeJsonpCleanup = null;
let activeSearchSeq = 0;
let currentSuggestions = [];
let lastMatchedSuggestionQuery = "";
let toastTimer = null;
let dialogResolve = null;

// ============================================================================
// DOM REFERENCES
// ============================================================================
const syncStatusBadge = document.getElementById("syncStatusBadge");
const openAuthBtn = document.getElementById("openAuthBtn");

const categoryTabs = document.querySelectorAll("#categoryTabs .tab-btn");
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

// Custom Dialog Modal & Toast
const dialogModal = document.getElementById("dialogModal");
const dialogTitle = document.getElementById("dialogTitle");
const dialogMessage = document.getElementById("dialogMessage");
const dialogButtons = document.getElementById("dialogButtons");
const dialogCloseBtn = document.getElementById("dialogCloseBtn");
const toastBanner = document.getElementById("toastBanner");

// ============================================================================
// UTILITY & NORMALIZATION HELPERS
// ============================================================================
function generateId() {
  return "entry_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
}

function showToast(message, duration = 2600) {
  if (!toastBanner) return;
  toastBanner.textContent = message;
  toastBanner.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastBanner.classList.add("hidden");
  }, duration);
}

function closeDialog(result = null) {
  if (dialogModal) {
    dialogModal.classList.add("hidden");
  }
  if (dialogResolve) {
    const resolve = dialogResolve;
    dialogResolve = null;
    resolve(result);
  }
}

function showDarkDialog({ title = "Confirm", message = "", buttons = [] }) {
  return new Promise((resolve) => {
    if (!dialogModal || !dialogTitle || !dialogMessage || !dialogButtons) {
      resolve(buttons[0]?.value ?? null);
      return;
    }

    if (dialogResolve) {
      const prevResolve = dialogResolve;
      dialogResolve = null;
      prevResolve(null);
    }

    dialogResolve = resolve;
    dialogTitle.textContent = title;
    dialogMessage.textContent = message;
    dialogButtons.innerHTML = "";

    const actionList = buttons.length
      ? buttons
      : [{ label: "OK", value: "ok", variant: "btn-primary" }];

    actionList.forEach((btnCfg) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = btnCfg.label;
      btn.className = `btn ${btnCfg.variant || "btn-secondary"}`;
      btn.addEventListener("click", () => closeDialog(btnCfg.value));
      dialogButtons.appendChild(btn);
    });

    dialogModal.classList.remove("hidden");
  });
}

function secureUrl(url) {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("https://")) return trimmed;
  if (trimmed.startsWith("http://")) return "https://" + trimmed.slice(7);
  return "";
}

function isComicCategory(category) {
  return category === "Comic";
}

function hasSeasonAndEpisode(category) {
  return category === "Anime" || category === "Series" || category === "K-Drama";
}

function hasTimestamp(category) {
  return category !== "Comic";
}

function normalizeStatusForCategory(status, category) {
  const validList = isComicCategory(category) ? COMIC_STATUSES : VIDEO_STATUSES;
  if (validList.includes(status)) return status;

  if (isComicCategory(category)) {
    if (status === "Watching") return "Reading";
    if (status === "Plan to Watch") return "Plan to Read";
    return "Reading";
  } else {
    if (status === "Reading") return "Watching";
    if (status === "Plan to Read") return "Plan to Watch";
    return "Watching";
  }
}

function normalizeTitle(str) {
  return (str || "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function extractFranchiseBase(title) {
  let base = normalizeTitle(title);
  if (!base) return "";

  base = base
    .replace(/\b(season|s|series|part|cour|volume|vol|chapter|ch|arc|movie|film|ova|ona|special)\s*\d+\b/g, " ")
    .replace(/\b(part|season)\s+(one|two|three|four|five|six|seven|eight|nine|ten|i|ii|iii|iv|v|vi|vii|viii|ix|x)\b/g, " ")
    .replace(/\b(the\s+final\s+season|final\s+season|the\s+movie|shippuden|z|gt|super|kai|brotherhood|2nd\s+season|3rd\s+season)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return base || normalizeTitle(title);
}

function isRelatedFranchiseTitle(a, b) {
  if (!a || !b || a === b) return false;
  if (a.length < 4 || b.length < 4) return false;

  const wordsA = a.split(" ");
  const wordsB = b.split(" ");
  const shorter = wordsA.length <= wordsB.length ? wordsA : wordsB;
  const longer = wordsA.length > wordsB.length ? wordsA : wordsB;

  if (shorter.length === 1 && shorter[0].length < 5) return false;

  const shorterJoined = shorter.join(" ");
  const longerJoined = longer.join(" ");

  return (
    longerJoined.startsWith(shorterJoined + " ") ||
    longerJoined.includes(" " + shorterJoined + " ")
  );
}

function findMatchingEntry(candidate, excludeId = "") {
  const normNew = normalizeTitle(candidate.title);
  const baseNew = extractFranchiseBase(candidate.title);

  let exactMatch = null;
  let activeFranchiseMatch = null;
  let completedFranchiseMatch = null;

  for (const item of entries) {
    if (excludeId && item.id === excludeId) continue;
    if (item.category !== candidate.category) continue;

    if (candidate.externalId && item.externalId && candidate.externalId === item.externalId) {
      exactMatch = item;
      break;
    }

    const normExisting = normalizeTitle(item.title);
    if (normExisting === normNew) {
      exactMatch = item;
      break;
    }

    const baseExisting = extractFranchiseBase(item.title);
    if (
      isRelatedFranchiseTitle(baseNew, baseExisting) ||
      isRelatedFranchiseTitle(normNew, normExisting)
    ) {
      const normalizedStat = normalizeStatusForCategory(item.status, item.category);
      if (normalizedStat === "Completed") {
        if (!completedFranchiseMatch) completedFranchiseMatch = item;
      } else {
        if (!activeFranchiseMatch) activeFranchiseMatch = item;
      }
    }
  }

  if (exactMatch) {
    return { match: exactMatch, reason: "exact" };
  }

  const chosenFranchise = activeFranchiseMatch || completedFranchiseMatch;
  if (chosenFranchise) {
    return { match: chosenFranchise, reason: "franchise" };
  }

  return null;
}

function hasMatchingSuggestionForInput(queryText) {
  const normQuery = normalizeTitle(queryText);
  if (!normQuery) return false;

  const queryTokens = normQuery.split(" ").filter(Boolean);

  return currentSuggestions.some((item) => {
    const normSug = normalizeTitle(item.title);
    if (!normSug) return false;
    if (normSug === normQuery || normSug.includes(normQuery) || normQuery.includes(normSug)) {
      return true;
    }
    return queryTokens.every((tok) => normSug.includes(tok));
  });
}

function sanitizeEntry(raw) {
  if (!raw || typeof raw !== "object") return null;
  const title = String(raw.title || "").trim();
  if (!title) return null;

  const validCategories = ["Anime", "Series", "K-Drama", "Movie", "Comic"];
  const category = validCategories.includes(raw.category) ? raw.category : "Anime";
  const status = normalizeStatusForCategory(raw.status, category);

  const season = Math.max(1, parseInt(raw.season, 10) || 1);
  const defaultEp = isComicCategory(category) ? 1 : category === "Movie" ? 0 : 1;
  const parsedEp = parseInt(raw.episode, 10);
  const episode = Number.isNaN(parsedEp) ? defaultEp : Math.max(0, parsedEp);

  const timestamp = String(raw.timestamp || "00:00:00").trim() || "00:00:00";
  const notes = String(raw.notes || "").trim();
  const poster = secureUrl(raw.poster || "");
  const externalId = raw.externalId ? String(raw.externalId) : "";
  const id = raw.id ? String(raw.id) : generateId();
  const updatedAt = Number(raw.updatedAt) || Date.now();

  return {
    id,
    title,
    category,
    status,
    season,
    episode,
    timestamp,
    notes,
    poster,
    externalId,
    updatedAt
  };
}

// ============================================================================
// STORAGE & CLOUD SYNC
// ============================================================================
function saveLocalEntries() {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(entries));
  } catch (err) {
    console.warn("LocalStorage save error:", err);
  }
}

function loadLocalEntries() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(sanitizeEntry).filter(Boolean);
  } catch (err) {
    console.warn("LocalStorage load error:", err);
    return [];
  }
}

async function syncEntriesToCloud(user) {
  if (!firebaseReady || !db || !user) return;
  try {
    updateSyncBadge("syncing");
    await setDoc(
      doc(db, "users", user.uid),
      {
        entries,
        updatedAt: Date.now()
      },
      { merge: true }
    );
    updateSyncBadge("synced");
  } catch (err) {
    console.warn("Cloud sync write failed:", err);
    updateSyncBadge("error");
  }
}

async function loadCloudEntriesOnSignIn(user) {
  if (!firebaseReady || !db || !user) return;
  try {
    updateSyncBadge("syncing");
    const snap = await getDoc(doc(db, "users", user.uid));
    const cloudData = snap.exists() ? snap.data() : null;
    const cloudEntries = Array.isArray(cloudData?.entries)
      ? cloudData.entries.map(sanitizeEntry).filter(Boolean)
      : [];

    if (cloudEntries.length > 0) {
      const byId = new Map();
      for (const item of entries) byId.set(item.id, item);
      for (const item of cloudEntries) {
        const existing = byId.get(item.id);
        if (!existing || (item.updatedAt || 0) >= (existing.updatedAt || 0)) {
          byId.set(item.id, item);
        }
      }
      entries = Array.from(byId.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      saveLocalEntries();
      await syncEntriesToCloud(user);
    } else if (entries.length > 0) {
      await syncEntriesToCloud(user);
    }

    updateSyncBadge("synced");
    renderList();
  } catch (err) {
    console.warn("Cloud load failed:", err);
    updateSyncBadge("error");
  }
}

async function persistEntries() {
  entries.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  saveLocalEntries();
  renderList();
  if (currentUser) {
    await syncEntriesToCloud(currentUser);
  }
}

function updateSyncBadge(state) {
  if (!syncStatusBadge) return;
  syncStatusBadge.classList.remove("guest", "synced", "syncing", "error");

  if (!currentUser) {
    syncStatusBadge.textContent = "Guest Mode";
    syncStatusBadge.classList.add("guest");
    if (openAuthBtn) openAuthBtn.textContent = "Sign In / Sync";
    return;
  }

  if (openAuthBtn) openAuthBtn.textContent = "Account";

  if (state === "syncing") {
    syncStatusBadge.textContent = "Syncing...";
    syncStatusBadge.classList.add("syncing");
  } else if (state === "error") {
    syncStatusBadge.textContent = "Sync Warning";
    syncStatusBadge.classList.add("error");
  } else {
    syncStatusBadge.textContent = "Synced";
    syncStatusBadge.classList.add("synced");
  }
}

// ============================================================================
// FORM & FILTER UI STATE
// ============================================================================
function populateStatusSelect(desiredStatus = "") {
  const options = isComicCategory(activeCategory) ? COMIC_STATUSES : VIDEO_STATUSES;
  const normalized = normalizeStatusForCategory(desiredStatus || options[0], activeCategory);

  statusSelect.innerHTML = "";
  for (const st of options) {
    const opt = document.createElement("option");
    opt.value = st;
    opt.textContent = st;
    if (st === normalized) opt.selected = true;
    statusSelect.appendChild(opt);
  }
}

function syncFilterStatusOptions() {
  if (!filterCategory || !filterStatus) return;

  const catVal = filterCategory.value;
  const prevStatus = filterStatus.value;

  let allowedStatuses = [];
  if (catVal === "Comic") {
    allowedStatuses = ["All", ...COMIC_STATUSES];
  } else if (catVal === "All") {
    allowedStatuses = [
      "All",
      "Watching",
      "Reading",
      "Plan to Watch",
      "Plan to Read",
      "Completed",
      "On Hold",
      "Dropped"
    ];
  } else {
    allowedStatuses = ["All", ...VIDEO_STATUSES];
  }

  filterStatus.innerHTML = "";
  for (const st of allowedStatuses) {
    const opt = document.createElement("option");
    opt.value = st;
    opt.textContent = st === "All" ? "All Statuses" : st;
    filterStatus.appendChild(opt);
  }

  filterStatus.value = allowedStatuses.includes(prevStatus) ? prevStatus : "All";
}

function applyCategoryFormLayout(preserveValues = false) {
  categoryTabs.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.category === activeCategory);
  });

  const cfg = CATEGORY_PLACEHOLDERS[activeCategory] || CATEGORY_PLACEHOLDERS.Anime;
  titleInput.placeholder = cfg.title;
  notesInput.placeholder = cfg.notes;

  const showSeasonEp = hasSeasonAndEpisode(activeCategory);
  const showEpOnly = isComicCategory(activeCategory);
  const showTime = hasTimestamp(activeCategory);

  seasonGroup.classList.toggle("hidden", !showSeasonEp);
  episodeGroup.classList.toggle("hidden", !showSeasonEp && !showEpOnly);
  timestampGroup.classList.toggle("hidden", !showTime);

  episodeLabel.textContent = isComicCategory(activeCategory) ? "Chapter" : "Episode";

  if (!preserveValues) {
    populateStatusSelect();
    seasonInput.value = "1";
    episodeInput.value = isComicCategory(activeCategory) ? "1" : activeCategory === "Movie" ? "0" : "1";
    timestampInput.value = activeCategory === "Movie" ? "00:00:00" : "";
  } else {
    populateStatusSelect(statusSelect.value);
  }
}

function setActiveCategory(category, { preserveValues = false, clearSuggestions = true } = {}) {
  activeCategory = category;
  applyCategoryFormLayout(preserveValues);
  if (clearSuggestions) {
    clearSuggestionsUI();
  }
}

function resetForm() {
  mediaForm.reset();
  editEntryId.value = "";
  selectedPoster.value = "";
  selectedExternalId.value = "";
  submitBtn.textContent = "Add to List";
  cancelEditBtn.classList.add("hidden");
  setActiveCategory(activeCategory, { preserveValues: false, clearSuggestions: true });
}

function startEditingEntry(item) {
  editEntryId.value = item.id;
  selectedPoster.value = item.poster || "";
  selectedExternalId.value = item.externalId || "";

  setActiveCategory(item.category, { preserveValues: true, clearSuggestions: true });

  titleInput.value = item.title;
  populateStatusSelect(item.status);
  seasonInput.value = String(item.season || 1);
  episodeInput.value = String(item.episode ?? 1);
  timestampInput.value = item.timestamp || "00:00:00";
  notesInput.value = item.notes || "";

  submitBtn.textContent = "Save Changes";
  cancelEditBtn.classList.remove("hidden");

  mediaForm.scrollIntoView({ behavior: "smooth", block: "start" });
  titleInput.focus({ preventScroll: true });
}

// ============================================================================
// MEDIA SEARCH AUTOCOMPLETE (ANI-LIST / KITSU / JIKAN / TVMAZE / ITUNES)
// ============================================================================
function clearSuggestionsUI() {
  clearTimeout(searchTimer);
  if (activeSearchController) {
    activeSearchController.abort();
    activeSearchController = null;
  }
  if (activeJsonpCleanup) {
    activeJsonpCleanup();
    activeJsonpCleanup = null;
  }
  currentSuggestions = [];
  lastMatchedSuggestionQuery = "";
  suggestionsList.innerHTML = "";
  suggestionsList.classList.add("hidden");
}

function fetchWithTimeout(url, options = {}, timeoutMs = 6500) {
  const controller = new AbortController();
  activeSearchController = controller;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  return fetch(url, { ...options, signal: controller.signal }).finally(() => {
    clearTimeout(timer);
    if (activeSearchController === controller) {
      activeSearchController = null;
    }
  });
}

function fetchJsonp(url, callbackParam = "callback", timeoutMs = 6500) {
  return new Promise((resolve, reject) => {
    if (activeJsonpCleanup) {
      activeJsonpCleanup();
      activeJsonpCleanup = null;
    }

    const cbName = "__mt_jsonp_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
    const sep = url.includes("?") ? "&" : "?";
    const script = document.createElement("script");
    let settled = false;

    const cleanup = () => {
      if (script.parentNode) script.parentNode.removeChild(script);
      try {
        delete window[cbName];
      } catch (_) {
        window[cbName] = undefined;
      }
      clearTimeout(timer);
    };

    activeJsonpCleanup = cleanup;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        reject(new Error("JSONP timeout"));
      }
    }, timeoutMs);

    window[cbName] = (data) => {
      if (!settled) {
        settled = true;
        cleanup();
        resolve(data);
      }
    };

    script.src = `${url}${sep}${callbackParam}=${encodeURIComponent(cbName)}`;
    script.async = true;
    script.onerror = () => {
      if (!settled) {
        settled = true;
        cleanup();
        reject(new Error("JSONP load failed"));
      }
    };

    document.body.appendChild(script);
  });
}

async function searchAniList(query, type = "ANIME") {
  const gql = `
    query ($search: String, $type: MediaType) {
      Page(perPage: 6) {
        media(search: $search, type: $type, sort: SEARCH_MATCH) {
          id
          title {
            english
            romaji
            native
          }
          format
          seasonYear
          episodes
          chapters
          coverImage {
            large
            medium
          }
        }
      }
    }
  `;

  const res = await fetchWithTimeout("https://graphql.anilist.co", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify({
      query: gql,
      variables: { search: query, type }
    })
  });

  if (!res.ok) throw new Error("AniList HTTP " + res.status);
  const json = await res.json();
  const list = json?.data?.Page?.media || [];

  return list.map((m) => {
    const title = m.title?.english || m.title?.romaji || m.title?.native || "Untitled";
    const metaParts = [];
    if (m.format) metaParts.push(m.format.replace(/_/g, " "));
    if (m.seasonYear) metaParts.push(String(m.seasonYear));
    if (type === "MANGA" && m.chapters) metaParts.push(`${m.chapters} ch`);
    if (type === "ANIME" && m.episodes) metaParts.push(`${m.episodes} eps`);

    return {
      id: "anilist_" + m.id,
      title,
      meta: metaParts.join(" • "),
      poster: secureUrl(m.coverImage?.large || m.coverImage?.medium || "")
    };
  });
}

async function searchKitsu(query, kind = "anime") {
  const endpoint = kind === "manga" ? "manga" : "anime";
  const url = `https://kitsu.io/api/edge/${endpoint}?filter[text]=${encodeURIComponent(query)}&page[limit]=6`;
  const res = await fetchWithTimeout(url, {
    headers: { Accept: "application/vnd.api+json" }
  });
  if (!res.ok) throw new Error("Kitsu HTTP " + res.status);
  const json = await res.json();
  const list = json?.data || [];

  return list.map((item) => {
    const attr = item.attributes || {};
    const title =
      attr.titles?.en ||
      attr.titles?.en_jp ||
      attr.canonicalTitle ||
      "Untitled";
    const metaParts = [];
    if (attr.subtype) metaParts.push(String(attr.subtype).toUpperCase());
    if (attr.startDate) metaParts.push(attr.startDate.slice(0, 4));
    if (kind === "manga" && attr.chapterCount) metaParts.push(`${attr.chapterCount} ch`);
    if (kind === "anime" && attr.episodeCount) metaParts.push(`${attr.episodeCount} eps`);

    return {
      id: `kitsu_${kind}_${item.id}`,
      title,
      meta: metaParts.join(" • "),
      poster: secureUrl(
        attr.posterImage?.large ||
          attr.posterImage?.medium ||
          attr.posterImage?.small ||
          ""
      )
    };
  });
}

async function searchJikan(query, endpoint = "anime") {
  const url = `https://api.jikan.moe/v4/${endpoint}?q=${encodeURIComponent(query)}&limit=6&sfw=true`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error("Jikan HTTP " + res.status);
  const json = await res.json();
  const list = json?.data || [];

  return list.map((item) => {
    const title = item.title_english || item.title || "Untitled";
    const metaParts = [];
    if (item.type) metaParts.push(item.type);
    if (item.year) metaParts.push(String(item.year));
    if (endpoint === "manga" && item.chapters) metaParts.push(`${item.chapters} ch`);
    if (endpoint === "anime" && item.episodes) metaParts.push(`${item.episodes} eps`);

    return {
      id: `jikan_${endpoint}_${item.mal_id}`,
      title,
      meta: metaParts.join(" • "),
      poster: secureUrl(
        item.images?.jpg?.large_image_url ||
          item.images?.jpg?.image_url ||
          ""
      )
    };
  });
}

async function searchShowsTVMaze(query, preferKorea = false) {
  const url = `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(query)}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error("TVMaze HTTP " + res.status);
  const list = await res.json();
  if (!Array.isArray(list)) return [];

  const filtered = preferKorea
    ? list.filter((entry) => {
        const show = entry.show || {};
        const countryCode = show.network?.country?.code || show.webChannel?.country?.code || "";
        return countryCode === "KR" || /korean/i.test(show.language || "");
      })
    : list;

  const sourceList = filtered.length > 0 ? filtered : list;

  return sourceList.slice(0, 6).map((entry) => {
    const s = entry.show || {};
    const metaParts = [];
    const networkName = s.network?.name || s.webChannel?.name || "";
    if (networkName) metaParts.push(networkName);
    if (s.premiered) metaParts.push(s.premiered.slice(0, 4));
    if (!networkName && s.type) metaParts.push(s.type);

    return {
      id: "tvmaze_" + s.id,
      title: s.name || "Untitled",
      meta: metaParts.join(" • "),
      poster: secureUrl(s.image?.medium || s.image?.original || "")
    };
  });
}

async function searchMoviesITunes(query) {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=movie&entity=movie&limit=6`;
  const data = await fetchJsonp(url, "callback");
  const list = Array.isArray(data?.results) ? data.results : [];

  return list.map((m) => {
    const metaParts = ["Movie"];
    if (m.releaseDate) metaParts.push(m.releaseDate.slice(0, 4));
    if (m.primaryGenreName) metaParts.push(m.primaryGenreName);

    const art = m.artworkUrl100 ? m.artworkUrl100.replace(/100x100bb/i, "600x600bb") : "";

    return {
      id: "itunes_" + (m.trackId || m.collectionId || m.trackName),
      title: m.trackName || m.collectionName || "Untitled",
      meta: metaParts.join(" • "),
      poster: secureUrl(art)
    };
  });
}

async function fetchSuggestionsForCategory(query, category) {
  if (category === "Anime") {
    try {
      const res = await searchAniList(query, "ANIME");
      if (res.length) return res;
    } catch (_) {}
    try {
      const res = await searchKitsu(query, "anime");
      if (res.length) return res;
    } catch (_) {}
    return await searchJikan(query, "anime");
  }

  if (category === "Comic") {
    try {
      const res = await searchAniList(query, "MANGA");
      if (res.length) return res;
    } catch (_) {}
    try {
      const res = await searchKitsu(query, "manga");
      if (res.length) return res;
    } catch (_) {}
    return await searchJikan(query, "manga");
  }

  if (category === "K-Drama") {
    return await searchShowsTVMaze(query, true);
  }

  if (category === "Series") {
    return await searchShowsTVMaze(query, false);
  }

  if (category === "Movie") {
    return await searchMoviesITunes(query);
  }

  return [];
}

function renderSuggestions(items, queryText) {
  currentSuggestions = Array.isArray(items) ? items : [];
  lastMatchedSuggestionQuery = queryText;
  suggestionsList.innerHTML = "";

  if (!currentSuggestions.length) {
    suggestionsList.classList.add("hidden");
    return;
  }

  for (const item of currentSuggestions) {
    const row = document.createElement("div");
    row.className = "suggestion-item";
    row.setAttribute("role", "option");

    if (item.poster) {
      const img = document.createElement("img");
      img.className = "suggestion-thumb";
      img.src = item.poster;
      img.alt = item.title;
      img.loading = "lazy";
      img.onerror = () => {
        img.replaceWith(createEmptyThumb());
      };
      row.appendChild(img);
    } else {
      row.appendChild(createEmptyThumb());
    }

    const info = document.createElement("div");
    info.className = "suggestion-info";

    const titleEl = document.createElement("div");
    titleEl.className = "suggestion-title";
    titleEl.textContent = item.title;
    info.appendChild(titleEl);

    if (item.meta) {
      const metaEl = document.createElement("div");
      metaEl.className = "suggestion-meta";
      metaEl.textContent = item.meta;
      info.appendChild(metaEl);
    }

    row.appendChild(info);

    row.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      titleInput.value = item.title;
      selectedPoster.value = item.poster || "";
      selectedExternalId.value = item.id || "";
      clearSuggestionsUI();
      titleInput.blur();
    });

    suggestionsList.appendChild(row);
  }

  suggestionsList.classList.remove("hidden");
}

function createEmptyThumb() {
  const div = document.createElement("div");
  div.className = "suggestion-thumb";
  return div;
}

function triggerSearch() {
  const q = titleInput.value.trim();
  selectedExternalId.value = "";

  if (q.length < 2) {
    clearSuggestionsUI();
    return;
  }

  clearTimeout(searchTimer);
  const seq = ++activeSearchSeq;

  searchTimer = setTimeout(async () => {
    try {
      const results = await fetchSuggestionsForCategory(q, activeCategory);
      if (seq !== activeSearchSeq) return;
      renderSuggestions(results, q);
    } catch (err) {
      if (err?.name === "AbortError") return;
      if (seq !== activeSearchSeq) return;
      console.warn("Autocomplete lookup issue:", err);
      clearSuggestionsUI();
    }
  }, 260);
}

// ============================================================================
// ENTRY SAVE, DUPLICATE / FRANCHISE FLOW & CARD ACTIONS
// ============================================================================
async function confirmUnselectedOrUnmatchedTitle(title, category) {
  const matchesShown = hasMatchingSuggestionForInput(title) ||
    (lastMatchedSuggestionQuery &&
      normalizeTitle(lastMatchedSuggestionQuery) === normalizeTitle(title) &&
      currentSuggestions.length > 0);

  const message = matchesShown
    ? `Suggestions appeared for "${title}" in ${category}, but none was selected so no poster is attached. Did you mean to add this title anyway, or did you tap Enter/Search by mistake?`
    : `"${title}" wasn't found in the ${category} suggestions. Did you mean to add this title, or did you tap Enter/Search by mistake?`;

  const choice = await showDarkDialog({
    title: "Title Not in Suggestions",
    message,
    buttons: [
      { label: "Cancel", value: "cancel", variant: "btn-secondary" },
      { label: "Add Anyway", value: "add", variant: "btn-primary" }
    ]
  });

  return choice === "add";
}

async function handleFormSubmit(e) {
  e.preventDefault();

  const title = titleInput.value.trim();
  if (!title) {
    showToast("Please enter a title.");
    titleInput.focus();
    return;
  }

  const editingId = editEntryId.value.trim();
  const wasExplicitlyPicked = Boolean(selectedPoster.value.trim() || selectedExternalId.value.trim());

  if (!editingId && !wasExplicitlyPicked) {
    const confirmed = await confirmUnselectedOrUnmatchedTitle(title, activeCategory);
    if (!confirmed) {
      titleInput.focus({ preventScroll: true });
      return;
    }
  }

  const normalizedStatus = normalizeStatusForCategory(statusSelect.value, activeCategory);
  const season = Math.max(1, parseInt(seasonInput.value, 10) || 1);
  const defaultEp = isComicCategory(activeCategory) ? 1 : activeCategory === "Movie" ? 0 : 1;
  const parsedEp = parseInt(episodeInput.value, 10);
  const episode = Number.isNaN(parsedEp) ? defaultEp : Math.max(0, parsedEp);
  const rawTime = timestampInput.value.trim();
  const timestamp = rawTime || "00:00:00";
  const notes = notesInput.value.trim();
  const poster = selectedPoster.value.trim();
  const externalId = selectedExternalId.value.trim();

  const candidateData = {
    title,
    category: activeCategory,
    status: normalizedStatus,
    season,
    episode,
    timestamp,
    notes,
    poster: poster || undefined,
    externalId: externalId || undefined
  };

  if (editingId) {
    const idx = entries.findIndex((item) => item.id === editingId);
    if (idx !== -1) {
      entries[idx] = {
        ...entries[idx],
        ...candidateData,
        poster: poster || entries[idx].poster || "",
        externalId: externalId || entries[idx].externalId || "",
        updatedAt: Date.now()
      };
      await persistEntries();
      showToast(`Updated "${title}".`);
      resetForm();
      return;
    }
  }

  const matchInfo = findMatchingEntry(candidateData);
  if (matchInfo && matchInfo.match) {
    const existing = matchInfo.match;
    const isExact = matchInfo.reason === "exact";
    const isAlreadyCompleted = normalizeStatusForCategory(existing.status, existing.category) === "Completed";

    const dialogButtons = [
      { label: "Cancel", value: "cancel", variant: "btn-secondary" },
      { label: "Add Separately", value: "separate", variant: "btn-secondary" },
      { label: "Update Existing", value: "update", variant: "btn-primary" }
    ];

    if (!isExact && !isAlreadyCompleted) {
      dialogButtons.splice(1, 0, {
        label: `Mark "${existing.title}" Completed & Add`,
        value: "complete_and_add",
        variant: "btn-secondary"
      });
    }

    const promptMessage = isExact
      ? `"${existing.title}" (${existing.status}) is already in your ${existing.category} list. How do you want to save "${title}"?`
      : `You already have "${existing.title}" (${existing.status}) in your ${existing.category} list. How do you want to save "${title}"?`;

    const action = await showDarkDialog({
      title: isExact ? "Duplicate Title Found" : "Related Title Found",
      message: promptMessage,
      buttons: dialogButtons
    });

    if (!action || action === "cancel") {
      return;
    }

    if (action === "update") {
      const idx = entries.findIndex((item) => item.id === existing.id);
      if (idx !== -1) {
        entries[idx] = {
          ...entries[idx],
          title,
          status: normalizedStatus,
          season,
          episode,
          timestamp,
          notes: notes || entries[idx].notes || "",
          poster: poster || entries[idx].poster || "",
          externalId: externalId || entries[idx].externalId || "",
          updatedAt: Date.now()
        };
        await persistEntries();
        showToast(`Updated "${title}".`);
        resetForm();
      }
      return;
    }

    if (action === "complete_and_add") {
      const idx = entries.findIndex((item) => item.id === existing.id);
      if (idx !== -1) {
        entries[idx] = {
          ...entries[idx],
          status: "Completed",
          updatedAt: Date.now()
        };
      }
    }
  }

  const newEntry = sanitizeEntry({
    id: generateId(),
    ...candidateData,
    poster: poster || "",
    externalId: externalId || "",
    updatedAt: Date.now()
  });

  if (newEntry) {
    entries.unshift(newEntry);
    await persistEntries();
    showToast(`Added "${newEntry.title}" to ${newEntry.category}.`);
    resetForm();
  }
}

async function incrementProgress(entryId, field) {
  const idx = entries.findIndex((item) => item.id === entryId);
  if (idx === -1) return;

  const item = entries[idx];
  const updated = { ...item, updatedAt: Date.now() };

  if (field === "season") {
    updated.season = (parseInt(item.season, 10) || 1) + 1;
    updated.episode = 1;
  } else {
    updated.episode = (parseInt(item.episode, 10) || 0) + 1;
  }

  if (updated.status === "Plan to Watch" || updated.status === "On Hold" || updated.status === "Dropped") {
    updated.status = "Watching";
  } else if (updated.status === "Plan to Read") {
    updated.status = "Reading";
  }

  entries[idx] = updated;
  await persistEntries();
}

async function deleteEntry(entryId) {
  const item = entries.find((entry) => entry.id === entryId);
  if (!item) return;

  const confirmed = await showDarkDialog({
    title: "Delete Entry",
    message: `Remove "${item.title}" from your ${item.category} list?`,
    buttons: [
      { label: "Cancel", value: "cancel", variant: "btn-secondary" },
      { label: "Delete", value: "delete", variant: "btn-danger" }
    ]
  });

  if (confirmed !== "delete") return;

  entries = entries.filter((entry) => entry.id !== entryId);
  if (editEntryId.value === entryId) {
    resetForm();
  }
  await persistEntries();
  showToast(`Deleted "${item.title}".`);
}

// ============================================================================
// LIST RENDERING & FILTERING
// ============================================================================
function formatProgressLine(item) {
  if (item.category === "Comic") {
    return `Chapter ${item.episode ?? 1}`;
  }
  if (item.category === "Movie") {
    return `⏱ ${item.timestamp || "00:00:00"}`;
  }
  const s = item.season || 1;
  const ep = item.episode ?? 1;
  const timeStr = item.timestamp && item.timestamp !== "00:00:00" ? ` • ⏱ ${item.timestamp}` : "";
  return `S${s} • Ep ${ep}${timeStr}`;
}

function renderList() {
  const catFilter = filterCategory.value;
  const stFilter = filterStatus.value;
  const qFilter = searchFilterInput.value.trim().toLowerCase();

  const filtered = entries.filter((item) => {
    if (catFilter !== "All" && item.category !== catFilter) return false;
    if (stFilter !== "All" && item.status !== stFilter) return false;
    if (qFilter) {
      const hay = `${item.title} ${item.category} ${item.status} ${item.notes || ""}`.toLowerCase();
      if (!hay.includes(qFilter)) return false;
    }
    return true;
  });

  if (countSummary) {
    countSummary.textContent = `Showing ${filtered.length} of ${entries.length} titles`;
  }

  mediaList.innerHTML = "";

  if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = entries.length
      ? "No saved titles match your current filters."
      : "Your list is empty. Add your first title above.";
    mediaList.appendChild(empty);
    return;
  }

  for (const item of filtered) {
    const card = document.createElement("article");
    card.className = "media-card";

    if (item.poster) {
      const img = document.createElement("img");
      img.className = "media-poster";
      img.src = item.poster;
      img.alt = item.title;
      img.loading = "lazy";
      img.onerror = () => {
        const placeholder = document.createElement("div");
        placeholder.className = "media-poster-placeholder";
        placeholder.textContent = item.category[0] || "M";
        img.replaceWith(placeholder);
      };
      card.appendChild(img);
    } else {
      const placeholder = document.createElement("div");
      placeholder.className = "media-poster-placeholder";
      placeholder.textContent = item.category[0] || "M";
      card.appendChild(placeholder);
    }

    const body = document.createElement("div");
    body.className = "media-body";

    const titleEl = document.createElement("h3");
    titleEl.className = "media-title";
    titleEl.textContent = item.title;
    body.appendChild(titleEl);

    const badges = document.createElement("div");
    badges.className = "media-badges";

    const catBadge = document.createElement("span");
    catBadge.className = "badge badge-category";
    catBadge.textContent = item.category;
    badges.appendChild(catBadge);

    const statusBadge = document.createElement("span");
    statusBadge.className = "badge badge-status";
    statusBadge.textContent = item.status;
    badges.appendChild(statusBadge);

    body.appendChild(badges);

    const progressEl = document.createElement("div");
    progressEl.className = "media-progress";
    progressEl.textContent = formatProgressLine(item);
    body.appendChild(progressEl);

    if (item.notes) {
      const notesEl = document.createElement("p");
      notesEl.className = "media-notes";
      notesEl.textContent = item.notes;
      body.appendChild(notesEl);
    }

    const actions = document.createElement("div");
    actions.className = "media-actions";

    if (hasSeasonAndEpisode(item.category)) {
      const incEpBtn = document.createElement("button");
      incEpBtn.type = "button";
      incEpBtn.className = "btn btn-secondary btn-xs";
      incEpBtn.textContent = "+1 Ep";
      incEpBtn.addEventListener("click", () => incrementProgress(item.id, "episode"));
      actions.appendChild(incEpBtn);

      const incSeaBtn = document.createElement("button");
      incSeaBtn.type = "button";
      incSeaBtn.className = "btn btn-secondary btn-xs";
      incSeaBtn.textContent = "+1 Season";
      incSeaBtn.addEventListener("click", () => incrementProgress(item.id, "season"));
      actions.appendChild(incSeaBtn);
    } else if (isComicCategory(item.category)) {
      const incChBtn = document.createElement("button");
      incChBtn.type = "button";
      incChBtn.className = "btn btn-secondary btn-xs";
      incChBtn.textContent = "+1 Ch";
      incChBtn.addEventListener("click", () => incrementProgress(item.id, "episode"));
      actions.appendChild(incChBtn);
    }

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn btn-secondary btn-xs";
    editBtn.textContent = "Edit";
    editBtn.addEventListener("click", () => startEditingEntry(item));
    actions.appendChild(editBtn);

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-danger btn-xs";
    delBtn.textContent = "Delete";
    delBtn.addEventListener("click", () => deleteEntry(item.id));
    actions.appendChild(delBtn);

    body.appendChild(actions);
    card.appendChild(body);
    mediaList.appendChild(card);
  }
}

// ============================================================================
// EXPORT / IMPORT JSON
// ============================================================================
function exportEntriesJson() {
  const payload = {
    exportedAt: new Date().toISOString(),
    count: entries.length,
    entries
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `media-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast("Exported JSON backup.");
}

async function handleImportFile(file) {
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const rawList = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.entries)
        ? parsed.entries
        : [];

    const imported = rawList.map(sanitizeEntry).filter(Boolean);
    if (!imported.length) {
      showToast("No valid entries found in file.");
      return;
    }

    if (entries.length === 0) {
      entries = imported;
    } else {
      const mergeChoice = await showDarkDialog({
        title: "Import Backup",
        message: `Found ${imported.length} entries. Merge with your current ${entries.length} entries or replace your list?`,
        buttons: [
          { label: "Cancel", value: "cancel", variant: "btn-secondary" },
          { label: "Replace", value: "replace", variant: "btn-danger" },
          { label: "Merge", value: "merge", variant: "btn-primary" }
        ]
      });

      if (!mergeChoice || mergeChoice === "cancel") return;

      if (mergeChoice === "replace") {
        entries = imported;
      } else {
        const map = new Map();
        for (const item of entries) map.set(item.id, item);
        for (const item of imported) {
          const existing = map.get(item.id);
          if (!existing || (item.updatedAt || 0) >= (existing.updatedAt || 0)) {
            map.set(item.id, item);
          }
        }
        entries = Array.from(map.values());
      }
    }

    await persistEntries();
    showToast(`Imported ${imported.length} entries.`);
  } catch (err) {
    console.warn("Import error:", err);
    showToast("Could not read JSON file.");
  } finally {
    importFileInput.value = "";
  }
}

// ============================================================================
// AUTH MODAL & FIREBASE AUTH
// ============================================================================
function setAuthFeedback(errText = "", okText = "") {
  if (authErrorMsg) {
    authErrorMsg.textContent = errText;
    authErrorMsg.classList.toggle("hidden", !errText);
  }
  if (authSuccessMsg) {
    authSuccessMsg.textContent = okText;
    authSuccessMsg.classList.toggle("hidden", !okText);
  }
}

function setAuthMode(mode) {
  authMode = mode;
  const isSignUp = mode === "signup";
  tabSignIn.classList.toggle("active", !isSignUp);
  tabCreateAccount.classList.toggle("active", isSignUp);
  authEmailGroup.classList.toggle("hidden", !isSignUp);
  forgotPasswordRow.classList.toggle("hidden", isSignUp);
  authUsernameLabel.textContent = isSignUp ? "Username" : "Username or Email";
  authUsernameInput.placeholder = isSignUp ? "e.g. bhaumik" : "e.g. bhaumik or you@email.com";
  authSubmitBtn.textContent = isSignUp ? "Create Account" : "Sign In";
  setAuthFeedback("", "");
}

function openAuthModal() {
  setAuthFeedback("", "");
  if (!firebaseReady) {
    setAuthFeedback("Firebase config is not connected yet. Local/Guest mode is active.", "");
  }
  if (currentUser) {
    signedOutView.classList.add("hidden");
    signedInView.classList.remove("hidden");
    const display =
      currentUser.displayName ||
      (currentUser.email && currentUser.email.endsWith("@" + USERNAME_DOMAIN)
        ? currentUser.email.split("@")[0]
        : currentUser.email) ||
      "Account";
    accountDisplayName.textContent = display;
    accountDisplayEmail.textContent =
      currentUser.email && !currentUser.email.endsWith("@" + USERNAME_DOMAIN)
        ? currentUser.email
        : "Username sync account";
  } else {
    signedInView.classList.add("hidden");
    signedOutView.classList.remove("hidden");
    setAuthMode("signin");
  }
  authModal.classList.remove("hidden");
}

function closeAuthModal() {
  authModal.classList.add("hidden");
  setAuthFeedback("", "");
}

function resolveLoginEmail(rawIdentifier) {
  const trimmed = (rawIdentifier || "").trim().toLowerCase();
  if (!trimmed) return "";
  if (trimmed.includes("@")) return trimmed;
  const cleanUser = trimmed.replace(/[^a-z0-9._-]/g, "");
  return cleanUser ? `${cleanUser}@${USERNAME_DOMAIN}` : "";
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  setAuthFeedback("", "");

  if (!firebaseReady || !auth) {
    setAuthFeedback("Cloud sync is not configured in this build.");
    return;
  }

  const rawId = authUsernameInput.value.trim();
  const password = authPasswordInput.value;
  const optionalEmail = authEmailInput.value.trim().toLowerCase();

  if (!rawId || !password) {
    setAuthFeedback("Please fill in your username/email and password.");
    return;
  }

  authSubmitBtn.disabled = true;

  try {
    if (authMode === "signup") {
      const loginEmail = resolveLoginEmail(rawId);
      if (!loginEmail) {
        setAuthFeedback("Please enter a valid username.");
        return;
      }
      const cred = await createUserWithEmailAndPassword(auth, loginEmail, password);
      if (db && cred.user) {
        await setDoc(
          doc(db, "users", cred.user.uid),
          {
            username: rawId,
            recoveryEmail: optionalEmail || "",
            entries,
            updatedAt: Date.now()
          },
          { merge: true }
        );
      }
      setAuthFeedback("", "Account created and synced!");
      setTimeout(() => closeAuthModal(), 600);
    } else {
      const loginEmail = resolveLoginEmail(rawId);
      await signInWithEmailAndPassword(auth, loginEmail, password);
      setAuthFeedback("", "Signed in!");
      setTimeout(() => closeAuthModal(), 500);
    }
  } catch (err) {
    setAuthFeedback(err?.message || "Authentication failed.");
  } finally {
    authSubmitBtn.disabled = false;
  }
}

async function handleForgotPassword() {
  setAuthFeedback("", "");
  if (!firebaseReady || !auth) {
    setAuthFeedback("Cloud sync is not configured.");
    return;
  }

  const candidate = (authEmailInput.value.trim() || authUsernameInput.value.trim()).toLowerCase();
  if (!candidate.includes("@")) {
    setAuthFeedback("Enter the email address linked to your account first.");
    return;
  }

  try {
    await sendPasswordResetEmail(auth, candidate);
    setAuthFeedback("", `Password reset email sent to ${candidate}.`);
  } catch (err) {
    setAuthFeedback(err?.message || "Could not send reset email.");
  }
}

// ============================================================================
// EVENT LISTENERS & INITIALIZATION
// ============================================================================
categoryTabs.forEach((btn) => {
  btn.addEventListener("click", () => {
    const nextCat = btn.dataset.category;
    if (!nextCat || nextCat === activeCategory) return;
    selectedPoster.value = "";
    selectedExternalId.value = "";
    setActiveCategory(nextCat, { preserveValues: false, clearSuggestions: true });
  });
});

titleInput.addEventListener("input", () => {
  selectedPoster.value = "";
  triggerSearch();
});

titleInput.addEventListener("focus", () => {
  if (titleInput.value.trim().length >= 2 && currentSuggestions.length) {
    suggestionsList.classList.remove("hidden");
  }
});

document.addEventListener("pointerdown", (e) => {
  if (!suggestionsList.classList.contains("hidden")) {
    const insideFormSearch =
      titleInput.contains(e.target) || suggestionsList.contains(e.target);
    if (!insideFormSearch) {
      suggestionsList.classList.add("hidden");
    }
  }
});

mediaForm.addEventListener("submit", handleFormSubmit);

cancelEditBtn.addEventListener("click", () => {
  resetForm();
  showToast("Edit cancelled.");
});

filterCategory.addEventListener("change", () => {
  syncFilterStatusOptions();
  renderList();
});

filterStatus.addEventListener("change", renderList);
searchFilterInput.addEventListener("input", renderList);

searchFilterInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.keyCode === 13) {
    e.preventDefault();
    searchFilterInput.blur();
  }
});

exportBtn.addEventListener("click", exportEntriesJson);
importBtn.addEventListener("click", () => importFileInput.click());
importFileInput.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (file) handleImportFile(file);
});

openAuthBtn.addEventListener("click", openAuthModal);
closeAuthBtn.addEventListener("click", closeAuthModal);
authModal.addEventListener("click", (e) => {
  if (e.target === authModal) closeAuthModal();
});

tabSignIn.addEventListener("click", () => setAuthMode("signin"));
tabCreateAccount.addEventListener("click", () => setAuthMode("signup"));
authForm.addEventListener("submit", handleAuthSubmit);
forgotPasswordBtn.addEventListener("click", handleForgotPassword);

signOutBtn.addEventListener("click", async () => {
  if (firebaseReady && auth) {
    await signOut(auth);
  }
  closeAuthModal();
  showToast("Signed out.");
});

dialogCloseBtn.addEventListener("click", () => closeDialog(null));
dialogModal.addEventListener("click", (e) => {
  if (e.target === dialogModal) closeDialog(null);
});

if (firebaseReady && auth) {
  onAuthStateChanged(auth, async (user) => {
    currentUser = user || null;
    updateSyncBadge(currentUser ? "synced" : "guest");
    if (currentUser) {
      await loadCloudEntriesOnSignIn(currentUser);
    }
  });
}

// Initial boot
entries = loadLocalEntries();
applyCategoryFormLayout(false);
syncFilterStatusOptions();
updateSyncBadge("guest");
renderList();