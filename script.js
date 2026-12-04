const STORAGE_KEY = "personal_media_tracker_v1";

function loadInitialData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

let mediaItems = loadInitialData();
let currentCategoryFilter = "All";
let searchTimeout = null;
let currentFetchController = null;

// DOM Elements
const formCard = document.getElementById("formCard");
const formToggleHeader = document.getElementById("formToggleHeader");
const collapseIndicator = document.getElementById("collapseIndicator");
const form = document.getElementById("mediaForm");
const formTitle = document.getElementById("formTitle");
const editIdInput = document.getElementById("editId");
const posterUrlInput = document.getElementById("posterUrl");
const seasonLabelInput = document.getElementById("seasonLabel");
const titleInput = document.getElementById("title");
const suggestionsBox = document.getElementById("suggestionsBox");
const categorySelect = document.getElementById("category");
const statusSelect = document.getElementById("status");
const seasonInput = document.getElementById("season");
const episodeInput = document.getElementById("episode");
const partInput = document.getElementById("part");
const timestampInput = document.getElementById("timestamp");
const ratingSelect = document.getElementById("rating");
const rewatchInput = document.getElementById("rewatchCount");
const notesInput = document.getElementById("notes");
const cancelEditBtn = document.getElementById("cancelEditBtn");
const mediaList = document.getElementById("mediaList");
const statusFilter = document.getElementById("statusFilter");
const sortSelect = document.getElementById("sortSelect");
const searchInput = document.getElementById("searchInput");
const selectedPosterPreview = document.getElementById("selectedPosterPreview");
const previewImg = document.getElementById("previewImg");
const clearPosterBtn = document.getElementById("clearPosterBtn");
const importInput = document.getElementById("importInput");
const actionModal = document.getElementById("actionModal");
const modalTitle = document.getElementById("modalTitle");
const modalMessage = document.getElementById("modalMessage");
const modalButtons = document.getElementById("modalButtons");

// Stats Elements
const statTotal = document.getElementById("statTotal");
const statWatching = document.getElementById("statWatching");
const statCompleted = document.getElementById("statCompleted");
const statEpisodes = document.getElementById("statEpisodes");

const STATUS_OPTIONS = ["Watching", "Plan to Watch", "On Hold", "Completed", "Dropped"];

// Known franchise spin-offs that don't share the exact starting title word
const FRANCHISE_GROUPS = [
  ["naruto", "boruto"],
  ["dragon ball", "super dragon ball"],
  ["breaking bad", "better call saul"],
  ["game of thrones", "house of the dragon"],
  ["the walking dead", "fear the walking dead"],
  ["avatar the last airbender", "the legend of korra"]
];

// Collapsible Form Controls
function setFormCollapsed(collapsed) {
  if (!formCard) return;
  formCard.classList.toggle("collapsed", collapsed);
  if (formToggleHeader) formToggleHeader.setAttribute("aria-expanded", String(!collapsed));
  if (collapseIndicator) collapseIndicator.textContent = collapsed ? "Show ▼" : "Hide ▲";
}

if (formToggleHeader) {
  formToggleHeader.addEventListener("click", () => {
    setFormCollapsed(!formCard.classList.contains("collapsed"));
  });
  formToggleHeader.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setFormCollapsed(!formCard.classList.contains("collapsed"));
    }
  });
}

// Custom mobile-friendly modal helper
function showChoiceModal(title, message, buttons) {
  return new Promise((resolve) => {
    modalTitle.textContent = title;
    modalMessage.textContent = message;
    modalButtons.innerHTML = "";

    const close = (value) => {
      actionModal.classList.add("hidden");
      resolve(value);
    };

    buttons.forEach(btn => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = btn.className || "btn-secondary";
      el.textContent = btn.label;
      el.addEventListener("click", () => close(btn.value));
      modalButtons.appendChild(el);
    });

    actionModal.classList.remove("hidden");
  });
}

