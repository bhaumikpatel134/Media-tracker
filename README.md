# Media Tracker

A sleek, fast, and privacy-focused Progressive Web App (PWA) for tracking your **Anime**, **Movies**, **TV Shows**, **Books**, and **Games**—right from your phone or desktop.

> **Version:** `v4.1.13` · **Offline-Ready** · **No Account Required**

---

## ✨ Key Features

- **Personal Library:** Organize everything you're watching, reading, or playing with custom statuses (*Watching*, *Completed*, *Plan to Watch*, *On Hold*, *Dropped*), ratings, episode/chapter progress, and golden poster highlights for favorites.
- **Discover & Quick Add:** Browse titles and add them straight to your list with a single **+ Plan** tap.
- **Watch History Timeline:** Keep a complete log of your activity—including progress updates, ratings, completions, **+ Plan** adds, related title additions, and even accidental **deletions & undo restores**.
- **Recaps & Goals:** Track your current streak, active days, weekly progress, top category, and total library stats—plus export clean **9:16 share cards** directly to WhatsApp, Instagram, or your camera roll.
- **Tier List Maker:** Rank your favorites across **S / A / B / C / D** tiers and export styled share cards with wrapped titles and rating badges.
- **Where to Watch (JustWatch):** Open region-aware **JustWatch** search links directly from any title's Details page (with a quick region selector like `IN`, `US`, `GB`, etc.).
- **Backup & Restore:** Export and import your entire library as JSON anytime—your data stays 100% in your browser's local storage.
- **Appearance Customization:** Personalize the look and feel to match your style.

---

## 📲 Install as an App (PWA)

Media Tracker works right in your browser and can be installed like a native app:

- **iPhone / iPad (Safari):** Open the app → tap the **Share** button → **Add to Home Screen**.
- **Android (Chrome):** Open the app → tap the **⋮ Menu** → **Install app** (or **Add to Home screen**).
- **Desktop (Chrome / Edge):** Click the **Install** icon in the address bar.

---

## 🔒 Privacy & Local Storage

- **No sign-up, no tracking servers:** All your entries, ratings, preferences, and watch history are stored locally on your device (`localStorage`).
- **Back up regularly:** Because data lives on your device, use the built-in **Export JSON** option in Settings before clearing browser data or switching devices.

---

## 📝 Recent Highlights (`v4.1.13`)

- **Complete Watch History Coverage:** Now logs Discover **+ Plan** additions, **Relation Add** entries, and **Delete / Undo Restore** events so you always have a recovery trail.
- **Cleaner Where to Watch:** Streamlined to a single region-aware **JustWatch** search link instead of unverified platform-specific links.
- **Reliable Share Card Exports:** Fixed canvas export errors on **Tier List** share cards with crisp styled fallback cards, and polished singular/plural text (`1 day` vs `2 days`) on **Recap** cards.
- **Smoother Scrolling:** Preserved your Library scroll position when opening/closing overlays and prevented background scroll-bleed.

---

## 📄 Notes on Share Cards & Availability

- **Tier List Exports:** Some external poster image hosts restrict cross-origin canvas exports; when a poster cannot be exported directly by the browser, Media Tracker automatically generates a clean dark fallback card with the title and rating badge so exporting always succeeds.
- **Where to Watch:** Links open **JustWatch** search results for your selected region to help you check current streaming availability.