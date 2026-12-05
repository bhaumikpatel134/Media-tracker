import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  deleteDoc,
  getDoc,
  onSnapshot,
  writeBatch
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// Firebase configuration (mediatracker-app)
const firebaseConfig = {
  apiKey: "AIzaSyB0WyRyW0uMRq0twQ4iYcA70DFqqHD7oSM",
  authDomain: "mediatracker-app.firebaseapp.com",
  projectId: "mediatracker-app",
  storageBucket: "mediatracker-app.firebasestorage.app",
  messagingSenderId: "940017312503",
  appId: "1:940017312503:web:d5e1245680540ec03569f2"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// App State
const LOCAL_STORAGE_KEY = "personal_media_tracker_v2";
const FALLBACK_POSTER =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='180'%3E%3Crect width='100%25' height='100%25' fill='%23222634'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%2394a3b8' font-family='sans-serif' font-size='14'%3ENo Cover%3C/text%3E%3C/svg%3E";

let currentCategory = "Anime";
let mediaItems = [];
let currentUser = null;
let unsubscribeFirestore = null;
let searchDebounceTimer = null;
let searchAbortController = null;
let authMode = "login";
let deferredInstallPrompt = null;

// DOM Elements
const syncStatus = document.getElementById("syncStatus");
const authOpenBtn = document.getElementById("authOpenBtn");
const userMenu = document.getElementById("userMenu");
const userLabel = document.getElementById("userLabel");
const logoutBtn = document.getElementById("logoutBtn");
const installBtn = document.getElementById("installBtn");

const catTabs = document.querySelectorAll(".cat-tab");
const mediaForm = document.getElementById("mediaForm");
const editIdInput = document.getElementById("editId");
const posterUrlInput = document.getElementById("posterUrl");
const externalIdInput = document.getElementById("externalId");
const titleInput = document.getElementById("titleInput");
const suggestionsList = document.getElementById("suggestionsList");

const statusSelect = document.getElementById("statusSelect");
const seasonField = document.getElementById("seasonField");
const seasonLabel = document.getElementById("seasonLabel");
const seasonInput = document.getElementById("seasonInput");
const episodeField = document.getElementById("episodeField");
const episodeLabel = document.getElementById("episodeLabel");
const episodeInput = document.getElementById("episodeInput");
const timestampField = document.getElementById("timestampField");
const timestampLabel = document.getElementById("timestampLabel");
const timestampInput = document.getElementById("timestampInput");
const notesInput = document.getElementById("notesInput");
const submitBtn = document.getElementById("submitBtn");
const cancelEditBtn = document.getElementById("cancelEditBtn");

const filterCategory = document.getElementById("filterCategory");
const filterStatus = document.getElementById("filterStatus");
const listSearchInput = document.getElementById("listSearchInput");
const exportBtn = document.getElementById("exportBtn");
const importInput = document.getElementById("importInput");
const statsBar = document.getElementById("statsBar");
const mediaList = document.getElementById("mediaList");

const authModal = document.getElementById("authModal");
const authCloseBtn = document.getElementById("authCloseBtn");
const tabLogin = document.getElementById("tabLogin");
const tabSignup = document.getElementById("tabSignup");
const authForm = document.getElementById("authForm");
const authIdentifierLabel = document.getElementById("authIdentifierLabel");
const authIdentifier = document.getElementById("authIdentifier");
const signupEmailField = document.getElementById("signupEmailField");
const signupEmail = document.getElementById("signupEmail");
const authPassword = document.getElementById("authPassword");
const authError = document.getElementById("authError");
const authSubmitBtn = document.getElementById("authSubmitBtn");
const toastEl = document.getElementById("toast");

// Utility Helpers
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove("hidden");
  clearTimeout(toastEl._timer);
  toastEl._timer = setTimeout(() => toastEl.classList.add("hidden"), 2600);
}

function normalizeTitle(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getLocalItems() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalItems(items) {
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(items));
}