// Helpers
function escapeHTML(str) {
  return String(str).replace(/[&<>"']/g, m => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[m]);
}

function sanitizeImageUrl(url) {
  if (!url || typeof url !== "string") return "";
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : "";
  } catch {
    return "";
  }
}

// Used for Series & K-Drama only
function parseTitleAndSeason(rawTitle) {
  const original = String(rawTitle || "").trim();

  const numberedRegex = /^(.*?)[\s:\-–—]*(?:season\s*(\d+)|s(\d+)|(\d+)(?:st|nd|rd|th)\s*season)$/i;
  const numMatch = original.match(numberedRegex);
  if (numMatch && numMatch[1].trim()) {
    const seasonNum = Number(numMatch[2] || numMatch[3] || numMatch[4]);
    return {
      cleanTitle: numMatch[1].trim(),
      season: seasonNum >= 1 ? seasonNum : null,
      seasonLabel: ""
    };
  }

  const namedRegex = /^(.*?)[\s:\-–—]*((?:the\s+)?(?:final|last)\s+(?:season|arc|chapter)(?:\s*(?:part|cour)\s*\d+)?)$/i;
  const namedMatch = original.match(namedRegex);
  if (namedMatch && namedMatch[1].trim()) {
    const extracted = namedMatch[2].trim();
    const formattedLabel = extracted.charAt(0).toUpperCase() + extracted.slice(1);
    return {
      cleanTitle: namedMatch[1].trim(),
      season: null,
      seasonLabel: formattedLabel
    };
  }

  return { cleanTitle: original, season: null, seasonLabel: "" };
}

// Strips season tags AND trailing sequel numbers/words ("2", "3", "II", "III", "Part 2", "Part Two")
function normalizeForCompare(rawTitle) {
  const { cleanTitle } = parseTitleAndSeason(rawTitle);
  let normalized = cleanTitle
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  normalized = normalized
    .replace(/\s+(?:part|pt|cour|vol|volume|chapter|ch|book)\s*(?:\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|i{1,3}|iv|v|vi{0,3}|ix|x)$/i, "")
    .replace(/\s+(?:ii|iii|iv|v|vi|vii|viii)$/i, "")
    .replace(/\s+(?:[1-9]|1\d|20)$/, "")
    .trim();

  return normalized;
}

function getFranchiseRoots(normalizedTitle) {
  const roots = new Set([normalizedTitle]);
  for (const group of FRANCHISE_GROUPS) {
    if (group.some(term => normalizedTitle === term || normalizedTitle.startsWith(term + " "))) {
      group.forEach(term => roots.add(term));
    }
  }
  return Array.from(roots);
}

function isRelatedTitle(titleA, titleB) {
  if (!titleA || !titleB) return false;
  if (titleA === titleB) return true;

  const checkPrefix = (shorter, longer) =>
    shorter.length >= 4 && longer.startsWith(shorter + " ");

  if (checkPrefix(titleA, titleB) || checkPrefix(titleB, titleA)) return true;

  const rootsA = getFranchiseRoots(titleA);
  const rootsB = getFranchiseRoots(titleB);
  return rootsA.some(rA =>
    rootsB.some(rB => rA === rB || checkPrefix(rA, rB) || checkPrefix(rB, rA))
  );
}

function setSeasonLabelState(label) {
  if (!seasonLabelInput) return;
  const cleanLabel = String(label || "").trim();
  seasonLabelInput.value = cleanLabel;
  if (cleanLabel) {
    seasonInput.value = "";
    seasonInput.placeholder = cleanLabel;
    seasonInput.disabled = true;
  } else {
    seasonInput.disabled = false;
    seasonInput.placeholder = "1";
    if (!seasonInput.value) seasonInput.value = 1;
  }
}

titleInput.addEventListener("change", () => {
  const cat = categorySelect.value;
  if (cat === "Movie" || cat === "Anime") return;
  const parsed = parseTitleAndSeason(titleInput.value);
  if (parsed.seasonLabel) {
    titleInput.value = parsed.cleanTitle;
    setSeasonLabelState(parsed.seasonLabel);
  }
});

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

function toggleCategoryFields() {
  const cat = categorySelect.value;
  const isMovie = cat === "Movie";
  const hasSeason = cat === "Series" || cat === "K-Drama";

  document.querySelectorAll(".season-field").forEach(el => el.classList.toggle("hidden", !hasSeason));
  document.querySelectorAll(".episode-field").forEach(el => el.classList.toggle("hidden", isMovie));
  document.querySelectorAll(".movie-field").forEach(el => el.classList.toggle("hidden", !isMovie));
  suggestionsBox.classList.add("hidden");
}

categorySelect.addEventListener("change", () => {
  toggleCategoryFields();
  if (categorySelect.value === "Anime" || categorySelect.value === "Movie") {
    setSeasonLabelState("");
  }
  if (titleInput.value.trim().length >= 2) {
    fetchSuggestions(titleInput.value.trim());
  }
});

function setPosterPreview(url) {
  const cleanUrl = sanitizeImageUrl(url);
  posterUrlInput.value = cleanUrl;
  if (cleanUrl) {
    previewImg.src = cleanUrl;
    selectedPosterPreview.classList.remove("hidden");
  } else {
    previewImg.removeAttribute("src");
    selectedPosterPreview.classList.add("hidden");
  }
}

clearPosterBtn.addEventListener("click", () => setPosterPreview(""));

// Safari-safe fetch with timeout
async function fetchJSON(url, signal, options = {}, ms = 7000) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("request timed out")), ms);
  });

  try {
    const res = await Promise.race([
      fetch(url, { ...options, signal, mode: "cors", credentials: "omit" }),
      timeoutPromise
    ]);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// 1. Anime Search (AniList -> Kitsu -> Jikan)
async function searchAnime(query, signal) {
  const q = encodeURIComponent(query);

  try {
    const gql = `query($s:String){Page(perPage:6){media(search:$s,type:ANIME,isAdult:false){title{english romaji}seasonYear episodes format coverImage{large medium}}}}`;
    const data = await fetchJSON("https://graphql.anilist.co", signal, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ query: gql, variables: { s: query } })
    });
    const list = data?.data?.Page?.media || [];
    if (list.length > 0) {
      return list.map(item => ({
        title: item.title.english || item.title.romaji,
        year: item.seasonYear || "",
        info: [item.format, item.episodes ? `${item.episodes} eps` : ""].filter(Boolean).join(" • ") || "Anime",
        poster: sanitizeImageUrl(item.coverImage?.large || item.coverImage?.medium)
      }));
    }
  } catch (err) {
    if (signal.aborted) throw err;
  }

  try {
    const data = await fetchJSON(
      `https://kitsu.io/api/edge/anime?filter%5Btext%5D=${q}&page%5Blimit%5D=6`,
      signal
    );
    const list = data?.data || [];
    if (list.length > 0) {
      return list.map(item => {
        const attr = item.attributes || {};
        return {
          title: attr.titles?.en || attr.canonicalTitle || attr.titles?.en_jp,
          year: attr.startDate ? attr.startDate.slice(0, 4) : "",
          info: attr.episodeCount ? `${attr.episodeCount} eps` : attr.subtype || "Anime",
          poster: sanitizeImageUrl(attr.posterImage?.medium || attr.posterImage?.small)
        };
      });
    }
  } catch (err) {
    if (signal.aborted) throw err;
  }

  const data = await fetchJSON(
    `https://api.jikan.moe/v4/anime?q=${q}&limit=6&sfw=true`,
    signal
  );
  const list = data?.data || [];
  return list.map(item => ({
    title: item.title_english || item.title,
    year: item.year || item.aired?.prop?.from?.year || "",
    info: item.episodes ? `${item.episodes} eps` : item.type || "Anime",
    poster: sanitizeImageUrl(
      item.images?.jpg?.image_url ||
      item.images?.webp?.image_url ||
      item.images?.jpg?.small_image_url
    )
  }));
}

