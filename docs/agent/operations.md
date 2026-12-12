# Operations

Backups, restore, Turso migrations, the `main`/`stable` branches, the sites and their settings, and credential rotation, moved verbatim from CLAUDE.md's "Maintenance reminders".

## Maintenance reminders
- **Back up every site** — run `npx tsx scripts/backup-all-sites.ts` 
  before each class session, before any migration, and before giving 
  anyone new access. It's read-only: it saves each site's /api/data to 
  backups/backup-YYYY-MM-DD.json (yours, committed) or 
  backups/teams/<team>-YYYY-MM-DD.json (gitignored). Turso's own 
  point-in-time restore only reaches back 1 day on the current plan 
  (10 on Developer), so these files are the longer-term safety net.
  **Plans (as of Nov 4):** **Vercel Pro** (team 
  `margaret-anne-storey-s-projects`, since about Oct 22), so all 19 
  sites can deploy on every push. **Turso Starter** (free), kept on 
  purpose: 19 of 100 databases used, 1-day point-in-time restore, with 
  these backup files and the nightly Blob backups as the longer safety 
  net; Developer ($4.99/month) would give 10 days if ever wanted. 
  Turso's "locations" reads 5 of 3 (over its limit, overages disabled), 
  so far without effect: if creating a database ever fails, check this 
  first.
  **Nightly, automatically:** a Vercel cron (`vercel.json` → 
  `/api/backup-nightly`, ~3 a.m. Pacific) saves every site to the private 
  Blob store `cognitive-tours-backups`, under `nightly/YYYY-MM-DD/<site>.json` 
  (`mine.json` is yours). Get one from your team's page on Vercel 
  (margaret-anne-storey-s-projects, not inside a project: stores belong 
  to the team) → **Storage** in the left sidebar → cognitive-tours-backups 
  → Browser, directly at 
  https://vercel.com/margaret-anne-storey-s-projects/~/stores/blob/store_kEY392RuLzkDcRkA, 
  or `vercel blob list`. It runs only 
  on cognitive-tours (`BACKUP_ALL_SITES=true`, plus `CRON_SECRET`); the 
  team projects get the cron but it does nothing there. Check its logs 
  in Vercel if a night's folder is missing.