// Category-aware form layout
function updateFormForCategory(cat) {
  currentCategory = cat;
  catTabs.forEach((btn) => btn.classList.toggle("active", btn.dataset.cat === cat));

  if (cat === "Movie") {
    seasonField.classList.add("hidden");
    episodeField.classList.add("hidden");
    timestampField.classList.remove("hidden");
    timestampLabel.textContent = "Timestamp (HH:MM:SS)";
    timestampInput.placeholder = "00:42:15";
    titleInput.placeholder = "Search Movie title...";
  } else if (cat === "Comic") {
    seasonField.classList.remove("hidden");
    seasonLabel.textContent = "Volume (opt.)";
    episodeField.classList.remove("hidden");
    episodeLabel.textContent = "Chapter";
    timestampField.classList.remove("hidden");
    timestampLabel.textContent = "Page / Note";
    timestampInput.placeholder = "Page 14";
    titleInput.placeholder = "Search Manga, Manhwa, Manhua, or Comic...";
  } else {
    seasonField.classList.remove("hidden");
    seasonLabel.textContent = "Season";
    episodeField.classList.remove("hidden");
    episodeLabel.textContent = "Episode";
    timestampField.classList.remove("hidden");
    timestampLabel.textContent = "Timestamp (HH:MM:SS)";
    timestampInput.placeholder = "00:14:32";
    titleInput.placeholder = `Search ${cat} title...`;
  }
}

catTabs.forEach((btn) => {
  btn.addEventListener("click", () => {
    updateFormForCategory(btn.dataset.cat);
    suggestionsList.classList.add("hidden");
    if (titleInput.value.trim().length >= 2) {
      triggerAutocomplete(titleInput.value.trim());
    }
  });
});

// Autocomplete APIs (Jikan + Kitsu, TVMaze, iTunes JSONP, AniList + Open Library)
async function fetchAnimeSuggestions(query, signal) {
  try {
    const res = await fetch(
      `https://api.jikan.moe/v4/anime?q=${encodeURIComponent(query)}&limit=6&sfw=true`,
      { signal }
    );
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.data) && json.data.length) {
        return json.data.map((item) => ({
          id: `mal_${item.mal_id}`,
          title: item.title_english || item.title,
          subtitle: `${item.type || "Anime"} • ${item.year || "?"} • ${item.episodes || "?"} eps`,
          poster: item.images?.jpg?.image_url || ""
        }));
      }
    }
  } catch (e) {
    if (e.name === "AbortError") throw e;
  }

  // Fallback: Kitsu Anime API
  const kitsuRes = await fetch(
    `https://kitsu.io/api/edge/anime?filter[text]=${encodeURIComponent(query)}&page[limit]=6`,
    { signal }
  );
  const kitsuJson = await kitsuRes.json();
  return (kitsuJson.data || []).map((item) => ({
    id: `kitsu_${item.id}`,
    title: item.attributes?.canonicalTitle || "",
    subtitle: `Anime • ${item.attributes?.startDate?.slice(0, 4) || "?"}`,
    poster: item.attributes?.posterImage?.small || ""
  }));
}

async function fetchSeriesSuggestions(query, category, signal) {
  const res = await fetch(
    `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(query)}`,
    { signal }
  );
  const data = await res.json();
  let shows = (data || []).map((entry) => entry.show);
  if (category === "K-Drama") {
    const korean = shows.filter((s) => s.language === "Korean");
    if (korean.length) shows = korean;
  }
  return shows.slice(0, 6).map((s) => ({
    id: `tvmaze_${s.id}`,
    title: s.name,
    subtitle: `${s.language || "Series"} • ${(s.premiered || "").slice(0, 4) || "?"}`,
    poster: s.image?.medium || ""
  }));
}