// Helper: Load IMDb JSONP suggestions without CORS restrictions
function fetchImdbJSONP(query, signal) {
  return new Promise((resolve, reject) => {
    const clean = query.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!clean) return resolve([]);

    const firstChar = clean[0];
    const callbackName = `imdb$${clean}`;
    const script = document.createElement("script");
    let settled = false;

    const cleanup = () => {
      clearTimeout(timer);
      if (script.parentNode) script.parentNode.removeChild(script);
      try { delete window[callbackName]; } catch { window[callbackName] = undefined; }
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("IMDb timeout"));
    }, 6000);

    if (signal) {
      signal.addEventListener("abort", () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new DOMException("Aborted", "AbortError"));
      }, { once: true });
    }

    window[callbackName] = (data) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(Array.isArray(data?.d) ? data.d : []);
    };

    script.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("IMDb script error"));
    };

    script.src = `https://sg.media-imdb.com/suggests/${firstChar}/${encodeURIComponent(clean)}.json`;
    document.head.appendChild(script);
  });
}

// 2. Movie Search (IMDb JSONP with Posters -> Filtered Wikipedia Fallback)
async function searchMovies(query, signal) {
  const cleanQ = query.trim();

  try {
    const items = await fetchImdbJSONP(cleanQ, signal);
    const movies = items.filter(item =>
      item.q === "feature" || item.qid === "movie"
    );

    if (movies.length > 0) {
      return movies.slice(0, 6).map(m => {
        const rawImg = Array.isArray(m.i) ? m.i[0] : (m.i?.imageUrl || "");
        const thumbUrl = rawImg
          ? rawImg.replace(/\._V1_.*\.jpg$/i, "._V1_UX300_.jpg")
          : "";

        return {
          title: m.l,
          year: m.y ? String(m.y) : "",
          info: m.s || "Movie",
          poster: sanitizeImageUrl(thumbUrl)
        };
      });
    }
  } catch (err) {
    if (signal.aborted) throw err;
  }

  const wikiApi = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(cleanQ + " film")}&gsrlimit=8&prop=description&format=json&origin=*`;
  const data = await fetchJSON(wikiApi, signal);
  const pages = Object.values(data?.query?.pages || {})
    .sort((a, b) => (a.index || 99) - (b.index || 99));

  return pages
    .filter(p => {
      const combined = `${p.title || ""} ${p.description || ""}`.toLowerCase();
      if (/\(character\)|protagonist|fictional|film series|franchise|universe|trilogy|saga|soundtrack|film score|album by|score by|video game|novel|list of|discography/.test(combined)) {
        return false;
      }
      return /film|movie/.test(combined);
    })
    .slice(0, 6)
    .map(p => {
      const desc = p.description || "Movie";
      const yearMatch = (p.title + " " + desc).match(/\b(19|20)\d{2}\b/);
      return {
        title: p.title.replace(/\s*\((?:\d{4}\s+)?film\)$/i, "").trim(),
        year: yearMatch ? yearMatch[0] : "",
        info: desc,
        poster: ""
      };
    });
}

// 3. Series & K-Drama Search (TVMaze filtered by Korean vs non-Korean)
async function searchShows(query, category, signal) {
  const q = encodeURIComponent(query);
  const isKDrama = category === "K-Drama";

  const data = await fetchJSON(`https://api.tvmaze.com/search/shows?q=${q}`, signal);
  if (!Array.isArray(data) || data.length === 0) return [];

  const isKoreanShow = (show) => {
    const lang = (show.language || "").toLowerCase();
    const country = (
      show.network?.country?.code ||
      show.webChannel?.country?.code ||
      ""
    ).toUpperCase();
    return lang === "korean" || country === "KR";
  };

  const filtered = data.filter(entry =>
    isKDrama ? isKoreanShow(entry.show) : !isKoreanShow(entry.show)
  );

  return filtered.slice(0, 6).map(entry => ({
    title: entry.show.name,
    year: entry.show.premiered ? entry.show.premiered.slice(0, 4) : "",
    info: [entry.show.language, entry.show.network?.name || entry.show.webChannel?.name]
      .filter(Boolean)
      .join(" • ") || category,
    poster: sanitizeImageUrl(entry.show.image?.medium || entry.show.image?.original)
  }));
}

