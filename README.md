# Media Tracker

A client-side Progressive Web App (PWA) for tracking **Anime**, **Series**, **K-Dramas**, **Movies**, and **Comics** on mobile, tablet, or desktop.

> **Version:** `v4.1.14` · **Works Offline** · **Guest Mode + Optional Cloud Sync**

---

## Features

- **Multi-Category Library:** Track **Anime**, **Series**, **K-Dramas**, **Movies**, and **Comics** with statuses (*Watching* / *Reading*, *Plan to Watch* / *Plan to Read*, *Completed*, *On Hold*, *Dropped*), ratings, custom lists, and episode/chapter progress.
- **Discover & Quick Add:** Browse titles, add directly to your plan list (`+ Plan`), and add related titles from Details.
- **Watch History & Recaps:** Logs progress updates, ratings, completions, **+ Plan** adds, **Relation Adds**, **deletions**, and **undo restores** (bulk JSON/backup imports are skipped to keep the timeline clean), plus recaps and shareable summaries.
- **Tier List Maker:** Rank rated titles across **S / A / B / C / D** tiers, switch into **Clean Screenshot View** (with logo header and zero clutter), or export share cards with your app logo (posters blocked by cross-origin rules fall back to clean text/rating cards).
- **Where to Watch:** Opens a region-aware **JustWatch** search link for your selected region to check current streaming availability.
- **Backup & Restore:** Export or import your library as JSON anytime.
- **Desktop & Laptop Polish:** Centered modals/dialogs on wider screens, single-row library toolbar, higher poster-grid density, and hover lift states.

---

## Storage & Sync

- **Guest Mode (`localStorage`):** Works with no account and saves data locally on your device.
- **Optional Cloud Sync (Firebase):** Sign in with Firebase Auth to sync with Firestore if you configure it.
- **Backups:** Export JSON before clearing browser data or switching devices.

---

## Install as a PWA

Host the folder over HTTPS (for example, GitHub Pages), open the URL, and install:

- **Android (Chrome):** Menu (`⋮`) → **Install app** or **Add to Home screen**.
- **iPhone / iPad (Safari):** **Share** → **Add to Home Screen**.
- **Desktop (Chrome / Edge):** Click the **Install** icon in the address bar.

---

## Project Files

- `index.html` — App layout, modals, and `?v=4.1.14` asset links
- `style.css` — Styles, responsive rules, and desktop/screenshot layouts
- `script.js` — App logic, API lookups, Watch History, Tier List export/view, and Firebase sync
- `appearance.js` — Theme and appearance controls
- `sw.js` — Service worker (`media-tracker-v4.1.14`)
- `manifest.json` — PWA manifest (`logo.png`)
- `README.md` — Documentation

---

## Updating

1. Replace the files in your hosting folder with the new release.
2. Reload or force-close and reopen the app so `media-tracker-v4.1.14` replaces older caches.
