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
const INTERNAL_EMAIL_DOMAIN = "mediatracker.local";

const VIDEO_STATUSES = ["Watching", "Plan to Watch", "Completed", "On Hold", "Dropped"];
const READING_STATUSES = ["Reading", "Plan to Read", "Completed", "On Hold", "Dropped"];

let entries = [];
let activeCategory = "Anime";
let currentUser = null;
let currentUsername = "";
let isCreateAccountMode = false;
let lockedScrollY = 0;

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
// 4. MODAL SCROLL LOCK & DARK DIALOG HELPERS
// ==========================================
function lockBodyScroll() {
  if (document.body.classList.contains("modal-open")) return;
  lockedScrollY = window.scrollY || 0;
  document.body.style.top = `-${lockedScrollY}px`;
  document.body.classList.add("modal-open");
}

function unlockBodyScroll() {
  if (!document.body.classList.contains("modal-open")) return;
  document.body.classList.remove("modal-open");
  document.body.style.top = "";
  window.scrollTo(0, lockedScrollY);
}

// Fix iOS Safari keyboard dismiss viewport offset inside modals
document.querySelectorAll(".modal-backdrop input").forEach((inp) => {
  inp.addEventListener("blur", () => {
    setTimeout(() => {
      if (document.body.classList.contains("modal-open")) {
        window.scrollTo(0, 0);
      }
    }, 60);
  });
});

let toastTimeout = null;
function showToast(msg) {
  toastBanner.textContent = msg;
  toastBanner.classList.remove("hidden");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toastBanner.classList.add("hidden"), 3000);
}

function showDarkDialog({ title, message, buttons }) {
  return new Promise((resolve) => {
    dialogTitle.textContent = title;
    dialogMessage.textContent = message;
    dialogButtons.innerHTML = "";

    const cleanup = (val) => {
      dialogModal.classList.add("hidden");
      if (authModal.classList.contains("hidden")) {
        unlockBodyScroll();
      }
      resolve(val);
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
    lockBodyScroll();
    dialogModal.classList.remove("hidden");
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

  // Category-specific inputs:
  // Anime: Episode + Timestamp (NO Season)
  // Series / K-Drama: Season + Episode + Timestamp
  // Movie: Timestamp only
  // Comic: Chapter only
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

// ==========================================
// 6. STORAGE & CLOUD SYNC (LOCAL + FIRESTORE)
// ==========================================
function loadLocalEntries() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalEntries(list) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));
  } catch (err) {
    console.warn("Local storage save error:", err);
  }
}

