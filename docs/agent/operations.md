# Operations

Local development, the settings that still apply, credential rotation and publishing the presentations.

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
- **The presentation snapshot** reads whichever app is on port 3000, so run `map:dev -- <name>` before `snapshot:presentation`.
- **Tests** run against `tests/fixtures/map/`, copied fresh into `tests/.map/` as the test server starts; in a scratch copy, `PORT=3021 npx playwright test` (any port but the dev server's).
- **Update "Last updated" date** at the top of `CLAUDE.md` each session.

## Settings

The app has one mode since Dec 11 (`minimal-only`): what upstream called the minimal map, opening on the first tour of the diagram it lands on. The per-site settings went with the full mode (`PROJECT_NAME`, `REPO_URL`, `SITE_NOTICE`, `SITE_COLOR`, `CANVAS_COLOR`, `START_HERE_TOUR`, `OPEN_ON_TOUR`, `MINIMAL_MAP`, `SEED_ON_EMPTY`, `EDIT_PASSCODE`); restore from 1c3da9e if one is wanted again. What is left:

- `NEXT_PUBLIC_PRESENTATION=true`: the view-only GitHub Pages build (below). Baked in at build time; read in `app/lib/project.ts`.
- `MAP_DIR` (server-only): the map folder the API reads and writes; `map:dev` sets it to `maps/<name>`.

## Credentials

- **Rotate any credential immediately if it's ever pasted into chat, docs, commit messages, or committed by mistake**: treat exposure to any external system (including this chat) as equivalent to a real leak. Generate a new one, invalidate the old, update local `.env` and anywhere else it's used.

## Publishing the presentations

View-only copies of a map are published to GitHub Pages at 
`https://<owner>.github.io/cognitive-tours/<name>/`, with an index at 
`/cognitive-tours/` (see "View-only presentations on GitHub Pages" in 
`built-sites-and-chrome.md`). Each is a committed snapshot, 
`public/presentation/<name>/data.json`, and **it is public**: what goes 
in it is what the world can read.

- **One-time:** in the GitHub repo, Settings → Pages → Source: **GitHub 
  Actions**.
- **Add or refresh a presentation:** with the map on the dev server at 
  `localhost:3000`, run `npm run snapshot:presentation -- <name>` (or 
  `-- <name> <url-or-backup.json>` for another source; the name is 
  lowercase letters, digits and dashes). It strips waypoint `notes` and 
  `filePath`. Review the diff, commit the file, push `main`: 
  `.github/workflows/pages.yml` runs on any change under 
  `public/presentation/**` (or by hand: Actions → Pages presentation → 
  **Run workflow**) and builds with `NEXT_PUBLIC_PRESENTATION=true 
  npx next build` into `out/`. A new folder is a new presentation; 
  delete a folder to take one down.
- **Try it locally first:** in a scratch copy (not the repo, whose 
  `.next` the dev server uses), 
  `NEXT_PUBLIC_PRESENTATION=true npx next build`, then serve a folder 
  holding `cognitive-tours -> out` (e.g. `python3 -m http.server 3014`) 
  and open `http://localhost:3014/cognitive-tours/`.
- The workflow's actions are pinned to commit SHAs; bump them 
  deliberately.
