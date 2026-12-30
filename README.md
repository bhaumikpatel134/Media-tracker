# Media Tracker

A clean, mobile-first Progressive Web App (PWA) for tracking Anime, Series, Movies, and more—built with zero bloat, instant offline support, and full parity between **Cloud Synced** and **Guest Mode** users.

> **Current Version:** `v0.9.0` *(Pre-launch polish)*

---

## Key Features

### 📚 Library & Core Tracking
- **In Rotation Carousel:** Quick access to what you're actively watching/reading with one-tap progress updates.
- **Filter & Search:** Filter by category (`All`, `Anime`, `Series`, etc.), status, and sort order with instant live search.
- **Custom Lists & Tier List:** Organize titles into personal collections or rank them on a visual tier board.
- **Airing Calendar:** Keep track of upcoming episode releases.
- **Discover:** Browse and add new titles directly into your library.

### 📊 Activity Hub (Full-Page)
Accessible from **`••• More` → Activity**, featuring:
- **Live Summary Strip:** Consecutive-day streak, 7-day logged count, and total tracked titles.
- **Milestone Progress Bar:** Visual progress toward your next completed-title tier.
- **Recent Activity Preview:** Your last 3 Watch History logs with a quick link to view the full timeline.
- **Unified Destinations:**
  - **Watch History** (episode timeline, notes, streak banner, and clear history with confirmation)
  - **Recaps & Goals** (weekly pace and targets)
  - **Library Stats** (breakdowns, ratings, and totals)

### ⚙️ Data & Maintenance (Settings)
Always accessible to both **Signed-in** and **Guest Mode** users under **Settings → Data & Maintenance**:
- **Export / Import Backup** (`.json`)
- **Import MAL / CSV** (`.xml`, `.csv`, `.json`) with duplicate detection and custom confirmation dialogs
- **Clean Duplicates** — scans `(title + category)`, merges highest episode progress, highest rating, and list memberships, with a **7-second Undo toast**
- **Reset Local Cache**
- **Version Footer** — subtle `Version 0.9.0` indicator for quick verification

### 👤 Cloud Sync & Guest Mode
- **Guest Mode:** Use every single tracking, stats, import/export, and maintenance feature locally without creating an account.
- **Cloud Sync:** Sign in or create an account in the **Account** tab to sync your library across devices.

---

## PWA & Mobile UX

- **Two-Stage Update Flow:** Automatically checks for a new `sw.js` on app resume (`visibilitychange` / `pageshow`).
  1. Shows **`New version available`** + **`Update`** toast (positioned above the bottom nav bar).
  2. After reloading, displays a 3-second **`Updated to v0.9.0`** confirmation toast.
- **Compact `••• More` Menu:** Streamlined to 5 daily items (`Activity`, `Airing calendar`, `Tier list`, `Refresh metadata`, `Settings`) plus `Install app` when available.
- **Custom Dialogs:** All confirmations use the app's native-styled modal (`#dialogModal`)—zero browser `confirm()` popups.
- **Scroll Locking & Back Navigation:**
  - `syncBodyScroll()` locks background scrolling across all sheets and full-page views.
  - Lightweight `history.pushState()` / `popstate` stack ensures swipe-back and browser Back step down one screen at a time (e.g., `Watch history` → `Activity` → `Library`).

---

## Versioning & Cache Strategy

The app uses a pre-launch `v0.9.x` versioning scheme prior to the public `v1.0.0` release:

- **Asset Query Strings (`index.html`):** `style.css?v=0.9.0`, `appearance.js?v=0.9.0`, `script.js?v=0.9.0`
- **Service Worker (`sw.js`):** `CACHE_NAME = "media-tracker-v0.9.0"`

When deploying a new build, bump both the query strings in `index.html` and `CACHE_NAME` in `sw.js` (plus the footer version text in Settings) so clients automatically receive the update prompt.

---

## Tech Stack

- **Frontend:** Vanilla HTML5, CSS3, JavaScript (no heavy frameworks)
- **Offline / Installable:** Service Worker (`sw.js`) + Web App Manifest (`manifest.json`)
- **Hosting:** Static PWA (GitHub Pages compatible)