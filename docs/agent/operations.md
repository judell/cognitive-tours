# Operations

Local development, the settings that still apply, credential rotation and publishing the presentations.

**Upstream's operations are not ours** (Dec 11). This repo is a separate implementation (see the top of `CLAUDE.md`). Backups of every site, restores, the Turso migration loop, the team sites and `SITE_NAMES`, the `main`/`stable` release, the demo resets and the edit passcode belonged to [margaretstorey/cognitive-tours](https://github.com/margaretstorey/cognitive-tours)'s deployment on Vercel and Turso. This repo deploys nowhere but GitHub Pages, so none of that runs here; the procedures live in upstream's copy of this file. The code behind them (`app/api/backup-nightly`, `app/api/reset-nightly`, `scripts/backup-all-sites.ts`, `scripts/restore-production-from-backup.ts`, `app/lib/edit-passcode.ts`, the Turso branch of `app/lib/db.ts`) is still in the repo, inherited and unused, until issue #1 removes it.

## Local development

- **Schema changes:** `npx prisma migrate dev` on `dev.db`. Never `prisma db push` on `dev.db` (upstream's drift came from it). test.db is synced with `npx dotenv -e .env.test -- npx prisma db push`.
- **Refreshing `dev.db` from a dump:** `npx tsx scripts/seed-from-backup.ts <file.json | folder>`, where a file has the shape `GET /api/data` returns and a folder is one `map:dump` wrote. It replaces the whole map in the root `./dev.db`, the one the app reads (until Dec 11 it was hard-wired to `prisma/dev.db`, which the app never read). `--db <file>` picks another target, which must be a `.db` under `maps/`.

## Sharing a map through the repo

A subproject's map of record is JSON in git, `maps/<name>/`, one file per diagram (`<diagram id>.json`), one record per line; its local SQLite cache, `maps/<name>/<name>.db`, is gitignored and rebuilt from the JSON. The first is `maps/studio/`, Bram Studio. This is step 1 of issue #3; the app still edits SQLite until #2's editing path replaces it.

- **To work on it:** `npm run map:load -- <name>` (creates the cache if needed, runs the migrations on it, loads the folder), then `npm run map:dev -- <name>` (`next dev` on that cache; `--port N` to run two side by side).
- **To hand off:** `npm run map:dump -- <name>` (`--port N` to match) with the app running, then commit `maps/<name>/` and push.
- **To pick up:** pull, `map:load`, `map:dev`.
- **Loading replaces your local cache of that subproject**, so dump and commit your own work on it before you pull.
- **A merge conflict in `maps/`** is resolved by hand, record by record: each line is one waypoint, link, appearance or tour.
- **A new subproject** is a new name: `map:load -- <name>` with no folder yet makes an empty map, and `map:dev` sets `SEED_ON_EMPTY=false` so it stays empty.
- **The presentation snapshot** reads whichever app is on port 3000, so run `map:dev -- <name>` before `snapshot:presentation`.
- **Update "Last updated" date** at the top of `CLAUDE.md` each session.

## Settings that still apply locally

All `NEXT_PUBLIC_*` settings are baked in at build time, so restart the dev server (or rebuild) after changing one. They're read in `app/lib/project.ts`. Jon's Bram Studio instance sets `NEXT_PUBLIC_MINIMAL_MAP` and `NEXT_PUBLIC_OPEN_ON_TOUR` in its local `.env`.

- `NEXT_PUBLIC_PROJECT_NAME`: a "Project:" pill in the header, the tab title, and exports and their filenames.
- `NEXT_PUBLIC_REPO_URL`: gives every file link a "View on GitHub" and links the Project label to the repo; unset, a reader can set it for their own browser from the waypoint panel.
- `NEXT_PUBLIC_SITE_NOTICE`, `NEXT_PUBLIC_SITE_COLOR`: a line under the header title, and the header's background (hex; keep it dark, the text is white).
- `NEXT_PUBLIC_CANVAS_COLOR`: the map canvas's background (hex; keep it light).
- `NEXT_PUBLIC_START_HERE_TOUR`: the tour the Intro walkthrough opens (else the map's first tour; `pickStartHereTourId`).
- `NEXT_PUBLIC_OPEN_ON_TOUR=true`: open on that tour (the one on the diagram the page lands on) instead of with no tour selected. See "A site can open on a tour" in `built-sites-and-chrome.md`.
- `NEXT_PUBLIC_MINIMAL_MAP=true`: strip the chrome so the diagram has the screen; meant together with `OPEN_ON_TOUR`. See "A minimal map" in `built-sites-and-chrome.md`.
- `SEED_ON_EMPTY=false` (server-only): an empty database starts as an empty map instead of the self-documentation seed.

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
  `.next` the dev server uses), `npx prisma generate`, 
  `NEXT_PUBLIC_PRESENTATION=true npx next build`, then serve a folder 
  holding `cognitive-tours -> out` (e.g. `python3 -m http.server 3014`) 
  and open `http://localhost:3014/cognitive-tours/`.
- The workflow's actions are pinned to commit SHAs; bump them 
  deliberately.
