# 🎬 My Media Tracker

A fast, lightweight, mobile-friendly personal watchlist web app to track **Anime, Series, K-Dramas, and Movies** down to the exact second (`HH:MM:SS`). Runs 100% in the browser with zero backend required—perfect for hosting on GitHub Pages.

## ✨ Features

* **Exact-Second Timestamp Tracking:** Bookmark where you paused any episode or movie in `HH:MM:SS` format so you can resume right where you left off.
* **Category-Smart Tracking:**
  * **Anime:** Tracks episode progress (`Ep 04`) without unnecessary season clutter.
  * **Series & K-Dramas:** Tracks both Season and Episode (`S01 • E04`) and automatically detects numbered or named seasons (such as *Final Season*) from search suggestions.
  * **Movies:** Tracks optional movie parts (`Part 1`, `Part 2`) and exact playback timestamps.
* **Live Multi-Source Search Suggestions:**
  * **Anime:** Searches AniList, Kitsu, Jikan (MyAnimeList), and iTunes with automatic cover posters.
  * **Series & K-Dramas:** Uses TVMaze and iTunes, intelligently separating Korean dramas from general TV series to prevent search clashes.
  * **Movies:** Searches iTunes Movies with high-resolution poster previews.
* **One-Tap Card Controls:**
  * Increment episodes with **`+1 Ep`** (automatically resets timestamp to `00:00:00` and updates status from *Plan to Watch* to *Watching*).
  * Switch statuses (**Watching**, **Plan to Watch**, **On Hold**, **Completed**, **Dropped**) directly from the badge on any card.
  * Marking an entry as **Completed** cleanly displays a `✓ Finished` banner while preserving your saved episode count in the background.
* **Smart Duplicate & Sequel Detection:**
  * Detects exact duplicates and offers a one-tap **Overwrite** option.
  * Detects related sequels and spin-offs (e.g., *Naruto* → *Naruto: Shippuden* or *Boruto*, *Dragon Ball* → *Dragon Ball Z*), letting you mark the previous entry as **Completed** while adding the new one, overwrite it, or cancel.
* **Offline-First Storage & JSON Backup:**
  * Saves all entries automatically in browser `localStorage`.
  * Includes **Export JSON** and **Import JSON** buttons so you can back up or transfer your watchlist across devices anytime.

## 🚀 Getting Started

### Run Locally
1. Clone or download this repository.
2. Open `index.html` in any modern web browser (Chrome, Safari, Firefox, Edge).

### Deploy on GitHub Pages
1. Push `index.html`, `style.css`, and `script.js` to your GitHub repository.
2. Go to **Settings → Pages** in your repository.
3. Under **Build and deployment**, select your branch (e.g., `main`) and `/ (root)` folder, then click **Save**.
4. Open your live GitHub Pages URL and optionally add it to your phone's Home Screen for an app-like experience.

## 📁 Project Structure

```text
├── index.html   # App layout, form inputs, filters, and custom confirmation modal
├── style.css    # Dark-mode responsive UI, mobile Safari optimizations, and badge styles
├── script.js    # Multi-API search, season parser, franchise duplicate detection, and storage logic
└── README.md    # Project documentation
```

## 🛠️ Built With

* **HTML5, CSS3 & Vanilla JavaScript** (zero frameworks or build tools required)
* **Public Media APIs:** AniList GraphQL API, Kitsu API, Jikan API, TVMaze API, and iTunes Search API

---

*Built by [Bhaumik Patel](https://github.com/bhaumikpatel134) with AI-assisted development.*