function fetchMoviesJSONP(query, signal) {
  return new Promise((resolve, reject) => {
    const cbName = `itunes_cb_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const script = document.createElement("script");
    let finished = false;

    const cleanup = () => {
      if (finished) return;
      finished = true;
      delete window[cbName];
      script.remove();
    };

    if (signal) {
      signal.addEventListener("abort", () => {
        cleanup();
        reject(new DOMException("Aborted", "AbortError"));
      });
    }

    window[cbName] = (data) => {
      cleanup();
      const results = (data?.results || []).slice(0, 6).map((m) => ({
        id: `itunes_${m.trackId}`,
        title: m.trackName,
        subtitle: `Movie • ${(m.releaseDate || "").slice(0, 4) || "?"}`,
        poster: (m.artworkUrl100 || "").replace("100x100bb", "300x300bb")
      }));
      resolve(results);
    };

    script.onerror = () => {
      cleanup();
      resolve([]);
    };

    script.src = `https://itunes.apple.com/search?term=${encodeURIComponent(
      query
    )}&media=movie&limit=6&callback=${cbName}`;
    document.body.appendChild(script);
  });
}

async function fetchComicSuggestions(query, signal) {
  // Primary: AniList GraphQL (Manga, Manhwa, Manhua)
  try {
    const gql = `
      query ($search: String) {
        Page(perPage: 6) {
          media(search: $search, type: MANGA, isAdult: false) {
            id
            countryOfOrigin
            chapters
            startDate { year }
            title { romaji english }
            coverImage { medium }
          }
        }
      }
    `;
    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: gql, variables: { search: query } }),
      signal
    });
    if (res.ok) {
      const json = await res.json();
      const list = json?.data?.Page?.media || [];
      if (list.length) {
        const originMap = { JP: "Manga", KR: "Manhwa", CN: "Manhua", TW: "Manhua" };
        return list.map((m) => ({
          id: `anilist_${m.id}`,
          title: m.title?.english || m.title?.romaji,
          subtitle: `${originMap[m.countryOfOrigin] || "Comic"} • ${m.startDate?.year || "?"} • ${
            m.chapters ? `${m.chapters} ch` : "Ongoing"
          }`,
          poster: m.coverImage?.medium || ""
        }));
      }
    }
  } catch (e) {
    if (e.name === "AbortError") throw e;
  }

  // Fallback: Open Library (Western Comics & Graphic Novels)
  const olRes = await fetch(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=6`,
    { signal }
  );
  const olJson = await olRes.json();
  return (olJson.docs || []).map((docItem) => ({
    id: `ol_${docItem.key}`,
    title: docItem.title,
    subtitle: `Comic / Book • ${docItem.first_publish_year || "?"}`,
    poster: docItem.cover_i
      ? `https://covers.openlibrary.org/b/id/${docItem.cover_i}-M.jpg`
      : ""
  }));
}

async function triggerAutocomplete(query) {
  if (searchAbortController) searchAbortController.abort();
  searchAbortController = new AbortController();
  const { signal } = searchAbortController;

  try {
    let results = [];
    if (currentCategory === "Anime") {
      results = await fetchAnimeSuggestions(query, signal);
    } else if (currentCategory === "Series" || currentCategory === "K-Drama") {
      results = await fetchSeriesSuggestions(query, currentCategory, signal);
    } else if (currentCategory === "Movie") {
      results = await fetchMoviesJSONP(query, signal);
    } else if (currentCategory === "Comic") {
      results = await fetchComicSuggestions(query, signal);
    }

    renderSuggestions(results);
  } catch (err) {
    if (err.name !== "AbortError") {
      suggestionsList.classList.add("hidden");
    }
  }
}

function renderSuggestions(items) {
  suggestionsList.innerHTML = "";
  if (!items.length) {
    suggestionsList.classList.add("hidden");
    return;
  }

  items.forEach((item) => {
    const li = document.createElement("li");
    li.className = "suggestion-item";
    li.innerHTML = `
      <img src="${item.poster || FALLBACK_POSTER}" alt="" onerror="this.src='${FALLBACK_POSTER}'" />
      <div class="suggestion-meta">
        <div class="suggestion-title">${escapeHtml(item.title)}</div>
        <div class="suggestion-sub">${escapeHtml(item.subtitle)}</div>
      </div>
    `;
    li.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      titleInput.value = item.title;
      posterUrlInput.value = item.poster || "";
      externalIdInput.value = item.id || "";
      suggestionsList.classList.add("hidden");
    });
    suggestionsList.appendChild(li);
  });

  suggestionsList.classList.remove("hidden");
}

titleInput.addEventListener("input", () => {
  clearTimeout(searchDebounceTimer);
  const q = titleInput.value.trim();
  if (q.length < 2) {
    suggestionsList.classList.add("hidden");
    return;
  }
  searchDebounceTimer = setTimeout(() => triggerAutocomplete(q), 320);
});

document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest(".search-wrapper")) {
    suggestionsList.classList.add("hidden");
  }
});

// Franchise-Aware Duplicate Check
function findDuplicateEntry(title, category, ignoreId = "") {
  const norm = normalizeTitle(title);
  return mediaItems.find(
    (item) =>
      item.id !== ignoreId &&
      item.category === category &&
      normalizeTitle(item.title) === norm
  );
}

