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
const notesInput = document.getElementById("notes");
const cancelEditBtn = document.getElementById("cancelEditBtn");
const mediaList = document.getElementById("mediaList");
const statusFilter = document.getElementById("statusFilter");
const searchInput = document.getElementById("searchInput");
const selectedPosterPreview = document.getElementById("selectedPosterPreview");
const previewImg = document.getElementById("previewImg");
const clearPosterBtn = document.getElementById("clearPosterBtn");
const importInput = document.getElementById("importInput");

// Known franchise spin-offs that don't share the exact starting title word
const FRANCHISE_GROUPS = [
  ["naruto", "boruto"],
  ["dragon ball", "super dragon ball"],
  ["breaking bad", "better call saul"],
  ["game of thrones", "house of the dragon"],
  ["the walking dead", "fear the walking dead"],
  ["avatar the last airbender", "the legend of korra"]
];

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

// Extracts base title + either a numeric season ("Season 5") OR a named season ("Final Season", "Last Season", etc.)
function parseTitleAndSeason(rawTitle) {
  const original = String(rawTitle || "").trim();

  // 1. Numbered seasons: "Season 5", "S5", "2nd Season"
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

  // 2. Named seasons: "Final Season", "The Final Season", "Last Season", "Final Season Part 2", "Final Arc"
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

function normalizeForCompare(rawTitle) {
  const { cleanTitle } = parseTitleAndSeason(rawTitle);
  return cleanTitle
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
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

  // Whole-word prefix match (e.g. "naruto" <-> "naruto shippuden", "dragon ball" <-> "dragon ball z")
  const checkPrefix = (shorter, longer) =>
    shorter.length >= 4 && longer.startsWith(shorter + " ");

  if (checkPrefix(titleA, titleB) || checkPrefix(titleB, titleA)) return true;

  // Check known spin-off franchise groups (e.g. "naruto" <-> "boruto")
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
  if (categorySelect.value === "Movie") return;
  const parsed = parseTitleAndSeason(titleInput.value);
  if (parsed.seasonLabel) {
    titleInput.value = parsed.cleanTitle;
    setSeasonLabelState(parsed.seasonLabel);
  }
});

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
  const isMovie = categorySelect.value === "Movie";
  document.querySelectorAll(".show-field").forEach(el => el.classList.toggle("hidden", isMovie));
  document.querySelectorAll(".movie-field").forEach(el => el.classList.toggle("hidden", !isMovie));
  suggestionsBox.classList.add("hidden");
}

categorySelect.addEventListener("change", () => {
  toggleCategoryFields();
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

// iTunes Search via JSONP
function itunesSearch(params, ms = 7000) {
  return new Promise((resolve, reject) => {
    const callbackName = "itunes_cb_" + Date.now() + "_" + Math.floor(Math.random() * 10000);
    const script = document.createElement("script");
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("request timed out"));
    }, ms);

    function cleanup() {
      clearTimeout(timer);
      delete window[callbackName];
      if (script.parentNode) script.parentNode.removeChild(script);
    }

    window[callbackName] = (data) => {
      cleanup();
      resolve(data);
    };

    script.onerror = () => {
      cleanup();
      reject(new Error("could not reach iTunes"));
    };

    script.src = `https://itunes.apple.com/search?${params}&callback=${callbackName}`;
    document.body.appendChild(script);
  });
}

function mapItunesResults(data, fallbackInfo, isMovie) {
  return (data.results || []).map(item => ({
    title: isMovie ? item.trackName : (item.artistName || item.collectionName),
    year: item.releaseDate ? item.releaseDate.slice(0, 4) : "",
    info: item.primaryGenreName || fallbackInfo,
    poster: sanitizeImageUrl(item.artworkUrl100 ? item.artworkUrl100.replace("100x100bb", "300x450bb") : "")
  })).filter(r => r.title);
}