// Live Search Suggestions
titleInput.addEventListener("input", () => {
  const query = titleInput.value.trim();
  if (!query) setSeasonLabelState("");
  clearTimeout(searchTimeout);
  if (query.length < 2) {
    suggestionsBox.classList.add("hidden");
    return;
  }
  searchTimeout = setTimeout(() => fetchSuggestions(query), 350);
});

async function fetchSuggestions(query) {
  if (currentFetchController) currentFetchController.abort();
  currentFetchController = new AbortController();
  const { signal } = currentFetchController;

  const category = categorySelect.value;
  suggestionsBox.innerHTML = `<div class="suggestion-status">Searching ${escapeHTML(category)}...</div>`;
  suggestionsBox.classList.remove("hidden");

  try {
    let results = [];
    if (category === "Anime") {
      results = await searchAnime(query, signal);
    } else if (category === "Movie") {
      results = await searchMovies(query, signal);
    } else {
      results = await searchShows(query, category, signal);
    }

    if (signal.aborted) return;

    if (results.length === 0) {
      suggestionsBox.innerHTML = `<div class="suggestion-status">No matches found — you can still save manually!</div>`;
      return;
    }

    suggestionsBox.innerHTML = results.map((item, idx) => `
      <div class="suggestion-item" role="option" data-idx="${idx}">
        ${item.poster
          ? `<img src="${escapeHTML(item.poster)}" alt="" referrerpolicy="no-referrer" onerror="this.style.display='none'" />`
          : `<div class="suggestion-placeholder"></div>`}
        <div class="suggestion-info">
          <span class="suggestion-title">${escapeHTML(item.title)}</span>
          <span class="suggestion-meta">${escapeHTML([item.year, item.info].filter(Boolean).join(" • "))}</span>
        </div>
      </div>
    `).join("");

    suggestionsBox.querySelectorAll(".suggestion-item").forEach(el => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        const chosen = results[Number(el.dataset.idx)];
        const cat = categorySelect.value;

        if (cat === "Series" || cat === "K-Drama") {
          const parsed = parseTitleAndSeason(chosen.title);
          titleInput.value = parsed.cleanTitle;

          if (parsed.seasonLabel) {
            setSeasonLabelState(parsed.seasonLabel);
          } else {
            setSeasonLabelState("");
            if (parsed.season) seasonInput.value = parsed.season;
          }
        } else {
          titleInput.value = chosen.title;
          setSeasonLabelState("");
        }

        setPosterPreview(chosen.poster);
        suggestionsBox.classList.add("hidden");
      });
    });
  } catch (err) {
    if (err.name === "AbortError" || signal.aborted) return;
    suggestionsBox.innerHTML = `<div class="suggestion-status">Search unavailable (${escapeHTML(err.message)}). Type manually.</div>`;
  }
}

document.addEventListener("click", (e) => {
  if (!e.target.closest(".autocomplete-wrapper")) suggestionsBox.classList.add("hidden");
});

timestampInput.addEventListener("input", (e) => {
  e.target.value = formatTimestampDigits(e.target.value);
});

timestampInput.addEventListener("blur", (e) => {
  if (e.target.value.trim()) e.target.value = normalizeTimestamp(e.target.value);
});

function updateStatsBar() {
  if (!statTotal) return;
  let watching = 0;
  let completed = 0;
  let episodes = 0;

  for (const item of mediaItems) {
    if (item.status === "Watching") watching++;
    if (item.status === "Completed") completed++;
    if (item.category !== "Movie" && item.episode) {
      episodes += Math.max(0, Number(item.episode) || 0);
    }
  }

  statTotal.textContent = String(mediaItems.length);
  statWatching.textContent = String(watching);
  statCompleted.textContent = String(completed);
  statEpisodes.textContent = String(episodes);
}

function persistStorage() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(mediaItems));
  } catch {
    alert("Storage limit reached! Export a JSON backup and remove older entries.");
  }
  updateStatsBar();
}

function saveData() {
  persistStorage();
  renderList();
}

function buildBadgesHTML(item) {
  const statusSlug = String(item.status || "Watching").toLowerCase().replace(/\s+/g, "-");
  const statusOptionsHTML = STATUS_OPTIONS.map(st =>
    `<option value="${st}" ${item.status === st ? "selected" : ""}>${st}</option>`
  ).join("");

  const ratingVal = Number(item.rating) || 0;
  const rewatchVal = Number(item.rewatchCount) || 0;

  return `
    <span class="badge badge-cat">${escapeHTML(item.category)}</span>
    <select
      class="status-select-badge badge-${escapeHTML(statusSlug)}"
      aria-label="Change status for ${escapeHTML(item.title)}"
      onchange="changeStatus(${item.id}, this.value)"
    >
      ${statusOptionsHTML}
    </select>
    ${ratingVal > 0 ? `<span class="badge badge-rating">★ ${ratingVal}/5</span>` : ""}
    ${rewatchVal > 0 ? `<span class="badge badge-rewatch">↻ ${rewatchVal}x</span>` : ""}
  `;
}