async function persistEntries() {
  if (currentUser && firebaseReady && db) {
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
      showToast("Cloud sync failed—saved locally");
      saveLocalEntries(entries);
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
    .replace(/\b(part|pt|season|s|vol|volume|chapter|ch|movie|film|arc)\s*\d+\b/g, "")
    .replace(/\b(ii|iii|iv|v|2nd|3rd|4th|final)\b/g, "")
    .replace(/\s+\d+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  return base || normalizeTitle(str);
}

function findMatchingEntry(candidate, excludeId = "") {
  const normNew = normalizeTitle(candidate.title);
  const baseNew = extractFranchiseBase(candidate.title);

  for (const item of entries) {
    if (excludeId && item.id === excludeId) continue;
    if (item.category !== candidate.category) continue;

    // 1. Exact externalId match
    if (candidate.externalId && item.externalId && candidate.externalId === item.externalId) {
      return { match: item, reason: "exact" };
    }

    const normExisting = normalizeTitle(item.title);
    if (normExisting === normNew) {
      return { match: item, reason: "exact" };
    }

    // 2. Franchise / sequel overlap (e.g., "Dune" vs "Dune part 1")
    const baseExisting = extractFranchiseBase(item.title);
    if (baseNew.length >= 3 && baseExisting.length >= 3) {
      if (
        baseNew === baseExisting ||
        normNew.startsWith(baseExisting + " ") ||
        normExisting.startsWith(baseNew + " ")
      ) {
        return { match: item, reason: "franchise" };
      }
    }
  }
  return null;
}

// ==========================================
// 8. RELIABLE MOBILE AUTOCOMPLETE APIS
// ==========================================
function hideSuggestions() {
  suggestionsList.classList.add("hidden");
  suggestionsList.innerHTML = "";
}

function renderSuggestions(items) {
  if (!items.length) {
    suggestionsList.innerHTML = `<div class="suggestion-status">No matches found</div>`;
    suggestionsList.classList.remove("hidden");
    return;
  }

  suggestionsList.innerHTML = "";
  items.forEach((item) => {
    const row = document.createElement("div");
    row.className = "suggestion-item";
    row.setAttribute("role", "option");

    const img = document.createElement("img");
    img.className = "suggestion-thumb";
    img.alt = "";
    img.src = item.poster || "";
    img.onerror = () => {
      img.style.visibility = "hidden";
    };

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
    row.appendChild(img);
    row.appendChild(info);

    const selectHandler = (e) => {
      e.preventDefault();
      titleInput.value = item.title;
      selectedPoster.value = item.poster || "";
      selectedExternalId.value = item.externalId || "";
      hideSuggestions();
    };

    row.addEventListener("pointerdown", selectHandler);
    suggestionsList.appendChild(row);
  });

  suggestionsList.classList.remove("hidden");
}

// Anime: Jikan -> Kitsu -> AniList fallback
async function fetchAnimeSuggestions(query, signal) {
  try {
    const res = await fetch(
      `https://api.jikan.moe/v4/anime?q=${encodeURIComponent(query)}&limit=7&sfw=true`,
      { signal }
    );
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.data) && json.data.length) {
        return json.data.map((a) => ({
          title: a.title_english || a.title,
          poster: a.images?.jpg?.image_url || a.images?.webp?.image_url || "",
          externalId: `mal_${a.mal_id}`,
          meta: [a.type, a.year, a.episodes ? `${a.episodes} eps` : ""].filter(Boolean).join(" • ")
        }));
      }
    }
  } catch (e) {
    if (e.name === "AbortError") throw e;
  }

  try {
    const res = await fetch(
      `https://kitsu.io/api/edge/anime?filter[text]=${encodeURIComponent(query)}&page[limit]=7`,
      {
        signal,
        headers: { Accept: "application/vnd.api+json" }
      }
    );
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.data) && json.data.length) {
        return json.data.map((a) => {
          const attr = a.attributes || {};
          return {
            title: attr.titles?.en || attr.canonicalTitle || query,
            poster: attr.posterImage?.small || attr.posterImage?.tiny || "",
            externalId: `kitsu_${a.id}`,
            meta: [attr.subtype, attr.episodeCount ? `${attr.episodeCount} eps` : ""]
              .filter(Boolean)
              .join(" • ")
          };
        });
      }
    }
  } catch (e) {
    if (e.name === "AbortError") throw e;
  }

  const gql = `query ($search: String) {
    Page(perPage: 7) {
      media(search: $search, type: ANIME) {
        id
        title { english romaji }
        seasonYear
        episodes
        coverImage { medium }
      }
    }
  }`;
  const res = await fetch("https://graphql.anilist.co", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query: gql, variables: { search: query } })
  });
  if (!res.ok) return [];
  const json = await res.json();
  const list = json?.data?.Page?.media || [];
  return list.map((m) => ({
    title: m.title?.english || m.title?.romaji || query,
    poster: m.coverImage?.medium || "",
    externalId: `anilist_${m.id}`,
    meta: [m.seasonYear, m.episodes ? `${m.episodes} eps` : ""].filter(Boolean).join(" • ")
  }));
}

