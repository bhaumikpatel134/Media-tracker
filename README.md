# 🎬 Media Tracker

A simple personal tracker for movies, anime, series and K-dramas. Save where you stopped watching, down to the exact second, and see it all with posters on one page.

No backend, no login, no build step. It is plain HTML, CSS and JavaScript, and it runs on GitHub Pages.

## Features

- Track four categories: **Anime**, **Series**, **K-Drama** and **Movie**
- Save **season, episode and timestamp** (HH:MM:SS) for each title
- Movies can have an optional **part number**
- Statuses: Watching, Plan to Watch, On Hold, Completed, Dropped
- **Live title suggestions with posters** while you type
- Quick **+1 Episode** and **+1 Season** buttons (the timestamp resets to 00:00:00)
- Filter by category tab or status, and search your saved list by title or notes
- Edit or delete any entry
- **Export / Import JSON** for backups

## How to use

1. Choose a **Category**.
2. Start typing the **Title** and tap a suggestion to fill in the name and poster. You can also type a title manually.
3. Set the status, season, episode and timestamp. Use **Platform / Notes** for things like "Netflix".
4. Tap **Save Entry**.

Tip: the timestamp field formats itself. Typing `012345` becomes `01:23:45`.

## Where your data is stored

Everything is saved in your browser's `localStorage` on the device you use. This means:

- Your list does **not** sync between your phone and laptop.
- Clearing site data or browsing in a private window can erase it.

Use **Export JSON** regularly to keep a backup, and **Import JSON** to restore it or move your list to another device. Importing replaces the current list.

## Suggestion sources

Suggestions use free public APIs that need no key:

| Category | Sources (tried in this order) |
|---|---|
| Anime | AniList, Kitsu, Jikan (MyAnimeList), iTunes |
| Movie | iTunes Search |
| Series / K-Drama | TVMaze, iTunes |

If one source is down or slow, the app tries the next. If all fail, you will see a message and can still type the title yourself.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page structure and form |
| `style.css` | Styling |
| `script.js` | Search, saving, filtering, backup |
| `README.md` | This file |

## Deploy on GitHub Pages

1. Upload the files to the root of a GitHub repository (**Add file → Upload files**).
2. Go to **Settings → Pages** and choose to deploy from your branch or from GitHub Actions.
3. Wait for the green check in the **Actions** tab, then open your site link.

When you change a file, increase the version in `index.html` (for example `script.js?v=7`) so browsers load the new copy instead of a cached one.

## Troubleshooting

- **Old version still showing:** raise the `?v=` number in `index.html` and reload. On iPhone, close the tab and reopen the link.
- **"Search unavailable" message:** check your connection and try again. VPNs and content blockers can block the suggestion sources.
- **Posters missing on an old entry:** edit it, pick the title from the suggestions again, and save.
- **A cancelled "Deploy to GitHub Pages" run with a cancel error:** this is harmless if the newest run has a green check.
- **Lost your list:** import your latest JSON backup.

## Notes

- Poster images are loaded from the source websites and are not stored in the app.
- Titles and posters belong to their respective owners. This is a personal, non-commercial tool.
