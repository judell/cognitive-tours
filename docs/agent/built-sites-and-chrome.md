# Built: sites and chrome

The stack and deployment, the header, per-site settings (open on tour, minimal map), the Intro, analytics, dark mode and the plugin history, moved verbatim from CLAUDE.md's "What is built and working".

- Next.js 16 + TypeScript + Tailwind + React Flow (@xyflow/react 12)
- SQLite + Prisma persistence — data survives page refresh
- 30+ seeded waypoints and 4 tours (self-documenting — the app documents itself)
- Spec Kit installed with constitution at .specify/memory/constitution.md
- Deployed to Vercel with Turso persistent SQLite (survives deploys, shared across users) ✅
- Root component renamed CognitiveToursApp, repo renamed to cognitive-tours ✅
- Page title fixed (was showing default "Create Next App") ✅
- Git repository reconnected in Vercel project settings — see Known Issues ✅
- README written and reflects current project state ✅
- Constitution updated to Cognitive Tours (v1.3.0) ✅  
- ADR 003 (Use Turso) written at docs/adr/003-use-turso.md ✅
- Playwright test isolation fixed (June 30) — Root cause was db.ts and prisma.config.ts both defaulting to Turso whenever TURSO_DATABASE_URL was present in the environment, regardless of NODE_ENV, meaning local dev and test runs were silently writing to production. Fixed both files to key off NODE_ENV === 'production' explicitly. Added .env.test and a Playwright webServer config pointing to an isolated prisma/test.db. Added afterEach teardown hooks so tests clean up what they create. Confirmed across multiple runs: test.db stays stable in size, dev.db and Turso are both untouched by test runs. ✅ 
- UI polish pass (Sessions 11-12) — app title/tagline added above tour bar; 
  tour control bar contrast improved; markdown/graph view toggle relabeled 
  and made symmetric; landing state and empty right-panel onboarding 
  content added; modal scrolling fixed (tour edit + waypoint edit); 
  markdown view active-stop highlighting and Prev/Next scroll-to-heading; 
  escape key exits tour (yields to modal/input focus first) ✅
- "+ New Tour" ungrouped from the tour dropdown; toolbar button order 
  tidied (Edit tour → New Tour → Markdown View, Export moved far right) ✅
- Bigger/bolder app title and tagline on black header ✅ (Since Dec 9 the 
  header and tour bar are one row: the title is text-lg, the tagline 
  text-sm beside it; see "One row above the map".)
  - Seed-from-backup script (scripts/seed-from-backup.ts) — refreshes 
  dev.db from a production /api/data backup JSON, clearing and replacing 
  existing local waypoints/edges/tours rather than appending. Guarded the 
  same way db.ts/prisma.config.ts are (explicit NODE_ENV check) — never 
  targets test.db or Turso. Run manually, periodically, not part of the 
  automated test flow. ✅
  - SETUP.md written — instructions for cloning to a separate repo and running an independent instance against your own database/project, so a collaborator can explore freely without touching production ✅