function buildProgressHTML(item) {
  const isMovie = item.category === "Movie";
  const isAnime = item.category === "Anime";
  const isCompleted = item.status === "Completed";
  const hasNamedSeason = !isMovie && !isAnime && Boolean(item.seasonLabel);
  const ts = escapeHTML(item.timestamp || "00:00:00");

  if (isCompleted) {
    return `<span class="completed-banner">✓ Finished</span>`;
  }
  if (isMovie) {
    const partText = item.part ? `Part ${item.part}` : "Full Movie";
    return `
      <span>${partText}</span>
      <span class="timestamp-tag" title="Tap to edit timestamp" onclick="editCardTimestamp(${item.id}, this)">⏱ ${ts}</span>
    `;
  }
  if (isAnime) {
    return `
      <span>Ep ${String(item.episode || 1).padStart(2, "0")}</span>
      <span class="timestamp-tag" title="Tap to edit timestamp" onclick="editCardTimestamp(${item.id}, this)">⏱ ${ts}</span>
    `;
  }
  const seasonEp = hasNamedSeason
    ? `${escapeHTML(item.seasonLabel)} • E${String(item.episode || 1).padStart(2, "0")}`
    : `S${String(item.season || 1).padStart(2, "0")} • E${String(item.episode || 1).padStart(2, "0")}`;
  return `
    <span>${seasonEp}</span>
    <span class="timestamp-tag" title="Tap to edit timestamp" onclick="editCardTimestamp(${item.id}, this)">⏱ ${ts}</span>
  `;
}

function buildCardActionsHTML(item) {
  const isMovie = item.category === "Movie";
  const isAnime = item.category === "Anime";
  const isCompleted = item.status === "Completed";
  const hasNumberedSeason = !isMovie && !isAnime && !item.seasonLabel;

  return `
    ${!isMovie && !isCompleted ? `<button type="button" class="btn-sm btn-ep" onclick="nextEpisode(${item.id})">+1 Ep</button>` : ""}
    ${hasNumberedSeason && !isCompleted ? `<button type="button" class="btn-sm btn-season" onclick="nextSeason(${item.id})">+1 S</button>` : ""}
    <button type="button" class="btn-sm btn-secondary" onclick="editItem(${item.id})">Edit</button>
    <button type="button" class="btn-sm btn-delete" onclick="deleteItem(${item.id})">Delete</button>
  `;
}

function matchesCurrentFilters(item) {
  const query = searchInput.value.toLowerCase().trim();
  const selectedStatus = statusFilter.value;
  const matchesCategory = currentCategoryFilter === "All" || item.category === currentCategoryFilter;
  const matchesStatus = selectedStatus === "All" || item.status === selectedStatus;
  const matchesSearch = !query ||
    item.title.toLowerCase().includes(query) ||
    (item.seasonLabel && item.seasonLabel.toLowerCase().includes(query)) ||
    (item.notes && item.notes.toLowerCase().includes(query));
  return matchesCategory && matchesStatus && matchesSearch;
}

function updateCardInPlace(item, { moveToTop = false } = {}) {
  const card = mediaList.querySelector(`.media-card[data-id="${item.id}"]`);
  if (!card) {
    renderList();
    return;
  }

  if (!matchesCurrentFilters(item)) {
    renderList();
    return;
  }

  // Update title
  const titleEl = card.querySelector(".card-title");
  if (titleEl) titleEl.textContent = item.title;

  // Update poster ONLY if URL actually changed (prevents thumbnail reload on edit)
  const cardTop = card.querySelector(".card-top");
  const safePoster = sanitizeImageUrl(item.poster);
  const existingImg = cardTop?.querySelector("img.card-poster");
  const existingPlaceholder = cardTop?.querySelector(".card-poster-placeholder");

  if (safePoster) {
    if (existingImg) {
      if (existingImg.getAttribute("src") !== safePoster) {
        existingImg.setAttribute("src", safePoster);
      }
    } else if (existingPlaceholder) {
      existingPlaceholder.outerHTML = `<img class="card-poster" src="${escapeHTML(safePoster)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML='<div class=\\'card-poster-placeholder\\'>🎬</div>'" />`;
    }
  } else if (existingImg) {
    existingImg.outerHTML = `<div class="card-poster-placeholder">🎬</div>`;
  }

  // Update badges (category, status dropdown, rating, rewatch)
  const badgesEl = card.querySelector(".badges");
  if (badgesEl) badgesEl.innerHTML = buildBadgesHTML(item);

  // Update progress box
  const progressBox = card.querySelector(".progress-box");
  if (progressBox) progressBox.innerHTML = buildProgressHTML(item);

  // Update notes
  let notesEl = card.querySelector(".notes");
  if (item.notes) {
    if (!notesEl && cardTop) {
      notesEl = document.createElement("p");
      notesEl.className = "notes";
      cardTop.insertAdjacentElement("afterend", notesEl);
    }
    if (notesEl) notesEl.textContent = `📝 ${item.notes}`;
  } else if (notesEl) {
    notesEl.remove();
  }

  // Update action buttons
  const actionsBox = card.querySelector(".card-actions");
  if (actionsBox) actionsBox.innerHTML = buildCardActionsHTML(item);

  // Move edited card to top without recreating its DOM node
  if (moveToTop && sortSelect.value === "recent" && mediaList.firstElementChild !== card) {
    mediaList.prepend(card);
  }
}

