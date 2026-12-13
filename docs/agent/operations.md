# Operations

Local development, the settings that still apply, credential rotation and publishing: the viewer on GitHub Pages.

**Upstream's operations are not ours** (Dec 11). This repo is a separate implementation (see the top of `CLAUDE.md`). Backups of every site, restores, the Turso migration loop, the team sites and `SITE_NAMES`, the `main`/`stable` release, the demo resets and the edit passcode belonged to [margaretstorey/cognitive-tours](https://github.com/margaretstorey/cognitive-tours)'s deployment on Vercel and Turso. This repo deploys nowhere but GitHub Pages, so none of that runs here; the procedures live in upstream's copy of this file. The code behind them (the nightly backup and reset routes, the site backup and restore scripts, Turso and Prisma) was removed on Dec 11 (`remove-prisma`), and the edit passcode with the rest of the full-mode app (`minimal-only`).

## Local development

- **No database (ADR 010), nothing to install.** `node server.mjs --map maps/<name>` (port 8300; `--port N` to run two side by side), then open <http://127.0.0.1:8300/declare/>. Bram starts it for you (`.bram.json`'s `server` block). Run one server at a time per map, since two would write the same files.
- The React app (Next.js, Playwright tests, `map:dev`, `map:import`, `presentation:data`) was removed on Dec 13 (issue #4). Restore it from 0ec24b6 if it is ever wanted.

## Sharing a map through the repo

A subproject's map is JSON in git, `maps/<name>/`, one file per diagram (`<diagram id>.json`), one record per line, and `server.mjs` reads and writes it directly: there is no database (ADR 010). The first is `maps/studio/`, Bram Studio.

- **To work on it:** `node server.mjs --map maps/<name>`. Every edit is written to `maps/<name>/` at once.
- **To hand off:** commit `maps/<name>/` and push (the `commit-map` skill turns the journal into commits). `git status` shows what you haven't shared.
- **To pick up:** pull. The viewer notices the change and re-reads the map.
- **A merge conflict in `maps/`** is resolved by hand, record by record: each line is one waypoint, link, appearance or tour.
- **A new subproject** is a new name: `--map maps/<name>` on a folder that doesn't exist starts an empty map (just the root diagram, `d-map`). `--map` may name any folder, in this repo or not.
- **`maps/local/`** is a gitignored scratch map for `node server.mjs --map maps/local`.
- **Tests:** the viewer's checks run with the Declare checkout's `verify`, and `node declare/tests/routes.mjs` checks `server.mjs` with no browser. The commands are in `declare/README.md`.
- **Update "Last updated" date** at the top of `CLAUDE.md` each session.

## Settings

`server.mjs` takes `--map <folder>` and `--port <n>`. That is all. The per-site settings of the React app went with it.

## Credentials

- **Rotate any credential immediately if it's ever pasted into chat, docs, commit messages, or committed by mistake**: treat exposure to any external system (including this chat) as equivalent to a real leak. Generate a new one, invalidate the old, update local `.env` and anywhere else it's used.

## Publishing: the viewer on GitHub Pages

Since Dec 12 (`pages-from-home-repo`) Pages serves the Declare viewer, `declare/`, as it is: there's no build and no data step. The page reads a map from its **home repo** when it opens, through raw.githubusercontent.com (no API call, no token), and is view-only there.

- **The address names the map:** `https://<owner>.github.io/cognitive-tours/?repo=<owner>/<name>&map=<folder>`, plus an optional `&branch=` (default `main`). `#<diagram id>` picks the diagram. With no `?repo=` it reads this repo's `studio` map.
- **Publishing a map is a push** of `maps/<folder>/` to its repo's branch. Readers see it within raw.githubusercontent.com's caching, about 5 minutes. **It is public**: the repo is, so everything in `maps/<folder>/`, notes and file paths included, is what the world can read. Review the `maps/` diff before committing.
- **The workflow** (`.github/workflows/pages.yml`, "Pages viewer") uploads `declare/` and runs only when `declare/**` or the workflow changes, or by hand (Actions → Pages viewer → **Run workflow**). One-time setup: Settings → Pages → Source: **GitHub Actions**.
- **View-only:** the viewer offers editing only where `server.mjs` answers `GET /declare/api/ping` and the map is its own (no `?repo=`). On Pages, or any plain file server, it shows no edit controls.
- **Try it locally:** `cd declare && python3 -m http.server 3014`, then open `http://localhost:3014/?repo=judell/cognitive-tours&map=studio`.
- The workflow's actions are pinned to commit SHAs; bump them 
  deliberately.
