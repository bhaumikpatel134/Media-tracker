# Media Tracker

A lightweight, zero-server Progressive Web App (PWA) for tracking **Anime**, **Series**, **K-Dramas**, **Movies**, and **Comics** with episode/chapter progress, timestamps, rich cast/synopsis details, and optional Firebase cloud sync.

## Features

- **Multi-Category Tracking:** Dedicated layouts and status flows for Anime, Series, K-Dramas, Movies, and Comics (Manga / Manhwa / Manhua).
- **In Rotation Carousel:** Spotlight view for currently Watching / Reading titles with quick `+1 Ep`, `+1 Ch`, and `Mark Completed` actions.
- **Details-First View:** On-demand synopsis, genres, scores, trailer links, cast/character credits, and related sequels/prequels.
- **Smart Cache TTL (`v2.0.9d`):**
  - Complete metadata payloads (with cast plus genres or score) are cached for **30 minutes**.
  - Partial or fallback payloads expire after **2 minutes** so reopening a title automatically retries for richer data.
  - Refreshing or deleting an entry cleanly invalidates its cache entry.
- **Undo Toast (`v2.0.9d`):** A 4.5-second Undo prompt appears after quick progress increments (`+1 Ep` / `+1 Ch` / `Mark Completed`) so accidental mobile taps can be reverted immediately.
- **Multi-Source Metadata Fallbacks:**
  - **Anime:** AniList → Kitsu → Jikan
  - **Comics:** AniList → Jikan → Kitsu → MangaDex
  - **Series & K-Dramas:** IMDb Suggest + TVMaze
  - **Movies:** IMDb Suggest → iTunes → Wikipedia
- **Offline-First & Optional Cloud Sync:**
  - Works immediately in **Guest Mode** using `localStorage`.
  - Optional username/password (with optional email recovery) via Firebase Auth & Firestore with an offline outbox queue.
  - Full **JSON Export / Import** with conflict resolution.
- **Mobile & PWA Ready:** Designed for iOS Safari "Add to Home Screen" with safe-area insets, custom dark pickers, and a service worker (`media-tracker-v2.0.9d`).

## Project Structure

- `index.html` — App shell, bottom sheet modals, and asset links (`?v=2.0.9d`).
- `style.css` — Dark theme UI, responsive desktop grid, details sheet, and `.undo-toast` styles.
- `script.js` — Client-side state, Firebase sync, multi-source API fallbacks, smart `detailsCache` TTL, and Undo toast logic.
- `sw.js` — Service worker for offline shell caching and image caching (`media-tracker-v2.0.9d`).
- `manifest.json` — PWA manifest.

## Updating / Deploying on GitHub Pages

1. Upload the updated `index.html`, `style.css`, `script.js`, `sw.js`, and `manifest.json` files to your repository root.
2. Push or commit to the branch served by GitHub Pages.
3. On iPhone Safari / installed PWA, close and reopen the app (or hard-refresh in the browser) so the `media-tracker-v2.0.9d` service worker activates the latest assets.

## Notes

- No third-party API keys are required for the included categories (Anime, Series, K-Drama, Movie, Comic).
- Your Firebase web config in `script.js` is intended for client-side use and should be protected by your Firestore security rules.