// Inline Tap-to-Edit Timestamp on Card
window.editCardTimestamp = function(id, tagEl) {
  const item = mediaItems.find(i => i.id === id);
  if (!item || item.status === "Completed") return;

  const input = document.createElement("input");
  input.type = "text";
  input.className = "inline-ts-input";
  input.inputMode = "numeric";
  input.maxLength = 8;
  input.value = item.timestamp || "00:00:00";
  input.setAttribute("aria-label", "Edit timestamp");

  let committed = false;
  const commit = () => {
    if (committed) return;
    committed = true;
    item.timestamp = normalizeTimestamp(input.value);
    item.updatedAt = Date.now();
    persistStorage();
    updateCardInPlace(item);
  };

  input.addEventListener("input", () => {
    input.value = formatTimestampDigits(input.value);
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commit();
    } else if (e.key === "Escape") {
      committed = true;
      updateCardInPlace(item);
    }
  });

  input.addEventListener("blur", commit);

  tagEl.replaceWith(input);
  input.focus();
  input.select();
};

function formatItemProgressSummary(item) {
  if (item.status === "Completed") return "Completed";
  if (item.category === "Movie") return item.part ? `Part ${item.part}` : "Full Movie";
  if (item.category === "Anime") return `Ep ${String(item.episode || 1).padStart(2, "0")}`;
  if (item.seasonLabel) return `${item.seasonLabel} • E${String(item.episode || 1).padStart(2, "0")}`;
  return `S${String(item.season || 1).padStart(2, "0")} • E${String(item.episode || 1).padStart(2, "0")}`;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const cat = categorySelect.value;
  const isMovie = cat === "Movie";
  const isAnime = cat === "Anime";
  const hasSeason = cat === "Series" || cat === "K-Drama";
  const editId = editIdInput.value ? Number(editIdInput.value) : null;

  let finalTitle = titleInput.value.trim();
  let finalSeasonLabel = hasSeason && seasonLabelInput ? seasonLabelInput.value.trim() : "";
  let finalSeason = !hasSeason || finalSeasonLabel ? null : Math.max(1, Number(seasonInput.value) || 1);

  if (hasSeason) {
    const parsed = parseTitleAndSeason(finalTitle);
    if (parsed.seasonLabel) {
      finalTitle = parsed.cleanTitle;
      finalSeasonLabel = parsed.seasonLabel;
      finalSeason = null;
    } else if (parsed.season) {
      finalTitle = parsed.cleanTitle;
      finalSeasonLabel = "";
      if (Number(seasonInput.value) === 1 && parsed.season > 1) {
        finalSeason = parsed.season;
      }
    }
  }

  // Exact or franchise/sequel match check
  const incomingKey = normalizeForCompare(finalTitle);
  const incomingRawLower = finalTitle.toLowerCase().trim();

  const relatedCandidates = mediaItems
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => {
      if (item.id === editId || item.category !== cat) return false;
      if (editId) {
        return item.title.toLowerCase().trim() === incomingRawLower;
      }
      return isRelatedTitle(normalizeForCompare(item.title), incomingKey);
    })
    .sort((a, b) => {
      const aExact = a.item.title.toLowerCase().trim() === incomingRawLower ? 0 : 1;
      const bExact = b.item.title.toLowerCase().trim() === incomingRawLower ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;

      const aDone = a.item.status === "Completed" ? 1 : 0;
      const bDone = b.item.status === "Completed" ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;

      return (b.item.updatedAt || 0) - (a.item.updatedAt || 0);
    });

  const existingIndex = relatedCandidates.length > 0 ? relatedCandidates[0].index : -1;

  let targetIndex = editId ? mediaItems.findIndex(item => item.id === editId) : -1;
  let entryId = editId || Date.now();
  let removedMergedCardId = null;

  if (existingIndex !== -1) {
    const existingItem = mediaItems[existingIndex];
    const isExactMatch = existingItem.title.toLowerCase().trim() === incomingRawLower;
    const isAlreadyCompleted = existingItem.status === "Completed";
    const existingSummary = isAlreadyCompleted
      ? "Completed"
      : `${formatItemProgressSummary(existingItem)} • ${existingItem.status}`;

    if (isExactMatch) {
      const action = await showChoiceModal(
        "Already in Your List",
        `"${existingItem.title}" is already saved (${existingSummary}).\nWhat would you like to do?`,
        [
          { label: "Overwrite Existing Entry", value: "overwrite", className: "btn-primary" },
          { label: "Cancel", value: "cancel", className: "btn-secondary" }
        ]
      );

      if (action !== "overwrite") return;

      entryId = existingItem.id;
      if (targetIndex !== -1 && targetIndex !== existingIndex) {
        removedMergedCardId = mediaItems[targetIndex].id;
        mediaItems.splice(targetIndex, 1);
        targetIndex = mediaItems.findIndex(item => item.id === entryId);
      } else {
        targetIndex = existingIndex;
      }
    } else {
      const modalOptions = [];
      if (!isAlreadyCompleted) {
        modalOptions.push({
          label: `Mark "${existingItem.title}" Completed & Add New`,
          value: "complete_and_add",
          className: "btn-success"
        });
      }
      modalOptions.push(
        { label: "Add as Separate Entry (Keep Both)", value: "keep_both", className: "btn-secondary" },
        { label: `Overwrite "${existingItem.title}"`, value: "overwrite", className: "btn-primary" },
        { label: "Cancel", value: "cancel", className: "btn-secondary" }
      );

      const action = await showChoiceModal(
        "Related Title Found",
        `You already have "${existingItem.title}" (${existingSummary}).\nHow do you want to save "${finalTitle}"?`,
        modalOptions
      );

      if (action === "cancel") return;

      if (action === "complete_and_add") {
        existingItem.status = "Completed";
        existingItem.timestamp = "00:00:00";
        existingItem.updatedAt = Date.now() - 1;
        updateCardInPlace(existingItem);
      } else if (action === "overwrite") {
        entryId = existingItem.id;
        if (targetIndex !== -1 && targetIndex !== existingIndex) {
          removedMergedCardId = mediaItems[targetIndex].id;
          mediaItems.splice(targetIndex, 1);
          targetIndex = mediaItems.findIndex(item => item.id === entryId);
        } else {
          targetIndex = existingIndex;
        }
      }
    }
  }

  const entry = {
    id: entryId,
    title: finalTitle,
    category: cat,
    status: statusSelect.value,
    season: isAnime || isMovie ? null : finalSeason,
    seasonLabel: isAnime || isMovie ? "" : finalSeasonLabel,
    episode: isMovie ? null : Math.max(1, Number(episodeInput.value) || 1),
    part: isMovie && partInput.value ? Math.max(1, Number(partInput.value)) : null,
    timestamp: statusSelect.value === "Completed" ? "00:00:00" : normalizeTimestamp(timestampInput.value),
    rating: Math.min(5, Math.max(0, Number(ratingSelect?.value) || 0)),
    rewatchCount: Math.max(0, Number(rewatchInput?.value) || 0),
    notes: notesInput.value.trim(),
    poster: sanitizeImageUrl(posterUrlInput.value),
    updatedAt: Date.now()
  };

  if (targetIndex !== -1) {
    mediaItems[targetIndex] = entry;
    resetForm();
    persistStorage();
    if (removedMergedCardId !== null) {
      const staleCard = mediaList.querySelector(`.media-card[data-id="${removedMergedCardId}"]`);
      if (staleCard) staleCard.remove();
    }
    updateCardInPlace(entry, { moveToTop: true });
  } else {
    mediaItems.unshift(entry);
    resetForm();
    saveData();
  }
});