// Series & K-Drama: TVMaze (strict Korean filter for K-Drama)
async function fetchShowSuggestions(query, isKDrama, signal) {
  const res = await fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(query)}`, {
    signal
  });
  let raw = res.ok ? await res.json() : [];

  if (isKDrama) {
    let koreanOnly = raw.filter((r) => r.show?.language === "Korean");
    if (!koreanOnly.length) {
      const res2 = await fetch(
        `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(query + " korean")}`,
        { signal }
      );
      const raw2 = res2.ok ? await res2.json() : [];
      koreanOnly = raw2.filter((r) => r.show?.language === "Korean");
    }
    raw = koreanOnly;
  }

  return raw.slice(0, 7).map((r) => {
    const s = r.show;
    const year = s.premiered ? s.premiered.slice(0, 4) : "";
    return {
      title: s.name,
      poster: s.image?.medium || s.image?.original || "",
      externalId: `tvmaze_${s.id}`,
      meta: [s.language, year].filter(Boolean).join(" • ")
    };
  });
}

// Movie: Direct fetch to iTunes Search API (no blocked JSONP <script>) + Wikipedia fallback
async function fetchMovieSuggestions(query, signal) {
  try {
    const res = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=movie&entity=movie&limit=7`,
      { signal }
    );
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.results) && json.results.length) {
        return json.results.map((m) => ({
          title: m.trackName,
          poster: m.artworkUrl100 ? m.artworkUrl100.replace("100x100bb", "300x450bb") : "",
          externalId: `itunes_${m.trackId}`,
          meta: [m.primaryGenreName, m.releaseDate ? m.releaseDate.slice(0, 4) : ""]
            .filter(Boolean)
            .join(" • ")
        }));
      }
    }
  } catch (e) {
    if (e.name === "AbortError") throw e;
  }

  const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=prefixsearch&gpssearch=${encodeURIComponent(
    query + " film"
  )}&gpslimit=6&prop=pageimages&piprop=thumbnail&pithumbsize=200&format=json&origin=*`;
  const wRes = await fetch(wikiUrl, { signal });
  if (!wRes.ok) return [];
  const wJson = await wRes.json();
  const pages = Object.values(wJson?.query?.pages || {});
  return pages.map((p) => ({
    title: p.title.replace(/\s*\([^)]*film[^)]*\)/i, "").trim(),
    poster: p.thumbnail?.source || "",
    externalId: `wiki_${p.pageid}`,
    meta: "Movie"
  }));
}

// Comic (Manga / Manhwa / Comics): AniList MANGA + Jikan Manga fallback
async function fetchComicSuggestions(query, signal) {
  try {
    const gql = `query ($search: String) {
      Page(perPage: 7) {
        media(search: $search, type: MANGA) {
          id
          title { english romaji }
          countryOfOrigin
          chapters
          coverImage { medium }
        }
      }
    }`;
    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query: gql, variables: { search: query } })
    });
    if (res.ok) {
      const json = await res.json();
      const list = json?.data?.Page?.media || [];
      if (list.length) {
        const originLabel = { KR: "Manhwa", JP: "Manga", CN: "Manhua" };
        return list.map((m) => ({
          title: m.title?.english || m.title?.romaji || query,
          poster: m.coverImage?.medium || "",
          externalId: `anilist_manga_${m.id}`,
          meta: [
            originLabel[m.countryOfOrigin] || "Comic",
            m.chapters ? `${m.chapters} ch` : ""
          ]
            .filter(Boolean)
            .join(" • ")
        }));
      }
    }
  } catch (e) {
    if (e.name === "AbortError") throw e;
  }

  const res = await fetch(
    `https://api.jikan.moe/v4/manga?q=${encodeURIComponent(query)}&limit=7&sfw=true`,
    { signal }
  );
  if (!res.ok) return [];
  const json = await res.json();
  return (json.data || []).map((m) => ({
    title: m.title_english || m.title,
    poster: m.images?.jpg?.image_url || "",
    externalId: `mal_manga_${m.mal_id}`,
    meta: [m.type, m.chapters ? `${m.chapters} ch` : ""].filter(Boolean).join(" • ")
  }));
}

async function triggerAutocompleteSearch(query) {
  if (activeSearchController) activeSearchController.abort();
  const controller = new AbortController();
  activeSearchController = controller;
  const token = ++latestSearchToken;

  suggestionsList.innerHTML = `<div class="suggestion-status">Searching...</div>`;
  suggestionsList.classList.remove("hidden");

  try {
    let results = [];
    if (activeCategory === "Anime") {
      results = await fetchAnimeSuggestions(query, controller.signal);
    } else if (activeCategory === "Series") {
      results = await fetchShowSuggestions(query, false, controller.signal);
    } else if (activeCategory === "K-Drama") {
      results = await fetchShowSuggestions(query, true, controller.signal);
    } else if (activeCategory === "Movie") {
      results = await fetchMovieSuggestions(query, controller.signal);
    } else if (activeCategory === "Comic") {
      results = await fetchComicSuggestions(query, controller.signal);
    }

    if (token !== latestSearchToken) return;
    renderSuggestions(results);
  } catch (err) {
    if (err.name === "AbortError") return;
    if (token === latestSearchToken) hideSuggestions();
  }
}

titleInput.addEventListener("input", () => {
  selectedPoster.value = "";
  selectedExternalId.value = "";
  const q = titleInput.value.trim();
  clearTimeout(debounceTimer);
  if (q.length < 2) {
    hideSuggestions();
    return;
  }
  debounceTimer = setTimeout(() => triggerAutocompleteSearch(q), 320);
});

