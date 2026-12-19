# Operations

Local development, the settings that still apply, credential rotation and publishing: the viewer on GitHub Pages.

**Upstream's operations are not ours** (Dec 11). This repo is a separate implementation (see the top of `CLAUDE.md`). Backups of every site, restores, the Turso migration loop, the team sites and `SITE_NAMES`, the `main`/`stable` release, the demo resets and the edit passcode belonged to [margaretstorey/cognitive-tours](https://github.com/margaretstorey/cognitive-tours)'s deployment on Vercel and Turso. This repo deploys nowhere but GitHub Pages, so none of that runs here; the procedures live in upstream's copy of this file. The code behind them (the nightly backup and reset routes, the site backup and restore scripts, Turso and Prisma) was removed on Dec 11 (`remove-prisma`), and the edit passcode with the rest of the full-mode app (`minimal-only`).

## Local development

- **No database (ADR 010), nothing to install.** `node server.mjs --map maps/<name>` (port 8300; `--port N` to run two side by side), then open <http://127.0.0.1:8300/declare/>. Bram starts it for you (`.bram.json`'s `server` block). Run one server at a time per map, since two would write the same files.
- The React app (Next.js, Playwright tests, `map:dev`, `map:import`, `presentation:data`) was removed on Dec 13 (issue #4). Restore it from 0ec24b6 if it is ever wanted.

## A map lives in its home repo (ADR 011)

A map is JSON in git at `maps/<name>/` in the repo it maps: one file per diagram (`<diagram id>.json`), one record per line. `server.mjs` reads and writes it directly, so there is no database (ADR 010). Bram Studio's map is `judell/bram-studio`'s `maps/studio/`. This repo's own map is `maps/architecture/`, and it's the default.

**Building another repo's map takes two Bram windows:**

- **This repo's Bram is the editor.** Point `.bram.json`'s `server.command` at the map, for example `node server.mjs --map ../bram-studio/maps/studio`, and its `server.path` at `/declare/?map=studio` (the folder's name). `--map` is read relative to this repo, so repos side by side need no personal path. Then open the URL it prints. Every edit is written to the home repo's working tree at once, and journalled.
- **The home repo's Bram is the domain expert.** It reads the same files. It can stay minimized: this session reads its history through its Bram (`curl -4 -sS "http://127.0.0.1:$(cat ../bram-studio/.bram/.bram-port)/__search?q=..."`). That is read-only.
- **To commit:** the toolbar's **Commit**, then **Commit** in the dialog (Dec 18). It makes one commit of the map in its home repo, on the branch checked out there, and nothing else; read the branch in the dialog first. Push from the home repo. For several commits by meaning, use the `commit-map` skill. Nothing commits by itself.
- **To pick up:** pull in the home repo. The viewer notices the change and re-reads the map.
- **A merge conflict** is resolved by hand, record by record: each line is one waypoint, link, appearance or tour.
- **The undo history** is `<map folder>/.history.db` (SQLite, through Node's own `node:sqlite`): the last 500 edits, on this machine only. The server adds `.history.db*` to the map folder's `.gitignore` on the first start or edit after Dec 18, a one-line change that goes in with the map's next commit. It needs no backup: delete it (the server can be running) and only the history goes. After a `git pull` or a hand edit, an undo that would overwrite the change is refused.
- **A new map** is a new folder: `--map` on a folder that doesn't exist starts an empty map (just the root diagram, `d-map`).
- **`maps/local/`** is a gitignored scratch map here, for `node server.mjs --map maps/local`.
- **`maps/fixture/`** is test data, a frozen copy of the Studio map. Don't edit it as a map.
- **Tests:** the viewer's checks run with the Declare checkout's `verify`, and `node declare/tests/routes.mjs` checks `server.mjs` with no browser. Both use `maps/fixture/`. The commands are in `declare/README.md`.
- **Update "Last updated" date** at the top of `CLAUDE.md` each session.

## Settings

`server.mjs` takes `--map <folder>` and `--port <n>`. That is all. The per-site settings of the React app went with it.

## Credentials

- **Rotate any credential immediately if it's ever pasted into chat, docs, commit messages, or committed by mistake**: treat exposure to any external system (including this chat) as equivalent to a real leak. Generate a new one, invalidate the old, update local `.env` and anywhere else it's used.

## Publishing: the viewer on GitHub Pages

Since Dec 12 (`pages-from-home-repo`) Pages serves the Declare viewer, `declare/`, as it is: there's no build and no data step. The page reads a map from its **home repo** when it opens, through raw.githubusercontent.com (no API call, no token), and is view-only there.

- **The address names the map:** `https://<owner>.github.io/cognitive-tours/?repo=<owner>/<name>&map=<folder>`, plus an optional `&branch=` (default `main`). `#<diagram id>` picks the diagram. With no `?repo=` it reads this repo's `architecture` map. Bram Studio's map: `https://judell.github.io/cognitive-tours/?repo=judell/bram-studio&map=studio`.
- **Publishing a map is a push** of `maps/<folder>/` to its home repo's branch. Readers see it within raw.githubusercontent.com's caching, about 5 minutes. **It is public**: the repo is, so everything in `maps/<folder>/`, notes and file paths included, is what the world can read. Review the `maps/` diff before committing.
- **The workflow** (`.github/workflows/pages.yml`, "Pages viewer") uploads `declare/` and runs only when `declare/**` or the workflow changes, or by hand (Actions → Pages viewer → **Run workflow**). One-time setup: Settings → Pages → Source: **GitHub Actions**.
- **The engine Pages builds with** (Dec 18, `pages-engine-from-fork`) is our fork, `judell/declarelang`, at the commit pinned in the workflow's second checkout; it was upstream (`davidtemkin/declarelang`) before. Jon: this repo "should use our best current work at ~/declarelang both for editing and viewing." The runner can't read `~/declarelang`, so viewing gets what is pushed to the fork. To move it: push the fork, run `declare/tests/run-verify.sh` on that commit, then change the `ref:` line. Pin a commit, not a branch name, and only one from after any rebase of the branch has settled.
- **View-only:** the viewer offers editing only where `server.mjs` answers `GET /declare/api/ping` and the map is its own (no `?repo=`). On Pages, or any plain file server, it shows no edit controls.
- **Try it locally:** `cd declare && python3 -m http.server 3014`, then open `http://localhost:3014/?repo=judell/bram-studio&map=studio`.
- The workflow's actions are pinned to commit SHAs; bump them 
  deliberately.
