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
const actionModal = document.getElementById("actionModal");
const modalTitle = document.getElementById("modalTitle");
const modalMessage = document.getElementById("modalMessage");
const modalButtons = document.getElementById("modalButtons");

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

// Strips season tags AND trailing sequel numbers ("2", "3", "II", "III", "Part 2")
function normalizeForCompare(rawTitle) {
  const { cleanTitle } = parseTitleAndSeason(rawTitle);
  let normalized = cleanTitle
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  normalized = normalized
    .replace(/\s+(?:part|cour|vol|volume)\s*(?:\d{1,2}|i{1,3}|iv|v|vi{0,3})$/i, "")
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

// 2. Movie Search (Wikipedia Search + Infobox Poster Lookup -> Wikidata Fallback)
async function searchMovies(query, signal) {
  const cleanQ = query.trim();

  try {
    const wikiApi = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(cleanQ + " film")}&gsrlimit=10&prop=pageimages|description|images&piprop=thumbnail&pithumbsize=300&imlimit=10&format=json&origin=*`;
    const data = await fetchJSON(wikiApi, signal);
    const pages = Object.values(data?.query?.pages || {})
      .sort((a, b) => (a.index || 99) - (b.index || 99));

    const moviePages = pages.filter(p => {
      const desc = (p.description || "").toLowerCase();
      const title = (p.title || "").toLowerCase();
      const combined = `${title} ${desc}`;

      // Block characters, franchises, film series, books, games, and soundtracks
      if (/\(character\)|protagonist|fictional|film series|franchise|universe|trilogy|duology|saga|soundtrack|video game|novel|list of|discography|cast of|awards/.test(combined)) {
        return false;
      }
      return /film|movie/.test(desc) || /\(\d{4}\s+film\)/.test(title);
    }).slice(0, 6);

    if (moviePages.length > 0) {
      // Find poster filenames for movies where PageImages hid the fair-use poster
      const posterFileTitles = [];
      const pagePosterMap = {};

      for (const p of moviePages) {
        if (p.thumbnail?.source) {
          pagePosterMap[p.pageid] = { direct: p.thumbnail.source };
        } else if (Array.isArray(p.images)) {
          const posterFile = p.images.find(img =>
            /poster|theatrical|cover|title_card/i.test(img.title) &&
            /\.(jpg|jpeg|png|webp)$/i.test(img.title)
          ) || p.images.find(img =>
            /\.(jpg|jpeg|png|webp)$/i.test(img.title) &&
            !/commons-logo|wiki|ambox|lock|padlock|edit-clear|question_book|symbol|flag_of/i.test(img.title)
          );

          if (posterFile) {
            pagePosterMap[p.pageid] = { fileTitle: posterFile.title };
            posterFileTitles.push(posterFile.title);
          }
        }
      }

      // Batch-fetch actual thumbnail URLs for those poster files in 1 request
      const fileUrlMap = {};
      if (posterFileTitles.length > 0) {
        try {
          const imgApi = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(posterFileTitles.join("|"))}&prop=imageinfo&iiprop=url&iiurlwidth=300&format=json&origin=*`;
          const imgData = await fetchJSON(imgApi, signal);
          const imgPages = Object.values(imgData?.query?.pages || {});
          for (const ip of imgPages) {
            const info = ip.imageinfo?.[0];
            if (info) {
              fileUrlMap[ip.title] = info.thumburl || info.url || "";
            }
          }
        } catch (err) {
          if (signal.aborted) throw err;
        }
      }

      return moviePages.map(p => {
        const desc = p.description || "Movie";
        const yearMatch = (p.title + " " + desc).match(/\b(19|20)\d{2}\b/);
        const cleanTitle = p.title.replace(/\s*\((?:\d{4}\s+)?film\)$/i, "").trim();
        const posterEntry = pagePosterMap[p.pageid];
        const resolvedPoster = posterEntry?.direct || (posterEntry?.fileTitle ? fileUrlMap[posterEntry.fileTitle] : "") || "";

        return {
          title: cleanTitle,
          year: yearMatch ? yearMatch[0] : "",
          info: desc,
          poster: sanitizeImageUrl(resolvedPoster)
        };
      });
    }
  } catch (err) {
    if (signal.aborted) throw err;
  }

  // Fallback: Wikidata
  const wikiUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(cleanQ)}&language=en&format=json&origin=*&limit=8`;
  const wikiData = await fetchJSON(wikiUrl, signal);
  const filmHits = (wikiData?.search || []).filter(item => {
    const combined = `${item.label || ""} ${item.description || ""}`.toLowerCase();
    return /film|movie/.test(combined) &&
      !/character|protagonist|fictional|film series|franchise|soundtrack|game|novel/.test(combined);
  });

  return filmHits.slice(0, 6).map(item => {
    const yearMatch = (item.description || "").match(/\b(19|20)\d{2}\b/);
    return {
      title: item.label,
      year: yearMatch ? yearMatch[0] : "",
      info: item.description || "Movie",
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

  // Exact or franchise/sequel match check (prefer exact match or non-completed season first)
  const incomingKey = normalizeForCompare(finalTitle);
  const incomingRawLower = finalTitle.toLowerCase().trim();

  const relatedCandidates = mediaItems
    .map((item, index) => ({ item, index }))
    .filter(({ item }) =>
      item.id !== editId &&
      item.category === cat &&
      isRelatedTitle(normalizeForCompare(item.title), incomingKey)
    )
    .sort((a, b) => {
      const aExact = a.item.title.toLowerCase().trim() === incomingRawLower ? 0 : 1;
      const bExact = b.item.title.toLowerCase().trim() === incomingRawLower ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;
      const aDone = a.item.status === "Completed" ? 1 : 0;
      const bDone = b.item.status === "Completed" ? 1 : 0;
      return aDone - bDone;
    });

  const existingIndex = relatedCandidates.length > 0 ? relatedCandidates[0].index : -1;

  let targetIndex = editId ? mediaItems.findIndex(item => item.id === editId) : -1;
  let entryId = editId || Date.now();

  if (existingIndex !== -1) {
    const existingItem = mediaItems[existingIndex];
    const isExactMatch = existingItem.title.toLowerCase().trim() === incomingRawLower;
    const existingSummary = `${formatItemProgressSummary(existingItem)} • ${existingItem.status}`;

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
        mediaItems.splice(targetIndex, 1);
        targetIndex = mediaItems.findIndex(item => item.id === entryId);
      } else {
        targetIndex = existingIndex;
      }
    } else {
      const action = await showChoiceModal(
        "Related Title Found",
        `You already have "${existingItem.title}" (${existingSummary}).\nHow do you want to save "${finalTitle}"?`,
        [
          { label: `Mark "${existingItem.title}" Completed & Add New`, value: "complete_and_add", className: "btn-success" },
          { label: "Add as Separate Entry (Keep Both)", value: "keep_both", className: "btn-secondary" },
          { label: `Overwrite "${existingItem.title}"`, value: "overwrite", className: "btn-primary" },
          { label: "Cancel", value: "cancel", className: "btn-secondary" }
        ]
      );

      if (action === "cancel") return;

      if (action === "complete_and_add") {
        existingItem.status = "Completed";
        existingItem.timestamp = "00:00:00";
        existingItem.updatedAt = Date.now() - 1;
      } else if (action === "overwrite") {
        entryId = existingItem.id;
        if (targetIndex !== -1 && targetIndex !== existingIndex) {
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
  if (item.status === "Plan to Watch") item.status = "Watching";
  item.updatedAt = Date.now();
  saveData();
};

window.changeStatus = function(id, newStatus) {
  const item = mediaItems.find(i => i.id === id);
  if (!item || !STATUS_OPTIONS.includes(newStatus)) return;
  item.status = newStatus;
  if (newStatus === "Completed") item.timestamp = "00:00:00";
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
    const isAnime = item.category === "Anime";
    const isCompleted = item.status === "Completed";
    const hasNamedSeason = !isMovie && !isAnime && Boolean(item.seasonLabel);

    let progressHTML = "";
    if (isCompleted) {
      progressHTML = `<span class="completed-banner">✓ Finished</span>`;
    } else if (isMovie) {
      const partText = item.part ? `Part ${item.part}` : "Full Movie";
      progressHTML = `
        <span>${partText}</span>
        <span class="timestamp-tag">⏱ ${escapeHTML(item.timestamp || "00:00:00")}</span>
      `;
    } else if (isAnime) {
      progressHTML = `
        <span>Ep ${String(item.episode || 1).padStart(2, "0")}</span>
        <span class="timestamp-tag">⏱ ${escapeHTML(item.timestamp || "00:00:00")}</span>
      `;
    } else {
      const seasonEp = hasNamedSeason
        ? `${escapeHTML(item.seasonLabel)} • E${String(item.episode || 1).padStart(2, "0")}`
        : `S${String(item.season || 1).padStart(2, "0")} • E${String(item.episode || 1).padStart(2, "0")}`;
      progressHTML = `
        <span>${seasonEp}</span>
        <span class="timestamp-tag">⏱ ${escapeHTML(item.timestamp || "00:00:00")}</span>
      `;
    }

    const safePoster = sanitizeImageUrl(item.poster);
    const posterHTML = safePoster
      ? `<img class="card-poster" src="${escapeHTML(safePoster)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML='<div class=\\'card-poster-placeholder\\'>🎬</div>'" />`
      : `<div class="card-poster-placeholder">🎬</div>`;

    const statusSlug = String(item.status || "Watching").toLowerCase().replace(/\s+/g, "-");
    const statusOptionsHTML = STATUS_OPTIONS.map(st =>
      `<option value="${st}" ${item.status === st ? "selected" : ""}>${st}</option>`
    ).join("");

    return `
      <div class="media-card">
        <div class="card-top">
          ${posterHTML}
          <div class="card-details">
            <h3 class="card-title">${escapeHTML(item.title)}</h3>
            <div class="badges">
              <span class="badge badge-cat">${escapeHTML(item.category)}</span>
              <select
                class="status-select-badge badge-${escapeHTML(statusSlug)}"
                aria-label="Change status for ${escapeHTML(item.title)}"
                onchange="changeStatus(${item.id}, this.value)"
              >
                ${statusOptionsHTML}
              </select>
            </div>
            <div class="progress-box">
              ${progressHTML}
            </div>
          </div>
        </div>
        ${item.notes ? `<p class="notes">📝 ${escapeHTML(item.notes)}</p>` : ""}
        <div class="card-actions">
          ${!isMovie && !isCompleted ? `<button type="button" class="btn-sm btn-ep" onclick="nextEpisode(${item.id})">+1 Ep</button>` : ""}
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