- **Restoring a site from a backup:** follow `docs/RESTORE.md` ("If 
  something goes wrong"). It covers the demo reset, student sites, your 
  own map and nightly backups, and what was tested (Nov 3: Turso rolls 
  back a failed restore; the demo was messed up and restored exactly). 
  The tool is `scripts/restore-production-from-backup.ts`: it writes a 
  SQL file and changes nothing; you run that file with `turso db shell`.
- **Update "Last updated" date** at the top of this file each session.
- **Create a waypoint** for any significant new feature or decision before closing a session. 
  Run `/suggest-waypoint`, then `/suggest-tour`: they find what's worth 
  recording (decisions first) and, once you OK them, add the waypoints and stops; you write the descriptions and narratives. 
  Also useful any time you suspect work went unrecorded 
  (`/suggest-waypoint since YYYY-MM-DD`). (Removed from this fork on Dec 11, `strip-plugin-skills`.)
- **Auditing reads the live site.** /audit-waypoints and /audit-tours 
  both read the site's /api/data directly (GET only; pass `site <url>` 
  for a team's site), so there's no dev.db refresh step. 
  `scripts/seed-from-backup.ts` is still how to refresh local dev data. (Removed from this fork on Dec 11, `strip-plugin-skills`.)
  - **Applying a schema migration to production (Turso).** Vercel builds 
  don't run migrations. Before merging a branch with a new migration to 
  `main`: (0) sign in to the Turso CLI with `turso auth login`, using 
  your **personal** Turso account (not the UVic one; the address is in 
  `CLAUDE.local.md`), then 
  `turso db list` to get `<db-name>` (currently `cognitive-tours`); 
  (1) back up **every site** with `npx tsx scripts/backup-all-sites.ts` 
  (yours to backups/backup-YYYY-MM-DD.json, teams' to 
  backups/teams/<team>-YYYY-MM-DD.json); 
  (2) run the migration on **every database**, stopping at the first 
  failure. The list comes from `SITE_NAMES` in `.env` (yours is 
  `cognitive-tours`, every other site's is `ct-<name>`; the full list is 
  in `CLAUDE.local.md`):
  ```
  for db in cognitive-tours $(grep '^SITE_NAMES=' .env | cut -d= -f2 | tr ',' '\n' | sed 's/^/ct-/'); do
    echo "== $db"; turso db shell "$db" < prisma/migrations/<new>/migration.sql || break
  done
  ```
  (3) check each with the same loop running `turso db shell "$db" 
  ".schema Tour"` (or the affected table); (4) merge and push `main`, 
  which deploys your own site, then release to `stable` (below) so 
  the other 18 get the new code too; never remove or rename a column 
  without releasing first, since `stable` sites run older code on the 
  new schema until then. Apply the migration *before* 
  the deploy, or the new code will query columns that don't exist yet. 
  Run only the new migration's SQL: production already has everything 
  earlier, including `TourWaypoint.narrative`, which was added by hand 
  and only backfilled as a migration file on Sep 24. Locally, never use 
  `prisma db push` on dev.db (it caused that drift); use 
  `npx prisma migrate dev`. test.db is synced with 
  `npx dotenv -e .env.test -- npx prisma db push`.
  - **Team sites (Fall 2026 Startup Studio).** Each team has its own 
  Vercel project and Turso database, all deploying from this repo's 
  `stable` branch (since Nov 7, below); only the env vars differ. Your own site is untouched.

  **Two branches, `main` and `stable`** (Nov 7). Only your own site 
  (cognitive-tours) deploys from `main`, so it shows every change as you 
  work. The other 18 (demo, demo-flask, the team sites, Sandbox 1–9) 
  deploy from `stable` (each project's Settings → Git → Production 
  Branch), so the demo the ICSE paper and LinkedIn link 
  (`https://cognitive-tours-demo.vercel.app/`), students' sites and 
  people trying the sandboxes never see half-finished work. **Releasing** 
  is a deliberate step: `git push origin main:stable` (a fast-forward; 
  never commit to `stable` directly), then check the 18 Deployments tabs. 
  The 18 build nothing but `stable`: each has the Ignored Build Step 
  `[ "$VERCEL_GIT_COMMIT_REF" != "stable" ]` (Settings → Build and 
  Deployment; Nov 7, after previews of `main` showed 18 failed checks on 
  GitHub, failing by design because their database settings are 
  Production-only). So a red X on `main` means your own site's build 
  failed. **A new team site needs the same setting** and Production 
  Branch `stable`. The demo's hourly reset uses the 
  `demo-canonical.json` bundled into `stable`'s build, so a refreshed 
  copy reaches the demo only when released. Chosen over forking the 
  repo (two repos, marketplaces and backup setups to keep in step).

  **The team sites aren't listed in the repo** (Nov 4): a site's address 
  is `cognitive-tours-<name>.vercel.app` and the sites have no login, so 
  a public copy must not list every student map. The names live in the 
  server-only `SITE_NAMES` setting (comma-separated), in your `.env` and 
  in the cognitive-tours Vercel project (for the nightly backup), read by 
  `getSites()` in `app/lib/sites.ts`. The full table (every site, Vercel 
  project, database and setting) is in **`CLAUDE.local.md`**, which git 
  ignores and Claude Code reads locally. The public ones:

  | Site | Vercel project | Turso database | NEXT_PUBLIC_PROJECT_NAME | NEXT_PUBLIC_REPO_URL |
  |---|---|---|---|---|
  | Mine (edit passcode; header `#0f4c5c`) | cognitive-tours (address in `MY_SITE_URL`) | cognitive-tours | Cognitive Tours Repo | https://github.com/margaretstorey/cognitive-tours |
  | Demo (public, copy of your map) | cognitive-tours-demo | ct-demo | Cognitive Tours (demo) | https://github.com/margaretstorey/cognitive-tours |
  | Demo, Flask (public, brownfield) | cognitive-tours-demo-flask | ct-demo-flask | Flask (demo) | https://github.com/margaretstorey/flask |

  **Sandbox 1–9** (Nov 11): blank sites handed out one per person, no 
  longer listed here or in the docs; their addresses, and who has which, 
  are in `CLAUDE.local.md`. Caveat: the addresses follow an obvious 
  pattern and are in this file's public git history (Nov 4–11), so 
  unlisting hides them from casual readers, not from someone looking. 
  They have no passcode; if one person's sandbox needs protecting, set 
  `EDIT_PASSCODE` on that project and redeploy it.

  **Your own site's address is read from `MY_SITE_URL`** (Nov 3), in 
  your local `.env` and in the cognitive-tours Vercel project 
  (server-only, no `NEXT_PUBLIC_`), by `app/lib/sites.ts`, the backup 
  script and the nightly backup (the skills read it until Nov 5; they 
  now use the `Cognitive Tours site:` line in `CLAUDE.local.md`). 
  **Correction (Nov 4):** the Nov 3 note that the site "was moved to a 
  hard-to-guess `cognitive-tours-<random>.vercel.app`" was wrong. The 
  project only ever served the well-known `cognitive-tours.vercel.app` 
  (checked through the Vercel API), and `MY_SITE_URL` was missing from 
  the Vercel project until Nov 4, so the nightly backup had skipped your 
  map. **Your map is protected by an edit passcode instead** (Nov 4): the 
  server-only `EDIT_PASSCODE` on the cognitive-tours project. Every add, 
  edit and delete needs it in the `x-edit-passcode` header 
  (`app/lib/edit-passcode.ts`, checked in all eight write handlers under 
  `app/api/`); the app asks once per browser and remembers it. Reading 
  stays open, so backups, the nightly jobs, the skills and the restore 
  tool (which writes through `turso db shell`) are unaffected. **Only 
  your own site has a passcode** (since Nov 11). The seven team 
  sites (listed in `CLAUDE.local.md`) shared one from 
  Nov 5 to Nov 11; it was removed from all seven (setting deleted, each 
  redeployed from `stable`), the user's choice after it got in the way 
  of the skills. They're now open like the demo and sandboxes, protected 
  only by unlisted addresses and the backups. Caveat, accepted for an 
  MVP: the repo is public, and six commits from Oct 20–Nov 4 (`3be6de6`, 
  `46f4f82`, `a0d73f3`, `7db0dd8`, `506b913`, `9fc37f2`) still contain 
  team site addresses in their history. With no `EDIT_PASSCODE`, the 
  server ignores any passcode a browser or skill still sends, so nothing 
  broke. A team that wants protection gets it by setting `EDIT_PASSCODE` 
  on its project and redeploying. No passcode is ever written in the 
  repo. To 
  hide the map from readers too, the next step would be Vercel 
  Authentication (free on Pro) plus a protection bypass for the scripts, 
  nightly jobs and skills.

  The Demo site (Oct 22) is the public demo for the ICSE 2027 demo 
  paper and for letting others try the tool, so they never edit your 
  own map. **Since Nov 4 it holds a cleaned copy of your own map**, 
  matching the paper (§IV: "A Research Story Behind Cognitive Tours" 
  on this URL) and the demo video. In the copy, file paths are kept and 
  link to this repo (`NEXT_PUBLIC_REPO_URL`), to show the file-link 
  features; **they 404 until the repo is public**, and if a cleaned 
  snapshot is published as a new repo instead, point 
  `NEXT_PUBLIC_REPO_URL` at it and redeploy the demo. Your private site 
  address and the student site addresses are taken out, and the deleted Open Question 
  "Should waypoint types be configurable rather than hardcoded?" is put 
  back as Research Story's stop 10, from `backups/backup-2026-10-23b.json` 
  (your own map still needs it back). Tours keep their original 
  authors and dates. To refresh the copy later, redo it from a fresh 
  backup with the same clean-up, then check the copy for the private 
  address, `vercel.app` and team site names before loading it. Until 
  Nov 4 the demo toured the user's fork of Flask (cloned at `~/flask`; 
  `docs/design.rst` is the source for ADR waypoints). **That map now 
  has its own site, demo-flask** (Nov 4), with `backups/demo-flask.json` 
  as its reset copy (`scripts/restore-production-from-backup.ts 
  backups/demo-flask.json demo-flask`). **Sandbox 1 to Sandbox 9** (Nov 4; first made as demo1–9 and
  recreated under these names the same day) are blank sites (`SEED_ON_EMPTY=false`) for people to try writing 
  waypoints and tours; they never reset (empty one by restoring an
  empty backup). All ten 
  are in `SITE_NAMES`, so they're backed up and migrated with the rest: 
  every release builds 19 sites (`main` your own, `stable` the other 18). Anyone can edit the demo, so back it 
  up before sharing the link; resetting it means restoring 
  `backups/demo-canonical.json` (see "Restoring a site from a backup" 
  above).

  Team projects set `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, 
  `SEED_ON_EMPTY=false` (a new team starts with an empty map instead of 
  the self-documentation seed) and `NEXT_PUBLIC_PROJECT_NAME` (shown as 
  a "Project:" pill in the header, in the tab title and in exports and 
  their filenames; baked in at build time, so changing it needs a 
  redeploy). Sites are at `<vercel project>.vercel.app`. 
  `NEXT_PUBLIC_REPO_URL` (optional, e.g. 
  `https://github.com/acme-startup/acme`) gives every file link a 
  "View on GitHub" and makes the Project label link to the repo; when 
  it's unset, any student can set it for their own browser from the 
  waypoint panel ("Set your team's GitHub repo"), which is the plan for 
  now. Two more optional settings make a site easy to tell apart (Nov 4; 
  both baked in at build time, so changing one needs a redeploy): 
  `NEXT_PUBLIC_SITE_NOTICE`, a line of text under the header title, and 
  `NEXT_PUBLIC_SITE_COLOR`, the header's background as a hex colour 
  (anything else is ignored; keep it dark, the text is white). The demo 
  and demo-flask use dark red `#7f1d1d` with "Demonstration site: … 
  Anyone can edit it; changes may be lost."; the sandboxes use dark blue 
  `#1e3a8a` with "Sandbox: try writing waypoints and tours. …". Team sites and your own site set neither (black header). 
  `NEXT_PUBLIC_CANVAS_COLOR` (Nov 10; `CANVAS_COLOR` in 
  `app/lib/project.ts`, same parser) is the map canvas's background, 
  hex only; keep it light. Unset on every site (your own site tried 
  light pink `#fce7f3` on Nov 10 and went back to white on Nov 11); set 
  it on a project, and redeploy, to colour that site's canvas. 
  A third, `NEXT_PUBLIC_START_HERE_TOUR` (Nov 7), names the tour the 
  "Start here" walkthrough opens (else the map's first tour; 
  `pickStartHereTourId` in `app/lib/project.ts`). The demo and your own site set it, 
  to "A Research Story Behind Cognitive Tours", the tour the ICSE paper 
  points readers to. A fourth, `NEXT_PUBLIC_OPEN_ON_TOUR=true` (Dec 10; 
  `OPEN_ON_TOUR` in `app/lib/project.ts`), makes a site open on that 
  same tour (since `doors-and-tours-per-diagram`, the one on the diagram 
  the page lands on) instead of with no tour selected; unset on every 
  site (Jon's Bram Studio instance sets it in its 
  local `.env`). See "A site can open on a tour" in What is built. 
  A fifth, `NEXT_PUBLIC_MINIMAL_MAP=true` (Dec 10; `MINIMAL_MAP` in 
  `app/lib/project.ts`), strips the chrome so the diagram has the 
  screen: the header row is the words "Cognitive Tours" alone, and the 
  canvas's + Add Waypoint, the Search box and the tour header's eye are 
  not rendered; meant together with the fourth, since there is then no 
  selector to pick a tour; unset on every site (Jon's instance sets it 
  in its local `.env`). See "A minimal map" in What is built. 
  **The main demo resets itself every hour, on the hour** (nightly from 
  Nov 4, hourly since Nov 7 because visitors from the paper and LinkedIn 
  rearranged it during the day; only that one, by the user's choice): a 
  second cron (`vercel.json` → `/api/reset-nightly`, `0 * * * *`; the 
  route keeps its old name) 
  replaces the whole map on a site that sets `RESET_NIGHTLY_FROM` **and** 
  whose `NEXT_PUBLIC_PROJECT_NAME` contains the word "demo"; it also needs 
  that project's `CRON_SECRET`. Only cognitive-tours-demo sets them 
  (`RESET_NIGHTLY_FROM=demo-canonical`), so it goes back to the committed 
  `backups/demo-canonical.json`, bundled at build time: refreshing that 
  file and pushing changes what the next reset puts back. demo-flask and 
  the blank sites don't reset (they could opt in with `demo-flask` or 
  `empty`); team sites and your own site never do, and the route does 
  nothing there (204). Check a night's run in the demo's Vercel logs 
  (`nightlyReset`). Only the main demo's notice promises a reset; the 
  others say "changes may be lost". **How changes reach every site:** 
  code: a push to `main` deploys your own site, and a release 
  (`git push origin main:stable`) the other 18; afterwards, check each 
  project's Deployments tab for the new build (see the Vercel Git 
  disconnect known issue). Schema: the migration loop above, never just 
  `cognitive-tours`. Backups: each site's `/api/data`, with team 
  backups in `backups/teams/` (gitignored, so student work never lands 
  in the repo). **Adding a team:** add its name to `SITE_NAMES` in 
  `.env` *and* in the cognitive-tours Vercel project (then redeploy 
  cognitive-tours so the nightly backup sees it), and add its row to the 
  table in `CLAUDE.local.md`. The migration loop and the backup and 
  restore scripts pick it up from `SITE_NAMES`. If `SITE_NAMES` is 
  missing, the backup script and the nightly backup stop with an error 
  rather than back up fewer sites.
  - **Rotate any credential immediately if it's ever pasted into chat, docs, commit messages, or committed by mistake** — treat exposure to any external system (including this chat) as equivalent to a real leak. Sequence: generate new → invalidate all → generate final → update Vercel → update local `.env` → redeploy. See known issue below re: confirming redeploy actually triggers.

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
