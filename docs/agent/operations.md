# Operations

Local development, the settings that still apply, credential rotation and publishing: the viewer on GitHub Pages.

**Upstream's operations are not ours** (Dec 11). This repo is a separate implementation (see the top of `CLAUDE.md`). Backups of every site, restores, the Turso migration loop, the team sites and `SITE_NAMES`, the `main`/`stable` release, the demo resets and the edit passcode belonged to [margaretstorey/cognitive-tours](https://github.com/margaretstorey/cognitive-tours)'s deployment on Vercel and Turso. This repo deploys nowhere but GitHub Pages, so none of that runs here; the procedures live in upstream's copy of this file. The code behind them (the nightly backup and reset routes, the site backup and restore scripts, Turso and Prisma) was removed on Dec 11 (`remove-prisma`), and the edit passcode with the rest of the full-mode app (`minimal-only`).

## Local development

- **No database (ADR 010).** Setup is `npm install`, then `npm run map:dev -- <name>`. A leftover `dev.db` at the root from before Dec 11 is unused and can be deleted.
- **Bringing in an old `/api/data` backup:** `npm run map:import -- <name> <backup.json>` (see below).

## Sharing a map through the repo

A subproject's map is JSON in git, `maps/<name>/`, one file per diagram (`<diagram id>.json`), one record per line, and the app reads and writes it directly: there is no database (ADR 010). The first is `maps/studio/`, Bram Studio.

- **To work on it:** `npm run map:dev -- <name>` (`--port N` to run two side by side). Every edit is written to `maps/<name>/` at once.
- **To hand off:** commit `maps/<name>/` and push. `git status` shows what you haven't shared.
- **To pick up:** pull. The app reads the folder on every request, so reload the page.
- **A merge conflict in `maps/`** is resolved by hand, record by record: each line is one waypoint, link, appearance or tour.
- **A new subproject** is a new name: `map:dev -- <name>` on a folder that doesn't exist starts an empty map (just the root diagram, `d-map`).
- **Plain `npm run dev`** uses `maps/local/`, a gitignored scratch map; it starts empty too (nothing is seeded since Dec 11, `minimal-only`).
- **Bringing in a map** from an `/api/data` dump (an upstream site, a backup): `npm run map:import -- <name> <url | backup.json>`, then review with `git diff`.
- **The presentation data** is built from `maps/` (every folder but `local/`) by `npm run presentation:data`; no app need be running.
- **Tests** run against `tests/fixtures/map/`, copied fresh into `tests/.map/` as the test server starts; in a scratch copy, `PORT=3021 npx playwright test` (any port but the dev server's).
- **Update "Last updated" date** at the top of `CLAUDE.md` each session.

## Settings

The app has one mode since Dec 11 (`minimal-only`): what upstream called the minimal map, opening on the first tour of the diagram it lands on. The per-site settings went with the full mode (`PROJECT_NAME`, `REPO_URL`, `SITE_NOTICE`, `SITE_COLOR`, `CANVAS_COLOR`, `START_HERE_TOUR`, `OPEN_ON_TOUR`, `MINIMAL_MAP`, `SEED_ON_EMPTY`, `EDIT_PASSCODE`); restore from 1c3da9e if one is wanted again. What is left:

- `NEXT_PUBLIC_PRESENTATION=true`: the view-only GitHub Pages build (below). Baked in at build time; read in `app/lib/project.ts`.
- `MAP_DIR` (server-only): the map folder the API reads and writes; `map:dev` sets it to `maps/<name>`.

## Credentials

- **Rotate any credential immediately if it's ever pasted into chat, docs, commit messages, or committed by mistake**: treat exposure to any external system (including this chat) as equivalent to a real leak. Generate a new one, invalidate the old, update local `.env` and anywhere else it's used.

## Publishing: the viewer on GitHub Pages

Since Dec 12 (`pages-from-home-repo`) Pages serves the Declare viewer, `declare/`, as it is: there's no build and no data step. The page reads a map from its **home repo** when it opens, through raw.githubusercontent.com (no API call, no token), and is view-only there.

- **The address names the map:** `https://<owner>.github.io/cognitive-tours/?repo=<owner>/<name>&map=<folder>`, plus an optional `&branch=` (default `main`). `#<diagram id>` picks the diagram. With no `?repo=` it reads this repo's `studio` map.
- **Publishing a map is a push** of `maps/<folder>/` to its repo's branch. Readers see it within raw.githubusercontent.com's caching, about 5 minutes. **It is public**: the repo is, so everything in `maps/<folder>/`, notes and file paths included, is what the world can read. Review the `maps/` diff before committing.
- **The workflow** (`.github/workflows/pages.yml`, "Pages viewer") uploads `declare/` and runs only when `declare/**` or the workflow changes, or by hand (Actions → Pages viewer → **Run workflow**). One-time setup: Settings → Pages → Source: **GitHub Actions**.
- **View-only:** the viewer offers editing only where `server.mjs` answers `GET /declare/api/ping` and the map is its own (no `?repo=`). On Pages, or any plain file server, it shows no edit controls.
- **Try it locally:** `cd declare && python3 -m http.server 3014`, then open `http://localhost:3014/?repo=judell/cognitive-tours&map=studio`.
- **The old React presentation** (`*.presentation.tsx`, `npm run presentation:data`, `NEXT_PUBLIC_PRESENTATION`) is no longer published. It stays in the tree until the React decision.
- The workflow's actions are pinned to commit SHAs; bump them 
  deliberately.
