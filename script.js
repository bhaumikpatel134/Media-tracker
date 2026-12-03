const STORAGE_KEY = "personal_media_tracker_v1";

let mediaItems = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
let currentFilter = "All";

// DOM Elements
const form = document.getElementById("mediaForm");
const formTitle = document.getElementById("formTitle");
const editIdInput = document.getElementById("editId");
const titleInput = document.getElementById("title");
const categorySelect = document.getElementById("category");
const statusSelect = document.getElementById("status");
const seasonInput = document.getElementById("season");
const episodeInput = document.getElementById("episode");
const partInput = document.getElementById("part");
const timestampInput = document.getElementById("timestamp");
const notesInput = document.getElementById("notes");
const cancelEditBtn = document.getElementById("cancelEditBtn");
const mediaList = document.getElementById("mediaList");
const searchInput = document.getElementById("searchInput");

// Toggle fields between Movie (Part #) and Shows (Season & Episode #)
function toggleCategoryFields() {
  const isMovie = categorySelect.value === "Movie";
  document.querySelectorAll(".show-field").forEach(el => el.classList.toggle("hidden", isMovie));
  document.querySelectorAll(".movie-field").forEach(el => el.classList.toggle("hidden", !isMovie));
}

categorySelect.addEventListener("change", toggleCategoryFields);

// Auto-format timestamp as HH:MM:SS when typing numbers
timestampInput.addEventListener("input", (e) => {
  let digits = e.target.value.replace(/\D/g, "").slice(0, 6);
  let parts = [];
  if (digits.length > 0) parts.push(digits.slice(0, 2));
  if (digits.length > 2) parts.push(digits.slice(2, 4));
  if (digits.length > 4) parts.push(digits.slice(4, 6));
  e.target.value = parts.join(":");
});

// Save to LocalStorage
function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(mediaItems));
  renderList();
}

// Add or Update Entry
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const isMovie = categorySelect.value === "Movie";
  const editId = editIdInput.value;

  const entry = {
    id: editId ? Number(editId) : Date.now(),
    title: titleInput.value.trim(),
    category: categorySelect.value,
    status: statusSelect.value,
    season: isMovie ? null : Number(seasonInput.value) || 1,
    episode: isMovie ? null : Number(episodeInput.value) || 1,
    part: isMovie && partInput.value ? Number(partInput.value) : null,
    timestamp: timestampInput.value.trim() || "00:00:00",
    notes: notesInput.value.trim(),
    updatedAt: Date.now()
  };

  if (editId) {
    const idx = mediaItems.findIndex(item => item.id === Number(editId));
    if (idx !== -1) mediaItems[idx] = entry;
  } else {
    mediaItems.unshift(entry);
  }

  resetForm();
  saveData();
});

function resetForm() {
  form.reset();
  editIdInput.value = "";
  formTitle.textContent = "Add New Title";
  cancelEditBtn.classList.add("hidden");
  seasonInput.value = 1;
  episodeInput.value = 1;
  toggleCategoryFields();
}

cancelEditBtn.addEventListener("click", resetForm);

// Quick +1 Episode button
window.nextEpisode = function(id) {
  const item = mediaItems.find(i => i.id === id);
  if (!item || item.category === "Movie") return;
  item.episode = (item.episode || 1) + 1;
  item.timestamp = "00:00:00";
  item.updatedAt = Date.now();
  saveData();
};

// Populate form for editing
window.editItem = function(id) {
  const item = mediaItems.find(i => i.id === id);
  if (!item) return;

  editIdInput.value = item.id;
  titleInput.value = item.title;
  categorySelect.value = item.category;
  statusSelect.value = item.status;
  toggleCategoryFields();

  if (item.category === "Movie") {
    partInput.value = item.part || "";
  } else {
    seasonInput.value = item.season || 1;
    episodeInput.value = item.episode || 1;
  }

  timestampInput.value = item.timestamp || "00:00:00";
  notesInput.value = item.notes || "";

  formTitle.textContent = `Editing: ${item.title}`;
  cancelEditBtn.classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
};

// Delete entry
window.deleteItem = function(id) {
  if (!confirm("Delete this entry?")) return;
  mediaItems = mediaItems.filter(i => i.id !== id);
  saveData();
};

// Filter Tabs & Search
document.getElementById("categoryTabs").addEventListener("click", (e) => {
  if (!e.target.classList.contains("tab")) return;
  document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
  e.target.classList.add("active");
  currentFilter = e.target.dataset.filter;
  renderList();
});

searchInput.addEventListener("input", renderList);

// Render Cards
function renderList() {
  const query = searchInput.value.toLowerCase();

  const filtered = mediaItems
    .filter(item => {
      const matchesFilter =
        currentFilter === "All" ||
        item.category === currentFilter ||
        item.status === currentFilter;
      const matchesSearch =
        item.title.toLowerCase().includes(query) ||
        (item.notes && item.notes.toLowerCase().includes(query));
      return matchesFilter && matchesSearch;
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);

  if (filtered.length === 0) {
    mediaList.innerHTML = `<div class="empty-state">No entries found. Add a movie, anime, series, or K-drama above!</div>`;
    return;
  }

  mediaList.innerHTML = filtered.map(item => {
    const isMovie = item.category === "Movie";
    const progressLabel = isMovie
      ? (item.part ? `Part ${item.part}` : "Full Movie")
      : `S${String(item.season).padStart(2, "0")} • E${String(item.episode).padStart(2, "0")}`;

    return `
      <div class="media-card">
        <div>
          <div class="card-header">
            <h3 class="card-title">${escapeHTML(item.title)}</h3>
          </div>
          <div class="badges">
            <span class="badge badge-cat">${item.category}</span>
            <span class="badge badge-${item.status}">${item.status}</span>
          </div>
        </div>

        <div class="progress-box">
          <span>${progressLabel}</span>
          <span class="timestamp-tag">⏱ ${escapeHTML(item.timestamp)}</span>
        </div>

        ${item.notes ? `<p class="notes">📝 ${escapeHTML(item.notes)}</p>` : ""}

        <div class="card-actions">
          ${!isMovie ? `<button class="btn-sm btn-ep" onclick="nextEpisode(${item.id})">+1 Ep</button>` : ""}
          <button class="btn-sm btn-secondary" onclick="editItem(${item.id})">Edit</button>
          <button class="btn-sm btn-delete" onclick="deleteItem(${item.id})">Delete</button>
        </div>
      </div>
    `;
  }).join("");
}

function escapeHTML(str) {
  return String(str).replace(/[&<>"']/g, m => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[m]);
}

// Export & Import JSON Backup
document.getElementById("exportBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(mediaItems, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `media-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById("importInput").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (event) => {
    try {
      const imported = JSON.parse(event.target.result);
      if (Array.isArray(imported)) {
        mediaItems = imported;
        saveData();
        alert("Backup restored successfully!");
      }
    } catch {
      alert("Invalid JSON backup file.");
    }
  };
  reader.readAsText(file);
});

// Initial render
toggleCategoryFields();
renderList();
