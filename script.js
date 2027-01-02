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
  onSnapshot,
  getFirestore,
  doc,
  getDoc,
  setDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const APP_DISPLAY_VERSION = "0.9.75";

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
const OUTBOX_PREFIX = "personal_media_tracker_outbox_";
const SORT_PREF_KEY = "personal_media_tracker_sort_v1";
const STATUS_FILTER_KEY = "personal_media_tracker_status_filter_v1";
const CUSTOM_LISTS_KEY = "personal_media_tracker_custom_lists_v1";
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
let customLists = [];
let activeListFilter = "";
let activeCategory = "Anime";
let libraryCategoryFilter = "All";
let currentUser = null;
let currentUsername = "";
let isCreateAccountMode = false;
let isSigningUp = false;
let pendingSignupGuestItems = null;
let activeSeasonEpisodesMap = null;
let isBulkRefreshing = false;

// Autocomplete state
let debounceTimer = null;
let activeSearchController = null;
let latestSearchToken = 0;

// Carousel auto-scroll state
let rotationTimer = null;
let rotationPaused = false;
let rotationIndex = 0;

// ==========================================
// 3. DOM REFERENCES
// ==========================================
const syncStatusBadge = document.getElementById("syncStatusBadge");
const openAuthBtn = document.getElementById("openAuthBtn");
const refreshAllBtn = document.getElementById("refreshAllBtn");
const exportBtn = document.getElementById("exportBtn");
const importBtn = document.getElementById("importBtn");
const importFileInput = document.getElementById("importFileInput");

const rotationSection = document.getElementById("rotationSection");
const rotationCount = document.getElementById("rotationCount");
const rotationTrack = document.getElementById("rotationTrack");
const rotationDots = document.getElementById("rotationDots");

const categoryFilterPills = document.getElementById("categoryFilterPills");
const filterStatusBtn = document.getElementById("filterStatusBtn");
const filterStatusLabel = document.getElementById("filterStatusLabel");
const sortOrderBtn = document.getElementById("sortOrderBtn");
const sortOrderLabel = document.getElementById("sortOrderLabel");
const statusSelectBtn = document.getElementById("statusSelectBtn");
const statusSelectLabel = document.getElementById("statusSelectLabel");
const statusSelectValueInput = document.getElementById("statusSelectValue");

const pickerBackdrop = document.getElementById("pickerBackdrop");
const pickerTitle = document.getElementById("pickerTitle");
const pickerOptionsList = document.getElementById("pickerOptionsList");
const pickerFooter = document.getElementById("pickerFooter");
const pickerSelectAllBtn = document.getElementById("pickerSelectAllBtn");
const pickerDoneBtn = document.getElementById("pickerDoneBtn");
const pickerCloseBtn = document.getElementById("pickerCloseBtn");
const searchFilterInput = document.getElementById("searchFilterInput");
const countSummary = document.getElementById("countSummary");
const mediaList = document.getElementById("mediaList");
const openAddSheetBtn = document.getElementById("openAddSheetBtn");
const desktopAddBtn = document.getElementById("desktopAddBtn");
const mobileLibraryNavBtn = document.getElementById("mobileLibraryNavBtn");
const mobileListsNavBtn = document.getElementById("mobileListsNavBtn");
const customListNav = document.getElementById("customListNav");
const openListsBtn = document.getElementById("openListsBtn");
const openAppearanceNavBtn = document.getElementById("openAppearanceNavBtn");
const listsModal = document.getElementById("listsModal");
const closeListsBtn = document.getElementById("closeListsBtn");
const doneListsBtn = document.getElementById("doneListsBtn");
const newListForm = document.getElementById("newListForm");
const newListInput = document.getElementById("newListInput");
const managedLists = document.getElementById("managedLists");
const entryListChoices = document.getElementById("entryListChoices");
const libraryHeading = document.getElementById("libraryHeading");

// Bottom Sheet
const entrySheetBackdrop = document.getElementById("entrySheetBackdrop");
const closeEntrySheetBtn = document.getElementById("closeEntrySheetBtn");
const sheetBackToDetailsBtn = document.getElementById("sheetBackToDetailsBtn");
const sheetRefreshBtn = document.getElementById("sheetRefreshBtn");
const sheetCoverPreview = document.getElementById("sheetCoverPreview");
const sheetModeBadge = document.getElementById("sheetModeBadge");
const sheetTitle = document.getElementById("sheetTitle");
const batchSavedBanner = document.getElementById("batchSavedBanner");

// Details-First View Elements (v2.0.9)
const entryDetailsView = document.getElementById("entryDetailsView");
const detailsPosterBox = document.getElementById("detailsPosterBox");
const detailsBadgesRow = document.getElementById("detailsBadgesRow");
const detailsSubline = document.getElementById("detailsSubline");
const detailsGenreChips = document.getElementById("detailsGenreChips");
const detailsLinksRow = document.getElementById("detailsLinksRow");
const detailsStatusPill = document.getElementById("detailsStatusPill");
const detailsProgressText = document.getElementById("detailsProgressText");
const detailsQuickPlusBtn = document.getElementById("detailsQuickPlusBtn");
const detailsProgressTrack = document.getElementById("detailsProgressTrack");
const detailsProgressFill = document.getElementById("detailsProgressFill");
const detailsNoteBox = document.getElementById("detailsNoteBox");
const detailsNoteText = document.getElementById("detailsNoteText");
const detailsLoadingBar = document.getElementById("detailsLoadingBar");
const detailsSynopsisSection = document.getElementById("detailsSynopsisSection");
const detailsSynopsisText = document.getElementById("detailsSynopsisText");
const detailsSynopsisToggle = document.getElementById("detailsSynopsisToggle");
const detailsCastSection = document.getElementById("detailsCastSection");
const detailsCastHeading = document.getElementById("detailsCastHeading");
const detailsCastStrip = document.getElementById("detailsCastStrip");
const detailsCastBioCard = document.getElementById("detailsCastBioCard");
const detailsRelationsSection = document.getElementById("detailsRelationsSection");
const detailsRelationsStrip = document.getElementById("detailsRelationsStrip");
const detailsEditFooterBtn = document.getElementById("detailsEditFooterBtn");
const detailsCloseFooterBtn = document.getElementById("detailsCloseFooterBtn");

const categoryTabs = document.getElementById("categoryTabs");
const mediaForm = document.getElementById("mediaForm");
const editEntryId = document.getElementById("editEntryId");
const selectedPoster = document.getElementById("selectedPoster");
const posterUrlInput = document.getElementById("posterUrlInput");
const selectedExternalId = document.getElementById("selectedExternalId");
const selectedTotalEpisodes = document.getElementById("selectedTotalEpisodes");
const selectedApiTotalEpisodes = document.getElementById("selectedApiTotalEpisodes");
const resetApiCapBtn = document.getElementById("resetApiCapBtn");
const selectedMaxSeasons = document.getElementById("selectedMaxSeasons");

const titleInput = document.getElementById("titleInput");
const suggestionsList = document.getElementById("suggestionsList");
const seasonGroup = document.getElementById("seasonGroup");
const seasonInput = document.getElementById("seasonInput");
const seasonTotalLabel = document.getElementById("seasonTotalLabel");
const stepSeasonPlusBtn = document.getElementById("stepSeasonPlusBtn");

const episodeGroup = document.getElementById("episodeGroup");
const episodeLabel = document.getElementById("episodeLabel");
const episodeInput = document.getElementById("episodeInput");
const episodeTotalLabel = document.getElementById("episodeTotalLabel");
const stepEpisodePlusBtn = document.getElementById("stepEpisodePlusBtn");

const metaInputsRow = document.getElementById("metaInputsRow");
const timestampGroup = document.getElementById("timestampGroup");
const timestampInput = document.getElementById("timestampInput");
const manualTotalGroup = document.getElementById("manualTotalGroup");
const manualTotalLabel = document.getElementById("manualTotalLabel");
const manualTotalInput = document.getElementById("manualTotalInput");
const notesInput = document.getElementById("notesInput");
const sheetDeleteRow = document.getElementById("sheetDeleteRow");
const sheetDeleteBtn = document.getElementById("sheetDeleteBtn");

const sheetActions = document.querySelector(".sheet-actions");
const submitBtn = document.getElementById("submitBtn");
const saveAndAnotherBtn = document.getElementById("saveAndAnotherBtn");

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

// Custom collections are stored separately from title progress and membership travels with each entry.
function cleanListName(raw) { return String(raw || "").trim().replace(/\s+/g, " ").slice(0, 32); }
function getListsStorageKey(uid = "guest") { return `${CUSTOM_LISTS_KEY}_${uid || "guest"}`; }
function loadCustomLists(uid = "guest") {
  try { const value = JSON.parse(localStorage.getItem(getListsStorageKey(uid)) || "[]"); return Array.isArray(value) ? [...new Set(value.map(cleanListName).filter(Boolean))] : []; }
  catch { return []; }
}
function saveCustomListsLocal() {
  try { localStorage.setItem(getListsStorageKey(currentUser?.uid || "guest"), JSON.stringify(customLists)); } catch {}
}
async function persistCustomLists() {
  saveCustomListsLocal();
  if (!currentUser || !firebaseReady || !db) return;
  if (!cloudReady) {
    // Library not loaded yet: write only the lists, never an empty library
    setDoc(doc(db, "users", currentUser.uid), { customLists, updatedAt: Date.now() }, { merge: true }).catch(() => {});
    return;
  }
  await persistEntries();
}
function renderCustomListNav() {
  if (!customListNav) return;
  customListNav.innerHTML = "";
  customLists.forEach((name) => {
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = `pill-btn custom-list-pill ${activeListFilter === name ? "active" : ""}`;
    btn.dataset.listName = name; btn.textContent = name;
    customListNav.appendChild(btn);
  });
}
let activeRenameTarget = "";
let activeBulkListName = "";

function openRenameListModal(name) {
  const modal = document.getElementById("renameListModal");
  const input = document.getElementById("renameListInput");
  if (!modal || !input) return;
  activeRenameTarget = name;
  input.value = name;
  modal.classList.remove("hidden");
  syncModalScrollState();
  setTimeout(() => { input.focus(); input.select(); }, 40);
}

function closeRenameListModal() {
  const modal = document.getElementById("renameListModal");
  if (!modal) return;
  activeRenameTarget = "";
  modal.classList.add("hidden");
  syncModalScrollState();
}

const bulkListDraft = new Map();
function isTickedInBulkList(item) {
  return bulkListDraft.has(item.id) ? bulkListDraft.get(item.id) : (item.lists || []).includes(activeBulkListName);
}
async function applyBulkListDraft() {
  const name = activeBulkListName;
  let changed = false;
  entries.forEach((item) => {
    if (!name || !bulkListDraft.has(item.id)) return;
    const current = Array.isArray(item.lists) ? item.lists : [];
    const wanted = bulkListDraft.get(item.id);
    if (current.includes(name) === wanted) return;
    item.lists = wanted ? [...current, name] : current.filter((x) => x !== name);
    if (typeof preserveOrderOnInc === 'undefined' || !preserveOrderOnInc) item.updatedAt = Date.now();
    changed = true;
  });
  closeListTitlesModal();
  if (!changed) return;
  renderManagedLists();
  renderAll();
  await persistEntries();
}

function renderListTitlesChecklist() {
  const listEl = document.getElementById("listTitlesChecklist");
  const searchEl = document.getElementById("listTitlesSearchInput");
  const summaryEl = document.getElementById("listTitlesSummary");
  if (!listEl || !activeBulkListName) return;
  const q = (searchEl?.value || "").trim().toLowerCase();
  const filtered = entries.filter((item) => !q || item.title.toLowerCase().includes(q));
  const selectedCount = entries.filter(isTickedInBulkList).length;
  if (summaryEl) summaryEl.textContent = `${selectedCount} in “${activeBulkListName}”`;
  listEl.innerHTML = "";
  if (!filtered.length) {
    const empty = document.createElement("p");
    empty.className = "lists-empty";
    empty.textContent = "No matching titles in your library.";
    listEl.appendChild(empty);
    return;
  }
  filtered.forEach((item) => {
    const row = document.createElement("label");
    row.className = "list-title-check-row";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = isTickedInBulkList(item);
    cb.addEventListener("change", () => {
      // Ticks stay as a draft until "Apply" is tapped
      bulkListDraft.set(item.id, cb.checked);
      if (summaryEl) summaryEl.textContent = `${entries.filter(isTickedInBulkList).length} in “${activeBulkListName}”`;
    });
    const textWrap = document.createElement("div");
    textWrap.className = "list-title-check-meta";
    const titleSpan = document.createElement("span");
    titleSpan.className = "list-title-check-name";
    titleSpan.textContent = item.title;
    const catSpan = document.createElement("small");
    catSpan.textContent = `${item.category} • ${item.status}`;
    textWrap.append(titleSpan, catSpan);
    const thumbPoster = upgradePosterUrl(item.poster);
    let thumbEl;
    if (thumbPoster) {
      thumbEl = document.createElement("img");
      thumbEl.className = "list-title-check-thumb";
      thumbEl.src = thumbPoster;
      thumbEl.alt = "";
      thumbEl.loading = "lazy";
      thumbEl.referrerPolicy = "no-referrer";
      thumbEl.onerror = () => {
        const fb = document.createElement("div");
        fb.className = "list-title-check-thumb list-title-check-thumb-fallback";
        fb.textContent = item.category ? item.category.slice(0, 1) : "•";
        thumbEl.replaceWith(fb);
      };
    } else {
      thumbEl = document.createElement("div");
      thumbEl.className = "list-title-check-thumb list-title-check-thumb-fallback";
      thumbEl.textContent = item.category ? item.category.slice(0, 1) : "•";
    }
    row.append(cb, thumbEl, textWrap);
    listEl.appendChild(row);
  });
}

function openListTitlesModal(name) {
  const modal = document.getElementById("listTitlesModal");
  const heading = document.getElementById("listTitlesHeading");
  const searchEl = document.getElementById("listTitlesSearchInput");
  if (!modal) return;
  activeBulkListName = name;
  bulkListDraft.clear();
  if (heading) heading.textContent = `Add to ${name}`;
  if (searchEl) searchEl.value = "";
  renderListTitlesChecklist();
  modal.classList.remove("hidden");
  syncModalScrollState();
}

function closeListTitlesModal() {
  const modal = document.getElementById("listTitlesModal");
  if (!modal) return;
  activeBulkListName = "";
  modal.classList.add("hidden");
  syncModalScrollState();
}

function renderManagedLists() {
  if (!managedLists) return;
  managedLists.innerHTML = "";
  if (!customLists.length) {
    const empty = document.createElement("p");
    empty.className = "lists-empty";
    empty.textContent = "No custom lists yet. Create one above.";
    managedLists.appendChild(empty);
    return;
  }
  customLists.forEach((name) => {
    const itemCount = entries.filter((x) => (x.lists || []).includes(name)).length;
    const row = document.createElement("div");
    row.className = "managed-list-row managed-list-row-v313";

    const topRow = document.createElement("div");
    topRow.className = "managed-list-top";

    const label = document.createElement("button");
    label.type = "button";
    label.className = "managed-list-open";
    label.textContent = name;
    const filterToList = () => {
      activeListFilter = name;
      libraryCategoryFilter = "All";
      categoryFilterPills.querySelectorAll("[data-category]").forEach((x) => x.classList.toggle("active", x.dataset.category === "All"));
      renderCustomListNav();
      if (libraryHeading) libraryHeading.textContent = name;
      renderLibraryGrid();
      if (typeof returnToAccountFromShortcut !== "undefined") returnToAccountFromShortcut = false;
      if (typeof returnToAccountFromCalendar !== "undefined") returnToAccountFromCalendar = false;
      if (typeof setDiscoverActive === "function") setDiscoverActive(false);
      closeListsManager();
      requestAnimationFrame(() => {
        const target = document.querySelector(".library-header") || document.getElementById("mediaList");
        target?.scrollIntoView({ behavior: "auto", block: "start" });
      });
    };
    label.addEventListener("click", filterToList);

    const count = document.createElement("span");
    count.className = "managed-list-count-badge";
    count.textContent = `${itemCount} ${itemCount === 1 ? "title" : "titles"}`;
    topRow.append(label, count);

    const actions = document.createElement("div");
    actions.className = "managed-list-actions";

    const viewBtn = document.createElement("button");
    viewBtn.type = "button";
    viewBtn.className = "btn btn-secondary btn-sm";
    viewBtn.textContent = "View";
    viewBtn.addEventListener("click", filterToList);

    const addTitlesBtn = document.createElement("button");
    addTitlesBtn.type = "button";
    addTitlesBtn.className = "btn btn-primary btn-sm";
    addTitlesBtn.textContent = "+ Titles";
    addTitlesBtn.addEventListener("click", () => openListTitlesModal(name));

    const rename = document.createElement("button");
    rename.type = "button";
    rename.className = "btn btn-secondary btn-sm";
    rename.textContent = "Rename";
    rename.addEventListener("click", () => openRenameListModal(name));

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn btn-danger btn-sm";
    remove.textContent = "Delete";
    remove.addEventListener("click", async () => {
      const yes = await showDarkDialog({ title: "Delete list?", message: `Remove “${name}”? Titles will remain in your library; only this list membership will be removed.`, buttons: [{label:"Cancel",value:false},{label:"Delete list",value:true,variant:"btn-danger"}] });
      if (!yes) return;
      customLists = customLists.filter((x) => x !== name);
      entries.forEach((item) => { item.lists = (item.lists || []).filter((x) => x !== name); });
      if (activeListFilter === name) { activeListFilter = ""; if (libraryHeading) libraryHeading.textContent = "Your Library"; }
      renderCustomListNav(); renderManagedLists(); renderAll(); await persistCustomLists(); await persistEntries();
    });

    actions.append(viewBtn, addTitlesBtn, rename, remove);
    row.append(topRow, actions);
    managedLists.appendChild(row);
  });
}
function renderEntryListChoices(selected = []) {
  if (!entryListChoices) return;
  entryListChoices.innerHTML = "";
  if (!customLists.length) { const note = document.createElement("span"); note.className = "field-hint"; note.textContent = "Create a list from the Library navigation first."; entryListChoices.appendChild(note); return; }
  customLists.forEach((name) => {
    const label = document.createElement("label"); label.className = "entry-list-choice";
    const input = document.createElement("input"); input.type = "checkbox"; input.value = name; input.checked = selected.includes(name);
    const text = document.createElement("span"); text.textContent = name;
    label.append(input, text); entryListChoices.appendChild(label);
  });
}
function selectedEntryLists() { return entryListChoices ? [...entryListChoices.querySelectorAll("input:checked")].map((x) => x.value) : []; }
const newListErrorEl = document.getElementById("newListError");
function clearNewListError() {
  if (newListErrorEl) {
    newListErrorEl.textContent = "";
    newListErrorEl.classList.add("hidden");
  }
  newListInput?.classList.remove("input-error", "input-shake");
}
function showNewListError(message) {
  if (newListErrorEl) {
    newListErrorEl.textContent = message;
    newListErrorEl.classList.remove("hidden");
  }
  if (newListInput) {
    newListInput.classList.remove("input-shake");
    newListInput.classList.add("input-error");
    void newListInput.offsetWidth;
    newListInput.classList.add("input-shake");
    newListInput.focus();
  }
}
function openListsManager() { clearNewListError(); renderManagedLists(); listsModal?.classList.remove("hidden"); syncModalScrollState(); }
function closeListsManager() { clearNewListError(); listsModal?.classList.add("hidden"); syncModalScrollState(); }
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && listsModal && !listsModal.classList.contains("hidden")) {
    e.preventDefault();
    closeListsManager();
  }
});
if (openListsBtn) openListsBtn.addEventListener("click", openListsManager);
if (closeListsBtn) closeListsBtn.addEventListener("click", closeListsManager);
if (doneListsBtn) doneListsBtn.addEventListener("click", closeListsManager);
if (listsModal) listsModal.addEventListener("click", (e) => { if (e.target === listsModal) closeListsManager(); });
if (newListInput) newListInput.addEventListener("input", () => clearNewListError());
if (newListForm) newListForm.addEventListener("submit", async (e) => {
  e.preventDefault(); const name = cleanListName(newListInput.value);
  if (!name) { showNewListError("Enter a list name first"); return; }
  if (customLists.some((x) => x.toLowerCase() === name.toLowerCase())) { showNewListError("List name already exists"); return; }
  clearNewListError();
  customLists.push(name); newListInput.value = ""; renderCustomListNav(); renderManagedLists(); renderEntryListChoices(); await persistCustomLists(); showToast(`Created “${name}”`);
});
if (customListNav) customListNav.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-list-name]"); if (!btn) return;
  const wasDiscover = typeof discoverActive !== "undefined" && discoverActive;
  activeListFilter = (!wasDiscover && activeListFilter === btn.dataset.listName) ? "" : btn.dataset.listName;
  libraryCategoryFilter = "All";
  categoryFilterPills.querySelectorAll("[data-category]").forEach((x) => x.classList.toggle("active", x.dataset.category === "All"));
  if (wasDiscover && typeof setDiscoverActive === "function") setDiscoverActive(false);
  renderCustomListNav(); if (libraryHeading) libraryHeading.textContent = activeListFilter || "Your Library"; renderLibraryGrid();
});
if (openAppearanceNavBtn) openAppearanceNavBtn.addEventListener("click", () => document.getElementById("openAppearanceBtn")?.click());

// ==========================================
// 4. MODAL SCROLL GUARD & DARK DIALOG HELPERS
// ==========================================
let lockedBodyScrollY = 0;

function syncModalScrollState() {
  const listsOpen = listsModal && !listsModal.classList.contains("hidden");
  const appearanceOpen = document.getElementById("appearanceModal") && !document.getElementById("appearanceModal").classList.contains("hidden");
  const renameOpen = document.getElementById("renameListModal") && !document.getElementById("renameListModal").classList.contains("hidden");
  const bulkOpen = document.getElementById("listTitlesModal") && !document.getElementById("listTitlesModal").classList.contains("hidden");
  const tierOpen = document.getElementById("tierListModal") && !document.getElementById("tierListModal").classList.contains("hidden");
  const tierSharePreviewOpen = document.getElementById("tierSharePreviewModal") && !document.getElementById("tierSharePreviewModal").classList.contains("hidden");
  const statsOpen = document.getElementById("statsModal") && !document.getElementById("statsModal").classList.contains("hidden");
  const calOpen = document.getElementById("calendarModal") && !document.getElementById("calendarModal").classList.contains("hidden");
  const historyOpen = document.getElementById("watchHistoryModal") && !document.getElementById("watchHistoryModal").classList.contains("hidden");
  const recapOpen = document.getElementById("recapModal") && !document.getElementById("recapModal").classList.contains("hidden");
  const whNoteOpen = document.getElementById("whNoteModal") && !document.getElementById("whNoteModal").classList.contains("hidden");
  const activityHubOpen = document.getElementById("activityHubModal") && !document.getElementById("activityHubModal").classList.contains("hidden");
  const pickerOpen = pickerBackdrop && !pickerBackdrop.classList.contains("hidden");
  const deleteSheetOpen = !!document.querySelector(".delete-sheet-backdrop:not(.hidden)");
    const nuxOpen = document.getElementById("nuxWelcomeModal") && !document.getElementById("nuxWelcomeModal").classList.contains("hidden");
    const installAppOpen = document.getElementById("installAppModal") && !document.getElementById("installAppModal").classList.contains("hidden");
    const pickForMeOpen = document.getElementById("pickForMeModal") && !document.getElementById("pickForMeModal").classList.contains("hidden");
    const linkIdOpen = document.getElementById("linkIdModal") && !document.getElementById("linkIdModal").classList.contains("hidden");
    const wtwRegionOpen = document.getElementById("wtwRegionModal") && !document.getElementById("wtwRegionModal").classList.contains("hidden");
    const weeklyGoalOpen = document.getElementById("weeklyGoalModal") && !document.getElementById("weeklyGoalModal").classList.contains("hidden");
    const bulkListOpen = document.getElementById("bulkListBackdrop") && !document.getElementById("bulkListBackdrop").classList.contains("hidden");
    const relationAddOpen = document.getElementById("relationAddBackdrop") && !document.getElementById("relationAddBackdrop").classList.contains("hidden");
    const libraryFiltersOpen = document.getElementById("libraryFiltersModal") && !document.getElementById("libraryFiltersModal").classList.contains("hidden");
  const anyOpen =
    !authModal.classList.contains("hidden") ||
    !dialogModal.classList.contains("hidden") ||
    !entrySheetBackdrop.classList.contains("hidden") ||
    !pickerBackdrop.classList.contains("hidden") ||
    listsOpen ||
    appearanceOpen ||
    renameOpen ||
    bulkOpen ||
    tierOpen ||
    tierSharePreviewOpen ||
    statsOpen ||
    calOpen ||
    historyOpen ||
    recapOpen ||
    whNoteOpen ||
    activityHubOpen ||
    pickerOpen ||
    deleteSheetOpen ||
    nuxOpen ||
    installAppOpen ||
    pickForMeOpen ||
    linkIdOpen ||
    wtwRegionOpen ||
    weeklyGoalOpen ||
    bulkListOpen ||
    relationAddOpen ||
    libraryFiltersOpen;
  const wasOpen = document.body.classList.contains("modal-open");

  if (anyOpen && !wasOpen) {
    lockedBodyScrollY = window.scrollY || window.pageYOffset || 0;
    document.body.style.top = `-${lockedBodyScrollY}px`;
    document.body.classList.add("modal-open");
  } else if (!anyOpen && wasOpen) {
    const prevBehavior = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = "auto";
    document.body.classList.remove("modal-open");
    document.body.style.top = "";
    window.scrollTo(0, lockedBodyScrollY);
    document.documentElement.style.scrollBehavior = prevBehavior;
  }
}

function resyncSheetViewportAfterKeyboard() {
  if (entrySheetBackdrop.classList.contains("hidden")) return;
  const activeEl = document.activeElement;
  const isFormFieldFocused =
    activeEl &&
    entrySheetBackdrop.contains(activeEl) &&
    (activeEl.tagName === "INPUT" || activeEl.tagName === "SELECT" || activeEl.tagName === "TEXTAREA");
  if (!isFormFieldFocused) {
    window.scrollTo(0, 0);
  }
}

entrySheetBackdrop.addEventListener("focusout", () => {
  setTimeout(resyncSheetViewportAfterKeyboard, 60);
});

if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", () => {
    setTimeout(resyncSheetViewportAfterKeyboard, 60);
  });
}

let toastTimeout = null;
function showToast(msg) {
  const clean = String(msg || "").trim();
  if (!clean) {
    toastBanner.textContent = "";
    toastBanner.classList.add("hidden");
    return;
  }
  toastBanner.textContent = clean;
  toastBanner.classList.remove("hidden");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toastBanner.classList.add("hidden"), 2800);
}

let undoToastTimer = null;
function showUndoToast(message, onUndo, durationMs = 4500) {
  const existing = document.getElementById("undoToast");
  if (existing) existing.remove();
  if (undoToastTimer) {
    clearTimeout(undoToastTimer);
    undoToastTimer = null;
  }

  const toast = document.createElement("div");
  toast.id = "undoToast";
  toast.className = "undo-toast";

  const text = document.createElement("span");
  text.className = "undo-toast-text";
  text.textContent = message;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "undo-toast-btn";
  btn.textContent = "Undo";
  btn.addEventListener("click", async () => {
    clearTimeout(undoToastTimer);
    undoToastTimer = null;
    toast.classList.remove("is-visible");
    setTimeout(() => toast.remove(), 180);
    if (typeof onUndo === "function") await onUndo();
  });

  toast.appendChild(text);
  toast.appendChild(btn);
  document.body.appendChild(toast);

  requestAnimationFrame(() => toast.classList.add("is-visible"));

  undoToastTimer = setTimeout(() => {
    toast.classList.remove("is-visible");
    setTimeout(() => toast.remove(), 180);
  }, durationMs);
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
// 5. URL UPSCALING, TIMESTAMP & CATEGORY HELPERS
// ==========================================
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

// Instant CDN URL upgrade for legacy 1.0.3 low-res thumbnails without losing progress
function upgradePosterUrl(url) {
  let clean = secureUrl(url);
  if (!clean) return "";
  if (clean.includes("static.tvmaze.com/uploads/images/")) {
    clean = clean.replace(/\/medium_portrait\//i, "/original_portrait/");
  } else if (clean.includes("media-amazon.com/images/")) {
    clean = clean.replace(/\._V1_.*\.jpg$/i, "._V1_QL80_UX600_.jpg");
  } else if (clean.includes("mzstatic.com/image/")) {
    clean = clean.replace(/\/\d+x\d+bb\./i, "/600x900bb.");
  }
  return clean;
}

// Structured HH:MM:SS formatter (numeric keypad, max 6 digits, blank if untouched)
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
  if (!digits) return "";
  const padded = digits.padStart(6, "0");
  const hh = padded.slice(0, 2);
  const mm = String(Math.min(59, Number(padded.slice(2, 4)))).padStart(2, "0");
  const ss = String(Math.min(59, Number(padded.slice(4, 6)))).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

function getEffectiveTimestamp(raw) {
  return normalizeTimestamp(raw);
}

timestampInput.addEventListener("input", (e) => {
  e.target.value = formatTimestampDigits(e.target.value);
});

timestampInput.addEventListener("blur", (e) => {
  e.target.value = normalizeTimestamp(e.target.value);
});

function isReadingCategory(category) {
  return category === "Comic";
}

function normalizeStatusForCategory(status, category) {
  const isComic = category === "Comic";
  if (isComic) {
    if (status === "Watching") return "Reading";
    if (status === "Plan to Watch") return "Plan to Read";
    return READING_STATUSES.includes(status) ? status : "Reading";
  }
  if (status === "Reading") return "Watching";
  if (status === "Plan to Read") return "Plan to Watch";
  return VIDEO_STATUSES.includes(status) ? status : "Watching";
}

function populateFormStatuses(category, selectedVal = "") {
  const list = isReadingCategory(category) ? READING_STATUSES : VIDEO_STATUSES;
  const normalizedSelected = normalizeStatusForCategory(selectedVal || list[0], category);
  if (statusSelectValueInput) statusSelectValueInput.value = normalizedSelected;
  if (statusSelectLabel) statusSelectLabel.textContent = normalizedSelected;
}

function parsePositiveIntOrNull(val) {
  const n = parseInt(val, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function syncStepperCapsUI() {
  const manualCap = parsePositiveIntOrNull(manualTotalInput.value);
  const apiCap = parsePositiveIntOrNull(selectedApiTotalEpisodes.value);
  const maxEp = manualCap || parsePositiveIntOrNull(selectedTotalEpisodes.value);
  const maxSea = parsePositiveIntOrNull(selectedMaxSeasons.value);

  if (maxSea) {
    seasonInput.max = String(maxSea);
    seasonTotalLabel.textContent = `/${maxSea}`;
    const curSea = Math.max(1, parseInt(seasonInput.value, 10) || 1);
    if (curSea > maxSea) seasonInput.value = String(maxSea);
    const seaAtCap = curSea >= maxSea;
    stepSeasonPlusBtn.disabled = false;
    stepSeasonPlusBtn.setAttribute("aria-disabled", String(seaAtCap));
    stepSeasonPlusBtn.classList.toggle("is-cap-locked", seaAtCap);
  } else {
    seasonInput.removeAttribute("max");
    seasonTotalLabel.textContent = "/?";
    stepSeasonPlusBtn.disabled = false;
    stepSeasonPlusBtn.setAttribute("aria-disabled", "false");
    stepSeasonPlusBtn.classList.remove("is-cap-locked");
  }

  if (maxEp) {
    episodeInput.max = String(maxEp);
    episodeTotalLabel.textContent = `/${maxEp}`;
    const curEp = Math.max(1, parseInt(episodeInput.value, 10) || 1);
    if (curEp > maxEp) episodeInput.value = String(maxEp);
    const epAtCap = curEp >= maxEp;
    stepEpisodePlusBtn.disabled = false;
    stepEpisodePlusBtn.setAttribute("aria-disabled", String(epAtCap));
    stepEpisodePlusBtn.classList.toggle("is-cap-locked", epAtCap);
  } else {
    episodeInput.removeAttribute("max");
    episodeTotalLabel.textContent = "/?";
    stepEpisodePlusBtn.disabled = false;
    stepEpisodePlusBtn.setAttribute("aria-disabled", "false");
    stepEpisodePlusBtn.classList.remove("is-cap-locked");
  }

  if (resetApiCapBtn) {
    if (apiCap && manualCap && manualCap !== apiCap) {
      resetApiCapBtn.textContent = `API: ${apiCap} ↺`;
      resetApiCapBtn.classList.remove("hidden");
    } else {
      resetApiCapBtn.classList.add("hidden");
    }
  }
}

if (resetApiCapBtn) {
  resetApiCapBtn.addEventListener("click", () => {
    const apiCap = parsePositiveIntOrNull(selectedApiTotalEpisodes.value);
    if (!apiCap) return;
    manualTotalInput.value = String(apiCap);
    selectedTotalEpisodes.value = String(apiCap);
    const curEp = Math.max(1, parseInt(episodeInput.value, 10) || 1);
    if (curEp > apiCap) episodeInput.value = String(apiCap);
    syncStepperCapsUI();
    showToast(`Cap reset to ${apiCap}`);
  });
}

function applyCategoryLayout(category, preserveStatus = false) {
  activeCategory = category;

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.category === category);
  });

  const currentStatus = preserveStatus ? (statusSelectValueInput ? statusSelectValueInput.value : "") : "";
  populateFormStatuses(category, currentStatus);

  if (category === "Anime") {
    titleInput.placeholder = "Search Anime title...";
    seasonGroup.classList.add("hidden");
    episodeGroup.classList.remove("hidden");
    episodeLabel.textContent = "Episodes";
    metaInputsRow.classList.remove("hidden", "single-col");
    timestampGroup.classList.remove("hidden");
    manualTotalGroup.classList.remove("hidden");
    manualTotalLabel.textContent = "Total Eps (cap)";
    notesInput.placeholder = "Arc, sub/dub, platform, or reminder...";
  } else if (category === "Series" || category === "K-Drama") {
    titleInput.placeholder = `Search ${category} title...`;
    seasonGroup.classList.remove("hidden");
    episodeGroup.classList.remove("hidden");
    episodeLabel.textContent = "Episodes";
    metaInputsRow.classList.remove("hidden", "single-col");
    timestampGroup.classList.remove("hidden");
    manualTotalGroup.classList.remove("hidden");
    manualTotalLabel.textContent = "Season Eps (cap)";
    notesInput.placeholder = "Season notes, platform, or reminder...";
  } else if (category === "Movie") {
    titleInput.placeholder = "Search Movie title...";
    seasonGroup.classList.add("hidden");
    episodeGroup.classList.add("hidden");
    metaInputsRow.classList.remove("hidden");
    metaInputsRow.classList.add("single-col");
    timestampGroup.classList.remove("hidden");
    manualTotalGroup.classList.add("hidden");
    notesInput.placeholder = "Language, platform, or reminder...";
  } else if (category === "Comic") {
    const isNovel = false;
    titleInput.placeholder = isNovel ? "Search Light Novel / Web Novel..." : "Search Manga / Manhwa / Comic...";
    seasonGroup.classList.add("hidden");
    episodeGroup.classList.remove("hidden");
    episodeLabel.textContent = isNovel ? "Volumes / Ch" : "Chapters";
    metaInputsRow.classList.remove("hidden");
    metaInputsRow.classList.add("single-col");
    timestampGroup.classList.add("hidden");
    manualTotalGroup.classList.remove("hidden");
    manualTotalLabel.textContent = isNovel ? "Total Vol/Ch (cap)" : "Total Ch (cap)";
    notesInput.placeholder = isNovel ? "Translator, platform, or arc..." : "Site, translation group, or arc...";
  }

  syncStepperCapsUI();
}

categoryTabs.addEventListener("click", (e) => {
  const btn = e.target.closest(".tab-btn");
  if (!btn) return;
  hideSuggestions();
  selectedTotalEpisodes.value = "";
  selectedApiTotalEpisodes.value = "";
  selectedMaxSeasons.value = "";
  activeSeasonEpisodesMap = null;
  applyCategoryLayout(btn.dataset.category, true);
  if (titleInput.value.trim().length >= 2) {
    triggerAutocompleteSearch(titleInput.value.trim());
  }
});

stepSeasonPlusBtn.addEventListener("click", () => {
  const maxSea = parsePositiveIntOrNull(selectedMaxSeasons.value);
  let nextSea = (parseInt(seasonInput.value, 10) || 1) + 1;
  if (maxSea && nextSea > maxSea) nextSea = maxSea;
  seasonInput.value = String(nextSea);
  episodeInput.value = "1";
  if (activeSeasonEpisodesMap && activeSeasonEpisodesMap[nextSea]) {
    const sEps = activeSeasonEpisodesMap[nextSea];
    selectedTotalEpisodes.value = String(sEps);
    selectedApiTotalEpisodes.value = String(sEps);
    manualTotalInput.value = String(sEps);
  }
  syncStepperCapsUI();
});

stepEpisodePlusBtn.addEventListener("click", () => {
  const maxEp =
    parsePositiveIntOrNull(manualTotalInput.value) ||
    parsePositiveIntOrNull(selectedTotalEpisodes.value);
  const curEp = Math.max(1, parseInt(episodeInput.value, 10) || 1);
  if (maxEp && curEp >= maxEp) {
    syncStepperCapsUI();
    return;
  }
  const nextEp = maxEp ? Math.min(maxEp, curEp + 1) : curEp + 1;
  episodeInput.value = String(nextEp);
  if (maxEp && nextEp === maxEp && activeCategory !== "Movie") {
    if (statusSelectValueInput) statusSelectValueInput.value = "Completed";
    if (statusSelectLabel) statusSelectLabel.textContent = "Completed";
  }
  syncStepperCapsUI();
});

seasonInput.addEventListener("input", () => {
  const sNum = Math.max(1, parseInt(seasonInput.value, 10) || 1);
  if (activeSeasonEpisodesMap && activeSeasonEpisodesMap[sNum]) {
    const sEps = activeSeasonEpisodesMap[sNum];
    selectedTotalEpisodes.value = String(sEps);
    selectedApiTotalEpisodes.value = String(sEps);
    manualTotalInput.value = String(sEps);
  }
  syncStepperCapsUI();
});

episodeInput.addEventListener("input", () => {
  const maxEp =
    parsePositiveIntOrNull(manualTotalInput.value) ||
    parsePositiveIntOrNull(selectedTotalEpisodes.value);
  const rawVal = parseInt(episodeInput.value, 10);
  if (maxEp && Number.isFinite(rawVal) && rawVal > maxEp) {
    episodeInput.value = String(maxEp);
    showToast(`Max is ${maxEp} — update Total cap field to increase`);
  }
  syncStepperCapsUI();
});

manualTotalInput.addEventListener("input", () => {
  const newCap = parsePositiveIntOrNull(manualTotalInput.value);
  if (!newCap) {
    selectedTotalEpisodes.value = "";
  }
  syncStepperCapsUI();
});

// ==========================================
// 6. STORAGE, MIGRATION & CLOUD SYNC
// ==========================================
function upgradeLoadedEntries(list) {
  let changed = false;
  const upgraded = (Array.isArray(list) ? list : []).map((item) => {
    if (!item || typeof item !== "object") return item;
    const betterPoster = upgradePosterUrl(item.poster);
    const itemLists = Array.isArray(item.lists) ? [...new Set(item.lists.map(cleanListName).filter(Boolean))] : [];
    const rawTs = isReadingCategory(item.category) ? "" : getEffectiveTimestamp(item.timestamp);
    const cleanTs = rawTs === "00:00:00" ? "" : rawTs;
    if (betterPoster !== (item.poster || "") || cleanTs !== (item.timestamp || "") || JSON.stringify(itemLists) !== JSON.stringify(item.lists || [])) {
      changed = true;
      return {
        ...item,
        poster: betterPoster,
        timestamp: cleanTs,
        lists: itemLists
      };
    }
    return item;
  });
  return { upgraded, changed };
}

function getCloudCacheKey(uid) {
  return `${CLOUD_CACHE_PREFIX}${uid}`;
}

const damagedStorageKeys = new Set();

function preserveDamagedData(storageKey, raw) {
  damagedStorageKeys.add(storageKey);
  const backupKey = `${storageKey}_damaged_${Date.now()}`;
  let kept = false;
  try {
    const exists = Object.keys(localStorage).some(
      (k) => k.startsWith(`${storageKey}_damaged_`) && localStorage.getItem(k) === raw
    );
    if (!exists) localStorage.setItem(backupKey, raw);
    kept = true;
  } catch {}
  setTimeout(async () => {
    const choice = await showDarkDialog({
      title: "Saved Library Is Damaged",
      message: "The library saved on this device could not be read. Download a copy of it before adding or changing titles.",
      buttons: [
        { label: "Close", value: false, variant: "btn-secondary" },
        { label: "Download Copy", value: true, variant: "btn-primary" }
      ]
    });
    if (!choice) return;
    const url = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "media-tracker-damaged-data.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 0);
  return kept;
}

const unwritableStorageKeys = new Set();

function loadEntriesFromKey(storageKey) {
  let raw = null;
  try {
    raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error("Saved library is not a list");
    const { upgraded, changed } = upgradeLoadedEntries(parsed);
    if (changed) saveEntriesToKey(storageKey, upgraded);
    return upgraded;
  } catch (err) {
    console.warn("Local storage read error:", err);
    // Never overwrite damaged data unless a copy of it was kept
    if (raw && !damagedStorageKeys.has(storageKey) && !preserveDamagedData(storageKey, raw)) {
      unwritableStorageKeys.add(storageKey);
    }
    return [];
  }
}

function saveEntriesToKey(storageKey, list) {
  try {
    if (unwritableStorageKeys.has(storageKey)) throw new Error("Damaged data has no backup copy");
    localStorage.setItem(storageKey, JSON.stringify(list));
  } catch (err) {
    console.warn("Local storage save error:", err);
    // Delayed so a "Saved" message does not replace this warning
    setTimeout(() => showToast("Couldn't save on this device. Export a backup now."), 600);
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
  const existingTs = isReadingCategory(existing.category) ? "" : getEffectiveTimestamp(existing.timestamp);
  const incomingTs = isReadingCategory(incoming.category) ? "" : getEffectiveTimestamp(incoming.timestamp);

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
      : isReadingCategory(item.category)
      ? `Ch ${item.episode ?? 1}`
      : `Ep ${item.episode ?? 1}`;
  const seasonLabel =
    item.category === "Series" || item.category === "K-Drama" ? `S${item.season || 1}` : "";
  const ts = isReadingCategory(item.category) ? "" : getEffectiveTimestamp(item.timestamp);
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
      const mergedLists = [...new Set([...(existing.lists || []), ...(guestItem.lists || [])])];
      if (mergedLists.length !== (existing.lists || []).length) { working[existingIdx] = { ...existing, lists: mergedLists }; didChange = true; }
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
        poster: upgradePosterUrl(guestItem.poster || existing.poster || ""),
        externalId: guestItem.externalId || existing.externalId || "",
        totalEpisodes: guestItem.totalEpisodes ?? existing.totalEpisodes ?? null,
        maxSeasons: guestItem.maxSeasons ?? existing.maxSeasons ?? null,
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

function getOutboxKey(uid) {
  return `${OUTBOX_PREFIX}${uid}`;
}

function hasPendingOutbox(uid) {
  if (!uid) return false;
  try {
    return localStorage.getItem(getOutboxKey(uid)) === "1";
  } catch {
    return false;
  }
}

function setPendingOutbox(uid, pending) {
  if (!uid) return;
  try {
    if (pending) {
      localStorage.setItem(getOutboxKey(uid), "1");
    } else {
      localStorage.removeItem(getOutboxKey(uid));
    }
  } catch {
    // ignore storage quota edge cases
  }
}

function updateSyncBadgeState(pending = false) {
  if (!currentUser) {
    syncStatusBadge.textContent = "Guest Mode";
    syncStatusBadge.className = "sync-badge guest";
    return;
  }
  if (pending || !navigator.onLine) {
    syncStatusBadge.textContent = "Sync Pending";
    syncStatusBadge.className = "sync-badge guest";
  } else {
    syncStatusBadge.textContent = "Cloud Synced";
    syncStatusBadge.className = "sync-badge synced";
  }
}

let isFlushingOutbox = false;
let cloudReady = false;
let cloudWriteSeq = 0;
let stopCloudListener = null;

let lastPushedCloudHash = "";

// Firestore write promises don't settle while offline, so never wait on them for long.
// The pending flag clears only when the newest full write is confirmed by the server.
function pushCloud(uid, payloadEntries, payloadLists, waitMs = 1500, opts = {}) {
  const safeEntries = Array.isArray(payloadEntries) ? payloadEntries : [];
  const safeLists = Array.isArray(payloadLists) ? payloadLists : [];

  if (safeEntries.length > 2000 || safeLists.length > 100) {
    console.warn("Cloud push skipped: exceeds Firestore rule limits", {
      entries: safeEntries.length,
      customLists: safeLists.length
    });
    if (currentUser && currentUser.uid === uid) {
      showToast("Export JSON: exceeds Firestore sync cap");
    }
    return Promise.resolve(false);
  }

  const hash = stableStringify({ e: safeEntries, l: safeLists, u: currentUsername || "" });
  if (!opts.force && hash === lastPushedCloudHash && !hasPendingOutbox(uid)) {
    return Promise.resolve(true);
  }

  setPendingOutbox(uid, true);
  const seq = ++cloudWriteSeq;
  const write = setDoc(
    doc(db, "users", uid),
    {
      username: currentUsername || currentUser.email,
      entries: safeEntries,
      customLists: safeLists,
      updatedAt: Date.now()
    },
    { merge: true }
  ).then(() => {
    if (seq === cloudWriteSeq) {
      lastPushedCloudHash = hash;
      setPendingOutbox(uid, false);
      if (currentUser && currentUser.uid === uid) updateSyncBadgeState(false);
    }
    return true;
  }).catch((err) => {
    console.error("Firestore save failed:", err);
    if (currentUser && currentUser.uid === uid) updateSyncBadgeState(true);
    return false;
  });
  if (!navigator.onLine) {
    updateSyncBadgeState(true);
    return Promise.resolve(false);
  }
  return Promise.race([write, new Promise((r) => setTimeout(() => r(false), waitMs))]);
}

function stableStringify(value) {
  return JSON.stringify(value, (key, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]]))
      : v
  );
}

// Keeps an open app up to date with changes made on other devices
function startCloudListener(uid) {
  stopCloudSync();
  cloudReady = true;
  stopCloudListener = onSnapshot(doc(db, "users", uid), (snap) => {
    if (!currentUser || currentUser.uid !== uid || !snap.exists()) return;
    if (snap.metadata.hasPendingWrites || snap.metadata.fromCache || hasPendingOutbox(uid)) return;
    const data = snap.data();
    if (!Array.isArray(data.entries)) return;
    const { upgraded } = upgradeLoadedEntries(data.entries);
    const remoteLists = Array.isArray(data.customLists)
      ? [...new Set(data.customLists.map(cleanListName).filter(Boolean))]
      : customLists;
    if (stableStringify(upgraded) === stableStringify(entries) && stableStringify(remoteLists) === stableStringify(customLists)) return;

    // Cloud differs from this device's last upload, so the next save must be sent
    lastPushedCloudHash = "";

    // Update existing objects in place so open sheets and Undo keep working
    const byId = new Map(entries.map((x) => [x.id, x]));
    entries = upgraded.map((remote) => {
      const local = byId.get(remote.id);
      if (!local) return remote;
      Object.keys(local).forEach((k) => { if (!(k in remote)) delete local[k]; });
      return Object.assign(local, remote);
    });
    if (typeof resetWhBaseline === "function") resetWhBaseline();
    customLists = remoteLists;
    if (activeListFilter && !customLists.includes(activeListFilter)) {
      activeListFilter = "";
      if (libraryHeading) libraryHeading.textContent = "Your Library";
    }
    saveCloudCache(uid, entries);
    saveCustomListsLocal();
    renderCustomListNav();
    renderAll();
  }, (err) => console.warn("Live sync unavailable:", err));
}

function stopCloudSync() {
  if (stopCloudListener) stopCloudListener();
  stopCloudListener = null;
  cloudReady = false;
}

async function flushOutboxIfNeeded(silent = false) {
  if (isFlushingOutbox) return false;
  if (!currentUser || !firebaseReady || !db) return false;
  const uid = currentUser.uid;
  if (!hasPendingOutbox(uid)) return true;
  if (!navigator.onLine) {
    updateSyncBadgeState(true);
    return false;
  }

  isFlushingOutbox = true;
  try {
    const cachedEntries = loadCloudCache(uid);
    if (damagedStorageKeys.has(getCloudCacheKey(uid))) {
      setPendingOutbox(uid, false);
      return false;
    }
    const payloadEntries = cachedEntries.length || entries.length === 0 ? cachedEntries : entries;
    // customLists may not be loaded yet at startup, so read the saved copy
    const ok = await pushCloud(uid, payloadEntries, loadCustomLists(uid), 4000);
    if (ok && !silent) showToast("Offline changes synced to cloud!");
    return ok;
  } finally {
    isFlushingOutbox = false;
  }
}

window.addEventListener("online", () => {
  flushOutboxIfNeeded(false);
});

window.addEventListener("offline", () => {
  if (currentUser) updateSyncBadgeState(true);
});

async function persistEntries(opts = {}) {
  let _whCreatedIds = [];
  try {
    if (typeof _whDiffAndLog === "function") {
      _whCreatedIds = _whDiffAndLog(opts) || [];
    }
  } catch {}
  if (currentUser && firebaseReady && db) {
    const uid = currentUser.uid;
    saveCloudCache(uid, entries);
    const ok = await pushCloud(uid, entries, customLists);
    if (!ok && !navigator.onLine) showToast("Saved offline — will sync");
  } else {
    saveLocalEntries(entries);
  }
  return _whCreatedIds;
}

// ==========================================
// 7. FRANCHISE-AWARE DUPLICATE DETECTION
// ==========================================
function normalizeTitle(str) {
  const raw = String(str || "").normalize("NFC").toLowerCase().trim();
  const clean = raw
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return clean || raw;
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

/* ===== v0.9.67: English / Romaji Title Preference Helpers ===== */
function getPreferredTitleLanguage() {
  return (typeof appPrefs !== "undefined" && appPrefs.titleLanguage === "romaji") ? "romaji" : "english";
}

function pickDisplayTitle(titleEnglish, titleRomaji, fallback = "", langOverride = "") {
  const lang = langOverride || getPreferredTitleLanguage();
  const en = String(titleEnglish || "").trim();
  const ro = String(titleRomaji || "").trim();
  const fb = String(fallback || "").trim();
  if (lang === "romaji") return ro || en || fb;
  return en || ro || fb;
}

function entryMatchesTitleQuery(item, q) {
  if (!q) return true;
  if (!item) return false;
  const hay = [item.title, item.titleEnglish, item.titleRomaji]
    .filter(Boolean)
    .map((s) => String(s).toLowerCase());
  return hay.some((s) => s.includes(q));
}

function getEntryAllNormalizedTitles(obj) {
  if (!obj) return [];
  const raw = [obj.title, obj.titleEnglish, obj.titleRomaji].filter(Boolean);
  const out = [];
  const seen = new Set();
  raw.forEach((t) => {
    const n = normalizeTitle(t);
    if (n && !seen.has(n)) {
      seen.add(n);
      out.push(n);
    }
  });
  return out;
}

function parseExternalProviderId(extId) {
  const s = String(extId || "").trim();
  if (!s) return null;
  let m = s.match(/^mal_(?:manga_)?(\d+)$/i);
  if (m) return { provider: "mal", id: Number(m[1]) };
  m = s.match(/^anilist(?:_manga)?[:_](\d+)$/i);
  if (m) return { provider: "anilist", id: Number(m[1]) };
  return null;
}

function applyTitleLanguageToEntry(item, langOverride = "") {
  if (!item) return false;
  const isAnimeOrComic = item.category === "Anime" || item.category === "Comic";
  const hasDual = Boolean(item.titleEnglish || item.titleRomaji);
  if (!isAnimeOrComic && !hasDual) return false;
  const target = pickDisplayTitle(item.titleEnglish, item.titleRomaji, item.title, langOverride);
  if (target && target !== item.title) {
    item.title = target;
    return true;
  }
  return false;
}

function applyTitleLanguageToAllEntries(langOverride = "") {
  let changedCount = 0;
  entries.forEach((item) => {
    if (applyTitleLanguageToEntry(item, langOverride)) changedCount++;
  });
  return changedCount;
}

let isSyncingTitles = false;

async function fetchAniListBatchByIds(ids, idField, mediaType) {
  const gql = `query ($ids: [Int], $type: MediaType) {
    Page(page: 1, perPage: 50) {
      media(${idField}: $ids, type: $type) {
        id idMal isAdult
        title { english romaji }
        seasonYear startDate { year }
        format episodes chapters duration status genres
        coverImage { extraLarge large medium }
      }
    }
  }`;
  const resp = await fetchWithTimeout("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query: gql, variables: { ids, type: mediaType } })
  }, 9000);
  if (!resp.ok) throw new Error(`AniList batch failed (${resp.status})`);
  const json = await resp.json();
  return json?.data?.Page?.media || [];
}

async function fetchAniListSingleByTitle(queryTitle, mediaType) {
  const formatFilter = mediaType === "MANGA" ? ", format_not_in: [NOVEL]" : "";
  const gql = `query ($search: String, $type: MediaType) {
    Page(page: 1, perPage: 5) {
      media(search: $search, type: $type${formatFilter}) {
        id idMal isAdult
        title { english romaji }
        seasonYear startDate { year }
        format episodes chapters duration status genres
        coverImage { extraLarge large medium }
      }
    }
  }`;
  const resp = await fetchWithTimeout("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query: gql, variables: { search: queryTitle, type: mediaType } })
  }, 7000);
  if (!resp.ok) return null;
  const json = await resp.json();
  const list = json?.data?.Page?.media || [];
  if (!list.length) return null;
  const normQ = normalizeTitle(queryTitle);
  return (
    list.find((m) => normalizeTitle(m.title?.romaji) === normQ || normalizeTitle(m.title?.english) === normQ) ||
    list[0]
  );
}

function mergeAniListNodeIntoEntry(item, node, lang) {
  if (!item || !node) return false;
  let changed = false;
  const en = String(node.title?.english || "").trim();
  const ro = String(node.title?.romaji || "").trim();

  if (en && item.titleEnglish !== en) {
    item.titleEnglish = en;
    changed = true;
  }
  if (ro && item.titleRomaji !== ro) {
    item.titleRomaji = ro;
    changed = true;
  }
  const preferred = pickDisplayTitle(item.titleEnglish || en, item.titleRomaji || ro, item.title, lang);
  if (preferred && preferred !== item.title) {
    item.title = preferred;
    changed = true;
  }

  const isComic = item.category === "Comic";
  const poster = upgradePosterUrl(node.coverImage?.extraLarge || node.coverImage?.large || node.coverImage?.medium || "");
  if (poster && !item.poster) {
    item.poster = poster;
    changed = true;
  }
  const extId = isComic
    ? (node.idMal ? `mal_manga_${node.idMal}` : `anilist_manga_${node.id}`)
    : (node.idMal ? `mal_${node.idMal}` : `anilist_${node.id}`);
  if (extId && !item.externalId) {
    item.externalId = extId;
    changed = true;
  }
  const totalCount = isComic
    ? (Number(node.chapters) > 0 ? Number(node.chapters) : null)
    : (String(node.format || "").toUpperCase() === "MOVIE" ? null : (Number(node.episodes) > 0 ? Number(node.episodes) : null));
  if (totalCount) {
    if (!item.apiTotalEpisodes) {
      item.apiTotalEpisodes = totalCount;
      changed = true;
    }
    const curTotal = parsePositiveIntOrNull(item.totalEpisodes);
    if (!curTotal || totalCount > curTotal) {
      item.totalEpisodes = totalCount;
      changed = true;
    }
  }
  if (Array.isArray(node.genres) && node.genres.length && (!Array.isArray(item.genres) || !item.genres.length)) {
    item.genres = node.genres.slice(0, 6);
    changed = true;
  }
  const yr = String(node.seasonYear || node.startDate?.year || "");
  if (yr && !item.releaseYear) {
    item.releaseYear = yr;
    changed = true;
  }
  const airSt = formatAniListStatus(node.status);
  if (airSt && !item.airStatus) {
    item.airStatus = airSt;
    changed = true;
  }
  if (!isComic && !parseDurationMinutes(item.runtime)) {
    const rt = parseDurationMinutes(node.duration);
    if (rt) {
      item.runtime = rt;
      changed = true;
    }
  }
  return changed;
}

async function enrichAnimeComicTitles(targetList, opts = {}) {
  if (isSyncingTitles) {
    showToast("Title sync already in progress...");
    return { updated: 0, translated: 0 };
  }
  const lang = opts.lang || getPreferredTitleLanguage();
  const candidates = (Array.isArray(targetList) ? targetList : entries).filter(
    (it) => it && (it.category === "Anime" || it.category === "Comic") && it.title
  );
  if (!candidates.length) {
    if (!opts.silent) showToast("No Anime or Comic entries to sync");
    return { updated: 0, translated: 0 };
  }

  isSyncingTitles = true;
  let updated = 0;
  let translated = 0;
  const matchedIds = new Set();

  try {
    // 1. Immediately swap any entries that already have the requested title cached
    candidates.forEach((it) => {
      if (applyTitleLanguageToEntry(it, lang)) {
        updated++;
        translated++;
      }
    });

    // 2. Partition remaining entries needing enrichment (missing titleEnglish or titleRomaji or poster)
    const needsLookup = candidates.filter((it) => {
      if (opts.forceAll) return true;
      return !it.titleEnglish || !it.titleRomaji || !it.poster;
    });

    for (const cat of ["Anime", "Comic"]) {
      const mediaType = cat === "Comic" ? "MANGA" : "ANIME";
      const group = needsLookup.filter((it) => it.category === cat);
      if (!group.length) continue;

      const byMal = new Map();
      const byAni = new Map();
      const byTitle = [];

      group.forEach((it) => {
        const parsed = parseExternalProviderId(it.externalId);
        if (parsed?.provider === "mal" && parsed.id > 0) {
          if (!byMal.has(parsed.id)) byMal.set(parsed.id, []);
          byMal.get(parsed.id).push(it);
        } else if (parsed?.provider === "anilist" && parsed.id > 0) {
          if (!byAni.has(parsed.id)) byAni.set(parsed.id, []);
          byAni.get(parsed.id).push(it);
        } else {
          byTitle.push(it);
        }
      });

      // Batch lookup by MAL ID (50 per request — ideal for LiveChart / MAL XML imports)
      const malIds = Array.from(byMal.keys());
      for (let i = 0; i < malIds.length; i += 50) {
        const chunk = malIds.slice(i, i + 50);
        if (!opts.silent) {
          showToast(`Syncing ${cat} titles (${Math.min(i + chunk.length, malIds.length)}/${malIds.length})...`);
        }
        try {
          const mediaList = await fetchAniListBatchByIds(chunk, "idMal_in", mediaType);
          mediaList.forEach((m) => {
            const items = byMal.get(Number(m.idMal)) || [];
            items.forEach((it) => {
              matchedIds.add(it.id);
              const before = it.title;
              if (mergeAniListNodeIntoEntry(it, m, lang)) {
                updated++;
                if (it.title !== before) translated++;
              }
            });
          });
        } catch {}
        if (i + 50 < malIds.length) await new Promise((r) => setTimeout(r, 450));
      }

      // Batch lookup by AniList ID (50 per request)
      const aniIds = Array.from(byAni.keys());
      for (let i = 0; i < aniIds.length; i += 50) {
        const chunk = aniIds.slice(i, i + 50);
        if (!opts.silent) {
          showToast(`Syncing ${cat} titles (${Math.min(i + chunk.length, aniIds.length)}/${aniIds.length})...`);
        }
        try {
          const mediaList = await fetchAniListBatchByIds(chunk, "id_in", mediaType);
          mediaList.forEach((m) => {
            const items = byAni.get(Number(m.id)) || [];
            items.forEach((it) => {
              matchedIds.add(it.id);
              const before = it.title;
              if (mergeAniListNodeIntoEntry(it, m, lang)) {
                updated++;
                if (it.title !== before) translated++;
              }
            });
          });
        } catch {}
        if (i + 50 < aniIds.length) await new Promise((r) => setTimeout(r, 450));
      }

      // Title-search fallback for entries without MAL/AniList IDs (e.g. CSV imports or manual adds)
      const unmatched = [
        ...byTitle,
        ...group.filter((it) => !matchedIds.has(it.id) && !byTitle.includes(it))
      ];
      for (let i = 0; i < unmatched.length; i++) {
        const it = unmatched[i];
        if (!opts.silent && (i === 0 || (i + 1) % 3 === 0 || i + 1 === unmatched.length)) {
          showToast(`Looking up ${cat} ${i + 1} of ${unmatched.length}...`);
        }
        try {
          const node = await fetchAniListSingleByTitle(it.titleRomaji || it.title, mediaType);
          if (node) {
            const before = it.title;
            if (mergeAniListNodeIntoEntry(it, node, lang)) {
              updated++;
              if (it.title !== before) translated++;
            }
          }
        } catch {}
        if (i + 1 < unmatched.length) await new Promise((r) => setTimeout(r, 420));
      }
    }

    if (updated > 0) {
      renderAll();
      await persistEntries({ silent: true });
    }

    if (!opts.silent) {
      const langLabel = lang === "romaji" ? "Romaji" : "English";
      if (translated > 0) {
        showToast(`Updated ${translated} title${translated === 1 ? "" : "s"} to ${langLabel}`);
      } else if (updated > 0) {
        showToast(`Synced metadata for ${updated} title${updated === 1 ? "" : "s"}`);
      } else {
        showToast(`All titles already match ${langLabel}`);
      }
    }
    return { updated, translated };
  } finally {
    isSyncingTitles = false;
  }
}

function findMatchingEntry(candidate, excludeId = "") {
  const normNewList = getEntryAllNormalizedTitles(candidate);
  const normNew = normNewList[0] || normalizeTitle(candidate.title);
  const baseNew = extractFranchiseBase(candidate.title);
  const candExt = parseExternalProviderId(candidate.externalId);

  for (const item of entries) {
    if (excludeId && item.id === excludeId) continue;
    if (item.category !== candidate.category) continue;

    if (candidate.externalId && item.externalId && candidate.externalId === item.externalId) {
      return { match: item, reason: "exact" };
    }
    if (candExt) {
      const itemExt = parseExternalProviderId(item.externalId);
      if (itemExt && itemExt.provider === candExt.provider && itemExt.id === candExt.id) {
        return { match: item, reason: "exact" };
      }
    }

    const normExistingList = getEntryAllNormalizedTitles(item);
    if (normNewList.some((n) => normExistingList.includes(n))) {
      return { match: item, reason: "exact" };
    }

    const normExisting = normExistingList[0] || normalizeTitle(item.title);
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
// 8. AUTOCOMPLETE & METADATA HYDRATION
// ==========================================
const SEARCH_TIMEOUT_MS = 3200;
const SEARCH_CACHE_LIMIT = 60;
const searchCache = new Map();
const showSeasonsCache = new Map();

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
  metaEl.textContent = "No poster • uncapped unless set in Total field";

  info.appendChild(titleEl);
  info.appendChild(metaEl);
  row.appendChild(info);

  row.addEventListener("mousedown", (e) => e.preventDefault());
  row.addEventListener("click", (e) => {
    e.preventDefault();
    if (didScrollSuggestionList) {
      didScrollSuggestionList = false;
      return;
    }
    selectedPoster.value = "";
    selectedExternalId.value = "";
    selectedTotalEpisodes.value = "";
    selectedApiTotalEpisodes.value = "";
    selectedMaxSeasons.value = "";
    activeSeasonEpisodesMap = null;
    clearSelectedMetaDraft();
    syncStepperCapsUI();
    hideSuggestions();
    titleInput.blur();
  });

  suggestionsList.appendChild(row);
  suggestionsList.classList.remove("hidden");
}

async function fetchTVMazeSeasonsMetadata(tvmazeId) {
  if (!tvmazeId) return null;
  if (showSeasonsCache.has(tvmazeId)) return showSeasonsCache.get(tvmazeId);
  try {
    const controller = new AbortController();
    const seasons = await fetchJSON(
      `https://api.tvmaze.com/shows/${encodeURIComponent(tvmazeId)}/seasons`,
      controller.signal,
      {},
      2200
    );
    if (!Array.isArray(seasons) || !seasons.length) return null;
    const epMap = {};
    let maxSeasonNum = 0;
    seasons.forEach((s) => {
      const num = Number(s.number);
      if (num > 0) {
        if (num > maxSeasonNum) maxSeasonNum = num;
        if (Number(s.episodeOrder) > 0) {
          epMap[num] = Number(s.episodeOrder);
        }
      }
    });
    const result = {
      maxSeasons: maxSeasonNum || seasons.length,
      epMap
    };
    showSeasonsCache.set(tvmazeId, result);
    return result;
  } catch {
    return null;
  }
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

    row.addEventListener("mousedown", (e) => e.preventDefault());
    row.addEventListener("click", async (e) => {
      e.preventDefault();
      if (didScrollSuggestionList) {
        didScrollSuggestionList = false;
        return;
      }
      if (item.isMovie && activeCategory === "Anime") {
        applyCategoryLayout("Movie", true);
        showToast("Switched to Movie category");
      }

      const hdPoster = upgradePosterUrl(item.poster);
      titleInput.value = item.title;
      selectedPoster.value = hdPoster;
      selectedExternalId.value = item.externalId || "";
      selectedTotalEpisodes.value = item.totalEpisodes ? String(item.totalEpisodes) : "";
      selectedApiTotalEpisodes.value = item.totalEpisodes ? String(item.totalEpisodes) : "";
      selectedMaxSeasons.value = "";
      activeSeasonEpisodesMap = null;
      manualTotalInput.value = item.totalEpisodes ? String(item.totalEpisodes) : "";
      setSelectedMetaDraftFromObj(item, activeCategory);

      if (hdPoster) {
        sheetCoverPreview.src = hdPoster;
        sheetCoverPreview.classList.remove("hidden");
      }

      hideSuggestions();
      titleInput.blur();
      syncStepperCapsUI();

      if (activeCategory === "Anime" && !item.isMovie && !item.totalEpisodes) {
        const ctrl = new AbortController();
        const fallbackEps = await fetchJikanAnimeEpisodeFallback(item.title, ctrl.signal);
        if (fallbackEps && titleInput.value === item.title) {
          selectedTotalEpisodes.value = String(fallbackEps);
          selectedApiTotalEpisodes.value = String(fallbackEps);
          if (!manualTotalInput.value) {
            manualTotalInput.value = String(fallbackEps);
          }
          syncStepperCapsUI();
        }
      }

      if (
        (activeCategory === "Series" || activeCategory === "K-Drama") &&
        String(item.externalId || "").startsWith("tvmaze_")
      ) {
        const tvId = item.externalId.replace("tvmaze_", "");
        const seasonMeta = await fetchTVMazeSeasonsMetadata(tvId);
        if (seasonMeta && selectedExternalId.value === item.externalId) {
          selectedMaxSeasons.value = String(seasonMeta.maxSeasons);
          activeSeasonEpisodesMap = seasonMeta.epMap;
          const sNum = Math.max(1, parseInt(seasonInput.value, 10) || 1);
          if (seasonMeta.epMap[sNum]) {
            selectedTotalEpisodes.value = String(seasonMeta.epMap[sNum]);
            selectedApiTotalEpisodes.value = String(seasonMeta.epMap[sNum]);
            manualTotalInput.value = String(seasonMeta.epMap[sNum]);
          }
          syncStepperCapsUI();
        }
      }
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
  const nsfwMode = (typeof appPrefs !== "undefined" && appPrefs.nsfwMode) || "off";
  const isAdultArg = nsfwMode === "include" ? "" : ", isAdult: false";
  const gql = `query ($search: String) {
    Page(perPage: 8) {
      media(search: $search, type: ANIME${isAdultArg}) {
        id idMal isAdult title { english romaji } seasonYear startDate { year } format episodes duration status genres
        coverImage { extraLarge large medium }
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
      const totalEp = !isMovie && Number(m.episodes) > 0 ? Number(m.episodes) : null;
      const titleEnglish = String(m.title?.english || "").trim();
      const titleRomaji = String(m.title?.romaji || "").trim();
      return {
        title: pickDisplayTitle(titleEnglish, titleRomaji),
        titleEnglish,
        titleRomaji,
        poster: upgradePosterUrl(m.coverImage?.extraLarge || m.coverImage?.large || m.coverImage?.medium),
        externalId: m.idMal ? `mal_${m.idMal}` : `anilist_${m.id}`,
        totalEpisodes: totalEp,
        isMovie,
        isAdult: Boolean(m.isAdult),
        genres: Array.isArray(m.genres) ? m.genres.slice(0, 6) : [],
        releaseYear: String(m.seasonYear || m.startDate?.year || ""),
        airStatus: formatAniListStatus(m.status),
        runtime: parseDurationMinutes(m.duration),
        meta: [
          m.format ? String(m.format).replace(/_/g, " ") : "",
          m.seasonYear,
          totalEp ? `${totalEp} eps` : ""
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
      const totalEp = !isMovie && Number(attr.episodeCount) > 0 ? Number(attr.episodeCount) : null;
      const titleEnglish = String(attr.titles?.en || "").trim();
      const titleRomaji = String(attr.titles?.en_jp || attr.canonicalTitle || "").trim();
      return {
        title: pickDisplayTitle(titleEnglish, titleRomaji, attr.canonicalTitle || ""),
        titleEnglish,
        titleRomaji,
        poster: upgradePosterUrl(attr.posterImage?.large || attr.posterImage?.medium),
        externalId: `kitsu_${a.id}`,
        totalEpisodes: totalEp,
        isMovie,
        releaseYear: attr.startDate ? String(attr.startDate).slice(0, 4) : "",
        airStatus: formatKitsuStatus(attr.status),
        runtime: parseDurationMinutes(attr.episodeLength),
        meta: [
          attr.subtype ? String(attr.subtype).toUpperCase() : "",
          attr.startDate ? attr.startDate.slice(0, 4) : "",
          totalEp ? `${totalEp} eps` : ""
        ]
          .filter(Boolean)
          .join(" • ")
      };
    })
    .filter((x) => x.title);
}

async function searchAnimeJikan(query, signal) {
  const nsfwMode = (typeof appPrefs !== "undefined" && appPrefs.nsfwMode) || "off";
  const sfwParam = nsfwMode === "off" ? "&sfw=true" : "";
  const json = await fetchJSON(
    `https://api.tenrai.org/v1/anime?q=${encodeURIComponent(query)}&limit=8${sfwParam}`,
    signal
  );
  return (json?.data || [])
    .map((a) => {
      const isMovie = String(a.type || "").toLowerCase() === "movie";
      const totalEp = !isMovie && Number(a.episodes) > 0 ? Number(a.episodes) : null;
      const isAdult = /rx|hentai/i.test(String(a.rating || "")) || (a.genres || []).some((g) => /hentai|erotica/i.test(g?.name || ""));
      const titleEnglish = String(a.title_english || "").trim();
      const titleRomaji = String(a.title || "").trim();
      return {
        title: pickDisplayTitle(titleEnglish, titleRomaji),
        titleEnglish,
        titleRomaji,
        poster: upgradePosterUrl(a.images?.jpg?.large_image_url || a.images?.jpg?.image_url),
        externalId: `mal_${a.mal_id}`,
        totalEpisodes: totalEp,
        isMovie,
        isAdult,
        genres: (a.genres || []).map((g) => g.name).filter(Boolean).slice(0, 6),
        releaseYear: String(a.year || a.aired?.prop?.from?.year || ""),
        airStatus: a.status || (a.airing ? "Airing / Releasing" : ""),
        runtime: parseDurationMinutes(a.duration),
        meta: [a.type, a.year, totalEp ? `${totalEp} eps` : ""].filter(Boolean).join(" • ")
      };
    })
    .filter((x) => x.title);
}

// ---------- 2. Series & K-Drama: IMDb + TVMaze ----------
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
    poster: upgradePosterUrl(s.image?.original || s.image?.medium),
    externalId: `tvmaze_${s.id}`,
    genres: Array.isArray(s.genres) ? s.genres.slice(0, 6) : [],
    releaseYear: s.premiered ? s.premiered.slice(0, 4) : "",
    airStatus: s.status === "Running" ? "Airing / Running" : s.status === "Ended" ? "Finished" : (s.status || ""),
    runtime: parseDurationMinutes(s.averageRuntime || s.runtime),
    meta: [
      s.network?.name || s.webChannel?.name || s.language,
      s.premiered ? s.premiered.slice(0, 4) : ""
    ]
      .filter(Boolean)
      .join(" • ")
  }));

  return { items, emptyMessage };
}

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
        ? rawImg.replace(/\._V1_.*\.jpg$/i, "._V1_QL80_UX600_.jpg")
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
  const entriesList = [];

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
    entriesList.push({ show, hit });
  });

  nameShows.forEach((s) => {
    if (used.has(s.id)) return;
    used.add(s.id);
    entriesList.push({ show: s, hit: null });
  });

  const picked = entriesList.filter(({ show }) => {
    // Do not let IMDb-only titles without country/language metadata enter Series;
    // TVMaze must positively identify them as non-Korean shows.
    if (!show) return false;
    if (category === "K-Drama") {
      return isKoreanShow(show) && show.type !== "Animation" && !NON_DRAMA_TYPES.has(show.type);
    }
    return !isKoreanShow(show) && !isJapaneseAnimation(show) && !(show.genres || []).includes("Anime");
  });

  return picked.slice(0, 8).map(({ show, hit }) => {
    if (show) {
      return {
        title: show.name,
        poster: upgradePosterUrl(show.image?.original || show.image?.medium) || (hit ? hit.poster : ""),
        externalId: `tvmaze_${show.id}`,
        genres: Array.isArray(show.genres) ? show.genres.slice(0, 6) : [],
        releaseYear: yearOf(show) || (hit?.year ? String(hit.year) : ""),
        airStatus: show.status === "Running" ? "Airing / Running" : show.status === "Ended" ? "Finished" : (show.status || ""),
        runtime: parseDurationMinutes(show.averageRuntime || show.runtime),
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

// ---------- 3. Movie: IMDb JSONP -> iTunes JSONP -> Wikipedia ----------
function mapIMDbResults(json) {
  const movieTypes = new Set(["feature", "movie", "tvMovie", "video"]);
  const nonFilmVideoTitle = /\b(reaction|trailer|teaser|behind the scenes|featurette|clip|interview|music video|gameplay|walkthrough|recap|review)\b/i;
  return (json?.d || [])
    .filter((r) => r && r.l && String(r.id || "").startsWith("tt") && movieTypes.has(r.qid) && !(r.qid === "video" && nonFilmVideoTitle.test(r.l)))
    .map((r) => {
      const rawImg = Array.isArray(r.i) ? r.i[0] : (r.i?.imageUrl || "");
      const thumbUrl = rawImg
        ? rawImg.replace(/\._V1_.*\.jpg$/i, "._V1_QL80_UX600_.jpg")
        : "";
      return {
        title: r.l,
        poster: secureUrl(thumbUrl),
        externalId: `imdb_${r.id}`,
        releaseYear: r.y ? String(r.y) : "",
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

async function searchMoviesWikipedia(query, signal) {
  const url =
    "https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search" +
    `&gsrsearch=${encodeURIComponent(query.trim() + " film")}&gsrlimit=8` +
    "&prop=pageimages%7Cdescription&piprop=thumbnail&pithumbsize=500";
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
  const nsfwMode = (typeof appPrefs !== "undefined" && appPrefs.nsfwMode) || "off";
  const isAdultArg = nsfwMode === "include" ? "" : ", isAdult: false";
  const gql = `query ($search: String) {
    Page(perPage: 8) {
      media(search: $search, type: MANGA${isAdultArg}, format_not_in: [NOVEL]) {
        id isAdult title { english romaji } countryOfOrigin chapters status startDate { year } genres coverImage { extraLarge large medium }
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
    .map((m) => {
      const totalCh = Number(m.chapters) > 0 ? Number(m.chapters) : null;
      const titleEnglish = String(m.title?.english || "").trim();
      const titleRomaji = String(m.title?.romaji || "").trim();
      return {
        title: pickDisplayTitle(titleEnglish, titleRomaji),
        titleEnglish,
        titleRomaji,
        poster: upgradePosterUrl(m.coverImage?.extraLarge || m.coverImage?.large || m.coverImage?.medium),
        externalId: `anilist_manga_${m.id}`,
        totalEpisodes: totalCh,
        isAdult: Boolean(m.isAdult),
        genres: Array.isArray(m.genres) ? m.genres.slice(0, 6) : [],
        releaseYear: m.startDate?.year ? String(m.startDate.year) : "",
        airStatus: formatAniListStatus(m.status),
        runtime: null,
        meta: [originLabel[m.countryOfOrigin] || "Comic", totalCh ? `${totalCh} ch` : ""]
          .filter(Boolean)
          .join(" • ")
      };
    })
    .filter((x) => x.title);
}

async function searchComicJikan(query, signal) {
  const nsfwMode = (typeof appPrefs !== "undefined" && appPrefs.nsfwMode) || "off";
  const sfwParam = nsfwMode === "off" ? "&sfw=true" : "";
  const json = await fetchJSON(
    `https://api.tenrai.org/v1/manga?q=${encodeURIComponent(query)}&limit=8${sfwParam}`,
    signal
  );
  return (json?.data || [])
    .filter((m) => {
      const t = String(m?.type || "").trim().toLowerCase();
      return t !== "novel" && t !== "light novel";
    })
    .map((m) => {
      const totalCh = Number(m.chapters) > 0 ? Number(m.chapters) : null;
      const isAdult = (m.genres || []).some((g) => /hentai|erotica/i.test(g?.name || "")) || (m.explicit_genres || []).length > 0;
      const titleEnglish = String(m.title_english || "").trim();
      const titleRomaji = String(m.title || "").trim();
      return {
        title: pickDisplayTitle(titleEnglish, titleRomaji),
        titleEnglish,
        titleRomaji,
        poster: upgradePosterUrl(m.images?.jpg?.large_image_url || m.images?.jpg?.image_url),
        externalId: `mal_manga_${m.mal_id}`,
        totalEpisodes: totalCh,
        isAdult,
        genres: (m.genres || []).map((g) => g.name).filter(Boolean).slice(0, 6),
        releaseYear: String(m.published?.prop?.from?.year || ""),
        airStatus: m.status || (m.publishing ? "Airing / Releasing" : ""),
        runtime: null,
        meta: [m.type, totalCh ? `${totalCh} ch` : ""].filter(Boolean).join(" • ")
      };
    })
    .filter((x) => x.title);
}

async function fetchJikanAnimeEpisodeFallback(title, signal) {
  try {
    const results = await searchAnimeJikan(title, signal);
    const norm = normalizeTitle(title);
    const exact = results.find((r) => normalizeTitle(r.title) === norm) || results[0];
    return exact?.totalEpisodes || null;
  } catch {
    return null;
  }
}


// ---------- v0.9.75 Helpers: Cinemeta, MetaHub, Kitsu Comic, Merge & Poster Fallback ----------
function mergeUniqueResults(primary = [], secondary = [], limit = 16) {
  const out = [];
  const getYear = (item) => String(item?.releaseYear || "").match(/\d{4}/)?.[0] || String(item?.meta || "").match(/\d{4}/)?.[0] || "";
  const getPosterCandidates = (item) => [...new Set([
    ...(Array.isArray(item?.posterCandidates) ? item.posterCandidates : []),
    item?.poster || ""
  ].map((url) => secureUrl(String(url || "").trim())).filter(Boolean))];
  const sameItem = (a, b) => {
    if (a.externalId && b.externalId && a.externalId === b.externalId) return true;
    const ta = normalizeTitle(a.title);
    const tb = normalizeTitle(b.title);
    if (!ta || ta !== tb) return false;
    const ya = getYear(a);
    const yb = getYear(b);
    return !ya || !yb || ya === yb;
  };

  for (const item of [...primary, ...secondary]) {
    if (!item || !String(item.title || "").trim()) continue;
    const existing = out.find((candidate) => sameItem(candidate, item));
    if (!existing) {
      const candidates = getPosterCandidates(item);
      out.push({ ...item, poster: item.poster || candidates[0] || "", posterCandidates: candidates });
      continue;
    }

    const candidates = [...new Set([...getPosterCandidates(existing), ...getPosterCandidates(item)])];
    // Keep the first provider's title and identity, but prefer a TVMaze ID for
    // Series because it resolves directly to the matching show details.
    if (String(item.externalId || "").startsWith("tvmaze_") && !String(existing.externalId || "").startsWith("tvmaze_")) {
      existing.externalId = item.externalId;
    } else if (!existing.externalId && item.externalId) {
      existing.externalId = item.externalId;
    }
    if (!existing.poster && item.poster) existing.poster = item.poster;
    if (!existing.releaseYear && item.releaseYear) existing.releaseYear = item.releaseYear;
    if (!existing.meta && item.meta) existing.meta = item.meta;
    if (!existing.genres?.length && item.genres?.length) existing.genres = item.genres;
    existing.posterCandidates = candidates;
  }
  return out.slice(0, limit);
}

async function searchMoviesCinemeta(query, signal) {
  const url = `https://v3-cinemeta.strem.io/catalog/movie/top/search=${encodeURIComponent(query)}.json`;
  const json = await fetchJSON(url, signal);
  return (json?.metas || [])
    .slice(0, 12)
    .map((m) => ({
      title: String(m.name || "").trim(),
      poster: secureUrl(m.poster || ""),
      externalId: m.id ? (m.id.startsWith("tt") ? `imdb_${m.id}` : `cinemeta_${m.id}`) : "",
      releaseYear: String(m.releaseInfo || "").match(/\d{4}/)?.[0] || "",
      meta: [m.releaseInfo || "", "Movie"].filter(Boolean).join(" • ")
    }))
    .filter((x) => x.title);
}

async function searchMoviesIMDbAndCinemeta(query, signal) {
  const [imdbRes, cineRes] = await Promise.allSettled([
    searchMoviesIMDb(query, signal),
    searchMoviesCinemeta(query, signal)
  ]);
  const imdbItems = imdbRes.status === "fulfilled" ? imdbRes.value : [];
  const cineItems = cineRes.status === "fulfilled" ? cineRes.value : [];
  return mergeUniqueResults(imdbItems, cineItems, 16);
}

async function searchShowsIMDb(query, signal) {
  const clean = query.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!clean) return [];
  const data = await jsonp(
    () => `https://sg.media-imdb.com/suggests/${clean[0]}/${encodeURIComponent(clean)}.json`,
    signal,
    SEARCH_TIMEOUT_MS,
    `imdb$${clean}`
  );
  const seriesTypes = new Set(["tvSeries", "tvMiniSeries"]);
  return (data?.d || [])
    .filter((r) => r && r.l && String(r.id || "").startsWith("tt") && seriesTypes.has(r.qid))
    .slice(0, 10)
    .map((r) => {
      const rawImg = Array.isArray(r.i) ? r.i[0] : (r.i?.imageUrl || "");
      const thumbUrl = rawImg ? rawImg.replace(/\._V1_.*\.jpg$/i, "._V1_QL80_UX600_.jpg") : "";
      return {
        title: r.l,
        poster: secureUrl(thumbUrl),
        externalId: `imdb_${r.id}`,
        releaseYear: r.y ? String(r.y) : "",
        meta: [r.y, r.s ? r.s.split(",").slice(0, 2).join(",").trim() : ""].filter(Boolean).join(" • ")
      };
    });
}

async function searchShowsCinemeta(query, signal) {
  const url = `https://v3-cinemeta.strem.io/catalog/series/top/search=${encodeURIComponent(query)}.json`;
  const json = await fetchJSON(url, signal);
  return (json?.metas || [])
    .slice(0, 12)
    .map((m) => ({
      title: String(m.name || "").trim(),
      poster: secureUrl(m.poster || ""),
      externalId: m.id ? (m.id.startsWith("tt") ? `imdb_${m.id}` : `cinemeta_${m.id}`) : "",
      releaseYear: String(m.releaseInfo || "").match(/\d{4}/)?.[0] || "",
      meta: [m.releaseInfo || "", "Series"].filter(Boolean).join(" • ")
    }))
    .filter((x) => x.title);
}

async function searchShowsIMDbCinemetaTVMaze(query, category, signal) {
  const [imdbRes, cineRes, tvRes] = await Promise.allSettled([
    searchShowsIMDb(query, signal),
    searchShowsCinemeta(query, signal),
    searchShowsTVMaze(query, category, signal)
  ]);
  const imdbItems = imdbRes.status === "fulfilled" ? imdbRes.value : [];
  const cineItems = cineRes.status === "fulfilled" ? cineRes.value : [];
  const tvItems = tvRes.status === "fulfilled" ? (Array.isArray(tvRes.value) ? tvRes.value : (tvRes.value?.items || [])) : [];

  // TVMaze supplies the language/country metadata needed to keep Korean dramas
  // out of Series. IMDb/Cinemeta are used as poster/metadata supplements only
  // when they identify the same TVMaze result; they cannot add unclassified shows.
  if (category === "K-Drama") return tvItems;

  const normQ = normalizeTitle(query);
  const relevant = (item) => {
    const title = normalizeTitle(item?.title || "");
    if (!title || !normQ) return false;
    return title.includes(normQ) || normQ.split(" ").filter(Boolean).every((token) => title.split(" ").some((part) => part.startsWith(token)));
  };
  const matchesKnownShow = (candidate) => tvItems.some((known) => {
    if (normalizeTitle(known.title) !== normalizeTitle(candidate.title)) return false;
    const a = String(known.releaseYear || "").match(/\d{4}/)?.[0] || "";
    const b = String(candidate.releaseYear || "").match(/\d{4}/)?.[0] || "";
    return !a || !b || a === b;
  });
  const knownIMDb = imdbItems.filter((item) => relevant(item) && matchesKnownShow(item));
  const knownCinemeta = cineItems.filter((item) => relevant(item) && matchesKnownShow(item));
  const primary = mergeUniqueResults(tvItems.filter(relevant), knownIMDb, 16);
  return mergeUniqueResults(primary, knownCinemeta, 16);
}

async function searchComicKitsu(query, signal) {
  const json = await fetchJSON(
    `https://kitsu.io/api/edge/manga?filter%5Btext%5D=${encodeURIComponent(query)}&page%5Blimit%5D=8`,
    signal
  );
  return (json?.data || [])
    .map(({ id, attributes: a }) => {
      if (!a) return null;
      const titleEnglish = String(a.titles?.en || a.titles?.en_us || "").trim();
      const titleRomaji = String(a.canonicalTitle || a.titles?.en_jp || "").trim();
      const totalCh = Number(a.chapterCount) > 0 ? Number(a.chapterCount) : null;
      return {
        title: pickDisplayTitle(titleEnglish, titleRomaji),
        titleEnglish,
        titleRomaji,
        poster: upgradePosterUrl(a.posterImage?.large || a.posterImage?.medium || a.posterImage?.small || ""),
        externalId: `kitsu_manga_${id}`,
        totalEpisodes: totalCh,
        isAdult: Boolean(a.nsfw),
        genres: [],
        releaseYear: a.startDate ? String(a.startDate).slice(0, 4) : "",
        airStatus: a.status || "",
        runtime: null,
        meta: [a.subtype || "Manga", totalCh ? `${totalCh} ch` : ""].filter(Boolean).join(" • ")
      };
    })
    .filter((x) => x && x.title);
}

async function resolvePosterFallback(title, externalId, category, signal) {
  const imdbId = String(externalId || "").startsWith("imdb_") ? String(externalId).replace(/^imdb_/, "") : "";
  // 1. IMDb
  try {
    const items = category === "Movie" ? await searchMoviesIMDb(title, signal) : await searchShowsIMDb(title, signal);
    const hit = items.find((i) => i.poster);
    if (hit?.poster) return hit.poster;
  } catch {}
  // 2. Cinemeta
  try {
    const items = category === "Movie" ? await searchMoviesCinemeta(title, signal) : await searchShowsCinemeta(title, signal);
    const hit = items.find((i) => i.poster);
    if (hit?.poster) return hit.poster;
  } catch {}
  // 3. MetaHub (if IMDb tt ID is available)
  if (imdbId && imdbId.startsWith("tt")) {
    return `https://images.metahub.space/poster/medium/${imdbId}/img`;
  }
  // 4. TVMaze
  try {
    const raw = await fetchTVMazeRaw(title, signal);
    const hit = (raw || []).find((r) => r?.show?.image?.original || r?.show?.image?.medium);
    const url = hit?.show?.image?.original || hit?.show?.image?.medium;
    if (url) return secureUrl(url);
  } catch {}
  // 5. Wikipedia
  try {
    const items = await searchMoviesWikipedia(title, signal);
    const hit = items.find((i) => i.poster);
    if (hit?.poster) return hit.poster;
  } catch {}
  // 6. Placeholder
  return "";
}

async function searchAnimeWithEpisodeFallback(query, signal) {
  const items = await runSources(
    [
      ["Tenrai", (s) => searchAnimeJikan(query, s)],
      ["Kitsu", (s) => searchAnimeKitsu(query, s)],
      ["AniList", (s) => searchAnimeAniList(query, s)]
    ],
    signal
  );
  if (Array.isArray(items) && items.length > 0 && !items[0].isMovie && !items[0].totalEpisodes) {
    const fallbackEps = await fetchJikanAnimeEpisodeFallback(items[0].title, signal);
    if (fallbackEps) {
      items[0].totalEpisodes = fallbackEps;
      items[0].meta = [items[0].meta, `${fallbackEps} eps`].filter(Boolean).join(" • ");
    }
  }
  return items;
}

function sourcesForCategory(category, query) {
  if (category === "Anime") {
    return [["AnimeCatalog", (s) => searchAnimeWithEpisodeFallback(query, s)]];
  }
  if (category === "Series" || category === "K-Drama") {
    return [["IMDb+Cinemeta+TVMaze", (s) => searchShowsIMDbCinemetaTVMaze(query, category, s)]];
  }
  if (category === "Movie") {
    return [
      ["IMDb+Cinemeta", (s) => searchMoviesIMDbAndCinemeta(query, s)],
      ["Wikipedia", (s) => searchMoviesWikipedia(query, s)]
    ];
  }
  return [
    ["Kitsu", (s) => searchComicKitsu(query, s)],
    ["Tenrai", (s) => searchComicJikan(query, s)],
    ["AniList", (s) => searchComicAniList(query, s)]
  ];
}

// ==========================================
// 8B. NON-DESTRUCTIVE METADATA REFRESH FOR EXISTING ENTRIES
// ==========================================
async function fetchUpdatedMetadataForEntry(item) {
  const controller = new AbortController();
  const out = await runSources(sourcesForCategory(item.category, item.title), controller.signal);
  const rawItems = Array.isArray(out) ? out : out.items;
  if (!rawItems || !rawItems.length) return null;

  const normTarget = normalizeTitle(item.title);
  const exactMatch =
    rawItems.find((r) => item.externalId && r.externalId === item.externalId) ||
    rawItems.find((r) =>
      normalizeTitle(r.title) === normTarget ||
      normalizeTitle(r.titleRomaji) === normTarget ||
      normalizeTitle(r.titleEnglish) === normTarget
    );
  const bestMatch = exactMatch || rawItems[0];

  if (!bestMatch) return null;
  const unsureMovie = item.category === "Movie" && !exactMatch;

  const isComic = item.category === "Comic";
  const patch = {
    titleEnglish: String(bestMatch.titleEnglish || item.titleEnglish || "").trim(),
    titleRomaji: String(bestMatch.titleRomaji || item.titleRomaji || "").trim(),
    poster: upgradePosterUrl((unsureMovie ? "" : bestMatch.poster) || item.poster || ""),
    externalId: (unsureMovie ? "" : bestMatch.externalId) || item.externalId || "",
    totalEpisodes: bestMatch.totalEpisodes ?? item.totalEpisodes ?? null,
    maxSeasons: item.maxSeasons ?? null,
    genres: normalizeGenresArray(bestMatch.genres),
    releaseDate: bestMatch.releaseDate || item.releaseDate || "",
    releaseYear: bestMatch.releaseYear || (bestMatch.releaseDate ? String(bestMatch.releaseDate).slice(0, 4) : "") || item.releaseYear || "",
    airStatus: bestMatch.airStatus || item.airStatus || item.airingStatus || "",
    runtime: isComic ? null : (parseDurationMinutes(bestMatch.runtime) || parseDurationMinutes(item.runtime) || null),
    epMap: null
  };

  if (
    (item.category === "Series" || item.category === "K-Drama") &&
    String(patch.externalId).startsWith("tvmaze_")
  ) {
    const tvId = patch.externalId.replace("tvmaze_", "");
    const seasonMeta = await fetchTVMazeSeasonsMetadata(tvId);
    if (seasonMeta) {
      patch.maxSeasons = seasonMeta.maxSeasons;
      patch.epMap = seasonMeta.epMap;
      const curSeason = Math.max(1, parseInt(item.season, 10) || 1);
      if (seasonMeta.epMap[curSeason]) {
        patch.totalEpisodes = seasonMeta.epMap[curSeason];
      }
    }
  }

  // Fill any still-missing genre, releaseYear, airStatus, or (non-Comic) runtime from rich details
  const needRich =
    !patch.genres.length ||
    !patch.releaseYear ||
    !patch.airStatus ||
    (!isComic && !patch.runtime);
  if (needRich && typeof fetchRichDetailsForItem === "function") {
    try {
      const probe = { ...item, externalId: patch.externalId || item.externalId };
      const rich = await fetchRichDetailsForItem(probe, controller.signal);
      if (rich && typeof rich === "object") {
        const richGenres = normalizeGenresArray(rich.genres);
        if (!patch.genres.length && richGenres.length) patch.genres = richGenres;
        if (!patch.releaseDate && rich.releaseDate) patch.releaseDate = rich.releaseDate;
        if (!patch.releaseYear) {
          const yrMatch = String(rich.releaseYear || rich.releaseDate || rich.subline || "").match(/\b(19\d{2}|20\d{2})\b/);
          if (yrMatch) patch.releaseYear = yrMatch[1];
        }
        if (!patch.airStatus && rich.airStatus) patch.airStatus = rich.airStatus;
        if (!isComic && !patch.runtime) {
          const rt = parseDurationMinutes(rich.runtime);
          if (rt) patch.runtime = rt;
        }
      }
    } catch (_) {}
  }

  return patch;
}

function entryNeedsMetadataRefresh(item) {
  if (!item || !item.title) return false;
  if (!item.poster) return true;
  if (item.category !== "Movie" && !parsePositiveIntOrNull(item.totalEpisodes)) return true;
  if ((item.category === "Series" || item.category === "K-Drama") && !parsePositiveIntOrNull(item.maxSeasons)) {
    return true;
  }
  if (!Array.isArray(item.genres) || !item.genres.length) return true;
  if (!item.releaseYear) return true;
  if (!item.airStatus && !item.airingStatus) return true;
  if (item.category !== "Comic" && !parseDurationMinutes(item.runtime)) return true;
  return false;
}

async function refreshSingleEntryMetadata(item, silent = false) {
  try {
    const patch = await fetchUpdatedMetadataForEntry(item);
    if (!patch) {
      if (!silent) showToast("No newer metadata found");
      return false;
    }

    let didUpdate = false;
    if (patch.titleEnglish && patch.titleEnglish !== item.titleEnglish) {
      item.titleEnglish = patch.titleEnglish;
      didUpdate = true;
    }
    if (patch.titleRomaji && patch.titleRomaji !== item.titleRomaji) {
      item.titleRomaji = patch.titleRomaji;
      didUpdate = true;
    }
    if ((item.category === "Anime" || item.category === "Comic") && (item.titleEnglish || item.titleRomaji)) {
      if (applyTitleLanguageToEntry(item)) didUpdate = true;
    }
    if (!item.posterCustom && patch.poster && patch.poster !== item.poster) {
      item.poster = patch.poster;
      didUpdate = true;
    }
    if (patch.externalId && patch.externalId !== item.externalId) {
      item.externalId = patch.externalId;
      didUpdate = true;
    }
    if (patch.totalEpisodes) {
      if (item.apiTotalEpisodes !== patch.totalEpisodes) {
        item.apiTotalEpisodes = patch.totalEpisodes;
        didUpdate = true;
      }
      const existingTotal = parsePositiveIntOrNull(item.totalEpisodes);
      // Never shrink a user-raised manual cap; fill if missing or update if API reports higher
      if (!existingTotal || patch.totalEpisodes > existingTotal) {
        if (item.totalEpisodes !== patch.totalEpisodes) {
          item.totalEpisodes = patch.totalEpisodes;
          didUpdate = true;
        }
      }
    }
    if (patch.maxSeasons && patch.maxSeasons !== item.maxSeasons) {
      item.maxSeasons = patch.maxSeasons;
      didUpdate = true;
    }
    if (patch.releaseDate && patch.releaseDate !== item.releaseDate) {
      item.releaseDate = patch.releaseDate;
      didUpdate = true;
    }
    if (patch.releaseYear && patch.releaseYear !== item.releaseYear) {
      item.releaseYear = patch.releaseYear;
      didUpdate = true;
    }
    if (patch.airStatus && patch.airStatus !== item.airStatus) {
      item.airStatus = patch.airStatus;
      didUpdate = true;
    }
    if (Array.isArray(patch.genres) && patch.genres.length) {
      const existingGenres = normalizeGenresArray(item.genres);
      if (existingGenres.join("|") !== patch.genres.join("|")) {
        item.genres = patch.genres;
        didUpdate = true;
      }
    }
    if (item.category === "Comic") {
      if (item.runtime != null) {
        item.runtime = null;
        didUpdate = true;
      }
    } else if (patch.runtime && parseDurationMinutes(item.runtime) !== patch.runtime) {
      item.runtime = patch.runtime;
      didUpdate = true;
    }

    if (didUpdate) {
      // Metadata-only change: leave updatedAt alone so "Recently Updated" keeps its order
      renderAll();
      await persistEntries();
    }

    if (!silent) {
      showToast(didUpdate ? "Poster & episode info updated!" : "Already up to date");
    }
    return didUpdate;
  } catch {
    if (!silent) showToast("Could not refresh right now");
    return false;
  }
}


function closeToolsMenu() {
  const details = document.getElementById("toolsMenuDetails");
  if (details && details.open) details.open = false;
}

refreshAllBtn.addEventListener("click", async () => {
  closeToolsMenu();
  if (isBulkRefreshing || !entries.length) {
    if (!entries.length) showToast("Library is empty");
    return;
  }

  const candidates = entries.filter(entryNeedsMetadataRefresh);
  if (!candidates.length) {
    showToast("All posters & counts up to date");
    return;
  }

  const skippedCount = entries.length - candidates.length;
  const skipNote = skippedCount > 0 ? ` (${skippedCount} already-complete title(s) skipped)` : "";

  const confirmed = await showDarkDialog({
    title: "Refresh Missing Metadata",
    message: `Fetch missing posters, counts, genres, years, airing status, and runtimes for ${candidates.length} title(s)${skipNote}? Your watched progress, raised caps, statuses, timestamps, and notes will not be changed.`,
    buttons: [
      { label: `Refresh ${candidates.length} Title(s)`, value: true, variant: "btn-primary" },
      { label: "Cancel", value: false, variant: "btn-secondary" }
    ]
  });
  if (!confirmed) return;

  isBulkRefreshing = true;
  refreshAllBtn.classList.add("spinning");
  let updatedCount = 0;

  try {
    for (let i = 0; i < candidates.length; i++) {
      showToast(`Refreshing ${i + 1} of ${candidates.length}...`);
      const changed = await refreshSingleEntryMetadata(candidates[i], true);
      if (changed) updatedCount++;
      await new Promise((r) => setTimeout(r, 320));
    }
    renderAll();
    await persistEntries();
    showToast(`Updated ${updatedCount} of ${candidates.length} title(s)`);
  } finally {
    isBulkRefreshing = false;
    refreshAllBtn.classList.remove("spinning");
  }
});

sheetRefreshBtn.addEventListener("click", async () => {
  const item = entries.find((x) => x.id === (editEntryId.value || activeDetailsItemId));
  if (!item) return;
  sheetRefreshBtn.classList.add("spinning");
  try {
    const cacheKey = getDetailsCacheKey(item);
    detailsCache.delete(cacheKey);
    await refreshSingleEntryMetadata(item, false);
    if (!entryDetailsView.classList.contains("hidden") && activeDetailsItemId === item.id) {
      openDetailsSheet(item);
    } else if (editEntryId.value === item.id) {
      selectedPoster.value = item.poster || "";
      selectedExternalId.value = item.externalId || "";
      selectedTotalEpisodes.value = item.totalEpisodes ? String(item.totalEpisodes) : "";
      selectedApiTotalEpisodes.value = item.apiTotalEpisodes ? String(item.apiTotalEpisodes) : "";
      selectedMaxSeasons.value = item.maxSeasons ? String(item.maxSeasons) : "";
      manualTotalInput.value = item.totalEpisodes ? String(item.totalEpisodes) : "";
      setSelectedMetaDraftFromObj(item, item.category);
      if (item.poster) {
        sheetCoverPreview.src = item.poster;
        sheetCoverPreview.classList.remove("hidden");
      }
      syncStepperCapsUI();
    }
  } finally {
    sheetRefreshBtn.classList.remove("spinning");
  }
});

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
  const cacheKey = `${category}|${(typeof appPrefs !== "undefined" && appPrefs.nsfwMode) || "off"}|${getPreferredTitleLanguage()}|${query.toLowerCase()}`;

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
  selectedTotalEpisodes.value = "";
  selectedApiTotalEpisodes.value = "";
  selectedMaxSeasons.value = "";
  activeSeasonEpisodesMap = null;
  sheetCoverPreview.classList.add("hidden");
  syncStepperCapsUI();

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

[titleInput, seasonInput, episodeInput, timestampInput, manualTotalInput, notesInput].forEach(
  (field) => {
    field.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        field.blur();
      }
    });
  }
);

document.addEventListener("touchstart", (e) => {
  if (!e.target.closest(".autocomplete-wrapper")) hideSuggestions();
}, { passive: true });

document.addEventListener("mousedown", (e) => {
  if (!e.target.closest(".autocomplete-wrapper")) hideSuggestions();
});


// ==========================================
// 8C. ON-DEMAND DETAILS, CAST, TRAILER & RELATIONS FETCHER (v2.0.9)
// ==========================================
const detailsCache = new Map();
const DETAILS_TTL_FULL_MS = 30 * 60 * 1000;
const DETAILS_TTL_PARTIAL_MS = 2 * 60 * 1000;
let activeDetailsItemId = "";
let activeDetailsFetchToken = 0;

function getDetailsCacheKey(item) {
  return `${item.category}::${item.externalId || normalizeTitle(item.title)}`;
}

function isPartialDetailsPayload(payload, item = null) {
  if (!payload) return true;
  const hasCast = Array.isArray(payload.cast) && payload.cast.length > 0;
  const hasGenres = Array.isArray(payload.genres) && payload.genres.length > 0;
  const hasScore = Boolean(payload.score);
  const hasRelations = Array.isArray(payload.relations) && payload.relations.length > 0;
  const expectsRelations = !item || item.category === "Anime" || item.category === "Comic";
  return !hasCast || (!hasGenres && !hasScore) || (expectsRelations && !hasRelations);
}

function getCachedDetails(cacheKey) {
  const entry = detailsCache.get(cacheKey);
  if (!entry) return null;
  if (typeof entry !== "object" || !("expiresAt" in entry)) return entry;
  if (Date.now() > entry.expiresAt) {
    detailsCache.delete(cacheKey);
    return null;
  }
  return entry.data;
}

function setCachedDetails(cacheKey, payload, item = null) {
  if (!payload) return;
  const ttl = isPartialDetailsPayload(payload, item)
    ? DETAILS_TTL_PARTIAL_MS
    : DETAILS_TTL_FULL_MS;
  detailsCache.set(cacheKey, {
    data: payload,
    expiresAt: Date.now() + ttl
  });
  try {
    if (typeof entries !== "undefined" && Array.isArray(entries) && payload && typeof payload === "object") {
      const target = item ? entries.find((e) => e.id === item.id) : null;
      if (target) {
        const gs = normalizeGenresArray(payload.genres);
        if (gs.length && (!Array.isArray(target.genres) || !target.genres.length)) target.genres = gs;
        const as = payload.airStatus || payload.airingStatus || payload.status || "";
        if (as && !target.airStatus && !target.airingStatus) target.airStatus = as;
        const yr = payload.releaseYear || (payload.releaseDate ? String(payload.releaseDate).slice(0, 4) : "");
        if (yr && !target.releaseYear) target.releaseYear = String(yr);
        if (payload.releaseDate && !target.releaseDate) target.releaseDate = payload.releaseDate;
        const rt = target.category === "Comic" ? null : parseDurationMinutes(payload.runtime);
        if (rt && !parseDurationMinutes(target.runtime)) target.runtime = rt;
      }
    }
  } catch (_) {}

}

function stripHtmlTags(raw) {
  if (!raw) return "";
  const div = document.createElement("div");
  div.innerHTML = String(raw);
  return (div.textContent || div.innerText || "")
    .replace(/\s+/g, " ")
    .replace(/\s*(?:\(Source:[^)]+\)|\[Written by[^\]]+\])\s*$/i, "")
    .trim();
}

function getInitials(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatAniListStatus(status) {
  const map = {
    RELEASING: "Airing / Releasing",
    FINISHED: "Finished",
    NOT_YET_RELEASED: "Upcoming",
    CANCELLED: "Cancelled",
    HIATUS: "On Hiatus"
  };
  return map[String(status || "").toUpperCase()] || "";
}

function buildTrailerUrl(trailerObj, title, category) {
  if (trailerObj && trailerObj.id) {
    const site = String(trailerObj.site || "youtube").toLowerCase();
    if (site === "youtube") return `https://www.youtube.com/watch?v=${encodeURIComponent(trailerObj.id)}`;
    if (site === "dailymotion") return `https://www.dailymotion.com/video/${encodeURIComponent(trailerObj.id)}`;
  }
  if (category === "Comic") return "";
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${title} ${category} official trailer`)}`;
}

async function fetchAniListRichDetails(item, signal) {
  const isComic = item.category === "Comic";
  const mediaType = isComic ? "MANGA" : "ANIME";
  const ext = String(item.externalId || "");
  let idVarDecl = "";
  let mediaArgs = `search: $search, type: ${mediaType}, isAdult: false`;
  const variables = { search: item.title };

  if (ext.startsWith("anilist_manga_")) {
    idVarDecl = ", $id: Int";
    mediaArgs = `id: $id, type: MANGA`;
    variables.id = Number(ext.replace("anilist_manga_", ""));
  } else if (ext.startsWith("anilist:")) {
    idVarDecl = ", $id: Int";
    mediaArgs = `id: $id, type: ${mediaType}`;
    variables.id = Number(ext.replace("anilist:", ""));
  } else if (ext.startsWith("anilist_")) {
    idVarDecl = ", $id: Int";
    mediaArgs = `id: $id, type: ANIME`;
    variables.id = Number(ext.replace("anilist_", ""));
  } else if (ext.startsWith("mal_manga_")) {
    idVarDecl = ", $idMal: Int";
    mediaArgs = `idMal: $idMal, type: MANGA`;
    variables.idMal = Number(ext.replace("mal_manga_", ""));
  } else if (ext.startsWith("mal_")) {
    idVarDecl = ", $idMal: Int";
    mediaArgs = `idMal: $idMal, type: ANIME`;
    variables.idMal = Number(ext.replace("mal_", ""));
  }

  const gql = `query ($search: String${idVarDecl}) {
    Media(${mediaArgs}) {
      id idMal
      title { english romaji }
      status
      seasonYear
      startDate { year }
      format
      episodes
      chapters
      duration
      averageScore
      genres
      description(asHtml: false)
      trailer { id site }
      studios(isMain: true) { nodes { name } }
      staff(perPage: 4) {
        edges { role node { name { full } } }
      }
      characters(sort: [ROLE, RELEVANCE], perPage: 10) {
        edges {
          role
          node { name { full } image { medium large } }
          voiceActors(language: JAPANESE, sort: [RELEVANCE]) {
            name { full }
          }
        }
      }
      relations {
        edges {
          relationType
          node {
            id idMal type format episodes chapters
            title { english romaji }
            coverImage { large medium }
          }
        }
      }
    }
  }`;

  let json = null;
  try {
    json = await fetchJSON("https://graphql.anilist.co", signal, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query: gql, variables })
    }, 3500);
  } catch (err) {
    if (err.name === "AbortError") throw err;
  }

  let m = json?.data?.Media || null;
  if (!m && idVarDecl) {
    try {
      const retryGql = `query ($search: String) {
        Media(search: $search, type: ${mediaType}, isAdult: false) {
          id idMal
          title { english romaji }
          status
          seasonYear
          format
          episodes
          chapters
          averageScore
          genres
          description(asHtml: false)
          trailer { id site }
          studios(isMain: true) { nodes { name } }
          staff(perPage: 4) {
            edges { role node { name { full } } }
          }
          characters(sort: [ROLE, RELEVANCE], perPage: 10) {
            edges {
              role
              node { name { full } image { medium large } }
              voiceActors(language: JAPANESE, sort: [RELEVANCE]) {
                name { full }
              }
            }
          }
          relations {
            edges {
              relationType
              node {
                id idMal type format episodes chapters
                title { english romaji }
                coverImage { large medium }
              }
            }
          }
        }
      }`;
      const retryJson = await fetchJSON("https://graphql.anilist.co", signal, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query: retryGql, variables: { search: item.title } })
      }, 3500);
      m = retryJson?.data?.Media || null;
    } catch {}
  }
  if (!m) return null;

  const studioNames = (m.studios?.nodes || []).map((s) => s.name).filter(Boolean);
  const authorNames = (m.staff?.edges || [])
    .filter((e) => /story|art|original/i.test(e.role || ""))
    .map((e) => e.node?.name?.full)
    .filter(Boolean);

  const cast = (m.characters?.edges || [])
    .slice()
    .sort((a, b) => (a.role === "MAIN" ? 0 : 1) - (b.role === "MAIN" ? 0 : 1))
    .map((edge) => {
      const charName = edge.node?.name?.full || "Unknown";
      const vaName = edge.voiceActors?.[0]?.name?.full || "";
      const roleLabel = edge.role === "MAIN" ? "Main" : "Supporting";
      return {
        name: charName,
        subtitle: vaName ? `VA: ${vaName}` : roleLabel,
        avatar: upgradePosterUrl(edge.node?.image?.large || edge.node?.image?.medium || ""),
        bio: vaName
          ? `${charName} (${roleLabel} character) — Voiced by ${vaName}`
          : `${charName} (${roleLabel} character)`
      };
    });

  const allowedRelTypes = new Set(["SEQUEL", "PREQUEL", "SIDE_STORY", "SPIN_OFF", "PARENT", "ALTERNATIVE"]);
  const relations = (m.relations?.edges || [])
    .filter((e) => allowedRelTypes.has(e.relationType) && e.node)
    .slice(0, 8)
    .map((e) => {
      const n = e.node;
      const relTitleEn = String(n.title?.english || "").trim();
      const relTitleRo = String(n.title?.romaji || "").trim();
      const relTitle = pickDisplayTitle(relTitleEn, relTitleRo);
      const isRelMovie = String(n.format || "").toUpperCase() === "MOVIE";
      const relCategory = n.type === "MANGA" ? "Comic" : isRelMovie ? "Movie" : "Anime";
      const totalCount =
        relCategory === "Comic"
          ? Number(n.chapters) || null
          : relCategory === "Anime"
          ? Number(n.episodes) || null
          : null;
      return {
        relationLabel: String(e.relationType).replace(/_/g, " "),
        title: relTitle,
        titleEnglish: relTitleEn,
        titleRomaji: relTitleRo,
        category: relCategory,
        poster: upgradePosterUrl(n.coverImage?.large || n.coverImage?.medium || ""),
        externalId:
          n.type === "MANGA"
            ? n.idMal
              ? `mal_manga_${n.idMal}`
              : `anilist_manga_${n.id}`
            : n.idMal
            ? `mal_${n.idMal}`
            : `anilist_${n.id}`,
        totalEpisodes: totalCount
      };
    })
    .filter((r) => r.title);

  return {
    airStatus: formatAniListStatus(m.status),
    releaseYear: String(m.seasonYear || m.startDate?.year || ""),
    runtime: isComic ? null : parseDurationMinutes(m.duration),
    score: m.averageScore ? `${(m.averageScore / 10).toFixed(1)} ★` : "",
    subline: [
      m.format ? String(m.format).replace(/_/g, " ") : "",
      m.seasonYear || "",
      studioNames[0] || authorNames[0] || ""
    ]
      .filter(Boolean)
      .join(" • "),
    genres: Array.isArray(m.genres) ? m.genres.slice(0, 5) : [],
    synopsis: stripHtmlTags(m.description),
    trailerUrl: buildTrailerUrl(m.trailer, item.title, item.category),
    castHeading: "Characters & Voice Cast",
    cast,
    relations
  };
}

async function fetchJikanWithRetry(url, signal, ms = 4500) {
  try {
    return await fetchJSON(url, signal, {}, ms);
  } catch (err) {
    if (err.name === "AbortError") throw err;
    if (String(err.message || "").includes("429")) {
      await new Promise((r) => setTimeout(r, 900));
      return await fetchJSON(url, signal, {}, ms);
    }
    throw err;
  }
}

async function fetchJikanRichFallback(item, signal) {
  const isComic = item.category === "Comic";
  const kind = isComic ? "manga" : "anime";
  const ext = String(item.externalId || "");
  let malId = "";
  if (ext.startsWith("mal_manga_")) malId = ext.replace("mal_manga_", "");
  else if (ext.startsWith("mal_")) malId = ext.replace("mal_", "");

  let mediaData = null;
  if (malId) {
    const res = await fetchJSON(`https://api.tenrai.org/v1/${kind}/${encodeURIComponent(malId)}/full`, signal, {}, 5000);
    mediaData = res?.data || null;
  } else {
    const res = await fetchJSON(`https://api.tenrai.org/v1/${kind}?q=${encodeURIComponent(item.title)}&limit=1&sfw=true`, signal, {}, 5000);
    mediaData = res?.data?.[0] || null;
    if (mediaData?.mal_id) malId = String(mediaData.mal_id);
  }
  if (!mediaData) return null;

  let cast = [];
  if (malId) {
    try {
      const charRes = await fetchJikanWithRetry(`https://api.tenrai.org/v1/${kind}/${encodeURIComponent(malId)}/characters`, signal, 4500);
      cast = (charRes?.data || [])
        .slice()
        .sort((a, b) => (String(a.role).toLowerCase() === "main" ? 0 : 1) - (String(b.role).toLowerCase() === "main" ? 0 : 1))
        .slice(0, 10)
        .map((c) => {
        const va = (c.voice_actors || []).find((v) => v.language === "Japanese") || c.voice_actors?.[0];
        const charName = c.character?.name || "Unknown";
        const vaName = va?.person?.name || "";
        return {
          name: charName,
          subtitle: vaName ? `VA: ${vaName}` : c.role || "",
          avatar: upgradePosterUrl(c.character?.images?.jpg?.image_url || ""),
          bio: vaName ? `${charName} (${c.role || "Character"}) — Voiced by ${vaName}` : `${charName} (${c.role || "Character"})`
        };
      });
    } catch {}
  }

  let relations = [];
  if (malId) {
    try {
      const relRes = await fetchJikanWithRetry(`https://api.tenrai.org/v1/${kind}/${encodeURIComponent(malId)}/relations`, signal, 4000);
      const allowedRelMap = {
        "Sequel": "SEQUEL",
        "Prequel": "PREQUEL",
        "Side story": "SIDE STORY",
        "Spin-off": "SPIN OFF",
        "Parent story": "PARENT"
      };
      for (const group of (relRes?.data || [])) {
        const relLabel = allowedRelMap[group.relation];
        if (!relLabel) continue;
        for (const entry of (group.entry || [])) {
          if (!entry?.name || !entry?.mal_id) continue;
          const isRelManga = String(entry.type || "").toLowerCase() === "manga";
          const relCategory = isRelManga ? "Comic" : "Anime";
          relations.push({
            relationLabel: relLabel,
            title: entry.name,
            category: relCategory,
            poster: "",
            externalId: isRelManga ? `mal_manga_${entry.mal_id}` : `mal_${entry.mal_id}`,
            totalEpisodes: null
          });
          if (relations.length >= 8) break;
        }
        if (relations.length >= 8) break;
      }
    } catch {}
  }

  return {
    airStatus: mediaData.airing || mediaData.publishing ? "Airing / Releasing" : mediaData.status || "",
    releaseYear: String(mediaData.year || mediaData.aired?.prop?.from?.year || mediaData.published?.prop?.from?.year || ""),
    runtime: isComic ? null : parseDurationMinutes(mediaData.duration),
    score: mediaData.score ? `${Number(mediaData.score).toFixed(1)} ★` : "",
    subline: [
      mediaData.type || "",
      mediaData.year || "",
      mediaData.studios?.[0]?.name || mediaData.authors?.[0]?.name || ""
    ]
      .filter(Boolean)
      .join(" • "),
    genres: (mediaData.genres || []).map((g) => g.name).slice(0, 5),
    synopsis: stripHtmlTags(mediaData.synopsis),
    trailerUrl: mediaData.trailer?.youtube_id
      ? `https://www.youtube.com/watch?v=${encodeURIComponent(mediaData.trailer.youtube_id)}`
      : buildTrailerUrl(null, item.title, item.category),
    castHeading: "Characters & Voice Cast",
    cast,
    relations
  };
}

const actorAvatarCache = new Map();

async function fetchWikiActorAvatar(name, signal) {
  const key = String(name || "").trim().toLowerCase();
  if (!key) return "";
  if (actorAvatarCache.has(key)) return actorAvatarCache.get(key);
  try {
    const url =
      "https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*" +
      `&titles=${encodeURIComponent(name.trim())}` +
      "&redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=300";
    const json = await fetchJSON(url, signal, {}, 2600);
    const pages = Object.values(json?.query?.pages || {});
    const src = pages[0]?.thumbnail?.source ? secureUrl(pages[0].thumbnail.source) : "";
    actorAvatarCache.set(key, src);
    return src;
  } catch (err) {
    if (err?.name === "AbortError") throw err;
    actorAvatarCache.set(key, "");
    return "";
  }
}

async function hydrateCastAvatars(cast, signal) {
  if (!Array.isArray(cast) || !cast.length) return cast;
  const targets = cast.filter((p) => p && p.name && !p.avatar).slice(0, 8);
  if (!targets.length) return cast;
  await Promise.all(
    targets.map(async (person) => {
      try {
        const avatar = await fetchWikiActorAvatar(person.name, signal);
        if (avatar) person.avatar = avatar;
      } catch {}
    })
  );
  return cast;
}

async function fetchTVMazeRichDetails(item, signal) {
  const ext = String(item.externalId || "");
  let show = null;

  if (ext.startsWith("tvmaze_")) {
    const id = ext.replace("tvmaze_", "");
    show = await fetchJSON(`https://api.tvmaze.com/shows/${encodeURIComponent(id)}?embed=cast`, signal, {}, 5000);
  } else if (ext.startsWith("imdb_")) {
    const imdbId = ext.replace("imdb_", "");
    const looked = await lookupTVMazeByIMDb(imdbId, signal);
    if (looked?.id) {
      show = await fetchJSON(`https://api.tvmaze.com/shows/${encodeURIComponent(looked.id)}?embed=cast`, signal, {}, 5000);
    }
  }

  // Only use title-based fallback when the item has no provider identity at all.
  // If an explicit IMDb/TVMaze ID cannot be resolved, using the first title-search
  // hit can incorrectly show another Harry Potter-related work's details.
  if (!show && !ext) {
    const raw = await fetchTVMazeRaw(item.title, signal);
    const normTitle = normalizeTitle(item.title);
    const exact = raw.find((entry) => normalizeTitle(entry?.name || "") === normTitle);
    if (exact?.id) {
      show = await fetchJSON(`https://api.tvmaze.com/shows/${encodeURIComponent(exact.id)}?embed=cast`, signal, {}, 5000);
    }
  }

  if (!show) return null;

  const castRaw = show._embedded?.cast || [];
  const seenActors = new Set();
  const cast = [];
  for (const c of castRaw) {
    const actor = c.person?.name || "";
    const charName = c.character?.name || "";
    if (!actor || seenActors.has(actor)) continue;
    seenActors.add(actor);
    cast.push({
      name: actor,
      subtitle: charName ? `as ${charName}` : "Cast",
      avatar: upgradePosterUrl(c.character?.image?.medium || c.person?.image?.medium || ""),
      bio: charName ? `${actor} plays ${charName}` : actor
    });
    if (cast.length >= 10) break;
  }

  if (!cast.length) {
    try {
      for (const name of imdbNameCandidates(item.title)) {
        const imdbData = await jsonp(
          () => `https://sg.media-imdb.com/suggests/${name[0]}/${encodeURIComponent(name)}.json`,
          signal,
          2800,
          `imdb$${name}`
        );
        const hit = (imdbData?.d || []).find(
          (r) =>
            (show.externals?.imdb && r.id === show.externals.imdb) ||
            normalizeTitle(r.l) === normalizeTitle(item.title)
        );
        if (hit?.s) {
          hit.s.split(",").map((s) => s.trim()).filter(Boolean).forEach((actorName) => {
            cast.push({
              name: actorName,
              subtitle: "Cast",
              avatar: "",
              bio: `${actorName} — Featured Cast`
            });
          });
          break;
        }
      }
    } catch {}
  }

  const rawStatus = String(show.status || "").trim();
  const airStatus =
    rawStatus === "Running"
      ? "Airing / Running"
      : rawStatus === "Ended"
      ? "Finished"
      : /^to be determined$/i.test(rawStatus)
      ? ""
      : rawStatus;

  await hydrateCastAvatars(cast, signal);

  return {
    airStatus,
    releaseYear: show.premiered ? show.premiered.slice(0, 4) : "",
    runtime: parseDurationMinutes(show.averageRuntime || show.runtime),
    score: show.rating?.average ? `${Number(show.rating.average).toFixed(1)} ★` : "",
    subline: [
      show.network?.name || show.webChannel?.name || show.language || "",
      show.premiered ? show.premiered.slice(0, 4) : "",
      show.runtime ? `${show.runtime} min` : ""
    ]
      .filter(Boolean)
      .join(" • "),
    genres: Array.isArray(show.genres) ? show.genres.slice(0, 5) : [],
    synopsis: stripHtmlTags(show.summary),
    trailerUrl: buildTrailerUrl(null, item.title, item.category),
    castHeading: "Cast",
    cast,
    relations: []
  };
}


function parseReleaseDateMs(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const ms = Date.parse(`${s}T00:00:00Z`);
    return Number.isFinite(ms) ? ms : null;
  }
  if (/^\d{4}-\d{2}$/.test(s)) {
    const ms = Date.parse(`${s}-01T00:00:00Z`);
    return Number.isFinite(ms) ? ms : null;
  }
  const parsed = Date.parse(s);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatShortReleaseDate(raw) {
  const ms = parseReleaseDateMs(raw);
  if (!ms) return "";
  return new Date(ms).toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" });
}

function computeMovieReleaseStatus({ releaseDate, year, synopsis, fallbackStatus }) {
  const now = new Date();
  const nowMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const relMs = parseReleaseDateMs(releaseDate);
  if (relMs) {
    if (relMs > nowMs) {
      return { status: "Upcoming", isUpcoming: true };
    }
    return { status: "Released", isUpcoming: false };
  }
  const yr = Number(year) || 0;
  const curYr = now.getUTCFullYear();
  if (yr > curYr) {
    return { status: "Upcoming", isUpcoming: true };
  }
  if (yr === curYr) {
    if (/upcoming|scheduled to be released|not yet released|to be released/i.test(String(synopsis || ""))) {
      return { status: "Upcoming", isUpcoming: true };
    }
    return { status: "", isUpcoming: false };
  }
  if (!yr && /upcoming|scheduled to be released|not yet released/i.test(String(synopsis || ""))) {
    return { status: "Upcoming", isUpcoming: true };
  }
  if (yr > 0 && yr < curYr) {
    return { status: "Released", isUpcoming: false };
  }
  return { status: fallbackStatus || "", isUpcoming: false };
}

async function fetchMovieRichDetails(item, signal) {
  let synopsis = "";
  let sublineParts = [];
  let cast = [];
  let relations = [];
  let releaseDate = "";
  let releaseYear = "";
  let imdbId = String(item.externalId || "").startsWith("imdb_")
    ? String(item.externalId).slice(5)
    : "";
  let movieRuntime = null;
  let movieGenres = [];

  // 1. IMDb Suggest for release year, top-billed stars & related franchise titles
  try {
    const clean = item.title.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (clean) {
      const imdbData = await jsonp(
        () => `https://sg.media-imdb.com/suggests/${clean[0]}/${encodeURIComponent(clean)}.json`,
        signal,
        2800,
        `imdb$${clean}`
      );
      const allHits = Array.isArray(imdbData?.d) ? imdbData.d : [];
      const hit = allHits.find(
        (r) =>
          (item.externalId && `imdb_${r.id}` === item.externalId) ||
          normalizeTitle(r.l) === normalizeTitle(item.title)
      );
      if (hit) {
        if (!imdbId && hit.id && /^tt\d+$/i.test(String(hit.id))) {
          imdbId = String(hit.id);
        }
        if (hit.y) {
          releaseYear = String(hit.y);
        }
        if (hit.s) {
          const stars = hit.s.split(",").map((s) => s.trim()).filter(Boolean);
          cast = stars.map((name) => ({
            name,
            subtitle: "Starring",
            avatar: "",
            bio: `${name} — Featured Cast`
          }));
        }
      }

      const movieTypes = new Set(["feature", "movie", "tvMovie"]);
      const baseTitle = extractFranchiseBase(item.title);
      const normCurrent = normalizeTitle(item.title);
      relations = allHits
        .filter((r) => {
          if (!r || !r.l || !String(r.id || "").startsWith("tt") || !movieTypes.has(r.qid)) return false;
          if (hit && r.id === hit.id) return false;
          const normCand = normalizeTitle(r.l);
          if (normCand === normCurrent) return false;
          return isRelatedFranchiseTitle(baseTitle, extractFranchiseBase(r.l));
        })
        .slice(0, 8)
        .map((r) => {
          const rawImg = Array.isArray(r.i) ? r.i[0] : (r.i?.imageUrl || "");
          const thumbUrl = rawImg ? rawImg.replace(/\._V1_.*\.jpg$/i, "._V1_QL80_UX600_.jpg") : "";
          const relLabel = hit?.y && r.y
            ? (Number(r.y) < Number(hit.y) ? "PREQUEL / EARLIER" : "SEQUEL / RELATED")
            : "RELATED";
          return {
            relationLabel: relLabel,
            title: r.l,
            category: "Movie",
            poster: secureUrl(thumbUrl),
            externalId: `imdb_${r.id}`,
            totalEpisodes: null
          };
        });
    }
  } catch {}

  // 2. iTunes Search for exact release date (ISO) when available
  try {
    const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(item.title)}&country=US&media=movie&entity=movie&limit=5`;
    const itunesJson = await fetchJSON(itunesUrl, signal, {}, 2600);
    const results = Array.isArray(itunesJson?.results) ? itunesJson.results : [];
    const normItemForItunes = normalizeTitle(item.title);
    const matched =
      results.find((m) => item.externalId && `itunes_${m.trackId}` === item.externalId) ||
      results.find((m) => normalizeTitle(m.trackName) === normItemForItunes) ||
      (releaseYear
        ? results.find((m) => {
            const nt = normalizeTitle(m.trackName);
            return String(m.releaseDate || "").startsWith(releaseYear) &&
              nt && normItemForItunes &&
              (nt === normItemForItunes || nt.startsWith(normItemForItunes + " ") || normItemForItunes.startsWith(nt + " "));
          })
        : null);
    if (matched?.releaseDate) {
      releaseDate = String(matched.releaseDate).slice(0, 10);
      if (!releaseYear) releaseYear = releaseDate.slice(0, 4);
    }
    if (matched?.trackTimeMillis > 0) {
      movieRuntime = Math.round(matched.trackTimeMillis / 60000);
    }
    if (matched?.primaryGenreName) {
      movieGenres = [matched.primaryGenreName];
    }
    if (!releaseDate) {
      try {
        const inUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(item.title)}&country=IN&media=movie&entity=movie&limit=5`;
        const inJson = await fetchJSON(inUrl, signal, {}, 2400);
        const inRes = Array.isArray(inJson?.results) ? inJson.results : [];
        const inMatch =
          inRes.find((m) => normalizeTitle(m.trackName) === normItemForItunes) ||
          (releaseYear
            ? inRes.find((m) => {
                const nt = normalizeTitle(m.trackName);
                return String(m.releaseDate || "").startsWith(releaseYear) &&
                  nt && normItemForItunes &&
                  (nt === normItemForItunes || nt.startsWith(normItemForItunes + " ") || normItemForItunes.startsWith(nt + " "));
              })
            : null);
        if (inMatch?.releaseDate) {
          releaseDate = String(inMatch.releaseDate).slice(0, 10);
          if (!releaseYear) releaseYear = releaseDate.slice(0, 4);
        }
        if (!movieRuntime && inMatch?.trackTimeMillis > 0) {
          movieRuntime = Math.round(inMatch.trackTimeMillis / 60000);
        }
        if (!movieGenres.length && inMatch?.primaryGenreName) {
          movieGenres = [inMatch.primaryGenreName];
        }
      } catch {}
    }
  } catch {}

  // 3. Wikipedia Summary for plot overview & fallback release date mentions
  try {
    const searchUrl =
      "https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search" +
      `&gsrsearch=${encodeURIComponent(item.title + " film")}&gsrlimit=3` +
      "&prop=extracts%7Cdescription&exintro=1&explaintext=1&exsentences=4";
    const wikiJson = await fetchJSON(searchUrl, signal, {}, 3200);
    const pages = Object.values(wikiJson?.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
    const isBadListPage = (p) => {
      const t = String(p?.title || "").toLowerCase();
      const d = String(p?.description || "").toLowerCase();
      const e = String(p?.extract || "").toLowerCase();
      return (
        /^list of\b/.test(t) ||
        /^upcoming films\b/.test(d) ||
        /^this is a list of\b/.test(e) ||
        /\blist of .* films\b/.test(t)
      );
    };
    const validPages = pages.filter((p) => !isBadListPage(p));
    const normItemTitle = normalizeTitle(item.title);
    const bestPage =
      validPages.find((p) => {
        const cleanWikiTitle = String(p.title || "")
          .replace(/\s*\((?:\d{4}\s+)?(?:[a-z]+\s+)?film\)\s*$/i, "")
          .replace(/\s*\(\d{4}\)\s*$/i, "")
          .trim();
        const normWikiTitle = normalizeTitle(cleanWikiTitle);
        const titleMatches = Boolean(
          normWikiTitle &&
          normItemTitle &&
          (normWikiTitle === normItemTitle ||
            (normItemTitle.length >= 4 && normWikiTitle.startsWith(normItemTitle + " ")) ||
            (normWikiTitle.length >= 4 && normItemTitle.startsWith(normWikiTitle + " ")))
        );
        const isFilm = /film|movie/i.test(`${p.title} ${p.description || ""}`);
        return titleMatches && isFilm;
      }) || null;
    if (bestPage?.extract) {
      synopsis = stripHtmlTags(bestPage.extract);
    }
    if (!releaseDate && synopsis) {
      const months = {
        january: "01", february: "02", march: "03", april: "04", may: "05", june: "06",
        july: "07", august: "08", september: "09", october: "10", november: "11", december: "12"
      };
      const usMatch = synopsis.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),\s+((?:19|20)\d{2})\b/i);
      const dmyMatch = !usMatch
        ? synopsis.match(/\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+((?:19|20)\d{2})\b/i)
        : null;
      if (usMatch) {
        const mm = months[usMatch[1].toLowerCase()];
        const dd = String(usMatch[2]).padStart(2, "0");
        releaseDate = `${usMatch[3]}-${mm}-${dd}`;
      } else if (dmyMatch) {
        const mm = months[dmyMatch[2].toLowerCase()];
        const dd = String(dmyMatch[1]).padStart(2, "0");
        releaseDate = `${dmyMatch[3]}-${mm}-${dd}`;
      }
      if (releaseDate && !releaseYear) releaseYear = releaseDate.slice(0, 4);
    }
    if (bestPage?.description && !sublineParts.length) {
      sublineParts.push(bestPage.description);
    }
  } catch {}

  // 4. Wikidata exact release date (P577, day precision >= 11) via IMDb ID (P345)
  if (!releaseDate && /^tt\d+$/i.test(imdbId)) {
    try {
      const sparql = `SELECT ?date WHERE { ?item wdt:P345 "${imdbId}" ; p:P577/psv:P577 [ wikibase:timeValue ?date ; wikibase:timePrecision ?prec ] . FILTER(?prec >= 11) } ORDER BY ?date LIMIT 5`;
      const wdUrl = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`;
      const wdJson = await fetchJSON(
        wdUrl,
        signal,
        { headers: { Accept: "application/sparql-results+json" } },
        2800
      );
      const bindings = Array.isArray(wdJson?.results?.bindings) ? wdJson.results.bindings : [];
      const isoMatch = bindings
        .map((b) => {
          const m = String(b?.date?.value || "").match(/^(\d{4}-\d{2}-\d{2})/);
          return m ? m[1] : "";
        })
        .find(Boolean);
      if (isoMatch) {
        releaseDate = isoMatch;
        if (!releaseYear) releaseYear = isoMatch.slice(0, 4);
      }
    } catch {}
  }

  const formattedDate = formatShortReleaseDate(releaseDate);
  const firstDesc = String(sublineParts[0] || "").trim();
  const descStartsWithYear = Boolean(releaseYear && firstDesc.startsWith(releaseYear));
  if (formattedDate) {
    sublineParts.unshift(`Release: ${formattedDate}`);
  } else if (releaseYear && !descStartsWithYear) {
    sublineParts.unshift(releaseYear);
  }

  const releaseInfo = computeMovieReleaseStatus({
    releaseDate,
    year: releaseYear,
    synopsis,
    fallbackStatus: ""
  });

  await hydrateCastAvatars(cast, signal);

  return {
    airStatus: releaseInfo.status,
    releaseDate,
    releaseYear,
    runtime: movieRuntime,
    score: "",
    subline: sublineParts.join(" • ") || "Feature Film",
    genres: movieGenres,
    synopsis,
    trailerUrl: buildTrailerUrl(null, item.title, "Movie"),
    castHeading: "Top Cast",
    cast,
    relations
  };
}

function formatKitsuStatus(rawStatus) {
  const s = String(rawStatus || "").toLowerCase().trim();
  const map = {
    current: "Airing / Releasing",
    finished: "Finished",
    upcoming: "Upcoming",
    unreleased: "Upcoming",
    tba: ""
  };
  if (s in map) return map[s];
  return s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, " ") : "";
}

async function fetchKitsuRichFallback(item, signal) {
  const isComic = item.category === "Comic";
  const endpoint = isComic ? "manga" : "anime";
  const res = await fetchJSON(
    `https://kitsu.io/api/edge/${endpoint}?filter%5Btext%5D=${encodeURIComponent(item.title)}&page%5Blimit%5D=1&include=characters.character`,
    signal,
    { headers: { Accept: "application/vnd.api+json" } },
    4800
  );
  const row = res?.data?.[0];
  const attr = row?.attributes;
  if (!attr) return null;

  const included = Array.isArray(res?.included) ? res.included : [];
  const charMap = new Map();
  included.forEach((inc) => {
    if (inc.type === "characters" && inc.id) {
      charMap.set(String(inc.id), inc.attributes || {});
    }
  });

  const cast = [];
  for (const [, cAttr] of charMap.entries()) {
    const cName = cAttr.name || cAttr.canonicalName || "";
    if (!cName) continue;
    cast.push({
      name: cName,
      subtitle: "Character",
      avatar: upgradePosterUrl(cAttr.image?.original || cAttr.image?.medium || ""),
      bio: `${cName} — Character`
    });
    if (cast.length >= 10) break;
  }

  const ratingNum = Number(attr.averageRating);
  return {
    airStatus: formatKitsuStatus(attr.status),
    releaseYear: attr.startDate ? String(attr.startDate).slice(0, 4) : "",
    runtime: isComic ? null : parseDurationMinutes(attr.episodeLength),
    score: ratingNum > 0 ? `${(ratingNum / 10).toFixed(1)} ★` : "",
    subline: [
      attr.subtype ? String(attr.subtype).toUpperCase() : isComic ? "COMIC" : "ANIME",
      attr.startDate ? attr.startDate.slice(0, 4) : ""
    ].filter(Boolean).join(" • "),
    genres: [],
    synopsis: stripHtmlTags(attr.synopsis),
    trailerUrl: !isComic
      ? attr.youtubeVideoId
        ? `https://www.youtube.com/watch?v=${encodeURIComponent(attr.youtubeVideoId)}`
        : buildTrailerUrl(null, item.title, "Anime")
      : "",
    castHeading: isComic ? "Characters" : "Characters & Voice Cast",
    cast,
    relations: []
  };
}

async function fetchRichDetailsForItem(item, signal = new AbortController().signal) {
  const cacheKey = getDetailsCacheKey(item);
  const cached = getCachedDetails(cacheKey);
  if (cached) return cached;

  let data = null;
  if (item.category === "Anime" || item.category === "Comic") {
    try {
      data = await fetchAniListRichDetails(item, signal);
    } catch (err) {
      if (err.name === "AbortError") throw err;
    }
    if (!data) {
      try {
        data = await fetchJikanRichFallback(item, signal);
      } catch (err) {
        if (err.name === "AbortError") throw err;
      }
    }
    if (!data) {
      try {
        data = await fetchKitsuRichFallback(item, signal);
      } catch (err) {
        if (err.name === "AbortError") throw err;
      }
    }
    // MangaDex browser fallback removed (403/CORS blocked on client-side hosts).
  } else if (item.category === "Series" || item.category === "K-Drama") {
    data = await fetchTVMazeRichDetails(item, signal);
  } else if (item.category === "Movie") {
    data = await fetchMovieRichDetails(item, signal);
  }

  if (data) {
    setCachedDetails(cacheKey, data, item);
  }
  return data;
}

function renderDetailsProgressSegments(item, normalizedStat) {
  const totalEp = parsePositiveIntOrNull(item.totalEpisodes);
  const cleanTs = isReadingCategory(item.category) ? "" : getEffectiveTimestamp(item.timestamp);

  if (item.category === "Movie") {
    if (cleanTs && normalizedStat !== "Completed") {
      return `Paused at <strong class="details-num-strong">${cleanTs}</strong>`;
    }
    if (Number(item.rating) > 0) {
      return `Your rating <strong class="details-num-strong">★ ${Number(item.rating)}</strong>`;
    }
    return "";
  }
  if (isReadingCategory(item.category)) {
    const cur = Math.max(1, parseInt(item.episode, 10) || 1);
    const chPhrase = totalEp
      ? `Chapter <strong class="details-num-strong">${cur}</strong> of <span class="details-cap-text">${totalEp}</span>`
      : `Chapter <strong class="details-num-strong">${cur}</strong>`;
    return normalizedStat === "Completed" ? `${chPhrase} • Done` : chPhrase;
  }
  const cur = Math.max(1, parseInt(item.episode, 10) || 1);
  const prefix =
    item.category === "Series" || item.category === "K-Drama"
      ? `Season <strong class="details-num-strong">${item.season || 1}</strong> • `
      : "";
  const epPhrase = totalEp
    ? `Episode <strong class="details-num-strong">${cur}</strong> of <span class="details-cap-text">${totalEp}</span>`
    : `Episode <strong class="details-num-strong">${cur}</strong>`;
  const tsPart = cleanTs && normalizedStat !== "Completed" ? ` • ${cleanTs}` : "";
  return `${prefix}${epPhrase}${tsPart}${timeLeftPhrase(item, normalizedStat, totalEp, cur)}`;
}

function timeLeftPhrase(item, normalizedStat, totalEp, cur) {
  if (normalizedStat === "Completed" || normalizedStat === "Dropped") return "";
  const runtime = parseDurationMinutes(item.runtime);
  if (!runtime || !totalEp) return "";
  // A planned title still at episode 1 has not been started, so count every episode
  const watched = normalizedStat === "Plan to Watch" && cur <= 1 ? 0 : cur;
  if (totalEp <= watched) return "";
  const mins = (totalEp - watched) * runtime;
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  const time = h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
  const scope = item.category === "Series" || item.category === "K-Drama" ? " in this season" : "";
  return ` • about ${time} left${scope}`;
}

function syncDetailsProgressCard(item) {
  if (!item) return;
  const normalizedStat = normalizeStatusForCategory(item.status, item.category);
  const pct = getProgressPercent(item, normalizedStat);
  const maxEp = parsePositiveIntOrNull(item.totalEpisodes);
  const isAtCap = Boolean(maxEp && (parseInt(item.episode, 10) || 0) >= maxEp);

  detailsStatusPill.textContent = normalizedStat;
  detailsStatusPill.classList.toggle("completed", normalizedStat === "Completed");
  detailsProgressText.innerHTML = renderDetailsProgressSegments(item, normalizedStat);

  if (pct !== null) {
    detailsProgressTrack.classList.remove("hidden");
    detailsProgressFill.style.width = `${pct}%`;
    detailsProgressFill.classList.toggle("completed", normalizedStat === "Completed");
  } else {
    detailsProgressTrack.classList.add("hidden");
  }

  if (normalizedStat === "Completed") {
    detailsQuickPlusBtn.classList.add("hidden");
  } else {
    detailsQuickPlusBtn.classList.remove("hidden");
    if (item.category === "Movie" || isAtCap) {
      detailsQuickPlusBtn.textContent = "Mark Completed";
      detailsQuickPlusBtn.disabled = false;
    } else if (item.category === "Comic") {
      detailsQuickPlusBtn.textContent = "+1 Ch";
      detailsQuickPlusBtn.disabled = false;
    } else {
      detailsQuickPlusBtn.textContent = "+1 Ep";
      detailsQuickPlusBtn.disabled = false;
    }
  }
}

function renderRichDetailsPayload(rich, item) {
  detailsBadgesRow.innerHTML = "";
  detailsGenreChips.innerHTML = "";
  detailsLinksRow.innerHTML = "";
  detailsCastStrip.innerHTML = "";
  detailsCastBioCard.classList.add("hidden");
  detailsRelationsStrip.innerHTML = "";

  // Category is already shown in the sheet eyebrow above the title.

  if (rich?.airStatus) {
    const airBadge = document.createElement("span");
    const isAiring = /airing|releasing|running/i.test(rich.airStatus);
    const isUpcoming = /upcoming/i.test(rich.airStatus);
    airBadge.className = `details-badge ${isAiring ? "airing" : isUpcoming ? "upcoming" : ""}`;
    airBadge.textContent = rich.airStatus;
    detailsBadgesRow.appendChild(airBadge);
  }

  if (rich?.score) {
    const scoreBadge = document.createElement("span");
    scoreBadge.className = "details-badge score";
    scoreBadge.textContent = rich.score;
    detailsBadgesRow.appendChild(scoreBadge);
  }

  detailsSubline.textContent = rich?.subline || "";
  detailsSubline.classList.toggle("hidden", !detailsSubline.textContent);

  (rich?.genres || []).forEach((g) => {
    const chip = document.createElement("span");
    chip.className = "details-genre-chip";
    chip.textContent = g;
    detailsGenreChips.appendChild(chip);
  });

  if (rich?.trailerUrl) {
    const trailerLink = document.createElement("a");
    trailerLink.className = "details-trailer-btn";
    trailerLink.href = rich.trailerUrl;
    trailerLink.target = "_blank";
    trailerLink.rel = "noopener noreferrer";
    trailerLink.textContent = "▶ Watch Trailer";
    detailsLinksRow.appendChild(trailerLink);
  }

  if (rich?.synopsis) {
    detailsSynopsisText.textContent = rich.synopsis;
    detailsSynopsisText.classList.add("clamped");
    detailsSynopsisSection.classList.remove("hidden");
    detailsSynopsisToggle.textContent = "Read more";
    detailsSynopsisToggle.classList.add("hidden");
    requestAnimationFrame(() => {
      const isOverflowing =
        detailsSynopsisText.scrollHeight > detailsSynopsisText.clientHeight + 2;
      if (!isOverflowing) {
        detailsSynopsisText.classList.remove("clamped");
        return;
      }
      detailsSynopsisToggle.classList.remove("hidden");
      detailsSynopsisToggle.onclick = () => {
        const clamped = detailsSynopsisText.classList.toggle("clamped");
        detailsSynopsisToggle.textContent = clamped ? "Read more" : "Show less";
      };
    });
  } else {
    detailsSynopsisSection.classList.add("hidden");
  }

  if (rich?.cast && rich.cast.length) {
    detailsCastHeading.textContent = rich.castHeading || "Cast & Characters";
    rich.cast.forEach((person) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "cast-mini-card";

      if (person.avatar) {
        const img = document.createElement("img");
        img.className = "cast-avatar";
        img.src = person.avatar;
        img.alt = person.name;
        img.loading = "lazy";
        img.referrerPolicy = "no-referrer";
        img.onerror = () => {
          const fallback = document.createElement("div");
          fallback.className = "cast-avatar";
          fallback.textContent = getInitials(person.name);
          img.replaceWith(fallback);
        };
        card.appendChild(img);
      } else {
        const initials = document.createElement("div");
        initials.className = "cast-avatar";
        initials.textContent = getInitials(person.name);
        card.appendChild(initials);
      }

      const nameEl = document.createElement("span");
      nameEl.className = "cast-name";
      nameEl.textContent = person.name;

      const roleEl = document.createElement("span");
      roleEl.className = "cast-role";
      roleEl.textContent = person.subtitle || "";

      card.appendChild(nameEl);
      card.appendChild(roleEl);

      card.addEventListener("click", () => {
        const wasActive = card.classList.contains("active");
        detailsCastStrip.querySelectorAll(".cast-mini-card").forEach((c) => c.classList.remove("active"));
        if (wasActive) {
          detailsCastBioCard.classList.add("hidden");
        } else {
          card.classList.add("active");
          detailsCastBioCard.textContent = person.bio || `${person.name} — ${person.subtitle}`;
          detailsCastBioCard.classList.remove("hidden");
        }
      });

      detailsCastStrip.appendChild(card);
    });
    detailsCastSection.classList.remove("hidden");
  } else {
    detailsCastSection.classList.add("hidden");
  }

  if (rich?.relations && rich.relations.length) {
    rich.relations.forEach((rel) => {
      const relCard = document.createElement("div");
      relCard.className = "relation-pill-card";

      if (rel.poster) {
        const img = document.createElement("img");
        img.className = "relation-thumb";
        img.src = rel.poster;
        img.alt = "";
        img.loading = "lazy";
        img.referrerPolicy = "no-referrer";
        relCard.appendChild(img);
      }

      const info = document.createElement("div");
      info.className = "relation-info";

      const typeEl = document.createElement("span");
      typeEl.className = "relation-type";
      typeEl.textContent = rel.relationLabel;

      const titleEl = document.createElement("span");
      titleEl.className = "relation-title";
      titleEl.textContent = rel.title;

      const existingMatch = entries.find(
        (x) =>
          x.category === rel.category &&
          ((rel.externalId && x.externalId === rel.externalId) ||
            normalizeTitle(x.title) === normalizeTitle(rel.title))
      );

      const btn = document.createElement("button");
      btn.type = "button";
      if (existingMatch) {
        btn.className = "relation-action-btn relation-action-round in-lib";
        btn.textContent = "✓";
        const label = `In Library (${existingMatch.status}) — ${rel.title}`;
        btn.title = label;
        btn.setAttribute("aria-label", label);
        btn.onclick = (e) => {
          e.stopPropagation();
          openDetailsSheet(existingMatch);
        };
      } else {
        btn.className = "relation-action-btn relation-action-round";
        btn.textContent = "+";
        const label = `Add ${rel.title}`;
        btn.title = label;
        btn.setAttribute("aria-label", label);
        btn.onclick = (e) => {
          e.stopPropagation();
          openRelationAddSheet(rel, btn, () => {
            if (activeDetailsItemId) {
              const cur = entries.find((x) => x.id === activeDetailsItemId);
              if (cur) openDetailsSheet(cur);
            }
          });
        };
      }

      info.appendChild(typeEl);
      info.appendChild(titleEl);
      relCard.appendChild(info);
      relCard.appendChild(btn);

      relCard.classList.add("is-clickable");
      relCard.addEventListener("click", async () => {
        if (existingMatch) {
          openDetailsSheet(existingMatch);
          return;
        }
        const previewItem = {
          id: `rel_preview_${rel.externalId || normalizeTitle(rel.title)}`,
          title: rel.title,
          category: rel.category || "Anime",
          poster: rel.poster || "",
          externalId: rel.externalId || "",
          totalEpisodes: rel.totalEpisodes || null,
          status: rel.category === "Comic" ? "Plan to Read" : "Plan to Watch",
          episode: 1,
          season: 1,
          notes: ""
        };
        openAddSheetWithPrefill(previewItem);
      });

      detailsRelationsStrip.appendChild(relCard);
    });
    detailsRelationsSection.classList.remove("hidden");
  } else {
    detailsRelationsSection.classList.add("hidden");
  }
}

const bottomSheetEl = entrySheetBackdrop ? entrySheetBackdrop.querySelector(".bottom-sheet") : null;
let activeDetailsAbortController = null;

function setSheetDisplayMode(mode) {
  // mode: "details" | "edit" | "add"
  if (bottomSheetEl) bottomSheetEl.scrollTop = 0;
  if (mode === "details") {
    entryDetailsView.classList.remove("hidden");
    categoryTabs.classList.add("hidden");
    mediaForm.classList.add("hidden");
    batchSavedBanner.classList.add("hidden");
    sheetCoverPreview.classList.add("hidden");
    sheetBackToDetailsBtn.classList.add("hidden");
    sheetRefreshBtn.classList.remove("hidden");
  } else if (mode === "edit") {
    entryDetailsView.classList.add("hidden");
    categoryTabs.classList.remove("hidden");
    mediaForm.classList.remove("hidden");
    sheetBackToDetailsBtn.classList.remove("hidden");
    sheetRefreshBtn.classList.remove("hidden");
  } else {
    entryDetailsView.classList.add("hidden");
    categoryTabs.classList.remove("hidden");
    mediaForm.classList.remove("hidden");
    sheetBackToDetailsBtn.classList.add("hidden");
    sheetRefreshBtn.classList.add("hidden");
  }
}

async function openDetailsSheet(item) {
  if (!item) return;
  if (activeDetailsAbortController) {
    activeDetailsAbortController.abort();
    activeDetailsAbortController = null;
  }
  activeDetailsItemId = item.id;
  editEntryId.value = item.id;
  const fetchToken = ++activeDetailsFetchToken;

  setSheetDisplayMode("details");
  sheetModeBadge.textContent = item.category;
  sheetTitle.textContent = item.title;

  const hdPoster = upgradePosterUrl(item.poster);
  detailsPosterBox.innerHTML = "";
  if (hdPoster) {
    const img = document.createElement("img");
    img.src = hdPoster;
    img.alt = `${item.title} poster`;
    img.referrerPolicy = "no-referrer";
    img.onerror = () => {
      detailsPosterBox.textContent = item.category;
    };
    detailsPosterBox.appendChild(img);
  } else {
    detailsPosterBox.textContent = item.category;
  }

  syncDetailsProgressCard(item);
  if (typeof window.__mtRenderNewSeasonBanner === "function") {
    window.__mtRenderNewSeasonBanner(item);
  }

  if (item.notes && item.notes.trim()) {
    detailsNoteText.textContent = item.notes.trim();
    detailsNoteBox.classList.remove("hidden");
  } else {
    detailsNoteBox.classList.add("hidden");
  }

  const cacheKey = getDetailsCacheKey(item);
  const cachedRich = getCachedDetails(cacheKey);
  if (cachedRich) {
    renderRichDetailsPayload(cachedRich, item);
    detailsLoadingBar.classList.add("hidden");
  } else {
    renderRichDetailsPayload(null, item);
    detailsLoadingBar.classList.remove("hidden");
  }

  revealEntrySheet();

  try {
    const ctrl = new AbortController();
    activeDetailsAbortController = ctrl;
    const rich = await fetchRichDetailsForItem(item, ctrl.signal);
    if (activeDetailsAbortController === ctrl) activeDetailsAbortController = null;
    if (fetchToken !== activeDetailsFetchToken || activeDetailsItemId !== item.id) return;
    detailsLoadingBar.classList.add("hidden");
    if (rich) {
      let metaChanged = false;
      if (rich.releaseDate && rich.releaseDate !== item.releaseDate) {
        item.releaseDate = rich.releaseDate;
        metaChanged = true;
      }
      if (rich.airStatus && rich.airStatus !== item.airStatus) {
        item.airStatus = rich.airStatus;
        metaChanged = true;
      }
      const yrMatch = String(rich.subline || "").match(/\b(19|20)\d{2}\b/);
      if (yrMatch && yrMatch[0] !== item.releaseYear) {
        item.releaseYear = yrMatch[0];
        metaChanged = true;
      }
      if (item.category !== "Comic" && rich.runtime && !parseDurationMinutes(item.runtime)) {
        const parsedRt = parseDurationMinutes(rich.runtime);
        if (parsedRt) {
          item.runtime = parsedRt;
          metaChanged = true;
        }
      }
      if (metaChanged) {
        saveCloudCache(currentUser?.uid, entries);
        if (!currentUser) saveLocalEntries(entries);
      }
      syncDetailsProgressCard(item);
      renderRichDetailsPayload(rich, item);
    } else {
      detailsSubline.textContent = "Extra details unavailable right now • Tap ↻ to retry";
      detailsSubline.classList.remove("hidden");
    }
  } catch (err) {
    if (activeDetailsAbortController && activeDetailsAbortController.signal.aborted) return;
    if (fetchToken === activeDetailsFetchToken) {
      detailsLoadingBar.classList.add("hidden");
      if (err?.name !== "AbortError") {
        detailsSubline.textContent = "Could not load details • Tap ↻ to retry";
        detailsSubline.classList.remove("hidden");
      }
    }
  } finally {
    if (fetchToken === activeDetailsFetchToken) {
      detailsLoadingBar.classList.add("hidden");
    }
  }
}

let returnToDetailsAfterAdd = null;

function getSheetScrollContainer() {
  if (!entrySheetBackdrop) return null;
  const candidates = [
    entrySheetBackdrop.querySelector(".entry-sheet"),
    entrySheetBackdrop.querySelector(".sheet-body"),
    entrySheetBackdrop.querySelector(".modal-card"),
    entrySheetBackdrop
  ].filter(Boolean);
  for (const el of candidates) {
    if (el.scrollHeight > el.clientHeight + 4) return el;
  }
  return candidates[0] || null;
}

function captureDetailsReturnSnapshot() {
  if (!entrySheetBackdrop || entrySheetBackdrop.classList.contains("hidden")) return null;
  if (!entryDetailsView || entryDetailsView.classList.contains("hidden")) return null;
  if (!activeDetailsItemId) return null;
  const scroller = getSheetScrollContainer();
  return {
    itemId: activeDetailsItemId,
    scrollTop: scroller ? scroller.scrollTop : 0
  };
}

function openAddSheetWithPrefill(prefill) {
  const snapshot = captureDetailsReturnSnapshot();
  if (snapshot) returnToDetailsAfterAdd = snapshot;
  batchSavedBanner.classList.add("hidden");
  resetSheetForm(false);
  renderEntryListChoices([]);
  setSheetDisplayMode("add");
  applyCategoryLayout(prefill.category || "Anime", false);
  posterUrlInput.value = "";
  titleInput.value = prefill.title || "";
  const hdPoster = upgradePosterUrl(prefill.poster || "");
  selectedPoster.value = hdPoster;
  selectedExternalId.value = prefill.externalId || "";
  selectedTotalEpisodes.value = prefill.totalEpisodes ? String(prefill.totalEpisodes) : "";
  selectedApiTotalEpisodes.value = prefill.totalEpisodes ? String(prefill.totalEpisodes) : "";
  manualTotalInput.value = prefill.totalEpisodes ? String(prefill.totalEpisodes) : "";
  setSelectedMetaDraftFromObj(prefill, prefill.category || "Anime");
  if (hdPoster) {
    sheetCoverPreview.src = hdPoster;
    sheetCoverPreview.classList.remove("hidden");
  }
  syncStepperCapsUI();
  requestAnimationFrame(() => revealEntrySheet());
}

// ==========================================
// 9. BOTTOM SHEET: ADD, EDIT, BATCH SAVE, DELETE
// ==========================================
function resetSheetForm(keepCategoryAndStatus = false) {
  const prevStatus = statusSelectValueInput ? statusSelectValueInput.value : "";
  editEntryId.value = "";
  posterUrlInput.value = "";
  selectedPoster.value = "";
  selectedExternalId.value = "";
  selectedTotalEpisodes.value = "";
  selectedApiTotalEpisodes.value = "";
  selectedMaxSeasons.value = "";
  activeSeasonEpisodesMap = null;
  clearSelectedMetaDraft();

  titleInput.value = "";
  seasonInput.value = "1";
  episodeInput.value = "1";
  timestampInput.value = "";
  manualTotalInput.value = "";
  notesInput.value = "";
  const ratingEl = document.getElementById("ratingInput");
  const rewatchEl = document.getElementById("rewatchInput");
  if (ratingEl) ratingEl.value = "";
  if (rewatchEl) rewatchEl.value = "0";

  sheetCoverPreview.classList.add("hidden");
  sheetCoverPreview.removeAttribute("src");
  sheetRefreshBtn.classList.add("hidden");
  sheetModeBadge.textContent = "Library";
  sheetTitle.textContent = "Add Media";
  submitBtn.textContent = "Save to Library";
  saveAndAnotherBtn.classList.remove("hidden");
  sheetActions.classList.add("two-col");
  sheetDeleteRow.classList.add("hidden");

  applyCategoryLayout(activeCategory, keepCategoryAndStatus);
  renderEntryListChoices([]);
  if (keepCategoryAndStatus && prevStatus) {
    populateFormStatuses(activeCategory, prevStatus);
  }
  hideSuggestions();
}

let entrySheetCloseTimer = null;

function revealEntrySheet() {
  clearTimeout(entrySheetCloseTimer);
  entrySheetBackdrop.classList.remove("hidden");
  syncModalScrollState();
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      entrySheetBackdrop.classList.add("is-open");
    });
  });
}

function openAddSheet() {
  activeDetailsItemId = "";
  batchSavedBanner.classList.add("hidden");
  resetSheetForm(false);
  renderEntryListChoices([]);
  setSheetDisplayMode("add");
  revealEntrySheet();
}

let editHydrationToken = 0;
async function openEditSheet(item) {
  const hydrationToken = ++editHydrationToken;
  activeDetailsItemId = item.id;
  batchSavedBanner.classList.add("hidden");
  setSheetDisplayMode("edit");
  applyCategoryLayout(item.category, false);

  editEntryId.value = item.id;
  posterUrlInput.value = item.posterCustom ? item.poster || "" : "";
  titleInput.value = item.title;
  const hdPoster = upgradePosterUrl(item.poster);
  selectedPoster.value = hdPoster;
  selectedExternalId.value = item.externalId || "";
  selectedTotalEpisodes.value = item.totalEpisodes ? String(item.totalEpisodes) : "";
  selectedApiTotalEpisodes.value = item.apiTotalEpisodes ? String(item.apiTotalEpisodes) : "";
  selectedMaxSeasons.value = item.maxSeasons ? String(item.maxSeasons) : "";
  activeSeasonEpisodesMap = null;
  setSelectedMetaDraftFromObj(item, item.category);

  populateFormStatuses(item.category, item.status);
  seasonInput.value = item.season || 1;
  episodeInput.value = item.category === "Movie" ? 1 : Math.max(1, parseInt(item.episode, 10) || 1);
  timestampInput.value = getEffectiveTimestamp(item.timestamp);
  manualTotalInput.value = item.totalEpisodes ? String(item.totalEpisodes) : "";
  notesInput.value = item.notes || "";
  const ratingEl = document.getElementById("ratingInput");
  const rewatchEl = document.getElementById("rewatchInput");
  if (ratingEl) ratingEl.value = item.rating ? String(item.rating) : "";
  if (rewatchEl) rewatchEl.value = String(Math.max(0, parseInt(item.rewatches, 10) || 0));
  renderEntryListChoices(item.lists || []);

  sheetModeBadge.textContent = item.category;
  sheetTitle.textContent = item.title;
  sheetRefreshBtn.classList.remove("hidden");
  if (hdPoster) {
    sheetCoverPreview.src = hdPoster;
    sheetCoverPreview.classList.remove("hidden");
  } else {
    sheetCoverPreview.classList.add("hidden");
  }

  submitBtn.textContent = "Save Changes";
  saveAndAnotherBtn.classList.add("hidden");
  sheetActions.classList.remove("two-col");
  sheetDeleteRow.classList.remove("hidden");

  syncStepperCapsUI();
  hideSuggestions();

  revealEntrySheet();

  // Auto-hydrate missing totalEpisodes / HD poster in background if old 1.0.3 entry lacks them
  if (!item.totalEpisodes && item.category !== "Movie") {
    const changed = await refreshSingleEntryMetadata(item, true);
    if (changed && hydrationToken === editHydrationToken && editEntryId.value === item.id) {
      selectedPoster.value = item.poster || "";
      selectedExternalId.value = item.externalId || "";
      selectedTotalEpisodes.value = item.totalEpisodes ? String(item.totalEpisodes) : "";
      selectedApiTotalEpisodes.value = item.apiTotalEpisodes ? String(item.apiTotalEpisodes) : "";
      selectedMaxSeasons.value = item.maxSeasons ? String(item.maxSeasons) : "";
      manualTotalInput.value = item.totalEpisodes ? String(item.totalEpisodes) : "";
      if (item.poster) {
        sheetCoverPreview.src = item.poster;
        sheetCoverPreview.classList.remove("hidden");
      }
      syncStepperCapsUI();
    }
  } else if (
    (item.category === "Series" || item.category === "K-Drama") &&
    String(item.externalId || "").startsWith("tvmaze_")
  ) {
    const tvId = item.externalId.replace("tvmaze_", "");
    const seasonMeta = await fetchTVMazeSeasonsMetadata(tvId);
    if (seasonMeta && editEntryId.value === item.id) {
      selectedMaxSeasons.value = String(seasonMeta.maxSeasons);
      activeSeasonEpisodesMap = seasonMeta.epMap;
      const sNum = Math.max(1, parseInt(seasonInput.value, 10) || 1);
      if (!manualTotalInput.value && seasonMeta.epMap[sNum]) {
        selectedTotalEpisodes.value = String(seasonMeta.epMap[sNum]);
        selectedApiTotalEpisodes.value = String(seasonMeta.epMap[sNum]);
        manualTotalInput.value = String(seasonMeta.epMap[sNum]);
      }
      syncStepperCapsUI();
    }
  }
}

function closeEntrySheet() {
  hideSuggestions();
  clearTimeout(entrySheetCloseTimer);
  entrySheetBackdrop.classList.remove("is-open");
  entrySheetBackdrop.classList.add("hidden");
  syncModalScrollState();
}

openAddSheetBtn?.addEventListener("click", openAddSheet);
if (desktopAddBtn) desktopAddBtn.addEventListener("click", openAddSheet);
if (mobileLibraryNavBtn) mobileLibraryNavBtn.addEventListener("click", () => {
  const discoverOpen = !document.getElementById("discoverView")?.classList.contains("hidden");
  const alreadyClean = !discoverOpen && activeListFilter === "" && libraryCategoryFilter === "All";
  if (alreadyClean) {
    document.querySelector(".library-header")?.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  activeListFilter = ""; libraryCategoryFilter = "All";
  categoryFilterPills.querySelectorAll("[data-category]").forEach((x) => x.classList.toggle("active", x.dataset.category === "All"));
  if (libraryHeading) libraryHeading.textContent = "Your Library";
  renderCustomListNav(); renderLibraryGrid();
  document.querySelector(".library-header")?.scrollIntoView({ behavior: "smooth", block: "start" });
});
if (mobileListsNavBtn) mobileListsNavBtn.addEventListener("click", openListsManager);
closeEntrySheetBtn.addEventListener("click", () => closeEntrySheet());

if (detailsEditFooterBtn) {
  detailsEditFooterBtn.addEventListener("click", () => {
    const item = entries.find((x) => x.id === activeDetailsItemId);
    if (item) openEditSheet(item);
  });
}

if (sheetBackToDetailsBtn) {
  sheetBackToDetailsBtn.addEventListener("click", () => {
    const item = entries.find((x) => x.id === editEntryId.value);
    if (item) openDetailsSheet(item);
  });
}

if (detailsCloseFooterBtn) {
  detailsCloseFooterBtn.addEventListener("click", () => closeEntrySheet());
}

if (detailsQuickPlusBtn) {
  detailsQuickPlusBtn.addEventListener("click", async () => {
    const item = entries.find((x) => x.id === activeDetailsItemId);
    if (!item) return;
    const maxEp = parsePositiveIntOrNull(item.totalEpisodes);
    const isAtCap = Boolean(maxEp && (parseInt(item.episode, 10) || 0) >= maxEp);
    if (item.category === "Movie" || isAtCap) {
      await markEntryCompleted(item.id);
    } else {
      await quickIncrementCard(item.id);
    }
    syncDetailsProgressCard(item);
  });
}

entrySheetBackdrop.addEventListener("click", (e) => {
  if (e.target === entrySheetBackdrop) closeEntrySheet();
});

sheetDeleteBtn.addEventListener("click", async () => {
  const item = entries.find((x) => x.id === editEntryId.value);
  if (!item) return;
  await deleteEntry(item);
});

async function handleSaveEntry(addAnother = false) {
  const title = titleInput.value.trim();
  if (!title) {
    titleInput.focus();
    return;
  }

  const isEditing = Boolean(editEntryId.value);
  const existingItem = isEditing ? entries.find((x) => x.id === editEntryId.value) : null;
  const _whPrev = existingItem ? { status: existingItem.status, episode: existingItem.episode, rating: existingItem.rating } : null;
  const normalizedStatus = normalizeStatusForCategory(statusSelectValueInput ? statusSelectValueInput.value : "", activeCategory);

  const resolvedTotalEp =
    activeCategory === "Movie"
      ? null
      : parsePositiveIntOrNull(manualTotalInput.value) ||
        parsePositiveIntOrNull(selectedTotalEpisodes.value) ||
        null;

  const resolvedApiTotalEp =
    activeCategory === "Movie"
      ? null
      : parsePositiveIntOrNull(selectedApiTotalEpisodes.value) ||
        existingItem?.apiTotalEpisodes ||
        null;

  const resolvedMaxSeasons =
    activeCategory === "Series" || activeCategory === "K-Drama"
      ? parsePositiveIntOrNull(selectedMaxSeasons.value) || existingItem?.maxSeasons || null
      : null;

  let cleanSeason =
    activeCategory === "Series" || activeCategory === "K-Drama"
      ? Math.max(1, parseInt(seasonInput.value, 10) || 1)
      : 1;
  if (resolvedMaxSeasons && cleanSeason > resolvedMaxSeasons) {
    cleanSeason = resolvedMaxSeasons;
  }

  let cleanEp =
    activeCategory === "Movie" ? 0 : Math.max(1, parseInt(episodeInput.value, 10) || 1);
  if (activeCategory !== "Movie" && resolvedTotalEp && cleanEp > resolvedTotalEp) {
    cleanEp = resolvedTotalEp;
  }

  const customPosterUrl = posterUrlInput.value.trim();
  if (customPosterUrl && !/^https?:\/\/\S+$/i.test(customPosterUrl)) {
    showToast("Poster URL must start with http:// or https://");
    return;
  }

  const entryData = {
    id: isEditing ? editEntryId.value : `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    category: activeCategory,
    title,
    titleEnglish: selectedMetaDraft.titleEnglish || existingItem?.titleEnglish || "",
    titleRomaji: selectedMetaDraft.titleRomaji || existingItem?.titleRomaji || "",
    status: normalizedStatus,
    season: cleanSeason,
    episode: cleanEp,
    totalEpisodes: resolvedTotalEp,
    apiTotalEpisodes: resolvedApiTotalEp,
    maxSeasons: resolvedMaxSeasons,
    timestamp:
      isReadingCategory(activeCategory)
        ? ""
        : normalizedStatus === "Completed"
        ? ""
        : normalizeTimestamp(timestampInput.value),
    rating: (() => {
      const v = parseFloat(document.getElementById("ratingInput")?.value || "");
      return Number.isFinite(v) && v >= 1 && v <= 10 ? v : null;
    })(),
    rewatches: Math.max(0, parseInt(document.getElementById("rewatchInput")?.value || "0", 10) || 0),
    createdAt: existingItem?.createdAt || existingItem?.updatedAt || Date.now(),
    notes: notesInput.value.trim(),
    lists: selectedEntryLists(),
    poster: customPosterUrl || upgradePosterUrl(existingItem?.posterCustom ? (selectedPoster.value === upgradePosterUrl(existingItem.poster) ? "" : selectedPoster.value) : selectedPoster.value || existingItem?.poster || ""),
    posterCustom: Boolean(customPosterUrl),
    externalId: selectedExternalId.value || existingItem?.externalId || "",
    genres: selectedMetaDraft.genres.length
      ? selectedMetaDraft.genres.slice(0, 8)
      : normalizeGenresArray(existingItem?.genres),
    releaseDate: selectedMetaDraft.releaseDate || existingItem?.releaseDate || "",
    releaseYear: selectedMetaDraft.releaseYear || existingItem?.releaseYear || "",
    airStatus: selectedMetaDraft.airStatus || existingItem?.airStatus || existingItem?.airingStatus || "",
    runtime: activeCategory === "Comic"
      ? null
      : (parseDurationMinutes(selectedMetaDraft.runtime) || parseDurationMinutes(existingItem?.runtime) || null),
    updatedAt: Date.now()
  };

  const dup = findMatchingEntry(entryData, editEntryId.value);
  if (dup && dup.match.posterCustom && !entryData.posterCustom) {
    entryData.poster = dup.match.poster;
    entryData.posterCustom = true;
  }
  if (dup) {
    if (dup.reason === "exact") {
      if (!entriesHaveProgressDiff(dup.match, entryData)) {
        const idx = entries.findIndex((x) => x.id === dup.match.id);
        if (idx !== -1) {
          entries[idx] = {
            ...entries[idx],
            lists: [...new Set([...(entries[idx].lists || []), ...(entryData.lists || [])])],
            notes: entryData.notes || entries[idx].notes || "",
            titleEnglish: entryData.titleEnglish || entries[idx].titleEnglish || "",
            titleRomaji: entryData.titleRomaji || entries[idx].titleRomaji || "",
            poster: entryData.poster || entries[idx].poster || "",
            externalId: entryData.externalId || entries[idx].externalId || "",
            totalEpisodes: entryData.totalEpisodes ?? entries[idx].totalEpisodes ?? null,
            maxSeasons: entryData.maxSeasons ?? entries[idx].maxSeasons ?? null,
            genres: (entryData.genres && entryData.genres.length) ? entryData.genres : (entries[idx].genres || []),
            releaseDate: entryData.releaseDate || entries[idx].releaseDate || "",
            releaseYear: entryData.releaseYear || entries[idx].releaseYear || "",
            airStatus: entryData.airStatus || entries[idx].airStatus || "",
            runtime: entries[idx].category === "Comic" ? null : (entryData.runtime ?? entries[idx].runtime ?? null),
            updatedAt: Date.now()
          };
        }
        renderAll();
  await persistEntries();
        if (addAnother && !isEditing) {
          batchSavedBanner.textContent = `✓ Updated "${dup.match.title}"`;
          batchSavedBanner.classList.remove("hidden");
          resetSheetForm(true);
          titleInput.focus();
        } else {
          closeEntrySheet();
          showToast(`"${dup.match.title}" already has matching progress`);
        }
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
        renderAll();
        await persistEntries();
        if (addAnother && !isEditing) {
          batchSavedBanner.textContent = `✓ Updated "${dup.match.title}"`;
          batchSavedBanner.classList.remove("hidden");
          resetSheetForm(true);
          titleInput.focus();
        } else {
          closeEntrySheet();
          showToast(`Updated "${dup.match.title}"`);
        }
        return;
      }
    } else if (dup.match.status !== "Completed") {
      const choice = await showDarkDialog({
        title: "Related Title Found",
        message: `You already have "${dup.match.title}" (${dup.match.status}) in your ${dup.match.category} list. How do you want to save "${entryData.title}"?`,
        buttons: [
          { label: "Add Separately", value: "separate", variant: "btn-primary" },
          {
            label: `Mark "${dup.match.title}" Completed & Add`,
            value: "complete_and_add",
            variant: "btn-secondary"
          },
          { label: "Update Existing", value: "update", variant: "btn-secondary" },
          { label: "Cancel", value: "cancel", variant: "btn-secondary" }
        ]
      });

      if (!choice || choice === "cancel") return;

      if (choice === "complete_and_add") {
        const idx = entries.findIndex((x) => x.id === dup.match.id);
        if (idx !== -1) {
          entries[idx] = {
            ...entries[idx],
            status: "Completed",
            timestamp: "",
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
        renderAll();
        await persistEntries();
        closeEntrySheet();
        showToast(`Updated "${dup.match.title}"`);
        return;
      }
    }
  }

  if (isEditing) {
    const idx = entries.findIndex((x) => x.id === editEntryId.value);
    if (idx !== -1) entries[idx] = entryData;
    renderAll();
    await persistEntries();
    closeEntrySheet();
    showToast("Changes saved");
    return;
  }

  entries.unshift(entryData);
  renderAll();
  await persistEntries();

  if (addAnother) {
    batchSavedBanner.textContent = `✓ Saved "${entryData.title}" — ready for next`;
    batchSavedBanner.classList.remove("hidden");
    resetSheetForm(true);
    titleInput.focus();
  } else {
    closeEntrySheet();
    showToast(`Added "${entryData.title}"`);
  }
  if (typeof syncDiscoverSavedStates === "function") syncDiscoverSavedStates();
}

mediaForm.addEventListener("submit", (e) => {
  e.preventDefault();
  handleSaveEntry(false);
});

saveAndAnotherBtn.addEventListener("click", () => {
  handleSaveEntry(true);
});

function patchCardProgressInPlace(item) {
  if (!item || item.id == null) return false;
  const idStr = String(item.id);
  const unit = isReadingCategory(item.category) ? "Ch" : "Ep";
  const epText = item.category === "Movie"
    ? (item.status === "Completed" ? "Watched" : "Movie")
    : `${unit} ${item.episode || 1}${item.totalEpisodes ? ` / ${item.totalEpisodes}` : ""}`;

  let patched = false;

  const card = document.querySelector(`.grid-card[data-entry-id="${CSS.escape ? CSS.escape(idStr) : idStr}"]`);
  if (card) {
    const subEl = card.querySelector(".grid-sub, .grid-meta, .card-sub, .entry-progress");
    if (subEl) subEl.textContent = epText;
    const fillEl = card.querySelector(".progress-fill, .grid-progress-fill");
    if (fillEl && item.totalEpisodes) {
      const pct = Math.max(0, Math.min(100, (Number(item.episode || 0) / Number(item.totalEpisodes)) * 100));
      fillEl.style.width = `${pct}%`;
    }
    const incBtn = card.querySelector(".quick-inc-btn, [data-quick-inc]");
    if (incBtn) {
      incBtn.setAttribute("aria-label", `+1 ${unit} for ${item.title}`);
    }
    patched = true;
  }

  const upNextRows = document.querySelectorAll("#upNextList .up-next-row");
  upNextRows.forEach((row) => {
    const titleEl = row.querySelector(".up-next-title");
    if (titleEl && titleEl.textContent === item.title) {
      const subEl = row.querySelector(".up-next-sub");
      if (subEl) subEl.textContent = `${item.category} • ${epText}`;
      patched = true;
    }
  });

  const rotCard = document.querySelector(".rotation-card, .hero-rotation, #rotationSection");
  if (rotCard && rotCard.textContent && rotCard.textContent.includes(item.title)) {
    const epNode = rotCard.querySelector(".rotation-ep, .hero-ep, .rotation-progress-text");
    if (epNode) epNode.textContent = epText;
    const barFill = rotCard.querySelector(".rotation-progress-fill, .progress-fill");
    if (barFill && item.totalEpisodes) {
      const pct = Math.max(0, Math.min(100, (Number(item.episode || 0) / Number(item.totalEpisodes)) * 100));
      barFill.style.width = `${pct}%`;
    }
    patched = true;
  }

  if (patched && typeof window.__mtRefreshCardBadges === "function") {
    window.__mtRefreshCardBadges();
  }
  return patched;
}

async function quickIncrementCard(id) {
  const item = entries.find((x) => x.id === id);
  if (!item) return;

  const prevSnapshot = {
    status: item.status,
    season: item.season,
    episode: item.episode,
    timestamp: item.timestamp,
    updatedAt: item.updatedAt
  };
  const preserveOrderOnInc = activeSortMode === "recent_asc";

  let toastMsg = "";

  if (item.category === "Movie") {
    item.status = "Completed";
    item.timestamp = "";
    if (typeof preserveOrderOnInc === 'undefined' || !preserveOrderOnInc) item.updatedAt = Date.now();
    toastMsg = `Completed "${item.title}"`;
  } else {
    const maxEp = parsePositiveIntOrNull(item.totalEpisodes);
    const currentEp = Math.max(1, parseInt(item.episode, 10) || 1);

    if (maxEp && currentEp >= maxEp) {
      item.episode = maxEp;
      item.status = "Completed";
      if (!isReadingCategory(item.category)) item.timestamp = "";
      if (typeof preserveOrderOnInc === 'undefined' || !preserveOrderOnInc) item.updatedAt = Date.now();
      toastMsg = `Completed "${item.title}"`;
    } else {
      const nextEp = maxEp ? Math.min(maxEp, currentEp + 1) : currentEp + 1;
      item.episode = nextEp;
      if (!isReadingCategory(item.category)) {
        item.timestamp = "";
      }

      if (item.status === "Plan to Watch") item.status = "Watching";
      if (item.status === "Plan to Read") item.status = "Reading";
      if (maxEp && item.episode >= maxEp && (typeof appPrefs === "undefined" || appPrefs.autoCompleteAtCap !== false)) {
        item.status = "Completed";
        toastMsg = `Completed "${item.title}"!`;
      } else {
        const unit = isReadingCategory(item.category) ? `Ch ${nextEp}` : `Ep ${nextEp}`;
        const shortT = typeof truncateToastTitle === "function" ? truncateToastTitle(item.title, 26) : item.title; toastMsg = `${shortT} → ${unit}`;
      }
      if (typeof preserveOrderOnInc === 'undefined' || !preserveOrderOnInc) item.updatedAt = Date.now();
    }
  }

  const statusBecameCompleted = prevSnapshot.status !== "Completed" && item.status === "Completed";
  const needsReorder = false;
  const didPatch = !statusBecameCompleted && !needsReorder && patchCardProgressInPlace(item);
  if (!didPatch) {
    renderAll();
  }
  const createdIds = await persistEntries();

  if (toastMsg) {
    showUndoToast(toastMsg, async () => {
      Object.assign(item, prevSnapshot);
      if (typeof resetWhBaseline === "function") resetWhBaseline();
      if (typeof appendWatchHistoryEvent === "function") {
        const unit = isReadingCategory(item.category) ? "Ch" : "Ep";
        const restoredEp = item.category === "Movie" ? 1 : (Number(item.episode) || 1);
        appendWatchHistoryEvent(item, {
          delta: 0,
          episodeAfter: restoredEp,
          statusAfter: item.status,
          kind: "restored",
          note: item.category === "Movie" ? `Restored · ${item.status || "Unknown"}` : `Restored to ${unit} ${restoredEp}`,
          prevSnapshot: null
        });
      }
      const undoPatched = item.status !== "Completed" && !needsReorder && patchCardProgressInPlace(item);
      if (!undoPatched) {
        renderAll();
      }
      if (!entryDetailsView.classList.contains("hidden") && activeDetailsItemId === item.id) {
        syncDetailsProgressCard(item);
      }
      await persistEntries({ silent: true });
      showToast("Progress reverted");
    });
  }
}


async function markEntryCompleted(id) {
  const item = entries.find((x) => x.id === id);
  if (!item) return;
  const prevSnapshot = {
    status: item.status,
    season: item.season,
    episode: item.episode,
    timestamp: item.timestamp,
    updatedAt: item.updatedAt
  };
  item.status = "Completed";
  if (!isReadingCategory(item.category)) item.timestamp = "";
  item.updatedAt = Date.now();
  renderAll();
  const createdIds = await persistEntries();
  showUndoToast(`Completed "${typeof truncateToastTitle === "function" ? truncateToastTitle(item.title) : item.title}"`, async () => {
    Object.assign(item, prevSnapshot);
    if (typeof resetWhBaseline === "function") resetWhBaseline();
    if (typeof appendWatchHistoryEvent === "function") {
      const unit = isReadingCategory(item.category) ? "Ch" : "Ep";
      const restoredEp = item.category === "Movie" ? 1 : (Number(item.episode) || 1);
      appendWatchHistoryEvent(item, {
        delta: 0,
        episodeAfter: restoredEp,
        statusAfter: item.status,
        kind: "restored",
        note: item.category === "Movie" ? `Restored · ${item.status || "Unknown"}` : `Restored to ${unit} ${restoredEp}`,
        prevSnapshot: null
      });
    }
    renderAll();
    if (!entryDetailsView.classList.contains("hidden") && activeDetailsItemId === item.id) {
      syncDetailsProgressCard(item);
    }
    await persistEntries({ silent: true });
    showToast("Completion reverted");
  });
}

// ---- Option B: Multi-Select Mode, Neutral Delete Bottom Sheet & Relation Add Sheet ----
let selectModeActive = false;
const selectedEntryIds = new Set();

function getBulkEls() {
  return {
    toggleBtn: document.getElementById("toggleSelectModeBtn"),
    bar: document.getElementById("bulkActionBar"),
    countEl: document.getElementById("bulkSelectedCount"),
    selectAllBtn: document.getElementById("bulkSelectAllBtn"),
    clearBtn: document.getElementById("bulkClearBtn"),
    cancelBtn: document.getElementById("bulkCancelBtn"),
    addListBtn: document.getElementById("bulkAddListBtn"),
    statusBtn: document.getElementById("bulkStatusBtn"),
    deleteBtn: document.getElementById("bulkDeleteBtn")
  };
}

function getVisibleLibraryIds() {
  const query = searchFilterInput.value.trim().toLowerCase();
  const effectiveStatuses = getEffectiveSelectedStatuses();
  const hasExplicitFilter = effectiveStatuses.size > 0;
  return entries
    .filter((item) => {
      if (libraryCategoryFilter !== "All" && item.category !== libraryCategoryFilter) return false;
      if (activeListFilter && !(item.lists || []).includes(activeListFilter)) return false;
      if (hasExplicitFilter && !effectiveStatuses.has(item.status)) return false;
      if (query && !entryMatchesTitleQuery(item, query)) return false;
    if (typeof window.__libFiltersMatch === "function" && !window.__libFiltersMatch(item)) return false;
      return true;
    })
    .map((item) => item.id);
}

function syncBulkUI() {
  const { toggleBtn, bar, countEl, selectAllBtn, clearBtn, cancelBtn, addListBtn, statusBtn, deleteBtn } = getBulkEls();
  if (!toggleBtn || !bar) return;
  toggleBtn.textContent = selectModeActive ? "Cancel" : "Select";
  toggleBtn.setAttribute("aria-pressed", String(selectModeActive));
  toggleBtn.classList.toggle("is-active", selectModeActive);
  bar.classList.toggle("hidden", !selectModeActive);
  document.body.classList.toggle("has-bulk-bar", selectModeActive);

  const validIds = new Set(entries.map((e) => e.id));
  for (const id of Array.from(selectedEntryIds)) {
    if (!validIds.has(id)) selectedEntryIds.delete(id);
  }

  const count = selectedEntryIds.size;
  countEl.textContent = `${count} selected`;
  const disabled = count === 0;
  addListBtn.disabled = disabled;
  statusBtn.disabled = disabled;
  deleteBtn.disabled = disabled;
  if (clearBtn) clearBtn.disabled = disabled;

  const visibleIds = getVisibleLibraryIds();
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedEntryIds.has(id));
  if (selectAllBtn) {
    selectAllBtn.textContent = "Select all";
    selectAllBtn.disabled = visibleIds.length === 0 || allVisibleSelected;
  }
  if (cancelBtn) cancelBtn.disabled = false;
}

function setSelectMode(active) {
  selectModeActive = Boolean(active);
  if (!selectModeActive) selectedEntryIds.clear();
  syncBulkUI();

  const cards = mediaList ? mediaList.querySelectorAll(".grid-card") : [];
  if (!cards.length) {
    renderLibraryGrid();
    return;
  }

  cards.forEach((card) => {
    const id = card.dataset.entryId || "";
    const isSelected = selectModeActive && selectedEntryIds.has(id);
    card.classList.toggle("is-select-mode", selectModeActive);
    card.classList.toggle("is-selected", isSelected);

    let chk = card.querySelector(".grid-select-check");
    if (selectModeActive) {
      if (!chk) {
        chk = document.createElement("button");
        chk.type = "button";
        chk.className = "grid-select-check";
        chk.addEventListener("click", (ev) => {
          ev.stopPropagation();
          toggleEntrySelection(id);
        });
        card.appendChild(chk);
      }
      chk.classList.toggle("is-checked", isSelected);
      chk.textContent = isSelected ? "✓" : "";
      const titleTxt = card.querySelector(".grid-title")?.textContent || "title";
      chk.setAttribute("aria-label", `${isSelected ? "Deselect" : "Select"} ${titleTxt}`);
    } else if (chk) {
      chk.remove();
    }
  });
}

function patchCardSelectionDOM(id, isSelected) {
  if (!mediaList) return;
  const cards = mediaList.querySelectorAll(".grid-card");
  for (const card of cards) {
    if (card.dataset.entryId === id) {
      card.classList.toggle("is-selected", isSelected);
      const chk = card.querySelector(".grid-select-check");
      if (chk) {
        chk.classList.toggle("is-checked", isSelected);
        chk.textContent = isSelected ? "✓" : "";
        const titleTxt = card.querySelector(".grid-title")?.textContent || "title";
        chk.setAttribute("aria-label", `${isSelected ? "Deselect" : "Select"} ${titleTxt}`);
      }
      break;
    }
  }
}

function toggleEntrySelection(id) {
  if (!id) return;
  let isSelected;
  if (selectedEntryIds.has(id)) {
    selectedEntryIds.delete(id);
    isSelected = false;
  } else {
    selectedEntryIds.add(id);
    isSelected = true;
  }
  syncBulkUI();
  patchCardSelectionDOM(id, isSelected);
}

function formatDeleteRowMeta(item) {
  const parts = [item.category || "Media"];
  if (item.category !== "Movie") {
    const total = parsePositiveIntOrNull(item.totalEpisodes) || parsePositiveIntOrNull(item.apiTotalEpisodes);
    const prog = Number(item.episode) || 0;
    parts.push(`Ep ${prog} / ${total || "?"}`);
  }
  if (item.status) parts.push(item.status);
  return parts.join(" · ");
}

function openDeleteConfirmSheet(itemsToDelete) {
  const list = (itemsToDelete || []).filter(Boolean);
  if (!list.length) return Promise.resolve(false);

  const backdrop = document.getElementById("deleteConfirmBackdrop");
  const titleEl = document.getElementById("deleteSheetTitle");
  const countPill = document.getElementById("deleteSheetCountPill");
  const subtitleEl = document.getElementById("deleteSheetSubtitle");
  const summaryStrip = document.getElementById("deleteSheetSummaryStrip");
  const listWrap = document.getElementById("deleteSheetListWrap");
  const expandBtn = document.getElementById("deleteSheetExpandBtn");
  const footnoteEl = document.getElementById("deleteSheetFootnote");
  const cancelBtn = document.getElementById("deleteSheetCancelBtn");
  const confirmBtn = document.getElementById("deleteSheetConfirmBtn");

  const n = list.length;
  const PREVIEW_CAP = 6;
  let expanded = false;

  titleEl.textContent = n === 1 ? "Delete Title?" : `Delete ${n} Titles?`;
  countPill.textContent = `${n} selected`;
  subtitleEl.textContent =
    n === 1
      ? "Are you sure you want to remove this title from your library?"
      : `Are you sure you want to permanently remove these ${n} titles from your library?`;
  footnoteEl.textContent =
    n === 1
      ? "This will remove all progress, list associations, and tier ranking."
      : `This will remove all progress, list associations, and tier ranking for all ${n} titles.`;
  confirmBtn.textContent = n === 1 ? "Delete" : `Delete (${n})`;

  // Neutral category pills — no amber highlight on the largest count
  summaryStrip.innerHTML = "";
  if (n >= 2) {
    const counts = {};
    list.forEach((it) => {
      const cat = it.category || "Other";
      counts[cat] = (counts[cat] || 0) + 1;
    });
    Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .forEach(([cat, c]) => {
        const pill = document.createElement("span");
        pill.className = "delete-summary-pill";
        const suffix = c > 1 && cat === "Movie" ? "s" : "";
        pill.textContent = `${c} ${cat}${suffix}`;
        summaryStrip.appendChild(pill);
      });
    summaryStrip.classList.remove("hidden");
  } else {
    summaryStrip.classList.add("hidden");
  }

  function renderRows() {
    listWrap.innerHTML = "";
    const slice = expanded || n <= PREVIEW_CAP ? list : list.slice(0, PREVIEW_CAP);
    slice.forEach((it) => {
      const row = document.createElement("div");
      row.className = "delete-preview-row";
      const safePoster = upgradePosterUrl(it.poster || "");
      if (safePoster) {
        const img = document.createElement("img");
        img.className = "delete-preview-poster";
        img.src = safePoster;
        img.alt = "";
        img.referrerPolicy = "no-referrer";
        row.appendChild(img);
      } else {
        const ph = document.createElement("div");
        ph.className = "delete-preview-poster delete-preview-placeholder";
        ph.textContent = (it.title || "?").charAt(0).toUpperCase();
        row.appendChild(ph);
      }
      const meta = document.createElement("div");
      meta.className = "delete-preview-meta";
      const t = document.createElement("div");
      t.className = "delete-preview-title";
      t.textContent = it.title || "Untitled";
      const sub = document.createElement("div");
      sub.className = "delete-preview-sub";
      sub.textContent = formatDeleteRowMeta(it);
      meta.appendChild(t);
      meta.appendChild(sub);
      row.appendChild(meta);
      listWrap.appendChild(row);
    });

    if (n > PREVIEW_CAP) {
      const remaining = n - PREVIEW_CAP;
      expandBtn.textContent = expanded ? "Show less ▲" : `+ ${remaining} more title${remaining === 1 ? "" : "s"} ▼`;
      expandBtn.classList.remove("hidden");
    } else {
      expandBtn.classList.add("hidden");
    }
  }

  renderRows();
  expandBtn.onclick = () => {
    expanded = !expanded;
    renderRows();
  };

  backdrop.classList.remove("hidden");
  backdrop.setAttribute("aria-hidden", "false");
  if (typeof syncModalScrollState === "function") syncModalScrollState();

  return new Promise((resolve) => {
    const cleanup = (result) => {
      backdrop.classList.add("hidden");
      backdrop.setAttribute("aria-hidden", "true");
      if (typeof syncModalScrollState === "function") syncModalScrollState();
      cancelBtn.onclick = null;
      confirmBtn.onclick = null;
      backdrop.onclick = null;
      document.removeEventListener("keydown", onKey);
      resolve(result);
    };
    const onKey = (e) => {
      if (e.key === "Escape") cleanup(false);
    };
    cancelBtn.onclick = () => cleanup(false);
    confirmBtn.onclick = () => cleanup(true);
    backdrop.onclick = (e) => {
      if (e.target === backdrop) cleanup(false);
    };
    document.addEventListener("keydown", onKey);
  });
}

async function confirmAndDeleteEntries(itemsToDelete) {
  const list = (itemsToDelete || []).filter(Boolean);
  if (!list.length) return;
  const confirmed = await openDeleteConfirmSheet(list);
  if (!confirmed) return;

  const idsToRemove = new Set(list.map((it) => it.id));
  const snapshots = list
    .map((it) => {
      const index = entries.findIndex((x) => x.id === it.id);
      return index === -1 ? null : { index, item: JSON.parse(JSON.stringify(entries[index])) };
    })
    .filter(Boolean)
    .sort((a, b) => a.index - b.index);

  list.forEach((it) => {
    detailsCache.delete(getDetailsCacheKey(it));
    if (editEntryId.value === it.id) closeEntrySheet();
  });

  entries = entries.filter((x) => !idsToRemove.has(x.id));
  idsToRemove.forEach((id) => selectedEntryIds.delete(id));
  if (selectModeActive && selectedEntryIds.size === 0) selectModeActive = false;
  syncBulkUI();
  requestAnimationFrame(() => renderAll());
  await persistEntries();

  const label = snapshots.length === 1 ? `Deleted “${snapshots[0].item.title}”` : `Deleted ${snapshots.length} titles`;
  showUndoToast(
    label,
    async () => {
      snapshots.forEach(({ index, item }) => {
        if (!entries.some((x) => x.id === item.id)) {
          entries.splice(Math.min(index, entries.length), 0, item);
          if (typeof _whRestoreIds !== "undefined") _whRestoreIds.add(String(item.id));
        }
      });
      syncBulkUI();
      requestAnimationFrame(() => renderAll());
      await persistEntries({ reason: "restore" });
      showToast(snapshots.length === 1 ? `Restored “${snapshots[0].item.title}”` : `Restored ${snapshots.length} titles`);
    },
    5500
  );
}

async function deleteEntry(item) {
  await confirmAndDeleteEntries(item ? [item] : []);
}

function openRelationAddSheet(rel, anchorBtn) {
  const backdrop = document.getElementById("relationAddBackdrop");
  const titleEl = document.getElementById("relationAddTitle");
  const subEl = document.getElementById("relationAddSub");
  const imgEl = document.getElementById("relationAddPosterImg");
  const fbEl = document.getElementById("relationAddPosterFallback");
  const cancelBtn = document.getElementById("relationAddCancelBtn");
  if (!backdrop || !titleEl) return;

  const cleanTitle = rel.title || "Untitled";
  titleEl.textContent = cleanTitle;

  const metaParts = [rel.category || "Anime"];
  if (rel.year) metaParts.push(String(rel.year));
  else if (rel.relationLabel) metaParts.push(rel.relationLabel);
  if (subEl) subEl.textContent = metaParts.join(" · ");

  const safePoster = upgradePosterUrl(rel.poster || "");
  if (fbEl) fbEl.textContent = cleanTitle.trim().charAt(0).toUpperCase() || "?";
  if (imgEl && fbEl) {
    if (safePoster) {
      imgEl.src = safePoster;
      imgEl.classList.remove("hidden");
      fbEl.classList.add("hidden");
      imgEl.onerror = () => {
        imgEl.classList.add("hidden");
        fbEl.classList.remove("hidden");
      };
    } else {
      imgEl.classList.add("hidden");
      fbEl.classList.remove("hidden");
    }
  }

  backdrop.classList.remove("hidden");
  backdrop.setAttribute("aria-hidden", "false");

  const optionBtns = [...backdrop.querySelectorAll("[data-rel-status]")];
  const closeSheet = () => {
    backdrop.classList.add("hidden");
    backdrop.setAttribute("aria-hidden", "true");
    optionBtns.forEach((b) => (b.onclick = null));
    if (cancelBtn) cancelBtn.onclick = null;
    backdrop.onclick = null;
    document.removeEventListener("keydown", onKey);
  };
  const onKey = (e) => {
    if (e.key === "Escape") closeSheet();
  };

  optionBtns.forEach((btn) => {
    btn.onclick = async () => {
      const status = btn.dataset.relStatus || "Plan to Watch";
      closeSheet();
      const newId = `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const totalEps = parsePositiveIntOrNull(rel.totalEpisodes);
      const newEntry = {
        id: newId,
        category: rel.category || "Anime",
        title: cleanTitle,
        titleEnglish: rel.titleEnglish || "",
        titleRomaji: rel.titleRomaji || "",
        poster: safePoster,
        externalId: rel.externalId || "",
        status,
        season: 1,
        episode: rel.category === "Movie" ? 0 : status === "Completed" && totalEps ? totalEps : 1,
        totalEpisodes: totalEps,
        apiTotalEpisodes: totalEps,
        maxSeasons: null,
        timestamp: "",
        notes: "",
        lists: [],
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      entries.unshift(newEntry);
      if (anchorBtn) {
        anchorBtn.classList.add("in-lib");
        anchorBtn.textContent = "✓";
        anchorBtn.setAttribute("aria-label", `In Library (${status}) — ${newEntry.title}`);
        anchorBtn.onclick = (ev) => {
          ev.stopPropagation();
          openDetailsSheet(newEntry);
        };
      }
      renderAll();
      await persistEntries();
      // Plain toast only — no Undo bar when adding from the explicit bottom sheet
      showToast(`Added “${newEntry.title}” as ${status}`);
    };
  });

  if (cancelBtn) cancelBtn.onclick = closeSheet;
  backdrop.onclick = (e) => {
    if (e.target === backdrop) closeSheet();
  };
  document.addEventListener("keydown", onKey);
}

function openBulkAddListSheet(items) {
  const backdrop = document.getElementById("bulkListBackdrop");
  const titleEl = document.getElementById("bulkListSheetTitle");
  const countPill = document.getElementById("bulkListCountPill");
  const form = document.getElementById("bulkNewListForm");
  const input = document.getElementById("bulkNewListInput");
  const optionsWrap = document.getElementById("bulkListOptions");
  const cancelBtn = document.getElementById("bulkListCancelBtn");
  if (!backdrop || !form || !input || !optionsWrap) return;

  titleEl.textContent = items.length === 1 ? "Add title to list" : `Add ${items.length} titles to list`;
  countPill.textContent = `${items.length} selected`;
  input.value = "";
  optionsWrap.innerHTML = "";

  const closeSheet = () => {
    backdrop.classList.add("hidden");
    backdrop.setAttribute("aria-hidden", "true");
    form.onsubmit = null;
    if (cancelBtn) cancelBtn.onclick = null;
    backdrop.onclick = null;
    document.removeEventListener("keydown", onKey);
  };
  const onKey = (e) => {
    if (e.key === "Escape") closeSheet();
  };

  async function assignToList(listName) {
    items.forEach((it) => {
      if (!Array.isArray(it.lists)) it.lists = [];
      if (!it.lists.includes(listName)) it.lists.push(listName);
      it.updatedAt = Date.now();
    });
    closeSheet();
    setSelectMode(false);
    renderCustomListNav();
    renderAll();
    await persistCustomLists();
    await persistEntries();
    showToast(`Added ${items.length} title${items.length === 1 ? "" : "s"} to “${listName}”`);
  }

  const listNames = Array.isArray(customLists) ? customLists.filter(Boolean) : [];
  if (listNames.length) {
    listNames.forEach((name) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "relation-add-option";
      btn.textContent = name;
      btn.onclick = () => assignToList(name);
      optionsWrap.appendChild(btn);
    });
  } else {
    const empty = document.createElement("p");
    empty.className = "bulk-list-empty";
    empty.textContent = "No custom lists yet. Create one above to add your selected titles.";
    optionsWrap.appendChild(empty);
  }

  form.onsubmit = async (e) => {
    e.preventDefault();
    const clean = cleanListName(input.value);
    if (!clean) {
      input.focus();
      return;
    }
    const existing = customLists.find((x) => x.toLowerCase() === clean.toLowerCase());
    const targetName = existing || clean;
    if (!existing) {
      customLists.push(clean);
    }
    await assignToList(targetName);
  };

  if (cancelBtn) cancelBtn.onclick = closeSheet;
  backdrop.onclick = (e) => {
    if (e.target === backdrop) closeSheet();
  };
  document.addEventListener("keydown", onKey);

  backdrop.classList.remove("hidden");
  backdrop.setAttribute("aria-hidden", "false");
  setTimeout(() => input.focus(), 60);
}

function wireBulkModeControls() {
  const { toggleBtn, selectAllBtn, clearBtn, cancelBtn, addListBtn, statusBtn, deleteBtn } = getBulkEls();
  if (!toggleBtn) return;

  toggleBtn.addEventListener("click", () => setSelectMode(!selectModeActive));

  if (selectAllBtn) {
    selectAllBtn.addEventListener("click", () => {
      const visibleIds = getVisibleLibraryIds();
      visibleIds.forEach((id) => {
        selectedEntryIds.add(id);
        patchCardSelectionDOM(id, true);
      });
      syncBulkUI();
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      if (selectedEntryIds.size === 0) return;
      const toClear = Array.from(selectedEntryIds);
      selectedEntryIds.clear();
      toClear.forEach((id) => patchCardSelectionDOM(id, false));
      syncBulkUI();
    });
  }

  if (cancelBtn) {
    cancelBtn.addEventListener("click", () => setSelectMode(false));
  }

  deleteBtn.addEventListener("click", async () => {
    const items = entries.filter((e) => selectedEntryIds.has(e.id));
    await confirmAndDeleteEntries(items);
  });

  statusBtn.addEventListener("click", async () => {
    const items = entries.filter((e) => selectedEntryIds.has(e.id));
    if (!items.length) return;
    const choice = await showDarkDialog({
      title: `Change Status (${items.length})`,
      message: "Apply a new status to all selected titles:",
      buttons: [
        { label: "Watching", value: "Watching", variant: "btn-secondary" },
        { label: "Plan to Watch", value: "Plan to Watch", variant: "btn-secondary" },
        { label: "Completed", value: "Completed", variant: "btn-primary" },
        { label: "Cancel", value: null, variant: "btn-secondary" }
      ]
    });
    if (!choice) return;
    items.forEach((it) => {
      it.status = normalizeStatusForCategory(choice, it.category);
      if (choice === "Completed") {
        const cap = parsePositiveIntOrNull(it.totalEpisodes) || parsePositiveIntOrNull(it.apiTotalEpisodes);
        if (cap && it.category !== "Movie") it.episode = cap;
      }
      it.updatedAt = Date.now();
    });
    setSelectMode(false);
    renderAll();
    await persistEntries();
    showToast(`Updated ${items.length} title${items.length === 1 ? "" : "s"} to ${choice}`);
  });

  addListBtn.addEventListener("click", () => {
    const items = entries.filter((e) => selectedEntryIds.has(e.id));
    if (!items.length) return;
    openBulkAddListSheet(items);
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", wireBulkModeControls);
} else {
  wireBulkModeControls();
}

// ==========================================
// 10. RENDER: IN ROTATION CAROUSEL + 2-COL GRID
// ==========================================
function formatCardProgressText(item, normalizedStat) {
  const totalEp = parsePositiveIntOrNull(item.totalEpisodes);
  const cleanTs = isReadingCategory(item.category) ? "" : getEffectiveTimestamp(item.timestamp);

  if (item.category === "Movie") {
    if (normalizedStat === "Completed") return "Movie • Completed";
    return cleanTs ? `Movie • Paused at ${cleanTs}` : "Movie";
  }
  if (isReadingCategory(item.category)) {
    const chStr = totalEp ? `Ch ${Math.max(1, parseInt(item.episode, 10) || 1)} / ${totalEp}` : `Ch ${Math.max(1, parseInt(item.episode, 10) || 1)}`;
    return normalizedStat === "Completed" ? `${chStr} • Done` : chStr;
  }
  const epStr = totalEp ? `Ep ${Math.max(1, parseInt(item.episode, 10) || 1)} / ${totalEp}` : `Ep ${Math.max(1, parseInt(item.episode, 10) || 1)} / ?`;
  const prefix =
    item.category === "Series" || item.category === "K-Drama" ? `S${item.season || 1} • ` : "";
  const tsPart = cleanTs && normalizedStat !== "Completed" ? ` • ${cleanTs}` : "";
  return `${prefix}${epStr}${tsPart}`;
}

function getProgressPercent(item, normalizedStat) {
  if (normalizedStat === "Completed") return 100;
  if (item.category === "Movie") return null;
  const totalEp = parsePositiveIntOrNull(item.totalEpisodes);
  if (!totalEp) return null;
  const cur = Math.max(0, parseInt(item.episode, 10) || 0);
  return Math.min(100, Math.round((cur / totalEp) * 100));
}

function stopRotationAutoScroll() {
  if (rotationTimer) {
    clearInterval(rotationTimer);
    rotationTimer = null;
  }
}

function updateRotationDots(activeIdx) {
  rotationDots.querySelectorAll(".rotation-dot").forEach((dot, i) => {
    dot.classList.toggle("active", i === activeIdx);
  });
}

function startRotationAutoScroll(count) {
  stopRotationAutoScroll();
  if (count <= 1 || rotationPaused) return;

  rotationTimer = setInterval(() => {
    if (rotationPaused || document.hidden) return;
    if (!entrySheetBackdrop.classList.contains("hidden")) return;
    rotationIndex = (rotationIndex + 1) % count;
    const width = rotationTrack.clientWidth;
    if (width > 0) {
      scrollRotationToIndex(rotationIndex, rotationDots.children.length || rotationIndex + 1);
    }
  }, 5000);
}

rotationTrack.addEventListener("touchstart", () => {
  rotationPaused = true;
  stopRotationAutoScroll();
}, { passive: true });

let rotationProgrammaticScroll = false;
let rotationScrollEndTimer = null;

function scrollRotationToIndex(idx, total) {
  if (!total) return;
  rotationIndex = ((idx % total) + total) % total;
  const width = rotationTrack.clientWidth;
  if (width > 0) {
    rotationProgrammaticScroll = true;
    clearTimeout(rotationScrollEndTimer);
    rotationTrack.scrollTo({ left: rotationIndex * width, behavior: "smooth" });
    updateRotationDots(rotationIndex);
    rotationScrollEndTimer = setTimeout(() => {
      rotationProgrammaticScroll = false;
    }, 520);
  }
}

rotationTrack.addEventListener("scroll", () => {
  if (rotationProgrammaticScroll) return;
  const width = rotationTrack.clientWidth;
  if (width > 0) {
    const idx = Math.min(
      Math.max(0, Math.round(rotationTrack.scrollLeft / width)),
      Math.max(0, rotationDots.children.length - 1)
    );
    if (idx !== rotationIndex) {
      rotationIndex = idx;
      updateRotationDots(idx);
    }
  }
}, { passive: true });

function renderInRotation() {
  const activeItems = entries.filter((item) => {
    const st = normalizeStatusForCategory(item.status, item.category);
    return st === "Watching" || st === "Reading";
  });

  if (!activeItems.length) {
    rotationSection.classList.add("hidden");
    stopRotationAutoScroll();
    return;
  }

  rotationSection.classList.remove("hidden");
  rotationCount.textContent = `${activeItems.length} active`;
  rotationTrack.innerHTML = "";
  rotationDots.innerHTML = "";

  if (rotationIndex >= activeItems.length) rotationIndex = 0;

  activeItems.forEach((item, idx) => {
    const normalizedStat = normalizeStatusForCategory(item.status, item.category);
    const safePoster = upgradePosterUrl(item.poster);
    const pct = getProgressPercent(item, normalizedStat);
    const maxEp = parsePositiveIntOrNull(item.totalEpisodes);
    const isAtCap = Boolean(maxEp && (parseInt(item.episode, 10) || 0) >= maxEp);
    const rawTs = isReadingCategory(item.category) ? "" : getEffectiveTimestamp(item.timestamp);
    const cleanTs = rawTs === "00:00:00" ? "" : rawTs;

    const card = document.createElement("article");
    card.className = "hero-card";
    card.onclick = () => openDetailsSheet(item);

    if (safePoster) {
      const bg = document.createElement("div");
      bg.className = "hero-backdrop";
      bg.style.backgroundImage = `url("${safePoster}")`;
      card.appendChild(bg);
    }

    const posterBox = document.createElement("div");
    posterBox.className = "hero-poster";
    if (safePoster) {
      const img = document.createElement("img");
      img.src = safePoster;
      img.alt = `${item.title} cover`;
      img.referrerPolicy = "no-referrer";
      img.onerror = () => {
        posterBox.textContent = item.category;
      };
      posterBox.appendChild(img);
    } else {
      posterBox.textContent = item.category;
    }

    const content = document.createElement("div");
    content.className = "hero-content";

    const top = document.createElement("div");
    top.className = "hero-top";

    const catTag = document.createElement("span");
    catTag.className = "hero-cat-tag";
    catTag.textContent =
      item.category === "Series" || item.category === "K-Drama"
        ? `${item.category} • Season ${item.season || 1}`
        : item.category;

    const titleEl = document.createElement("h3");
    titleEl.className = "hero-title";
    titleEl.textContent = item.title;

    const metaRow = document.createElement("div");
    metaRow.className = "hero-meta-row";

    const progSpan = document.createElement("span");
    if (item.category === "Movie") {
      progSpan.textContent = cleanTs ? "Paused at" : "In progress";
    } else if (isReadingCategory(item.category)) {
      progSpan.textContent = maxEp
        ? `Chapter ${Math.max(1, parseInt(item.episode, 10) || 1)} / ${maxEp}`
        : `Chapter ${Math.max(1, parseInt(item.episode, 10) || 1)} / ?`;
    } else {
      progSpan.textContent = maxEp
        ? `Ep ${Math.max(1, parseInt(item.episode, 10) || 1)} / ${maxEp}`
        : `Ep ${Math.max(1, parseInt(item.episode, 10) || 1)} / ?`;
    }
    metaRow.appendChild(progSpan);

    if (cleanTs) {
      const tsPill = document.createElement("button");
      tsPill.type = "button";
      tsPill.className = "hero-ts-pill";
      tsPill.textContent = cleanTs;
      tsPill.title = "Tap to update timestamp";
      tsPill.setAttribute("aria-label", `Update timestamp for ${item.title}`);
      tsPill.onclick = (e) => {
        e.stopPropagation();
        rotationPaused = true;
        stopRotationAutoScroll();
        openQuickTimestampEditor(item);
      };
      metaRow.appendChild(tsPill);
    }

    top.appendChild(catTag);
    top.appendChild(titleEl);
    top.appendChild(metaRow);

    const barTrack = document.createElement("div");
    barTrack.className = "hero-progress-bar";
    const barFill = document.createElement("div");
    if (item.category === "Movie") {
      barFill.className = "hero-progress-fill movie-fill";
    } else {
      barFill.className = "hero-progress-fill";
      barFill.style.width = `${pct !== null ? pct : 28}%`;
    }
    barTrack.appendChild(barFill);

    const footer = document.createElement("div");
    footer.className = "hero-footer";

    const noteHint = document.createElement("span");
    noteHint.className = "hero-note-hint";
    noteHint.textContent = item.notes || "Tap to edit";

    const actionBtn = document.createElement("button");
    actionBtn.type = "button";
    actionBtn.className = "hero-action-btn";
    const isMaxReadyToComplete = item.category !== "Movie" && isAtCap && normalizedStat !== "Completed";
    if (item.category === "Movie" || isMaxReadyToComplete) {
      actionBtn.textContent = "Mark Completed";
      actionBtn.disabled = false;
      actionBtn.onclick = (e) => {
        e.stopPropagation();
        rotationPaused = true;
        stopRotationAutoScroll();
        markEntryCompleted(item.id);
      };
    } else if (isReadingCategory(item.category)) {
      actionBtn.textContent = "+1 Ch";
      actionBtn.disabled = false;
      actionBtn.onclick = (e) => {
        e.stopPropagation();
        rotationPaused = true;
        stopRotationAutoScroll();
        quickIncrementCard(item.id);
      };
    } else {
      actionBtn.textContent = "+1 Ep";
      actionBtn.disabled = false;
      actionBtn.onclick = (e) => {
        e.stopPropagation();
        rotationPaused = true;
        stopRotationAutoScroll();
        quickIncrementCard(item.id);
      };
    }

    footer.appendChild(noteHint);
    footer.appendChild(actionBtn);

    content.appendChild(top);
    content.appendChild(barTrack);
    content.appendChild(footer);

    card.appendChild(posterBox);
    card.appendChild(content);
    rotationTrack.appendChild(card);

    if (activeItems.length > 1) {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = `rotation-dot ${idx === rotationIndex ? "active" : ""}`;
      dot.setAttribute("aria-label", `Slide ${idx + 1}`);
      dot.onclick = () => {
        rotationPaused = true;
        stopRotationAutoScroll();
        rotationIndex = idx;
        const width = rotationTrack.clientWidth;
        scrollRotationToIndex(idx, rotationDots.children.length || idx + 1);
      };
      rotationDots.appendChild(dot);
    }
  });

  startRotationAutoScroll(activeItems.length);
}

const SORT_OPTIONS = [
  { value: "recent_desc", label: "Recently Updated" },
  { value: "added_desc", label: "Recently Added" },
  { value: "recent_asc", label: "Oldest First" },
  { value: "rating_desc", label: "Highest Rated" },
  { value: "az_asc", label: "Title (A–Z)" },
  { value: "az_desc", label: "Title (Z–A)" },
  { value: "progress_desc", label: "Almost Done" },
  { value: "progress_asc", label: "Just Started" }
];
const VALID_SORT_MODES = SORT_OPTIONS.map((o) => o.value);

const FILTER_ALL_STATUSES = [
  "Watching",
  "Reading",
  "Plan to Watch",
  "Plan to Read",
  "Completed",
  "On Hold",
  "Dropped"
];
const FILTER_VIDEO_STATUSES = [
  "Watching",
  "Plan to Watch",
  "Completed",
  "On Hold",
  "Dropped"
];
const FILTER_COMIC_STATUSES = [
  "Reading",
  "Plan to Read",
  "Completed",
  "On Hold",
  "Dropped"
];

let activeSortMode = "recent_desc";
let selectedFilterStatuses = new Set(); // empty set = no explicit filter (shows all titles)

function getAvailableFilterStatuses(cat = libraryCategoryFilter) {
  if (cat === "All") return [...FILTER_ALL_STATUSES];
  if (cat === "Comic" || cat === "Novel") return [...FILTER_COMIC_STATUSES];
  return [...FILTER_VIDEO_STATUSES];
}

function loadSavedStatusFilter() {
  try {
    const raw = localStorage.getItem(STATUS_FILTER_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr) || !arr.length) return new Set();
    return new Set(arr.filter((s) => FILTER_ALL_STATUSES.includes(s)));
  } catch {
    return new Set();
  }
}

function saveStatusFilter() {
  try {
    if (!selectedFilterStatuses.size) {
      localStorage.removeItem(STATUS_FILTER_KEY);
    } else {
      localStorage.setItem(STATUS_FILTER_KEY, JSON.stringify([...selectedFilterStatuses]));
    }
  } catch {}
}

function getEffectiveSelectedStatuses() {
  const available = getAvailableFilterStatuses(libraryCategoryFilter);
  return new Set(available.filter((st) => selectedFilterStatuses.has(st)));
}

function isAllStatusesSelected() {
  const available = getAvailableFilterStatuses(libraryCategoryFilter);
  if (!selectedFilterStatuses.size) return true;
  const effective = getEffectiveSelectedStatuses();
  return available.every((st) => effective.has(st));
}

function updateFilterStatusTriggerLabel() {
  if (!filterStatusLabel) return;
  const activeList = [...getEffectiveSelectedStatuses()];
  if (!selectedFilterStatuses.size || !activeList.length || isAllStatusesSelected()) {
    filterStatusLabel.textContent = "All Statuses";
    return;
  }
  if (activeList.length === 1) {
    filterStatusLabel.textContent = activeList[0];
  } else {
    filterStatusLabel.textContent = `${activeList.length} Statuses`;
  }
}

function updateSortTriggerLabel() {
  if (!sortOrderLabel) return;
  const found = SORT_OPTIONS.find((o) => o.value === activeSortMode) || SORT_OPTIONS[0];
  sortOrderLabel.textContent = found.label;
}

function getSavedSortOrder() {
  try {
    const saved = localStorage.getItem(SORT_PREF_KEY);
    if (saved === "recent") return "recent_desc";
    if (saved === "az") return "az_asc";
    if (saved === "progress") return "progress_desc";
    return VALID_SORT_MODES.includes(saved) ? saved : "recent_desc";
  } catch {
    return "recent_desc";
  }
}

// Custom Dark Picker Controller (Multi-Select Status Filter, Single-Select Sort, Single-Select Entry Status)
let activePickerMode = null; // "multi_status" | "sort_order" | "entry_status"
let pickerCloseTimer = null;
let pendingFilterStatuses = new Set();

function revealDarkPicker() {
  clearTimeout(pickerCloseTimer);
  pickerBackdrop.classList.remove("hidden");
  syncModalScrollState();
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      pickerBackdrop.classList.add("is-open");
    });
  });
}

function closeDarkPicker() {
  activePickerMode = null;
  if (filterStatusBtn) filterStatusBtn.setAttribute("aria-expanded", "false");
  if (sortOrderBtn) sortOrderBtn.setAttribute("aria-expanded", "false");
  if (statusSelectBtn) statusSelectBtn.setAttribute("aria-expanded", "false");
  document.getElementById("prefDefaultAddCatBtn")?.setAttribute("aria-expanded", "false");
  document.getElementById("prefDefaultDiscoverCatBtn")?.setAttribute("aria-expanded", "false");
  clearTimeout(pickerCloseTimer);
  pickerBackdrop.classList.remove("is-open");
  pickerBackdrop.classList.add("hidden");
  syncModalScrollState();
}

function renderMultiStatusOptions() {
  const available = getAvailableFilterStatuses(libraryCategoryFilter);
  const effective = new Set(available.filter((st) => pendingFilterStatuses.has(st)));
  const allExplicit = pendingFilterStatuses.size > 0 && available.every((st) => effective.has(st));

  if (pickerSelectAllBtn) {
    pickerSelectAllBtn.disabled = effective.size === 0;
  }

  pickerOptionsList.innerHTML = "";
  available.forEach((st) => {
    const isChecked = allExplicit || effective.has(st);
    const row = document.createElement("button");
    row.type = "button";
    row.className = `picker-option-row ${isChecked ? "selected" : ""}`;
    row.setAttribute("role", "checkbox");
    row.setAttribute("aria-checked", String(isChecked));

    const left = document.createElement("span");
    left.className = "picker-option-left";

    const box = document.createElement("span");
    box.className = "picker-checkbox";
    box.textContent = isChecked ? "✓" : "";

    const txt = document.createElement("span");
    txt.textContent = st;

    left.appendChild(box);
    left.appendChild(txt);
    row.appendChild(left);

    row.addEventListener("click", () => {
      if (pendingFilterStatuses.has(st)) {
        pendingFilterStatuses.delete(st);
      } else {
        pendingFilterStatuses.add(st);
      }
      renderMultiStatusOptions();
    });

    pickerOptionsList.appendChild(row);
  });
}

function openMultiStatusPicker() {
  activePickerMode = "multi_status";
  pendingFilterStatuses = new Set(selectedFilterStatuses);
  pickerTitle.textContent = "Filter Statuses";
  if (pickerDoneBtn) pickerDoneBtn.textContent = "Apply";
  pickerFooter.classList.remove("hidden");
  if (filterStatusBtn) filterStatusBtn.setAttribute("aria-expanded", "true");
  renderMultiStatusOptions();
  revealDarkPicker();
}

function openSortPicker() {
  activePickerMode = "sort_order";
  pickerTitle.textContent = "Sort Library";
  pickerFooter.classList.add("hidden");
  if (sortOrderBtn) sortOrderBtn.setAttribute("aria-expanded", "true");

  pickerOptionsList.innerHTML = "";
  SORT_OPTIONS.forEach((opt) => {
    const isSelected = opt.value === activeSortMode;
    const row = document.createElement("button");
    row.type = "button";
    row.className = `picker-option-row ${isSelected ? "selected" : ""}`;
    row.setAttribute("role", "radio");
    row.setAttribute("aria-checked", String(isSelected));

    const left = document.createElement("span");
    left.className = "picker-option-left";
    left.textContent = opt.label;

    row.appendChild(left);
    if (isSelected) {
      const chk = document.createElement("span");
      chk.className = "picker-check-icon";
      chk.textContent = " ✓";
      row.appendChild(chk);
    }

    row.addEventListener("click", () => {
      activeSortMode = opt.value;
      try {
        localStorage.setItem(SORT_PREF_KEY, activeSortMode);
      } catch {}
      updateSortTriggerLabel();
      renderLibraryGrid();
      closeDarkPicker();
    });

    pickerOptionsList.appendChild(row);
  });

  revealDarkPicker();
}

function openEntryStatusPicker() {
  activePickerMode = "entry_status";
  pickerTitle.textContent = "Select Status";
  pickerFooter.classList.add("hidden");
  if (statusSelectBtn) statusSelectBtn.setAttribute("aria-expanded", "true");

  const list = isReadingCategory(activeCategory) ? READING_STATUSES : VIDEO_STATUSES;
  const currentVal = normalizeStatusForCategory(
    statusSelectValueInput ? statusSelectValueInput.value : list[0],
    activeCategory
  );

  pickerOptionsList.innerHTML = "";
  list.forEach((st) => {
    const isSelected = st === currentVal;
    const row = document.createElement("button");
    row.type = "button";
    row.className = `picker-option-row ${isSelected ? "selected" : ""}`;
    row.setAttribute("role", "radio");
    row.setAttribute("aria-checked", String(isSelected));

    const left = document.createElement("span");
    left.className = "picker-option-left";
    left.textContent = st;

    row.appendChild(left);
    if (isSelected) {
      const chk = document.createElement("span");
      chk.className = "picker-check-icon";
      chk.textContent = "✓";
      row.appendChild(chk);
    }

    row.addEventListener("click", () => {
      if (statusSelectValueInput) statusSelectValueInput.value = st;
      if (statusSelectLabel) statusSelectLabel.textContent = st;
      closeDarkPicker();
    });

    pickerOptionsList.appendChild(row);
  });

  revealDarkPicker();
}

if (filterStatusBtn) filterStatusBtn.addEventListener("click", openMultiStatusPicker);
if (sortOrderBtn) sortOrderBtn.addEventListener("click", openSortPicker);
if (statusSelectBtn) statusSelectBtn.addEventListener("click", openEntryStatusPicker);

if (pickerSelectAllBtn) {
  pickerSelectAllBtn.addEventListener("click", () => {
    if (!pendingFilterStatuses.size) return;
    pendingFilterStatuses.clear();
    renderMultiStatusOptions();
  });
}

if (pickerDoneBtn) {
  pickerDoneBtn.addEventListener("click", () => {
    if (activePickerMode === "multi_status") {
      selectedFilterStatuses = new Set(pendingFilterStatuses);
      saveStatusFilter();
      updateFilterStatusTriggerLabel();
      renderLibraryGrid();
    }
    closeDarkPicker();
  });
}
if (pickerCloseBtn) pickerCloseBtn.addEventListener("click", closeDarkPicker);
if (pickerBackdrop) {
  pickerBackdrop.addEventListener("click", (e) => {
    if (e.target === pickerBackdrop) closeDarkPicker();
  });
}

function sortLibraryEntries(list, sortMode) {
  const copy = [...list];
  if (sortMode === "az_asc" || sortMode === "az_desc") {
    const dir = sortMode === "az_asc" ? 1 : -1;
    copy.sort(
      (a, b) =>
        dir *
        String(a.title || "").localeCompare(String(b.title || ""), undefined, {
          sensitivity: "base"
        })
    );
  } else if (sortMode === "progress_desc" || sortMode === "progress_asc") {
    const asc = sortMode === "progress_asc";
    copy.sort((a, b) => {
      const stA = normalizeStatusForCategory(a.status, a.category);
      const stB = normalizeStatusForCategory(b.status, b.category);
      const pA = getProgressPercent(a, stA);
      const pB = getProgressPercent(b, stB);
      const hasA = pA !== null;
      const hasB = pB !== null;
      if (hasA !== hasB) return hasA ? -1 : 1;
      if (hasA && hasB && pA !== pB) {
        return asc ? pA - pB : pB - pA;
      }
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  } else if (sortMode === "rating_desc") {
    copy.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0) || (b.updatedAt || 0) - (a.updatedAt || 0));
  } else if (sortMode === "added_desc") {
    copy.sort((a, b) => (b.createdAt || b.updatedAt || 0) - (a.createdAt || a.updatedAt || 0));
  } else if (sortMode === "recent_asc") {
    copy.sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0));
  } else {
    copy.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }
  return copy;
}

function resetStatusFilterToAll() {
  selectedFilterStatuses = new Set();
  saveStatusFilter();
  updateFilterStatusTriggerLabel();
  renderLibraryGrid();
}


// ===== v0.9.49: Duration parser & form metadata draft =====
function parseDurationMinutes(raw) {
  if (raw == null || raw === "") return null;
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : null;
  }
  const s = String(raw).trim().toLowerCase();
  if (!s) return null;
  if (/^\d+(?:\.\d+)?$/.test(s)) {
    const n = Math.round(Number(s));
    return n > 0 ? n : null;
  }
  let total = 0;
  const hrMatch = s.match(/(\d+)\s*(?:hr|hrs|hour|hours|h)\b/);
  const minMatch = s.match(/(\d+)\s*(?:min|mins|minute|minutes|m)\b/);
  if (hrMatch) total += Number(hrMatch[1]) * 60;
  if (minMatch) total += Number(minMatch[1]);
  if (total > 0) return total;
  const plain = s.match(/\b(\d{1,3})\b/);
  if (plain && !/\b(19|20)\d{2}\b/.test(plain[1])) {
    const n = Number(plain[1]);
    return n > 0 ? n : null;
  }
  return null;
}

function normalizeGenresArray(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return Array.from(new Set(
      raw.map((x) => (typeof x === "object" && x ? x.name : x))
         .map((x) => String(x || "").trim())
         .filter(Boolean)
    )).slice(0, 8);
  }
  if (typeof raw === "string") {
    return Array.from(new Set(raw.split(/[,/]/).map((x) => x.trim()).filter(Boolean))).slice(0, 8);
  }
  return [];
}

let selectedMetaDraft = {
  genres: [],
  releaseDate: "",
  releaseYear: "",
  airStatus: "",
  runtime: null,
  titleEnglish: "",
  titleRomaji: ""
};

function clearSelectedMetaDraft() {
  selectedMetaDraft = { genres: [], releaseDate: "", releaseYear: "", airStatus: "", runtime: null, titleEnglish: "", titleRomaji: "" };
}

function setSelectedMetaDraftFromObj(obj, category = "") {
  if (!obj) { clearSelectedMetaDraft(); return; }
  const isComic = category === "Comic" || obj.category === "Comic";
  selectedMetaDraft = {
    genres: normalizeGenresArray(obj.genres || obj.genre),
    releaseDate: obj.releaseDate || "",
    releaseYear: obj.releaseYear ? String(obj.releaseYear) : (obj.year ? String(obj.year) : ""),
    airStatus: obj.airStatus || obj.airingStatus || "",
    runtime: isComic ? null : parseDurationMinutes(obj.runtime || obj.episodeDuration),
    titleEnglish: String(obj.titleEnglish || "").trim(),
    titleRomaji: String(obj.titleRomaji || "").trim()
  };
}

function renderLibraryGrid() {
  const query = searchFilterInput.value.trim().toLowerCase();
  const sortMode = activeSortMode || "recent_desc";
  const effectiveStatuses = getEffectiveSelectedStatuses();
  const hasExplicitFilter = effectiveStatuses.size > 0;

  const filtered = entries.filter((item) => {
    if (libraryCategoryFilter !== "All" && item.category !== libraryCategoryFilter) return false;
    if (activeListFilter && !(item.lists || []).includes(activeListFilter)) return false;
    if (hasExplicitFilter && !effectiveStatuses.has(item.status)) return false;
    if (query && !entryMatchesTitleQuery(item, query)) return false;
    if (typeof window.__libFiltersMatch === "function" && !window.__libFiltersMatch(item)) return false;
    return true;
  });

  const sorted = sortLibraryEntries(filtered, sortMode);

  countSummary.textContent =
    sorted.length === entries.length
      ? `${entries.length} ${entries.length === 1 ? "title" : "titles"}`
      : `${sorted.length}/${entries.length} titles`;
  mediaList.innerHTML = "";

  document.body.classList.toggle("library-empty", entries.length === 0);

  if (!sorted.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";

    if (entries.length === 0 && !hasExplicitFilter) {
      empty.classList.add("empty-welcome-card");
      empty.innerHTML = `
        <div class="empty-welcome-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="7" y1="8" x2="17" y2="8"/><line x1="7" y1="12" x2="13" y2="12"/><line x1="7" y1="16" x2="11" y2="16"/></svg>
        </div>
        <h3 class="empty-welcome-title">Your library is empty</h3>
        <p class="empty-welcome-copy">Track anime, series, K-dramas, movies, and comics in one place.</p>
        <div class="empty-welcome-actions">
          <button type="button" class="btn btn-primary" id="emptyExploreDiscoverBtn">Explore Discover</button>
          <button type="button" class="btn btn-secondary" id="emptyAddTitleBtn">+ Add a title</button>
        </div>
        <button type="button" class="link-btn empty-welcome-import" id="emptyImportLinkBtn">Already have a list? Import MAL / CSV or backup</button>
      `;
      empty.querySelector("#emptyExploreDiscoverBtn")?.addEventListener("click", () => {
        document.getElementById("mobileDiscoverNavBtn")?.click();
      });
      empty.querySelector("#emptyAddTitleBtn")?.addEventListener("click", () => {
        document.getElementById("openAddSheetBtn")?.click();
      });
      empty.querySelector("#emptyImportLinkBtn")?.addEventListener("click", () => {
        document.getElementById("openAppearanceBtn")?.click();
      });
    } else {
      const msg = document.createElement("div");
      msg.textContent = "No titles match your filter.";
      empty.appendChild(msg);

      const hasAnyFilter = hasExplicitFilter || (typeof window.__libFiltersActiveCount === "function" && window.__libFiltersActiveCount() > 0);
      if (hasAnyFilter) {
        const resetBtn = document.createElement("button");
        resetBtn.type = "button";
        resetBtn.className = "btn btn-secondary btn-sm empty-reset-btn";
        resetBtn.textContent = "Reset Filters";
        resetBtn.onclick = () => {
          if (typeof window.__libFiltersResetAll === "function") {
            window.__libFiltersResetAll();
          } else {
            resetStatusFilterToAll();
          }
        };
        empty.appendChild(resetBtn);
      }
    }

    mediaList.appendChild(empty);
    return;
  }

  sorted.forEach((item) => {
    const normalizedStat = normalizeStatusForCategory(item.status, item.category);
    const safePoster = upgradePosterUrl(item.poster);
    const pct = getProgressPercent(item, normalizedStat);
    const maxEp = parsePositiveIntOrNull(item.totalEpisodes);
    const isAtCap = Boolean(maxEp && (parseInt(item.episode, 10) || 0) >= maxEp);

    const card = document.createElement("article");
    card.className = "grid-card";
    card.dataset.entryId = item.id;
    if (selectModeActive) {
      card.classList.add("is-select-mode");
      card.classList.toggle("is-selected", selectedEntryIds.has(item.id));
    }
    card.onclick = () => {
      if (selectModeActive) {
        toggleEntrySelection(item.id);
        return;
      }
      openDetailsSheet(item);
    };

    const posterWrap = document.createElement("div");
    posterWrap.className = "grid-poster-wrap";

    if (selectModeActive) {
      const isSelected = selectedEntryIds.has(item.id);
      const checkEl = document.createElement("button");
      checkEl.type = "button";
      checkEl.className = `grid-select-check${isSelected ? " is-checked" : ""}`;
      checkEl.setAttribute("aria-label", `${isSelected ? "Deselect" : "Select"} ${item.title}`);
      checkEl.textContent = isSelected ? "✓" : "";
      checkEl.onclick = (e) => {
        e.stopPropagation();
        toggleEntrySelection(item.id);
      };
      posterWrap.appendChild(checkEl);
    }

    if (safePoster) {
      const img = document.createElement("img");
      img.src = safePoster;
      img.alt = `${item.title} cover`;
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      img.onerror = () => {
        img.remove();
        const fb = document.createElement("div");
        fb.className = "grid-poster-fallback";
        fb.textContent = item.category;
        posterWrap.prepend(fb);
      };
      posterWrap.appendChild(img);
    } else {
      const fb = document.createElement("div");
      fb.className = "grid-poster-fallback";
      fb.textContent = item.category;
      posterWrap.appendChild(fb);
    }

    const statusBadge = document.createElement("span");
    const statusSlug = normalizedStat.toLowerCase().replace(/\s+/g, "-");
    statusBadge.className = `grid-status-badge status-${statusSlug}`;
    statusBadge.textContent = normalizedStat;
    posterWrap.appendChild(statusBadge);

    if (!selectModeActive && normalizedStat !== "Completed" && item.category !== "Movie") {
      const plusBtn = document.createElement("button");
      plusBtn.type = "button";
      plusBtn.className = "grid-plus-btn";
      plusBtn.textContent = "+1";
      plusBtn.disabled = false;
      plusBtn.classList.toggle("is-cap-locked", isAtCap);
      plusBtn.setAttribute("aria-disabled", String(isAtCap));
      plusBtn.setAttribute("aria-label", `Increment ${item.title}`);
      plusBtn.onclick = (e) => {
        e.stopPropagation();
        quickIncrementCard(item.id);
      };
      posterWrap.appendChild(plusBtn);
    }

    if (pct !== null) {
      const progTrack = document.createElement("div");
      progTrack.className = "grid-progress-track";
      const progBar = document.createElement("div");
      progBar.className = `grid-progress-bar ${normalizedStat === "Completed" ? "completed" : ""}`;
      progBar.style.width = `${pct}%`;
      progTrack.appendChild(progBar);
      posterWrap.appendChild(progTrack);
    }

    const titleEl = document.createElement("h3");
    titleEl.className = "grid-title";
    titleEl.textContent = item.title;

    const metaEl = document.createElement("div");
    metaEl.className = "grid-meta";
    metaEl.textContent = formatCardProgressText(item, normalizedStat);

    if (Number(item.rating) > 0) {
      const rBadge = document.createElement("span");
      rBadge.className = "grid-rating-badge";
      rBadge.textContent = `★ ${Number(item.rating)}`;
      posterWrap.appendChild(rBadge);
    }
    card.appendChild(posterWrap);
    card.appendChild(titleEl);
    card.appendChild(metaEl);
    if (Array.isArray(item.lists) && item.lists.length) {
      const listTags = document.createElement("div");
      listTags.className = "card-list-tags";
      item.lists.slice(0, 2).forEach((name) => { const tag = document.createElement("span"); tag.textContent = name; listTags.appendChild(tag); });
      card.appendChild(listTags);
    }
    mediaList.appendChild(card);
  });
  if (selectModeActive) syncBulkUI();
}


function syncDiscoverSavedStates() {
  const container = document.getElementById("discoverContent");
  if (!container) return;
  container.querySelectorAll(".discover-card").forEach((card) => {
    const title = card.querySelector(".discover-card-title")?.textContent?.trim() || "";
    const cat = card.dataset.discoverCategory || currentDiscoverCategory || "Anime";
    const extId = card.dataset.externalId || "";
    const planBtn = card.querySelector(".discover-plan-btn");
    if (!planBtn || !title) return;
    const saved = Boolean(findMatchingEntry({ title, category: cat, externalId: extId }));
    planBtn.textContent = saved ? "✓ Saved" : "+ Plan";
    planBtn.classList.toggle("saved", saved);
    planBtn.disabled = saved;
  });
}

function renderAll() {
  renderInRotation();
  renderLibraryGrid();
  renderCustomListNav();
  syncDiscoverSavedStates();
}

function syncFilterStatusOptions() {
  updateFilterStatusTriggerLabel();
}

categoryFilterPills.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-category]");
  if (!btn) return;
  if (typeof discoverActive !== "undefined" && discoverActive && typeof setDiscoverActive === "function") {
    setDiscoverActive(false);
  }
  libraryCategoryFilter = btn.dataset.category;
  activeListFilter = "";
  if (libraryHeading) libraryHeading.textContent = "Your Library";
  renderCustomListNav();
  categoryFilterPills.querySelectorAll(".pill-btn").forEach((b) => {
    b.classList.toggle("active", b === btn);
  });
  syncFilterStatusOptions();
  if (typeof window.__libFiltersSyncBadge === "function") window.__libFiltersSyncBadge();
  syncBulkUI();
  renderLibraryGrid();
});

searchFilterInput.addEventListener("input", renderLibraryGrid);

// ==========================================
// 11. EXPORT & IMPORT
// ==========================================
exportBtn.addEventListener("click", async () => {
  closeToolsMenu();
  const fileName = `media-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const jsonStr = JSON.stringify({ version: APP_DISPLAY_VERSION, exportedAt: new Date().toISOString(), entries, watchHistory: (typeof loadWatchHistory === "function" ? loadWatchHistory() : []), customLists, savedViews: (typeof loadSavedViews === "function" ? loadSavedViews() : []), weeklyGoal: (typeof getWeeklyGoal === "function" ? getWeeklyGoal() : null) }, null, 2);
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
      if (err.name === "AbortError") return;
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("Backup exported");
});

importBtn.addEventListener("click", () => {
  closeToolsMenu();
  importFileInput.value = "";
  importFileInput.click();
});

importFileInput.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;

  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const itemsToImport = Array.isArray(parsed)
      ? parsed
      : (parsed && Array.isArray(parsed.entries) ? parsed.entries : null);
    if (!itemsToImport) throw new Error("Invalid Media Tracker backup format");
    const importedHistory = !Array.isArray(parsed) && Array.isArray(parsed.watchHistory) ? parsed.watchHistory : [];

    let addedCount = 0;
    let updatedCount = 0;
    let conflictPolicy = null;

    // Restore empty custom lists, saved views, and weekly goal (only if none set on device)
    if (!Array.isArray(parsed)) {
      (Array.isArray(parsed.customLists) ? parsed.customLists : []).forEach((name) => {
        const clean = cleanListName(name);
        if (clean && !customLists.includes(clean)) customLists.push(clean);
      });
      if (Array.isArray(parsed.savedViews) && typeof loadSavedViews === "function" && typeof saveSavedViews === "function") {
        const views = loadSavedViews();
        const known = new Set(views.map((v) => v.id));
        parsed.savedViews.forEach((v) => { if (v && v.name && !known.has(v.id)) views.push(v); });
        saveSavedViews(views);
      }
      let hasGoal = true;
      try { hasGoal = localStorage.getItem(WEEKLY_GOAL_KEY) !== null; } catch {}
      if (!hasGoal && parsed.weeklyGoal && typeof setWeeklyGoal === "function") setWeeklyGoal(parsed.weeklyGoal);
    }

    for (const rawItem of itemsToImport) {
      if (!rawItem || !rawItem.title) continue;
      const category = ["Anime", "Series", "K-Drama", "Movie", "Comic"].includes(rawItem.category)
        ? rawItem.category
        : "Anime";

      if (Array.isArray(rawItem.lists)) rawItem.lists.forEach((name) => { const clean = cleanListName(name); if (clean && !customLists.includes(clean)) customLists.push(clean); });
      const cleanItem = {
        ...rawItem,
        id: rawItem.id || `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        category,
        title: String(rawItem.title).trim(),
        titleEnglish: String(rawItem.titleEnglish || "").trim(),
        titleRomaji: String(rawItem.titleRomaji || "").trim(),
        status: normalizeStatusForCategory(rawItem.status || "Watching", category),
        season: Math.max(1, parseInt(rawItem.season, 10) || 1),
        episode: category === "Movie" ? 0 : Math.max(1, parseInt(rawItem.episode, 10) || 1),
        totalEpisodes: parsePositiveIntOrNull(rawItem.totalEpisodes),
        apiTotalEpisodes: parsePositiveIntOrNull(rawItem.apiTotalEpisodes) || parsePositiveIntOrNull(rawItem.totalEpisodes),
        maxSeasons: parsePositiveIntOrNull(rawItem.maxSeasons),
        timestamp: isReadingCategory(category) ? "" : normalizeTimestamp(rawItem.timestamp),
        notes: rawItem.notes || "",
        lists: Array.isArray(rawItem.lists) ? rawItem.lists.filter((name) => customLists.includes(name)) : [],
        poster: upgradePosterUrl(rawItem.poster),
        externalId: rawItem.externalId || "",
        rating: Number(rawItem.rating) >= 1 && Number(rawItem.rating) <= 10 ? Number(rawItem.rating) : null,
        rewatches: Math.max(0, parseInt(rawItem.rewatches, 10) || 0),
        createdAt: rawItem.createdAt || rawItem.updatedAt || Date.now(),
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
        // Fill in only what the existing title is missing; keep existing text/ratings
        const existing = { ...entries[existingIdx] };
        const isBlank = (v) => v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length);
        let filled = false;
        ["notes", "rating", "titleEnglish", "titleRomaji", "poster", "externalId", "totalEpisodes", "apiTotalEpisodes", "maxSeasons", "genres", "releaseYear", "releaseDate", "airStatus", "runtime"].forEach((key) => {
          if (isBlank(existing[key]) && !isBlank(cleanItem[key])) { existing[key] = cleanItem[key]; filled = true; }
        });
        if (!existing.rewatches && cleanItem.rewatches) { existing.rewatches = cleanItem.rewatches; filled = true; }
        // A manual poster in the backup replaces an automatic one
        if (cleanItem.posterCustom && !existing.posterCustom && cleanItem.poster) {
          existing.poster = cleanItem.poster;
          existing.posterCustom = true;
          filled = true;
        }
        const mergedLists = [...new Set([...(existing.lists || []), ...cleanItem.lists])];
        if (mergedLists.length !== (existing.lists || []).length) { existing.lists = mergedLists; filled = true; }
        if (filled) {
          existing.updatedAt = Date.now();
          entries[existingIdx] = existing;
        }

        if (!entriesHaveProgressDiff(existing, cleanItem)) {
          if (filled) updatedCount++;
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
          entries[existingIdx] = {
            ...existing,
            ...cleanItem,
            id: existing.id,
            notes: existing.notes || cleanItem.notes || "",
            poster: existing.posterCustom && !cleanItem.posterCustom ? existing.poster : (cleanItem.poster || existing.poster || ""),
            posterCustom: Boolean(existing.posterCustom || cleanItem.posterCustom),
            rating: existing.rating ?? cleanItem.rating ?? null,
            rewatches: existing.rewatches || cleanItem.rewatches || 0,
            lists: mergedLists,
            createdAt: rawItem.createdAt || existing.createdAt || cleanItem.createdAt
          };
          updatedCount++;
        } else if (filled && conflictPolicy === "keep") {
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

    let restoredHistoryCount = 0;
    if (importedHistory.length && typeof loadWatchHistory === "function" && typeof saveWatchHistory === "function") {
      const existingHistory = loadWatchHistory();
      const seenKeys = new Set(
        existingHistory.map((h) => `${h.id || ""}|${h.entryId || ""}|${h.kind || ""}|${h.episodeAfter || ""}|${Math.floor((Number(h.at) || 0) / 1000)}`)
      );
      const merged = [...existingHistory];
      importedHistory.forEach((h) => {
        if (!h || !h.title) return;
        const key = `${h.id || ""}|${h.entryId || ""}|${h.kind || ""}|${h.episodeAfter || ""}|${Math.floor((Number(h.at) || 0) / 1000)}`;
        if (seenKeys.has(key)) {
          const same = merged.find((x) => `${x.id || ""}|${x.entryId || ""}|${x.kind || ""}|${x.episodeAfter || ""}|${Math.floor((Number(x.at) || 0) / 1000)}` === key);
          if (same) {
            if (!same.userNote && h.userNote) same.userNote = h.userNote;
            if (same.miniRating == null && h.miniRating != null) same.miniRating = h.miniRating;
          }
          return;
        }
        seenKeys.add(key);
        merged.push(h);
        restoredHistoryCount++;
      });
      merged.sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0));
      saveWatchHistory(merged);
    }

    renderCustomListNav();
    await persistCustomLists();
    renderAll();
    await persistEntries({ silent: true });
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

      const rawEmail = authEmailInput.value.trim().toLowerCase();
      if (
        !rawEmail ||
        rawEmail.endsWith(`@${INTERNAL_EMAIL_DOMAIN}`) ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rawEmail)
      ) {
        throw new Error("Please enter a valid email address. New username-only accounts are disabled.");
      }
      const hasRealEmail = true;
      const authEmailToUse = rawEmail;

      pendingSignupGuestItems = loadLocalEntries();
      customLists = loadCustomLists("guest");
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
        customLists,
        updatedAt: Date.now()
      });

      entries = initialEntries;
      if (typeof resetWhBaseline === "function") resetWhBaseline();
      currentUsername = cleanUser;
      saveCloudCache(cred.user.uid, entries);
      isSigningUp = false;
      pendingSignupGuestItems = null;
      startCloudListener(cred.user.uid);

      signedOutView.classList.add("hidden");
      signedInView.classList.remove("hidden");
      accountDisplayName.textContent = currentUsername;
      accountDisplayEmail.textContent = hasRealEmail
        ? authEmailToUse
        : "Username-only account (no email linked)";
      renderAll();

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
  closeEntrySheet();
  await signOut(auth);
  authModal.classList.add("hidden");
  syncModalScrollState();
  showToast("Signed out (Guest Mode)");
});

if (firebaseReady && auth && db) {
  onAuthStateChanged(auth, async (user) => {
    stopCloudSync();
    currentUser = user;
    if (user) {
      updateSyncBadgeState(hasPendingOutbox(user.uid));
      openAuthBtn.textContent = "Account";

      if (isSigningUp) {
        if (Array.isArray(pendingSignupGuestItems)) {
          entries = [...pendingSignupGuestItems];
          if (typeof resetWhBaseline === "function") resetWhBaseline();
          renderAll();
        }
        return;
      }

      const hadPendingOffline = hasPendingOutbox(user.uid);
      if (hadPendingOffline && navigator.onLine) {
        await flushOutboxIfNeeded(true);
      }

      const userRef = doc(db, "users", user.uid);
      let data = {};
      let usedOfflineCache = false;
      try {
        const snap = await getDoc(userRef);
        data = snap.exists() ? snap.data() : {};
      } catch (err) {
        console.warn("Firestore fetch offline—using local cloud cache:", err);
        usedOfflineCache = true;
      }

      currentUsername = data.username || user.email.split("@")[0];
      customLists = Array.isArray(data.customLists) ? [...new Set(data.customLists.map(cleanListName).filter(Boolean))] : loadCustomLists(user.uid);
      saveCustomListsLocal();

      if (hasPendingOutbox(user.uid)) customLists = loadCustomLists(user.uid);
      saveCustomListsLocal();

      const rawCloudList =
        !usedOfflineCache && !hasPendingOutbox(user.uid) && Array.isArray(data.entries)
          ? data.entries
          : loadCloudCache(user.uid);
      const { upgraded: cloudList, changed: cloudUpgraded } = upgradeLoadedEntries(rawCloudList);
      const guestList = loadLocalEntries();
      const guestLists = loadCustomLists("guest");
      if (guestLists.length) {
        const mergedLists = [...new Set([...customLists, ...guestLists])];
        if (mergedLists.length !== customLists.length) {
          customLists = mergedLists;
          saveCustomListsLocal();
        }
        try { localStorage.removeItem(getListsStorageKey("guest")); } catch {}
      }

      const { merged, mergedCount, didChange } = await mergeGuestWithCloudEntries(
        cloudList,
        guestList
      );

      entries = merged;
      if (typeof resetWhBaseline === "function") resetWhBaseline();
      saveCloudCache(user.uid, entries);
      if (guestList.length) saveLocalEntries([]);

      if (didChange || cloudUpgraded) {
        await pushCloud(user.uid, entries, customLists);
      }

      if (currentUser && currentUser.uid === user.uid) startCloudListener(user.uid);

      if (mergedCount > 0) {
        showToast(`Synced ${mergedCount} guest title(s)`);
      }

      signedOutView.classList.add("hidden");
      signedInView.classList.remove("hidden");
      accountDisplayName.textContent = currentUsername;
      const isLegacyNoEmail = String(user.email || "").toLowerCase().endsWith(`@${INTERNAL_EMAIL_DOMAIN}`);
      accountDisplayEmail.textContent = isLegacyNoEmail
        ? "Username-only account (no email linked)"
        : user.email;
      const legacyBanner = document.getElementById("legacyEmailBanner");
      const legacyDismissKey = `mt_legacy_banner_dismissed_${user.uid}`;
      if (legacyBanner) {
        let dismissed = false;
        try { dismissed = localStorage.getItem(legacyDismissKey) === "1"; } catch {}
        legacyBanner.classList.toggle("hidden", !isLegacyNoEmail || dismissed);
      }
    } else {
      currentUsername = "";
      closeEntrySheet();
      updateSyncBadgeState(false);
      openAuthBtn.textContent = "Sign In";

      signedInView.classList.add("hidden");
      signedOutView.classList.remove("hidden");
      entries = loadLocalEntries();
    if (typeof resetWhBaseline === 'function') resetWhBaseline();
      customLists = loadCustomLists("guest");
    }
    renderCustomListNav();
    renderAll();
  });
} else {
  entries = loadLocalEntries();
    if (typeof resetWhBaseline === 'function') resetWhBaseline();
  customLists = loadCustomLists("guest");
  renderCustomListNav();
  renderAll();
}

// ==========================================
// 13. INITIALIZE UI & SERVICE WORKER
// ==========================================
activeSortMode = getSavedSortOrder();
if (!firebaseReady || !auth) customLists = loadCustomLists("guest");
renderCustomListNav();
renderEntryListChoices([]);
selectedFilterStatuses = loadSavedStatusFilter();
updateSortTriggerLabel();
applyCategoryLayout("Anime", false);
syncFilterStatusOptions();
setAuthMode(false);

if ("serviceWorker" in navigator) {
  let swRefreshing = false;
  function showSwUpdateToast(worker) {
    if (document.getElementById("swUpdateToast")) return;
    const toast = document.createElement("div");
    toast.id = "swUpdateToast";
    toast.className = "sw-update-toast";
    toast.setAttribute("role", "status");
    toast.innerHTML = `
      <span>New version available</span>
      <button type="button" class="btn btn-primary btn-sm" id="swUpdateReloadBtn">Update</button>
      <button type="button" class="sw-update-dismiss" id="swUpdateDismissBtn" aria-label="Dismiss">&times;</button>
    `;
    document.body.appendChild(toast);
    toast.querySelector("#swUpdateReloadBtn")?.addEventListener("click", (e) => {
      const btn = e.currentTarget;
      if (btn) {
        btn.disabled = true;
        btn.textContent = "Updating…";
      }
      try { sessionStorage.setItem("mt_just_updated", APP_DISPLAY_VERSION); } catch {}
      if (worker && worker.postMessage) {
        worker.postMessage({ type: "SKIP_WAITING" });
      }
      setTimeout(() => {
        if (!swRefreshing) {
          swRefreshing = true;
          window.location.reload();
        }
      }, 1200);
    });
    toast.querySelector("#swUpdateDismissBtn")?.addEventListener("click", () => {
      toast.remove();
    });
  }

  navigator.serviceWorker.register("sw.js?v=0.9.75").then((reg) => {
    if (reg.waiting && navigator.serviceWorker.controller) {
      showSwUpdateToast(reg.waiting);
    }
    reg.addEventListener("updatefound", () => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener("statechange", () => {
        if (installing.state === "installed" && navigator.serviceWorker.controller) {
          showSwUpdateToast(installing);
        }
      });
    });

    // Auto-check for updates whenever user wakes or returns to the app
    const checkForSwUpdate = () => {
      try { reg.update().catch(() => {}); } catch {}
    };
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") checkForSwUpdate();
    });
    window.addEventListener("pageshow", () => {
      checkForSwUpdate();
    });
  }).catch(() => {});

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (swRefreshing) return;
    swRefreshing = true;
    window.location.reload();
  });
}


document.getElementById("closeRenameListBtn")?.addEventListener("click", closeRenameListModal);
document.getElementById("cancelRenameListBtn")?.addEventListener("click", closeRenameListModal);
document.getElementById("renameListModal")?.addEventListener("click", (e) => {
  if (e.target.id === "renameListModal") closeRenameListModal();
});
document.getElementById("renameListForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = document.getElementById("renameListInput");
  const next = cleanListName(input?.value || "");
  const oldName = activeRenameTarget;
  if (!next || !oldName || next === oldName) { closeRenameListModal(); return; }
  if (customLists.some((x) => x.toLowerCase() === next.toLowerCase())) {
    showToast("List name already exists");
    return;
  }
  customLists = customLists.map((x) => (x === oldName ? next : x));
  entries.forEach((item) => {
    item.lists = [...new Set((item.lists || []).map((x) => (x === oldName ? next : x)))];
  });
  if (activeListFilter === oldName) {
    activeListFilter = next;
    if (libraryHeading) libraryHeading.textContent = next;
  }
  closeRenameListModal();
  renderCustomListNav();
  renderManagedLists();
  renderAll();
  await persistCustomLists();
  await persistEntries();
  showToast(`Renamed to “${next}”`);
});

document.getElementById("closeListTitlesBtn")?.addEventListener("click", closeListTitlesModal);
document.getElementById("doneListTitlesBtn")?.addEventListener("click", applyBulkListDraft);
document.getElementById("listTitlesModal")?.addEventListener("click", (e) => {
  if (e.target.id === "listTitlesModal") closeListTitlesModal();
});
document.getElementById("listTitlesSearchInput")?.addEventListener("input", renderListTitlesChecklist);

document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  const renameModal = document.getElementById("renameListModal");
  const bulkModal = document.getElementById("listTitlesModal");
  if (renameModal && !renameModal.classList.contains("hidden")) {
    e.preventDefault();
    closeRenameListModal();
  } else if (bulkModal && !bulkModal.classList.contains("hidden")) {
    e.preventDefault();
    closeListTitlesModal();
  }
});

/* ==========================================
   v3.2.0: DISCOVER, ADD PREVIEW TOGGLE & SETTINGS HUB
   ========================================== */
const APP_PREFS_KEY = "media_tracker_prefs_v320";
const DISCOVER_CACHE_KEY = "media_tracker_discover_cache_v0973";
const DISCOVER_CACHE_TTL = 25 * 60 * 1000;

const DEFAULT_APP_PREFS = {
  showRotation: true,
  showListTags: true,
  autoCompleteAtCap: true,
  defaultAddCategory: "Anime",
  defaultDiscoverCategory: "Anime",
  titleLanguage: "english", // "english" | "romaji"
  nsfwMode: "off", // "off" | "include"
  blurNsfwPosters: true,
  hideNsfwFromRotation: true,
};

function loadAppPrefs() {
  try {
    const raw = localStorage.getItem(APP_PREFS_KEY);
    if (!raw) return { ...DEFAULT_APP_PREFS };
    return { ...DEFAULT_APP_PREFS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_APP_PREFS };
  }
}

let appPrefs = loadAppPrefs();

function saveAppPrefs(next) {
  appPrefs = { ...DEFAULT_APP_PREFS, ...next };
  try {
    localStorage.setItem(APP_PREFS_KEY, JSON.stringify(appPrefs));
  } catch {}
  applyAppPrefsToUI();
}

function applyAppPrefsToUI() {
  const rot = document.getElementById("rotationSection");
  if (rot) {
    rot.style.display = appPrefs.showRotation ? "" : "none";
  }
  document.documentElement.dataset.showListTags = appPrefs.showListTags ? "on" : "off";

  // Sync Settings modal controls if present
  document.querySelectorAll("[data-pref-rotation]").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.prefRotation === (appPrefs.showRotation ? "on" : "off")));
  });
  document.querySelectorAll("[data-pref-listtags]").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.prefListtags === (appPrefs.showListTags ? "on" : "off")));
  });
  document.querySelectorAll("[data-pref-autocomplete]").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.prefAutocomplete === (appPrefs.autoCompleteAtCap ? "on" : "off")));
  });
  const addCatSel = document.getElementById("prefDefaultAddCat");
  const addCatLbl = document.getElementById("prefDefaultAddCatLabel");
  const addVal = appPrefs.defaultAddCategory || "Anime";
  if (addCatSel) addCatSel.value = addVal;
  if (addCatLbl) addCatLbl.textContent = addVal === "last" ? "Last used" : addVal;
  const discCatSel = document.getElementById("prefDefaultDiscoverCat");
  const discCatLbl = document.getElementById("prefDefaultDiscoverCatLabel");
  const discVal = appPrefs.defaultDiscoverCategory || "Anime";
  if (discCatSel) discCatSel.value = discVal;
  if (discCatLbl) discCatLbl.textContent = discVal;

  const titleLang = appPrefs.titleLanguage === "romaji" ? "romaji" : "english";
  document.querySelectorAll("[data-pref-title-lang]").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.prefTitleLang === titleLang));
  });

  const nsfwMode = appPrefs.nsfwMode === "include" ? "include" : "off";

  document.querySelectorAll("[data-pref-nsfw]").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.prefNsfw === nsfwMode));
  });
  document.querySelectorAll("[data-pref-blur-nsfw]").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.prefBlurNsfw === (appPrefs.blurNsfwPosters !== false ? "on" : "off")));
  });
  document.querySelectorAll("[data-pref-hide-nsfw-rot]").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.prefHideNsfwRot === (appPrefs.hideNsfwFromRotation !== false ? "on" : "off")));
  });

  syncDiscoverNsfwBadge(nsfwMode);
}

// Hide list tags cleanly via CSS when toggled off
if (!document.getElementById("v320PrefsDynamicStyle")) {
  const st = document.createElement("style");
  st.id = "v320PrefsDynamicStyle";
  st.textContent = ':root[data-show-list-tags="off"] .card-list-tags { display: none !important; }';
  document.head.appendChild(st);
}

// Hook Settings modal preference buttons
let pendingAppPrefs = null;
function initSettingsHub() {
  applyAppPrefsToUI();
  pendingAppPrefs = { ...appPrefs };
  if (!initSettingsHub._bound) {
    initSettingsHub._bound = true;
    document.querySelectorAll("[data-pref-title-lang]").forEach((btn) => {
      btn.addEventListener("click", () => {
        pendingAppPrefs.titleLanguage = btn.dataset.prefTitleLang === "romaji" ? "romaji" : "english";
        document.querySelectorAll("[data-pref-title-lang]").forEach((b) =>
          b.setAttribute("aria-pressed", String(b === btn))
        );
      });
    });
    document.getElementById("syncTitlesBtn")?.addEventListener("click", async () => {
      const targetLang = (pendingAppPrefs?.titleLanguage || appPrefs?.titleLanguage || "english") === "romaji" ? "romaji" : "english";
      const eligible = entries.filter((it) => it && (it.category === "Anime" || it.category === "Comic"));
      if (!eligible.length) {
        showToast("No Anime or Comic titles in your library");
        return;
      }
      const langLabel = targetLang === "romaji" ? "Romaji" : "English";
      const ok = await showDarkDialog({
        title: `Sync ${langLabel} Titles?`,
        message: `Fetch ${langLabel} & Romaji titles (plus missing posters and episode counts) for ${eligible.length} Anime/Comic title(s) via AniList? Your progress, ratings, and notes will not be changed.`,
        buttons: [
          { label: "Cancel", value: false, variant: "btn-secondary" },
          { label: `Sync ${eligible.length} Title(s)`, value: true, variant: "btn-primary" }
        ]
      });
      if (!ok) return;
      if (pendingAppPrefs && pendingAppPrefs.titleLanguage !== appPrefs.titleLanguage) {
        saveAppPrefs(pendingAppPrefs);
      }
      await enrichAnimeComicTitles(eligible, { lang: targetLang });
    });
  }

  document.querySelectorAll("[data-pref-rotation]").forEach((btn) => {
    btn.addEventListener("click", () => {
      pendingAppPrefs.showRotation = btn.dataset.prefRotation === "on";
      document.querySelectorAll("[data-pref-rotation]").forEach((b) =>
        b.setAttribute("aria-pressed", String(b === btn))
      );
    });
  });

  document.querySelectorAll("[data-pref-listtags]").forEach((btn) => {
    btn.addEventListener("click", () => {
      pendingAppPrefs.showListTags = btn.dataset.prefListtags === "on";
      document.querySelectorAll("[data-pref-listtags]").forEach((b) =>
        b.setAttribute("aria-pressed", String(b === btn))
      );
    });
  });

  document.querySelectorAll("[data-pref-autocomplete]").forEach((btn) => {
    btn.addEventListener("click", () => {
      pendingAppPrefs.autoCompleteAtCap = btn.dataset.prefAutocomplete === "on";
      document.querySelectorAll("[data-pref-autocomplete]").forEach((b) =>
        b.setAttribute("aria-pressed", String(b === btn))
      );
    });
  });

  document.getElementById("prefDefaultAddCat")?.addEventListener("change", (e) => {
    pendingAppPrefs.defaultAddCategory = e.target.value;
  });

  document.getElementById("prefDefaultDiscoverCat")?.addEventListener("change", (e) => {
    pendingAppPrefs.defaultDiscoverCategory = e.target.value;
  });

  document.querySelectorAll("[data-pref-nsfw]").forEach((btn) => {
    btn.addEventListener("click", () => {
      pendingAppPrefs.nsfwMode = btn.dataset.prefNsfw;
      document.querySelectorAll("[data-pref-nsfw]").forEach((b) =>
        b.setAttribute("aria-pressed", String(b === btn))
      );
    });
  });

  document.querySelectorAll("[data-pref-blur-nsfw]").forEach((btn) => {
    btn.addEventListener("click", () => {
      pendingAppPrefs.blurNsfwPosters = btn.dataset.prefBlurNsfw === "on";
      document.querySelectorAll("[data-pref-blur-nsfw]").forEach((b) =>
        b.setAttribute("aria-pressed", String(b === btn))
      );
    });
  });

  document.querySelectorAll("[data-pref-hide-nsfw-rot]").forEach((btn) => {
    btn.addEventListener("click", () => {
      pendingAppPrefs.hideNsfwFromRotation = btn.dataset.prefHideNsfwRot === "on";
      document.querySelectorAll("[data-pref-hide-nsfw-rot]").forEach((b) =>
        b.setAttribute("aria-pressed", String(b === btn))
      );
    });
  });

  document.getElementById("doneAppearanceBtn")?.addEventListener("click", () => {
    if (pendingAppPrefs) saveAppPrefs(pendingAppPrefs);
  });

  document.getElementById("resetAppearanceBtn")?.addEventListener("click", () => {
    pendingAppPrefs = { ...DEFAULT_APP_PREFS };
    saveAppPrefs(DEFAULT_APP_PREFS);
  });

  document.getElementById("clearDiscoverCacheBtn")?.addEventListener("click", () => {
    try {
      sessionStorage.removeItem(DISCOVER_CACHE_KEY);
      localStorage.removeItem(DISCOVER_CACHE_KEY);
    } catch {}
    showToast("Discover cache cleared");
    if (discoverActive) loadAndRenderDiscover(currentDiscoverCategory, true);
  });

  document.getElementById("resetLocalCacheBtn")?.addEventListener("click", async () => {
    try {
      sessionStorage.clear();
      localStorage.removeItem(DISCOVER_CACHE_KEY);
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {}
    showToast("Local cache reset — reloading…");
    setTimeout(() => location.reload(), 650);
  });
}

// ---------- Discover View ----------
let discoverActive = false;
let currentDiscoverCategory = appPrefs.defaultDiscoverCategory || "Anime";
const discoverMemCache = new Map();

function getDiscoverCacheKey(cat) {
  const mode = (typeof appPrefs !== "undefined" && appPrefs.nsfwMode) || "off";
  const lang = (cat === "Anime" || cat === "Comic" || cat === "Animated") ? getPreferredTitleLanguage() : "en";
  return `${cat}_${mode}_${lang}`;
}
function getDiscoverCache(cat) {
  const key = getDiscoverCacheKey(cat);
  const mem = discoverMemCache.get(key);
  if (mem && Date.now() - mem.ts < DISCOVER_CACHE_TTL) return mem.data;
  try {
    const raw = sessionStorage.getItem(`${DISCOVER_CACHE_KEY}_${key}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Date.now() - parsed.ts < DISCOVER_CACHE_TTL) {
        discoverMemCache.set(key, parsed);
        return parsed.data;
      }
    }
  } catch {}
  return null;
}

function setDiscoverCache(cat, data) {
  const key = getDiscoverCacheKey(cat);
  const entry = { ts: Date.now(), data };
  discoverMemCache.set(key, entry);
  try {
    sessionStorage.setItem(`${DISCOVER_CACHE_KEY}_${key}`, JSON.stringify(entry));
  } catch {}
}

async function fetchAniListDiscoverShelves(mediaType) {
  const nsfwMode = (typeof appPrefs !== "undefined" && appPrefs.nsfwMode) || "off";
  const isAdultArg = nsfwMode === "include" ? "" : ", isAdult: false";
  const formatFilter = mediaType === "MANGA" ? ", format_not_in: [NOVEL]" : "";
  const query = `
    query ($type: MediaType) {
      airing: Page(page: 1, perPage: 12) {
        media(type: $type${isAdultArg}, status: RELEASING, sort: [TRENDING_DESC, POPULARITY_DESC]${formatFilter}) {
          id isAdult countryOfOrigin title { english romaji } coverImage { large medium }
          episodes chapters averageScore seasonYear startDate { year month }
        }
      }
      upcoming: Page(page: 1, perPage: 12) {
        media(type: $type${isAdultArg}, status: NOT_YET_RELEASED, sort: [POPULARITY_DESC]${formatFilter}) {
          id isAdult countryOfOrigin title { english romaji } coverImage { large medium }
          episodes chapters averageScore seasonYear startDate { year month }
        }
      }
      completed: Page(page: 1, perPage: 12) {
        media(type: $type${isAdultArg}, status: FINISHED, sort: [END_DATE_DESC, POPULARITY_DESC]${formatFilter}) {
          id isAdult countryOfOrigin title { english romaji } coverImage { large medium }
          episodes chapters averageScore seasonYear startDate { year month }
        }
      }
    }
  `;
  const resp = await fetchWithTimeout("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables: { type: mediaType } }),
  });
  if (!resp.ok) throw new Error("AniList discover failed");
  const json = await resp.json();
  const catLabel = mediaType === "MANGA" ? "Comic" : "Anime";
  const mapNode = (m) => {
    const titleEnglish = String(m.title?.english || "").trim();
    const titleRomaji = String(m.title?.romaji || "").trim();
    return {
    title: pickDisplayTitle(titleEnglish, titleRomaji, "Untitled"),
    titleEnglish,
    titleRomaji,
    category: catLabel,
    poster: m.coverImage?.large || m.coverImage?.medium || "",
    externalId: `anilist:${m.id}`,
    totalEpisodes: mediaType === "MANGA" ? (m.chapters || null) : (m.episodes || null),
    year: m.seasonYear || m.startDate?.year || "",
    score: m.averageScore ? `${(m.averageScore / 10).toFixed(1)}★` : "",
    isAdult: Boolean(m.isAdult),
    isUpcoming: !m.seasonYear && !m.episodes && !m.chapters && !m.averageScore,
  }; };
  const hasPoster = (m) => Boolean(m?.coverImage?.large || m?.coverImage?.medium);
  const filterShelf = (arr) => applyNsfwModeToDiscoverItems((arr || []).filter(hasPoster).map(mapNode)).slice(0, 15);
  return [
    { key: "airing", title: (mediaType === "MANGA") ? "Publishing Now" : "Airing Now", items: filterShelf(json.data?.airing?.media) },
    { key: "upcoming", title: "Upcoming", items: filterShelf(json.data?.upcoming?.media) },
    { key: "completed", title: "Recently Completed", items: filterShelf(json.data?.completed?.media) },
  ].filter((sh) => sh.items.length > 0);
}

async function fetchTVMazeDiscoverShelves(isKDrama) {
  const today = new Date().toISOString().slice(0, 10);
  const mapShow = (s, cat) => ({
    title: s.name || "Untitled",
    category: cat,
    poster: upgradePosterUrl(s.image?.original || s.image?.medium || ""),
    externalId: `tvmaze_${s.id}`,
    totalEpisodes: null,
    year: (s.premiered || "").slice(0, 4),
    score: s.rating?.average ? `${s.rating.average}★` : "",
  });

  if (isKDrama) {
    const [krSched, krSearch] = await Promise.all([
      fetch(`https://api.tvmaze.com/schedule?country=KR&date=${today}`).then((r) => r.ok ? r.json() : []).catch(() => []),
      fetch("https://api.tvmaze.com/search/shows?q=korea").then((r) => r.ok ? r.json() : []).catch(() => []),
    ]);
    const EXCLUDED_KDRAMA_TYPES = new Set([
      "Animation", "News", "Talk Show", "Sports", "Variety", "Reality", "Game Show", "Panel Show", "Award Show"
    ]);
    const isCleanKDrama = (s) => {
      if (!s) return false;
      if (!isKoreanShow(s)) return false;
      if (EXCLUDED_KDRAMA_TYPES.has(s.type)) return false;
      if (!s.image?.medium && !s.image?.original) return false;
      return true;
    };
    const seen = new Set();
    const airing = [];
    for (const ep of krSched) {
      const s = ep?.show;
      if (!isCleanKDrama(s) || seen.has(s.id)) continue;
      seen.add(s.id);
      airing.push(mapShow(s, "K-Drama"));
    }
    const others = [];
    for (const hit of krSearch) {
      const s = hit?.show;
      if (!isCleanKDrama(s) || seen.has(s.id)) continue;
      seen.add(s.id);
      others.push(mapShow(s, "K-Drama"));
    }
    const topKDramas = [...others, ...airing]
      .filter((x) => x.score)
      .sort((a, b) => (parseFloat(b.score) || 0) - (parseFloat(a.score) || 0) || (Number(b.year) || 0) - (Number(a.year) || 0));
    const recentKDramas = [...others, ...airing]
      .sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));
    const shelves = [];
    if (airing.length) shelves.push({ key: "airing", title: "Airing in Korea", items: airing.slice(0, 15) });
    if (others.length) shelves.push({ key: "popular", title: "Popular K-Dramas", items: others.slice(0, 15) });
    if (topKDramas.length) shelves.push({ key: "top_kdrama", title: "Recent / Top Rated", items: (topKDramas.length >= 6 ? topKDramas : recentKDramas).slice(0, 15) });
    return shelves;
  }

  const [tvSched, webSched] = await Promise.all([
    fetch(`https://api.tvmaze.com/schedule?country=US&date=${today}`).then((r) => r.ok ? r.json() : []).catch(() => []),
    fetch("https://api.tvmaze.com/schedule/web?date=" + today).then((r) => r.ok ? r.json() : []).catch(() => []),
  ]);
  const EXCLUDED_SERIES_TYPES = new Set([
    "News", "Talk Show", "Sports", "Variety", "Reality", "Game Show", "Panel Show", "Award Show"
  ]);
  const isCleanSeriesShow = (s) => {
    if (!s) return false;
    if (isKoreanShow(s) || isJapaneseAnimation(s)) return false;
    if (String(s.language || "").toLowerCase() !== "english") return false;
    if (EXCLUDED_SERIES_TYPES.has(s.type)) return false;
    if (!s.image?.medium && !s.image?.original) return false;
    return true;
  };
  const seenTv = new Set();
  const tvItems = [];
  for (const ep of tvSched) {
    const s = ep?.show;
    if (!isCleanSeriesShow(s) || seenTv.has(s.id)) continue;
    seenTv.add(s.id);
    tvItems.push(mapShow(s, "Series"));
  }
  const seenWeb = new Set();
  const webItems = [];
  for (const ep of webSched) {
    const s = ep?._embedded?.show || ep?.show;
    if (!isCleanSeriesShow(s) || seenWeb.has(s.id)) continue;
    seenWeb.add(s.id);
    webItems.push(mapShow(s, "Series"));
  }
  const shelves = [];
  if (tvItems.length) shelves.push({ key: "tv", title: "On TV Today", items: tvItems.slice(0, 15) });
  if (webItems.length) shelves.push({ key: "web", title: "Streaming Today", items: webItems.slice(0, 15) });
  try {
    const popularShows = await fetchWithTimeout("https://api.tvmaze.com/shows?page=0", {}, 4500).then((r) => r.ok ? r.json() : []).catch(() => []);
    const cleanPop = (Array.isArray(popularShows) ? popularShows : [])
      .filter((s) => isCleanSeriesShow(s))
      .sort((a, b) => (Number(b.rating?.average) || 0) - (Number(a.rating?.average) || 0));
    const popTop = cleanPop.slice(0, 15).map((s) => mapShow(s, "Series"));
    const popMore = cleanPop.slice(15, 30).map((s) => mapShow(s, "Series"));
    if (popTop.length) shelves.push({ key: "top_series", title: "Top Rated Series", items: popTop });
    if (popMore.length) shelves.push({ key: "popular_series", title: "Popular Series", items: popMore });
  } catch {}
  return shelves;
}

async function fetchMovieDiscoverShelves() {
  const resp = await fetch("https://itunes.apple.com/us/rss/topmovies/limit=60/json");
  if (!resp.ok) throw new Error("Movies discover failed");
  const json = await resp.json();
  const list = json.feed?.entry || [];
  const isAnimatedMovie = (e) => {
    const genre = String(
      e.category?.attributes?.label || e.category?.attributes?.term || ""
    ).toLowerCase();
    return /animation|kids|family|children/.test(genre);
  };
  const mapMovie = (e) => {
    const imgs = e["im:image"] || [];
    const best = imgs[imgs.length - 1]?.label || "";
    const poster = best.replace(/\/\d+x\d+bb/, "/600x900bb");
    const rawId = e.id?.attributes?.["im:id"] || "";
    return {
      title: e["im:name"]?.label || "Untitled",
      category: "Movie",
      poster,
      externalId: rawId ? `itunes_${rawId}` : "",
      totalEpisodes: null,
      year: (e["im:releaseDate"]?.label || "").slice(0, 4),
      score: "",
      isMovie: true,
    };
  };
  const liveAction = list.filter((e) => !isAnimatedMovie(e)).map(mapMovie);
  const shelves = [];
  if (liveAction.length) shelves.push({ key: "trending", title: "Top Movies Right Now", items: liveAction.slice(0, 10) });
  if (liveAction.length > 10) shelves.push({ key: "new", title: "New & Popular", items: liveAction.slice(10, 20) });
  if (liveAction.length > 20) shelves.push({ key: "more", title: "More Picks", items: liveAction.slice(20, 30) });
  if (liveAction.length > 30) shelves.push({ key: "more_chart", title: "More Chart Titles", items: liveAction.slice(30, 60) });
  return shelves;
}


async function fetchAniListAnimeMovies() {
  const query = `
    query {
      Page(page: 1, perPage: 16) {
        media(type: ANIME, format: MOVIE, sort: [POPULARITY_DESC]) {
          id title { english romaji } coverImage { large medium }
          averageScore seasonYear startDate { year }
        }
      }
    }
  `;
  const resp = await fetchWithTimeout("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query }),
  });
  if (!resp.ok) return [];
  const json = await resp.json();
  return (json.data?.Page?.media || [])
    .filter((m) => m?.coverImage?.large || m?.coverImage?.medium)
    .map((m) => {
      const titleEnglish = String(m.title?.english || "").trim();
      const titleRomaji = String(m.title?.romaji || "").trim();
      return {
      title: pickDisplayTitle(titleEnglish, titleRomaji, "Untitled"),
      titleEnglish,
      titleRomaji,
      category: "Movie",
      poster: m.coverImage?.large || m.coverImage?.medium || "",
      externalId: `anilist:${m.id}`,
      totalEpisodes: null,
      year: m.seasonYear || m.startDate?.year || "",
      score: m.averageScore ? `${(m.averageScore / 10).toFixed(1)}★` : "",
      isMovie: true,
    }; });
}

async function fetchAnimatedMoviesDiscoverShelves() {
  const [rssRes, pixarRes, dreamRes, animRes, animeMovies] = await Promise.all([
    fetch("https://itunes.apple.com/us/rss/topmovies/limit=100/json").then((r) => r.ok ? r.json() : null).catch(() => null),
    fetch("https://itunes.apple.com/search?term=pixar&country=US&media=movie&entity=movie&limit=20").then((r) => r.ok ? r.json() : null).catch(() => null),
    fetch("https://itunes.apple.com/search?term=dreamworks&country=US&media=movie&entity=movie&limit=20").then((r) => r.ok ? r.json() : null).catch(() => null),
    fetch("https://itunes.apple.com/search?term=animated+movie&country=US&media=movie&entity=movie&limit=24").then((r) => r.ok ? r.json() : null).catch(() => null),
    fetchAniListAnimeMovies().catch(() => []),
  ]);
  const isAnimatedGenre = (label) => /animation|kids|family|children/i.test(String(label || ""));
  const seen = new Set();
  const rssAnimated = [];
  for (const e of (rssRes?.feed?.entry || [])) {
    const genre = e.category?.attributes?.label || e.category?.attributes?.term || "";
    if (!isAnimatedGenre(genre)) continue;
    const rawId = e.id?.attributes?.["im:id"] || "";
    const key = rawId || (e["im:name"]?.label || "").toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const imgs = e["im:image"] || [];
    const best = imgs[imgs.length - 1]?.label || "";
    rssAnimated.push({
      title: e["im:name"]?.label || "Untitled",
      category: "Movie",
      poster: best.replace(/\/\d+x\d+bb/, "/600x900bb"),
      externalId: rawId ? `itunes_${rawId}` : "",
      totalEpisodes: null,
      year: (e["im:releaseDate"]?.label || "").slice(0, 4),
      score: "",
      isMovie: true,
    });
  }
  const searchAnimated = [];
  const mergedSearch = [
    ...(animRes?.results || []),
    ...(pixarRes?.results || []),
    ...(dreamRes?.results || [])
  ];
  for (const m of mergedSearch) {
    if (!m.trackName) continue;
    const key = String(m.trackId || m.trackName.toLowerCase());
    if (seen.has(key)) continue;
    seen.add(key);
    const poster = m.artworkUrl100 ? m.artworkUrl100.replace("100x100bb", "600x900bb") : "";
    if (!poster) continue;
    searchAnimated.push({
      title: m.trackName,
      category: "Movie",
      poster,
      externalId: m.trackId ? `itunes_${m.trackId}` : "",
      totalEpisodes: null,
      year: (m.releaseDate || "").slice(0, 4),
      score: "",
      isMovie: true,
    });
  }
  const combined = [...rssAnimated, ...searchAnimated].filter((x) => x.poster);
  const coveredMovies = combined.map((movie) => ({
    titles: [movie.title, movie.titleEnglish, movie.titleRomaji].map(normalizeTitle).filter(Boolean),
    year: String(movie.year || "").slice(0, 4),
  }));
  const animeSupplement = [];
  for (const movie of (animeMovies || [])) {
    const titles = [movie.title, movie.titleEnglish, movie.titleRomaji].map(normalizeTitle).filter(Boolean);
    const year = String(movie.year || "").slice(0, 4);
    if (!titles.length) continue;
    const alreadyCovered = coveredMovies.some((existing) =>
      titles.some((title) => existing.titles.includes(title)) &&
      (!year || !existing.year || year === existing.year)
    );
    if (alreadyCovered) continue;
    animeSupplement.push(movie);
    coveredMovies.push({ titles, year });
  }
  const shelves = [];
  if (combined.length) shelves.push({ key: "animated_top", title: "Animated Movies", items: combined.slice(0, 12) });
  if (combined.length > 12) shelves.push({ key: "animated_more", title: "More Animated Picks", items: combined.slice(12, 24) });
  if (animeSupplement.length) shelves.push({ key: "anime_movies", title: "Popular Anime Movies", items: animeSupplement.slice(0, 12) });
  return shelves;
}

async function fetchJikanAnimeDiscoverFallback() {
  const [airingRes, upcomingRes, topRes, completedRes, moviesRes] = await Promise.all([
    fetchWithTimeout("https://api.tenrai.org/v1/top/anime?filter=airing&limit=16", {}, 4500).then((r) => r.ok ? r.json() : null).catch(() => null),
    fetchWithTimeout("https://api.tenrai.org/v1/top/anime?filter=upcoming&limit=16", {}, 4500).then((r) => r.ok ? r.json() : null).catch(() => null),
    fetchWithTimeout("https://api.tenrai.org/v1/top/anime?limit=16", {}, 4500).then((r) => r.ok ? r.json() : null).catch(() => null),
    fetchWithTimeout("https://api.tenrai.org/v1/anime?status=complete&order_by=end_date&sort=desc&limit=16&sfw=true", {}, 4500).then((r) => r.ok ? r.json() : null).catch(() => null),
    fetchWithTimeout("https://api.tenrai.org/v1/top/anime?type=movie&limit=16", {}, 4500).then((r) => r.ok ? r.json() : null).catch(() => null),
  ]);
  const mapJikan = (a, isUp, isMovie = false) => {
    const titleEnglish = String(a.title_english || "").trim();
    const titleRomaji = String(a.title || "").trim();
    return {
      title: pickDisplayTitle(titleEnglish, titleRomaji, "Untitled"),
      titleEnglish,
      titleRomaji,
      category: isMovie ? "Movie" : "Anime",
      poster: upgradePosterUrl(a.images?.jpg?.large_image_url || a.images?.jpg?.image_url || ""),
      externalId: `mal_${a.mal_id}`,
      totalEpisodes: isMovie ? null : (a.episodes || null),
      year: a.year || "",
      score: a.score ? `${Number(a.score).toFixed(1)}★` : "",
      isUpcoming: isUp,
      isMovie,
    };
  };
  const shelves = [];
  const airItems = (airingRes?.data || []).filter((a) => a?.images?.jpg?.image_url).map((a) => mapJikan(a, false));
  const upItems = (upcomingRes?.data || []).filter((a) => a?.images?.jpg?.image_url).map((a) => mapJikan(a, true));
  const topItems = (topRes?.data || []).filter((a) => a?.images?.jpg?.image_url).map((a) => mapJikan(a, false));
  const compItems = (completedRes?.data || []).filter((a) => a?.images?.jpg?.image_url).map((a) => mapJikan(a, false));
  const movieItems = (moviesRes?.data || []).filter((a) => a?.images?.jpg?.image_url).map((a) => mapJikan(a, false, true));
  if (airItems.length) shelves.push({ key: "airing", title: "Airing Now", items: airItems.slice(0, 15) });
  if (upItems.length) shelves.push({ key: "upcoming", title: "Upcoming", items: upItems.slice(0, 15) });
  if (topItems.length) shelves.push({ key: "top_rated", title: "Top Rated", items: topItems.slice(0, 15) });
  if (compItems.length) shelves.push({ key: "completed", title: "Recently Completed", items: compItems.slice(0, 15) });
  if (movieItems.length) shelves.push({ key: "popular_movies", title: "Popular Movies", items: movieItems.slice(0, 15) });
  return shelves;
}

async function fetchDiscoverForCategory(cat) {
  if (cat === "Anime") {
    try {
      const shelves = await fetchJikanAnimeDiscoverFallback();
      if (shelves && shelves.length) return shelves;
    } catch {}
    return fetchAniListDiscoverShelves("ANIME");
  }
  if (cat === "Comic") {
    const fetchTopMangaTenrai = async () => {
      const jikanRes = await fetchWithTimeout("https://api.tenrai.org/v1/top/manga?limit=16", {}, 4500).then((r) => r.ok ? r.json() : null).catch(() => null);
      return (jikanRes?.data || []).filter((m) => m?.images?.jpg?.image_url).map((m) => {
        const titleEnglish = String(m.title_english || "").trim();
        const titleRomaji = String(m.title || "").trim();
        return {
          title: pickDisplayTitle(titleEnglish, titleRomaji, "Untitled"),
          titleEnglish,
          titleRomaji,
          category: "Comic",
          poster: upgradePosterUrl(m.images?.jpg?.large_image_url || m.images?.jpg?.image_url || ""),
          externalId: `mal_manga_${m.mal_id}`,
          totalEpisodes: m.chapters || null,
          year: m.published?.prop?.from?.year || "",
          score: m.score ? `${Number(m.score).toFixed(1)}★` : "",
          isUpcoming: false,
        };
      });
    };
    try {
      const [aniShelves, topTenrai] = await Promise.all([
        fetchAniListDiscoverShelves("MANGA").catch(() => []),
        fetchTopMangaTenrai()
      ]);
      const out = Array.isArray(aniShelves) ? [...aniShelves] : [];
      if (topTenrai.length) out.push({ key: "top_manga_manhwa", title: "Top Manga / Manhwa", items: topTenrai.slice(0, 15) });
      if (out.length) return out;
    } catch {}
    const jikanRes = await fetch("https://api.tenrai.org/v1/top/manga?limit=16").then((r) => r.ok ? r.json() : null).catch(() => null);
    const items = (jikanRes?.data || []).filter((m) => m?.images?.jpg?.image_url).map((m) => {
      const titleEnglish = String(m.title_english || "").trim();
      const titleRomaji = String(m.title || "").trim();
      return {
      title: pickDisplayTitle(titleEnglish, titleRomaji, "Untitled"),
      titleEnglish,
      titleRomaji,
      category: "Comic",
      poster: upgradePosterUrl(m.images?.jpg?.large_image_url || m.images?.jpg?.image_url || ""),
      externalId: `mal_manga_${m.mal_id}`,
      totalEpisodes: m.chapters || null,
      year: m.published?.prop?.from?.year || "",
      score: m.score ? `${Number(m.score).toFixed(1)}★` : "",
      isUpcoming: false,
    }; });
    return items.length ? [{ key: "top_comics", title: "Popular Comics", items }] : [];
  }
  if (cat === "Series") return fetchTVMazeDiscoverShelves(false);
  if (cat === "K-Drama") return fetchTVMazeDiscoverShelves(true);
  if (cat === "Movie") return fetchMovieDiscoverShelves();
  if (cat === "Animated") return fetchAnimatedMoviesDiscoverShelves();
  return [];
}

function findExactDiscoverLibraryEntry(item) {
  const title = normalizeTitle(item?.title || "");
  if (!title) return null;
  return entries.find((entry) => {
    if (entry.category !== item.category) return false;
    if (item.externalId && entry.externalId && item.externalId === entry.externalId) return true;
    return getEntryAllNormalizedTitles(entry).includes(title);
  }) || null;
}

function isItemInLibrary(item) {
  return Boolean(findExactDiscoverLibraryEntry(item));
}

async function quickAddDiscoverItem(item, btnEl) {
  if (isItemInLibrary(item)) return;
  const planStatus = item.category === "Comic" ? "Plan to Read" : "Plan to Watch";
  const now = Date.now();
  const newEntry = {
    id: `entry_${now}_${Math.random().toString(36).slice(2, 7)}`,
    title: item.title,
    titleEnglish: item.titleEnglish || "",
    titleRomaji: item.titleRomaji || "",
    category: item.category,
    status: planStatus,
    season: 1,
    episode: item.category === "Movie" ? 0 : 1,
    totalEpisodes: item.totalEpisodes || null,
    apiTotalEpisodes: item.totalEpisodes || null,
    maxSeasons: null,
    timestamp: "",
    notes: "",
    poster: item.poster || "",
    externalId: item.externalId || "",
    lists: [],
    updatedAt: now,
    createdAt: now,
  };
  entries.unshift(newEntry);
  renderAll();
  const createdIds = await persistEntries();
  if (btnEl) {
    btnEl.textContent = "✓ Saved";
    btnEl.classList.add("saved");
    btnEl.disabled = true;
  }
  showUndoToast(`Added “${item.title}” to ${planStatus}`, async () => {
    entries = entries.filter((e) => e.id !== newEntry.id);
    if (typeof removeWatchHistoryEventsByIds === "function") removeWatchHistoryEventsByIds(createdIds);
    renderAll();
    await persistEntries({ silent: true });
    if (btnEl) {
      btnEl.textContent = "+ Plan";
      btnEl.classList.remove("saved");
      btnEl.disabled = false;
    }
  });
}

function renderDiscoverShelves(shelves) {
  const container = document.getElementById("discoverContent");
  if (!container) return;
  container.innerHTML = "";
  if (!shelves || !shelves.length) {
    container.innerHTML = '<div class="discover-loading">No recommendations available right now. Tap Refresh to try again.</div>';
    return;
  }
  shelves.forEach((shelf) => {
    const sec = document.createElement("div");
    sec.className = "discover-shelf";
    const head = document.createElement("div");
    head.className = "discover-shelf-head";
    head.innerHTML = `<h3>${shelf.title}</h3><span class="discover-shelf-count">${shelf.items.length} titles</span>`;
    sec.appendChild(head);

    const grid = document.createElement("div");
    grid.className = "discover-grid";
    shelf.items.forEach((item) => {
      const saved = isItemInLibrary(item);
      const card = document.createElement("article");
      card.className = "discover-card";
      card.dataset.discoverCategory = item.category || currentDiscoverCategory || "Anime";
      card.dataset.externalId = item.externalId || "";

      const wrap = document.createElement("div");
      wrap.className = "discover-poster-wrap";
      if (item.poster) {
        const img = document.createElement("img");
        img.src = secureUrl(item.poster);
        img.alt = item.title;
        img.loading = "lazy";
        img.referrerPolicy = "no-referrer";
        const posterCandidates = [...new Set([...(item.posterCandidates || []), item.poster].map((url) => secureUrl(url)).filter(Boolean))];
        let posterIndex = 0;
        let posterFallbackTried = false;
        img.onerror = async () => {
          posterIndex += 1;
          if (posterIndex < posterCandidates.length) {
            item.poster = posterCandidates[posterIndex];
            img.src = posterCandidates[posterIndex];
            return;
          }
          if (!posterFallbackTried && item.externalId) {
            posterFallbackTried = true;
            try {
              const fallback = await resolveDiscoverPosterFallback(item, new AbortController().signal);
              if (fallback && !posterCandidates.includes(fallback)) {
                posterCandidates.push(fallback);
                item.poster = fallback;
                img.src = fallback;
                return;
              }
            } catch {}
          }
          img.remove();
          const fb = document.createElement("div");
          fb.className = "grid-poster-fallback";
          fb.textContent = item.title;
          wrap.prepend(fb);
        };
        wrap.appendChild(img);
      } else {
        const fb = document.createElement("div");
        fb.className = "grid-poster-fallback";
        fb.textContent = item.title;
        wrap.appendChild(fb);
      }

      const tagText = item.score || item.year || (item.isUpcoming ? "TBA" : "");
      if (tagText) {
        const badge = document.createElement("span");
        badge.className = "discover-badge";
        badge.textContent = tagText;
        wrap.appendChild(badge);
      }

      const planBtn = document.createElement("button");
      planBtn.type = "button";
      planBtn.className = saved ? "discover-plan-btn saved" : "discover-plan-btn";
      planBtn.textContent = saved ? "✓ Saved" : "+ Plan";
      planBtn.disabled = saved;
      planBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        quickAddDiscoverItem(item, planBtn);
      });
      wrap.appendChild(planBtn);

      const titleEl = document.createElement("h4");
      titleEl.className = "discover-card-title";
      titleEl.textContent = item.title;

      const metaEl = document.createElement("p");
      metaEl.className = "discover-card-meta";
      const parts = [];
      if (item.year) parts.push(item.year);
      if (!item.isMovie && item.totalEpisodes) {
        parts.push(isReadingCategory(item.category) ? `${item.totalEpisodes} ch` : `${item.totalEpisodes} ep`);
      }
      if (!parts.length) {
        parts.push(item.isMovie ? "Movie" : item.isUpcoming ? "Upcoming" : "");
      }
      metaEl.textContent = parts.filter(Boolean).join(" • ");

      card.appendChild(wrap);
      card.appendChild(titleEl);
      card.appendChild(metaEl);

      card.addEventListener("click", () => {
        // Discover may show related franchise titles (spin-offs, specials, etc.).
        // Only exact identity/title matches open an existing Library entry.
        const exactMatch = findExactDiscoverLibraryEntry(item);
        if (exactMatch) {
          openDetailsSheet(exactMatch);
        } else {
          openAddSheetWithPrefill({
            title: item.title,
            category: item.category,
            poster: item.poster,
            externalId: item.externalId,
            totalEpisodes: item.totalEpisodes,
          });
        }
      });

      grid.appendChild(card);
    });
    sec.appendChild(grid);
    container.appendChild(sec);
  });
}

async function loadAndRenderDiscover(cat, force = false) {
  currentDiscoverCategory = cat;
  document.querySelectorAll("#discoverCategoryTabs [data-discover-cat]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.discoverCat === cat);
  });
  const container = document.getElementById("discoverContent");
  if (!force) {
    const cached = getDiscoverCache(cat);
    if (cached) {
      renderDiscoverShelves(cached);
      return;
    }
  }
  if (container) {
    container.innerHTML = `<div class="discover-loading">Loading ${cat} recommendations…</div>`;
  }
  try {
    const shelves = await fetchDiscoverForCategory(cat);
    setDiscoverCache(cat, shelves);
    renderDiscoverShelves(shelves);
  } catch (err) {
    if (container) {
      container.innerHTML = `<div class="discover-loading">Couldn't load ${cat} right now. Check your connection and tap Refresh.</div>`;
    }
  }
}

function setDiscoverActive(active) {
  discoverActive = active;
  document.body.classList.toggle("discover-active", active);
  const discView = document.getElementById("discoverView");
  if (discView) discView.classList.toggle("hidden", !active);

  document.getElementById("mobileDiscoverNavBtn")?.classList.toggle("active", active);
  document.getElementById("mobileLibraryNavBtn")?.classList.toggle("active", !active);
  const desktopDiscBtn = document.getElementById("desktopDiscoverNavBtn");
  if (desktopDiscBtn) {
    desktopDiscBtn.classList.toggle("active", active);
    if (active) desktopDiscBtn.setAttribute("aria-current", "page");
    else desktopDiscBtn.removeAttribute("aria-current");
  }

  if (active) {
    if (typeof upNextVisible !== "undefined") upNextVisible = false;
    if (typeof toggleUpNextBtn !== "undefined" && toggleUpNextBtn) {
      toggleUpNextBtn.setAttribute("aria-pressed", "false");
    }
    if (typeof renderUpNextQueue === "function") renderUpNextQueue();
    loadAndRenderDiscover(currentDiscoverCategory || appPrefs.defaultDiscoverCategory || "Anime");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

// Wire Discover buttons
document.getElementById("mobileDiscoverNavBtn")?.addEventListener("click", () => setDiscoverActive(true));
document.getElementById("desktopDiscoverNavBtn")?.addEventListener("click", () => setDiscoverActive(true));
document.getElementById("mobileLibraryNavBtn")?.addEventListener("click", () => setDiscoverActive(false));
document.getElementById("discoverBackToLibraryBtn")?.addEventListener("click", () => {
  setDiscoverActive(false);
  window.scrollTo({ top: 0, behavior: "smooth" });
});
document.getElementById("brandHomeBtn")?.addEventListener("click", () => {
  if (discoverActive) {
    setDiscoverActive(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
});
document.querySelectorAll("#discoverCategoryTabs [data-discover-cat]").forEach((btn) => {
  btn.addEventListener("click", () => loadAndRenderDiscover(btn.dataset.discoverCat));
});
document.getElementById("discoverRefreshBtn")?.addEventListener("click", async () => {
  const btn = document.getElementById("discoverRefreshBtn");
  btn?.classList.add("spinning");
  try {
    await loadAndRenderDiscover(currentDiscoverCategory, true);
  } finally {
    setTimeout(() => btn?.classList.remove("spinning"), 350);
  }
});

initSettingsHub();

/* ==========================================
   v3.2.7: REWATCH STEPPER, PICK FOR ME, STATS & AUTO-HIDE NAV
   ========================================== */
document.getElementById("stepRewatchPlusBtn")?.addEventListener("click", () => {
  const el = document.getElementById("rewatchInput");
  if (!el) return;
  el.value = String((parseInt(el.value, 10) || 0) + 1);
});

let pickForMeMode = "backlog";
let pickForMeCurrentItem = null;
const pickForMeTabState = {
  backlog: { item: null, recentIds: new Set() },
  inprogress: { item: null, recentIds: new Set() }
};

function closePickForMeModal() {
  const modal = document.getElementById("pickForMeModal");
  if (!modal || modal.classList.contains("hidden")) return;
  modal.classList.add("hidden");
  syncModalScrollState();
}

function getPickForMeScopeEntries() {
  const q = (searchFilterInput?.value || "").trim().toLowerCase();
  return entries.filter((item) => {
    if (libraryCategoryFilter !== "All" && item.category !== libraryCategoryFilter) return false;
    if (activeListFilter && !(item.lists || []).includes(activeListFilter)) return false;
    if (q && !entryMatchesTitleQuery(item, q)) return false;
    return true;
  });
}

function getPickForMeModeLabel(mode) {
  return mode === "backlog" ? "Backlog" : "In Progress";
}

function getPickForMeCandidates(mode) {
  const scoped = getPickForMeScopeEntries();
  const base = scoped.length ? scoped : entries;
  const isBacklog = (item) => {
    const st = normalizeStatusForCategory(item.status, item.category);
    return st === "Plan to Watch" || st === "Plan to Read";
  };
  const isInProgress = (item) => {
    const st = normalizeStatusForCategory(item.status, item.category);
    return st === "Watching" || st === "Reading" || st === "On Hold";
  };

  if (mode === "backlog") {
    return { list: base.filter(isBacklog), scopedUsed: scoped.length > 0 };
  }
  return { list: base.filter(isInProgress), scopedUsed: scoped.length > 0 };
}

function renderPickForMeSelection(item, poolSize, modeLabel) {
  pickForMeCurrentItem = item;
  const stage = document.getElementById("pickForMeStage");
  const posterEl = document.getElementById("pickForMePoster");
  const fallbackEl = document.getElementById("pickForMePosterFallback");
  const badgesEl = document.getElementById("pickForMeBadges");
  const titleEl = document.getElementById("pickForMeTitle");
  const metaEl = document.getElementById("pickForMeMeta");
  const hintEl = document.getElementById("pickForMePoolHint");
  const startBtn = document.getElementById("pickForMeStartBtn");

  const normStatus = normalizeStatusForCategory(item.status, item.category);
  const reading = isReadingCategory(item.category);
  const rawPoster = item.poster || item.image || item.cover || "";
  const posterUrl = rawPoster ? upgradePosterUrl(rawPoster) : "";

  if (posterEl && fallbackEl) {
    fallbackEl.textContent = String(item.title || "?").trim().slice(0, 18);
    if (posterUrl) {
      posterEl.onload = () => {
        posterEl.classList.remove("hidden");
        fallbackEl.classList.add("hidden");
      };
      posterEl.onerror = () => {
        posterEl.classList.add("hidden");
        fallbackEl.classList.remove("hidden");
      };
      posterEl.alt = item.title || "Poster";
      posterEl.src = posterUrl;
      posterEl.classList.remove("hidden");
      fallbackEl.classList.add("hidden");
    } else {
      posterEl.removeAttribute("src");
      posterEl.classList.add("hidden");
      fallbackEl.classList.remove("hidden");
    }
  }

  if (badgesEl) {
    badgesEl.innerHTML = "";
    const catChip = document.createElement("span");
    catChip.className = "pick-badge is-accent";
    catChip.textContent = item.category || "Media";
    badgesEl.appendChild(catChip);

    const statusChip = document.createElement("span");
    statusChip.className = "pick-badge";
    statusChip.textContent = normStatus;
    badgesEl.appendChild(statusChip);

    if (Number(item.rating) > 0) {
      const ratingChip = document.createElement("span");
      ratingChip.className = "pick-badge is-accent";
      ratingChip.textContent = `★ ${item.rating}`;
      badgesEl.appendChild(ratingChip);
    }
  }

  if (titleEl) titleEl.textContent = item.title || "Untitled";
  if (metaEl) metaEl.textContent = formatCardProgressText(item, normStatus);

  if (hintEl) {
    const scopeParts = [];
    if (libraryCategoryFilter !== "All") scopeParts.push(libraryCategoryFilter);
    if (activeListFilter) {
      const listObj = customLists.find((l) => l.id === activeListFilter);
      if (listObj?.name) scopeParts.push(listObj.name);
    }
    const scopeTxt = scopeParts.length ? `${scopeParts.join(" · ")} · ` : "";
    hintEl.textContent = `${scopeTxt}${poolSize} ${poolSize === 1 ? "option" : "options"} in ${modeLabel}`;
  }

  if (startBtn) {
    if (normStatus === "Watching" || normStatus === "Reading") {
      startBtn.textContent = reading ? "Continue Reading" : "Continue Watching";
    } else if (normStatus === "On Hold") {
      startBtn.textContent = reading ? "Resume Reading" : "Resume Watching";
    } else {
      startBtn.textContent = reading ? "Start Reading" : "Start Watching";
    }
  }

  if (stage) {
    stage.classList.remove("is-rolling");
    void stage.offsetWidth;
    stage.classList.add("is-rolling");
  }
}

function syncPickForMeModeTabs() {
  document.querySelectorAll("#pickForMeModeTabs .pick-mode-btn").forEach((b) => {
    const active = b.dataset.pickMode === pickForMeMode;
    b.classList.toggle("is-active", active);
    b.setAttribute("aria-selected", String(active));
  });
}

function rollPickForMe(preferredMode = pickForMeMode, allowFallback = true) {
  let mode = preferredMode === "inprogress" ? "inprogress" : "backlog";
  let { list } = getPickForMeCandidates(mode);
  let modeLabel = getPickForMeModeLabel(mode);

  if (!list.length && allowFallback) {
    const altMode = mode === "backlog" ? "inprogress" : "backlog";
    const alt = getPickForMeCandidates(altMode);
    if (alt.list.length) {
      mode = altMode;
      list = alt.list;
      modeLabel = getPickForMeModeLabel(mode);
    } else {
      const scoped = getPickForMeScopeEntries();
      list = scoped.length ? scoped : entries;
      modeLabel = "Library";
    }
  }

  if (!list.length) {
    showToast(`No ${getPickForMeModeLabel(mode)} titles in this view`);
    return false;
  }

  pickForMeMode = mode;
  syncPickForMeModeTabs();

  const tabState = pickForMeTabState[mode];
  let unseen = list.filter((it) => !tabState.recentIds.has(it.id));
  if (!unseen.length) {
    tabState.recentIds.clear();
    unseen = list.length > 1 && tabState.item
      ? list.filter((it) => it.id !== tabState.item.id)
      : list;
  }
  const pick = unseen[Math.floor(Math.random() * unseen.length)];
  tabState.recentIds.add(pick.id);
  tabState.item = pick;
  renderPickForMeSelection(pick, list.length, modeLabel);
  return true;
}

function switchPickForMeTab(nextMode) {
  const mode = nextMode === "inprogress" ? "inprogress" : "backlog";
  if (mode === pickForMeMode) return;
  const { list } = getPickForMeCandidates(mode);
  if (!list.length) {
    showToast(`No ${getPickForMeModeLabel(mode)} titles in this view`);
    return;
  }
  pickForMeMode = mode;
  syncPickForMeModeTabs();
  const tabState = pickForMeTabState[mode];
  if (tabState.item && list.some((it) => it.id === tabState.item.id)) {
    renderPickForMeSelection(tabState.item, list.length, getPickForMeModeLabel(mode));
    return;
  }
  rollPickForMe(mode, false);
}

function openPickForMeModal() {
  if (!entries.length) {
    showToast("Add a title to your library first");
    return;
  }
  const modal = document.getElementById("pickForMeModal");
  if (!modal) return;
  pickForMeTabState.backlog.item = null;
  pickForMeTabState.backlog.recentIds.clear();
  pickForMeTabState.inprogress.item = null;
  pickForMeTabState.inprogress.recentIds.clear();
  pickForMeCurrentItem = null;
  const ok = rollPickForMe("backlog", true);
  if (!ok) return;
  modal.classList.remove("hidden");
  syncModalScrollState();
}

document.getElementById("pickForMeBtn")?.addEventListener("click", openPickForMeModal);
document.getElementById("closePickForMeBtn")?.addEventListener("click", closePickForMeModal);
document.getElementById("pickForMeModal")?.addEventListener("click", (e) => {
  if (e.target.id === "pickForMeModal") closePickForMeModal();
});
document.addEventListener("keydown", (e) => {
  const modal = document.getElementById("pickForMeModal");
  if (e.key === "Escape" && modal && !modal.classList.contains("hidden")) {
    e.preventDefault();
    closePickForMeModal();
  }
});
document.querySelectorAll("#pickForMeModeTabs .pick-mode-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    switchPickForMeTab(btn.dataset.pickMode || "backlog");
  });
});
document.getElementById("pickForMeSpinBtn")?.addEventListener("click", () => {
  rollPickForMe(pickForMeMode, true);
});
document.getElementById("pickForMeDetailsBtn")?.addEventListener("click", () => {
  const item = pickForMeCurrentItem;
  closePickForMeModal();
  if (item) openDetailsSheet(item);
});
document.getElementById("pickForMeStartBtn")?.addEventListener("click", async () => {
  const item = pickForMeCurrentItem;
  if (!item) return;
  const normStatus = normalizeStatusForCategory(item.status, item.category);
  const reading = isReadingCategory(item.category);
  if (normStatus !== "Watching" && normStatus !== "Reading") {
    const verb = normStatus === "On Hold" ? "Resumed" : "Started";
    item.status = normalizeStatusForCategory("Watching", item.category);
    item.updatedAt = Date.now();
    renderAll();
    await persistEntries();
    showToast(`${verb} ${reading ? "reading" : "watching"}: ${item.title}`);
  }
  closePickForMeModal();
  openDetailsSheet(item);
});

let activeStatsRatingFilter = null;

function getRatingBucket(rating) {
  const num = Number(rating);
  if (!Number.isFinite(num) || num <= 0) return 0;
  if (num >= 10) return 10;
  return Math.min(10, Math.max(1, Math.floor(num)));
}

function openStatsModal() {
  const modal = document.getElementById("statsModal");
  const body = document.getElementById("statsModalBody");
  if (!modal || !body) return;

  const totalTitles = entries.length;
  const totalEpisodes = entries
    .filter((x) => x.category === "Anime" || x.category === "Series" || x.category === "K-Drama")
    .reduce((sum, x) => sum + (parseInt(x.episode, 10) || 0), 0);
  const totalChapters = entries
    .filter((x) => x.category === "Comic")
    .reduce((sum, x) => sum + (parseInt(x.episode, 10) || 0), 0);
  const totalRewatches = entries.reduce((sum, x) => sum + (parseInt(x.rewatches, 10) || 0), 0);
  const ratedEntries = entries.filter((x) => Number(x.rating) > 0);
  const avgRating = ratedEntries.length
    ? (ratedEntries.reduce((s, x) => s + Number(x.rating), 0) / ratedEntries.length).toFixed(1)
    : "—";

  const cats = ["Anime", "Series", "K-Drama", "Movie", "Comic"];
  const byCat = cats.map((cat) => [cat, entries.filter((x) => x.category === cat).length]);
  const maxCat = Math.max(1, ...byCat.map(([, c]) => c));

  const statusGroups = [
    ["Active", entries.filter((x) => { const st = normalizeStatusForCategory(x.status, x.category); return st === "Watching" || st === "Reading"; }).length],
    ["Planned", entries.filter((x) => { const st = normalizeStatusForCategory(x.status, x.category); return st === "Plan to Watch" || st === "Plan to Read"; }).length],
    ["Completed", entries.filter((x) => normalizeStatusForCategory(x.status, x.category) === "Completed").length],
    ["On Hold", entries.filter((x) => normalizeStatusForCategory(x.status, x.category) === "On Hold").length],
    ["Dropped", entries.filter((x) => normalizeStatusForCategory(x.status, x.category) === "Dropped").length]
  ];
  const maxStatus = Math.max(1, ...statusGroups.map(([, c]) => c));

  const buckets = Array(10).fill(0);
  ratedEntries.forEach((x) => {
    const b = getRatingBucket(x.rating);
    if (b >= 1 && b <= 10) buckets[b - 1]++;
  });
  const maxBucket = Math.max(1, ...buckets);

  if (activeStatsRatingFilter !== null && !buckets[activeStatsRatingFilter - 1]) {
    activeStatsRatingFilter = null;
  }

  const filteredRated = activeStatsRatingFilter
    ? ratedEntries.filter((x) => getRatingBucket(x.rating) === activeStatsRatingFilter)
    : ratedEntries;

  const ratedList = [...filteredRated]
    .sort((a, b) => Number(b.rating) - Number(a.rating) || (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, 12);

  const sectionHeading = activeStatsRatingFilter
    ? (activeStatsRatingFilter === 10 ? "Rated 10/10" : `Rated ${activeStatsRatingFilter}s`)
    : "Rated Titles";

  body.innerHTML = `
    <div class="stats-kpi-grid">
      <div class="stats-kpi"><strong>${totalTitles}</strong><span>Titles</span></div>
      <div class="stats-kpi"><strong>${totalEpisodes + totalChapters}</strong><span>Eps / Ch</span></div>
      <div class="stats-kpi"><strong>${avgRating}</strong><span>Avg Rating</span></div>
    </div>
    <div class="stats-kpi-grid">
      <div class="stats-kpi"><strong>${totalEpisodes}</strong><span>Episodes</span></div>
      <div class="stats-kpi"><strong>${totalChapters}</strong><span>Chapters</span></div>
      <div class="stats-kpi"><strong>${totalRewatches}</strong><span>Rewatches</span></div>
    </div>
    <div class="stats-list">
      <div class="stats-section-title">By Category</div>
      ${byCat.map(([cat, cnt]) => `
        <div class="stats-bar-row">
          <span>${cat}</span>
          <div class="stats-bar-track"><div class="stats-bar-fill" style="width:${Math.round((cnt / maxCat) * 100)}%"></div></div>
          <span>${cnt}</span>
        </div>`).join("")}
    </div>
    <div class="stats-list">
      <div class="stats-section-title">By Status</div>
      ${statusGroups.map(([st, cnt]) => `
        <div class="stats-bar-row">
          <span>${st}</span>
          <div class="stats-bar-track"><div class="stats-bar-fill status-fill" style="width:${Math.round((cnt / maxStatus) * 100)}%"></div></div>
          <span>${cnt}</span>
        </div>`).join("")}
    </div>
    ${ratedEntries.length ? `
      <div class="stats-section-card">
        <div class="stats-section-head-row">
          <div class="stats-section-title">Rating Distribution (1–10)</div>
          <span class="stats-section-hint">Tap bar to filter</span>
        </div>
        <div class="stats-hist" role="group" aria-label="Filter rated titles by score">
          ${buckets.map((cnt, i) => {
            const score = i + 1;
            const isSelected = activeStatsRatingFilter === score;
            const barPct = cnt ? Math.max(18, Math.round((cnt / maxBucket) * 100)) : 6;
            const bucketTitle = score === 10 ? "10/10" : `${score}.0–${score}.9`;
            return `
              <button
                type="button"
                class="stats-hist-col ${isSelected ? "is-selected" : ""} ${cnt === 0 ? "is-empty" : ""}"
                data-stats-rating="${score}"
                aria-pressed="${String(isSelected)}"
                title="${bucketTitle}: ${cnt} title(s)"
              >
                <span class="stats-hist-stack">
                  ${cnt ? `<span class="stats-hist-count">${cnt}</span>` : ""}
                  <span class="stats-hist-bar" style="height:${barPct}%"></span>
                </span>
                <span class="stats-hist-label">${score}</span>
              </button>`;
          }).join("")}
        </div>
      </div>` : ""}
    ${ratedEntries.length ? `
      <div class="stats-section-card">
        <div class="stats-section-head-row">
          <div class="stats-section-title">${sectionHeading}</div>
          ${activeStatsRatingFilter ? `<button type="button" id="statsClearRatingBtn" class="stats-filter-clear">Clear</button>` : `<span class="stats-section-hint">${ratedList.length} shown</span>`}
        </div>
        <div class="stats-top-strip" id="statsTopStrip"></div>
      </div>` : ""}
  `;

  body.querySelectorAll("[data-stats-rating]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const score = Number(btn.dataset.statsRating);
      activeStatsRatingFilter = activeStatsRatingFilter === score ? null : score;
      openStatsModal();
    });
  });

  body.querySelector("#statsClearRatingBtn")?.addEventListener("click", () => {
    activeStatsRatingFilter = null;
    openStatsModal();
  });

  const topStrip = body.querySelector("#statsTopStrip");
  if (topStrip) {
    if (!ratedList.length) {
      const empty = document.createElement("div");
      empty.className = "stats-empty-filter";
      empty.textContent = `No titles in the ${activeStatsRatingFilter}s range.`;
      topStrip.appendChild(empty);
    } else {
      ratedList.forEach((item) => {
        const card = document.createElement("div");
        card.className = "stats-top-card";
        const pWrap = document.createElement("div");
        pWrap.className = "stats-top-poster";
        if (item.poster) {
          const img = document.createElement("img");
          img.src = upgradePosterUrl(item.poster);
          img.alt = item.title;
          img.loading = "lazy";
          pWrap.appendChild(img);
        }
        const sc = document.createElement("span");
        sc.className = "stats-top-score";
        sc.textContent = `★ ${Number(item.rating)}`;
        pWrap.appendChild(sc);
        const t = document.createElement("div");
        t.className = "stats-top-title";
        t.textContent = item.title;
        const cat = document.createElement("div");
        const catSlug = String(item.category || "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
        cat.className = `stats-top-cat stats-top-cat-${catSlug}`;
        cat.textContent = item.category || "";
        card.append(cat, pWrap, t);
        card.addEventListener("click", () => {
          rememberModalReturn("statsModal", openStatsModal);
          closeStatsModal();
          openDetailsSheet(item);
        });
        topStrip.appendChild(card);
      });
    }
  }

  modal.classList.remove("hidden");
  syncModalScrollState();
}

// Stats / Tier list -> Details -> Close returns to the screen it was opened from
let pendingModalReturn = null;
function rememberModalReturn(modalId, reopen) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  const boxes = [modal, ...modal.querySelectorAll(".modal-card, .tier-list-body, .stats-body, .wh-body, .activity-hub-body")];
  const scrolls = boxes.map((el) => el.scrollTop);
  pendingModalReturn = () => {
    reopen();
    const fresh = [modal, ...modal.querySelectorAll(".modal-card, .tier-list-body, .stats-body, .wh-body, .activity-hub-body")];
    fresh.forEach((el, i) => { el.scrollTop = scrolls[i] || 0; });
  };
}

function closeStatsModal() {
  const modal = document.getElementById("statsModal");
  if (!modal) return;
  modal.classList.add("hidden");
  syncModalScrollState();
}

document.getElementById("openStatsBtn")?.addEventListener("click", () => {
  closeToolsMenu();
  openStatsModal();
});
document.getElementById("closeStatsBtn")?.addEventListener("click", closeStatsModal);
document.getElementById("doneStatsBtn")?.addEventListener("click", closeStatsModal);
document.getElementById("statsModal")?.addEventListener("click", (e) => {
  if (e.target.id === "statsModal") closeStatsModal();
});

// Auto-hide mobile bottom nav only on clear downward scroll; never eat first tap after scroll
let navScrollTimer = null;
let suppressNavScrollUntil = 0;
let lastNavScrollY = window.scrollY || window.pageYOffset || 0;
const origSyncModalScrollState = syncModalScrollState;
syncModalScrollState = function guardedSyncModalScrollState() {
  suppressNavScrollUntil = Date.now() + 320;
  lastNavScrollY = window.scrollY || window.pageYOffset || 0;
  document.body.classList.remove("nav-scrolling");
  clearTimeout(navScrollTimer);
  return origSyncModalScrollState();
};
window.MediaTrackerModalGuard = { sync: syncModalScrollState };

const mobileBottomNavEl = document.querySelector(".mobile-bottom-nav");
if (mobileBottomNavEl) {
  const wakeNav = () => {
    clearTimeout(navScrollTimer);
    document.body.classList.remove("nav-scrolling");
    suppressNavScrollUntil = Date.now() + 350;
  };
  mobileBottomNavEl.addEventListener("pointerdown", wakeNav, { passive: true });
  mobileBottomNavEl.addEventListener("touchstart", wakeNav, { passive: true });
}

window.addEventListener("scroll", () => {
  if (window.innerWidth >= 700) return;
  if (document.body.classList.contains("modal-open") || Date.now() < suppressNavScrollUntil) return;
  document.body.classList.add("nav-scrolling");
  clearTimeout(navScrollTimer);
  navScrollTimer = setTimeout(() => {
    document.body.classList.remove("nav-scrolling");
  }, 450);
}, { passive: true });

// Up Next Queue toggle & renderer
let upNextVisible = false;
const toggleUpNextBtn = document.getElementById("toggleUpNextBtn");
const upNextSection = document.getElementById("upNextSection");
const upNextList = document.getElementById("upNextList");
const upNextCount = document.getElementById("upNextCount");

function renderUpNextQueue() {
  if (!upNextSection || !upNextList) return;
  const discoverViewEl = document.getElementById("discoverView");
  if (!upNextVisible || (discoverViewEl && !discoverViewEl.classList.contains("hidden"))) {
    upNextSection.classList.add("hidden");
    return;
  }
  const active = entries.filter((x) => {
    const st = normalizeStatusForCategory(x.status, x.category);
    return st === "Watching" || st === "Reading";
  });
  upNextSection.classList.remove("hidden");
  if (upNextCount) upNextCount.textContent = `${active.length} queued`;
  upNextList.innerHTML = "";
  if (!active.length) {
    upNextList.innerHTML = '<div class="discover-loading">No titles currently in Watching or Reading.</div>';
    return;
  }
  active.forEach((item) => {
    const card = document.createElement("div");
    card.className = "up-next-poster-card";

    const mediaWrap = document.createElement("div");
    mediaWrap.className = "up-next-poster-wrap";

    const imgUrl = item.poster || item.cover || item.image || "";
    if (imgUrl) {
      const img = document.createElement("img");
      img.className = "up-next-poster-img";
      img.src = imgUrl;
      img.alt = item.title || "";
      img.loading = "lazy";
      mediaWrap.appendChild(img);
    } else {
      const ph = document.createElement("div");
      ph.className = "up-next-poster-ph";
      ph.textContent = (item.title || "?").slice(0, 1).toUpperCase();
      mediaWrap.appendChild(ph);
    }

    const plusBtn = document.createElement("button");
    plusBtn.type = "button";
    plusBtn.className = "up-next-plus-btn";
    plusBtn.setAttribute("aria-label", `Increment ${item.title}`);
    plusBtn.textContent = "+1";
    plusBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      quickIncrementCard(item.id);
      renderUpNextQueue();
    });
    mediaWrap.appendChild(plusBtn);

    const unit = item.category === "Comic" ? "Ch" : "Ep";
    const epBadge = document.createElement("span");
    epBadge.className = "up-next-ep-badge";
    epBadge.textContent = `${unit} ${item.episode || 1}${item.totalEpisodes ? ` / ${item.totalEpisodes}` : ""}`;
    mediaWrap.appendChild(epBadge);

    const titleEl = document.createElement("div");
    titleEl.className = "up-next-poster-title";
    titleEl.textContent = item.title || "";

    card.addEventListener("click", () => openDetailsSheet(item));
    card.append(mediaWrap, titleEl);
    upNextList.appendChild(card);
  });
}

toggleUpNextBtn?.addEventListener("click", () => {
  upNextVisible = !upNextVisible;
  toggleUpNextBtn.setAttribute("aria-pressed", String(upNextVisible));
  renderUpNextQueue();
});

/* ==========================================
   v3.2.8: SCROLL-TO-TOP CHIP
   ========================================== */
const scrollTopBtn = document.getElementById("scrollTopBtn");
function syncScrollTopChip() {
  if (!scrollTopBtn) return;
  const shouldShow = (window.scrollY || window.pageYOffset || 0) > 360;
  scrollTopBtn.classList.toggle("hidden", !shouldShow);
}
window.addEventListener("scroll", syncScrollTopChip, { passive: true });
scrollTopBtn?.addEventListener("click", () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
});

/* ==========================================
   v3.3.0: TIER LIST & AIRING CALENDAR
   ========================================== */
let activeTierCategory = "All";

function renderTierList() {
  const body = document.getElementById("tierListBody");
  if (!body) return;
  document.querySelectorAll("#tierCatTabs [data-tier-cat]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tierCat === activeTierCategory);
  });

  const rated = entries.filter((x) => {
    if (!(Number(x.rating) > 0)) return false;
    if (activeTierCategory !== "All" && x.category !== activeTierCategory) return false;
    return true;
  });

  const tiers = [
    { key: "s", label: "S", title: "9.5–10", match: (r) => r >= 9.5 },
    { key: "a", label: "A", title: "8.5–9", match: (r) => r >= 8.5 && r < 9.5 },
    { key: "b", label: "B", title: "7–8", match: (r) => r >= 7 && r < 8.5 },
    { key: "c", label: "C", title: "5–6.5", match: (r) => r >= 5 && r < 7 },
    { key: "d", label: "D", title: "< 5", match: (r) => r < 5 }
  ];

  body.innerHTML = "";
  if (!rated.length) {
    body.innerHTML = '<div class="discover-loading">No rated titles in this category yet. Open any entry and add a 1–10 rating to build your tier list.</div>';
    return;
  }

  tiers.forEach((tier) => {
    const items = rated
      .filter((x) => tier.match(Number(x.rating)))
      .sort((a, b) => Number(b.rating) - Number(a.rating));
    const row = document.createElement("div");
    row.className = "tier-row";
    const lbl = document.createElement("div");
    lbl.className = `tier-label tier-${tier.key}`;
    lbl.title = `Rating ${tier.title}`;
    lbl.textContent = tier.label;

    const wrap = document.createElement("div");
    wrap.className = "tier-items";
    if (!items.length) {
      const hint = document.createElement("span");
      hint.className = "tier-empty-hint";
      hint.textContent = tier.title;
      wrap.appendChild(hint);
    } else {
      items.forEach((item) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tier-poster-btn";
        btn.title = `${item.title} (${Number(item.rating)}/10)`;
        if (item.poster) {
          const img = document.createElement("img");
          img.src = upgradePosterUrl(item.poster);
          img.alt = item.title;
          img.loading = "lazy";
          btn.appendChild(img);
        } else {
          btn.textContent = item.title.slice(0, 6);
        }
        btn.addEventListener("click", () => {
          rememberModalReturn("tierListModal", openTierListModal);
          closeTierListModal();
          openDetailsSheet(item);
        });
        wrap.appendChild(btn);
      });
    }
    row.append(lbl, wrap);
    body.appendChild(row);
  });
}

function openTierListModal() {
  const modal = document.getElementById("tierListModal");
  if (!modal) return;
  renderTierList();
  modal.classList.remove("hidden");
  syncModalScrollState();
}

function closeTierListModal() {
  const modal = document.getElementById("tierListModal");
  if (!modal) return;
  modal.classList.add("hidden");
  syncModalScrollState();
}

document.getElementById("openTierListBtn")?.addEventListener("click", () => {
  closeToolsMenu();
  openTierListModal();
});
document.getElementById("closeTierListBtn")?.addEventListener("click", closeTierListModal);
document.getElementById("doneTierListBtn")?.addEventListener("click", closeTierListModal);
document.getElementById("tierListModal")?.addEventListener("click", (e) => {
  if (e.target.id === "tierListModal") closeTierListModal();
});
document.querySelectorAll("#tierCatTabs [data-tier-cat]").forEach((btn) => {
  btn.addEventListener("click", () => {
    activeTierCategory = btn.dataset.tierCat;
    renderTierList();
  });
});

// Airing Calendar (on-demand only + 15 min session cache)
const CALENDAR_CACHE_KEY = "media_tracker_calendar_cache_v0973";
const CALENDAR_TTL_MS = 15 * 60 * 1000;
// Keep the "No confirmed date" section expanded while progressive results rerender.
let calendarUnscheduledExpanded = false;
let calendarFinishedExpanded = false;
let calendarReleasedExpanded = false;
let calendarFetchInProgress = false;

function formatAirCountdown(airMs) {
  const diff = airMs - Date.now();
  if (diff <= 0) return "Airing / Out";
  const hrs = Math.round(diff / 3600000);
  if (hrs < 24) return `In ${Math.max(1, hrs)}h`;
  const days = Math.round(diff / 86400000);
  return days === 1 ? "Tomorrow" : `In ${days}d`;
}

function mapFriendlyAirStatus(rawStatus) {
  const s = String(rawStatus || "").toUpperCase().trim();
  if (!s) return "";
  if (s.includes("FINISHED") || s === "ENDED" || s === "COMPLETED") return "Finished";
  if (s.includes("HIATUS") || s.includes("PAUSE")) return "Paused";
  if (s.includes("NOT_YET_RELEASED") || s.includes("UPCOMING") || s.includes("DEVELOPMENT")) return "Upcoming";
  if (s.includes("CANCEL")) return "Cancelled";
  return "";
}

function fetchWithTimeout(url, options = {}, timeoutMs = 6000) {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : 0;
  const merged = controller ? { ...options, signal: controller.signal } : options;
  return fetch(url, merged).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

function normalizeCalendarTitle(title) {
  return String(title || "")
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\s*[:\-–]\s*(season|part|cour)\s*\d+.*$/i, "")
    .replace(/\s+(season|part|cour)\s*\d+.*$/i, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function estimateNextBroadcastMs(dayName, timeText) {
  const days = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
  const normalizedDay = String(dayName || "").toLowerCase().replace(/s$/, "");
  const day = days[normalizedDay];
  const match = String(timeText || "").match(/^(\d{1,2}):(\d{2})/);
  if (day === undefined || !match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  // Jikan broadcast times are normally Japan Standard Time (UTC+9).
  const now = new Date();
  const jstNow = new Date(now.getTime() + 9 * 3600000);
  const jstTarget = new Date(Date.UTC(jstNow.getUTCFullYear(), jstNow.getUTCMonth(), jstNow.getUTCDate(), hour, minute));
  let delta = (day - jstNow.getUTCDay() + 7) % 7;
  jstTarget.setUTCDate(jstTarget.getUTCDate() + delta);
  if (jstTarget.getTime() <= jstNow.getTime()) jstTarget.setUTCDate(jstTarget.getUTCDate() + 7);
  return jstTarget.getTime() - 9 * 3600000;
}

const TENRAI_API_BASE = "https://api.tenrai.org/v1";

function getAnimeExternalIds(item) {
  const ext = String(item?.externalId || "");
  let anilistId = Number(item?.anilistId) || null;
  let malId = Number(item?.malId || item?.idMal) || null;
  if (!anilistId && (ext.startsWith("anilist:") || ext.startsWith("anilist_"))) {
    const n = Number(ext.replace(/^anilist[:_]/, ""));
    if (Number.isFinite(n) && n > 0) anilistId = n;
  }
  if (!malId && ext.startsWith("mal_") && !ext.startsWith("mal_manga_")) {
    const n = Number(ext.replace("mal_", ""));
    if (Number.isFinite(n) && n > 0) malId = n;
  }
  return { anilistId, malId };
}

function parseAniListScheduleMedia(media) {
  if (!media) return null;
  const rawStatus = String(media.status || "").toUpperCase();
  const friendlyStatus = mapFriendlyAirStatus(rawStatus);
  const ep = media.nextAiringEpisode;
  const isAiring = rawStatus === "RELEASING";
  const latestAiredEp =
    isAiring && ep?.episode && Number(ep.episode) > 1
      ? Number(ep.episode) - 1
      : null;

  if (ep?.airingAt) {
    return {
      airMs: ep.airingAt * 1000,
      label: ep.episode ? `Ep ${ep.episode}` : "Next ep",
      statusLabel: friendlyStatus,
      dateConfidence: "Confirmed",
      dateSource: "AniList",
      idMal: media.idMal || null,
      rawStatus,
      isAiring,
      latestAiredEp
    };
  }
  const sd = media.startDate;
  if (sd?.year && sd?.month && sd?.day) {
    const startMs = Date.UTC(sd.year, sd.month - 1, sd.day);
    if (Number.isFinite(startMs) && startMs > Date.now()) {
      return {
        airMs: startMs,
        label: "Premiere",
        statusLabel: friendlyStatus || "Upcoming",
        dateConfidence: "Confirmed",
        dateSource: "AniList startDate",
        idMal: media.idMal || null,
        rawStatus,
        isAiring,
        latestAiredEp
      };
    }
  }
  return {
    airMs: null,
    label: "",
    statusLabel: friendlyStatus,
    dateConfidence: "",
    dateSource: "",
    idMal: media.idMal || null,
    rawStatus,
    isAiring,
    latestAiredEp
  };
}

async function fetchAniListBatchSchedules(animeItems) {
  const byAniListId = new Map();
  const byMalId = new Map();
  const aniIds = [];
  const malIds = [];

  for (const item of (animeItems || [])) {
    const { anilistId, malId } = getAnimeExternalIds(item);
    if (anilistId) aniIds.push(anilistId);
    else if (malId) malIds.push(malId);
  }

  const runChunk = async (ids, fieldName) => {
    const unique = [...new Set(ids)].filter((n) => Number.isFinite(n) && n > 0);
    for (let i = 0; i < unique.length; i += 50) {
      const chunk = unique.slice(i, i + 50);
      const query = `query ($ids: [Int], $perPage: Int) {
        Page(page: 1, perPage: $perPage) {
          media(${fieldName}: $ids, type: ANIME) {
            id
            idMal
            status
            episodes
            startDate { year month day }
            nextAiringEpisode { airingAt episode }
          }
        }
      }`;
      try {
        const res = await fetchWithTimeout("https://graphql.anilist.co", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ query, variables: { ids: chunk, perPage: chunk.length } })
        }, 5000);
        if (!res.ok) continue;
        const json = await res.json();
        const list = json?.data?.Page?.media || [];
        for (const m of list) {
          const parsed = parseAniListScheduleMedia(m);
          if (!parsed) continue;
          if (m.id) byAniListId.set(Number(m.id), parsed);
          if (m.idMal) byMalId.set(Number(m.idMal), parsed);
        }
      } catch {}
    }
  };

  await runChunk(aniIds, "id_in");
  await runChunk(malIds, "idMal_in");
  return { byAniListId, byMalId };
}

async function fetchAnimeJikanFallback(item, malIdOverride = null) {
  const { malId: itemMalId } = getAnimeExternalIds(item);
  const malId = malIdOverride || itemMalId;
  try {
    let data = null;
    if (malId) {
      const r = await fetchWithTimeout(`${TENRAI_API_BASE}/anime/${encodeURIComponent(malId)}/full`, {}, 4500);
      if (r.ok) data = (await r.json())?.data || null;
    } else {
      const exactTitle = String(item.title || "").trim();
      const strippedTitle = normalizeCalendarTitle(exactTitle);
      const queries = exactTitle && strippedTitle && strippedTitle !== exactTitle
        ? [exactTitle, strippedTitle]
        : [exactTitle || strippedTitle];
      const normExact = normalizeTitle(exactTitle);
      for (const q of queries) {
        if (!q) continue;
        const r = await fetchWithTimeout(`${TENRAI_API_BASE}/anime?q=${encodeURIComponent(q)}&limit=5&sfw=true`, {}, 4500);
        if (!r.ok) continue;
        const list = (await r.json())?.data || [];
        if (!list.length) continue;
        data =
          list.find((x) => normalizeTitle(x.title || "") === normExact || normalizeTitle(x.title_english || "") === normExact) ||
          list.find((x) => x.airing) ||
          list[0] ||
          null;
        if (data) break;
      }
    }
    if (!data) return null;
    const friendlyStatus = mapFriendlyAirStatus(data.status || (data.airing ? "RELEASING" : ""));
    if (data.airing && data.broadcast?.day && data.broadcast?.time) {
      const airMs = estimateNextBroadcastMs(data.broadcast.day, data.broadcast.time);
      if (airMs) {
        return {
          airMs,
          label: "Next episode (estimated)",
          statusLabel: friendlyStatus || "Airing",
          dateConfidence: "Estimated",
          dateSource: "Tenrai broadcast schedule"
        };
      }
      return { airMs: null, label: "", statusLabel: friendlyStatus || "Airing" };
    }
    if (data.aired?.from) {
      const fromMs = Date.parse(data.aired.from);
      if (Number.isFinite(fromMs) && fromMs > Date.now()) {
        return {
          airMs: fromMs,
          label: "Premiere",
          statusLabel: friendlyStatus || "Upcoming",
          dateConfidence: "Confirmed",
          dateSource: "Tenrai premiere"
        };
      }
    }
    return friendlyStatus ? { airMs: null, label: "", statusLabel: friendlyStatus } : null;
  } catch {
    return null;
  }
}

async function fetchAnimeNextAiring(item, attempt = 0, batchCache = null) {
  const { anilistId, malId } = getAnimeExternalIds(item);
  let parsed = null;

  if (batchCache) {
    if (anilistId && batchCache.byAniListId?.has(anilistId)) {
      parsed = batchCache.byAniListId.get(anilistId);
    } else if (malId && batchCache.byMalId?.has(malId)) {
      parsed = batchCache.byMalId.get(malId);
    }
  }

  if (!parsed) {
    let idVar = "";
    let args = "search: $search, type: ANIME, isAdult: false";
    const vars = { search: item.title };
    if (anilistId) {
      idVar = ", $id: Int";
      args = "id: $id, type: ANIME";
      vars.id = anilistId;
    } else if (malId) {
      idVar = ", $idMal: Int";
      args = "idMal: $idMal, type: ANIME";
      vars.idMal = malId;
    }
    const query = `query ($search: String${idVar}) {
      Media(${args}) {
        idMal
        status
        episodes
        startDate { year month day }
        nextAiringEpisode { airingAt episode }
      }
    }`;
    try {
      const resp = await fetchWithTimeout("https://graphql.anilist.co", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query, variables: vars })
      }, 3500);
      if (resp.status === 429) {
        if (attempt < 1) {
          await new Promise((r) => setTimeout(r, 900));
          return fetchAnimeNextAiring(item, attempt + 1, null);
        }
        return fetchAnimeJikanFallback(item);
      }
      if (!resp.ok) return fetchAnimeJikanFallback(item);
      const json = await resp.json();
      const media = json?.data?.Media;
      if (!media) return fetchAnimeJikanFallback(item);
      parsed = parseAniListScheduleMedia(media);
    } catch {
      return fetchAnimeJikanFallback(item);
    }
  }

  if (!parsed) return fetchAnimeJikanFallback(item);
  if (parsed.airMs) {
    return {
      airMs: parsed.airMs,
      label: parsed.label,
      statusLabel: parsed.statusLabel,
      dateConfidence: parsed.dateConfidence,
      dateSource: parsed.dateSource,
      isAiring: Boolean(parsed.isAiring),
      latestAiredEp: parsed.latestAiredEp ?? null
    };
  }

  // If AniList has no exact nextAiringEpisode/startDate yet and the show isn't finished/cancelled,
  // try Tenrai's broadcast slot or premiere date as a live fallback.
  const isTerminal = parsed.rawStatus === "FINISHED" || parsed.rawStatus === "CANCELLED";
  if (!isTerminal) {
    const tenrai = await fetchAnimeJikanFallback(item, parsed.idMal || malId || null);
    if (tenrai?.airMs) return tenrai;
    if (tenrai?.statusLabel && !parsed.statusLabel) return tenrai;
  }

  return parsed.statusLabel || parsed.latestAiredEp
    ? { airMs: null, label: "", statusLabel: parsed.statusLabel || "", isAiring: Boolean(parsed.isAiring), latestAiredEp: parsed.latestAiredEp ?? null }
    : null;
}

async function fetchEpisodesForItem(item) {
  if (!item) return [];
  if (item.category === "Anime") {
    const { malId } = getAnimeExternalIds(item);
    if (!malId) return [];
    const r = await fetchWithTimeout(`${TENRAI_API_BASE}/anime/${encodeURIComponent(malId)}/episodes`, {}, 5000);
    if (!r.ok) return [];
    const json = await r.json();
    return (json?.data || []).map((ep) => ({
      number: ep.mal_id,
      title: ep.title || ep.title_romanji || `Episode ${ep.mal_id}`,
      aired: ep.aired ? String(ep.aired).slice(0, 10) : "",
      filler: Boolean(ep.filler),
      recap: Boolean(ep.recap)
    }));
  }
  if (item.category === "Series" || item.category === "K-Drama") {
    const ext = String(item.externalId || "");
    const tvId = ext.startsWith("tvmaze_") ? ext.replace("tvmaze_", "") : "";
    const url = tvId
      ? `https://api.tvmaze.com/shows/${encodeURIComponent(tvId)}/episodes`
      : `https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(item.title)}&embed=episodes`;
    const r = await fetchWithTimeout(url, {}, 5000);
    if (!r.ok) return [];
    const json = await r.json();
    const eps = tvId ? json : json?._embedded?.episodes || [];
    return (Array.isArray(eps) ? eps : []).map((ep) => ({
      number: ep.number,
      season: ep.season,
      title: ep.name || `Episode ${ep.number}`,
      aired: ep.airdate || "",
      filler: false,
      recap: false
    }));
  }
  return [];
}

async function fetchTVMazeNextAiring(item, attempt = 0) {
  const ext = String(item.externalId || "");
  try {
    let show = null;
    if (ext.startsWith("tvmaze_")) {
      const tvId = ext.replace("tvmaze_", "");
      const res = await fetchWithTimeout(`https://api.tvmaze.com/shows/${encodeURIComponent(tvId)}?embed[]=nextepisode&embed[]=previousepisode`, {}, 4500);
      if (res.status === 429 && attempt < 1) {
        await new Promise((r) => setTimeout(r, 900));
        return fetchTVMazeNextAiring(item, attempt + 1);
      }
      if (res.ok) show = await res.json();
    } else {
      const clean = normalizeCalendarTitle(item.title);
      const q = clean || item.title;
      const res = await fetchWithTimeout(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`, {}, 4500);
      if (res.status === 429 && attempt < 1) {
        await new Promise((r) => setTimeout(r, 900));
        return fetchTVMazeNextAiring(item, attempt + 1);
      }
      if (res.ok) {
        const hits = await res.json();
        const wanted = normalizeTitle(item.title);
        const ranked = (Array.isArray(hits) ? hits : []).map((hit) => {
          const candidate = hit?.show;
          const names = [candidate?.name, ...(candidate?.aliases || [])].filter(Boolean).map(normalizeTitle);
          const exact = names.includes(wanted);
          const score = exact ? 100 : Math.max(0, Number(hit.score) || 0) * 50;
          return { candidate, score };
        }).filter((x) => x.candidate).sort((a, b) => b.score - a.score);
        const bestHit = ranked[0];
        const best = bestHit && (bestHit.score >= 22 || bestHit.score === 100) ? bestHit.candidate : null;
        if (best) {
          const detail = await fetchWithTimeout(`https://api.tvmaze.com/shows/${encodeURIComponent(best.id)}?embed[]=nextepisode&embed[]=previousepisode`, {}, 4500);
          if (detail.ok) show = await detail.json();
        }
      }
    }
    if (!show) return null;
    const friendlyStatus = mapFriendlyAirStatus(show?.status);
    const isAiring = String(show?.status || "").toLowerCase() === "running";
    const nextEp = show?._embedded?.nextepisode;
    const prevEp = show?._embedded?.previousepisode;
    const prevSeason = isAiring && Number(prevEp?.season) > 0 ? Number(prevEp.season) : null;
    const prevEpisode = isAiring && Number(prevEp?.number) > 0 ? Number(prevEp.number) : null;
    if (nextEp?.airstamp) {
      const airMs = Date.parse(nextEp.airstamp);
      if (Number.isFinite(airMs)) {
        return {
          airMs,
          label: nextEp.season && nextEp.number ? `S${nextEp.season} E${nextEp.number}` : "Next ep",
          statusLabel: friendlyStatus,
          dateConfidence: "Confirmed",
          dateSource: "TVmaze",
          isAiring,
          prevSeason,
          prevEpisode
        };
      }
    }
    return friendlyStatus || prevEpisode
      ? { airMs: null, label: "", statusLabel: friendlyStatus || "", isAiring, prevSeason, prevEpisode }
      : null;
  } catch {
    return null;
  }
}

let activeCalendarFilter = "all";
let lastCalendarResults = [];
let lastCalendarUpdatedTs = 0;

function isCalendarItemUnlinked(item) {
  if (!item) return false;
  const srcId = String(item.sourceId || item.id || "");
  const extId = String(item.externalId || "").toLowerCase();
  if (item.category === "Anime") {
    const hasAni = Boolean(item.anilistId || item.malId || /^(anilist|mal|jikan|kitsu)[_:]/.test(extId) || srcId.startsWith("anilist_") || srcId.startsWith("mal_") || srcId.startsWith("jikan_"));
    return !hasAni;
  }
  if (item.category === "Series" || item.category === "K-Drama") {
    const hasTv = Boolean(item.tvmazeId || /^tvmaze_/.test(extId) || srcId.startsWith("tvmaze_"));
    return !hasTv;
  }
  return false;
}

function renderCalendarFilters() {
  const el = document.getElementById("calendarFilters");
  if (!el) return;
  if (!el.dataset.bound) {
    const chips = [
      ["all", "All"],
      ["watching", "Watching"],
      ["dated", "Confirmed dates"],
      ["unlinked", "No ID"]
    ];
    el.innerHTML = chips.map(([key, label]) =>
      `<button type="button" class="wh-chip" data-cal-filter="${key}">${label}</button>`
    ).join("");
    el.addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-cal-filter]");
      if (!btn) return;
      const next = btn.dataset.calFilter || "all";
      if (next === activeCalendarFilter) return;
      activeCalendarFilter = next;
      el.querySelectorAll("[data-cal-filter]").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.calFilter === activeCalendarFilter);
      });
      requestAnimationFrame(() => {
        renderCalendarResults(lastCalendarResults, lastCalendarUpdatedTs);
      });
    });
    el.dataset.bound = "1";
  }
  el.querySelectorAll("[data-cal-filter]").forEach((b) => {
    b.classList.toggle("is-active", b.dataset.calFilter === activeCalendarFilter);
  });
}

function renderCalendarResults(results, updatedTs) {
  lastCalendarResults = Array.isArray(results) ? results : [];
  lastCalendarUpdatedTs = updatedTs || Date.now();
  renderCalendarFilters();
  const body = document.getElementById("calendarBody");
  const label = document.getElementById("calendarUpdatedLabel");
  if (!body) return;
  if (label && updatedTs) {
    label.textContent = `Updated ${new Date(updatedTs).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  }

  const now = Date.now();
  const todayKey = new Date().toLocaleDateString("en-CA");
  const dated = new Map();
  const unscheduled = [];
  const filtered = lastCalendarResults.filter((r) => {
    const entry = entries.find((e) => e.id === r.id);
    if (activeCalendarFilter === "watching") {
      return entry && (entry.status === "Watching" || entry.status === "Reading");
    }
    if (activeCalendarFilter === "dated") {
      return Boolean(r.airMs && Number.isFinite(Number(r.airMs)));
    }
    if (activeCalendarFilter === "unlinked") {
      const fin = String(r.statusLabel || "").toLowerCase() === "finished" || (entry && (entry.status === "Completed" || entry.status === "Dropped"));
      return !fin && isCalendarItemUnlinked(entry || r);
    }
    return true;
  });
  filtered.forEach((r) => {
    if (!r.airMs || !Number.isFinite(Number(r.airMs))) {
      unscheduled.push(r);
      return;
    }
    const key = new Date(r.airMs).toLocaleDateString("en-CA");
    if (!dated.has(key)) dated.set(key, []);
    dated.get(key).push(r);
  });

  body.innerHTML = "";
  const dateKeys = [...dated.keys()].sort();
  let hasUpcomingSections = false;

  dateKeys.forEach((key) => {
    const items = dated.get(key).sort((a, b) => a.airMs - b.airMs);
    const date = new Date(`${key}T12:00:00`);
    const dayDiff = Math.round((Date.parse(`${key}T00:00:00`) - Date.parse(`${todayKey}T00:00:00`)) / 86400000);
    const heading = dayDiff === 0 ? "Today" : dayDiff === 1 ? "Tomorrow" : date.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
    const sec = document.createElement("section");
    sec.className = "calendar-group";
    const head = document.createElement("div");
    head.className = "calendar-group-head";
    const title = document.createElement("span");
    title.textContent = `${heading} · ${items.length}`;
    head.appendChild(title);
    sec.appendChild(head);
    items.forEach((r) => sec.appendChild(createCalendarRow(r)));
    body.appendChild(sec);
    hasUpcomingSections = true;
  });

  const releasedItems = [];
  const pendingUndated = [];
  const finishedItems = [];
  unscheduled.forEach((r) => {
    const entryRef = entries.find((e) => e.id === r.id);
    const statusLower = String(r.statusLabel || "").toLowerCase();
    const isFin = statusLower === "finished" || (entryRef && (entryRef.status === "Completed" || entryRef.status === "Dropped"));
    const isRel = !isFin && statusLower === "released";
    if (isFin) finishedItems.push(r);
    else if (isRel) releasedItems.push(r);
    else pendingUndated.push(r);
  });

  if (releasedItems.length) {
    const sec = document.createElement("section");
    sec.className = "calendar-group calendar-group-released";
    const head = document.createElement("div");
    head.className = "calendar-group-head";
    const title = document.createElement("span");
    title.textContent = `Released · ${releasedItems.length}`;
    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "btn btn-secondary btn-sm calendar-toggle-btn";
    toggleBtn.textContent = calendarReleasedExpanded ? "Hide" : "Show";
    const rowsWrap = document.createElement("div");
    rowsWrap.className = calendarReleasedExpanded ? "calendar-group-rows" : "calendar-group-rows hidden";
    toggleBtn.addEventListener("click", () => {
      calendarReleasedExpanded = !calendarReleasedExpanded;
      rowsWrap.classList.toggle("hidden", !calendarReleasedExpanded);
      toggleBtn.textContent = calendarReleasedExpanded ? "Hide" : "Show";
    });
    head.append(title, toggleBtn);
    releasedItems.forEach((r) => rowsWrap.appendChild(createCalendarRow(r)));
    sec.append(head, rowsWrap);
    body.appendChild(sec);
    hasUpcomingSections = true;
  }

  if (pendingUndated.length) {
    const sec = document.createElement("section");
    sec.className = "calendar-group";
    const head = document.createElement("div");
    head.className = "calendar-group-head";
    const title = document.createElement("span");
    title.textContent = `No confirmed date · ${pendingUndated.length}`;
    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "btn btn-secondary btn-sm calendar-toggle-btn";
    toggleBtn.textContent = calendarUnscheduledExpanded ? "Hide" : "Show";
    const rowsWrap = document.createElement("div");
    rowsWrap.className = calendarUnscheduledExpanded ? "calendar-group-rows" : "calendar-group-rows hidden";
    toggleBtn.addEventListener("click", () => {
      calendarUnscheduledExpanded = !calendarUnscheduledExpanded;
      rowsWrap.classList.toggle("hidden", !calendarUnscheduledExpanded);
      toggleBtn.textContent = calendarUnscheduledExpanded ? "Hide" : "Show";
    });
    head.append(title, toggleBtn);
    pendingUndated.forEach((r) => rowsWrap.appendChild(createCalendarRow(r)));
    sec.append(head, rowsWrap);
    body.appendChild(sec);
    hasUpcomingSections = true;
  }

  if (finishedItems.length) {
    if (!hasUpcomingSections) {
      const note = document.createElement("div");
      note.className = "calendar-empty-note";
      note.textContent = "No upcoming episodes scheduled.";
      body.appendChild(note);
    }
    const sec = document.createElement("section");
    sec.className = "calendar-group calendar-group-finished";
    const head = document.createElement("div");
    head.className = "calendar-group-head";
    const title = document.createElement("span");
    title.textContent = `Finished · ${finishedItems.length}`;
    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "btn btn-secondary btn-sm calendar-toggle-btn";
    toggleBtn.textContent = calendarFinishedExpanded ? "Hide" : "Show";
    const rowsWrap = document.createElement("div");
    rowsWrap.className = calendarFinishedExpanded ? "calendar-group-rows" : "calendar-group-rows hidden";
    toggleBtn.addEventListener("click", () => {
      calendarFinishedExpanded = !calendarFinishedExpanded;
      rowsWrap.classList.toggle("hidden", !calendarFinishedExpanded);
      toggleBtn.textContent = calendarFinishedExpanded ? "Hide" : "Show";
    });
    head.append(title, toggleBtn);
    finishedItems.forEach((r) => rowsWrap.appendChild(createCalendarRow(r)));
    sec.append(head, rowsWrap);
    body.appendChild(sec);
  }

  if (!results.length) {
    body.innerHTML = '<div class="discover-loading">No eligible titles found. Add titles to Watching, Reading, Plan to Watch or Plan to Read to see their schedules.</div>';
  } else if (!filtered.length) {
    body.innerHTML = '<div class="discover-loading">No titles match this filter.</div>';
  }
}

function createCalendarRow(r) {
  const row = document.createElement("div");
  row.className = "calendar-row";
  if (r.poster) {
    const img = document.createElement("img");
    img.className = "calendar-thumb";
    img.src = upgradePosterUrl(r.poster);
    img.alt = "";
    img.loading = "lazy";
    row.appendChild(img);
  }
  const meta = document.createElement("div");
  meta.className = "calendar-meta";
  const title = document.createElement("div");
  title.className = "calendar-title";
  title.textContent = r.title;
  const sub = document.createElement("div");
  sub.className = "calendar-sub calendar-chips";
  const cat = document.createElement("span");
  cat.className = "cal-chip cal-chip-cat";
  cat.textContent = r.category;
  sub.appendChild(cat);
  if (r.epLabel) {
    const ep = document.createElement("span");
    ep.className = "cal-chip cal-chip-ep";
    ep.textContent = r.epLabel;
    sub.appendChild(ep);
  }
  const statusText = r.statusLabel || "No date available";
  const isFinishedChip = !r.airMs && /^finished$/i.test(statusText);
  const date = document.createElement("span");
  date.className = r.airMs
    ? "cal-chip cal-chip-date"
    : isFinishedChip
    ? "cal-chip cal-chip-finished"
    : "cal-chip cal-chip-muted";
  date.textContent = r.airMs
    ? new Date(r.airMs).toLocaleString([], { hour: "2-digit", minute: "2-digit" })
    : statusText;
  sub.appendChild(date);
  if (r.dateConfidence === "Estimated") {
    const confidence = document.createElement("span");
    confidence.className = "cal-chip cal-chip-muted";
    confidence.textContent = "Estimated";
    confidence.title = r.dateSource || "Estimated from recurring broadcast day";
    sub.appendChild(confidence);
  }
  meta.append(title, sub);
  const entryRef = entries.find((e) => e.id === r.id);
  const isFinished = String(r.statusLabel || "").toLowerCase() === "finished" || (entryRef && (entryRef.status === "Completed" || entryRef.status === "Dropped"));
  const unlinked = entryRef && !isFinished && isCalendarItemUnlinked(entryRef);
  if (unlinked) {
    const linkBtn = document.createElement("button");
    linkBtn.type = "button";
    linkBtn.className = "calendar-link-id-btn";
    linkBtn.textContent = "Link ID";
    linkBtn.setAttribute("aria-label", `Link ID for ${r.title}`);
    linkBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openQuickLinkIdPrompt(entryRef);
    });
    row.append(meta, linkBtn);
  } else if (r.airMs) {
    const badge = document.createElement("span");
    badge.className = "calendar-badge";
    badge.textContent = formatAirCountdown(r.airMs);
    row.append(meta, badge);
  } else {
    row.append(meta);
  }
  row.addEventListener("click", () => {
    const found = entries.find((e) => e.id === r.id);
    if (found) {
      closeCalendarModal();
      openDetailsSheet(found);
    }
  });
  return row;
}

const FINISHED_CHECK_KEY = "media_tracker_finished_checks";
const FINISHED_RECHECK_MS = 30 * 24 * 60 * 60 * 1000;

function loadFinishedChecks() {
  try {
    return JSON.parse(localStorage.getItem(FINISHED_CHECK_KEY)) || {};
  } catch {
    return {};
  }
}

function saveFinishedCheck(map, id, done) {
  map[id] = { ts: Date.now(), done };
  try {
    localStorage.setItem(FINISHED_CHECK_KEY, JSON.stringify(map));
  } catch {}
}

function clearFinishedCheck(id) {
  if (!id) return;
  const map = loadFinishedChecks();
  if (id in map) {
    delete map[id];
    try {
      localStorage.setItem(FINISHED_CHECK_KEY, JSON.stringify(map));
    } catch {}
  }
}

let activeLinkIdEntry = null;
let activeLinkIdSource = "anilist";

function setCalendarScrollLocked(locked) {
  document.getElementById("calendarModal")?.classList.toggle("is-scroll-locked", locked);
  document.getElementById("calendarBody")?.classList.toggle("is-scroll-locked", locked);
}

function closeQuickLinkIdPrompt() {
  const modal = document.getElementById("linkIdModal");
  if (!modal) return;
  activeLinkIdEntry = null;
  modal.classList.add("hidden");
  setCalendarScrollLocked(false);
  syncModalScrollState();
}

function openQuickLinkIdPrompt(entry) {
  const modal = document.getElementById("linkIdModal");
  const titleEl = document.getElementById("linkIdEntryTitle");
  const sourceRow = document.getElementById("linkIdSourceRow");
  const inputEl = document.getElementById("linkIdInput");
  const helperEl = document.getElementById("linkIdHelper");
  if (!modal || !inputEl || !entry) return;

  activeLinkIdEntry = entry;
  const isAnime = entry.category === "Anime";
  activeLinkIdSource = isAnime ? "anilist" : "tvmaze";

  if (titleEl) titleEl.textContent = `${entry.title} (${entry.category})`;
  if (sourceRow) {
    sourceRow.classList.toggle("hidden", !isAnime);
    sourceRow.querySelectorAll("[data-link-source]").forEach((pill) => {
      pill.classList.toggle("is-active", pill.dataset.linkSource === activeLinkIdSource);
    });
  }

  const syncHelper = () => {
    if (!helperEl) return;
    if (activeLinkIdSource === "anilist") {
      inputEl.placeholder = "e.g. 154587";
      helperEl.textContent = "Paste the numeric ID or URL from AniList.";
    } else if (activeLinkIdSource === "mal") {
      inputEl.placeholder = "e.g. 52991";
      helperEl.textContent = "Paste the numeric ID or URL from MyAnimeList.";
    } else {
      inputEl.placeholder = "e.g. 44933";
      helperEl.textContent = "Paste the numeric ID or URL from TVmaze.";
    }
  };
  syncHelper();

  const ext = String(entry.externalId || "");
  const existingNum = ext.match(/(\d+)$/)?.[1] || "";
  inputEl.value = existingNum;

  if (!modal.dataset.linkIdBound) {
    modal.dataset.linkIdBound = "1";
    sourceRow?.addEventListener("click", (ev) => {
      const pill = ev.target.closest("[data-link-source]");
      if (!pill) return;
      activeLinkIdSource = pill.dataset.linkSource || "anilist";
      sourceRow.querySelectorAll("[data-link-source]").forEach((p) => {
        p.classList.toggle("is-active", p.dataset.linkSource === activeLinkIdSource);
      });
      if (activeLinkIdSource === "anilist") {
        inputEl.placeholder = "e.g. 154587";
        if (helperEl) helperEl.textContent = "Paste the numeric ID or URL from AniList.";
      } else {
        inputEl.placeholder = "e.g. 52991";
        if (helperEl) helperEl.textContent = "Paste the numeric ID or URL from MyAnimeList.";
      }
      inputEl.focus();
    });

    const saveHandler = async () => {
      if (!activeLinkIdEntry) return;
      const raw = String(inputEl.value || "").trim();
      const numMatch = raw.match(/(?:anime|shows|manga)\/(\d+)/i) || raw.match(/(\d+)/);
      const numericId = numMatch ? numMatch[1] : "";
      if (!numericId) {
        showToast("Enter a valid numeric ID");
        inputEl.focus();
        return;
      }
      const target = activeLinkIdEntry;
      let prefix = "tvmaze_";
      if (target.category === "Anime") {
        prefix = activeLinkIdSource === "mal" ? "mal_" : "anilist_";
      }
      target.externalId = `${prefix}${numericId}`;
      clearFinishedCheck(target.id);
      detailsCache.delete(getDetailsCacheKey(target));
      try { sessionStorage.removeItem(CALENDAR_CACHE_KEY); } catch {}
      closeQuickLinkIdPrompt();
      renderAll();
      await persistEntries({ silent: true });
      showToast(`Linked ID for "${target.title}"`);
      const calModal = document.getElementById("calendarModal");
      if (calModal && !calModal.classList.contains("hidden")) {
        loadCalendarSchedule(true);
      }
    };

    document.getElementById("saveLinkIdBtn")?.addEventListener("click", saveHandler);
    document.getElementById("cancelLinkIdBtn")?.addEventListener("click", closeQuickLinkIdPrompt);
    document.getElementById("closeLinkIdModalBtn")?.addEventListener("click", closeQuickLinkIdPrompt);
    modal.addEventListener("click", (ev) => {
      if (ev.target === modal) closeQuickLinkIdPrompt();
    });
    inputEl.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" && !ev.isComposing) {
        ev.preventDefault();
        saveHandler();
      }
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && !modal.classList.contains("hidden")) {
        ev.preventDefault();
        ev.stopPropagation();
        closeQuickLinkIdPrompt();
      }
    }, true);
  }

  setCalendarScrollLocked(true);
  modal.classList.remove("hidden");
  syncModalScrollState();
  setTimeout(() => { inputEl.focus(); inputEl.select(); }, 40);
}

async function loadCalendarSchedule(force = false) {
  const body = document.getElementById("calendarBody");
  const refreshBtn = document.getElementById("calendarRefreshBtn");
  const statusRank = (s) => (s === "Watching" || s === "Reading" ? 0 : 1);
  const targets = entries
    .filter(
      (x) =>
        (x.category === "Anime" || x.category === "Series" || x.category === "K-Drama" || x.category === "Movie" || x.category === "Comic") &&
        (x.status === "Watching" || x.status === "Plan to Watch" || x.status === "Reading" || x.status === "Plan to Read")
    )
    .sort((a, b) => statusRank(a.status) - statusRank(b.status));
  if (!targets.length) {
    renderCalendarResults([], Date.now());
    return { status: "empty", checked: 0 };
  }

  // Prevent overlapping initial loads and manual refreshes from racing each other.
  if (calendarFetchInProgress) return { status: "already-loading", checked: 0 };

  if (!force) {
    try {
      const raw = sessionStorage.getItem(CALENDAR_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Date.now() - parsed.ts < CALENDAR_TTL_MS) {
          const activeIds = new Set(targets.map((item) => item.id));
          renderCalendarResults((parsed.results || []).filter((item) => activeIds.has(item.id)), parsed.ts);
          const cacheLabel = document.getElementById("calendarUpdatedLabel");
          if (cacheLabel) cacheLabel.textContent = `Cached · ${cacheLabel.textContent}`;
          return { status: "cached", checked: (parsed.results || []).filter((item) => activeIds.has(item.id)).length };
        }
      }
    } catch {}
  }

  calendarFetchInProgress = true;
  if (body) body.innerHTML = `<div class="discover-loading">Checking schedule for ${targets.length} title(s)…</div>`;
  refreshBtn?.classList.add("spinning");
  if (refreshBtn) refreshBtn.disabled = true;

  try {
    const results = [];
    const activeIds = new Set(targets.map((item) => item.id));
    const finishedChecks = loadFinishedChecks();
    const shouldSkipFinished = (item, knownStatusOverride = null) => {
      if (force) return false;
      const episodic = item.category === "Anime" || item.category === "Series" || item.category === "K-Drama";
      if (!episodic) return false;
      const seen = finishedChecks[item.id];
      if (seen) return Boolean(seen.done && Date.now() - seen.ts < FINISHED_RECHECK_MS);
      const ks = knownStatusOverride !== null
        ? knownStatusOverride
        : mapFriendlyAirStatus(item.airStatus || getCachedDetails(getDetailsCacheKey(item))?.airStatus || "");
      return ks === "Finished";
    };
    const animeTargets = targets.filter((item) => item.category === "Anime" && !shouldSkipFinished(item));
    const aniListBatchCache = animeTargets.length ? await fetchAniListBatchSchedules(animeTargets) : null;
    let completed = 0;
    let nextIndex = 0;
    const workerCount = Math.min(5, targets.length);

    // Run a small number of independent lookups at once, and render as each
    // title completes instead of waiting for an entire batch to finish.
    const checkOne = async (item) => {
      const cachedDetail = getCachedDetails(getDetailsCacheKey(item));
      const knownStatus = mapFriendlyAirStatus(item.airStatus || cachedDetail?.airStatus || "");
      let info = null;
      const episodic = item.category === "Anime" || item.category === "Series" || item.category === "K-Drama";
      const seen = finishedChecks[item.id];
      const skipFinished = shouldSkipFinished(item, knownStatus);
      if (skipFinished) {
        if (!seen) saveFinishedCheck(finishedChecks, item.id, true);
        info = { airMs: null, label: "", statusLabel: "Finished" };
      } else if (item.category === "Anime") {
        info = await fetchAnimeNextAiring(item, 0, aniListBatchCache);
      } else if (item.category === "Series" || item.category === "K-Drama") {
        info = await fetchTVMazeNextAiring(item);
      } else if (item.category === "Movie") {
        let releaseDate = item.releaseDate || cachedDetail?.releaseDate || "";
        let releaseYear = item.releaseYear || cachedDetail?.releaseYear || "";
        let synopsis = cachedDetail?.synopsis || "";
        let fetchedAirStatus = cachedDetail?.airStatus || "";
        if (!releaseDate && item.status === "Plan to Watch") {
          try {
            const details = await withTimeout(fetchMovieRichDetails(item), 8500);
            releaseDate = details?.releaseDate || releaseDate;
            releaseYear = details?.releaseYear || releaseYear;
            synopsis = details?.synopsis || synopsis;
            fetchedAirStatus = details?.airStatus || fetchedAirStatus;
          } catch {}
        }
        const relMs = parseReleaseDateMs(releaseDate);
        const relStatus = computeMovieReleaseStatus({ releaseDate, year: releaseYear, synopsis, fallbackStatus: knownStatus || fetchedAirStatus || "" });
        info = { airMs: relMs && relMs > Date.now() ? relMs : null, label: "", statusLabel: relStatus.status, dateConfidence: relMs ? "Confirmed" : "", dateSource: relMs ? "Movie metadata" : "" };
      } else if (item.category === "Comic") {
        const releaseDate = item.nextReleaseDate || item.releaseDate || cachedDetail?.releaseDate || "";
        const releaseMs = parseReleaseDateMs(releaseDate);
        info = { airMs: releaseMs && releaseMs > Date.now() ? releaseMs : null, label: "", statusLabel: knownStatus || item.airStatus || "Date unavailable", dateConfidence: releaseMs ? "Confirmed" : "", dateSource: releaseMs ? "Saved release date" : "" };
      }
      // Only record a real answer, so a failed lookup is tried again next time
      if (!skipFinished && episodic && info?.statusLabel) {
        saveFinishedCheck(finishedChecks, item.id, info.statusLabel === "Finished" && !info.airMs);
      }
      let resolvedStatusLabel = info?.statusLabel || knownStatus || "";
      if (!info?.airMs && !resolvedStatusLabel && episodic && normalizeStatusForCategory(item.status, item.category) === "Plan to Watch") {
        const savedSeason = Math.max(0, parseInt(item.season, 10) || 0);
        const savedEp = Math.max(0, parseInt(item.episode, 10) || 0);
        const prevSeason = Math.max(0, Number(info?.prevSeason) || 0);
        const relDateMs = parseReleaseDateMs(item.releaseDate || cachedDetail?.releaseDate || "");
        const relYear = parseInt(item.releaseYear || cachedDetail?.releaseYear || item.year || "", 10) || 0;
        const nowYear = new Date().getFullYear();
        const hasReleasedEvidence = Boolean(
          prevSeason > 0 ||
          savedEp > 0 ||
          savedSeason > 1 ||
          (relDateMs && relDateMs <= Date.now()) ||
          (relYear > 1900 && relYear < nowYear)
        );
        if (hasReleasedEvidence) {
          const isTv = item.category === "Series" || item.category === "K-Drama";
          const bestSeason = Math.max(prevSeason, savedSeason);
          resolvedStatusLabel = isTv && bestSeason > 0 ? `Season ${bestSeason} out` : "Catch up";
        }
      }
      return {
        id: item.id, title: item.title, category: item.category, poster: item.poster || "",
        airMs: info?.airMs || null, epLabel: info?.label || "",
        statusLabel: resolvedStatusLabel || "No date available",
        dateConfidence: info?.dateConfidence || "", dateSource: info?.dateSource || ""
      };
    };

    const worker = async () => {
      while (true) {
        const index = nextIndex++;
        if (index >= targets.length) return;
        const item = targets[index];
        let result;
        try {
          result = await checkOne(item);
        } catch {
          result = { id: item.id, title: item.title, category: item.category, poster: item.poster || "", airMs: null, epLabel: "", statusLabel: "Could not refresh", dateConfidence: "", dateSource: "" };
        }
        results[index] = result;
        completed++;
        const readyResults = results.filter(Boolean);
        if (body) {
          if (readyResults.length) renderCalendarResults(readyResults, Date.now());
          const progress = document.getElementById("calendarUpdatedLabel");
          if (progress) progress.textContent = `Checking ${completed}/${targets.length} · results updating`;
        }
      }
    };
    await Promise.all(Array.from({ length: workerCount }, () => worker()));
    const finalResults = results.filter(Boolean).filter((item) => activeIds.has(item.id));

    const ts = Date.now();
    try {
      sessionStorage.setItem(CALENDAR_CACHE_KEY, JSON.stringify({ ts, results: finalResults }));
    } catch {}
    renderCalendarResults(finalResults, ts);

    // One completion toast per real fetch cycle; cached renders never reach here.
    const calendarModal = document.getElementById("calendarModal");
    if (calendarModal && !calendarModal.classList.contains("hidden")) {
      showToast(`Calendar updated (${finalResults.length} checked)`);
    }
    return { status: "completed", checked: finalResults.length, total: targets.length };
  } finally {
    calendarFetchInProgress = false;
    refreshBtn?.classList.remove("spinning");
    if (refreshBtn) refreshBtn.disabled = false;
  }
}

function openCalendarModal() {
  const modal = document.getElementById("calendarModal");
  if (!modal) return;
  modal.classList.remove("hidden");
  syncModalScrollState();
  loadCalendarSchedule(false);
}

function closeCalendarModal() {
  const modal = document.getElementById("calendarModal");
  if (!modal) return;
  modal.classList.add("hidden");
  syncModalScrollState();
}

document.getElementById("openCalendarBtn")?.addEventListener("click", () => {
  closeToolsMenu();
  openCalendarModal();
});
document.getElementById("calendarRefreshBtn")?.addEventListener("click", async () => {
  const btn = document.getElementById("calendarRefreshBtn");
  btn?.classList.add("spinning");
  try {
    await loadCalendarSchedule(true);
  } finally {
    setTimeout(() => btn?.classList.remove("spinning"), 300);
  }
});
document.getElementById("closeCalendarBtn")?.addEventListener("click", closeCalendarModal);
document.getElementById("doneCalendarBtn")?.addEventListener("click", closeCalendarModal);
document.getElementById("calendarModal")?.addEventListener("click", (e) => {
  if (e.target.id === "calendarModal") closeCalendarModal();
});

document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  const tier = document.getElementById("tierListModal");
  const cal = document.getElementById("calendarModal");
  if (tier && !tier.classList.contains("hidden")) {
    e.preventDefault();
    closeTierListModal();
  } else if (cal && !cal.classList.contains("hidden")) {
    e.preventDefault();
    closeCalendarModal();
  }
});

document.getElementById("mobileAccountNavBtn")?.addEventListener("click", () => { document.getElementById("openAuthBtn")?.click(); });


function openSettingsCategoryPicker(mode) {
  const isAdd = mode === "pref_add_cat";
  activePickerMode = mode;
  pickerTitle.textContent = isAdd ? "Default Add Category" : "Default Discover Tab";
  pickerFooter.classList.add("hidden");
  const trigger = document.getElementById(isAdd ? "prefDefaultAddCatBtn" : "prefDefaultDiscoverCatBtn");
  trigger?.setAttribute("aria-expanded", "true");

  const options = isAdd
    ? [
        { value: "Anime", label: "Anime" },
        { value: "Series", label: "Series" },
        { value: "K-Drama", label: "K-Drama" },
        { value: "Movie", label: "Movie" },
        { value: "Comic", label: "Comic" },
        { value: "last", label: "Last used" }
      ]
    : [
        { value: "Anime", label: "Anime" },
        { value: "Series", label: "Series" },
        { value: "K-Drama", label: "K-Drama" },
        { value: "Movie", label: "Movie" },
        { value: "Comic", label: "Comic" }
      ];

  const hiddenInput = document.getElementById(isAdd ? "prefDefaultAddCat" : "prefDefaultDiscoverCat");
  const labelEl = document.getElementById(isAdd ? "prefDefaultAddCatLabel" : "prefDefaultDiscoverCatLabel");
  const currentVal = hiddenInput?.value || "Anime";

  pickerOptionsList.innerHTML = "";
  options.forEach((opt) => {
    const isSelected = opt.value === currentVal;
    const row = document.createElement("button");
    row.type = "button";
    row.className = `picker-option-row ${isSelected ? "selected" : ""}`;
    row.setAttribute("role", "radio");
    row.setAttribute("aria-checked", String(isSelected));
    row.textContent = opt.label;
    row.addEventListener("click", () => {
      if (hiddenInput) hiddenInput.value = opt.value;
      if (labelEl) labelEl.textContent = opt.label;
      if (pendingAppPrefs) {
        if (isAdd) pendingAppPrefs.defaultAddCategory = opt.value;
        else pendingAppPrefs.defaultDiscoverCategory = opt.value;
      }
      closeDarkPicker();
    });
    pickerOptionsList.appendChild(row);
  });

  revealDarkPicker();
}

document.getElementById("prefDefaultAddCatBtn")?.addEventListener("click", () => openSettingsCategoryPicker("pref_add_cat"));
document.getElementById("prefDefaultDiscoverCatBtn")?.addEventListener("click", () => openSettingsCategoryPicker("pref_discover_cat"));


function refreshAccountModalPanel() {
  const totalEl = document.getElementById("acctTotalTitles");
  const activeEl = document.getElementById("acctActiveTitles");
  const listsEl = document.getElementById("acctListsCount");
  const pillEl = document.getElementById("accountSyncPill");
  const metaEl = document.getElementById("accountSyncMeta");
  if (totalEl) totalEl.textContent = String(entries.length);
  if (activeEl) {
    const activeCnt = entries.filter((x) => {
      const st = normalizeStatusForCategory(x.status, x.category);
      return st === "Watching" || st === "Reading";
    }).length;
    activeEl.textContent = String(activeCnt);
  }
  if (listsEl) listsEl.textContent = String(customLists.length);
  const pending = currentUser ? hasPendingOutbox(currentUser.uid) : false;
  if (pillEl) {
    pillEl.textContent = pending || !navigator.onLine ? "Sync Pending" : "Cloud Synced";
    pillEl.className = `sync-badge ${pending || !navigator.onLine ? "guest" : "synced"}`;
  }
  if (metaEl) {
    metaEl.textContent = !navigator.onLine
      ? "Offline — changes queued locally"
      : pending
      ? "Pending changes will flush automatically"
      : "Real-time cloud sync active";
  }
}

openAuthBtn.addEventListener("click", () => {
  refreshAccountModalPanel();
});

document.getElementById("accountSyncNowBtn")?.addEventListener("click", async () => {
  if (!currentUser || !firebaseReady || !db) return;
  const ok = await pushCloud(currentUser.uid, entries, customLists, 3500);
  refreshAccountModalPanel();
  showToast(ok ? "Synced to cloud" : "Sync queued");
});

document.getElementById("accountExportBtn")?.addEventListener("click", () => {
  authModal.classList.add("hidden");
  syncModalScrollState();
  exportBtn.click();
});

document.getElementById("accountImportBtn")?.addEventListener("click", () => {
  authModal.classList.add("hidden");
  syncModalScrollState();
  importBtn.click();
});

document.getElementById("accountOpenSettingsBtn")?.addEventListener("click", () => {
  authModal.classList.add("hidden");
  syncModalScrollState();
  document.getElementById("openAppearanceBtn")?.click();
});


document.getElementById("settingsBackBtn")?.addEventListener("click", () => {
  document.getElementById("closeAppearanceBtn")?.click();
});

document.getElementById("accountBackBtn")?.addEventListener("click", () => {
  document.getElementById("closeAuthBtn")?.click();
});

document.getElementById("listsBackBtn")?.addEventListener("click", () => {
  document.getElementById("closeListsBtn")?.click();
});


function refreshAccountBreakdownCounts() {
  const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = String(val); };
  setTxt("acctWatchingCount", entries.filter((x) => { const st = normalizeStatusForCategory(x.status, x.category); return st === "Watching" || st === "Reading"; }).length);
  setTxt("acctPlannedCount", entries.filter((x) => { const st = normalizeStatusForCategory(x.status, x.category); return st === "Plan to Watch" || st === "Plan to Read"; }).length);
  setTxt("acctCompletedCount", entries.filter((x) => normalizeStatusForCategory(x.status, x.category) === "Completed").length);
  setTxt("acctRatedCount", entries.filter((x) => Number(x.rating) > 0).length);
}
openAuthBtn?.addEventListener("click", refreshAccountBreakdownCounts);
document.getElementById("acctOpenStatsBtn")?.addEventListener("click", () => {
  authModal.classList.add("hidden"); syncModalScrollState();
  document.getElementById("openStatsBtn")?.click();
});
document.getElementById("acctOpenTierBtn")?.addEventListener("click", () => {
  authModal.classList.add("hidden"); syncModalScrollState();
  document.getElementById("openTierListBtn")?.click();
});
document.getElementById("acctOpenCalendarBtn")?.addEventListener("click", () => {
  authModal.classList.add("hidden"); syncModalScrollState();
  document.getElementById("openCalendarBtn")?.click();
});
document.getElementById("acctOpenListsBtn")?.addEventListener("click", () => {
  authModal.classList.add("hidden"); syncModalScrollState();
  openListsManager();
});
document.getElementById("acctClearDiscoverBtn")?.addEventListener("click", () => {
  try { sessionStorage.removeItem(DISCOVER_CACHE_KEY); localStorage.removeItem(DISCOVER_CACHE_KEY); } catch {}
  showToast("Discover cache cleared");
});
document.getElementById("acctReloadAppBtn")?.addEventListener("click", () => location.reload());


function fastCloseModal(modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  modal.classList.add("hidden");
  if (modalId === "authModal") {
    returnToAccountFromShortcut = false;
  }
  syncModalScrollState();
}

let returnToAccountFromShortcut = false;
function reopenAccountIfNeeded() {
  if (!returnToAccountFromShortcut) return;
  returnToAccountFromShortcut = false;
  if (window.innerWidth >= 700) return;
  refreshAccountModalPanel();
  if (typeof refreshAccountBreakdownCounts === "function") refreshAccountBreakdownCounts();
  authModal.classList.remove("hidden");
  authModal.scrollTop = 0;
  syncModalScrollState();
}

document.getElementById("settingsBackBtn")?.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopImmediatePropagation();
  fastCloseModal("appearanceModal");
  reopenAccountIfNeeded();
}, true);

document.getElementById("accountBackBtn")?.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopImmediatePropagation();
  fastCloseModal("authModal");
}, true);

document.getElementById("listsBackBtn")?.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopImmediatePropagation();
  fastCloseModal("listsModal");
  reopenAccountIfNeeded();
}, true);

// Keep Account open in the background when jumping from Account shortcuts on mobile
["accountOpenSettingsBtn", "acctOpenStatsBtn", "acctOpenTierBtn", "acctOpenCalendarBtn", "acctOpenListsBtn"].forEach((id) => {
  const btn = document.getElementById(id);
  if (!btn) return;
  btn.addEventListener("click", () => {
    if (window.innerWidth < 700) {
      returnToAccountFromShortcut = true;
    }
  }, true);
});

// Return to Account when dismissing Stats, Tier List, Calendar, or Lists if opened from Account
["closeStatsBtn", "doneStatsBtn"].forEach((id) => {
  document.getElementById(id)?.addEventListener("click", () => setTimeout(reopenAccountIfNeeded, 0));
});
["closeTierListBtn", "doneTierListBtn"].forEach((id) => {
  document.getElementById(id)?.addEventListener("click", () => setTimeout(reopenAccountIfNeeded, 0));
});
["closeCalendarBtn", "doneCalendarBtn"].forEach((id) => {
  document.getElementById(id)?.addEventListener("click", () => setTimeout(reopenAccountIfNeeded, 0));
});
["closeListsBtn", "doneListsBtn"].forEach((id) => {
  document.getElementById(id)?.addEventListener("click", () => setTimeout(reopenAccountIfNeeded, 0));
});
["closeAppearanceBtn", "doneAppearanceBtn"].forEach((id) => {
  document.getElementById(id)?.addEventListener("click", () => setTimeout(reopenAccountIfNeeded, 0));
});

// Actionable Sync Now feedback + timestamp
const syncNowBtnEl = document.getElementById("accountSyncNowBtn");
if (syncNowBtnEl && !syncNowBtnEl.dataset.v4011Wired) {
  syncNowBtnEl.dataset.v4011Wired = "1";
  syncNowBtnEl.addEventListener("click", async () => {
    if (!currentUser || !firebaseReady || !db) {
      showToast("Sign in first to sync to cloud");
      return;
    }
    const prevLabel = syncNowBtnEl.textContent;
    syncNowBtnEl.disabled = true;
    syncNowBtnEl.textContent = "Syncing…";
    try {
      const ok = await pushCloud(currentUser.uid, entries, customLists, 3500);
      refreshAccountModalPanel();
      const metaEl = document.getElementById("accountSyncMeta");
      const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      if (metaEl) metaEl.textContent = ok ? `Last pushed at ${timeStr}` : `Queued at ${timeStr}`;
      showToast(ok ? `Synced ${entries.length} titles to cloud` : "Sync queued for retry");
    } finally {
      syncNowBtnEl.disabled = false;
      syncNowBtnEl.textContent = prevLabel || "Sync Now";
    }
  });
}


[
  ["calendarBackBtn", "closeCalendarBtn"],
  ["tierBackBtn", "closeTierListBtn"],
  ["statsBackBtn", "closeStatsBtn"]
].forEach(([backId, closeId]) => {
  const btn = document.getElementById(backId);
  if (!btn || btn.dataset.v4012Wired) return;
  btn.dataset.v4012Wired = "1";
  btn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    document.getElementById(closeId)?.click();
    if (typeof reopenAccountIfNeeded === "function") setTimeout(reopenAccountIfNeeded, 0);
  }, true);
});

// v4.0.19: Calendar -> Details -> Close/X uses the same clean return stack as Account Export/Import
let returnToCalendarFromDetails = false;
let returnToAccountFromCalendar = false;
let accountIoPendingTimer = null;

function clearAccountIoPending() {
  if (accountIoPendingTimer) {
    clearTimeout(accountIoPendingTimer);
    accountIoPendingTimer = null;
  }
  document.body.classList.remove("account-io-pending");
}

function restoreCalendarAfterDetails() {
  const calModal = document.getElementById("calendarModal");
  if (!calModal) return;
  if (returnToAccountFromCalendar) {
    returnToAccountFromShortcut = true;
  }
  calModal.classList.remove("hidden");
  calModal.scrollTop = 0;
  syncModalScrollState();
}

const authModalForStack = document.getElementById("authModal");
if (authModalForStack && !authModalForStack.dataset.v4019AcctStack) {
  authModalForStack.dataset.v4019AcctStack = "1";
  authModalForStack.addEventListener("click", (e) => {
    const shortcut = e.target.closest("#acctOpenCalendarBtn, #acctOpenStatsBtn, #acctOpenTierBtn, #acctOpenListsBtn, #accountOpenSettingsBtn");
    if (shortcut && window.innerWidth < 700) {
      returnToAccountFromShortcut = true;
      if (shortcut.id === "acctOpenCalendarBtn") {
        returnToAccountFromCalendar = true;
      }
    }
  }, true);
}

const calModalForStack = document.getElementById("calendarModal");
if (calModalForStack && !calModalForStack.dataset.v4019CalStack) {
  calModalForStack.dataset.v4019CalStack = "1";
  calModalForStack.addEventListener("click", (e) => {
    const row = e.target.closest(".calendar-row");
    if (row && window.innerWidth < 700) {
      returnToCalendarFromDetails = true;
      entrySheetBackdrop?.classList.add("calendar-details-fullpage");
      if (!authModal.classList.contains("hidden") || returnToAccountFromShortcut) {
        returnToAccountFromCalendar = true;
      }
    }
  }, true);
}

const origCloseEntrySheetForStack = closeEntrySheet;
closeEntrySheet = function guardedCloseEntrySheet() {
  if (returnToDetailsAfterAdd) {
    const snap = returnToDetailsAfterAdd;
    returnToDetailsAfterAdd = null;
    const prevItem = entries.find((x) => x.id === snap.itemId);
    if (prevItem) {
      openDetailsSheet(prevItem);
      const restoreScroll = () => {
        const scroller = getSheetScrollContainer();
        if (scroller && snap.scrollTop > 0) scroller.scrollTop = snap.scrollTop;
      };
      requestAnimationFrame(() => {
        restoreScroll();
        setTimeout(restoreScroll, 60);
      });
      if (typeof syncDiscoverSavedStates === "function") syncDiscoverSavedStates();
      return;
    }
  }
  const shouldReturnToCalendar = returnToCalendarFromDetails && window.innerWidth < 700;
  returnToCalendarFromDetails = false;
  entrySheetBackdrop?.classList.remove("calendar-details-fullpage");
  const res = origCloseEntrySheetForStack();
  if (typeof syncDiscoverSavedStates === "function") syncDiscoverSavedStates();
  const goBack = pendingModalReturn;
  pendingModalReturn = null;
  if (goBack) goBack();
  if (shouldReturnToCalendar) {
    restoreCalendarAfterDetails();
    requestAnimationFrame(() => restoreCalendarAfterDetails());
  }
  return res;
};

// Forget "came from Account" once the Calendar itself is dismissed
["closeCalendarBtn", "doneCalendarBtn"].forEach((id) => {
  document.getElementById(id)?.addEventListener("click", () => { returnToAccountFromCalendar = false; });
});
calModalForStack?.addEventListener("click", (e) => {
  if (e.target !== calModalForStack) return;
  returnToAccountFromCalendar = false;
  returnToAccountFromShortcut = false;
});

const calBackBtnEl = document.getElementById("calendarBackBtn");
if (calBackBtnEl && !calBackBtnEl.dataset.v4019CalBack) {
  calBackBtnEl.dataset.v4019CalBack = "1";
  calBackBtnEl.addEventListener("click", () => {
    if (returnToAccountFromCalendar && window.innerWidth < 700) {
      returnToAccountFromCalendar = false;
      returnToAccountFromShortcut = true;
    }
  }, true);
}

["accountExportBtn", "accountImportBtn"].forEach((id) => {
  const btn = document.getElementById(id);
  if (!btn || btn.dataset.v4019AcctReturn) return;
  btn.dataset.v4019AcctReturn = "1";
  btn.addEventListener("click", () => {
    if (window.innerWidth < 700) {
      returnToAccountFromShortcut = true;
      authModal.classList.remove("hidden");
      document.body.classList.add("account-io-pending");
      clearTimeout(accountIoPendingTimer);
      accountIoPendingTimer = setTimeout(() => {
        clearAccountIoPending();
        if (dialogModal.classList.contains("hidden") && typeof reopenAccountIfNeeded === "function") {
          reopenAccountIfNeeded();
        }
      }, 900);
    }
  }, true);
});

if (importFileInput && !importFileInput.dataset.v4019ImportReturn) {
  importFileInput.dataset.v4019ImportReturn = "1";
  importFileInput.addEventListener("change", () => {
    if (returnToAccountFromShortcut && window.innerWidth < 700) {
      const checkReopen = () => {
        if (!dialogModal.classList.contains("hidden")) {
          setTimeout(checkReopen, 250);
          return;
        }
        clearAccountIoPending();
        if (typeof reopenAccountIfNeeded === "function") reopenAccountIfNeeded();
      };
      setTimeout(checkReopen, 350);
    }
  });
}

/* ==========================================================
   v4.0.28 — Discover Catalog Search & NSFW Mode Sync
   ========================================================== */
let discoverSearchTimer = null;
let discoverSearchAbort = null;

function applyNsfwModeToDiscoverItems(items) {
  const mode = (typeof appPrefs !== "undefined" && appPrefs.nsfwMode) || "off";
  if (!Array.isArray(items)) return [];
  if (mode === "include") return items;
  return items.filter((it) => !it || !it.isAdult);
}

async function resolveDiscoverPosterFallback(item, signal) {
  const ext = String(item?.externalId || "");
  if (ext.startsWith("imdb_tt")) {
    return `https://images.metahub.space/poster/medium/${ext.slice(5)}/img`;
  }
  if (ext.startsWith("tvmaze_")) {
    try {
      const show = await fetchJSON(`https://api.tvmaze.com/shows/${encodeURIComponent(ext.slice(7))}`, signal, {}, 3500);
      return upgradePosterUrl(show?.image?.original || show?.image?.medium || "");
    } catch (err) {
      if (err?.name === "AbortError") throw err;
    }
  }
  return "";
}

async function runDiscoverSearch(query, cat) {
  const q = String(query || "").trim();
  const container = document.getElementById("discoverContent");
  if (!container) return;
  if (q.length < 2) {
    loadAndRenderDiscover(cat, false);
    return;
  }
  if (discoverSearchAbort) discoverSearchAbort.abort();
  const ctrl = new AbortController();
  discoverSearchAbort = ctrl;
  container.innerHTML = `<div class="discover-loading">Searching ${cat} for “${q}”…</div>`;
  try {
    const searchCat = (cat === "Animated") ? "Movie" : cat;
    const out = await runSources(sourcesForCategory(searchCat, q), ctrl.signal);
    const rawItems = Array.isArray(out) ? out : (out?.items || []);
    const normQ = normalizeTitle(q);
    const junkRe = /\b(audiobook|podcast|reaction|stories|sessions|moments|unofficial|parody|botnik|fan\s*film|school of hell)\b/i;

    const mapped = applyNsfwModeToDiscoverItems(rawItems).map((it) => ({
      title: String(it.title || "").trim(),
      titleEnglish: it.titleEnglish || "",
      titleRomaji: it.titleRomaji || "",
      category: it.isMovie ? "Movie" : searchCat,
      poster: upgradePosterUrl(it.poster || (Array.isArray(it.posterCandidates) ? it.posterCandidates[0] : "") || ""),
      posterCandidates: [...new Set([...(Array.isArray(it.posterCandidates) ? it.posterCandidates : []), it.poster || ""].map((url) => upgradePosterUrl(url)).filter(Boolean))],
      externalId: it.externalId || "",
      totalEpisodes: it.totalEpisodes || null,
      year: String(it.releaseYear || it.year || "").match(/\d{4}/)?.[0] || String(it.meta || "").match(/\d{4}/)?.[0] || "",
      score: "",
      isAdult: Boolean(it.isAdult),
      isMovie: searchCat === "Movie" || Boolean(it.isMovie),
    })).filter((it) => {
      if (!it.title) return false;
      const normalizedTitle = normalizeTitle(it.title);
      const queryTokens = normQ.split(" ").filter(Boolean);
      if (!normalizedTitle || !queryTokens.every((token) => normalizedTitle.split(" ").some((part) => part.startsWith(token)))) return false;
      if (cat === "K-Drama" && it.category !== "K-Drama") return false;
      if (cat === "Series" && it.category !== "Series") return false;
      if (cat === "Movie" && it.category !== "Movie") return false;
      return true;
    });

    // Recover a limited number of missing posters using the result's own ID.
    // Never search by title and borrow the first poster from a different work.
    await Promise.all(mapped.filter((it) => !it.poster && it.externalId).slice(0, 8).map(async (it) => {
      const poster = await resolveDiscoverPosterFallback(it, ctrl.signal);
      if (poster) it.poster = poster;
    }));

    // 1. Merge only exact titles in the same category. If both years are known,
    // keep different releases separate; a missing year may be filled by another provider.
    const byKey = new Map();
    for (const it of mapped) {
      const titleKey = `${it.category}|${normalizeTitle(it.title)}`;
      const matches = byKey.get(titleKey) || [];
      const existing = matches.find((candidate) => !candidate.year || !it.year || candidate.year === it.year);
      if (!existing) {
        matches.push({ ...it, posterCandidates: [...new Set([...(it.posterCandidates || []), it.poster].filter(Boolean))] });
        byKey.set(titleKey, matches);
        continue;
      }
      const candidates = [...new Set([...(existing.posterCandidates || []), ...(it.posterCandidates || []), existing.poster, it.poster].filter(Boolean))];
      const existingScore = (existing.poster ? 2 : 0) + (existing.year ? 1 : 0) + (existing.externalId.startsWith("imdb_") ? 1 : 0);
      const candScore = (it.poster ? 2 : 0) + (it.year ? 1 : 0) + (it.externalId.startsWith("imdb_") ? 1 : 0);
      if (candScore > existingScore) {
        Object.assign(existing, it);
      }
      if (!existing.year && it.year) existing.year = it.year;
      if (!existing.poster && it.poster) existing.poster = it.poster;
      existing.posterCandidates = candidates;
    }
    const mergedResults = Array.from(byKey.values()).flat();

    // 2. Drop junk/audiobook/podcast entries without posters, and drop posterless rows when good matches exist
    let deduped = mergedResults.filter((it) => {
      if (!it.poster && junkRe.test(it.title)) return false;
      return true;
    });
    // 3. Pin exact matches first, then prefix matches, then titles with posters
    deduped.sort((a, b) => {
      const na = normalizeTitle(a.title);
      const nb = normalizeTitle(b.title);
      const rank = (n, item) => {
        if (n === normQ) return 0;
        if (n.startsWith(normQ + " ")) return 1;
        if (n.includes(normQ)) return item.poster ? 2 : 4;
        return item.poster ? 3 : 5;
      };
      const diff = rank(na, a) - rank(nb, b);
      if (diff !== 0) return diff;
      return (b.poster ? 1 : 0) - (a.poster ? 1 : 0);
    });

    renderDiscoverShelves(deduped.length ? [{ key: "search", title: `Results for “${q}”`, items: deduped }] : []);
  } catch (err) {
    if (err?.name === "AbortError") return;
    container.innerHTML = `<div class="discover-loading">Search unavailable right now.</div>`;
  }
}

const discSearchInput = document.getElementById("discoverSearchInput");
const discSearchClearBtn = document.getElementById("discoverSearchClearBtn");
discSearchInput?.addEventListener("input", () => {
  const val = discSearchInput.value || "";
  discSearchClearBtn?.classList.toggle("hidden", val.length === 0);
  clearTimeout(discoverSearchTimer);
  discoverSearchTimer = setTimeout(() => runDiscoverSearch(val, currentDiscoverCategory), 300);
});
discSearchClearBtn?.addEventListener("click", () => {
  if (!discSearchInput) return;
  discSearchInput.value = "";
  discSearchClearBtn.classList.add("hidden");
  loadAndRenderDiscover(currentDiscoverCategory, false);
});

const origSaveAppPrefsForNsfw = saveAppPrefs;
saveAppPrefs = function guardedSaveAppPrefs(next) {
  const prevMode = appPrefs?.nsfwMode || "off";
  const res = origSaveAppPrefsForNsfw(next);
  if (discoverActive && (appPrefs?.nsfwMode || "off") !== prevMode) {
    const q = (discSearchInput?.value || "").trim();
    if (q.length >= 2) runDiscoverSearch(q, currentDiscoverCategory);
    else loadAndRenderDiscover(currentDiscoverCategory, true);
  }
  return res;
};

/* ==========================================================
   v4.0.29 — Active-Only NSFW Badge & Live Settings Preview
   ========================================================== */
function syncDiscoverNsfwBadge(mode) {
  const nsfwChip = document.getElementById("discoverNsfwBadge");
  if (!nsfwChip) return;
  if (mode === "include") {
    nsfwChip.textContent = "NSFW: On ×";
    nsfwChip.classList.remove("hidden");
  } else {
    nsfwChip.classList.add("hidden");
  }
}

document.querySelectorAll("[data-pref-nsfw]").forEach((btn) => {
  btn.addEventListener("click", () => {
    syncDiscoverNsfwBadge(btn.dataset.prefNsfw || "off");
  });
});

["closeAppearanceBtn", "settingsBackBtn"].forEach((id) => {
  document.getElementById(id)?.addEventListener("click", () => {
    pendingAppPrefs = { ...appPrefs };
    applyAppPrefsToUI();
  }, true);
});

/* ==========================================================
   v4.0.30 — NSFW Enforcement, Poster Blur & Library Search Clear
   ========================================================== */
function isItemNsfw(item) {
  if (!item) return false;
  if (item.isAdult === true || item.isNsfw === true) return true;
  const hay = `${item.title || ""} ${item.notes || ""}`.toLowerCase();
  return /\b(hentai|ecchi|nsfw|erotica|adult)\b/.test(hay);
}

function shouldBlurNsfw(item) {
  if (typeof appPrefs === "undefined" || appPrefs.blurNsfwPosters === false) return false;
  return isItemNsfw(item);
}

function attachNsfwBlur(el, item) {
  if (!el || !shouldBlurNsfw(item)) return;
  el.classList.add("nsfw-blurred");
  el.addEventListener("click", (e) => {
    if (!el.classList.contains("nsfw-revealed")) {
      e.preventDefault();
      e.stopPropagation();
      el.classList.add("nsfw-revealed");
    }
  }, true);
}

const origRenderDiscoverShelves = renderDiscoverShelves;
renderDiscoverShelves = function guardedRenderDiscoverShelves(shelves) {
  const res = origRenderDiscoverShelves(shelves);
  const container = document.getElementById("discoverContent");
  if (!container || !Array.isArray(shelves)) return res;
  const cards = container.querySelectorAll(".discover-card");
  let idx = 0;
  shelves.forEach((shelf) => {
    (shelf?.items || []).forEach((item) => {
      const card = cards[idx++];
      const wrap = card?.querySelector(".discover-poster-wrap");
      if (wrap) attachNsfwBlur(wrap, item);
    });
  });
  return res;
};

const origQuickAddDiscoverItem = quickAddDiscoverItem;
quickAddDiscoverItem = async function guardedQuickAddDiscoverItem(item, btnEl) {
  const res = await origQuickAddDiscoverItem(item, btnEl);
  if (item?.isAdult) {
    const match = findExactDiscoverLibraryEntry(item);
    if (match) {
      match.isAdult = true;
      await persistEntries();
    }
  }
  return res;
};

const origRenderInRotation = renderInRotation;
renderInRotation = function guardedRenderInRotation() {
  if (typeof appPrefs !== "undefined" && appPrefs.hideNsfwFromRotation !== false) {
    const saved = entries;
    entries = saved.filter((x) => !isItemNsfw(x));
    try {
      return origRenderInRotation();
    } finally {
      entries = saved;
    }
  }
  return origRenderInRotation();
};

const origRenderUpNextQueue = renderUpNextQueue;
renderUpNextQueue = function guardedRenderUpNextQueue() {
  if (typeof appPrefs !== "undefined" && appPrefs.hideNsfwFromRotation !== false) {
    const saved = entries;
    entries = saved.filter((x) => !isItemNsfw(x));
    try {
      return origRenderUpNextQueue();
    } finally {
      entries = saved;
    }
  }
  return origRenderUpNextQueue();
};

const libSearchInput = document.getElementById("searchFilterInput");
const libSearchClearBtn = document.getElementById("librarySearchClearBtn");
libSearchInput?.addEventListener("input", () => {
  libSearchClearBtn?.classList.toggle("hidden", !(libSearchInput.value || "").length);
});
libSearchClearBtn?.addEventListener("click", () => {
  if (!libSearchInput) return;
  libSearchInput.value = "";
  libSearchClearBtn.classList.add("hidden");
  renderLibraryGrid();
});

const origSaveAppPrefsForV4030 = saveAppPrefs;
saveAppPrefs = function guardedSaveAppPrefsV4030(next) {
  const prevBlur = appPrefs?.blurNsfwPosters;
  const prevHideRot = appPrefs?.hideNsfwFromRotation;
  const prevLang = appPrefs?.titleLanguage || "english";
  const res = origSaveAppPrefsForV4030(next);
  const nextLang = appPrefs?.titleLanguage || "english";
  const langChanged = prevLang !== nextLang;
  if (langChanged) {
    const swapped = applyTitleLanguageToAllEntries(nextLang);
    if (swapped > 0) {
      renderAll();
      persistEntries({ silent: true });
    }
    const missing = entries.filter((it) => {
      if (!it || (it.category !== "Anime" && it.category !== "Comic")) return false;
      return nextLang === "romaji" ? !it.titleRomaji : !it.titleEnglish;
    });
    if (missing.length > 0 && !isSyncingTitles) {
      const langLabel = nextLang === "romaji" ? "Romaji" : "English";
      setTimeout(async () => {
        const ok = await showDarkDialog({
          title: `Fetch ${langLabel} Titles?`,
          message: `${missing.length} Anime/Comic title(s) in your library don't have a saved ${langLabel} title yet. Fetch them from AniList now?`,
          buttons: [
            { label: "Later", value: false, variant: "btn-secondary" },
            { label: `Fetch ${missing.length} Title(s)`, value: true, variant: "btn-primary" }
          ]
        });
        if (ok) await enrichAnimeComicTitles(missing, { lang: nextLang });
      }, 120);
    }
  }
  if (langChanged || prevBlur !== appPrefs?.blurNsfwPosters || prevHideRot !== appPrefs?.hideNsfwFromRotation) {
    renderAll();
    if (upNextVisible) renderUpNextQueue();
    if (discoverActive) {
      const q = (discSearchInput?.value || "").trim();
      if (q.length >= 2) runDiscoverSearch(q, currentDiscoverCategory);
      else loadAndRenderDiscover(currentDiscoverCategory, langChanged);
    }
  }
  return res;
};

/* ==========================================================
   v4.0.31 — Keyboard Dismiss, Tab-Aware Search & Quick NSFW Off
   ========================================================== */
function wireSearchKeyboardDismiss(inputEl, onSubmit) {
  if (!inputEl || inputEl.dataset.v4031DismissWired) return;
  inputEl.dataset.v4031DismissWired = "1";
  inputEl.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      if (typeof onSubmit === "function") onSubmit();
      inputEl.blur();
    }
  });
  inputEl.addEventListener("search", () => {
    if (typeof onSubmit === "function") onSubmit();
  });
}

wireSearchKeyboardDismiss(discSearchInput, () => {
  clearTimeout(discoverSearchTimer);
  const q = (discSearchInput?.value || "").trim();
  if (q.length >= 2) runDiscoverSearch(q, currentDiscoverCategory);
  else loadAndRenderDiscover(currentDiscoverCategory, false);
});

wireSearchKeyboardDismiss(libSearchInput, () => {
  renderLibraryGrid();
});

// Tab-aware search persistence: re-run active Discover query when switching tabs
document.querySelectorAll("#discoverCategoryTabs [data-discover-cat]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const nextCat = btn.dataset.discoverCat;
    const q = (discSearchInput?.value || "").trim();
    if (q.length >= 2) {
      clearTimeout(discoverSearchTimer);
      setTimeout(() => runDiscoverSearch(q, nextCat), 0);
    }
  });
});

// One-tap NSFW Off beside Discover search bar
const nsfwChipBtn = document.getElementById("discoverNsfwBadge");
if (nsfwChipBtn && !nsfwChipBtn.dataset.v4031Wired) {
  nsfwChipBtn.dataset.v4031Wired = "1";
  nsfwChipBtn.addEventListener("click", () => {
    pendingAppPrefs = { ...(pendingAppPrefs || appPrefs), nsfwMode: "off" };
    saveAppPrefs({ ...appPrefs, nsfwMode: "off" });
    showToast("NSFW turned off");
  });
}

// ===== Extras: Back gesture, quick rating, card badges, backup reminder =====
(() => {
  const $ = (id) => document.getElementById(id);
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };

  // 1. Swipe / browser Back closes the top open screen instead of leaving the app
  const screens = [
    ["ratePrompt", "ratePromptSkip"], ["linkIdModal", "closeLinkIdModalBtn"], ["dialogModal", null], ["pickerBackdrop", null],
    ["deleteConfirmBackdrop", "deleteSheetCancelBtn"], ["relationAddBackdrop", "relationAddCancelBtn"],
    ["bulkListBackdrop", "bulkListCancelBtn"], ["renameListModal", "closeRenameListBtn"],
    ["listTitlesModal", "closeListTitlesBtn"], ["entrySheetBackdrop", "closeEntrySheetBtn"],
    ["libraryFiltersModal", "closeLibraryFiltersBtn"], ["appearanceModal", "closeAppearanceBtn"], ["statsModal", "closeStatsBtn"],
    ["whNoteModal", "closeWhNoteBtn"], ["watchHistoryModal", "closeWatchHistoryBtn"],
    ["recapModal", "closeRecapBtn"], ["activityHubModal", "activityHubBackBtn"],
    ["installAppModal", "closeInstallAppBtn"], ["pickForMeModal", "closePickForMeBtn"], ["nuxWelcomeModal", "nuxSkipBtn"],
    ["tierSharePreviewModal", "closeTierSharePreviewBtn"], ["tierListModal", "closeTierListBtn"], ["calendarModal", "closeCalendarBtn"],
    ["listsModal", "closeListsBtn"], ["authModal", "closeAuthBtn"],
    ["discoverView", "mobileLibraryNavBtn"], ["bulkCancelBtn", "bulkCancelBtn"]
  ];
  const isOpen = (el) => {
    if (!el || el.classList.contains("hidden") || !el.getClientRects().length) return false;
    const s = getComputedStyle(el);
    return s.visibility !== "hidden" && s.opacity !== "0" && s.pointerEvents !== "none";
  };
  const openScreens = () => screens
    .map(([id, close], order) => ({ el: $(id), close, order }))
    .filter((x) => isOpen(x.el))
    .sort((a, b) => (Number(getComputedStyle(b.el).zIndex) || 0) - (Number(getComputedStyle(a.el).zIndex) || 0) || a.order - b.order);
  let guard = false;
  let ignorePop = false;
  let timer = 0;
  const sync = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const any = openScreens().length > 0;
      if (any && !guard) { history.pushState({ mtScreen: true }, ""); guard = true; }
      else if (!any && guard) { guard = false; ignorePop = true; history.back(); }
    }, 350);
  };
  window.addEventListener("popstate", () => {
    if (ignorePop) { ignorePop = false; sync(); return; }
    guard = false;
    const top = openScreens()[0];
    if (!top) return;
    const btn = top.close ? $(top.close)
      : [...top.el.querySelectorAll("button")].find((b) => /cancel|close|✕|×/i.test(`${b.textContent} ${b.id} ${b.getAttribute("aria-label") || ""}`));
    if (btn) btn.click(); else top.el.click();
    sync();
  });

  // 2. One-tap rating when a title is marked Completed
  const known = new Map();
  const seed = () => entries.forEach((e) => { if (!known.has(e.id)) known.set(e.id, e.status); });
  const askRating = (id) => {
    $("ratePrompt")?.remove();
    const wrap = document.createElement("div");
    wrap.id = "ratePrompt";
    wrap.innerHTML = `<div class="relation-add-sheet rate-box"><div class="delete-sheet-handle" aria-hidden="true"></div><div class="relation-add-header"><div class="relation-add-poster-wrap"><img class="relation-add-poster-img hidden" alt="" referrerpolicy="no-referrer" /><div class="relation-add-poster-fallback"></div></div><div class="relation-add-meta"><span class="relation-add-eyebrow">Completed</span><h3 class="relation-add-title"></h3><p class="relation-add-sub"></p></div></div><div class="rate-grid">${[1,2,3,4,5,6,7,8,9,10].map((n) => `<button type="button" class="relation-add-option" data-n="${n}">${n}</button>`).join("")}</div><button type="button" id="ratePromptSkip" class="btn btn-secondary btn-full">Skip</button></div>`;
    const done = entries.find((e) => e.id === id);
    wrap.querySelector("h3").textContent = done?.title || "";
    wrap.querySelector("p").textContent = `${done?.category || ""} · Rate it`;
    wrap.querySelector(".relation-add-poster-fallback").textContent = (done?.title || "?").charAt(0);
    if (done?.poster) {
      const img = wrap.querySelector("img");
      img.onload = () => { img.classList.remove("hidden"); wrap.querySelector(".relation-add-poster-fallback").classList.add("hidden"); };
      img.src = done.poster;
    }
    wrap.addEventListener("click", async (ev) => {
      const n = Number(ev.target.dataset?.n);
      if (!n && ev.target !== wrap && ev.target.id !== "ratePromptSkip") return;
      wrap.remove();
      const item = entries.find((e) => e.id === id);
      if (!n || !item) return;
      const prevRating = item.rating;
      const prevUpdatedAt = item.updatedAt;
      item.rating = n;
      item.updatedAt = Date.now();
      renderAll();
      const createdIds = await persistEntries();
      if (typeof showUndoToast === "function") {
        showUndoToast(`Rated ${typeof truncateToastTitle === "function" ? truncateToastTitle(item.title, 26) : item.title} ★ ${n}`, async () => {
          const target = entries.find((e) => e.id === id);
          if (!target) return;
          target.rating = prevRating;
          target.updatedAt = prevUpdatedAt || Date.now();
          if (typeof removeWatchHistoryEventsByIds === "function") removeWatchHistoryEventsByIds(createdIds);
          renderAll();
          await persistEntries({ silent: true });
        });
      }
    });
    document.body.appendChild(wrap);
  };
  const basePersist = persistEntries;
  persistEntries = async function (opts = {}) {
    const suppressPrompt = Boolean(opts && (opts.silent || opts.reason === "restore"));
    const done = suppressPrompt
      ? []
      : entries.filter((e) => e.status === "Completed" && known.has(e.id) && known.get(e.id) !== "Completed" && !Number(e.rating));
    entries.forEach((e) => known.set(e.id, e.status));
    if (done.length === 1) setTimeout(() => askRating(done[0].id), 500);
    return basePersist.apply(this, arguments);
  };
  const baseRender = renderAll;
  renderAll = function () { seed(); return baseRender.apply(this, arguments); };
  seed();

  // 3 + 4. Next episode, "Out now" unwatched episodes, movie release & New Season alert badges
  const NEXT_KEY = "media_tracker_next_ep_v3";
  const NEW_SEASON_KEY = "media_tracker_new_season_v1";
  const NEW_SEASON_TTL_MS = 7 * 864e5;
  const next = store.get(NEXT_KEY, {});
  const seasonState = store.get(NEW_SEASON_KEY, { checked: {}, dismissed: {} });
  if (!seasonState.checked) seasonState.checked = {};
  if (!seasonState.dismissed) seasonState.dismissed = {};
  const saveSeasonState = () => store.set(NEW_SEASON_KEY, seasonState);

  const getActiveNewSeasonAlert = (item) => {
    if (!item || normalizeStatusForCategory(item.status, item.category) !== "Completed") return null;
    if (!["Anime", "Series", "K-Drama"].includes(item.category)) return null;
    const rec = seasonState.checked[item.id];
    const alert = rec?.alert;
    if (!alert || !alert.alertKey) return null;
    if (seasonState.dismissed[alert.alertKey]) return null;
    if (alert.kind === "anime_sequel") {
      const alreadyOwned = Boolean(findMatchingEntry({
        title: alert.title,
        category: alert.category || "Anime",
        externalId: alert.externalId || ""
      }));
      if (alreadyOwned) return null;
    } else if (alert.kind === "tv_season") {
      const curSeason = Math.max(1, parseInt(item.season, 10) || 1);
      if (Number(alert.seasonNumber) <= curSeason) return null;
    }
    return alert;
  };

  const day = (ms) => new Date(ms).toLocaleDateString([], { day: "numeric", month: "short" });
  const badgeFor = (item) => {
    const now = Date.now();
    const normStatus = normalizeStatusForCategory(item.status, item.category);
    if (normStatus === "Watching") {
      const n = next[item.id];
      if (n) {
        const curEp = Math.max(0, parseInt(item.episode, 10) || 0);
        if (n.isAiring && item.category === "Anime" && Number(n.latestAiredEp) > curEp) {
          const diff = Number(n.latestAiredEp) - curEp;
          return { text: diff === 1 ? `Ep ${n.latestAiredEp} out` : `+${diff} new`, kind: "out" };
        }
        if (n.isAiring && (item.category === "Series" || item.category === "K-Drama") && Number(n.prevSeason) > 0 && Number(n.prevEpisode) > 0) {
          const curSeason = Math.max(1, parseInt(item.season, 10) || 1);
          if (Number(n.prevSeason) > curSeason) {
            return { text: `S${n.prevSeason} out`, kind: "out" };
          }
          if (Number(n.prevSeason) === curSeason && Number(n.prevEpisode) > curEp) {
            const diff = Number(n.prevEpisode) - curEp;
            return { text: diff === 1 ? `Ep ${n.prevEpisode} out` : `+${diff} new`, kind: "out" };
          }
        }
        if (n.airMs && n.airMs >= now) {
          const when = n.airMs - now < 6 * 864e5 ? new Date(n.airMs).toLocaleDateString([], { weekday: "short" }) : day(n.airMs);
          return {
            text: `${(n.label || "Next").replace(/^S\d+ /, "").replace("Next ep", "Next")} · ${when}`,
            kind: "next"
          };
        }
      }
      return null;
    }
    if (item.category === "Movie" && normStatus === "Plan to Watch") {
      const rel = parseReleaseDateMs(item.releaseDate);
      if (!rel) return null;
      if (rel > now) return { text: `Out ${day(rel)}`, kind: "next" };
      if (now - rel < 60 * 864e5) return { text: "Out now", kind: "out" };
    }
    if (normStatus === "Completed") {
      const alert = getActiveNewSeasonAlert(item);
      if (alert) {
        const label = alert.kind === "tv_season" && alert.seasonNumber ? `New S${alert.seasonNumber}` : "New season";
        return { text: label, kind: "season" };
      }
    }
    return null;
  };

  const decorate = () => {
    const entryMap = new Map(entries.map((e) => [String(e.id), e]));
    document.querySelectorAll(".grid-card[data-entry-id]").forEach((card) => {
      const item = entryMap.get(card.dataset.entryId);
      const badge = item ? badgeFor(item) : null;
      let el = card.querySelector(".mt-badge");
      if (!badge || !badge.text) { el?.remove(); return; }
      if (!el) { el = document.createElement("div"); el.className = "mt-badge"; (card.querySelector(".grid-poster-wrap") || card).appendChild(el); }
      const nextCls = badge.kind === "out" ? "mt-badge mt-badge-out" : badge.kind === "season" ? "mt-badge mt-badge-season" : "mt-badge";
      if (el.className !== nextCls) el.className = nextCls;
      if (el.textContent !== badge.text) el.textContent = badge.text;
    });
  };
  window.__mtRefreshCardBadges = decorate;

  // Render inline New Season banner inside Details sheet (matches native Details cards)
  const renderNewSeasonBanner = (item) => {
    const box = document.getElementById("detailsNewSeasonBanner");
    if (!box) return;
    const alert = getActiveNewSeasonAlert(item);
    if (!alert) {
      box.classList.add("hidden");
      box.innerHTML = "";
      return;
    }

    box.classList.remove("hidden");
    box.innerHTML = "";

    const top = document.createElement("div");
    top.className = "details-ns-top";

    const posterSrc = upgradePosterUrl(alert.poster || "");
    if (posterSrc) {
      const thumbWrap = document.createElement("div");
      thumbWrap.className = "details-ns-poster";
      const img = document.createElement("img");
      img.src = posterSrc;
      img.alt = alert.title || "";
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      img.onerror = () => thumbWrap.remove();
      thumbWrap.appendChild(img);
      top.appendChild(thumbWrap);
    }

    const copy = document.createElement("div");
    copy.className = "details-ns-copy";

    const eyebrow = document.createElement("span");
    eyebrow.className = "details-ns-eyebrow";
    eyebrow.textContent = "NEW SEASON";

    const titleEl = document.createElement("div");
    titleEl.className = "details-ns-title";
    titleEl.textContent = alert.kind === "tv_season"
      ? `Season ${alert.seasonNumber} available`
      : alert.title;

    const subEl = document.createElement("div");
    subEl.className = "details-ns-sub";
    if (alert.kind === "tv_season") {
      const parts = [];
      if (alert.totalEpisodes) parts.push(`${alert.totalEpisodes} eps`);
      if (alert.premiereDate) parts.push(`Premiered ${formatShortReleaseDate(alert.premiereDate) || alert.premiereDate}`);
      subEl.textContent = parts.join(" • ") || "Newer season detected on TVmaze";
    } else {
      const parts = [alert.statusLabel || "Sequel"];
      if (alert.year) parts.push(String(alert.year));
      if (alert.totalEpisodes) parts.push(`${alert.totalEpisodes} eps`);
      subEl.textContent = parts.filter(Boolean).join(" • ");
    }

    copy.append(eyebrow, titleEl, subEl);
    top.appendChild(copy);

    const actions = document.createElement("div");
    actions.className = "details-ns-actions";

    const actBtn = document.createElement("button");
    actBtn.type = "button";
    actBtn.className = "btn btn-primary btn-sm details-ns-btn";
    actBtn.textContent = alert.kind === "tv_season" ? `Start S${alert.seasonNumber}` : "+ Plan";
    actBtn.addEventListener("click", async () => {
      if (alert.kind === "tv_season") {
        const prev = { status: item.status, season: item.season, episode: item.episode, totalEpisodes: item.totalEpisodes, maxSeasons: item.maxSeasons, updatedAt: item.updatedAt };
        item.status = "Watching";
        item.season = Number(alert.seasonNumber);
        item.episode = 1;
        if (alert.totalEpisodes) item.totalEpisodes = Number(alert.totalEpisodes);
        if (!item.maxSeasons || Number(alert.seasonNumber) > Number(item.maxSeasons)) {
          item.maxSeasons = Number(alert.seasonNumber);
        }
        item.updatedAt = Date.now();
        box.classList.add("hidden");
        syncDetailsProgressCard(item);
        renderAll();
        decorate();
        const createdIds = await persistEntries();
        showUndoToast(`Started ${item.title} S${alert.seasonNumber}`, async () => {
          Object.assign(item, prev);
          if (typeof removeWatchHistoryEventsByIds === "function") removeWatchHistoryEventsByIds(createdIds);
          syncDetailsProgressCard(item);
          renderNewSeasonBanner(item);
          renderAll();
          decorate();
          await persistEntries({ silent: true });
        });
      } else {
        const newEntry = {
          id: `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          category: alert.category || "Anime",
          title: alert.title,
          poster: upgradePosterUrl(alert.poster || ""),
          externalId: alert.externalId || "",
          status: "Plan to Watch",
          season: 1,
          episode: alert.category === "Movie" ? 0 : 1,
          totalEpisodes: parsePositiveIntOrNull(alert.totalEpisodes),
          apiTotalEpisodes: parsePositiveIntOrNull(alert.totalEpisodes),
          maxSeasons: null,
          timestamp: "",
          notes: "",
          lists: [],
          releaseYear: alert.year ? String(alert.year) : "",
          createdAt: Date.now(),
          updatedAt: Date.now()
        };
        entries.unshift(newEntry);
        box.classList.add("hidden");
        renderAll();
        decorate();
        const createdIds = await persistEntries();
        showUndoToast(`Added "${newEntry.title}" to Plan to Watch`, async () => {
          entries = entries.filter((e) => e.id !== newEntry.id);
          if (typeof removeWatchHistoryEventsByIds === "function") removeWatchHistoryEventsByIds(createdIds);
          renderNewSeasonBanner(item);
          renderAll();
          decorate();
          await persistEntries({ silent: true });
        });
      }
    });

    const dismissBtn = document.createElement("button");
    dismissBtn.type = "button";
    dismissBtn.className = "btn btn-secondary btn-sm details-ns-btn";
    dismissBtn.textContent = "Dismiss";
    dismissBtn.addEventListener("click", () => {
      seasonState.dismissed[alert.alertKey] = Date.now();
      saveSeasonState();
      box.classList.add("hidden");
      decorate();
      showToast("Season alert dismissed");
    });

    actions.append(actBtn, dismissBtn);
    box.append(top, actions);
  };
  window.__mtRenderNewSeasonBanner = renderNewSeasonBanner;

  let fetching = false;
  const refreshNext = async () => {
    if (fetching || !navigator.onLine) return;
    fetching = true;
    try {
      const due = entries.filter((e) =>
        normalizeStatusForCategory(e.status, e.category) === "Watching" &&
        ["Anime", "Series", "K-Drama"].includes(e.category) &&
        !(next[e.id] && Date.now() - next[e.id].at < 12 * 36e5)
      ).slice(0, 20);
      if (due.length) {
        const dueAnime = due.filter((e) => e.category === "Anime");
        const aniBatch = dueAnime.length ? await fetchAniListBatchSchedules(dueAnime) : null;
        for (const item of due) {
          try {
            const r = item.category === "Anime"
              ? await fetchAnimeNextAiring(item, 0, aniBatch)
              : await fetchTVMazeNextAiring(item);
            next[item.id] = {
              at: Date.now(),
              airMs: r?.airMs || null,
              label: r?.label || "",
              isAiring: Boolean(r?.isAiring),
              latestAiredEp: r?.latestAiredEp ?? null,
              prevSeason: r?.prevSeason ?? null,
              prevEpisode: r?.prevEpisode ?? null
            };
          } catch {}
        }
        store.set(NEXT_KEY, next);
        decorate();
      }
    } finally {
      fetching = false;
    }
  };

  // Periodic New Season checker for Completed shows (batched AniList + light TVmaze)
  let checkingSeasons = false;
  const checkCompletedNewSeasons = async () => {
    if (checkingSeasons || !navigator.onLine) return;
    checkingSeasons = true;
    try {
      const now = Date.now();
      const dueCompleted = entries.filter((e) => {
        if (normalizeStatusForCategory(e.status, e.category) !== "Completed") return false;
        if (!["Anime", "Series", "K-Drama"].includes(e.category)) return false;
        const prev = seasonState.checked[e.id];
        return !(prev && now - prev.ts < NEW_SEASON_TTL_MS);
      });
      if (!dueCompleted.length) return;

      let changed = false;

      // 1. Batched AniList sequel check for linked Completed Anime (up to 50 in 1 query)
      const dueAnime = dueCompleted.filter((e) => e.category === "Anime").slice(0, 50);
      const aniMap = new Map();
      const malMap = new Map();
      const aniIds = [];
      const malIds = [];
      for (const item of dueAnime) {
        const { anilistId, malId } = getAnimeExternalIds(item);
        if (anilistId) { aniIds.push(anilistId); aniMap.set(anilistId, item); }
        else if (malId) { malIds.push(malId); malMap.set(malId, item); }
      }

      const runSequelBatch = async (ids, fieldName, lookupMap) => {
        const unique = [...new Set(ids)];
        if (!unique.length) return;
        const query = `query ($ids: [Int], $perPage: Int) {
          Page(page: 1, perPage: $perPage) {
            media(${fieldName}: $ids, type: ANIME) {
              id
              idMal
              relations {
                edges {
                  relationType
                  node {
                    id
                    idMal
                    type
                    format
                    status
                    episodes
                    seasonYear
                    startDate { year }
                    title { english romaji }
                    coverImage { large medium }
                  }
                }
              }
            }
          }
        }`;
        try {
          const res = await fetchWithTimeout("https://graphql.anilist.co", {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ query, variables: { ids: unique, perPage: unique.length } })
          }, 5500);
          if (!res.ok) return;
          const json = await res.json();
          const list = json?.data?.Page?.media || [];
          const seenKeys = new Set();
          for (const m of list) {
            const keyId = fieldName === "id_in" ? Number(m.id) : Number(m.idMal);
            const entry = lookupMap.get(keyId);
            if (!entry) continue;
            seenKeys.add(entry.id);
            const seqEdge = (m.relations?.edges || []).find((edge) => {
              const n = edge?.node;
              if (edge?.relationType !== "SEQUEL" || !n || n.type !== "ANIME") return false;
              const fmt = String(n.format || "").toUpperCase();
              if (fmt === "MUSIC" || fmt === "SPECIAL") return false;
              const st = String(n.status || "").toUpperCase();
              return st === "RELEASING" || st === "NOT_YET_RELEASED" || st === "FINISHED";
            });
            let alert = null;
            if (seqEdge?.node) {
              const n = seqEdge.node;
              const isMovie = String(n.format || "").toUpperCase() === "MOVIE";
              const seqTitle = n.title?.english || n.title?.romaji || "";
              const seqExtId = n.idMal ? `mal_${n.idMal}` : `anilist_${n.id}`;
              const alertKey = `anilist_seq_${n.id}`;
              if (seqTitle && !seasonState.dismissed[alertKey]) {
                alert = {
                  alertKey,
                  kind: "anime_sequel",
                  title: seqTitle,
                  category: isMovie ? "Movie" : "Anime",
                  externalId: seqExtId,
                  poster: upgradePosterUrl(n.coverImage?.large || n.coverImage?.medium || ""),
                  totalEpisodes: !isMovie && Number(n.episodes) > 0 ? Number(n.episodes) : null,
                  statusLabel: formatAniListStatus(n.status) || "Sequel",
                  year: n.seasonYear || n.startDate?.year || ""
                };
              }
            }
            seasonState.checked[entry.id] = { ts: now, alert };
            changed = true;
          }
          // Mark remaining matched IDs that returned no relations so we don't re-hit immediately
          for (const [, entry] of lookupMap) {
            if (!seenKeys.has(entry.id)) {
              seasonState.checked[entry.id] = { ts: now, alert: null };
              changed = true;
            }
          }
        } catch {}
      };

      await runSequelBatch(aniIds, "id_in", aniMap);
      await runSequelBatch(malIds, "idMal_in", malMap);

      // 2. Light TVmaze season-count check for linked Completed Series / K-Drama (up to 6 per session)
      const dueTv = dueCompleted.filter((e) =>
        (e.category === "Series" || e.category === "K-Drama") &&
        String(e.externalId || "").startsWith("tvmaze_")
      ).slice(0, 6);
      for (const item of dueTv) {
        const tvId = String(item.externalId).replace("tvmaze_", "");
        try {
          const r = await fetchWithTimeout(`https://api.tvmaze.com/shows/${encodeURIComponent(tvId)}/seasons`, {}, 4000);
          if (!r.ok) continue;
          const seasons = await r.json();
          const curSeason = Math.max(1, parseInt(item.season, 10) || 1);
          const newer = (Array.isArray(seasons) ? seasons : [])
            .filter((s) => Number(s.number) > curSeason && (s.premiereDate || Number(s.episodeOrder) > 0))
            .sort((a, b) => Number(a.number) - Number(b.number))[0];
          let alert = null;
          if (newer) {
            const alertKey = `tvmaze_${tvId}_s${newer.number}`;
            if (!seasonState.dismissed[alertKey]) {
              alert = {
                alertKey,
                kind: "tv_season",
                seasonNumber: Number(newer.number),
                totalEpisodes: Number(newer.episodeOrder) > 0 ? Number(newer.episodeOrder) : null,
                premiereDate: newer.premiereDate || "",
                title: `Season ${newer.number}`
              };
            }
          }
          seasonState.checked[item.id] = { ts: now, alert };
          changed = true;
        } catch {}
      }

      if (changed) {
        saveSeasonState();
        decorate();
        if (activeDetailsItemId && !entryDetailsView.classList.contains("hidden")) {
          const curItem = entries.find((e) => e.id === activeDetailsItemId);
          if (curItem) renderNewSeasonBanner(curItem);
        }
      }
    } finally {
      checkingSeasons = false;
    }
  };

  // 5. Monthly backup reminder
  const BACKUP_KEY = "media_tracker_backup_v1";
  const backup = store.get(BACKUP_KEY, {});
  if (!backup.since) { backup.since = Date.now(); store.set(BACKUP_KEY, backup); }
  ["exportBtn", "accountExportBtn"].forEach((id) => $(id)?.addEventListener("click", () => {
    backup.last = Date.now(); store.set(BACKUP_KEY, backup); $("backupNudge")?.remove();
  }));
  const remind = () => {
    const due = Date.now() - (backup.last || backup.since) > (backup.last ? 30 : 7) * 864e5;
    if (!due || entries.length < 5 || Date.now() < (backup.snooze || 0) || openScreens().length || $("backupNudge")) return;
    const bar = document.createElement("div");
    bar.id = "backupNudge";
    bar.innerHTML = `<span>Time to back up your library</span><button type="button" data-a="export">Export</button><button type="button" data-a="later">Later</button>`;
    bar.addEventListener("click", (ev) => {
      const a = ev.target.dataset?.a;
      if (!a) return;
      if (a === "export") $("exportBtn")?.click();
      else { backup.snooze = Date.now() + 7 * 864e5; store.set(BACKUP_KEY, backup); }
      bar.remove();
    });
    document.body.appendChild(bar);
  };

  // Watch only the screens (and what wraps them) plus the library grid
  history.scrollRestoration = "manual";
  const watcher = new MutationObserver(sync);
  const watched = new Set();
  screens.forEach(([id]) => {
    for (let el = $(id); el && el !== document.body; el = el.parentElement) watched.add(el);
  });
  watched.forEach((el) => watcher.observe(el, { attributes: true, attributeFilter: ["class", "style"] }));
  watcher.observe(document.body, { childList: true, attributes: true, attributeFilter: ["class"] });
  const grid = document.querySelector(".grid-card")?.parentElement || document.querySelector(".poster-grid");
  if (grid) new MutationObserver(decorate).observe(grid, { childList: true });
  decorate();
  setTimeout(() => { refreshNext(); remind(); }, 4000);
  setTimeout(() => { checkCompletedNewSeasons(); }, 6500);
})();

// ==========================================================
// v4.0.56 — Watch History Foundation (localStorage timeline)
// ==========================================================
const WATCH_HISTORY_KEY = "media_tracker_watch_history_v1";
const WATCH_HISTORY_MAX = 1000;
let activeWatchHistoryFilter = "All";
let activeWatchHistoryNotesOnly = false;
let activeWatchHistoryShowAdded = false;
let activeWatchHistorySearch = "";

function loadWatchHistory() {
  try {
    const raw = JSON.parse(localStorage.getItem(WATCH_HISTORY_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveWatchHistory(list) {
  try {
    localStorage.setItem(WATCH_HISTORY_KEY, JSON.stringify(list.slice(0, WATCH_HISTORY_MAX)));
  } catch {}
}

function appendWatchHistoryEvent(item, meta = {}) {
  if (!item) return null;
  const list = loadWatchHistory();
  const snapPoster = upgradePosterUrl(meta.poster || item.poster || "");
  const entry = {
    id: `wh_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    entryId: String(item.id),
    title: String(item.title || "Untitled"),
    category: String(item.category || "Anime"),
    poster: snapPoster,
    delta: Number(meta.delta) || 1,
    episodeAfter: Number(meta.episodeAfter) || 1,
    statusAfter: String(meta.statusAfter || item.status || ""),
    kind: String(meta.kind || "progress"),
    note: String(meta.note || ""),
    at: Date.now(),
    prevSnapshot: meta.prevSnapshot || null
  };
  list.unshift(entry);
  saveWatchHistory(list);
  return entry;
}

function removeWatchHistoryEvent(eventId) {
  const targetId = String(eventId ?? "");
  const list = loadWatchHistory();
  const next = list.filter((e) => String(e?.id ?? "") !== targetId);
  saveWatchHistory(next);
  return next;
}

function formatHistoryDay(ms) {
  const d = new Date(ms);
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const yest = new Date(now.getTime() - 864e5);
  const yestKey = `${yest.getFullYear()}-${yest.getMonth()}-${yest.getDate()}`;
  const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  if (key === todayKey) return "Today";
  if (key === yestKey) return "Yesterday";
  return d.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
}

function findEntryForHistory(ev) {
  if (!ev || !Array.isArray(entries)) return null;
  const byId = entries.find((e) => String(e.id) === String(ev.entryId));
  if (byId) return byId;
  const norm = normalizeTitle(ev.title);
  return entries.find((e) => e.category === ev.category && normalizeTitle(e.title) === norm) || null;
}

function openHistoryItemDetails(ev) {
  const entry = findEntryForHistory(ev);
  if (!entry) {
    showToast("Title is no longer in your library");
    return;
  }
  const prevReturn = returnToAccountFromHistory;
  if (typeof rememberModalReturn === "function") {
    rememberModalReturn("watchHistoryModal", () => openWatchHistoryModal(prevReturn));
  }
  returnToAccountFromHistory = false;
  document.getElementById("watchHistoryModal")?.classList.add("hidden");
  if (typeof syncModalScrollState === "function") syncModalScrollState();
  openDetailsSheet(entry);
}

function createWhThumbEl(entry, category, title, fallbackPoster = "") {
  const safePoster = entry?.poster ? upgradePosterUrl(entry.poster) : (fallbackPoster ? upgradePosterUrl(fallbackPoster) : "");
  const makeFallback = () => {
    const fb = document.createElement("div");
    fb.className = "wh-thumb wh-thumb-fallback";
    fb.textContent = (String(title || category || "?").trim().charAt(0) || "?").toUpperCase();
    return fb;
  };
  if (!safePoster) return makeFallback();
  const img = document.createElement("img");
  img.className = "wh-thumb";
  img.src = safePoster;
  img.alt = "";
  img.loading = "lazy";
  img.referrerPolicy = "no-referrer";
  img.onerror = () => img.replaceWith(makeFallback());
  return img;
}

function formatHistoryRowLabel(ev) {
  const isMovie = ev.category === "Movie";
  const unit = isReadingCategory(ev.category) ? "Ch" : "Ep";
  const rawNote = String(ev.note || "").trim();
  const sameEpArrow = rawNote.match(/^(?:Ep|Ch)\s+(\d+)\s*→\s*\1$/i);
  if (ev.kind === "completed") {
    if (isMovie) return "Completed";
    return ev.episodeAfter ? `Completed · ${unit} ${ev.episodeAfter}` : "Completed";
  }
  if (ev.kind === "added") {
    return rawNote || "Added to library";
  }
  if (ev.kind === "rated") {
    return rawNote || "Rated";
  }
  if (ev.kind === "deleted") {
    return rawNote || "Removed from library";
  }
  if (ev.kind === "restored") {
    return rawNote || "Restored";
  }
  if (sameEpArrow) {
    return `${unit} ${sameEpArrow[1]} · Updated`;
  }
  if (rawNote) {
    const arrowMatch = rawNote.match(/^(Ep|Ch)\s+(\d+)\s*→\s*(\d+)$/i);
    if (arrowMatch) {
      const fromN = Number(arrowMatch[2]);
      const toN = Number(arrowMatch[3]);
      if (toN > fromN) {
        const diff = toN - fromN;
        return diff === 1 ? `${arrowMatch[1]} ${toN}` : `${arrowMatch[1]} ${fromN + 1}–${toN} (+${diff})`;
      }
      if (toN < fromN) {
        return `Edited · ${arrowMatch[1]} ${fromN} → ${toN}`;
      }
    }
    return rawNote;
  }
  return isMovie ? "Watched" : `${unit} ${ev.episodeAfter}`;
}

function formatHistoryBatchMeta(chunk) {
  const newest = chunk.events[0];
  const oldest = chunk.events[chunk.events.length - 1];
  const isMovie = chunk.category === "Movie";
  const unit = isReadingCategory(chunk.category) ? "Ch" : "Ep";
  const unitWord = isReadingCategory(chunk.category) ? "ch" : "ep";
  const hasCompleted = chunk.events.some((e) => e.kind === "completed");
  const hasRewatch = chunk.events.some((e) => e.kind === "rewatch");
  const deltaSum = chunk.events.reduce((s, e) => s + (Number(e.delta) > 0 ? Number(e.delta) : 0), 0);
  const startEp = Number(oldest.episodeAfter) || 1;
  const endEp = Number(newest.episodeAfter) || 1;

  let pillText = `${chunk.events.length} updates`;
  let pillClass = "wh-batch-pill";
  let subDetail = "";

  if (hasCompleted) {
    pillText = "Completed";
    pillClass = "wh-batch-pill is-completed";
    subDetail = isMovie ? "Finished" : `Finished at ${unit} ${endEp}`;
  } else if (!isMovie && endEp > startEp) {
    const count = deltaSum > 0 ? deltaSum : (endEp - startEp);
    pillText = `+${count} ${unitWord}${count === 1 ? "" : "s"}`;
    const firstWatched = oldest.prevSnapshot && Number(oldest.prevSnapshot.episode) < startEp
      ? Number(oldest.prevSnapshot.episode) + 1
      : startEp;
    subDetail = firstWatched < endEp ? `${unit} ${firstWatched}–${endEp}` : `${unit} ${endEp}`;
  } else if (!isMovie && endEp < startEp) {
    pillText = `${chunk.events.length} edits`;
    subDetail = `Adjusted to ${unit} ${endEp}`;
  } else if (!isMovie) {
    const ratedEv = chunk.events.find((e) => e.kind === "rated" || /Rated ★/.test(String(e.note || "")));
    const statusEv = chunk.events.find((e) => /→/.test(String(e.note || "")) && !/^(?:Ep|Ch)\s+\d+\s*→\s*\d+$/.test(String(e.note || "")));
    if (ratedEv) {
      subDetail = `${unit} ${endEp} · Rated`;
    } else if (statusEv) {
      subDetail = `${unit} ${endEp} · Status updated`;
    } else {
      subDetail = `${unit} ${endEp} · Updated`;
    }
  } else {
    subDetail = "Updated";
  }

  if (hasRewatch && !hasCompleted) {
    subDetail += " · Rewatch";
  }
  return { pillText, pillClass, subDetail };
}

function renderWatchHistoryModal() {
  const modal = document.getElementById("watchHistoryModal");
  const filtersEl = document.getElementById("watchHistoryFilters");
  const bodyEl = document.getElementById("watchHistoryBody");
  if (!modal || !filtersEl || !bodyEl) return;

  const esc = (s) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const list = loadWatchHistory();
  const cats = ["All", ...Array.from(new Set(list.map((x) => x.category).filter(Boolean)))];
  if (!cats.includes(activeWatchHistoryFilter)) {
    activeWatchHistoryFilter = "All";
  }

  const showAddedBtnHtml = `<button type="button" class="wh-chip wh-toggle-chip ${activeWatchHistoryShowAdded ? "is-active" : ""}" id="whShowAddedToggle" aria-pressed="${String(activeWatchHistoryShowAdded)}">Show added</button>`;
  const notesBtnHtml = `<button type="button" class="wh-chip wh-toggle-chip wh-notes-only-chip ${activeWatchHistoryNotesOnly ? "is-active" : ""}" id="whNotesOnlyToggle" aria-pressed="${String(activeWatchHistoryNotesOnly)}">Notes only</button>`;
  filtersEl.innerHTML = cats.map((c) => {
    const active = c === activeWatchHistoryFilter;
    return `<button type="button" class="wh-chip ${active ? "is-active" : ""}" data-wh-cat="${esc(c)}">${esc(c)}</button>`;
  }).join("") + showAddedBtnHtml + notesBtnHtml;

  filtersEl.querySelectorAll("[data-wh-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeWatchHistoryFilter = btn.dataset.whCat || "All";
      renderWatchHistoryModal();
    });
  });
  filtersEl.querySelector("#whShowAddedToggle")?.addEventListener("click", () => {
    activeWatchHistoryShowAdded = !activeWatchHistoryShowAdded;
    renderWatchHistoryModal();
  });
  filtersEl.querySelector("#whNotesOnlyToggle")?.addEventListener("click", () => {
    activeWatchHistoryNotesOnly = !activeWatchHistoryNotesOnly;
    renderWatchHistoryModal();
  });

  const q = activeWatchHistorySearch.trim().toLowerCase();
  let filtered = list;
  if (!activeWatchHistoryShowAdded) {
    filtered = filtered.filter((x) => x.kind !== "added");
  }
  if (activeWatchHistoryFilter !== "All") {
    filtered = filtered.filter((x) => x.category === activeWatchHistoryFilter);
  }
  if (activeWatchHistoryNotesOnly) {
    filtered = filtered.filter((x) => (x.userNote && x.userNote.trim()) || x.miniRating != null);
  }
  if (q) {
    filtered = filtered.filter((x) => {
      const hay = `${x.title || ""} ${x.category || ""} ${x.userNote || ""} ${x.note || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }

  if (!filtered.length) {
    if (q) {
      bodyEl.innerHTML = `<div class="wh-empty">No history entries match “${esc(activeWatchHistorySearch.trim())}”.</div>`;
    } else if (activeWatchHistoryNotesOnly) {
      bodyEl.innerHTML = `<div class="wh-empty">No journal notes yet. Tap <strong>Note</strong> on any session to save a thought or mini-rating.</div>`;
    } else if (list.length && !activeWatchHistoryShowAdded) {
      bodyEl.innerHTML = `<div class="wh-empty">No watch sessions yet. Tap <strong>+1</strong> on any title to log progress, or toggle <strong>Show added</strong> to view additions.</div>`;
    } else {
      bodyEl.innerHTML = `<div class="wh-empty">No watch activity logged yet. Tap <strong>+1</strong> on any card to start your timeline.</div>`;
    }
    return;
  }

  const groups = new Map();
  filtered.forEach((ev) => {
    const dayLabel = formatHistoryDay(ev.at);
    if (!groups.has(dayLabel)) groups.set(dayLabel, []);
    groups.get(dayLabel).push(ev);
  });

  bodyEl.innerHTML = "";
  groups.forEach((items, dayLabel) => {
    const section = document.createElement("div");
    section.className = "wh-day-group";
    const heading = document.createElement("div");
    heading.className = "wh-day-label";
    heading.textContent = dayLabel;
    section.appendChild(heading);

    const chunks = [];
    items.forEach((ev) => {
      const prev = chunks[chunks.length - 1];
      if (
        !activeWatchHistoryNotesOnly &&
        !q &&
        prev &&
        prev.entryId === String(ev.entryId) &&
        prev.category === ev.category
      ) {
        prev.events.push(ev);
      } else {
        chunks.push({ entryId: String(ev.entryId), category: ev.category, title: ev.title, events: [ev] });
      }
    });

    const renderWhRow = (ev, container, isInsideBatch = false) => {
      const row = document.createElement("div");
      row.className = isInsideBatch ? "wh-row wh-row-nested" : "wh-row wh-row-card";
      const entryMatch = findEntryForHistory(ev);
      const timeStr = new Date(ev.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const labelText = formatHistoryRowLabel(ev);
      const badge = ev.kind === "rewatch" ? " · Rewatch" : "";
      const isCompleted = ev.kind === "completed";
      const hasJournal = Boolean((ev.userNote && ev.userNote.trim()) || ev.miniRating != null);

      if (!isInsideBatch) {
        const thumb = createWhThumbEl(entryMatch, ev.category, ev.title, ev.poster || "");
        row.appendChild(thumb);
      }

      const meta = document.createElement("div");
      meta.className = "wh-row-main";
      const safeUserNote = esc(ev.userNote || "");
      const ratingPill = ev.miniRating != null ? `<span class="wh-mini-rating">★ ${esc(ev.miniRating)}/10</span>` : "";
      const donePill = isCompleted ? `<span class="wh-status-pill is-completed">Completed</span>` : "";
      meta.innerHTML = `
        <div class="wh-row-title-line">
          <span class="wh-row-title">${esc(ev.title)}</span>
          ${donePill}${ratingPill}
        </div>
        <div class="wh-row-sub">${esc(ev.category)} · ${esc(labelText)}${badge} · ${timeStr}</div>
        ${safeUserNote ? `<div class="wh-row-note">“${safeUserNote}”</div>` : ""}
      `;

      const actionsWrap = document.createElement("div");
      actionsWrap.className = "wh-row-actions";

      const noteBtn = document.createElement("button");
      noteBtn.type = "button";
      noteBtn.className = `btn btn-secondary btn-sm wh-note-btn${hasJournal ? " has-note" : ""}`;
      noteBtn.textContent = hasJournal ? "Edit" : "Note";
      noteBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openWhNoteModal(ev, labelText);
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "wh-row-remove-btn";
      delBtn.setAttribute("aria-label", `Remove ${ev.title} log from history`);
      delBtn.title = "Remove log";
      delBtn.textContent = "×";
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const snapshot = { ...ev };
        removeWatchHistoryEvent(ev.id);
        renderWatchHistoryModal();
        if (typeof renderActivityHubRecent === "function") {
          try { renderActivityHubRecent(); } catch {}
        }
        if (typeof showUndoToast === "function") {
          showUndoToast(`Removed "${ev.title}" log`, () => {
            const cur = loadWatchHistory();
            if (!cur.some((x) => String(x.id) === String(snapshot.id))) {
              cur.push(snapshot);
              cur.sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0));
              saveWatchHistory(cur);
              renderWatchHistoryModal();
              if (typeof renderActivityHubRecent === "function") {
                try { renderActivityHubRecent(); } catch {}
              }
            }
          });
        }
      });

      actionsWrap.append(noteBtn, delBtn);
      row.append(meta, actionsWrap);

      if (entryMatch) {
        row.classList.add("is-clickable");
        row.addEventListener("click", () => openHistoryItemDetails(ev));
      }
      container.appendChild(row);
    };

    chunks.forEach((chunk) => {
      if (chunk.events.length <= 1) {
        renderWhRow(chunk.events[0], section, false);
      } else {
        const details = document.createElement("details");
        details.className = "wh-batch-group";
        const newest = chunk.events[0];
        const entryMatch = findEntryForHistory(newest);
        const batchMeta = formatHistoryBatchMeta(chunk);
        const timeStr = new Date(newest.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        const latestJournal = chunk.events.find((e) => (e.userNote && e.userNote.trim()) || e.miniRating != null);

        const summary = document.createElement("summary");
        summary.className = "wh-batch-summary";

        const thumb = createWhThumbEl(entryMatch, chunk.category, chunk.title, newest?.poster || "");
        if (entryMatch) {
          thumb.classList.add("wh-thumb-link");
          thumb.title = `Open ${chunk.title}`;
          thumb.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            openHistoryItemDetails(newest);
          });
        }

        const main = document.createElement("div");
        main.className = "wh-row-main";
        const ratingPill = latestJournal?.miniRating != null
          ? `<span class="wh-mini-rating">★ ${esc(latestJournal.miniRating)}/10</span>`
          : "";
        const notePreview = latestJournal?.userNote?.trim()
          ? `<div class="wh-row-note">“${esc(latestJournal.userNote.trim())}”</div>`
          : "";
        main.innerHTML = `
          <div class="wh-row-title-line">
            <span class="wh-row-title">${esc(chunk.title)}</span>
            <span class="${batchMeta.pillClass}">${esc(batchMeta.pillText)}</span>
            ${ratingPill}
          </div>
          <div class="wh-row-sub">${esc(chunk.category)} · ${esc(batchMeta.subDetail)} · ${timeStr}</div>
          ${notePreview}
        `;

        const chevron = document.createElement("span");
        chevron.className = "wh-batch-chevron";
        chevron.textContent = "▾";

        summary.append(thumb, main, chevron);
        details.appendChild(summary);

        const inner = document.createElement("div");
        inner.className = "wh-batch-items";
        chunk.events.forEach((ev) => renderWhRow(ev, inner, true));
        details.appendChild(inner);
        section.appendChild(details);
      }
    });

    bodyEl.appendChild(section);
  });
}

let returnToAccountFromHistory = false;

function openWatchHistoryModal(fromAccount = false) {
  if (typeof closeToolsMenu === "function") closeToolsMenu();
  returnToAccountFromHistory = fromAccount === true;
  const modal = document.getElementById("watchHistoryModal");
  if (!modal) return;
  renderWatchHistoryModal();
  modal.classList.remove("hidden");
  if (typeof syncModalScrollState === "function") syncModalScrollState();
}

function closeWatchHistoryModal() {
  const modal = document.getElementById("watchHistoryModal");
  if (!modal) return;
  modal.classList.add("hidden");
  if (returnToAccountFromHistory) {
    returnToAccountFromHistory = false;
    const acctModal = document.getElementById("authModal");
    if (acctModal) {
      if (typeof renderAccountModal === "function") renderAccountModal();
      acctModal.classList.remove("hidden");
    }
  }
  if (typeof syncModalScrollState === "function") syncModalScrollState();
}

(() => {
  document.getElementById("openWatchHistoryBtn")?.addEventListener("click", () => openWatchHistoryModal(false));
  document.getElementById("acctOpenHistoryBtn")?.addEventListener("click", () => {
    document.getElementById("authModal")?.classList.add("hidden");
    openWatchHistoryModal(true);
  });
  ["closeWatchHistoryBtn", "doneWatchHistoryBtn", "watchHistoryBackBtn"].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", closeWatchHistoryModal);
  });
  document.getElementById("watchHistoryModal")?.addEventListener("click", (ev) => {
    if (ev.target.id === "watchHistoryModal") closeWatchHistoryModal();
  });
  document.getElementById("clearWatchHistoryBtn")?.addEventListener("click", async () => {
    const ok = typeof showDarkDialog === "function"
      ? await showDarkDialog({
          title: "Clear Watch History?",
          message: "This will remove all Watch History entries on this device. Your library titles and progress will not be affected.",
          buttons: [
            { label: "Cancel", value: false, variant: "btn-secondary" },
            { label: "Clear All", value: true, variant: "btn-danger" }
          ]
        })
      : false;
    if (!ok) return;
    saveWatchHistory([]);
    renderWatchHistoryModal();
    showToast("Watch history cleared");
  });

  const whSearchInput = document.getElementById("watchHistorySearchInput");
  const whSearchClear = document.getElementById("watchHistorySearchClearBtn");
  if (whSearchInput) {
    whSearchInput.addEventListener("input", () => {
      activeWatchHistorySearch = whSearchInput.value || "";
      whSearchClear?.classList.toggle("hidden", !activeWatchHistorySearch.length);
      renderWatchHistoryModal();
    });
    whSearchInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        whSearchInput.blur();
      }
    });
  }
  whSearchClear?.addEventListener("click", () => {
    activeWatchHistorySearch = "";
    if (whSearchInput) whSearchInput.value = "";
    whSearchClear.classList.add("hidden");
    renderWatchHistoryModal();
  });
})();

function truncateToastTitle(title, maxLen = 28) {
  const s = String(title || "").trim();
  if (s.length <= maxLen) return s;
  return s.slice(0, maxLen - 1).trimEnd() + "…";
}

// ==========================================================
// v4.1.18 — Central State-Diff Watch History Logger (Single Source of Truth)
// ==========================================================
let _whPrevSnapshotMap = null;
let _whSuppressDiff = false;
let _whSkipNextDiff = false;
let _whRestoreIds = new Set();

function _whBuildSnapshotMap() {
  const m = new Map();
  if (!Array.isArray(entries)) return m;
  entries.forEach((e) => {
    if (!e || e.id == null) return;
    m.set(String(e.id), {
      title: String(e.title || "Untitled"),
      category: String(e.category || "Anime"),
      status: String(e.status || ""),
      episode: e.category === "Movie" ? 1 : (Number(e.episode) || 0),
      season: Number(e.season) || 1,
      rating: e.rating == null ? "" : String(e.rating),
      timestamp: String(e.timestamp || "").trim(),
      rewatches: Number(e.rewatches || e.rewatchCount || 0),
      updatedAt: e.updatedAt || Date.now()
    });
  });
  return m;
}

function resetWhBaseline() {
  _whPrevSnapshotMap = _whBuildSnapshotMap();
}

function removeWatchHistoryEventsByIds(ids) {
  if (!Array.isArray(ids) || !ids.length) return;
  const idSet = new Set(ids.filter(Boolean).map(String));
  if (!idSet.size) return;
  const list = loadWatchHistory();
  saveWatchHistory(list.filter((e) => !idSet.has(String(e.id))));
}

function _whDiffAndLog(opts = {}) {
  const createdIds = [];
  if (_whSuppressDiff || _whSkipNextDiff || opts.silent || typeof appendWatchHistoryEvent !== "function") {
    _whSkipNextDiff = false;
    _whRestoreIds.clear();
    _whPrevSnapshotMap = _whBuildSnapshotMap();
    return createdIds;
  }
  if (_whPrevSnapshotMap === null) {
    _whPrevSnapshotMap = _whBuildSnapshotMap();
    return createdIds;
  }

  const currentMap = _whBuildSnapshotMap();
  const isRestore = opts.reason === "restore";

  // 1. Additions & Restores
  entries.forEach((item) => {
    if (!item || item.id == null) return;
    const id = String(item.id);
    const prev = _whPrevSnapshotMap.get(id);
    const curEp = item.category === "Movie" ? 1 : (Number(item.episode) || 0);
    const curRating = item.rating == null ? "" : String(item.rating);
    const curTs = String(item.timestamp || "").trim();

    if (!prev) {
      const restored = isRestore || _whRestoreIds.has(id);
      const kind = restored ? "restored" : "added";
      const note = restored
        ? `Restored · ${item.status || "Unknown"}`
        : `Added · ${item.status || "Plan to Watch"}`;
      const ev = appendWatchHistoryEvent(item, {
        delta: 0,
        episodeAfter: curEp,
        statusAfter: item.status,
        kind,
        note,
        prevSnapshot: null
      });
      if (ev?.id) createdIds.push(ev.id);
      return;
    }

    const notes = [];
    const curSeason = Number(item.season) || 1;
    const prevSeason = Number(prev.season) || 1;
    const statusChanged = String(item.status || "") !== prev.status;
    const seasonChanged = item.category !== "Movie" && !isReadingCategory(item.category) && curSeason !== prevSeason;
    const epChanged = item.category !== "Movie" && curEp !== prev.episode;
    const ratingChanged = curRating !== prev.rating && curRating !== "";
    const tsChanged = curTs !== prev.timestamp && curTs !== "";
    const prevRewatch = Number(prev.rewatches || 0);
    const curRewatch = Number(item.rewatches || item.rewatchCount || 0);
    const rewatchChanged = curRewatch > prevRewatch;
    const isRewatch = rewatchChanged || (prev.status === "Completed" && (epChanged || seasonChanged || statusChanged) && item.status !== "Plan to Watch");

    if (statusChanged) {
      notes.push(`${prev.status || "None"} → ${item.status || "None"}`);
    }
    if (seasonChanged) {
      notes.push(`S${prevSeason} → S${curSeason}`);
    }
    if (epChanged) {
      const unit = isReadingCategory(item.category) ? "Ch" : "Ep";
      notes.push(`${unit} ${prev.episode} → ${curEp}`);
    }
    if (rewatchChanged) {
      notes.push(`Rewatch ×${curRewatch}`);
    }
    if (ratingChanged) {
      notes.push(`Rated ★ ${curRating}`);
    }
    if (tsChanged) {
      notes.push(`Timestamp · ${curTs}`);
    }

    if (notes.length) {
      let kind = "edited";
      let delta = 0;
      if (item.status === "Completed" && prev.status !== "Completed") {
        kind = "completed";
        delta = item.category === "Movie" ? 1 : (epChanged ? Math.max(1, curEp - prev.episode) : 1);
      } else if (isRewatch) {
        kind = "rewatch";
        delta = item.category === "Movie" ? 1 : Math.max(1, epChanged ? curEp - prev.episode : 1);
      } else if (epChanged || seasonChanged) {
        kind = "progress";
        delta = epChanged ? Math.max(0, curEp - prev.episode) : 0;
      } else if (ratingChanged && !statusChanged && !epChanged && !seasonChanged && !tsChanged && !rewatchChanged) {
        kind = "rated";
        delta = 0;
      }

      const ev = appendWatchHistoryEvent(item, {
        delta,
        episodeAfter: curEp,
        statusAfter: item.status,
        kind,
        note: notes.join(" · "),
        prevSnapshot: {
          status: prev.status,
          season: prev.season,
          episode: prev.episode,
          rating: prev.rating === "" ? null : Number(prev.rating),
          timestamp: prev.timestamp,
          updatedAt: prev.updatedAt
        }
      });
      if (ev?.id) createdIds.push(ev.id);
    }
  });

  // 2. Deletions
  _whPrevSnapshotMap.forEach((prev, id) => {
    if (!currentMap.has(id)) {
      const fakeItem = { id, title: prev.title, category: prev.category, status: prev.status };
      const ev = appendWatchHistoryEvent(fakeItem, {
        delta: 0,
        episodeAfter: prev.episode,
        statusAfter: prev.status,
        kind: "deleted",
        note: `Deleted · ${prev.status || "Unknown"}`,
        prevSnapshot: null
      });
      if (ev?.id) createdIds.push(ev.id);
    }
  });

  _whRestoreIds.clear();
  _whPrevSnapshotMap = currentMap;
  return createdIds;
}

// v4.1.0: baseline seeded lazily on first non-empty persistEntries() call

// ==========================================================
// v4.1.0 — Streaks, Goals, Recaps, Share Card & Where to Watch
// ==========================================================
const WTW_REGION_KEY = "media_tracker_wtw_region_v1";
const WEEKLY_GOAL_KEY = "media_tracker_weekly_goal_v1";

function getWtwRegion() {
  try { return localStorage.getItem(WTW_REGION_KEY) || "IN"; } catch { return "IN"; }
}
function setWtwRegion(code) {
  try { localStorage.setItem(WTW_REGION_KEY, String(code || "IN")); } catch {}
}
function getWeeklyGoal() {
  try {
    const n = parseInt(localStorage.getItem(WEEKLY_GOAL_KEY) || "10", 10);
    return Number.isFinite(n) && n > 0 ? Math.min(200, n) : 10;
  } catch { return 10; }
}
function setWeeklyGoal(n) {
  const safe = Math.max(1, Math.min(200, parseInt(n, 10) || 10));
  try { localStorage.setItem(WEEKLY_GOAL_KEY, String(safe)); } catch {}
  return safe;
}

function computeWatchStats() {
  const history = typeof loadWatchHistory === "function" ? loadWatchHistory() : [];
  const now = new Date();
  const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const activeDays = new Set();
  const catCounts = {};
  let weekEpisodes = 0;
  let monthEvents = 0;
  const sevenDaysAgo = Date.now() - 7 * 86400000;
  const thirtyDaysAgo = Date.now() - 30 * 86400000;
  let activeLast30 = new Set();

  history.forEach((ev) => {
    const ts = Number(ev.at) || 0;
    if (!ts) return;
    const d = new Date(ts);
    const dk = dayKey(d);
    activeDays.add(dk);
    if (ts >= thirtyDaysAgo) {
      activeLast30.add(dk);
      monthEvents += 1;
    }
    if (ts >= sevenDaysAgo) {
      const kind = String(ev.kind || "progress");
      if (["progress", "completed", "rewatch"].includes(kind)) {
        const dVal = Number(ev.delta) || 0;
        weekEpisodes += dVal > 0 ? dVal : (ev.category === "Movie" || kind === "completed" ? 1 : 0);
      }
    }
    const cat = ev.category || "Anime";
    catCounts[cat] = (catCounts[cat] || 0) + 1;
  });

  // Fallback to entries updatedAt if history is empty
  if (activeDays.size === 0 && Array.isArray(entries)) {
    entries.forEach((e) => {
      const ts = Number(e.updatedAt) || 0;
      if (!ts) return;
      const dk = dayKey(new Date(ts));
      activeDays.add(dk);
      if (ts >= thirtyDaysAgo) activeLast30.add(dk);
    });
  }

  let currentStreak = 0;
  const cursor = new Date(now);
  while (activeDays.has(dayKey(cursor))) {
    currentStreak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  if (currentStreak === 0) {
    const yest = new Date(now);
    yest.setDate(yest.getDate() - 1);
    while (activeDays.has(dayKey(yest))) {
      currentStreak += 1;
      yest.setDate(yest.getDate() - 1);
    }
  }

  let topCategory = "—";
  let topCount = 0;
  Object.entries(catCounts).forEach(([k, v]) => {
    if (v > topCount) { topCategory = k; topCount = v; }
  });

  const completedCount = Array.isArray(entries) ? entries.filter((e) => e.status === "Completed").length : 0;
  const watchingCount = Array.isArray(entries) ? entries.filter((e) => e.status === "Watching" || e.status === "Reading").length : 0;
  const weeklyGoal = getWeeklyGoal();

  return {
    currentStreak,
    active30: activeLast30.size,
    weekEpisodes,
    monthEvents,
    topCategory,
    completedCount,
    watchingCount,
    totalTitles: Array.isArray(entries) ? entries.length : 0,
    weeklyGoal
  };
}

function renderRecapModal() {
  const body = document.getElementById("recapBody");
  if (!body) return;
  const s = computeWatchStats();
  const pct = Math.min(100, Math.round((s.weekEpisodes / Math.max(1, s.weeklyGoal)) * 100));
  body.innerHTML = `
    <div class="recap-stats-grid">
      <div class="recap-stat-card">
        <span class="recap-stat-label">Current Streak</span>
        <strong class="recap-stat-value">${s.currentStreak}<span>d</span></strong>
      </div>
      <div class="recap-stat-card">
        <span class="recap-stat-label">Active (30d)</span>
        <strong class="recap-stat-value">${s.active30}<span>d</span></strong>
      </div>
      <div class="recap-stat-card">
        <span class="recap-stat-label">Completed</span>
        <strong class="recap-stat-value">${s.completedCount}</strong>
      </div>
      <div class="recap-stat-card">
        <span class="recap-stat-label">Top Category</span>
        <strong class="recap-stat-value recap-stat-sm">${s.topCategory}</strong>
      </div>
    </div>

    <div class="recap-goal-card">
      <div class="recap-goal-top">
        <div>
          <span class="appearance-eyebrow">WEEKLY GOAL</span>
          <div class="recap-goal-text">${s.weekEpisodes} / ${s.weeklyGoal} logged this week</div>
        </div>
        <button type="button" id="editWeeklyGoalBtn" class="btn btn-secondary btn-sm">Edit</button>
      </div>
      <div class="recap-goal-track"><div class="recap-goal-fill" style="width:${pct}%"></div></div>
    </div>

    <div class="recap-summary-list">
      <div class="recap-summary-row"><span>Total Library</span><strong>${s.totalTitles} titles</strong></div>
      <div class="recap-summary-row"><span>Currently Active</span><strong>${s.watchingCount} titles</strong></div>
      <div class="recap-summary-row"><span>Activity (30 days)</span><strong>${s.monthEvents} events</strong></div>
    </div>

    <button type="button" id="recapDownloadCardBtn" class="btn btn-primary recap-share-cta">Generate Share Card (9:16)</button>
  `;

  document.getElementById("editWeeklyGoalBtn")?.addEventListener("click", () => {
    const modal = document.getElementById("weeklyGoalModal");
    const input = document.getElementById("weeklyGoalInput");
    if (!modal || !input) return;
    input.value = String(s.weeklyGoal);
    modal.classList.remove("hidden");
    requestAnimationFrame(() => input.focus({ preventScroll: true }));
  });
  document.getElementById("recapDownloadCardBtn")?.addEventListener("click", shareRecapCardImage);
}

async function shareRecapCardImage() {
  const s = computeWatchStats();
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d");

  // Dark obsidian background
  ctx.fillStyle = "#0d0f14";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle top amber glow
  const grad = ctx.createRadialGradient(540, 260, 40, 540, 260, 720);
  grad.addColorStop(0, "rgba(245, 185, 66, 0.16)");
  grad.addColorStop(1, "rgba(13, 15, 20, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 1000);

  // Outer hairline frame
  ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  ctx.lineWidth = 3;
  ctx.strokeRect(64, 88, 952, 1744);

  // Eyebrow & Title
  ctx.fillStyle = "#f5b942";
  ctx.font = "700 32px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText("MEDIA TRACKER · RECAP", 120, 210);

  ctx.fillStyle = "#ffffff";
  ctx.font = "800 84px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText("My Watch Stats", 120, 318);

  const cards = [
    ["CURRENT STREAK", `${s.currentStreak} ${s.currentStreak === 1 ? "day" : "days"}`],
    ["ACTIVE DAYS (30D)", `${s.active30} ${s.active30 === 1 ? "day" : "days"}`],
    ["COMPLETED TITLES", `${s.completedCount}`],
    ["TOP CATEGORY", s.topCategory],
    ["WEEKLY PROGRESS", `${s.weekEpisodes} / ${s.weeklyGoal}`],
    ["TOTAL LIBRARY", `${s.totalTitles} titles`]
  ];

  cards.forEach(([label, value], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 120 + col * 432;
    const y = 460 + row * 280;
    ctx.fillStyle = "#151924";
    ctx.fillRect(x, y, 408, 224);
    ctx.strokeStyle = "rgba(255,255,255,0.1)";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, 408, 224);
    ctx.fillStyle = "#9aa3b2";
    ctx.font = "700 24px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(label, x + 32, y + 66);
    ctx.fillStyle = i === 0 ? "#f5b942" : "#ffffff";
    ctx.font = "800 58px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(String(value).slice(0, 12), x + 32, y + 156);
  });

  ctx.fillStyle = "#7b8494";
  ctx.font = "600 28px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText(new Date().toLocaleDateString(undefined, { month: "long", year: "numeric" }), 120, 1740);

  canvas.toBlob(async (blob) => {
    if (!blob) return;
    const file = new File([blob], "media-tracker-recap.png", { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "Media Tracker Recap" });
        return;
      } catch (err) {
        if (err && (err.name === "AbortError" || /cancel|abort/i.test(String(err.message || "")))) {
          return;
        }
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "media-tracker-recap.png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast("Recap card saved");
  }, "image/png");
}

function renderWhereToWatch(item) {
  const sec = document.getElementById("detailsWhereToWatch");
  const linksEl = document.getElementById("detailsWtwLinks");
  const regionBtn = document.getElementById("wtwRegionBtn");
  const regionLabel = document.getElementById("wtwRegionLabel");
  if (!sec || !linksEl || !item) return;
  const region = getWtwRegion();
  if (regionLabel) regionLabel.textContent = region;
  if (regionBtn) {
    regionBtn.onclick = () => {
      const m = document.getElementById("wtwRegionModal");
      if (!m) return;
      m.querySelectorAll(".dark-option-btn").forEach((b) => {
        b.classList.toggle("is-selected", b.getAttribute("data-region") === getWtwRegion());
      });
      m.classList.remove("hidden");
      m.dataset.itemId = String(item.id || "");
    };
  }
  const q = encodeURIComponent(String(item.title || "").trim());
  const r = region.toLowerCase();
  const providers = [
    { name: "JustWatch", badge: "JW", cls: "wtw-jw", url: `https://www.justwatch.com/${r}/search?q=${q}` }
  ];
  linksEl.innerHTML = providers
    .map((p) => `<a class="details-wtw-chip" href="${p.url}" target="_blank" rel="noopener noreferrer"><span class="wtw-badge ${p.cls}">${p.badge}</span><span>${p.name}</span><span class="wtw-arrow">↗</span></a>`)
    .join("");
  linksEl.insertAdjacentHTML("beforeend", `<div class="wtw-caption">Search availability by region</div>`);
  sec.classList.remove("hidden");
}

// Wire Recaps modal open/close & Where to Watch sync
document.addEventListener("DOMContentLoaded", () => {
  const openRecap = document.getElementById("openRecapBtn");
  const recapModal = document.getElementById("recapModal");
  const recapBack = document.getElementById("recapBackBtn");
  const shareBtn = document.getElementById("shareRecapBtn");
  const toolsMenu = document.getElementById("toolsMenuDetails");

  if (openRecap && recapModal) {
    openRecap.addEventListener("click", () => {
      if (toolsMenu) toolsMenu.open = false;
      renderRecapModal();
      recapModal.classList.remove("hidden");
    });
  }
  if (recapBack && recapModal) {
    recapBack.addEventListener("click", () => recapModal.classList.add("hidden"));
  }
  if (shareBtn) {
    shareBtn.addEventListener("click", shareRecapCardImage);
  }
});

// Hook renderWhereToWatch whenever syncDetailsProgressCard updates the details view
if (typeof syncDetailsProgressCard === "function") {
  const _origSyncDetailsProgressCard = syncDetailsProgressCard;
  syncDetailsProgressCard = function (item) {
    const res = _origSyncDetailsProgressCard.apply(this, arguments);
    try { renderWhereToWatch(item); } catch {}
    return res;
  };
}

// ==========================================================
// v4.1.2 — Custom Dark Dialogs, Tier List Share & Account Shortcut
// ==========================================================
let activeTierShareBlob = null;
let activeTierSharePreviewUrl = "";
let activeTierShareFilename = "media-tracker-tier-list.png";
let activeTierShareCategory = "All";
let tierShareRenderSeq = 0;

function closeTierSharePreviewModal() {
  tierShareRenderSeq++;
  const modal = document.getElementById("tierSharePreviewModal");
  if (modal) modal.classList.add("hidden");
  if (activeTierSharePreviewUrl) {
    try { URL.revokeObjectURL(activeTierSharePreviewUrl); } catch {}
    activeTierSharePreviewUrl = "";
  }
  activeTierShareBlob = null;
  syncModalScrollState();
}

function triggerTierListPngDownload(blob, filename) {
  if (!blob) {
    showToast("Unable to save image");
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || "media-tracker-tier-list.png";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  showToast("Tier List PNG saved");
}

async function buildTierListCanvasBlob(category) {
  const cat = category || "All";
  const rated = Array.isArray(entries)
    ? entries.filter((x) => Number(x.rating) > 0 && (cat === "All" || x.category === cat))
    : [];
  if (!rated.length) return null;

  const tiers = [
    { key: "S", hint: "9.5–10", color: "#f87171", match: (r) => r >= 9.5, items: [] },
    { key: "A", hint: "8.5–9", color: "#fb923c", match: (r) => r >= 8.5 && r < 9.5, items: [] },
    { key: "B", hint: "7–8", color: "#facc15", match: (r) => r >= 7 && r < 8.5, items: [] },
    { key: "C", hint: "5–6.5", color: "#4ade80", match: (r) => r >= 5 && r < 7, items: [] },
    { key: "D", hint: "< 5", color: "#60a5fa", match: (r) => r < 5, items: [] }
  ];

  tiers.forEach((t) => {
    t.items = rated
      .filter((x) => t.match(Number(x.rating)))
      .sort((a, b) => Number(b.rating) - Number(a.rating));
  });

  // Layout geometry matching the on-screen Tier List (crisp 1080px wide PNG)
  const canvasW = 1080;
  const padX = 44;
  const rowW = canvasW - padX * 2; // 992
  const rowInnerPad = 16;
  const labelW = 96;
  const labelGap = 18;
  const posterW = 128;
  const posterH = 192; // exact 2:3
  const posterGap = 14;
  const postersAreaW = rowW - rowInnerPad * 2 - labelW - labelGap; // 846
  const perRow = Math.max(1, Math.floor((postersAreaW + posterGap) / (posterW + posterGap))); // 6
  const rowGap = 18;
  const headerH = 188;
  const footerH = 82;

  const rowLayouts = tiers.map((t) => {
    const lines = Math.max(1, Math.ceil(t.items.length / perRow));
    const h = rowInnerPad * 2 + lines * posterH + (lines - 1) * posterGap;
    return { tier: t, lines, h };
  });

  const rowsTotalH = rowLayouts.reduce((sum, r) => sum + r.h, 0) + rowGap * (rowLayouts.length - 1);
  const canvasH = headerH + rowsTotalH + footerH;

  // 2-step CORS-safe image loader: direct CORS first, wsrv.nl proxy fallback for blocked CDNs
  const tryLoadCorsImg = (url, timeoutMs = 4000) =>
    new Promise((resolve) => {
      if (!url) return resolve(null);
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(val);
      };
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.referrerPolicy = "no-referrer";
      const timer = setTimeout(() => done(null), timeoutMs);
      img.onload = () => done(img.naturalWidth > 0 ? img : null);
      img.onerror = () => done(null);
      img.src = url;
    });

  const loadPosterCors = async (rawUrl) => {
    const clean = typeof upgradePosterUrl === "function" ? upgradePosterUrl(rawUrl) : String(rawUrl || "").trim();
    if (!clean) return null;
    if (clean.startsWith("data:") || clean.startsWith("blob:")) {
      return await tryLoadCorsImg(clean, 2500);
    }
    const direct = await tryLoadCorsImg(clean, 3200);
    if (direct) return direct;
    const proxyUrl = `https://wsrv.nl/?url=${encodeURIComponent(clean)}&w=260&h=390&fit=cover&output=png`;
    const proxied = await tryLoadCorsImg(proxyUrl, 5500);
    if (proxied) return proxied;
    return null;
  };

  // Deduplicate & load posters with controlled concurrency (6 at a time)
  const uniqueUrls = [];
  const loadedMap = new Map();
  tiers.forEach((t) => {
    t.items.forEach((item) => {
      const raw = item.poster || item.image || item.cover || "";
      if (raw && !loadedMap.has(raw)) {
        loadedMap.set(raw, null);
        uniqueUrls.push(raw);
      }
    });
  });

  let cursor = 0;
  const workerCount = Math.min(6, uniqueUrls.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < uniqueUrls.length) {
        const u = uniqueUrls[cursor++];
        loadedMap.set(u, await loadPosterCors(u));
      }
    })
  );

  const canvas = document.createElement("canvas");
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext("2d");

  const drawRoundedRect = (x, y, w, h, r) => {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  };

  const drawWrappedTitle = (text, x, y, maxW, maxLines) => {
    const words = String(text || "").trim().split(/\s+/).filter(Boolean);
    if (!words.length) return;
    const lines = [];
    let current = "";
    for (const w of words) {
      const test = current ? `${current} ${w}` : w;
      if (ctx.measureText(test).width <= maxW) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = w;
        if (lines.length >= maxLines) break;
      }
    }
    if (current && lines.length < maxLines) lines.push(current);
    const lineH = 20;
    const startY = y - ((lines.length - 1) * lineH) / 2;
    lines.forEach((line, i) => {
      const clipped = line.length > 15 ? `${line.slice(0, 14)}…` : line;
      ctx.fillText(clipped, x, startY + i * lineH);
    });
  };

  // Base dark background matching app --bg (#0c0d12)
  ctx.fillStyle = "#0c0d12";
  ctx.fillRect(0, 0, canvasW, canvasH);

  // Subtle warm top glow
  const glow = ctx.createRadialGradient(180, 70, 10, 180, 70, 440);
  glow.addColorStop(0, "rgba(245, 185, 66, 0.14)");
  glow.addColorStop(1, "rgba(12, 13, 18, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, canvasW, 260);

  // Header matching live Tier List screen
  ctx.fillStyle = "#f5b942";
  ctx.font = "800 22px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("FAVORITES & RANKINGS", padX, 74);

  ctx.fillStyle = "#ffffff";
  ctx.font = "800 56px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText("Tier List", padX, 138);

  // Active category pill badge on the top-right (matches active pill tab)
  const pillText = cat === "All" ? `All · ${rated.length}` : `${cat} · ${rated.length}`;
  ctx.font = "700 24px -apple-system, BlinkMacSystemFont, sans-serif";
  const pillTextW = ctx.measureText(pillText).width;
  const pillW = pillTextW + 40;
  const pillH = 48;
  const pillX = canvasW - padX - pillW;
  const pillY = 92;
  drawRoundedRect(pillX, pillY, pillW, pillH, 24);
  ctx.fillStyle = "#f5b942";
  ctx.fill();
  ctx.fillStyle = "#0c0d12";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(pillText, pillX + pillW / 2, pillY + pillH / 2 + 1);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  // Render S–D rows matching on-screen .tier-row cards
  let curY = headerH;
  rowLayouts.forEach(({ tier, h }) => {
    const rowX = padX;

    // Row card (--surface-2)
    drawRoundedRect(rowX, curY, rowW, h, 26);
    ctx.fillStyle = "#161923";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inset rounded tier badge (.tier-label)
    const badgeX = rowX + rowInnerPad;
    const badgeY = curY + rowInnerPad;
    const badgeH = h - rowInnerPad * 2;
    drawRoundedRect(badgeX, badgeY, labelW, badgeH, 18);
    ctx.fillStyle = tier.color;
    ctx.fill();

    ctx.fillStyle = "#0c0d12";
    ctx.font = "900 44px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tier.key, badgeX + labelW / 2, badgeY + badgeH / 2 + 2);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";

    const itemsStartX = badgeX + labelW + labelGap;

    if (!tier.items.length) {
      ctx.fillStyle = "#7c8598";
      ctx.font = "600 26px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.textBaseline = "middle";
      ctx.fillText(tier.hint, itemsStartX + 10, curY + h / 2);
      ctx.textBaseline = "alphabetic";
    } else {
      tier.items.forEach((item, idx) => {
        const col = idx % perRow;
        const line = Math.floor(idx / perRow);
        const px = itemsStartX + col * (posterW + posterGap);
        const py = curY + rowInnerPad + line * (posterH + posterGap);
        const rawUrl = item.poster || item.image || item.cover || "";
        const img = rawUrl ? loadedMap.get(rawUrl) : null;

        ctx.save();
        drawRoundedRect(px, py, posterW, posterH, 16);
        ctx.clip();

        let drewImg = false;
        if (img) {
          try {
            const scale = Math.max(posterW / img.width, posterH / img.height);
            const dw = img.width * scale;
            const dh = img.height * scale;
            ctx.drawImage(img, px + (posterW - dw) / 2, py + (posterH - dh) / 2, dw, dh);
            drewImg = true;
          } catch {
            drewImg = false;
          }
        }

        if (!drewImg) {
          const grad = ctx.createLinearGradient(px, py, px, py + posterH);
          grad.addColorStop(0, "#232838");
          grad.addColorStop(1, "#131620");
          ctx.fillStyle = grad;
          ctx.fillRect(px, py, posterW, posterH);

          ctx.fillStyle = "#e6ebf5";
          ctx.font = "700 16px -apple-system, BlinkMacSystemFont, sans-serif";
          ctx.textAlign = "center";
          drawWrappedTitle(item.title || "Untitled", px + posterW / 2, py + posterH / 2 - 10, posterW - 18, 4);
          ctx.textAlign = "left";

          if (Number(item.rating) > 0) {
            drawRoundedRect(px + 14, py + posterH - 36, posterW - 28, 24, 8);
            ctx.fillStyle = "rgba(245, 185, 66, 0.2)";
            ctx.fill();
            ctx.fillStyle = "#f5b942";
            ctx.font = "700 14px -apple-system, BlinkMacSystemFont, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(`★ ${item.rating}`, px + posterW / 2, py + posterH - 19);
            ctx.textAlign = "left";
          }
        }
        ctx.restore();

        // Crisp hairline border on every poster
        drawRoundedRect(px, py, posterW, posterH, 16);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
        ctx.lineWidth = 2;
        ctx.stroke();
      });
    }

    curY += h + rowGap;
  });

  // Footer
  const footerY = canvasH - 32;
  ctx.fillStyle = "#7b8494";
  ctx.font = "600 22px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("Media Tracker · Built from 1–10 ratings", padX, footerY);

  ctx.textAlign = "right";
  ctx.fillText(
    new Date().toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }),
    canvasW - padX,
    footerY
  );
  ctx.textAlign = "left";

  return await new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob || null), "image/png");
    } catch {
      resolve(null);
    }
  });
}

async function openTierSharePreviewModal() {
  const cat = typeof activeTierCategory === "string" && activeTierCategory ? activeTierCategory : "All";
  const ratedCount = Array.isArray(entries)
    ? entries.filter((x) => Number(x.rating) > 0 && (cat === "All" || x.category === cat)).length
    : 0;
  if (!ratedCount) {
    showToast("Add a 1–10 rating in this category first");
    return;
  }

  const modal = document.getElementById("tierSharePreviewModal");
  const titleEl = document.getElementById("tierSharePreviewTitle");
  const loadingEl = document.getElementById("tierSharePreviewLoading");
  const imgEl = document.getElementById("tierSharePreviewImg");
  const shareBtn = document.getElementById("tierShareNowBtn");
  const saveBtn = document.getElementById("tierSavePngBtn");
  if (!modal || !loadingEl || !imgEl || !shareBtn || !saveBtn) return;

  const seq = ++tierShareRenderSeq;
  activeTierShareCategory = cat;
  const slug = cat.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "all";
  activeTierShareFilename = `media-tracker-tier-list-${slug}.png`;

  if (activeTierSharePreviewUrl) {
    try { URL.revokeObjectURL(activeTierSharePreviewUrl); } catch {}
    activeTierSharePreviewUrl = "";
  }
  activeTierShareBlob = null;

  if (titleEl) titleEl.textContent = cat === "All" ? "Tier List Card" : `${cat} Tier List`;
  loadingEl.textContent = "Rendering posters…";
  loadingEl.classList.remove("hidden");
  imgEl.classList.add("hidden");
  imgEl.removeAttribute("src");
  shareBtn.disabled = true;
  saveBtn.disabled = true;

  modal.classList.remove("hidden");
  syncModalScrollState();

  const blob = await buildTierListCanvasBlob(cat);
  if (seq !== tierShareRenderSeq) return; // Modal was closed or re-opened

  if (!blob) {
    loadingEl.textContent = "Could not generate image. Please try again.";
    return;
  }

  activeTierShareBlob = blob;
  activeTierSharePreviewUrl = URL.createObjectURL(blob);
  imgEl.src = activeTierSharePreviewUrl;
  imgEl.classList.remove("hidden");
  loadingEl.classList.add("hidden");
  shareBtn.disabled = false;
  saveBtn.disabled = false;
}

async function shareTierListCardImage() {
  return openTierSharePreviewModal();
}

document.addEventListener("DOMContentLoaded", () => {
  // Weekly Goal dark modal
  const goalModal = document.getElementById("weeklyGoalModal");
  const goalInput = document.getElementById("weeklyGoalInput");
  const goalCancel = document.getElementById("weeklyGoalCancelBtn");
  const goalSave = document.getElementById("weeklyGoalSaveBtn");
  if (goalCancel && goalModal) {
    goalCancel.addEventListener("click", () => goalModal.classList.add("hidden"));
  }
  if (goalSave && goalModal && goalInput) {
    goalSave.addEventListener("click", () => {
      setWeeklyGoal(goalInput.value);
      goalModal.classList.add("hidden");
      renderRecapModal();
      showToast("Weekly goal saved");
    });
  }

  // WTW Region dark picker modal
  const regionModal = document.getElementById("wtwRegionModal");
  const regionClose = document.getElementById("wtwRegionCloseBtn");
  if (regionClose && regionModal) {
    regionClose.addEventListener("click", () => regionModal.classList.add("hidden"));
  }
  if (regionModal) {
    regionModal.querySelectorAll(".dark-option-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const code = btn.getAttribute("data-region") || "IN";
        setWtwRegion(code);
        regionModal.classList.add("hidden");
        const id = regionModal.dataset.itemId;
        const item = Array.isArray(entries) ? entries.find((e) => String(e.id) === String(id)) : null;
        if (item) renderWhereToWatch(item);
        showToast(`Region: ${code}`);
      });
    });
  }

  // Tier List Share button + Quick Preview controls (v0.9.61)
  document.getElementById("shareTierListBtn")?.addEventListener("click", () => {
    openTierSharePreviewModal();
  });
  document.getElementById("closeTierSharePreviewBtn")?.addEventListener("click", closeTierSharePreviewModal);
  document.getElementById("tierSharePreviewModal")?.addEventListener("click", (e) => {
    if (e.target.id === "tierSharePreviewModal") closeTierSharePreviewModal();
  });
  document.getElementById("tierShareNowBtn")?.addEventListener("click", async () => {
    if (!activeTierShareBlob) return;
    const file = new File([activeTierShareBlob], activeTierShareFilename, { type: "image/png" });
    const title = activeTierShareCategory === "All" ? "My Tier List" : `My ${activeTierShareCategory} Tier List`;
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title });
        return;
      } catch (err) {
        if (err && (err.name === "AbortError" || /cancel|abort/i.test(String(err.message || "")))) {
          return;
        }
      }
    }
    triggerTierListPngDownload(activeTierShareBlob, activeTierShareFilename);
  });
  document.getElementById("tierSavePngBtn")?.addEventListener("click", () => {
    triggerTierListPngDownload(activeTierShareBlob, activeTierShareFilename);
  });

  // Account Quick Shortcut -> Recaps & Goals
  document.getElementById("accountRecapBtn")?.addEventListener("click", () => {
    const recapModal = document.getElementById("recapModal");
    if (recapModal) {
      renderRecapModal();
      recapModal.classList.remove("hidden");
    }
  });
});


function openQuickTimestampEditor(item) {
  if (!item) return;
  document.querySelector(".quick-ts-backdrop")?.remove();

  const backdrop = document.createElement("div");
  backdrop.className = "quick-ts-backdrop";
  backdrop.setAttribute("role", "dialog");
  backdrop.setAttribute("aria-modal", "true");

  const sheet = document.createElement("div");
  sheet.className = "quick-ts-sheet";
  sheet.onclick = (e) => e.stopPropagation();

  const title = document.createElement("div");
  title.className = "quick-ts-title";
  title.textContent = "Update Timestamp";

  const sub = document.createElement("div");
  sub.className = "quick-ts-sub";
  sub.textContent = `${item.title} • Enter HH:MM:SS or MM:SS`;

  const input = document.createElement("input");
  input.type = "text";
  input.className = "quick-ts-input";
  input.value = typeof getEffectiveTimestamp === "function"
    ? getEffectiveTimestamp(item.timestamp)
    : (item.timestamp && item.timestamp !== "00:00:00" ? item.timestamp : "");
  input.placeholder = "00:13:00";
  input.inputMode = "numeric";
  input.maxLength = 8;

  const actions = document.createElement("div");
  actions.className = "quick-ts-actions";

  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "btn btn-secondary";
  clearBtn.textContent = "Clear";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn btn-secondary";
  cancelBtn.textContent = "Cancel";

  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "btn btn-primary";
  saveBtn.textContent = "Save";

  const close = () => {
    backdrop.remove();
    document.removeEventListener("keydown", onKey);
    if (typeof syncModalScrollState === "function") syncModalScrollState();
  };
  const onKey = (e) => {
    if (e.key === "Escape") close();
  };

  input.addEventListener("input", (e) => {
    e.target.value = formatTimestampDigits(e.target.value);
  });

  input.addEventListener("blur", (e) => {
    e.target.value = normalizeTimestamp(e.target.value);
  });

  const commit = async (val) => {
    const target = entries.find((entry) => entry.id === item.id);
    if (!target) return close();
    const cleaned = normalizeTimestamp(val);
    target.timestamp = cleaned;
    target.updatedAt = Date.now();
    renderAll();
    if (typeof entryDetailsView !== "undefined" && entryDetailsView && !entryDetailsView.classList.contains("hidden") && activeDetailsItemId === target.id && typeof syncDetailsProgressCard === "function") {
      syncDetailsProgressCard(target);
    }
    await persistEntries();
    if (typeof showToast === "function") {
      showToast(cleaned ? `Timestamp updated to ${cleaned}` : "Timestamp cleared");
    }
    close();
  };

  clearBtn.onclick = () => commit("");
  cancelBtn.onclick = close;
  saveBtn.onclick = () => commit(input.value);
  backdrop.onclick = close;
  document.addEventListener("keydown", onKey);

  actions.append(clearBtn, cancelBtn, saveBtn);
  sheet.append(title, sub, input, actions);
  backdrop.appendChild(sheet);
  document.body.appendChild(backdrop);
  if (typeof syncModalScrollState === "function") syncModalScrollState();
  setTimeout(() => input.focus(), 40);
}


/* ===== External Import (MAL XML / CSV / JSON) ===== */
(() => {
  const btn = document.getElementById("importExternalBtn");
  if (!btn) return;

  function mapExternalStatus(raw, isReading = false) {
    const s = String(raw || "").toLowerCase();
    if (s.includes("watch") || s.includes("current")) return isReading ? "Reading" : "Watching";
    if (s.includes("read")) return "Reading";
    if (s.includes("complet") || s.includes("finish") || s.includes("done")) return "Completed";
    if (s.includes("drop")) return "Dropped";
    if (s.includes("hold") || s.includes("pause")) return "On Hold";
    return isReading ? "Plan to Read" : "Plan to Watch";
  }

  function parseMalXml(text) {
    const doc = new DOMParser().parseFromString(text, "text/xml");
    const nodes = Array.from(doc.querySelectorAll("anime, manga"));
    return nodes.map((n) => {
      const isManga = n.tagName.toLowerCase() === "manga";
      const title = (n.querySelector("series_title, manga_title")?.textContent || "").trim();
      if (!title) return null;
      const malIdRaw = (n.querySelector("series_animedb_id, manga_mangadb_id")?.textContent || "").trim();
      const malIdNum = parseInt(malIdRaw, 10);
      const externalId = Number.isFinite(malIdNum) && malIdNum > 0
        ? (isManga ? `mal_manga_${malIdNum}` : `mal_${malIdNum}`)
        : "";
      const watched = parseInt(n.querySelector("my_watched_episodes, my_read_chapters")?.textContent || "0", 10) || 0;
      const total = parseInt(n.querySelector("series_episodes, manga_chapters")?.textContent || "0", 10) || 0;
      const score = parseFloat(n.querySelector("my_score")?.textContent || "0") || 0;
      const status = mapExternalStatus(n.querySelector("my_status")?.textContent || "", isManga);
      return {
        title,
        titleRomaji: title,
        titleEnglish: "",
        externalId,
        category: isManga ? "Comic" : "Anime",
        status,
        currentEpisode: watched,
        totalEpisodes: total,
        rating: score > 0 ? score : null
      };
    }).filter(Boolean);
  }

  function splitCsvLine(line) {
    const out = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        out.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  }

  function parseSimpleCsv(text) {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) return [];
    const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
    const idx = (names) => headers.findIndex((h) => names.some((n) => h.includes(n)));
    const iTitleEn = idx(["english", "title_english", "title english"]);
    const iTitleRo = idx(["romaji", "japanese", "title_romaji"]);
    const iTitle = idx(["title", "name"]);
    const iMalId = idx(["mal_id", "mal id", "animedb_id", "myanimelist"]);
    const iAniId = idx(["anilist_id", "anilist id"]);
    const iCat = idx(["category", "type", "media"]);
    const iStatus = idx(["status"]);
    const iEp = idx(["progress", "episode", "chapter", "watched"]);
    const iTotal = idx(["total"]);
    const iScore = idx(["score", "rating"]);
    if (iTitle === -1 && iTitleEn === -1 && iTitleRo === -1) return [];
    return lines.slice(1).map((line) => {
      const cols = splitCsvLine(line);
      const rawTitle = (iTitle !== -1 ? cols[iTitle] : "") || "";
      const titleEnglish = (iTitleEn !== -1 ? cols[iTitleEn] : "") || "";
      const titleRomaji = (iTitleRo !== -1 ? cols[iTitleRo] : "") || "";
      const title = pickDisplayTitle(titleEnglish, titleRomaji, rawTitle);
      if (!title) return null;
      const catRaw = (iCat !== -1 ? cols[iCat] : "Anime") || "Anime";
      const category = /manga|comic|manhwa/i.test(catRaw) ? "Comic"
        : /movie|film/i.test(catRaw) ? "Movie"
        : /k.?drama/i.test(catRaw) ? "K-Drama"
        : /series|tv/i.test(catRaw) ? "Series" : "Anime";
      const malNum = iMalId !== -1 ? parseInt(cols[iMalId], 10) : NaN;
      const aniNum = iAniId !== -1 ? parseInt(cols[iAniId], 10) : NaN;
      const externalId = Number.isFinite(malNum) && malNum > 0
        ? (category === "Comic" ? `mal_manga_${malNum}` : `mal_${malNum}`)
        : (Number.isFinite(aniNum) && aniNum > 0
          ? (category === "Comic" ? `anilist_manga_${aniNum}` : `anilist_${aniNum}`)
          : "");
      return {
        title,
        titleEnglish,
        titleRomaji: titleRomaji || (category === "Anime" || category === "Comic" ? rawTitle : ""),
        externalId,
        category,
        status: mapExternalStatus(iStatus !== -1 ? cols[iStatus] : "", category === "Comic"),
        currentEpisode: iEp !== -1 ? (parseInt(cols[iEp], 10) || 0) : 0,
        totalEpisodes: iTotal !== -1 ? (parseInt(cols[iTotal], 10) || 0) : 0,
        rating: iScore !== -1 && parseFloat(cols[iScore]) > 0 ? parseFloat(cols[iScore]) : null
      };
    }).filter(Boolean);
  }

  btn.addEventListener("click", () => {
    if (typeof closeToolsMenu === "function") closeToolsMenu();
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".xml,.csv,.json";
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        let parsed = [];
        let isJsonBackup = false;
        if (file.name.toLowerCase().endsWith(".xml") || text.trim().startsWith("<")) {
          parsed = parseMalXml(text);
        } else if (file.name.toLowerCase().endsWith(".csv")) {
          parsed = parseSimpleCsv(text);
        } else {
          const json = JSON.parse(text);
          isJsonBackup = true;
          if (Array.isArray(json)) {
            parsed = json.filter((x) => x && x.title);
          } else if (json && Array.isArray(json.entries)) {
            parsed = json.entries.filter((x) => x && x.title);
          }
        }
        if (!parsed.length) {
          showToast("No valid entries found in file");
          return;
        }
        if (file.name.toLowerCase().endsWith(".csv")) {
          const target = await showDarkDialog({
            title: "Import As",
            message: `Where should these ${parsed.length} title(s) go? Auto uses the type column, or Anime if there is none.`,
            buttons: ["Auto", "Anime", "Series", "K-Drama", "Movie", "Comic"].map((label) => ({
              label,
              value: label,
              variant: label === "Auto" ? "btn-primary" : "btn-secondary"
            }))
          });
          if (!target) return;
          if (target !== "Auto") {
            parsed = parsed.map((p) => ({
              ...p,
              category: target,
              // A MyAnimeList anime ID is not valid for a comic, and the reverse
              externalId: (p.category === "Comic") === (target === "Comic") ? p.externalId : ""
            }));
          }
        }
        const existingKeys = new Set();
        const existingExtIds = new Set();
        entries.forEach((e) => {
          const catLow = String(e.category).toLowerCase();
          getEntryAllNormalizedTitles(e).forEach((nt) => existingKeys.add(`${nt}__${catLow}`));
          const ext = parseExternalProviderId(e.externalId);
          if (ext) existingExtIds.add(`${ext.provider}:${ext.id}__${catLow}`);
        });
        const fresh = parsed.filter((p) => {
          const cat = ["Anime", "Series", "K-Drama", "Movie", "Comic"].includes(p.category) ? p.category : "Anime";
          const catLow = cat.toLowerCase();
          const pExt = parseExternalProviderId(p.externalId);
          if (pExt && existingExtIds.has(`${pExt.provider}:${pExt.id}__${catLow}`)) return false;
          const pTitles = getEntryAllNormalizedTitles(p);
          return !pTitles.some((nt) => existingKeys.has(`${nt}__${catLow}`));
        });
        const dupes = parsed.length - fresh.length;
        if (!fresh.length) {
          showToast(`All ${parsed.length} title(s) are already in your library`);
          return;
        }
        const ok = typeof showDarkDialog === "function"
          ? await showDarkDialog({
              title: "Import Titles?",
              message: `Found ${parsed.length} title(s): ${fresh.length} new, ${dupes} duplicate(s) skipped. Import now?`,
              buttons: [
                { label: "Cancel", value: false, variant: "btn-secondary" },
                { label: "Import", value: true, variant: "btn-primary" }
              ]
            })
          : true;
        if (!ok) return;
        const preImportSnapshot = JSON.stringify(entries);
        const now = Date.now();
        const importedEntries = [];
        fresh.forEach((p, idx) => {
          const category = ["Anime", "Series", "K-Drama", "Movie", "Comic"].includes(p.category) ? p.category : "Anime";
          const status = normalizeStatusForCategory(p.status || "Plan to Watch", category);
          const rawEp = parseInt(p.episode ?? p.currentEpisode, 10);
          const totalEp = parsePositiveIntOrNull(p.totalEpisodes);
          const ratingNum = Number(p.rating);
          const titleEnglish = String(p.titleEnglish || "").trim();
          const titleRomaji = String(p.titleRomaji || "").trim();
          const displayTitle = pickDisplayTitle(titleEnglish, titleRomaji, String(p.title).trim());
          const newItem = {
            ...(isJsonBackup ? p : {}),
            id: `ext_${now}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
            category,
            title: displayTitle,
            titleEnglish,
            titleRomaji,
            status,
            season: Math.max(1, parseInt(p.season, 10) || 1),
            episode: category === "Movie" ? 0 : Math.max(1, Number.isFinite(rawEp) && rawEp > 0 ? rawEp : 1),
            totalEpisodes: totalEp,
            apiTotalEpisodes: parsePositiveIntOrNull(p.apiTotalEpisodes) || totalEp,
            maxSeasons: parsePositiveIntOrNull(p.maxSeasons),
            timestamp: isReadingCategory(category) ? "" : normalizeTimestamp(p.timestamp),
            notes: p.notes || "",
            lists: [],
            poster: upgradePosterUrl(p.poster || ""),
            externalId: p.externalId || "",
            rating: Number.isFinite(ratingNum) && ratingNum >= 1 && ratingNum <= 10 ? ratingNum : null,
            rewatches: Math.max(0, parseInt(p.rewatches, 10) || 0),
            createdAt: now,
            updatedAt: now
          };
          entries.push(newItem);
          importedEntries.push(newItem);
        });
        renderAll();
        await persistEntries({ silent: true });

        const enrichTargets = importedEntries.filter(
          (it) => (it.category === "Anime" || it.category === "Comic") && (!it.titleEnglish || !it.poster)
        );
        const prefLang = getPreferredTitleLanguage();
        const langLabel = prefLang === "romaji" ? "Romaji" : "English";
        let didEnrich = false;
        if (enrichTargets.length > 0 && typeof showDarkDialog === "function") {
          const wantEnrich = await showDarkDialog({
            title: `Fetch ${langLabel} Titles & Posters?`,
            message: `Imported ${fresh.length} title(s). Fetch ${langLabel} titles and cover posters for ${enrichTargets.length} Anime/Comic title(s) from AniList now?`,
            buttons: [
              { label: "Skip", value: false, variant: "btn-secondary" },
              { label: `Fetch ${langLabel} Titles`, value: true, variant: "btn-primary" }
            ]
          });
          if (wantEnrich) {
            await enrichAnimeComicTitles(enrichTargets, { lang: prefLang });
            didEnrich = true;
          }
        }
        if (!didEnrich) {
          if (typeof showUndoToast === "function") {
            showUndoToast(`Imported ${fresh.length} title(s)`, async () => {
              try {
                const restored = JSON.parse(preImportSnapshot);
                if (Array.isArray(restored)) {
                  entries.length = 0;
                  restored.forEach((item) => entries.push(item));
                  renderAll();
                  await persistEntries({ silent: true });
                  showToast("Import undone");
                }
              } catch {}
            }, 7000);
          } else {
            showToast(`Imported ${fresh.length} title(s)`);
          }
        }
      } catch (err) {
        showToast("Could not parse import file");
      }
    });
    input.click();
  });
})();


/* ===== Watch History Note & Mini-Rating Modal ===== */
let activeWhNoteEventId = null;

function openWhNoteModal(ev, unitLabel) {
  const modal = document.getElementById("whNoteModal");
  const sub = document.getElementById("whNoteSubtitle");
  const textInput = document.getElementById("whNoteTextInput");
  const ratingInput = document.getElementById("whNoteRatingInput");
  if (!modal || !textInput || !ratingInput) return;

  activeWhNoteEventId = String(ev.id);
  if (sub) sub.textContent = `${ev.title} · ${unitLabel}`;
  textInput.value = String(ev.userNote || "");
  ratingInput.value = ev.miniRating != null ? String(ev.miniRating) : "";

  modal.classList.remove("hidden");
  if (typeof syncModalScrollState === "function") syncModalScrollState();
  setTimeout(() => textInput.focus(), 40);
}

function closeWhNoteModal() {
  const modal = document.getElementById("whNoteModal");
  if (!modal) return;
  activeWhNoteEventId = null;
  modal.classList.add("hidden");
  if (typeof syncModalScrollState === "function") syncModalScrollState();
}

(() => {
  const modal = document.getElementById("whNoteModal");
  if (!modal) return;
  document.getElementById("closeWhNoteBtn")?.addEventListener("click", closeWhNoteModal);
  document.getElementById("cancelWhNoteBtn")?.addEventListener("click", closeWhNoteModal);
  modal.addEventListener("click", (e) => {
    if (e.target.id === "whNoteModal") closeWhNoteModal();
  });
  document.getElementById("clearWhNoteBtn")?.addEventListener("click", () => {
    const textInput = document.getElementById("whNoteTextInput");
    const ratingInput = document.getElementById("whNoteRatingInput");
    if (textInput) textInput.value = "";
    if (ratingInput) ratingInput.value = "";
  });
  document.getElementById("deleteWhEventBtn")?.addEventListener("click", () => {
    if (!activeWhNoteEventId) return;
    removeWatchHistoryEvent(activeWhNoteEventId);
    closeWhNoteModal();
    renderWatchHistoryModal();
    showToast("Removed from history");
  });
  document.getElementById("whNoteForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!activeWhNoteEventId) return;
    const textInput = document.getElementById("whNoteTextInput");
    const ratingInput = document.getElementById("whNoteRatingInput");
    const noteVal = (textInput?.value || "").trim();
    const rawRating = (ratingInput?.value || "").trim();
    let parsedRating = null;
    if (rawRating !== "") {
      const n = Number(rawRating);
      if (Number.isFinite(n)) parsedRating = Math.max(1, Math.min(10, n));
    }
    const all = loadWatchHistory();
    const target = all.find((x) => String(x?.id ?? "") === activeWhNoteEventId);
    if (target) {
      target.userNote = noteVal;
      target.miniRating = parsedRating;
      saveWatchHistory(all);
      renderWatchHistoryModal();
      showToast(noteVal || parsedRating != null ? "History note saved" : "History note cleared");
    }
    closeWhNoteModal();
  });
})();


/* ===== v4.1.33: Multi-Facet Filter Presets & Saved Views ===== */
const SAVED_VIEWS_KEY = "media_tracker_saved_views_v1";

function loadSavedViews() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_VIEWS_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveSavedViews(views) {
  try {
    localStorage.setItem(SAVED_VIEWS_KEY, JSON.stringify(views));
  } catch {}
}

function applySavedView(view) {
  if (!view) return;
  if (typeof activeCategory !== "undefined" && view.category) {
    activeCategory = view.category;
    if (typeof applyCategoryLayout === "function") applyCategoryLayout(view.category, false);
  }
  const statusEl = document.getElementById("filterStatus");
  if (statusEl && view.status != null) statusEl.value = view.status;
  const searchEl = document.getElementById("searchInput");
  if (searchEl && view.search != null) searchEl.value = view.search;
  if (typeof render === "function") render();
  showToast(`Applied view: ${view.name}`);
}

function renderSavedViewsBar() {
  const anchor = document.querySelector(".controls, .filter-bar, #filterStatus")?.parentElement;
  if (!anchor) return;
  let bar = document.getElementById("savedViewsBar");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "savedViewsBar";
    bar.className = "saved-views-bar";
    anchor.insertAdjacentElement("afterend", bar);
  }
  const views = loadSavedViews();
  const chips = views.map((v, idx) => `
    <span class="saved-view-chip" data-sv-idx="${idx}">
      <button type="button" class="saved-view-apply">${String(v.name).replace(/</g, "&lt;")}</button>
      <button type="button" class="saved-view-del" aria-label="Delete view">&times;</button>
    </span>
  `).join("");

  bar.innerHTML = chips + `<button type="button" id="addSavedViewBtn" class="saved-view-add">+ Save view</button>`;

  bar.querySelectorAll(".saved-view-chip").forEach((chip) => {
    const idx = Number(chip.dataset.svIdx);
    chip.querySelector(".saved-view-apply")?.addEventListener("click", () => applySavedView(views[idx]));
    chip.querySelector(".saved-view-del")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const next = loadSavedViews().filter((_, i) => i !== idx);
      saveSavedViews(next);
      renderSavedViewsBar();
      showToast("Saved view removed");
    });
  });

  bar.querySelector("#addSavedViewBtn")?.addEventListener("click", () => {
    const statusVal = document.getElementById("filterStatus")?.value || "All";
    const catVal = typeof activeCategory !== "undefined" ? activeCategory : "All";
    const searchVal = document.getElementById("searchInput")?.value?.trim() || "";
    const defaultName = searchVal ? `${catVal}: ${searchVal}` : `${catVal} · ${statusVal}`;
    const name = defaultName.slice(0, 28);
    const next = loadSavedViews();
    next.push({
      id: `sv_${Date.now()}`,
      name,
      category: catVal,
      status: statusVal,
      search: searchVal
    });
    saveSavedViews(next);
    renderSavedViewsBar();
    showToast(`Saved view "${name}"`);
  });
}

/* ===== v4.1.33: Smart Airing Badges from Calendar cache ===== */
function getAiringBadgeMap() {
  try {
    const key = typeof CALENDAR_CACHE_KEY !== "undefined" ? CALENDAR_CACHE_KEY : "media_tracker_calendar_cache_v1";
    const raw = sessionStorage.getItem(key);
    if (!raw) return new Map();
    const parsed = JSON.parse(raw);
    const map = new Map();
    const now = Date.now();
    const dayMs = 86400000;
    (parsed?.results || []).forEach((r) => {
      if (!r || !r.airMs || !r.title) return;
      const diff = r.airMs - now;
      if (diff < -6 * 3600 * 1000) return;
      const label = diff <= dayMs ? "Today" : (diff <= 7 * dayMs ? "This Week" : "");
      if (label) {
        map.set(String(r.title).toLowerCase(), label);
      }
    });
    return map;
  } catch {
    return new Map();
  }
}

function injectSmartAiringBadges() {
  const badgeMap = getAiringBadgeMap();
  if (!badgeMap.size) return;
  document.querySelectorAll(".card, .media-card").forEach((card) => {
    const titleEl = card.querySelector(".card-title, .media-title, h3");
    if (!titleEl) return;
    const key = titleEl.textContent.trim().toLowerCase();
    const existing = card.querySelector(".smart-airing-badge");
    const label = badgeMap.get(key);
    if (!label) {
      if (existing) existing.remove();
      return;
    }
    if (existing) {
      existing.textContent = label;
      return;
    }
    const pill = document.createElement("span");
    pill.className = `smart-airing-badge ${label === "Today" ? "is-today" : "is-week"}`;
    pill.textContent = label;
    titleEl.appendChild(pill);
  });
}

setTimeout(() => {
  try { renderSavedViewsBar(); } catch {}
  try { injectSmartAiringBadges(); } catch {}
}, 350);

// Removed unused legacy .media-card observer (handled by .mt-badge decorator).


/* ===== v4.1.34: Duplicate Cleaner Tool ===== */
(() => {
  const btn = document.getElementById("cleanDupesBtn");
  if (!btn) return;
  btn.addEventListener("click", async () => {
    if (typeof closeToolsMenu === "function") closeToolsMenu();
    if (!Array.isArray(entries) || entries.length < 2) {
      showToast("No duplicates found");
      return;
    }
    const groups = new Map();
    entries.forEach((e) => {
      const key = `${String(e.title || "").trim().toLowerCase()}__${String(e.category || "").trim().toLowerCase()}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(e);
    });
    const dupGroups = Array.from(groups.values()).filter((g) => g.length > 1);
    if (!dupGroups.length) {
      showToast("No duplicates found");
      return;
    }
    const extraCount = dupGroups.reduce((acc, g) => acc + (g.length - 1), 0);
    const ok = typeof showDarkDialog === "function"
      ? await showDarkDialog({
          title: "Merge Duplicates?",
          message: `Found ${dupGroups.length} duplicate title(s) (${extraCount} extra copy/copies). Merge and keep the highest progress & rating?`,
          buttons: [
            { label: "Cancel", value: false, variant: "btn-secondary" },
            { label: "Merge", value: true, variant: "btn-primary" }
          ]
        })
      : false;
    if (!ok) return;

    const preSnapshot = JSON.stringify(entries);
    const kept = [];
    groups.forEach((g) => {
      if (g.length === 1) {
        kept.push(g[0]);
        return;
      }
      g.sort((a, b) => (Number(b.season) || 1) - (Number(a.season) || 1) || (Number(b.episode) || 0) - (Number(a.episode) || 0) || (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
      const base = { ...g[0] };
      const bestRating = g.map((x) => Number(x.rating)).filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => b - a)[0];
      if (bestRating != null) base.rating = bestRating;
      const mergedLists = new Set(base.lists || []);
      g.forEach((x) => (x.lists || []).forEach((l) => mergedLists.add(l)));
      base.lists = Array.from(mergedLists);
      base.updatedAt = Date.now();
      kept.push(base);
    });

    entries.length = 0;
    kept.forEach((item) => entries.push(item));
    renderAll();
    await persistEntries({ silent: true });

    if (typeof showUndoToast === "function") {
      showUndoToast(`Merged ${extraCount} duplicate(s)`, async () => {
        try {
          const restored = JSON.parse(preSnapshot);
          if (Array.isArray(restored)) {
            entries.length = 0;
            restored.forEach((item) => entries.push(item));
            renderAll();
            await persistEntries({ silent: true });
            showToast("Duplicate merge undone");
          }
        } catch {}
      }, 7000);
    } else {
      showToast(`Merged ${extraCount} duplicate(s)`);
    }
  });
})();

/* ===== v4.1.34: Watch History Streak & Weekly Pace Banner ===== */
function renderWatchHistoryStreakBanner() {
  const anchorEl = document.getElementById("watchHistorySearchWrap") || document.getElementById("watchHistoryFilters");
  if (!anchorEl) return;
  const list = typeof loadWatchHistory === "function" ? loadWatchHistory() : [];
  let banner = document.getElementById("whStreakBanner");
  if (!banner) {
    banner = document.createElement("div");
    banner.id = "whStreakBanner";
    banner.className = "wh-streak-banner";
    anchorEl.insertAdjacentElement("beforebegin", banner);
  }
  if (!list.length) {
    banner.classList.add("hidden");
    return;
  }
  banner.classList.remove("hidden");

  const now = new Date();
  const dayKey = (ms) => {
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const uniqueDays = new Set(list.map((ev) => dayKey(ev.at)));
  let streak = 0;
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!uniqueDays.has(dayKey(cursor.getTime()))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (uniqueDays.has(dayKey(cursor.getTime()))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }

  const weekAgo = Date.now() - 7 * 86400000;
  const weeklyCount = list.filter((ev) => ev.at >= weekAgo).length;

  banner.innerHTML = `
    <span class="wh-streak-item"><strong>${streak}</strong> day streak</span>
    <span class="wh-streak-dot">·</span>
    <span class="wh-streak-item"><strong>${weeklyCount}</strong> logged this week</span>
  `;
}

// Re-render streak banner whenever watch history modal renders
const _origRenderWh = typeof renderWatchHistoryModal === "function" ? renderWatchHistoryModal : null;
if (_origRenderWh) {
  renderWatchHistoryModal = function () {
    _origRenderWh();
    try { renderWatchHistoryStreakBanner(); } catch {}
  };
}


/* ===== v4.1.37: Full-Page Activity Hub & Layered Back Navigation ===== */
(() => {
  const openBtn = document.getElementById("openActivityHubBtn");
  const modal = document.getElementById("activityHubModal");
  const closeBtn = document.getElementById("closeActivityHubBtn");
  const backBtn = document.getElementById("activityHubBackBtn");
  const viewAllBtn = document.getElementById("actViewAllHistoryBtn");
  if (!openBtn || !modal) return;

  const esc = (s) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const timeAgo = (ms) => {
    const diff = Math.max(0, Date.now() - Number(ms || 0));
    const min = Math.floor(diff / 60000);
    if (min < 1) return "just now";
    if (min < 60) return `${min}m ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h ago`;
    const d = Math.floor(hr / 24);
    return `${d}d ago`;
  };

  function hydrateActivityHub() {
    const list = typeof loadWatchHistory === "function" ? loadWatchHistory() : [];
    const allEntries = Array.isArray(entries) ? entries : [];

    // Streak calculation
    const dayKey = (ms) => {
      const d = new Date(ms);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    const uniqueDays = new Set(list.map((ev) => dayKey(ev.at)));
    let streak = 0;
    const cursor = new Date();
    cursor.setHours(0, 0, 0, 0);
    if (!uniqueDays.has(dayKey(cursor.getTime()))) cursor.setDate(cursor.getDate() - 1);
    while (uniqueDays.has(dayKey(cursor.getTime()))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }

    const weekCount = list.filter((ev) => ev.at >= Date.now() - 7 * 86400000).length;
    const completedCount = allEntries.filter((e) => e.status === "Completed").length;

    const elStreak = document.getElementById("actStatStreak");
    const elWeek = document.getElementById("actStatWeek");
    const elTitles = document.getElementById("actStatTitles");
    if (elStreak) elStreak.textContent = String(streak);
    if (elWeek) elWeek.textContent = String(weekCount);
    if (elTitles) elTitles.textContent = String(allEntries.length);

    const watchList = list.filter((x) => x.kind !== "added");

    // Live subtitles
    const subHistory = document.getElementById("actSubHistory");
    if (subHistory) {
      if (watchList.length) {
        const latest = watchList[0];
        const latestLabel = typeof formatHistoryRowLabel === "function"
          ? formatHistoryRowLabel(latest)
          : `${typeof isReadingCategory === "function" && isReadingCategory(latest.category) ? "Ch" : "Ep"} ${latest.episodeAfter}`;
        subHistory.textContent = `Latest: ${latestLabel} · ${timeAgo(latest.at)}`;
      } else if (list.length) {
        subHistory.textContent = `${list.length} library log${list.length === 1 ? "" : "s"} · tap to view`;
      } else {
        subHistory.textContent = "Episode timeline, notes & streak";
      }
    }
    const subRecap = document.getElementById("actSubRecap");
    if (subRecap) subRecap.textContent = weekCount ? `${weekCount} logged in the last 7 days` : "Weekly pace & targets";
    const subStats = document.getElementById("actSubStats");
    if (subStats) subStats.textContent = `${allEntries.length} tracked · ${completedCount} completed`;

    // Milestone progress
    const tiers = [10, 25, 50, 100, 200, 500];
    const target = tiers.find((t) => completedCount < t) || (Math.ceil((completedCount + 1) / 100) * 100);
    const pct = Math.min(100, Math.round((completedCount / target) * 100));
    const elMeta = document.getElementById("actMilestoneMeta");
    const elFill = document.getElementById("actMilestoneFill");
    if (elMeta) elMeta.textContent = `${completedCount} / ${target} completed`;
    if (elFill) elFill.style.width = `${pct}%`;

    // Hide "View all" when there are no logs yet
    if (viewAllBtn) {
      viewAllBtn.classList.toggle("hidden", !list.length);
    }

    // Recent activity preview (last 3 watch/progress logs — excludes Added noise)
    const recentEl = document.getElementById("activityRecentList");
    if (recentEl) {
      recentEl.innerHTML = "";
      if (!watchList.length) {
        recentEl.innerHTML = `<p class="activity-recent-empty">No recent watch sessions yet. Tick an episode in your Library to start tracking.</p>`;
      } else {
        watchList.slice(0, 3).forEach((ev) => {
          const entryMatch = typeof findEntryForHistory === "function" ? findEntryForHistory(ev) : null;
          const labelText = typeof formatHistoryRowLabel === "function"
            ? formatHistoryRowLabel(ev)
            : `${typeof isReadingCategory === "function" && isReadingCategory(ev.category) ? "Ch" : "Ep"} ${ev.episodeAfter}`;
          const rewatchTag = ev.kind === "rewatch" ? " · Rewatch" : "";
          const ratingTag = ev.miniRating != null ? ` · ★ ${ev.miniRating}` : "";

          const row = document.createElement("div");
          row.className = "activity-recent-row";

          if (typeof createWhThumbEl === "function") {
            const thumb = createWhThumbEl(entryMatch, ev.category, ev.title, ev.poster || "");
            thumb.classList.add("activity-recent-thumb");
            row.appendChild(thumb);
          }

          const main = document.createElement("div");
          main.className = "activity-recent-main";
          const titleEl = document.createElement("strong");
          titleEl.textContent = ev.title || "Untitled";
          const subEl = document.createElement("span");
          subEl.textContent = `${ev.category} · ${labelText}${rewatchTag}${ratingTag}`;
          main.append(titleEl, subEl);

          const timeEl = document.createElement("span");
          timeEl.className = "activity-recent-time";
          timeEl.textContent = timeAgo(ev.at);

          row.append(main, timeEl);

          if (entryMatch) {
            row.classList.add("is-clickable");
            row.setAttribute("role", "button");
            row.setAttribute("tabindex", "0");
            const openItem = () => {
              if (typeof rememberModalReturn === "function") {
                rememberModalReturn("activityHubModal", () => openActivityHub(true));
              }
              modal.classList.add("hidden");
              if (typeof syncModalScrollState === "function") syncModalScrollState();
              openDetailsSheet(entryMatch);
            };
            row.addEventListener("click", openItem);
            row.addEventListener("keydown", (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                openItem();
              }
            });
          }

          recentEl.appendChild(row);
        });
      }
    }
  }

  const openActivityHub = (preserveScroll = false) => {
    if (typeof closeToolsMenu === "function") closeToolsMenu();
    hydrateActivityHub();
    modal.classList.remove("hidden");
    const body = modal.querySelector(".activity-hub-body");
    if (body && !preserveScroll) body.scrollTop = 0;
    if (typeof syncModalScrollState === "function") syncModalScrollState();
  };

  const closeActivityHub = () => {
    modal.classList.add("hidden");
    if (typeof syncModalScrollState === "function") syncModalScrollState();
  };

  openBtn.addEventListener("click", () => openActivityHub(false));
  closeBtn?.addEventListener("click", closeActivityHub);
  backBtn?.addEventListener("click", closeActivityHub);
  viewAllBtn?.addEventListener("click", () => {
    document.getElementById("openWatchHistoryBtn")?.click();
  });

  // Refresh live stats whenever Activity Hub becomes visible again (e.g. returning from Watch History)
  const obs = new MutationObserver(() => {
    if (!modal.classList.contains("hidden")) hydrateActivityHub();
  });
  obs.observe(modal, { attributes: true, attributeFilter: ["class"] });
})();




/* ===== v0.9.49: More Button Open-on-Touch + Unified Drill-Down Filters Controller ===== */
(() => {
  // More button: open immediately on touch/pointerdown instead of release
  const details = document.getElementById("toolsMenuDetails");
  const summary = details ? details.querySelector("summary.tools-menu-trigger") : null;
  if (details && summary) {
    let handledOnPointerDown = false;
    summary.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      handledOnPointerDown = true;
      e.preventDefault();
      details.open = !details.open;
    });
    summary.addEventListener("click", (e) => {
      if (handledOnPointerDown) {
        handledOnPointerDown = false;
        e.preventDefault();
        return;
      }
    });
    document.addEventListener("pointerdown", (e) => {
      if (!details.open) return;
      if (!details.contains(e.target)) {
        details.open = false;
      }
    }, { passive: true });
  }
})();

(() => {
  const btn = document.getElementById("libraryFiltersBtn");
  const badgeEl = document.getElementById("libraryFiltersBadge");
  const modal = document.getElementById("libraryFiltersModal");
  const closeBtn = document.getElementById("closeLibraryFiltersBtn");
  const mainHeader = document.getElementById("flMainHeader");
  const subHeader = document.getElementById("flSubHeader");
  const subBackBtn = document.getElementById("flSubBackBtn");
  const subTitle = document.getElementById("flSubTitle");
  const subClearBtn = document.getElementById("flSubClearBtn");
  const mainView = document.getElementById("flMainView");
  const subView = document.getElementById("flSubView");
  const subSearchWrap = document.getElementById("flSubSearchWrap");
  const subSearchInput = document.getElementById("flSubSearchInput");
  const checkList = document.getElementById("flCheckList");
  const clearAllBtn = document.getElementById("flClearAllBtn");
  const applyBtn = document.getElementById("flApplyBtn");
  const bingeSwitch = document.getElementById("flBingeSwitch");
  const bingeRow = document.getElementById("flBingeToggleRow");
  if (!btn || !modal) return;

  const valEls = {
    status: document.getElementById("flValStatus"),
    airing: document.getElementById("flValAiring"),
    genre: document.getElementById("flValGenre"),
    count: document.getElementById("flValCount"),
    length: document.getElementById("flValLength"),
    year: document.getElementById("flValYear")
  };

  const LABELS = {
    airing: { finished: "Finished", airing: "Airing", upcoming: "Upcoming" },
    count: { short: "Short (≤13)", medium: "Medium (14–26)", long: "Long (27+)" },
    length: { short: "Under 20 min", medium: "20–40 min", long: "Over 40 min" },
    year: { "2026": "2026", "2020-2025": "2020–2025", "2010s": "2010s", older: "Older" }
  };

  const FACET_TITLES = {
    status: "Status",
    airing: "Airing status",
    genre: "Genre",
    count: "Episode count",
    length: "Episode length",
    year: "Release year"
  };

  const committed = {
    airing: "",      // "" | "finished" | "airing" | "upcoming"
    count: "",       // "" | "short" | "medium" | "long"
    length: "",      // "" | "short" | "medium" | "long"
    genres: [],      // string[]
    yearBucket: "",  // "" | "2026" | "2020-2025" | "2010s" | "older"
    bingeOnly: false
  };

  let draft = null;
  let activeSubFacet = null;

  let memoCacheSize = -1;
  let memoCacheMap = null;
  let memoGenres = null;
  let memoEntriesLen = -1;

  function getCacheIndex() {
    const curSize = (typeof detailsCache !== "undefined" && detailsCache && typeof detailsCache.size === "number")
      ? detailsCache.size : 0;
    const curEntriesLen = (typeof entries !== "undefined" && Array.isArray(entries)) ? entries.length : 0;
    if (memoCacheMap && memoCacheSize === curSize && memoEntriesLen === curEntriesLen) return memoCacheMap;
    const map = new Map();
    try {
      if (curSize > 0) {
        detailsCache.forEach((val, key) => {
          const data = (val && typeof val === "object" && "data" in val) ? val.data : val;
          if (data && typeof data === "object") map.set(String(key), data);
        });
      }
    } catch (_) {}
    memoCacheSize = curSize;
    memoEntriesLen = curEntriesLen;
    memoCacheMap = map;
    memoGenres = null;
    return map;
  }

  function getItemCachedPayload(item) {
    const map = getCacheIndex();
    try {
      if (typeof getDetailsCacheKey === "function") {
        const key = String(getDetailsCacheKey(item));
        if (map.has(key)) return map.get(key);
      }
    } catch (_) {}
    const titleLc = String(item.title || "").trim().toLowerCase();
    if (!titleLc) return null;
    for (const [k, v] of map.entries()) {
      if (k.toLowerCase().includes(titleLc)) return v;
    }
    return null;
  }

  function getEntryGenres(item) {
    const direct = normalizeGenresArray(item.genres || item.genre);
    if (direct.length) return direct;
    const cached = getItemCachedPayload(item);
    if (cached && cached.genres) return normalizeGenresArray(cached.genres);
    return [];
  }

  // Upcoming ("Not yet aired") checked FIRST so it is never misclassified as Airing
  function getEntryAiringKind(item) {
    const cached = getItemCachedPayload(item);
    const raw = String(
      item.airStatus || item.airingStatus || item.releaseStatus ||
      (cached && (cached.airStatus || cached.airingStatus || cached.status || cached.statusBadge || "")) ||
      ""
    ).toLowerCase().trim();
    if (!raw) return "";
    if (
      raw.includes("not yet") ||
      raw.includes("not_yet") ||
      raw.includes("upcom") ||
      raw.includes("unreleased") ||
      raw.includes("announce") ||
      raw.includes("in development") ||
      raw.includes("future")
    ) {
      return "upcoming";
    }
    if (
      raw.includes("finish") ||
      raw.includes("complete") ||
      raw.includes("ended") ||
      raw === "released"
    ) {
      return "finished";
    }
    if (
      raw.includes("air") ||
      raw.includes("ongoing") ||
      raw.includes("releasing") ||
      raw.includes("current") ||
      raw.includes("running") ||
      raw.includes("publishing")
    ) {
      return "airing";
    }
    return "";
  }

  function getEntryYear(item) {
    const cached = getItemCachedPayload(item);
    const y =
      item.releaseYear ||
      item.year ||
      item.releaseDate ||
      (cached && (cached.releaseYear || cached.year || cached.releaseDate || cached.subline || "")) ||
      "";
    const m = String(y).match(/\b(19\d{2}|20\d{2})\b/);
    return m ? Number(m[1]) : 0;
  }

  function getEntryRuntimeMinutes(item) {
    if (!item || item.category === "Comic") return 0;
    const direct = parseDurationMinutes(item.runtime || item.episodeDuration);
    if (direct) return direct;
    const cached = getItemCachedPayload(item);
    if (cached) {
      const fromCache = parseDurationMinutes(cached.runtime || cached.duration);
      if (fromCache) return fromCache;
      if (cached.subline) {
        const subMin = String(cached.subline).match(/(\d{1,3})\s*min/i);
        if (subMin) return Number(subMin[1]);
      }
    }
    return 0;
  }

  function matchesAdvanced(item, f) {
    if (!item || !f) return true;
    if (f.bingeOnly) {
      const kind = getEntryAiringKind(item);
      if (kind !== "finished" || item.status === "Completed" || item.status === "Dropped") return false;
    }
    if (f.airing) {
      const kind = getEntryAiringKind(item);
      if (kind !== f.airing) return false;
    }
    if (f.count) {
      const tot = Number(item.totalEpisodes) || 0;
      if (!tot) return false;
      if (f.count === "short" && !(tot <= 13)) return false;
      if (f.count === "medium" && !(tot >= 14 && tot <= 26)) return false;
      if (f.count === "long" && !(tot >= 27)) return false;
    }
    if (f.length) {
      const rt = getEntryRuntimeMinutes(item);
      if (!rt) return false;
      if (f.length === "short" && !(rt < 20)) return false;
      if (f.length === "medium" && !(rt >= 20 && rt <= 40)) return false;
      if (f.length === "long" && !(rt > 40)) return false;
    }
    if (f.genres && f.genres.length) {
      const gs = getEntryGenres(item);
      if (!f.genres.every((g) => gs.includes(g))) return false;
    }
    if (f.yearBucket) {
      const yr = getEntryYear(item);
      if (!yr) return false;
      if (f.yearBucket === "2026" && yr !== 2026) return false;
      if (f.yearBucket === "2020-2025" && !(yr >= 2020 && yr <= 2025)) return false;
      if (f.yearBucket === "2010s" && !(yr >= 2010 && yr <= 2019)) return false;
      if (f.yearBucket === "older" && !(yr < 2010)) return false;
    }
    return true;
  }

  function effectiveStatusesFor(statusSet) {
    const avail = typeof getAvailableFilterStatuses === "function"
      ? getAvailableFilterStatuses(libraryCategoryFilter)
      : [];
    if (!statusSet || !statusSet.size) return [];
    const eff = avail.filter((st) => statusSet.has(st));
    if (eff.length === avail.length) return [];
    return eff;
  }

  function countActiveFilters(f, statusSet) {
    let n = 0;
    if (effectiveStatusesFor(statusSet).length > 0) n++;
    if (f.airing) n++;
    if (f.genres && f.genres.length) n++;
    if (f.count) n++;
    if (f.length) n++;
    if (f.yearBucket) n++;
    if (f.bingeOnly) n++;
    return n;
  }

  function computeDraftMatchCount() {
    if (!draft) return entries.length;
    const query = (searchFilterInput?.value || "").trim().toLowerCase();
    const effSt = effectiveStatusesFor(draft.statuses);
    const effSet = new Set(effSt);
    let count = 0;
    for (let i = 0; i < entries.length; i++) {
      const item = entries[i];
      if (libraryCategoryFilter !== "All" && item.category !== libraryCategoryFilter) continue;
      if (activeListFilter && !(item.lists || []).includes(activeListFilter)) continue;
      if (effSet.size > 0 && !effSet.has(item.status)) continue;
      if (query && !entryMatchesTitleQuery(item, query)) continue;
      if (!matchesAdvanced(item, draft)) continue;
      count++;
    }
    return count;
  }

  window.__libFiltersMatch = (item) => matchesAdvanced(item, committed);
  window.__libFiltersActiveCount = () => countActiveFilters(committed, selectedFilterStatuses);

  function syncBadge() {
    const n = countActiveFilters(committed, selectedFilterStatuses);
    btn.classList.toggle("has-active", n > 0);
    if (badgeEl) {
      badgeEl.textContent = String(n);
      badgeEl.classList.toggle("hidden", n === 0);
    }
  }
  window.__libFiltersSyncBadge = syncBadge;

  function resetAllCommitted() {
    committed.airing = "";
    committed.count = "";
    committed.length = "";
    committed.genres = [];
    committed.yearBucket = "";
    committed.bingeOnly = false;
    selectedFilterStatuses = new Set();
    if (typeof saveStatusFilter === "function") saveStatusFilter();
    if (typeof updateFilterStatusTriggerLabel === "function") updateFilterStatusTriggerLabel();
    syncBadge();
    if (typeof renderLibraryGrid === "function") renderLibraryGrid();
  }
  window.__libFiltersResetAll = resetAllCommitted;

  function getGenreList() {
    getCacheIndex();
    if (memoGenres) return memoGenres;
    const freq = new Map();
    const defaults = ["Action", "Adventure", "Comedy", "Drama", "Fantasy", "Horror", "Mystery", "Romance", "Sci-Fi", "Slice of Life", "Supernatural", "Thriller"];
    defaults.forEach((g) => freq.set(g, 0));
    (typeof entries !== "undefined" && Array.isArray(entries) ? entries : []).forEach((item) => {
      getEntryGenres(item).forEach((g) => freq.set(g, (freq.get(g) || 0) + 1));
    });
    memoGenres = Array.from(freq.entries())
      .sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0]))
      .map((pair) => pair[0]);
    return memoGenres;
  }

  function formatMultiSummary(arr) {
    if (!arr.length) return "All";
    if (arr.length === 1) return arr[0];
    if (arr.length === 2) return `${arr[0]}, ${arr[1]}`;
    return `${arr.length} selected`;
  }

  function syncFooter() {
    if (!draft) return;
    const activeN = countActiveFilters(draft, draft.statuses);
    if (clearAllBtn) {
      clearAllBtn.disabled = activeN === 0;
    }
    if (applyBtn) {
      const m = computeDraftMatchCount();
      applyBtn.textContent = `Show ${m} ${m === 1 ? "title" : "titles"}`;
    }
  }

  function renderMainSummary() {
    if (!draft) return;
    const effSt = effectiveStatusesFor(draft.statuses);
    const setVal = (key, text, isActive) => {
      const el = valEls[key];
      if (!el) return;
      el.textContent = text;
      el.classList.toggle("is-active", Boolean(isActive));
    };

    setVal("status", formatMultiSummary(effSt), effSt.length > 0);
    setVal("airing", draft.airing ? (LABELS.airing[draft.airing] || draft.airing) : "All", Boolean(draft.airing));
    setVal("genre", formatMultiSummary(draft.genres), draft.genres.length > 0);
    setVal("count", draft.count ? (LABELS.count[draft.count] || draft.count) : "All", Boolean(draft.count));
    setVal("length", draft.length ? (LABELS.length[draft.length] || draft.length) : "All", Boolean(draft.length));
    setVal("year", draft.yearBucket ? (LABELS.year[draft.yearBucket] || draft.yearBucket) : "All", Boolean(draft.yearBucket));

    if (bingeSwitch) {
      bingeSwitch.setAttribute("aria-checked", String(Boolean(draft.bingeOnly)));
      bingeSwitch.classList.toggle("is-on", Boolean(draft.bingeOnly));
    }
    syncFooter();
  }

  function getFacetOptions(facet) {
    if (facet === "status") {
      const avail = typeof getAvailableFilterStatuses === "function"
        ? getAvailableFilterStatuses(libraryCategoryFilter)
        : ["Watching", "Reading", "Plan to Watch", "Plan to Read", "Completed", "On Hold", "Dropped"];
      return { multi: true, options: avail.map((s) => ({ value: s, label: s })) };
    }
    if (facet === "airing") {
      return {
        multi: false,
        options: [
          { value: "finished", label: "Finished" },
          { value: "airing", label: "Airing" },
          { value: "upcoming", label: "Upcoming" }
        ]
      };
    }
    if (facet === "genre") {
      return {
        multi: true,
        options: getGenreList().map((g) => ({ value: g, label: g }))
      };
    }
    if (facet === "count") {
      return {
        multi: false,
        options: [
          { value: "short", label: "Short (≤13)" },
          { value: "medium", label: "Medium (14–26)" },
          { value: "long", label: "Long (27+)" }
        ]
      };
    }
    if (facet === "length") {
      return {
        multi: false,
        options: [
          { value: "short", label: "Under 20 min" },
          { value: "medium", label: "20–40 min" },
          { value: "long", label: "Over 40 min" }
        ]
      };
    }
    if (facet === "year") {
      return {
        multi: false,
        options: [
          { value: "2026", label: "2026" },
          { value: "2020-2025", label: "2020–2025" },
          { value: "2010s", label: "2010s" },
          { value: "older", label: "Older" }
        ]
      };
    }
    return { multi: false, options: [] };
  }

  function isOptionSelected(facet, value) {
    if (!draft) return false;
    if (facet === "status") return draft.statuses.has(value);
    if (facet === "genre") return draft.genres.includes(value);
    if (facet === "airing") return draft.airing === value;
    if (facet === "count") return draft.count === value;
    if (facet === "length") return draft.length === value;
    if (facet === "year") return draft.yearBucket === value;
    return false;
  }

  function hasFacetSelection(facet) {
    if (!draft) return false;
    if (facet === "status") return effectiveStatusesFor(draft.statuses).length > 0 || draft.statuses.size > 0;
    if (facet === "genre") return draft.genres.length > 0;
    if (facet === "airing") return Boolean(draft.airing);
    if (facet === "count") return Boolean(draft.count);
    if (facet === "length") return Boolean(draft.length);
    if (facet === "year") return Boolean(draft.yearBucket);
    return false;
  }

  function clearFacet(facet) {
    if (!draft) return;
    if (facet === "status") draft.statuses = new Set();
    else if (facet === "genre") draft.genres = [];
    else if (facet === "airing") draft.airing = "";
    else if (facet === "count") draft.count = "";
    else if (facet === "length") draft.length = "";
    else if (facet === "year") draft.yearBucket = "";
  }

  function toggleFacetOption(facet, value) {
    if (!draft) return;
    if (facet === "status") {
      if (draft.statuses.has(value)) draft.statuses.delete(value);
      else draft.statuses.add(value);
    } else if (facet === "genre") {
      if (draft.genres.includes(value)) draft.genres = draft.genres.filter((x) => x !== value);
      else draft.genres.push(value);
    } else if (facet === "airing") {
      draft.airing = draft.airing === value ? "" : value;
      if (draft.airing === "airing" || draft.airing === "upcoming") {
        draft.bingeOnly = false;
      }
    } else if (facet === "count") {
      draft.count = draft.count === value ? "" : value;
    } else if (facet === "length") {
      draft.length = draft.length === value ? "" : value;
    } else if (facet === "year") {
      draft.yearBucket = draft.yearBucket === value ? "" : value;
    }
  }

  function renderSubView(facet) {
    if (!draft || !checkList) return;
    activeSubFacet = facet;
    if (subTitle) subTitle.textContent = FACET_TITLES[facet] || "Filter";
    if (subClearBtn) subClearBtn.classList.toggle("hidden", !hasFacetSelection(facet));

    const { multi, options } = getFacetOptions(facet);
    const showSearch = facet === "genre" && options.length > 6;
    if (subSearchWrap) subSearchWrap.classList.toggle("hidden", !showSearch);
    const q = (showSearch && subSearchInput ? subSearchInput.value : "").trim().toLowerCase();
    const visible = q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;

    checkList.innerHTML = "";
    if (!visible.length) {
      const empty = document.createElement("div");
      empty.className = "fl-sub-empty";
      empty.textContent = "No matching options";
      checkList.appendChild(empty);
    } else {
      visible.forEach((opt) => {
        const selected = isOptionSelected(facet, opt.value);
        const row = document.createElement("button");
        row.type = "button";
        row.className = "fl-check-row" + (selected ? " is-selected" : "");
        row.setAttribute("role", multi ? "checkbox" : "radio");
        row.setAttribute("aria-checked", String(selected));

        const lbl = document.createElement("span");
        lbl.className = "fl-check-label";
        lbl.textContent = opt.label;

        const box = document.createElement("span");
        box.className = (multi ? "fl-checkbox" : "fl-radio") + (selected ? " is-checked" : "");
        box.textContent = selected ? "✓" : "";

        row.append(lbl, box);
        row.addEventListener("click", () => {
          toggleFacetOption(facet, opt.value);
          renderSubView(facet);
          syncFooter();
        });
        checkList.appendChild(row);
      });
    }
    syncFooter();
  }

  function showMainView() {
    activeSubFacet = null;
    if (subSearchInput) subSearchInput.value = "";
    subHeader?.classList.add("hidden");
    subView?.classList.add("hidden");
    mainHeader?.classList.remove("hidden");
    mainView?.classList.remove("hidden");
    renderMainSummary();
  }

  function openSubView(facet) {
    if (subSearchInput) subSearchInput.value = "";
    mainHeader?.classList.add("hidden");
    mainView?.classList.add("hidden");
    subHeader?.classList.remove("hidden");
    subView?.classList.remove("hidden");
    renderSubView(facet);
    if (subView) subView.scrollTop = 0;
  }

  function openSheet() {
    memoGenres = null;
    draft = {
      statuses: new Set(selectedFilterStatuses),
      airing: committed.airing,
      count: committed.count,
      length: committed.length,
      genres: [...committed.genres],
      yearBucket: committed.yearBucket,
      bingeOnly: committed.bingeOnly
    };
    showMainView();
    modal.classList.remove("hidden");
    btn.setAttribute("aria-expanded", "true");
    if (typeof syncModalScrollState === "function") syncModalScrollState();
  }

  function closeSheet() {
    activeSubFacet = null;
    draft = null;
    modal.classList.add("hidden");
    btn.setAttribute("aria-expanded", "false");
    if (typeof syncModalScrollState === "function") syncModalScrollState();
  }

  btn.addEventListener("click", openSheet);
  closeBtn?.addEventListener("click", closeSheet);
  modal.addEventListener("click", (e) => { if (e.target === modal) closeSheet(); });

  mainView?.querySelectorAll("[data-fl-open]").forEach((row) => {
    row.addEventListener("click", () => openSubView(row.dataset.flOpen));
  });

  const toggleBinge = () => {
    if (!draft) return;
    draft.bingeOnly = !draft.bingeOnly;
    if (draft.bingeOnly && (draft.airing === "airing" || draft.airing === "upcoming")) {
      draft.airing = "";
    }
    renderMainSummary();
  };
  bingeRow?.addEventListener("click", toggleBinge);

  subBackBtn?.addEventListener("click", showMainView);
  subClearBtn?.addEventListener("click", () => {
    if (!activeSubFacet) return;
    clearFacet(activeSubFacet);
    renderSubView(activeSubFacet);
  });
  subSearchInput?.addEventListener("input", () => {
    if (activeSubFacet) renderSubView(activeSubFacet);
  });

  clearAllBtn?.addEventListener("click", () => {
    if (!draft) return;
    draft.statuses = new Set();
    draft.airing = "";
    draft.count = "";
    draft.length = "";
    draft.genres = [];
    draft.yearBucket = "";
    draft.bingeOnly = false;
    if (activeSubFacet) renderSubView(activeSubFacet);
    else renderMainSummary();
  });

  applyBtn?.addEventListener("click", () => {
    if (!draft) return;
    const effSt = effectiveStatusesFor(draft.statuses);
    selectedFilterStatuses = new Set(effSt);
    if (typeof saveStatusFilter === "function") saveStatusFilter();
    if (typeof updateFilterStatusTriggerLabel === "function") updateFilterStatusTriggerLabel();

    committed.airing = draft.airing;
    committed.count = draft.count;
    committed.length = draft.length;
    committed.genres = [...draft.genres];
    committed.yearBucket = draft.yearBucket;
    committed.bingeOnly = draft.bingeOnly;

    syncBadge();
    closeSheet();
    if (typeof renderLibraryGrid === "function") renderLibraryGrid();
  });

  syncBadge();
})();

/* ===== v0.9.34: Block swipes that have nothing to scroll (prevents two-tap Back on iOS) ===== */
(() => {
  let startX = 0;
  let startY = 0;

  document.addEventListener("touchstart", (ev) => {
    startX = ev.touches[0].clientX;
    startY = ev.touches[0].clientY;
  }, { passive: true, capture: true });

  document.addEventListener("touchmove", (ev) => {
    if (ev.touches.length !== 1 || !ev.cancelable) return;
    const target = ev.target instanceof Element ? ev.target : ev.target.parentElement;
    if (!target || target.closest('input[type="range"]')) return;
    const inOverlay = document.body.classList.contains("modal-open") ||
      target.closest(".modal-backdrop, .sheet-backdrop, .picker-backdrop, .wh-page");
    if (!inOverlay) return;

    const dx = ev.touches[0].clientX - startX;
    const dy = ev.touches[0].clientY - startY;
    const sideways = Math.abs(dx) > Math.abs(dy);

    for (let el = target; el && el !== document.body; el = el.parentElement) {
      const style = getComputedStyle(el);
      if (!/(auto|scroll)/.test(sideways ? style.overflowX : style.overflowY)) continue;
      const max = sideways ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight;
      if (max <= 1) continue;
      const pos = sideways ? el.scrollLeft : el.scrollTop;
      if ((sideways ? dx : dy) > 0 ? pos > 0 : pos < max - 1) return;
    }
    ev.preventDefault();
  }, { passive: false, capture: true });
})();

/* ===== v0.9.62: First-Time NUX Welcome Wiring ===== */
const NUX_DISMISSED_KEY = "media_tracker_nux_dismissed_v1";

function closeNuxWelcomeModal(markDismissed = true) {
  const modal = document.getElementById("nuxWelcomeModal");
  if (!modal) return;
  modal.classList.add("hidden");
  if (markDismissed) {
    try { localStorage.setItem(NUX_DISMISSED_KEY, "1"); } catch {}
  }
  if (typeof syncModalScrollState === "function") syncModalScrollState();
}

function maybeShowNuxWelcomeModal() {
  const modal = document.getElementById("nuxWelcomeModal");
  if (!modal) return;
  let dismissed = false;
  try { dismissed = localStorage.getItem(NUX_DISMISSED_KEY) === "1"; } catch {}
  if (dismissed) return;
  if (Array.isArray(entries) && entries.length > 0) return;
  modal.classList.remove("hidden");
  if (typeof syncModalScrollState === "function") syncModalScrollState();
}

function initNuxWelcomeModal() {
  const modal = document.getElementById("nuxWelcomeModal");
  if (!modal || modal.dataset.nuxBound === "1") return;
  modal.dataset.nuxBound = "1";

  document.getElementById("nuxSkipBtn")?.addEventListener("click", () => closeNuxWelcomeModal(true));
  document.getElementById("nuxContinueBtn")?.addEventListener("click", () => closeNuxWelcomeModal(true));
  modal.addEventListener("click", (e) => {
    if (e.target.id === "nuxWelcomeModal") closeNuxWelcomeModal(true);
  });
  document.getElementById("nuxDiscoverBtn")?.addEventListener("click", () => {
    closeNuxWelcomeModal(true);
    const navBtn = document.getElementById("mobileDiscoverNavBtn") || document.getElementById("openDiscoverBtn");
    if (navBtn) navBtn.click();
  });
  document.getElementById("nuxImportBtn")?.addEventListener("click", () => {
    closeNuxWelcomeModal(true);
    const btnEl = document.getElementById("importBtn");
    const inputEl = document.getElementById("importFileInput");
    if (btnEl) btnEl.click();
    else if (inputEl) {
      inputEl.value = "";
      inputEl.click();
    }
  });

  // Show only on genuinely empty first-time installs after initial state hydration
  setTimeout(maybeShowNuxWelcomeModal, 350);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initNuxWelcomeModal);
} else {
  initNuxWelcomeModal();
}

document.getElementById("legacyExportNowBtn")?.addEventListener("click", () => {
  authModal.classList.add("hidden");
  syncModalScrollState();
  exportBtn.click();
});
document.getElementById("dismissLegacyBannerBtn")?.addEventListener("click", () => {
  if (currentUser) {
    try { localStorage.setItem(`mt_legacy_banner_dismissed_${currentUser.uid}`, "1"); } catch {}
  }
  document.getElementById("legacyEmailBanner")?.classList.add("hidden");
});