// 1. Anime Search (AniList -> Kitsu -> Jikan -> iTunes)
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

  try {
    const data = await fetchJSON(
      `https://api.jikan.moe/v4/anime?q=${q}&limit=6&sfw=true`,
      signal
    );
    const list = data?.data || [];
    if (list.length > 0) {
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
  } catch (err) {
    if (signal.aborted) throw err;
  }

  const data = await itunesSearch(`term=${q}&media=tvShow&entity=tvSeason&limit=6`);
  return mapItunesResults(data, "Anime", false);
}

// 2. Movie Search (iTunes)
async function searchMovies(query, signal) {
  const data = await itunesSearch(`term=${encodeURIComponent(query)}&media=movie&entity=movie&limit=6`);
  return mapItunesResults(data, "Movie", true);
}

// 3. Series & K-Drama Search (TVMaze filtered by Korean vs non-Korean -> iTunes TV fallback)
async function searchShows(query, category, signal) {
  const q = encodeURIComponent(query);
  const isKDrama = category === "K-Drama";

  try {
    const data = await fetchJSON(`https://api.tvmaze.com/search/shows?q=${q}`, signal);
    if (Array.isArray(data) && data.length > 0) {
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

      if (filtered.length > 0) {
        return filtered.slice(0, 6).map(entry => ({
          title: entry.show.name,
          year: entry.show.premiered ? entry.show.premiered.slice(0, 4) : "",
          info: [entry.show.language, entry.show.network?.name || entry.show.webChannel?.name]
            .filter(Boolean)
            .join(" • ") || category,
          poster: sanitizeImageUrl(entry.show.image?.medium || entry.show.image?.original)
        }));
      }
    }
  } catch (err) {
    if (signal.aborted) throw err;
  }

  const fallbackTerm = isKDrama ? `${query} korean` : query;
  const data = await itunesSearch(`term=${encodeURIComponent(fallbackTerm)}&media=tvShow&entity=tvSeason&limit=8`);
  const mapped = mapItunesResults(data, category, false);

  if (!isKDrama) {
    return mapped.filter(item => !/korean|k-drama/i.test(item.info)).slice(0, 6);
  }
  return mapped.slice(0, 6);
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
        const isMovie = categorySelect.value === "Movie";

        if (!isMovie) {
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
  const digits = e.target.value.replace(/\D/g, "").slice(0, 6);
  const parts = [];
  if (digits.length > 0) parts.push(digits.slice(0, 2));
  if (digits.length > 2) parts.push(digits.slice(2, 4));
  if (digits.length > 4) parts.push(digits.slice(4, 6));
  e.target.value = parts.join(":");
});