- TourBar scope reduced (Session 14) — now handles only tour 
  selector/switcher, + New Tour, waypoint-type Filter, Edit tour, 
  Markdown/Graph toggle, and Export buttons, plus the tour editor popup. 
  (Since Dec 9 it renders just those controls, as pills inside the 
  header's one row; see "One row above the map".) 
  Navigation (Prev/Next, step count) and the docent narrative bar moved 
  out into the Tour Controls panel earlier this session; the "select a 
  tour" prompt moved into the Waypoint panel. Waypoint renamed from "TourBar 
  — tour navigation" to "TourBar" to reflect this. ✅
- No blank page on an unfamiliar repo (Nov 5): a `/first-tours` skill 
  (now `plugins/cognitive-tours/skills/first-tours/SKILL.md`) reads the local checkout and 
  adds a **starting map** to the site: about 12–15 waypoints with 
  short descriptions, a few edges, and two tours of at most 8 stops 
  each, the user's view and the builder's view (which doubles as the 
  architecture overview), sharing a Feature where intent meets code. 
  It's for getting to know a repo you didn't write; you then rewrite 
  and extend the map as your understanding grows. **A deliberate 
  exception to "tours you create yourself" and to the read-only 
  suggest skills**: it shows the plan and writes only after one OK, 
  through the site's API (asking for the edit passcode on a 401), 
  never edits or deletes what's there, and marks every waypoint's 
  Notes "Drafted by Claude from the repo, <date>: a starting point, 
  not yet checked by a person" and each tour's author "Claude 
  (first-tours)". Where the repo doesn't say why, it adds an Open 
  Question instead of inventing an answer. Self-contained (no reliance 
  on this repo's CLAUDE.md or `.env`), so it runs in any repo from 
  `~/.claude/skills/`. The empty map shows a "Don't start 
  from a blank page" card under Add first waypoint, with a Copy 
  command button for `/cognitive-tours:first-tours site <this site>` 
  (the plugin's name for it, since Nov 5): a web page can't run a 
  skill, so it hands over the command with its own address. Covered by 
  Playwright tests ✅ (Removed from this fork on Dec 11, `strip-plugin-skills`.)
- **The skills are a Claude Code plugin** (Nov 5), so students and 
  anyone else can use them in their own repos: 
  `/plugin install cognitive-tours --marketplace 
  margaretstorey/cognitive-tours` (this repo is the marketplace: 
  `.claude-plugin/marketplace.json` → `plugins/cognitive-tours/`, v0.3.0 since Dec 3, when audit-intent was added; v0.2.0 since Nov 7, when the suggest skills started adding what you approve to the map; 0.1.1 earlier the same day gave each skill's description the plain requests that should start it). 
  All six ship: first-tours, suggest-waypoint, suggest-tour, 
  audit-waypoints, audit-tours and audit-intent, typed as 
  `/cognitive-tours:<skill>`. **One copy of each:** the files live in 
  `plugins/cognitive-tours/skills/`, and each `.claude/skills/<name>/SKILL.md` 
  here is a symlink to it, so the short names still work in this repo 
  (a symlinked *folder* breaks Bram's commit snapshot: "Unable to hash 
  (null)"). Edit them 
  in the plugin folder and bump the version in both manifests when 
  they change. **No `.env` any more:** each skill finds its site from 
  `site <url>`, else a `Cognitive Tours site: <url>` line in the repo's 
  `CLAUDE.local.md` (or `CLAUDE.md`), else asks and offers to save that 
  line, only into a `CLAUDE.local.md` that git ignores. This repo's 
  line is in `CLAUDE.local.md`. The edge vocabulary is written into the 
  skills instead of read from this file. Docs: README "Skills for 
  Claude Code" and `docs/GETTING-STARTED.md` §3 ✅ (Removed from this fork on Dec 11, `strip-plugin-skills`.)
- **A "Claude Code skills" button on every site** (Nov 5; 
  `app/components/ClaudeCodePanel.tsx`), pinned right in the header 
  opposite the Project pill. It opens a panel with the plugin's install 
  command and each skill's command with this site's address filled in 
  (`/cognitive-tours:<skill> site <origin>`), each with a Copy button, 
  so nobody has to find the address or type a command. first-tours is 
  marked "meant for an empty map" when the map isn't. Escape closes it 
  without leaving an active tour. The empty-map card shares its Copy 
  control (`CopyCommand`). Covered by Playwright tests ✅ (Removed from this fork on Dec 11, `strip-plugin-skills`.)
- **Visitor counts on every site** (Nov 7): Vercel Web Analytics 
  (`@vercel/analytics` pinned at 2.0.1, `<Analytics />` in 
  `app/layout.tsx`). A site counts only once its Vercel project's 
  **Analytics** tab is **Enabled**, and only from that day; the numbers 
  (visitors, page views, referrers, countries) are on that tab. 
  Cookieless, no IP addresses or personal data kept. Added so the user can 
  see how many people try the demo. The user's decision (Nov 7): it's on 
  all sites, and visits to student and team sites are not used as 
  research data ✅
- **A "Start here" walkthrough on every site** (Nov 7; 
  `app/components/StartHere.tsx`), after floorplan's one-minute intro. 
  Four steps on a map with tours (the map; the tour selector; Tour 
  Controls, for which it starts the first tour and leaves it running; 
  making your own), two on an empty map. Each step rings its target 
  (found by `data-start-here="map" | "tour-controls" | "skills"` or 
  `#tour-select`) and dims the rest. It opens on a browser's first 
  visit to a site (localStorage `cognitive-tours:start-here-seen`) and 
  replays from the **Start here** header button; Skip, Done or Escape 
  closes it, and Escape never leaves an active tour (capture phase, as 
  the skills panel). The header's right-hand button group must not use 
  a CSS transform: it would position both fixed overlays relative to 
  it. `tests/basic.spec.ts` marks it seen before every test; 
  `tests/start-here.spec.ts` covers it ✅

---

- **One row above the map** (Dec 9; `CognitiveToursApp.tsx`, 
  `TourBar.tsx`). The black header (a 4xl title, the tagline under it, 
  Intro and Claude Code skills at the right) and the tour bar below it 
  took about 160 px before the map began; Jon, Dec 9: "conserve as much 
  screen real estate as possible for the map... collapse that into a 
  single row." Now one black row, about 37 px tall at 1280 px wide, holds 
  everything in reading order: **Cognitive Tours** (bold, text-lg), the 
  tagline **Understanding as a Deliverable** (grey, text-sm; shown from 
  1280 px up, and it takes only the room the controls leave, truncating 
  rather than pushing a control onto a second line), the Project pill 
  and site notice when set (the notice truncates with a title tooltip), 
  then the tour bar's controls restyled as the header's outlined 
  white-on-black pills: **Tour:** selector (a dark select, white text, 
  green border during a tour, capped at 192 px so a long tour name can't 
  widen the row), **+ New Tour**, **Filter** (its count kept), in a tour 
  **Edit tour**, **Markdown View / Graph View**, **Exit tour** (red 
  pill), then **Export full map ↓** or **Export tour ↓**, **Download 
  backup ↓** (full map only, as before), **Intro** and **Claude Code 
  skills**. **It wraps like words in a sentence** (Jon, on the first 
  attempt, which pushed a right-hand group onto its own line: "The row of 
  elements should behave like a sequence of words in a sentence... Not 
  break awkwardly"): one `flex-wrap` flow with a small gap, no groups and 
  no `margin-left: auto`, so each pill wraps on its own where the line 
  runs out and the next line starts at the left; at 800 px wide the row 
  is two lines (about 67 px) and nothing is hidden. The tour title row 
  above the graph is unchanged (content, not chrome). `TourBar.tsx` now 
  renders only the controls, as a fragment the header row contains, and 
  takes the header's Intro and skills buttons as `children`, rendered 
  last; the row has no CSS transform (both open fixed-position panels). 
  Button names, `#tour-select`, the `data-start-here` targets, the filter 
  panel (still pops below its button, white) and its click-away, the 
  tour editor popup, Escape rules and every handler are unchanged. 
  Covered by `tests/basic.spec.ts` ("one-row header") ✅

- **A site can open on a tour** (Dec 10; `app/lib/project.ts`, 
  `CognitiveToursApp.tsx`). The app launches on the full map with no 
  tour selected, the waypoint panel open on its "Getting oriented" text 
  and, on a browser's first visit, the Intro card (the July 6–8 landing 
  state, kept by the Dec 9 floating panel). Jon, Dec 10, on a screenshot 
  of his instance: "i don't want to launch like this i want to open on 
  the first available tour, no panel open." Now a build-time setting, 
  `NEXT_PUBLIC_OPEN_ON_TOUR=true` (`OPEN_ON_TOUR`; anything else is 
  off), makes the app start a tour as soon as the data loads: 
  `NEXT_PUBLIC_START_HERE_TOUR` if set and on the map, else the first 
  tour in `/api/data` (creation order), the same pick Start here makes 
  (`pickStartHereTourId`). The whole tour is fitted as on any select; 
  the bubble shows stop 1; the panel is collapsed to its **Waypoints «** 
  tab (`selectTour(id, { panelCollapsed: true })`, the only caller that 
  asks for it). It happens once per page load (`launchedOnTourRef`), so 
  Exit tour and the come-back-to-the-tab refresh don't re-open it; a 
  map with no tours launches as before, and the Intro still shows once 
  per browser (its tour step starts a tour only if none is running). 
  **A per-site setting rather than a change for every site**, so the 
  owner's landing state stays on her site, the demo, the sandboxes and 
  the team sites, and the test suite (whose test.db has tours and loads 
  the app about 80 times expecting the full map) is untouched; the 
  unconditional version was offered and not taken. Off-state covered by 
  the existing suite; the on-state has no Playwright test, since the 
  suite's single `.env.test` can't set it; it was checked in a headless 
  browser against this instance (lands on stop 1 of the first tour, tab 
  showing, no panel; Exit stays on the full map; reload opens it 
  again). Next's dev server reloads `.env` on change, so no restart was 
  needed; a deployed site needs a redeploy like the other settings ✅ 
  (Dec 10: the launch now selects the tour like any tour selection, with 
  no stop open and the Start here arrow on stop 1; the panel and the 
  `panelCollapsed` option are gone. See "A tour is read by clicking". 
  Later on Dec 10, `doors-and-tours-per-diagram`: the pick is among the 
  tours of the diagram the page lands on, so a `?d=` deep link to a 
  child with tours opens on one of them instead of skipping the launch; 
  see "Doors and tours from the app".)

- **Stays light in dark-mode browsers** (Dec 1; `app/globals.css`). 
  Students in dark mode saw near-white text on the app's white panels: 
  the Next.js starter's `prefers-color-scheme: dark` block flipped the 
  body text colour, but every panel has a fixed light background. The 
  block is gone and `:root` declares `color-scheme: light`, so forms and 
  scrollbars stay light too. A real dark theme is left for later (it 
  would touch most components and the type colours). CSS only; no data. 
  Covered by `tests/dark-mode.spec.ts` ✅

- **An audit for intent drift: `/audit-intent`** (Dec 3; plugin 0.3.0; 
  `plugins/cognitive-tours/skills/audit-intent/SKILL.md`). The other 
  two audits check the map against the code; this one checks the 
  *intent* (Goal, User Need, Feature and ADR waypoints, plus the repo's 
  constitution, specs, ADR files and Key decisions) against recent 
  commits and Bram's worklist history, matched through the map's links 
  and by subject. Each finding, one at a time, quotes the intent and the 
  change and asks the user which it is: the code **works against the 
  intent**, or the **intent is out of date** because the code moved on 
  deliberately (the Triple Debt model's intent debt). Read-only like the 
  other audits: it never writes to the map or the repo, and the user 
  makes every fix. Doesn't flag unbuilt intent, or an ADR whose 
  replacement is already recorded. Asked for Nov 11 ("as the code 
  changes it violates my intent somehow or my intent descriptions need 
  to be updated"); the stale ADR *AI asks, the human writes* is the 
  example it would have caught. Listed in the Claude Code skills panel 
  (covered by `tests/basic.spec.ts`) ✅ (Removed from this fork on Dec 11, `strip-plugin-skills`.)

- **"Start here" is now "Intro"** (Dec 7; `StartHere.tsx`). The header 
  button that replays the first-visit walkthrough, and the card's title 
  ("Intro · 1 of 4") and label, say **Intro**: "Start here" read as the 
  start of the app, not an introduction (the owner). Nothing outside the 
  repo named it (checked the papers in `docs/papers/`). The component, 
  `data-start-here` targets and the localStorage key 
  (`cognitive-tours:start-here-seen`) keep their names, so nobody who 
  dismissed it sees it again; older entries in this file still say 
  "Start here". Covered by `tests/start-here.spec.ts` ✅

- **A minimal map: the first stop glows, and a setting strips the 
  chrome** (Dec 10; `minimal-map` Parts B and C; `WaypointGraph.tsx`, 
  `CognitiveToursApp.tsx`, `StartHere.tsx`, `app/lib/project.ts`, 
  `app/globals.css`). Jon, Dec 10, on the Studio tree: "Get rid of 
  start here, it's horrible. Just make the start card highlighted in 
  some way. Also remove search and add waypoint. And remove the icon 
  that opens the tour description. I want to strip this down so we are 
  maximizing the diagram. And we'll weave other things back in as we 
  go." **Every site:** the Start here arrow (`start-here-arrow`, the 
  `NodeToolbar` on stop 1) is gone, and with it the whole-tour fit's 
  left padding for it (back to 5 %). Under the same flag (`tourVisited` 
  in the app, now `highlightStartStop` as a prop) stop 1 of a tour just 
  selected, before any stop has been opened in that visit, carries a 
  heavier amber ring (`ring-4`) and a soft amber glow that breathes 
  about every 2 s (`ct-start-pulse` in `globals.css`: a `drop-shadow` 
  filter, since Tailwind's ring is the node's box-shadow; stilled, but 
  kept, under `prefers-reduced-motion`), its numbered badge as before, 
  `data-start-stop="true"` and `data-start-here="tour-controls"`, so 
  the Intro's "Step through a tour" step rings the stop ("The first 
  stop glows: click it to open it"). Once any stop is opened the glow 
  goes and the usual marks remain; selecting another tour glows its 
  stop 1 afresh. Clicking the stop is the way in, as clicking any 
  waypoint has been since the card. **A per-site setting,** 
  `NEXT_PUBLIC_MINIMAL_MAP=true` (`MINIMAL_MAP` in `project.ts`, read 
  like `OPEN_ON_TOUR`; anything else is off): the black header row 
  holds only the words **Cognitive Tours** (no tagline, Project pill or 
  site notice; `TourBar` with its pills, the Intro and the Claude Code 
  skills button are not rendered, so the Intro never opens and their 
  Escape handlers are never installed), and the canvas's **+ Add 
  Waypoint** and **Search…** box and the tour header's eye button 
  (`tour-description-button`) are not rendered; the breadcrumb row and 
  the tour title line stay, since they are the navigation. The 
  placement rule already read the controls through a nullable ref and 
  the search spotlight stays idle with no box, so nothing assumes they 
  exist. What it implies: with no **Tour:** selector the only tour a 
  diagram shows is the one the open-on-tour launch picks 
  (`NEXT_PUBLIC_START_HERE_TOUR` if on that diagram, else its first), 
  with no switching, filtering, editing, export or Markdown view from 
  the UI, and no way to create a waypoint from the UI (the skills and 
  the API still can); the tour description is then readable nowhere but 
  the data. A setting rather than a removal, so the owner's site, the 
  demo, the sandboxes, the team sites and the suite (five tests select 
  through the search box, two create through the button) look as 
  before; the alternative, removing the three controls outright, was 
  offered in the draft and not taken. Off-state covered by the suite 
  (`tests/tour-dialog.spec.ts` and `tests/tour-overview.spec.ts`: the 
  glow, its going once a stop is opened, the eye and the controls 
  present with the setting off; every former wait for the arrow is now 
  a wait for `[data-start-stop="true"]`); the on-state has no 
  Playwright test, since the suite's single `.env.test` can't set it; 
  it was checked in a headless browser against a scratch copy with both 
  settings on (title-only header with no buttons, no arrow, stop 1 
  glowing as stop 1 of the first tour, no search, no Add Waypoint, no 
  eye, no page errors; a click opens Stop 1 of N and the glow goes). 
  **The whole diagram is fitted** on a minimal map, at launch and on 
  every tour selection and diagram entry (Jon, Dec 10: "make the diagram 
  fit at launch"): the fit in `WaypointGraph.tsx` takes every waypoint 
  of the diagram with the plain 8 % padding when `MINIMAL_MAP` is on, 
  since a tour's stops may be only part of the diagram (Podcast's models 
  are no stop); with the setting off a tour still fits its stops as 
  since Dec 9. Checked headless on this instance: all 11 Overview 
  waypoints inside the canvas at launch, stop 1 glowing ✅ 
  (Dec 10, later: the setting also shapes the waypoint card: no 
  narrative bar, Description always open and editable, no Notes, More 
  collapsed; see the third round of `feature-diagrams` below.)

- **View-only presentations on GitHub Pages** (Dec 11, 
  `pages-presentation`; `next.config.ts`, `app/lib/project.ts`, 
  `app/layout.presentation.tsx`, `app/page.presentation.tsx` and 
  `app/[name]/page.presentation.tsx` (new), `CognitiveToursApp.tsx`, 
  `WaypointGraph.tsx`, `WaypointDetail.tsx`, `LinkDetail.tsx`, 
  `scripts/snapshot-presentation.ts`, `.github/workflows/pages.yml`). 
  Jon, Dec 11: "package up the Bram Studio diagrams and tours, 
  essentially the experience that is running in the app now ... as a 
  view-only presentation on this repo's GitHub pages"; then, several 
  presentations at different sub-URLs. **A build setting,** 
  `NEXT_PUBLIC_PRESENTATION=true` (`PRESENTATION` in `project.ts`), 
  which implies `MINIMAL_MAP` and `OPEN_ON_TOUR`. With it, 
  `next.config.ts` adds `output: 'export'`, `basePath` and 
  `assetPrefix` `/cognitive-tours` (`PRESENTATION_BASE_PATH`; keep the 
  two in step), `trailingSlash`, unoptimized images and 
  `pageExtensions: ['presentation.tsx']`, so the only routes are the 
  `*.presentation.tsx` files: an index at `/cognitive-tours/` listing 
  the presentations (a meta refresh forwards to the one when there is 
  exactly one), one page per presentation at `/cognitive-tours/<name>/` 
  (`generateStaticParams` over the folders of `public/presentation/` 
  that hold a `data.json`; `dynamicParams = false`), and their layout, 
  the normal one without Vercel Analytics. The normal app 
  (`app/page.tsx`, `app/layout.tsx`) and every API route (`route.ts`) 
  are out of that build; the normal build ignores the 
  `*.presentation.tsx` files (their basename isn't `page` or `layout`) 
  and its routes are unchanged. **Data:** each presentation is 
  `public/presentation/<name>/data.json`, an `/api/data` snapshot 
  without each waypoint's `notes` and `filePath`, written by 
  `npm run snapshot:presentation -- <name> [url | file]` (default 
  source `http://localhost:3000/api/data`, GET only) and committed. The 
  page passes its name to `CognitiveToursApp` (`presentation` prop), 
  which loads `dataUrl(name)` instead of `/api/data`; the 
  come-back-to-the-tab refresh is off. `?d=` deep links work under 
  `/cognitive-tours/<name>/`. **View-only:** `apiFetch` refuses any 
  non-GET; hidden are the stack's New waypoint, New diagram in the 
  Diagrams menu, New tour and Delete tour in the Tours menu, the 
  diagram ⋯ menu and click-to-rename in the breadcrumb, rename on the 
  tour title and the selection bar; React Flow gets 
  `nodesDraggable`, `nodesConnectable` and `edgesReconnectable` false 
  and no selection keys (no box or ⌘-click selection); the card gets no 
  editing handlers, so title, type and Markdown description are text, 
  with no Opens picker, Show on, Add/Remove from tour or Delete (Also 
  on, Prev, Next and × stay); the link card is From, to and the label 
  as text; undo, the red halos and the seen list (`useSeen` never 
  starts) are off. The header reads **Cognitive Tours** and "View-only 
  presentation" (`view-only-note`). **Publishing:** 
  `.github/workflows/pages.yml` (see operations, "Publishing the 
  presentations"). No Playwright test (the suite's `.env.test` can't 
  set the flag); checked headless against a scratch export served under 
  `/cognitive-tours/` (index forwards to `studio/`; Overview with stop 1 
  glowing; the card has no inputs and no buttons but Prev, Next and ×; 
  Next crosses into Podcast and Transcription with `?d=`; a drag moves 
  nothing; the link card has no buttons; a `?d=` deep link lands on 
  Podcast; no non-GET request from the app, no page errors) ✅
- **A map in the repo, one folder per subproject** (Dec 11, 
  `map-in-repo`; issue #3, step 1). Jon: "Suppose I do want to commit 
  to the database so somebody else can pick up where I left off", 
  then "It might be desirable to segment by subproject", and the map 
  lives in this repo. **JSON in git is the map of record; SQLite is a 
  local cache.** `scripts/dump-map.ts` (`map:dump -- <name>`) GETs 
  `/api/data` and writes `maps/<name>/<diagram id>.json`: the diagram 
  record first, then the waypoints whose home it is, the appearances 
  on it, the links whose source lives there and its tours; every 
  record in exactly one file, sorted by id (appearances by waypoint), 
  one per line, a tour's stops in order; a removed diagram's file is 
  deleted. Named by id so a rename doesn't rename the file. 
  `scripts/seed-from-backup.ts` (`map:load -- <name>`) reassembles the 
  folder, creates `maps/<name>/<name>.db`, runs `prisma migrate 
  deploy` on it and loads it; given a file or folder directly it 
  targets the root `./dev.db` (it used to write `prisma/dev.db`, which 
  the app never read) or a `--db` under `maps/`, and refuses anything 
  else. `scripts/map-dev.ts` (`map:dev -- <name> [--port N]`) runs 
  `next dev` with that cache as `DATABASE_URL` and `SEED_ON_EMPTY=false`. 
  `maps/**/*.db` is gitignored. The first folder is `maps/studio/` 
  (8 diagrams, 39 waypoints, 7 appearances, 37 links, 1 tour). Checked 
  in a scratch copy on port 3017: dump → load → dump is byte-identical; 
  `/api/data` matches the original record for record; restyling one 
  link changes one line in one file; `--db prisma/test.db` is refused; 
  a new name loads as one empty diagram. No Playwright test ✅
- **No database: the app reads and writes the map's JSON files** (Dec 
  11, `json-store`; ADR 010). Jon, on the SQLite cache `map-in-repo` 
  left: "This is a pretty small amount of data. What is SQLite even 
  buying us here? Caching does not sound important." The 11 route 
  files under `app/api/` now work on the map's records through 
  `app/lib/map-store.ts`: `readMap()` reads the folder named by 
  `MAP_DIR` on every request (so a pull or a hand edit shows on the 
  next load), and `updateMap(fn)` reads, lets `fn` change the records 
  and writes back only the files that changed (temp file and rename), 
  through one write queue on `globalThis` (Next may load each route's 
  bundle separately). The format is `app/lib/map-files.ts` (the one 
  `map-in-repo` wrote). The API is unchanged: same bodies, responses, 
  status codes and rules (a waypoint delete takes its appearances and 
  keeps its links and stops for undo; d-map and non-empty diagrams 
  can't be deleted; links must share a diagram, `linkAcrossDiagrams` 
  via `endsOf`; style and pin fields set or clear through 
  `applyEdgeFields`). `/api/data` still seeds an empty folder unless 
  `SEED_ON_EMPTY=false`, adds d-map if missing, and returns diagrams 
  and tours in creation order. `map:dev -- <name>` sets 
  `MAP_DIR=maps/<name>`; plain `npm run dev` uses `maps/local/` 
  (gitignored). `map:load` and `map:dump` are gone; `map:import -- 
  <name> <url | file>` (`scripts/import-map.ts`) brings in an 
  `/api/data` dump. **Tests:** `tests/fixtures/map/` (from `test.db`, 
  brought to the current schema and read through the old `/api/data`), 
  copied to `tests/.map/` as the test server starts; 
  `playwright.config.ts` takes `PORT` and clears `NEXT_PUBLIC_MINIMAL_MAP` 
  and `NEXT_PUBLIC_OPEN_ON_TOUR` so a local `.env` can't change the 
  app under test; `snapshot-positions.ts` reads the fixture. Prisma 
  stays installed, unused, until `remove-prisma`.