function resetForm() {
  const currentCategory = categorySelect.value;
  form.reset();
  categorySelect.value = currentCategory;
  editIdInput.value = "";
  setPosterPreview("");
  setSeasonLabelState("");
  formTitle.textContent = "Add New Title";
  cancelEditBtn.classList.add("hidden");
  seasonInput.value = 1;
  episodeInput.value = 1;
  if (ratingSelect) ratingSelect.value = "0";
  if (rewatchInput) rewatchInput.value = 0;
  toggleCategoryFields();
}

cancelEditBtn.addEventListener("click", resetForm);

window.nextEpisode = function(id) {
  const item = mediaItems.find(i => i.id === id);
  if (!item || item.category === "Movie") return;
  item.episode = (item.episode || 1) + 1;
  item.timestamp = "00:00:00";
  if (item.status === "Plan to Watch") item.status = "Watching";
  item.updatedAt = Date.now();
  persistStorage();
  updateCardInPlace(item);
};

window.nextSeason = function(id) {
  const item = mediaItems.find(i => i.id === id);
  if (!item || item.category === "Movie" || item.category === "Anime" || item.seasonLabel) return;
  item.season = (item.season || 1) + 1;
  item.episode = 1;
  item.timestamp = "00:00:00";
  if (item.status === "Plan to Watch") item.status = "Watching";
  item.updatedAt = Date.now();
  persistStorage();
  updateCardInPlace(item);
};

window.changeStatus = function(id, newStatus) {
  const item = mediaItems.find(i => i.id === id);
  if (!item || !STATUS_OPTIONS.includes(newStatus)) return;
  item.status = newStatus;
  if (newStatus === "Completed") item.timestamp = "00:00:00";
  item.updatedAt = Date.now();
  persistStorage();
  updateCardInPlace(item);
};

window.editItem = function(id) {
  const item = mediaItems.find(i => i.id === id);
  if (!item) return;

  setFormCollapsed(false);

  editIdInput.value = item.id;
  titleInput.value = item.title;
  categorySelect.value = item.category;
  statusSelect.value = item.status;
  setPosterPreview(item.poster || "");
  toggleCategoryFields();

  if (item.category === "Movie") {
    partInput.value = item.part || "";
    setSeasonLabelState("");
  } else if (item.category === "Anime") {
    setSeasonLabelState("");
    episodeInput.value = item.episode || 1;
  } else if (item.seasonLabel) {
    setSeasonLabelState(item.seasonLabel);
    episodeInput.value = item.episode || 1;
  } else {
    setSeasonLabelState("");
    seasonInput.value = item.season || 1;
    episodeInput.value = item.episode || 1;
  }

  timestampInput.value = item.timestamp || "00:00:00";
  if (ratingSelect) ratingSelect.value = String(Number(item.rating) || 0);
  if (rewatchInput) rewatchInput.value = Number(item.rewatchCount) || 0;
  notesInput.value = item.notes || "";

  formTitle.textContent = `Editing: ${item.title}`;
  cancelEditBtn.classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
};