timestampInput.addEventListener("blur", (e) => {
  if (e.target.value.trim()) e.target.value = normalizeTimestamp(e.target.value);
});

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(mediaItems));
  } catch {
    alert("Storage limit reached! Export a JSON backup and remove older entries.");
  }
  renderList();
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const isMovie = categorySelect.value === "Movie";
  const editId = editIdInput.value ? Number(editIdInput.value) : null;

  let finalTitle = titleInput.value.trim();
  let finalSeasonLabel = isMovie || !seasonLabelInput ? "" : seasonLabelInput.value.trim();
  let finalSeason = isMovie || finalSeasonLabel ? null : Math.max(1, Number(seasonInput.value) || 1);

  if (!isMovie) {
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
  const existingIndex = mediaItems.findIndex(item =>
    item.id !== editId &&
    item.category === categorySelect.value &&
    isRelatedTitle(normalizeForCompare(item.title), incomingKey)
  );

  let targetIndex = editId ? mediaItems.findIndex(item => item.id === editId) : -1;
  let entryId = editId || Date.now();

  if (existingIndex !== -1) {
    const existingItem = mediaItems[existingIndex];
    const isExactMatch = normalizeForCompare(existingItem.title) === incomingKey;
    const existingProgress = existingItem.category === "Movie"
      ? (existingItem.part ? `Part ${existingItem.part}` : "Full Movie")
      : existingItem.seasonLabel
        ? `${existingItem.seasonLabel} • E${String(existingItem.episode || 1).padStart(2, "0")}`
        : `S${String(existingItem.season || 1).padStart(2, "0")} • E${String(existingItem.episode || 1).padStart(2, "0")}`;

    if (isExactMatch) {
      const overwrite = confirm(
        `"${existingItem.title}" (${existingItem.category}) is already in your list!\n` +
        `Saved progress: ${existingProgress} [${existingItem.status}]\n\n` +
        `Click OK to OVERWRITE the old entry with this new one, or Cancel to keep your existing entry.`
      );
      if (!overwrite) return;

      entryId = existingItem.id;
      if (targetIndex !== -1 && targetIndex !== existingIndex) {
        mediaItems.splice(targetIndex, 1);
        targetIndex = mediaItems.findIndex(item => item.id === entryId);
      } else {
        targetIndex = existingIndex;
      }
    } else {
      // Related franchise/sequel found (e.g., "Naruto" exists and adding "Naruto Shippuden" or "Boruto")
      const choice = prompt(
        `Related title found: "${existingItem.title}" (${existingProgress} • ${existingItem.status})\n\n` +
        `Type 1 to OVERWRITE "${existingItem.title}" with "${finalTitle}"\n` +
        `Type 2 to ADD "${finalTitle}" as a separate entry\n` +
        `Press Cancel to abort`,
        "1"
      );

      if (choice === null) return;
      const trimmedChoice = choice.trim();

      if (trimmedChoice === "1") {
        entryId = existingItem.id;
        if (targetIndex !== -1 && targetIndex !== existingIndex) {
          mediaItems.splice(targetIndex, 1);
          targetIndex = mediaItems.findIndex(item => item.id === entryId);
        } else {
          targetIndex = existingIndex;
        }
      } else if (trimmedChoice !== "2") {
        return;
      }
    }
  }

  const entry = {
    id: entryId,
    title: finalTitle,
    category: categorySelect.value,
    status: statusSelect.value,
    season: finalSeason,
    seasonLabel: finalSeasonLabel,
    episode: isMovie ? null : Math.max(1, Number(episodeInput.value) || 1),
    part: isMovie && partInput.value ? Math.max(1, Number(partInput.value)) : null,
    timestamp: normalizeTimestamp(timestampInput.value),
    notes: notesInput.value.trim(),
    poster: sanitizeImageUrl(posterUrlInput.value),
    updatedAt: Date.now()
  };

  if (targetIndex !== -1) {
    mediaItems[targetIndex] = entry;
  } else {
    mediaItems.unshift(entry);
  }

  resetForm();
  saveData();
});

function resetForm() {
  form.reset();
  editIdInput.value = "";
  setPosterPreview("");
  setSeasonLabelState("");
  formTitle.textContent = "Add New Title";
  cancelEditBtn.classList.add("hidden");
  seasonInput.value = 1;
  episodeInput.value = 1;
  toggleCategoryFields();
}

cancelEditBtn.addEventListener("click", resetForm);

window.nextEpisode = function(id) {
  const item = mediaItems.find(i => i.id === id);
  if (!item || item.category === "Movie") return;
  item.episode = (item.episode || 1) + 1;
  item.timestamp = "00:00:00";
  item.updatedAt = Date.now();
  saveData();
};

window.editItem = function(id) {
  const item = mediaItems.find(i => i.id === id);
  if (!item) return;

  editIdInput.value = item.id;
  titleInput.value = item.title;
  categorySelect.value = item.category;
  statusSelect.value = item.status;
  setPosterPreview(item.poster || "");
  toggleCategoryFields();

  if (item.category === "Movie") {
    partInput.value = item.part || "";
    setSeasonLabelState("");
  } else if (item.seasonLabel) {
    setSeasonLabelState(item.seasonLabel);
    episodeInput.value = item.episode || 1;
  } else {
    setSeasonLabelState("");
    seasonInput.value = item.season || 1;
    episodeInput.value = item.episode || 1;
  }

  timestampInput.value = item.timestamp || "00:00:00";
  notesInput.value = item.notes || "";

  formTitle.textContent = `Editing: ${item.title}`;
  cancelEditBtn.classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
};

