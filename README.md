# Media Tracker

A lightweight, zero-server Progressive Web App (PWA) for tracking **Anime**, **Series**, **K-Dramas**, **Movies**, **Comics**, and **Novels** with episode/chapter progress, timestamps, rich cast/synopsis details, and optional Firebase cloud sync.

## Features

- **Multi-Category Tracking:** Dedicated layouts and status flows for Anime, Series, K-Dramas, Movies, Comics (Manga / Manhwa / Manhua), and Novels.
- **In Rotation Carousel:** Spotlight view for currently Watching / Reading titles with quick `+1 Ep`, `+1 Ch`, and `Mark Completed` actions.
- **Details-First View:** On-demand synopsis, genres, scores, trailer links, cast/character credits, and related sequels/prequels.
- **Discover, Tier List & Airing Calendar:** Browse trending/upcoming shelves, rank rated entries in a tier list, and check upcoming episode schedules on demand.
- **Smart Cache TTL:** Complete metadata payloads are cached for 30 minutes; partial/fallback payloads expire after 2 minutes.
- **Undo Toast:** A 4.5-second Undo prompt appears after quick progress increments (`+1 Ep` / `+1 Ch` / `Mark Completed`).
- **Offline-First & Optional Cloud Sync:** Works in Guest Mode (`localStorage`) or with Firebase Auth & Firestore (using Firebase's hosted password reset flow) plus JSON Export/Import.
- **Mobile & PWA Ready:** Designed for iOS Safari "Add to Home Screen" with service worker caching (`media-tracker-v3.3.3`).

## Project Structure

- `index.html` — App shell, modals, and asset links (`?v=3.3.3`).
- `style.css` — Theme UI, responsive layouts, and settings styles.
- `appearance.js` — Isolated theme, accent, background, and density controls.
- `script.js` — Client-side state, Firebase sync, multi-source API fallbacks, Discover, Stats, Tier List, and Calendar.
- `sw.js` — Service worker for offline shell caching and image caching (`media-tracker-v3.3.3`).
- `manifest.json` — PWA manifest.

## Updating / Deploying on GitHub Pages

1. Upload the updated `index.html`, `style.css`, `appearance.js`, `script.js`, `sw.js`, and `manifest.json` files to your repository root.
2. Push or commit to the branch served by GitHub Pages.
3. On iPhone Safari / installed PWA, close and reopen the app (or hard-refresh in the browser) so `media-tracker-v3.3.3` activates.