// CRUD Operations (Cloud + Local Fallback)
async function saveMediaItem(itemData) {
  if (currentUser) {
    const ref = doc(db, "users", currentUser.uid, "media", itemData.id);
    await setDoc(ref, itemData, { merge: true });
  } else {
    const idx = mediaItems.findIndex((i) => i.id === itemData.id);
    if (idx >= 0) {
      mediaItems[idx] = itemData;
    } else {
      mediaItems.unshift(itemData);
    }
    saveLocalItems(mediaItems);
    renderMediaList();
  }
}

async function deleteMediaItem(id) {
  if (currentUser) {
    await deleteDoc(doc(db, "users", currentUser.uid, "media", id));
  } else {
    mediaItems = mediaItems.filter((i) => i.id !== id);
    saveLocalItems(mediaItems);
    renderMediaList();
  }
  showToast("Entry deleted");
}

mediaForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const title = titleInput.value.trim();
  if (!title) return;

  const editId = editIdInput.value;
  const dup = findDuplicateEntry(title, currentCategory, editId);
  if (dup) {
    const proceed = confirm(
      `"${dup.title}" is already in your ${currentCategory} list. Save anyway?`
    );
    if (!proceed) return;
  }

  const now = Date.now();
  const existing = editId ? mediaItems.find((i) => i.id === editId) : null;

  const payload = {
    id: editId || `media_${now}_${Math.random().toString(36).slice(2, 7)}`,
    title,
    category: currentCategory,
    status: statusSelect.value,
    season: currentCategory === "Movie" ? null : Number(seasonInput.value) || 1,
    episode: currentCategory === "Movie" ? null : Number(episodeInput.value) || 0,
    timestamp: timestampInput.value.trim(),
    notes: notesInput.value.trim(),
    poster: posterUrlInput.value || existing?.poster || "",
    externalId: externalIdInput.value || existing?.externalId || "",
    createdAt: existing?.createdAt || now,
    updatedAt: now
  };

  await saveMediaItem(payload);
  resetForm();
  showToast(editId ? "Updated entry" : `Added "${title}"`);
});

function resetForm() {
  editIdInput.value = "";
  posterUrlInput.value = "";
  externalIdInput.value = "";
  titleInput.value = "";
  statusSelect.value = "Watching";
  seasonInput.value = 1;
  episodeInput.value = 1;
  timestampInput.value = "";
  notesInput.value = "";
  submitBtn.textContent = "Add to List";
  cancelEditBtn.classList.add("hidden");
}

cancelEditBtn.addEventListener("click", resetForm);

