# Media Tracker

A mobile-first, client-side Progressive Web App (PWA) for tracking **Anime**, **Series**, **K-Dramas**, **Movies**, and **Comics** on iOS, Android, tablet, and desktop.

> **Version:** `v0.9.63` · **Works Offline** · **Guest Mode + Optional Cloud Sync**

---

## Features

- **Multi-Category Library:** Track **Anime**, **Series**, **K-Dramas**, **Movies**, and **Comics** with statuses (*Watching* / *Reading*, *Plan to Watch* / *Plan to Read*, *Completed*, *On Hold*, *Dropped*), 1–10 ratings, rewatches, pause timestamps, custom lists, and episode/chapter progress.
- **Unified Drill-Down Filters & Sort:** Clean two-control library bar (`Sort` + `Filters`) with a native-style drill-down bottom sheet supporting **Status**, **Airing status** (*Finished*, *Airing*, *Upcoming*), **Genre** (with search), **Episode count**, **Episode length**, **Release year**, and a **Binge-ready only** toggle—complete with live matching title counts.
- **Rich Metadata & Refresh:** Automatically fetches posters, genres, release years, airing statuses, and runtimes (episode lengths for Anime, Series, and K-Dramas; real runtimes for Movies where provided) via AniList, Jikan, Kitsu, TVMaze, IMDb, iTunes, and MangaDex—and backfills missing details on existing titles with **Refresh metadata**.
- **In Rotation & Up Next:** Quick-increment (`+1 Ep` / `+1 Ch`) active titles directly from the carousel, Up Next queue, or library cards with instant **Undo**.
- **Discover & Quick Add:** Browse trending, airing, upcoming, and completed titles by category, add directly to your plan list (`+ Plan`), or add related titles from Details.
- **Activity Hub (Watch History, Recaps & Stats):** Journal-style Watch History with poster thumbnails, tap-to-open Details, search, smart session grouping, inline notes/mini-ratings, and a **Show added** toggle; tracks streaks and weekly goals; generates shareable **9:16 Recap** and **Tier List** cards; and visualizes library stats.
- **Airing Calendar:** Checks upcoming episode schedules and movie release dates for active and planned titles, with finished titles separated into a collapsed **Finished** section and clean row chips.
- **Tier List Maker:** Rank rated titles across **S / A / B / C / D** tiers with category filters.
- **Where to Watch:** Region-aware **JustWatch** search links directly inside title details.
- **Backup & Restore:** Export or import your library and watch history as JSON anytime.

---

## Storage & Sync

- **Guest Mode (`localStorage`):** Works immediately with no account—all data stays locally on your device.
- **Optional Cloud Sync (Firebase):** Sign in with Firebase Auth to sync entries and custom lists across devices via Firestore, with offline queuing when disconnected.
- **Backups:** Export a JSON backup before clearing browser data or switching devices.

---

## Install as a PWA

Host the files over HTTPS (for example, GitHub Pages), open the URL, and install:

- **iPhone / iPad (Safari):** Tap **Share** → **Add to Home Screen**.
- **Android (Chrome):** Tap Menu (`⋮`) → **Install app** or **Add to Home screen**.
- **Desktop (Chrome / Edge):** Click the **Install** icon in the address bar.

---

## Project Files

- `index.html` — App layout, modals/sheets, and `?v=0.9.63` asset links
- `style.css` — Responsive dark/light themes, safe-area alignment, and sheet layouts
- `script.js` — App logic, API lookups, drill-down filters, Watch History, and Firebase sync
- `appearance.js` — Theme and appearance controls
- `sw.js` — Service worker (`media-tracker-v0.9.63`)
- `manifest.json` — PWA manifest and icons
- `README.md` — Documentation

---

## Updating

1. Replace the files in your hosting folder with the new release.
2. Reload or tap **Update** on the in-app banner (or force-close and reopen the PWA) so `media-tracker-v0.9.63` replaces older caches.