document.addEventListener("pointerdown", (e) => {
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

  const entryData = {
    id: isEditing ? editEntryId.value : `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    category: activeCategory,
    title,
    status: normalizeStatusForCategory(statusSelect.value, activeCategory),
    season:
      activeCategory === "Series" || activeCategory === "K-Drama"
        ? Math.max(1, parseInt(seasonInput.value, 10) || 1)
        : 1,
    episode:
      activeCategory === "Movie" ? 0 : Math.max(0, parseInt(episodeInput.value, 10) || 0),
    timestamp: activeCategory === "Comic" ? "" : timestampInput.value.trim() || "00:00:00",
    notes: notesInput.value.trim(),
    poster: selectedPoster.value || existingItem?.poster || "",
    externalId: selectedExternalId.value || existingItem?.externalId || "",
    updatedAt: Date.now()
  };

  // Duplicate / Franchise Check
  const dup = findMatchingEntry(entryData, editEntryId.value);
  if (dup) {
    const promptMsg =
      dup.reason === "exact"
        ? `"${dup.match.title}" is already in your ${dup.match.category} list. Do you want to update that existing entry or add a separate one?`
        : `Related title "${dup.match.title}" is already in your ${dup.match.category} list. Update that entry instead, or add "${entryData.title}" separately?`;

    const choice = await showDarkDialog({
      title: dup.reason === "exact" ? "Duplicate Title Found" : "Related Franchise Title Found",
      message: promptMsg,
      buttons: [
        { label: "Cancel", value: "cancel", variant: "btn-secondary" },
        { label: "Add Separately", value: "separate", variant: "btn-secondary" },
        { label: "Update Existing", value: "update", variant: "btn-primary" }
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

function startEditing(item) {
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
// 10. RENDER LIST
// ==========================================
function formatProgressLine(item) {
  if (item.category === "Anime") {
    return `Ep ${item.episode || 1} • ⏱ ${item.timestamp || "00:00:00"}`;
  }
  if (item.category === "Series" || item.category === "K-Drama") {
    return `S${item.season || 1} • Ep ${item.episode || 1} • ⏱ ${item.timestamp || "00:00:00"}`;
  }
  if (item.category === "Movie") {
    return `⏱ ${item.timestamp || "00:00:00"}`;
  }
  if (item.category === "Comic") {
    return `Chapter ${item.episode || 1}`;
  }
  return "";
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
  mediaList.innerHTML = "";

  if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "No entries match your filter. Add a title above to start tracking!";
    mediaList.appendChild(empty);
    return;
  }

  filtered.forEach((item) => {
    const card = document.createElement("article");
    card.className = "media-card";

    // Poster
    const posterBox = document.createElement("div");
    posterBox.className = "poster-box";
    if (item.poster) {
      const img = document.createElement("img");
      img.src = item.poster;
      img.alt = `${item.title} cover`;
      img.loading = "lazy";
      img.onerror = () => {
        posterBox.innerHTML = "No Cover";
      };
      posterBox.appendChild(img);
    } else {
      posterBox.textContent = "No Cover";
    }

    // Body
    const body = document.createElement("div");
    body.className = "card-body";

    const titleEl = document.createElement("h3");
    titleEl.className = "card-title";
    titleEl.textContent = item.title;

    const badges = document.createElement("div");
    badges.className = "badges-row";

    const catBadge = document.createElement("span");
    catBadge.className = "badge";
    catBadge.textContent = item.category;

    const statBadge = document.createElement("span");
    statBadge.className = "badge badge-status";
    statBadge.textContent = normalizeStatusForCategory(item.status, item.category);

    badges.appendChild(catBadge);
    badges.appendChild(statBadge);

    const progress = document.createElement("div");
    progress.className = "progress-line";
    progress.textContent = formatProgressLine(item);

    body.appendChild(titleEl);
    body.appendChild(badges);
    body.appendChild(progress);

    if (item.notes) {
      const notesEl = document.createElement("div");
      notesEl.className = "notes-line";
      notesEl.textContent = item.notes;
      body.appendChild(notesEl);
    }

    // Actions
    const actions = document.createElement("div");
    actions.className = "card-actions";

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

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn btn-secondary";
    editBtn.textContent = "Edit";
    editBtn.onclick = () => startEditing(item);

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-danger";
    delBtn.textContent = "Delete";
    delBtn.onclick = () => deleteEntry(item);

    actions.appendChild(editBtn);
    actions.appendChild(delBtn);
    body.appendChild(actions);

    card.appendChild(posterBox);
    card.appendChild(body);
    mediaList.appendChild(card);
  });
}

filterCategory.addEventListener("change", renderList);
filterStatus.addEventListener("change", renderList);
searchFilterInput.addEventListener("input", renderList);

// ==========================================
// 11. EXPORT & SMART MERGE JSON IMPORT
// ==========================================
exportBtn.addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(entries, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `media-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast("Exported JSON backup");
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
    let conflictPolicy = null; // "keep" | "overwrite" | "separate"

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
        timestamp: rawItem.timestamp || "00:00:00",
        notes: rawItem.notes || "",
        poster: rawItem.poster || "",
        externalId: rawItem.externalId || "",
        updatedAt: rawItem.updatedAt || Date.now()
      };

      const existingIdx = entries.findIndex(
        (x) => x.category === cleanItem.category && normalizeTitle(x.title) === normalizeTitle(cleanItem.title)
      );

      if (existingIdx === -1) {
        entries.push(cleanItem);
        addedCount++;
      } else {
        const existing = entries[existingIdx];
        const differs =
          existing.episode !== cleanItem.episode ||
          existing.season !== cleanItem.season ||
          existing.status !== cleanItem.status;

        if (!differs) continue;

        if (!conflictPolicy) {
          conflictPolicy = await showDarkDialog({
            title: "Import Progress Conflict",
            message: `"${cleanItem.title}" already exists with different progress (Current: Ep ${existing.episode}, ${existing.status} vs. JSON: Ep ${cleanItem.episode}, ${cleanItem.status}). How should conflicts be handled?`,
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
  lockBodyScroll();
  authModal.classList.remove("hidden");
});

closeAuthBtn.addEventListener("click", () => {
  authModal.classList.add("hidden");
  unlockBodyScroll();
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

      const cred = await createUserWithEmailAndPassword(auth, authEmailToUse, password);

      await setDoc(usernameDocRef, {
        uid: cred.user.uid,
        email: authEmailToUse,
        hasRealEmail
      });

      const localGuestItems = loadLocalEntries();
      await setDoc(doc(db, "users", cred.user.uid), {
        username: cleanUser,
        hasRealEmail,
        entries: localGuestItems,
        updatedAt: Date.now()
      });

      if (localGuestItems.length) {
        localStorage.removeItem(LOCAL_STORAGE_KEY);
      }

      authModal.classList.add("hidden");
      unlockBodyScroll();
      showToast(
        localGuestItems.length
          ? `Account created! Synced ${localGuestItems.length} local titles.`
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
      unlockBodyScroll();
      showToast("Signed in & synced!");
    }
  } catch (err) {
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
  await signOut(auth);
  authModal.classList.add("hidden");
  unlockBodyScroll();
  showToast("Signed out — switched to Guest Mode");
});

if (firebaseReady && auth && db) {
  onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    if (user) {
      syncStatusBadge.textContent = "Cloud Synced";
      syncStatusBadge.className = "sync-badge synced";
      openAuthBtn.textContent = "Account";

      const userRef = doc(db, "users", user.uid);
      const snap = await getDoc(userRef);
      const data = snap.exists() ? snap.data() : {};
      currentUsername = data.username || user.email.split("@")[0];

      const cloudList = Array.isArray(data.entries) ? data.entries : [];
      const guestList = loadLocalEntries();

      if (guestList.length) {
        const existingKeys = new Set(
          cloudList.map((x) => `${x.category}::${normalizeTitle(x.title)}`)
        );
        const newFromGuest = guestList.filter(
          (g) => !existingKeys.has(`${g.category}::${normalizeTitle(g.title)}`)
        );
        entries = [...newFromGuest, ...cloudList];
        localStorage.removeItem(LOCAL_STORAGE_KEY);
        await setDoc(userRef, { username: currentUsername, entries, updatedAt: Date.now() }, { merge: true });
      } else {
        entries = cloudList;
      }

      signedOutView.classList.add("hidden");
      signedInView.classList.remove("hidden");
      accountDisplayName.textContent = currentUsername;
      accountDisplayEmail.textContent = user.email.endsWith(`@${INTERNAL_EMAIL_DOMAIN}`)
        ? "Username-only account (no email linked)"
        : user.email;
    } else {
      currentUsername = "";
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
setAuthMode(false);

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}