function startEditItem(item) {
  updateFormForCategory(item.category);
  editIdInput.value = item.id;
  posterUrlInput.value = item.poster || "";
  externalIdInput.value = item.externalId || "";
  titleInput.value = item.title;
  statusSelect.value = item.status;
  if (item.season != null) seasonInput.value = item.season;
  if (item.episode != null) episodeInput.value = item.episode;
  timestampInput.value = item.timestamp || "";
  notesInput.value = item.notes || "";
  submitBtn.textContent = "Save Changes";
  cancelEditBtn.classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function incrementProgress(item, type) {
  const updated = { ...item, updatedAt: Date.now() };
  if (type === "episode") {
    updated.episode = (Number(updated.episode) || 0) + 1;
  } else if (type === "season") {
    updated.season = (Number(updated.season) || 1) + 1;
    updated.episode = 1;
  }
  if (updated.status === "Plan to Watch") {
    updated.status = "Watching";
  }
  await saveMediaItem(updated);
}

// Render Media Cards
function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderMediaList() {
  const catFilter = filterCategory.value;
  const statFilter = filterStatus.value;
  const query = listSearchInput.value.trim().toLowerCase();

  const filtered = mediaItems
    .filter((item) => {
      if (catFilter !== "All" && item.category !== catFilter) return false;
      if (statFilter !== "All" && item.status !== statFilter) return false;
      if (query && !item.title.toLowerCase().includes(query)) return false;
      return true;
    })
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

  statsBar.textContent = `Showing ${filtered.length} of ${mediaItems.length} titles`;
  mediaList.innerHTML = "";

  if (!filtered.length) {
    mediaList.innerHTML = `<div class="card" style="grid-column:1/-1;text-align:center;color:var(--muted);">No entries match your filter. Add a title above to start tracking!</div>`;
    return;
  }

  filtered.forEach((item) => {
    const isComic = item.category === "Comic";
    const isMovie = item.category === "Movie";
    let progressText = "";

    if (isMovie) {
      progressText = item.timestamp ? `⏱ ${escapeHtml(item.timestamp)}` : "Movie";
    } else if (isComic) {
      const vol = item.season ? `Vol ${item.season} • ` : "";
      const page = item.timestamp ? ` (${escapeHtml(item.timestamp)})` : "";
      progressText = `${vol}Ch ${item.episode ?? 0}${page}`;
    } else {
      const ts = item.timestamp ? ` • ⏱ ${escapeHtml(item.timestamp)}` : "";
      progressText = `S${item.season ?? 1} • Ep ${item.episode ?? 0}${ts}`;
    }

    const statusClass = `status-${item.status.replace(/\s+/g, "-")}`;
    const card = document.createElement("article");
    card.className = "media-card";
    card.innerHTML = `
      <img class="media-poster" src="${item.poster || FALLBACK_POSTER}" alt="" onerror="this.src='${FALLBACK_POSTER}'" />
      <div class="media-body">
        <div>
          <div class="media-top">
            <h3 class="media-title">${escapeHtml(item.title)}</h3>
          </div>
          <div class="badge-row">
            <span class="badge">${escapeHtml(item.category)}</span>
            <span class="badge ${statusClass}">${escapeHtml(item.status)}</span>
          </div>
          <div class="progress-line">${progressText}</div>
          ${item.notes ? `<div class="notes-line">${escapeHtml(item.notes)}</div>` : ""}
        </div>
        <div class="card-actions">
          ${
            !isMovie
              ? `<button type="button" class="btn btn-secondary btn-sm act-ep">+1 ${
                  isComic ? "Ch" : "Ep"
                }</button>`
              : ""
          }
          ${
            !isMovie && !isComic
              ? `<button type="button" class="btn btn-secondary btn-sm act-season">+1 S</button>`
              : ""
          }
          <button type="button" class="btn btn-secondary btn-sm act-edit">Edit</button>
          <button type="button" class="btn btn-danger btn-sm act-del">Delete</button>
        </div>
      </div>
    `;

    const epBtn = card.querySelector(".act-ep");
    if (epBtn) epBtn.addEventListener("click", () => incrementProgress(item, "episode"));

    const sBtn = card.querySelector(".act-season");
    if (sBtn) sBtn.addEventListener("click", () => incrementProgress(item, "season"));

    card.querySelector(".act-edit").addEventListener("click", () => startEditItem(item));
    card.querySelector(".act-del").addEventListener("click", () => {
      if (confirm(`Delete "${item.title}"?`)) deleteMediaItem(item.id);
    });

    mediaList.appendChild(card);
  });
}

[filterCategory, filterStatus].forEach((el) => el.addEventListener("change", renderMediaList));
listSearchInput.addEventListener("input", renderMediaList);

// JSON Export & Import
exportBtn.addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(mediaItems, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `media-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

importInput.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const imported = JSON.parse(text);
    if (!Array.isArray(imported)) throw new Error("Invalid JSON array");

    if (currentUser) {
      const batch = writeBatch(db);
      imported.forEach((item) => {
        const id = item.id || `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const ref = doc(db, "users", currentUser.uid, "media", id);
        batch.set(ref, { ...item, id, updatedAt: item.updatedAt || Date.now() }, { merge: true });
      });
      await batch.commit();
    } else {
      const map = new Map(mediaItems.map((i) => [i.id, i]));
      imported.forEach((item) => {
        const id = item.id || `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        map.set(id, { ...item, id });
      });
      mediaItems = Array.from(map.values());
      saveLocalItems(mediaItems);
      renderMediaList();
    }
    showToast(`Imported ${imported.length} items`);
  } catch (err) {
    alert("Failed to import JSON: " + err.message);
  } finally {
    importInput.value = "";
  }
});

// Username + Email Auth & Firestore Sync
function setAuthModalMode(mode) {
  authMode = mode;
  authError.classList.add("hidden");
  tabLogin.classList.toggle("active", mode === "login");
  tabSignup.classList.toggle("active", mode === "signup");

  if (mode === "signup") {
    authIdentifierLabel.textContent = "Choose Username";
    authIdentifier.placeholder = "e.g. bhaumik (letters/numbers)";
    signupEmailField.classList.remove("hidden");
    signupEmail.required = true;
    authSubmitBtn.textContent = "Create Account";
  } else {
    authIdentifierLabel.textContent = "Username or Email";
    authIdentifier.placeholder = "e.g. bhaumik or you@email.com";
    signupEmailField.classList.add("hidden");
    signupEmail.required = false;
    authSubmitBtn.textContent = "Sign In";
  }
}

authOpenBtn.addEventListener("click", () => {
  setAuthModalMode("login");
  authModal.classList.remove("hidden");
});
authCloseBtn.addEventListener("click", () => authModal.classList.add("hidden"));
tabLogin.addEventListener("click", () => setAuthModalMode("login"));
tabSignup.addEventListener("click", () => setAuthModalMode("signup"));

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authError.classList.add("hidden");
  const identifier = authIdentifier.value.trim();
  const password = authPassword.value;

  try {
    if (authMode === "signup") {
      const usernameKey = identifier.toLowerCase().replace(/[^a-z0-9_]/g, "");
      if (usernameKey.length < 3) {
        throw new Error("Username must be at least 3 letters or numbers.");
      }
      const email = signupEmail.value.trim();
      const usernameDocRef = doc(db, "usernames", usernameKey);
      const existingUser = await getDoc(usernameDocRef);
      if (existingUser.exists()) {
        throw new Error("That username is already taken.");
      }

      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: identifier });
      await setDoc(usernameDocRef, { email, uid: cred.user.uid });
      await migrateLocalItemsToCloud(cred.user.uid);
      showToast("Account created & synced!");
    } else {
      let emailToUse = identifier;
      if (!identifier.includes("@")) {
        const usernameKey = identifier.toLowerCase().replace(/[^a-z0-9_]/g, "");
        const snap = await getDoc(doc(db, "usernames", usernameKey));
        if (!snap.exists()) {
          throw new Error("Username not found. Try signing in with your email.");
        }
        emailToUse = snap.data().email;
      }
      const cred = await signInWithEmailAndPassword(auth, emailToUse, password);
      await migrateLocalItemsToCloud(cred.user.uid);
      showToast("Signed in & synced!");
    }

    authForm.reset();
    authModal.classList.add("hidden");
  } catch (err) {
    authError.textContent = err.message.replace("Firebase: ", "");
    authError.classList.remove("hidden");
  }
});

async function migrateLocalItemsToCloud(uid) {
  const local = getLocalItems();
  if (!local.length) return;
  const batch = writeBatch(db);
  local.forEach((item) => {
    const ref = doc(db, "users", uid, "media", item.id);
    batch.set(ref, item, { merge: true });
  });
  await batch.commit();
  localStorage.removeItem(LOCAL_STORAGE_KEY);
}

logoutBtn.addEventListener("click", async () => {
  await signOut(auth);
  showToast("Signed out (Guest Mode)");
});

onAuthStateChanged(auth, (user) => {
  if (unsubscribeFirestore) {
    unsubscribeFirestore();
    unsubscribeFirestore = null;
  }

  currentUser = user;
  if (user) {
    syncStatus.textContent = "Cloud Synced";
    syncStatus.className = "sync-badge cloud";
    authOpenBtn.classList.add("hidden");
    userMenu.classList.remove("hidden");
    userLabel.textContent = user.displayName || user.email;

    const mediaCol = collection(db, "users", user.uid, "media");
    unsubscribeFirestore = onSnapshot(mediaCol, (snapshot) => {
      mediaItems = snapshot.docs.map((d) => d.data());
      renderMediaList();
    });
  } else {
    syncStatus.textContent = "Guest Mode (Local)";
    syncStatus.className = "sync-badge guest";
    authOpenBtn.classList.remove("hidden");
    userMenu.classList.add("hidden");
    mediaItems = getLocalItems();
    renderMediaList();
  }
});

// PWA Service Worker & Install Prompt
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  installBtn.classList.remove("hidden");
});

installBtn.addEventListener("click", async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  installBtn.classList.add("hidden");
});

// Initial Render
updateFormForCategory("Anime");