window.deleteItem = async function(id) {
  const item = mediaItems.find(i => i.id === id);
  if (!item) return;

  const choice = await showChoiceModal(
    "Delete Entry?",
    `Remove "${item.title}" from your list?`,
    [
      { label: "Delete", value: "yes", className: "btn-delete" },
      { label: "Cancel", value: "no", className: "btn-secondary" }
    ]
  );

  if (choice !== "yes") return;
  if (Number(editIdInput.value) === id) resetForm();
  mediaItems = mediaItems.filter(i => i.id !== id);
  saveData();
};

document.getElementById("categoryTabs").addEventListener("click", (e) => {
  if (!e.target.classList.contains("tab")) return;
  document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
  e.target.classList.add("active");
  currentCategoryFilter = e.target.dataset.filter;
  renderList();
});

statusFilter.addEventListener("change", renderList);
if (sortSelect) sortSelect.addEventListener("change", renderList);
searchInput.addEventListener("input", renderList);

function renderList() {
  const sortMode = sortSelect ? sortSelect.value : "recent";

  const filtered = mediaItems
    .filter(matchesCurrentFilters)
    .sort((a, b) => {
      if (sortMode === "title") {
        return a.title.localeCompare(b.title);
      }
      if (sortMode === "rating") {
        const diff = (Number(b.rating) || 0) - (Number(a.rating) || 0);
        return diff !== 0 ? diff : (b.updatedAt || 0) - (a.updatedAt || 0);
      }
      if (sortMode === "category") {
        const catDiff = a.category.localeCompare(b.category);
        return catDiff !== 0 ? catDiff : a.title.localeCompare(b.title);
      }
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });

  if (filtered.length === 0) {
    mediaList.innerHTML = `<div class="empty-state">No entries found. Add a movie, anime, series, or K-drama above!</div>`;
    return;
  }

  mediaList.innerHTML = filtered.map(item => {
    const safePoster = sanitizeImageUrl(item.poster);
    const posterHTML = safePoster
      ? `<img class="card-poster" src="${escapeHTML(safePoster)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML='<div class=\\'card-poster-placeholder\\'>🎬</div>'" />`
      : `<div class="card-poster-placeholder">🎬</div>`;

    return `
      <div class="media-card" data-id="${item.id}">
        <div class="card-top">
          ${posterHTML}
          <div class="card-details">
            <h3 class="card-title">${escapeHTML(item.title)}</h3>
            <div class="badges">
              ${buildBadgesHTML(item)}
            </div>
            <div class="progress-box">
              ${buildProgressHTML(item)}
            </div>
          </div>
        </div>
        ${item.notes ? `<p class="notes">📝 ${escapeHTML(item.notes)}</p>` : ""}
        <div class="card-actions">
          ${buildCardActionsHTML(item)}
        </div>
      </div>
    `;
  }).join("");
}

document.querySelector(".file-label").addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    importInput.click();
  }
});

document.getElementById("exportBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(mediaItems, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `media-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

importInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (event) => {
    try {
      const imported = JSON.parse(event.target.result);
      if (!Array.isArray(imported)) throw new Error("Invalid format");

      const validItems = imported
        .filter(item => item && typeof item.title === "string" && item.title.trim())
        .map((item, index) => {
          const cat = ["Anime", "Series", "K-Drama", "Movie"].includes(item.category) ? item.category : "Series";
          const isMovie = cat === "Movie";
          const isAnime = cat === "Anime";
          const seasonLabel = !isMovie && !isAnime && typeof item.seasonLabel === "string" ? item.seasonLabel.trim() : "";
          return {
            id: Number(item.id) || Date.now() + index,
            title: item.title.trim(),
            category: cat,
            status: STATUS_OPTIONS.includes(item.status) ? item.status : "Watching",
            season: isMovie || isAnime || seasonLabel ? null : Math.max(1, Number(item.season) || 1),
            seasonLabel,
            episode: isMovie ? null : Math.max(1, Number(item.episode) || 1),
            part: isMovie && item.part ? Math.max(1, Number(item.part)) : null,
            timestamp: normalizeTimestamp(item.timestamp),
            rating: Math.min(5, Math.max(0, Number(item.rating) || 0)),
            rewatchCount: Math.max(0, Number(item.rewatchCount) || 0),
            notes: typeof item.notes === "string" ? item.notes.trim() : "",
            poster: sanitizeImageUrl(item.poster),
            updatedAt: Number(item.updatedAt) || Date.now()
          };
        });

      mediaItems = validItems;
      saveData();
      alert(`Backup restored (${validItems.length} entries)!`);
    } catch {
      alert("Invalid JSON backup file.");
    } finally {
      e.target.value = "";
    }
  };
  reader.readAsText(file);
});

toggleCategoryFields();
updateStatsBar();
renderList();