window.deleteItem = function(id) {
  if (!confirm("Delete this entry?")) return;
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
searchInput.addEventListener("input", renderList);

function renderList() {
  const query = searchInput.value.toLowerCase().trim();
  const selectedStatus = statusFilter.value;

  const filtered = mediaItems
    .filter(item => {
      const matchesCategory = currentCategoryFilter === "All" || item.category === currentCategoryFilter;
      const matchesStatus = selectedStatus === "All" || item.status === selectedStatus;
      const matchesSearch = !query ||
        item.title.toLowerCase().includes(query) ||
        (item.seasonLabel && item.seasonLabel.toLowerCase().includes(query)) ||
        (item.notes && item.notes.toLowerCase().includes(query));
      return matchesCategory && matchesStatus && matchesSearch;
    })
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

  if (filtered.length === 0) {
    mediaList.innerHTML = `<div class="empty-state">No entries found. Add a movie, anime, series, or K-drama above!</div>`;
    return;
  }

  mediaList.innerHTML = filtered.map(item => {
    const isMovie = item.category === "Movie";
    const hasNamedSeason = !isMovie && Boolean(item.seasonLabel);

    const progressLabel = isMovie
      ? (item.part ? `Part ${item.part}` : "Full Movie")
      : hasNamedSeason
        ? `${escapeHTML(item.seasonLabel)} • E${String(item.episode || 1).padStart(2, "0")}`
        : `S${String(item.season || 1).padStart(2, "0")} • E${String(item.episode || 1).padStart(2, "0")}`;

    const safePoster = sanitizeImageUrl(item.poster);
    const posterHTML = safePoster
      ? `<img class="card-poster" src="${escapeHTML(safePoster)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML='<div class=\\'card-poster-placeholder\\'>🎬</div>'" />`
      : `<div class="card-poster-placeholder">🎬</div>`;

    const statusSlug = String(item.status || "Watching").toLowerCase().replace(/\s+/g, "-");

    return `
      <div class="media-card">
        <div class="card-top">
          ${posterHTML}
          <div class="card-details">
            <h3 class="card-title">${escapeHTML(item.title)}</h3>
            <div class="badges">
              <span class="badge badge-cat">${escapeHTML(item.category)}</span>
              <span class="badge badge-${escapeHTML(statusSlug)}">${escapeHTML(item.status)}</span>
            </div>
            <div class="progress-box">
              <span>${progressLabel}</span>
              <span class="timestamp-tag">⏱ ${escapeHTML(item.timestamp || "00:00:00")}</span>
            </div>
          </div>
        </div>
        ${item.notes ? `<p class="notes">📝 ${escapeHTML(item.notes)}</p>` : ""}
        <div class="card-actions">
          ${!isMovie ? `<button type="button" class="btn-sm btn-ep" onclick="nextEpisode(${item.id})">+1 Ep</button>` : ""}
          <button type="button" class="btn-sm btn-secondary" onclick="editItem(${item.id})">Edit</button>
          <button type="button" class="btn-sm btn-delete" onclick="deleteItem(${item.id})">Delete</button>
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
          const isMovie = item.category === "Movie";
          const seasonLabel = !isMovie && typeof item.seasonLabel === "string" ? item.seasonLabel.trim() : "";
          return {
            id: Number(item.id) || Date.now() + index,
            title: item.title.trim(),
            category: ["Anime", "Series", "K-Drama", "Movie"].includes(item.category) ? item.category : "Series",
            status: ["Watching", "Plan to Watch", "On Hold", "Completed", "Dropped"].includes(item.status) ? item.status : "Watching",
            season: isMovie || seasonLabel ? null : Math.max(1, Number(item.season) || 1),
            seasonLabel,
            episode: isMovie ? null : Math.max(1, Number(item.episode) || 1),
            part: isMovie && item.part ? Math.max(1, Number(item.part)) : null,
            timestamp: normalizeTimestamp(item.timestamp),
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
renderList();
